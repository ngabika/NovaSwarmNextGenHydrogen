import { type DashboardWidgetConfig, type Settings } from '../../shared/types';
import { saveExternalBackupPassword } from '../infra/externalBackup';
import { hasValidHumanSessionCookie } from '../security/auth';
import {
  clampExecTimeoutSeconds,
  clampLongExecTimeoutSeconds,
  getChangedSecuritySettingsKeys,
} from '../security/autonomyProfile';
import {
  appendAuditLog,
  getState,
  hasWebAuthPassword,
  setNamedSecret,
  setTelegramTokenSecret,
  updateState,
} from '../state/store';
import { handleApiError } from './routeError';
import { applyGenericSettingsPatch, validateSettingsPatch } from './settingsPatch';
import express from 'express';

export function registerSettingsRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  router.patch('/settings', (req, res) => {
    try {
      const patch = req.body as Partial<Settings> & {
        telegramToken?: string;
        braveSearchKey?: string;
        homeAssistantToken?: string;
        routerPassword?: string;
        externalBackupPassword?: string;
        externalBackupS3Token?: string;
      };
      const currentSettings = getState().settings;
      const SECRET_PATCH_KEYS = new Set([
        'telegramToken',
        'braveSearchKey',
        'homeAssistantToken',
        'routerPassword',
        'externalBackupPassword',
        'externalBackupS3Token',
      ]);
      const EXTRA_SUPPORTED_KEYS = new Set([
        'highContrastMode',
        'agentSelfCritiquePass',
        'proactiveFollowUpSuggestions',
        'adaptiveVerbosity',
        'confirmWebAuthDisable',
      ]);
      const knownKeys = new Set([
        ...Object.keys(currentSettings),
        ...SECRET_PATCH_KEYS,
        ...EXTRA_SUPPORTED_KEYS,
      ]);
      const unknownKeys = Object.keys(patch || {}).filter((k) => !knownKeys.has(k));
      if (unknownKeys.length > 0) {
        return res.status(400).json({
          error: `Ismeretlen vagy nem kezelt beállítási kulcs(ok): ${unknownKeys.join(', ')}`,
          code: 'UNKNOWN_SETTINGS_KEY',
          unknownKeys,
        });
      }
      const TAMPER_GUARDED_KEYS = [
        'cameraCloudUploadAllowed',
        'financeCloudAiAllowed',
        'sqlReadOnlyEnforced',
        'integrationsWriteEnabled',
      ];
      const tamperAttempt = TAMPER_GUARDED_KEYS.filter((k) => k in (patch || {}));
      if (
        tamperAttempt.length > 0 &&
        (req.headers['x-novaswarm-tool'] || req.headers.authorization)
      ) {
        return res.status(403).json({
          error: `Ágens vagy külső eszköz nem módosíthat védett beállításokat (${tamperAttempt.join(', ')}).`,
          code: 'AGENT_PRIVILEGE_BOUNDARY',
          securityKeys: tamperAttempt,
        });
      }
      const changedSecurityKeys = getChangedSecuritySettingsKeys(
        patch as Record<string, unknown>,
        currentSettings
      );
      if (
        changedSecurityKeys.includes('fullAutonomyProfileEnabled') ||
        changedSecurityKeys.includes('fullAutonomyPreviousFlags')
      ) {
        return res.status(403).json({
          error:
            'A Teljes autonómia profil kizárólag a /api/autonomy-profile végponton kapcsolható be/ki.',
          code: 'USE_AUTONOMY_PROFILE_ENDPOINT',
        });
      }
      if ('totalAutonomyEnabled' in patch || 'lockdownActive' in patch) {
        return res.status(403).json({
          error:
            'A Totális autonómia és a LOCKDOWN kizárólag a /api/total-autonomy/* végpontokon kezelhető.',
          code: 'USE_TOTAL_AUTONOMY_ENDPOINT',
        });
      }
      if (currentSettings.totalAutonomyEnabled && patch.sendAuditAnchorToTelegram === false) {
        return res.status(403).json({
          error:
            'SÉRTETLEN GARANCIA: Totális autonómia alatt a napi audit fej-hash Telegram horgony nem kapcsolható ki.',
          code: 'INVIOLABLE_GUARANTEE',
        });
      }
      if (typeof patch.auditLogMaxEntries === 'number' && patch.auditLogMaxEntries < 100) {
        return res.status(403).json({
          error: 'SÉRTETLEN GARANCIA: Az audit napló nem csonkítható 100 bejegyzés alá.',
          code: 'INVIOLABLE_GUARANTEE',
        });
      }
      if (changedSecurityKeys.length > 0) {
        if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
          return res.status(403).json({
            error: `Ágens vagy külső eszköz nem módosíthat biztonsági beállításokat (${changedSecurityKeys.join(', ')}).`,
            code: 'AGENT_PRIVILEGE_BOUNDARY',
          });
        }
        // Fail-closed guarantee (big test 2026-12-18): security-critical
        // settings (telegramEnabled, dailyCostLimitEnabled, guardrailsEnabled,
        // fullAutonomousMode, dangerousExecAutoApprove, auditLogMaxEntries,
        // sendAuditAnchorToTelegram, autoWatchdogRollbackEnabled, …) change
        // only with a valid human Web UI session cookie. The one exception is
        // first-time setup before any operator password exists, from loopback
        // only — otherwise a passwordless install silently allowed anyone
        // with API access to flip the guarantees.
        const loopbackSetup =
          !hasWebAuthPassword() &&
          /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket?.remoteAddress || '');
        if (!loopbackSetup && !hasValidHumanSessionCookie(req.headers)) {
          return res.status(403).json({
            error:
              'SÉRTETLEN GARANCIA: Biztonsági beállítások csak érvényes emberi Web UI munkamenettel módosíthatók.',
            code: 'HUMAN_SESSION_REQUIRED',
            securityKeys: changedSecurityKeys,
          });
        }
      }

      const settingsValidation = validateSettingsPatch(
        patch as Record<string, unknown>,
        currentSettings
      );
      if (settingsValidation.readonlyKeys.length > 0) {
        return res.status(400).json({
          error: `Csak olvasható (származtatott) beállítási kulcs(ok): ${settingsValidation.readonlyKeys.join(', ')}`,
          code: 'READONLY_SETTINGS_KEY',
          readonlyKeys: settingsValidation.readonlyKeys,
        });
      }
      if (settingsValidation.invalidKeys.length > 0) {
        return res.status(400).json({
          error: `Érvénytelen beállítási érték: ${settingsValidation.invalidKeys.join(', ')}`,
          code: 'INVALID_SETTINGS_VALUE',
          invalidKeys: settingsValidation.invalidKeys,
        });
      }
      if (
        patch.webAuthEnabled === false &&
        currentSettings.webAuthEnabled &&
        hasWebAuthPassword() &&
        (patch as Record<string, unknown>).confirmWebAuthDisable !== true
      ) {
        return res.status(400).json({
          error:
            'A Web UI jelszavas védelem kikapcsolásához külön megerősítés szükséges (confirmWebAuthDisable: true).',
          code: 'WEB_AUTH_DISABLE_CONFIRMATION_REQUIRED',
        });
      }

      if (typeof patch.braveSearchKey === 'string' && patch.braveSearchKey.trim()) {
        setNamedSecret('brave_search_key', patch.braveSearchKey.trim());
      }
      if (typeof patch.homeAssistantToken === 'string' && patch.homeAssistantToken.trim()) {
        setNamedSecret('home_assistant_token', patch.homeAssistantToken.trim());
      }
      if (typeof patch.routerPassword === 'string' && patch.routerPassword.trim()) {
        setNamedSecret('router_adapter_password', patch.routerPassword.trim());
      }
      updateState((s) => {
        applyGenericSettingsPatch(s.settings, patch as Record<string, unknown>);
        if (patch.language) s.settings.language = patch.language;
        if (typeof patch.hostPermissionsGranted === 'boolean') {
          s.settings.hostPermissionsGranted = patch.hostPermissionsGranted;
        }
        if (typeof patch.execTimeoutSeconds === 'number') {
          s.settings.execTimeoutSeconds = clampExecTimeoutSeconds(patch.execTimeoutSeconds);
        }
        if (typeof patch.longExecTimeoutSeconds === 'number') {
          s.settings.longExecTimeoutSeconds = clampLongExecTimeoutSeconds(
            patch.longExecTimeoutSeconds
          );
        }
        if (typeof patch.autoPhoenixSnapshotInFullAutonomy === 'boolean') {
          s.settings.autoPhoenixSnapshotInFullAutonomy = patch.autoPhoenixSnapshotInFullAutonomy;
        }
        if (Array.isArray(patch.telegramAllowedChatIds)) {
          s.settings.telegramAllowedChatIds = Array.from(
            new Set(patch.telegramAllowedChatIds.map((x) => String(x).trim()).filter(Boolean))
          );
        }
        if (typeof patch.userProfile === 'string') s.settings.userProfile = patch.userProfile;
        if (patch.primaryProvider) s.settings.primaryProvider = patch.primaryProvider;
        if (patch.secondaryProvider) s.settings.secondaryProvider = patch.secondaryProvider;
        if (typeof patch.ollamaOnlyMode === 'boolean')
          s.settings.ollamaOnlyMode = patch.ollamaOnlyMode;
        if (typeof patch.ollamaUrl === 'string') s.settings.ollamaUrl = patch.ollamaUrl;
        if (typeof patch.ollamaModel === 'string') s.settings.ollamaModel = patch.ollamaModel;
        if (typeof patch.ollamaNumCtx === 'number' && patch.ollamaNumCtx >= 512) {
          s.settings.ollamaNumCtx = Math.min(131072, Math.round(patch.ollamaNumCtx));
        }
        if (typeof patch.ollamaKeepAlive === 'string' && patch.ollamaKeepAlive.trim()) {
          s.settings.ollamaKeepAlive = patch.ollamaKeepAlive.trim();
        }
        if (patch.manualModelPriority) s.settings.manualModelPriority = patch.manualModelPriority;
        if (typeof patch.dailyCostLimitEnabled === 'boolean') {
          s.settings.dailyCostLimitEnabled = patch.dailyCostLimitEnabled;
        }
        if (typeof patch.dailyCostLimitUsd === 'number' && patch.dailyCostLimitUsd >= 0) {
          s.settings.dailyCostLimitUsd = patch.dailyCostLimitUsd;
        }
        if (typeof patch.monthlyBudgetAlertUsd === 'number' && patch.monthlyBudgetAlertUsd >= 0) {
          s.settings.monthlyBudgetAlertUsd = patch.monthlyBudgetAlertUsd;
        }
        if (typeof patch.dreamingIdleMinutes === 'number' && patch.dreamingIdleMinutes >= 1) {
          s.settings.dreamingIdleMinutes = patch.dreamingIdleMinutes;
        }
        if (typeof patch.thermalThrottleCelsius === 'number') {
          s.settings.thermalThrottleCelsius = patch.thermalThrottleCelsius;
        }
        if (typeof patch.batteryThrottlePercent === 'number') {
          s.settings.batteryThrottlePercent = patch.batteryThrottlePercent;
        }
        if (typeof patch.auditLogMaxEntries === 'number') {
          s.settings.auditLogMaxEntries = Math.max(100, patch.auditLogMaxEntries);
        }
        if (typeof patch.telegramEnabled === 'boolean')
          s.settings.telegramEnabled = patch.telegramEnabled;
        if (typeof patch.telegramChatId === 'string')
          s.settings.telegramChatId = patch.telegramChatId;
        if (patch.backupSchedule) s.settings.backupSchedule = patch.backupSchedule;
        if (typeof patch.backupRsyncTarget === 'string') {
          s.settings.backupRsyncTarget = patch.backupRsyncTarget.trim();
        }
        if (typeof patch.ttsEnabled === 'boolean') s.settings.ttsEnabled = patch.ttsEnabled;
        if (typeof patch.ttsHostSpeakerEnabled === 'boolean') {
          s.settings.ttsHostSpeakerEnabled = patch.ttsHostSpeakerEnabled;
        }
        if (typeof patch.continuousVoiceMode === 'boolean') {
          s.settings.continuousVoiceMode = patch.continuousVoiceMode;
        }
        if (typeof patch.autoTaskRouting === 'boolean')
          s.settings.autoTaskRouting = patch.autoTaskRouting;
        if (typeof patch.maxToolSteps === 'number' && patch.maxToolSteps >= 1) {
          s.settings.maxToolSteps = Math.min(20, Math.max(1, Math.round(patch.maxToolSteps)));
        }
        if (
          patch.defaultPreset === 'fast' ||
          patch.defaultPreset === 'deep' ||
          patch.defaultPreset === 'precise'
        ) {
          s.settings.defaultPreset = patch.defaultPreset;
        }
        if (typeof patch.responseCacheEnabled === 'boolean')
          s.settings.responseCacheEnabled = patch.responseCacheEnabled;
        if (typeof patch.responseCacheTtlSec === 'number')
          s.settings.responseCacheTtlSec = Math.max(10, patch.responseCacheTtlSec);
        if (typeof patch.guardrailsEnabled === 'boolean')
          s.settings.guardrailsEnabled = patch.guardrailsEnabled;
        if (typeof patch.guardrailBlockPii === 'boolean')
          s.settings.guardrailBlockPii = patch.guardrailBlockPii;
        if (typeof patch.guardrailBlockSecrets === 'boolean')
          s.settings.guardrailBlockSecrets = patch.guardrailBlockSecrets;
        if (typeof patch.guardrailBlockPromptInjection === 'boolean')
          s.settings.guardrailBlockPromptInjection = patch.guardrailBlockPromptInjection;
        if (typeof patch.heartbeatEnabled === 'boolean')
          s.settings.heartbeatEnabled = patch.heartbeatEnabled;
        if (typeof patch.heartbeatIntervalMinutes === 'number')
          s.settings.heartbeatIntervalMinutes = Math.max(1, patch.heartbeatIntervalMinutes);
        if (typeof patch.channelPairingRequired === 'boolean')
          s.settings.channelPairingRequired = patch.channelPairingRequired;
        if (typeof patch.kanbanWipLimit === 'number')
          s.settings.kanbanWipLimit = Math.max(1, patch.kanbanWipLimit);
        if (typeof patch.kanbanAgingHours === 'number')
          s.settings.kanbanAgingHours = Math.max(1, patch.kanbanAgingHours);
        if (typeof patch.federationEnabled === 'boolean')
          s.settings.federationEnabled = patch.federationEnabled;
        if (typeof patch.instanceName === 'string' && patch.instanceName.trim()) {
          s.settings.instanceName = patch.instanceName.trim();
        }
        if (typeof patch.webAuthEnabled === 'boolean') {
          s.settings.webAuthEnabled = patch.webAuthEnabled && hasWebAuthPassword();
        }
        if (typeof patch.autonomousKanbanWorkerEnabled === 'boolean') {
          s.settings.autonomousKanbanWorkerEnabled = patch.autonomousKanbanWorkerEnabled;
        }
        if (patch.embeddingMode === 'local_ngram' || patch.embeddingMode === 'ollama') {
          s.settings.embeddingMode = patch.embeddingMode;
        }
        if (typeof patch.ollamaEmbeddingModel === 'string' && patch.ollamaEmbeddingModel.trim()) {
          s.settings.ollamaEmbeddingModel = patch.ollamaEmbeddingModel.trim();
        }
        if (typeof patch.otaRepoSlug === 'string' && patch.otaRepoSlug.trim()) {
          s.settings.otaRepoSlug = patch.otaRepoSlug.trim();
        }
        if (typeof patch.autoUpdateEnabled === 'boolean') {
          s.settings.autoUpdateEnabled = patch.autoUpdateEnabled;
        }
        if (typeof patch.autoUpdateCheckHours === 'number' && patch.autoUpdateCheckHours >= 1) {
          s.settings.autoUpdateCheckHours = Math.max(1, patch.autoUpdateCheckHours);
        }
        if (
          patch.searchProvider === 'duckduckgo' ||
          patch.searchProvider === 'searxng' ||
          patch.searchProvider === 'brave'
        ) {
          s.settings.searchProvider = patch.searchProvider;
        }
        if (typeof patch.searxngUrl === 'string') {
          s.settings.searxngUrl = patch.searxngUrl.trim();
        }
        if (typeof patch.braveSearchKey === 'string' && patch.braveSearchKey.trim()) {
          s.settings.braveHasKey = true;
        }
        if (typeof patch.caldavUrl === 'string') {
          s.settings.caldavUrl = patch.caldavUrl.trim();
        }
        if (typeof patch.homeAssistantUrl === 'string') {
          s.settings.homeAssistantUrl = patch.homeAssistantUrl.trim();
        }
        if (typeof patch.homeAssistantToken === 'string' && patch.homeAssistantToken.trim()) {
          s.settings.homeAssistantHasToken = true;
        }
        if (typeof patch.routerPassword === 'string' && patch.routerPassword.trim()) {
          s.settings.routerHasPassword = true;
        }
        if (typeof patch.mqttBrokerHost === 'string') {
          s.settings.mqttBrokerHost = patch.mqttBrokerHost.trim();
        }
        if (typeof patch.mqttBrokerPort === 'number' && patch.mqttBrokerPort > 0) {
          s.settings.mqttBrokerPort = patch.mqttBrokerPort;
        }
        if (Array.isArray(patch.dashboardWidgets)) {
          s.settings.dashboardWidgets = patch.dashboardWidgets as DashboardWidgetConfig[];
        }
        if (typeof patch.ollamaAutoUnloadMinutes === 'number') {
          s.settings.ollamaAutoUnloadMinutes = Math.max(
            0,
            Math.round(patch.ollamaAutoUnloadMinutes)
          );
        }
        if (typeof patch.weatherLocation === 'string' && patch.weatherLocation.trim()) {
          s.settings.weatherLocation = patch.weatherLocation.trim();
        }
        if (typeof patch.piperTtsBinary === 'string') {
          s.settings.piperTtsBinary = patch.piperTtsBinary.trim();
        }
        if (typeof patch.wakeWordEnabled === 'boolean') {
          s.settings.wakeWordEnabled = patch.wakeWordEnabled;
        }
        if (typeof patch.wakeWordPhrase === 'string' && patch.wakeWordPhrase.trim()) {
          s.settings.wakeWordPhrase = patch.wakeWordPhrase.trim().toLowerCase();
        }
        if (typeof patch.telegramToken === 'string' && patch.telegramToken.trim()) {
          setTelegramTokenSecret(patch.telegramToken.trim());
          s.settings.telegramHasToken = true;
        }
        if (typeof patch.fullAutonomousMode === 'boolean') {
          s.settings.fullAutonomousMode = patch.fullAutonomousMode;
        }
        if (
          typeof patch.dangerousExecAutoApprove === 'boolean' &&
          patch.dangerousExecAutoApprove !== s.settings.dangerousExecAutoApprove
        ) {
          s.settings.dangerousExecAutoApprove = patch.dangerousExecAutoApprove;
          appendAuditLog({
            type: 'security',
            sourceAgentId: 'user',
            sourceAgentName: 'Veszélyes Zóna',
            message: patch.dangerousExecAutoApprove
              ? '[VESZÉLYES ZÓNA] Parancssori jóváhagyás megkerülése BEKAPCSOLVA (exec_shell jóváhagyás nélkül futhat).'
              : '[VESZÉLYES ZÓNA] Parancssori jóváhagyás megkerülése KIKAPCSOLVA (biztonságos alaphelyzet).',
            verifiedExecution: true,
          });
        }
        if (typeof patch.sendAuditAnchorToTelegram === 'boolean') {
          s.settings.sendAuditAnchorToTelegram = patch.sendAuditAnchorToTelegram;
        }
        if (
          patch.themeMode === 'light' ||
          patch.themeMode === 'dark' ||
          patch.themeMode === 'high_contrast'
        ) {
          s.settings.themeMode = patch.themeMode;
        }
        if (typeof patch.privacyMaskEnabled === 'boolean') {
          s.settings.privacyMaskEnabled = patch.privacyMaskEnabled;
        }
        if (typeof patch.nightShiftEnabled === 'boolean') {
          s.settings.nightShiftEnabled = patch.nightShiftEnabled;
        }
        if (
          typeof patch.nightShiftIntervalMinutes === 'number' &&
          patch.nightShiftIntervalMinutes >= 5
        ) {
          s.settings.nightShiftIntervalMinutes = Math.round(patch.nightShiftIntervalMinutes);
        }
        if (typeof patch.redTeamEnabled === 'boolean') {
          s.settings.redTeamEnabled = patch.redTeamEnabled;
        }
        if (
          patch.supervisorStrictness === 'permissive' ||
          patch.supervisorStrictness === 'balanced' ||
          patch.supervisorStrictness === 'paranoid'
        ) {
          s.settings.supervisorStrictness = patch.supervisorStrictness;
        }
        if (typeof patch.retentionDays === 'number' && patch.retentionDays >= 1) {
          s.settings.retentionDays = Math.round(patch.retentionDays);
        }
        if (typeof patch.softDowngradeOnBudget === 'boolean') {
          s.settings.softDowngradeOnBudget = patch.softDowngradeOnBudget;
        }
        if (
          patch.defaultCurrency === 'HUF' ||
          patch.defaultCurrency === 'EUR' ||
          patch.defaultCurrency === 'USD'
        ) {
          s.settings.defaultCurrency = patch.defaultCurrency;
        }
        if (typeof patch.telegramInlineButtons === 'boolean') {
          s.settings.telegramInlineButtons = patch.telegramInlineButtons;
        }
        if (Array.isArray(patch.lanSubnetAllowlist)) {
          s.settings.lanSubnetAllowlist = patch.lanSubnetAllowlist.map(String).filter(Boolean);
        }
        if (typeof patch.totpEnabled === 'boolean') {
          s.settings.totpEnabled = patch.totpEnabled;
        }
        if (typeof patch.hardwareAutoOptimize === 'boolean') {
          s.settings.hardwareAutoOptimize = patch.hardwareAutoOptimize;
        }
        if (
          typeof patch.ramWatchdogThresholdPercent === 'number' &&
          patch.ramWatchdogThresholdPercent >= 50
        ) {
          s.settings.ramWatchdogThresholdPercent = Math.min(
            98,
            Math.round(patch.ramWatchdogThresholdPercent)
          );
        }
        if (typeof patch.sdCardSparingMode === 'boolean') {
          s.settings.sdCardSparingMode = patch.sdCardSparingMode;
        }
        if (typeof patch.hybridLocalFirst === 'boolean') {
          s.settings.hybridLocalFirst = patch.hybridLocalFirst;
        }
        if (typeof patch.telegramVoiceReplyEnabled === 'boolean') {
          s.settings.telegramVoiceReplyEnabled = patch.telegramVoiceReplyEnabled;
        }
        if (
          typeof patch.morningBriefTime === 'string' &&
          /^\d{2}:\d{2}$/.test(patch.morningBriefTime.trim())
        ) {
          s.settings.morningBriefTime = patch.morningBriefTime.trim();
        }
        if (
          typeof patch.eveningBriefTime === 'string' &&
          /^\d{2}:\d{2}$/.test(patch.eveningBriefTime.trim())
        ) {
          s.settings.eveningBriefTime = patch.eveningBriefTime.trim();
        }
        if (typeof patch.inboxTriageEnabled === 'boolean') {
          s.settings.inboxTriageEnabled = patch.inboxTriageEnabled;
        }
        if (typeof patch.selfHealingDaemonEnabled === 'boolean') {
          s.settings.selfHealingDaemonEnabled = patch.selfHealingDaemonEnabled;
        }
        if (
          typeof patch.gpioFanPin === 'number' &&
          Number.isInteger(patch.gpioFanPin) &&
          patch.gpioFanPin >= 0 &&
          patch.gpioFanPin <= 53
        ) {
          s.settings.gpioFanPin = patch.gpioFanPin;
        } else if (patch.gpioFanPin === undefined || patch.gpioFanPin === null) {
          // leave unchanged unless explicitly cleared
        }
        if (typeof patch.gpioFanTempThresholdC === 'number' && patch.gpioFanTempThresholdC >= 35) {
          s.settings.gpioFanTempThresholdC = Math.min(95, Math.round(patch.gpioFanTempThresholdC));
        }
        if (typeof patch.lanSentinelAutoAlert === 'boolean') {
          s.settings.lanSentinelAutoAlert = patch.lanSentinelAutoAlert;
        }
        if (typeof patch.dockerAutoHealEnabled === 'boolean') {
          s.settings.dockerAutoHealEnabled = patch.dockerAutoHealEnabled;
        }
        if (typeof patch.meshOffloadEnabled === 'boolean') {
          s.settings.meshOffloadEnabled = patch.meshOffloadEnabled;
        }
        if (
          typeof patch.speedtestIntervalMinutes === 'number' &&
          patch.speedtestIntervalMinutes >= 5
        ) {
          s.settings.speedtestIntervalMinutes = Math.min(
            1440,
            Math.round(patch.speedtestIntervalMinutes)
          );
        }
        if (
          patch.operatingMode === 'normal' ||
          patch.operatingMode === 'focus' ||
          patch.operatingMode === 'travel' ||
          patch.operatingMode === 'emergency' ||
          patch.operatingMode === 'chill'
        ) {
          s.settings.operatingMode = patch.operatingMode;
        }
        if (typeof patch.compactUiMode === 'boolean') {
          s.settings.compactUiMode = patch.compactUiMode;
        }
        if (typeof patch.compactLocalPrompt === 'boolean') {
          s.settings.compactLocalPrompt = patch.compactLocalPrompt;
        }
        if (typeof patch.timezone === 'string' && patch.timezone.trim()) {
          s.settings.timezone = patch.timezone.trim();
        }
        if (typeof patch.telegramStreamEdit === 'boolean') {
          s.settings.telegramStreamEdit = patch.telegramStreamEdit;
        }
        if (
          typeof patch.telegramMessageDebounceMs === 'number' &&
          patch.telegramMessageDebounceMs >= 0
        ) {
          s.settings.telegramMessageDebounceMs = Math.min(
            5000,
            Math.round(patch.telegramMessageDebounceMs)
          );
        }
        if (
          typeof patch.currencyAlertThresholdHuf === 'number' &&
          patch.currencyAlertThresholdHuf >= 0
        ) {
          s.settings.currencyAlertThresholdHuf = Math.round(patch.currencyAlertThresholdHuf);
        }
        if (typeof patch.dailyCloudCostFallbackToOllama === 'boolean') {
          s.settings.dailyCloudCostFallbackToOllama = patch.dailyCloudCostFallbackToOllama;
        }
        if (typeof patch.autoWatchdogRollbackEnabled === 'boolean') {
          s.settings.autoWatchdogRollbackEnabled = patch.autoWatchdogRollbackEnabled;
        }
        if (typeof patch.watchdogTimeoutSeconds === 'number' && patch.watchdogTimeoutSeconds >= 5) {
          s.settings.watchdogTimeoutSeconds = Math.min(
            120,
            Math.round(patch.watchdogTimeoutSeconds)
          );
        }
        if (
          typeof patch.circuitBreakerMaxFailures === 'number' &&
          patch.circuitBreakerMaxFailures >= 2
        ) {
          s.settings.circuitBreakerMaxFailures = Math.min(
            20,
            Math.round(patch.circuitBreakerMaxFailures)
          );
        }
        if (
          typeof patch.circuitBreakerDailyActionCap === 'number' &&
          patch.circuitBreakerDailyActionCap >= 5
        ) {
          s.settings.circuitBreakerDailyActionCap = Math.min(
            500,
            Math.round(patch.circuitBreakerDailyActionCap)
          );
        }
        if (typeof patch.exceptionTelegramSummaryHour === 'number') {
          s.settings.exceptionTelegramSummaryHour = Math.min(
            23,
            Math.max(0, Math.round(patch.exceptionTelegramSummaryHour))
          );
        }
        // Smart features v10 toggles & parameters (A2-A4, B5-B11)
        if (typeof patch.skillAutoImproveEnabled === 'boolean')
          s.settings.skillAutoImproveEnabled = patch.skillAutoImproveEnabled;
        if (typeof patch.weeklyBenchmarkEnabled === 'boolean')
          s.settings.weeklyBenchmarkEnabled = patch.weeklyBenchmarkEnabled;
        if (typeof patch.mcpAutoDiscoverEnabled === 'boolean')
          s.settings.mcpAutoDiscoverEnabled = patch.mcpAutoDiscoverEnabled;
        if (typeof patch.mcpCatalogPath === 'string')
          s.settings.mcpCatalogPath = patch.mcpCatalogPath.trim();
        if (typeof patch.mcpCatalogUrl === 'string')
          s.settings.mcpCatalogUrl = patch.mcpCatalogUrl.trim();
        if (Array.isArray(patch.mcpWhitelistedCatalogSources)) {
          s.settings.mcpWhitelistedCatalogSources = patch.mcpWhitelistedCatalogSources
            .map((x) => String(x).trim())
            .filter(Boolean);
        }
        if (Array.isArray(patch.mcpWhitelistedStdioCommands)) {
          s.settings.mcpWhitelistedStdioCommands = patch.mcpWhitelistedStdioCommands
            .map((x) => String(x).trim())
            .filter(Boolean);
        }
        if (Array.isArray(patch.mcpWhitelistedHttpHosts)) {
          s.settings.mcpWhitelistedHttpHosts = patch.mcpWhitelistedHttpHosts
            .map((x) => String(x).trim().toLowerCase())
            .filter(Boolean);
        }
        if (typeof patch.morningNightReportEnabled === 'boolean')
          s.settings.morningNightReportEnabled = patch.morningNightReportEnabled;
        if (typeof patch.ruleAutomationsEnabled === 'boolean')
          s.settings.ruleAutomationsEnabled = patch.ruleAutomationsEnabled;
        if (typeof patch.externalEncryptedBackupEnabled === 'boolean')
          s.settings.externalEncryptedBackupEnabled = patch.externalEncryptedBackupEnabled;
        if (
          patch.externalBackupType === 'none' ||
          patch.externalBackupType === 'usb_mount' ||
          patch.externalBackupType === 'ssh_rsync' ||
          patch.externalBackupType === 's3_compatible'
        ) {
          s.settings.externalBackupType = patch.externalBackupType;
        }
        if (typeof patch.externalBackupTarget === 'string')
          s.settings.externalBackupTarget = patch.externalBackupTarget.trim();
        if (typeof patch.externalBackupS3Bucket === 'string')
          s.settings.externalBackupS3Bucket = patch.externalBackupS3Bucket.trim();
        if (typeof patch.externalBackupS3Region === 'string')
          s.settings.externalBackupS3Region = patch.externalBackupS3Region.trim();
        if (typeof patch.externalBackupS3Endpoint === 'string')
          s.settings.externalBackupS3Endpoint = patch.externalBackupS3Endpoint.trim();
        if (typeof patch.costEnergyMonitorEnabled === 'boolean')
          s.settings.costEnergyMonitorEnabled = patch.costEnergyMonitorEnabled;
        if (typeof patch.hostTdpWatts === 'number' && patch.hostTdpWatts >= 1)
          s.settings.hostTdpWatts = Math.min(2000, patch.hostTdpWatts);
        if (typeof patch.electricityPricePerKwh === 'number' && patch.electricityPricePerKwh >= 0) {
          s.settings.electricityPricePerKwh = patch.electricityPricePerKwh;
        }
        if (typeof patch.electricityCurrency === 'string' && patch.electricityCurrency.trim()) {
          s.settings.electricityCurrency = patch.electricityCurrency.trim().toUpperCase();
        }
        if (typeof patch.calendarEmailIntegrationEnabled === 'boolean') {
          s.settings.calendarEmailIntegrationEnabled = patch.calendarEmailIntegrationEnabled;
        }
        if (typeof patch.emailCalendarWriteEnabled === 'boolean') {
          s.settings.emailCalendarWriteEnabled = patch.emailCalendarWriteEnabled;
        }
        if (typeof patch.smartHomeHabitLearningEnabled === 'boolean') {
          s.settings.smartHomeHabitLearningEnabled = patch.smartHomeHabitLearningEnabled;
        }
        if (typeof patch.webPushEnabled === 'boolean')
          s.settings.webPushEnabled = patch.webPushEnabled;
        if (typeof patch.voiceControlEnabled === 'boolean')
          s.settings.voiceControlEnabled = patch.voiceControlEnabled;
        if (
          patch.routingPreset === 'eco' ||
          patch.routingPreset === 'balanced' ||
          patch.routingPreset === 'max_quality'
        ) {
          s.settings.routingPreset = patch.routingPreset;
        }
        if (typeof patch.promptBudgetGuardUsd === 'number' && patch.promptBudgetGuardUsd >= 0.01) {
          s.settings.promptBudgetGuardUsd = Math.min(
            100,
            Number(patch.promptBudgetGuardUsd.toFixed(4))
          );
        }
        if (
          typeof patch.defaultSolarLat === 'number' &&
          patch.defaultSolarLat >= -90 &&
          patch.defaultSolarLat <= 90
        ) {
          s.settings.defaultSolarLat = Number(patch.defaultSolarLat.toFixed(4));
        }
        if (
          typeof patch.defaultSolarLon === 'number' &&
          patch.defaultSolarLon >= -180 &&
          patch.defaultSolarLon <= 180
        ) {
          s.settings.defaultSolarLon = Number(patch.defaultSolarLon.toFixed(4));
        }
        if (patch.holidayCountry === 'HU') {
          s.settings.holidayCountry = 'HU';
        }
        if (typeof patch.agentAskWhenUncertain === 'boolean') {
          s.settings.agentAskWhenUncertain = patch.agentAskWhenUncertain;
        }
        // Batch 04 Smart Home & Comms settings (privacy switches guarded against agent header)
        if (
          typeof patch.energyKwhPriceHuf === 'number' &&
          Number.isFinite(patch.energyKwhPriceHuf) &&
          patch.energyKwhPriceHuf >= 1
        ) {
          s.settings.energyKwhPriceHuf = Math.min(2000, Math.round(patch.energyKwhPriceHuf));
        }
        if (
          typeof patch.smarthomePresenceHomeDelayMin === 'number' &&
          Number.isFinite(patch.smarthomePresenceHomeDelayMin)
        ) {
          s.settings.smarthomePresenceHomeDelayMin = Math.max(
            0,
            Math.min(60, Math.round(patch.smarthomePresenceHomeDelayMin))
          );
        }
        if (
          typeof patch.cameraCloudUploadAllowed === 'boolean' &&
          !req.headers['x-novaswarm-tool']
        ) {
          s.settings.cameraCloudUploadAllowed = patch.cameraCloudUploadAllowed;
        }
        if (typeof patch.quietHoursEnabled === 'boolean') {
          s.settings.quietHoursEnabled = patch.quietHoursEnabled;
        }
        if (
          typeof patch.quietHoursStart === 'string' &&
          /^\d{2}:\d{2}$/.test(patch.quietHoursStart.trim())
        ) {
          s.settings.quietHoursStart = patch.quietHoursStart.trim();
        }
        if (
          typeof patch.quietHoursEnd === 'string' &&
          /^\d{2}:\d{2}$/.test(patch.quietHoursEnd.trim())
        ) {
          s.settings.quietHoursEnd = patch.quietHoursEnd.trim();
        }
        if (typeof patch.digestIntervalMinutes === 'number' && patch.digestIntervalMinutes >= 5) {
          s.settings.digestIntervalMinutes = Math.min(
            1440,
            Math.round(patch.digestIntervalMinutes)
          );
        }
        if (typeof patch.multilingualAutoReplyEnabled === 'boolean') {
          s.settings.multilingualAutoReplyEnabled = patch.multilingualAutoReplyEnabled;
        }
        if (typeof patch.calendarInviteEnabled === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.calendarInviteEnabled = patch.calendarInviteEnabled;
        }
        // Batch 05 Agenda & Personal Finance settings (financeCloudAiAllowed defaults false & tamper-guarded)
        if (typeof patch.financeCloudAiAllowed === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.financeCloudAiAllowed = patch.financeCloudAiAllowed;
        }
        if (typeof patch.focusGuardActive === 'boolean') {
          s.settings.focusGuardActive = patch.focusGuardActive;
          if (!patch.focusGuardActive) s.settings.focusGuardUntil = null;
        }
        if (typeof patch.focusGuardAllowUrgent === 'boolean') {
          s.settings.focusGuardAllowUrgent = patch.focusGuardAllowUrgent;
        }
        // Batch 06 Health & Lifestyle privacy switch (local-first default false & tamper-guarded)
        if (typeof patch.healthCloudAiAllowed === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.healthCloudAiAllowed = patch.healthCloudAiAllowed;
        }
        // Batch 07 Travel, Family & Business settings (familyCloudAiAllowed & robotsRespectEnabled tamper-guarded)
        if (typeof patch.familyCloudAiAllowed === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.familyCloudAiAllowed = patch.familyCloudAiAllowed;
        }
        if (
          typeof patch.familyActiveRole === 'string' &&
          ['owner', 'adult', 'kid', 'guest'].includes(patch.familyActiveRole) &&
          !req.headers['x-novaswarm-tool']
        ) {
          s.settings.familyActiveRole = patch.familyActiveRole;
        }
        if (
          typeof patch.defaultTravelOriginCity === 'string' &&
          patch.defaultTravelOriginCity.trim()
        ) {
          s.settings.defaultTravelOriginCity = patch.defaultTravelOriginCity.trim().slice(0, 80);
        }
        if (typeof patch.robotsRespectEnabled === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.robotsRespectEnabled = patch.robotsRespectEnabled;
        }
        // Batch 08 Data, Office & External Integrations privacy/safety switches (tamper-guarded)
        if (typeof patch.dataCloudAiAllowed === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.dataCloudAiAllowed = patch.dataCloudAiAllowed;
        }
        if (typeof patch.sqlReadOnlyEnforced === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.sqlReadOnlyEnforced = patch.sqlReadOnlyEnforced;
        }
        if (
          typeof patch.integrationsWriteEnabled === 'boolean' &&
          !req.headers['x-novaswarm-tool']
        ) {
          s.settings.integrationsWriteEnabled = patch.integrationsWriteEnabled;
        }
        if (
          typeof patch.integrationsDefaultTimeoutMs === 'number' &&
          Number.isFinite(patch.integrationsDefaultTimeoutMs)
        ) {
          s.settings.integrationsDefaultTimeoutMs = Math.max(
            500,
            Math.min(30_000, Math.round(patch.integrationsDefaultTimeoutMs))
          );
        }
        // Batch 09 Privacy & Risk-based Autonomy controls (tamper-guarded against agent tool header)
        if (
          typeof patch.privacyLocalOnlySensitive === 'boolean' &&
          !req.headers['x-novaswarm-tool']
        ) {
          s.settings.privacyLocalOnlySensitive = patch.privacyLocalOnlySensitive;
        }
        if (typeof patch.privacyAutoMaskInbound === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.privacyAutoMaskInbound = patch.privacyAutoMaskInbound;
        }
        if (
          typeof patch.riskBasedPostAlertInFullMode === 'boolean' &&
          !req.headers['x-novaswarm-tool']
        ) {
          s.settings.riskBasedPostAlertInFullMode = patch.riskBasedPostAlertInFullMode;
        }
        // Batch 10 Voice profile, quiet mode, file sharing & QA controls (tamper-guarded against agent tool header)
        if (
          typeof patch.voiceProfileSpeed === 'number' &&
          Number.isFinite(patch.voiceProfileSpeed)
        ) {
          s.settings.voiceProfileSpeed = Math.max(
            0.5,
            Math.min(2.0, Number(patch.voiceProfileSpeed.toFixed(2)))
          );
        }
        if (
          typeof patch.voiceProfilePitch === 'number' &&
          Number.isFinite(patch.voiceProfilePitch)
        ) {
          s.settings.voiceProfilePitch = Math.max(
            0.5,
            Math.min(2.0, Number(patch.voiceProfilePitch.toFixed(2)))
          );
        }
        if (typeof patch.voiceProfileVoiceName === 'string' && patch.voiceProfileVoiceName.trim()) {
          s.settings.voiceProfileVoiceName = patch.voiceProfileVoiceName.trim().slice(0, 64);
        }
        if (typeof patch.voiceNightQuietEnabled === 'boolean') {
          s.settings.voiceNightQuietEnabled = patch.voiceNightQuietEnabled;
        }
        if (
          typeof patch.voiceNightQuietStart === 'string' &&
          /^\d{2}:\d{2}$/.test(patch.voiceNightQuietStart.trim())
        ) {
          s.settings.voiceNightQuietStart = patch.voiceNightQuietStart.trim();
        }
        if (
          typeof patch.voiceNightQuietEnd === 'string' &&
          /^\d{2}:\d{2}$/.test(patch.voiceNightQuietEnd.trim())
        ) {
          s.settings.voiceNightQuietEnd = patch.voiceNightQuietEnd.trim();
        }
        if (typeof patch.voiceActionFeedbackEnabled === 'boolean') {
          s.settings.voiceActionFeedbackEnabled = patch.voiceActionFeedbackEnabled;
        }
        if (
          typeof patch.voiceSmartHomeWriteEnabled === 'boolean' &&
          !req.headers['x-novaswarm-tool']
        ) {
          s.settings.voiceSmartHomeWriteEnabled = patch.voiceSmartHomeWriteEnabled;
        }
        if (
          typeof patch.downloadManagerAllowExternal === 'boolean' &&
          !req.headers['x-novaswarm-tool']
        ) {
          s.settings.downloadManagerAllowExternal = patch.downloadManagerAllowExternal;
        }
        if (typeof patch.syncthingUrl === 'string') {
          s.settings.syncthingUrl = patch.syncthingUrl.trim();
        }
        if (typeof patch.qaMockProvidersEnabled === 'boolean' && !req.headers['x-novaswarm-tool']) {
          s.settings.qaMockProvidersEnabled = patch.qaMockProvidersEnabled;
        }
        if (typeof patch.highContrastMode === 'boolean') {
          s.settings.highContrastMode = patch.highContrastMode;
        }
        if (typeof patch.agentSelfCritiquePass === 'boolean') {
          s.settings.agentSelfCritiquePass = patch.agentSelfCritiquePass;
        }
        if (typeof patch.proactiveFollowUpSuggestions === 'boolean') {
          s.settings.proactiveFollowUpSuggestions = patch.proactiveFollowUpSuggestions;
        }
        if (
          patch.adaptiveVerbosity === 'concise' ||
          patch.adaptiveVerbosity === 'balanced' ||
          patch.adaptiveVerbosity === 'exhaustive'
        ) {
          s.settings.adaptiveVerbosity = patch.adaptiveVerbosity;
        }
      });
      if (typeof patch.externalBackupPassword === 'string' && patch.externalBackupPassword.trim()) {
        saveExternalBackupPassword(patch.externalBackupPassword.trim());
      }
      if (typeof patch.externalBackupS3Token === 'string' && patch.externalBackupS3Token.trim()) {
        setNamedSecret('external_backup_s3_token', patch.externalBackupS3Token.trim());
      }

      appendAuditLog({
        type: 'system',
        sourceAgentId: 'user',
        sourceAgentName: 'Beállítások',
        message: 'Rendszerbeállítások frissítve.',
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, settings: getState().settings });
    } catch (err) {
      handleErr(res, err);
    }
  });
}
