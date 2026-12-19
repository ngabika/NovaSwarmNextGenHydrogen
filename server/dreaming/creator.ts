import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { McpServer } from '../../shared/types';
import { createAndValidateSkill } from '../skills/loader';
import { appendAuditLog, getState, updateState } from '../state/store';

export interface DreamCreationResult {
  skillsCreated: Array<{ name: string; status: string; testPassed?: boolean; filePath: string }>;
  mcpsCreated: Array<{ name: string; filePath: string; testPassed: boolean; enabled: boolean }>;
  reportLines: string[];
}

/** Only plain slug tags may become a creation theme (P3). */
export function isValidDreamTag(tag: unknown): tag is string {
  return typeof tag === 'string' && /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(tag);
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'dream'
  );
}

/** Repeated trusted patterns (>=3) across signals/memories. */
export function detectDreamPatterns(): Array<{ theme: string; count: number }> {
  const state = getState();
  const counts = new Map<string, number>();
  for (const sig of state.shortTermSignals || []) {
    if (!sig) continue;
    if (sig.origin && sig.origin !== 'user') continue;
    for (const tag of sig.tags || [])
      if (isValidDreamTag(tag)) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  for (const m of state.memories || []) {
    if (!m) continue;
    for (const tag of m.tags || [])
      if (isValidDreamTag(tag)) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([tag, n]) => n >= 3 && !['dream', 'dialogue', 'memory'].includes(tag))
    .map(([theme, count]) => ({ theme, count }))
    .sort((a, b) => b.count - a.count);
}

/** Generated MCP source: theme enters slug-only, never raw (P3). */
export function buildDreamMcpSource(theme: string): string {
  const safeTheme = slug(theme);
  return `// NovaSwarm dreaming-generated local MCP server (read-only, no network, no secrets).
// Theme: ${safeTheme} · version 1
import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin });
const tool = {
  name: ${JSON.stringify(`${safeTheme}_summary`)},
  description: ${JSON.stringify(`Összefoglaló segédeszköz (${safeTheme})`)},
  inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
};
rl.on('line', (line) => {
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const reply = (result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\\n');
  if (msg.method === 'initialize') reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: ${JSON.stringify(`dream-${safeTheme}`)}, version: '1.0.0' } });
  else if (msg.method === 'tools/list') reply({ tools: [tool] });
  else if (msg.method === 'tools/call') {
    const text = String(msg.params?.arguments?.text || '').slice(0, 500);
    reply({ content: [{ type: 'text', text: ${JSON.stringify(safeTheme)} + ': ' + text }], isError: false });
  }
});
`;
}

function testMcpFile(file: string): boolean {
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
  return res.status === 0 && /tools/.test(res.stdout || '') && /summary/.test(res.stdout || '');
}

/**
 * Nightly autonomous creation: at most one skill + one MCP per cycle, only
 * for a >=3 repeated trusted pattern, sandbox-tested, audited. MCP stays
 * disabled until the stdio allowlist gate permits execution (fail-closed);
 * disabling is one switch in the WebUI MCP list / dreamingEnabled off.
 */
export function runDreamCreation(): DreamCreationResult {
  const result: DreamCreationResult = { skillsCreated: [], mcpsCreated: [], reportLines: [] };
  const patterns = detectDreamPatterns();
  if (patterns.length === 0) {
    result.reportLines.push(
      '• Skill/MCP: nincs legalább háromszor ismétlődő minta, nem készült új.'
    );
    return result;
  }
  const { theme, count } = patterns[0];
  const state = getState();
  const skillName = `${slug(theme)}-helper`;
  if (!state.skills.some((s) => s.name === skillName)) {
    const skill = createAndValidateSkill({
      name: skillName,
      description: `Álmodozás által készített segéd-skill (${theme}, ${count} ismétlődő minta).`,
      code: `export function run(input) {\n  const text = String(input || '').trim();\n  return { ok: true, theme: ${JSON.stringify(theme)}, summary: text.slice(0, 240) };\n}\nconsole.log(JSON.stringify(run('healthcheck')));`,
      testCode: `const res = run('dream-verify');\nif (!res || res.ok !== true) throw new Error('dream skill test failed');\nconsole.log('DREAM_SKILL_TEST_OK');`,
      createdByAgentId: 'dreaming-engine',
    });
    result.skillsCreated.push({
      name: skill.name,
      status: skill.status,
      testPassed: skill.testPassed,
      filePath: skill.filePath,
    });
    result.reportLines.push(
      `• Új skill: ${skill.name} (${skill.status}, teszt ${skill.testPassed ? 'sikeres' : 'sikertelen'}), helye: ${skill.filePath}; kikapcsolás: Skillek felület / dreamingEnabled kapcsoló.`
    );
  }

  const mcpName = `dream-${slug(theme)}`;
  if (!getState().mcpServers.some((m) => m.name === mcpName)) {
    const dir = path.join(process.cwd(), 'skills');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `mcp-${slug(theme)}-${crypto.randomUUID().slice(0, 6)}.mjs`);
    fs.writeFileSync(file, buildDreamMcpSource(theme), 'utf8');
    const testPassed = testMcpFile(file);
    const server: McpServer = {
      id: `mcp-dream-${crypto.randomUUID().slice(0, 8)}`,
      name: mcpName,
      description: `Álmodozás által készített helyi MCP (${theme}, ${count} minta, csak olvasó eszköz).`,
      endpointUrl: `stdio://node ${path.basename(file)}`,
      transport: 'stdio',
      command: 'node',
      args: [file],
      authType: 'none',
      hasCredentials: false,
      oauthConfigured: false,
      status: testPassed ? 'untested' : 'error',
      enabled: false,
      capabilities: [`${slug(theme)}_summary`],
      autoDiscovered: true,
      sourceType: 'local_catalog',
      sourceOrigin: 'dreaming-engine',
      requestedPermissions: ['process:stdio'],
      riskLevel: 'low',
      trustedSource: true,
      decisionReason: testPassed
        ? 'Helyi, sandboxban tesztelt; futtatás csak stdio allowlist után (fail-closed).'
        : 'Sandbox teszt sikertelen, letiltva.',
      lastCheckedAt: new Date().toISOString(),
      lastCheckMessage: testPassed
        ? 'Helyi MCP teszt sikeres (initialize + tools/list).'
        : 'Teszt hiba.',
    };
    updateState((s) => {
      s.mcpServers.push(server);
    });
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'dreaming-engine',
      sourceAgentName: 'Álmodó Motor',
      message: `Álmodozás MCP készült: ${mcpName}, teszt ${testPassed ? 'sikeres' : 'sikertelen'}, engedélyezve: nem (fail-closed allowlist kapu).`,
      verifiedExecution: testPassed,
    });
    result.mcpsCreated.push({ name: mcpName, filePath: file, testPassed, enabled: false });
    result.reportLines.push(
      `• Új MCP: ${mcpName} (teszt ${testPassed ? 'sikeres' : 'sikertelen'}), helye: ${file}; jelenleg letiltva, engedélyezés/kikapcsolás: MCP felület.`
    );
  }
  if (result.reportLines.length === 0) {
    result.reportLines.push(`• Skill/MCP: a(z) ${theme} mintához már létezik skill és MCP.`);
  }
  return result;
}
