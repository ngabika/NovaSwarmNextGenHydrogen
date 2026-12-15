import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Brain,
  Command,
  Cpu,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Layers,
  ListTodo,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plug,
  Send,
  Settings as SettingsIcon,
  Shield,
  StickyNote,
  Sun,
  Terminal as TerminalIcon,
  Wifi,
  X,
} from 'lucide-react';
import type {
  HardwareMetrics,
  LanguageCode,
  NovaSwarmState,
  PhoenixAutonomyStatus,
  SandboxCapabilities,
  SudoCheckStatus,
} from '../../shared/types';
import { AppDrawer } from '../components/AppDrawer';
import { InfoHint } from '../components/InfoHint';
import { PWAControls } from '../components/PWAControls';
import type { TerminalSessionSummary } from '../components/TerminalView';
import {
  getMainMenuForView,
  MAIN_MENUS,
  MODULE_DEFINITIONS,
  resolveLegacyRoute,
  type MainMenuId,
  type ViewRouteId,
} from '../featureManifest';
import {
  applyAccessibilityToDocument,
  getAccessibilityPrefs,
  getHiddenModules,
  getUiComplexityMode,
  isGuidedTourDismissed,
  migrateLegacyUiPreferences,
  resetHiddenModules,
  setGuidedTourDismissed,
  setModuleHidden,
  setUiComplexityMode,
  type UiComplexityMode,
  type UiFontScale,
} from '../utils/uiPrefs';
import {
  getLanguageDir,
  getSavedLanguage,
  isSupportedLanguage,
  LocaleProvider,
  saveLanguagePreference,
  SUPPORTED_LANGUAGES,
  tr,
  tx,
} from '../locales/translations';

const OverviewDashboard = lazy(() =>
  import('../components/OverviewDashboard').then((m) => ({ default: m.OverviewDashboard }))
);

const SwarmChatView = lazy(() =>
  import('../components/SwarmChatView').then((m) => ({ default: m.SwarmChatView }))
);

const WorkbenchView = lazy(() =>
  import('../components/WorkbenchView').then((m) => ({ default: m.WorkbenchView }))
);

const OrgAgentsView = lazy(() =>
  import('../components/OrgAgentsView').then((m) => ({ default: m.OrgAgentsView }))
);

const MemoryDreamingView = lazy(() =>
  import('../components/MemoryDreamingView').then((m) => ({ default: m.MemoryDreamingView }))
);

const ModelsRouterView = lazy(() =>
  import('../components/ModelsRouterView').then((m) => ({ default: m.ModelsRouterView }))
);

const McpSkillsView = lazy(() =>
  import('../components/McpSkillsView').then((m) => ({ default: m.McpSkillsView }))
);

const EcosystemView = lazy(() =>
  import('../components/EcosystemView').then((m) => ({ default: m.EcosystemView }))
);

const TerminalView = lazy(() =>
  import('../components/TerminalView').then((m) => ({ default: m.TerminalView }))
);

const SystemOpsView = lazy(() =>
  import('../components/SystemOpsView').then((m) => ({ default: m.SystemOpsView }))
);

const AutonomyCenterView = lazy(() =>
  import('../components/AutonomyCenterView').then((m) => ({ default: m.AutonomyCenterView }))
);

