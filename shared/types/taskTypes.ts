import type { Agent, CalendarEvent, ProviderId, TaskType } from './coreTypes';
import type { AutonomyRuleActionKind, AutonomyRuleTriggerKind } from './hardwareTypes';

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
  actionItems: Array<{
    id: string;
    text: string;
    owner?: string;
    dueHint?: string;
    exportedToKanban: boolean;
  }>;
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
  'docker_no_network' | 'bwrap_sandbox' | 'unshare_net_sandbox' | 'isolated_tmpfs_subprocess';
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
  category:
    | 'security_admin'
    | 'code_selfmod'
    | 'device_control'
    | 'goal_loop'
    | 'budget_failover'
    | 'watchdog'
    | 'circuit_breaker';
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
  modelBreakdown?: Record<
    string,
    { calls: number; okCalls: number; avgLatencyMs: number; spendUsd: number }
  >;
  keyBreakdown?: Record<
    string,
    { label: string; calls: number; okCalls: number; spendUsd: number }
  >;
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
  spendByKey: Array<{
    keyId: string;
    keyLabel: string;
    provider: ProviderId;
    spendUsd: number;
    calls: number;
  }>;
  spendByModel: Array<{
    modelId: string;
    provider: ProviderId;
    spendUsd: number;
    calls: number;
    avgLatencyMs: number;
  }>;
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
  'read:state' | 'read:platform' | 'compute:sandbox' | 'network:allowlist' | 'exec:host';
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
