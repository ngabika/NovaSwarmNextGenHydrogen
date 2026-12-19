import { type NovaSwarmState } from '../../shared/types';
import fs from 'node:fs';
import { createInitialState } from './initialState';
import { migrateStateNonDestructive } from './stateMigration';
import {
  atomicWriteFileSync,
  getAuditJsonlPath,
  getConfigPath,
  getSecretsKeyPath,
  getSecretsPath,
  getStatePath,
  todayIsoDate,
} from './vaultCrypto';

export let cachedState: NovaSwarmState | null = null;
export let loadedStateMtimeMs: number | null = null;
export let loadedStatePath: string | null = null;
export let lastBackupRotationMs = 0;
export let lastConfigJson: string | null = null;
export let inMemoryTestMode = false;
export let preserveInMemoryTestMode = false;

export function getState(): NovaSwarmState {
  const statePath = getStatePath();
  if (cachedState && !inMemoryTestMode) {
    // Check if an external process (e.g., CLI recovery tool) modified .state.json on disk
    try {
      if (statePath !== loadedStatePath) {
        cachedState = null;
      } else if (fs.existsSync(statePath)) {
        const diskMtime = fs.statSync(statePath).mtimeMs;
        if (loadedStateMtimeMs === null || Math.abs(diskMtime - loadedStateMtimeMs) > 0.0005) {
          cachedState = null;
        }
      }
    } catch {
      // ignore stat errors and keep cachedState
    }
  }

  if (cachedState) {
    if (cachedState.settings.dailySpendDate !== todayIsoDate()) {
      cachedState.settings.dailySpendDate = todayIsoDate();
      cachedState.settings.dailySpendUsd = 0;
      for (const a of cachedState.agents) {
        a.dailySpendUsd = 0;
      }
      saveState(cachedState);
    }
    return cachedState;
  }

  for (const candidate of [
    statePath,
    `${statePath}.bak1`,
    `${statePath}.bak2`,
    `${statePath}.bak3`,
  ]) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as Partial<NovaSwarmState>;
      cachedState = migrateStateNonDestructive(parsed);
      inMemoryTestMode = false;
      try {
        loadedStatePath = statePath;
        loadedStateMtimeMs = fs.existsSync(statePath) ? fs.statSync(statePath).mtimeMs : null;
      } catch {
        loadedStateMtimeMs = null;
      }
      return cachedState;
    } catch {
      // try older generation backup
    }
  }

  cachedState = createInitialState();
  saveState(cachedState);
  return cachedState;
}

/** M264: 3-generation atomic rotating state backup (.bak1 -> .bak2 -> .bak3) */
export function rotateStateBackupGenerations(targetPath = getStatePath()): void {
  try {
    if (!fs.existsSync(targetPath)) return;
    const bak1 = `${targetPath}.bak1`;
    const bak2 = `${targetPath}.bak2`;
    const bak3 = `${targetPath}.bak3`;
    if (fs.existsSync(bak2)) {
      fs.copyFileSync(bak2, bak3);
      try {
        fs.chmodSync(bak3, 0o600);
      } catch {
        /* ignore */
      }
    }
    if (fs.existsSync(bak1)) {
      fs.copyFileSync(bak1, bak2);
      try {
        fs.chmodSync(bak2, 0o600);
      } catch {
        /* ignore */
      }
    }
    fs.copyFileSync(targetPath, bak1);
    try {
      fs.chmodSync(bak1, 0o600);
    } catch {
      /* ignore */
    }
  } catch {
    // non-fatal best-effort rotation
  }
}

