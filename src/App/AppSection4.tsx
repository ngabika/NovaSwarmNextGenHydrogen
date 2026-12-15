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

export function AppSection4(props: { ctx: Record<string, any> }) {
  const { activeMainMenu, lang, moreSheetOpen, openMenu, setMoreSheetOpen } = props.ctx;
  return (
    <>
      <nav
        aria-label={tr(lang, 'mobileNavAria')}
        data-testid="mobile-bottom-nav"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-1 flex items-center justify-around"
      >
        {(
          [
            {
              id: 'chat',
              label: tx(lang, 'Beszélgetés'),
              icon: <MessageSquare className="h-4 w-4" />,
            },
            { id: 'agents', label: tx(lang, 'Ágensek'), icon: <Bot className="h-4 w-4" /> },
            { id: 'tasks', label: tx(lang, 'Feladatok'), icon: <ListTodo className="h-4 w-4" /> },
            { id: 'memory', label: tx(lang, 'Memória'), icon: <Brain className="h-4 w-4" /> },
          ] as const
        ).map((item: any) => (
          <button
            key={item.id}
            type="button"
            data-testid={`mobile-nav-${item.id}`}
            onClick={() => openMenu(item.id)}
            className={`min-h-[44px] min-w-[56px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium rounded-lg whitespace-nowrap shrink-0 ${
              activeMainMenu === item.id && !moreSheetOpen
                ? 'text-slate-900 dark:text-slate-100 font-semibold bg-slate-100 dark:bg-slate-800'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
        <button
          type="button"
          data-testid="mobile-nav-more"
          aria-expanded={moreSheetOpen}
          onClick={() => setMoreSheetOpen((v: any) => !v)}
          className={`min-h-[44px] min-w-[56px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium rounded-lg whitespace-nowrap shrink-0 ${
            moreSheetOpen || ['automations', 'providers', 'system'].includes(activeMainMenu)
              ? 'text-slate-900 dark:text-slate-100 font-semibold bg-slate-100 dark:bg-slate-800'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="h-4 w-4" />
          <span>{tx(lang, 'Több')}</span>
        </button>
      </nav>
    </>
  );
}
