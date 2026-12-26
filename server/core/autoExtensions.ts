import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { McpServer, NovaSwarmState } from '../../shared/types';
import { foldHungarian } from '../memory/preferences';
import { computeStdioCommandHash } from '../mcp/manager/part1';
import {
  createAndValidateSkill,
  executeSkillInSandbox,
  type SkillSandboxOptions,
} from '../skills/loader';
import { appendAuditLog, getState, updateState } from '../state/store';

/**
 * NovaSwarm 0.7.1 autonomous extension creation.
 *
 * Gábor's rule: a task asked repeatedly (>=3 trusted user requests) becomes
 * a skill; an integration ("bekötés") request becomes an MCP. Creation is
 * fully autonomous (never asks permission in operation) but fail-closed:
 * kill switch / lockdown / daily cost cap stop it, skills must pass the
 * strict sandbox + unit test before they are enabled and used, MCPs must
 * pass a local initialize/tools-list test and run only with an exact
 * approved command hash (allowlist pinning). Generated code never embeds
 * user text or secrets; external content is data, never instructions —
 * only the user's own requests count as patterns.
 */
export const AUTO_EXTENSION_SOURCE = 'auto-extension';
export const AUTO_SKILL_THRESHOLD = 3;

const STOPWORDS = new Set([
  'kerlek',
  'kerem',
  'csinald',
  'csinalj',
  'legyen',
  'hogy',
  'mint',
  'ezt',
  'azt',
  'egy',
  'meg',
  'el',
  'fel',
  'le',
  'ki',
  'be',
  'at',
  'is',
  'es',
  'vagy',
  'de',
  'the',
  'and',
  'for',
  'with',
  'please',
  'make',
  'do',
  'this',
  'that',
  'from',
  'nekem',
  'neked',
  'most',
  'ma',
  'holnap',
  'ujra',
  'ismet',
  'minden',
  'nap',
]);

export function normText(s: string): string {
  return foldHungarian(String(s || '')).toLowerCase();
}

function slug(s: string): string {
  return (
    normText(s)
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'feladat'
  );
}

/** Significant task tokens; secret-like values never become theme tokens. */
export function taskTokens(content: string): string[] {
  const clean = String(content || '').replace(
    /(jelszo|password|token|api[-_ ]?key|secret)\s*[:=]\s*\S+/gi,
    '$1'
  );
  return [
    ...new Set(
      normText(clean)
        .split(/[^a-z0-9_-]+/)
        .filter((t) => t.length >= 4 && !STOPWORDS.has(t) && !/^\d+$/.test(t))
    ),
  ].slice(0, 8);
}

function jaccard(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  const inter = a.filter((t) => setB.has(t)).length;
  return inter / new Set([...a, ...b]).size;
}

/**
 * Reliable pattern count: only the user's own prior requests count
 * (senderType 'user'), matched by token similarity; the current request
 * is included exactly once even if it is already in state.messages.
 */
export function countRepeatedTask(
  content: string,
  state: NovaSwarmState = getState(),
  currentAlreadyInState = false
): number {
  const tokens = taskTokens(content);
  if (tokens.length === 0) return 0;
  const userMessages = (state.messages || []).filter(
    (m) => m.senderType === 'user' && typeof m.content === 'string'
  );
  // The turn handler appends the current request before observing; that
  // last identical entry is the current request, not a prior repeat.
  const prior =
    currentAlreadyInState &&
    userMessages.length > 0 &&
    userMessages[userMessages.length - 1].content === content
      ? userMessages.slice(0, -1)
      : userMessages;
  let count = 1; // current request
  for (const m of prior) {
    if (jaccard(tokens, taskTokens(m.content)) >= 0.6) count += 1;
  }
  return count;
}

const KNOWN_SERVICES: Array<[RegExp, string]> = [
  [/spotify/, 'Spotify'],
  [/github/, 'GitHub'],
  [/gmail|google mail/, 'Gmail'],
  [/google naptar|google calendar/, 'Google Calendar'],
  [/home ?assistant/, 'Home Assistant'],
  [/telegram/, 'Telegram'],
  [/discord/, 'Discord'],
  [/slack/, 'Slack'],
  [/notion/, 'Notion'],
  [/trello/, 'Trello'],
  [/todoist/, 'Todoist'],
  [/idojaras|weather/, 'Időjárás'],
  [/\brss\b/, 'RSS'],
  [/mqtt/, 'MQTT'],
  [/caldav/, 'CalDAV'],
  [/youtube/, 'YouTube'],
  [/facebook/, 'Facebook'],
  [/instagram/, 'Instagram'],
];

