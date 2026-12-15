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
import { AppSection1 } from '../App/AppSection1';
import { AppSection2 } from '../App/AppSection2';
import { AppSection3 } from '../App/AppSection3';
import { AppSection4 } from '../App/AppSection4';
import { AppSection5 } from '../App/AppSection5';
import { AppSection6 } from '../App/AppSection6';
import { AppSection7 } from '../App/AppSection7';
import { AppSection8 } from '../App/AppSection8';

const CommandPalette = lazy(() =>
  import('../components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);

export function AppPart1(props: { ctx: Record<string, any> }) {
  const {
    activeMainMenu,
    activeNavLabel,
    activeSubNavItems,
    activeTab,
    cacheSize,
    creatingPhoenixSnap,
    drawerOpen,
    drawerPinned,
    externalDraft,
    fetchState,
    guidedTourOpen,
    guidedTourStep,
    handleChangeUiMode,
    handleLanguageChange,
    handleOperatorLogout,
    handleQuickAction,
    handleResetHiddenModules,
    handleToggleHiddenModule,
    hardware,
    hiddenModules,
    hintTheme,
    lanPingMs,
    lang,
    menuIcons,
    mobileNavOpen,
    moreSheetOpen,
    navigateTo,
    navigateToPasswordSetup,
    openMenu,
    paletteOpen,
    passwordBannerSnoozedUntil,
    phoenixAutonomy,
    reminderBanner,
    requestedInnerTab,
    requestedSubTab,
    sandboxBackend,
    sandboxCapabilities,
    scratchpadOpen,
    scratchpadText,
    setActiveTab,
    setCreatingPhoenixSnap,
    setDrawerOpen,
    setDrawerPinned,
    setExternalDraft,
    setGuidedTourOpen,
    setGuidedTourStep,
    setMobileNavOpen,
    setMoreSheetOpen,
    setPaletteOpen,
    setReminderBanner,
    setScratchpadOpen,
    setScratchpadText,
    setShortcutsOpen,
    shortcutsOpen,
    snoozePasswordBanner7Days,
    state,
    sudoStatus,
    terminalSessions,
    uiComplexityMode,
    visibleMainMenus,
  } = props.ctx;
  return (
    <>
      <LocaleProvider lang={lang} setLang={(next: any) => void handleLanguageChange(next)}>
        <div
          dir={getLanguageDir(lang)}
          className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-clip"
        >
          <AppSection1
            ctx={{
              activeMainMenu,
              activeTab,
              drawerOpen,
              drawerPinned,
              fetchState,
              mobileNavOpen,
              navigateTo,
              requestedSubTab,
              setDrawerOpen,
              setDrawerPinned,
              setMobileNavOpen,
              state,
            }}
          />
          {/* Desktop Sidebar & Tablet/Mobile Slide-over */}
          <AppSection2
            ctx={{
              activeMainMenu,
              fetchState,
              hardware,
              hintTheme,
              lang,
              menuIcons,
              mobileNavOpen,
              openMenu,
              setMobileNavOpen,
              setPaletteOpen,
              state,
              visibleMainMenus,
            }}
          />

          {/* Main Content Area */}
          <AppSection3
            ctx={{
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
            }}
          />

          {/* Compact Mobile Bottom Nav Bar (5 primary destinations, >=44px targets) */}
          <AppSection4 ctx={{ activeMainMenu, lang, moreSheetOpen, openMenu, setMoreSheetOpen }} />

          {/* Mobile Több Slide-up Sheet */}
          <AppSection5
            ctx={{
              handleChangeUiMode,
              lang,
              menuIcons,
              moreSheetOpen,
              navigateTo,
              openMenu,
              setMoreSheetOpen,
              setPaletteOpen,
              uiComplexityMode,
              visibleMainMenus,
            }}
          />

          <Suspense fallback={null}>
            <CommandPalette
              open={paletteOpen}
              onClose={() => setPaletteOpen(false)}
              agents={state.agents}
              templates={state.promptTemplates || []}
              memories={state.memories}
              kanban={state.kanban}
              hiddenModules={hiddenModules}
              onNavigate={(tab: any, sub: any, inner: any) => navigateTo(tab, sub, inner)}
              onApplyTemplate={(body: any) => setExternalDraft({ text: body, nonce: Date.now() })}
              onQuickAction={(actionId: any) => void handleQuickAction(actionId)}
            />
          </Suspense>

          <AppSection6
            ctx={{
              fetchState,
              lang,
              scratchpadOpen,
              scratchpadText,
              setActiveTab,
              setExternalDraft,
              setScratchpadOpen,
              setScratchpadText,
            }}
          />

          <AppSection7
            ctx={{ lang, setGuidedTourOpen, setGuidedTourStep, setShortcutsOpen, shortcutsOpen }}
          />

          <AppSection8
            ctx={{
              guidedTourOpen,
              guidedTourStep,
              lang,
              navigateTo,
              setGuidedTourOpen,
              setGuidedTourStep,
            }}
          />
        </div>
      </LocaleProvider>
    </>
  );
}
