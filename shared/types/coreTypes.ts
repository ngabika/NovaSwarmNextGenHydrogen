import type { HardwareTierId } from './hardwareTypes';

import type { AgentResponsibilityPermissions } from './integrationTypes';

export type LanguageCode =
  'hu' | 'en' | 'de' | 'es' | 'fr' | 'it' | 'pt' | 'ru' | 'zh' | 'ja' | 'ar';
export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'bedrock' | 'ollama';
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
  | 'embedding';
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
  'available' | 'rpm_cooldown' | 'daily_exhausted' | 'disabled_invalid' | 'error';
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
export type IdeaStatus =
  'new' | 'reviewed' | 'kanban' | 'rejected' | 'inbox' | 'promoted' | 'archived';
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
export type McpConnectionStatus =
  'untested' | 'connected' | 'disconnected' | 'error' | 'not_configured';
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
  /** Non-secret OAuth scope summary for the Google Workspace server (UI re-auth warning). */
  googleGrantedScopes?: string[];
  googleMissingScopes?: string[];
  googleReauthRequired?: boolean;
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
  /** Alaprendszer: kikapcsolt skill nem futtatható. Hiányzó érték = bekapcsolt (régi állapot). */
  enabled?: boolean;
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
export type DreamSignalOrigin =
  'user' | 'agent' | 'external' | 'system' | 'untrusted' | 'dream_journal';
export interface ShortTermSignal {
  id: string;
  createdAt: string;
  content: string;
  source: string;
  queryCount: number;
  tags: string[];
  origin?: DreamSignalOrigin;
  sourceRef?: string;
  queryTexts?: string[];
}
export interface DreamRestorePoint {
  id: string;
  createdAt: string;
  promotedMemoryIds: string[];
  signalSnapshot: ShortTermSignal[];
  restoredAt?: string;
  /** 0.7.1 self-improvement snapshot reverted together with the cycle. */
  selfImproveSnapshot?: {
    responseCacheEnabled?: boolean;
    skillStates?: Array<{
      id: string;
      status: string;
      deprecated?: boolean;
      testPassed?: boolean;
    }>;
  };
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
    rejectedCandidates?: number;
    restorePointId?: string;
  };
  morningPackage?: string;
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
  channel:
    | 'web'
    | 'telegram'
    | 'swarm_internal'
    | 'discord'
    | 'slack'
    | 'matrix'
    | 'webhook'
    | 'federation';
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
  | 'destructive_shell'
  | 'daily_budget_increase';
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
