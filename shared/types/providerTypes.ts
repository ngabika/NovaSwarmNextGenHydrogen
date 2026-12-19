import type { HardwareTierId, MigrationRunRecord } from './hardwareTypes';
import type {
  Agent,
  ExecutionPreset,
  LanguageCode,
  OllamaBenchmarkTelemetry,
  ProviderId,
  ProviderKeyEntry,
  TaskType,
  WorkflowStep,
} from './coreTypes';

import type { FeatureFlagConfig, OperatingModeId } from './taskTypes';
import type {
  NutUpsConfig,
  PiPerformanceProfileMode,
  RoutingPresetMode,
  ScheduledRebootConfig,
} from './memoryTypes';
import type { FamilyMemberRole } from './integrationTypes';

export interface WorkflowDefinition {
  id: string;
  name: string;
  enabled: boolean;
  triggerType: 'manual' | 'cron' | 'webhook' | 'uptime_down' | 'feed_item' | 'ha_state';
  triggerConfig: string;
  conditionExpr?: string;
  actionType: 'agent_prompt' | 'kanban_create' | 'notify';
  actionTarget: string;
  actionPayload: string;
  /** M51: Optional sequential pipeline steps */
  steps?: WorkflowStep[];
  lastRunAt: string | null;
  lastStatus?: string;
  runCount: number;
}

/** Ú19: Custom Incoming Webhooks */
export interface CustomWebhook {
  id: string;
  slug: string;
  name: string;
  enabled: boolean;
  hasSecret: boolean;
  targetAgentId?: string;
  workflowId?: string;
  promptTemplate: string;
  lastTriggeredAt: string | null;
  hitCount: number;
}

/** Ú24: Habits & Focus Sessions */
export interface HabitItem {
  id: string;
  name: string;
  targetPerWeek: number;
  completedDates: string[];
  totalMinutes: number;
  createdAt: string;
}
export interface FocusSession {
  id: string;
  label: string;
  habitId?: string;
  minutes: number;
  startedAt: string;
  completedAt: string;
}

/** Ú25: Local Expense & Receipt Records */
export interface ExpenseRecord {
  id: string;
  date: string;
  merchant: string;
  category: string;
  amount: number;
  currency: string;
  source: 'csv' | 'receipt_ocr' | 'manual';
  notes?: string;
}

/** Ú26: SSL Certificate Watch Targets */
export interface SslWatchTarget {
  id: string;
  host: string;
  port: number;
  issuer?: string;
  expiresAt?: string;
  daysRemaining?: number | null;
  lastCheckedAt?: string;
  lastError?: string;
}

