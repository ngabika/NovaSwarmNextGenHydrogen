import type { Agent, ProviderId } from './coreTypes';
import type { AgentResponsibilityPermissions } from './integrationTypes';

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
  variantA: {
    label: string;
    modelOrPrompt: string;
    latencyMs: number;
    score: number;
    outputExcerpt: string;
  };
  variantB: {
    label: string;
    modelOrPrompt: string;
    latencyMs: number;
    score: number;
    outputExcerpt: string;
  };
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
  steps: Array<{
    order: number;
    action: string;
    reversible: boolean;
    risk: 'low' | 'medium' | 'high';
  }>;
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
