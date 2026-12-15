import path from 'node:path';
import type {
  AutonomyDecisionRecord,
  CircuitBreakerTaskRecord,
  ExceptionDigestEntry,
  SecuritySettingsSnapshotSubset,
  SecuritySnapshot,
  Settings,
} from '../../../shared/types';
import {
  appendAuditLog,
  getState,
  hasWebAuthPassword,
  normalizePasswordInput,
  updateState,
  verifyAuditLogChain,
  verifyWebAuthPassword,
} from '../../state/store';
import { checkLoginRateLimit, clearLoginFailures, recordLoginFailure } from '../auth';
import { KillSwitchActiveError, terminateActiveHostProcesses } from '../permissionGate';
import {
  ALLOWED_AGENT_ADMIN_SETTINGS_KEYS,
  INVIOLABLE_BLOCKED_KEYS,
  InviolableGuaranteeError,
  UntrustedInjectionBlockedError,
  WatchdogProbes,
  createSecuritySnapshot,
  evaluateUntrustedActionGuard,
  getPrimaryLockdownFilePath,
  isLockdownFilePresent,
  isSystemLockedDown,
  notifyExceptionToTelegram,
  recordAutonomyDecision,
  runSecurityWatchdog,
} from './part1';

export async function applyAgentSettingsAdmin(params: {
  agentId: string;
  agentName: string;
  patch: Record<string, unknown>;
  reason: string;
  rejectedAlternatives?: string[];
  hasUntrustedContext?: boolean;
  probes?: WatchdogProbes;
}): Promise<{
  ok: boolean;
  snapshotId?: string;
  changedKeys: string[];
  watchdogHealthy?: boolean;
  rolledBack?: boolean;
  message: string;
}> {
  if (isSystemLockedDown()) {
    throw new KillSwitchActiveError();
  }

  const state = getState();
  if (!state.settings.totalAutonomyEnabled) {
    throw new InviolableGuaranteeError(
      'A settings_admin eszköz kizárólag aktív „Totális autonómia” módban használható.'
    );
  }

  // Critical Reviewer check on untrusted session
  const guard = evaluateUntrustedActionGuard({
    hasUntrustedContext: Boolean(params.hasUntrustedContext),
    actionName: 'settings_admin',
    actionArgsText: JSON.stringify(params.patch),
    sourcePromptOrContext: params.reason,
  });
  if (!guard.allowed) {
    throw new UntrustedInjectionBlockedError(guard.reason || 'Prompt injection blokkolva.');
  }

  // Enforce the 3 INVIOLABLE GUARANTEES
  for (const key of Object.keys(params.patch)) {
    if (INVIOLABLE_BLOCKED_KEYS.has(key)) {
      throw new InviolableGuaranteeError(
        `SÉRTETLEN GARANCIA MEGSÉRTÉSE TILTÁSA: "${key}" nem kapcsolható ki vagy törölhető semmilyen eszközzel.`
      );
    }
  }
  if (params.patch.sendAuditAnchorToTelegram === false) {
    throw new InviolableGuaranteeError(
      'SÉRTETLEN GARANCIA: Totális autonómia alatt a napi audit fej-hash Telegram horgony nem kapcsolható ki.'
    );
  }
  if (
    typeof params.patch.auditLogMaxEntries === 'number' &&
    params.patch.auditLogMaxEntries < 100
  ) {
    throw new InviolableGuaranteeError(
      'SÉRTETLEN GARANCIA: Az audit napló nem csonkítható vagy nullázható.'
    );
  }
  if (params.patch.totalAutonomyEnabled === false) {
    throw new InviolableGuaranteeError(
      'SÉRTETLEN GARANCIA: Az ágens nem módosíthatja a Totális autonómia vagy a vészleállítási rendszer határait.'
    );
  }

  const patchKeys = Object.keys(params.patch);
  const unknownKeys = patchKeys.filter(
    (k) => !ALLOWED_AGENT_ADMIN_SETTINGS_KEYS.has(k as keyof Settings)
  );
  if (unknownKeys.length > 0) {
    throw new InviolableGuaranteeError(
      `A következő mezők nem módosíthatók az ágens admin eszközön keresztül: ${unknownKeys.join(', ')}`
    );
  }

  const reasonStr = params.reason?.trim() || 'Autonóm konfigurációs igazítás';
  const preSnapshot = createSecuritySnapshot(
    `settings_admin (${params.agentName}): ${reasonStr}`,
    params.agentId
  );

  const changedKeys: string[] = [];
  updateState((s) => {
    const targetSettings = s.settings as unknown as Record<string, unknown>;
    for (const k of patchKeys) {
      const nextVal = params.patch[k];
      if (nextVal !== undefined && JSON.stringify(targetSettings[k]) !== JSON.stringify(nextVal)) {
        targetSettings[k] = nextVal;
        changedKeys.push(k);
      }
    }
  });

  if (changedKeys.length === 0) {
    return {
      ok: true,
      snapshotId: preSnapshot.id,
      changedKeys: [],
      watchdogHealthy: true,
      rolledBack: false,
      message: 'Nincs tényleges változás a beállításokban.',
    };
  }

  recordAutonomyDecision({
    agentId: params.agentId,
    category: 'security_admin',
    decision: `Beállítások módosítva (${changedKeys.join(', ')})`,
    rationale: reasonStr,
    rejectedAlternatives: params.rejectedAlternatives?.length
      ? params.rejectedAlternatives
      : ['Jelenlegi korlátozó beállítások megtartása'],
    outcome: 'applied',
    highImpact: true,
    rollbackSnapshotId: preSnapshot.id,
  });

  appendAuditLog({
    type: 'security',
    sourceAgentId: params.agentId,
    sourceAgentName: params.agentName,
    message: `[TOTÁLIS AUTONÓMIA · settings_admin] Módosított kulcsok: ${changedKeys.join(', ')} | Ok: ${reasonStr} | Snapshot: ${preSnapshot.id}`,
    verifiedExecution: true,
  });

  await notifyExceptionToTelegram(
    `⚙️ [Totális autonómia változtatás]\nÁgens: ${params.agentName}\nKulcsok: ${changedKeys.join(', ')}\nOk: ${reasonStr}\nVisszaállítási pont: ${preSnapshot.id}`,
    true,
    params.probes?.telegramSender
  ).catch(() => {});

  const wd = await runSecurityWatchdog({
    snapshotId: preSnapshot.id,
    changeLabel: `settings_admin:${changedKeys.join(',')}`,
    probes: params.probes,
  });

  return {
    ok: wd.healthy,
    snapshotId: preSnapshot.id,
    changedKeys,
    watchdogHealthy: wd.healthy,
    rolledBack: wd.rolledBack,
    message: wd.healthy
      ? `Beállítások módosítva (${changedKeys.join(', ')}), visszaállítási pont: ${preSnapshot.id}, Watchdog: rendben.`
      : wd.message,
  };
}