/** M30: Dashboard Widget Layout */
export interface DashboardWidgetConfig {
  id: string;
  title: string;
  visible: boolean;
}
export interface Settings {
  schemaVersion: number;
  onboardingCompleted: boolean;
  language: LanguageCode;
  hostPermissionsGranted: boolean;
  killSwitchActive: boolean;
  userProfile: string;
  primaryProvider: ProviderId;
  secondaryProvider: ProviderId;
  ollamaOnlyMode: boolean;
  ollamaUrl: string;
  ollamaModel: string;
  /** M6: Ollama low-RAM optimizer */
  ollamaNumCtx: number;
  ollamaKeepAlive: string;
  providerKeys: Record<ProviderId, ProviderKeyEntry[]>;
  manualModelPriority: Record<ProviderId, string[]>;
  lastModelDiscoveryAt: string | null;
  dailyCostLimitEnabled: boolean;
  dailyCostLimitUsd: number;
  dailySpendUsd: number;
  dailySpendDate: string;
  /** M9: Monthly projected alert threshold */
  monthlyBudgetAlertUsd: number;
  dreamingIdleMinutes: number;
  /** 0.7.0 core: former built-ins run only as enabled skill/MCP extensions. */
  enabledExtensions: string[];
  /** 0.6.0 OpenClaw/Marveen-style dreaming */
  dreamingEnabled: boolean;
  dreamingScheduleTime: string;
  dreamingTimezone: string;
  dreamingCostLimitUsd: number;
  dreamingTokenLimit: number;
  lastDreamingAt?: string | null;
  dreamingLastCandidateCount?: number;
  dreamingLastPromotedCount?: number;
  thermalThrottleCelsius: number;
  batteryThrottlePercent: number;
  auditLogMaxEntries: number;
  telegramEnabled: boolean;
  telegramChatId: string;
  telegramHasToken: boolean;
  backupSchedule: 'manual' | 'daily' | 'weekly' | 'monthly';
  cloudBackupGoogleDriveConnected: boolean;
  lastBackupAt: string | null;
  lastBackupLocation: 'none' | 'local' | 'local_and_drive';
  /** Ú14: Rsync external/NAS backup target */
  backupRsyncTarget: string;
  ttsEnabled: boolean;
  ttsHostSpeakerEnabled: boolean;
  /** M29: Hands-free continuous voice loop */
  continuousVoiceMode: boolean;
  autoTaskRouting: boolean;
  /** M2 & M4: Configurable tool chain depth & default execution preset */
  maxToolSteps: number;
  defaultPreset: ExecutionPreset;
  /** AI Gateway Cache & Guardrails */
  responseCacheEnabled: boolean;
  responseCacheTtlSec: number;
  guardrailsEnabled: boolean;
  guardrailBlockPii: boolean;
  guardrailBlockSecrets: boolean;
  guardrailBlockPromptInjection: boolean;
  /** Heartbeat & Pairing */
  heartbeatEnabled: boolean;
  heartbeatIntervalMinutes: number;
  channelPairingRequired: boolean;
  lastHeartbeatAt: string | null;
  lastHeartbeatSummary: string | null;
  /** Kanban WIP/Aging & Federation */
  kanbanWipLimit: number;
  kanbanAgingHours: number;
  federationEnabled: boolean;
  instanceName: string;
  /** LAN Operator Auth, Autonomous Kanban Worker, Ollama Embeddings & GitHub Auto-Update */
  webAuthEnabled: boolean;
  webAuthHasPassword: boolean;
  autonomousKanbanWorkerEnabled: boolean;
  embeddingMode: 'local_ngram' | 'ollama';
  ollamaEmbeddingModel: string;
  otaRepoSlug: string;
  autoUpdateEnabled: boolean;
  autoUpdateCheckHours: number;
  /** Ú2: Live Web Search config */
  searchProvider: 'duckduckgo' | 'searxng' | 'brave';
  searxngUrl: string;
  braveHasKey: boolean;
  /** Ú8: CalDAV URL */
  caldavUrl: string;
  /** Ú13: Home Assistant + MQTT */
  homeAssistantUrl: string;
  homeAssistantHasToken: boolean;
  /** LAN router adapter (password only in vault); writes need explicit enable + approval */
  routerAdapterKind: string;
  routerBaseUrl: string;
  routerUsername: string;
  routerHasPassword: boolean;
  /** Router-beállítás módosítás engedélye; alapból ki, csak emberi WebUI munkamenettel kapcsolható. */
  routerWriteEnabled: boolean;
  mqttBrokerHost: string;
  mqttBrokerPort: number;
  /** M41, M60, Ú45, Ú46, Ú59: Ollama auto-unload, Weather, Voice & Mobile */
  ollamaAutoUnloadMinutes: number;
  weatherLocation: string;
  piperTtsBinary: string;
  wakeWordEnabled: boolean;
  wakeWordPhrase: string;
  /** M30: Overview Widgets */
  dashboardWidgets: DashboardWidgetConfig[];
  /** Batch 3: Zero-friction full autonomy + theme + privacy + scheduler controls */
  fullAutonomousMode: boolean;
  themeMode: 'light' | 'dark' | 'high_contrast';
  privacyMaskEnabled: boolean;
  nightShiftEnabled: boolean;
  nightShiftIntervalMinutes: number;
  redTeamEnabled: boolean;
  supervisorStrictness: 'permissive' | 'balanced' | 'paranoid';
  retentionDays: number;
  softDowngradeOnBudget: boolean;
  defaultCurrency: 'HUF' | 'EUR' | 'USD';
  telegramInlineButtons: boolean;
  lastNightShiftAt?: string | null;
  lanSubnetAllowlist?: string[];
  totpEnabled?: boolean;
  /** Batch 4 (M168, M189, M190, M200, Ú225, Ú246): Adaptive Pi & Telegram controls */
  telegramAllowedChatIds?: string[];
  telegramDigestTime?: string;
  telegramSilentNight?: boolean;
  cpuLoadThrottleThreshold?: number;
  digitalDetoxMode?: boolean;
  deadManSwitchDays?: number;
  agentTemperatureBias?: number;
  /** Batch 5: Hardware-Adaptive Optimization Engine, Voice Reply, Proactive Loops & GPIO Thermal Fan */
  hardwareAutoOptimize?: boolean;
  detectedHardwareTier?: HardwareTierId;
  ramWatchdogThresholdPercent?: number;
  sdCardSparingMode?: boolean;
  hybridLocalFirst?: boolean;
  telegramVoiceReplyEnabled?: boolean;
  morningBriefTime?: string;
  eveningBriefTime?: string;
  inboxTriageEnabled?: boolean;
  selfHealingDaemonEnabled?: boolean;
  gpioFanPin?: number;
  gpioFanTempThresholdC?: number;
  lastMigrationRecord?: MigrationRunRecord | null;
  /** Batch 6: Apex Autonomy Rules, Mesh Offload, Docker Watchtower & LAN Sentinel */
  lanSentinelAutoAlert?: boolean;
  dockerAutoHealEnabled?: boolean;
  meshOffloadEnabled?: boolean;
  speedtestIntervalMinutes?: number;
  /** Batch 7 (M261–M360 & Ú261–Ú360): Operating Modes, UI Density, Local LLM Tuning & Telegram Stream */
  operatingMode?: OperatingModeId;
  compactUiMode?: boolean;
  compactLocalPrompt?: boolean;
  timezone?: string;
  telegramStreamEdit?: boolean;
  telegramMessageDebounceMs?: number;
  currencyAlertThresholdHuf?: number;
  /** Batch 8 (Ú361–Ú560): Omni-Agent Persona, Context, Self-Critique & Communication Tone */
  activePersonaId?: string;
  activeUserContextId?: string;
  adaptiveVerbosity?: 'concise' | 'balanced' | 'exhaustive';
  proactiveFollowUpSuggestions?: boolean;
  autoInjectFactVault?: boolean;
  autoExtractActionItems?: boolean;
  agentSelfCritiquePass?: boolean;
  defaultResponseTone?: 'professional' | 'friendly' | 'direct' | 'socratic';
  /** Veszélyes Zóna: host shell exec jóváhagyás nélküli engedélyezése (alapból false, fullAutonomousMode NEM kapcsolja be!) */
  dangerousExecAutoApprove?: boolean;
  /** Teljes autonómia egygombos profil + előző 3 kapcsoló elmentett állapota */
  fullAutonomyProfileEnabled?: boolean;
  fullAutonomyPreviousFlags?: {
    hostPermissionsGranted: boolean;
    fullAutonomousMode: boolean;
    dangerousExecAutoApprove: boolean;
  } | null;
  /** Konfigurálható parancsfuttatási időkorlátok (másodperc) */
  execTimeoutSeconds?: number;
  longExecTimeoutSeconds?: number;
  /** Teljes autonómia alatt napi automatikus Phoenix pillanatkép */
  autoPhoenixSnapshotInFullAutonomy?: boolean;
  lastPhoenixSnapshotAt?: string | null;
  /** Külső audit-lánc horgony: napi fej-hash küldése Telegramra */
  sendAuditAnchorToTelegram?: boolean;
  lastAuditAnchorSentDate?: string | null;
  /** Totális autonómia mód és sérthetetlen védőgaranciák */
  totalAutonomyEnabled?: boolean;
  totalAutonomyActivatedAt?: string | null;
  dailyCloudCostFallbackToOllama?: boolean;
  autoWatchdogRollbackEnabled?: boolean;
  watchdogTimeoutSeconds?: number;
  circuitBreakerMaxFailures?: number;
  circuitBreakerDailyActionCap?: number;
  exceptionTelegramSummaryHour?: number;
  lastExceptionDigestDate?: string | null;
  lockdownActive?: boolean;
  lockdownReason?: string | null;
  lockdownActivatedAt?: string | null;
  /** Smart Multi-Key / Task Routing & Hardware-Aware Ollama extensions */
  modelBlocklist?: string[];
  taskModelRankingOverrides?: Partial<Record<TaskType, string[]>>;
  providerOrder?: ProviderId[];
  ollamaFastModel?: string;
  ollamaCodeModel?: string;
  ollamaVisionModel?: string;
  ollamaBenchmark?: OllamaBenchmarkTelemetry | null;
  ollamaPendingPullModels?: string[];
  ollamaCleanupSuggestions?: string[];
  /** A2–A4 & B5–B11 Smart Feature Toggles & Configuration */
  skillAutoImproveEnabled?: boolean;
  /** 0.7.1: repeated task -> skill, integration request -> MCP, autonomously. */
  autoExtensionCreationEnabled?: boolean;
  weeklyBenchmarkEnabled?: boolean;
  mcpAutoDiscoverEnabled?: boolean;
  mcpCatalogPath?: string;
  mcpCatalogUrl?: string;
  mcpWhitelistedCatalogSources?: string[];
  mcpWhitelistedStdioCommands?: string[];
  mcpWhitelistedHttpHosts?: string[];
  morningNightReportEnabled?: boolean;
  ruleAutomationsEnabled?: boolean;
  externalEncryptedBackupEnabled?: boolean;
  externalBackupType?: 'none' | 'usb_mount' | 'ssh_rsync' | 's3_compatible';
  externalBackupTarget?: string;
  externalBackupS3Bucket?: string;
  externalBackupS3Region?: string;
  externalBackupS3Endpoint?: string;
  hasExternalBackupPassword?: boolean;
  lastExternalBackupAt?: string | null;
  lastExternalBackupStatus?: string;
  costEnergyMonitorEnabled?: boolean;
  hostTdpWatts?: number;
  electricityPricePerKwh?: number;
  electricityCurrency?: string;
  calendarEmailIntegrationEnabled?: boolean;
  emailCalendarWriteEnabled?: boolean;
  smartHomeHabitLearningEnabled?: boolean;
  webPushEnabled?: boolean;
  voiceControlEnabled?: boolean;
  /** Batch 01 (F207, F213–F220, F281–F290): Platform, Reliability & Accessibility */
  featureFlags?: Record<string, FeatureFlagConfig>;
  heavyModuleLimit?: number;
  localErrorReporterEnabled?: boolean;
  scheduledSelfTestHours?: number;
  scopedApiTokensEnabled?: boolean;
  uiFontScale?: 'normal' | 'large' | 'xl';
  highContrastMode?: boolean;
  /** Batch 02 (F081–F090, F071–F080, F011–F020): Defensive Security, Pi Ops & Knowledge */
  secretRotationMaxAgeDays?: number;
  outboundToolAllowlistEnabled?: boolean;
  outboundToolAllowlist?: string[];
  attackSimScheduleHours?: number;
  lastAttackSimAt?: string | null;
  maintenanceWindow?: string;
  autoSecurityUpdatesEnabled?: boolean;
  nutUpsConfig?: NutUpsConfig;
  scheduledRebootConfig?: ScheduledRebootConfig;
  performanceProfileMode?: PiPerformanceProfileMode;
  zramTargetMb?: number;
  memoryStaleAfterDays?: number;
  /** Batch 03 (F021–F030, F001–F010, F051–F060): Model Routing Preset, Budget Guard, Solar/Holidays & Agent Clarifications */
  routingPreset?: RoutingPresetMode;
  promptBudgetGuardUsd?: number;
  defaultSolarLat?: number;
  defaultSolarLon?: number;
  holidayCountry?: 'HU';
  agentAskWhenUncertain?: boolean;
  /** Batch 04 (F031–F050, F091–F100): Smart Home Studio, Privacy Camera Gate & Comms Hub */
  energyKwhPriceHuf?: number;
  cameraCloudUploadAllowed?: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  digestIntervalMinutes?: number;
  multilingualAutoReplyEnabled?: boolean;
  calendarInviteEnabled?: boolean;
  smarthomePresenceHomeDelayMin?: number;
  /** Batch 05 (G: F061–F070, K: F101–F110, L: F111–F120): Focus Guard & Finance Privacy Gate */
  financeCloudAiAllowed?: boolean;
  focusGuardActive?: boolean;
  focusGuardUntil?: string | null;
  focusGuardAllowUrgent?: boolean;
  /** Batch 06 (M: F121–F130, N: F131–F140, O: F141–F150): Health Local-First Privacy Gate */
  healthCloudAiAllowed?: boolean;
  healthDietProfileConfigured?: boolean;
  /** Batch 07 (P: F151–F160, Q: F161–F170, R: F171–F180): Travel, Family Privacy Gate & Business */
  familyCloudAiAllowed?: boolean;
  familyActiveRole?: FamilyMemberRole;
  defaultTravelOriginCity?: string;
  robotsRespectEnabled?: boolean;
  /** Batch 08 (S: F181–F190, T: F191–F200, W: F221–F230): Data, Office Docs & External Integrations */
  dataCloudAiAllowed?: boolean;
  sqlReadOnlyEnforced?: boolean;
  integrationsWriteEnabled?: boolean;
  integrationsDefaultTimeoutMs?: number;
  /** Batch 09 (Y: F241–F250, Z: F255): Privacy local-only gate, inbound PII auto-masking & risk-based full-mode alerts */
  privacyLocalOnlySensitive?: boolean;
  privacyAutoMaskInbound?: boolean;
  riskBasedPostAlertInFullMode?: boolean;
  /** Batch 10 (AA: F261–F270, AB: F271–F280, AD: F291–F300): Voice profile, quiet mode, file sharing & QA */
  voiceProfileSpeed?: number;
  voiceProfilePitch?: number;
  voiceProfileVoiceName?: string;
  voiceNightQuietEnabled?: boolean;
  voiceNightQuietStart?: string;
  voiceNightQuietEnd?: string;
  voiceActionFeedbackEnabled?: boolean;
  voiceSmartHomeWriteEnabled?: boolean;
  downloadManagerAllowExternal?: boolean;
  syncthingUrl?: string;
  qaMockProvidersEnabled?: boolean;
}
export interface SudoCheckStatus {
  checkedAt: string;
  username: string;
  sudoInstalled: boolean;
  hasNopasswd: boolean;
  isRoot: boolean;
  message: string;
  visudoCommand: string;
  sudoersLine: string;
}
export interface PhoenixAutonomyStatus {
  fullAutonomyActive: boolean;
  autoDailyEnabled: boolean;
  lastSnapshotAt: string | null;
  ageHours: number | null;
  staleWarning: boolean;
  warningMessage: string | null;
}

