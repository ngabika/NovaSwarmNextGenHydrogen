#!/usr/bin/env tsx
/**
 * Ú56 + Local Recovery: NovaSwarm Terminal CLI Bridge
 * Usage:
 *   novaswarm status
 *   novaswarm set-password [--generate] [--password <pw>]
 *   novaswarm remove-password [--yes]
 *   novaswarm reset-login-lock
 *   novaswarm autonomy-status
 *   novaswarm ollama-reselect
 *   novaswarm ask "<kérdés>"
 *   novaswarm mission "<cél>"
 *   novaswarm kanban
 *   novaswarm weather [város]
 *   novaswarm doctor
 *   novaswarm backup
 */
import crypto from 'node:crypto';
import readline from 'node:readline';
import { restoreEncryptedBackupArchive } from '../server/infra/externalBackup';
import { consumeOneTimeSetupCode, resetAllLoginLocks } from '../server/security/auth';
import {
  getDiscoveryDocument,
  openPairingWindow,
  runRemoteDoctor,
} from '../server/remote/remoteAccessEngine';
import {
  activateEmergencyLockdown,
  getTotalAutonomySummary,
  restoreSecuritySnapshot,
  unlockEmergencyLockdown,
} from '../server/security/totalAutonomy';
import {
  appendAuditLog,
  clearWebAuthPassword,
  getState,
  hasWebAuthPassword,
  normalizePasswordInput,
  setWebAuthPassword,
  updateState,
} from '../server/state/store';
import { reselectOllamaSuite } from '../server/system/ollamaSelector';
import { listPlatformMigrationsStatus, runPlatformMigrations } from '../server/platform/migrations';
import { buildExtendedOpenApiSpec } from '../server/platform/openapi';
import { listFeatureFlags, updateFeatureFlag } from '../server/platform/pluginManager';
import {
  exportVersionedConfiguration,
  runUnifiedDoctor,
} from '../server/platform/reliabilityAndDiagnostics';
import {
  buildAnonymizedDiagnosticBundle,
  inspectStorageWear,
  predictThermalAndUndervoltage,
  scanAndCleanDiskSpace,
} from '../server/infra/piOpsSuite';
import {
  detectDuplicatesAndContradictions,
  evaluateExpiringMemories,
  exportKnowledgeBundle,
} from '../server/memory/knowledgeSuite';
import {
  computeDetailedSecurityScore,
  runAttackSimulationSuite,
  runTempBackupRestoreVerification,
} from '../server/security/defensiveSuite';
import {
  applyRoutingPreset,
  getKeyHealthForecasts,
} from '../server/providers/modelIntelligenceSuite';
import {
  diagnoseRuleHealth,
  simulateLastWeekRules,
} from '../server/automation/automationStudioSuite';
import { runSmartHomeScene } from '../server/integrations/smartHomeStudioSuite';
import {
  runLanPortAudit,
  runLanSpeedtestWithTrend,
} from '../server/network/networkDiagnosticsSuite';
import {
  flushNotificationDigestQueue,
  isWithinQuietHours,
} from '../server/channels/communicationHubSuite';
import { detectConfigDrift, scanSecretsSafely } from '../server/devtools/devToolsSuite';
import { getDeadlineForecast, upsertGtdTask } from '../server/productivity/agendaSuite';
import {
  detectRecurringPriceHikes,
  evaluateMonthlyBudgets,
  FINANCE_NON_ADVISORY_NOTICE_HU,
  getIncomeExpenseAnalytics,
} from '../server/finance/personalFinanceSuite';
import {
  generateWeeklyWellnessSummary,
  getTodayHydrationSummary,
  HEALTH_NON_MEDICAL_NOTICE_HU,
  listFridgeAlerts,
} from '../server/wellness/healthLifestyleSuite';
import { getFlashcardStudyOverview } from '../server/learning/learningContentSuite';
import { scanPhotoCollectionWorkspace } from '../server/media/mediaCreativeSuite';
import {
  getHuHolidayAwareCalendar,
  getSolarAndAstronomyOverview,
} from '../server/travel/travelLocalSuite';
import {
  FAMILY_PRIVACY_NOTICE_HU,
  getFilteredFamilyOverviewForRole,
} from '../server/family/familyHomeSuite';
import { generateWeeklySalesReport } from '../server/business/businessSuite';
import { executeSqlQuerySafe } from '../server/data/dataAnalyticsSuite';
import { maskPersonalDataForExport } from '../server/office/documentOfficeSuite';
import { getAgentPerformanceCards } from '../server/agents/agentRolesCollabSuite';
import {
  buildPersonalDataInventory,
  detectAndMaskInboundPii,
} from '../server/security/privacyComplianceSuite';
import { analyzeCostEfficiencyAutopilot } from '../server/agents/advancedAutonomyLearningSuite';
import { buildSpokenDailySummary } from '../server/voice/voiceSpeechSuite';
import { createExpiringShareLink } from '../server/fileshare/fileShareSuite';
import {
  analyzeChangeImpact,
  getFeatureTestRegistry,
  runInstallerTestMatrix,
} from '../server/qa/testingQualitySuite';

