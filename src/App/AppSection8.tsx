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

export function AppSection8(props: { ctx: Record<string, any> }) {
  const { guidedTourOpen, guidedTourStep, lang, navigateTo, setGuidedTourOpen, setGuidedTourStep } =
    props.ctx;
  return (
    <>
      {guidedTourOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="guided-tour-title"
          data-testid="guided-tour-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-6 space-y-4 shadow-2xl">
            {(() => {
              const tourSteps = [
                {
                  title: tx(lang, '1. Ma — Helyzetkép és Gyors műveletek'),
                  desc: tx(
                    lang,
                    'A kezdőlapon egyetlen pillantással látod a szolgáltatást, az Ollama állapotot, a teendőket, a gyors gombokat és átrendezheted a kártyákat.'
                  ),
                  actionLabel: tx(lang, 'Ugrás a Ma nézetre'),
                  action: () => navigateTo('overview'),
                },
                {
                  title: tx(lang, '2. Ctrl+K parancskereső és „Mit tud?” katalógus'),
                  desc: tx(
                    lang,
                    'A Ctrl+K gyorskeresővel bármelyik modulra ugorhatsz, a csillaggal kedvenceket jelölhetsz, a „Mit tud?” fülön pedig minden funkció leírását és a változásnaplót is megtalálod.'
                  ),
                  actionLabel: tx(lang, '„Mit tud?” megnyitása'),
                  action: () => navigateTo('system', 'platform', 'discover'),
                },
                {
                  title: tx(lang, '3. Autonómia és a 3 sérthetetlen garancia'),
                  desc: tx(
                    lang,
                    'Az Autonómia központban szabályozhatod a jogosultságokat; a /stop vészleállító, az audit-lánc és a pillanatkép-visszaállítás mindig véd.'
                  ),
                  actionLabel: tx(lang, 'Autonómia központ'),
                  action: () => navigateTo('autonomy'),
                },
                {
                  title: tx(lang, '4. Platform, Modul-áruház és Offline sor'),
                  desc: tx(
                    lang,
                    'Telepíts ellenőrzött bővítményeket szigorú sandboxban, futtass Self-Test és Doctor diagnosztikát, állíts be betűméretet vagy dolgozz offline műveleti sorral.'
                  ),
                  actionLabel: tx(lang, 'Platform & Modul-áruház'),
                  action: () => navigateTo('system', 'platform', 'store'),
                },
              ];
              const step = tourSteps[guidedTourStep] || tourSteps[0];
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wide text-slate-500">
                      {tx(lang, 'Bevezető túra')} · {guidedTourStep + 1}/{tourSteps.length}
                    </span>
                    <button
                      type="button"
                      aria-label={tr(lang, 'closeBtn')}
                      onClick={() => setGuidedTourOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <h2
                    id="guided-tour-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    {step.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.desc}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setGuidedTourDismissed(true);
                          setGuidedTourOpen(false);
                        }}
                        className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        {tx(lang, 'Ne mutassa többet')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          step.action();
                          setGuidedTourOpen(false);
                        }}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {step.actionLabel}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      {guidedTourStep > 0 && (
                        <button
                          type="button"
                          onClick={() => setGuidedTourStep((s: any) => Math.max(0, s - 1))}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                        >
                          {tx(lang, 'Előző')}
                        </button>
                      )}
                      {guidedTourStep < tourSteps.length - 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setGuidedTourStep((s: any) => Math.min(tourSteps.length - 1, s + 1))
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg"
                        >
                          {tx(lang, 'Következő')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setGuidedTourDismissed(true);
                            setGuidedTourOpen(false);
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg"
                        >
                          {tx(lang, 'Kész')}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </>
  );
}
