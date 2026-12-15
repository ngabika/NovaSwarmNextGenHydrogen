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
} from '../shared/types';
import { AppDrawer } from './components/AppDrawer';
import { InfoHint } from './components/InfoHint';
import { PWAControls } from './components/PWAControls';
import type { TerminalSessionSummary } from './components/TerminalView';
import {
  getMainMenuForView,
  MAIN_MENUS,
  MODULE_DEFINITIONS,
  resolveLegacyRoute,
  type MainMenuId,
  type ViewRouteId,
} from './featureManifest';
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
} from './utils/uiPrefs';
import {
  getLanguageDir,
  getSavedLanguage,
  isSupportedLanguage,
  LocaleProvider,
  saveLanguagePreference,
  SUPPORTED_LANGUAGES,
  tr,
  tx,
} from './locales/translations';
import { AppSection1 } from './App/AppSection1';
import { AppSection2 } from './App/AppSection2';
import { AppSection3 } from './App/AppSection3';
import { AppSection4 } from './App/AppSection4';
import { AppSection5 } from './App/AppSection5';
import { AppSection6 } from './App/AppSection6';
import { AppSection7 } from './App/AppSection7';
import { AppSection8 } from './App/AppSection8';
import { AppPart1 } from './App/AppPart1';

const EcosystemView = lazy(() =>
  import('./components/EcosystemView').then((m) => ({ default: m.EcosystemView }))
);
const McpSkillsView = lazy(() =>
  import('./components/McpSkillsView').then((m) => ({ default: m.McpSkillsView }))
);
const MemoryDreamingView = lazy(() =>
  import('./components/MemoryDreamingView').then((m) => ({ default: m.MemoryDreamingView }))
);
const ModelsRouterView = lazy(() =>
  import('./components/ModelsRouterView').then((m) => ({ default: m.ModelsRouterView }))
);
const OrgAgentsView = lazy(() =>
  import('./components/OrgAgentsView').then((m) => ({ default: m.OrgAgentsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const SystemOpsView = lazy(() =>
  import('./components/SystemOpsView').then((m) => ({ default: m.SystemOpsView }))
);
const TerminalView = lazy(() =>
  import('./components/TerminalView').then((m) => ({ default: m.TerminalView }))
);
const WorkbenchView = lazy(() =>
  import('./components/WorkbenchView').then((m) => ({ default: m.WorkbenchView }))
);
const AutonomyCenterView = lazy(() =>
  import('./components/AutonomyCenterView').then((m) => ({ default: m.AutonomyCenterView }))
);
const OverviewDashboard = lazy(() =>
  import('./components/OverviewDashboard').then((m) => ({ default: m.OverviewDashboard }))
);
const SwarmChatView = lazy(() =>
  import('./components/SwarmChatView').then((m) => ({ default: m.SwarmChatView }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const ModulesPage = lazy(() =>
  import('./components/ModulesPage').then((m) => ({ default: m.ModulesPage }))
);
const OnboardingWizard = lazy(() =>
  import('./components/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard }))
);

type TabId = ViewRouteId;

interface SubTabRequest {
  id: string;
  nonce: number;
}

export default function App() {
  const [state, setState] = useState<NovaSwarmState | null>(null);
  const [hardware, setHardware] = useState<HardwareMetrics | null>(null);
  const [terminalSessions, setTerminalSessions] = useState<TerminalSessionSummary[]>([]);
  const [cacheSize, setCacheSize] = useState(0);
  const [sandboxBackend, setSandboxBackend] = useState<string>('isolated_tmpfs_subprocess');
  const [sandboxCapabilities, setSandboxCapabilities] = useState<SandboxCapabilities | null>(null);
  const [sudoStatus, setSudoStatus] = useState<SudoCheckStatus | null>(null);
  const [phoenixAutonomy, setPhoenixAutonomy] = useState<PhoenixAutonomyStatus | null>(null);
  const [creatingPhoenixSnap, setCreatingPhoenixSnap] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [activeMainMenu, setActiveMainMenu] = useState<MainMenuId>('chat');
  const [requestedSubTab, setRequestedSubTab] = useState<SubTabRequest | null>(null);
  const [requestedInnerTab, setRequestedInnerTab] = useState<SubTabRequest | null>(null);
  const [uiComplexityMode, setUiComplexityState] = useState<UiComplexityMode>(() =>
    getUiComplexityMode()
  );
  const [hiddenModules, setHiddenModulesState] = useState<string[]>(() => getHiddenModules());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPinned, setDrawerPinned] = useState<boolean>(() => {
    try {
      return localStorage.getItem('novaswarm.drawer.pinned') === '1';
    } catch {
      return false;
    }
  });
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [guidedTourOpen, setGuidedTourOpen] = useState(false);
  const [guidedTourStep, setGuidedTourStep] = useState(0);
  const [externalDraft, setExternalDraft] = useState<{ text: string; nonce: number } | null>(null);
  const [reminderBanner, setReminderBanner] = useState<string | null>(null);

  // M230: Alt+N Global Scratchpad Drawer persisted in localStorage
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [scratchpadText, setScratchpadText] = useState<string>(() => {
    try {
      return localStorage.getItem('novaswarm_scratchpad_v1') || '';
    } catch {
      return '';
    }
  });

  // M238: Live LAN Ping Latency Indicator (ms)
  const [lanPingMs, setLanPingMs] = useState<number | null>(null);

  // Active UI language (falls back to saved local preference while auth-locked)
  const [uiLang, setUiLang] = useState<LanguageCode>(() => getSavedLanguage('hu'));

  // LAN Operator Auth Gate
  const [authLocked, setAuthLocked] = useState(false);
  const [authSetupRequired, setAuthSetupRequired] = useState(false);
  const [authMissingPassword, setAuthMissingPassword] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [passwordBannerSnoozedUntil, setPasswordBannerSnoozedUntil] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('novaswarm_pw_banner_snooze_until');
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  });

  const activeLang: LanguageCode = isSupportedLanguage(state?.settings.language)
    ? state.settings.language
    : uiLang;

  useEffect(() => {
    saveLanguagePreference(activeLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = activeLang;
      document.documentElement.dir = getLanguageDir(activeLang);
    }
  }, [activeLang]);

  const navigateTo = useCallback((viewId: string, subTab?: string, innerTab?: string) => {
    const resolved =
      resolveLegacyRoute(subTab ? `${viewId}:${subTab}` : viewId) || resolveLegacyRoute(viewId);
    const targetView = (resolved?.targetView || viewId) as TabId;
    const effectiveSub = subTab ?? resolved?.targetSubTab;
    const effectiveInner = innerTab ?? resolved?.targetInnerTab;
    const nextMenu = getMainMenuForView(targetView, effectiveSub);
    const nonce = Date.now() + Math.floor(Math.random() * 1000);
    setActiveTab(targetView);
    setActiveMainMenu(nextMenu);
    if (effectiveSub) {
      setRequestedSubTab({ id: effectiveSub, nonce });
    }
    if (effectiveInner) {
      setRequestedInnerTab({ id: effectiveInner, nonce });
    }
    setMobileNavOpen(false);
    setMoreSheetOpen(false);
  }, []);

  useEffect(() => {
    const { initialRoute } = migrateLegacyUiPreferences();
    const applyCurrentUrl = (fallbackRoute: typeof initialRoute = null) => {
      const hashRoute =
        typeof window !== 'undefined' ? resolveLegacyRoute(window.location.hash) : null;
      const searchRoute =
        typeof window !== 'undefined' ? resolveLegacyRoute(window.location.search) : null;
      const route = hashRoute || searchRoute || fallbackRoute;
      if (route) {
        navigateTo(route.targetView, route.targetSubTab, route.targetInnerTab);
      }
    };
    applyCurrentUrl(initialRoute);
    const onHashChange = () => applyCurrentUrl(null);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [navigateTo]);

  const handleChangeUiMode = useCallback((mode: UiComplexityMode) => {
    setUiComplexityState(setUiComplexityMode(mode));
  }, []);

  const handleToggleHiddenModule = useCallback((moduleId: string, hidden: boolean) => {
    setHiddenModulesState(setModuleHidden(moduleId, hidden));
  }, []);

  const handleResetHiddenModules = useCallback(() => {
    setHiddenModulesState(resetHiddenModules());
  }, []);

  const navigateToPasswordSetup = useCallback(() => {
    navigateTo('settings');
    setTimeout(() => {
      const el =
        document.getElementById('operator-password-input') ||
        document.getElementById('lan-operator-password-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (el instanceof HTMLInputElement) el.focus();
      }
    }, 120);
  }, [navigateTo]);

  const snoozePasswordBanner7Days = useCallback(() => {
    const until = Date.now() + 7 * 24 * 60 * 60 * 1000;
    setPasswordBannerSnoozedUntil(until);
    try {
      localStorage.setItem('novaswarm_pw_banner_snooze_until', String(until));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const tryFetchState = useCallback(async (): Promise<boolean> => {
    try {
      const stRes = await fetch('/api/auth/status');
      if (stRes.ok) {
        const st = (await stRes.json()) as {
          authenticated?: boolean;
          webAuthEnabled?: boolean;
          webAuthHasPassword?: boolean;
          missingPasswordState?: boolean;
        };
        if (st.authenticated === false) {
          setAuthSetupRequired(Boolean(st.webAuthEnabled && !st.webAuthHasPassword));
          setAuthMissingPassword(Boolean(st.missingPasswordState));
          setAuthLocked(true);
          setLoadError(null);
          return true;
        }
      }
      const res = await fetch('/api/state');
      if (res.status === 401) {
        const errBody = (await res.json().catch(() => ({}))) as { code?: string };
        setAuthSetupRequired(errBody.code === 'AUTH_SETUP_REQUIRED');
        setAuthMissingPassword(errBody.code === 'NO_PASSWORD_CONFIGURED');
        setAuthLocked(true);
        setLoadError(null);
        return true;
      }
      if (!res.ok) {
        setLoadError(`HTTP ${res.status}`);
        return false;
      }
      const data = (await res.json()) as {
        state: NovaSwarmState;
        hardware: HardwareMetrics;
        terminalSessions: TerminalSessionSummary[];
        cacheSize?: number;
        sandboxBackend?: string;
        sandboxCapabilities?: SandboxCapabilities;
        sudoStatus?: SudoCheckStatus;
        phoenixAutonomy?: PhoenixAutonomyStatus;
      };
      setAuthLocked(false);
      setAuthSetupRequired(false);
      setAuthMissingPassword(false);
      setState(data.state);
      if (isSupportedLanguage(data.state?.settings?.language)) {
        setUiLang(data.state.settings.language);
      }
      setHardware(data.hardware);
      setTerminalSessions(data.terminalSessions || []);
      setCacheSize(data.cacheSize ?? 0);
      if (data.sandboxBackend) setSandboxBackend(data.sandboxBackend);
      if (data.sandboxCapabilities) setSandboxCapabilities(data.sandboxCapabilities);
      if (data.sudoStatus) setSudoStatus(data.sudoStatus);
      if (data.phoenixAutonomy) setPhoenixAutonomy(data.phoenixAutonomy);
      setLoadError(null);
      return true;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : tr(uiLang, 'lockSaveErr'));
      return false;
    }
  }, [uiLang]);

  const fetchState = useCallback(async (): Promise<void> => {
    await tryFetchState();
  }, [tryFetchState]);

  const handleLanguageChange = useCallback(
    async (nextLang: LanguageCode) => {
      setUiLang(nextLang);
      saveLanguagePreference(nextLang);
      setState((prev) =>
        prev ? { ...prev, settings: { ...prev.settings, language: nextLang } } : prev
      );
      if (!authLocked && state) {
        await fetch('/api/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language: nextLang }),
        }).catch(() => {});
        await fetchState();
      }
    },
    [authLocked, state, fetchState]
  );

  useEffect(() => {
    const mode = state?.settings.themeMode || 'light';
    const isDark = mode === 'dark' || mode === 'high_contrast';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', mode);
    const localAcc = getAccessibilityPrefs();
    const fontScale: UiFontScale =
      state?.settings.uiFontScale === 'large' || state?.settings.uiFontScale === 'xl'
        ? state.settings.uiFontScale
        : state?.settings.uiFontScale === 'normal'
          ? 'normal'
          : localAcc.fontScale;
    const highContrast =
      typeof state?.settings.highContrastMode === 'boolean'
        ? state.settings.highContrastMode || mode === 'high_contrast'
        : localAcc.highContrast || mode === 'high_contrast';
    applyAccessibilityToDocument({ fontScale, highContrast });
  }, [state?.settings.themeMode, state?.settings.uiFontScale, state?.settings.highContrastMode]);

  useEffect(() => {
    if (!state?.settings.onboardingCompleted) return;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return;
    }
    if (!isGuidedTourDismissed()) {
      setGuidedTourOpen(true);
    }
  }, [state?.settings.onboardingCompleted]);

  useEffect(() => {
    let lastGTime = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setScratchpadOpen((v) => !v);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setScratchpadOpen(false);
        return;
      }
      const now = Date.now();
      if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey) {
        lastGTime = now;
        return;
      }
      if (now - lastGTime < 800) {
        const map: Record<string, { view: TabId; sub?: string }> = {
          o: { view: 'overview' },
          c: { view: 'swarm' },
          w: { view: 'workbench', sub: 'missions' },
          a: { view: 'agents' },
          m: { view: 'memory', sub: 'memory' },
          k: { view: 'models' },
          r: { view: 'system', sub: 'ops' },
          p: { view: 'system', sub: 'platform' },
          t: { view: 'autonomy' },
          s: { view: 'settings' },
        };
        const target = map[e.key.toLowerCase()];
        if (target) {
          navigateTo(target.view, target.sub);
          lastGTime = 0;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigateTo]);

  useEffect(() => {
    try {
      localStorage.setItem('novaswarm_scratchpad_v1', scratchpadText);
    } catch {
      // ignore storage quota errors
    }
  }, [scratchpadText]);

  useEffect(() => {
    if (
      typeof state?.sharedScratchpad === 'string' &&
      state.sharedScratchpad.length > 0 &&
      !scratchpadText
    ) {
      setScratchpadText(state.sharedScratchpad);
    }
  }, [state?.sharedScratchpad]);

  useEffect(() => {
    if (authLocked || !state) return;
    let active = true;
    const measurePing = async () => {
      const t0 = performance.now();
      try {
        const r = await fetch('/api/v4/summary', { cache: 'no-store' });
        if (active && r.ok) {
          setLanPingMs(Math.max(1, Math.round(performance.now() - t0)));
        }
      } catch {
        if (active) setLanPingMs(null);
      }
    };
    void measurePing();
    const timer = setInterval(() => void measurePing(), 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [authLocked, state]);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const init = async (attempt = 0) => {
      let ok = await tryFetchState();
      try {
        const params = new URLSearchParams(window.location.search);
        if (ok && params.get('autostart') === '1') {
          const stRes = await fetch('/api/state', { cache: 'no-store' });
          if (stRes.ok) {
            const stJson = (await stRes.json()) as { state?: NovaSwarmState };
            if (stJson.state && !stJson.state.settings.onboardingCompleted) {
              await fetch('/api/onboarding/autostart', { method: 'POST' }).catch(() => {});
              ok = await tryFetchState();
            }
          }
        }
      } catch {
        // ignore
      }

      if (!ok && !cancelled && attempt < 6) {
        retryTimer = setTimeout(() => {
          void init(attempt + 1);
        }, 1200);
      }
    };

    void init();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [tryFetchState]);

  useEffect(() => {
    if (authLocked || !state) return;
    let ws: WebSocket | null = null;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/events`);
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as {
            type?: string;
            payload?: { title?: string; startAt?: string; text?: string };
          };
          if (parsed.type === 'reminder:alert' && parsed.payload?.title) {
            const reminderLabel = tx(activeLang, 'Emlékeztető üzenet');
            const msg = `${reminderLabel}: ${parsed.payload.title}`;
            setReminderBanner(msg);
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(`${tr(activeLang, 'appName')} · ${reminderLabel}`, {
                body: parsed.payload.title,
              });
            }
          }
          if (parsed.type === 'scratchpad:sync' && typeof parsed.payload?.text === 'string') {
            setScratchpadText(parsed.payload.text);
          }
        } catch {
          // ignore
        }
        void fetchState();
      };
      ws.onerror = () => {
        // Ignore transient WebSocket errors
      };
    } catch {
      // Ignore WebSocket construction failure
    }
    const poll = setInterval(() => {
      void fetchState();
    }, 10000);
    return () => {
      ws?.close();
      clearInterval(poll);
    };
  }, [fetchState, authLocked, state, activeLang]);

  const handleOperatorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authPassword.trim() || authSubmitting) return;
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: authPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setAuthError(data.error || tr(activeLang, 'lockInvalidErr'));
        return;
      }
      setAuthPassword('');
      setAuthLocked(false);
      await fetchState();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : tx(activeLang, 'Hálózati hiba'));
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleOperatorLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthLocked(true);
    setState(null);
  };

  const handleQuickAction = async (actionId: string) => {
    if (actionId === 'run_dream') {
      await fetch('/api/dreaming/run', { method: 'POST' });
    } else if (actionId === 'run_audit') {
      await fetch('/api/supervisor/audit', { method: 'POST' });
    } else if (actionId === 'check_ota') {
      await fetch('/api/system/ota');
    } else if (actionId === 'create_backup') {
      await fetch('/api/system/backup', { method: 'POST' });
    } else if (actionId === 'warm_ollama') {
      await fetch('/api/providers/ollama/warm', { method: 'POST' });
    } else if (actionId === 'unload_ollama') {
      await fetch('/api/providers/ollama/unload', { method: 'POST' });
    } else if (actionId === 'run_doctor') {
      await fetch('/api/system/doctor', { method: 'POST' });
    }
    await fetchState();
  };

  const lang = activeLang;

  if (authLocked) {
    return (
      <LocaleProvider lang={lang} setLang={(next) => void handleLanguageChange(next)}>
        <div
          dir={getLanguageDir(lang)}
          className="min-h-screen bg-slate-50 flex items-center justify-center px-6"
        >
          <form
            onSubmit={handleOperatorLogin}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-3 text-slate-900">
              <div className="flex items-center gap-2.5 min-w-0">
                <Lock className="h-5 w-5 shrink-0" />
                <h1 className="text-base font-bold leading-tight">{tr(lang, 'lockTitle')}</h1>
              </div>
              <select
                aria-label={tr(lang, 'languageSwitchLabel')}
                value={lang}
                onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
                className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 shrink-0"
              >
                {SUPPORTED_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-600">
              {authMissingPassword
                ? tr(lang, 'lockHalfInstalledDesc')
                : authSetupRequired
                  ? tr(lang, 'lockSetupDesc')
                  : tr(lang, 'lockPasswordDesc')}
            </p>
            {authError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {authError}
              </div>
            )}
            <input
              type="password"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder={tr(lang, 'lockPasswordPlaceholder')}
              aria-label={tr(lang, 'lockPasswordPlaceholder')}
              autoFocus
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <button
              type="submit"
              disabled={authSubmitting || !authPassword.trim()}
              className="w-full py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {authSubmitting ? tr(lang, 'lockUnlockingBtn') : tr(lang, 'lockLoginBtn')}
            </button>
          </form>
        </div>
      </LocaleProvider>
    );
  }

  if (!state) {
    return (
      <LocaleProvider lang={lang} setLang={(next) => void handleLanguageChange(next)}>
        <div
          dir={getLanguageDir(lang)}
          className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-sm text-slate-600 px-6"
        >
          <div>{tr(lang, 'loadingAppTitle')}</div>
          {loadError && (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
              <span>{tr(lang, 'loadingAppDesc', loadError)}</span>
              <button
                type="button"
                onClick={() => void fetchState()}
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {tr(lang, 'retryBtn')}
              </button>
            </div>
          )}
        </div>
      </LocaleProvider>
    );
  }

  if (!state.settings.onboardingCompleted) {
    const hasEnvGemini = state.settings.providerKeys.gemini.some(
      (k) => k.id === 'env-gemini-default'
    );
    return (
      <Suspense fallback={null}>
        <OnboardingWizard
          initialLanguage={lang}
          hasServerEnvGemini={hasEnvGemini}
          onComplete={fetchState}
        />
      </Suspense>
    );
  }

  const isDarkTheme =
    state.settings.themeMode === 'dark' || state.settings.themeMode === 'high_contrast';
  const hintTheme: 'dark' | 'light' = isDarkTheme ? 'dark' : 'light';
  const hiddenSet = new Set(hiddenModules);

  const menuIcons: Record<MainMenuId, React.ReactNode> = {
    chat: <MessageSquare className="h-4 w-4 shrink-0" />,
    agents: <Bot className="h-4 w-4 shrink-0" />,
    tasks: <ListTodo className="h-4 w-4 shrink-0" />,
    memory: <Brain className="h-4 w-4 shrink-0" />,
    automations: <Layers className="h-4 w-4 shrink-0" />,
    providers: <Cpu className="h-4 w-4 shrink-0" />,
    system: <Shield className="h-4 w-4 shrink-0" />,
  };

  interface SubNavItem {
    id: string;
    label: string;
    viewId: TabId;
    subTab?: string;
    moduleId: string;
  }

  const subNavByMenu: Record<MainMenuId, SubNavItem[]> = {
    chat: [
      { id: 'swarm', label: tx(lang, 'Beszélgetés'), viewId: 'swarm', moduleId: 'mod-chat' },
      {
        id: 'overview',
        label: tx(lang, 'Ma — áttekintés'),
        viewId: 'overview',
        moduleId: 'mod-today',
      },
      {
        id: 'voice',
        label: tx(lang, 'Hang'),
        viewId: 'ecosystem',
        subTab: 'voice_speech',
        moduleId: 'mod-chat',
      },
    ],
    agents: [
      {
        id: 'agents',
        label: tx(lang, 'Ágensek & Szervezet'),
        viewId: 'agents',
        moduleId: 'mod-agents-roster',
      },
    ],
    tasks: [
      {
        id: 'workbench',
        label: tx(lang, 'Feladatok & Munkapad'),
        viewId: 'workbench',
        subTab: 'missions',
        moduleId: 'mod-workbench',
      },
      {
        id: 'smarthome',
        label: tx(lang, 'Személyes & Okosotthon'),
        viewId: 'ecosystem',
        subTab: 'smarthome',
        moduleId: 'mod-personal-life',
      },
    ],
    memory: [
      {
        id: 'memory',
        label: tx(lang, 'Memória & Tudástár'),
        viewId: 'memory',
        subTab: 'memory',
        moduleId: 'mod-memory',
      },
    ],
    automations: [
      {
        id: 'workflows',
        label: tx(lang, 'Automatizmusok & Csatornák'),
        viewId: 'ecosystem',
        subTab: 'workflows',
        moduleId: 'mod-automations',
      },
      {
        id: 'routines',
        label: tx(lang, 'Életvitel & Rutinok'),
        viewId: 'system',
        subTab: 'b7_universe',
        moduleId: 'mod-system-ops',
      },
    ],
    providers: [
      {
        id: 'models',
        label: tx(lang, 'Szolgáltatók és költségek'),
        viewId: 'models',
        moduleId: 'mod-models',
      },
      { id: 'mcp', label: tx(lang, 'MCP & Skillek'), viewId: 'mcp', moduleId: 'mod-mcp' },
    ],
    system: [
      {
        id: 'settings',
        label: tx(lang, 'Beállítások'),
        viewId: 'settings',
        moduleId: 'mod-settings',
      },
      {
        id: 'autonomy',
        label: tx(lang, 'Autonómia & Biztonság'),
        viewId: 'autonomy',
        moduleId: 'mod-autonomy',
      },
      {
        id: 'system',
        label: tx(lang, 'Üzemeltetés & Szerver'),
        viewId: 'system',
        subTab: 'ops',
        moduleId: 'mod-system-ops',
      },
      { id: 'terminal', label: tx(lang, 'Terminál'), viewId: 'terminal', moduleId: 'mod-terminal' },
      { id: 'modules', label: tx(lang, 'Funkciók'), viewId: 'modules', moduleId: 'mod-settings' },
    ],
  };

  const visibleMainMenus = MAIN_MENUS;

  const activeMenuDef = MAIN_MENUS.find((m) => m.id === activeMainMenu) || MAIN_MENUS[0];
  const activeSubNavItems = (subNavByMenu[activeMainMenu] || []).filter(
    (item) => item.moduleId === 'mod-settings' || !hiddenSet.has(item.moduleId)
  );
  const activeNavLabel = tx(lang, activeMenuDef.labelHu as never);

  const openMenu = (menuId: MainMenuId) => {
    const subItems = (subNavByMenu[menuId] || []).filter(
      (i) => i.moduleId === 'mod-settings' || !hiddenSet.has(i.moduleId)
    );
    if (subItems.length > 0) {
      navigateTo(subItems[0].viewId, subItems[0].subTab);
      return;
    }
    const menuDef = MAIN_MENUS.find((m) => m.id === menuId);
    if (menuDef) {
      navigateTo(menuDef.defaultView, menuDef.defaultSubTab);
    }
  };

  return (
    <AppPart1
      ctx={{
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
      }}
    />
  );
}
