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

export function AppSection2(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
      <aside
        className={`fixed inset-y-0 ltr:left-0 rtl:right-0 z-40 w-64 bg-white dark:bg-slate-900 ltr:border-r rtl:border-l border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen
            ? 'translate-x-0'
            : 'max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full'
        }`}
      >
        <div className="overflow-y-auto flex-1">
          <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {tr(lang, 'appName')}
            </span>
            <button
              type="button"
              aria-label={tr(lang, 'closeNavAria')}
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1 text-slate-500 dark:text-slate-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="px-3 pt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex-1 flex items-center justify-between px-3 py-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Command className="h-3.5 w-3.5 shrink-0" />
                {tr(lang, 'quickSearch')}
              </span>
              <span className="font-mono text-[10px] text-slate-400 shrink-0">Ctrl+K</span>
            </button>
            <InfoHint
              theme={hintTheme}
              align="right"
              label={tr(lang, 'quickSearchHintTitle')}
              description={tr(lang, 'quickSearchHintDesc')}
            />
          </div>

          <nav className="p-3 space-y-1.5" aria-label={tr(lang, 'mainNavLabel')}>
            {visibleMainMenus.map((menu: any) => {
              const isSelected = activeMainMenu === menu.id;
              return (
                <div key={menu.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid={`nav-menu-${menu.id}`}
                    onClick={() => openMenu(menu.id)}
                    className={`flex-1 min-w-0 min-h-[40px] flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors text-start ${
                      isSelected
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {menuIcons[menu.id]}
                    <span className="truncate">{tx(lang, menu.labelHu as never)}</span>
                  </button>
                  <InfoHint
                    theme={hintTheme}
                    align="right"
                    label={tx(lang, menu.labelHu as never)}
                    description={tx(lang, menu.descriptionHu as never)}
                  />
                </div>
              );
            })}
          </nav>
        </div>

        {/* Compact Status Footer */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Shield className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {tr(lang, 'supervisorPanelTitle')}
              </span>
              <InfoHint
                theme={hintTheme}
                align="right"
                label={tr(lang, 'supervisorPanelTitle')}
                description={tr(lang, 'supervisorPanelDesc')}
              />
            </div>
            <span
              className={`text-[11px] font-semibold shrink-0 ${
                state.supervisor.status === 'nominal'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : state.supervisor.status === 'warning'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-red-700 dark:text-red-400'
              }`}
            >
              {state.supervisor.status === 'nominal'
                ? tr(lang, 'supervisorNominal')
                : state.supervisor.status === 'warning'
                  ? tr(lang, 'supervisorWarning')
                  : tr(lang, 'supervisorAlert')}
            </span>
          </div>

          {hardware && (
            <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 flex justify-between">
              <span>CPU {hardware.cpuLoadPercent}%</span>
              <span>RAM {hardware.ramPercent}%</span>
              <span>
                {hardware.temperatureCelsius !== null
                  ? `${hardware.temperatureCelsius}°C`
                  : 'Linux'}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={async () => {
              await fetch('/api/supervisor/audit', { method: 'POST' });
              await fetchState();
            }}
            className="w-full px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
          >
            {tr(lang, 'quickHealthCheck')}
          </button>
        </div>
      </aside>
    </>
  );
}