/** Ú31: Deep Research Report */
export interface ResearchReport {
  id: string;
  query: string;
  subQueries: string[];
  summaryMarkdown: string;
  sources: Array<{ title: string; url: string }>;
  createdAt: string;
}

/** Ú32: Saved API Studio Request */
export interface SavedApiRequest {
  id: string;
  name: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headersJson: string;
  body: string;
  lastStatus?: number;
  lastLatencyMs?: number;
  lastResponse?: string;
  updatedAt: string;
}

/** Ú33: Database Explorer Connection */
export interface DatabaseConnection {
  id: string;
  name: string;
  engine: 'sqlite' | 'postgres';
  target: string;
  lastTestedAt?: string;
  status?: string;
}

/** Ú36: Page Watchdog */
export interface WatchedPage {
  id: string;
  name: string;
  url: string;
  lastHash?: string;
  lastExcerpt?: string;
  lastCheckedAt?: string;
  lastChangedAt?: string;
  changeCount: number;
  lastError?: string;
}

/** Ú48: Spaced Repetition Flashcard (SM-2) */
export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  tags: string[];
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
  createdAt: string;
}

/** Ú50 & M47: Second Brain Daily Journal */
export interface DailyJournalEntry {
  id: string;
  date: string;
  mood: number;
  energy: number;
  topGoals: string[];
  completedNotes: string;
  gratitudeOrNotes: string;
  obsidianPath?: string;
  createdAt: string;
}

