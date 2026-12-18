import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NovaSwarmState, ReliabilityRun, ReliabilitySample } from '../../shared/types';
import { appendAuditLog, getState, updateState, verifyAuditLogChain } from '../state/store';
import { createBackupPoint } from '../system/ops/part1';

export type BudgetLevel = 'ok' | 'warning' | 'stop';

export function evaluateBudgetLevel(spendUsd: number, limitUsd: number): BudgetLevel {
  if (!(limitUsd > 0)) return 'ok';
  const ratio = spendUsd / limitUsd;
  if (ratio >= 1) return 'stop';
  if (ratio >= 0.8) return 'warning';
  return 'ok';
}

export function isScheduledBackupDue(
  schedule: string | undefined,
  lastBackupAt: string | null | undefined,
  now = new Date()
): boolean {
  const intervalMs =
    schedule === 'daily'
      ? 24 * 3600_000
      : schedule === 'weekly'
        ? 7 * 24 * 3600_000
        : schedule === 'monthly'
          ? 30 * 24 * 3600_000
          : 0;
  if (!intervalMs) return false;
  const last = lastBackupAt ? Date.parse(lastBackupAt) : 0;
  return !Number.isFinite(last) || last <= 0 || now.getTime() - last >= intervalMs;
}

export function appVersion(): string {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(
        path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json'),
        'utf8'
      )
    ) as {
      version?: string;
    };
    return pkg.version || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function buildReliabilitySample(
  state: NovaSwarmState,
  now = new Date(),
  version = appVersion()
): ReliabilitySample {
  const spend = Number(state.settings.dailySpendUsd || 0);
  const limit = Number(state.settings.dailyCostLimitUsd || 0);
  const since = now.getTime() - 24 * 3600_000;
  const errorCount24h = (state.auditLogs || []).filter((entry) => {
    const at = Date.parse(entry.timestamp || '');
    return (
      Number.isFinite(at) &&
      at >= since &&
      /(SIKERTELEN|HIBA|error|failed)/i.test(entry.message || '')
    );
  }).length;
  return {
    at: now.toISOString(),
    ok: true,
    version,
    dailySpendUsd: spend,
    dailyLimitUsd: limit,
    budgetLevel: evaluateBudgetLevel(spend, limit),
    memories: (state.memories || []).length,
    kanbanCards: (state.kanban || []).filter((card) => !card.archived).length,
    auditEntries: (state.auditLogs || []).length,
    errorCount24h,
  };
}

export function formatReliabilityReport(
  state: NovaSwarmState,
  now = new Date(),
  audit: { valid: boolean; checkedEntries: number } = verifyAuditLogChain()
): string {
  const run = state.reliabilityRun;
  const spend = Number(state.settings.dailySpendUsd || 0);
  const limit = Number(state.settings.dailyCostLimitUsd || 0);
  const level = evaluateBudgetLevel(spend, limit);
  const levelText =
    level === 'stop'
      ? '100% soft stop elérve'
      : level === 'warning'
        ? '80% figyelmeztetési szint elérve'
        : 'kereten belül';
  const elapsedDays = run?.startedAt
    ? Math.max(0, (now.getTime() - Date.parse(run.startedAt)) / 86_400_000)
    : 0;
  const samples = run?.samples || [];
  const okSamples = samples.filter((sample) => sample.ok).length;
  const lastBackup =
    state.settings.lastExternalBackupAt || state.settings.lastBackupAt || 'nincs rögzítve';
  const encrypted =
    state.settings.externalEncryptedBackupEnabled && state.settings.hasExternalBackupPassword
      ? `titkosított külső backup aktív (${state.settings.lastExternalBackupStatus || 'állapot ismeretlen'})`
      : 'titkosított külső backup nincs beállítva (helyi ütemezett backup fut, ha az ütemezés nem manual)';
  return [
    `Megbízhatóság: verzió ${appVersion()}, 7 napos mérés ${run?.startedAt || 'még nem indult'} óta (${elapsedDays.toFixed(2)} / ${run?.targetDays || 7} nap, minták: ${okSamples}/${samples.length} OK).`,
    `Backup: ütemezés ${state.settings.backupSchedule || 'manual'}, utolsó mentés ${lastBackup}; ${encrypted}.`,
    `Audit: ${audit.valid ? 'hash-lánc ép' : 'HASH-LÁNC SÉRÜLT'}, ellenőrzött bejegyzések: ${audit.checkedEntries}.`,
    `Költés: $${spend.toFixed(2)} / $${limit.toFixed(2)} USD (${levelText}).`,
    `Állapot: ${(state.memories || []).length} memória, ${(state.kanban || []).filter((card) => !card.archived).length} Kanban kártya.`,
  ].join('\n');
}

/**
 * Reliability tick (v0.5.0): starts/continues the 7-day run measurement,
 * records at most one sample per hour, runs the scheduled local backup when
 * due, and emits one audited daily self-check report. The encrypted external
 * backup keeps its own scheduler and only runs when the owner configured a
 * password; this tick never invents a backup password.
 */
export function runReliabilityTick(now = new Date()): {
  started: boolean;
  sampled: boolean;
  backupCreated: boolean;
  dailyReport: string | null;
} {
  const before = getState();
  const started = !before.reliabilityRun?.startedAt;
  const run: ReliabilityRun = before.reliabilityRun || {
    startedAt: now.toISOString(),
    targetDays: 7,
    samples: [],
    lastDailyReportAt: null,
    lastScheduledBackupAt: null,
    lastScheduledBackupStatus: null,
  };
  const lastSample = run.samples[run.samples.length - 1];
  const sampled = started || !lastSample || now.getTime() - Date.parse(lastSample.at) >= 3600_000;
  const sample = sampled ? buildReliabilitySample(before, now) : null;

  let backupCreated = false;
  let backupStatus = run.lastScheduledBackupStatus || null;
  const lastBackupAt = run.lastScheduledBackupAt || before.settings.lastBackupAt;
  if (isScheduledBackupDue(before.settings.backupSchedule, lastBackupAt, now)) {
    try {
      const point = createBackupPoint();
      backupCreated = true;
      backupStatus = `OK (${point.fileName}, ${point.sizeBytes} B)`;
    } catch (err) {
      backupStatus = `HIBA: ${err instanceof Error ? err.message : String(err)}`.slice(0, 180);
    }
  }

  const today = now.toISOString().slice(0, 10);
  const dailyDue = !run.lastDailyReportAt || run.lastDailyReportAt.slice(0, 10) !== today;

  updateState((state) => {
    const current: ReliabilityRun = state.reliabilityRun || run;
    if (sample) current.samples = [...(current.samples || []), sample].slice(-24 * 14);
    if (backupCreated) current.lastScheduledBackupAt = now.toISOString();
    if (backupStatus) current.lastScheduledBackupStatus = backupStatus;
    if (dailyDue) current.lastDailyReportAt = now.toISOString();
    state.reliabilityRun = current;
  });

  let dailyReport: string | null = null;
  if (dailyDue) {
    dailyReport = formatReliabilityReport(getState(), now);
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'reliability',
      sourceAgentName: 'Megbízhatósági önellenőrzés',
      message: `Napi önellenőrzés: ${dailyReport.replace(/\n/g, ' ')}`,
      verifiedExecution: true,
    });
  }
  return { started, sampled, backupCreated, dailyReport };
}
