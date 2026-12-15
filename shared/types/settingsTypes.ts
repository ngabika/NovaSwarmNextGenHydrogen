import type { AutonomyRuleActionKind, AutonomyRuleTriggerKind } from './hardwareTypes';
import type { AutonomyRule } from './taskTypes';
import type { CompoundConditionNode } from './memoryTypes';

export interface VisualAutomationRule {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  triggerKind:
    | AutonomyRuleTriggerKind
    | 'schedule'
    | 'solar_sunrise'
    | 'solar_sunset'
    | 'signed_webhook'
    | 'holiday_hu';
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
  historyCycles: Array<{
    startTempC: number;
    endTempC: number;
    durationMin: number;
    recordedAt: string;
  }>;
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
  generatedSchedule: Array<{
    entityOrDeviceId: string;
    onHHMM: string;
    offHHMM: string;
    jitterMin: number;
  }>;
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
export type NotificationTargetChannel =
  'telegram' | 'email' | 'matrix' | 'discord' | 'slack' | 'push' | 'digest';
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
  category:
    | 'SZJA kedvezmény'
    | 'Egészségpénztár'
    | 'Nyugdíjpénztár'
    | 'Vállalkozási költség'
    | 'Egyéb bizonylat';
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
