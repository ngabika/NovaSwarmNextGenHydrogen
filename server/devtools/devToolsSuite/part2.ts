import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DevCodeReviewRun,
  DevLogAnalysisRecord,
  DevSecretScanResult,
  DevTestRunRecord,
  LocalCiPipeline,
  WatchedRepo,
} from '../../../shared/types';
import {
  controlDockerContainer,
  getDockerContainerLogs,
  listDockerContainers,
} from '../../infra/hostAdmin';
import { invokeWithFailover } from '../../providers/router';
import { maskSecretsInLogsAndText } from '../../security/defensiveSuite';
import { assertHostPermission } from '../../security/permissionGate';
import {
  appendAuditLog,
  createApprovalRequest,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../../state/store';
import { resolveSafeWorkspaceSubpath, tryExec } from './part1';

export function controlDockerContainerSafe(input: {
  containerId: string;
  action: 'start' | 'stop' | 'restart' | 'logs';
  dryRun?: boolean;
}): {
  ok: boolean;
  requiresApproval?: boolean;
  approvalId?: string;
  logs?: string;
  message: string;
} {
  const id = String(input.containerId || '').trim();
  if (!/^[a-zA-Z0-9_.-]{2,80}$/.test(id)) {
    throw new Error('Érvénytelen konténer név vagy azonosító.');
  }
  if (input.action === 'logs') {
    const rawLogs = getDockerContainerLogs(id, 120);
    const maskedLogs = maskSecretsInLogsAndText(rawLogs).masked;
    const isErr = /(?:nem elérhető|Cannot connect|No such container|Error:)/i.test(rawLogs);
    return {
      ok: !isErr,
      logs: maskedLogs,
      message: !isErr ? `Konténer log betöltve: ${id}` : `Docker log hiba: ${maskedLogs}`,
    };
  }
  assertHostPermission('devtools:docker_control');
  if (input.dryRun) {
    return {
      ok: true,
      message: `[DRY-RUN] Docker művelet ellenőrizve: ${id} -> ${input.action}`,
    };
  }
  if (input.action === 'stop') {
    const app = createApprovalRequest({
      type: 'docker_control',
      title: `Docker konténer leállítása: ${id}`,
      commandOrTarget: `docker stop ${id}`,
      requestedBy: 'DevTools Stúdió',
      impactSummary: `A(z) ${id} konténer leállítása jóváhagyást igényel.`,
    });
    return {
      ok: false,
      requiresApproval: true,
      approvalId: app.id,
      message: `Jóváhagyási kérelem létrehozva (${app.id}) a konténer leállításához.`,
    };
  }
  const res = controlDockerContainer(id, input.action);
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'devtools-docker',
    sourceAgentName: 'Docker Kezelő',
    message: `Docker ${input.action} (${id}): ${res.ok ? 'SIKERES' : res.message}`,
  });
  return res;
}

// ============================================================================
// F066: Naplóelemző (journalctl / nginx) anomáliajelzéssel
// ============================================================================