const SettingsView = lazy(() =>
  import('../components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const ModulesPage = lazy(() =>
  import('../components/ModulesPage').then((m) => ({ default: m.ModulesPage }))
);

export function AppSection3(props: { ctx: Record<string, any> }) {
  const {
    activeNavLabel,
    activeSubNavItems,
    activeTab,
    cacheSize,
    creatingPhoenixSnap,
    externalDraft,
    fetchState,
    handleChangeUiMode,
    handleLanguageChange,
    handleOperatorLogout,
    handleResetHiddenModules,
    handleToggleHiddenModule,
    hardware,
    hiddenModules,
    lanPingMs,
    lang,
    navigateTo,
    navigateToPasswordSetup,
    passwordBannerSnoozedUntil,
    phoenixAutonomy,
    reminderBanner,
    requestedInnerTab,
    requestedSubTab,
    sandboxBackend,
    sandboxCapabilities,
    scratchpadOpen,
    setActiveTab,
    setCreatingPhoenixSnap,
    setExternalDraft,
    setGuidedTourOpen,
    setGuidedTourStep,
    setMobileNavOpen,
    setPaletteOpen,
    setReminderBanner,
    setScratchpadOpen,
    setShortcutsOpen,
    snoozePasswordBanner7Days,
    state,
    sudoStatus,
    terminalSessions,
    uiComplexityMode,
  } = props.ctx;
  return (
    <>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 shrink-0 overflow-visible relative z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              aria-label={tr(lang, 'openNavAria')}
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
              <span className="hidden sm:inline">{tr(lang, 'appName')} / </span>
              {activeNavLabel}
            </span>
          </div>

          {/* Simple / Advanced Mode Toggle & Search */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              data-testid="header-search-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Command className="h-3 w-3" />
              <span>{tr(lang, 'quickSearch')}</span>
            </button>

            <div
              role="group"
              aria-label={tx(lang, 'Nézet összetettsége')}
              className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-medium"
            >
              <button
                type="button"
                data-testid="mode-simple-btn"
                onClick={() => handleChangeUiMode('simple')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  uiComplexityMode === 'simple'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tx(lang, 'Egyszerű')}
              </button>
              <button
                type="button"
                data-testid="mode-advanced-btn"
                onClick={() => handleChangeUiMode('advanced')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  uiComplexityMode === 'advanced'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tx(lang, 'Haladó')}
              </button>
            </div>
          </div>

          <div className="hidden 2xl:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span>
              {state.settings.fullAutonomousMode
                ? tr(lang, 'hostPermAutonomous')
                : state.settings.hostPermissionsGranted
                  ? tr(lang, 'hostPermGranted')
                  : tr(lang, 'hostPermRestricted')}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-mono tabular-nums ${state.settings.privacyMaskEnabled ? 'blur-sm select-none' : ''}`}
            >
              ${state.settings.dailySpendUsd.toFixed(3)} / $
              {state.settings.dailyCostLimitUsd.toFixed(2)}
            </span>
            {state.settings.killSwitchActive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-red-700 font-semibold">
                  {tr(lang, 'killSwitchActiveBadge')}
                </span>
              </>
            )}
          </div>

          <div className="shrink-0 flex items-center gap-1 sm:gap-1.5">
            <select
              aria-label={tr(lang, 'languageSwitchLabel')}
              title={tr(lang, 'languageSwitchLabel')}
              value={lang}
              onChange={(e: any) => void handleLanguageChange(e.target.value as LanguageCode)}
              className="px-1.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shrink-0"
            >
              {SUPPORTED_LANGUAGES.map((opt: any) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName}
                </option>
              ))}
            </select>
            <button
              type="button"
              title={tr(lang, 'themeToggleTitle')}
              aria-label={tr(lang, 'themeToggleTitle')}
              onClick={async () => {
                const next = state.settings.themeMode === 'dark' ? 'light' : 'dark';
                await fetch('/api/settings', {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ themeMode: next }),
                });
                await fetchState();
              }}
              className="p-1.5 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              {state.settings.themeMode === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              title={tr(lang, 'privacyMaskTitle')}
              aria-label={tr(lang, 'privacyMaskTitle')}
              onClick={async () => {
                await fetch('/api/settings', {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    privacyMaskEnabled: !state.settings.privacyMaskEnabled,
                  }),
                });
                await fetchState();
              }}
              className={`hidden sm:inline-flex p-1.5 border rounded-lg shrink-0 ${
                state.settings.privacyMaskEnabled
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {state.settings.privacyMaskEnabled ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
            <div
              className="hidden lg:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg shrink-0"
              title={tr(lang, 'lanPingTitle')}
            >
              <Wifi className="h-3 w-3" />
              <span>{lanPingMs !== null ? `${lanPingMs}ms` : 'LAN'}</span>
            </div>
            <button
              type="button"
              title={tr(lang, 'scratchpadBtnTitle')}
              aria-label={tr(lang, 'scratchpadBtnTitle')}
              onClick={() => setScratchpadOpen((v: any) => !v)}
              className={`hidden sm:inline-flex p-1.5 border rounded-lg shrink-0 ${
                scratchpadOpen
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <StickyNote className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={tr(lang, 'shortcutsBtnTitle')}
              aria-label={tr(lang, 'shortcutsBtnTitle')}
              onClick={() => setShortcutsOpen(true)}
              className="hidden sm:inline-flex p-1.5 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
            <div className="hidden md:block">
              <PWAControls webPushEnabled={state.settings.webPushEnabled !== false} />
            </div>
            {state.settings.webAuthEnabled && (
              <button
                type="button"
                onClick={() => void handleOperatorLogout()}
                title={tr(lang, 'lockLogoutTitle')}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tr(lang, 'lockLogoutBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateTo('system', 'ops')}
              title={`${tr(lang, 'approvalsPendingShort')}: ${state.approvals.filter((a: any) => a.status === 'pending').length}`}
              aria-label={`${tr(lang, 'approvalsPendingShort')}: ${state.approvals.filter((a: any) => a.status === 'pending').length}`}
              className="px-2 sm:px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
            >
              <Shield className="h-3.5 w-3.5 sm:hidden" />
              <span className="hidden 2xl:inline">{tr(lang, 'approvalsPending')}: </span>
              <span className="hidden sm:inline 2xl:hidden">
                {tr(lang, 'approvalsPendingShort')}:{' '}
              </span>
              <span>{state.approvals.filter((a: any) => a.status === 'pending').length}</span>
            </button>
          </div>
        </header>

        {!state.settings.webAuthEnabled && Date.now() >= passwordBannerSnoozedUntil && (
          <div
            role="status"
            data-testid="passwordless-lan-banner"
            className="bg-amber-100 dark:bg-amber-950/70 border-b border-amber-300 dark:border-amber-800 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100"
          >
            <span className="inline-flex items-center gap-2 font-semibold">
              <KeyRound className="h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300" />
              {tr(lang, 'passwordlessBannerText')}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={navigateToPasswordSetup}
                className="px-3 py-1 text-[11px] font-semibold bg-amber-900 text-white rounded hover:bg-amber-950 whitespace-nowrap"
              >
                {tr(lang, 'setPasswordBtn')}
              </button>
              <button
                type="button"
                aria-label={tr(lang, 'snooze7DaysAria')}
                onClick={snoozePasswordBanner7Days}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-amber-900 dark:text-amber-200 hover:bg-amber-200/60 dark:hover:bg-amber-900/40 rounded"
              >
                <X className="h-3.5 w-3.5" />
                <span>{tr(lang, 'snooze7DaysBtn')}</span>
              </button>
            </div>
          </div>
        )}

        {state.settings.webAuthEnabled && !state.settings.webAuthHasPassword && (
          <div className="bg-red-50 dark:bg-red-950/60 border-b border-red-300 dark:border-red-800 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900 dark:text-red-100">
            <span className="inline-flex items-center gap-2 font-semibold">
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              {tr(lang, 'halfInstalledBannerText')}
            </span>
            <button
              type="button"
              onClick={navigateToPasswordSetup}
              className="px-2.5 py-1 text-[11px] font-semibold bg-red-700 text-white rounded hover:bg-red-800"
            >
              {tr(lang, 'setPasswordBtn')}
            </button>
          </div>
        )}

        {(state.settings.totalAutonomyEnabled ||
          state.settings.fullAutonomyProfileEnabled ||
          state.settings.lockdownActive) && (
          <div
            role="alert"
            className={`${
              state.settings.lockdownActive
                ? 'bg-red-800 border-red-950'
                : 'bg-red-600 border-red-800'
            } text-white border-b px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs`}
          >
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {state.settings.lockdownActive
                ? tr(lang, 'lockdownBannerText')
                : state.settings.totalAutonomyEnabled
                  ? tr(lang, 'totalAutonomyBannerText')
                  : tr(lang, 'fullAutonomyBannerText')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {phoenixAutonomy?.staleWarning && !state.settings.lockdownActive && (
                <button
                  type="button"
                  disabled={creatingPhoenixSnap}
                  onClick={async () => {
                    setCreatingPhoenixSnap(true);
                    try {
                      await fetch('/api/v3/phoenix/snapshot', { method: 'POST' });
                      await fetchState();
                    } finally {
                      setCreatingPhoenixSnap(false);
                    }
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-amber-300 text-slate-950 rounded hover:bg-amber-200 disabled:opacity-60 whitespace-nowrap"
                >
                  {creatingPhoenixSnap ? tr(lang, 'phoenixSavingBtn') : tr(lang, 'phoenixSaveBtn')}
                </button>
              )}
              {!state.settings.lockdownActive && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/total-autonomy/lockdown', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ reason: tr(lang, 'bannerStopReason') }),
                    });
                    await fetchState();
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-red-950 text-white rounded hover:bg-black whitespace-nowrap"
                >
                  {tr(lang, 'emergencyStopBtn')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('autonomy')}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white text-red-700 rounded hover:bg-red-50 whitespace-nowrap"
              >
                {tr(lang, 'autonomyCenterBtn')}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-2.5 py-1 text-[11px] font-semibold bg-red-700/80 text-white border border-red-400 rounded hover:bg-red-700 whitespace-nowrap"
              >
                {tr(lang, 'settingsBtn')}
              </button>
            </div>
          </div>
        )}

        {!state.settings.fullAutonomyProfileEnabled && phoenixAutonomy?.staleWarning && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {phoenixAutonomy.warningMessage}
            </span>
          </div>
        )}

        {reminderBanner && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 flex items-center justify-between text-xs text-amber-900">
            <span className="inline-flex items-center gap-2 font-medium">
              <Bell className="h-3.5 w-3.5" />
              {reminderBanner}
            </span>
            <button
              type="button"
              onClick={() => setReminderBanner(null)}
              className="text-amber-700 hover:text-amber-950"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main
          className={`flex-1 overflow-y-auto ${
            state.settings.compactUiMode ? 'p-3 sm:p-4 pb-20 lg:pb-4' : 'p-4 sm:p-6 pb-20 lg:pb-6'
          }`}
        >
          {activeSubNavItems.length > 0 && (
            <div
              role="navigation"
              aria-label={tx(lang, 'Almenü navigáció')}
              className="mb-4 flex flex-wrap items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit max-w-full"
            >
              {activeSubNavItems.map((sub: any) => {
                const isSubActive = activeTab === sub.viewId;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    data-testid={`subnav-${sub.id}`}
                    onClick={() => navigateTo(sub.viewId, sub.subTab)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isSubActive
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>
          )}

          <Suspense
            fallback={
              <div className="p-8 text-xs text-slate-500 font-mono">
                {tr(lang, 'viewLoadingText')}
              </div>
            }
          >
            {activeTab === 'overview' && (
              <OverviewDashboard
                state={state}
                hardware={hardware}
                uiMode={uiComplexityMode}
                onNavigate={(tab: any, sub: any, inner: any) => navigateTo(tab, sub, inner)}
                onOpenGuidedTour={() => {
                  setGuidedTourStep(0);
                  setGuidedTourOpen(true);
                }}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'swarm' && (
              <SwarmChatView
                language={lang}
                agents={state.agents}
                threads={state.threads}
                messages={state.messages}
                kanban={state.kanban}
                ideas={state.ideas}
                promptTemplates={state.promptTemplates || []}
                artifacts={state.artifacts || []}
                settings={state.settings}
                externalDraft={externalDraft}
                requestedSubTab={requestedSubTab}
                onNavigate={(tab: any, sub: any) => navigateTo(tab, sub)}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'workbench' && (
              <WorkbenchView
                state={state}
                requestedSubTab={requestedSubTab}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'agents' && (
              <OrgAgentsView
                language={lang}
                agents={state.agents}
                mcpServers={state.mcpServers}
                kanban={state.kanban}
                federationPeers={state.federationPeers}
                federationEnabled={state.settings.federationEnabled}
                agentBenchmarks={state.agentBenchmarks || []}
                nightShiftRuns={state.nightShiftRuns || []}
                requestedSubTab={requestedSubTab}
                uiComplexityMode={uiComplexityMode}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'memory' && (
              <MemoryDreamingView
                language={lang}
                memories={state.memories}
                dreamJournal={state.dreamJournal}
                dreamSkillDrafts={state.dreamSkillDrafts || []}
                reflexionSuggestions={state.reflexionSuggestions || []}
                settings={state.settings}
                requestedSubTab={requestedSubTab}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'models' && (
              <ModelsRouterView
                language={lang}
                settings={state.settings}
                discoveredModels={state.discoveredModels}
                keyModelMatrix={state.keyModelMatrix || []}
                routedCallLogs={state.routedCallLogs || []}
                queuedLlmRequests={state.queuedLlmRequests || []}
                quotas={state.quotas}
                virtualKeys={state.virtualKeys}
                gatewayAnalytics={state.gatewayAnalytics}
                cacheSize={cacheSize}
                requestedSubTab={requestedSubTab}
                uiComplexityMode={uiComplexityMode}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'mcp' && (
              <McpSkillsView
                language={lang}
                mcpServers={state.mcpServers}
                mcpPendingInstalls={state.mcpPendingInstalls || []}
                skills={state.skills}
                channelConnectors={state.channelConnectors}
                pairingRequests={state.pairingRequests}
                agents={state.agents}
                settings={state.settings}
                uiComplexityMode={uiComplexityMode}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'ecosystem' && (
              <EcosystemView
                state={state}
                requestedSubTab={requestedSubTab}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'terminal' && (
              <TerminalView
                language={lang}
                hostPermissionsGranted={state.settings.hostPermissionsGranted}
                sessions={terminalSessions}
                onRefreshState={fetchState}
                onOpenSettings={() => navigateTo('settings')}
                onSendToSwarm={(draftText: any) => {
                  setExternalDraft({ text: draftText, nonce: Date.now() });
                  navigateTo('swarm');
                }}
              />
            )}
            {activeTab === 'system' && (
              <SystemOpsView
                language={lang}
                hardware={hardware}
                approvals={state.approvals}
                cronTasks={state.cronTasks}
                backups={state.backups}
                auditLogs={state.auditLogs}
                uptimeTargets={state.uptimeTargets}
                sslTargets={state.sslTargets || []}
                sshProfiles={state.sshProfiles || []}
                clusterNodes={state.clusterNodes || []}
                settings={state.settings}
                state={state}
                sandboxBackend={sandboxBackend}
                sandboxCapabilities={sandboxCapabilities}
                sudoStatus={sudoStatus}
                phoenixAutonomy={phoenixAutonomy}
                requestedSubTab={requestedSubTab}
                requestedInnerTab={requestedInnerTab}
                uiComplexityMode={uiComplexityMode}
                onOpenAdvancedSettings={() => navigateTo('settings', 'advanced')}
                onNavigate={(tab: any, sub: any, inner: any) => navigateTo(tab, sub, inner)}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'autonomy' && (
              <AutonomyCenterView
                settings={state.settings}
                requestedSubTab={requestedSubTab}
                uiComplexityMode={uiComplexityMode}
                onNavigate={(tab: any, sub: any) => navigateTo(tab, sub)}
                onOpenAdvancedSettings={() => navigateTo('settings', 'advanced')}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                language={lang}
                settings={state.settings}
                sandboxCapabilities={sandboxCapabilities}
                sudoStatus={sudoStatus}
                phoenixAutonomy={phoenixAutonomy}
                uiComplexityMode={uiComplexityMode}
                requestedSubTab={requestedSubTab}
                onRefreshState={fetchState}
              />
            )}
            {activeTab === 'modules' && (
              <ModulesPage
                hiddenModules={hiddenModules}
                onToggleModule={handleToggleHiddenModule}
                onResetAll={handleResetHiddenModules}
                onOpenModule={(viewId: any, subTab: any) => navigateTo(viewId, subTab)}
                onOpenSearch={() => setPaletteOpen(true)}
              />
            )}
          </Suspense>
        </main>
      </div>
    </>
  );
}