export function saveState(state: NovaSwarmState): void {
  const statePath = getStatePath();
  const configPath = getConfigPath();
  cachedState = state;
  if (preserveInMemoryTestMode && !process.env.NOVASWARM_DATA_DIR) {
    inMemoryTestMode = true;
    return;
  }
  inMemoryTestMode = preserveInMemoryTestMode;
  // Perf (night test): rotating 3 backup generations copies the multi-MB
  // state file 3x on every save (~2-3s per settings PATCH on a Pi).
  // Rotate at most once a minute; the atomic write itself still happens
  // on every save, so durability is unchanged.
  const nowMs = Date.now();
  if (nowMs - lastBackupRotationMs >= 60_000) {
    lastBackupRotationMs = nowMs;
    rotateStateBackupGenerations(statePath);
  }
  atomicWriteFileSync(statePath, JSON.stringify(state));
  try {
    loadedStatePath = statePath;
    loadedStateMtimeMs = fs.statSync(statePath).mtimeMs;
  } catch {
    loadedStateMtimeMs = null;
  }

  const nonSecretConfig = {
    schemaVersion: state.settings.schemaVersion,
    language: state.settings.language,
    hostPermissionsGranted: state.settings.hostPermissionsGranted,
    primaryProvider: state.settings.primaryProvider,
    secondaryProvider: state.settings.secondaryProvider,
    ollamaOnlyMode: state.settings.ollamaOnlyMode,
    ollamaUrl: state.settings.ollamaUrl,
    ollamaModel: state.settings.ollamaModel,
    ollamaNumCtx: state.settings.ollamaNumCtx,
    ollamaKeepAlive: state.settings.ollamaKeepAlive,
    dailyCostLimitEnabled: state.settings.dailyCostLimitEnabled,
    dailyCostLimitUsd: state.settings.dailyCostLimitUsd,
    monthlyBudgetAlertUsd: state.settings.monthlyBudgetAlertUsd,
    dreamingIdleMinutes: state.settings.dreamingIdleMinutes,
    enabledExtensions: state.settings.enabledExtensions || [],
    dreamingEnabled: state.settings.dreamingEnabled,
    dreamingScheduleTime: state.settings.dreamingScheduleTime,
    dreamingTimezone: state.settings.dreamingTimezone,
    dreamingCostLimitUsd: state.settings.dreamingCostLimitUsd,
    dreamingTokenLimit: state.settings.dreamingTokenLimit,
    lastDreamingAt: state.settings.lastDreamingAt,
    dreamingLastCandidateCount: state.settings.dreamingLastCandidateCount,
    dreamingLastPromotedCount: state.settings.dreamingLastPromotedCount,
    thermalThrottleCelsius: state.settings.thermalThrottleCelsius,
    batteryThrottlePercent: state.settings.batteryThrottlePercent,
    auditLogMaxEntries: state.settings.auditLogMaxEntries,
    backupSchedule: state.settings.backupSchedule,
    backupRsyncTarget: state.settings.backupRsyncTarget,
    ttsEnabled: state.settings.ttsEnabled,
    ttsHostSpeakerEnabled: state.settings.ttsHostSpeakerEnabled,
    continuousVoiceMode: state.settings.continuousVoiceMode,
    autoTaskRouting: state.settings.autoTaskRouting,
    maxToolSteps: state.settings.maxToolSteps,
    defaultPreset: state.settings.defaultPreset,
    responseCacheEnabled: state.settings.responseCacheEnabled,
    guardrailsEnabled: state.settings.guardrailsEnabled,
    heartbeatEnabled: state.settings.heartbeatEnabled,
    heartbeatIntervalMinutes: state.settings.heartbeatIntervalMinutes,
    kanbanWipLimit: state.settings.kanbanWipLimit,
    federationEnabled: state.settings.federationEnabled,
    instanceName: state.settings.instanceName,
    webAuthEnabled: state.settings.webAuthEnabled,
    autonomousKanbanWorkerEnabled: state.settings.autonomousKanbanWorkerEnabled,
    embeddingMode: state.settings.embeddingMode,
    ollamaEmbeddingModel: state.settings.ollamaEmbeddingModel,
    otaRepoSlug: state.settings.otaRepoSlug,
    autoUpdateEnabled: state.settings.autoUpdateEnabled,
    autoUpdateCheckHours: state.settings.autoUpdateCheckHours,
    searchProvider: state.settings.searchProvider,
    searxngUrl: state.settings.searxngUrl,
    caldavUrl: state.settings.caldavUrl,
    homeAssistantUrl: state.settings.homeAssistantUrl,
    mqttBrokerHost: state.settings.mqttBrokerHost,
    mqttBrokerPort: state.settings.mqttBrokerPort,
    familyCloudAiAllowed: state.settings.familyCloudAiAllowed,
    familyActiveRole: state.settings.familyActiveRole,
    defaultTravelOriginCity: state.settings.defaultTravelOriginCity,
    robotsRespectEnabled: state.settings.robotsRespectEnabled,
    voiceProfileSpeed: state.settings.voiceProfileSpeed,
    voiceProfilePitch: state.settings.voiceProfilePitch,
    voiceProfileVoiceName: state.settings.voiceProfileVoiceName,
    voiceNightQuietEnabled: state.settings.voiceNightQuietEnabled,
    voiceNightQuietStart: state.settings.voiceNightQuietStart,
    voiceNightQuietEnd: state.settings.voiceNightQuietEnd,
    voiceActionFeedbackEnabled: state.settings.voiceActionFeedbackEnabled,
    qaMockProvidersEnabled: state.settings.qaMockProvidersEnabled,
  };
  const configJson = JSON.stringify(nonSecretConfig, null, 2);
  if (configJson !== lastConfigJson) {
    lastConfigJson = configJson;
    atomicWriteFileSync(configPath, configJson);
  }
}