const BASE_URL = (process.env.NOVASWARM_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const TOKEN = process.env.NOVASWARM_API_TOKEN || '';

async function callApi<T>(
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export function generateCliPassword(length = 18): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%^&*-_+=';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function cliSetOperatorPassword(
  rawPassword: string,
  actor = 'cli-set-password'
): {
  webAuthEnabled: boolean;
  webAuthHasPassword: boolean;
} {
  getState();
  const normalized = normalizePasswordInput(rawPassword);
  if (normalized.length < 12) {
    throw new Error('Az operátori jelszónak legalább 12 karakter hosszúnak kell lennie.');
  }
  setWebAuthPassword(normalized);
  consumeOneTimeSetupCode();
  const hasPw = hasWebAuthPassword();
  updateState((s) => {
    s.settings.webAuthHasPassword = hasPw;
    s.settings.webAuthEnabled = hasPw;
    s.settings.onboardingCompleted = true;
  });
  appendAuditLog({
    type: 'security',
    sourceAgentId: actor,
    sourceAgentName: 'Helyi CLI Jelszókezelő',
    message: 'Operátori webes jelszó beállítva / lecserélve helyi CLI paranccsal (LAN zár AKTÍV).',
    verifiedExecution: true,
  });
  return {
    webAuthEnabled: getState().settings.webAuthEnabled,
    webAuthHasPassword: hasPw,
  };
}

export function cliRemoveOperatorPassword(actor = 'cli-remove-password'): {
  webAuthEnabled: boolean;
  webAuthHasPassword: boolean;
} {
  getState();
  clearWebAuthPassword();
  updateState((s) => {
    s.settings.webAuthHasPassword = false;
    s.settings.webAuthEnabled = false;
  });
  appendAuditLog({
    type: 'security',
    sourceAgentId: actor,
    sourceAgentName: 'Helyi CLI Jelszókezelő',
    message:
      'Operátori webes jelszó eltávolítva helyi CLI paranccsal — jelszó nélküli LAN mód AKTÍV.',
    verifiedExecution: true,
    passwordlessMode: true,
  });
  return {
    webAuthEnabled: getState().settings.webAuthEnabled,
    webAuthHasPassword: hasWebAuthPassword(),
  };
}

export function cliResetLoginLocks(actor = 'cli-reset-login-lock'): { clearedCount: number } {
  getState();
  const clearedCount = resetAllLoginLocks(actor);
  return { clearedCount };
}

function readHiddenLineFromTty(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(
        new Error('Nem interaktív terminál — használd a --generate vagy --password kapcsolót.')
      );
      return;
    }
    process.stdout.write(prompt);
    const stdin = process.stdin;
    const prevRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let buf = '';
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(Boolean(prevRaw));
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(buf);
          return;
        }
        if (c === '\u0003') {
          stdin.setRawMode(Boolean(prevRaw));
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          reject(new Error('Megszakítva (Ctrl+C).'));
          return;
        }
        if (c === '\u007f' || c === '\b') {
          buf = buf.slice(0, -1);
          continue;
        }
        buf += c;
      }
    };
    stdin.on('data', onData);
  });
}

