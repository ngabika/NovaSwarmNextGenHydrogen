import type { HardwareAdaptiveProfile, VisualWatchItem, ProactiveRuleEvent } from './hardwareTypes';
import type {
  Agent,
  ApprovalRequest,
  AuditLogEntry,
  CalendarEvent,
  ChannelConnector,
  ChatThread,
  CronTask,
  DreamJournalEntry,
  DreamRestorePoint,
  DreamSkillDraft,
  EmailConfig,
  FederationPeer,
  GatewayAnalytics,
  IdeaItem,
  KanbanCard,
  KeyModelMatrixEntry,
  McpPendingInstall,
  McpServer,
  MediaArtifact,
  MemoryEntry,
  ModelInfo,
  PairingRequest,
  PromptTemplate,
  ProviderId,
  QueuedRequestSummary,
  QuotaStatus,
  ReflexionSuggestion,
  RoutedCallLogEntry,
  RssFeed,
  RssFeedItem,
  ShortTermSignal,
  Skill,
  SmartHomeDevice,
  SshHostProfile,
  SupervisorStatus,
  UnifiedMessage,
  UptimeTarget,
  VirtualKey,
  WatchedRepo,
} from './coreTypes';
import type {
  AgentBenchmarkRun,
  AutonomousMission,
  BackupPoint,
  CustomWebhook,
  DailyJournalEntry,
  DatabaseConnection,
  DynamicToolDef,
  ExpenseRecord,
  FlashcardItem,
  FocusSession,
  HabitItem,
  ResearchReport,
  SavedApiRequest,
  Settings,
  SharedList,
  SslWatchTarget,
  SubscriptionItem,
  WatchedPage,
  WorkflowDefinition,
} from './providerTypes';
import type {
  AgentHandoffTask,
  AgentPersonaProfile,
  ArchitectureBlueprint,
  AutonomousGoalCycle,
  AutonomyDecisionRecord,
  AutonomyRule,
  CircuitBreakerTaskRecord,
  CodeSnippetVaultItem,
  CommunicationDraft,
  CountdownTimerItem,
  CurrencyRatesSnapshot,
  DailyTop3State,
  DecisionLogEntry,
  DecisionMatrixRun,
  DeviceAdapterActionRecord,
  DeviceHabitEvent,
  DropShareToken,
  ExceptionDigestEntry,
  ExternalBackupRecord,
  FixedExpenseItem,
  ForensicReportSnapshot,
  FuelLogRecord,
  GlossaryTermItem,
  HierarchicalGoalNode,
  IncidentPlaybook,
  LanDeviceInventoryItem,
  LanPortScanResult,
  LentItemRecord,
  MediaBacklogItem,
  MedicationReminder,
  MeetingBriefRecord,
  MeshDispatchRecord,
  NetworkSpeedRecord,
  PendingDeviceCredentialPrompt,
  PlatformPluginRecord,
  QuickMacro,
  QuoteDeckItem,
  ReadingDigestItem,
  RedTeamCritique,
  SavingsGoalItem,
  ScenarioSimulation,
  SecuritySnapshot,
  SmartChecklistTemplate,
  SmartHomeHabitProposal,
  SmartReminder,
  StudyPlanItem,
  TimeBlockSlot,
  TripPlanItem,
  UserContextProfile,
  VerifiedFactItem,
  WebPushSubscriptionRecord,
  WebhookReplayRecord,
  WeeklySelfEvaluationReport,
  WellnessCheckinItem,
  WorldModelEdge,
  WorldModelNode,
  WritingStyleSample,
} from './taskTypes';
import type {
  AgentHandoffLogEntry,
  AgentReflectionNote,
  AgentResourceQuota,
  AlternativePlanComparison,
  AnonymizedCrashReport,
  AttackSimulationRun,
  BackupRestoreTestResult,
  ClarifyingQuestionRecord,
  DailyWeeklyNoteSummary,
  EisenhowerPriorityItem,
  KnownLoginDevice,
  LoginHistoryEntry,
  ModelAbComparisonRun,
  ModelQualityRating,
  PiHealthHistoryPoint,
  PreUpdateCheckpoint,
  PromptContinuationRecord,
  ProviderOutageEvent,
  SavedWebPageRecord,
  ScopedApiTokenRecord,
  ReliabilityRun,
  SelfTestRunReport,
  TaskDurationEstimateRecord,
  UncertaintyCheckRecord,
} from './memoryTypes';
import type {
  AirQualityPollenSnapshot,
  CalendarInviteRecord,
  CameraEventSummary,
  ChannelRoutingRule,
  ClimateScheduleProfile,
  ConceptExplanationRecord,
  ContentSummaryRecord,
  CurrencyWatchAlert,
  DevCodeReviewRun,
  DevLogAnalysisRecord,
  DevSecretScanResult,
  DevTestRunRecord,
  DeviceGroupRecord,
  DeviceLifecycleEvent,
  FinanceEntry,
  FridgeInventoryItem,
  GtdTaskItem,
  HealthMedicationLogEntry,
  HealthRecipeItem,
  HealthSleepStepRecord,
  HydrationMealEntry,
  InternalServiceCheckTarget,
  IrrigationZoneConfig,
  LanPortAuditRecord,
  LanSpeedtestTrendRecord,
  LanguagePracticeSession,
  LocalCiPipeline,
  MonthlyBudgetCap,
  NoteQuizRecord,
  NotificationQueueItem,
  OpeningSensorAlert,
  PomodoroTimerSession,
  PresenceAutomationRule,
  PrinterNasHealthReport,
  ReadingListItem,
  ReceiptOcrRecord,
  ResearchDossierRecord,
  RouterAdapterSnapshot,
  RuleExecutionTrace,
  ScheduledDailyDigestConfig,
  SeasonalVacationPlan,
  SignedWebhookEndpoint,
  SmartHomeScene,
  SmartPlugEnergyReading,
  SnmpMetricSample,
  SpeakerAnnouncementLog,
  TaxReceiptChecklistItem,
  TelegramQuickButton,
  TelegramTopicRoute,
  UtilityBillReminder,
  UtilityMeterAnomaly,
  VisualAutomationRule,
  VoiceToTaskRecord,
  WakeOnLanSchedule,
  WatchedDeviceEntry,
  WeeklyReviewSnapshot,
  WellnessMoodEntry,
  WorkoutLogItem,
} from './settingsTypes';
import type {
  AgentDebateSession,
  AgentRoleTemplate,
  AgentTeamTemplate,
  AgentToneProfile,
  ApplianceMaintenanceLog,
  ArchivedDocumentItem,
  BarcodeQrRecord,
  BusinessContractRecord,
  BusinessQuoteInvoice,
  CaldavEventRecord,
  CreativeWritingDraftRecord,
  DataChartPreset,
  DataConnectorConfig,
  DataDatasetRecord,
  DataKpiCard,
  DnsFilterStats,
  DocSummaryDiffRecord,
  DocumentTemplateItem,
  FamilyCalendarTask,
  FamilyRoleProfile,
  FolderRuleConfig,
  FuelPriceWatchRecord,
  GiftBirthdayReminder,
  GreetingCardRecord,
  HomeworkScheduleItem,
  HouseholdChecklistRecord,
  ImageCaptionRecord,
  ImmichAssetItem,
  IntegrationEndpointConfig,
  InventoryStockItem,
  LearningPlanRecord,
  LetterDraftRecord,
  LocalEventItem,
  MarketingPostDraftRecord,
  MediaServerSession,
  MonitoringMetricTarget,
  MqttTopicMessage,
  MqttTriggerBinding,
  NoteTemplateItem,
  PaperlessDocItem,
  PdfJobRecord,
  PetCareLogEntry,
  PhotoOrganizeReport,
  PlaylistSuggestionRecord,
  PresentationOutlineRecord,
  PublicPriceMonitorItem,
  RentalAssetItem,
  RoomQrInventoryItem,
  ScheduledDataReport,
  SqlQueryHistoryItem,
  SupportReplyDraftRecord,
  TransitWatchItem,
  TranslationDraftRecord,
  TravelRouteSuggestion,
  TravelWeatherAlert,
  TripCostSplitGroup,
  TripPackingChecklist,
  VoiceNoteTranscriptRecord,
  WarrantyTrackerItem,
  WebdavFileItem,
  ZigbeeDeviceItem,
} from './integrationTypes';
import type {
  ActionPlanPreview,
  AgentHandoffProtocolRecord,
  AgentSandboxTestRun,
  AutonomyExperimentRun,
  ChangeImpactResult,
  ChaosTestRunResult,
  CommunityAgentImportRecord,
  CostEfficiencyAdvice,
  DailyLessonLearned,
  DocVerifyResult,
  DownloadJobRecord,
  ExpiringShareLink,
  FolderWatchRule,
  HabitRuleSuggestion,
  ImageProcessResult,
  InstallerMatrixResult,
  PasswordProtectedExportRecord,
  PiBenchmarkRunResult,
  PrivacyAccessLogEntry,
  PrivacyForgetRun,
  PrivacyRetentionRule,
  ReportBundleRecord,
  ResourceScheduleDecision,
  RiskPostActionAlert,
  SecurityCiReport,
  SelfHealingRuleProposal,
  SyncthingFolderStatus,
  TaskCheckpointRecord,
  UiSnapshotCheckResult,
  UpgradeSimResult,
  VaultEncryptedFolder,
  VoiceCommandRecord,
  VoiceConversationTurn,
  VoiceDailySummaryRecord,
  VoiceFeedbackEvent,
} from './automationTypes';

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
  dreamRestorePoints?: DreamRestorePoint[];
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
  /** MACs the LAN sentinel already alerted about; prevents hourly repeats. */
  lanSentinelAlertedMacs?: string[];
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
  reliabilityRun?: ReliabilityRun | null;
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
