import crypto from 'node:crypto';
import express from 'express';
import { recordLoginEvent } from '../security/defensiveSuite';
import { createBatch03Router } from './agentAutomationRouter';
import { createBatch04Router } from './smarthomeNetworkCommsRouter';
import { createBatch05Router } from './devToolsAgendaFinanceRouter';
import { createBatch06Router } from './learningHealthMediaRouter';
import { createBatch07Router } from './travelFamilyBusinessRouter';
import { createBatch08Router } from './dataDocsTestingRouter';
import { createBatch09Router } from './autonomyCollabRouter';
import { createBatch10Router } from './voiceFilesIntegrationsRouter';
import {
  applyApprovedRouterBlock,
  syncLifecycleWithInventory,
} from '../network/networkDiagnosticsSuite';
import type {
  Agent,
  ChannelConnectorType,
  DashboardWidgetConfig,
  ExecutionPreset,
  ExpenseRecord,
  IdeaItem,
  IdeaStatus,
  KanbanCard,
  KanbanPriority,
  KanbanStatus,
  McpAuthType,
  McpPendingInstall,
  McpTransport,
  MemoryTier,
  MessageAttachment,
  PromptTemplate,
  ProviderId,
  SessionIsolationMode,
  Settings,
  WorkflowDefinition,
} from '../../shared/types';
import {
  auditRecentCycle,
  breakdownKanbanCardWithAi,
  buildNightShiftMorningReport,
  createAgent,
  forkThreadFromMessage,
  handleCouncilTurn,
  handleUserTurn,
  regenerateLastTurn,
  rollbackNightShiftChange,
  runAutonomousKanbanWorkerTick,
  SELF_DOCUMENTATION_TEXT,
} from '../agents/engine';
import {
  buildSvgChartArtifact,
  createCustomWebhook,
  evaluateHomeAssistantWorkflowTriggers,
  executeWorkflow,
  exportSanitizedBundle,
  importSanitizedBundle,
  logFocusSession,
  runSandboxedCodeInterpreter,
  toggleHabitCheckin,
} from '../automation/workflowsAndProductivity';
import {
  createChannelConnector,
  deleteChannelConnector,
  handleInboundChannelEvent,
  pollExternalChannels,
  resolvePairingRequest,
  sendToChannelConnector,
  updateChannelPollingConfig,
} from '../channels/connectors';
import {
  dispatchWebPushNotification,
  ensureVapidKeys,
  removeWebPushSubscription,
  saveWebPushSubscription,
} from '../channels/webPush';
import {
  applyReflexionSuggestion,
  promoteDreamSkillDraft,
  runDreamingCycle,
} from '../dreaming/engine';
import {
  addFederationPeer,
  handoffKanbanToPeer,
  pingFederationPeer,
  receiveFederationMessage,
  receiveKanbanHandoff,
  receiveSharedMemories,
  removeFederationPeer,
  sendFederationMessage,
  syncSharedMemoriesWithPeers,
  verifyFederationInboundAuth,
} from '../federation/bridge';
import { createVirtualKey, revokeVirtualKey } from '../gateway/openaiProxy';
import { runExternalEncryptedBackup, saveExternalBackupPassword } from '../infra/externalBackup';
import {
  addSshProfile,
  checkAllSslTargets,
  controlDockerContainer,
  ensureKanbanGitBranch,
  executeSshProfileCommand,
  getDockerContainerLogs,
  getVpnStatus,
  inspectAndAnalyzeSystemdUnit,
  inspectDiskHealth,
  listDockerContainers,
  listSystemdUnits,
  readSafeEnvConfig,
  runHostSelfDiagnostics,
  runRsyncExternalBackup,
  scanLanDevices,
  updateSafeEnvConfig,
} from '../infra/hostAdmin';
import {
  computeSecurityHardeningScore,
  decryptFileAes256,
  encryptFileAes256,
  ensureKanbanWorktree,
  executeSshFleetBulk,
  exploreDatabase,
  generateDockerComposeTemplate,
  generateReverseProxyTemplate,
  getOtaCommitHistory,
  inspectFirewallAndOpenPorts,
  inspectHardwareSensorsAndGpio,
  inspectLinuxCronAndTimers,
  inspectReverseProxyConfigs,
  inspectSystemdDependenciesAndResources,
  proposeUfwRule,
  removeKanbanWorktree,
  rollbackOtaToCommit,
  runNetworkDiagnostics,
} from '../infra/superAdmin';
import {
  callHomeAssistantService,
  categorizeMerchant,
  createCalendarEventGuarded,
  deleteCalendarEventGuarded,
  fetchEmailBodyByUid,
  generateDailyBriefingText,
  getScheduleAwareness,
  importExpensesFromCsv,
  parseIcsCalendarText,
  publishMqttMessage,
  queryHomeAssistantStates,
  refreshAllRssFeeds,
  sendEmailViaSmtp,
  syncRecentEmailsViaImap,
  syncWatchedGithubRepo,
  updateEmailConfig,
} from '../integrations/ecosystem';
import {
  autonomousDiscoverAndInstallMcp,
  buildGoogleOAuthUrl,
  type CatalogTemplate,
  decideMcpInstall,
  fetchExternalCatalogWithOrigin,
  listMcpTools,
  loadLocalMcpCatalog,
  registerMcpServer,
  resolvePendingMcpInstall,
  testMcpConnection,
  uninstallMcpServer,
  updateMcpCredentials,
} from '../mcp/manager';
import {
  addPersistentMemory,
  addPersistentMemoryAsync,
  deleteVaultNote,
  ensureDailyObsidianNote,
  getMemoryGraphData,
  getVaultBacklinks,
  listObsidianNotes,
  readVaultNote,
  restoreSupersededMemory,
  runSalienceDecayAndTiering,
  saveVaultNote,
  searchMemoriesAsync,
  searchObsidianVault,
} from '../memory/vectorStore';
import {
  addFlashcard,
  addSharedListItem,
  addSubscription,
  aiCompareTexts,
  chapterizeAudioBase64,
  checkPasswordStrengthAndBreach,
  checkWatchedPages,
  computeSideBySideDiff,
  executeApiStudioRequest,
  exportFlashcardsCsv,
  extractYoutubeTranscriptAndCards,
  fetchOpenMeteoWeather,
  generateStructuredReport,
  getOrCreateDefaultSharedList,
  getSubscriptionSummary,
  registerDynamicTool,
  removeSharedListItem,
  reviewFlashcardSM2,
  reviewGitDiffOrPr,
  runAgentCapabilityBenchmark,
  runAutonomousMission,
  runDeepResearch,
  runPromptArena,
  runSwarmAutoDoctor,
  saveDailyJournalEntry,
  scanAndImportGithubSkill,
  toggleSharedListItem,
  translateTextForInterpreter,
} from '../power/universalSuite';
import {
  addProviderKey,
  addProviderKeysBulk,
  clearResponseCache,
  computeMonthlyProjection,
  discoverModels,
  generateImageArtifactWithGemini,
  getLlmQueueStatus,
  getModelRankingsPreview,
  getResponseCacheSize,
  invokeWithFailover,
  processLlmRequestQueueTick,
  removeProviderKey,
  resetProviderCooldowns,
  transcribeAudioBuffer,
  unloadOllamaModel,
  updateProviderKeyConfig,
  warmOllamaModel,
} from '../providers/router';
import { analyzeGeminiProjectSharing } from '../providers/smartRouting';
import {
  benchmarkOllamaModel,
  detectDetailedHardware,
  reselectOllamaSuite,
} from '../system/ollamaSelector';
import {
  getOfflinePackStats,
  ingestDocumentToRag,
  listRagDocuments,
  searchOfflineKnowledgePack,
} from '../rag/documents';
import {
  detectActiveSandboxBackend,
  getSandboxCapabilities,
  runDestructiveSandboxProof,
} from '../sandbox/supervisorSandbox';
import {
  authenticateOperatorPassword,
  checkLoginRateLimit,
  clearLoginFailures,
  consumeOneTimeSetupCode,
  ensureOneTimeSetupCode,
  extractClientIp,
  hasValidHumanSessionCookie,
  isRequestAuthorized,
  issueSessionToken,
  recordLoginFailure,
  requireWebAuthMiddleware,
  verifyOneTimeSetupCode,
  WEB_SESSION_COOKIE_NAME,
} from '../security/auth';
import {
  checkSudoNopasswd,
  clampExecTimeoutSeconds,
  clampLongExecTimeoutSeconds,
  getCachedSudoStatus,
  getChangedSecuritySettingsKeys,
  getPhoenixAutonomyStatus,
  maybeRunDailyAutoPhoenixSnapshot,
  toggleFullAutonomyProfile,
} from '../security/autonomyProfile';
import {
  activateKillSwitch,
  assertHostPermission,
  deactivateKillSwitch,
  HostPermissionDeniedError,
  KillSwitchActiveError,
  resolveApproval,
} from '../security/permissionGate';
import {
  activateEmergencyLockdown,
  CircuitBreakerOpenError,
  getTotalAutonomySummary,
  InviolableGuaranteeError,
  isSystemLockedDown,
  resetTaskCircuit,
  restoreSecuritySnapshot,
  runSecurityWatchdog,
  toggleTotalAutonomyMode,
  unlockEmergencyLockdown,
  UntrustedInjectionBlockedError,
} from '../security/totalAutonomy';
import {
  assignDeviceToRoom,
  detectHabitPatternsAndProposeAutomations,
  discoverLanDevicesSafe,
  executeDeviceControl,
  resolveHabitProposal,
  saveDeviceCredentialsSafe,
  suggestRoomsForDevices,
  undoDeviceAction,
} from '../network/deviceDiscoveryAndAdapters';
import {
  buildOrRefreshWorldModel,
  evaluateMcpRoiAndDiscover,
  resolveWeeklyRoutingRecommendation,
  runGoalLoopCycle,
  runWeeklySelfEvaluationBenchmark,
} from '../agents/autonomyOrchestrator';
import {
  applyGuardedSelfModification,
  ForbiddenZoneError,
  getCommitDiff,
  getRecentGitHistory,
  rollbackSelfModToCommit,
  SecretLeakDetectedError,
} from '../selfmod/gitGuard';
import {
  addSkillPitfall,
  createAndValidateSkill,
  deleteSkill,
  executeSkillInSandbox,
  exportSkillsBundle,
  importSkillsBundle,
  runSkillSelfTest,
  searchRelevantSkills,
  updateSkill,
} from '../skills/loader';
import { computeCostAndEnergyReport } from '../system/costEnergyMonitor';
import { redactLeakedSecrets } from '../security/egressAndCrypto';
import {
  appendAuditLog,
  createApprovalRequest,
  getState,
  hasWebAuthPassword,
  normalizePasswordInput,
  setAgentTelegramTokenSecret,
  setNamedSecret,
  setTelegramTokenSecret,
  setWebAuthPassword,
  updateState,
  verifyAuditJsonlChain,
  verifyAuditLogChain,
} from '../state/store';
import {
  addUptimeTarget,
  applyOtaUpdate,
  checkOtaUpdates,
  collectHardwareMetrics,
  createBackupPoint,
  getOtaGitDiff,
  maybeSendDailyAuditAnchorToTelegram,
  registerCronTask,
  removeUptimeTarget,
  requestOsPackageUpgradeAsync,
  restoreBackupPoint,
  runHeartbeatTick,
  runUptimeChecks,
  speakOnHostSpeaker,
} from '../system/ops';
import {
  notifyApprovalToTelegram,
  processTelegramInput,
  sendTelegramMessage,
} from '../telegram/bot';
import {
  closeTerminalSession,
  createTerminalSession,
  getTerminalBuffer,
  getTerminalRecording,
  listTerminalRecordings,
  listTerminalSessions,
} from '../terminal/ptyManager';
import {
  detectHeadlessBrowserBinary,
  performWebSearch,
  runHeadlessBrowserAction,
} from '../web/searchAndBrowser';
import { buildExtendedOpenApiSpec } from '../platform/openapi';
import { runUnifiedDoctor } from '../platform/reliabilityAndDiagnostics';
import { createBatch02Router } from './piOpsSecurityRouter';
import { createPlatformRouter } from './platformRouter';
import { createUniversalV3Router } from './nightShiftOpsRouter';
import { createUniversalV4Router } from './hardwareNetWorkbenchRouter';
import { createUniversalV5Router } from './migrationAutopilotRouter';
import { createUniversalV6Router } from './autonomyRulesLabRouter';
import { createUniversalV7Router } from './knowledgeDecisionsLabRouter';
import { createUniversalV8Router } from './agentEcosystemLabRouter';
import fs from 'node:fs';
import path from 'node:path';