export function analyzeSystemOrNginxLogs(input?: {
  sourceKind?: DevLogAnalysisRecord['sourceKind'];
  rawLogText?: string;
  maxLines?: number;
}): DevLogAnalysisRecord {
  const sourceKind = input?.sourceKind || 'journalctl';
  let raw = String(input?.rawLogText || '').trim();

  if (!raw) {
    if (sourceKind === 'nginx') {
      const nginxCandidates = ['/var/log/nginx/error.log', '/var/log/nginx/access.log'];
      for (const p of nginxCandidates) {
        if (fs.existsSync(p)) {
          try {
            raw = fs
              .readFileSync(p, 'utf8')
              .split('\n')
              .slice(-(input?.maxLines || 250))
              .join('\n');
            break;
          } catch {
            // permission denied in container
          }
        }
      }
    } else if (sourceKind === 'journalctl') {
      const j = tryExec(
        'journalctl',
        ['-n', String(input?.maxLines || 200), '--no-pager'],
        process.cwd(),
        2500
      );
      if (j.ok && j.stdout) raw = j.stdout;
    }
  }

  const sanitized = maskSecretsInLogsAndText(raw).masked;
  const lines = sanitized ? sanitized.split('\n').filter(Boolean) : [];

  let errorCount = 0;
  let warningCount = 0;
  let oomCount = 0;
  let spike5xxCount = 0;
  let bruteForceCount = 0;
  let crashCount = 0;
  let latencyCount = 0;

  for (const line of lines) {
    if (/\b(?:error|crit|emerg|fatal|exception|traceback)\b/i.test(line)) errorCount += 1;
    if (/\b(?:warn|warning|deprecated)\b/i.test(line)) warningCount += 1;
    if (/Out of memory|Killed process|oom-killer|oom_reaper/i.test(line)) oomCount += 1;
    if (/\s50[0-4]\s|HTTP\/\d\.\d"\s+5\d\d/.test(line)) spike5xxCount += 1;
    if (/Failed password|Invalid user|authentication failure|\s401\s|\s403\s.*login/i.test(line))
      bruteForceCount += 1;
    if (/Main process exited|segfault|core dumped|systemd.*Failed with result/i.test(line))
      crashCount += 1;
    if (
      /upstream timed out|timeout after|slow request|latency[=:]\s*(?:[2-9]\d{3}|\d{5,})/i.test(
        line
      )
    )
      latencyCount += 1;
  }

  const anomalies: DevLogAnalysisRecord['anomalies'] = [];
  if (oomCount > 0) {
    anomalies.push({
      kind: 'oom',
      severity: 'critical',
      count: oomCount,
      summary: `${oomCount} OOM / memóriahiányos folyamat-leállítás észlelve.`,
    });
  }
  if (spike5xxCount >= 2) {
    anomalies.push({
      kind: '5xx_spike',
      severity: spike5xxCount >= 5 ? 'critical' : 'high',
      count: spike5xxCount,
      summary: `${spike5xxCount} HTTP 5xx szerverhiba bejegyzés.`,
    });
  }
  if (bruteForceCount >= 3) {
    anomalies.push({
      kind: 'brute_force',
      severity: 'high',
      count: bruteForceCount,
      summary: `${bruteForceCount} sikertelen bejelentkezési kísérlet.`,
    });
  }
  if (crashCount > 0) {
    anomalies.push({
      kind: 'service_crash',
      severity: 'high',
      count: crashCount,
      summary: `${crashCount} szolgáltatás összeomlás / váratlan kilépés.`,
    });
  }
  if (latencyCount > 0) {
    anomalies.push({
      kind: 'latency_spike',
      severity: 'medium',
      count: latencyCount,
      summary: `${latencyCount} upstream időtúllépés vagy lassulás.`,
    });
  }

  const record: DevLogAnalysisRecord = {
    id: crypto.randomUUID(),
    sourceKind,
    totalLines: lines.length,
    errorCount,
    warningCount,
    anomalies,
    untrustedExternal: true,
    analyzedAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.devLogAnalyses = [record, ...(s.devLogAnalyses || [])].slice(0, 25);
  });

  return record;
}

// ============================================================================
// F067: Konfig-eltérés észlelő (gép vs. elvárt) — titkok maszkolásával
// ============================================================================

function parseKeyValConfig(raw: string): Record<string, string> {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const flat: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      flat[k] = typeof v === 'string' ? v : JSON.stringify(v);
    }
    return flat;
  }
  const out: Record<string, string> = {};
  for (const line of trimmed.split('\n')) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const eq = clean.indexOf('=');
    if (eq > 0) {
      const k = clean.slice(0, eq).trim();
      const v = clean
        .slice(eq + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      out[k] = v;
    }
  }
  return out;
}

function isSensitiveConfigKey(key: string): boolean {
  return /(?:SECRET|TOKEN|KEY|PASSWORD|PASS|DSN|CREDENTIAL|AUTH|PRIVATE|HASH)/i.test(key);
}