/** Ú51: Shared Lists synced with Telegram */
export interface SharedListItem {
  id: string;
  text: string;
  done: boolean;
  addedBy: string;
  createdAt: string;
}
export interface SharedList {
  id: string;
  name: string;
  items: SharedListItem[];
}

/** Ú52: Subscriptions & Warranties */
export interface SubscriptionItem {
  id: string;
  name: string;
  category: string;
  amount: number;
  currency: string;
  billingCycle: 'monthly' | 'yearly' | 'once';
  nextDueDate: string;
  reminderDaysBefore: number;
  notes?: string;
}

/** Ú55: Agent Benchmark Run */
export interface AgentBenchmarkRun {
  id: string;
  agentId: string;
  agentName: string;
  score: number;
  passed: number;
  total: number;
  avgLatencyMs: number;
  details: string[];
  createdAt: string;
}

/** B1 & B2: Autonomous Mission & Dynamic Custom Tool */
export interface DynamicToolDef {
  id: string;
  name: string;
  description: string;
  kind: 'http_get' | 'http_post' | 'sandbox_js';
  targetOrCode: string;
  /** M85: Typed JSON argument hints */
  argsSchema?: Record<string, string>;
  enabled: boolean;
  createdAt: string;
}
export interface AutonomousMission {
  id: string;
  goal: string;
  agentId: string;
  status: 'running' | 'completed' | 'failed';
  steps: Array<{ title: string; status: 'pending' | 'done' | 'failed'; detail: string }>;
  finalSummary?: string;
  createdAt: string;
  completedAt?: string;
}
export interface BackupPoint {
  id: string;
  createdAt: string;
  fileName: string;
  sizeBytes: number;
  destination: 'local' | 'local_and_drive';
}
export interface OtaVersionStatus {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  checkedAt: string | null;
  etag: string | null;
  releaseUrl: string | null;
  source: string;
  hasGitRepo?: boolean;
  localCommit?: string | null;
  remoteCommit?: string | null;
  commitsBehind?: number;
  autoUpdatedAt?: string | null;
  signatureVerificationActive?: boolean;
  signatureWarning?: string | null;
  error?: string;
}
