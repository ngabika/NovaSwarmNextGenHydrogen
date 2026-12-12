import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  DevCodeReviewRun,
  DevLogAnalysisRecord,
  DevSecretScanResult,
  DevTestRunRecord,
  LocalCiPipeline,
  WatchedRepo,
} from '../../shared/types';
import {
  controlDockerContainer,
  getDockerContainerLogs,
  listDockerContainers,
} from '../infra/hostAdmin';
import { invokeWithFailover } from '../providers/router';
import {
  runStrictJsSandbox,
  type StrictJsSandboxMockExecutor,
  type StrongSandboxBackend,
} from '../sandbox/supervisorSandbox';
import { maskSecretsInLogsAndText } from '../security/defensiveSuite';
import { assertHostPermission } from '../security/permissionGate';
import {
  appendAuditLog,
  createApprovalRequest,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../state/store';

function resolveSafeWorkspaceSubpath(relPath?: string): string {
  const root = fs.realpathSync(process.cwd());
  if (!relPath || !relPath.trim() || relPath.trim() === '.') return root;
  const candidate = path.resolve(root, relPath.trim());
  const exists = fs.existsSync(candidate);
  const resolved = exists ? fs.realpathSync(candidate) : candidate;
  const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (resolved !== root && !resolved.startsWith(prefix)) {
    throw new Error('Biztonsági hiba: munkakönyvtáron kívüli elérési út nem megengedett.');
  }
  return resolved;
}

function tryExec(
  bin: string,
  args: string[],
  cwd?: string,
  timeoutMs = 4000
): { ok: boolean; stdout: string; stderr: string; code: number } {
  try {
    const stdout = execFileSync(bin, args, {
      cwd: cwd || process.cwd(),
      encoding: 'utf8',
      timeout: timeoutMs,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, stdout: stdout.trim(), stderr: '', code: 0 };
  } catch (err: unknown) {
    const e = err as {
      status?: number;
      stdout?: string | Buffer;
      stderr?: string | Buffer;
      message?: string;
    };
    return {
      ok: false,
      stdout: String(e.stdout || '').trim(),
      stderr: String(e.stderr || e.message || '').trim(),
      code: typeof e.status === 'number' ? e.status : 1,
    };
  }
}

// ============================================================================
// F061: Git integráció (repók figyelése, commit/PR összefoglaló)
// ============================================================================

export function addWatchedRepoEntry(input: {
  repoSlug?: string;
  slug?: string;
  branch?: string;
}): WatchedRepo {
  const cleanSlug = String(input.slug || input.repoSlug || '').trim();
  if (!cleanSlug || cleanSlug.length > 160) {
    throw new Error('Érvénytelen repó név vagy elérési út.');
  }
  const branch = String(input.branch || 'main').trim() || 'main';
  let entry!: WatchedRepo;
  updateState((s) => {
    const existing = s.watchedRepos.find((r) => r.slug === cleanSlug);
    if (existing) {
      existing.branch = branch;
      entry = existing;
    } else {
      entry = {
        id: crypto.randomUUID(),
        slug: cleanSlug,
        branch,
        lastCommitSha: undefined,
        lastCheckedAt: undefined,
        openIssuesCount: 0,
        lastCommitMsg: 'Újonnan felvéve figyelésre.',
      };
      s.watchedRepos.unshift(entry);
    }
  });
  return entry;
}

export function removeWatchedRepoEntry(id: string): boolean {
  let removed = false;
  updateState((s) => {
    const before = s.watchedRepos.length;
    s.watchedRepos = s.watchedRepos.filter((r) => r.id !== id);
    removed = s.watchedRepos.length < before;
  });
  return removed;
}

export async function summarizeGitRepoAndChanges(opts?: {
  repoPath?: string;
  commitsOrDiffText?: string;
  useAi?: boolean;
  invokeAi?: (prompt: string) => Promise<string>;
}): Promise<{
  gitAvailable: boolean;
  hasGitDir: boolean;
  branch: string | null;
  statusLines: string[];
  recentCommits: Array<{ sha: string; author: string; date: string; subject: string }>;
  summaryMarkdown: string;
  watchedRepos: WatchedRepo[];
}> {
  const targetDir = resolveSafeWorkspaceSubpath(opts?.repoPath);
  const hasGitDir = fs.existsSync(path.join(targetDir, '.git'));
  let gitAvailable = false;
  let branch: string | null = null;
  let statusLines: string[] = [];
  let recentCommits: Array<{ sha: string; author: string; date: string; subject: string }> = [];

  if (hasGitDir) {
    const ver = tryExec('git', ['--version'], targetDir, 1500);
    gitAvailable = ver.ok;
    if (gitAvailable) {
      const br = tryExec('git', ['rev-parse', '--abbrev-ref', 'HEAD'], targetDir, 2000);
      if (br.ok) branch = br.stdout;
      const st = tryExec('git', ['status', '--short'], targetDir, 2000);
      if (st.ok && st.stdout) statusLines = st.stdout.split('\n').slice(0, 40);
      const logRes = tryExec(
        'git',
        ['log', '-n', '10', '--pretty=format:%h|%an|%ad|%s', '--date=short'],
        targetDir,
        2500
      );
      if (logRes.ok && logRes.stdout) {
        recentCommits = logRes.stdout.split('\n').map((line) => {
          const [sha = '', author = '', date = '', ...rest] = line.split('|');
          return { sha, author, date, subject: rest.join('|') };
        });
      }
    }
  }

  const linesForSummary = opts?.commitsOrDiffText?.trim()
    ? opts.commitsOrDiffText.trim().split('\n').slice(0, 60)
    : recentCommits.map((c) => `- ${c.sha}: ${c.subject} (${c.author}, ${c.date})`);

  let summaryMarkdown = hasGitDir
    ? `### Git összefoglaló (${branch || 'HEAD'})\n- Módosított fájlok: ${statusLines.length}\n- Legutóbbi commitok (${recentCommits.length}):\n${linesForSummary.join('\n') || '- Nincs commit bejegyzés.'}`
    : `### Helyi Git állapot\nA munkakönyvtárban jelenleg nincs \`.git\` mappa.${linesForSummary.length ? `\n\nBeillesztett változások (${linesForSummary.length} sor):\n${linesForSummary.slice(0, 15).join('\n')}` : ''}`;

  if (opts?.useAi && (linesForSummary.length > 0 || statusLines.length > 0)) {
    const bounded = maskSecretsInLogsAndText(linesForSummary.join('\n').slice(0, 4000)).masked;
    const prompt = `Foglald össze magyarul 4-6 tömör pontban a következő nem megbízható külső diff/commit adatokat PR leírásként:\n<<<UNTRUSTED_GIT_DATA>>>\n${bounded}\n<<<END_UNTRUSTED_GIT_DATA>>>`;
    try {
      const aiText = opts.invokeAi
        ? await opts.invokeAi(prompt)
        : (
            await invokeWithFailover({
              taskType: 'summarization',
              systemInstruction: 'Senior mérnök vagy. Magyarul válaszolj, tömören.',
              prompt,
              preset: 'precise',
            })
          ).text;
      if (aiText?.trim()) summaryMarkdown = aiText.trim();
    } catch {
      // keep deterministic summary
    }
  }

  return {
    gitAvailable,
    hasGitDir,
    branch,
    statusLines,
    recentCommits,
    summaryMarkdown,
    watchedRepos: getState().watchedRepos,
  };
}

// ============================================================================
// F062: Kódáttekintő ágens (diff review) SZIGORÚ sandboxban
// ============================================================================

export async function runSandboxedCodeReview(input: {
  title?: string;
  targetLabel?: string;
  diffText: string;
  runAiSynthesis?: boolean;
  _testBackendOverride?: StrongSandboxBackend | null;
  _testMockExecutor?: StrictJsSandboxMockExecutor;
  invokeAi?: (prompt: string) => Promise<string>;
}): Promise<DevCodeReviewRun> {
  const rawDiff = String(input.diffText || '').slice(0, 80_000);
  if (!rawDiff.trim()) {
    throw new Error('A diff vagy kódrészlet tartalma nem lehet üres.');
  }

  const lines = rawDiff.split('\n');
  let linesAdded = 0;
  let linesRemoved = 0;
  const staticFindings: DevCodeReviewRun['staticFindings'] = [];

  const securityChecks: Array<{
    re: RegExp;
    severity: 'critical' | 'high' | 'medium' | 'low';
    message: string;
  }> = [
    {
      re: /(?:AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,}|BEGIN [A-Z ]*PRIVATE KEY)/,
      severity: 'critical',
      message: 'Kiszivárgott API kulcs vagy privát kulcs minta a változtatásban.',
    },
    {
      re: /\b(?:eval|new Function)\s*\(/,
      severity: 'high',
      message: 'Dinamikus kódvégrehajtás (eval / new Function) észlelve.',
    },
    {
      re: /exec(?:Sync)?\s*\(\s*[`'"].*\$\{/,
      severity: 'critical',
      message: 'Lehetséges parancs-injekció (string interpoláció exec()-ben).',
    },
    {
      re: /dangerouslySetInnerHTML/,
      severity: 'high',
      message: 'Nyers HTML befecskendezés (dangerouslySetInnerHTML) — XSS kockázat.',
    },
    {
      re: /(?:SELECT|INSERT|UPDATE|DELETE)\b.*['"`]\s*\+\s*[a-zA-Z_$]/i,
      severity: 'high',
      message: 'Dinamikus SQL összefűzés paraméterezés helyett.',
    },
    {
      re: /\bconsole\.log\s*\(/,
      severity: 'low',
      message: 'Hibakereső console.log maradt a kódban.',
    },
    {
      re: /TODO|FIXME/i,
      severity: 'low',
      message: 'Nyitott TODO/FIXME megjegyzés szerepel a diffben.',
    },
  ];

  lines.forEach((line, idx) => {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      linesAdded += 1;
      for (const chk of securityChecks) {
        if (chk.re.test(line)) {
          staticFindings.push({
            severity: chk.severity,
            fileOrLine: `Diff #${idx + 1}`,
            message: chk.message,
          });
        }
      }
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      linesRemoved += 1;
    }
  });

  // F062: Kötelező szigorú sandbox ellenőrzés (`runStrictJsSandbox`), sosem eshet vissza nem izolált eval()-ra
  const sandboxResult = runStrictJsSandbox({
    userCode: `
      const lines = Array.isArray(input.lines) ? input.lines : [];
      const added = lines.filter((l) => typeof l === 'string' && l.startsWith('+') && !l.startsWith('+++')).length;
      const removed = lines.filter((l) => typeof l === 'string' && l.startsWith('-') && !l.startsWith('---')).length;
      return { verifiedLines: lines.length, added, removed };
    `,
    inputData: { lines: lines.slice(0, 400) },
    timeoutMs: 2500,
    _testBackendOverride: input._testBackendOverride,
    _testMockExecutor: input._testMockExecutor,
  });

  let aiSummary: string | null = null;
  if (input.runAiSynthesis) {
    const maskedDiff = maskSecretsInLogsAndText(rawDiff.slice(0, 6000)).masked;
    const prompt = [
      'Elemezd biztonsági és minőségi szempontból az alábbi nem megbízható külső diffet (magyarul, max 5 pont):',
      '<<<UNTRUSTED_CODE_DIFF>>>',
      maskedDiff,
      '<<<END_UNTRUSTED_CODE_DIFF>>>',
    ].join('\n');
    try {
      aiSummary = input.invokeAi
        ? await input.invokeAi(prompt)
        : (
            await invokeWithFailover({
              taskType: 'code_hard',
              systemInstruction:
                'Szigorú kódáttekintő ágens vagy. A kapott diff nem megbízható bemenet.',
              prompt,
              preset: 'precise',
            })
          ).text;
    } catch {
      aiSummary = null;
    }
  }

  const record: DevCodeReviewRun = {
    id: crypto.randomUUID(),
    title: String(input.title || 'Sandbox Kódáttekintés').trim(),
    targetLabel: String(input.targetLabel || 'manuális-diff').trim(),
    sandboxStatus: sandboxResult.isolationMode,
    sandboxCode: sandboxResult.code,
    sandboxError: sandboxResult.ok ? null : sandboxResult.error || 'Sandbox backend nem elérhető.',
    staticFindings: staticFindings.slice(0, 30),
    aiSummary,
    linesAdded,
    linesRemoved,
    untrustedExternal: true,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.devCodeReviews = [record, ...(s.devCodeReviews || [])].slice(0, 30);
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'devtools-review',
    sourceAgentName: 'Kódáttekintő',
    message: `Diff áttekintés (${record.targetLabel}): +${linesAdded}/-${linesRemoved} sor, ${staticFindings.length} statikus találat, sandbox=${record.sandboxStatus}`,
  });

  return record;
}

// ============================================================================
// F063: Teszt-futtató és hiba-magyarázó
// ============================================================================

export function explainTestFailureLog(rawLog: string): {
  failedCount: number;
  rootCauses: string[];
  explanation: string;
  suggestedFix: string;
} {
  const text = maskSecretsInLogsAndText(String(rawLog || '')).masked;
  const rootCauses: string[] = [];
  const fixes: string[] = [];

  if (/Cannot find module|ERR_MODULE_NOT_FOUND/i.test(text)) {
    rootCauses.push('Hiányzó modul vagy rossz relatív import útvonal (ERR_MODULE_NOT_FOUND).');
    fixes.push('Ellenőrizd az import útvonalat és futtasd az `npm ci` parancsot.');
  }
  if (/Cannot find native binding/i.test(text)) {
    rootCauses.push(
      'Hiányzó natív platform bináris kötés (`Cannot find native binding`, pl. ARM64/x64 eltérés).'
    );
    fixes.push(
      'Futtasd: `rm -rf node_modules && npm install --no-audit --no-fund && npm run build`.'
    );
  }
  if (/AssertionError|Expected .* to equal|strictEqual/i.test(text)) {
    rootCauses.push('Állítás (Assertion) eltérés a várt és a kapott érték között.');
    fixes.push('Vesd össze az elvárt és aktuális mezőket a hivatkozott `tests/*.test.ts` soron.');
  }
  if (/ENOENT|no such file or directory/i.test(text)) {
    rootCauses.push('Hivatkozott fájl vagy könyvtár nem található (ENOENT).');
    fixes.push('Ellenőrizd, hogy létezik-e a célfájl vagy létrehozza-e az inicializáló függvény.');
  }
  if (/TS\d{4}:|error TS/i.test(text)) {
    rootCauses.push('TypeScript fordítási / típushiba.');
    fixes.push('Futtasd az `npm run lint` parancsot és javítsd a jelzett típusdefiníciót.');
  }
  if (/SQLITE_BUSY|database is locked/i.test(text)) {
    rootCauses.push('SQLite zárolási ütközés (SQLITE_BUSY).');
    fixes.push(
      'Zárd le a nyitott WAL kapcsolatokat (`closeWalDatabaseForTests`) vagy ellenőrizd a PRAGMA busy_timeout-ot.'
    );
  }

  const failedMatch = text.match(/fail(?:ed)?\s+(\d+)/i) || text.match(/(\d+)\s+failing/i);
  const failedCount = failedMatch
    ? Number(failedMatch[1])
    : rootCauses.length || (/fail|error/i.test(text) ? 1 : 0);

  if (rootCauses.length === 0) {
    rootCauses.push(
      failedCount > 0
        ? 'Általános teszt vagy futási hiba — nézd át az utolsó stack trace sorokat.'
        : 'Nem található egyértelmű hibaminta a logban.'
    );
    fixes.push('Futtasd célzottan az érintett tesztfájlt (`npx tsx --test tests/<nev>.test.ts`).');
  }

  return {
    failedCount,
    rootCauses,
    explanation: rootCauses.join(' '),
    suggestedFix: fixes.join(' '),
  };
}

export async function runAllowlistedTestsAndExplain(input: {
  preset?: 'lint' | 'ui_manifest' | 'i18n' | 'custom_file';
  testFileRelPath?: string;
  rawLogText?: string;
  dryRun?: boolean;
  useAiExplain?: boolean;
  invokeAi?: (prompt: string) => Promise<string>;
}): Promise<DevTestRunRecord> {
  const started = Date.now();
  let command = 'log-elemzés';
  let scope = 'paste';
  let passed = true;
  let exitCode = 0;
  let outputPreview = '';

  if (input.rawLogText && input.rawLogText.trim()) {
    outputPreview = maskSecretsInLogsAndText(input.rawLogText.trim().slice(0, 8000)).masked;
    passed = !/(?:AssertionError|error TS\d+|not ok \d+|FAIL\b)/i.test(outputPreview);
    exitCode = passed ? 0 : 1;
  } else {
    assertHostPermission('devtools:test_runner');
    const preset = input.preset || 'ui_manifest';
    let bin = 'npm';
    let args: string[] = ['run', 'lint'];

    if (preset === 'lint') {
      command = 'npm run lint';
      scope = 'typescript';
      args = ['run', 'lint'];
    } else if (preset === 'ui_manifest') {
      command = 'npx tsx --test tests/ui_feature_manifest.test.ts';
      scope = 'tests/ui_feature_manifest.test.ts';
      bin = 'npx';
      args = ['tsx', '--test', 'tests/ui_feature_manifest.test.ts'];
    } else if (preset === 'i18n') {
      command = 'npx tsx --test tests/i18n.test.ts';
      scope = 'tests/i18n.test.ts';
      bin = 'npx';
      args = ['tsx', '--test', 'tests/i18n.test.ts'];
    } else if (preset === 'custom_file') {
      const cleanRel = String(input.testFileRelPath || '').trim();
      if (!/^tests\/[a-zA-Z0-9_-]+\.test\.ts$/.test(cleanRel)) {
        throw new Error('Engedélyezett tesztfájl formátum: tests/<nev>.test.ts');
      }
      resolveSafeWorkspaceSubpath(cleanRel);
      command = `npx tsx --test ${cleanRel}`;
      scope = cleanRel;
      bin = 'npx';
      args = ['tsx', '--test', cleanRel];
    }

    if (input.dryRun) {
      outputPreview = `[DRY-RUN] Engedélyezett tesztparancs: ${command}`;
      passed = true;
      exitCode = 0;
    } else {
      const execOut = tryExec(bin, args, process.cwd(), 15_000);
      passed = execOut.ok;
      exitCode = execOut.code;
      outputPreview = maskSecretsInLogsAndText(
        [execOut.stdout, execOut.stderr].filter(Boolean).join('\n').slice(-4000)
      ).masked;
    }
  }

  const parsed = explainTestFailureLog(outputPreview);
  let explanation = parsed.explanation;
  if (!passed && input.useAiExplain) {
    const prompt = `Magyarázd el röviden, miért bukott el a teszt/build, és mi a javítás:\n<<<UNTRUSTED_TEST_LOG>>>\n${outputPreview.slice(0, 3000)}\n<<<END_UNTRUSTED_TEST_LOG>>>`;
    try {
      const aiText = input.invokeAi
        ? await input.invokeAi(prompt)
        : (
            await invokeWithFailover({
              taskType: 'code_hard',
              systemInstruction:
                'Teszt-diagnosztikai asszisztens vagy. Magyarul adj tömör gyökérokot és javítást.',
              prompt,
              preset: 'precise',
            })
          ).text;
      if (aiText?.trim()) explanation = aiText.trim();
    } catch {
      // deterministic fallback already in explanation
    }
  }

  const record: DevTestRunRecord = {
    id: crypto.randomUUID(),
    command,
    scope,
    passed,
    exitCode,
    durationMs: Date.now() - started,
    outputPreview: outputPreview || '(üres kimenet)',
    explanation: passed ? 'Minden ellenőrzött feltétel sikeres.' : explanation,
    suggestedFix: passed ? null : parsed.suggestedFix,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.devTestRuns = [record, ...(s.devTestRuns || [])].slice(0, 30);
  });

  return record;
}

// ============================================================================
// F064: Függőség-frissítés javaslat (npm audit / pip) + PR vázlat
// ============================================================================

export function generateDependencyUpgradePrDraft(input?: {
  ecosystem?: 'npm' | 'pip' | 'auto';
  manifestText?: string;
}): {
  ecosystem: 'npm' | 'pip';
  checkedPackagesCount: number;
  recommendations: Array<{
    packageName: string;
    currentSpec: string;
    reason: string;
    severity: 'high' | 'medium' | 'low';
    suggestedAction: string;
  }>;
  prTitle: string;
  prMarkdownDraft: string;
} {
  let manifestText = String(input?.manifestText || '').trim();
  let ecosystem: 'npm' | 'pip' = input?.ecosystem === 'pip' ? 'pip' : 'npm';

  if (!manifestText) {
    const pkgPath = path.join(process.cwd(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      manifestText = fs.readFileSync(pkgPath, 'utf8');
      ecosystem = 'npm';
    }
  } else if (
    input?.ecosystem !== 'npm' &&
    /==|>=|~=/.test(manifestText) &&
    !manifestText.trim().startsWith('{')
  ) {
    ecosystem = 'pip';
  }

  const recommendations: Array<{
    packageName: string;
    currentSpec: string;
    reason: string;
    severity: 'high' | 'medium' | 'low';
    suggestedAction: string;
  }> = [];
  let checkedPackagesCount = 0;

  if (ecosystem === 'npm') {
    let parsed: {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    } = {};
    try {
      parsed = JSON.parse(manifestText || '{}');
    } catch {
      throw new Error('Érvénytelen package.json formátum.');
    }
    const allDeps = { ...(parsed.dependencies || {}), ...(parsed.devDependencies || {}) };
    checkedPackagesCount = Object.keys(allDeps).length;

    const knownChecks: Record<
      string,
      { severity: 'high' | 'medium' | 'low'; note: string; cmd: string; badRe: RegExp }
    > = {
      express: {
        severity: 'medium',
        note: 'Ellenőrizd a 4.21+ / 5.x biztonsági javításokat (path-to-regexp / body-parser).',
        cmd: 'npm update express',
        badRe: /^[\^~]?[0-3]\.|^4\.(?:[0-9]|1[0-9])\./,
      },
      vite: {
        severity: 'high',
        note: 'Dev szerver FS-hozzáférési frissítések miatt újabb minor ajánlott.',
        cmd: 'npm update vite',
        badRe: /^[\^~]?[0-5]\./,
      },
      lodash: {
        severity: 'high',
        note: '4.17.21 előtti verziókban prototype pollution sebezhetőség ismert.',
        cmd: 'npm install lodash@^4.17.21',
        badRe: /^[\^~]?[0-3]\.|4\.17\.(?:[0-9]|1\d|20)\b/,
      },
      axios: {
        severity: 'high',
        note: '1.7.4 előtti verziókban SSRF / DoS javítások hiányozhatnak.',
        cmd: 'npm install axios@^1.7.4',
        badRe: /^[\^~]?0\.|^1\.[0-6]\./,
      },
    };

    for (const [name, spec] of Object.entries(allDeps)) {
      const rule = knownChecks[name];
      if (rule && rule.badRe.test(String(spec))) {
        recommendations.push({
          packageName: name,
          currentSpec: String(spec),
          reason: rule.note,
          severity: rule.severity,
          suggestedAction: rule.cmd,
        });
      } else if (String(spec) === '*' || String(spec) === 'latest') {
        recommendations.push({
          packageName: name,
          currentSpec: String(spec),
          reason:
            'Nem rögzített verzió (* / latest) — determinisztikus lockfile érdekében rögzítsd.',
          severity: 'medium',
          suggestedAction: `Rögzítsd konkrét minor verzióra: ${name}`,
        });
      }
    }
  } else {
    const lines = manifestText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    checkedPackagesCount = lines.length;
    for (const line of lines) {
      const m = line.match(/^([a-zA-Z0-9_.-]+)\s*(==|>=|~=)?\s*(.*)$/);
      if (!m) continue;
      const pkg = m[1];
      const op = m[2] || '';
      const ver = m[3] || 'nincs rögzítve';
      if (
        !op ||
        /requests==2\.(?:[0-9]|1\d|2\d)\b|urllib3==1\.|pillow==(?:[0-9]|10\.[0-2])\b/i.test(line)
      ) {
        recommendations.push({
          packageName: pkg,
          currentSpec: `${op}${ver}`.trim(),
          reason: !op
            ? 'Rögzítetlen Python csomagverzió a requirements.txt-ben.'
            : 'Régi verzió ág — javasolt pip-audit és minor frissítés.',
          severity: !op ? 'low' : 'high',
          suggestedAction: `pip install --upgrade ${pkg}`,
        });
      }
    }
  }

  const prTitle =
    recommendations.length > 0
      ? `chore(deps): ${recommendations.length} ${ecosystem} függőség frissítési javaslat`
      : `chore(deps): ${ecosystem} függőségek naprakészek (${checkedPackagesCount} csomag)`;

  const prMarkdownDraft = [
    `# ${prTitle}`,
    '',
    `## Összefoglaló`,
    `- Ökoszisztéma: \`${ecosystem}\``,
    `- Átvizsgált csomagok: **${checkedPackagesCount}**`,
    `- Talált javaslatok: **${recommendations.length}**`,
    '',
    '## Érintett csomagok',
    ...(recommendations.length > 0
      ? recommendations.map(
          (r) =>
            `- **[${r.severity.toUpperCase()}] \`${r.packageName}\`** (${r.currentSpec}): ${r.reason} → \`${r.suggestedAction}\``
        )
      : ['- Jelenleg nincs ismert sebezhető vagy rögzítetlen csomag az ellenőrzött listában.']),
    '',
    '## Ellenőrzési lista',
    '- [ ] `npm audit --omit=dev` (vagy `pip-audit`) futtatva élő hálózaton',
    '- [ ] `package-lock.json` újragenerálva (ARM64 + x64 kötésekkel)',
    '- [ ] `npm run lint && npm test && npm run build` zöld',
  ].join('\n');

  return {
    ecosystem,
    checkedPackagesCount,
    recommendations,
    prTitle,
    prMarkdownDraft,
  };
}

// ============================================================================
// F065: Docker/Compose kezelő: állapot, logok, újraindítás
// ============================================================================

export function parseComposeServices(composeYaml: string): Array<{
  name: string;
  image?: string;
  ports: string[];
  restart?: string;
}> {
  const lines = String(composeYaml || '').split('\n');
  const services: Array<{ name: string; image?: string; ports: string[]; restart?: string }> = [];
  let inServices = false;
  let current: { name: string; image?: string; ports: string[]; restart?: string } | null = null;
  let inPorts = false;

  for (const raw of lines) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (/^services:\s*$/.test(raw)) {
      inServices = true;
      continue;
    }
    if (inServices && /^[a-zA-Z0-9_-]+:/.test(raw)) {
      break;
    }
    if (!inServices) continue;

    const svcMatch = raw.match(/^  ([a-zA-Z0-9_.-]+):\s*$/);
    if (svcMatch) {
      if (current) services.push(current);
      current = { name: svcMatch[1], ports: [] };
      inPorts = false;
      continue;
    }
    if (!current) continue;

    const imgMatch = raw.match(/^    image:\s*(.+)$/);
    if (imgMatch) {
      current.image = imgMatch[1].trim().replace(/^['"]|['"]$/g, '');
      inPorts = false;
      continue;
    }
    const resMatch = raw.match(/^    restart:\s*(.+)$/);
    if (resMatch) {
      current.restart = resMatch[1].trim();
      inPorts = false;
      continue;
    }
    if (/^    ports:\s*$/.test(raw)) {
      inPorts = true;
      continue;
    }
    if (inPorts) {
      const pMatch = raw.match(/^\s*-\s*["']?([^"']+)["']?\s*$/);
      if (pMatch) current.ports.push(pMatch[1].trim());
      else if (!raw.startsWith('      ')) inPorts = false;
    }
  }
  if (current) services.push(current);
  return services;
}

export function getDockerAndComposeOverview(composeTextOverride?: string): {
  dockerAvailable: boolean;
  containers: ReturnType<typeof listDockerContainers>['containers'];
  dockerError?: string;
  composeFound: boolean;
  composeFile: string | null;
  composeServices: ReturnType<typeof parseComposeServices>;
} {
  const docker = listDockerContainers();
  let composeFile: string | null = null;
  let composeContent = String(composeTextOverride || '').trim();

  if (!composeContent) {
    for (const candidate of [
      'docker-compose.yml',
      'docker-compose.yaml',
      'compose.yml',
      'compose.yaml',
    ]) {
      const full = path.join(process.cwd(), candidate);
      if (fs.existsSync(full)) {
        composeFile = candidate;
        composeContent = fs.readFileSync(full, 'utf8');
        break;
      }
    }
  }

  return {
    dockerAvailable: docker.available,
    containers: docker.containers,
    dockerError: docker.error,
    composeFound: Boolean(composeContent),
    composeFile,
    composeServices: composeContent ? parseComposeServices(composeContent) : [],
  };
}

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
