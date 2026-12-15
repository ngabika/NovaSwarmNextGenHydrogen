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

export function AppSection6(props: { ctx: Record<string, any> }) {
  const {
    fetchState,
    lang,
    scratchpadOpen,
    scratchpadText,
    setActiveTab,
    setExternalDraft,
    setScratchpadOpen,
    setScratchpadText,
  } = props.ctx;
  return (
    <>
      {scratchpadOpen && (
        <aside
          aria-label={tr(lang, 'scratchpadDrawerTitle')}
          className="fixed bottom-16 ltr:right-4 rtl:left-4 z-40 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <StickyNote className="h-3.5 w-3.5 text-amber-500" />
              {tr(lang, 'scratchpadBtnTitle')}
            </h2>
            <button
              type="button"
              aria-label={tr(lang, 'closeBtn')}
              onClick={() => setScratchpadOpen(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <textarea
            rows={6}
            value={scratchpadText}
            onChange={(e: any) => setScratchpadText(e.target.value)}
            placeholder={tr(lang, 'scratchpadPlaceholder')}
            aria-label={tr(lang, 'scratchpadAria')}
            className="w-full p-2.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setScratchpadText('')}
              className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {tr(lang, 'scratchpadClearBtn')}
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/v7/scratchpad', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: scratchpadText }),
                  });
                  await fetchState();
                }}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                LAN
              </button>
              <button
                type="button"
                disabled={!scratchpadText.trim()}
                onClick={() => {
                  setExternalDraft({ text: scratchpadText.trim(), nonce: Date.now() });
                  setActiveTab('swarm');
                  setScratchpadOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="h-3 w-3" />
                {tr(lang, 'send')}
              </button>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