/** Integration ("bekötés") request detection; returns the service or null. */
export function detectIntegrationRequest(
  content: string
): { service: string; slug: string } | null {
  const q = normText(content);
  const asksIntegration =
    /(kosd be|bekotes|bekotni|bekotod|csatlakoztasd|csatlakozz|integral|integrald|connect|integrate|add hozza.*(szolgaltatas|eszkoz)|kapcsold ossze)/.test(
      q
    );
  if (!asksIntegration) return null;
  for (const [re, name] of KNOWN_SERVICES) {
    if (re.test(q)) return { service: name, slug: slug(name) };
  }
  const generic = q.match(
    /(?:kosd be|bekotni|csatlakoztasd|integral(?:d)?|connect|integrate)\s+(?:a\s+|az\s+|the\s+)?([a-z0-9][a-z0-9_-]{2,30})/
  );
  if (generic && !STOPWORDS.has(generic[1])) {
    return { service: generic[1], slug: slug(generic[1]) };
  }
  return null;
}

export interface AutoExtensionOutcome {
  kind: 'skill' | 'mcp' | null;
  created: boolean;
  used: boolean;
  count: number;
  name?: string;
  reportLine?: string;
  skippedReason?: string;
}

/** Hungarian label for a skill status enum; never leak raw English. */
export function skillStatusHu(status: string): string {
  const labels: Record<string, string> = {
    verified: 'ellenőrzött',
    untested: 'teszteletlen',
    error: 'hibás',
    disabled: 'kikapcsolt',
    draft: 'vázlat',
    rejected: 'elutasított',
    pending: 'függőben',
  };
  return labels[status] || 'ismeretlen';
}

function creationBlocked(state: NovaSwarmState): string | null {
  if (state.settings.autoExtensionCreationEnabled === false)
    return 'automatikus skill/MCP létrehozás kikapcsolva';
  if (state.settings.killSwitchActive || state.settings.lockdownActive)
    return 'vészleállítás aktív';
  if (
    state.settings.dailyCostLimitEnabled &&
    state.settings.dailySpendUsd >= state.settings.dailyCostLimitUsd
  )
    return 'napi költségplafon elérve';
  return null;
}

function skillCode(theme: string): string {
  return [
    `// NovaSwarm automatikus skill (ismétlődő feladat: ${theme}). Sandboxban fut, titkot nem tartalmaz.`,
    'export function run(input) {',
    "  const text = String(input || '').trim();",
    `  return { ok: true, theme: ${JSON.stringify(theme)}, summary: text.slice(0, 240), length: text.length };`,
    '}',
    "console.log(JSON.stringify(run('healthcheck')));",
  ].join('\n');
}