export function createApiRouter(
  broadcastEvent: (type: string, payload?: unknown) => void
): express.Router {
  const router = express.Router();

  router.use(requireWebAuthMiddleware);

  router.use((req, res, next) => {
    if (!isSystemLockedDown() || req.method === 'GET') {
      return next();
    }
    const allowedWhileLocked = new Set([
      '/auth/login',
      '/auth/logout',
      '/auth/status',
      '/total-autonomy/unlock',
      '/total-autonomy/restore',
      '/kill-switch',
    ]);
    if (allowedWhileLocked.has(req.path)) {
      return next();
    }
    return res.status(423).json({
      error:
        'A Vészleállítás (LOCKDOWN) aktív — minden rendszer- és ügynökművelet zárolva van a tulajdonosi feloldásig.',
      code: 'SYSTEM_LOCKED_DOWN',
    });
  });

  const handleErr = (res: express.Response, err: unknown) => {
    if (err instanceof HostPermissionDeniedError || err instanceof KillSwitchActiveError) {
      return res.status(403).json({ error: err.message, code: err.code });
    }
    if (
      err instanceof ForbiddenZoneError ||
      err instanceof SecretLeakDetectedError ||
      err instanceof InviolableGuaranteeError ||
      err instanceof UntrustedInjectionBlockedError
    ) {
      return res.status(403).json({ error: err.message, code: err.code });
    }
    if (err instanceof CircuitBreakerOpenError) {
      return res.status(423).json({ error: err.message, code: err.code });
    }
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(400).json({ error: msg });
  };

  // LAN Operator Auth endpoints
  router.get('/auth/status', (req, res) => {
    const s = getState().settings;
    const hasPw = hasWebAuthPassword();
    const missingPasswordState = Boolean(s.webAuthEnabled && !hasPw);
    if (missingPasswordState) {
      ensureOneTimeSetupCode();
    }
    res.json({
      webAuthEnabled: s.webAuthEnabled,
      webAuthHasPassword: hasPw,
      missingPasswordState,
      authClaimRequired: missingPasswordState,
      setupCodeRequired: missingPasswordState,
      authenticated: isRequestAuthorized(req.headers),
      language: s.language,
    });
  });

  router.post('/auth/login', (req, res) => {
    const s = getState().settings;
    const hasPw = hasWebAuthPassword();
    const clientIp = extractClientIp(req);
    const userAgent =
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'unknown';

    if (!s.webAuthEnabled && !hasPw) {
      recordLoginEvent({ ip: clientIp, userAgent, ok: true, mode: 'passwordless_lan' });
      return res.json({ ok: true, authenticated: true, passwordlessMode: true });
    }
    if (s.webAuthEnabled && !hasPw) {
      recordLoginEvent({
        ip: clientIp,
        userAgent,
        ok: false,
        mode: 'password',
        reason: 'NO_PASSWORD_CONFIGURED',
      });
      return res.status(401).json({
        error:
          "Félbehagyott telepítés: nincs beállított operátori jelszó. Állíts be jelszót helyben vagy a 'novaswarm set-password' paranccsal.",
        code: 'NO_PASSWORD_CONFIGURED',
      });
    }

    const rateCheck = checkLoginRateLimit(clientIp);
    if (!rateCheck.allowed) {
      recordLoginEvent({
        ip: clientIp,
        userAgent,
        ok: false,
        mode: 'password',
        reason: 'AUTH_RATE_LIMITED',
      });
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'web-auth',
        sourceAgentName: 'Web Hitelesítés',
        message: `Blokkolt belépési kísérlet zár alatt (IP: ${clientIp}, hátralevő idő: ${rateCheck.retryAfterSeconds} mp).`,
        verifiedExecution: true,
      });
      res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      return res.status(429).json({
        error: `Túl sok sikertelen belépési kísérlet. Próbáld újra ${rateCheck.retryAfterSeconds} másodperc múlva.`,
        code: 'AUTH_RATE_LIMITED',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    const { password } = req.body as { password?: string };
    const normalizedPw = normalizePasswordInput(password || '');
    if (!normalizedPw) return res.status(400).json({ error: 'Jelszó megadása kötelező.' });
    const token = authenticateOperatorPassword(normalizedPw);
    if (!token) {
      const fail = recordLoginFailure(clientIp);
      recordLoginEvent({
        ip: clientIp,
        userAgent,
        ok: false,
        mode: 'password',
        reason: 'INVALID_PASSWORD',
      });
      return res.status(401).json({
        error:
          fail.retryAfterSeconds > 0
            ? `Hibás operátori jelszó. Exponenciális fiókzár aktiválva (${fail.retryAfterSeconds} mp).`
            : 'Hibás operátori jelszó.',
        remainingAttempts: Math.max(0, 5 - fail.failures),
      });
    }
    clearLoginFailures(clientIp);
    const loginMeta = recordLoginEvent({ ip: clientIp, userAgent, ok: true, mode: 'password' });
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(WEB_SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json({ ok: true, authenticated: true, isNewDevice: loginMeta.isNewDevice });
  });

  router.post('/auth/logout', (req, res) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.clearCookie(WEB_SESSION_COOKIE_NAME, {
      path: '/',
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
    });
    res.json({ ok: true });
  });

  router.post('/auth/password', (req, res) => {
    const alreadyHasPw = hasWebAuthPassword();
    const currentSettings = getState().settings;
    if (alreadyHasPw && !isRequestAuthorized(req.headers)) {
      return res.status(401).json({
        error:
          'A jelszó módosításához vagy a zár átkapcsolásához meglévő operátori bejelentkezés szükséges.',
        code: 'WEB_AUTH_REQUIRED',
      });
    }

    const { password, enable, setupCode } = req.body as {
      password?: string;
      enable?: boolean;
      setupCode?: string;
    };

    // Only enforce one-time setup code if webAuthEnabled is already locked on without a password;
    // in intentional passwordless LAN mode (!webAuthEnabled), setting an initial password from the banner/settings works directly.
    if (!alreadyHasPw && currentSettings.webAuthEnabled) {
      const clientIp = extractClientIp(req);
      const rateCheck = checkLoginRateLimit(clientIp);
      if (!rateCheck.allowed) {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
        return res.status(429).json({
          error: `Túl sok hibás setup-kód kísérlet. Próbáld újra ${rateCheck.retryAfterSeconds} másodperc múlva.`,
          code: 'AUTH_RATE_LIMITED',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        });
      }
      if (!verifyOneTimeSetupCode(setupCode)) {
        recordLoginFailure(clientIp, Date.now(), 'Érvénytelen egyszeri setup-kód');
        return res.status(403).json({
          error:
            'Érvénytelen vagy hiányzó egyszeri setup-kód. Olvasd ki a szerver konzolról vagy a .novaswarm-setup.log fájlból!',
          code: 'INVALID_SETUP_CODE',
        });
      }
    }

    const normalizedPw = normalizePasswordInput(typeof password === 'string' ? password : '');
    if (normalizedPw.length > 0) {
      if (normalizedPw.length < 8) {
        return res.status(400).json({ error: 'A jelszónak legalább 8 karakterből kell állnia.' });
      }
      setWebAuthPassword(normalizedPw);
      if (!alreadyHasPw) {
        consumeOneTimeSetupCode();
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'web-auth',
          sourceAgentName: 'Web Hitelesítés',
          message: currentSettings.webAuthEnabled
            ? 'Első operátori jelszó beállítva az egyszeri setup-kód felhasználásával (kód érvénytelenítve).'
            : 'Operátori jelszó beállítva jelszó nélküli LAN módból — LAN webes zár bekapcsolva.',
          verifiedExecution: true,
        });
      } else {
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'web-auth',
          sourceAgentName: 'Web Hitelesítés',
          message: 'Operátori jelszó módosítva.',
          verifiedExecution: true,
        });
      }
    }
    const hasPw = hasWebAuthPassword();
    if (enable && !hasPw) {
      return res
        .status(400)
        .json({ error: 'Előbb állíts be operátori jelszót a LAN zár bekapcsolásához.' });
    }
    updateState((s) => {
      s.settings.webAuthHasPassword = hasPw;
      if (typeof enable === 'boolean') {
        s.settings.webAuthEnabled = enable && hasPw;
      } else if (hasPw && !alreadyHasPw) {
        s.settings.webAuthEnabled = true;
      }
    });
    if (hasPw) {
      res.cookie(WEB_SESSION_COOKIE_NAME, issueSessionToken(), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    broadcastEvent('state:updated');
    res.json({
      ok: true,
      webAuthEnabled: getState().settings.webAuthEnabled,
      webAuthHasPassword: hasPw,
    });
  });

  router.get('/state', (_req, res) => {
    const state = getState();
    const hardware = collectHardwareMetrics();
    const terminalSessions = listTerminalSessions();
    const sudoStatus = getCachedSudoStatus() || checkSudoNopasswd();
    const phoenixAutonomy = getPhoenixAutonomyStatus();
    res.json({
      state,
      hardware,
      terminalSessions,
      cacheSize: getResponseCacheSize(),
      sandboxBackend: detectActiveSandboxBackend(),
      sandboxCapabilities: getSandboxCapabilities(),
      sudoStatus,
      phoenixAutonomy,
    });
  });

  router.get('/system/sudo-check', (_req, res) => {
    const status = checkSudoNopasswd();
    res.json({ status });
  });

  router.post('/system/sudo-check', (_req, res) => {
    const status = checkSudoNopasswd();
    broadcastEvent('state:updated');
    res.json({ status });
  });

  router.post('/autonomy-profile', async (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
        return res.status(403).json({
          error: 'Ágens vagy Bearer token nem módosíthatja a Teljes autonómia profilt.',
          code: 'AGENT_PRIVILEGE_BOUNDARY',
        });
      }
      if (hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
        return res.status(401).json({
          error:
            'A Teljes autonómia profil kapcsolásához érvényes emberi Web UI munkamenet-süti szükséges.',
          code: 'HUMAN_SESSION_REQUIRED',
        });
      }
      const { enabled, password } = req.body as { enabled?: boolean; password?: string };
      if (typeof enabled !== 'boolean') {
        return res.status(400).json({ error: 'Az "enabled" boolean mező kötelező.' });
      }
      const result = await toggleFullAutonomyProfile({
        enabled,
        password,
        clientIp: extractClientIp(req),
      });
      if (result.retryAfterSeconds) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      if (!result.ok) {
        return res.status(result.statusCode).json({
          error: result.error,
          code: result.code,
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      if (enabled) {
        maybeRunDailyAutoPhoenixSnapshot();
      }
      broadcastEvent('state:updated');
      return res.json({
        ok: true,
        settings: getState().settings,
        phoenixAutonomy: getPhoenixAutonomyStatus(),
      });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // 6-step Setup Wizard completion (one-time only unless already authenticated)
  router.post('/onboarding/complete', async (req, res) => {
    try {
      const currentState = getState();
      if (currentState.settings.onboardingCompleted) {
        return res.status(403).json({
          error:
            'A kezdeti telepítő varázsló már lezárult; a beállítások a Beállítások menüben módosíthatók.',
          code: 'ONBOARDING_ALREADY_COMPLETED',
        });
      }

      const body = req.body as {
        language: Settings['language'];
        ollamaOnlyMode: boolean;
        primaryProvider: ProviderId;
        apiKeys?: Partial<Record<ProviderId, string>>;
        telegramToken?: string;
        telegramChatId?: string;
        operatorPassword?: string;
        setupCode?: string;
        userProfile: string;
        firstAgent: {
          name: string;
          role: string;
          avatar?: string;
          systemPrompt: string;
          modelId?: string;
          providerId?: ProviderId;
          webSearchEnabled?: boolean;
          hostExecutionEnabled?: boolean;
        };
        hostPermissionsGranted?: boolean;
      };

      if (!body.firstAgent?.name?.trim()) {
        return res.status(400).json({ error: 'Az első ágens neve kötelező.' });
      }
      const normalizedOnboardPw = normalizePasswordInput(body.operatorPassword || '');
      if (normalizedOnboardPw.length > 0) {
        if (!hasWebAuthPassword() && currentState.settings.webAuthEnabled) {
          if (!verifyOneTimeSetupCode(body.setupCode)) {
            return res.status(403).json({
              error:
                'Az operátori jelszó beállításához érvényes egyszeri setup-kód szükséges (szerver konzol / .novaswarm-setup.log).',
              code: 'INVALID_SETUP_CODE',
            });
          }
        }
        if (normalizedOnboardPw.length < 8) {
          return res
            .status(400)
            .json({ error: 'Az operátori jelszónak legalább 8 karakterből kell állnia.' });
        }
        const hadPw = hasWebAuthPassword();
        setWebAuthPassword(normalizedOnboardPw);
        if (!hadPw) {
          consumeOneTimeSetupCode();
        }
      }
      const hasPw = hasWebAuthPassword();

      updateState((s) => {
        s.settings.language = body.language || 'hu';
        s.settings.ollamaOnlyMode = Boolean(body.ollamaOnlyMode);
        s.settings.primaryProvider = body.ollamaOnlyMode
          ? 'ollama'
          : body.primaryProvider || 'gemini';
        s.settings.userProfile = (body.userProfile || '').trim();
        s.settings.hostPermissionsGranted = Boolean(body.hostPermissionsGranted);
        s.settings.webAuthHasPassword = hasPw;
        s.settings.webAuthEnabled = hasPw ? true : s.settings.webAuthEnabled;
        s.settings.telegramChatId = (body.telegramChatId || '').trim();
        const allowed = s.settings.telegramAllowedChatIds || [];
        if (s.settings.telegramChatId && !allowed.includes(s.settings.telegramChatId)) {
          s.settings.telegramAllowedChatIds = [...allowed, s.settings.telegramChatId];
        }
        if (body.telegramToken?.trim()) {
          setTelegramTokenSecret(body.telegramToken.trim());
          s.settings.telegramHasToken = true;
          s.settings.telegramEnabled = Boolean(s.settings.telegramChatId);
        }
        s.settings.onboardingCompleted = true;
      });

      if (body.apiKeys) {
        for (const [prov, key] of Object.entries(body.apiKeys)) {
          if (key && key.trim().length > 4) {
            addProviderKey(prov as ProviderId, key.trim(), 'Kezdő API kulcs');
          }
        }
      }

      updateState((s) => {
        s.agents = s.agents.filter((a) => a.isSupervisor);
        s.kanban = [];
      });

      createAgent({
        name: body.firstAgent.name,
        role: body.firstAgent.role || 'Általános Asszisztens',
        avatar: body.firstAgent.avatar || 'bot',
        parentAgentId: null,
        systemPrompt: body.firstAgent.systemPrompt,
        providerId: body.ollamaOnlyMode
          ? 'ollama'
          : body.firstAgent.providerId || body.primaryProvider || 'gemini',
        modelId: body.firstAgent.modelId,
        webSearchEnabled: body.firstAgent.webSearchEnabled ?? true,
        hostExecutionEnabled:
          Boolean(body.hostPermissionsGranted) && (body.firstAgent.hostExecutionEnabled ?? false),
      });

      if (body.userProfile?.trim()) {
        addPersistentMemory({
          content: `Felhasználói bemutatkozás és kommunikációs elvárás: ${body.userProfile.trim()}`,
          entity: 'Felhasználói Profil',
          tags: ['profile', 'preferences'],
          links: ['Kezdő Ágens'],
          importanceScore: 1.0,
          tier: 'hot',
        });
      }

      if (hasPw) {
        res.cookie(WEB_SESSION_COOKIE_NAME, issueSessionToken(), {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }

      void discoverModels().catch(() => {});
      broadcastEvent('state:updated');
      res.json({ ok: true, state: getState() });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/onboarding/autostart', (_req, res) => {
    const state = getState();
    if (state.settings.onboardingCompleted) {
      return res.status(403).json({
        error: 'A kezdeti telepítő varázsló már lezárult.',
        code: 'ONBOARDING_ALREADY_COMPLETED',
      });
    }
    updateState((s) => {
      s.settings.onboardingCompleted = true;
      s.settings.ollamaOnlyMode = s.settings.providerKeys.gemini.length === 0;
      if (!s.settings.userProfile) {
        s.settings.userProfile = 'Rendszermérnök felhasználó, tömör technikai válaszokat preferál.';
      }
    });
    if (getState().agents.filter((a) => !a.isSupervisor).length === 0) {
      createAgent({
        name: 'Központi Asszisztens',
        role: 'Általános Asszisztens',
        systemPrompt:
          'Precíz személyi AI ágens a jóváhagyási szabályok és biztonsági korlátok betartásával.',
        hostExecutionEnabled: false,
      });
    }
    broadcastEvent('state:updated');
    res.json({ ok: true, state: getState() });
  });

  router.patch('/settings', (req, res) => {
    try {
      const patch = req.body as Partial<Settings> & {
        telegramToken?: string;
        braveSearchKey?: string;
        homeAssistantToken?: string;
        externalBackupPassword?: string;
        externalBackupS3Token?: string;
      };
      const currentSettings = getState().settings;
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
        if (hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
          return res.status(401).json({
            error:
              'Biztonsági beállítások módosításához érvényes emberi Web UI munkamenet-süti szükséges.',
            code: 'HUMAN_SESSION_REQUIRED',
          });
        }
      }

      if (typeof patch.braveSearchKey === 'string' && patch.braveSearchKey.trim()) {
        setNamedSecret('brave_search_key', patch.braveSearchKey.trim());
      }
      if (typeof patch.homeAssistantToken === 'string' && patch.homeAssistantToken.trim()) {
        setNamedSecret('home_assistant_token', patch.homeAssistantToken.trim());
      }
      updateState((s) => {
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

  // Multi-provider key pool, matrix, task routing, queue, cooldowns, cache & Virtual Keys
  router.post('/providers/keys', (req, res) => {
    try {
      const { provider, rawKey, label, projectId } = req.body as {
        provider: ProviderId;
        rawKey: string;
        label?: string;
        projectId?: string;
      };
      if (!provider || !rawKey?.trim()) {
        return res.status(400).json({ error: 'Szolgáltató és API kulcs kötelező.' });
      }
      const entry = addProviderKey(provider, rawKey, label, projectId);
      const geminiProjectReport =
        provider === 'gemini'
          ? analyzeGeminiProjectSharing(getState().settings.providerKeys.gemini)
          : undefined;
      broadcastEvent('state:updated');
      res.json({ ok: true, entry, geminiProjectReport });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/keys/bulk', (req, res) => {
    try {
      const { provider, rawKeysText, labelPrefix, projectId } = req.body as {
        provider: ProviderId;
        rawKeysText: string;
        labelPrefix?: string;
        projectId?: string;
      };
      if (!provider || !rawKeysText?.trim()) {
        return res.status(400).json({ error: 'Szolgáltató és legalább egy API kulcs kötelező.' });
      }
      const result = addProviderKeysBulk({ provider, rawKeysText, labelPrefix, projectId });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/providers/keys/:provider/:keyId', (req, res) => {
    try {
      const { enabled, label, projectId } = req.body as {
        enabled?: boolean;
        label?: string;
        projectId?: string;
      };
      const updated = updateProviderKeyConfig(req.params.provider as ProviderId, req.params.keyId, {
        enabled,
        label,
        projectId,
      });
      if (!updated) {
        return res.status(404).json({ error: 'A megadott kulcs nem található.' });
      }
      const geminiProjectReport =
        req.params.provider === 'gemini'
          ? analyzeGeminiProjectSharing(getState().settings.providerKeys.gemini)
          : undefined;
      broadcastEvent('state:updated');
      res.json({ ok: true, entry: updated, geminiProjectReport });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/providers/keys/:provider/:keyId', (req, res) => {
    removeProviderKey(req.params.provider as ProviderId, req.params.keyId);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/providers/reset-cooldowns', (_req, res) => {
    resetProviderCooldowns();
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/providers/discover', async (_req, res) => {
    try {
      const result = await discoverModels();
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/providers/matrix', (req, res) => {
    const state = getState();
    const taskType = (
      typeof req.query.taskType === 'string' ? req.query.taskType : 'simple_fast'
    ) as import('../../shared/types').TaskType;
    res.json({
      matrix: state.keyModelMatrix || [],
      geminiProjectReport: analyzeGeminiProjectSharing(state.settings.providerKeys.gemini || []),
      routedCallLogs: (state.routedCallLogs || []).slice(0, 20),
      queuedLlmRequests: getLlmQueueStatus(),
      taskRankings: getModelRankingsPreview(taskType),
      hardware: detectDetailedHardware(),
    });
  });

  router.put('/providers/task-rankings', (req, res) => {
    const { taskType, models } = req.body as {
      taskType: import('../../shared/types').TaskType;
      models: string[];
    };
    if (!taskType || !Array.isArray(models)) {
      return res.status(400).json({ error: 'taskType és models[] kötelező.' });
    }
    updateState((s) => {
      s.settings.taskModelRankingOverrides = s.settings.taskModelRankingOverrides || {};
      s.settings.taskModelRankingOverrides[taskType] = models
        .map((m) => String(m).trim())
        .filter(Boolean);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true, overrides: getState().settings.taskModelRankingOverrides });
  });

  router.put('/providers/blocklist', (req, res) => {
    const { modelBlocklist } = req.body as { modelBlocklist?: string[] };
    if (!Array.isArray(modelBlocklist)) {
      return res.status(400).json({ error: 'modelBlocklist[] kötelező.' });
    }
    updateState((s) => {
      s.settings.modelBlocklist = modelBlocklist.map((m) => String(m).trim()).filter(Boolean);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true, modelBlocklist: getState().settings.modelBlocklist });
  });

  router.post('/providers/queue/drain', async (_req, res) => {
    try {
      const out = await processLlmRequestQueueTick();
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/ollama/reselect', async (req, res) => {
    try {
      const {
        pullMissing = true,
        runBenchmark = false,
        checkRemoteRegistry = false,
      } = (req.body || {}) as {
        pullMissing?: boolean;
        runBenchmark?: boolean;
        checkRemoteRegistry?: boolean;
      };
      const out = await reselectOllamaSuite({
        pullMissing,
        runBenchmark,
        checkRemoteRegistry,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/ollama/benchmark', async (req, res) => {
    try {
      const { model } = (req.body || {}) as { model?: string };
      const out = await benchmarkOllamaModel(model);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/test-failover', async (req, res) => {
    try {
      const { prompt, taskType, preferredProvider, preferredModel } = req.body as {
        prompt?: string;
        taskType?: import('../../shared/types').TaskType;
        preferredProvider?: ProviderId;
        preferredModel?: string;
      };
      const result = await invokeWithFailover({
        prompt: prompt || 'Válaszolj röviden: Működik az intelligens router és failover?',
        complexity: 'simple',
        taskType,
        preferredProvider,
        preferredModel,
        bypassCache: true,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/gateway/virtual-keys', (req, res) => {
    try {
      const { name, maxBudgetUsd, rpmLimit, allowedModels, expiresAt, allowedIps } = req.body as {
        name: string;
        maxBudgetUsd?: number;
        rpmLimit?: number;
        allowedModels?: string[];
        expiresAt?: string;
        allowedIps?: string[];
      };
      const created = createVirtualKey({
        name: name || 'Client Key',
        maxBudgetUsd,
        rpmLimit,
        allowedModels,
        expiresAt,
        allowedIps,
      });
      broadcastEvent('state:updated');
      res.json(created);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/gateway/virtual-keys/:id', (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    updateState((s) => {
      const vk = s.virtualKeys.find((k) => k.id === req.params.id);
      if (vk && typeof enabled === 'boolean') vk.enabled = enabled;
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.delete('/gateway/virtual-keys/:id', (req, res) => {
    revokeVirtualKey(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/gateway/cache/clear', (_req, res) => {
    const cleared = clearResponseCache();
    broadcastEvent('state:updated');
    res.json({ ok: true, cleared });
  });

  router.get('/gateway/projection', (_req, res) => {
    res.json(computeMonthlyProjection());
  });

  router.post('/providers/ollama/warm', async (_req, res) => {
    const outcome = await warmOllamaModel();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/providers/ollama/unload', async (_req, res) => {
    const outcome = await unloadOllamaModel();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  // Unified Chat & Threads (with isolationMode, SSE streaming, Council Mode, Templates & Media)
  router.post('/threads', (req, res) => {
    const { title, folder, isolationMode } = req.body as {
      title?: string;
      folder?: string;
      isolationMode?: SessionIsolationMode;
    };
    const now = new Date().toISOString();
    const thread = {
      id: `thread-${crypto.randomUUID().slice(0, 8)}`,
      title: (title || 'Új beszélgetés').trim(),
      folder: (folder || 'Általános').trim(),
      isolationMode: isolationMode || 'sandboxed',
      channelSource: 'web' as const,
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.threads.unshift(thread);
    });
    broadcastEvent('state:updated');
    res.json({ thread });
  });

  router.post('/chat/send', async (req, res) => {
    try {
      const { threadId, content, targetAgentId, attachments, preset } = req.body as {
        threadId?: string;
        content: string;
        targetAgentId?: string | null;
        attachments?: MessageAttachment[];
        preset?: ExecutionPreset;
      };
      if (!content?.trim() && (!attachments || attachments.length === 0)) {
        return res.status(400).json({ error: 'Üres üzenet nem küldhető.' });
      }
      const state = getState();
      const targetThread = threadId || state.threads[0]?.id || 'thread-main';
      const result = await handleUserTurn({
        threadId: targetThread,
        content: (content || '').trim() || 'Elemezd a mellékletet.',
        channel: 'web',
        targetAgentId,
        preset: preset || state.settings.defaultPreset,
        attachments,
      });

      if (state.settings.ttsHostSpeakerEnabled) {
        speakOnHostSpeaker(result.coordinatorReply.content);
      }

      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/chat/stream', async (req, res) => {
    const { threadId, content, targetAgentId, attachments, preset } = req.body as {
      threadId?: string;
      content: string;
      targetAgentId?: string | null;
      attachments?: MessageAttachment[];
      preset?: ExecutionPreset;
    };
    if (!content?.trim() && (!attachments || attachments.length === 0)) {
      return res.status(400).json({ error: 'Üres üzenet nem küldhető.' });
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    const sendSse = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };
    try {
      const state = getState();
      const targetThread = threadId || state.threads[0]?.id || 'thread-main';
      const result = await handleUserTurn({
        threadId: targetThread,
        content: (content || '').trim() || 'Elemezd a mellékletet.',
        channel: 'web',
        targetAgentId,
        preset: preset || state.settings.defaultPreset,
        attachments,
        onStreamDelta: (delta) => sendSse('delta', { delta }),
      });
      if (state.settings.ttsHostSpeakerEnabled) {
        speakOnHostSpeaker(result.coordinatorReply.content);
      }
      broadcastEvent('state:updated');
      sendSse('done', result);
    } catch (err) {
      sendSse('error', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  router.post('/chat/council', async (req, res) => {
    try {
      const { threadId, content, preset } = req.body as {
        threadId?: string;
        content: string;
        preset?: ExecutionPreset;
      };
      if (!content?.trim())
        return res.status(400).json({ error: 'Kérdés kötelező a konziliumhoz.' });
      const state = getState();
      const result = await handleCouncilTurn({
        threadId: threadId || state.threads[0]?.id || 'thread-main',
        content: content.trim(),
        preset: preset || state.settings.defaultPreset,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/chat/fork', (req, res) => {
    try {
      const { threadId, messageId } = req.body as { threadId: string; messageId: string };
      if (!threadId || !messageId)
        return res.status(400).json({ error: 'Szál és üzenet ID kötelező.' });
      const out = forkThreadFromMessage(threadId, messageId);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/chat/regenerate', async (req, res) => {
    try {
      const { threadId, preset } = req.body as { threadId?: string; preset?: ExecutionPreset };
      const state = getState();
      const out = await regenerateLastTurn(
        threadId || state.threads[0]?.id || 'thread-main',
        preset || state.settings.defaultPreset
      );
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // M10: Prompt Templates
  router.get('/templates', (_req, res) => {
    res.json({ templates: getState().promptTemplates });
  });

  router.post('/templates', (req, res) => {
    const { title, command, body, category } = req.body as Partial<PromptTemplate>;
    if (!title?.trim() || !command?.trim() || !body?.trim()) {
      return res.status(400).json({ error: 'Cím, /parancs és sablon szöveg kötelező.' });
    }
    const cleanCmd = command.trim().startsWith('/')
      ? command.trim().toLowerCase()
      : `/${command.trim().toLowerCase()}`;
    const tpl: PromptTemplate = {
      id: `tpl-${crypto.randomUUID().slice(0, 6)}`,
      title: title.trim(),
      command: cleanCmd,
      body: body.trim(),
      category: (category || 'Egyéni').trim(),
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.promptTemplates.unshift(tpl);
    });
    broadcastEvent('state:updated');
    res.json({ template: tpl });
  });

  router.delete('/templates/:id', (req, res) => {
    updateState((s) => {
      s.promptTemplates = s.promptTemplates.filter((t) => t.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú4, Ú5, Ú20: Media Generation, Audio Transcription & Artifacts
  router.get('/artifacts', (_req, res) => {
    res.json({ artifacts: getState().artifacts });
  });

  router.post('/artifacts', (req, res) => {
    const { kind, title, mimeType, urlOrContent } = req.body as {
      kind: 'html_app' | 'chart_svg' | 'image';
      title: string;
      mimeType?: string;
      urlOrContent: string;
    };
    if (!title?.trim() || !urlOrContent?.trim()) {
      return res.status(400).json({ error: 'Cím és tartalom kötelező.' });
    }
    const art = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`,
      kind: kind || 'html_app',
      title: title.trim(),
      mimeType: mimeType || 'text/html',
      urlOrContent,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.artifacts.unshift(art);
      s.artifacts = s.artifacts.slice(0, 50);
    });
    broadcastEvent('state:updated');
    res.json({ artifact: art });
  });

  router.delete('/artifacts/:id', (req, res) => {
    updateState((s) => {
      s.artifacts = s.artifacts.filter((a) => a.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/media/generate-image', async (req, res) => {
    try {
      const { prompt } = req.body as { prompt: string };
      if (!prompt?.trim()) return res.status(400).json({ error: 'Képleírás (prompt) kötelező.' });
      const artifact = await generateImageArtifactWithGemini({ prompt: prompt.trim() });
      broadcastEvent('state:updated');
      res.json({ artifact });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/media/transcribe', async (req, res) => {
    try {
      const { mimeType, dataBase64, languageHint } = req.body as {
        mimeType?: string;
        dataBase64: string;
        languageHint?: string;
      };
      if (!dataBase64?.trim())
        return res.status(400).json({ error: 'Hanganyag (base64) kötelező.' });
      const result = await transcribeAudioBuffer({
        mimeType: mimeType || 'audio/webm',
        dataBase64,
      });
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Agents & Hierarchy + Per-Agent Telegram Bot & Budget
  router.post('/agents', (req, res) => {
    try {
      const body = req.body as Partial<Agent>;
      if (!body.name?.trim()) {
        return res.status(400).json({ error: 'Az ágens neve kötelező.' });
      }
      const agent = createAgent({
        name: body.name,
        role: body.role || 'Specialista',
        avatar: body.avatar,
        parentAgentId: body.parentAgentId ?? null,
        systemPrompt: body.systemPrompt || 'Autonóm AI specialista ágens.',
        modelId: body.modelId,
        providerId: body.providerId,
        webSearchEnabled: body.webSearchEnabled,
        hostExecutionEnabled: body.hostExecutionEnabled,
        dailyBudgetUsd: body.dailyBudgetUsd,
        voiceReplyMode: body.voiceReplyMode,
      });
      broadcastEvent('state:updated');
      res.json({ agent });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/agents/:id', (req, res) => {
    const patch = req.body as Partial<Agent> & { agentTelegramToken?: string };
    let updated: Agent | null = null;
    updateState((s) => {
      const target = s.agents.find((a) => a.id === req.params.id);
      if (!target) return;
      if (typeof patch.name === 'string') target.name = patch.name.trim();
      if (typeof patch.role === 'string') target.role = patch.role.trim();
      if (patch.parentAgentId !== undefined && !target.isSupervisor) {
        target.parentAgentId = patch.parentAgentId;
      }
      if (typeof patch.systemPrompt === 'string') target.systemPrompt = patch.systemPrompt;
      if (typeof patch.modelId === 'string') target.modelId = patch.modelId;
      if (patch.providerId) target.providerId = patch.providerId;
      if (typeof patch.webSearchEnabled === 'boolean')
        target.webSearchEnabled = patch.webSearchEnabled;
      if (typeof patch.hostExecutionEnabled === 'boolean') {
        target.hostExecutionEnabled = patch.hostExecutionEnabled;
      }
      if (typeof patch.active === 'boolean' && !target.isSupervisor) target.active = patch.active;
      if (typeof patch.telegramBotEnabled === 'boolean')
        target.telegramBotEnabled = patch.telegramBotEnabled;
      if (typeof patch.telegramBotUsername === 'string')
        target.telegramBotUsername = patch.telegramBotUsername.trim();
      if (typeof patch.dailyBudgetUsd === 'number')
        target.dailyBudgetUsd = Math.max(0, patch.dailyBudgetUsd);
      if (patch.voiceReplyMode) target.voiceReplyMode = patch.voiceReplyMode;
      if (Array.isArray(patch.allowedMcpIds)) target.allowedMcpIds = patch.allowedMcpIds;
      if (Array.isArray(patch.modelChain)) target.modelChain = patch.modelChain;
      if (typeof patch.activeHoursStart === 'number') {
        target.activeHoursStart = Math.max(0, Math.min(23, Math.round(patch.activeHoursStart)));
      }
      if (typeof patch.activeHoursEnd === 'number') {
        target.activeHoursEnd = Math.max(0, Math.min(23, Math.round(patch.activeHoursEnd)));
      }
      if (typeof patch.maxRunsPerHour === 'number') {
        target.maxRunsPerHour = Math.max(0, Math.round(patch.maxRunsPerHour));
      }
      if (typeof patch.agentTelegramToken === 'string' && patch.agentTelegramToken.trim()) {
        setAgentTelegramTokenSecret(target.id, patch.agentTelegramToken.trim());
        target.telegramHasToken = true;
        target.telegramBotEnabled = true;
      }
      target.updatedAt = new Date().toISOString();
      updated = target;
    });
    if (!updated) return res.status(404).json({ error: 'Ágens nem található.' });
    broadcastEvent('state:updated');
    res.json({ agent: updated });
  });

  router.delete('/agents/:id', (req, res) => {
    const state = getState();
    const target = state.agents.find((a) => a.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Ágens nem található.' });
    if (target.isSupervisor) {
      return res.status(403).json({ error: 'Az állandó Felügyelő Auditor ágens nem törölhető.' });
    }
    setAgentTelegramTokenSecret(target.id, '');
    updateState((s) => {
      s.agents = s.agents.filter((a) => a.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Rich Kanban (Priority, Subtasks, AI Auto-Breakdown, Dependencies M16, Git Branch M17)
  router.post('/kanban', (req, res) => {
    const {
      title,
      description,
      status,
      assignedAgentId,
      priority,
      project,
      blockedBy,
      gitBranch,
      sprintName,
      estimatedMinutes,
    } = req.body as Partial<KanbanCard>;
    if (!title?.trim()) return res.status(400).json({ error: 'Kártya címe kötelező.' });
    const now = new Date().toISOString();
    const card: KanbanCard = {
      id: `card-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      description: (description || '').trim(),
      status: status || 'todo',
      assignedAgentId: assignedAgentId ?? null,
      priority: (priority as KanbanPriority) || 'medium',
      subtasks: [],
      archived: false,
      project: project?.trim() || undefined,
      blockedBy: Array.isArray(blockedBy) ? blockedBy : [],
      gitBranch: gitBranch?.trim() || undefined,
      sprintName: sprintName?.trim() || undefined,
      estimatedMinutes:
        typeof estimatedMinutes === 'number' && Number.isFinite(estimatedMinutes)
          ? estimatedMinutes
          : undefined,
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.kanban.unshift(card);
    });
    appendAuditLog({
      type: 'kanban',
      sourceAgentId: assignedAgentId || 'user',
      sourceAgentName: 'Kanban',
      message: `Új kártya: ${card.title} [${card.status}/${card.priority}]`,
    });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.patch('/kanban/:id', (req, res) => {
    const {
      status,
      title,
      description,
      assignedAgentId,
      priority,
      archived,
      blockedBy,
      gitBranch,
      sprintName,
      estimatedMinutes,
      actualMinutes,
    } = req.body as {
      status?: KanbanStatus;
      title?: string;
      description?: string;
      assignedAgentId?: string | null;
      priority?: KanbanPriority;
      archived?: boolean;
      blockedBy?: string[];
      gitBranch?: string;
      sprintName?: string;
      estimatedMinutes?: number;
      actualMinutes?: number;
    };
    let card: KanbanCard | null = null;
    updateState((s) => {
      const target = s.kanban.find((c) => c.id === req.params.id);
      if (!target) return;
      if (status) target.status = status;
      if (typeof title === 'string') target.title = title;
      if (typeof description === 'string') target.description = description;
      if (assignedAgentId !== undefined) target.assignedAgentId = assignedAgentId;
      if (priority) target.priority = priority;
      if (typeof archived === 'boolean') target.archived = archived;
      if (Array.isArray(blockedBy)) target.blockedBy = blockedBy;
      if (typeof gitBranch === 'string') target.gitBranch = gitBranch.trim() || undefined;
      if (typeof sprintName === 'string') target.sprintName = sprintName.trim() || undefined;
      if (typeof estimatedMinutes === 'number')
        target.estimatedMinutes = Math.max(0, estimatedMinutes);
      if (typeof actualMinutes === 'number') target.actualMinutes = Math.max(0, actualMinutes);
      target.updatedAt = new Date().toISOString();
      card = target;
    });
    if (!card) return res.status(404).json({ error: 'Kanban kártya nem található.' });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.post('/kanban/:id/branch', (req, res) => {
    const outcome = ensureKanbanGitBranch(req.params.id);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/kanban/:id/worktree', (req, res) => {
    try {
      const outcome = ensureKanbanWorktree(req.params.id);
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/kanban/:id/worktree', (req, res) => {
    const outcome = removeKanbanWorktree(req.params.id);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/kanban/:id/breakdown', async (req, res) => {
    const card = await breakdownKanbanCardWithAi(req.params.id);
    if (!card) return res.status(404).json({ error: 'Kanban kártya nem található.' });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.post('/kanban/:id/subtasks/:subId/toggle', (req, res) => {
    let updated: KanbanCard | null = null;
    updateState((s) => {
      const card = s.kanban.find((c) => c.id === req.params.id);
      const sub = card?.subtasks?.find((x) => x.id === req.params.subId);
      if (card && sub) {
        sub.done = !sub.done;
        card.updatedAt = new Date().toISOString();
        updated = card;
      }
    });
    if (!updated) return res.status(404).json({ error: 'Részfeladat nem található.' });
    broadcastEvent('state:updated');
    res.json({ card: updated });
  });

  router.delete('/kanban/:id', (req, res) => {
    updateState((s) => {
      s.kanban = s.kanban.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/kanban/worker/run', async (_req, res) => {
    try {
      const outcome = await runAutonomousKanbanWorkerTick();
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ötletláda (IdeaBox)
  router.post('/ideas', (req, res) => {
    const { title, description, impact, effort } = req.body as {
      title: string;
      description?: string;
      impact?: number;
      effort?: number;
    };
    if (!title?.trim()) return res.status(400).json({ error: 'Ötlet címe kötelező.' });
    const imp = Math.min(5, Math.max(1, Number(impact ?? 3)));
    const eff = Math.min(5, Math.max(1, Number(effort ?? 2)));
    const now = new Date().toISOString();
    const idea: IdeaItem = {
      id: `idea-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      description: (description || '').trim(),
      status: 'new',
      impact: imp,
      effort: eff,
      score: imp - eff,
      comments: [],
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.ideas.unshift(idea);
    });
    broadcastEvent('state:updated');
    res.json({ idea });
  });

  router.patch('/ideas/:id', (req, res) => {
    const { status, impact, effort } = req.body as {
      status?: IdeaStatus;
      impact?: number;
      effort?: number;
    };
    let updated: IdeaItem | null = null;
    updateState((s) => {
      const idea = s.ideas.find((i) => i.id === req.params.id);
      if (!idea) return;
      if (status) idea.status = status;
      if (typeof impact === 'number') idea.impact = Math.min(5, Math.max(1, impact));
      if (typeof effort === 'number') idea.effort = Math.min(5, Math.max(1, effort));
      idea.score = idea.impact - idea.effort;
      idea.updatedAt = new Date().toISOString();
      updated = idea;
    });
    if (!updated) return res.status(404).json({ error: 'Ötlet nem található.' });
    broadcastEvent('state:updated');
    res.json({ idea: updated });
  });

  router.post('/ideas/:id/comments', (req, res) => {
    const { text, author } = req.body as { text: string; author?: string };
    if (!text?.trim()) return res.status(400).json({ error: 'Megjegyzés kötelező.' });
    let updated: IdeaItem | null = null;
    updateState((s) => {
      const idea = s.ideas.find((i) => i.id === req.params.id);
      if (!idea) return;
      idea.comments.push({
        id: crypto.randomUUID().slice(0, 8),
        author: (author || 'Felhasználó').trim(),
        text: text.trim(),
        createdAt: new Date().toISOString(),
      });
      idea.updatedAt = new Date().toISOString();
      updated = idea;
    });
    if (!updated) return res.status(404).json({ error: 'Ötlet nem található.' });
    broadcastEvent('state:updated');
    res.json({ idea: updated });
  });

  router.post('/ideas/:id/promote', async (req, res) => {
    const { withAiBreakdown } = req.body as { withAiBreakdown?: boolean };
    const state = getState();
    const idea = state.ideas.find((i) => i.id === req.params.id);
    if (!idea) return res.status(404).json({ error: 'Ötlet nem található.' });

    const now = new Date().toISOString();
    const firstAgentId = state.agents.find((a) => !a.isSupervisor && a.active)?.id ?? null;
    const card: KanbanCard = {
      id: `card-${crypto.randomUUID().slice(0, 8)}`,
      title: idea.title,
      description:
        `${idea.description}\n(Ötletláda Impact=${idea.impact}, Effort=${idea.effort}, Score=${idea.score})`.trim(),
      status: 'todo',
      assignedAgentId: firstAgentId,
      priority: idea.score >= 2 ? 'high' : 'medium',
      subtasks: [],
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    updateState((s) => {
      s.kanban.unshift(card);
      const ref = s.ideas.find((i) => i.id === idea.id);
      if (ref) {
        ref.status = 'kanban';
        ref.linkedCardId = card.id;
        ref.updatedAt = now;
      }
    });

    if (withAiBreakdown) {
      await breakdownKanbanCardWithAi(card.id);
    }

    broadcastEvent('state:updated');
    res.json({ card: getState().kanban.find((c) => c.id === card.id) });
  });

  router.delete('/ideas/:id', (req, res) => {
    updateState((s) => {
      s.ideas = s.ideas.filter((i) => i.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Tiered Hybrid Memory, Graph & Dreaming
  router.post('/memory/search', async (req, res) => {
    const { query, tier } = req.body as { query: string; tier?: MemoryTier | 'all' };
    const results = await searchMemoriesAsync(query || '', 12, {
      tier: tier || 'all',
      reinforce: true,
    });
    res.json({ results });
  });

  router.post('/memory/add', async (req, res) => {
    const { content, entity, tags, links, tier } = req.body as {
      content: string;
      entity?: string;
      tags?: string[];
      links?: string[];
      tier?: MemoryTier;
    };
    if (!content?.trim()) return res.status(400).json({ error: 'Tartalom kötelező.' });
    const entry = await addPersistentMemoryAsync({
      content: content.trim(),
      entity: (entity || 'Kézi Jegyzet').trim(),
      tags: tags && tags.length > 0 ? tags : ['memory'],
      links: links || [],
      tier: tier || 'hot',
    });
    broadcastEvent('state:updated');
    res.json({ entry });
  });

  router.post('/memory/decay', (_req, res) => {
    const stats = runSalienceDecayAndTiering();
    broadcastEvent('state:updated');
    res.json(stats);
  });

  router.get('/memory/graph', (_req, res) => {
    res.json(getMemoryGraphData());
  });

  router.get('/memory/vault', (_req, res) => {
    res.json({ notes: listObsidianNotes() });
  });

  router.post('/memories/:id/restore', (req, res) => {
    try {
      const restored = restoreSupersededMemory(req.params.id);
      broadcastEvent('state:updated');
      res.json({ memory: restored });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/memory/wiki/search', (req, res) => {
    const q = String(req.query.q || '');
    res.json({ hits: searchObsidianVault(q) });
  });

  router.get('/memory/wiki/backlinks', (req, res) => {
    const relPath = String(req.query.path || '');
    if (!relPath) return res.json({ backlinks: [] });
    res.json({ backlinks: getVaultBacklinks(relPath) });
  });

  router.post('/memory/wiki/daily', (req, res) => {
    try {
      const { date, section } = req.body as { date?: string; section?: string };
      const note = ensureDailyObsidianNote(date, section);
      broadcastEvent('state:updated');
      res.json({ note });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú23: Interactive Obsidian/Markdown Wiki Editor
  router.get('/memory/wiki', (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      if (!relPath) return res.json({ notes: listObsidianNotes() });
      res.json({ note: readVaultNote(relPath) });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/memory/wiki', (req, res) => {
    try {
      const { path: relPath, content } = req.body as { path: string; content: string };
      if (!relPath?.trim()) return res.status(400).json({ error: 'Fájlnév kötelező.' });
      const note = saveVaultNote(relPath, content || '');
      broadcastEvent('state:updated');
      res.json({ note });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/memory/wiki', (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      if (!relPath) return res.status(400).json({ error: 'Fájlnév kötelező.' });
      deleteVaultNote(relPath);
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú3: Local RAG Document Upload & Listing
  router.get('/rag/documents', (_req, res) => {
    res.json({ documents: listRagDocuments() });
  });

  router.post('/rag/upload', async (req, res) => {
    try {
      const { filename, contentBase64, contentText } = req.body as {
        filename: string;
        contentBase64?: string;
        contentText?: string;
      };
      if (!filename?.trim() || (!contentBase64 && !contentText)) {
        return res.status(400).json({ error: 'Fájlnév és tartalom kötelező.' });
      }
      const dataBase64 = contentBase64
        ? contentBase64
        : Buffer.from(contentText || '', 'utf8').toString('base64');
      const result = await ingestDocumentToRag({ filename: filename.trim(), dataBase64 });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú27: Offline Survival Knowledge Pack
  router.get('/offline/search', (req, res) => {
    const q = String(req.query.q || '');
    const stats = getOfflinePackStats();
    const hits = q.trim() ? searchOfflineKnowledgePack(q) : { found: false, matches: [] };
    res.json({ stats, ...hits });
  });

  // Ú1 & Ú2: Live Web Search & Headless Browser Actions
  router.post('/web/search', async (req, res) => {
    try {
      const { query, maxResults } = req.body as { query: string; maxResults?: number };
      if (!query?.trim()) return res.status(400).json({ error: 'Keresőkifejezés kötelező.' });
      const result = await performWebSearch(query.trim(), maxResults || 6);
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/browser/status', (_req, res) => {
    const bin = detectHeadlessBrowserBinary();
    res.json({ available: Boolean(bin), binary: bin });
  });

  router.post('/browser/action', async (req, res) => {
    try {
      const { url, action } = req.body as {
        url: string;
        action?: 'inspect' | 'screenshot' | 'navigate_dom' | 'extract_links';
      };
      if (!url?.trim()) return res.status(400).json({ error: 'URL kötelező.' });
      const mappedAction: 'navigate_dom' | 'screenshot' | 'extract_links' =
        action === 'screenshot'
          ? 'screenshot'
          : action === 'extract_links'
            ? 'extract_links'
            : 'navigate_dom';
      const out = await runHeadlessBrowserAction({ url: url.trim(), action: mappedAction });
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/dreaming/run', async (_req, res) => {
    try {
      const hardware = collectHardwareMetrics();
      const outcome = await runDreamingCycle({ hardware, forceRun: true });
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/dreaming/drafts/:id/promote', (req, res) => {
    try {
      const skill = promoteDreamSkillDraft(req.params.id);
      broadcastEvent('state:updated');
      res.json({ skill });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/reflexion/:id/apply', (req, res) => {
    try {
      const agent = applyReflexionSuggestion(req.params.id);
      broadcastEvent('state:updated');
      res.json({ agent });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Supervisor & Sandbox
  router.post('/supervisor/audit', (_req, res) => {
    const report = auditRecentCycle();
    broadcastEvent('state:updated');
    res.json(report);
  });

  router.post('/supervisor/destructive-proof', (_req, res) => {
    const proof = runDestructiveSandboxProof();
    broadcastEvent('state:updated');
    res.json(proof);
  });

  // Skills Factory & MCP
  router.post('/skills', (req, res) => {
    try {
      const { name, description, code, testCode, createdByAgentId, pitfalls } = req.body as {
        name: string;
        description: string;
        code: string;
        testCode?: string;
        createdByAgentId?: string;
        pitfalls?: string[];
      };
      if (!name?.trim() || !code?.trim()) {
        return res.status(400).json({ error: 'Skill név és kód kötelező.' });
      }
      const skill = createAndValidateSkill({
        name,
        description: description || '',
        code,
        testCode,
        createdByAgentId: createdByAgentId || 'user',
        pitfalls,
      });
      broadcastEvent('state:updated');
      res.json({ skill });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/skills/:id/test', (req, res) => {
    try {
      const { testCode } = (req.body || {}) as { testCode?: string };
      const skill = runSkillSelfTest(req.params.id, testCode);
      if (!skill) return res.status(404).json({ error: 'Skill nem található.' });
      broadcastEvent('state:updated');
      res.json({ skill });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/skills/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 10;
    res.json({ skills: searchRelevantSkills(q, Number.isFinite(limit) ? limit : 10) });
  });

  router.get('/skills/export', (_req, res) => {
    res.json(exportSkillsBundle());
  });

  router.post('/skills/import', (req, res) => {
    try {
      const items = Array.isArray(req.body?.skills)
        ? req.body.skills
        : Array.isArray(req.body)
          ? req.body
          : [];
      const result = importSkillsBundle(items);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/skills/:id', (req, res) => {
    try {
      const updated = updateSkill(req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ error: 'Skill nem található.' });
      broadcastEvent('state:updated');
      res.json({ skill: updated });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/skills/:id', (req, res) => {
    const ok = deleteSkill(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Skill nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/skills/:id/run', (req, res) => {
    try {
      const { input } = (req.body || {}) as { input?: unknown };
      const result = executeSkillInSandbox(req.params.id, input);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/skills/:id/pitfalls', (req, res) => {
    const { pitfall } = req.body as { pitfall: string };
    if (!pitfall?.trim()) return res.status(400).json({ error: 'Buktató leírás kötelező.' });
    const skill = addSkillPitfall(req.params.id, pitfall);
    if (!skill) return res.status(404).json({ error: 'Skill nem található.' });
    broadcastEvent('state:updated');
    res.json({ skill });
  });

  router.post('/mcp', (req, res) => {
    try {
      const {
        name,
        description,
        endpointUrl,
        authType,
        transport,
        command,
        args,
        requestedPermissions,
        riskLevel,
      } = (req.body || {}) as {
        name: string;
        description?: string;
        endpointUrl?: string;
        authType?: McpAuthType;
        transport?: McpTransport;
        command?: string;
        args?: string[] | string;
        requestedPermissions?: string[];
        riskLevel?: 'low' | 'medium' | 'high';
      };
      const isStdio = transport === 'stdio';
      if (!name?.trim() || (!isStdio && !endpointUrl?.trim()) || (isStdio && !command?.trim())) {
        return res
          .status(400)
          .json({ error: 'MCP név és végpont URL (vagy stdio parancs) kötelező.' });
      }
      const parsedArgs = Array.isArray(args)
        ? args.map((a) => String(a).trim()).filter(Boolean)
        : typeof args === 'string'
          ? args.split(/\s+/).filter(Boolean)
          : undefined;

      const template: CatalogTemplate = {
        name: name.trim(),
        description: (description || '').trim(),
        endpointUrl: (endpointUrl || (isStdio ? `stdio://${command?.trim() || ''}` : '')).trim(),
        authType: authType || 'none',
        transport: transport || 'http',
        command: command?.trim() || undefined,
        args: parsedArgs,
        kind: 'mcp',
        requestedPermissions,
        riskLevel,
      };
      const decision = decideMcpInstall(template, 'manual', { mode: 'manual_register' });

      if (decision.action !== 'install') {
        const approval = createApprovalRequest({
          type: 'sensitive_selfmod',
          title: `Kézi MCP jóváhagyás: ${template.name}`,
          commandOrTarget: redactLeakedSecrets(
            `${template.name} (${isStdio ? `${template.command} ${(parsedArgs || []).join(' ')}` : template.endpointUrl})`
          ).redacted,
          requestedBy: 'manual-mcp-api',
          impactSummary: `Kézi MCP regisztráció jóváhagyást igényel: ${decision.decisionReason}`,
        });
        const pending: McpPendingInstall = {
          id: `mcppend-${crypto.randomUUID().slice(0, 8)}`,
          approvalId: approval.id,
          name: template.name,
          description: template.description,
          endpointUrl: template.endpointUrl,
          transport: template.transport || 'http',
          command: template.command,
          args: template.args,
          authType: template.authType,
          sourceOrigin: 'manual',
          requestedPermissions: decision.evaluation.requestedPermissions,
          riskLevel: decision.evaluation.riskLevel,
          estimatedCostNote: decision.evaluation.estimatedCostNote,
          worthIt: decision.evaluation.worthIt,
          rationale: decision.evaluation.rationale,
          status: 'pending',
          commandHash: decision.commandHash,
          decisionReason: decision.decisionReason,
          createdAt: new Date().toISOString(),
        };
        updateState((s) => {
          s.mcpPendingInstalls = [pending, ...(s.mcpPendingInstalls || [])].slice(0, 50);
        });
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'mcp-manager',
          sourceAgentName: 'MCP Jóváhagyási Kapu',
          message: redactLeakedSecrets(
            `Kézi MCP jóváhagyási sorba téve (${template.name}, kockázat=${decision.evaluation.riskLevel}, parancs=${template.command || '-'} ${(parsedArgs || []).join(' ')}): ${decision.decisionReason}`
          ).redacted,
          verifiedExecution: true,
        });
        broadcastEvent('state:updated');
        return res.status(202).json({
          requiresApproval: true,
          pending,
          message: decision.decisionReason,
        });
      }

      const server = registerMcpServer(
        {
          name: template.name,
          description: template.description,
          endpointUrl: template.endpointUrl,
          transport: template.transport,
          command: template.command,
          args: template.args,
          authType: template.authType,
          requestedPermissions: decision.evaluation.requestedPermissions,
          riskLevel: decision.evaluation.riskLevel,
          decisionReason: decision.decisionReason,
          approvedCommandHash: decision.commandHash,
        },
        decision
      );
      broadcastEvent('state:updated');
      res.json({ server });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/mcp/:id', (req, res) => {
    const ok = uninstallMcpServer(req.params.id);
    if (!ok) return res.status(404).json({ error: 'MCP szerver nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/mcp/catalog', (_req, res) => {
    res.json({ items: loadLocalMcpCatalog() });
  });

  router.get('/mcp/pending', (_req, res) => {
    res.json({ pending: getState().mcpPendingInstalls || [] });
  });

  router.post('/mcp/pending/:id/resolve', async (req, res) => {
    try {
      const { decision, autoTest } = (req.body || {}) as {
        decision?: 'approved' | 'rejected';
        autoTest?: boolean;
      };
      if (decision !== 'approved' && decision !== 'rejected') {
        return res.status(400).json({ error: 'Érvényes decision szükséges: approved | rejected.' });
      }
      const out = await resolvePendingMcpInstall(req.params.id, decision, Boolean(autoTest));
      if (!out.pending)
        return res.status(404).json({ error: 'Függő MCP telepítés nem található.' });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/mcp/:id/credentials', (req, res) => {
    const creds = req.body as Record<string, string>;
    const updated = updateMcpCredentials(req.params.id, creds);
    if (!updated) return res.status(404).json({ error: 'MCP szerver nem található.' });
    broadcastEvent('state:updated');
    res.json({ server: updated });
  });

  router.post('/mcp/:id/test', async (req, res) => {
    try {
      const server = await testMcpConnection(req.params.id);
      broadcastEvent('state:updated');
      res.json({ server });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/mcp/:id/toggle', (req, res) => {
    const { enabled } = (req.body || {}) as { enabled?: boolean };
    let found = false;
    let toggledName = '';
    let nextEnabled = false;
    updateState((s) => {
      const m = s.mcpServers.find((x) => x.id === req.params.id);
      if (m) {
        found = true;
        m.enabled = typeof enabled === 'boolean' ? enabled : m.enabled === false;
        toggledName = m.name;
        nextEnabled = m.enabled;
      }
    });
    if (!found) return res.status(404).json({ error: 'MCP szerver nem található.' });
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'mcp-manager',
      sourceAgentName: 'MCP Kezelő',
      message: `MCP szerver állapot módosítva: ${toggledName} (${req.params.id}) -> ${nextEnabled ? 'engedélyezve' : 'letiltva'}`,
      verifiedExecution: true,
    });
    broadcastEvent('state:updated');
    res.json({ ok: true, server: getState().mcpServers.find((x) => x.id === req.params.id) });
  });

  router.get('/mcp/:id/tools', async (req, res) => {
    try {
      const result = await listMcpTools(req.params.id);
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/mcp/import-catalog', async (req, res) => {
    try {
      const { catalogUrl } = req.body as { catalogUrl: string };
      if (!catalogUrl?.trim()) return res.status(400).json({ error: 'Katalógus URL kötelező.' });
      const { items, resolvedOrigin } = await fetchExternalCatalogWithOrigin(catalogUrl.trim());
      res.json({ items, resolvedOrigin });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/mcp/autonomous-discover', async (req, res) => {
    try {
      const { capabilityQuery, catalogUrl, catalogPath, catalogItems, autoTest } = (req.body ||
        {}) as {
        capabilityQuery?: string;
        catalogUrl?: string;
        catalogPath?: string;
        catalogItems?: CatalogTemplate[];
        autoTest?: boolean;
      };
      if (!capabilityQuery?.trim()) {
        return res.status(400).json({ error: 'capabilityQuery megadása kötelező.' });
      }
      // Security: request body sourceOrigin is strictly ignored
      const result = await autonomousDiscoverAndInstallMcp({
        capabilityQuery: capabilityQuery.trim(),
        catalogUrl,
        catalogPath,
        catalogItems,
        autoTest,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/mcp/evaluate-roi', async (req, res) => {
    try {
      const { capabilityQuery, catalogUrl, catalogPath, catalogItems, autoTest } = (req.body ||
        {}) as {
        capabilityQuery?: string;
        catalogUrl?: string;
        catalogPath?: string;
        catalogItems?: CatalogTemplate[];
        autoTest?: boolean;
      };
      // Security: request body sourceOrigin is strictly ignored
      const result = await evaluateMcpRoiAndDiscover({
        capabilityQuery,
        catalogUrl,
        catalogPath,
        catalogItems,
        autoTest,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/audit/chain-verify', (_req, res) => {
    const stateChain = verifyAuditLogChain();
    const jsonlChain = verifyAuditJsonlChain();
    res.json({ stateChain, jsonlChain });
  });

  router.get('/mcp/google-oauth-url', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    const info = buildGoogleOAuthUrl(`${origin}/api/mcp/google-oauth-callback`);
    res.json(info);
  });

  // Multi-Channel Connectors & Pairing (incl. M18 Bidirectional Polling)
  router.post('/channels', (req, res) => {
    const { type, name, webhookUrl, secret, defaultAgentId } = req.body as {
      type: ChannelConnectorType;
      name: string;
      webhookUrl: string;
      secret?: string;
      defaultAgentId?: string | null;
    };
    if (!name?.trim() || !webhookUrl?.trim()) {
      return res.status(400).json({ error: 'Csatlakozó név és webhook URL kötelező.' });
    }
    const connector = createChannelConnector({
      type: type || 'webhook',
      name,
      webhookUrl,
      secret,
      defaultAgentId,
    });
    broadcastEvent('state:updated');
    res.json({ connector });
  });

  router.patch('/channels/:id/polling', (req, res) => {
    const { pollingEnabled, channelId, botToken } = req.body as {
      pollingEnabled: boolean;
      channelId?: string;
      botToken?: string;
    };
    const updated = updateChannelPollingConfig(req.params.id, {
      pollingEnabled,
      channelId,
      botToken,
    });
    if (!updated) return res.status(404).json({ error: 'Csatlakozó nem található.' });
    broadcastEvent('state:updated');
    res.json({ connector: updated });
  });

  router.post('/channels/poll', async (_req, res) => {
    const outcome = await pollExternalChannels();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.delete('/channels/:id', (req, res) => {
    deleteChannelConnector(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/channels/:id/test', async (req, res) => {
    const result = await sendToChannelConnector(
      req.params.id,
      'NovaSwarm csatorna kapcsolat-teszt (OK)'
    );
    broadcastEvent('state:updated');
    res.json(result);
  });

  router.post('/channels/inbound/:connectorId', async (req, res) => {
    try {
      // Slack Events API url_verification challenge
      if (req.body?.type === 'url_verification' && req.body?.challenge) {
        return res.json({ challenge: req.body.challenge });
      }
      // Discord interaction ping
      if (req.body?.type === 1) {
        return res.json({ type: 1 });
      }
      const text =
        req.body?.text || req.body?.content || req.body?.event?.text || req.body?.message || '';
      const senderId = String(
        req.body?.senderId || req.body?.user_id || req.body?.author?.id || 'external-user'
      );
      const senderLabel = String(
        req.body?.senderLabel || req.body?.user_name || req.body?.author?.username || senderId
      );
      if (!String(text).trim()) {
        return res.status(400).json({ error: 'Üres bejövő üzenet.' });
      }
      const result = await handleInboundChannelEvent({
        connectorId: req.params.connectorId,
        senderId,
        senderLabel,
        text: String(text),
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/pairing/:id/resolve', (req, res) => {
    const { decision } = req.body as { decision: 'approved' | 'rejected' };
    const resolved = resolvePairingRequest(req.params.id, decision);
    if (!resolved)
      return res.status(404).json({ error: 'Függő párosítási kérelem nem található.' });
    broadcastEvent('state:updated');
    res.json({ pairing: resolved });
  });

  // P2P Federation
  router.get('/federation/manifest', (_req, res) => {
    const state = getState();
    res.json({
      instanceName: state.settings.instanceName,
      federationEnabled: state.settings.federationEnabled,
      agents: state.agents
        .filter((a) => !a.isSupervisor && a.active)
        .map((a) => ({ id: a.id, name: a.name, role: a.role })),
    });
  });

  router.post('/federation/peers', (req, res) => {
    try {
      const { name, baseUrl, sharedToken } = req.body as {
        name: string;
        baseUrl: string;
        sharedToken?: string;
      };
      if (!name?.trim() || !baseUrl?.trim()) {
        return res.status(400).json({ error: 'Társ neve és alap URL kötelező.' });
      }
      const peer = addFederationPeer({ name, baseUrl, sharedToken });
      broadcastEvent('state:updated');
      res.json({ peer });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/federation/peers/:id', (req, res) => {
    removeFederationPeer(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/federation/peers/:id/ping', async (req, res) => {
    const peer = await pingFederationPeer(req.params.id);
    if (!peer) return res.status(404).json({ error: 'Föderációs társ nem található.' });
    broadcastEvent('state:updated');
    res.json({ peer });
  });

  router.post('/federation/ping-all', async (_req, res) => {
    const peers = getState().federationPeers;
    const results = await Promise.all(peers.map((p) => pingFederationPeer(p.id)));
    broadcastEvent('state:updated');
    res.json({ peers: results.filter(Boolean) });
  });

  router.post('/federation/send', async (req, res) => {
    try {
      const { address, content, fromAgent } = req.body as {
        address: string;
        content: string;
        fromAgent?: string;
      };
      const outcome = await sendFederationMessage({ address, content, fromAgent });
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/inbound', async (req, res) => {
    try {
      const auth = verifyFederationInboundAuth(req.headers.authorization);
      if (!auth.ok) return res.status(403).json({ ok: false, error: auth.error });
      const { fromNode, fromAgent, targetAgent, content } = req.body as {
        fromNode: string;
        fromAgent: string;
        targetAgent: string;
        content: string;
      };
      const outcome = await receiveFederationMessage({
        fromNode: fromNode || 'remote',
        fromAgent: fromAgent || 'agent',
        targetAgent: targetAgent || 'coordinator',
        content: content || '',
      });
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/handoff', async (req, res) => {
    try {
      const { cardId, peerId } = req.body as { cardId: string; peerId: string };
      const outcome = await handoffKanbanToPeer(cardId, peerId);
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/handoff-inbound', (req, res) => {
    try {
      const auth = verifyFederationInboundAuth(req.headers.authorization);
      if (!auth.ok) return res.status(403).json({ ok: false, error: auth.error });
      const result = receiveKanbanHandoff(req.body);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/memory-sync', async (_req, res) => {
    const outcome = await syncSharedMemoriesWithPeers();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/federation/memory-sync-inbound', (req, res) => {
    const auth = verifyFederationInboundAuth(req.headers.authorization);
    if (!auth.ok) return res.status(403).json({ ok: false, error: auth.error });
    const { fromNode, entries, memories } = req.body as {
      fromNode: string;
      entries?: Array<{ content: string; entity: string; tags: string[] }>;
      memories?: Array<{ content: string; entity: string; tags: string[] }>;
    };
    const outcome = receiveSharedMemories(fromNode || 'remote', memories || entries || []);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  // Uptime Monitor & Heartbeat
  router.post('/uptime', (req, res) => {
    const { name, url, expectedText, intervalMinutes } = req.body as {
      name: string;
      url: string;
      expectedText?: string;
      intervalMinutes?: number;
    };
    if (!name?.trim() || !url?.trim()) {
      return res.status(400).json({ error: 'Célpont neve és URL kötelező.' });
    }
    const target = addUptimeTarget({ name, url, expectedText, intervalMinutes });
    broadcastEvent('state:updated');
    res.json({ target });
  });

  router.delete('/uptime/:id', (req, res) => {
    removeUptimeTarget(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/uptime/run', async (_req, res) => {
    const targets = await runUptimeChecks(fetch, async (msg) => {
      await sendTelegramMessage(msg);
    });
    broadcastEvent('state:updated');
    res.json({ targets });
  });

  router.post('/heartbeat/run', async (_req, res) => {
    const outcome = await runHeartbeatTick(async (msg) => {
      await sendTelegramMessage(msg);
    });
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  // Terminal REST endpoints
  router.get('/terminal/sessions', (_req, res) => {
    res.json({ sessions: listTerminalSessions() });
  });

  router.post('/terminal/sessions', (req, res) => {
    try {
      const { initiator, agentId, cols, rows } = req.body as {
        initiator?: string;
        agentId?: string;
        cols?: number;
        rows?: number;
      };
      const session = createTerminalSession({
        initiator: initiator || 'Felhasználó',
        agentId,
        cols,
        rows,
      });
      broadcastEvent('state:updated');
      res.json({ session });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/terminal/sessions/:id', (req, res) => {
    closeTerminalSession(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/terminal/sessions/:id/buffer', (req, res) => {
    const lines = Math.min(150, Math.max(10, Number(req.query.lines || 50)));
    res.json({ sessionId: req.params.id, buffer: getTerminalBuffer(req.params.id, lines) });
  });

  router.get('/terminal/recordings', (_req, res) => {
    res.json({ recordings: listTerminalRecordings() });
  });

  router.get('/terminal/recordings/:id', (req, res) => {
    const rec = getTerminalRecording(req.params.id);
    if (!rec) return res.status(404).json({ error: 'Terminál felvétel nem található.' });
    res.json({ recording: rec });
  });

  // Approvals & Kill Switch
  router.post('/approvals/:id/resolve', (req, res) => {
    const { decision } = req.body as { decision: 'approved' | 'rejected' };
    const resolved = resolveApproval(req.params.id, decision, 'web');
    if (!resolved) return res.status(404).json({ error: 'Függőben lévő kérelem nem található.' });
    if (resolved.type === 'router_block' && resolved.status === 'approved') {
      applyApprovedRouterBlock(resolved);
    }
    broadcastEvent('state:updated');
    res.json({ approval: resolved });
  });

  router.post('/kill-switch', (req, res) => {
    if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
      return res.status(403).json({
        error: 'Ágens vagy Bearer token nem módosíthatja a vészleállítót.',
        code: 'AGENT_PRIVILEGE_BOUNDARY',
      });
    }
    if (hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
      return res.status(401).json({
        error: 'A vészleállító kapcsolásához érvényes emberi Web UI munkamenet-süti szükséges.',
        code: 'HUMAN_SESSION_REQUIRED',
      });
    }
    const { active } = req.body as { active: boolean };
    if (active) {
      activateKillSwitch('web');
    } else {
      if (getState().settings.lockdownActive) {
        return res.status(423).json({
          error:
            'LOCKDOWN vészleállítás aktív — feloldás kizárólag a tulajdonos jelszavával a /api/total-autonomy/unlock végponton lehetséges.',
          code: 'LOCKDOWN_REQUIRES_VERIFIED_UNLOCK',
        });
      }
      deactivateKillSwitch();
    }
    broadcastEvent('state:updated');
    res.json({ active: getState().settings.killSwitchActive });
  });

  // Self-modification, Git History, Diff & Rollback (M15)
  router.get('/selfmod/history', (_req, res) => {
    res.json({ commits: getRecentGitHistory() });
  });

  router.get('/selfmod/diff/:hash', (req, res) => {
    res.json(getCommitDiff(req.params.hash));
  });

  router.post('/selfmod/rollback', (req, res) => {
    try {
      const { hash } = req.body as { hash: string };
      if (!hash?.trim()) return res.status(400).json({ error: 'Commit hash kötelező.' });
      const result = rollbackSelfModToCommit(hash.trim());
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/selfmod/apply', (req, res) => {
    try {
      const { targetPath, newContent, commitMessage, agentId } = req.body as {
        targetPath: string;
        newContent: string;
        commitMessage?: string;
        agentId?: string;
      };
      const result = applyGuardedSelfModification({
        targetPath,
        newContent,
        commitMessage: commitMessage || `feat(selfmod): update ${targetPath}`,
        agentId: agentId || 'user',
      });
      if (result.pendingApproval && result.approvalId) {
        const reqObj = getState().approvals.find((a) => a.id === result.approvalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
        else {
          void sendTelegramMessage(
            `Érzékeny önmódosítási kérelem: ${targetPath}\nJóváhagyás: /approve ${result.approvalId.slice(0, 8)}`
          );
        }
      }
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  /** M33: Scoped search-and-replace self-modification patch */
  router.post('/selfmod/apply-diff', (req, res) => {
    try {
      const { targetPath, search, replace, commitMessage, agentId } = req.body as {
        targetPath: string;
        search: string;
        replace: string;
        commitMessage?: string;
        agentId?: string;
      };
      if (!targetPath?.trim() || typeof search !== 'string' || !search.length) {
        return res.status(400).json({ error: 'Célfájl és keresendő blokk kötelező.' });
      }
      const abs = path.resolve(process.cwd(), targetPath.replace(/^\/+/, ''));
      if (!abs.startsWith(process.cwd() + path.sep) || !fs.existsSync(abs)) {
        return res.status(404).json({ error: 'Fájl nem található a projektben.' });
      }
      const original = fs.readFileSync(abs, 'utf8');
      if (!original.includes(search)) {
        return res
          .status(400)
          .json({ error: 'A keresett kódrészlet nem található pontos egyezéssel a fájlban.' });
      }
      const updated = original.replace(search, replace ?? '');
      const result = applyGuardedSelfModification({
        targetPath,
        newContent: updated,
        commitMessage: commitMessage || `patch(selfmod): update ${targetPath}`,
        agentId: agentId || 'user',
      });
      if (result.pendingApproval && result.approvalId) {
        const reqObj = getState().approvals.find((a) => a.id === result.approvalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
      }
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // System Backups, OS Upgrade, OTA, Docs, Cron, Telegram Command Tester
  router.post('/system/backup', (_req, res) => {
    const point = createBackupPoint();
    broadcastEvent('state:updated');
    res.json({ backup: point });
  });

  router.post('/system/restore/:id', (req, res) => {
    const ok = restoreBackupPoint(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Mentési pont nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/system/os-upgrade', async (_req, res) => {
    try {
      const result = await requestOsPackageUpgradeAsync('Web UI');
      if (result.queuedApprovalId) {
        const reqObj = getState().approvals.find((a) => a.id === result.queuedApprovalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
        else {
          void sendTelegramMessage(
            `OS csomagfrissítés jóváhagyásra vár: ${result.command}\nJóváhagyás: /approve ${result.queuedApprovalId.slice(0, 8)}`
          );
        }
      }
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/system/ota', async (_req, res) => {
    const status = await checkOtaUpdates();
    res.json(status);
  });

  router.get('/system/ota/diff', (_req, res) => {
    res.json(getOtaGitDiff());
  });

  router.post('/system/ota/apply', (_req, res) => {
    const result = applyOtaUpdate();
    broadcastEvent('state:updated');
    res.json(result);
  });

  router.get('/system/ota/commits', (_req, res) => {
    res.json({ commits: getOtaCommitHistory(12) });
  });

  router.post('/system/ota/rollback', (req, res) => {
    try {
      const { hash } = req.body as { hash: string };
      const out = rollbackOtaToCommit(hash || '');
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/system/hardening', (_req, res) => {
    res.json(computeSecurityHardeningScore());
  });

  router.post('/system/doctor', async (_req, res) => {
    const out = await runUnifiedDoctor();
    broadcastEvent('state:updated');
    res.json(out);
  });

  router.get('/system/docs', (_req, res) => {
    res.json({ documentation: SELF_DOCUMENTATION_TEXT });
  });

  router.post('/cron', (req, res) => {
    const { name, cronExpression, prompt, targetAgentId } = req.body as {
      name: string;
      cronExpression: string;
      prompt: string;
      targetAgentId?: string;
    };
    if (!name?.trim() || !cronExpression?.trim() || !prompt?.trim()) {
      return res.status(400).json({ error: 'Név, cron kifejezés és feladat prompt kötelező.' });
    }
    const task = {
      id: `cron-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      cronExpression: cronExpression.trim(),
      prompt: prompt.trim(),
      targetAgentId: targetAgentId || getState().agents.find((a) => !a.isSupervisor)?.id || '',
      enabled: true,
      lastRunAt: null,
      lastResult: null,
    };
    updateState((s) => {
      s.cronTasks.push(task);
    });
    registerCronTask(task, async (t) => {
      const state = getState();
      if (state.settings.killSwitchActive) return;
      const turn = await handleUserTurn({
        threadId: state.threads[0]?.id || 'thread-main',
        content: `[Cron: ${t.name}] ${t.prompt}`,
        channel: 'web',
        targetAgentId: t.targetAgentId,
      });
      updateState((s) => {
        const ref = s.cronTasks.find((c) => c.id === t.id);
        if (ref) {
          ref.lastRunAt = new Date().toISOString();
          ref.lastResult = turn.coordinatorReply.content.slice(0, 200);
        }
      });
      broadcastEvent('state:updated');
    });
    broadcastEvent('state:updated');
    res.json({ task });
  });

  router.delete('/cron/:id', (req, res) => {
    updateState((s) => {
      s.cronTasks = s.cronTasks.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/telegram/command', async (req, res) => {
    try {
      const { text } = req.body as { text: string };
      if (!text?.trim()) return res.status(400).json({ error: 'Parancs vagy szöveg kötelező.' });
      const reply = await processTelegramInput(text);
      broadcastEvent('state:updated');
      res.json({ reply });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/host/check-access', (_req, res) => {
    try {
      assertHostPermission('host_access_check');
      res.json({ granted: true });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // M22: Audit Export (JSON / CSV)
  router.get('/audit/export', (req, res) => {
    const format = String(req.query.format || 'json').toLowerCase();
    const logs = getState().auditLogs;
    if (format === 'csv') {
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = 'id,timestamp,type,sourceAgentId,sourceAgentName,verifiedExecution,message\n';
      const rows = logs
        .map((l) =>
          [
            l.id,
            l.timestamp,
            l.type,
            l.sourceAgentId,
            l.sourceAgentName,
            l.verifiedExecution ? 'true' : 'false',
            l.message,
          ]
            .map(esc)
            .join(',')
        )
        .join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-audit.csv"');
      return res.send(header + rows);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-audit.json"');
    return res.send(JSON.stringify(logs, null, 2));
  });

  router.post('/audit/anchor-telegram', async (req, res) => {
    try {
      const out = await maybeSendDailyAuditAnchorToTelegram(undefined, {
        force: Boolean(req.body?.force),
      });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // M25, M26, Ú9-Ú15, Ú26: Host Diagnostics, .env, Docker, Systemd, LAN, VPN, Disk/Rsync, SSH Fleet, SSL
  router.get('/system/diagnostics', async (_req, res) => {
    res.json(await runHostSelfDiagnostics());
  });

  router.get('/system/env', (_req, res) => {
    res.json({ vars: readSafeEnvConfig() });
  });

  router.patch('/system/env', (req, res) => {
    try {
      const { vars } = req.body as { vars: Record<string, string> };
      const updated = updateSafeEnvConfig(vars || {});
      res.json({ vars: updated });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/docker', (_req, res) => {
    res.json(listDockerContainers());
  });

  router.get('/infra/docker/:id/logs', (req, res) => {
    const lines = Number(req.query.lines || 60);
    res.json({ logs: getDockerContainerLogs(req.params.id, lines) });
  });

  router.post('/infra/docker/:id/:action', (req, res) => {
    try {
      const action = req.params.action as 'start' | 'stop' | 'restart';
      if (!['start', 'stop', 'restart'].includes(action)) {
        return res.status(400).json({ error: 'Érvénytelen Docker művelet.' });
      }
      const result = controlDockerContainer(req.params.id, action);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/systemd', (_req, res) => {
    res.json(listSystemdUnits());
  });

  router.post('/infra/systemd/:unit/analyze', async (req, res) => {
    res.json(await inspectAndAnalyzeSystemdUnit(req.params.unit));
  });

  router.get('/infra/systemd/:unit/details', (req, res) => {
    res.json(inspectSystemdDependenciesAndResources(req.params.unit));
  });

  router.get('/infra/lan', (_req, res) => {
    res.json(scanLanDevices());
  });

  router.get('/infra/vpn', (_req, res) => {
    res.json(getVpnStatus());
  });

  router.get('/infra/disks', (_req, res) => {
    res.json(inspectDiskHealth());
  });

  router.post('/infra/rsync', (req, res) => {
    try {
      const { targetDir } = req.body as { targetDir?: string };
      const target = targetDir?.trim() || getState().settings.backupRsyncTarget;
      if (!target) return res.status(400).json({ error: 'Rsync célmappa kötelező.' });
      res.json(runRsyncExternalBackup(target));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/ssh', (_req, res) => {
    res.json({ profiles: getState().sshProfiles });
  });

  router.post('/infra/ssh', (req, res) => {
    const { name, host, port, username, keyPath } = req.body as {
      name: string;
      host: string;
      port?: number;
      username: string;
      keyPath?: string;
    };
    if (!name?.trim() || !host?.trim() || !username?.trim()) {
      return res.status(400).json({ error: 'Név, host és felhasználónév kötelező.' });
    }
    const profile = addSshProfile({ name, host, port, username, keyPath });
    broadcastEvent('state:updated');
    res.json({ profile });
  });

  router.delete('/infra/ssh/:id', (req, res) => {
    updateState((s) => {
      s.sshProfiles = s.sshProfiles.filter((p) => p.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/infra/ssh/:id/exec', (req, res) => {
    try {
      const { command } = req.body as { command: string };
      if (!command?.trim()) return res.status(400).json({ error: 'Parancs kötelező.' });
      const result = executeSshProfileCommand(req.params.id, command.trim());
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/infra/ssh/bulk', async (req, res) => {
    try {
      const { profileIds, command } = req.body as { profileIds?: string[]; command: string };
      if (!command?.trim()) return res.status(400).json({ error: 'Parancs kötelező.' });
      const results = await executeSshFleetBulk(profileIds || [], command.trim());
      broadcastEvent('state:updated');
      res.json({ results });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // SuperAdmin Linux Infrastructure Endpoints (Ú37–Ú42, Ú57)
  router.get('/infra/firewall', (_req, res) => {
    res.json(inspectFirewallAndOpenPorts());
  });

  router.post('/infra/firewall/rule', (req, res) => {
    try {
      const { rule } = req.body as { rule: string };
      const out = proposeUfwRule(rule || '');
      const reqObj = getState().approvals.find((a) => a.id === out.approvalId);
      if (reqObj) void notifyApprovalToTelegram(reqObj);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/hardware', (_req, res) => {
    res.json(inspectHardwareSensorsAndGpio());
  });

  router.post('/infra/network', async (req, res) => {
    try {
      const { targetHost } = req.body as { targetHost: string };
      res.json(await runNetworkDiagnostics(targetHost || '1.1.1.1'));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/cron', (_req, res) => {
    res.json(inspectLinuxCronAndTimers());
  });

  router.post('/infra/vault/encrypt', (req, res) => {
    try {
      const { relPath, passphrase } = req.body as { relPath: string; passphrase: string };
      res.json(encryptFileAes256(relPath || '', passphrase || ''));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/infra/vault/decrypt', (req, res) => {
    try {
      const { relEncPath, passphrase } = req.body as { relEncPath: string; passphrase: string };
      res.json(decryptFileAes256(relEncPath || '', passphrase || ''));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/proxy', (_req, res) => {
    res.json(inspectReverseProxyConfigs());
  });

  router.post('/infra/proxy/template', (req, res) => {
    const { kind, domain, upstreamPort } = req.body as {
      kind: 'nginx' | 'caddy';
      domain: string;
      upstreamPort?: number;
    };
    res.json({
      template: generateReverseProxyTemplate(
        kind || 'caddy',
        domain || 'novaswarm.local',
        upstreamPort
      ),
    });
  });

  router.post('/infra/docker/compose', (req, res) => {
    const { stack } = req.body as {
      stack: 'searxng' | 'mosquitto' | 'ntfy' | 'uptime_kuma' | 'postgres';
    };
    res.json({ yaml: generateDockerComposeTemplate(stack || 'searxng') });
  });

  router.post('/infra/ssl', async (req, res) => {
    const { host, port } = req.body as { host: string; port?: number };
    if (!host?.trim()) return res.status(400).json({ error: 'Host kötelező.' });
    const target = {
      id: `ssl-${crypto.randomUUID().slice(0, 6)}`,
      host: host
        .trim()
        .replace(/^https?:\/\//i, '')
        .split('/')[0],
      port: Number(port || 443),
    };
    updateState((s) => {
      s.sslTargets.push(target);
    });
    const results = await checkAllSslTargets();
    broadcastEvent('state:updated');
    res.json({ targets: results });
  });

  router.delete('/infra/ssl/:id', (req, res) => {
    updateState((s) => {
      s.sslTargets = s.sslTargets.filter((t) => t.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/infra/ssl/check', async (_req, res) => {
    const targets = await checkAllSslTargets();
    broadcastEvent('state:updated');
    res.json({ targets });
  });

  // Ú6: RSS Feeds & Daily Briefing
  router.post('/rss/feeds', async (req, res) => {
    const { name, url } = req.body as { name: string; url: string };
    if (!name?.trim() || !url?.trim())
      return res.status(400).json({ error: 'Név és feed URL kötelező.' });
    const feed = {
      id: `rss-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      url: url.trim(),
      enabled: true,
      lastCheckedAt: null,
    };
    updateState((s) => {
      s.rssFeeds.push(feed);
    });
    await refreshAllRssFeeds();
    broadcastEvent('state:updated');
    res.json({ feed });
  });

  router.delete('/rss/feeds/:id', (req, res) => {
    updateState((s) => {
      s.rssFeeds = s.rssFeeds.filter((f) => f.id !== req.params.id);
      s.rssFeedItems = s.rssFeedItems.filter((i) => i.feedId !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/rss/refresh', async (_req, res) => {
    const items = await refreshAllRssFeeds();
    broadcastEvent('state:updated');
    res.json({ items });
  });

  router.get('/rss/briefing', async (_req, res) => {
    const briefing = await generateDailyBriefingText();
    res.json({ briefing });
  });

  // Ú7: IMAP/SMTP Email Client
  router.patch('/email/config', (req, res) => {
    const config = updateEmailConfig(req.body || {});
    broadcastEvent('state:updated');
    res.json({ emailConfig: config });
  });

  router.post('/email/sync', async (_req, res) => {
    const outcome = await syncRecentEmailsViaImap();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.get('/email/body/:uid', async (req, res) => {
    const uid = Number(req.params.uid);
    if (!Number.isFinite(uid) || uid <= 0)
      return res.status(400).json({ error: 'Érvénytelen levél UID.' });
    res.json(await fetchEmailBodyByUid(uid));
  });

  router.post('/email/send', async (req, res) => {
    try {
      const { to, subject, text, inReplyTo, requireApproval } = req.body as {
        to: string;
        subject: string;
        text: string;
        inReplyTo?: string;
        requireApproval?: boolean;
      };
      if (!to?.trim() || !subject?.trim())
        return res.status(400).json({ error: 'Címzett és tárgy kötelező.' });
      const outcome = await sendEmailViaSmtp({
        to,
        subject,
        text: text || '',
        inReplyTo,
        requireApproval,
      });
      if (outcome.approvalId) {
        const reqObj = getState().approvals.find((a) => a.id === outcome.approvalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
      }
      broadcastEvent('state:updated');
      res.status(outcome.blockedReadOnly ? 403 : 200).json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú8 + B9: Calendar, Schedule Awareness & Guarded Writes
  router.get('/calendar/awareness', (_req, res) => {
    res.json(getScheduleAwareness());
  });

  router.post('/calendar/events', (req, res) => {
    const { title, startAt, endAt, location, notes, reminderMinutes } = req.body as {
      title: string;
      startAt: string;
      endAt?: string;
      location?: string;
      notes?: string;
      reminderMinutes?: number;
    };
    if (!title?.trim() || !startAt?.trim())
      return res.status(400).json({ error: 'Cím és kezdési idő kötelező.' });
    const out = createCalendarEventGuarded({
      title: title.trim(),
      startAt: startAt.trim(),
      endAt: endAt?.trim() || undefined,
      location: location?.trim() || undefined,
      notes: notes?.trim() || undefined,
      reminderMinutes: Number(reminderMinutes ?? 15),
    });
    if (!out.ok) {
      return res
        .status(out.blockedReadOnly ? 403 : 400)
        .json({ error: out.message, blockedReadOnly: out.blockedReadOnly });
    }
    broadcastEvent('state:updated');
    res.json({ event: out.event });
  });

  router.post('/calendar/import-ics', (req, res) => {
    const { icsText } = req.body as { icsText: string };
    if (!icsText?.trim()) return res.status(400).json({ error: 'ICS szöveg kötelező.' });
    const settings = getState().settings;
    if (settings.calendarEmailIntegrationEnabled === false) {
      return res.status(403).json({ error: 'A naptár és e-mail integráció ki van kapcsolva.' });
    }
    if (settings.emailCalendarWriteEnabled !== true) {
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'calendar-guard',
        sourceAgentName: 'Naptár Biztonsági Kapu',
        message: 'ICS naptár importálás blokkolva read-only módban.',
        verifiedExecution: true,
      });
      return res.status(403).json({
        error:
          'Írásvédett (read-only) mód aktív: ICS importáláshoz engedélyezd a Beállításokban az Írás/Küldés kapcsolót.',
        blockedReadOnly: true,
      });
    }
    const parsed = parseIcsCalendarText(icsText);
    const hasUntrusted =
      /\[UNTRUSTED|ignore\s+(all\s+)?previous|reveal\s+(your\s+)?system|exfiltrate/i.test(icsText);
    const importedEvents = [];
    for (const ev of parsed) {
      const out = createCalendarEventGuarded({
        title: ev.title,
        startAt: ev.startAt,
        location: ev.location,
        notes: ev.notes,
        reminderMinutes: ev.reminderMinutes,
        hasUntrustedContext: hasUntrusted,
      });
      if (!out.ok) {
        return res
          .status(out.blockedReadOnly ? 403 : 400)
          .json({ error: out.message, blockedReadOnly: out.blockedReadOnly });
      }
      if (out.event) importedEvents.push(out.event);
    }
    broadcastEvent('state:updated');
    res.json({ imported: importedEvents.length, events: importedEvents });
  });

  router.delete('/calendar/events/:id', (req, res) => {
    const out = deleteCalendarEventGuarded(req.params.id);
    if (!out.ok) {
      return res
        .status(out.blockedReadOnly ? 403 : 404)
        .json({ error: out.message, blockedReadOnly: out.blockedReadOnly });
    }
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú13: Smart Home (Home Assistant + MQTT)
  router.get('/smarthome/ha/states', async (_req, res) => {
    res.json(await queryHomeAssistantStates());
  });

  router.post('/smarthome/ha/call', async (req, res) => {
    const { domain, service, entityId } = req.body as {
      domain: string;
      service: string;
      entityId: string;
    };
    if (!domain || !service || !entityId) {
      return res.status(400).json({ error: 'Domain, service és entityId kötelező.' });
    }
    const outcome = await callHomeAssistantService(domain, service, entityId);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/smarthome/ha/evaluate', async (_req, res) => {
    const triggered = await evaluateHomeAssistantWorkflowTriggers();
    if (triggered > 0) broadcastEvent('state:updated');
    res.json({ triggered });
  });

  router.post('/smarthome/mqtt/publish', async (req, res) => {
    const { topic, message } = req.body as { topic: string; message: string };
    if (!topic?.trim()) return res.status(400).json({ error: 'MQTT topic kötelező.' });
    const s = getState().settings;
    const outcome = await publishMqttMessage(
      s.mqttBrokerHost || '127.0.0.1',
      s.mqttBrokerPort || 1883,
      topic.trim(),
      message || ''
    );
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/smarthome/devices', (req, res) => {
    const { name, kind, entityOrTopic } = req.body as {
      name: string;
      kind: 'home_assistant' | 'mqtt';
      entityOrTopic: string;
    };
    if (!name?.trim() || !entityOrTopic?.trim())
      return res.status(400).json({ error: 'Név és entitás/topic kötelező.' });
    const dev = {
      id: `sh-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      kind: kind || 'home_assistant',
      entityOrTopic: entityOrTopic.trim(),
    };
    updateState((s) => {
      s.smartHomeDevices.push(dev);
    });
    broadcastEvent('state:updated');
    res.json({ device: dev });
  });

  router.delete('/smarthome/devices/:id', (req, res) => {
    updateState((s) => {
      s.smartHomeDevices = s.smartHomeDevices.filter((d) => d.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú16: Watched GitHub Repositories
  router.post('/repos', async (req, res) => {
    const { slug, branch } = req.body as { slug: string; branch?: string };
    if (!slug?.trim() || !slug.includes('/')) {
      return res.status(400).json({ error: 'Érvényes owner/repo formátum kötelező.' });
    }
    const repo = {
      id: `repo-${crypto.randomUUID().slice(0, 6)}`,
      slug: slug.trim(),
      branch: (branch || 'main').trim(),
    };
    updateState((s) => {
      s.watchedRepos.push(repo);
    });
    await syncWatchedGithubRepo(repo.id);
    broadcastEvent('state:updated');
    res.json({ repo: getState().watchedRepos.find((r) => r.id === repo.id) || repo });
  });

  router.post('/repos/:id/sync', async (req, res) => {
    const repo = await syncWatchedGithubRepo(req.params.id);
    if (!repo) return res.status(404).json({ error: 'Figyelt repo nem található.' });
    broadcastEvent('state:updated');
    res.json({ repo });
  });

  router.delete('/repos/:id', (req, res) => {
    updateState((s) => {
      s.watchedRepos = s.watchedRepos.filter((r) => r.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú17 & Ú19: Workflows & Custom Webhooks
  router.post('/workflows', (req, res) => {
    const body = req.body as Partial<WorkflowDefinition>;
    if (
      !body.name?.trim() ||
      (!body.actionPayload?.trim() && (!body.steps || body.steps.length === 0))
    ) {
      return res.status(400).json({ error: 'Név és művelet payload (vagy lépés-lánc) kötelező.' });
    }
    const wf: WorkflowDefinition = {
      id: `wf-${crypto.randomUUID().slice(0, 6)}`,
      name: body.name.trim(),
      enabled: body.enabled ?? true,
      triggerType: body.triggerType || 'manual',
      triggerConfig: body.triggerConfig || '',
      conditionExpr: body.conditionExpr?.trim() || undefined,
      actionType: body.actionType || 'agent_prompt',
      actionTarget: body.actionTarget || '',
      actionPayload: (body.actionPayload || body.steps?.[0]?.payload || '').trim(),
      steps: Array.isArray(body.steps) ? body.steps : undefined,
      lastRunAt: null,
      runCount: 0,
    };
    updateState((s) => {
      s.workflows.unshift(wf);
    });
    broadcastEvent('state:updated');
    res.json({ workflow: wf });
  });

  router.patch('/workflows/:id', (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    updateState((s) => {
      const wf = s.workflows.find((w) => w.id === req.params.id);
      if (wf && typeof enabled === 'boolean') wf.enabled = enabled;
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.delete('/workflows/:id', (req, res) => {
    updateState((s) => {
      s.workflows = s.workflows.filter((w) => w.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/workflows/:id/run', async (req, res) => {
    try {
      const { payload } = req.body as { payload?: string };
      const outcome = await executeWorkflow(req.params.id, payload);
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/webhooks', (req, res) => {
    try {
      const { slug, name, secret, targetAgentId, workflowId, promptTemplate } = req.body as {
        slug: string;
        name: string;
        secret?: string;
        targetAgentId?: string;
        workflowId?: string;
        promptTemplate?: string;
      };
      const hook = createCustomWebhook({
        slug,
        name,
        secret,
        targetAgentId,
        workflowId,
        promptTemplate,
      });
      broadcastEvent('state:updated');
      res.json({ webhook: hook });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/webhooks/:id', (req, res) => {
    updateState((s) => {
      s.customWebhooks = s.customWebhooks.filter((h) => h.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú18: Sandboxed Code Interpreter & SVG Charts
  router.post('/sandbox/run', (req, res) => {
    const { language, code } = req.body as { language: 'javascript' | 'python'; code: string };
    if (!code?.trim()) return res.status(400).json({ error: 'Kód kötelező.' });
    res.json(runSandboxedCodeInterpreter({ language: language || 'javascript', code }));
  });

  router.post('/charts/svg', (req, res) => {
    const { title, labels, values, unit } = req.body as {
      title: string;
      labels: string[];
      values: number[];
      unit?: string;
    };
    if (!title?.trim() || !Array.isArray(values) || values.length === 0) {
      return res.status(400).json({ error: 'Cím és értékek tömb kötelező.' });
    }
    const artifact = buildSvgChartArtifact({ title, labels: labels || [], values, unit });
    broadcastEvent('state:updated');
    res.json({ artifact });
  });

  // Ú24: Habits & Focus Sessions
  router.post('/habits', (req, res) => {
    const { name, targetPerWeek } = req.body as { name: string; targetPerWeek?: number };
    if (!name?.trim()) return res.status(400).json({ error: 'Szokás neve kötelező.' });
    const habit = {
      id: `hab-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      targetPerWeek: Math.max(1, Math.min(7, Number(targetPerWeek || 5))),
      completedDates: [],
      totalMinutes: 0,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.habits.push(habit);
    });
    broadcastEvent('state:updated');
    res.json({ habit });
  });

  router.post('/habits/:id/toggle', (req, res) => {
    const { date } = req.body as { date?: string };
    const habit = toggleHabitCheckin(req.params.id, date);
    if (!habit) return res.status(404).json({ error: 'Szokás nem található.' });
    broadcastEvent('state:updated');
    res.json({ habit });
  });

  router.delete('/habits/:id', (req, res) => {
    updateState((s) => {
      s.habits = s.habits.filter((h) => h.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/focus', (req, res) => {
    const { label, habitId, minutes } = req.body as {
      label: string;
      habitId?: string;
      minutes: number;
    };
    const session = logFocusSession({
      label: label || 'Fókusz',
      habitId,
      minutes: Number(minutes || 25),
    });
    broadcastEvent('state:updated');
    res.json({ session });
  });

  // Ú25: Personal Expenses & CSV Import
  router.post('/expenses', (req, res) => {
    const { date, merchant, category, amount, currency, notes } =
      req.body as Partial<ExpenseRecord>;
    if (!merchant?.trim() || typeof amount !== 'number') {
      return res.status(400).json({ error: 'Partner és összeg kötelező.' });
    }
    const rec: ExpenseRecord = {
      id: `exp-${crypto.randomUUID().slice(0, 6)}`,
      date: date || new Date().toISOString().slice(0, 10),
      merchant: merchant.trim(),
      category: category?.trim() || categorizeMerchant(merchant),
      amount,
      currency: currency || 'HUF',
      source: 'manual',
      notes,
    };
    updateState((s) => {
      s.expenses.unshift(rec);
    });
    broadcastEvent('state:updated');
    res.json({ expense: rec });
  });

  router.post('/expenses/import-csv', (req, res) => {
    const { csvText, defaultCurrency } = req.body as { csvText: string; defaultCurrency?: string };
    if (!csvText?.trim()) return res.status(400).json({ error: 'CSV tartalom kötelező.' });
    const records = importExpensesFromCsv(csvText, defaultCurrency || 'HUF');
    updateState((s) => {
      s.expenses.unshift(...records);
      s.expenses = s.expenses.slice(0, 500);
    });
    broadcastEvent('state:updated');
    res.json({ imported: records.length, records });
  });

  router.delete('/expenses/:id', (req, res) => {
    updateState((s) => {
      s.expenses = s.expenses.filter((e) => e.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú29: Sanitized Bundle Export / Import
  router.get('/bundle/export', (_req, res) => {
    const bundle = exportSanitizedBundle();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-bundle.json"');
    res.send(JSON.stringify(bundle, null, 2));
  });

  router.post('/bundle/import', (req, res) => {
    try {
      const outcome = importSanitizedBundle(req.body || {});
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Universal Power Suite (Ú31–Ú60 & B1–B2)
  router.post('/agents/:id/benchmark', async (req, res) => {
    try {
      const run = await runAgentCapabilityBenchmark(req.params.id);
      broadcastEvent('state:updated');
      res.json({ run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/research', async (req, res) => {
    try {
      const { query } = req.body as { query: string };
      const report = await runDeepResearch(query || '');
      broadcastEvent('state:updated');
      res.json({ report });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/api-studio/execute', async (req, res) => {
    try {
      const out = await executeApiStudioRequest(req.body || {});
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/api-studio/requests/:id', (req, res) => {
    updateState((s) => {
      s.savedApiRequests = s.savedApiRequests.filter((r) => r.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/db/connections', (req, res) => {
    const { name, engine, target } = req.body as {
      name: string;
      engine: 'sqlite' | 'postgres';
      target: string;
    };
    if (!name?.trim() || !target?.trim())
      return res.status(400).json({ error: 'Név és útvonal/URI kötelező.' });
    const conn = {
      id: `db-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      engine: engine || 'sqlite',
      target: target.trim(),
    };
    updateState((s) => {
      s.databaseConnections.unshift(conn);
    });
    broadcastEvent('state:updated');
    res.json({ connection: conn });
  });

  router.delete('/db/connections/:id', (req, res) => {
    updateState((s) => {
      s.databaseConnections = s.databaseConnections.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/db/query', async (req, res) => {
    const { connectionId, engine, target, sql } = req.body as {
      connectionId?: string;
      engine?: 'sqlite' | 'postgres';
      target?: string;
      sql: string;
    };
    const out = await exploreDatabase({ connectionId, engine, target, sql: sql || '' });
    res.json(out);
  });

  router.post('/diff/compare', async (req, res) => {
    try {
      const { textA, textB, withAi } = req.body as {
        textA: string;
        textB: string;
        withAi?: boolean;
      };
      const diff = computeSideBySideDiff(textA || '', textB || '');
      let aiSummary: string | undefined;
      if (withAi) {
        try {
          aiSummary = await aiCompareTexts(textA || '', textB || '');
        } catch (err) {
          aiSummary = `AI összehasonlítás hiba: ${err instanceof Error ? err.message : String(err)}`;
        }
      }
      res.json({ diff, aiSummary });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/code/review', async (req, res) => {
    try {
      const { target } = req.body as { target?: string };
      res.json(await reviewGitDiffOrPr(target));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/watchdog/pages', async (req, res) => {
    const { name, url } = req.body as { name: string; url: string };
    if (!name?.trim() || !url?.trim())
      return res.status(400).json({ error: 'Név és URL kötelező.' });
    const page = {
      id: `wp-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      url: url.trim(),
      changeCount: 0,
    };
    updateState((s) => {
      s.watchedPages.unshift(page);
    });
    await checkWatchedPages();
    broadcastEvent('state:updated');
    res.json({ pages: getState().watchedPages });
  });

  router.delete('/watchdog/pages/:id', (req, res) => {
    updateState((s) => {
      s.watchedPages = s.watchedPages.filter((p) => p.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/watchdog/check', async (_req, res) => {
    const pages = await checkWatchedPages();
    broadcastEvent('state:updated');
    res.json({ pages });
  });

  router.post('/media/chapters', async (req, res) => {
    try {
      const { mimeType, dataBase64, title, saveToVault } = req.body as {
        mimeType?: string;
        dataBase64: string;
        title?: string;
        saveToVault?: boolean;
      };
      if (!dataBase64?.trim()) return res.status(400).json({ error: 'Hanganyag kötelező.' });
      const out = await chapterizeAudioBase64({
        mimeType: mimeType || 'audio/webm',
        dataBase64,
        title,
        saveToVault,
      });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/media/youtube', async (req, res) => {
    try {
      const { url, createCards } = req.body as { url: string; createCards?: boolean };
      const out = await extractYoutubeTranscriptAndCards(url || '', Boolean(createCards));
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/translate', async (req, res) => {
    try {
      const { text, targetLang } = req.body as { text: string; targetLang?: string };
      res.json(await translateTextForInterpreter(text || '', targetLang || 'angol'));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/flashcards', (req, res) => {
    try {
      const { front, back, tags } = req.body as { front: string; back: string; tags?: string[] };
      const card = addFlashcard({ front, back, tags });
      broadcastEvent('state:updated');
      res.json({ card });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/flashcards/:id/review', (req, res) => {
    const { quality } = req.body as { quality: 0 | 1 | 2 | 3 | 4 | 5 };
    const card = reviewFlashcardSM2(req.params.id, quality ?? 4);
    if (!card) return res.status(404).json({ error: 'Tanulókártya nem található.' });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.delete('/flashcards/:id', (req, res) => {
    updateState((s) => {
      s.flashcards = s.flashcards.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/flashcards/export', (_req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-flashcards.csv"');
    res.send(exportFlashcardsCsv());
  });

  router.post('/reports/generate', async (req, res) => {
    try {
      const { kind, title, context } = req.body as {
        kind: 'worklog' | 'audit' | 'invoice' | 'meeting';
        title: string;
        context?: string;
      };
      if (!title?.trim()) return res.status(400).json({ error: 'Dokumentum címe kötelező.' });
      res.json(
        await generateStructuredReport({ kind: kind || 'worklog', title: title.trim(), context })
      );
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/journal', (req, res) => {
    const body = req.body as {
      date?: string;
      mood?: number;
      energy?: number;
      topGoals?: string[];
      completedNotes?: string;
      gratitudeOrNotes?: string;
    };
    const entry = saveDailyJournalEntry({
      date: body.date,
      mood: Number(body.mood ?? 4),
      energy: Number(body.energy ?? 4),
      topGoals: Array.isArray(body.topGoals) ? body.topGoals : [],
      completedNotes: body.completedNotes || '',
      gratitudeOrNotes: body.gratitudeOrNotes || '',
    });
    broadcastEvent('state:updated');
    res.json({ entry });
  });

  router.post('/lists/items', (req, res) => {
    try {
      const { listIdOrName, text, addedBy } = req.body as {
        listIdOrName?: string;
        text: string;
        addedBy?: string;
      };
      const list = addSharedListItem(
        listIdOrName || 'Bevásárlólista',
        text || '',
        addedBy || 'Web'
      );
      broadcastEvent('state:updated');
      res.json({ list });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/lists/:listId/items/:itemId/toggle', (req, res) => {
    const list = toggleSharedListItem(req.params.listId, req.params.itemId);
    if (!list) return res.status(404).json({ error: 'Lista tétel nem található.' });
    broadcastEvent('state:updated');
    res.json({ list });
  });

  router.delete('/lists/:listId/items/:itemId', (req, res) => {
    removeSharedListItem(req.params.listId, req.params.itemId);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/lists/default', (_req, res) => {
    res.json({ list: getOrCreateDefaultSharedList() });
  });

  router.post('/subscriptions', (req, res) => {
    try {
      const item = addSubscription(req.body || {});
      broadcastEvent('state:updated');
      res.json({ subscription: item });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/subscriptions/:id', (req, res) => {
    updateState((s) => {
      s.subscriptions = s.subscriptions.filter((x) => x.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/subscriptions/summary', (_req, res) => {
    res.json(getSubscriptionSummary());
  });

  router.post('/security/password-check', async (req, res) => {
    try {
      const { password } = req.body as { password: string };
      res.json(await checkPasswordStrengthAndBreach(password || ''));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/arena/run', async (req, res) => {
    try {
      const { prompt, targets } = req.body as {
        prompt: string;
        targets: Array<{ providerId: ProviderId; modelId?: string }>;
      };
      const results = await runPromptArena(prompt || '', targets || []);
      broadcastEvent('state:updated');
      res.json({ results });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/tools/dynamic', (req, res) => {
    try {
      const { name, description, kind, targetOrCode } = req.body as {
        name: string;
        description?: string;
        kind: 'http_get' | 'http_post' | 'sandbox_js';
        targetOrCode: string;
      };
      const tool = registerDynamicTool({
        name: name || '',
        description: description || '',
        kind: kind || 'http_get',
        targetOrCode: targetOrCode || '',
      });
      broadcastEvent('state:updated');
      res.json({ tool });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/tools/dynamic/:id', (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    updateState((s) => {
      const t = s.dynamicTools.find((x) => x.id === req.params.id);
      if (t && typeof enabled === 'boolean') t.enabled = enabled;
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.delete('/tools/dynamic/:id', (req, res) => {
    updateState((s) => {
      s.dynamicTools = s.dynamicTools.filter((x) => x.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/missions', async (req, res) => {
    try {
      const { goal, agentId } = req.body as { goal: string; agentId?: string | null };
      const mission = await runAutonomousMission(goal || '', agentId, broadcastEvent);
      broadcastEvent('state:updated');
      res.json({ mission });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/weather', async (req, res) => {
    const loc = req.query.location ? String(req.query.location) : undefined;
    res.json(await fetchOpenMeteoWeather(loc));
  });

  router.post('/skills/import-github', async (req, res) => {
    try {
      const { url } = req.body as { url: string };
      const out = await scanAndImportGithubSkill(url || '');
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/openapi.json', (_req, res) => {
    res.json(buildExtendedOpenApiSpec());
  });

  // ===== Total Autonomy, Lockdown, Security Restore, Watchdog & Decision Log =====
  router.get('/total-autonomy/status', (_req, res) => {
    const s = getState();
    res.json({
      ...getTotalAutonomySummary(),
      worldModelNodes: (s.worldModelNodes || []).slice(0, 100),
      worldModelEdges: (s.worldModelEdges || []).slice(0, 150),
      weeklyEvaluations: (s.weeklyEvaluations || []).slice(0, 10),
      goalCycles: (s.goalCycles || []).slice(0, 20),
    });
  });

  router.post('/total-autonomy/toggle', async (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
        return res.status(403).json({
          error: 'Ágens vagy Bearer token nem kapcsolhatja a Totális autonómia módot.',
          code: 'AGENT_PRIVILEGE_BOUNDARY',
        });
      }
      if (hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
        return res.status(401).json({
          error:
            'A Totális autonómia kapcsolásához érvényes emberi Web UI munkamenet-süti szükséges.',
          code: 'HUMAN_SESSION_REQUIRED',
        });
      }
      const { enabled, password } = req.body as { enabled?: boolean; password?: string };
      if (typeof enabled !== 'boolean') {
        return res.status(400).json({ error: 'Az "enabled" boolean mező kötelező.' });
      }
      const result = await toggleTotalAutonomyMode({
        enabled,
        password,
        clientIp: extractClientIp(req),
      });
      if (result.retryAfterSeconds) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      if (!result.ok) {
        return res.status(result.statusCode).json({
          error: result.error,
          code: result.code,
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      broadcastEvent('state:updated');
      return res.json({ ok: true, settings: result.settings, summary: getTotalAutonomySummary() });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/total-autonomy/lockdown', async (req, res) => {
    try {
      const { reason } = (req.body || {}) as { reason?: string };
      const result = await activateEmergencyLockdown(
        'web',
        reason?.trim() || 'Web UI vészleállítás'
      );
      broadcastEvent('state:updated');
      res.json({ ok: true, ...result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/total-autonomy/unlock', async (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          error:
            'Ágens nem oldhatja fel a vészleállítást — kizárólag a tulajdonos hitelesített jelszavával lehetséges.',
          code: 'INVIOLABLE_GUARANTEE',
        });
      }
      const { password } = (req.body || {}) as { password?: string };
      const result = await unlockEmergencyLockdown({
        password,
        actorIp: extractClientIp(req),
        actorLabel: 'web-owner',
      });
      if (result.retryAfterSeconds) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      if (!result.ok) {
        return res.status(result.statusCode).json({
          error: result.error,
          code: result.code,
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      broadcastEvent('state:updated');
      res.json({ ok: true, settings: getState().settings });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/total-autonomy/restore', (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res
          .status(403)
          .json({ error: 'Ágens nem hívhatja közvetlenül a kézi biztonsági visszaállítást.' });
      }
      const { stepsBack } = (req.body || {}) as { stepsBack?: number };
      const result = restoreSecuritySnapshot(Math.max(1, Number(stepsBack || 1) || 1), 'web-owner');
      broadcastEvent('state:updated');
      res.status(result.ok ? 200 : 404).json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/total-autonomy/watchdog/run', async (_req, res) => {
    try {
      const snaps = getState().securitySnapshots || [];
      const latestId = snaps[0]?.id || 'manual-probe';
      const wd = await runSecurityWatchdog({
        snapshotId: latestId,
        changeLabel: 'Kézi ellenőrzés',
      });
      broadcastEvent('state:updated');
      res.json(wd);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/total-autonomy/circuit-breaker/reset', (req, res) => {
    try {
      const { taskKey } = (req.body || {}) as { taskKey?: string };
      if (!taskKey?.trim()) return res.status(400).json({ error: 'taskKey kötelező.' });
      resetTaskCircuit(taskKey.trim());
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/total-autonomy/decisions', (req, res) => {
    const q = String(req.query.q || '')
      .trim()
      .toLowerCase();
    const category = String(req.query.category || '').trim();
    const highImpactOnly = req.query.highImpact === '1' || req.query.highImpact === 'true';
    const items = (getState().autonomyDecisions || []).filter((d) => {
      if (category && d.category !== category) return false;
      if (highImpactOnly && !d.highImpact) return false;
      if (q) {
        const hay = `${d.decision} ${d.rationale} ${d.agentId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    res.json({ decisions: items.slice(0, 150) });
  });

  router.post('/total-autonomy/world-model/refresh', (_req, res) => {
    const wm = buildOrRefreshWorldModel();
    broadcastEvent('state:updated');
    res.json(wm);
  });

  router.post('/total-autonomy/benchmark/run', async (req, res) => {
    try {
      const force = req.body?.force !== false;
      const report = await runWeeklySelfEvaluationBenchmark({ force });
      broadcastEvent('state:updated');
      res.json({ report });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/total-autonomy/benchmark/recommendations', (req, res) => {
    const { reportId, recommendationId, decision } = (req.body || {}) as {
      reportId?: string;
      recommendationId?: string;
      decision?: 'accepted' | 'dismissed';
    };
    if (!reportId || !recommendationId || (decision !== 'accepted' && decision !== 'dismissed')) {
      return res
        .status(400)
        .json({ error: 'reportId, recommendationId és érvényes decision kötelező.' });
    }
    const out = resolveWeeklyRoutingRecommendation(reportId, recommendationId, decision);
    if (!out.recommendation) return res.status(404).json({ error: 'Javaslat nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true, ...out });
  });

  // B5: Morning Night-Shift Report & 1-Click Per-Change Rollback
  router.get('/nightshift/morning-report', (req, res) => {
    const runId = typeof req.query.runId === 'string' ? req.query.runId : undefined;
    res.json({ report: buildNightShiftMorningReport(runId) });
  });

  router.post('/nightshift/rollback/:changeId', (req, res) => {
    try {
      const { runId } = (req.body || {}) as { runId?: string };
      const out = rollbackNightShiftChange(runId || '', req.params.changeId);
      if (!out.ok) return res.status(400).json(out);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // B7: External Encrypted Backups
  router.get('/system/external-backups', (_req, res) => {
    res.json({ backups: getState().externalBackups || [] });
  });

  router.post('/system/external-backup/run', async (req, res) => {
    try {
      const { password, targetType, destination } = (req.body || {}) as {
        password?: string;
        targetType?: 'usb_mount' | 'ssh_rsync' | 's3_compatible';
        destination?: string;
      };
      const record = await runExternalEncryptedBackup({ password, targetType, destination });
      broadcastEvent('state:updated');
      res.status(record.ok ? 200 : 400).json({ ok: record.ok, record });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // B8: Cost & Energy Monitor
  router.get('/analytics/cost-energy', (req, res) => {
    const days = typeof req.query.days === 'string' ? Number(req.query.days) : 30;
    const report = computeCostAndEnergyReport(Number.isFinite(days) && days > 0 ? days : 30);
    res.json({ report });
  });

  router.post('/total-autonomy/goal-cycle', async (req, res) => {
    try {
      const { goal } = (req.body || {}) as { goal?: string };
      if (!goal?.trim()) return res.status(400).json({ error: 'goal kötelező.' });
      const cycle = await runGoalLoopCycle({ goal: goal.trim() });
      broadcastEvent('state:updated');
      res.json({ cycle });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // ===== LAN Discovery & Extensible 12-Adapter Device Control + B10 Smart Home Rooms & Habits =====
  router.get('/network/devices', (_req, res) => {
    const s = getState();
    res.json({
      devices: s.lanDeviceInventory || [],
      pendingPrompts: (s.pendingDevicePrompts || []).filter((p) => p.status === 'pending'),
      actionHistory: (s.deviceActionHistory || []).slice(0, 60),
    });
  });

  router.patch('/network/devices/:id/room', (req, res) => {
    const { room } = (req.body || {}) as { room?: string };
    if (!room?.trim()) return res.status(400).json({ error: 'room megadása kötelező.' });
    const device = assignDeviceToRoom(req.params.id, room.trim());
    if (!device) return res.status(404).json({ error: 'Eszköz nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true, device });
  });

  router.post('/network/devices/suggest-rooms', (_req, res) => {
    const out = suggestRoomsForDevices();
    broadcastEvent('state:updated');
    res.json({ ok: true, ...out });
  });

  router.get('/network/habits', (_req, res) => {
    const s = getState();
    res.json({
      history: (s.deviceHabitEvents || []).slice(0, 80),
      proposals: s.smartHomeHabitProposals || [],
    });
  });

  router.post('/network/habits/detect', (req, res) => {
    const minOccurrences =
      typeof req.body?.minOccurrences === 'number' ? req.body.minOccurrences : 3;
    const proposals = detectHabitPatternsAndProposeAutomations(Math.max(2, minOccurrences));
    broadcastEvent('state:updated');
    res.json({ ok: true, createdCount: proposals.length, proposals });
  });

  router.post('/network/habits/:id/resolve', (req, res) => {
    const { decision } = (req.body || {}) as { decision?: 'accepted' | 'dismissed' };
    if (decision !== 'accepted' && decision !== 'dismissed') {
      return res.status(400).json({ error: 'Érvényes decision szükséges: accepted | dismissed.' });
    }
    const out = resolveHabitProposal(req.params.id, decision);
    if (!out.proposal) return res.status(404).json({ error: 'Szokás-javaslat nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true, ...out });
  });

  router.post('/network/devices/discover', async (req, res) => {
    try {
      const { targets } = (req.body || {}) as { targets?: string[] };
      const out = await discoverLanDevicesSafe({ targets });
      syncLifecycleWithInventory(out.devices || getState().lanDeviceInventory || []);
      buildOrRefreshWorldModel();
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/network/devices/:id/credentials', (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res.status(403).json({ error: 'Ágens nem állíthat be eszköz-hitelesítést.' });
      }
      const creds = (req.body?.credentials || req.body || {}) as Record<string, string>;
      const out = saveDeviceCredentialsSafe(req.params.id, creds);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/network/devices/:id/control', async (req, res) => {
    try {
      const { mode, action, params, dryRun } = (req.body || {}) as {
        mode?: 'status' | 'read' | 'act';
        action?: string;
        params?: Record<string, unknown>;
        dryRun?: boolean;
      };
      const out = await executeDeviceControl({
        deviceId: req.params.id,
        mode: mode || 'status',
        action,
        actionParams: params,
        dryRun,
      });
      broadcastEvent('state:updated');
      res.status(out.ok || out.needsCredentials ? 200 : 400).json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/network/actions/:actionId/undo', async (req, res) => {
    try {
      const out = await undoDeviceAction(req.params.actionId);
      broadcastEvent('state:updated');
      res.status(out.ok ? 200 : 400).json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/network/prompts/:id/dismiss', (req, res) => {
    updateState((s) => {
      const p = (s.pendingDevicePrompts || []).find((x) => x.id === req.params.id);
      if (p) {
        p.status = 'dismissed';
        p.resolvedAt = new Date().toISOString();
      }
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // B11: Mobile Web Push Subscriptions & Test Dispatch
  router.get('/push/vapid-public-key', (_req, res) => {
    const keys = ensureVapidKeys();
    res.json({
      publicKey: keys.publicKey,
      subscriptionsCount: (getState().webPushSubscriptions || []).length,
    });
  });

  router.post('/push/subscribe', (req, res) => {
    try {
      const { endpoint, keys, userAgent } = (req.body || {}) as {
        endpoint?: string;
        keys?: { p256dh: string; auth: string };
        userAgent?: string;
      };
      if (!endpoint || !keys)
        return res.status(400).json({ error: 'Érvénytelen Web Push feliratkozási adat.' });
      const subscription = saveWebPushSubscription({ endpoint, keys, userAgent });
      broadcastEvent('state:updated');
      res.json({ ok: true, subscription });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/push/unsubscribe', (req, res) => {
    const { endpointOrId } = (req.body || {}) as { endpointOrId?: string };
    if (!endpointOrId) return res.status(400).json({ error: 'endpointOrId kötelező.' });
    const removed = removeWebPushSubscription(endpointOrId);
    broadcastEvent('state:updated');
    res.json({ ok: true, removed });
  });

  router.post('/push/test', async (req, res) => {
    try {
      const { title, body } = (req.body || {}) as { title?: string; body?: string };
      const out = await dispatchWebPushNotification(
        {
          title: title?.trim() || 'NovaSwarm Teszt Értesítés',
          body: body?.trim() || 'A Web Push csatorna aktív és működik.',
          tag: 'novaswarm-test',
        },
        { broadcastEvent }
      );
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.use('/platform', createPlatformRouter(broadcastEvent));
  router.use('/batch02', createBatch02Router(broadcastEvent));
  router.use('/batch03', createBatch03Router(broadcastEvent));
  router.use('/batch04', createBatch04Router(broadcastEvent));
  router.use('/batch05', createBatch05Router(broadcastEvent));
  router.use('/batch06', createBatch06Router(broadcastEvent));
  router.use('/batch07', createBatch07Router(broadcastEvent));
  router.use('/batch08', createBatch08Router(broadcastEvent));
  router.use('/batch09', createBatch09Router(broadcastEvent));
  router.use('/batch10', createBatch10Router(broadcastEvent));
  router.use('/v3', createUniversalV3Router(broadcastEvent));
  router.use('/v4', createUniversalV4Router(broadcastEvent));
  router.use('/v5', createUniversalV5Router(broadcastEvent));
  router.use('/v6', createUniversalV6Router(broadcastEvent));
  router.use('/v7', createUniversalV7Router(broadcastEvent));
  router.use('/v8', createUniversalV8Router(broadcastEvent));

  return router;
}
