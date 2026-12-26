import {
  type Agent,
  type ChatThread,
  type DataConnectorConfig,
  type IntegrationEndpointConfig,
  type KanbanCard,
  type McpServer,
  type MemoryEntry,
  type NovaSwarmState,
  type Settings,
  type Skill,
} from '../../shared/types';
import fs from 'node:fs';
import { normalizeEnabledExtensions } from '../core/extensions';
import { createSupervisorAgent } from './defaultStateParts';
import { createInitialState } from './initialState';
import { saveState } from './statePersistence';
import { CURRENT_SCHEMA_VERSION, getStatePath, maskSecret, todayIsoDate } from './vaultCrypto';
import { hasNamedSecret, hasWebAuthPassword } from './vaultSecrets';

export function migrateStateNonDestructive(existing?: Partial<NovaSwarmState>): NovaSwarmState {
  const statePath = getStatePath();
  const base = createInitialState();
  const source =
    existing ?? (fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {});

  const mergedSettings: Settings = {
    ...base.settings,
    ...(source.settings || {}),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    enabledExtensions: normalizeEnabledExtensions(source.settings?.enabledExtensions),
    webAuthHasPassword: hasWebAuthPassword(),
    braveHasKey: hasNamedSecret('brave_search_key'),
    homeAssistantHasToken: hasNamedSecret('home_assistant_token'),
    routerHasPassword: hasNamedSecret('router_adapter_password'),
    otaRepoSlug: !source.settings?.otaRepoSlug
      ? 'ngabika/NovaSwarmNextGenHydrogen'
      : source.settings.otaRepoSlug,
    dashboardWidgets:
      Array.isArray(source.settings?.dashboardWidgets) &&
      source.settings.dashboardWidgets.length > 0
        ? source.settings.dashboardWidgets
        : base.settings.dashboardWidgets,
    providerKeys: {
      ...base.settings.providerKeys,
      ...(source.settings?.providerKeys || {}),
    },
    manualModelPriority: {
      ...base.settings.manualModelPriority,
      ...(source.settings?.manualModelPriority || {}),
    },
    modelBlocklist: Array.isArray(source.settings?.modelBlocklist)
      ? source.settings.modelBlocklist
      : [],
    taskModelRankingOverrides:
      source.settings?.taskModelRankingOverrides &&
      typeof source.settings.taskModelRankingOverrides === 'object'
        ? source.settings.taskModelRankingOverrides
        : {},
    providerOrder:
      Array.isArray(source.settings?.providerOrder) && source.settings.providerOrder.length > 0
        ? source.settings.providerOrder
        : base.settings.providerOrder,
    ollamaPendingPullModels: Array.isArray(source.settings?.ollamaPendingPullModels)
      ? source.settings.ollamaPendingPullModels
      : [],
    ollamaCleanupSuggestions: Array.isArray(source.settings?.ollamaCleanupSuggestions)
      ? source.settings.ollamaCleanupSuggestions
      : [],
    mcpWhitelistedCatalogSources:
      Array.isArray(source.settings?.mcpWhitelistedCatalogSources) &&
      source.settings.mcpWhitelistedCatalogSources.length > 0
        ? source.settings.mcpWhitelistedCatalogSources
        : base.settings.mcpWhitelistedCatalogSources,
    emailCalendarWriteEnabled: Boolean(source.settings?.emailCalendarWriteEnabled),
    featureFlags:
      source.settings?.featureFlags && typeof source.settings.featureFlags === 'object'
        ? source.settings.featureFlags
        : {},
    heavyModuleLimit:
      typeof source.settings?.heavyModuleLimit === 'number'
        ? Math.max(1, Math.min(8, Math.round(source.settings.heavyModuleLimit)))
        : base.settings.heavyModuleLimit,
    localErrorReporterEnabled: Boolean(source.settings?.localErrorReporterEnabled),
    scheduledSelfTestHours:
      typeof source.settings?.scheduledSelfTestHours === 'number'
        ? Math.max(1, Math.min(168, Math.round(source.settings.scheduledSelfTestHours)))
        : base.settings.scheduledSelfTestHours,
    scopedApiTokensEnabled: Boolean(source.settings?.scopedApiTokensEnabled),
    uiFontScale:
      source.settings?.uiFontScale === 'large' || source.settings?.uiFontScale === 'xl'
        ? source.settings.uiFontScale
        : 'normal',
    highContrastMode: Boolean(source.settings?.highContrastMode),
    energyKwhPriceHuf:
      typeof source.settings?.energyKwhPriceHuf === 'number' &&
      source.settings.energyKwhPriceHuf > 0
        ? source.settings.energyKwhPriceHuf
        : base.settings.energyKwhPriceHuf,
    cameraCloudUploadAllowed: Boolean(source.settings?.cameraCloudUploadAllowed),
    quietHoursEnabled:
      typeof source.settings?.quietHoursEnabled === 'boolean'
        ? source.settings.quietHoursEnabled
        : base.settings.quietHoursEnabled,
    quietHoursStart: source.settings?.quietHoursStart || base.settings.quietHoursStart,
    quietHoursEnd: source.settings?.quietHoursEnd || base.settings.quietHoursEnd,
    digestIntervalMinutes:
      typeof source.settings?.digestIntervalMinutes === 'number' &&
      source.settings.digestIntervalMinutes >= 5
        ? source.settings.digestIntervalMinutes
        : base.settings.digestIntervalMinutes,
    multilingualAutoReplyEnabled:
      typeof source.settings?.multilingualAutoReplyEnabled === 'boolean'
        ? source.settings.multilingualAutoReplyEnabled
        : base.settings.multilingualAutoReplyEnabled,
    calendarInviteEnabled: Boolean(source.settings?.calendarInviteEnabled),
    smarthomePresenceHomeDelayMin:
      typeof source.settings?.smarthomePresenceHomeDelayMin === 'number'
        ? Math.max(1, Math.min(60, Math.round(source.settings.smarthomePresenceHomeDelayMin)))
        : base.settings.smarthomePresenceHomeDelayMin,
    financeCloudAiAllowed: Boolean(source.settings?.financeCloudAiAllowed),
    focusGuardActive: Boolean(source.settings?.focusGuardActive),
    focusGuardUntil:
      typeof source.settings?.focusGuardUntil === 'string' ? source.settings.focusGuardUntil : null,
    focusGuardAllowUrgent:
      typeof source.settings?.focusGuardAllowUrgent === 'boolean'
        ? source.settings.focusGuardAllowUrgent
        : true,
    healthCloudAiAllowed: Boolean(source.settings?.healthCloudAiAllowed),
    healthDietProfileConfigured:
      hasNamedSecret('health_diet_profile_enc') ||
      Boolean(source.settings?.healthDietProfileConfigured),
    privacyLocalOnlySensitive:
      typeof source.settings?.privacyLocalOnlySensitive === 'boolean'
        ? source.settings.privacyLocalOnlySensitive
        : base.settings.privacyLocalOnlySensitive,
    privacyAutoMaskInbound:
      typeof source.settings?.privacyAutoMaskInbound === 'boolean'
        ? source.settings.privacyAutoMaskInbound
        : base.settings.privacyAutoMaskInbound,
    riskBasedPostAlertInFullMode:
      typeof source.settings?.riskBasedPostAlertInFullMode === 'boolean'
        ? source.settings.riskBasedPostAlertInFullMode
        : base.settings.riskBasedPostAlertInFullMode,
    voiceProfileSpeed:
      typeof source.settings?.voiceProfileSpeed === 'number' &&
      Number.isFinite(source.settings.voiceProfileSpeed)
        ? Math.max(0.5, Math.min(2.0, Number(source.settings.voiceProfileSpeed.toFixed(2))))
        : base.settings.voiceProfileSpeed,
    voiceProfilePitch:
      typeof source.settings?.voiceProfilePitch === 'number' &&
      Number.isFinite(source.settings.voiceProfilePitch)
        ? Math.max(0.5, Math.min(2.0, Number(source.settings.voiceProfilePitch.toFixed(2))))
        : base.settings.voiceProfilePitch,
    voiceProfileVoiceName:
      typeof source.settings?.voiceProfileVoiceName === 'string' &&
      source.settings.voiceProfileVoiceName.trim()
        ? source.settings.voiceProfileVoiceName.trim()
        : base.settings.voiceProfileVoiceName,
    voiceNightQuietEnabled:
      typeof source.settings?.voiceNightQuietEnabled === 'boolean'
        ? source.settings.voiceNightQuietEnabled
        : base.settings.voiceNightQuietEnabled,
    voiceNightQuietStart:
      source.settings?.voiceNightQuietStart || base.settings.voiceNightQuietStart,
    voiceNightQuietEnd: source.settings?.voiceNightQuietEnd || base.settings.voiceNightQuietEnd,
    voiceActionFeedbackEnabled:
      typeof source.settings?.voiceActionFeedbackEnabled === 'boolean'
        ? source.settings.voiceActionFeedbackEnabled
        : base.settings.voiceActionFeedbackEnabled,
    voiceSmartHomeWriteEnabled: Boolean(source.settings?.voiceSmartHomeWriteEnabled),
    downloadManagerAllowExternal:
      typeof source.settings?.downloadManagerAllowExternal === 'boolean'
        ? source.settings.downloadManagerAllowExternal
        : base.settings.downloadManagerAllowExternal,
    syncthingUrl:
      typeof source.settings?.syncthingUrl === 'string' ? source.settings.syncthingUrl : '',
    qaMockProvidersEnabled: Boolean(source.settings?.qaMockProvidersEnabled),
  };

  if (mergedSettings.dailySpendDate !== todayIsoDate()) {
    mergedSettings.dailySpendDate = todayIsoDate();
    mergedSettings.dailySpendUsd = 0;
  }

  const hasEnvKey =
    process.env.GEMINI_API_KEY &&
    process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' &&
    process.env.GEMINI_API_KEY.trim().length > 8;
  if (hasEnvKey && !mergedSettings.providerKeys.gemini.some((k) => k.id === 'env-gemini-default')) {
    mergedSettings.providerKeys.gemini.unshift({
      id: 'env-gemini-default',
      label: 'Server Environment Key',
      maskedKey: maskSecret(process.env.GEMINI_API_KEY!),
      enabled: true,
      failureCount: 0,
      createdAt: new Date().toISOString(),
    });
  }

  const rawAgents: Agent[] =
    Array.isArray(source.agents) && source.agents.length > 0 ? source.agents : base.agents;
  const agents: Agent[] = rawAgents.map((a) => ({
    ...a,
    dailySpendUsd: a.dailySpendUsd ?? 0,
    voiceReplyMode: a.voiceReplyMode ?? 'off',
    allowedMcpIds: Array.isArray(a.allowedMcpIds) ? a.allowedMcpIds : undefined,
    runTimestamps: Array.isArray(a.runTimestamps) ? a.runTimestamps : [],
  }));
  if (!agents.some((a) => a.id === 'supervisor-auditor')) {
    agents.unshift(createSupervisorAgent());
  }

  const threads: ChatThread[] = (
    Array.isArray(source.threads) && source.threads.length > 0 ? source.threads : base.threads
  ).map((t: ChatThread) => ({
    ...t,
    isolationMode: t.isolationMode ?? (t.id === 'thread-main' ? 'main_host' : 'sandboxed'),
    channelSource: t.channelSource ?? 'web',
  }));

  const memories: MemoryEntry[] = Array.isArray(source.memories)
    ? source.memories.map((m: MemoryEntry) => ({
        ...m,
        tier: m.tier ?? 'warm',
        salience: m.salience ?? m.importanceScore ?? 0.7,
        lastAccessedAt: m.lastAccessedAt ?? m.createdAt,
        relations: Array.isArray(m.relations) ? m.relations : [],
      }))
    : [];

  const kanban: KanbanCard[] = Array.isArray(source.kanban)
    ? source.kanban.map((c: KanbanCard) => ({
        ...c,
        priority: c.priority ?? 'medium',
        subtasks: Array.isArray(c.subtasks) ? c.subtasks : [],
        blockedBy: Array.isArray(c.blockedBy) ? c.blockedBy : [],
        archived: Boolean(c.archived),
      }))
    : [];

  const migrated: NovaSwarmState = {
    ...base,
    ...source,
    settings: mergedSettings,
    skills: (Array.isArray(source.skills) ? source.skills : []).map((skill: Skill) => ({
      ...skill,
      enabled: skill.enabled !== false,
      version: typeof skill.version === 'number' && skill.version > 0 ? skill.version : 1,
    })),
    mcpServers: (Array.isArray(source.mcpServers) ? source.mcpServers : base.mcpServers).map(
      (server: McpServer) => ({ ...server, enabled: server.enabled !== false })
    ),
    agents,
    threads,
    memories,
    kanban,
    ideas: Array.isArray(source.ideas) ? source.ideas : [],
    virtualKeys: Array.isArray(source.virtualKeys) ? source.virtualKeys : [],
    channelConnectors: Array.isArray(source.channelConnectors) ? source.channelConnectors : [],
    pairingRequests: Array.isArray(source.pairingRequests) ? source.pairingRequests : [],
    federationPeers: Array.isArray(source.federationPeers) ? source.federationPeers : [],
    uptimeTargets: Array.isArray(source.uptimeTargets) ? source.uptimeTargets : [],
    dreamSkillDrafts: Array.isArray(source.dreamSkillDrafts) ? source.dreamSkillDrafts : [],
    dreamRestorePoints: Array.isArray(source.dreamRestorePoints) ? source.dreamRestorePoints : [],
    reflexionSuggestions: Array.isArray(source.reflexionSuggestions)
      ? source.reflexionSuggestions
      : [],
    promptTemplates:
      Array.isArray(source.promptTemplates) && source.promptTemplates.length > 0
        ? source.promptTemplates
        : base.promptTemplates,
    artifacts: Array.isArray(source.artifacts) ? source.artifacts : [],
    rssFeeds: Array.isArray(source.rssFeeds) ? source.rssFeeds : [],
    rssFeedItems: Array.isArray(source.rssFeedItems) ? source.rssFeedItems : [],
    emailConfig: {
      ...base.emailConfig,
      ...(source.emailConfig || {}),
      hasPassword: hasNamedSecret('email_password'),
      recentEmails: Array.isArray(source.emailConfig?.recentEmails)
        ? source.emailConfig.recentEmails
        : [],
    },
    calendarEvents: Array.isArray(source.calendarEvents) ? source.calendarEvents : [],
    smartHomeDevices: Array.isArray(source.smartHomeDevices) ? source.smartHomeDevices : [],
    sshProfiles: Array.isArray(source.sshProfiles) ? source.sshProfiles : [],
    watchedRepos: Array.isArray(source.watchedRepos) ? source.watchedRepos : [],
    workflows: Array.isArray(source.workflows) ? source.workflows : [],
    customWebhooks: Array.isArray(source.customWebhooks) ? source.customWebhooks : [],
    habits: Array.isArray(source.habits) ? source.habits : [],
    focusSessions: Array.isArray(source.focusSessions) ? source.focusSessions : [],
    expenses: Array.isArray(source.expenses) ? source.expenses : [],
    sslTargets: Array.isArray(source.sslTargets) ? source.sslTargets : [],
    researchReports: Array.isArray(source.researchReports) ? source.researchReports : [],
    savedApiRequests: Array.isArray(source.savedApiRequests) ? source.savedApiRequests : [],
    databaseConnections: Array.isArray(source.databaseConnections)
      ? source.databaseConnections
      : [],
    watchedPages: Array.isArray(source.watchedPages) ? source.watchedPages : [],
    flashcards: Array.isArray(source.flashcards) ? source.flashcards : [],
    dailyJournals: Array.isArray(source.dailyJournals) ? source.dailyJournals : [],
    sharedLists:
      Array.isArray(source.sharedLists) && source.sharedLists.length > 0
        ? source.sharedLists
        : base.sharedLists,
    subscriptions: Array.isArray(source.subscriptions) ? source.subscriptions : [],
    agentBenchmarks: Array.isArray(source.agentBenchmarks) ? source.agentBenchmarks : [],
    dynamicTools: Array.isArray(source.dynamicTools) ? source.dynamicTools : [],
    missions: Array.isArray(source.missions) ? source.missions : [],
    crmContacts: Array.isArray(source.crmContacts) ? source.crmContacts : [],
    packages: Array.isArray(source.packages)
      ? source.packages
      : Array.isArray((source as { packageOrders?: unknown[] }).packageOrders)
        ? ((source as { packageOrders?: NovaSwarmState['packages'] }).packageOrders ?? [])
        : [],
    vehicleMaintenance: Array.isArray(source.vehicleMaintenance)
      ? source.vehicleMaintenance
      : Array.isArray((source as { maintenanceItems?: unknown[] }).maintenanceItems)
        ? ((source as { maintenanceItems?: NovaSwarmState['vehicleMaintenance'] })
            .maintenanceItems ?? [])
        : [],
    homeInventory: Array.isArray(source.homeInventory)
      ? source.homeInventory
      : Array.isArray((source as { inventoryItems?: unknown[] }).inventoryItems)
        ? ((source as { inventoryItems?: NovaSwarmState['homeInventory'] }).inventoryItems ?? [])
        : [],
    sharedLinks: Array.isArray(source.sharedLinks)
      ? source.sharedLinks
      : Array.isArray((source as { sharedPortalLinks?: unknown[] }).sharedPortalLinks)
        ? ((source as { sharedPortalLinks?: NovaSwarmState['sharedLinks'] }).sharedPortalLinks ??
          [])
        : [],
    bookmarks: Array.isArray(source.bookmarks) ? source.bookmarks : [],
    mealPlan: Array.isArray(source.mealPlan)
      ? source.mealPlan
      : Array.isArray((source as { mealPlans?: unknown[] }).mealPlans)
        ? ((source as { mealPlans?: NovaSwarmState['mealPlan'] }).mealPlans ?? [])
        : [],
    wolDevices: Array.isArray(source.wolDevices) ? source.wolDevices : [],
    clusterNodes: Array.isArray(source.clusterNodes) ? source.clusterNodes : [],
    notaryRecords: Array.isArray(source.notaryRecords) ? source.notaryRecords : [],
    nightShiftRuns: Array.isArray(source.nightShiftRuns) ? source.nightShiftRuns : [],
    timeCapsules: Array.isArray(source.timeCapsules) ? source.timeCapsules : [],
    budgetEnvelopes: Array.isArray(source.budgetEnvelopes) ? source.budgetEnvelopes : [],
    clipboardHistory: Array.isArray(source.clipboardHistory) ? source.clipboardHistory : [],
    priceWatches: Array.isArray(source.priceWatches) ? source.priceWatches : [],
    documentSafe: Array.isArray(source.documentSafe) ? source.documentSafe : [],
    hostedMiniApps: Array.isArray(source.hostedMiniApps) ? source.hostedMiniApps : [],
    apiMocks: Array.isArray(source.apiMocks) ? source.apiMocks : [],
    ephemeralNotes: Array.isArray(source.ephemeralNotes) ? source.ephemeralNotes : [],
    lifeGoals: Array.isArray(source.lifeGoals) ? source.lifeGoals : [],
    customWidgets: Array.isArray(source.customWidgets) ? source.customWidgets : [],
    debateRuns: Array.isArray(source.debateRuns) ? source.debateRuns : [],
    missionCheckpoints: Array.isArray(source.missionCheckpoints) ? source.missionCheckpoints : [],
    userXp: source.userXp
      ? {
          ...base.userXp,
          ...source.userXp,
          badges: Array.isArray(source.userXp.badges) ? source.userXp.badges : base.userXp.badges,
          recentEvents: Array.isArray(source.userXp.recentEvents) ? source.userXp.recentEvents : [],
        }
      : base.userXp,
    backgroundJobs: Array.isArray(source.backgroundJobs) ? source.backgroundJobs : [],
    telegramOutbox: Array.isArray(source.telegramOutbox) ? source.telegramOutbox : [],
    knownLanMacs: Array.isArray(source.knownLanMacs) ? source.knownLanMacs : [],
    lanSentinelAlertedMacs: Array.isArray(source.lanSentinelAlertedMacs)
      ? source.lanSentinelAlertedMacs.filter((m: unknown) => typeof m === 'string')
      : [],
    postMortems: Array.isArray(source.postMortems) ? source.postMortems : [],
    hardwareProfile: source.hardwareProfile ?? null,
    visualWatchItems: Array.isArray(source.visualWatchItems) ? source.visualWatchItems : [],
    proactiveEvents: Array.isArray(source.proactiveEvents) ? source.proactiveEvents : [],
    autonomyRules:
      Array.isArray(source.autonomyRules) && source.autonomyRules.length > 0
        ? source.autonomyRules
        : base.autonomyRules,
    smartReminders: Array.isArray(source.smartReminders) ? source.smartReminders : [],
    quickMacros:
      Array.isArray(source.quickMacros) && source.quickMacros.length > 0
        ? source.quickMacros
        : base.quickMacros,
    networkSpeeds: Array.isArray(source.networkSpeeds) ? source.networkSpeeds : [],
    meshDispatches: Array.isArray(source.meshDispatches) ? source.meshDispatches : [],
    lastForensicReport: source.lastForensicReport ?? null,
    decisionLogs: Array.isArray(source.decisionLogs) ? source.decisionLogs : [],
    quoteDeck:
      Array.isArray(source.quoteDeck) && source.quoteDeck.length > 0
        ? source.quoteDeck
        : base.quoteDeck,
    countdownTimers: Array.isArray(source.countdownTimers) ? source.countdownTimers : [],
    medicationReminders: Array.isArray(source.medicationReminders)
      ? source.medicationReminders
      : [],
    lentItems: Array.isArray(source.lentItems) ? source.lentItems : [],
    fuelLogs: Array.isArray(source.fuelLogs) ? source.fuelLogs : [],
    savingsGoals: Array.isArray(source.savingsGoals) ? source.savingsGoals : [],
    dailyTop3: source.dailyTop3 ?? base.dailyTop3,
    tripPlans: Array.isArray(source.tripPlans) ? source.tripPlans : [],
    mediaBacklog: Array.isArray(source.mediaBacklog) ? source.mediaBacklog : [],
    fixedExpenses: Array.isArray(source.fixedExpenses) ? source.fixedExpenses : [],
    currencyRates: source.currencyRates ?? null,
    lanPortScans: Array.isArray(source.lanPortScans) ? source.lanPortScans : [],
    webhookHistory: Array.isArray(source.webhookHistory) ? source.webhookHistory : [],
    dropShareTokens: Array.isArray(source.dropShareTokens) ? source.dropShareTokens : [],
    sharedScratchpad: typeof source.sharedScratchpad === 'string' ? source.sharedScratchpad : '',
    agentPersonas:
      Array.isArray(source.agentPersonas) && source.agentPersonas.length > 0
        ? source.agentPersonas
        : base.agentPersonas,
    userContextProfiles:
      Array.isArray(source.userContextProfiles) && source.userContextProfiles.length > 0
        ? source.userContextProfiles
        : base.userContextProfiles,
    writingStyleSamples: Array.isArray(source.writingStyleSamples)
      ? source.writingStyleSamples
      : [],
    factVault: Array.isArray(source.factVault) ? source.factVault : [],
    goalTrees: Array.isArray(source.goalTrees) ? source.goalTrees : [],
    agentHandoffs: Array.isArray(source.agentHandoffs) ? source.agentHandoffs : [],
    decisionMatrixRuns: Array.isArray(source.decisionMatrixRuns) ? source.decisionMatrixRuns : [],
    scenarioSimulations: Array.isArray(source.scenarioSimulations)
      ? source.scenarioSimulations
      : [],
    redTeamCritiques: Array.isArray(source.redTeamCritiques) ? source.redTeamCritiques : [],
    studyPlans: Array.isArray(source.studyPlans) ? source.studyPlans : [],
    meetingBriefs: Array.isArray(source.meetingBriefs) ? source.meetingBriefs : [],
    glossaryTerms:
      Array.isArray(source.glossaryTerms) && source.glossaryTerms.length > 0
        ? source.glossaryTerms
        : base.glossaryTerms,
    readingDigests: Array.isArray(source.readingDigests) ? source.readingDigests : [],
    codeSnippets:
      Array.isArray(source.codeSnippets) && source.codeSnippets.length > 0
        ? source.codeSnippets
        : base.codeSnippets,
    architectureBlueprints: Array.isArray(source.architectureBlueprints)
      ? source.architectureBlueprints
      : [],
    incidentPlaybooks:
      Array.isArray(source.incidentPlaybooks) && source.incidentPlaybooks.length > 0
        ? source.incidentPlaybooks
        : base.incidentPlaybooks,
    communicationDrafts: Array.isArray(source.communicationDrafts)
      ? source.communicationDrafts
      : [],
    wellnessLogs: Array.isArray(source.wellnessLogs) ? source.wellnessLogs : [],
    smartChecklists:
      Array.isArray(source.smartChecklists) && source.smartChecklists.length > 0
        ? source.smartChecklists
        : base.smartChecklists,
    timeBlocks: Array.isArray(source.timeBlocks) ? source.timeBlocks : [],
    securitySnapshots: Array.isArray(source.securitySnapshots) ? source.securitySnapshots : [],
    autonomyDecisions: Array.isArray(source.autonomyDecisions) ? source.autonomyDecisions : [],
    circuitBreakerTasks: Array.isArray(source.circuitBreakerTasks)
      ? source.circuitBreakerTasks
      : [],
    exceptionNotificationsQueue: Array.isArray(source.exceptionNotificationsQueue)
      ? source.exceptionNotificationsQueue
      : [],
    lanDeviceInventory: Array.isArray(source.lanDeviceInventory) ? source.lanDeviceInventory : [],
    pendingDevicePrompts: Array.isArray(source.pendingDevicePrompts)
      ? source.pendingDevicePrompts
      : [],
    deviceActionHistory: Array.isArray(source.deviceActionHistory)
      ? source.deviceActionHistory
      : [],
    worldModelNodes: Array.isArray(source.worldModelNodes) ? source.worldModelNodes : [],
    worldModelEdges: Array.isArray(source.worldModelEdges) ? source.worldModelEdges : [],
    weeklyEvaluations: Array.isArray(source.weeklyEvaluations) ? source.weeklyEvaluations : [],
    goalCycles: Array.isArray(source.goalCycles) ? source.goalCycles : [],
    gatewayAnalytics: {
      ...base.gatewayAnalytics,
      ...(source.gatewayAnalytics || {}),
      spendByProvider: {
        ...base.gatewayAnalytics.spendByProvider,
        ...(source.gatewayAnalytics?.spendByProvider || {}),
      },
      spendByModel: {
        ...(source.gatewayAnalytics?.spendByModel || {}),
      },
      providerHealth: {
        ...base.gatewayAnalytics.providerHealth!,
        ...(source.gatewayAnalytics?.providerHealth || {}),
      },
    },
    quotas: {
      ...base.quotas,
      ...(source.quotas || {}),
    },
    supervisor: {
      ...base.supervisor,
      ...(source.supervisor || {}),
    },
    discoveredModels: Array.isArray(source.discoveredModels) ? source.discoveredModels : [],
    keyModelMatrix: Array.isArray(source.keyModelMatrix) ? source.keyModelMatrix : [],
    routedCallLogs: Array.isArray(source.routedCallLogs) ? source.routedCallLogs : [],
    queuedLlmRequests: Array.isArray(source.queuedLlmRequests) ? source.queuedLlmRequests : [],
    mcpPendingInstalls: Array.isArray(source.mcpPendingInstalls) ? source.mcpPendingInstalls : [],
    externalBackups: Array.isArray(source.externalBackups) ? source.externalBackups : [],
    deviceHabitEvents: Array.isArray(source.deviceHabitEvents) ? source.deviceHabitEvents : [],
    smartHomeHabitProposals: Array.isArray(source.smartHomeHabitProposals)
      ? source.smartHomeHabitProposals
      : [],
    webPushSubscriptions: Array.isArray(source.webPushSubscriptions)
      ? source.webPushSubscriptions
      : [],
    platformPlugins: Array.isArray(source.platformPlugins) ? source.platformPlugins : [],
    pluginPendingApprovals: Array.isArray(source.pluginPendingApprovals)
      ? source.pluginPendingApprovals
      : [],
    preUpdateCheckpoints: Array.isArray(source.preUpdateCheckpoints)
      ? source.preUpdateCheckpoints
      : [],
    anonymizedCrashReports: Array.isArray(source.anonymizedCrashReports)
      ? source.anonymizedCrashReports
      : [],
    scopedApiTokens: Array.isArray(source.scopedApiTokens) ? source.scopedApiTokens : [],
    lastSelfTestReport: source.lastSelfTestReport ?? null,
    agentResourceQuotas:
      source.agentResourceQuotas && typeof source.agentResourceQuotas === 'object'
        ? source.agentResourceQuotas
        : {},
    loginHistory: Array.isArray(source.loginHistory) ? source.loginHistory : [],
    knownLoginDevices: Array.isArray(source.knownLoginDevices) ? source.knownLoginDevices : [],
    attackSimulations: Array.isArray(source.attackSimulations) ? source.attackSimulations : [],
    lastBackupRestoreTest: source.lastBackupRestoreTest ?? null,
    reliabilityRun: source.reliabilityRun ?? null,
    piHealthSnapshots: Array.isArray(source.piHealthSnapshots) ? source.piHealthSnapshots : [],
    savedWebPages: Array.isArray(source.savedWebPages) ? source.savedWebPages : [],
    dailyWeeklyNoteSummaries: Array.isArray(source.dailyWeeklyNoteSummaries)
      ? source.dailyWeeklyNoteSummaries
      : [],
    modelAbComparisons: Array.isArray(source.modelAbComparisons) ? source.modelAbComparisons : [],
    modelQualityRatings: Array.isArray(source.modelQualityRatings)
      ? source.modelQualityRatings
      : [],
    providerOutages: Array.isArray(source.providerOutages) ? source.providerOutages : [],
    promptContinuations: Array.isArray(source.promptContinuations)
      ? source.promptContinuations
      : [],
    agentReflections: Array.isArray(source.agentReflections) ? source.agentReflections : [],
    uncertaintyChecks: Array.isArray(source.uncertaintyChecks) ? source.uncertaintyChecks : [],
    durationEstimates: Array.isArray(source.durationEstimates) ? source.durationEstimates : [],
    eisenhowerItems: Array.isArray(source.eisenhowerItems) ? source.eisenhowerItems : [],
    alternativePlanRuns: Array.isArray(source.alternativePlanRuns)
      ? source.alternativePlanRuns
      : [],
    clarifyingQuestions: Array.isArray(source.clarifyingQuestions)
      ? source.clarifyingQuestions
      : [],
    handoffLogEntries: Array.isArray(source.handoffLogEntries) ? source.handoffLogEntries : [],
    visualAutomationRules: Array.isArray(source.visualAutomationRules)
      ? source.visualAutomationRules
      : [],
    ruleExecutionTraces: Array.isArray(source.ruleExecutionTraces)
      ? source.ruleExecutionTraces
      : [],
    signedWebhooks: Array.isArray(source.signedWebhooks) ? source.signedWebhooks : [],
    smartHomeScenes:
      Array.isArray(source.smartHomeScenes) && source.smartHomeScenes.length > 0
        ? source.smartHomeScenes
        : base.smartHomeScenes,
    smartPlugReadings: Array.isArray(source.smartPlugReadings) ? source.smartPlugReadings : [],
    presenceRules: Array.isArray(source.presenceRules) ? source.presenceRules : [],
    climateProfiles:
      Array.isArray(source.climateProfiles) && source.climateProfiles.length > 0
        ? source.climateProfiles
        : base.climateProfiles,
    openingSensorAlerts: Array.isArray(source.openingSensorAlerts)
      ? source.openingSensorAlerts
      : [],
    irrigationZones: Array.isArray(source.irrigationZones) ? source.irrigationZones : [],
    utilityMeterAnomalies: Array.isArray(source.utilityMeterAnomalies)
      ? source.utilityMeterAnomalies
      : [],
    seasonalVacationPlans: Array.isArray(source.seasonalVacationPlans)
      ? source.seasonalVacationPlans
      : [],
    speakerAnnouncements: Array.isArray(source.speakerAnnouncements)
      ? source.speakerAnnouncements
      : [],
    cameraEventSummaries: Array.isArray(source.cameraEventSummaries)
      ? source.cameraEventSummaries
      : [],
    deviceLifecycleEvents: Array.isArray(source.deviceLifecycleEvents)
      ? source.deviceLifecycleEvents
      : [],
    watchedLanDevices: Array.isArray(source.watchedLanDevices) ? source.watchedLanDevices : [],
    scheduledSpeedtests: Array.isArray(source.scheduledSpeedtests)
      ? source.scheduledSpeedtests
      : [],
    internalServiceChecks: Array.isArray(source.internalServiceChecks)
      ? source.internalServiceChecks
      : [],
    routerSnapshots: Array.isArray(source.routerSnapshots) ? source.routerSnapshots : [],
    wolSchedules: Array.isArray(source.wolSchedules) ? source.wolSchedules : [],
    lanPortAuditReports: Array.isArray(source.lanPortAuditReports)
      ? source.lanPortAuditReports
      : [],
    deviceGroups: Array.isArray(source.deviceGroups) ? source.deviceGroups : [],
    snmpMetricSamples: Array.isArray(source.snmpMetricSamples) ? source.snmpMetricSamples : [],
    printerNasReports: Array.isArray(source.printerNasReports) ? source.printerNasReports : [],
    telegramTopicRoutes:
      Array.isArray(source.telegramTopicRoutes) && source.telegramTopicRoutes.length > 0
        ? source.telegramTopicRoutes
        : base.telegramTopicRoutes,
    telegramQuickButtons:
      Array.isArray(source.telegramQuickButtons) && source.telegramQuickButtons.length > 0
        ? source.telegramQuickButtons
        : base.telegramQuickButtons,
    dailyEmailDigestConfig: source.dailyEmailDigestConfig ?? base.dailyEmailDigestConfig,
    notificationQueue: Array.isArray(source.notificationQueue) ? source.notificationQueue : [],
    voiceToTaskRecords: Array.isArray(source.voiceToTaskRecords) ? source.voiceToTaskRecords : [],
    calendarInvites: Array.isArray(source.calendarInvites) ? source.calendarInvites : [],
    channelRoutingRules:
      Array.isArray(source.channelRoutingRules) && source.channelRoutingRules.length > 0
        ? source.channelRoutingRules
        : base.channelRoutingRules,
    devCodeReviews: Array.isArray(source.devCodeReviews) ? source.devCodeReviews : [],
    devTestRuns: Array.isArray(source.devTestRuns) ? source.devTestRuns : [],
    devLogAnalyses: Array.isArray(source.devLogAnalyses) ? source.devLogAnalyses : [],
    devSecretScans: Array.isArray(source.devSecretScans) ? source.devSecretScans : [],
    localCiPipelines:
      Array.isArray(source.localCiPipelines) && source.localCiPipelines.length > 0
        ? source.localCiPipelines
        : base.localCiPipelines,
    gtdTasks: Array.isArray(source.gtdTasks) ? source.gtdTasks : [],
    pomodoroSessions: Array.isArray(source.pomodoroSessions) ? source.pomodoroSessions : [],
    weeklyReviews: Array.isArray(source.weeklyReviews) ? source.weeklyReviews : [],
    financeEntries: Array.isArray(source.financeEntries) ? source.financeEntries : [],
    utilityBillReminders: Array.isArray(source.utilityBillReminders)
      ? source.utilityBillReminders
      : [],
    monthlyBudgets: Array.isArray(source.monthlyBudgets) ? source.monthlyBudgets : [],
    currencyWatchAlerts: Array.isArray(source.currencyWatchAlerts)
      ? source.currencyWatchAlerts
      : [],
    receiptOcrRecords: Array.isArray(source.receiptOcrRecords) ? source.receiptOcrRecords : [],
    taxChecklistItems: Array.isArray(source.taxChecklistItems) ? source.taxChecklistItems : [],
    healthMedicationLogs: Array.isArray(source.healthMedicationLogs)
      ? source.healthMedicationLogs
      : [],
    healthSleepSteps: Array.isArray(source.healthSleepSteps) ? source.healthSleepSteps : [],
    hydrationMealLogs: Array.isArray(source.hydrationMealLogs) ? source.hydrationMealLogs : [],
    workoutLogs: Array.isArray(source.workoutLogs) ? source.workoutLogs : [],
    healthRecipes: Array.isArray(source.healthRecipes) ? source.healthRecipes : [],
    fridgeInventory: Array.isArray(source.fridgeInventory) ? source.fridgeInventory : [],
    airQualitySnapshots: Array.isArray(source.airQualitySnapshots)
      ? source.airQualitySnapshots
      : [],
    wellnessMoodEntries: Array.isArray(source.wellnessMoodEntries)
      ? source.wellnessMoodEntries
      : [],
    languagePracticeSessions: Array.isArray(source.languagePracticeSessions)
      ? source.languagePracticeSessions
      : [],
    contentSummaries: Array.isArray(source.contentSummaries) ? source.contentSummaries : [],
    readingListItems: Array.isArray(source.readingListItems) ? source.readingListItems : [],
    noteQuizzes: Array.isArray(source.noteQuizzes) ? source.noteQuizzes : [],
    conceptExplanations: Array.isArray(source.conceptExplanations)
      ? source.conceptExplanations
      : [],
    researchDossiers: Array.isArray(source.researchDossiers) ? source.researchDossiers : [],
    translationDrafts: Array.isArray(source.translationDrafts) ? source.translationDrafts : [],
    learningPlans: Array.isArray(source.learningPlans) ? source.learningPlans : [],
    voiceNoteTranscripts: Array.isArray(source.voiceNoteTranscripts)
      ? source.voiceNoteTranscripts
      : [],
    imageCaptionRecords: Array.isArray(source.imageCaptionRecords)
      ? source.imageCaptionRecords
      : [],
    photoOrganizeReports: Array.isArray(source.photoOrganizeReports)
      ? source.photoOrganizeReports
      : [],
    playlistSuggestions: Array.isArray(source.playlistSuggestions)
      ? source.playlistSuggestions
      : [],
    presentationOutlines: Array.isArray(source.presentationOutlines)
      ? source.presentationOutlines
      : [],
    greetingCards: Array.isArray(source.greetingCards) ? source.greetingCards : [],
    creativeWritingDrafts: Array.isArray(source.creativeWritingDrafts)
      ? source.creativeWritingDrafts
      : [],
    travelWeatherAlerts: Array.isArray(source.travelWeatherAlerts)
      ? source.travelWeatherAlerts
      : [],
    transitWatchItems: Array.isArray(source.transitWatchItems) ? source.transitWatchItems : [],
    travelRouteSuggestions: Array.isArray(source.travelRouteSuggestions)
      ? source.travelRouteSuggestions
      : [],
    fuelPriceWatches: Array.isArray(source.fuelPriceWatches) ? source.fuelPriceWatches : [],
    tripPackingChecklists: Array.isArray(source.tripPackingChecklists)
      ? source.tripPackingChecklists
      : [],
    localEventItems: Array.isArray(source.localEventItems) ? source.localEventItems : [],
    tripCostSplitGroups: Array.isArray(source.tripCostSplitGroups)
      ? source.tripCostSplitGroups
      : [],
    familyCalendarTasks: Array.isArray(source.familyCalendarTasks)
      ? source.familyCalendarTasks
      : [],
    homeworkSchedules: Array.isArray(source.homeworkSchedules) ? source.homeworkSchedules : [],
    applianceMaintLogs: Array.isArray(source.applianceMaintLogs) ? source.applianceMaintLogs : [],
    petCareLogs: Array.isArray(source.petCareLogs) ? source.petCareLogs : [],
    giftBirthdayReminders: Array.isArray(source.giftBirthdayReminders)
      ? source.giftBirthdayReminders
      : [],
    roomQrInventory: Array.isArray(source.roomQrInventory) ? source.roomQrInventory : [],
    warrantyTrackerItems: Array.isArray(source.warrantyTrackerItems)
      ? source.warrantyTrackerItems
      : [],
    householdChecklists: Array.isArray(source.householdChecklists)
      ? source.householdChecklists
      : [],
    familyRoleProfiles:
      Array.isArray(source.familyRoleProfiles) && source.familyRoleProfiles.length > 0
        ? source.familyRoleProfiles
        : base.familyRoleProfiles,
    businessInvoicesQuotes: Array.isArray(source.businessInvoicesQuotes)
      ? source.businessInvoicesQuotes
      : [],
    businessContracts: Array.isArray(source.businessContracts) ? source.businessContracts : [],
    rentalAssets: Array.isArray(source.rentalAssets) ? source.rentalAssets : [],
    inventoryStockItems: Array.isArray(source.inventoryStockItems)
      ? source.inventoryStockItems
      : [],
    supportReplyDrafts: Array.isArray(source.supportReplyDrafts) ? source.supportReplyDrafts : [],
    publicPriceMonitors: Array.isArray(source.publicPriceMonitors)
      ? source.publicPriceMonitors
      : [],
    marketingPostDrafts: Array.isArray(source.marketingPostDrafts)
      ? source.marketingPostDrafts
      : [],
    dataDatasets: Array.isArray(source.dataDatasets) ? source.dataDatasets : [],
    dataChartPresets: Array.isArray(source.dataChartPresets) ? source.dataChartPresets : [],
    sqlQueryHistory: Array.isArray(source.sqlQueryHistory) ? source.sqlQueryHistory : [],
    scheduledDataReports: Array.isArray(source.scheduledDataReports)
      ? source.scheduledDataReports
      : [],
    dataKpiCards: Array.isArray(source.dataKpiCards) ? source.dataKpiCards : base.dataKpiCards,
    dataConnectors: Array.isArray(source.dataConnectors)
      ? source.dataConnectors.map((c: DataConnectorConfig) => ({
          ...c,
          hasSecret: c.vaultSecretKey ? hasNamedSecret(c.vaultSecretKey) : Boolean(c.hasSecret),
          untrustedExternal: true as const,
        }))
      : [],
    pdfJobs: Array.isArray(source.pdfJobs) ? source.pdfJobs : [],
    documentTemplates:
      Array.isArray(source.documentTemplates) && source.documentTemplates.length > 0
        ? source.documentTemplates
        : base.documentTemplates,
    letterDrafts: Array.isArray(source.letterDrafts) ? source.letterDrafts : [],
    docSummaryDiffs: Array.isArray(source.docSummaryDiffs) ? source.docSummaryDiffs : [],
    archivedDocuments: Array.isArray(source.archivedDocuments) ? source.archivedDocuments : [],
    barcodeQrRecords: Array.isArray(source.barcodeQrRecords) ? source.barcodeQrRecords : [],
    noteTemplates: Array.isArray(source.noteTemplates) ? source.noteTemplates : [],
    folderOrgRules: Array.isArray(source.folderOrgRules) ? source.folderOrgRules : [],
    integrationEndpoints: Array.isArray(source.integrationEndpoints)
      ? source.integrationEndpoints.map((ep: IntegrationEndpointConfig) => ({
          ...ep,
          hasSecret: ep.vaultSecretKey ? hasNamedSecret(ep.vaultSecretKey) : Boolean(ep.hasSecret),
        }))
      : [],
    mqttMessages: Array.isArray(source.mqttMessages) ? source.mqttMessages : [],
    mqttTriggerBindings: Array.isArray(source.mqttTriggerBindings)
      ? source.mqttTriggerBindings
      : [],
    zigbeeDevices: Array.isArray(source.zigbeeDevices) ? source.zigbeeDevices : [],
    caldavEvents: Array.isArray(source.caldavEvents) ? source.caldavEvents : [],
    webdavFiles: Array.isArray(source.webdavFiles) ? source.webdavFiles : [],
    immichAssets: Array.isArray(source.immichAssets) ? source.immichAssets : [],
    paperlessDocs: Array.isArray(source.paperlessDocs) ? source.paperlessDocs : [],
    mediaServerSessions: Array.isArray(source.mediaServerSessions)
      ? source.mediaServerSessions
      : [],
    dnsFilterStats: source.dnsFilterStats || base.dnsFilterStats,
    monitoringTargets: Array.isArray(source.monitoringTargets) ? source.monitoringTargets : [],
    agentRoleTemplates:
      Array.isArray(source.agentRoleTemplates) && source.agentRoleTemplates.length > 0
        ? source.agentRoleTemplates
        : base.agentRoleTemplates,
    agentTeamTemplates:
      Array.isArray(source.agentTeamTemplates) && source.agentTeamTemplates.length > 0
        ? source.agentTeamTemplates
        : base.agentTeamTemplates,
    agentDebateSessions: Array.isArray(source.agentDebateSessions)
      ? source.agentDebateSessions
      : [],
    agentToneProfiles:
      Array.isArray(source.agentToneProfiles) && source.agentToneProfiles.length > 0
        ? source.agentToneProfiles
        : base.agentToneProfiles,
    agentHandoffProtocols: Array.isArray(source.agentHandoffProtocols)
      ? source.agentHandoffProtocols
      : [],
    agentSandboxTestRuns: Array.isArray(source.agentSandboxTestRuns)
      ? source.agentSandboxTestRuns
      : [],
    communityAgentTemplateSources: Array.isArray(source.communityAgentTemplateSources)
      ? source.communityAgentTemplateSources
      : [],
    privacyRetentionRules:
      Array.isArray(source.privacyRetentionRules) && source.privacyRetentionRules.length > 0
        ? source.privacyRetentionRules
        : base.privacyRetentionRules,
    privacyAccessLogs: Array.isArray(source.privacyAccessLogs) ? source.privacyAccessLogs : [],
    privacyForgetRuns: Array.isArray(source.privacyForgetRuns) ? source.privacyForgetRuns : [],
    vaultEncryptedFolders: Array.isArray(source.vaultEncryptedFolders)
      ? source.vaultEncryptedFolders
      : [],
    encryptedExportRecords: Array.isArray(source.encryptedExportRecords)
      ? source.encryptedExportRecords
      : [],
    habitRuleSuggestions: Array.isArray(source.habitRuleSuggestions)
      ? source.habitRuleSuggestions
      : [],
    selfHealingProposals: Array.isArray(source.selfHealingProposals)
      ? source.selfHealingProposals
      : [],
    autonomyExperiments: Array.isArray(source.autonomyExperiments)
      ? source.autonomyExperiments
      : [],
    actionPlanPreviews: Array.isArray(source.actionPlanPreviews) ? source.actionPlanPreviews : [],
    riskPostActionAlerts: Array.isArray(source.riskPostActionAlerts)
      ? source.riskPostActionAlerts
      : [],
    dailyLessonsLearned: Array.isArray(source.dailyLessonsLearned)
      ? source.dailyLessonsLearned
      : [],
    taskCheckpoints: Array.isArray(source.taskCheckpoints) ? source.taskCheckpoints : [],
    resourceScheduleDecisions: Array.isArray(source.resourceScheduleDecisions)
      ? source.resourceScheduleDecisions
      : [],
    costEfficiencyAdvices: Array.isArray(source.costEfficiencyAdvices)
      ? source.costEfficiencyAdvices
      : [],
    voiceCommandRecords: Array.isArray(source.voiceCommandRecords)
      ? source.voiceCommandRecords
      : [],
    voiceFeedbackEvents: Array.isArray(source.voiceFeedbackEvents)
      ? source.voiceFeedbackEvents
      : [],
    voiceConversationTurns: Array.isArray(source.voiceConversationTurns)
      ? source.voiceConversationTurns
      : [],
    voiceDailySummaries: Array.isArray(source.voiceDailySummaries)
      ? source.voiceDailySummaries
      : [],
    syncthingFolders: Array.isArray(source.syncthingFolders) ? source.syncthingFolders : [],
    downloadJobs: Array.isArray(source.downloadJobs) ? source.downloadJobs : [],
    folderWatchRules: Array.isArray(source.folderWatchRules) ? source.folderWatchRules : [],
    expiringShareLinks: Array.isArray(source.expiringShareLinks) ? source.expiringShareLinks : [],
    imageProcessResults: Array.isArray(source.imageProcessResults)
      ? source.imageProcessResults
      : [],
    reportBundles: Array.isArray(source.reportBundles) ? source.reportBundles : [],
    chaosTestRuns: Array.isArray(source.chaosTestRuns) ? source.chaosTestRuns : [],
    piBenchmarkRuns: Array.isArray(source.piBenchmarkRuns) ? source.piBenchmarkRuns : [],
    uiSnapshotChecks: Array.isArray(source.uiSnapshotChecks) ? source.uiSnapshotChecks : [],
    securityCiReports: Array.isArray(source.securityCiReports) ? source.securityCiReports : [],
    upgradeSimRuns: Array.isArray(source.upgradeSimRuns) ? source.upgradeSimRuns : [],
    installerMatrixRuns: Array.isArray(source.installerMatrixRuns)
      ? source.installerMatrixRuns
      : [],
    docVerifyRuns: Array.isArray(source.docVerifyRuns) ? source.docVerifyRuns : [],
    changeImpactRuns: Array.isArray(source.changeImpactRuns) ? source.changeImpactRuns : [],
    auditChainAnchor: source.auditChainAnchor,
  };

  saveState(migrated);
  return migrated;
}