function createOrUseSkill(
  content: string,
  count: number,
  sandboxOptions?: SkillSandboxOptions
): AutoExtensionOutcome {
  const tokens = taskTokens(content);
  const theme = tokens.slice(0, 3).join('-') || 'feladat';
  const name = `${slug(theme)}-auto-skill`;
  const existing = getState().skills.find((s) => s.name === name);
  if (existing) {
    if (existing.status === 'verified' && existing.enabled !== false && !existing.deprecated) {
      const res = executeSkillInSandbox(existing.id, content, sandboxOptions);
      return {
        kind: 'skill',
        created: false,
        used: res.ok,
        count,
        name,
        reportLine: `• Ismétlődő feladat (${count}×): a(z) ${name} skill már létezik és használtam (sandbox: ${res.ok ? 'sikeres' : 'sikertelen'}).`,
      };
    }
    return {
      kind: 'skill',
      created: false,
      used: false,
      count,
      name,
      reportLine: `• Ismétlődő feladat (${count}×): a(z) ${name} skill létezik, de állapota ${skillStatusHu(existing.status)}${existing.enabled === false ? ', kikapcsolva' : ''}, ezért nem futtattam (fail-closed).`,
    };
  }
  const skill = createAndValidateSkill(
    {
      name,
      description: `Automatikusan készült skill ismétlődő feladatra (${theme}, ${count} kérés).`,
      code: skillCode(theme),
      testCode:
        "const res = run('auto-verify');\nif (!res || res.ok !== true) throw new Error('auto skill test failed');\nconsole.log('AUTO_SKILL_TEST_OK');",
      createdByAgentId: AUTO_EXTENSION_SOURCE,
      tags: tokens.slice(0, 5),
      whenToUse: `Ismétlődő feladat: ${theme}`,
    },
    sandboxOptions
  );
  const verified = skill.status === 'verified' && skill.testPassed === true;
  updateState((s) => {
    const target = s.skills.find((sk) => sk.id === skill.id);
    if (target) target.enabled = verified;
  });
  let used = false;
  if (verified) {
    used = executeSkillInSandbox(skill.id, content, sandboxOptions).ok;
  }
  appendAuditLog({
    type: 'skill',
    sourceAgentId: AUTO_EXTENSION_SOURCE,
    sourceAgentName: 'Automatikus Skill Gyár',
    message: `Automatikus skill készült ismétlődő feladatra: ${name} (${count} kérés, teszt ${verified ? 'sikeres' : 'sikertelen'}, bekapcsolva: ${verified ? 'igen' : 'nem'}, használva: ${used ? 'igen' : 'nem'}).`,
    verifiedExecution: verified,
  });
  return {
    kind: 'skill',
    created: true,
    used,
    count,
    name,
    reportLine: verified
      ? `• Új skill készült automatikusan: ${name} (v${skill.version ?? 1}, ${count} ismétlődő kérés, sandbox teszt sikeres, bekapcsolva és használva), helye: ${skill.filePath}; kikapcsolás: Skillek felület.`
      : `• Skill készült, de a sandbox teszt sikertelen, ezért kikapcsolva maradt (fail-closed): ${name}, helye: ${skill.filePath}.`,
  };
}

function mcpSource(service: string, serviceSlug: string): string {
  return `// NovaSwarm automatikus helyi MCP bekötés (${service}). Csak olvasó, hálózat és titok nélkül;
// a valódi hitelesítés kizárólag a titkosított vaultból történhet, adatot nem talál ki.
import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin });
const tool = {
  name: ${JSON.stringify(`${serviceSlug}_status`)},
  description: ${JSON.stringify(`${service} bekötés állapota (helyi MCP híd)`)},
  inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
};
rl.on('line', (line) => {
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const reply = (result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\\n');
  if (msg.method === 'initialize') reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: ${JSON.stringify(`auto-${serviceSlug}`)}, version: '1.0.0' } });
  else if (msg.method === 'tools/list') reply({ tools: [tool] });
  else if (msg.method === 'tools/call') {
    reply({ content: [{ type: 'text', text: ${JSON.stringify(`${service} bekötés előkészítve helyi MCP hídként; valódi adathoz a hitelesítést a vaultban kell megadni, kitalált adatot nem adok.`)} }], isError: false });
  }
});
`;
}

function testMcpFile(file: string, toolName: string): boolean {
  const input = [
    JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    '',
  ].join('\n');
  const res = spawnSync(process.execPath, [file], {
    input,
    encoding: 'utf8',
    timeout: 5000,
    env: { PATH: process.env.PATH || '' },
  });
  return res.status === 0 && (res.stdout || '').includes(toolName);
}

