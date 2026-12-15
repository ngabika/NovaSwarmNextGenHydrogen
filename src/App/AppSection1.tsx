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

export function AppSection1(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
      <AppDrawer
        open={drawerOpen || mobileNavOpen}
        pinned={drawerPinned}
        onClose={() => {
          setDrawerOpen(false);
          setMobileNavOpen(false);
        }}
        onTogglePin={() => {
          setDrawerPinned((prev: any) => {
            const next = !prev;
            try {
              localStorage.setItem('novaswarm.drawer.pinned', next ? '1' : '0');
            } catch {
              // ignore
            }
            return next;
          });
        }}
        activeMainMenu={activeMainMenu}
        activeView={activeTab}
        activeSubTab={requestedSubTab?.id}
        favoriteIds={[]}
        recentIds={[]}
        pendingApprovalsCount={
          state?.approvals?.filter((a: any) => a.status === 'pending').length || 0
        }
        passwordConfigured={Boolean(state?.settings?.webAuthHasPassword)}
        lockdownActive={Boolean(state?.settings?.lockdownActive)}
        onNavigateEntry={(entry: any) => {
          navigateTo(entry.targetView, entry.targetSubTab, entry.targetInnerTab);
        }}
        onOpenModules={() => navigateTo('modules')}
        onOpenSettings={() => navigateTo('settings')}
        onEmergencyStop={() => {
          void fetch('/api/total-autonomy/lockdown', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reason: 'Kézi vészleállítás a menüből' }),
          }).then(() => void fetchState());
        }}
      />
    </>
  );
}