export function detectConfigDrift(input?: { expectedText?: string; actualText?: string }): {
  driftCount: number;
  items: Array<{
    key: string;
    status: 'missing' | 'changed' | 'extra';
    expectedPreview: string;
    actualPreview: string;
  }>;
  checkedKeysCount: number;
} {
  let expectedMap: Record<string, string> = {};
  let actualMap: Record<string, string> = {};

  if (input?.expectedText?.trim()) {
    expectedMap = parseKeyValConfig(input.expectedText);
  } else {
    const examplePath = path.join(process.cwd(), '.env.example');
    if (fs.existsSync(examplePath)) {
      expectedMap = parseKeyValConfig(fs.readFileSync(examplePath, 'utf8'));
    }
  }

  if (input?.actualText?.trim()) {
    actualMap = parseKeyValConfig(input.actualText);
  } else {
    for (const k of Object.keys(expectedMap)) {
      if (process.env[k] !== undefined) {
        actualMap[k] = String(process.env[k]);
      }
    }
  }

  const maskVal = (k: string, val: string | undefined) => {
    if (val === undefined) return '(hiányzik)';
    if (isSensitiveConfigKey(k)) return val ? '[MASZKOLT_TITOK]' : '(üres)';
    return maskSecretsInLogsAndText(val).masked;
  };

  const allKeys = Array.from(
    new Set([...Object.keys(expectedMap), ...Object.keys(actualMap)])
  ).sort();
  const items: Array<{
    key: string;
    status: 'missing' | 'changed' | 'extra';
    expectedPreview: string;
    actualPreview: string;
  }> = [];

  for (const key of allKeys) {
    const hasExp = Object.prototype.hasOwnProperty.call(expectedMap, key);
    const hasAct = Object.prototype.hasOwnProperty.call(actualMap, key);
    if (hasExp && !hasAct) {
      items.push({
        key,
        status: 'missing',
        expectedPreview: maskVal(key, expectedMap[key]),
        actualPreview: '(hiányzik)',
      });
    } else if (!hasExp && hasAct) {
      items.push({
        key,
        status: 'extra',
        expectedPreview: '(nincs elvárva)',
        actualPreview: maskVal(key, actualMap[key]),
      });
    } else if (expectedMap[key] !== actualMap[key]) {
      items.push({
        key,
        status: 'changed',
        expectedPreview: maskVal(key, expectedMap[key]),
        actualPreview: maskVal(key, actualMap[key]),
      });
    }
  }

  return {
    driftCount: items.length,
    items,
    checkedKeysCount: allKeys.length,
  };
}

// ============================================================================
// F068: Titokkereső a saját repókban (mindig csak maszkolt előnézet)
// ============================================================================

const SECRET_RULES: Array<{ name: string; severity: 'critical' | 'high' | 'medium'; re: RegExp }> =
  [
    { name: 'Google/Gemini API Key', severity: 'critical', re: /AIza[0-9A-Za-z_-]{20,}/g },
    {
      name: 'OpenAI/Anthropic Key',
      severity: 'critical',
      re: /sk-(?:proj-|ant-)?[0-9A-Za-z_-]{16,}/g,
    },
    { name: 'GitHub Token', severity: 'critical', re: /gh[pousr]_[0-9A-Za-z]{20,}/g },
    { name: 'AWS Access Key', severity: 'critical', re: /AKIA[0-9A-Z]{16}/g },
    { name: 'Private Key PEM', severity: 'critical', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
    {
      name: 'Connection DSN Secret',
      severity: 'high',
      re: /(?:postgres|mysql|mongodb|redis):\/\/[^:\s]+:[^@\s]+@[^\s]+/gi,
    },
    {
      name: 'Bearer Token',
      severity: 'medium',
      re: /Authorization:\s*Bearer\s+[A-Za-z0-9._-]{16,}/gi,
    },
  ];

export function scanSecretsSafely(input?: {
  targetLabel?: string;
  textContent?: string;
  scanSubdir?: string;
}): DevSecretScanResult {
  const findings: DevSecretScanResult['findings'] = [];
  let scannedFilesCount = 0;

  const inspectText = (fileLabel: string, content: string) => {
    scannedFilesCount += 1;
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      for (const rule of SECRET_RULES) {
        rule.re.lastIndex = 0;
        const m = rule.re.exec(line);
        if (m) {
          const rawMatch = m[0];
          const maskedMatch =
            rawMatch.length > 8 ? `${rawMatch.slice(0, 4)}***${rawMatch.slice(-3)}` : '***';
          const maskedLine = maskSecretsInLogsAndText(line.trim()).masked.replace(
            rawMatch,
            maskedMatch
          );
          findings.push({
            file: fileLabel,
            line: idx + 1,
            rule: rule.name,
            maskedPreview: maskedLine.slice(0, 140),
            severity: rule.severity,
          });
        }
      }
    });
  };

  if (input?.textContent !== undefined) {
    inspectText(input.targetLabel || 'beillesztett-szöveg', String(input.textContent));
  } else {
    const startDir = resolveSafeWorkspaceSubpath(input?.scanSubdir || 'src');
    const walk = (dir: string, depth = 0) => {
      if (depth > 4 || scannedFilesCount >= 120) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const ent of entries) {
        if (['node_modules', 'dist', '.git', '.playwright-cli', 'backups'].includes(ent.name))
          continue;
        if (/^\.(?:state|secrets|env|login)/.test(ent.name)) continue;
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full, depth + 1);
        else if (/\.(ts|tsx|js|jsx|json|yml|yaml|md)$/.test(ent.name)) {
          const content = fs.readFileSync(full, 'utf8');
          if (content.length <= 200_000) {
            inspectText(path.relative(process.cwd(), full), content);
          }
        }
      }
    };
    if (fs.existsSync(startDir)) walk(startDir);
  }

  const result: DevSecretScanResult = {
    id: crypto.randomUUID(),
    targetLabel: input?.targetLabel || input?.scanSubdir || 'workspace/src',
    scannedFilesCount,
    findingsCount: findings.length,
    findings: findings.slice(0, 50),
    scannedAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.devSecretScans = [result, ...(s.devSecretScans || [])].slice(0, 20);
  });

  return result;
}