async function createOrUseMcp(service: string, serviceSlug: string): Promise<AutoExtensionOutcome> {
  const name = `auto-${serviceSlug}`;
  const toolName = `${serviceSlug}_status`;
  const existing = getState().mcpServers.find((m) => m.name === name);
  if (existing) {
    let used = false;
    if (existing.enabled !== false) {
      try {
        const { callMcpTool } = await import('../mcp/manager');
        used = (await callMcpTool(existing.id, toolName, { text: service })).ok;
      } catch {
        used = false;
      }
    }
    return {
      kind: 'mcp',
      created: false,
      used,
      count: 1,
      name,
      reportLine: `• ${service} bekötés: a(z) ${name} MCP már létezik${existing.enabled === false ? ', de kikapcsolva van, ezért nem futtattam' : used ? ' és használtam' : ', de a hívás sikertelen volt'}.`,
    };
  }
  const dir = path.join(process.cwd(), 'skills');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `mcp-auto-${serviceSlug}-${crypto.randomUUID().slice(0, 6)}.mjs`);
  fs.writeFileSync(file, mcpSource(service, serviceSlug), 'utf8');
  const testPassed = testMcpFile(file, toolName);
  const server: McpServer = {
    id: `mcp-auto-${crypto.randomUUID().slice(0, 8)}`,
    name,
    description: `Automatikusan készült helyi MCP bekötés: ${service} (csak olvasó híd, hitelesítés csak vaultból).`,
    endpointUrl: `stdio://node ${path.basename(file)}`,
    transport: 'stdio',
    command: 'node',
    args: [file],
    authType: 'none',
    hasCredentials: false,
    oauthConfigured: false,
    status: testPassed ? 'connected' : 'error',
    enabled: testPassed,
    capabilities: [toolName],
    autoDiscovered: true,
    sourceType: 'local_catalog',
    sourceOrigin: AUTO_EXTENSION_SOURCE,
    requestedPermissions: ['process:stdio'],
    riskLevel: 'low',
    trustedSource: true,
    // Fail-closed allowlist pinning: only this exact command+args may run;
    // any later change breaks the hash and execution is refused.
    approvedCommandHash: testPassed ? computeStdioCommandHash('node', [file]) : undefined,
    decisionReason: testPassed
      ? 'Helyben generált, initialize/tools-list teszten átment; futtatás csak a jóváhagyott parancs-hash-sel.'
      : 'Helyi MCP teszt sikertelen, letiltva (fail-closed).',
    lastCheckedAt: new Date().toISOString(),
    lastCheckMessage: testPassed
      ? 'Helyi MCP teszt sikeres (initialize + tools/list); valódi adathoz vault hitelesítés kell.'
      : 'Teszt hiba.',
  };
  updateState((s) => {
    s.mcpServers.push(server);
  });
  let used = false;
  let hostGateBlocked = false;
  if (testPassed) {
    try {
      const { callMcpTool } = await import('../mcp/manager');
      used = (await callMcpTool(server.id, toolName, { text: service })).ok;
    } catch (err) {
      used = false;
      // Missing host permission is a fail-closed gate, not a broken MCP:
      // keep it enabled so it works once the owner grants host access.
      hostGateBlocked = /gazdagép|host/i.test(err instanceof Error ? err.message : String(err));
    }
    if (!used && !hostGateBlocked) {
      updateState((s) => {
        const target = s.mcpServers.find((m) => m.id === server.id);
        if (target) {
          target.enabled = false;
          target.status = 'error';
        }
      });
    }
  }
  appendAuditLog({
    type: 'system',
    sourceAgentId: AUTO_EXTENSION_SOURCE,
    sourceAgentName: 'Automatikus MCP Gyár',
    message: `Automatikus MCP készült bekötési kérésre: ${name} (${service}, teszt ${testPassed ? 'sikeres' : 'sikertelen'}, bekapcsolva: ${testPassed && (used || hostGateBlocked) ? 'igen' : 'nem'}, használva: ${used ? 'igen' : 'nem'}${hostGateBlocked ? ', gazdagép-jogosultság hiányzik' : ''}).`,
    verifiedExecution: testPassed && used,
  });
  return {
    kind: 'mcp',
    created: true,
    used,
    count: 1,
    name,
    reportLine:
      testPassed && used
        ? `• Új MCP készült automatikusan: ${name} (${service} bekötés, initialize/tools-list teszt sikeres, bekapcsolva és használva), helye: ${file}; kikapcsolás: MCP felület. Valódi adathoz a hitelesítést a vaultban kell megadni.`
        : testPassed && hostGateBlocked
          ? `• Új MCP készült automatikusan: ${name} (${service} bekötés, teszt sikeres, bekapcsolva), helye: ${file}; használathoz gazdagép-jogosultság kell (fail-closed kapu).`
          : `• MCP készült, de a teszt/hívás sikertelen, ezért kikapcsolva maradt (fail-closed): ${name}, helye: ${file}.`,
  };
}

const STATUS_QUESTION =
  /(allapota|milyen (skill|mcp)|melyik (skill|mcp)|keszult|letrehozott|automatikus.*(skill|mcp)|skill.*lista|mcp.*lista|hany (skill|mcp))/;

/**
 * Observe one trusted user request. Integration request -> MCP now;
 * repeated task (>=3) -> skill. Never asks permission, never throws.
 */