export function updateState(mutator: (draft: NovaSwarmState) => void): NovaSwarmState {
  const current = getState();
  const protectAudit = Boolean(current.settings.totalAutonomyEnabled);
  const prevAuditLogs = protectAudit ? [...current.auditLogs] : null;
  const prevAuditAnchor = protectAudit ? current.auditChainAnchor : undefined;
  mutator(current);
  if (protectAudit && prevAuditLogs && current.auditLogs.length < prevAuditLogs.length) {
    current.auditLogs = prevAuditLogs;
    current.auditChainAnchor = prevAuditAnchor;
  }
  saveState(current);
  return current;
}

export function clearOrResetAppData(opts?: { keepSecretsAndSettings?: boolean }): NovaSwarmState {
  const prev = getState();
  const fresh = createInitialState();
  // Sérthetetlen garanciák megőrzése: audit napló, lánc-horgony és biztonsági visszaállítási pillanatképek nem törlődnek!
  fresh.auditLogs = [...prev.auditLogs];
  fresh.auditChainAnchor = prev.auditChainAnchor;
  fresh.securitySnapshots = [...(prev.securitySnapshots || [])];
  fresh.autonomyDecisions = [...(prev.autonomyDecisions || [])];
  if (opts?.keepSecretsAndSettings !== false) {
    fresh.settings = {
      ...prev.settings,
      dailySpendUsd: 0,
      lastHeartbeatAt: null,
      lastHeartbeatSummary: null,
    };
  }
  saveState(fresh);
  return fresh;
}

export function resetInMemoryStateForTests(customState?: NovaSwarmState): void {
  if (customState !== undefined) {
    cachedState = customState;
    inMemoryTestMode = true;
    preserveInMemoryTestMode = true;
  } else {
    cachedState = null;
    inMemoryTestMode = false;
    preserveInMemoryTestMode = false;
  }
  loadedStateMtimeMs = null;
  loadedStatePath = getStatePath();
}

export function getStatePaths() {
  return {
    STATE_PATH: getStatePath(),
    CONFIG_PATH: getConfigPath(),
    SECRETS_PATH: getSecretsPath(),
    SECRETS_KEY_PATH: getSecretsKeyPath(),
    AUDIT_JSONL_PATH: getAuditJsonlPath(),
  };
}