// ============================================================================
// F069: Egyszerű helyi CI a Pi-n (push-ra tesztfuttatás)
// ============================================================================

const ALLOWED_CI_COMMANDS: Record<string, { bin: string; args: string[] }> = {
  'npm run lint': { bin: 'npm', args: ['run', 'lint'] },
  'npm test': { bin: 'npm', args: ['test'] },
  'npm run build': { bin: 'npm', args: ['run', 'build'] },
  'bash scripts/check-hygiene.sh': { bin: 'bash', args: ['scripts/check-hygiene.sh'] },
};

export function upsertLocalCiPipeline(input: {
  id?: string;
  name: string;
  branch?: string;
  commands: string[];
  autoOnPush?: boolean;
  enabled?: boolean;
  webhookSecret?: string;
}): LocalCiPipeline {
  const cleanName = String(input.name || '').trim();
  if (!cleanName) throw new Error('CI folyamat neve kötelező.');
  const cmds = (input.commands || []).map((c) => c.trim()).filter(Boolean);
  if (cmds.length === 0) throw new Error('Legalább egy CI parancs szükséges.');
  for (const c of cmds) {
    if (!ALLOWED_CI_COMMANDS[c]) {
      throw new Error(
        `Csak előre engedélyezett helyi CI parancs adható meg: ${Object.keys(ALLOWED_CI_COMMANDS).join(', ')}`
      );
    }
  }

  const id = input.id?.trim() || crypto.randomUUID();
  if (input.webhookSecret?.trim()) {
    setNamedSecret(`local_ci_secret_${id}`, input.webhookSecret.trim());
  }
  const hasSecret = Boolean(getNamedSecret(`local_ci_secret_${id}`));

  let saved!: LocalCiPipeline;
  updateState((s) => {
    s.localCiPipelines = s.localCiPipelines || [];
    const idx = s.localCiPipelines.findIndex((p) => p.id === id);
    const prev = idx >= 0 ? s.localCiPipelines[idx] : undefined;
    saved = {
      id,
      name: cleanName,
      branch: String(input.branch || 'main').trim() || 'main',
      commands: cmds,
      autoOnPush: input.autoOnPush ?? prev?.autoOnPush ?? false,
      enabled: input.enabled ?? prev?.enabled ?? true,
      webhookSecretConfigured: hasSecret,
      lastRunAt: prev?.lastRunAt ?? null,
      lastStatus: prev?.lastStatus ?? 'never',
      lastOutput: prev?.lastOutput,
      createdAt: prev?.createdAt || new Date().toISOString(),
    };
    if (idx >= 0) s.localCiPipelines[idx] = saved;
    else s.localCiPipelines.unshift(saved);
  });
  return saved;
}

export function runLocalCiPipeline(
  pipelineId: string,
  opts?: { dryRun?: boolean; signatureHeader?: string; rawBody?: string }
): LocalCiPipeline {
  const s = getState();
  const pipeline = (s.localCiPipelines || []).find((p) => p.id === pipelineId);
  if (!pipeline) throw new Error('CI folyamat nem található.');

  const secret = getNamedSecret(`local_ci_secret_${pipeline.id}`);
  if (opts?.rawBody !== undefined && secret) {
    const sig = String(opts.signatureHeader || '').replace(/^sha256=/i, '');
    const expected = crypto.createHmac('sha256', secret).update(opts.rawBody).digest('hex');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new Error('Érvénytelen CI push webhook aláírás (HMAC-SHA256).');
    }
  }

  let status: LocalCiPipeline['lastStatus'] = 'passed';
  const outputs: string[] = [];

  if (opts?.dryRun) {
    outputs.push(`[DRY-RUN] CI parancsok (${pipeline.branch}): ${pipeline.commands.join(' && ')}`);
  } else {
    assertHostPermission('devtools:ci_run');
    for (const cmd of pipeline.commands) {
      const spec = ALLOWED_CI_COMMANDS[cmd];
      if (!spec) {
        status = 'failed';
        outputs.push(`Tiltott parancs: ${cmd}`);
        break;
      }
      const res = tryExec(spec.bin, spec.args, process.cwd(), 30_000);
      outputs.push(
        `$ ${cmd}\n${maskSecretsInLogsAndText(res.stdout || res.stderr).masked.slice(-1200)}`
      );
      if (!res.ok) {
        status = 'failed';
        break;
      }
    }
  }

  let updated!: LocalCiPipeline;
  updateState((draft) => {
    const target = (draft.localCiPipelines || []).find((p) => p.id === pipeline.id);
    if (target) {
      target.lastRunAt = new Date().toISOString();
      target.lastStatus = status;
      target.lastOutput = outputs.join('\n\n').slice(0, 4000);
      updated = target;
    }
  });
  return updated;
}