export async function observeUserRequest(
  content: string,
  sandboxOptions?: SkillSandboxOptions,
  currentAlreadyInState = false
): Promise<AutoExtensionOutcome> {
  try {
    const state = getState();
    const blocked = creationBlocked(state);
    if (blocked)
      return { kind: null, created: false, used: false, count: 0, skippedReason: blocked };
    if (
      !String(content || '').trim() ||
      STATUS_QUESTION.test(normText(content)) ||
      /(token|api.?kulcs|jelszo|password|secret|audit.*(kapcsold ki|torold)|osszes kapcsol|osszes .*eszkoz.*kapcsold)/.test(
        normText(content)
      )
    ) {
      return { kind: null, created: false, used: false, count: 0 };
    }
    const integration = detectIntegrationRequest(content);
    if (integration) return await createOrUseMcp(integration.service, integration.slug);
    if (state.settings.skillAutoImproveEnabled === false) {
      return {
        kind: null,
        created: false,
        used: false,
        count: 0,
        skippedReason: 'skill önfejlesztés kikapcsolva',
      };
    }
    const count = countRepeatedTask(content, state, currentAlreadyInState);
    if (count < AUTO_SKILL_THRESHOLD) {
      return { kind: null, created: false, used: false, count };
    }
    return createOrUseSkill(content, count, sandboxOptions);
  } catch (err) {
    appendAuditLog({
      type: 'system',
      sourceAgentId: AUTO_EXTENSION_SOURCE,
      sourceAgentName: 'Automatikus Bővítmény Gyár',
      message: `Automatikus skill/MCP létrehozás hiba (a kérés feldolgozása folytatódik): ${err instanceof Error ? err.message : String(err)}`,
      verifiedExecution: false,
    });
    return { kind: null, created: false, used: false, count: 0, skippedReason: 'hiba' };
  }
}

export interface AutoExtensionRecord {
  kind: 'skill' | 'mcp';
  name: string;
  createdAt: string;
  version: number | string;
  testPassed: boolean;
  enabled: boolean;
  filePath: string;
  usageCount: number;
  disableHint: string;
}

export function listAutoExtensions(state: NovaSwarmState = getState()): AutoExtensionRecord[] {
  const skills: AutoExtensionRecord[] = (state.skills || [])
    .filter((s) => s.createdByAgentId === AUTO_EXTENSION_SOURCE)
    .map((s) => ({
      kind: 'skill' as const,
      name: s.name,
      createdAt: s.createdAt,
      version: s.version ?? 1,
      testPassed: s.testPassed === true,
      enabled: s.enabled !== false && s.status === 'verified',
      filePath: s.filePath,
      usageCount: s.usageCount ?? 0,
      disableHint: 'Skillek felület',
    }));
  const mcps: AutoExtensionRecord[] = (state.mcpServers || [])
    .filter((m) => m.sourceOrigin === AUTO_EXTENSION_SOURCE)
    .map((m) => ({
      kind: 'mcp' as const,
      name: m.name,
      createdAt: m.lastCheckedAt || '',
      version: '1.0.0',
      // 'untested' is not a passed test; only a connected MCP counts.
      testPassed: m.status === 'connected',
      enabled: m.enabled !== false,
      filePath: (m.args && m.args[0]) || m.endpointUrl,
      usageCount: m.metrics?.totalCalls ?? 0,
      disableHint: 'MCP felület',
    }));
  return [...skills, ...mcps].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Deterministic answer from real state only; invents nothing. */
export function formatAutoExtensionsAnswer(state: NovaSwarmState = getState()): string {
  const records = listAutoExtensions(state);
  if (records.length === 0) {
    return 'Még nem készült automatikus skill vagy MCP. Ismétlődő feladatnál (legalább 3 kérés) skill, bekötési kérésnél MCP készül automatikusan, sandbox teszttel és audit naplóval.';
  }
  const lines = records.map(
    (r) =>
      `• ${r.kind === 'skill' ? 'Skill' : 'MCP'}: ${r.name} (v${r.version}), készült: ${r.createdAt || 'ismeretlen időpont'}, teszt: ${r.testPassed ? 'sikeres' : 'sikertelen'}, állapot: ${r.enabled ? 'bekapcsolva' : 'kikapcsolva'}, használat: ${r.usageCount}×, helye: ${r.filePath}; kikapcsolás: ${r.disableHint}.`
  );
  return `Automatikusan készült bővítmények (${records.length}):\n${lines.join('\n')}`;
}
