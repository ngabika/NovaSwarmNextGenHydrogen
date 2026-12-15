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

export function AppSection5(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
      {moreSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/50 flex items-end"
          onClick={() => setMoreSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={tx(lang, 'További menük')}
        >
          <div
            data-testid="mobile-more-sheet"
            onClick={(e: any) => e.stopPropagation()}
            className="w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 rounded-t-2xl p-4 pb-6 space-y-3 max-h-[82vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx(lang, 'További menük és vezérlők')}
              </span>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                aria-label={tr(lang, 'closeBtn')}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  setPaletteOpen(true);
                }}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
              >
                <Command className="h-3.5 w-3.5" />
                {tr(lang, 'quickSearch')}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleChangeUiMode(uiComplexityMode === 'simple' ? 'advanced' : 'simple')
                }
                className="min-h-[44px] px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              >
                {uiComplexityMode === 'simple'
                  ? tx(lang, 'Mód: Egyszerű')
                  : tx(lang, 'Mód: Haladó')}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {visibleMainMenus
                .filter((m: any) => ['automations', 'providers', 'system'].includes(m.id))
                .map((m: any) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openMenu(m.id)}
                    className="min-h-[44px] w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-start"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {menuIcons[m.id]}
                      <span>{tx(lang, m.labelHu as never)}</span>
                    </span>
                    <span className="text-slate-400">→</span>
                  </button>
                ))}
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="min-h-[44px] w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-start"
              >
                <span className="inline-flex items-center gap-2.5">
                  <SettingsIcon className="h-4 w-4" />
                  <span>{tx(lang, 'Beállítások')}</span>
                </span>
                <span className="text-slate-400">→</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('modules')}
                className="min-h-[44px] w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-start"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Plug className="h-4 w-4" />
                  <span>{tx(lang, 'Funkciók')}</span>
                </span>
                <span className="text-slate-400">→</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