function askVisibleLine(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

async function main() {
  const [, , cmd = 'help', ...rest] = process.argv;
  const argText = rest.join(' ').trim();

  if (cmd === 'set-password') {
    let pw = '';
    let generated = false;
    if (rest.includes('--generate')) {
      pw = generateCliPassword(18);
      generated = true;
    } else {
      const idx = rest.indexOf('--password');
      if (idx >= 0 && rest[idx + 1] !== undefined) {
        pw = rest[idx + 1];
      } else if (process.env.NOVASWARM_NEW_PASSWORD) {
        pw = process.env.NOVASWARM_NEW_PASSWORD;
      } else {
        const p1 = await readHiddenLineFromTty('Új operátori jelszó (min. 12 karakter): ');
        const p2 = await readHiddenLineFromTty('Új operátori jelszó megerősítése: ');
        if (normalizePasswordInput(p1) !== normalizePasswordInput(p2)) {
          throw new Error('A két megadott jelszó nem egyezik.');
        }
        pw = p1;
      }
    }

    cliSetOperatorPassword(pw);
    if (generated) {
      console.log(`✅ Új generált operátori jelszó (mentsd el most, többé nem jelenik meg): ${pw}`);
    } else {
      console.log('✅ Operátori jelszó sikeresen beállítva (LAN WebUI zár aktív).');
    }
    return;
  }

  if (cmd === 'remove-password') {
    const confirmed = rest.includes('--yes') || rest.includes('-y');
    if (!confirmed) {
      const ans = await askVisibleLine(
        'Biztosan törlöd a webes jelszót (bárki elérheti a felületet a helyi hálózaton)? [i/N]: '
      );
      if (!/^[iy]/i.test(ans)) {
        console.log('Művelet megszakítva.');
        return;
      }
    }
    cliRemoveOperatorPassword();
    console.log('⚠️ Webes jelszó eltávolítva — a felület most jelszó nélküli LAN módban működik.');
    return;
  }

  if (cmd === 'reset-login-lock') {
    const out = cliResetLoginLocks();
    console.log(`🔓 Bejelentkezési zárak feloldva (${out.clearedCount} IP rekord törölve).`);
    return;
  }

  if (cmd === 'lockdown') {
    const reason = argText || 'CLI vészleállítás';
    getState();
    const localRes = await activateEmergencyLockdown('cli', reason);
    try {
      await callApi('/api/total-autonomy/lockdown', 'POST', { reason });
    } catch {
      // Server might be down or auth-protected; local state + lockfile already written
    }
    console.log(
      `🛑 VÉSZLEÁLLÍTÁS AKTIVÁLVA (CLI). Zárfájl: ${localRes.lockfilePath || 'állapotfájl'} | Megállított folyamatok: ${localRes.terminatedProcesses}`
    );
    return;
  }

  if (cmd === 'unlock') {
    const password = argText || process.env.NOVASWARM_PASSWORD || '';
    getState();
    const localRes = await unlockEmergencyLockdown({ password, actorLabel: 'cli-unlock' });
    if (!localRes.ok) {
      throw new Error(localRes.error || 'Vészleállítás feloldása sikertelen.');
    }
    try {
      await callApi('/api/total-autonomy/unlock', 'POST', { password });
    } catch {
      // ignore if server not running
    }
    console.log('✅ Vészleállítás (LOCKDOWN) feloldva hitelesített tulajdonosi jelszóval.');
    return;
  }

  if (cmd === 'restore-security') {
    const steps = Math.max(1, Number(rest[0] || 1) || 1);
    getState();
    const localRes = restoreSecuritySnapshot(steps, 'cli');
    try {
      await callApi('/api/total-autonomy/restore', 'POST', { stepsBack: steps });
    } catch {
      // ignore if server offline or unreachable
    }
    if (!localRes.ok) {
      throw new Error(localRes.message);
    }
    console.log(`♻️ ${localRes.message}`);
    return;
  }

  if (cmd === 'autonomy-status') {
    getState();
    const summary = getTotalAutonomySummary();
    console.log(`Totális autonómia: ${summary.totalAutonomyEnabled ? 'AKTÍV' : 'KI'}`);
    console.log(`Vészleállítás: ${summary.lockdownActive ? 'AKTÍV' : 'KI'}`);
    console.log(
      `Audit lánc: ${summary.guarantees.appendOnlyAudit.chainValid ? 'ÉP' : 'SÉRÜLT'} (${summary.guarantees.appendOnlyAudit.entriesCount} sor)`
    );
    console.log(`Biztonsági mentések: ${summary.guarantees.securityRestore.snapshotsCount} db`);
    return;
  }

  if (cmd === 'pair') {
    const qr = openPairingWindow({ requestedRole: 'operator' });
    console.log('Párosítási ablak megnyitva (5 perc, egyszer használatos token):');
    console.log(JSON.stringify(qr, null, 2));
    return;
  }

  if (cmd === 'remote') {
    const sub = rest[0] || 'doctor';
    if (sub === 'doctor') {
      const report = runRemoteDoctor();
      console.log(`Remote Doctor: ${report.overall.toUpperCase()} — ${report.summary}`);
      for (const chk of report.checks) {
        const icon = chk.status === 'green' ? '✓' : chk.status === 'yellow' ? '!' : '✗';
        console.log(`  [${icon}] ${chk.label}: ${chk.detail}`);
        if (chk.fix) console.log(`      Javaslat: ${chk.fix}`);
      }
      return;
    }
    if (sub === 'status') {
      console.log(JSON.stringify(getDiscoveryDocument(), null, 2));
      return;
    }
    console.log('Használat: novaswarm remote [doctor | status]');
    return;
  }

  if (cmd === 'status') {
    const data = await callApi<{
      state: {
        settings: {
          instanceName: string;
          primaryProvider: string;
          ollamaModel: string;
          dailySpendUsd: number;
          killSwitchActive: boolean;
        };
        agents: Array<{ active: boolean; isSupervisor?: boolean }>;
        kanban: Array<{ status: string; archived?: boolean }>;
        memories: Array<unknown>;
      };
      hardware: { cpuLoadPercent: number; ramPercent: number; temperatureCelsius: number | null };
    }>('/api/state');
    const s = data.state;
    const hw = data.hardware;
    console.log(`NovaSwarm (${s.settings.instanceName})`);
    console.log(
      `  Ágensek: ${s.agents.filter((a) => a.active && !a.isSupervisor).length} aktív (+1 Felügyelő)`
    );
    console.log(`  Szolgáltató: ${s.settings.primaryProvider} | Ollama: ${s.settings.ollamaModel}`);
    console.log(
      `  CPU: ${hw.cpuLoadPercent}% | RAM: ${hw.ramPercent}% | Hőfok: ${hw.temperatureCelsius ?? 'N/A'}°C`
    );
    console.log(
      `  Kanban: ${s.kanban.filter((c) => !c.archived).length} kártya | Memória: ${s.memories.length} db`
    );
    console.log(
      `  Napi költés: $${s.settings.dailySpendUsd.toFixed(4)} | KillSwitch: ${s.settings.killSwitchActive ? 'AKTÍV' : 'Ki'}`
    );
    return;
  }

  if (cmd === 'ask') {
    if (!argText) throw new Error('Használat: novaswarm ask "<kérdés>"');
    const out = await callApi<{
      coordinatorReply: { senderName: string; content: string; modelUsed?: string };
    }>('/api/chat/send', 'POST', { content: argText });
    console.log(
      `[${out.coordinatorReply.senderName} · ${out.coordinatorReply.modelUsed || 'auto'}]\n${out.coordinatorReply.content}`
    );
    return;
  }

  if (cmd === 'mission') {
    if (!argText) throw new Error('Használat: novaswarm mission "<cél>"');
    const out = await callApi<{
      mission: {
        status: string;
        goal: string;
        steps: Array<{ title: string; status: string }>;
        finalSummary?: string;
      };
    }>('/api/missions', 'POST', { goal: argText });
    console.log(`Küldetés (${out.mission.status}): ${out.mission.goal}`);
    for (const st of out.mission.steps) {
      console.log(`  - [${st.status}] ${st.title}`);
    }
    if (out.mission.finalSummary) console.log(`\n${out.mission.finalSummary}`);
    return;
  }

  if (cmd === 'kanban') {
    const data = await callApi<{
      state: {
        kanban: Array<{
          id: string;
          title: string;
          status: string;
          priority?: string;
          archived?: boolean;
        }>;
      };
    }>('/api/state');
    const cards = data.state.kanban.filter((c) => !c.archived);
    if (cards.length === 0) {
      console.log('A Kanban tábla üres.');
      return;
    }
    for (const c of cards) {
      console.log(`[${c.status.toUpperCase()} · ${c.priority || 'medium'}] ${c.title} (${c.id})`);
    }
    return;
  }

  if (cmd === 'weather') {
    const q = argText ? `?location=${encodeURIComponent(argText)}` : '';
    const w = await callApi<{
      ok: boolean;
      location: string;
      temperatureC?: number;
      condition?: string;
      windKmh?: number;
      error?: string;
    }>(`/api/weather${q}`);
    if (!w.ok) throw new Error(w.error || 'Időjárás hiba');
    console.log(`${w.location}: ${w.temperatureC}°C · ${w.condition} · Szél: ${w.windKmh} km/h`);
    return;
  }

  if (cmd === 'doctor') {
    try {
      const out = await callApi<{
        overallOk?: boolean;
        uptimeSummary: string;
        healedActions: string[];
        warnings: string[];
        selfTest?: {
          passedCount: number;
          totalCount: number;
          checks: Array<{ name: string; ok: boolean; detail: string }>;
        };
        recommendations?: string[];
      }>('/api/system/doctor', 'POST');
      console.log(
        `NovaSwarm Doctor (${out.overallOk === false ? 'FIGYELEM' : 'RENDBEN'} · ${out.uptimeSummary})`
      );
      if (out.selfTest) {
        console.log(`  Önteszt: ${out.selfTest.passedCount}/${out.selfTest.totalCount}`);
        for (const c of out.selfTest.checks) {
          console.log(`    ${c.ok ? '[OK]' : '[HIBA]'} ${c.name}: ${c.detail}`);
        }
      }
      for (const h of out.healedActions) console.log(`  [JAVÍTVA] ${h}`);
      for (const w of out.warnings) console.log(`  [FIGYELEM] ${w}`);
      for (const r of out.recommendations || []) console.log(`  [JAVASLAT] ${r}`);
      return;
    } catch {
      getState();
      const out = await runUnifiedDoctor();
      console.log(`[Offline mód] NovaSwarm Doctor (${out.overallOk ? 'RENDBEN' : 'FIGYELEM'})`);
      console.log(`  Önteszt: ${out.selfTest.passedCount}/${out.selfTest.totalCount}`);
      for (const c of out.selfTest.checks) {
        console.log(`    ${c.ok ? '[OK]' : '[HIBA]'} ${c.name}: ${c.detail}`);
      }
      for (const r of out.recommendations) console.log(`  [JAVASLAT] ${r}`);
      return;
    }
  }

  if (cmd === 'flags') {
    const [flagId, stageArg, pctArg] = rest;
    getState();
    if (flagId && stageArg) {
      const stage = stageArg === 'on' || stageArg === 'beta' ? stageArg : 'off';
      const pct = pctArg !== undefined ? Number(pctArg) : undefined;
      const updated = updateFeatureFlag(flagId, { stage, rolloutPct: pct });
      console.log(
        `Feature flag frissítve: ${updated.id} -> ${updated.stage} (${updated.rolloutPct}%)`
      );
      return;
    }
    for (const f of listFeatureFlags()) {
      console.log(`${f.id}: ${f.stage} (${f.rolloutPct}%) — ${f.description || ''}`);
    }
    return;
  }

  if (cmd === 'plugins') {
    getState();
    const s = getState();
    const installed = s.platformPlugins || [];
    const pending = s.pluginPendingApprovals || [];
    console.log(`Telepített modulok: ${installed.length} | Jóváhagyásra vár: ${pending.length}`);
    for (const p of installed) {
      console.log(
        `  [${p.enabled ? 'BE' : 'KI'}] ${p.name} (${p.id} v${p.version}, ${p.riskLevel})`
      );
    }
    for (const p of pending) {
      console.log(`  [VÁR] ${p.name} (${p.id}, ${p.sourceOrigin})`);
    }
    return;
  }

  if (cmd === 'migrate') {
    const dryRun = rest.includes('--dry-run');
    const out = runPlatformMigrations({ dryRun });
    console.log(
      `SQLite migrációk (${dryRun ? 'szimuláció' : 'alkalmazva'}): ${out.ok ? 'RENDBEN' : 'HIBA'}`
    );
    for (const r of listPlatformMigrationsStatus()) {
      console.log(`  v${r.version} ${r.name}: ${r.status} (${r.checksum})`);
    }
    return;
  }

  if (cmd === 'openapi') {
    console.log(JSON.stringify(buildExtendedOpenApiSpec(), null, 2));
    return;
  }

  if (cmd === 'config-export') {
    getState();
    console.log(JSON.stringify(exportVersionedConfiguration(), null, 2));
    return;
  }

  if (cmd === 'backup') {
    const out = await callApi<{ backup: { id: string; fileName: string; sizeBytes: number } }>(
      '/api/system/backup',
      'POST'
    );
    console.log(`Mentés elkészült: ${out.backup.fileName} (${out.backup.sizeBytes} byte)`);
    return;
  }

  if (cmd === 'ollama-reselect') {
    const noPull = rest.includes('--no-pull');
    const noBench = rest.includes('--no-benchmark');
    try {
      const out = await callApi<{
        hardware: {
          arch: string;
          cpuCores: number;
          ramTotalMb: number;
          ramFreeMb: number;
          gpuName: string;
          gpuVramMb: number;
          storageKind: string;
        };
        selection: {
          tierLabel: string;
          mainModel: string;
          fastModel: string;
          codeModel: string;
          embeddingModel: string;
          visionModel: string | null;
          numCtx: number;
          keepAlive: string;
          singleModelMutex: boolean;
          sdCardSparingMode: boolean;
        };
        cleanupSuggestions: string[];
        pulledModels: string[];
        pendingPullModels: string[];
        benchmark?: { tokensPerSec: number; latencyMs: number } | null;
      }>('/api/providers/ollama/reselect', 'POST', {
        pullMissing: !noPull,
        runBenchmark: !noBench,
        checkRemoteRegistry: true,
      });
      console.log(
        `Hardver tier: ${out.selection.tierLabel} (${out.hardware.arch}, ${out.hardware.cpuCores} mag, ${out.hardware.ramFreeMb}/${out.hardware.ramTotalMb} MB RAM, GPU=${out.hardware.gpuName} ${out.hardware.gpuVramMb} MB, tároló=${out.hardware.storageKind})`
      );
      console.log(
        `Kiválasztott modellek -> Fő: ${out.selection.mainModel} | Gyors: ${out.selection.fastModel} | Kód: ${out.selection.codeModel} | Embed: ${out.selection.embeddingModel}${out.selection.visionModel ? ` | Látás: ${out.selection.visionModel}` : ''}`
      );
      console.log(
        `Hangolás -> num_ctx=${out.selection.numCtx} | keep_alive=${out.selection.keepAlive} | egy-modell mutex=${out.selection.singleModelMutex ? 'BE' : 'KI'} | Pi SD-kímélő=${out.selection.sdCardSparingMode ? 'BE' : 'KI'}`
      );
      if (out.pulledModels.length > 0)
        console.log(`Letöltött modellek: ${out.pulledModels.join(', ')}`);
      if (out.pendingPullModels.length > 0)
        console.log(
          `Függőben lévő letöltések (offline/később): ${out.pendingPullModels.join(', ')}`
        );
      if (out.benchmark)
        console.log(
          `Benchmark: ${out.benchmark.tokensPerSec} tok/s (${out.benchmark.latencyMs}ms)`
        );
      for (const s of out.cleanupSuggestions) console.log(`  [TAKARÍTÁS] ${s}`);
      return;
    } catch {
      getState();
      const out = await reselectOllamaSuite({
        pullMissing: !noPull,
        runBenchmark: !noBench,
        checkRemoteRegistry: true,
      });
      console.log(`[Offline mód] Hardver tier: ${out.selection.tierLabel}`);
      console.log(
        `Kiválasztott modellek -> Fő: ${out.selection.mainModel} | Gyors: ${out.selection.fastModel} | Kód: ${out.selection.codeModel} | Embed: ${out.selection.embeddingModel}`
      );
      if (out.pendingPullModels.length > 0)
        console.log(`Függőben lévő letöltések: ${out.pendingPullModels.join(', ')}`);
      if (out.benchmark)
        console.log(
          `Benchmark: ${out.benchmark.tokensPerSec} tok/s (${out.benchmark.latencyMs}ms)`
        );
      for (const s of out.cleanupSuggestions) console.log(`  [TAKARÍTÁS] ${s}`);
      return;
    }
  }

  if (cmd === 'restore-backup') {
    const fileFlagIdx = rest.indexOf('--file');
    const filePath =
      fileFlagIdx >= 0 ? rest[fileFlagIdx + 1] : rest.find((r) => !r.startsWith('--'));
    const pwFlagIdx = rest.indexOf('--password');
    let pw =
      (pwFlagIdx >= 0 ? rest[pwFlagIdx + 1] : '') || process.env.NOVASWARM_BACKUP_PASSWORD || '';
    if (!filePath) {
      throw new Error('Használat: novaswarm restore-backup --file <útvonal> [--password <jelszó>]');
    }
    if (!pw) {
      pw = await readHiddenLineFromTty('Titkosítási jelszó: ');
    }
    const out = restoreEncryptedBackupArchive(filePath, pw);
    console.log(
      `Mentés sikeresen visszaállítva (${out.restoredAt}): ${out.agentCount} ágens, ${out.memoryCount} memória.`
    );
    return;
  }

  if (cmd === 'security-score') {
    getState();
    const out = computeDetailedSecurityScore();
    console.log(
      `Biztonsági pontszám: ${out.score}/100 (${out.grade}) · Kockázat: ${out.overallRisk}`
    );
    for (const it of out.items) {
      console.log(
        `  [${it.enabled ? 'OK' : 'HIÁNYZIK'}][${it.riskLevel}] ${it.label} — ${it.detail}`
      );
    }
    return;
  }

  if (cmd === 'attack-sim') {
    getState();
    const run = runAttackSimulationSuite({ trigger: 'manual' });
    console.log(`Támadásszimuláció (${run.id}): ${run.blockedCount}/${run.totalProbes} blokkolva`);
    for (const p of run.probes) {
      console.log(`  [${p.blocked ? 'BLOKKOLVA' : 'ÁTJUTOTT'}] ${p.name}: ${p.detail}`);
    }
    return;
  }

  if (cmd === 'backup-test') {
    getState();
    const res = runTempBackupRestoreVerification();
    console.log(
      `Temp visszaállítási próba: ${res.ok ? 'SIKERES' : 'HIBA'} (${res.archiveBytes} B, ${res.durationMs} ms)`
    );
    if (res.error) console.log(`  Hiba: ${res.error}`);
    return;
  }

  if (cmd === 'pi-ops') {
    getState();
    const storage = inspectStorageWear();
    const thermal = predictThermalAndUndervoltage();
    const clean = scanAndCleanDiskSpace({ applyCleanup: false });
    console.log(
      `Tárhely állapot: ${storage.overallHealth} (smartctl=${storage.smartctlInstalled ? 'igen' : 'nem'})`
    );
    for (const d of storage.devices) {
      console.log(
        `  ${d.mountpoint} (${d.device}): ${d.usedPct}% (${d.usedGb}/${d.totalGb} GB) — ${d.note}`
      );
    }
    console.log(`Hőmérséklet / Feszültség [${thermal.riskLevel}]: ${thermal.summary}`);
    console.log(`Lemez tisztítási javaslat: ${clean.message}`);
    return;
  }

  if (cmd === 'diag-bundle') {
    getState();
    console.log(JSON.stringify(await buildAnonymizedDiagnosticBundle(), null, 2));
    return;
  }

  if (cmd === 'memory-check') {
    getState();
    const exp = evaluateExpiringMemories();
    const conf = detectDuplicatesAndContradictions();
    console.log(
      `Memória ellenőrzés: ${exp.expiredFacts.length} lejárt tény, ${exp.staleMemories.length} elévült memória, ${conf.length} ütközés/duplikátum.`
    );
    return;
  }

  if (cmd === 'memory-export') {
    getState();
    const format = rest.includes('--markdown') ? 'markdown' : 'json';
    const out = exportKnowledgeBundle({ format });
    console.log(out.payload);
    return;
  }

  if (cmd === 'model-preset') {
    getState();
    const mode = rest[0] as 'eco' | 'balanced' | 'max_quality' | undefined;
    if (mode !== 'eco' && mode !== 'balanced' && mode !== 'max_quality') {
      throw new Error('Használat: novaswarm model-preset <eco|balanced|max_quality>');
    }
    const out = applyRoutingPreset(mode);
    console.log(out.summary);
    console.log(`Szolgáltatói sorrend: ${out.providerOrder.join(' -> ')}`);
    return;
  }

  if (cmd === 'key-forecast') {
    getState();
    const forecasts = getKeyHealthForecasts();
    console.log(`Kulcs-egészség előrejelzés (${forecasts.length} kulcs):`);
    for (const f of forecasts) {
      console.log(
        `  [${f.status}] ${f.provider}/${f.label}: ${f.dailyRequests}/${f.dailyLimit} napi | ${f.recommendation}`
      );
    }
    return;
  }

  if (cmd === 'goal-tree') {
    const goals = getState().goalTrees || [];
    console.log(`Célfák (${goals.length}):`);
    for (const g of goals) {
      console.log(`  [${g.status || 'pending'} · ${g.progressPercent}%] ${g.title} (${g.horizon})`);
    }
    return;
  }

  if (cmd === 'rule-health') {
    getState();
    const diag = diagnoseRuleHealth();
    console.log(
      `Szabály-egészség: ${diag.healthyCount}/${diag.totalRules} egészséges, ${diag.warningsCount} figyelmeztetés.`
    );
    for (const item of diag.items) {
      console.log(`  [${item.status}] ${item.ruleName}: ${item.detail}`);
    }
    return;
  }

  if (cmd === 'rule-sim') {
    getState();
    const sim = simulateLastWeekRules();
    console.log(
      `7 napos szabály-szimuláció: ${sim.totalRulesEvaluated} szabály, ${sim.totalSimulatedTriggers} becsült indítás.`
    );
    for (const r of sim.perRule) {
      console.log(`  ${r.ruleName}: ${r.simulatedHits} találat — ${r.estimatedImpact}`);
    }
    return;
  }

  if (cmd === 'smart-scene') {
    getState();
    const sceneId = rest[0] || 'scene-morning';
    const dryRun = !rest.includes('--live');
    const out = await runSmartHomeScene(sceneId, { dryRun });
    console.log(out.summary);
    for (const a of out.executedActions) {
      console.log(`  [${a.ok ? 'OK' : 'HIBA'}] ${a.target} -> ${a.action}: ${a.detail}`);
    }
    return;
  }

  if (cmd === 'lan-audit') {
    getState();
    const targetHost = rest[0] || '127.0.0.1';
    const rep = await runLanPortAudit({ targetHost });
    console.log(rep.summary);
    for (const p of rep.openPorts) {
      console.log(`  TCP/${p.port} (${p.service})${p.warningNote ? ` — ${p.warningNote}` : ''}`);
    }
    return;
  }

  if (cmd === 'speedtest-trend') {
    getState();
    const rec = await runLanSpeedtestWithTrend();
    console.log(
      `Sebességmérés (${rec.source}): Ping=${rec.pingMs}ms | Letöltés=${rec.downloadMbps} Mbps | Feltöltés=${rec.uploadMbps} Mbps | Trend=${rec.trendDirection}`
    );
    return;
  }

  if (cmd === 'digest-flush') {
    getState();
    const res = await flushNotificationDigestQueue();
    console.log(
      `Digest ürítve (${res.flushedCount} tétel, Telegram=${res.deliveredToTelegram ? 'igen' : 'helyi'}):\n${res.digestSummary}`
    );
    return;
  }

  if (cmd === 'comms-status') {
    const s = getState();
    const quiet = isWithinQuietHours();
    const pending = (s.notificationQueue || []).filter((n) => !n.dispatched).length;
    console.log(
      `Kommunikációs központ: Csendes órák=${s.settings.quietHoursEnabled ? `${s.settings.quietHoursStart}-${s.settings.quietHoursEnd} (${quiet ? 'AKTÍV' : 'inaktív'})` : 'KI'} | Naptár meghívók=${s.settings.calendarInviteEnabled ? 'BE' : 'KI'} | Digest várólista=${pending} | Topic útvonalak=${(s.telegramTopicRoutes || []).length} | Gyorsgombok=${(s.telegramQuickButtons || []).length}`
    );
    return;
  }

  if (cmd === 'dev-audit') {
    getState();
    const drift = detectConfigDrift();
    const secrets = scanSecretsSafely({ scanSubdir: 'src' });
    console.log(
      `DevTools Audit: Konfig-eltérés=${drift.driftCount} kulcs (${drift.checkedKeysCount} vizsgálva) | Titokvizsgálat=${secrets.findingsCount} találat (${secrets.scannedFilesCount} fájl)`
    );
    for (const d of drift.items.slice(0, 10)) {
      console.log(
        `  [DRIFT:${d.status}] ${d.key}: várt=${d.expectedPreview} vs. aktuális=${d.actualPreview}`
      );
    }
    for (const f of secrets.findings.slice(0, 10)) {
      console.log(`  [${f.severity}] ${f.file}:${f.line} (${f.rule}) -> ${f.maskedPreview}`);
    }
    return;
  }

  if (cmd === 'gtd') {
    getState();
    if (rest[0] === 'add' && rest.slice(1).join(' ').trim()) {
      const task = upsertGtdTask({
        title: rest.slice(1).join(' ').trim(),
        bucket: 'next_actions',
        source: 'ui',
      });
      console.log(`✅ GTD feladat hozzáadva: ${task.title} (${task.id})`);
      return;
    }
    const open = (getState().gtdTasks || []).filter((t) => t.status === 'open');
    const forecast = getDeadlineForecast();
    console.log(`GTD Napirend: ${open.length} nyitott feladat | ${forecast.riskSummary}`);
    for (const t of open.slice(0, 15)) {
      console.log(
        `  [${t.priority} · ${t.bucket}] ${t.title}${t.dueAt ? ` (határidő: ${t.dueAt.slice(0, 10)})` : ''}`
      );
    }
    return;
  }

  if (cmd === 'finance-summary') {
    getState();
    const analytics = getIncomeExpenseAnalytics();
    const budgets = evaluateMonthlyBudgets();
    const hikes = detectRecurringPriceHikes();
    console.log(`ℹ️ ${FINANCE_NON_ADVISORY_NOTICE_HU}`);
    console.log(
      `Havi mérleg: Bevétel=${analytics.totalIncomeHuf} Ft | Kiadás=${analytics.totalExpenseHuf} Ft | Egyenleg=${analytics.netSavingsHuf} Ft (${analytics.savingsRatePct}%)`
    );
    console.log(
      `Havi keretek (${budgets.length}): ${budgets.map((b) => `${b.category}=${b.usedPct}%`).join(', ') || 'nincs'}`
    );
    console.log(`Áremelkedés jelzések: ${hikes.length} db`);
    return;
  }

  if (cmd === 'health-summary') {
    getState();
    const hydration = getTodayHydrationSummary();
    const weekly = generateWeeklyWellnessSummary();
    const alerts = listFridgeAlerts().filter((a) => a.alertLevel !== 'fresh');
    console.log(`ℹ️ ${HEALTH_NON_MEDICAL_NOTICE_HU}`);
    console.log(
      `Mai hidratáció: ${hydration.totalWaterMl}/${hydration.waterTargetMl} ml (${hydration.waterProgressPct}%) | Kalória: ${hydration.totalCaloriesKcal}/${hydration.calorieTargetKcal} kcal`
    );
    console.log(
      `Heti jóléti átlag: Alvás=${weekly.avgSleepHours}ó | Lépés=${weekly.avgSteps} | Edzés=${weekly.workoutSessionsCount} alk. (${weekly.totalWorkoutMinutes} perc) | Lejáró kamra/hűtő tételek=${alerts.length}`
    );
    return;
  }

  if (cmd === 'study-due') {
    getState();
    const study = getFlashcardStudyOverview();
    console.log(
      `Tanulás (SM-2): Összes kártya=${study.totalCards} | Esedékes ma=${study.dueNowCount} | Elsajátítva=${study.masteredCount}`
    );
    for (const c of study.dueCards.slice(0, 10)) {
      console.log(`  [${c.intervalDays}d] ${c.front} -> ${c.back}`);
    }
    return;
  }

  if (cmd === 'media-dedupe') {
    getState();
    const dir = rest[0] || '.';
    const rep = scanPhotoCollectionWorkspace({ relativeDir: dir, dryRun: true });
    console.log(
      `Média duplikátum-ellenőrzés (${rep.scannedRoot}, dry-run): ${rep.totalFiles} képfájl | ${rep.duplicateGroups.length} duplikátum-csoport`
    );
    for (const grp of rep.duplicateGroups.slice(0, 10)) {
      console.log(
        `  [SHA:${grp.sha256.slice(0, 10)}] (${grp.sizeBytes} B): ${grp.files.join(', ')}`
      );
    }
    return;
  }

  if (cmd === 'travel-brief') {
    getState();
    const hol = getHuHolidayAwareCalendar();
    const astro = getSolarAndAstronomyOverview();
    console.log(
      `Utazás & Helyi (${hol.year}): Ma=${hol.todayIsHoliday ? `Ünnepnap (${hol.todayHolidayName})` : hol.todayIsWorkday ? 'Munkanap' : 'Hétvége'} | Hosszú hétvégék=${hol.longWeekends.length} db`
    );
    console.log(
      `Napkelte=${astro.sunriseLocalHHMM} | Napnyugta=${astro.sunsetLocalHHMM} (${astro.daylightHours} óra) | Hold=${astro.moonPhaseNameHu} (${astro.moonIlluminationPct}%)`
    );
    return;
  }

  if (cmd === 'family-overview') {
    getState();
    const roleArg = rest[0] as 'owner' | 'adult' | 'kid' | 'guest' | undefined;
    const ov = getFilteredFamilyOverviewForRole(roleArg);
    console.log(`ℹ️ ${FAMILY_PRIVACY_NOTICE_HU}`);
    console.log(
      `Család & Otthon [${ov.activeRole}${ov.restrictedView ? ', korlátozott' : ''}]: Feladatok=${ov.calendarTasks.length} | Házi=${ov.homework.length} | Bevásárlás=${ov.shoppingList.items.length} | Garanciák=${ov.warranties.length}`
    );
    return;
  }

  if (cmd === 'business-summary') {
    getState();
    const rep = generateWeeklySalesReport();
    console.log(rep.summaryMarkdown);
    return;
  }

  if (cmd === 'data-query') {
    getState();
    const sql = rest.join(' ').trim() || "SELECT name, type FROM sqlite_master WHERE type='table'";
    const res = executeSqlQuerySafe(sql);
    if (res.blocked || res.error) {
      console.log(`SQL eredmény [blokkolt=${res.blocked}]: ${res.error}`);
    } else {
      console.log(`SQL eredmény (${res.rowCount} sor, ${res.durationMs}ms):`);
      console.log(JSON.stringify(res.previewRows.slice(0, 10), null, 2));
    }
    return;
  }

  if (cmd === 'office-tools') {
    const st = getState();
    const sample = rest.join(' ').trim();
    if (sample) {
      const masked = maskPersonalDataForExport(sample);
      console.log(`PII Maszkolás (${masked.totalRedacted} találat): ${masked.maskedText}`);
    } else {
      console.log(
        `Irodai Suite: PDF munkák=${st.pdfJobs?.length ?? 0} | Sablonok=${st.documentTemplates?.length ?? 0} | Archívum=${st.archivedDocuments?.length ?? 0} | QR/Vonalkód=${st.barcodeQrRecords?.length ?? 0}`
      );
    }
    return;
  }

  if (cmd === 'integrations-status') {
    const st = getState();
    const eps = st.integrationEndpoints || [];
    console.log(
      `Integrációk Hub: ${eps.length} végpont | MQTT üzenet=${st.mqttMessages?.length ?? 0} | Zigbee=${st.zigbeeDevices?.length ?? 0} | Monitoring=${st.monitoringTargets?.length ?? 0}`
    );
    for (const ep of eps) {
      console.log(`  - [${ep.kind}] ${ep.name}: ${ep.lastStatus} (${ep.baseUrl})`);
    }
    return;
  }

  if (cmd === 'agent-roles') {
    const st = getState();
    const cards = getAgentPerformanceCards();
    console.log(
      `Ágens-szerepkörök: Sablonok=${st.agentRoleTemplates?.length ?? 0} | Csapatok=${st.agentTeamTemplates?.length ?? 0} | Viták=${st.agentDebateSessions?.length ?? 0}`
    );
    for (const c of cards) {
      console.log(
        `  - ${c.agentName} (${c.role}): ${c.totalRuns} futás · ${c.successRatePct}% siker · $${c.dailySpendUsd}`
      );
    }
    return;
  }

  if (cmd === 'privacy-audit') {
    getState();
    const sample = rest.join(' ').trim();
    if (sample) {
      const masked = detectAndMaskInboundPii(sample);
      console.log(`Bejövő PII szűrő (${masked.totalRedacted} találat): ${masked.maskedText}`);
    } else {
      const inv = buildPersonalDataInventory();
      console.log(
        `Adatvédelmi leltár: ${inv.totalRecords} rekord (~${Math.round(inv.totalEstimatedBytes / 1024)} KB)`
      );
      for (const item of inv.items) {
        console.log(
          `  - ${item.category}: ${item.recordCount} db (${item.encryptedAtRest ? 'titkosított' : 'normál'})`
        );
      }
    }
    return;
  }

  if (cmd === 'autonomy-insights') {
    const st = getState();
    const advices = analyzeCostEfficiencyAutopilot();
    console.log(
      `Haladó Autonómia: Szokás-javaslatok=${st.habitRuleSuggestions?.length ?? 0} | Öngyógyítás=${st.selfHealingProposals?.length ?? 0} | Checkpointok=${st.taskCheckpoints?.length ?? 0} | Költség-javaslatok=${advices.length}`
    );
    for (const adv of advices) {
      console.log(
        `  - [${adv.status}] ${adv.taskCategory}: ${adv.currentModel} -> ${adv.recommendedModel} (~$${adv.estimatedDailySavingsUsd}/nap)`
      );
    }
    return;
  }

  if (cmd === 'voice-brief') {
    getState();
    const sum = buildSpokenDailySummary({ playHostSpeaker: rest.includes('--speak') });
    console.log(
      `${sum.headline} (~${sum.durationEstimateSec} mp | quiet=${sum.suppressedByQuietHours ? 'BE' : 'KI'}):`
    );
    console.log(sum.spokenText);
    return;
  }

  if (cmd === 'share-file') {
    getState();
    const relPath = rest[0] || 'README.md';
    const link = createExpiringShareLink({
      kind: 'workspace_file',
      label: `CLI Megosztás: ${relPath}`,
      relativePath: relPath,
      ttlMinutes: 60,
      maxDownloads: 5,
    });
    console.log(
      `Ideiglenes link létrehozva: ${link.shareUrl} (lejár: ${link.expiresAt}, max=${link.maxDownloads})`
    );
    return;
  }

  if (cmd === 'qa-registry') {
    const reg = getFeatureTestRegistry();
    console.log(
      `Funkció-önteszt jegyzék: ${reg.readyCount}/${reg.totalCount} kész (${reg.coveragePct}%)`
    );
    for (const item of reg.items.slice(-15)) {
      console.log(`  [${item.status}] ${item.featureId} (${item.testId}) -> ${item.testFile}`);
    }
    return;
  }

  if (cmd === 'qa-impact') {
    const files = rest.length > 0 ? rest : ['server/qa/testingQualitySuite.ts'];
    const impact = analyzeChangeImpact(files);
    console.log(`Változás-hatás (${impact.changedFiles.join(', ')}):`);
    console.log(`  Érintett tesztek: ${impact.impactedTests.join(', ') || 'nincs'}`);
    console.log(`  Érintett funkciók: ${impact.impactedFeatureIds.join(', ') || 'nincs'}`);
    return;
  }

  if (cmd === 'qa-matrix') {
    getState();
    const matrix = runInstallerTestMatrix();
    console.log(`Telepítő tesztmátrix: ${matrix.passedCells}/${matrix.totalCells} sikeres`);
    for (const cell of matrix.cells) {
      console.log(
        `  [${cell.passed ? 'OK' : 'HIBA'}] ${cell.authMode} x ${cell.archProfile} (port=${cell.port}): ${cell.checksSummary}`
      );
    }
    return;
  }

  if (cmd === 'config') {
    const sub = rest[0] || 'list';
    const key = rest[1];
    const rawVal = rest.slice(2).join(' ');
    const s = getState();
    const settings = s.settings as unknown as Record<string, unknown>;
    if (sub === 'get') {
      if (!key) throw new Error('Használat: novaswarm config get <kulcs>');
      if (!(key in settings)) throw new Error(`Ismeretlen beállítási kulcs: ${key}`);
      console.log(JSON.stringify(settings[key], null, 2));
      return;
    }
    if (sub === 'set') {
      if (!key) throw new Error('Használat: novaswarm config set <kulcs> <érték>');
      if (
        key === 'lockdownActive' ||
        key === 'totalAutonomyEnabled' ||
        key === 'operatorPasswordHash'
      ) {
        throw new Error(
          `A(z) ${key} beállítás csak a dedikált biztonsági parancsokkal módosítható.`
        );
      }
      let parsed: unknown = rawVal;
      if (rawVal === 'true') parsed = true;
      else if (rawVal === 'false') parsed = false;
      else if (rawVal === 'null') parsed = null;
      else if (rawVal !== '' && !Number.isNaN(Number(rawVal))) parsed = Number(rawVal);
      else {
        try {
          parsed = JSON.parse(rawVal);
        } catch {
          parsed = rawVal;
        }
      }
      const { updateState } = await import('../server/state/store');
      updateState((draft) => {
        (draft.settings as unknown as Record<string, unknown>)[key] = parsed;
      });
      console.log(`OK: ${key} = ${JSON.stringify(parsed)}`);
      return;
    }
    console.log(`Elérhető beállítási kulcsok (${Object.keys(settings).length} db):`);
    for (const k of Object.keys(settings).sort()) {
      console.log(`  ${k}`);
    }
    return;
  }

  console.log(`NovaSwarm CLI (Cél: ${BASE_URL})`);
  console.log(
    'Parancsok: status | config <list|get|set> | set-password [--generate] | remove-password [--yes] | reset-login-lock | autonomy-status | ollama-reselect | lockdown [ok] | unlock <jelszó> | restore-security [lépés] | ask "<szöveg>" | mission "<cél>" | kanban | weather [város] | doctor | flags [id off|beta|on] | plugins | migrate [--dry-run] | openapi | config-export | backup | restore-backup --file <fájl> | security-score | attack-sim | backup-test | pi-ops | diag-bundle | memory-check | memory-export [--markdown] | model-preset <eco|balanced|max_quality> | key-forecast | goal-tree | rule-health | rule-sim | smart-scene [id] [--live] | lan-audit <rfc1918-ip> | speedtest-trend | digest-flush | comms-status | dev-audit | gtd [add <cím>] | finance-summary | health-summary | study-due | media-dedupe [mappa] | travel-brief | family-overview [role] | business-summary | data-query [sql] | office-tools [szöveg] | integrations-status | agent-roles | privacy-audit [szöveg] | autonomy-insights | voice-brief [--speak] | share-file <útvonal> | qa-registry | qa-impact <fájl...> | qa-matrix'
  );
}

const isMain = Boolean(process.argv[1] && process.argv[1].endsWith('novaswarm-cli.ts'));
if (isMain) {
  main().catch((err) => {
    console.error('HIBA:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
