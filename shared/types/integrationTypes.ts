import type { Agent, ProviderId } from './coreTypes';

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