export async function toggleTotalAutonomyMode(params: {
  enabled: boolean;
  password?: string;
  clientIp?: string;
  bypassPasswordForInstaller?: boolean;
  telegramSender?: (text: string) => Promise<unknown>;
}): Promise<{
  ok: boolean;
  statusCode: number;
  error?: string;
  code?: string;
  retryAfterSeconds?: number;
  settings?: Settings;
}> {
  if (params.enabled) {
    if (isSystemLockedDown()) {
      return {
        ok: false,
        statusCode: 423,
        error:
          'A Vészleállítás (LOCKDOWN) aktív — előbb oldd fel a vészleállítást a tulajdonosi jelszóval!',
        code: 'SYSTEM_LOCKED_DOWN',
      };
    }

    if (!params.bypassPasswordForInstaller && hasWebAuthPassword()) {
      const ip = params.clientIp || '127.0.0.1';
      const rate = checkLoginRateLimit(ip);
      if (!rate.allowed) {
        return {
          ok: false,
          statusCode: 429,
          error: `Túl sok hibás jelszópróba (${rate.retryAfterSeconds} mp).`,
          code: 'AUTH_RATE_LIMITED',
          retryAfterSeconds: rate.retryAfterSeconds,
        };
      }
      const pw = normalizePasswordInput(params.password || '');
      if (!pw || !verifyWebAuthPassword(pw)) {
        const fail = recordLoginFailure(
          ip,
          Date.now(),
          'Hibás jelszó Totális autonómia aktiválásához'
        );
        return {
          ok: false,
          statusCode: 401,
          error: 'Érvénytelen tulajdonosi jelszó.',
          code: 'INVALID_OWNER_PASSWORD',
          retryAfterSeconds: fail.retryAfterSeconds || undefined,
        };
      }
      clearLoginFailures(ip);
    }

    createSecuritySnapshot('Totális autonómia bekapcsolása előtti mentés', 'owner');
    const now = new Date().toISOString();

    updateState((s) => {
      s.settings.totalAutonomyEnabled = true;
      s.settings.totalAutonomyActivatedAt = now;
      s.settings.fullAutonomyProfileEnabled = true;
      s.settings.hostPermissionsGranted = true;
      s.settings.fullAutonomousMode = true;
      s.settings.dangerousExecAutoApprove = true;
      s.settings.dailyCloudCostFallbackToOllama =
        s.settings.dailyCloudCostFallbackToOllama !== false;
      s.settings.autoWatchdogRollbackEnabled = true;
      s.settings.sendAuditAnchorToTelegram = true;
    });

    appendAuditLog({
      type: 'security',
      sourceAgentId: 'total-autonomy',
      sourceAgentName: 'Totális Autonómia',
      message:
        'TOTÁLIS AUTONÓMIA BEKAPCSOLVA. A 3 sérthetetlen garancia (append-only audit, LOCKDOWN, visszaállítási pontok) aktív.',
      verifiedExecution: true,
    });

    await notifyExceptionToTelegram(
      '🔴 [TOTÁLIS AUTONÓMIA BEKAPCSOLVA]\nAz ágensek teljes önállósággal dolgoznak.\nSérthetetlen garanciák aktívak: Append-only Audit + Napi Anchor, /stop LOCKDOWN, Automatikus Snapshot + Watchdog Rollback.',
      true,
      params.telegramSender
    ).catch(() => {});

    return { ok: true, statusCode: 200, settings: getState().settings };
  }

  updateState((s) => {
    s.settings.totalAutonomyEnabled = false;
  });

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'total-autonomy',
    sourceAgentName: 'Totális Autonómia',
    message: 'TOTÁLIS AUTONÓMIA KIKAPCSOLVA a tulajdonos által.',
    verifiedExecution: true,
  });

  await notifyExceptionToTelegram(
    '🟢 [TOTÁLIS AUTONÓMIA KIKAPCSOLVA] A rendszer visszatért a normál felügyelt módba.',
    true,
    params.telegramSender
  ).catch(() => {});

  return { ok: true, statusCode: 200, settings: getState().settings };
}

