export type LanguageCode =
  | 'hu'
  | 'en'
  | 'de'
  | 'es'
  | 'fr'
  | 'it'
  | 'pt'
  | 'ru'
  | 'zh'
  | 'ja'
  | 'ar';

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'ollama';

export type ExecutionPreset = 'fast' | 'deep' | 'precise';

export type TaskType =
  | 'simple_fast'
  | 'summarization'
  | 'code_simple'
  | 'code_hard'
  | 'complex_planning'
  | 'long_context'
  | 'vision'
  | 'audio'
  | 'tool_heavy'
  | 'embedding'
  | 'quiz_json';

export interface ModelCapabilityFlags {
  text: boolean;
  vision: boolean;
  audio: boolean;
  tools: boolean;
  reasoning: boolean;
  embedding: boolean;
}

export interface ProviderKeyEntry {
  id: string;
  label: string;
  /** Masked preview returned to UI (e.g. AIza...9f2a) — raw secret kept in server vault */
  maskedKey: string;
  enabled: boolean;
  /** Optional cloud project identifier (e.g. Google Cloud Project ID — Gemini quota is per-project) */
  projectId?: string;
  failureCount: number;
  lastUsedAt?: string;
  lastError?: string;
  disabledReason?: string;
  cooldownUntil?: string;
  dailyExhaustedUntil?: string;
  rpmLimit?: number;
  tpmLimit?: number;
  requestsLastMinute?: number;
  tokensLastMinute?: number;
  activeConcurrency?: number;
  createdAt?: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: ProviderId;
  contextWindow: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
  isFree: boolean;
  tier: 'free' | 'budget' | 'standard' | 'flagship' | 'local';
  source: 'api' | 'catalog';
  capabilities?: ModelCapabilityFlags;
  qualityScore?: number;
  speedScore?: number;
}

export type KeyModelStatus =
  | 'available'
  | 'rpm_cooldown'
  | 'daily_exhausted'
  | 'disabled_invalid'
  | 'error';

export interface KeyModelMatrixEntry {
  keyId: string;
  keyLabel: string;
  maskedKey: string;
  provider: ProviderId;
  projectId?: string;
  modelId: string;
  contextWindow: number;
  capabilities: ModelCapabilityFlags;
  inputCostPer1M: number;
  outputCostPer1M: number;
  isFree: boolean;
  status: KeyModelStatus;
  cooldownUntil?: string;
  resetAt?: string;
  reason?: string;
  requestsLastMinute: number;
  tokensLastMinute: number;
  rpmLimit: number;
  tpmLimit: number;
  successCount: number;
  failureCount: number;
  verificationPassCount: number;
  verificationFailCount: number;
  avgLatencyMs: number;
  discoveredAt: string;
  lastUsedAt?: string;
}

export interface RoutedCallLogEntry {
  id: string;
  timestamp: string;
  taskType: TaskType;
  provider: ProviderId;
  modelId: string;
  keyId: string;
  keyLabel: string;
  maskedKey: string;
  projectId?: string;
  switchReason?: string;
  degradedMode: boolean;
  strictVerificationRequired: boolean;
  queued?: boolean;
  cached?: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  ok: boolean;
  error?: string;
  agentId?: string;
}

export interface QueuedRequestSummary {
  id: string;
  taskType: TaskType;
  promptPreview: string;
  agentId?: string;
  createdAt: string;
  readyAt?: string;
  attempts: number;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  lastReason: string;
}

export interface OllamaBenchmarkTelemetry {
  model: string;
  tokensPerSec: number;
  latencyMs: number;
  evaluatedAt: string;
  hardwareTier?: HardwareTierId;
}

export interface QuotaStatus {
  provider: ProviderId;
  remainingRequests: number | null;
  limitRequests: number | null;
  remainingTokens: number | null;
  resetAt: string | null;
  isEstimated: boolean;
  lastCheckedAt: string | null;
  sourceNote: string;
}

export type VoiceReplyMode = 'off' | 'on_voice' | 'always';

export interface Agent {
  id: string;
  name: string;
  avatar: string;
  role: string;
  parentAgentId: string | null;
  systemPrompt: string;
  modelId: string;
  providerId: ProviderId;
  webSearchEnabled: boolean;
  hostExecutionEnabled: boolean;
  active: boolean;
  isSupervisor?: boolean;
  /** Per-agent dedicated Telegram bot */
  telegramBotEnabled?: boolean;
  telegramHasToken?: boolean;
  telegramBotUsername?: string;
  /** Per-agent daily USD spend tracking & optional budget limit */
  dailyBudgetUsd?: number;
  dailySpendUsd?: number;
  voiceReplyMode?: VoiceReplyMode;
  lastHeartbeatAt?: string;
  /** M19: Per-agent MCP permission matrix (empty/undefined = allowed to all) */
  allowedMcpIds?: string[];
  /** M23: Per-agent rate limit & quiet/active schedule */
  activeHoursStart?: number;
  activeHoursEnd?: number;
  maxRunsPerHour?: number;
  runTimestamps?: string[];
  /** M40: Per-agent fallback model chain */
  modelChain?: Array<{ providerId: ProviderId; modelId: string }>;
  /** Ú55: Agent capability benchmark */
  benchmarkScore?: number;
  lastBenchmarkedAt?: string;
  /** Batch 09 (F231, F234, F236): Role template, tone profile & fine-grained responsibility matrix */
  roleTemplateKey?: string;
  toneProfileId?: string;
  responsibilityMatrix?: AgentResponsibilityPermissions;
  createdAt: string;
  updatedAt: string;
}

export type KanbanStatus = 'todo' | 'in_progress' | 'done';
export type KanbanPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface KanbanSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface KanbanCard {
  id: string;
  title: string;
  description: string;
  status: KanbanStatus;
  assignedAgentId: string | null;
  priority?: KanbanPriority;
  subtasks?: KanbanSubtask[];
  archived?: boolean;
  project?: string;
  /** M16: Card dependencies that must be 'done' before autonomous worker runs this card */
  blockedBy?: string[];
  /** M17 & M31: Isolated git branch and optional git worktree path bound to this Kanban task */
  gitBranch?: string;
  worktreePath?: string;
  /** M58: Sprint / timebox estimation vs actual tracking */
  sprintName?: string;
  estimatedMinutes?: number;
  actualMinutes?: number;
  /** Batch 07 (F180): Optional swimlane classification */
  swimlane?: 'general' | 'business' | 'family' | 'system';
  createdAt: string;
  updatedAt: string;
}

export type IdeaStatus = 'new' | 'reviewed' | 'kanban' | 'rejected' | 'inbox' | 'promoted' | 'archived';

export interface IdeaComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface IdeaItem {
  id: string;
  title: string;
  description: string;
  status: IdeaStatus;
  impact: number;
  effort: number;
  score: number;
  comments: IdeaComment[];
  tags?: string[];
  linkedCardId?: string;
  createdAt: string;
  updatedAt: string;
}

export type AuditLogType =
  | 'thought'
  | 'action'
  | 'chat'
  | 'terminal'
  | 'system'
  | 'telegram'
  | 'kanban'
  | 'memory'
  | 'supervisor'
  | 'gateway'
  | 'channel'
  | 'federation'
  | 'uptime'
  | 'workflow'
  | 'security'
  | 'skill'
  | 'nightshift';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  type: AuditLogType;
  sourceAgentId: string;
  sourceAgentName: string;
  message: string;
  verifiedExecution?: boolean;
  metadata?: Record<string, unknown>;
  /** M117: SHA-256 cryptographic hash-chain */
  prevHash?: string;
  hash?: string;
  passwordlessMode?: boolean;
}

export type McpAuthType = 'none' | 'basic' | 'apikey' | 'oauth2';
export type McpTransport = 'http' | 'stdio';
export type McpConnectionStatus = 'untested' | 'connected' | 'disconnected' | 'error' | 'not_configured';

export interface McpUsageMetrics {
  totalCalls: number;
  successCalls: number;
  avgLatencyMs: number;
  lastCalledAt: string | null;
}

export interface McpServer {
  id: string;
  name: string;
  description: string;
  endpointUrl: string;
  transport?: McpTransport;
  command?: string;
  args?: string[];
  authType: McpAuthType;
  /** Non-secret display summary; secrets are AES-encrypted on server */
  hasCredentials: boolean;
  oauthConfigured: boolean;
  isGoogleWorkspace?: boolean;
  googleServices?: ('gmail' | 'calendar' | 'drive' | 'photos')[];
  status: McpConnectionStatus;
  enabled?: boolean;
  capabilities?: string[];
  metrics?: McpUsageMetrics;
  roiVerdict?: 'worth_it' | 'low_value' | 'untested';
  roiNote?: string;
  autoDiscovered?: boolean;
  sourceType?: 'manual' | 'local_catalog' | 'whitelisted_url' | 'external_url';
  sourceOrigin?: string;
  requestedPermissions?: string[];
  riskLevel?: 'low' | 'medium' | 'high';
  estimatedCostNote?: string;
  trustedSource?: boolean;
  approvedCommandHash?: string;
  decisionReason?: string;
  lastCheckedAt: string | null;
  lastCheckMessage: string;
}

export interface McpPendingInstall {
  id: string;
  approvalId?: string;
  name: string;
  description: string;
  endpointUrl: string;
  transport: McpTransport;
  command?: string;
  args?: string[];
  authType: McpAuthType;
  sourceOrigin: string;
  requestedPermissions: string[];
  riskLevel: 'low' | 'medium' | 'high';
  estimatedCostNote?: string;
  capabilities?: string[];
  worthIt: boolean;
  rationale: string;
  status: 'pending' | 'approved' | 'rejected';
  commandHash?: string;
  decisionReason?: string;
  createdAt: string;
  resolvedAt?: string;
}

export type SkillStatus = 'pending_sandbox' | 'verified' | 'rejected';

export interface Skill {
  id: string;
  name: string;
  description: string;
  filePath: string;
  code: string;
  testCode?: string;
  testPassed?: boolean;
  testReport?: string;
  createdByAgentId: string;
  status: SkillStatus;
  sandboxReport: string;
  /** Skill Factory: learned failure recovery pitfalls */
  pitfalls?: string[];
  usageCount?: number;
  lastUsedAt?: string;
  createdAt: string;
  /** A2 Self-Improving Skill Store extensions */
  whenToUse?: string;
  steps?: string[];
  inputSchema?: Record<string, string>;
  exampleInput?: string;
  exampleOutput?: string;
  version?: number;
  successCount?: number;
  failureCount?: number;
  deprecated?: boolean;
  deprecatedReason?: string;
  tags?: string[];
  sourceTaskHash?: string;
  updatedAt?: string;
}

export type MemoryTier = 'hot' | 'warm' | 'cold' | 'shared';

export interface MemoryRelation {
  target: string;
  relation: string;
}

export interface MemoryEntry {
  id: string;
  createdAt: string;
  content: string;
  entity: string;
  tags: string[];
  links: string[];
  importanceScore: number;
  embedding: number[];
  semanticEmbedding?: number[];
  obsidianPath?: string;
  /** Memory Tiering & Salience Decay */
  tier?: MemoryTier;
  salience?: number;
  lastAccessedAt?: string;
  agentId?: string;
  /** M11: Contradiction resolution */
  supersededBy?: string;
  supersedesId?: string;
  /** M12: Auto-extracted entity relations */
  relations?: MemoryRelation[];
}

export interface ShortTermSignal {
  id: string;
  createdAt: string;
  content: string;
  source: string;
  queryCount: number;
  tags: string[];
}

export interface DreamSkillDraft {
  id: string;
  name: string;
  description: string;
  suggestedCode: string;
  testCode?: string;
  testPassed?: boolean;
  testReport?: string;
  theme: string;
  createdAt: string;
  promotedSkillId?: string;
}

export interface DreamJournalEntry {
  id: string;
  timestamp: string;
  phaseSummary: {
    lightCandidates: number;
    deepPromoted: number;
    remThemes: string[];
    contradictionsResolved?: number;
    skillDraftsCreated?: number;
  };
  narrative: string;
  /** M46: Plain-language morning summary */
  morningDigest?: string;
  costUsd: number;
  usedLocalOllama: boolean;
}

export interface ReflexionSuggestion {
  id: string;
  agentId: string;
  agentName: string;
  reason: string;
  currentPromptSnippet: string;
  proposedPrompt: string;
  createdAt: string;
  applied?: boolean;
}

export type SessionIsolationMode = 'main_host' | 'sandboxed';

