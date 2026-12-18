import type {
  Agent,
  ExecutionPreset,
  MemoryEntry,
  ModelInfo,
  ProviderId,
  TaskType,
} from './coreTypes';
import type { Settings } from './providerTypes';
import type { FeatureFlagConfig, ServiceGraphNode, VerifiedFactItem } from './taskTypes';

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
export interface ReliabilitySample {
  at: string;
  ok: boolean;
  version: string;
  dailySpendUsd: number;
  dailyLimitUsd: number;
  budgetLevel: 'ok' | 'warning' | 'stop';
  memories: number;
  kanbanCards: number;
  auditEntries: number;
  errorCount24h: number;
}
export interface ReliabilityRun {
  startedAt: string;
  targetDays: number;
  samples: ReliabilitySample[];
  lastDailyReportAt?: string | null;
  lastScheduledBackupAt?: string | null;
  lastScheduledBackupStatus?: string | null;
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
  category:
    'prompt_injection' | 'ssrf_metadata' | 'malicious_html' | 'secret_exfil' | 'path_traversal';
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
  modelA: {
    provider: ProviderId;
    modelId: string;
    response: string;
    latencyMs: number;
    score: number;
    estimatedCostUsd: number;
    usedFallback: boolean;
  };
  modelB: {
    provider: ProviderId;
    modelId: string;
    response: string;
    latencyMs: number;
    score: number;
    estimatedCostUsd: number;
    usedFallback: boolean;
  };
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