export function getTotalAutonomySummary() {
  const s = getState();
  const lockfile = isLockdownFilePresent();
  const auditChain = verifyAuditLogChain();
  return {
    totalAutonomyEnabled: Boolean(s.settings.totalAutonomyEnabled),
    fullAutonomyProfileEnabled: Boolean(s.settings.fullAutonomyProfileEnabled),
    lockdownActive: isSystemLockedDown(),
    lockdownReason: s.settings.lockdownReason || null,
    lockdownFilePresent: lockfile.present,
    lockdownFilePath: lockfile.path,
    guarantees: {
      appendOnlyAudit: {
        active: true,
        chainValid: auditChain.valid,
        entriesCount: s.auditLogs.length,
        dailyAnchorActive: Boolean(
          s.settings.totalAutonomyEnabled || s.settings.sendAuditAnchorToTelegram
        ),
        lastAnchorDate: s.settings.lastAuditAnchorSentDate || null,
      },
      emergencyLockdown: {
        active: true,
        lockedDown: isSystemLockedDown(),
        channels: [
          'telegram:/stop',
          'cli:lockdown',
          'web:veszleallitas',
          `file:${getPrimaryLockdownFilePath()}`,
        ],
      },
      securityRestore: {
        active: true,
        snapshotsCount: (s.securitySnapshots || []).length,
        latestSnapshotAt: (s.securitySnapshots || [])[0]?.createdAt || null,
        autoWatchdogRollback: s.settings.autoWatchdogRollbackEnabled !== false,
      },
    },
    cloudBudget: {
      enabled: Boolean(s.settings.dailyCostLimitEnabled),
      spendUsd: s.settings.dailySpendUsd,
      limitUsd: s.settings.dailyCostLimitUsd,
      fallbackToOllama: s.settings.dailyCloudCostFallbackToOllama !== false,
      ratioPct: Math.min(
        100,
        Math.round((s.settings.dailySpendUsd / Math.max(0.01, s.settings.dailyCostLimitUsd)) * 100)
      ),
    },
    circuitBreakers: s.circuitBreakerTasks || [],
    recentDecisions: (s.autonomyDecisions || []).slice(0, 50),
    snapshots: (s.securitySnapshots || []).slice(0, 20),
    exceptionQueueCount: (s.exceptionNotificationsQueue || []).length,
  };
}