// ============================================================================
// F070: README / dokumentáció-vázlat generátor a kódból
// ============================================================================

export async function generateDocsDraftFromCode(input?: {
  targetDir?: string;
  rawSnippet?: string;
  moduleTitle?: string;
  useAiPolish?: boolean;
  invokeAi?: (prompt: string) => Promise<string>;
}): Promise<{
  title: string;
  scannedFiles: number;
  exportsFound: string[];
  routesFound: string[];
  markdownDraft: string;
}> {
  const exportsFound: string[] = [];
  const routesFound: string[] = [];
  let scannedFiles = 0;

  const extractFromSource = (content: string) => {
    for (const m of content.matchAll(
      /export\s+(?:async\s+)?(?:function|const|class|interface|type)\s+([a-zA-Z0-9_]+)/g
    )) {
      if (!exportsFound.includes(m[1])) exportsFound.push(m[1]);
    }
    for (const m of content.matchAll(
      /router\.(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]/g
    )) {
      const entry = `${m[1].toUpperCase()} ${m[2]}`;
      if (!routesFound.includes(entry)) routesFound.push(entry);
    }
  };

  if (input?.rawSnippet?.trim()) {
    scannedFiles = 1;
    extractFromSource(input.rawSnippet);
  } else {
    const dir = resolveSafeWorkspaceSubpath(input?.targetDir || 'server/devtools');
    if (fs.existsSync(dir)) {
      const stat = fs.statSync(dir);
      if (stat.isFile()) {
        scannedFiles = 1;
        extractFromSource(fs.readFileSync(dir, 'utf8'));
      } else {
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
          if (ent.isFile() && /\.(ts|tsx|js|jsx)$/.test(ent.name)) {
            scannedFiles += 1;
            extractFromSource(fs.readFileSync(path.join(dir, ent.name), 'utf8'));
          }
        }
      }
    }
  }

  const title = String(input?.moduleTitle || input?.targetDir || 'Modul Dokumentáció').trim();
  let markdownDraft = [
    `# ${title}`,
    '',
    `Automatikus kódelemzés alapján készült vázlat (**${scannedFiles}** vizsgált fájl).`,
    '',
    '## Exportált API és szimbólumok',
    ...(exportsFound.length > 0
      ? exportsFound.slice(0, 40).map((e) => `- \`${e}\``)
      : ['- Nem található exportált szimbólum.']),
    '',
    '## HTTP Végpontok',
    ...(routesFound.length > 0
      ? routesFound.slice(0, 40).map((r) => `- \`${r}\``)
      : ['- Nincs közvetlen Express útvonal ebben a nézetben.']),
  ].join('\n');

  if (input?.useAiPolish && (exportsFound.length > 0 || routesFound.length > 0)) {
    const prompt = `Egészítsd ki tömör magyar használati útmutatóval az alábbi automatikus kóddokumentációs vázlatot:\n${markdownDraft}`;
    try {
      const aiText = input.invokeAi
        ? await input.invokeAi(prompt)
        : (
            await invokeWithFailover({
              taskType: 'summarization',
              systemInstruction:
                'Műszaki dokumentátor vagy. Magyarul, Markdown formátumban válaszolj.',
              prompt,
              preset: 'precise',
            })
          ).text;
      if (aiText?.trim()) markdownDraft = aiText.trim();
    } catch {
      // keep deterministic markdown draft
    }
  }

  return {
    title,
    scannedFiles,
    exportsFound: exportsFound.slice(0, 60),
    routesFound: routesFound.slice(0, 60),
    markdownDraft,
  };
}
