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
    <LocaleProvider lang={lang} setLang={(next) => void handleLanguageChange(next)}>
      <div
        dir={getLanguageDir(lang)}
        className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-clip"
      >
        <AppDrawer
          open={drawerOpen || mobileNavOpen}
          pinned={drawerPinned}
          onClose={() => {
            setDrawerOpen(false);
            setMobileNavOpen(false);
          }}
          onTogglePin={() => {
            setDrawerPinned((prev) => {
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
            state?.approvals?.filter((a) => a.status === 'pending').length || 0
          }
          passwordConfigured={Boolean(state?.settings?.webAuthHasPassword)}
          lockdownActive={Boolean(state?.settings?.lockdownActive)}
          onNavigateEntry={(entry) => {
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
        {/* Desktop Sidebar & Tablet/Mobile Slide-over */}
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
              {visibleMainMenus.map((menu) => {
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

        {/* Main Content Area */}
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
                onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
                className="px-1.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shrink-0"
              >
                {SUPPORTED_LANGUAGES.map((opt) => (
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
                onClick={() => setScratchpadOpen((v) => !v)}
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
                title={`${tr(lang, 'approvalsPendingShort')}: ${state.approvals.filter((a) => a.status === 'pending').length}`}
                aria-label={`${tr(lang, 'approvalsPendingShort')}: ${state.approvals.filter((a) => a.status === 'pending').length}`}
                className="px-2 sm:px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
              >
                <Shield className="h-3.5 w-3.5 sm:hidden" />
                <span className="hidden 2xl:inline">{tr(lang, 'approvalsPending')}: </span>
                <span className="hidden sm:inline 2xl:hidden">
                  {tr(lang, 'approvalsPendingShort')}:{' '}
                </span>
                <span>{state.approvals.filter((a) => a.status === 'pending').length}</span>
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
                    {creatingPhoenixSnap
                      ? tr(lang, 'phoenixSavingBtn')
                      : tr(lang, 'phoenixSaveBtn')}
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
                {activeSubNavItems.map((sub) => {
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
                  onNavigate={(tab, sub, inner) => navigateTo(tab, sub, inner)}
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
                  onNavigate={(tab, sub) => navigateTo(tab, sub)}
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
                  onSendToSwarm={(draftText) => {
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
                  onNavigate={(tab, sub, inner) => navigateTo(tab, sub, inner)}
                  onRefreshState={fetchState}
                />
              )}
              {activeTab === 'autonomy' && (
                <AutonomyCenterView
                  settings={state.settings}
                  requestedSubTab={requestedSubTab}
                  uiComplexityMode={uiComplexityMode}
                  onNavigate={(tab, sub) => navigateTo(tab, sub)}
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
                  onOpenModule={(viewId, subTab) => navigateTo(viewId, subTab)}
                  onOpenSearch={() => setPaletteOpen(true)}
                />
              )}
            </Suspense>
          </main>
        </div>

        {/* Compact Mobile Bottom Nav Bar (5 primary destinations, >=44px targets) */}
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
          ).map((item) => (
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
            onClick={() => setMoreSheetOpen((v) => !v)}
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

        {/* Mobile Több Slide-up Sheet */}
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
              onClick={(e) => e.stopPropagation()}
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
                  .filter((m) => ['automations', 'providers', 'system'].includes(m.id))
                  .map((m) => (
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

        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            agents={state.agents}
            templates={state.promptTemplates || []}
            memories={state.memories}
            kanban={state.kanban}
            hiddenModules={hiddenModules}
            onNavigate={(tab, sub, inner) => navigateTo(tab, sub, inner)}
            onApplyTemplate={(body) => setExternalDraft({ text: body, nonce: Date.now() })}
            onQuickAction={(actionId) => void handleQuickAction(actionId)}
          />
        </Suspense>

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
              onChange={(e) => setScratchpadText(e.target.value)}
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

        {shortcutsOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            onClick={() => setShortcutsOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-3 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">{tr(lang, 'shortcutsModalTitle')}</h2>
                <button
                  type="button"
                  aria-label={tr(lang, 'closeBtn')}
                  onClick={() => setShortcutsOpen(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-1.5 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Ctrl+K / Cmd+K</span>
                  <span>{tr(lang, 'shortcutQuickPalette')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Alt+N</span>
                  <span>{tr(lang, 'shortcutScratchpad')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>?</span>
                  <span>{tr(lang, 'shortcutHelp')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Esc</span>
                  <span>{tr(lang, 'shortcutEsc')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → o</span>
                  <span>{tr(lang, 'navOverview')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → c</span>
                  <span>{tr(lang, 'navSwarm')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → w</span>
                  <span>{tr(lang, 'navWorkbench')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → a</span>
                  <span>{tr(lang, 'navAgents')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → m</span>
                  <span>{tr(lang, 'navMemory')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → r</span>
                  <span>{tr(lang, 'navSystem')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → p</span>
                  <span>{tx(lang, 'Platform & Modul-áruház')}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>g → t</span>
                  <span>{tr(lang, 'navAutonomy')}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>g → s</span>
                  <span>{tr(lang, 'navSettings')}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShortcutsOpen(false);
                    setGuidedTourStep(0);
                    setGuidedTourOpen(true);
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90"
                >
                  {tx(lang, 'Bevezető túra indítása')}
                </button>
              </div>
            </div>
          </div>
        )}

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
                            onClick={() => setGuidedTourStep((s) => Math.max(0, s - 1))}
                            className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                          >
                            {tx(lang, 'Előző')}
                          </button>
                        )}
                        {guidedTourStep < tourSteps.length - 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setGuidedTourStep((s) => Math.min(tourSteps.length - 1, s + 1))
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
      </div>
    </LocaleProvider>
  );
}