export interface ChatThread {
  id: string;
  title: string;
  folder: string;
  /** Session isolation: main_host has host permissions, secondary/external are sandboxed */
  isolationMode?: SessionIsolationMode;
  channelSource?: 'web' | 'telegram' | 'discord' | 'slack' | 'matrix' | 'webhook' | 'federation';
  compactedCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ToolExecutionStep {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  sandboxed: boolean;
  outputPreview: string;
}

export interface MessageAttachment {
  kind: 'image' | 'audio' | 'document';
  mimeType: string;
  dataBase64: string;
  name?: string;
}

export interface UnifiedMessage {
  id: string;
  threadId: string;
  senderType: 'user' | 'agent' | 'system';
  senderId: string;
  senderName: string;
  targetAgentId?: string | null;
  channel: 'web' | 'telegram' | 'swarm_internal' | 'discord' | 'slack' | 'matrix' | 'webhook' | 'federation';
  content: string;
  attachments?: MessageAttachment[];
  modelUsed?: string;
  providerUsed?: ProviderId;
  /** M34: Per-bubble token & latency readout */
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
  costUsd?: number;
  toolTrace?: ToolExecutionStep[];
  artifactIds?: string[];
  /** M36: Council consensus voting matrix */
  councilVotes?: Array<{
    agentId: string;
    agentName: string;
    verdict: 'approve' | 'caution' | 'reject';
    confidence: number;
    rationale: string;
  }>;
  /** M32: Message fork ancestry */
  forkedFromMessageId?: string;
  timestamp: string;
}

export interface CronTask {
  id: string;
  name: string;
  cronExpression: string;
  prompt: string;
  targetAgentId: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastResult: string | null;
}

export type DestructiveActionType =
  | 'os_upgrade'
  | 'package_remove'
  | 'partition_disk'
  | 'firewall_modify'
  | 'full_restore'
  | 'sensitive_selfmod'
  | 'docker_control'
  | 'systemd_control'
  | 'email_send'
  | 'router_block'
  | 'destructive_shell';

export interface ApprovalRequest {
  id: string;
  type: DestructiveActionType;
  title: string;
  commandOrTarget: string;
  requestedBy: string;
  impactSummary?: string;
  expiresAt?: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  createdAt: string;
  resolvedAt?: string;
  resolvedVia?: 'web' | 'telegram';
}

export interface HardwareMetrics {
  cpuCores: number;
  cpuModel: string;
  cpuLoadPercent: number;
  ramTotalMb: number;
  ramUsedMb: number;
  ramPercent: number;
  diskTotalGb: number;
  diskUsedGb: number;
  diskPercent: number;
  temperatureCelsius: number | null;
  batteryPercent: number | null;
  isCharging: boolean | null;
  throttledReason: string | null;
  timestamp: string;
}

export interface SupervisorStatus {
  lastAuditAt: string | null;
  status: 'nominal' | 'warning' | 'alert';
  lastSummary: string;
  discrepanciesFound: number;
  sandboxTestsPassed: number;
  lastDestructiveProofAt: string | null;
}

/** Gateway Virtual Keys */
export interface VirtualKey {
  id: string;
  name: string;
  maskedKey: string;
  keyHash: string;
  maxBudgetUsd: number;
  spendUsd: number;
  rpmLimit: number;
  allowedModels: string[];
  enabled: boolean;
  totalRequests: number;
  totalTokens: number;
  /** M42: Optional expiry & LAN IP CIDR allowlist */
  expiresAt?: string;
  allowedIps?: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

export interface ProviderHealthMetric {
  provider: ProviderId;
  totalCalls: number;
  failedCalls: number;
  avgLatencyMs: number;
  lastLatencyMs: number | null;
  lastErrorAt?: string;
  /** M77 & M80: Circuit breaker + TTFT & tok/sec */
  avgTtftMs?: number;
  avgTokensPerSec?: number;
  circuitState?: 'closed' | 'open' | 'half_open';
}

export interface GatewayAnalytics {
  totalProxyRequests: number;
  cacheHits: number;
  cacheMisses: number;
  savedUsd: number;
  guardrailsBlocked: number;
  spendByProvider: Record<ProviderId, number>;
  spendByModel: Record<string, number>;
  /** M39: Per-provider live latency & error leaderboard */
  providerHealth?: Record<ProviderId, ProviderHealthMetric>;
}

/** Multi-Channel Connectors & Pairing */
export type ChannelConnectorType = 'discord' | 'slack' | 'webhook' | 'matrix';

export interface ChannelConnector {
  id: string;
  type: ChannelConnectorType;
  name: string;
  enabled: boolean;
  hasSecret: boolean;
  webhookUrl: string;
  defaultAgentId: string | null;
  /** M18: Bidirectional polling via bot token + channel ID */
  pollingEnabled?: boolean;
  botTokenConfigured?: boolean;
  channelId?: string;
  lastMessageId?: string;
  lastEventAt: string | null;
  lastError?: string;
}

export interface PairingRequest {
  id: string;
  channel: 'telegram' | 'discord' | 'slack' | 'webhook' | 'matrix';
  senderId: string;
  senderLabel: string;
  code: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
}

/** P2P Federation Peer */
export interface FederationPeer {
  id: string;
  name: string;
  baseUrl: string;
  enabled: boolean;
  hasToken: boolean;
  status: 'untested' | 'online' | 'offline';
  remoteAgents: Array<{ id: string; name: string; role: string }>;
  lastSyncAt: string | null;
  lastError?: string;
}

/** Two-Strikes Uptime Monitor Target */
export interface UptimeTarget {
  id: string;
  name: string;
  url: string;
  expectedText?: string;
  intervalMinutes: number;
  enabled: boolean;
  status: 'unknown' | 'up' | 'degraded' | 'down';
  consecutiveFailures: number;
  lastStatusCode: number | null;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  totalChecks: number;
  upChecks: number;
  lastError?: string;
}

/** M10: Prompt Templates */
export interface PromptTemplate {
  id: string;
  title: string;
  command: string;
  body: string;
  category: string;
  createdAt: string;
}

/** Ú4, Ú18, Ú20: Media & Interactive Artifacts */
export interface MediaArtifact {
  id: string;
  kind: 'image' | 'audio' | 'chart_svg' | 'html_app';
  title: string;
  mimeType?: string;
  urlOrContent: string;
  agentId?: string;
  createdAt: string;
}

/** Ú6: RSS / Atom / GitHub Release Feeds */
export interface RssFeed {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  lastCheckedAt: string | null;
  lastError?: string;
}

export interface RssFeedItem {
  id: string;
  feedId: string;
  feedName: string;
  title: string;
  link: string;
  publishedAt: string;
  summary: string;
}

/** Ú7: IMAP/SMTP Email Monitor */
export interface EmailSummaryItem {
  uid: number;
  from: string;
  subject: string;
  date: string;
  snippet: string;
}

export interface EmailConfig {
  enabled: boolean;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  username: string;
  tls: boolean;
  hasPassword: boolean;
  lastCheckedAt: string | null;
  lastError?: string;
  recentEmails: EmailSummaryItem[];
}

/** Ú8: Calendar & Reminders */
export interface CalendarEvent {
  id: string;
  title: string;
  startAt: string;
  endAt?: string;
  location?: string;
  notes?: string;
  reminderMinutes: number;
  triggered?: boolean;
  createdAt: string;
}

/** Ú13: Smart Home (Home Assistant + MQTT) */
export interface SmartHomeDevice {
  id: string;
  name: string;
  kind: 'home_assistant' | 'mqtt';
  entityOrTopic: string;
  lastState?: string;
  lastUpdatedAt?: string;
}

/** Ú15: SSH Fleet Profiles */
export interface SshHostProfile {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  keyPath?: string;
  lastCheckedAt?: string;
  lastStatus?: 'unknown' | 'online' | 'error';
  lastOutput?: string;
}

/** Ú16: Watched GitHub Repositories */
export interface WatchedRepo {
  id: string;
  slug: string;
  branch: string;
  lastCommitSha?: string;
  lastCommitMsg?: string;
  openIssuesCount?: number;
  lastCheckedAt?: string;
  lastError?: string;
}

/** Ú17 & M51: Visual Workflow Automation & Multi-Step Pipelines */
export interface WorkflowStep {
  type: 'agent_prompt' | 'web_search' | 'kanban_create' | 'notify' | 'http_call';
  target: string;
  payload: string;
}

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

export interface NovaSwarmState {
  settings: Settings;
  agents: Agent[];
  kanban: KanbanCard[];
  ideas: IdeaItem[];
  auditLogs: AuditLogEntry[];
  mcpServers: McpServer[];
  skills: Skill[];
  memories: MemoryEntry[];
  shortTermSignals: ShortTermSignal[];
  dreamJournal: DreamJournalEntry[];
  dreamSkillDrafts: DreamSkillDraft[];
  reflexionSuggestions: ReflexionSuggestion[];
  threads: ChatThread[];
  messages: UnifiedMessage[];
  cronTasks: CronTask[];
  approvals: ApprovalRequest[];
  supervisor: SupervisorStatus;
  discoveredModels: ModelInfo[];
  keyModelMatrix?: KeyModelMatrixEntry[];
  routedCallLogs?: RoutedCallLogEntry[];
  queuedLlmRequests?: QueuedRequestSummary[];
  quotas: Record<ProviderId, QuotaStatus>;
  backups: BackupPoint[];
  virtualKeys: VirtualKey[];
  gatewayAnalytics: GatewayAnalytics;
  channelConnectors: ChannelConnector[];
  pairingRequests: PairingRequest[];
  federationPeers: FederationPeer[];
  uptimeTargets: UptimeTarget[];
  promptTemplates: PromptTemplate[];
  artifacts: MediaArtifact[];
  rssFeeds: RssFeed[];
  rssFeedItems: RssFeedItem[];
  emailConfig: EmailConfig;
  calendarEvents: CalendarEvent[];
  smartHomeDevices: SmartHomeDevice[];
  sshProfiles: SshHostProfile[];
  watchedRepos: WatchedRepo[];
  workflows: WorkflowDefinition[];
  customWebhooks: CustomWebhook[];
  habits: HabitItem[];
  focusSessions: FocusSession[];
  expenses: ExpenseRecord[];
  sslTargets: SslWatchTarget[];
  /** Ú31–Ú55 & B1–B2 collections */
  researchReports: ResearchReport[];
  savedApiRequests: SavedApiRequest[];
  databaseConnections: DatabaseConnection[];
  watchedPages: WatchedPage[];
  flashcards: FlashcardItem[];
  dailyJournals: DailyJournalEntry[];
  sharedLists: SharedList[];
  subscriptions: SubscriptionItem[];
  agentBenchmarks: AgentBenchmarkRun[];
  dynamicTools: DynamicToolDef[];
  missions: AutonomousMission[];
  /** Batch 3 (Ú61–Ú160) domain collections */
  crmContacts: CrmContact[];
  packages: PackageOrder[];
  vehicleMaintenance: VehicleMaintenanceItem[];
  homeInventory: HomeInventoryItem[];
  sharedLinks: SharedPortalLink[];
  bookmarks: BookmarkEntry[];
  mealPlan: MealPlanEntry[];
  wolDevices: WolDevice[];
  clusterNodes: ClusterNode[];
  notaryRecords: NotaryRecord[];
  nightShiftRuns: NightShiftRun[];
  timeCapsules: TimeCapsuleDigest[];
  budgetEnvelopes: BudgetEnvelope[];
  clipboardHistory: ClipboardHistoryItem[];
  /** Batch 4 (M161–M260 & Ú161–Ú260) domain collections */
  priceWatches: PriceWatchItem[];
  documentSafe: DocumentSafeItem[];
  hostedMiniApps: HostedMiniApp[];
  apiMocks: ApiMockEndpoint[];
  ephemeralNotes: EphemeralNote[];
  lifeGoals: LifeGoalOkr[];
  customWidgets: CustomDashboardWidget[];
  debateRuns: SwarmDebateRun[];
  missionCheckpoints: MissionCheckpoint[];
  userXp: UserXpProfile;
  backgroundJobs: BackgroundWorkerJob[];
  telegramOutbox: TelegramOutboxItem[];
  knownLanMacs: KnownLanMac[];
  postMortems: PostMortemReport[];
  /** Batch 5: Hardware profile snapshot, Visual Page Change Watch & Proactive Rule Events */
  hardwareProfile?: HardwareAdaptiveProfile | null;
  visualWatchItems?: VisualWatchItem[];
  proactiveEvents?: ProactiveRuleEvent[];
  /** Batch 6: Apex Event-Action Rules, Smart Reminders, Quick Macros, LAN Speedtests, Mesh Dispatches & Forensics */
  autonomyRules?: AutonomyRule[];
  smartReminders?: SmartReminder[];
  quickMacros?: QuickMacro[];
  networkSpeeds?: NetworkSpeedRecord[];
  meshDispatches?: MeshDispatchRecord[];
  lastForensicReport?: ForensicReportSnapshot | null;
  /** Batch 7: Knowledge, Smart Home Timers, Homelab Replay/Scan/Drop, Personal OS & Shared Scratchpad */
  decisionLogs?: DecisionLogEntry[];
  quoteDeck?: QuoteDeckItem[];
  countdownTimers?: CountdownTimerItem[];
  medicationReminders?: MedicationReminder[];
  lentItems?: LentItemRecord[];
  fuelLogs?: FuelLogRecord[];
  savingsGoals?: SavingsGoalItem[];
  dailyTop3?: DailyTop3State | null;
  tripPlans?: TripPlanItem[];
  mediaBacklog?: MediaBacklogItem[];
  fixedExpenses?: FixedExpenseItem[];
  currencyRates?: CurrencyRatesSnapshot | null;
  lanPortScans?: LanPortScanResult[];
  webhookHistory?: WebhookReplayRecord[];
  dropShareTokens?: DropShareToken[];
  sharedScratchpad?: string;
  /** Batch 8 (Ú361–Ú560): Omni-Agent Persona, Cognitive Studio, Study/Meeting, Dev Copilot & Life-OS */
  agentPersonas?: AgentPersonaProfile[];
  userContextProfiles?: UserContextProfile[];
  writingStyleSamples?: WritingStyleSample[];
  /** Totális autonómia, biztonsági pillanatképek, megszakító, hálózati leltár & világmodell */
  securitySnapshots?: SecuritySnapshot[];
  autonomyDecisions?: AutonomyDecisionRecord[];
  circuitBreakerTasks?: CircuitBreakerTaskRecord[];
  exceptionNotificationsQueue?: ExceptionDigestEntry[];
  lanDeviceInventory?: LanDeviceInventoryItem[];
  pendingDevicePrompts?: PendingDeviceCredentialPrompt[];
  deviceActionHistory?: DeviceAdapterActionRecord[];
  worldModelNodes?: WorldModelNode[];
  worldModelEdges?: WorldModelEdge[];
  weeklyEvaluations?: WeeklySelfEvaluationReport[];
  goalCycles?: AutonomousGoalCycle[];
  factVault?: VerifiedFactItem[];
  goalTrees?: HierarchicalGoalNode[];
  agentHandoffs?: AgentHandoffTask[];
  decisionMatrixRuns?: DecisionMatrixRun[];
  scenarioSimulations?: ScenarioSimulation[];
  redTeamCritiques?: RedTeamCritique[];
  studyPlans?: StudyPlanItem[];
  meetingBriefs?: MeetingBriefRecord[];
  glossaryTerms?: GlossaryTermItem[];
  readingDigests?: ReadingDigestItem[];
  codeSnippets?: CodeSnippetVaultItem[];
  architectureBlueprints?: ArchitectureBlueprint[];
  incidentPlaybooks?: IncidentPlaybook[];
  communicationDrafts?: CommunicationDraft[];
  wellnessLogs?: WellnessCheckinItem[];
  smartChecklists?: SmartChecklistTemplate[];
  timeBlocks?: TimeBlockSlot[];
  auditChainAnchor?: { prevHash: string; prunedCount: number };
  /** A4 & B5–B11 domain collections */
  mcpPendingInstalls?: McpPendingInstall[];
  externalBackups?: ExternalBackupRecord[];
  deviceHabitEvents?: DeviceHabitEvent[];
  smartHomeHabitProposals?: SmartHomeHabitProposal[];
  webPushSubscriptions?: WebPushSubscriptionRecord[];
  /** Batch 01 Platform & Reliability state collections */
  platformPlugins?: PlatformPluginRecord[];
  pluginPendingApprovals?: PlatformPluginRecord[];
  preUpdateCheckpoints?: PreUpdateCheckpoint[];
  anonymizedCrashReports?: AnonymizedCrashReport[];
  scopedApiTokens?: ScopedApiTokenRecord[];
  lastSelfTestReport?: SelfTestRunReport | null;
  agentResourceQuotas?: Record<string, AgentResourceQuota>;
  /** Batch 02 State Collections */
  loginHistory?: LoginHistoryEntry[];
  knownLoginDevices?: KnownLoginDevice[];
  attackSimulations?: AttackSimulationRun[];
  lastBackupRestoreTest?: BackupRestoreTestResult | null;
  piHealthSnapshots?: PiHealthHistoryPoint[];
  savedWebPages?: SavedWebPageRecord[];
  dailyWeeklyNoteSummaries?: DailyWeeklyNoteSummary[];
  /** Batch 03 State Collections */
  modelAbComparisons?: ModelAbComparisonRun[];
  modelQualityRatings?: ModelQualityRating[];
  providerOutages?: ProviderOutageEvent[];
  promptContinuations?: PromptContinuationRecord[];
  agentReflections?: AgentReflectionNote[];
  uncertaintyChecks?: UncertaintyCheckRecord[];
  durationEstimates?: TaskDurationEstimateRecord[];
  eisenhowerItems?: EisenhowerPriorityItem[];
  alternativePlanRuns?: AlternativePlanComparison[];
  clarifyingQuestions?: ClarifyingQuestionRecord[];
  handoffLogEntries?: AgentHandoffLogEntry[];
  visualAutomationRules?: VisualAutomationRule[];
  ruleExecutionTraces?: RuleExecutionTrace[];
  signedWebhooks?: SignedWebhookEndpoint[];
  /** Batch 04 State Collections (E: F041–F050, D: F031–F040, J: F091–F100) */
  smartHomeScenes?: SmartHomeScene[];
  smartPlugReadings?: SmartPlugEnergyReading[];
  presenceRules?: PresenceAutomationRule[];
  climateProfiles?: ClimateScheduleProfile[];
  openingSensorAlerts?: OpeningSensorAlert[];
  irrigationZones?: IrrigationZoneConfig[];
  utilityMeterAnomalies?: UtilityMeterAnomaly[];
  seasonalVacationPlans?: SeasonalVacationPlan[];
  speakerAnnouncements?: SpeakerAnnouncementLog[];
  cameraEventSummaries?: CameraEventSummary[];
  deviceLifecycleEvents?: DeviceLifecycleEvent[];
  watchedLanDevices?: WatchedDeviceEntry[];
  scheduledSpeedtests?: LanSpeedtestTrendRecord[];
  internalServiceChecks?: InternalServiceCheckTarget[];
  routerSnapshots?: RouterAdapterSnapshot[];
  wolSchedules?: WakeOnLanSchedule[];
  lanPortAuditReports?: LanPortAuditRecord[];
  deviceGroups?: DeviceGroupRecord[];
  snmpMetricSamples?: SnmpMetricSample[];
  printerNasReports?: PrinterNasHealthReport[];
  telegramTopicRoutes?: TelegramTopicRoute[];
  telegramQuickButtons?: TelegramQuickButton[];
  dailyEmailDigestConfig?: ScheduledDailyDigestConfig | null;
  notificationQueue?: NotificationQueueItem[];
  voiceToTaskRecords?: VoiceToTaskRecord[];
  calendarInvites?: CalendarInviteRecord[];
  channelRoutingRules?: ChannelRoutingRule[];
  /** Batch 05 State Collections (G: F061–F070, K: F101–F110, L: F111–F120) */
  devCodeReviews?: DevCodeReviewRun[];
  devTestRuns?: DevTestRunRecord[];
  devLogAnalyses?: DevLogAnalysisRecord[];
  devSecretScans?: DevSecretScanResult[];
  localCiPipelines?: LocalCiPipeline[];
  gtdTasks?: GtdTaskItem[];
  pomodoroSessions?: PomodoroTimerSession[];
  weeklyReviews?: WeeklyReviewSnapshot[];
  financeEntries?: FinanceEntry[];
  utilityBillReminders?: UtilityBillReminder[];
  monthlyBudgets?: MonthlyBudgetCap[];
  currencyWatchAlerts?: CurrencyWatchAlert[];
  receiptOcrRecords?: ReceiptOcrRecord[];
  taxChecklistItems?: TaxReceiptChecklistItem[];
  /** Batch 06 State Collections (M: F121–F130, N: F131–F140, O: F141–F150) */
  healthMedicationLogs?: HealthMedicationLogEntry[];
  healthSleepSteps?: HealthSleepStepRecord[];
  hydrationMealLogs?: HydrationMealEntry[];
  workoutLogs?: WorkoutLogItem[];
  healthRecipes?: HealthRecipeItem[];
  fridgeInventory?: FridgeInventoryItem[];
  airQualitySnapshots?: AirQualityPollenSnapshot[];
  wellnessMoodEntries?: WellnessMoodEntry[];
  languagePracticeSessions?: LanguagePracticeSession[];
  contentSummaries?: ContentSummaryRecord[];
  readingListItems?: ReadingListItem[];
  noteQuizzes?: NoteQuizRecord[];
  conceptExplanations?: ConceptExplanationRecord[];
  researchDossiers?: ResearchDossierRecord[];
  translationDrafts?: TranslationDraftRecord[];
  learningPlans?: LearningPlanRecord[];
  voiceNoteTranscripts?: VoiceNoteTranscriptRecord[];
  imageCaptionRecords?: ImageCaptionRecord[];
  photoOrganizeReports?: PhotoOrganizeReport[];
  playlistSuggestions?: PlaylistSuggestionRecord[];
  presentationOutlines?: PresentationOutlineRecord[];
  greetingCards?: GreetingCardRecord[];
  creativeWritingDrafts?: CreativeWritingDraftRecord[];
  /** Batch 07 State Collections (P: F151–F160, Q: F161–F170, R: F171–F180) */
  travelWeatherAlerts?: TravelWeatherAlert[];
  transitWatchItems?: TransitWatchItem[];
  travelRouteSuggestions?: TravelRouteSuggestion[];
  fuelPriceWatches?: FuelPriceWatchRecord[];
  tripPackingChecklists?: TripPackingChecklist[];
  localEventItems?: LocalEventItem[];
  tripCostSplitGroups?: TripCostSplitGroup[];
  familyCalendarTasks?: FamilyCalendarTask[];
  homeworkSchedules?: HomeworkScheduleItem[];
  applianceMaintLogs?: ApplianceMaintenanceLog[];
  petCareLogs?: PetCareLogEntry[];
  giftBirthdayReminders?: GiftBirthdayReminder[];
  roomQrInventory?: RoomQrInventoryItem[];
  warrantyTrackerItems?: WarrantyTrackerItem[];
  householdChecklists?: HouseholdChecklistRecord[];
  familyRoleProfiles?: FamilyRoleProfile[];
  businessInvoicesQuotes?: BusinessQuoteInvoice[];
  businessContracts?: BusinessContractRecord[];
  rentalAssets?: RentalAssetItem[];
  inventoryStockItems?: InventoryStockItem[];
  supportReplyDrafts?: SupportReplyDraftRecord[];
  publicPriceMonitors?: PublicPriceMonitorItem[];
  marketingPostDrafts?: MarketingPostDraftRecord[];
  /** Batch 08 State Collections (S: F181–F190, T: F191–F200, W: F221–F230) */
  dataDatasets?: DataDatasetRecord[];
  dataChartPresets?: DataChartPreset[];
  sqlQueryHistory?: SqlQueryHistoryItem[];
  scheduledDataReports?: ScheduledDataReport[];
  dataKpiCards?: DataKpiCard[];
  dataConnectors?: DataConnectorConfig[];
  pdfJobs?: PdfJobRecord[];
  documentTemplates?: DocumentTemplateItem[];
  letterDrafts?: LetterDraftRecord[];
  docSummaryDiffs?: DocSummaryDiffRecord[];
  archivedDocuments?: ArchivedDocumentItem[];
  barcodeQrRecords?: BarcodeQrRecord[];
  noteTemplates?: NoteTemplateItem[];
  folderOrgRules?: FolderRuleConfig[];
  integrationEndpoints?: IntegrationEndpointConfig[];
  mqttMessages?: MqttTopicMessage[];
  mqttTriggerBindings?: MqttTriggerBinding[];
  zigbeeDevices?: ZigbeeDeviceItem[];
  caldavEvents?: CaldavEventRecord[];
  webdavFiles?: WebdavFileItem[];
  immichAssets?: ImmichAssetItem[];
  paperlessDocs?: PaperlessDocItem[];
  mediaServerSessions?: MediaServerSession[];
  dnsFilterStats?: DnsFilterStats;
  monitoringTargets?: MonitoringMetricTarget[];
  /** Batch 09 State Collections (X: F231–F240, Y: F241–F250, Z: F251–F260) */
  agentRoleTemplates?: AgentRoleTemplate[];
  agentTeamTemplates?: AgentTeamTemplate[];
  agentDebateSessions?: AgentDebateSession[];
  agentToneProfiles?: AgentToneProfile[];
  agentHandoffProtocols?: AgentHandoffProtocolRecord[];
  agentSandboxTestRuns?: AgentSandboxTestRun[];
  communityAgentTemplateSources?: CommunityAgentImportRecord[];
  privacyRetentionRules?: PrivacyRetentionRule[];
  privacyAccessLogs?: PrivacyAccessLogEntry[];
  privacyForgetRuns?: PrivacyForgetRun[];
  vaultEncryptedFolders?: VaultEncryptedFolder[];
  encryptedExportRecords?: PasswordProtectedExportRecord[];
  habitRuleSuggestions?: HabitRuleSuggestion[];
  selfHealingProposals?: SelfHealingRuleProposal[];
  autonomyExperiments?: AutonomyExperimentRun[];
  actionPlanPreviews?: ActionPlanPreview[];
  riskPostActionAlerts?: RiskPostActionAlert[];
  dailyLessonsLearned?: DailyLessonLearned[];
  taskCheckpoints?: TaskCheckpointRecord[];
  resourceScheduleDecisions?: ResourceScheduleDecision[];
  costEfficiencyAdvices?: CostEfficiencyAdvice[];
  /** Batch 10 State Collections (AA: F261–F270, AB: F271–F280, AD: F291–F300) */
  voiceCommandRecords?: VoiceCommandRecord[];
  voiceFeedbackEvents?: VoiceFeedbackEvent[];
  voiceConversationTurns?: VoiceConversationTurn[];
  voiceDailySummaries?: VoiceDailySummaryRecord[];
  syncthingFolders?: SyncthingFolderStatus[];
  downloadJobs?: DownloadJobRecord[];
  folderWatchRules?: FolderWatchRule[];
  expiringShareLinks?: ExpiringShareLink[];
  imageProcessResults?: ImageProcessResult[];
  reportBundles?: ReportBundleRecord[];
  chaosTestRuns?: ChaosTestRunResult[];
  piBenchmarkRuns?: PiBenchmarkRunResult[];
  uiSnapshotChecks?: UiSnapshotCheckResult[];
  securityCiReports?: SecurityCiReport[];
  upgradeSimRuns?: UpgradeSimResult[];
  installerMatrixRuns?: InstallerMatrixResult[];
  docVerifyRuns?: DocVerifyResult[];
  changeImpactRuns?: ChangeImpactResult[];
  lastActivityAt: string;
  activeExplicitTaskAgentId: string | null;
}

export interface NightShiftChangeRecord {
  id: string;
  summary: string;
  targetType: 'kanban' | 'memory' | 'world_model' | 'skill' | 'config';
  targetId: string;
  snapshotId?: string;
  previousStateJson?: string;
  rolledBack?: boolean;
  rolledBackAt?: string;
}

/** Ú61: Night Shift Autonomous Backlog Coder Run */
export interface NightShiftRun {
  id: string;
  startedAt: string;
  completedAt: string;
  tasksCompleted: number;
  reportSummary: string;
  actionsTaken: string[];
  snapshotIdBefore?: string;
  changes?: NightShiftChangeRecord[];
  failedItems?: string[];
  needsReview?: string[];
}

export interface NightShiftMorningReport {
  runId: string;
  startedAt: string;
  completedAt: string;
  headline: string;
  completedCount: number;
  failedCount: number;
  needsReviewCount: number;
  changes: NightShiftChangeRecord[];
  failedItems: string[];
  needsReview: string[];
  snapshotIdBefore?: string;
}

/** Ú91: Personal CRM */
export interface CrmContact {
  id: string;
  name: string;
  relation: string;
  email?: string;
  phone?: string;
  birthday?: string;
  lastContactedAt: string;
  nextFollowUpAt?: string;
  notes?: string;
  /** Batch 07 (F171): Light business CRM fields */
  company?: string;
  taxId?: string;
  category?: 'personal' | 'business_client' | 'vendor';
  tags?: string[];
}

/** Ú99: Package & Delivery Tracker */
export interface PackageOrder {
  id: string;
  title: string;
  carrier: string;
  trackingNumber: string;
  status: 'ordered' | 'in_transit' | 'out_for_delivery' | 'delivered';
  eta?: string;
  notes?: string;
  updatedAt: string;
}

/** Ú113: Home/Pantry Inventory */
export interface HomeInventoryItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  expiresAt?: string;
  updatedAt: string;
}

/** Ú114: Weekly Meal Plan */
export interface MealPlanEntry {
  id: string;
  day: string;
  mealName: string;
  ingredients: string[];
  calories?: number;
}

/** Ú115: Vehicle & Home Maintenance */
export interface VehicleMaintenanceItem {
  id: string;
  vehicleOrAsset: string;
  task: string;
  dueAtDate?: string;
  dueAtKm?: number;
  done: boolean;
  notes?: string;
}

/** Ú100: Read-only Shareable Portal Link */
export interface SharedPortalLink {
  id: string;
  token: string;
  title: string;
  resourceType: 'list' | 'report' | 'artifact';
  resourceId: string;
  createdAt: string;
  expiresAt?: string;
  views: number;
}

/** Ú107: Read-It-Later Offline Bookmark */
export interface BookmarkEntry {
  id: string;
  url: string;
  title: string;
  archivedExcerpt: string;
  tags: string[];
  read: boolean;
  createdAt: string;
}

/** Ú120: Wake-on-LAN Device */
export interface WolDevice {
  id: string;
  name: string;
  mac: string;
  broadcastIp: string;
  lastWokenAt?: string;
}

/** Ú152 & Ú153: Multi-Node Cluster & GPU Offload */
export interface ClusterNode {
  id: string;
  name: string;
  role: 'gpu_ollama' | 'worker' | 'storage' | 'pi' | 'vps' | 'desktop';
  url: string;
  ollamaUrl?: string;
  status: 'unknown' | 'online' | 'offline';
  latencyMs?: number | null;
  lastSeenAt?: string;
  gpuVramMb?: number;
}

/** Ú150: SHA-256 Document Hash Notary */
export interface NotaryRecord {
  id: string;
  fileName: string;
  sha256: string;
  sizeBytes: number;
  note?: string;
  notarizedAt: string;
}

/** Ú157: Weekly AI Time Capsule */
export interface TimeCapsuleDigest {
  id: string;
  periodLabel: string;
  completedTasks: number;
  newMemories: number;
  spendUsd: number;
  summaryMarkdown: string;
  createdAt: string;
}

/** Ú147: Budget Envelope */
export interface BudgetEnvelope {
  id: string;
  category: string;
  monthlyLimit: number;
  currency: string;
  spent: number;
}

/** Ú90: Smart Text / Clipboard History */
export interface ClipboardHistoryItem {
  id: string;
  content: string;
  kind: string;
  sourceDevice?: string;
  ttlMinutes?: number;
  createdAt: string;
}

/** Ú210: Webshop Price Watch */
export interface PriceWatchItem {
  id: string;
  name: string;
  url: string;
  currency: string;
  targetPrice: number;
  lastPrice: number | null;
  priceHistory: Array<{ price: number; checkedAt: string }>;
  lastCheckedAt: string | null;
  lastError?: string;
}

/** Ú209: Warranty, Contract & Document Safe */
export interface DocumentSafeItem {
  id: string;
  title: string;
  category: 'warranty' | 'contract' | 'identity' | 'insurance' | 'other';
  expiresAt: string;
  issuer?: string;
  notes?: string;
  createdAt: string;
}

/** Ú206: Self-Hosted Prompt-Built Mini-App */
export interface HostedMiniApp {
  id: string;
  slug: string;
  title: string;
  description: string;
  htmlContent: string;
  createdAt: string;
  updatedAt: string;
}

/** Ú218: Live API Mock Endpoint */
export interface ApiMockEndpoint {
  id: string;
  slug: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  statusCode: number;
  responseJson: string;
  hitCount: number;
  createdAt: string;
}

/** Ú244 & Ú257: Ephemeral / Burn-After-Reading Note */
export interface EphemeralNote {
  id: string;
  token: string;
  title: string;
  content: string;
  oneTimeRead: boolean;
  expiresAt: string;
  readCount: number;
  burned: boolean;
  createdAt: string;
}

/** Ú254: Life Compass OKR Goal */
export interface LifeGoalOkr {
  id: string;
  title: string;
  quarter: string;
  progressPercent: number;
  milestones: Array<{ id: string; title: string; done: boolean; kanbanCardId?: string }>;
  createdAt: string;
}

/** Ú258: Custom Dynamic Overview Widget */
export interface CustomDashboardWidget {
  id: string;
  title: string;
  kind: 'http_json' | 'shell_cmd';
  source: string;
  lastValue?: string;
  lastUpdatedAt?: string;
}

/** Ú226: Multi-Agent Debate Theater */
export interface SwarmDebateRun {
  id: string;
  topic: string;
  proArgument: string;
  contraArgument: string;
  judgeVerdict: string;
  winnerSide: 'pro' | 'contra' | 'balanced';
  createdAt: string;
}

/** M163: Interrupted Mission Crash-Recovery Checkpoint */
export interface MissionCheckpoint {
  id: string;
  missionId: string;
  goal: string;
  completedStepIndices: number[];
  partialOutputs: string[];
  updatedAt: string;
}

/** Ú237: Gamified Productivity XP & Streaks */
export interface UserXpProfile {
  xp: number;
  level: number;
  streakDays: number;
  lastAwardDate: string | null;
  badges: string[];
  recentEvents: Array<{ reason: string; points: number; at: string }>;
}

/** Ú250: Background Worker Job Tracker */
export interface BackgroundWorkerJob {
  id: string;
  label: string;
  kind: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  progressPercent: number;
  detail: string;
  startedAt: string;
  completedAt?: string;
}

/** M193: Offline Telegram Outbox Retry Queue */
export interface TelegramOutboxItem {
  id: string;
  text: string;
  chatId?: string;
  attempts: number;
  lastError?: string;
  createdAt: string;
}

/** Ú194: Known LAN MAC Registry for Intruder Detection */
export interface KnownLanMac {
  mac: string;
  label: string;
  ip: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

/** Ú253: Automatic Post-Mortem Diagnostic Report */
export interface PostMortemReport {
  id: string;
  title: string;
  rootCause: string;
  affectedEntries: number;
  remediationSteps: string[];
  createdAt: string;
}

/** Batch 5: Hardware-Adaptive Optimization Tiers & Profile */
export type HardwareTierId =
  | 'ultra_light_pi'
  | 'mid_sbc_vps'
  | 'standard_desktop'
  | 'workstation_gpu';

export interface HardwareAdaptiveProfile {
  tier: HardwareTierId;
  tierLabel: string;
  arch: string;
  cpuCores: number;
  ramTotalMb: number;
  ramAvailableMb: number;
  swapTotalMb: number;
  storageKind: 'sd_or_emmc' | 'ssd_or_nvme' | 'unknown';
  hasGpu: boolean;
  gpuName: string;
  recommendedOllamaModel: string;
  recommendedNumCtx: number;
  recommendedHeapMb: number;
  recommendedConcurrency: number;
  recommendedHeartbeatMinutes: number;
  recommendedNightShiftMinutes: number;
  recommendedDreamIdleMinutes: number;
  recommendedOllamaIdleUnloadMinutes: number;
  recommendedCpuThreshold: number;
  recommendedRamWatchdogPercent: number;
  sdCardSparingRecommended: boolean;
  hybridLocalFirstRecommended: boolean;
  detectedAt: string;
  appliedNotes: string[];
  /** Extended hardware-aware local Ollama selector fields */
  boardModel?: string;
  isRaspberryPi?: boolean;
  ramFreeMb?: number;
  diskFreeMb?: number;
  gpuVendor?: 'nvidia' | 'amd' | 'apple' | 'intel_igpu' | 'none';
  gpuVramMb?: number;
  cpuFlags?: string[];
  zramPresent?: boolean;
  recommendedFastModel?: string;
  recommendedCodeModel?: string;
  recommendedEmbeddingModel?: string;
  recommendedVisionModel?: string;
  recommendedGpuLayers?: number;
  recommendedParallelism?: number;
  singleModelMutex?: boolean;
  estimatedTokensPerSec?: number;
}

/** Batch 5: One-Shot SSH Host Migration Record */
export interface MigrationRunRecord {
  id: string;
  targetIp: string;
  sshPort: number;
  username: string;
  targetAppPort: number;
  stopOldInstance: boolean;
  status: 'idle' | 'running' | 'completed' | 'failed';
  stage: string;
  targetHardwareSummary?: string;
  newUrl?: string;
  logs: string[];
  startedAt: string;
  completedAt?: string;
  error?: string;
}

/** Batch 5: Visual Page Change Detector Item */
export interface VisualWatchItem {
  id: string;
  name: string;
  url: string;
  lastScreenshotHash?: string;
  lastDomHash?: string;
  lastCapturedBase64?: string;
  lastCheckedAt?: string;
  lastChangedAt?: string;
  changeCount: number;
  lastStatusNote?: string;
}

/** Batch 5: Proactive Second Self Event */
export interface ProactiveRuleEvent {
  id: string;
  kind: 'morning_brief' | 'evening_brief' | 'inbox_triage' | 'self_heal' | 'ram_watchdog' | 'thermal_fan';
  title: string;
  summary: string;
  notifiedTelegram: boolean;
  createdAt: string;
}

/** Batch 6: Natural Event-Action Rule Engine ("Ha ez történik -> Csináld ezt") */
export type AutonomyRuleTriggerKind =
  | 'ram_above'
  | 'cpu_above'
  | 'temp_above'
  | 'disk_above'
  | 'uptime_down'
  | 'new_lan_mac'
  | 'manual_event';

export type AutonomyRuleActionKind =
  | 'ram_cleanup'
  | 'telegram_notify'
  | 'run_agent_prompt'
  | 'gpio_set'
  | 'wol_wake'
  | 'docker_heal'
  | 'speak_tts';

export interface AutonomyRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerKind: AutonomyRuleTriggerKind;
  thresholdValue: number;
  actionKind: AutonomyRuleActionKind;
  actionTarget: string;
  cooldownMinutes: number;
  triggerCount: number;
  lastTriggeredAt?: string;
  createdAt: string;
  naturalLanguageSource?: string;
  conditionExpr?: string;
  maxRunsPerHour?: number;
  recentRunTimestamps?: string[];
  lastDryRunResult?: {
    ok: boolean;
    matched: boolean;
    summary: string;
    testedAt: string;
  };
}

/** Batch 6: Persistent Smart Reminder ("/emlekezteto 15m ...") */
export interface SmartReminder {
  id: string;
  message: string;
  triggerAt: string;
  channel: 'telegram' | 'web' | 'both';
  fired: boolean;
  firedAt?: string;
  createdAt: string;
}

/** Batch 6: 1-Tap Composite Quick Macro */
export type MacroStepKind =
  | 'ram_watchdog'
  | 'sd_flush'
  | 'ollama_unload'
  | 'docker_heal'
  | 'lan_sentinel'
  | 'forensic_snapshot'
  | 'morning_brief'
  | 'self_heal';

export interface QuickMacro {
  id: string;
  slug: string;
  name: string;
  description: string;
  steps: MacroStepKind[];
  runCount: number;
  lastRunAt?: string;
  lastSummary?: string;
}

/** Batch 6: Network Latency & Speedtest History */
export interface NetworkSpeedRecord {
  id: string;
  pingMs: number | null;
  downloadMbps: number | null;
  lanDeviceCount: number;
  unknownMacCount: number;
  checkedAt: string;
  note: string;
}

/** Batch 6: Swarm Mesh Node Dispatch History */
export interface MeshDispatchRecord {
  id: string;
  nodeName: string;
  nodeUrl: string;
  promptPreview: string;
  latencyMs: number;
  status: 'ok' | 'fallback_local' | 'failed';
  responsePreview: string;
  createdAt: string;
}

/** Batch 6: Forensic Root-Cause Host Snapshot */
export interface ForensicReportSnapshot {
  id: string;
  createdAt: string;
  topMemoryProcesses: string[];
  failedUnits: string[];
  oomKernelHits: string[];
  inodeUsageLines: string[];
  diagnosisSummary: string;
  recommendations: string[];
}

/** Batch 7: Operating Modes (Ú346) */
export type OperatingModeId = 'normal' | 'focus' | 'travel' | 'emergency' | 'chill';

/** Batch 7: Knowledge & Decision Studio (Ú265, Ú270) */
export interface DecisionLogEntry {
  id: string;
  title: string;
  choiceMade: string;
  alternatives: string;
  expectedOutcome: string;
  reviewDate: string;
  status: 'active' | 'reviewed_success' | 'reviewed_revised';
  createdAt: string;
}

export interface QuoteDeckItem {
  id: string;
  quote: string;
  author: string;
  source?: string;
  pinned?: boolean;
  createdAt: string;
}

/** Batch 7: Smart Home & Personal Care (Ú282, Ú292) */
export interface CountdownTimerItem {
  id: string;
  label: string;
  durationSec: number;
  endsAt: string;
  completed: boolean;
  completedAt?: string;
  createdAt: string;
}

export interface MedicationReminder {
  id: string;
  name: string;
  dosage: string;
  timeOfDay: string;
  takenDates: string[];
  createdAt: string;
}

/** Batch 7: Homelab, Network, Webhook Replay & LAN Drop (Ú301, Ú307, Ú314) */
export interface LanPortScanResult {
  id: string;
  host: string;
  openPorts: Array<{ port: number; service: string; latencyMs: number }>;
  scannedAt: string;
}

export interface WebhookReplayRecord {
  id: string;
  slug: string;
  headers: Record<string, string>;
  bodyJson: string;
  statusOk: boolean;
  replayCount: number;
  receivedAt: string;
  lastReplayedAt?: string;
}

export interface DropShareToken {
  token: string;
  fileName: string;
  expiresAt: string;
  downloads: number;
  maxDownloads: number;
  createdAt: string;
}

/** Batch 7: Finance, Life-OS & Daily Planner (Ú326–Ú343) */
export interface CurrencyRatesSnapshot {
  base: string;
  date: string;
  rates: Record<string, number>;
  fetchedAt: string;
  source: string;
}

export interface FixedExpenseItem {
  id: string;
  name: string;
  amount: number;
  currency: string;
  dueDay: number;
  paidThisMonth: boolean;
}

export interface TripPlanItem {
  id: string;
  destination: string;
  startDate: string;
  endDate: string;
  notes: string;
  packingList: Array<{ id: string; text: string; packed: boolean }>;
  createdAt: string;
}

export interface LentItemRecord {
  id: string;
  itemName: string;
  personName: string;
  lentAt: string;
  dueReturnAt?: string;
  returned: boolean;
  returnedAt?: string;
}

export interface FuelLogRecord {
  id: string;
  date: string;
  distanceKm: number;
  liters: number;
  totalCost: number;
  consumptionPer100Km: number;
  costPerKm: number;
  note?: string;
}

export interface MediaBacklogItem {
  id: string;
  title: string;
  kind: 'book' | 'movie' | 'series' | 'course' | 'game';
  status: 'queued' | 'in_progress' | 'done';
  rating?: number;
  note?: string;
  createdAt: string;
}

export interface SavingsGoalItem {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  currency: string;
  deadline?: string;
  createdAt: string;
}

export interface DailyTop3State {
  date: string;
  items: Array<{ id: string; text: string; done: boolean }>;
}

/** Batch 8 (Ú361–Ú560): Omni-Agent Persona, Context, Cognitive, Study, Dev Copilot & Wellness */
export interface AgentPersonaProfile {
  id: string;
  name: string;
  roleTitle: string;
  tone: string;
  systemGuidance: string;
  strengths: string[];
  builtIn?: boolean;
}

export interface UserContextProfile {
  id: string;
  name: string;
  focusArea: string;
  rules: string;
  preferredVerbosity: 'concise' | 'balanced' | 'exhaustive';
}

export interface WritingStyleSample {
  id: string;
  label: string;
  avgSentenceWords: number;
  lexicalDiversity: number;
  formalityScore: number;
  signaturePhrases: string[];
  createdAt: string;
}

export interface VerifiedFactItem {
  id: string;
  category: string;
  factKey: string;
  factValue: string;
  confidence: number;
  source?: string;
  expiresAt?: string | null;
  verifiedAt?: string | null;
  staleFlag?: boolean;
  updatedAt: string;
}

export interface HierarchicalGoalNode {
  id: string;
  title: string;
  horizon: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  milestones: Array<{ id: string; title: string; weight: number; done: boolean }>;
  progressPercent: number;
  parentGoalId?: string;
  dependsOnGoalIds?: string[];
  status?: 'pending' | 'in_progress' | 'completed' | 'blocked';
  estimatedMinutes?: number;
  createdAt: string;
}

export interface AgentHandoffTask {
  id: string;
  title: string;
  stage: 'planner' | 'builder' | 'reviewer' | 'verifier' | 'completed';
  notes: Array<{ stage: string; author: string; summary: string; at: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface DecisionMatrixRun {
  id: string;
  title: string;
  criteria: Array<{ name: string; weight: number }>;
  options: Array<{ name: string; scores: number[]; weightedTotal: number }>;
  winnerName: string;
  marginPercent: number;
  createdAt: string;
}

export interface ScenarioSimulation {
  id: string;
  topic: string;
  optimistic: { summary: string; probabilityPct: number; triggers: string[] };
  realistic: { summary: string; probabilityPct: number; triggers: string[] };
  pessimistic: { summary: string; probabilityPct: number; mitigations: string[] };
  createdAt: string;
}

export interface RedTeamCritique {
  id: string;
  proposal: string;
  riskScore: number;
  blindSpots: string[];
  failureModes: string[];
  recommendations: string[];
  createdAt: string;
}

export interface StudyPlanItem {
  id: string;
  topic: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  modules: Array<{ id: string; title: string; keyQuestion: string; completed: boolean }>;
  createdAt: string;
}

export interface MeetingBriefRecord {
  id: string;
  title: string;
  summary: string;
  actionItems: Array<{ id: string; text: string; owner?: string; dueHint?: string; exportedToKanban: boolean }>;
  openQuestions: string[];
  createdAt: string;
}

export interface GlossaryTermItem {
  id: string;
  term: string;
  domain: string;
  definition: string;
  example?: string;
  createdAt: string;
}

export interface ReadingDigestItem {
  id: string;
  title: string;
  tldrOneLine: string;
  bulletPoints: string[];
  wordCount: number;
  estimatedMinutes: number;
  readabilityScore: number;
  createdAt: string;
}

export interface CodeSnippetVaultItem {
  id: string;
  title: string;
  language: string;
  code: string;
  tags: string[];
  useCount: number;
  createdAt: string;
}

export interface ArchitectureBlueprint {
  id: string;
  name: string;
  pattern: 'microservices' | 'iot_edge' | 'rag_pipeline' | 'event_driven' | 'monolith_sqlite';
  mermaidDiagram: string;
  components: string[];
  capacityNotes: string[];
  createdAt: string;
}

export interface IncidentPlaybook {
  id: string;
  slug: string;
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  symptoms: string[];
  steps: Array<{ id: string; commandOrCheck: string; done: boolean }>;
}

export interface CommunicationDraft {
  id: string;
  purpose: string;
  tone: 'formal' | 'direct' | 'empathetic' | 'assertive';
  subject: string;
  body: string;
  createdAt: string;
}

export interface WellnessCheckinItem {
  id: string;
  date: string;
  sleepHours: number;
  waterMl: number;
  energyScore: number;
  movementMinutes: number;
  note?: string;
}

export interface SmartChecklistTemplate {
  id: string;
  title: string;
  category: string;
  items: Array<{ id: string; label: string; checked: boolean }>;
}

export interface TimeBlockSlot {
  id: string;
  date: string;
  startHour: string;
  endHour: string;
  title: string;
  kind: 'deep_work' | 'admin' | 'meeting' | 'recovery';
}

export interface OmniCapabilityEntry {
  code: string;
  category: string;
  title: string;
  summary: string;
  endpointOrTool: string;
}

export type SandboxIsolationMode =
  | 'docker_no_network'
  | 'bwrap_sandbox'
  | 'unshare_net_sandbox'
  | 'isolated_tmpfs_subprocess';

export interface SandboxCapabilities {
  supervisorBackend: SandboxIsolationMode;
  jsSandboxBackend: 'docker_no_network' | 'bwrap_sandbox' | 'unavailable';
  jsSandboxAvailable: boolean;
  nodeVersion: string;
  nodePermissionFlag: '--permission' | '--experimental-permission' | null;
  nodePermissionSupported: boolean;
  warning: string | null;
}

export interface SecuritySettingsSnapshotSubset {
  hostPermissionsGranted: boolean;
  fullAutonomousMode: boolean;
  dangerousExecAutoApprove: boolean;
  fullAutonomyProfileEnabled: boolean;
  totalAutonomyEnabled: boolean;
  webAuthEnabled: boolean;
  guardrailsEnabled: boolean;
  guardrailBlockPii: boolean;
  guardrailBlockSecrets: boolean;
  guardrailBlockPromptInjection: boolean;
  telegramChatId: string;
  telegramAllowedChatIds: string[];
  channelPairingRequired: boolean;
  lanSubnetAllowlist: string[];
  dailyCostLimitEnabled: boolean;
  dailyCostLimitUsd: number;
  dailyCloudCostFallbackToOllama: boolean;
  autoWatchdogRollbackEnabled: boolean;
  watchdogTimeoutSeconds: number;
  circuitBreakerMaxFailures: number;
}

export interface SecuritySnapshot {
  id: string;
  createdAt: string;
  reason: string;
  actor: string;
  settingsSubset: SecuritySettingsSnapshotSubset;
}

export interface AutonomyDecisionRecord {
  id: string;
  createdAt: string;
  agentId: string;
  category: 'security_admin' | 'code_selfmod' | 'device_control' | 'goal_loop' | 'budget_failover' | 'watchdog' | 'circuit_breaker';
  decision: string;
  rationale: string;
  rejectedAlternatives: string[];
  outcome: 'applied' | 'blocked' | 'rolled_back' | 'verified' | 'failed';
  highImpact: boolean;
  rollbackSnapshotId?: string;
}

export interface CircuitBreakerTaskRecord {
  taskKey: string;
  consecutiveFailures: number;
  rollbacksCount: number;
  state: 'closed' | 'open';
  trippedAt?: string;
  reason?: string;
  lastUpdatedAt: string;
}

export interface ExceptionDigestEntry {
  id: string;
  createdAt: string;
  category: string;
  summary: string;
  highImpact: boolean;
}

export type DeviceAdapterType =
  | 'ssh'
  | 'http_rest'
  | 'mqtt'
  | 'home_assistant'
  | 'snmp'
  | 'openwrt_unifi'
  | 'proxmox'
  | 'synology_nas'
  | 'shelly_tasmota'
  | 'philips_hue'
  | 'ipp_printer'
  | 'wol';

export interface LanDeviceInventoryItem {
  id: string;
  ip: string;
  mac: string;
  hostname?: string;
  vendor: string;
  inferredType: string;
  adapterType: DeviceAdapterType;
  openPorts: number[];
  services: string[];
  bannerExcerpt?: string;
  hasCredentials: boolean;
  credentialFieldsMask?: string[];
  status: 'online' | 'offline' | 'unknown' | 'needs_credentials';
  room?: string;
  suggestedRoom?: string;
  lastSeenAt: string;
  discoveredAt: string;
  lastError?: string;
}

export interface PendingDeviceCredentialPrompt {
  id: string;
  deviceId: string;
  ip: string;
  vendor: string;
  adapterType: DeviceAdapterType;
  requiredFields: string[];
  message: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
  resolvedAt?: string;
}

export interface DeviceAdapterActionRecord {
  id: string;
  deviceId: string;
  adapterType: DeviceAdapterType;
  action: string;
  paramsSummary: string;
  priorState: Record<string, unknown> | null;
  resultSummary: string;
  ok: boolean;
  dryRun: boolean;
  undone: boolean;
  createdAt: string;
}

export interface WorldModelNode {
  id: string;
  kind: 'device' | 'service' | 'agent' | 'routine' | 'anomaly';
  label: string;
  status: 'nominal' | 'warning' | 'critical' | 'offline';
  detail?: string;
  updatedAt: string;
}

export interface WorldModelEdge {
  fromId: string;
  toId: string;
  relation: string;
}

export interface WeeklyRoutingRecommendation {
  id: string;
  taskType: TaskType;
  suggestedModels: string[];
  reason: string;
  status: 'pending' | 'accepted' | 'dismissed';
  decidedAt?: string;
}

export interface WeeklySelfEvaluationReport {
  id: string;
  createdAt: string;
  successRatePct: number;
  verifiedTasks: number;
  failedOrRolledBackTasks: number;
  avgCostPerTaskUsd: number;
  totalSpendUsd?: number;
  solvedItems?: string[];
  failedItems?: string[];
  autoGeneratedGoals?: string[];
  securityAuditValid: boolean;
  recommendations: string[];
  summaryMarkdown: string;
  /** A3 Extended analytics & owner-approved routing suggestions */
  errorBreakdown?: Record<string, number>;
  modelBreakdown?: Record<string, { calls: number; okCalls: number; avgLatencyMs: number; spendUsd: number }>;
  keyBreakdown?: Record<string, { label: string; calls: number; okCalls: number; spendUsd: number }>;
  avgDurationMs?: number;
  rollbackCount?: number;
  topModel?: string;
  topKey?: string;
  trendDeltaPct?: number | null;
  trendSummary?: string;
  routingRecommendations?: WeeklyRoutingRecommendation[];
}

export interface AutonomousGoalCycle {
  id: string;
  goal: string;
  phase: 'goal' | 'plan' | 'execute' | 'verify' | 'reflect' | 'completed' | 'failed';
  plannerNotes?: string;
  verifierOutput?: string;
  criticFeedback?: string;
  verifiedSuccess: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface ExternalBackupRecord {
  id: string;
  createdAt: string;
  targetType: 'usb_mount' | 'ssh_rsync' | 's3_compatible';
  destination: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  ok: boolean;
  error?: string;
}

export interface DeviceHabitEvent {
  id: string;
  deviceId: string;
  deviceName: string;
  room?: string;
  action: string;
  hourOfDay: number;
  dayOfWeek: number;
  timestamp: string;
}

export interface SmartHomeHabitProposal {
  id: string;
  deviceId: string;
  deviceName: string;
  room?: string;
  action: string;
  hourOfDay: number;
  occurrenceCount: number;
  confidencePct: number;
  title: string;
  description: string;
  suggestedRule: {
    name: string;
    triggerKind: AutonomyRuleTriggerKind;
    thresholdValue: number;
    actionKind: AutonomyRuleActionKind;
    actionTarget: string;
    naturalLanguageSource: string;
  };
  status: 'pending' | 'accepted' | 'dismissed';
  createdAt: string;
  resolvedAt?: string;
  createdRuleId?: string;
}

export interface WebPushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt: string;
  lastTestedAt?: string;
}

export interface CostAndEnergyReport {
  generatedAt: string;
  periodDays: number;
  totalSpendUsd: number;
  dailySpendUsd: number;
  weeklySpendUsd: number;
  monthlyProjectedSpendUsd: number;
  dailyBudgetLimitUsd: number;
  budgetWarningActive: boolean;
  budgetWarningMessage?: string;
  spendByKey: Array<{ keyId: string; keyLabel: string; provider: ProviderId; spendUsd: number; calls: number }>;
  spendByModel: Array<{ modelId: string; provider: ProviderId; spendUsd: number; calls: number; avgLatencyMs: number }>;
  spendByAgent: Array<{ agentId: string; agentName: string; spendUsd: number; calls: number }>;
  energy: {
    estimatedWatts: number;
    sensorSource: 'estimated_cpu_tdp' | 'smart_plug_sensor';
    hostTdpWatts: number;
    electricityPricePerKwh: number;
    currency: string;
    dailyKwh: number;
    monthlyKwh: number;
    monthlyEnergyCost: number;
  };
  optimizations: string[];
}

export interface ScheduleAwareness {
  inMeeting: boolean;
  quietModeRecommended: boolean;
  currentEvent: CalendarEvent | null;
  upcomingEvent: CalendarEvent | null;
  todaysEvents: CalendarEvent[];
  morningAgendaSummary: string;
}

/** Batch 01 — Platform, Reliability & UI Foundation Types (F201–F220, F281–F290) */
export type FeatureFlagStage = 'off' | 'beta' | 'on';

export interface FeatureFlagConfig {
  id: string;
  stage: FeatureFlagStage;
  rolloutPct: number;
  description?: string;
  updatedAt?: string;
}

export interface ModuleResourceBudget {
  moduleId: string;
  nameHu: string;
  ramMb: number;
  cpuPct: number;
  diskMb: number;
  estimatedCostUsd: number;
  heavy: boolean;
  enabledByDefaultOnLowRam: boolean;
  lazyChunk?: string;
}

export type PluginPermissionScope =
  | 'read:state'
  | 'read:platform'
  | 'compute:sandbox'
  | 'network:allowlist'
  | 'exec:host';

export interface PlatformPluginRecord {
  id: string;
  name: string;
  version: string;
  description: string;
  kind: 'sandbox_js' | 'http_allowlist';
  sourceOrigin: 'local_catalog' | 'trusted_url' | 'untrusted_external';
  sourceRef: string;
  riskLevel: 'low' | 'medium' | 'high';
  requestedPermissions: PluginPermissionScope[];
  entrypointCode?: string;
  endpointUrl?: string;
  enabled: boolean;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  approvalId?: string;
  resourceEstimate: {
    ramMb: number;
    cpuPct: number;
    diskMb: number;
    estimatedCostUsd: number;
    heavy: boolean;
  };
  installedAt: string;
  lastRunAt?: string | null;
}

export interface ModuleCatalogItem {
  id: string;
  name: string;
  version: string;
  description: string;
  kind: 'sandbox_js' | 'http_allowlist';
  riskLevel: 'low' | 'medium' | 'high';
  requestedPermissions: PluginPermissionScope[];
  entrypointCode?: string;
  endpointUrl?: string;
  sourceOrigin: 'local_catalog' | 'trusted_url';
  resourceEstimate: {
    ramMb: number;
    cpuPct: number;
    diskMb: number;
    estimatedCostUsd: number;
    heavy: boolean;
  };
}

export interface PluginExecutionResult {
  ok: boolean;
  pluginId: string;
  backendUsed: string;
  durationMs: number;
  stdout: string;
  stderr?: string;
  error?: string;
  code?: string;
}

export interface ServiceGraphNode {
  id: string;
  name: string;
  dependsOn: string[];
  requiredForStartup: boolean;
  estimatedRamMb: number;
  status: 'healthy' | 'degraded' | 'disabled' | 'stopped';
  detail?: string;
}

export interface ServiceGraphReport {
  hasCycle: boolean;
  cycleNodes: string[];
  startupOrder: string[];
  nodes: ServiceGraphNode[];
  totalEstimatedRamMb: number;
}

export type JobPriority = 'critical' | 'high' | 'normal' | 'low';

export interface QueuedBackgroundJob {
  id: string;
  name: string;
  kind: string;
  priority: JobPriority;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  lastError?: string;
  resultSummary?: string;
  createdAt: string;
  updatedAt: string;
  durationMs?: number;
}

export interface AgentResourceQuota {
  agentId: string;
  maxCpuMs: number;
  maxRamMb: number;
  maxExecutionSec: number;
  maxDailyTokens: number;
  usedCpuMs: number;
  usedDailyTokens: number;
  violations: number;
  updatedAt: string;
}

export interface ProfilerSample {
  id: string;
  operation: string;
  category: string;
  durationMs: number;
  ok: boolean;
  timestamp: string;
}

export interface ProfilerSummary {
  totalSamples: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  slowestOps: Array<{
    operation: string;
    category: string;
    count: number;
    avgMs: number;
    maxMs: number;
  }>;
  recentSamples: ProfilerSample[];
}

export type CacheNamespace = 'model' | 'web' | 'compute';

export interface CacheLayerStats {
  namespace: CacheNamespace;
  entries: number;
  maxEntries: number;
  bytesUsed: number;
  maxBytes: number;
  hits: number;
  misses: number;
  hitRatePct: number;
}

export interface DbMigrationRecord {
  version: number;
  name: string;
  checksum: string;
  appliedAt: string | null;
  status: 'applied' | 'pending' | 'checksum_mismatch';
}

export interface DbMaintenanceReport {
  ok: boolean;
  quickCheck: string;
  integrityCheck: string;
  beforeBytes: number;
  afterBytes: number;
  savedBytes: number;
  ranAt: string;
}

export interface PlatformEventRecord {
  id: string;
  topic: string;
  source: string;
  payloadSummary: string;
  timestamp: string;
}

export type ScopedApiTokenScope = 'read:status' | 'read:platform' | 'read:openapi' | 'read:state';

export interface ScopedApiTokenRecord {
  id: string;
  label: string;
  maskedPrefix: string;
  scopes: ScopedApiTokenScope[];
  enabled: boolean;
  createdAt: string;
  lastUsedAt?: string | null;
}

export interface PreUpdateCheckpoint {
  id: string;
  label: string;
  createdAt: string;
  appVersion: string;
  schemaVersion: number;
  settingsJson: string;
  snapshotId?: string;
  healthStatus: 'pending' | 'verified_ok' | 'rolled_back';
  note?: string;
}

export interface SelfTestCheckItem {
  id: string;
  name: string;
  ok: boolean;
  durationMs: number;
  detail: string;
}

export interface SelfTestRunReport {
  id: string;
  ranAt: string;
  triggeredBy: 'manual' | 'scheduled' | 'post_update';
  allPassed: boolean;
  passedCount: number;
  totalCount: number;
  checks: SelfTestCheckItem[];
}

export interface AnonymizedCrashReport {
  id: string;
  createdAt: string;
  category: string;
  redactedMessage: string;
  contextTag: string;
}

export interface DependencyHealthItem {
  name: string;
  declaredRange: string;
  installedVersion: string | null;
  category: 'runtime' | 'dev';
  status: 'ok' | 'outdated_major' | 'missing_lock';
  note: string;
}

export interface DependencyHealthReport {
  checkedAt: string;
  nodeVersion: string;
  totalPackages: number;
  outdatedCount: number;
  missingCount: number;
  items: DependencyHealthItem[];
}

export interface VersionedConfigExport {
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  secretsMasked: boolean;
  settings: Partial<Settings>;
  featureFlags: Record<string, FeatureFlagConfig>;
  hiddenModulesHint?: string[];
}

export interface DoctorFullReport {
  checkedAt: string;
  overallOk: boolean;
  legacyDoctorOk: boolean;
  legacyDoctorChecks: Array<{ name: string; ok: boolean; detail: string }>;
  selfTest: SelfTestRunReport;
  serviceGraphOk: boolean;
  migrationsPending: number;
  dbIntegrityOk: boolean;
  lowRamPiMode: boolean;
  ramTotalMb: number;
  heavyModulesEnabledCount: number;
  recommendations: string[];
}

/** Batch 02 — Security Defense (F081–F090), Pi Operations (F071–F080) & Memory/Knowledge (F011–F020) */
export interface LoginHistoryEntry {
  id: string;
  timestamp: string;
  ip: string;
  userAgent: string;
  deviceFingerprint: string;
  isNewDevice: boolean;
  ok: boolean;
  mode: 'password' | 'passwordless_lan';
  reason?: string;
}

export interface KnownLoginDevice {
  fingerprint: string;
  label: string;
  firstSeenAt: string;
  lastSeenAt: string;
  lastIp: string;
  loginCount: number;
  trusted: boolean;
}

export interface SecretRotationItem {
  id: string;
  category: 'provider_key' | 'scoped_token' | 'federation' | 'telegram' | 'backup';
  label: string;
  ageDays: number;
  maxAgeDays: number;
  dueForRotation: boolean;
  createdAt: string | null;
}

export interface AttackSimulationProbeResult {
  id: string;
  category: 'prompt_injection' | 'ssrf_metadata' | 'malicious_html' | 'secret_exfil' | 'path_traversal';
  name: string;
  blocked: boolean;
  detail: string;
}

export interface AttackSimulationRun {
  id: string;
  ranAt: string;
  trigger: 'manual' | 'scheduled';
  totalProbes: number;
  blockedCount: number;
  passedAll: boolean;
  probes: AttackSimulationProbeResult[];
}

export interface DetailedSecurityScoreItem {
  id: string;
  label: string;
  enabled: boolean;
  weight: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  detail: string;
  actionRoute: string;
}

export interface DetailedSecurityScoreReport {
  score: number;
  maxScore: number;
  grade: 'A' | 'B' | 'C' | 'D';
  overallRisk: 'low' | 'medium' | 'high' | 'critical';
  items: DetailedSecurityScoreItem[];
}

export interface AgentActionRiskItem {
  id: string;
  source: 'approval' | 'mcp_pending' | 'dynamic_tool' | 'rule' | 'agent';
  title: string;
  actor: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  reasons: string[];
  targetView: string;
  createdAt: string;
}

export interface AuditExportVerifyResult {
  totalMatched: number;
  exportedFormat: 'json' | 'csv';
  secretsMaskedCount: number;
  content: string;
  inMemoryChain: {
    valid: boolean;
    checkedEntries: number;
    brokenIds: string[];
  };
  jsonlChain: {
    exists: boolean;
    valid: boolean;
    checkedEntries: number;
    brokenLines: number[];
  };
}

export interface PackageVulnerabilityItem {
  name: string;
  installedVersion: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  advisoryId: string;
  title: string;
  patchedRange: string;
  fixHint: string;
}

export interface PackageVulnerabilityReport {
  scannedAt: string;
  totalPackagesScanned: number;
  vulnerableCount: number;
  criticalOrHighCount: number;
  sourceMode: 'offline_advisory_db' | 'custom_advisory_db';
  items: PackageVulnerabilityItem[];
  notice: string;
}

export interface BackupRestoreTestResult {
  id: string;
  ranAt: string;
  ok: boolean;
  durationMs: number;
  tempDirUsed: string;
  archiveBytes: number;
  verifiedAgentsCount: number;
  verifiedMemoriesCount: number;
  verifiedSecretsCount: number;
  error?: string;
}

export interface StorageWearDevice {
  device: string;
  mountpoint: string;
  totalGb: number;
  usedGb: number;
  freeGb: number;
  usedPct: number;
  writtenGb: number | null;
  healthStatus: 'ok' | 'warning' | 'critical' | 'unavailable';
  wearPct: number | null;
  smartAvailable: boolean;
  note: string;
}

export interface StorageWearReport {
  collectedAt: string;
  devices: StorageWearDevice[];
  smartctlInstalled: boolean;
  overallHealth: 'ok' | 'warning' | 'unavailable';
}

export interface ThermalVoltagePrediction {
  collectedAt: string;
  currentTempC: number | null;
  tempTrendPerHour: number | null;
  predictedBreachMinutes: number | null;
  undervoltageDetected: boolean;
  throttledFlags: string[];
  riskLevel: 'nominal' | 'warning' | 'critical';
  alertTriggered: boolean;
  summary: string;
}

export interface SecurityUpdatePlanResult {
  checkedAt: string;
  maintenanceWindow: string;
  inMaintenanceWindow: boolean;
  checkpointId?: string;
  dryRun: boolean;
  simulatedOrApplied: boolean;
  rolledBack: boolean;
  pendingUpdates: string[];
  message: string;
}

export interface ServiceSelfHealStep {
  id: string;
  name: string;
  previousStatus: 'healthy' | 'degraded' | 'disabled' | 'stopped';
  finalStatus: 'healthy' | 'degraded' | 'disabled' | 'stopped';
  actionTaken: string;
}

export interface ServiceSelfHealReport {
  ranAt: string;
  startupOrder: string[];
  checkedCount: number;
  healedIds: string[];
  failedIds: string[];
  steps: ServiceSelfHealStep[];
}

export interface DiskCleanSuggestion {
  id: string;
  category: 'logs' | 'cache' | 'temp' | 'backups' | 'docker';
  label: string;
  pathHint: string;
  reclaimableMb: number;
  safeToClean: boolean;
  detail: string;
}

export interface DiskCleanReport {
  scannedAt: string;
  totalReclaimableMb: number;
  applied: boolean;
  freedMb: number;
  suggestions: DiskCleanSuggestion[];
  message: string;
}

export interface NutUpsConfig {
  enabled: boolean;
  upsName: string;
  host: string;
  port: number;
  lowBatteryPct: number;
  shutdownDelaySec: number;
}

export interface NutUpsStatusReport {
  checkedAt: string;
  enabled: boolean;
  reachable: boolean;
  statusText: string;
  onBattery: boolean;
  batteryChargePct: number | null;
  runtimeSeconds: number | null;
  shutdownInitiated: boolean;
  approvalId?: string;
  message: string;
}

export interface ScheduledRebootConfig {
  enabled: boolean;
  cronOrTime: string;
  dayOfWeek: string;
  lastRebootAt?: string | null;
  nextPlannedNote?: string;
}

export type PiPerformanceProfileMode = 'auto' | 'powersave' | 'ondemand' | 'performance';

export interface PiPerformanceProfileConfig {
  mode: PiPerformanceProfileMode;
  recommendedGovernor: string;
  currentGovernor: string | null;
  ramTotalMb: number;
  recommendedZramMb: number;
  currentZramMb: number;
  applied: boolean;
  hardwareNote: string;
}

export interface PiHealthHistoryPoint {
  timestamp: string;
  cpuLoadPct: number;
  ramPct: number;
  diskPct: number;
  tempC: number | null;
  undervoltage: boolean;
}

export interface AnonymizedDiagnosticBundle {
  generatedAt: string;
  bundleId: string;
  appVersion: string;
  platform: string;
  redactedFieldsCount: number;
  summary: {
    doctorOk: boolean;
    serviceGraphCycle: boolean;
    crashReportsCount: number;
    selfTestsPassed: string;
  };
  payload: Record<string, unknown>;
}

export interface SavedWebPageRecord {
  id: string;
  url: string;
  title: string;
  excerpt: string;
  markdownContent: string;
  chunksIndexed: number;
  untrustedExternal: true;
  savedAt: string;
}

export interface MemoryExpirationReport {
  evaluatedAt: string;
  staleAfterDays: number;
  expiredFacts: VerifiedFactItem[];
  staleMemories: MemoryEntry[];
  unverifiedCount: number;
}

export interface DocumentQaCitation {
  index: number;
  sourceType: 'memory' | 'rag_doc' | 'web_page' | 'fact';
  title: string;
  snippet: string;
  score: number;
}

export interface DocumentQaAnswer {
  question: string;
  answer: string;
  usedLlm: boolean;
  citations: DocumentQaCitation[];
  generatedAt: string;
}

export interface DailyWeeklyNoteSummary {
  id: string;
  period: 'daily' | 'weekly';
  dateLabel: string;
  headline: string;
  summaryMarkdown: string;
  memoryCount: number;
  factsCount: number;
  pagesCount: number;
  usedLlm: boolean;
  obsidianPath?: string;
  createdAt: string;
}

export interface RichKnowledgeGraphNode {
  id: string;
  label: string;
  kind: 'person' | 'device' | 'project' | 'memory' | 'glossary' | 'tag';
  weight: number;
  detail?: string;
}

export interface RichKnowledgeGraphEdge {
  source: string;
  target: string;
  relation: string;
}

export interface RichKnowledgeGraph {
  nodes: RichKnowledgeGraphNode[];
  edges: RichKnowledgeGraphEdge[];
  counts: Record<string, number>;
}

export interface MemoryConflictCandidate {
  id: string;
  kind: 'duplicate' | 'contradiction';
  entryAId: string;
  entryBId: string;
  entityA: string;
  entityB: string;
  contentA: string;
  contentB: string;
  similarity: number;
  reason: string;
}

export interface MemoryBundleExport {
  version: 1;
  encrypted: boolean;
  format: 'json' | 'markdown';
  exportedAt: string;
  counts: {
    memories: number;
    facts: number;
    glossary: number;
    webPages: number;
    summaries: number;
  };
  payload: string;
}

/** Batch 03 — Models & Keys Intelligence (F021–F030) */
export type RoutingPresetMode = 'eco' | 'balanced' | 'max_quality';

export interface ModelAbComparisonRun {
  id: string;
  prompt: string;
  taskType: TaskType;
  modelA: { provider: ProviderId; modelId: string; response: string; latencyMs: number; score: number; estimatedCostUsd: number; usedFallback: boolean };
  modelB: { provider: ProviderId; modelId: string; response: string; latencyMs: number; score: number; estimatedCostUsd: number; usedFallback: boolean };
  winner: 'A' | 'B' | 'tie';
  rationale: string;
  createdAt: string;
}

export interface KeyHealthForecast {
  keyId: string;
  label: string;
  provider: ProviderId;
  enabled: boolean;
  rpmCurrent: number;
  rpmLimit: number;
  dailyRequests: number;
  dailyLimit: number;
  failureCount: number;
  estimatedMinutesToRpmExhaustion: number | null;
  estimatedHoursToDailyExhaustion: number | null;
  status: 'healthy' | 'warning' | 'critical' | 'blocked';
  recommendation: string;
}

export interface PromptCacheOverview {
  enabled: boolean;
  ttlSec: number;
  entriesCount: number;
  maxEntries: number;
  hits: number;
  misses: number;
  hitRatePct: number;
  savedUsd: number;
  entriesPreview: Array<{
    keyPreview: string;
    provider: ProviderId;
    model: string;
    preset: ExecutionPreset;
    hits: number;
    expiresInSec: number;
  }>;
}

export interface ModelQualityRating {
  id: string;
  provider: ProviderId;
  modelId: string;
  taskType: TaskType;
  score: number; // 1-100
  source: 'auto' | 'manual';
  note?: string;
  createdAt: string;
}

export interface PromptContinuationRecord {
  id: string;
  originalPrompt: string;
  partialResponse: string;
  failedProvider: ProviderId;
  failedModelId: string;
  continuationProvider: ProviderId;
  continuationModelId: string;
  combinedResponse: string;
  latencyMs: number;
  createdAt: string;
}

export interface TokenBudgetEstimate {
  promptTokens: number;
  expectedOutputTokens: number;
  totalEstimatedTokens: number;
  modelId: string;
  provider: ProviderId;
  estimatedCostUsd: number;
  dailySpendUsd: number;
  dailyCostLimitUsd: number;
  budgetGuardUsd: number;
  withinBudget: boolean;
  warning: string | null;
}

export interface ModelProfileCard {
  id: string;
  name: string;
  provider: ProviderId;
  tier: ModelInfo['tier'];
  contextWindow: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
  isFree: boolean;
  strengths: string[];
  avgLatencyMs: number | null;
  qualityScoreAvg: number | null;
  outageActive: boolean;
}

export interface LocalOllamaModelInfo {
  name: string;
  sizeBytes: number;
  sizeGb: number;
  quantization: string;
  parameterSize: string;
  modifiedAt: string;
}

export interface LocalOllamaInventoryReport {
  ollamaUrl: string;
  reachable: boolean;
  totalDiskBytes: number;
  totalDiskGb: number;
  models: LocalOllamaModelInfo[];
  quantizationRecommendation: string;
  ramTotalMb: number;
  error?: string;
}

export interface ProviderOutageEvent {
  id: string;
  provider: ProviderId;
  status: 'degraded' | 'outage' | 'recovered';
  reason: string;
  bypassed: boolean;
  bypassTargetProvider?: ProviderId;
  detectedAt: string;
  recoveredAt?: string | null;
}

/** Batch 03 — Agent Intelligence & Planning (F001–F010) */
export interface AgentReflectionNote {
  id: string;
  agentId: string;
  taskTitle: string;
  outcome: 'success' | 'partial' | 'failed';
  wentWell: string;
  wentWrong: string;
  lessonLearned: string;
  savedMemoryId?: string;
  createdAt: string;
}

export interface UncertaintyCheckRecord {
  id: string;
  taskOrPrompt: string;
  confidencePct: number;
  thresholdPct: number;
  flaggedUncertain: boolean;
  verificationSteps: string[];
  proceedAllowed: boolean;
  createdAt: string;
}

export interface TaskDurationEstimateRecord {
  id: string;
  category: string;
  taskTitle: string;
  estimatedMinutes: number;
  actualMinutes: number | null;
  errorRatio: number | null;
  learnedMultiplierAfter: number;
  createdAt: string;
  completedAt?: string | null;
}

export type EisenhowerQuadrant = 'Q1_do_now' | 'Q2_schedule' | 'Q3_delegate' | 'Q4_eliminate';

export interface EisenhowerPriorityItem {
  id: string;
  title: string;
  urgency: number; // 1-10
  importance: number; // 1-10
  quadrant: EisenhowerQuadrant;
  priorityScore: number;
  recommendedAction: string;
  linkedKanbanId?: string;
  createdAt: string;
}

export interface ContextPackedItem {
  source: 'memory' | 'fact' | 'document';
  id: string;
  title: string;
  tokens: number;
  relevanceScore: number;
  excerpt: string;
}

export interface PackedContextResult {
  query: string;
  tokenBudget: number;
  usedTokens: number;
  droppedCount: number;
  items: ContextPackedItem[];
  compiledContext: string;
}

export interface AlternativePlanOption {
  label: 'A' | 'B';
  strategyName: string;
  steps: string[];
  risks: string[];
  estimatedMinutes: number;
  verificationChecks: string[];
  verificationPassed: boolean;
  confidencePct: number;
}

export interface AlternativePlanComparison {
  id: string;
  goal: string;
  planA: AlternativePlanOption;
  planB: AlternativePlanOption;
  recommendedPlan: 'A' | 'B';
  comparisonSummary: string;
  createdAt: string;
}

export interface ClarifyingQuestionRecord {
  id: string;
  prompt: string;
  needsClarification: boolean;
  missingCriticalFields: string[];
  questions: string[];
  createdAt: string;
}

export interface AgentHandoffLogEntry {
  id: string;
  fromAgentId: string;
  fromAgentName: string;
  toAgentId: string;
  toAgentName: string;
  taskTitle: string;
  summary: string;
  contextSnapshot: string;
  status: 'handed_off' | 'accepted' | 'completed';
  createdAt: string;
}

/** Batch 03 — Automation Studio (F051–F060) */
export type CompoundConditionOperator = 'AND' | 'OR' | 'NOT';

export type CompoundConditionLeaf =
  | {
      kind: 'metric';
      field: 'cpu' | 'ram' | 'temp' | 'disk' | 'daily_spend_usd';
      op: '>' | '>=' | '<' | '<=' | '==';
      value: number;
    }
  | {
      kind: 'time_window';
      startHHMM: string;
      endHHMM: string;
      daysOfWeek?: number[]; // 0=Sun..6=Sat
    }
  | {
      kind: 'solar';
      window: 'daylight' | 'night' | 'around_sunrise' | 'around_sunset';
      offsetMinutes?: number;
    }
  | {
      kind: 'holiday';
      country: 'HU';
      mustBeHoliday: boolean;
    };

export interface CompoundConditionNode {
  id: string;
  type: 'group' | 'leaf';
  operator?: CompoundConditionOperator;
  children?: CompoundConditionNode[];
  leaf?: CompoundConditionLeaf;
}

export interface VisualAutomationRule {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  triggerKind: AutonomyRuleTriggerKind | 'schedule' | 'solar_sunrise' | 'solar_sunset' | 'signed_webhook' | 'holiday_hu';
  thresholdValue: number;
  conditionTree: CompoundConditionNode;
  actionKind: AutonomyRuleActionKind | 'log_only';
  actionTarget: string;
  cooldownMinutes: number;
  solarLat?: number;
  solarLon?: number;
  solarOffsetMinutes?: number;
  triggerCount: number;
  lastTriggeredAt?: string | null;
  createdAt: string;
}

export interface AutomationTemplateItem {
  id: string;
  code: string;
  category: string;
  name: string;
  description: string;
  triggerKind: VisualAutomationRule['triggerKind'];
  thresholdValue: number;
  conditionTree: CompoundConditionNode;
  actionKind: VisualAutomationRule['actionKind'];
  actionTarget: string;
  cooldownMinutes: number;
}

export interface RuleConflictReport {
  hasConflicts: boolean;
  totalRulesChecked: number;
  conflicts: Array<{
    id: string;
    severity: 'warning' | 'critical';
    ruleAId: string;
    ruleAName: string;
    ruleBId: string;
    ruleBName: string;
    reason: string;
    recommendation: string;
  }>;
}

export interface RuleExecutionTrace {
  id: string;
  ruleId: string;
  ruleName: string;
  dryRun: boolean;
  matched: boolean;
  actionExecuted: boolean;
  actionResult: string;
  steps: Array<{
    nodeId: string;
    label: string;
    result: boolean;
    detail: string;
  }>;
  executedAt: string;
}

export interface SolarHolidaySchedulePreview {
  dateIso: string;
  lat: number;
  lon: number;
  sunriseIso: string;
  sunsetIso: string;
  sunriseLocalHHMM: string;
  sunsetLocalHHMM: string;
  isDaylightNow: boolean;
  isHungarianHoliday: boolean;
  holidayName: string | null;
  upcomingHolidays: Array<{ date: string; name: string }>;
}

export interface SignedWebhookEndpoint {
  id: string;
  slug: string;
  name: string;
  enabled: boolean;
  hasSecret: boolean;
  replayWindowSec: number;
  targetRuleId?: string;
  targetAgentId?: string;
  promptTemplate: string;
  hitCount: number;
  lastTriggeredAt: string | null;
  lastSignatureStatus?: 'ok' | 'rejected' | null;
  recentNonces?: string[];
  createdAt: string;
}

export interface AutomationRuleBundle {
  bundleVersion: 1;
  exportedAt: string;
  instanceName: string;
  secretsStripped: true;
  visualRules: VisualAutomationRule[];
  autonomyRules: AutonomyRule[];
}

export interface RuleSimulationReport {
  ranAt: string;
  periodDays: number;
  totalRulesEvaluated: number;
  totalSimulatedTriggers: number;
  perRule: Array<{
    ruleId: string;
    ruleName: string;
    simulatedHits: number;
    sampleTimestamps: string[];
    estimatedImpact: string;
  }>;
}

export interface RuleHealthDiagnostic {
  checkedAt: string;
  totalRules: number;
  healthyCount: number;
  warningsCount: number;
  items: Array<{
    ruleId: string;
    ruleName: string;
    source: 'visual' | 'autonomy';
    status: 'healthy' | 'never_fired' | 'over_firing' | 'disabled_long';
    triggerCount: number;
    detail: string;
    suggestedFix: string;
  }>;
}

/** Batch 04 — E) Okosotthon (F041–F050) */
export interface SmartHomeSceneAction {
  deviceIdOrEntity: string;
  label: string;
  action: string;
  params?: Record<string, unknown>;
}

export interface SmartHomeScene {
  id: string;
  presetKey?: 'morning' | 'evening' | 'away' | 'custom';
  name: string;
  description: string;
  actions: SmartHomeSceneAction[];
  lastRunAt?: string | null;
  lastUndoAvailable?: boolean;
  lastRunSummary?: string;
  createdAt: string;
}

export interface SmartPlugEnergyReading {
  id: string;
  deviceId: string;
  deviceName: string;
  watts: number;
  dailyKwh: number;
  monthlyProjectedKwh: number;
  dailyCostHuf: number;
  monthlyProjectedCostHuf: number;
  recordedAt: string;
}

export interface PresenceAutomationRule {
  id: string;
  personLabel: string;
  phoneMacOrIp: string;
  currentlyHome: boolean;
  lastSeenAt: string | null;
  onArriveAction: string;
  onLeaveAction: string;
  lastTriggeredAt?: string | null;
  lastTriggeredTransition?: 'arrived' | 'departed' | null;
}

export interface ClimateScheduleProfile {
  id: string;
  room: string;
  targetTempC: number;
  currentTempC: number;
  targetTimeHHMM: string;
  learnedSlopeCPerHour: number;
  preheatMinutesNeeded: number;
  recommendedStartHHMM: string;
  historyCycles: Array<{ startTempC: number; endTempC: number; durationMin: number; recordedAt: string }>;
  updatedAt: string;
}

export interface OpeningSensorAlert {
  id: string;
  sensorName: string;
  room: string;
  kind: 'window' | 'door';
  isOpen: boolean;
  openSinceIso: string | null;
  openMinutes: number;
  heatingActive: boolean;
  alertSeverity: 'ok' | 'warning' | 'critical';
  message: string;
  checkedAt: string;
}

export interface IrrigationZoneConfig {
  id: string;
  name: string;
  entityOrAdapterId: string;
  durationMinutes: number;
  skipRainProbabilityPct: number;
  skipBelowTempC: number;
  lastDecision?: 'watered' | 'skipped_rain' | 'skipped_frost' | 'dry_run';
  lastDecisionReason?: string;
  lastRunAt?: string | null;
}

export interface UtilityMeterAnomaly {
  id: string;
  meterType: 'water' | 'gas' | 'electricity';
  meterLabel: string;
  currentReading: number;
  unit: string;
  baselineHourlyRate: number;
  observedHourlyRate: number;
  continuousNightFlowHours: number;
  anomalyDetected: boolean;
  severity: 'normal' | 'warning' | 'critical';
  diagnosis: string;
  checkedAt: string;
}

export interface SeasonalVacationPlan {
  id: string;
  name: string;
  enabled: boolean;
  startHour: number;
  endHour: number;
  entityOrDeviceIds: string[];
  generatedSchedule: Array<{ entityOrDeviceId: string; onHHMM: string; offHHMM: string; jitterMin: number }>;
  updatedAt: string;
}

export interface SpeakerAnnouncementLog {
  id: string;
  text: string;
  speakerTarget: string;
  channel: 'host_speaker' | 'ha_tts' | 'dry_run';
  ok: boolean;
  detail: string;
  createdAt: string;
}

export interface CameraEventSummary {
  id: string;
  cameraName: string;
  cameraId: string;
  detectedLabel: 'person' | 'vehicle' | 'animal' | 'motion' | 'package' | 'unknown';
  confidencePct: number;
  summaryText: string;
  localOnly: boolean;
  cloudUploadBlocked: boolean;
  allowCloudSummary: boolean;
  capturedAt: string;
}

/** Batch 04 — D) Hálózat és eszközök (F031–F040) */
export interface DeviceLifecycleEvent {
  id: string;
  deviceId: string;
  ip: string;
  mac: string;
  hostname?: string;
  transition: 'appeared' | 'online' | 'offline' | 'watched' | 'block_requested' | 'blocked';
  detail: string;
  timestamp: string;
}

export interface WatchedDeviceEntry {
  id: string;
  deviceId: string;
  ip: string;
  mac: string;
  label: string;
  watchStatus: 'under_watch' | 'trusted' | 'block_pending_approval' | 'blocked_via_router';
  approvalId?: string;
  routerDeviceId?: string;
  markedAt: string;
  notes?: string;
}

export interface LanSpeedtestTrendRecord {
  id: string;
  pingMs: number;
  downloadMbps: number;
  uploadMbps: number;
  source: 'speedtest_cli' | 'curl_probe' | 'simulated_local';
  trendDirection: 'up' | 'stable' | 'down';
  checkedAt: string;
}

export interface InternalServiceCheckTarget {
  id: string;
  name: string;
  host: string;
  port?: number;
  checkKind: 'dns' | 'tcp_ping' | 'http_local';
  status: 'up' | 'down' | 'unknown';
  latencyMs: number | null;
  consecutiveFailures: number;
  lastCheckedAt: string | null;
  lastError?: string;
}

export interface RouterAdapterSnapshot {
  id: string;
  routerKind: 'openwrt' | 'unifi' | 'mikrotik';
  routerName: string;
  routerIp: string;
  clientsCount: number;
  clients: Array<{ hostname: string; ip: string; mac: string; rxMbps: number; txMbps: number }>;
  totalRxMbps: number;
  totalTxMbps: number;
  sourceNote: string;
  fetchedAt: string;
}

export interface WakeOnLanSchedule {
  id: string;
  name: string;
  mac: string;
  broadcastIp: string;
  cronOrTimeHHMM: string;
  enabled: boolean;
  machineState: 'awake' | 'sleeping' | 'unknown';
  lastWokenAt?: string | null;
}

export interface LanPortAuditRecord {
  id: string;
  targetHost: string;
  scannedPorts: number[];
  openPorts: Array<{ port: number; service: string; warningNote?: string }>;
  summary: string;
  readOnlyAudit: true;
  scannedAt: string;
}

export interface DeviceGroupRecord {
  id: string;
  name: string;
  tags: string[];
  deviceIds: string[];
  colorToken?: string;
  createdAt: string;
}

export interface SnmpMetricSample {
  id: string;
  deviceId: string;
  host: string;
  cpuPct: number;
  tempC: number | null;
  rxKbps: number;
  txKbps: number;
  readOnlyVerified: true;
  oidSource: string;
  sampledAt: string;
}

export interface PrinterNasHealthReport {
  id: string;
  deviceKind: 'printer' | 'nas';
  deviceName: string;
  host: string;
  status: 'healthy' | 'warning' | 'critical';
  tonerOrInkPct?: number | null;
  pageCounter?: number | null;
  smartHealthOk?: boolean | null;
  volumes?: Array<{ name: string; usedPct: number; freeGb: number }>;
  alerts: string[];
  checkedAt: string;
}

/** Batch 04 — J) Kommunikáció (F091–F100) */
export type NotificationSeverity = 'info' | 'warning' | 'critical' | 'emergency';
export type NotificationTargetChannel = 'telegram' | 'email' | 'matrix' | 'discord' | 'slack' | 'push' | 'digest';

export interface TelegramTopicRoute {
  id: string;
  topicName: string;
  category: 'alerts' | 'reports' | 'approvals' | 'smarthome' | 'custom';
  messageThreadId: number;
  chatIdOverride?: string;
  enabled: boolean;
}

export interface TelegramQuickButton {
  id: string;
  label: string;
  callbackCommand: string;
  row: number;
  enabled: boolean;
}

export interface ScheduledDailyDigestConfig {
  enabled: boolean;
  recipientEmail: string;
  sendTimeHHMM: string;
  includeSections: Array<'kanban' | 'health' | 'costs' | 'alerts' | 'smarthome'>;
  lastSentAt?: string | null;
  lastStatus?: string;
}

export interface NotificationQueueItem {
  id: string;
  title: string;
  body: string;
  severity: NotificationSeverity;
  targetChannel: NotificationTargetChannel;
  heldByQuietHours: boolean;
  dispatched: boolean;
  dispatchedAt?: string | null;
  dispatchDetail?: string;
  createdAt: string;
}

export interface VoiceToTaskRecord {
  id: string;
  source: 'telegram_voice' | 'web_audio' | 'manual_transcript';
  transcript: string;
  detectedLanguage: 'hu' | 'en' | 'de' | 'other';
  extractedTitle: string;
  createdKanbanId?: string;
  createdAt: string;
}

export interface CalendarInviteRecord {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  location?: string;
  attendeeEmail?: string;
  icsPayload: string;
  status: 'parsed' | 'draft' | 'sent' | 'blocked_switch';
  createdAt: string;
}

export interface ChannelRoutingRule {
  id: string;
  name: string;
  minSeverity: NotificationSeverity;
  channels: NotificationTargetChannel[];
  enabled: boolean;
  bypassQuietHoursOnEmergency: boolean;
}

/** Batch 05 — G) Fejlesztői eszközök (F061–F070) */
export interface DevCodeReviewRun {
  id: string;
  title: string;
  targetLabel: string;
  sandboxStatus: 'docker_no_network' | 'bwrap_sandbox' | 'unavailable';
  sandboxCode?: string;
  sandboxError?: string | null;
  staticFindings: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low';
    fileOrLine: string;
    message: string;
  }>;
  aiSummary?: string | null;
  linesAdded: number;
  linesRemoved: number;
  untrustedExternal: true;
  createdAt: string;
}

export interface DevTestRunRecord {
  id: string;
  command: string;
  scope: string;
  passed: boolean;
  exitCode: number;
  durationMs: number;
  outputPreview: string;
  explanation?: string | null;
  suggestedFix?: string | null;
  createdAt: string;
}

export interface DevLogAnalysisRecord {
  id: string;
  sourceKind: 'journalctl' | 'nginx' | 'syslog' | 'custom';
  totalLines: number;
  errorCount: number;
  warningCount: number;
  anomalies: Array<{
    kind: 'oom' | '5xx_spike' | 'brute_force' | 'service_crash' | 'latency_spike';
    severity: 'critical' | 'high' | 'medium';
    count: number;
    summary: string;
  }>;
  untrustedExternal: true;
  analyzedAt: string;
}

export interface DevSecretScanResult {
  id: string;
  targetLabel: string;
  scannedFilesCount: number;
  findingsCount: number;
  findings: Array<{
    file: string;
    line: number;
    rule: string;
    maskedPreview: string;
    severity: 'critical' | 'high' | 'medium';
  }>;
  scannedAt: string;
}

export interface LocalCiPipeline {
  id: string;
  name: string;
  branch: string;
  commands: string[];
  autoOnPush: boolean;
  enabled: boolean;
  webhookSecretConfigured: boolean;
  lastRunAt?: string | null;
  lastStatus?: 'passed' | 'failed' | 'blocked_host' | 'never';
  lastOutput?: string;
  createdAt: string;
}

/** Batch 05 — K) Napirend és produktivitás (F101–F110) */
export type GtdBucket = 'inbox' | 'next_actions' | 'waiting_for' | 'someday' | 'project';
export type GtdRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export interface GtdTaskItem {
  id: string;
  title: string;
  notes?: string;
  bucket: GtdBucket;
  project?: string;
  priority: 'low' | 'medium' | 'high';
  dueAt?: string | null;
  recurrence: GtdRecurrence;
  status: 'open' | 'done';
  source: 'ui' | 'telegram' | 'meeting' | 'idea';
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PomodoroTimerSession {
  id: string;
  taskTitle: string;
  project?: string;
  workMinutes: number;
  elapsedMinutes: number;
  status: 'running' | 'completed' | 'aborted';
  startedAt: string;
  endedAt?: string | null;
}

export interface WeeklyReviewSnapshot {
  id: string;
  weekStartIso: string;
  completedTasks: number;
  totalFocusMinutes: number;
  activeHabitStreaks: number;
  upcomingEventsCount: number;
  top3Priorities: string[];
  summaryText: string;
  createdAt: string;
}

/** Batch 05 — L) Pénzügy (F111–F120, helyi-első, nem tanácsadás) */
export interface FinanceEntry {
  id: string;
  kind: 'expense' | 'income';
  date: string;
  merchantOrSource: string;
  description: string;
  category: string;
  amountHuf: number;
  currency: string;
  originalAmount?: number;
  vatRatePct?: number;
  source: 'manual' | 'csv' | 'receipt_ocr';
  createdAt: string;
}

export interface UtilityBillReminder {
  id: string;
  title: string;
  provider: string;
  category: 'Áram' | 'Gáz' | 'Víz' | 'Internet' | 'Közös költség' | 'Egyéb';
  amountHuf: number;
  dueDate: string;
  recurrence: 'monthly' | 'quarterly' | 'once';
  paid: boolean;
  paidAt?: string | null;
  reminderDaysBefore: number;
  createdAt: string;
}

export interface MonthlyBudgetCap {
  id: string;
  category: string;
  monthYYYYMM: string;
  monthlyLimitHuf: number;
  warnAtPct: number;
  createdAt: string;
}

export interface CurrencyWatchAlert {
  id: string;
  pair: string;
  baseCurrency: 'EUR' | 'USD' | 'CHF' | 'GBP';
  targetHuf: number;
  direction: 'below' | 'above';
  lastRate?: number | null;
  triggered: boolean;
  triggeredAt?: string | null;
  createdAt: string;
}

export interface ReceiptOcrRecord {
  id: string;
  filenameOrLabel: string;
  merchant: string;
  date: string;
  totalHuf: number;
  vatHuf?: number | null;
  category: string;
  lineItems: string[];
  engine: 'tesseract_local' | 'hu_structured_parser';
  rawMaskedText: string;
  localOnly: true;
  createdAt: string;
}

export interface TaxReceiptChecklistItem {
  id: string;
  taxYear: number;
  title: string;
  category: 'SZJA kedvezmény' | 'Egészségpénztár' | 'Nyugdíjpénztár' | 'Vállalkozási költség' | 'Egyéb bizonylat';
  amountHuf: number;
  hasDocument: boolean;
  notes?: string;
  createdAt: string;
}

/** Batch 06 — M) Egészség és életmód (F121–F130, helyi-első, NEM orvosi tanácsadás) */
export interface HealthMedicationLogEntry {
  id: string;
  reminderId: string;
  name: string;
  dosage: string;
  status: 'taken' | 'skipped';
  loggedAt: string;
}

export interface HealthSleepStepRecord {
  id: string;
  date: string;
  steps: number;
  sleepHours: number;
  sleepQualityPct: number;
  restingHrBpm?: number;
  source: 'apple_csv' | 'google_fit' | 'manual_import';
  createdAt: string;
}

export interface HydrationMealEntry {
  id: string;
  date: string;
  kind: 'water' | 'meal';
  label: string;
  waterMl: number;
  caloriesKcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  notes?: string;
  createdAt: string;
}

export interface WorkoutLogItem {
  id: string;
  date: string;
  activityType: 'futás' | 'kerékpár' | 'erősítés' | 'séta' | 'jóga' | 'úszás' | 'egyéb';
  durationMin: number;
  distanceKm?: number;
  caloriesBurned?: number;
  intensity: 'low' | 'moderate' | 'high';
  notes?: string;
  createdAt: string;
}

export interface HealthRecipeIngredient {
  name: string;
  qty: string;
  unit: string;
}

export interface HealthRecipeItem {
  id: string;
  title: string;
  prepTimeMin: number;
  servings: number;
  tags: string[];
  ingredients: HealthRecipeIngredient[];
  steps: string[];
  createdAt: string;
}

export interface FridgeInventoryItem {
  id: string;
  name: string;
  qty: string;
  unit: string;
  category: 'tejtermék' | 'zöldség-gyümölcs' | 'hús-hal' | 'pékáru' | 'kamra' | 'egyéb';
  expiresAt: string;
  opened?: boolean;
  updatedAt: string;
}

export interface AirQualityPollenSnapshot {
  id: string;
  location: string;
  aqiEu: number;
  pm25: number;
  pm10: number;
  birchPollen: number;
  grassPollen: number;
  ragweedPollen: number;
  mugwortPollen: number;
  level: 'good' | 'moderate' | 'poor';
  warningHu: string;
  source: string;
  fetchedAt: string;
}

export interface WellnessMoodEntry {
  id: string;
  date: string;
  moodScore: 1 | 2 | 3 | 4 | 5;
  energyScore: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  note?: string;
  nonDiagnostic: true;
  createdAt: string;
}

/** Batch 06 — N) Tanulás és tartalom (F131–F140) */
export interface LanguagePracticeSession {
  id: string;
  language: 'en' | 'de' | 'es' | 'fr';
  cefrLevel: 'A2' | 'B1' | 'B2' | 'C1';
  scenario: string;
  turns: Array<{ role: 'user' | 'tutor'; text: string; correction?: string; ts: string }>;
  updatedAt: string;
}

export interface ContentSummaryRecord {
  id: string;
  url?: string;
  title: string;
  kind: 'article' | 'video' | 'text';
  summaryMarkdown: string;
  keyTakeaways: string[];
  untrustedExternal: true;
  createdAt: string;
}

export interface ReadingListItem {
  id: string;
  title: string;
  url?: string;
  kind: 'article' | 'book' | 'video' | 'paper';
  status: 'to_read' | 'reading' | 'finished';
  progressPct: number;
  notes?: string;
  updatedAt: string;
}

export interface NoteQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface NoteQuizRecord {
  id: string;
  title: string;
  sourceLabel: string;
  questions: NoteQuizQuestion[];
  lastScorePct?: number;
  lastAttemptAt?: string;
  createdAt: string;
}

export interface ConceptExplanationRecord {
  id: string;
  topic: string;
  simpleMarkdown: string;
  expertMarkdown: string;
  analogies: string[];
  usedAi: boolean;
  createdAt: string;
}

export interface ResearchDossierRecord {
  id: string;
  title: string;
  question: string;
  sources: Array<{ id: string; label: string; url?: string; excerpt: string; addedAt: string }>;
  synthesisMarkdown: string;
  openQuestions: string[];
  updatedAt: string;
}

export interface TranslationDraftRecord {
  id: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  appliedGlossaryTerms: string[];
  usedAi: boolean;
  createdAt: string;
}

export interface LearningPlanRecord {
  id: string;
  goal: string;
  targetSkill: string;
  weeklyHours: number;
  milestones: Array<{ id: string; week: number; title: string; tasks: string[]; done: boolean }>;
  createdAt: string;
}

/** Batch 06 — O) Média és kreatív (F141–F150) */
export interface VoiceNoteTranscriptRecord {
  id: string;
  label: string;
  engine: string;
  localOnly: boolean;
  transcript: string;
  summaryMarkdown: string;
  chapters: Array<{ timestamp: string; title: string }>;
  createdAt: string;
}

export interface ImageCaptionRecord {
  id: string;
  label: string;
  modelOrEngine: string;
  altText: string;
  detailedDescription: string;
  tags: string[];
  localOnly: boolean;
  createdAt: string;
}

export interface PhotoOrganizeReport {
  id: string;
  scannedRoot: string;
  totalFiles: number;
  duplicateGroups: Array<{ sha256: string; sizeBytes: number; files: string[] }>;
  dateBuckets: Record<string, number>;
  dryRun: boolean;
  createdAt: string;
}

export interface PlaylistSuggestionRecord {
  id: string;
  mood: string;
  activity: string;
  tracks: Array<{ title: string; artist: string; bpmHint: number; reason: string }>;
  m3uText: string;
  createdAt: string;
}

export interface PresentationOutlineRecord {
  id: string;
  topic: string;
  audience: string;
  slideCount: number;
  slides: Array<{ index: number; title: string; bullets: string[]; speakerNotes: string }>;
  markdownMarp: string;
  createdAt: string;
}

export interface GreetingCardRecord {
  id: string;
  occasion: string;
  recipient: string;
  sender: string;
  message: string;
  palette: 'warm_gold' | 'emerald_pine' | 'royal_indigo' | 'rose_blush';
  svgDataUrl: string;
  createdAt: string;
}

export interface CreativeWritingDraftRecord {
  id: string;
  template: 'blog' | 'newsletter' | 'product_desc' | 'story' | 'formal_letter';
  topic: string;
  tone: string;
  contentMarkdown: string;
  wordCount: number;
  usedAi: boolean;
  createdAt: string;
}

/** Batch 07 — P) Utazás és helyi (Magyarország, F151–F160) */
export interface TravelWeatherForecastDay {
  date: string;
  minC: number;
  maxC: number;
  precipProbPct: number;
  windKmh: number;
  summary: string;
}

export interface TravelWeatherAlertItem {
  severity: 'info' | 'yellow' | 'orange' | 'red';
  title: string;
  message: string;
}

export interface TravelWeatherAlert {
  id: string;
  city: string;
  lat: number;
  lon: number;
  conditionSummary: string;
  currentTempC: number;
  forecast7d: TravelWeatherForecastDay[];
  alerts: TravelWeatherAlertItem[];
  source: 'open-meteo' | 'offline-cache';
  fetchedAt: string;
}

export interface TransitWatchItem {
  id: string;
  operator: 'MAV' | 'BKK' | 'Volan';
  lineOrTrain: string;
  routeLabel: string;
  scheduledTime: string;
  expectedDelayMin: number;
  status: 'on_time' | 'delayed' | 'canceled' | 'offline_fallback';
  sourceUrl?: string;
  note?: string;
  updatedAt: string;
}

export interface TravelRouteSuggestion {
  id: string;
  origin: string;
  destination: string;
  mode: 'car' | 'rail' | 'transit' | 'bike';
  distanceKm: number;
  baseMinutes: number;
  bufferMinutes: number;
  totalMinutes: number;
  targetArrivalAt: string;
  recommendedDepartureAt: string;
  summary: string;
  createdAt: string;
}

export interface FuelPriceWatchRecord {
  id: string;
  fuel95Huf: number;
  dieselHuf: number;
  fuel100Huf?: number;
  stationLabel: string;
  source: string;
  trendDelta95Huf: number;
  recordedAt: string;
}

export interface TripPackingChecklistItem {
  id: string;
  label: string;
  category: string;
  packed: boolean;
}

export interface TripPackingChecklist {
  id: string;
  tripTitle: string;
  destination: string;
  departureDate: string;
  checkInAt?: string;
  checkInDone: boolean;
  items: TripPackingChecklistItem[];
  createdAt: string;
}

export interface LocalEventItem {
  id: string;
  title: string;
  city: string;
  startsAt: string;
  venue: string;
  category: string;
  sourceUrl?: string;
  isPublicSource: boolean;
  addedToCalendar: boolean;
  createdAt: string;
}

export interface TripCostSplitExpense {
  id: string;
  payer: string;
  amount: number;
  description: string;
  sharedWith: string[];
  createdAt: string;
}

export interface TripCostSplitGroup {
  id: string;
  title: string;
  currency: 'HUF' | 'EUR';
  participants: string[];
  expenses: TripCostSplitExpense[];
  createdAt: string;
}

/** Batch 07 — Q) Család és otthoni szervezés (F161–F170) */
export type FamilyMemberRole = 'owner' | 'adult' | 'kid' | 'guest';

export interface FamilyCalendarTask {
  id: string;
  title: string;
  category: 'event' | 'chore' | 'appointment';
  date: string;
  timeHHMM?: string;
  assignedTo: string;
  rotationGroup?: string[];
  recurringWeekly?: boolean;
  visibility: 'all' | 'adults_only' | 'owner_only';
  done: boolean;
  createdAt: string;
}

export interface HomeworkScheduleItem {
  id: string;
  studentName: string;
  subject: string;
  title: string;
  weekday: 'Hétfő' | 'Kedd' | 'Szerda' | 'Csütörtök' | 'Péntek' | 'Hétvége';
  dueDate: string;
  remindTimeHHMM: string;
  done: boolean;
  createdAt: string;
}

export interface ApplianceMaintenanceLog {
  id: string;
  applianceName: string;
  brandModel?: string;
  room: string;
  lastServicedAt: string;
  intervalDays: number;
  nextDueAt: string;
  notes?: string;
  updatedAt: string;
}

export interface PetCareLogEntry {
  id: string;
  petName: string;
  species: string;
  entryKind: 'vaccination' | 'feeding' | 'medication' | 'vet' | 'weight';
  title: string;
  date: string;
  nextDueAt?: string;
  dosageOrAmount?: string;
  weightKg?: number;
  notes?: string;
  createdAt: string;
}

export interface GiftIdeaEntry {
  id: string;
  text: string;
  bought: boolean;
}

export interface GiftBirthdayReminder {
  id: string;
  personName: string;
  occasion: 'birthday' | 'nameday' | 'anniversary' | 'holiday';
  eventDateMMdd: string;
  nextEventDate: string;
  budgetHuf?: number;
  ideas: GiftIdeaEntry[];
  notes?: string;
  createdAt: string;
}

export interface RoomQrInventoryItem {
  id: string;
  room: string;
  itemName: string;
  category: string;
  serialOrNotes?: string;
  estimatedValueHuf?: number;
  qrCodeId: string;
  qrSvgDataUrl: string;
  updatedAt: string;
}

export interface WarrantyTrackerItem {
  id: string;
  productName: string;
  vendor?: string;
  purchasedAt: string;
  expiresAt: string;
  alertDaysBefore: number;
  receiptRef?: string;
  serialNumber?: string;
  notes?: string;
  createdAt: string;
}

export interface HouseholdChecklistRecord {
  id: string;
  title: string;
  kind: 'moving' | 'utility_transfer' | 'seasonal_clean' | 'emergency';
  items: Array<{ id: string; text: string; done: boolean }>;
  createdAt: string;
}

export interface FamilyRoleProfile {
  id: string;
  displayName: string;
  role: FamilyMemberRole;
  pinRequired: boolean;
  allowedSections: string[];
  hideSensitiveFinanceAndDocs: boolean;
  createdAt: string;
}

/** Batch 07 — R) Vállalkozás / NovaRent (F171–F180) */
export interface BusinessQuoteInvoiceLine {
  description: string;
  qty: number;
  unitPriceNetHuf: number;
  vatRatePct: number;
}

export interface BusinessQuoteInvoice {
  id: string;
  docKind: 'quote' | 'invoice';
  docNumber: string;
  clientId?: string;
  clientName: string;
  clientAddress?: string;
  clientTaxId?: string;
  issueDate: string;
  dueDate: string;
  status: 'draft' | 'sent' | 'paid' | 'canceled';
  currency: 'HUF' | 'EUR';
  items: BusinessQuoteInvoiceLine[];
  netTotalHuf: number;
  vatTotalHuf: number;
  grossTotalHuf: number;
  notes?: string;
  createdAt: string;
}

export interface BusinessContractRecord {
  id: string;
  title: string;
  counterparty: string;
  contractKind: 'rental' | 'service' | 'supplier' | 'nda';
  startDate: string;
  endDate: string;
  noticeDaysBefore: number;
  autoRenew: boolean;
  monthlyValueHuf?: number;
  status: 'active' | 'expiring_soon' | 'renewed' | 'terminated';
  notes?: string;
  createdAt: string;
}

export interface RentalAssetItem {
  id: string;
  assetName: string;
  skuOrSerial: string;
  category: string;
  dailyRateHuf: number;
  depositHuf: number;
  status: 'available' | 'rented' | 'maintenance';
  currentRenterName?: string;
  currentRenterPhone?: string;
  rentedOutAt?: string;
  dueReturnAt?: string;
  paidDepositHuf?: number;
  totalRentalsCount: number;
  lastConditionNote?: string;
  updatedAt: string;
}

export interface InventoryStockItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  unitCostHuf?: number;
  location?: string;
  updatedAt: string;
}

export interface SupportReplyDraftRecord {
  id: string;
  channel: 'email' | 'chat' | 'phone_note';
  customerName: string;
  subject: string;
  incomingSummary: string;
  templateKind: 'quote_followup' | 'rental_terms' | 'delay_apology' | 'invoice_reminder' | 'custom';
  draftText: string;
  untrustedExternal: true;
  usedAi: boolean;
  createdAt: string;
}

export interface PublicPriceMonitorItem {
  id: string;
  label: string;
  productUrl: string;
  vendorName: string;
  targetPriceHuf?: number;
  lastObservedPriceHuf?: number;
  lastCurrency: string;
  robotsAllowed: boolean;
  robotsCheckedAt?: string;
  lastStatus: 'ok' | 'robots_blocked' | 'ssrf_blocked' | 'error' | 'pending';
  lastExcerpt?: string;
  lastCheckedAt?: string;
  createdAt: string;
}

export interface MarketingPostDraftRecord {
  id: string;
  campaignTitle: string;
  platform: 'facebook' | 'instagram' | 'linkedin' | 'web_blog' | 'newsletter';
  scheduledFor?: string;
  status: 'draft' | 'scheduled' | 'published';
  headline: string;
  bodyText: string;
  hashtags: string[];
  usedAi: boolean;
  createdAt: string;
}

// ============================================================================
// Batch 08 Interfaces — S (F181–F190), T (F191–F200), W (F221–F230)
// ============================================================================

export interface DataColumnProfile {
  name: string;
  inferredType: 'number' | 'date' | 'string' | 'boolean';
  nonEmptyCount: number;
  nullCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  sum?: number;
  sampleValues: string[];
}

export interface DataDatasetRecord {
  id: string;
  name: string;
  format: 'csv' | 'tsv' | 'spreadsheetml' | 'json';
  rowCount: number;
  columns: string[];
  profiles: DataColumnProfile[];
  sampleRows: Array<Record<string, string>>;
  rawCsv: string;
  lastQuestion?: string;
  lastAnswer?: string;
  cleanedCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DataChartPreset {
  id: string;
  title: string;
  chartType: 'bar' | 'line' | 'area' | 'scatter';
  datasetId?: string;
  xLabel: string;
  yLabel: string;
  points: Array<{ label: string; value: number; secondary?: number }>;
  svgBase64: string;
  createdAt: string;
}

export interface SqlQueryHistoryItem {
  id: string;
  sql: string;
  readOnly: boolean;
  blocked: boolean;
  rowCount: number;
  columns: string[];
  previewRows: Array<Record<string, unknown>>;
  error?: string;
  durationMs: number;
  executedAt: string;
}

export interface ScheduledDataReport {
  id: string;
  title: string;
  sourceKind: 'dataset' | 'sql' | 'kpi';
  sourceRef: string;
  format: 'markdown' | 'csv' | 'html';
  cadence: 'daily' | 'weekly' | 'manual';
  lastOutput: string;
  lastRunAt: string;
  createdAt: string;
}

export interface DataKpiCard {
  id: string;
  title: string;
  valueText: string;
  numericValue?: number;
  unit?: string;
  deltaText?: string;
  trend: 'up' | 'down' | 'flat';
  status: 'nominal' | 'warning' | 'critical';
  sourceLabel: string;
  pinnedToToday: boolean;
  updatedAt: string;
}

export interface DataConnectorConfig {
  id: string;
  name: string;
  kind: 'rest_json' | 'csv_url';
  endpointUrl: string;
  authHeaderName: string;
  vaultSecretKey: string;
  hasSecret: boolean;
  untrustedExternal: true;
  lastStatus: 'ok' | 'ssrf_blocked' | 'allowlist_blocked' | 'offline_or_error' | 'pending';
  lastRowCount: number;
  lastExcerpt?: string;
  lastSyncedAt?: string;
  createdAt: string;
}

export interface PdfJobRecord {
  id: string;
  operation: 'build' | 'merge' | 'split' | 'sign_prep';
  title: string;
  pageCount: number;
  sizeBytes: number;
  sha256: string;
  signerName?: string;
  signatureRole?: string;
  pdfBase64: string;
  createdAt: string;
}

export interface DocumentTemplateItem {
  id: string;
  name: string;
  category: 'contract' | 'quote' | 'letter' | 'receipt' | 'custom';
  bodyMarkdown: string;
  placeholders: string[];
  lastRenderedOutput?: string;
  updatedAt: string;
}

export interface LetterDraftRecord {
  id: string;
  recipient: string;
  subject: string;
  tone: 'formal' | 'friendly' | 'concise' | 'assertive';
  originalText: string;
  rewrittenText: string;
  usedAi: boolean;
  createdAt: string;
}

export interface DocSummaryDiffRecord {
  id: string;
  kind: 'summary' | 'diff';
  title: string;
  summaryText: string;
  addedLines?: number;
  removedLines?: number;
  unchangedLines?: number;
  diffPreview?: Array<{ op: 'equal' | 'add' | 'remove'; text: string }>;
  usedAi: boolean;
  createdAt: string;
}

export interface ArchivedDocumentItem {
  id: string;
  title: string;
  category: string;
  tags: string[];
  contentText: string;
  redactedPreview?: string;
  sha256: string;
  archivedAt: string;
}

export interface BarcodeQrRecord {
  id: string;
  kind: 'qr' | 'ean13' | 'code128';
  payload: string;
  parsedKind?: string;
  parsedFields?: Record<string, string>;
  checksumValid?: boolean;
  svgBase64: string;
  createdAt: string;
}

export interface NoteTemplateItem {
  id: string;
  kind: 'meeting' | 'project' | 'journal';
  title: string;
  renderedMarkdown: string;
  createdAt: string;
}

export interface FolderRuleConfig {
  id: string;
  name: string;
  relativeTargetDir: string;
  extensions: string[];
  keywordFilter?: string;
  destinationSubdir: string;
  dryRunCount: number;
  lastMatchedFiles: string[];
  updatedAt: string;
}

export type IntegrationKind =
  | 'home_assistant'
  | 'mqtt'
  | 'zigbee2mqtt'
  | 'caldav_ics'
  | 'webdav_nextcloud'
  | 'immich'
  | 'paperless_ngx'
  | 'media_server'
  | 'dns_filter'
  | 'prometheus_monitoring';

export interface IntegrationEndpointConfig {
  id: string;
  kind: IntegrationKind;
  name: string;
  baseUrl: string;
  username?: string;
  vaultSecretKey: string;
  hasSecret: boolean;
  readOnlyDefault: boolean;
  enabled: boolean;
  lastStatus: 'connected' | 'offline_fallback' | 'ssrf_blocked' | 'unconfigured';
  lastCheckedAt?: string;
  lastNote?: string;
  updatedAt: string;
}

export interface MqttTopicMessage {
  id: string;
  topic: string;
  payload: string;
  qos: 0 | 1 | 2;
  retained: boolean;
  untrustedExternal: true;
  receivedAt: string;
}

export interface MqttTriggerBinding {
  id: string;
  name: string;
  topicPattern: string;
  payloadContains?: string;
  targetRuleName: string;
  enabled: boolean;
  triggeredCount: number;
  lastTriggeredAt?: string;
}

export interface ZigbeeDeviceItem {
  id: string;
  ieeeAddress: string;
  friendlyName: string;
  model: string;
  lqi: number;
  batteryPct?: number;
  firmwareVersion?: string;
  available: boolean;
  lastSeenAt: string;
}

export interface CaldavEventRecord {
  id: string;
  uid: string;
  summary: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
  sourceName: string;
  untrustedExternal: true;
}

export interface WebdavFileItem {
  id: string;
  path: string;
  displayName: string;
  sizeBytes: number;
  contentType: string;
  isCollection: boolean;
  lastModified?: string;
}

export interface ImmichAssetItem {
  id: string;
  fileName: string;
  albumName: string;
  smartTags: string[];
  takenAt: string;
  city?: string;
  assetType: 'image' | 'video';
}

export interface PaperlessDocItem {
  id: string;
  title: string;
  correspondent: string;
  tags: string[];
  createdDate: string;
  ocrExcerpt: string;
  piiRedactedExcerpt: string;
  untrustedExternal: true;
}

export interface MediaServerSession {
  id: string;
  serverKind: 'jellyfin' | 'plex';
  libraryName: string;
  itemTitle: string;
  userName: string;
  state: 'playing' | 'paused' | 'idle';
  progressPct: number;
  updatedAt: string;
}

export interface DnsFilterStats {
  provider: 'adguard' | 'pihole';
  totalQueries24h: number;
  blockedQueries24h: number;
  blockedPct: number;
  protectionEnabled: boolean;
  pausedUntil?: string | null;
  topBlockedDomains: Array<{ domain: string; count: number }>;
  updatedAt: string;
}

export interface MonitoringMetricTarget {
  id: string;
  kind: 'prometheus' | 'uptime_kuma' | 'grafana';
  name: string;
  endpointUrl: string;
  status: 'up' | 'degraded' | 'down' | 'offline_fallback';
  activeAlerts: number;
  parsedMetrics: Array<{ name: string; labels: string; value: number }>;
  lastScrapedAt: string;
}

// ============================================================================
// Batch 09 Interfaces — X (F231–F240), Y (F241–F250), Z (F251–F260)
// ============================================================================

/** F236: Agent responsibility / permission matrix */
export interface AgentResponsibilityPermissions {
  memoryRead: boolean;
  memoryWrite: boolean;
  webSearch: boolean;
  mcpCall: boolean;
  hostExec: boolean;
  externalWrite: boolean;
  piiAccess: boolean;
}

/** F231: Reusable Agent Role Template */
export interface AgentRoleTemplate {
  id: string;
  key: string;
  name: string;
  roleTitle: string;
  description: string;
  defaultSystemPrompt: string;
  recommendedProvider: ProviderId;
  toneProfileId?: string;
  permissions: AgentResponsibilityPermissions;
  builtIn: boolean;
  createdAt: string;
}

/** F232: Preconfigured Agent Team Template */
export interface AgentTeamTemplate {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  members: Array<{
    name: string;
    roleTemplateKey: string;
    roleTitle: string;
    systemPrompt: string;
    permissions: AgentResponsibilityPermissions;
  }>;
  createdAt: string;
}

/** F233: Structured Agent Debate Mode */
export interface AgentDebateSession {
  id: string;
  topic: string;
  proAgentId: string;
  proAgentName: string;
  contraAgentId: string;
  contraAgentName: string;
  judgeAgentId: string;
  judgeAgentName: string;
  proArgument: string;
  contraArgument: string;
  judgeVerdict: string;
  winningSide: 'pro' | 'contra' | 'balanced';
  confidencePct: number;
  usedAi: boolean;
  createdAt: string;
}

/** F234: Agent Tone & Style Profile */
export interface AgentToneProfile {
  id: string;
  name: string;
  formality: 'casual' | 'balanced' | 'formal';
  conciseness: 'brief' | 'standard' | 'detailed';
  styleGuidance: string;
  builtIn: boolean;
  createdAt: string;
}

/** F235: Agent Performance Card */
export interface AgentPerformanceCard {
  agentId: string;
  agentName: string;
  role: string;
  active: boolean;
  totalRuns: number;
  successRatePct: number;
  avgLatencyMs: number;
  dailySpendUsd: number;
  dailyBudgetUsd: number;
  benchmarkScore: number | null;
  lastActiveAt: string | null;
}

/** F237: Structured Agent Handoff Protocol */
export interface AgentHandoffProtocolRecord {
  id: string;
  fromAgentId: string;
  fromAgentName: string;
  toAgentId: string;
  toAgentName: string;
  taskTitle: string;
  objective: string;
  inputsSummary: string;
  expectedOutputs: string[];
  constraints: string[];
  secretsRedactedCount: number;
  status: 'handed_off' | 'acknowledged' | 'completed';
  createdAt: string;
}

/** F238: Simulated Sandbox Test Run for Agents */
export interface AgentSandboxTestRun {
  id: string;
  agentId: string;
  agentName: string;
  scenarioPrompt: string;
  simulatedOutput: string;
  policyChecks: Array<{ check: string; passed: boolean; detail: string }>;
  overallPassed: boolean;
  durationMs: number;
  createdAt: string;
}

/** F239: Secret-stripped Agent Export/Import Bundle */
export interface SanitizedAgentBundle {
  format: 'NOVASWARM-AGENT-BUNDLE-V1';
  exportedAt: string;
  agent: {
    name: string;
    role: string;
    systemPrompt: string;
    providerId: ProviderId;
    modelId: string;
    webSearchEnabled: boolean;
    hostExecutionEnabled: boolean;
    roleTemplateKey?: string;
    toneProfileId?: string;
    responsibilityMatrix?: AgentResponsibilityPermissions;
    allowedMcpIds?: string[];
  };
  secretsStripped: true;
  strippedFields: string[];
}

/** F240: Community Agent Template Import Record */
export interface CommunityAgentImportRecord {
  id: string;
  sourceUrl: string;
  whitelisted: boolean;
  status: 'imported' | 'blocked_untrusted' | 'blocked_ssrf' | 'error';
  importedTemplateName?: string;
  note: string;
  checkedAt: string;
}

/** F241: Personal Data Inventory Item */
export interface DataInventoryEntry {
  category: string;
  storePathOrSource: string;
  recordCount: number;
  estimatedBytes: number;
  containsPii: boolean;
  encryptedAtRest: boolean;
  retentionPolicyNote: string;
}

/** F242: Right-to-be-Forgotten Wipe Record */
export interface PrivacyForgetRun {
  id: string;
  subjectQuery: string;
  dryRun: boolean;
  matchedMemories: number;
  matchedFacts: number;
  matchedCrmOrContacts: number;
  matchedArchivedDocs: number;
  removedTotal: number;
  auditChainPreserved: true;
  auditChainValidAfter: boolean;
  executedAt: string;
}

/** F243: Inbound PII Detection Result */
export interface InboundPiiScanResult {
  hasPii: boolean;
  totalRedacted: number;
  findings: Array<{ kind: string; count: number }>;
  maskedText: string;
}

/** F244: Data Retention Policy Rule */
export interface PrivacyRetentionRule {
  id: string;
  category: 'messages' | 'routed_calls' | 'archived_docs' | 'memories_low_salience' | 'access_logs';
  label: string;
  maxAgeDays: number;
  enabled: boolean;
  lastAppliedAt?: string | null;
  lastPurgedCount?: number;
}

/** F245: Personal Data Access Log Entry */
export interface PrivacyAccessLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  dataCategory: string;
  action: 'read' | 'export' | 'mask' | 'forget' | 'decrypt' | 'outbound_check';
  summary: string;
  localOnlyEnforced: boolean;
}

/** F246: Outbound Data Egress Audit Item */
export interface OutboundDataAuditItem {
  targetType: 'llm_provider' | 'connector' | 'webhook';
  name: string;
  providerOrHost: string;
  dataScope: string;
  piiProtectionMode: 'blocked_local_only' | 'masked_before_send' | 'standard';
  recentCallsCount: number;
  estimatedBytesSent: number;
}

/** F248: Vault Encrypted Folder / Volume */
export interface VaultEncryptedFolder {
  id: string;
  name: string;
  description: string;
  cipherAlgorithm: 'aes-256-gcm';
  saltHex: string;
  ivHex: string;
  authTagHex: string;
  ciphertextBase64: string;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

/** F249: Password-Protected Export Record */
export interface PasswordProtectedExportRecord {
  id: string;
  label: string;
  includedScopes: string[];
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

/** F251: Habit-to-Rule Automation Suggestion */
export interface HabitRuleSuggestion {
  id: string;
  patternTitle: string;
  observedTrigger: string;
  occurrencesCount: number;
  proposedCondition: string;
  proposedAction: string;
  confidencePct: number;
  status: 'pending' | 'accepted' | 'dismissed';
  createdRuleId?: string;
  createdAt: string;
}

/** F252: Self-Healing Rule Diagnostic Proposal */
export interface SelfHealingRuleProposal {
  id: string;
  ruleId: string;
  ruleName: string;
  detectedIssue: string;
  proposedFixSummary: string;
  patchPreview: {
    actionTarget?: string;
    thresholdValue?: number;
    maxRunsPerHour?: number;
    enabled?: boolean;
  };
  status: 'open' | 'applied' | 'dismissed';
  createdAt: string;
  appliedAt?: string;
}

/** F253: Experiment Mode A/B Variant Run */
export interface AutonomyExperimentRun {
  id: string;
  name: string;
  taskPrompt: string;
  variantA: { label: string; modelOrPrompt: string; latencyMs: number; score: number; outputExcerpt: string };
  variantB: { label: string; modelOrPrompt: string; latencyMs: number; score: number; outputExcerpt: string };
  winner: 'A' | 'B' | 'tie';
  rationale: string;
  usedAi: boolean;
  createdAt: string;
}

/** F254: Action Plan Preview Before Heavy Operations */
export interface ActionPlanPreview {
  id: string;
  operationTitle: string;
  scope: string;
  steps: Array<{ order: number; action: string; reversible: boolean; risk: 'low' | 'medium' | 'high' }>;
  estimatedDurationSec: number;
  estimatedCostUsd: number;
  overallRisk: 'low' | 'medium' | 'high';
  approvedToExecute: boolean;
  createdAt: string;
}

/** F255: Risk-Based Post-Action Alert in Full Autonomy Mode */
export interface RiskPostActionAlert {
  id: string;
  actionSummary: string;
  riskLevel: 'medium' | 'high' | 'critical';
  autonomyModeAtExecution: 'safe' | 'autonomous' | 'full';
  executionDecision: 'pre_approval_required' | 'executed_with_post_alert';
  acknowledged: boolean;
  createdAt: string;
}

/** F256: Daily "Mit tanultál?" Digest */
export interface DailyLessonLearned {
  id: string;
  date: string;
  headline: string;
  lessons: string[];
  mistakesAvoided: string[];
  verifiedWinsCount: number;
  createdAt: string;
}

/** F257: Long-Running Task Checkpoint & Resume */
export interface TaskCheckpointRecord {
  id: string;
  taskName: string;
  currentStepIndex: number;
  totalSteps: number;
  steps: string[];
  statePayloadJson: string;
  status: 'paused_checkpoint' | 'resumed' | 'completed';
  resumedCount: number;
  createdAt: string;
  updatedAt: string;
}

/** F258: Resource-Aware Scheduling Gate Decision */
export interface ResourceScheduleDecision {
  id: string;
  jobName: string;
  estimatedRamMb: number;
  cpuLoadPct: number;
  freeRamMb: number;
  temperatureCelsius: number | null;
  decision: 'run_now' | 'defer';
  reason: string;
  evaluatedAt: string;
}

/** F259: Cost-Efficiency Autopilot Recommendation */
export interface CostEfficiencyAdvice {
  id: string;
  taskCategory: string;
  currentModel: string;
  recommendedModel: string;
  simpleCallsDetected: number;
  estimatedDailySavingsUsd: number;
  rationale: string;
  status: 'open' | 'applied' | 'dismissed';
  createdAt: string;
}

/* ============================================================================
 * Batch 10: AA (F261–F270), AB (F271–F280), AD (F291–F300)
 * ============================================================================ */

/** F261–F263, F268–F270: Local Voice & Speech Profile + Commands */
export interface VoiceSpeechProfile {
  wakeWordEnabled: boolean;
  wakeWordPhrase: string;
  ttsEnabled: boolean;
  ttsHostSpeakerEnabled: boolean;
  continuousVoiceMode: boolean;
  piperTtsBinary: string;
  speed: number;
  pitch: number;
  voiceName: string;
  nightQuietEnabled: boolean;
  nightQuietStart: string;
  nightQuietEnd: string;
  actionFeedbackEnabled: boolean;
  smartHomeWriteEnabled: boolean;
}

/** F264: Voice Command for Smart Home */
export interface VoiceCommandRecord {
  id: string;
  transcript: string;
  wakeWordMatched: boolean;
  intent: 'smart_home_toggle' | 'smart_home_scene' | 'daily_summary' | 'status_query' | 'unknown';
  targetDeviceOrScene: string | null;
  actionTaken: string;
  dryRun: boolean;
  suppressedByQuietHours: boolean;
  spokenReply: string;
  createdAt: string;
}

/** F265: Spoken Daily Summary */
export interface VoiceDailySummaryRecord {
  id: string;
  headline: string;
  spokenText: string;
  durationEstimateSec: number;
  suppressedByQuietHours: boolean;
  hostSpeakerPlayed: boolean;
  engine: string;
  createdAt: string;
}

/** F266: Browser Conversation Turn & Mic Constraints Status */
export interface VoiceConversationTurn {
  id: string;
  userTranscript: string;
  assistantReply: string;
  source: 'browser_mic' | 'text_fallback' | 'offline_whisper';
  engine: string;
  createdAt: string;
}

/** F270: Voice Action Feedback Event */
export interface VoiceFeedbackEvent {
  id: string;
  actionLabel: string;
  cueKind: 'confirm' | 'warning' | 'complete' | 'emergency';
  spokenText: string;
  suppressedByQuietMode: boolean;
  hostSpeakerEngine: string;
  createdAt: string;
}

/** F271 & F278: Expiring Temporary Share Link with QR + Optional Passcode */
export interface ExpiringShareLink {
  id: string;
  token: string;
  kind: 'workspace_file' | 'text_snippet' | 'report_bundle';
  label: string;
  relativePath?: string;
  textContent?: string;
  shareUrl: string;
  qrSvgDataUri: string;
  hasPassword: boolean;
  maxDownloads: number;
  downloadsUsed: number;
  expiresAt: string;
  revoked: boolean;
  createdAt: string;
}

/** F273: Syncthing Integration Status */
export interface SyncthingFolderStatus {
  id: string;
  folderId: string;
  label: string;
  localPath: string;
  syncState: 'idle' | 'syncing' | 'paused' | 'offline_fallback';
  completionPct: number;
  lastSyncedAt: string;
}

/** F274: Download Manager Job */
export interface DownloadJobRecord {
  id: string;
  url: string;
  targetRelativeDir: string;
  savedRelativePath: string | null;
  fileName: string;
  bytesDownloaded: number;
  sha256: string | null;
  status: 'completed' | 'blocked_ssrf' | 'blocked_size' | 'failed';
  detail: string;
  createdAt: string;
}

/** F275: Workspace File Search Result */
export interface WorkspaceFileSearchHit {
  relativePath: string;
  sizeBytes: number;
  matchedBy: 'name' | 'content' | 'both';
  snippet?: string;
}

/** F276: SHA-256 Duplicate File Scan */
export interface DuplicateFileScanResult {
  scannedRoot: string;
  totalFilesScanned: number;
  duplicateGroups: Array<{
    sha256: string;
    sizeBytes: number;
    reclaimableBytes: number;
    files: string[];
  }>;
  dryRun: boolean;
  scannedAt: string;
}

/** F277: Folder Watcher Rule */
export interface FolderWatchRule {
  id: string;
  name: string;
  watchRelativeDir: string;
  filenameGlob: string;
  actionKind: 'notify' | 'tag_memory' | 'auto_summarize' | 'quarantine_check';
  enabled: boolean;
  matchesCount: number;
  lastTriggeredFile?: string;
  lastTriggeredAt?: string;
  createdAt: string;
}

/** F279: Image Upload Processing Result */
export interface ImageProcessResult {
  id: string;
  fileName: string;
  format: 'png' | 'jpeg' | 'svg' | 'webp' | 'unknown';
  width: number | null;
  height: number | null;
  originalBytes: number;
  processedBytes: number;
  exifMetadataStripped: boolean;
  captionSummary: string;
  savedRelativePath: string | null;
  createdAt: string;
}

/** F280: Downloadable Report Bundle */
export interface ReportBundleRecord {
  id: string;
  title: string;
  format: 'markdown' | 'json' | 'html';
  sectionsIncluded: string[];
  sizeBytes: number;
  sha256: string;
  fileName: string;
  previewContent: string;
  createdAt: string;
}

/** F291: Feature Self-Test Registry Entry (F001–F300) */
export interface FeatureTestRegistryItem {
  featureId: string;
  category: string;
  title: string;
  status: 'kesz' | 'reszleges' | 'nincs';
  testId: string;
  testFile: string;
  implementationRefs: string[];
}

/** F292: Chaos Test Run */
export interface ChaosTestRunResult {
  id: string;
  faultKind: 'network_outage' | 'api_key_exhaustion' | 'model_failover' | 'all';
  passedScenarios: number;
  totalScenarios: number;
  scenarios: Array<{
    name: string;
    injectedFault: string;
    expectedRecovery: string;
    observedOutcome: string;
    passed: boolean;
  }>;
  createdAt: string;
}

/** F293: Pi & Host Load Benchmark */
export interface PiBenchmarkRunResult {
  id: string;
  profileLabel: string;
  ramTotalMb: number;
  piLowRamMode: boolean;
  cpuOpsPerSec: number;
  sha256ThroughputMbSec: number;
  stateLookupMicros: number;
  eventBusRoundtripMicros: number;
  durationMs: number;
  passedBudgetGate: boolean;
  createdAt: string;
}

/** F294: UI Regression Snapshot Check */
export interface UiSnapshotCheckResult {
  id: string;
  manifestCount: number;
  componentsCount: number;
  maxClickDepth: number;
  localePhraseCount: number;
  unregisteredComponents: string[];
  xssUnsafeMatches: string[];
  passed: boolean;
  createdAt: string;
}

/** F295: Security CI Suite Report */
export interface SecurityCiReport {
  id: string;
  passedChecks: number;
  totalChecks: number;
  auditChainValid: boolean;
  checks: Array<{
    name: string;
    category: 'ssrf' | 'traversal' | 'injection' | 'pii' | 'tamper' | 'audit';
    passed: boolean;
    detail: string;
  }>;
  createdAt: string;
}

/** F297: Non-Destructive Upgrade Simulation */
export interface UpgradeSimResult {
  id: string;
  sourceSchemaVersion: number;
  targetSchemaVersion: number;
  preservedEntitiesCount: number;
  migrationsCheckedCount: number;
  ok: boolean;
  notes: string[];
  createdAt: string;
}

/** F298: Installer Test Matrix */
export interface InstallerMatrixResult {
  id: string;
  passedCells: number;
  totalCells: number;
  cells: Array<{
    authMode: 'with_password' | 'passwordless_lan';
    archProfile: 'raspberry_pi_2gb_arm64' | 'x64_linux_server';
    port: number;
    passed: boolean;
    checksSummary: string;
  }>;
  createdAt: string;
}

/** F299: Documentation Command Verifier */
export interface DocVerifyResult {
  id: string;
  checkedCommandsCount: number;
  validCommandsCount: number;
  missingCommands: string[];
  items: Array<{
    command: string;
    sourceDoc: string;
    verified: boolean;
    detail: string;
  }>;
  passed: boolean;
  createdAt: string;
}

/** F300: Change-Impact Analyzer */
export interface ChangeImpactResult {
  id: string;
  changedFiles: string[];
  impactedTests: string[];
  impactedFeatureIds: string[];
  impactedModules: string[];
  recommendation: string;
  createdAt: string;
}

// ============================================================
// Kvíz Stúdió (TikTok Live kvíz és interaktív stream motor) — QZ-001+
// ============================================================

export type QuizStatePhase =
  | 'IDLE'
  | 'CONNECTING'
  | 'DEMO'
  | 'ROUND_INTRO'
  | 'QUESTION'
  | 'EVALUATE'
  | 'LEADERBOARD'
  | 'TOPIC_VOTE'
  | 'GENERATING'
  | 'PAUSED';

export type QuizQuestionType = 'multiple_choice' | 'true_false' | 'fill_in';

export type QuizOverlayQuality = 'lite' | 'normal' | 'premium';

export type QuizPowerUpEffect = 'multiplier_2x' | 'multiplier_3x' | 'fifty_fifty' | 'skip_bomb';

export type QuizPowerUpExpiryMode = 'questions' | 'seconds';

export interface QuizQuestion {
  id: string;
  topic: string;
  type: QuizQuestionType;
  text: string;
  /** For multiple_choice: 4 options (A–D). For true_false: ['Igaz', 'Hamis']. For fill_in: []. */
  options: string[];
  /** Canonical answer: 'A'|'B'|'C'|'D' for MC, 'Igaz'|'Hamis' for TF, or exact text for fill_in */
  correctAnswer: string;
  explanation?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  source: 'ai' | 'local_bank' | 'manual';
  createdAt: string;
}

export interface QuizPowerUpRule {
  id: string;
  /** TikTok gift ID (optional exact match) */
  giftId?: string;
  /** Case-insensitive gift name substring match */
  giftName: string;
  effect: QuizPowerUpEffect;
  expiryMode: QuizPowerUpExpiryMode;
  expiryValue: number;
  bonusPointsToSender: number;
  labelHu: string;
  enabled: boolean;
}

export interface QuizActivePowerUp {
  id: string;
  ruleId: string;
  effect: QuizPowerUpEffect;
  labelHu: string;
  triggeredByUsername: string;
  remainingQuestions: number | null;
  expiresAtMs: number | null;
  activatedAtMs: number;
  isDemo: boolean;
}

export interface QuizViewerRecord {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  score: number;
  correctCount: number;
  answeredCount: number;
  totalGiftCoins: number;
  dailyGiftCoins: number;
  lastGiftDay: string | null;
  banned: boolean;
  isDemo: boolean;
  lastSeenAt: string;
}

export interface QuizGiftEvent {
  id: string;
  userId: string;
  username: string;
  giftId: string;
  giftName: string;
  repeatCount: number;
  streakId?: string;
  coins: number;
  effectApplied?: QuizPowerUpEffect | null;
  isDemo: boolean;
  createdAt: string;
}

export interface QuizTopicOption {
  id: string;
  name: string;
  enabled: boolean;
}

export interface QuizEventLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  category: 'state' | 'tiktok' | 'quiz' | 'gift' | 'ai' | 'tts' | 'streamer' | 'moderation' | 'privacy';
  message: string;
  isDemo: boolean;
  createdAt: string;
}

export interface QuizStudioConfig {
  tiktokUsername: string;
  demoMode: boolean;
  questionDurationSec: number;
  evaluateDurationSec: number;
  leaderboardDurationSec: number;
  topicVoteDurationSec: number;
  roundIntroDurationSec: number;
  questionsPerRound: number;
  overlayQuality: QuizOverlayQuality;
  overlayResolution: '1080x1920' | '720x1280';
  overlayToken: string;
  promptTemplate: string;
  allowFreeTextTopicSuggestions: boolean;
  retentionDays: number;
  ttsProvider: 'local' | 'edge_tts_optional' | 'off';
  edgeTtsVoice: 'hu-HU-NoemiNeural' | 'hu-HU-TamasNeural';
  sfxEnabled: boolean;
  rtmpUrlConfigured: boolean;
  rtmpKeyMasked: string;
  powerUpPreset: 'balanced' | 'turbo' | 'chill';
  powerUpRules: QuizPowerUpRule[];
  topics: QuizTopicOption[];
  streamerQualityMode: 'auto' | 'v4l2m2m' | 'x264_ultrafast';
  thermalStopCelsius: number;
  reloadChromiumEveryRounds: number;
}

export interface QuizStreamerTelemetry {
  running: boolean;
  pid: number | null;
  backend: 'native_xvfb' | 'docker' | 'simulated' | 'none';
  fps: number;
  bitrateKbps: number;
  droppedFrames: number;
  cpuPct: number;
  ramMb: number;
  hostRamTotalMb: number;
  lowRamWarning: boolean;
  tempCelsius: number | null;
  uptimeSec: number;
  restartCount: number;
  circuitBreakerOpen: boolean;
  lastError: string | null;
  encoder: string;
  ollamaUnloadedForStream: boolean;
}

export interface QuizOverlaySnapshot {
  phase: QuizStatePhase;
  isDemo: boolean;
  roundNumber: number;
  topic: string;
  questionIndex: number;
  questionsPerRound: number;
  question: {
    id: string;
    type: QuizQuestionType;
    text: string;
    options: string[];
    hiddenOptions: string[];
    correctAnswer: string | null;
    explanation: string | null;
  } | null;
  phaseEndsAtMs: number;
  remainingSec: number;
  activeMultiplier: 1 | 2 | 3;
  activePowerUps: Array<{
    effect: QuizPowerUpEffect;
    labelHu: string;
    triggeredByUsername: string;
    remainingQuestions: number | null;
    remainingSec: number | null;
  }>;
  topPlayers: Array<{
    rank: number;
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    score: number;
    correctCount: number;
    multiplierBadge: string | null;
  }>;
  topDonorsDaily: Array<{
    rank: number;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    coins: number;
  }>;
  topDonorsAllTime: Array<{
    rank: number;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    coins: number;
  }>;
  giftBonuses: Array<{
    giftName: string;
    labelHu: string;
    effect: QuizPowerUpEffect;
  }>;
  topicVoteOptions: Array<{
    slot: number;
    name: string;
    votes: number;
  }>;
  lastToast: {
    id: string;
    text: string;
    kind: 'powerup' | 'correct' | 'info' | 'skip';
    atMs: number;
  } | null;
  quality: QuizOverlayQuality;
  resolution: '1080x1920' | '720x1280';
  answerCountCurrentQuestion: number;
  updatedAtMs: number;
}

export interface QuizAdminStatus {
  enabled: boolean;
  config: QuizStudioConfig;
  phase: QuizStatePhase;
  isDemo: boolean;
  connected: boolean;
  reconnectAttempt: number;
  roundNumber: number;
  currentTopic: string;
  questionIndex: number;
  questionsPerRound: number;
  prefetchedTopic: string | null;
  prefetchedCount: number;
  viewerCount: number;
  realStats: {
    players: number;
    gifts: number;
    totalCoins: number;
    rounds: number;
  };
  demoStats: {
    players: number;
    gifts: number;
    totalCoins: number;
    rounds: number;
  };
  localBankCount: number;
  streamer: QuizStreamerTelemetry;
  resourceEstimate: {
    moduleRamMb: number;
    moduleCpuPct: number;
    moduleDiskMb: number;
    streamerExtraRamMb: number;
    hostRamTotalMb: number;
    recommendMinRamMb: number;
    lowRamPiWarning: boolean;
  };
  overlay: QuizOverlaySnapshot;
  recentEvents: QuizEventLogEntry[];
  bannedUsers: string[];
  activePowerUps: QuizActivePowerUp[];
  routerStatus: {
    lastModel: string | null;
    lastProvider: string | null;
    lastSource: 'ai' | 'local_bank' | 'manual' | null;
    lastError: string | null;
  };
}




