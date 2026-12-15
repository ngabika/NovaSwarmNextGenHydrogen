import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  Bot,
  Calendar,
  CheckCircle2,
  CloudSun,
  Cpu,
  DollarSign,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  LayoutGrid,
  MessageSquare,
  Moon,
  Newspaper,
  OctagonAlert,
  RefreshCw,
  Rocket,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Wrench,
} from 'lucide-react';
import type {
  DashboardWidgetConfig,
  HardwareMetrics,
  NightShiftMorningReport,
  NovaSwarmState,
} from '../../shared/types';
import { useLocale, type PhraseKey } from '../locales/translations';
import { InfoHint } from './InfoHint';
import { CollapsibleSection, SurfaceCard } from './ui/SharedPrimitives';
import { deriveAutonomyMode } from './AutonomyModeSelector';
import {
  getDashboardCardOrder,
  getFavoriteFeatureIds,
  getTodayQuickActionOrder,
  moveDashboardCard,
  moveTodayQuickAction,
  type UiComplexityMode,
} from '../utils/uiPrefs';
import { FEATURE_MANIFEST } from '../featureManifest';
import { OverviewDashboardSection1 } from './OverviewDashboard/OverviewDashboardSection1';

interface Props {
  state: NovaSwarmState;
  hardware: HardwareMetrics | null;
  uiMode?: UiComplexityMode;
  onNavigate: (tab: string, subTab?: string, innerTab?: string) => void;
  onOpenGuidedTour?: () => void;
  onRefreshState: () => Promise<void>;
}

interface ProjectionData {
  dailySpendUsd: number;
  dailyLimitUsd: number;
  projectedMonthlyUsd: number;
  monthlyAlertThresholdUsd: number;
  alertTriggered: boolean;
}

export const OverviewDashboard: React.FC<Props> = ({
  state,
  hardware,
  uiMode = 'simple',
  onNavigate,
  onOpenGuidedTour,
  onRefreshState,
}) => {
  const { t, tx, intlLocale } = useLocale();
  const [projection, setProjection] = useState<ProjectionData | null>(null);
  const [briefing, setBriefing] = useState<string | null>(null);
  const [configuring, setConfiguring] = useState(false);
  const [reorderingActions, setReorderingActions] = useState(false);
  const [actionOrder, setActionOrder] = useState<string[]>(() => getTodayQuickActionOrder());
  const [cardOrder, setCardOrder] = useState<string[]>(() => getDashboardCardOrder());
  const [favoriteIds] = useState<string[]>(() => getFavoriteFeatureIds());
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [weather, setWeather] = useState<{
    location?: string;
    tempC?: number;
    description?: string;
    forecast?: Array<{ date: string; maxC: number; minC: number }>;
  } | null>(null);
  const [hardening, setHardening] = useState<{ score: number; checksCount?: number } | null>(null);
  const [doctorMsg, setDoctorMsg] = useState<string | null>(null);
  const [doctorBusy, setDoctorBusy] = useState(false);
  const [omniQuery, setOmniQuery] = useState('');
  const [omniHits, setOmniHits] = useState<
    Array<{ source: string; title: string; snippet: string }>
  >([]);
  const [omniBusy, setOmniBusy] = useState(false);
  const [omniRan, setOmniRan] = useState(false);
  const [widgetsBusy, setWidgetsBusy] = useState(false);
  const [morningReport, setMorningReport] = useState<NightShiftMorningReport | null>(null);
  const [rollbackBusyId, setRollbackBusyId] = useState<string | null>(null);
  const [nightMsg, setNightMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/gateway/projection')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ProjectionData | null) => {
        if (d) setProjection(d);
      })
      .catch(() => {});
  }, [state.settings.dailySpendUsd]);

  useEffect(() => {
    void fetch('/api/weather')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && !d.error) setWeather(d);
      })
      .catch(() => {});
    void fetch('/api/system/hardening')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.score === 'number') setHardening(d);
      })
      .catch(() => {});
    void fetch('/api/nightshift/morning-report')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { report?: NightShiftMorningReport | null } | null) => {
        if (d && 'report' in d) setMorningReport(d.report ?? null);
      })
      .catch(() => {});
  }, [state.nightShiftRuns?.length]);

  const handleNightShiftRollback = async (runId: string, changeId: string) => {
    setRollbackBusyId(changeId);
    setNightMsg(null);
    try {
      const r = await fetch(`/api/nightshift/rollback/${encodeURIComponent(changeId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId }),
      });
      const d = (await r.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      setNightMsg(d.message || d.error || tx('Visszavonás lefutott.'));
      const repRes = await fetch('/api/nightshift/morning-report');
      if (repRes.ok) {
        const repJson = (await repRes.json()) as { report?: NightShiftMorningReport | null };
        setMorningReport(repJson.report ?? null);
      }
      await onRefreshState();
    } finally {
      setRollbackBusyId(null);
    }
  };

  const handleRunDoctor = async () => {
    setDoctorBusy(true);
    try {
      const r = await fetch('/api/system/doctor', { method: 'POST' });
      const d = (await r.json()) as {
        repairedCount?: number;
        summary?: string;
        selfTest?: { passedCount: number; totalCount: number };
      };
      const testPart = d.selfTest
        ? ` (${d.selfTest.passedCount}/${d.selfTest.totalCount} self-test)`
        : '';
      setDoctorMsg(
        (d.summary || tx('Auto-Doctor kész ({0} javítás).', d.repairedCount ?? 0)) + testPart
      );
      await onRefreshState();
    } finally {
      setDoctorBusy(false);
    }
  };

  const widgets: DashboardWidgetConfig[] = state.settings.dashboardWidgets || [];
  const isVisible = (id: string) => {
    const found = widgets.find((w) => w.id === id);
    return found ? found.visible : true;
  };

  const toggleWidget = async (id: string) => {
    const next = widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dashboardWidgets: next }),
    });
    await onRefreshState();
  };

  const loadBriefing = async () => {
    const res = await fetch('/api/rss/briefing');
    if (res.ok) {
      const data = (await res.json()) as { briefing: string };
      setBriefing(data.briefing);
    }
  };

  const toggleHabitToday = async (habitId: string) => {
    await fetch(`/api/habits/${habitId}/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    await onRefreshState();
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const activeAgents = state.agents.filter((a) => !a.isSupervisor && a.active);
  const todoCards = state.kanban.filter((c) => !c.archived && c.status === 'todo');
  const inProgCards = state.kanban.filter((c) => !c.archived && c.status === 'in_progress');
  const doneCards = state.kanban.filter((c) => !c.archived && c.status === 'done');
  const pendingApprovals = state.approvals.filter((a) => a.status === 'pending');
  const pendingMcp = (state.mcpPendingInstalls || []).filter((p) => p.status === 'pending');

  const allProviderKeys = Object.values(state.settings.providerKeys || {}).flat();
  const totalProviderKeys = allProviderKeys.length;
  const activeProviderKeys = allProviderKeys.filter((k) => k.enabled).length;
  const hasLocalOllama =
    Boolean(state.settings.ollamaUrl) &&
    (state.discoveredModels.some((m) => m.provider === 'ollama') ||
      Boolean(state.settings.ollamaModel));
  const diskPct =
    hardware && hardware.diskTotalGb > 0
      ? Math.round((hardware.diskUsedGb / hardware.diskTotalGb) * 100)
      : null;
  const tempVal = hardware?.temperatureCelsius ?? null;
  const tempAlert = tempVal !== null && tempVal >= (state.settings.thermalThrottleCelsius || 80);

  const autonomyPreset = deriveAutonomyMode(state.settings);
  const autonomyPresetLabel =
    autonomyPreset === 'full'
      ? tx('Teljes')
      : autonomyPreset === 'autonomous'
        ? tx('Önálló')
        : autonomyPreset === 'custom'
          ? tx('Egyéni')
          : tx('Biztonságos');

  const attentionItems: Array<{
    id: string;
    severity: 'critical' | 'warn';
    title: string;
    detail: string;
    cta: string;
    onClick: () => void;
  }> = [];
  if (state.settings.lockdownActive) {
    attentionItems.push({
      id: 'att-lockdown',
      severity: 'critical',
      title: tx('LOCKDOWN vészleállítás aktív'),
      detail:
        state.settings.lockdownReason || tx('Minden önálló művelet zárolva van a feloldásig.'),
      cta: tx('Feloldás'),
      onClick: () => onNavigate('autonomy'),
    });
  }
  if (pendingApprovals.length > 0) {
    attentionItems.push({
      id: 'att-approvals',
      severity: 'warn',
      title: tx('{0} függő műveleti jóváhagyás', pendingApprovals.length),
      detail:
        pendingApprovals[0]?.title ||
        pendingApprovals[0]?.impactSummary ||
        tx('Emberi jóváhagyásra váró művelet.'),
      cta: tx('Átnézés'),
      onClick: () => onNavigate('system', 'ops'),
    });
  }
  if (pendingMcp.length > 0) {
    attentionItems.push({
      id: 'att-mcp',
      severity: 'warn',
      title: tx('{0} MCP bővítmény vár jóváhagyásra', pendingMcp.length),
      detail: pendingMcp[0]?.name || tx('Új felfedezett MCP csomag'),
      cta: tx('Ellenőrzés'),
      onClick: () => onNavigate('mcp'),
    });
  }
  if (morningReport && morningReport.needsReviewCount > 0) {
    attentionItems.push({
      id: 'att-nightshift',
      severity: 'warn',
      title: tx('{0} éjszakai módosítás ellenőrzésre vár', morningReport.needsReviewCount),
      detail: morningReport.needsReview[0] || morningReport.headline,
      cta: tx('Megnyitás'),
      onClick: () => onNavigate('agents'),
    });
  }
  if (!state.settings.webAuthEnabled) {
    attentionItems.push({
      id: 'att-noauth',
      severity: 'warn',
      title: tx('Jelszó nélküli LAN mód aktív'),
      detail: tx('Ha mások is elérik a hálózatod, ajánlott operátori jelszót beállítani.'),
      cta: tx('Jelszó beállítása'),
      onClick: () => onNavigate('settings'),
    });
  }

  const quickActionCatalog: Record<
    string,
    { label: string; icon: React.ReactNode; run: () => Promise<void> | void }
  > = {
    new_mission: {
      label: tx('Küldetés indítása'),
      icon: <Rocket className="h-4 w-4" />,
      run: () => onNavigate('workbench', 'missions'),
    },
    open_chat: {
      label: tx('Swarm beszélgetés'),
      icon: <MessageSquare className="h-4 w-4" />,
      run: () => onNavigate('swarm'),
    },
    run_doctor: {
      label: doctorBusy ? tx('Javítás...') : tx('Rendszer gyorsjavító'),
      icon: <Wrench className="h-4 w-4" />,
      run: () => void handleRunDoctor(),
    },
    run_dream: {
      label: tx('Álmodás indítása'),
      icon: <Moon className="h-4 w-4" />,
      run: async () => {
        setActionMsg(tx('Éjszakai memória-konszolidáció indítva...'));
        const res = await fetch('/api/dreaming/run', { method: 'POST' });
        setActionMsg(res.ok ? tx('Álmodás ciklus befejezve.') : tx('Álmodás hiba.'));
        await onRefreshState();
      },
    },
    open_models: {
      label: tx('Szolgáltatók és költségek'),
      icon: <Cpu className="h-4 w-4" />,
      run: () => onNavigate('models'),
    },
    open_autonomy: {
      label: tx('Autonómia-választó'),
      icon: <ShieldCheck className="h-4 w-4" />,
      run: () => onNavigate('autonomy'),
    },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {tx('Ma — Helyzetkép és Teendők')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {tx('Csomópont:')}{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {state.settings.instanceName}
            </span>{' '}
            {tx('· Aktív ágensek:')} {activeAgents.length} {tx('· Függő jóváhagyások:')}{' '}
            {pendingApprovals.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="overview-discover-btn"
            onClick={() => onNavigate('system', 'platform', 'discover')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
            {tx('Mit tud? & Változásnapló')}
          </button>
          {onOpenGuidedTour && (
            <button
              type="button"
              data-testid="overview-tour-btn"
              onClick={onOpenGuidedTour}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {tx('Bevezető túra')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfiguring((v) => !v)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {configuring ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {tx('Kártyák ki/bekapcsolása')}
          </button>
        </div>
      </div>

      {/* 1. System Status Strip (Red/Green + Explicit Text Labels) */}
      <div
        data-testid="today-status-strip"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs"
      >
        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full shrink-0 ${
              state.settings.lockdownActive || state.settings.killSwitchActive
                ? 'bg-red-600'
                : 'bg-emerald-600'
            }`}
          />
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {tx('Szolgáltatás')}
            </div>
            <div className="font-semibold truncate">
              {state.settings.lockdownActive
                ? tx('LOCKDOWN')
                : state.settings.killSwitchActive
                  ? tx('Leállítva')
                  : tx('Fut (Aktív)')}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full shrink-0 ${hasLocalOllama ? 'bg-emerald-600' : 'bg-amber-500'}`}
          />
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {tx('Helyi Ollama')}
            </div>
            <div className="font-semibold truncate">
              {hasLocalOllama ? state.settings.ollamaModel || tx('Kész') : tx('Nincs beállítva')}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <KeyRound className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {tx('Kulcsok és Modellek')}
            </div>
            <div className="font-semibold truncate font-mono tabular-nums">
              {activeProviderKeys}/{totalProviderKeys} {tx('kulcs')} ·{' '}
              {state.discoveredModels.length} AI
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <HardDrive className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tx('Tárhely')}</div>
            <div className="font-semibold truncate font-mono tabular-nums">
              {hardware
                ? `${hardware.diskUsedGb}/${hardware.diskTotalGb} GB (${diskPct ?? 0}%)`
                : '—'}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 col-span-2 sm:col-span-1">
          <Thermometer
            className={`h-3.5 w-3.5 shrink-0 ${tempAlert ? 'text-red-600' : 'text-slate-500'}`}
          />
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {tx('Hőmérséklet')}
            </div>
            <div className="font-semibold truncate font-mono tabular-nums">
              {tempVal !== null
                ? `${tempVal}°C · ${tempAlert ? tx('Magas') : tx('Normál')}`
                : tx('Nincs szenzor')}
            </div>
          </div>
        </div>
      </div>

      {(state.dataKpiCards || []).filter((k) => k.pinnedToToday !== false).length > 0 && (
        <div
          data-testid="today-data-kpi-strip"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {tx('Kitűzött Adat KPI Mutatók')}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('workbench', 'data_analytics')}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 font-mono whitespace-nowrap shrink-0"
            >
              {tx('KPI Kezelés →')}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {(state.dataKpiCards || [])
              .filter((k) => k.pinnedToToday !== false)
              .slice(0, 4)
              .map((kpi) => (
                <div
                  key={kpi.id}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {kpi.title}
                    </span>
                    <span
                      className={`text-[10px] font-mono ${
                        kpi.status === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : kpi.status === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {kpi.status === 'critical'
                        ? tx('Kritikus')
                        : kpi.status === 'warning'
                          ? tx('Figyelmeztetés')
                          : tx('Rendben')}
                    </span>
                  </div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                    {kpi.valueText}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {kpi.sourceLabel}
                    {kpi.deltaText ? ` · ${kpi.deltaText}` : ''}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {(doctorMsg || actionMsg) && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {doctorMsg || actionMsg}
        </div>
      )}

      {(() => {
        const favoriteEntries = favoriteIds
          .map((id) => FEATURE_MANIFEST.find((f) => f.id === id))
          .filter((f): f is NonNullable<typeof f> => Boolean(f));
        if (favoriteEntries.length === 0) return null;
        return (
          <div
            data-testid="today-favorites-bar"
            className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center gap-2 text-xs"
          >
            <span className="font-semibold text-slate-600 dark:text-slate-300 me-1">
              {tx('Kedvencek:')}
            </span>
            {favoriteEntries.map((fav) => (
              <button
                key={fav.id}
                type="button"
                onClick={() => onNavigate(fav.targetView, fav.targetSubTab, fav.targetInnerTab)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 font-medium text-slate-800 dark:text-slate-100"
              >
                {fav.name}
              </button>
            ))}
          </div>
        );
      })()}

      {configuring && (
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <div className="flex flex-wrap gap-2">
            {widgets.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => void toggleWidget(w.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                  w.visible
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {w.title}: {w.visible ? tx('Látható') : tx('Inaktív')}
              </button>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {tx('Kártya sorrend testreszabása')}
            </div>
            <div className="flex flex-wrap gap-2">
              {cardOrder.map((cid, idx) => (
                <div
                  key={cid}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200">
                    {cid}
                  </span>
                  <button
                    type="button"
                    disabled={idx === 0}
                    aria-label={tx('Kártya feljebb: {0}', cid)}
                    onClick={() => setCardOrder((prev) => moveDashboardCard(prev, cid, 'up'))}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === cardOrder.length - 1}
                    aria-label={tx('Kártya lejjebb: {0}', cid)}
                    onClick={() => setCardOrder((prev) => moveDashboardCard(prev, cid, 'down'))}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Attention List + Reorderable Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SurfaceCard className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>{tx('Mi kér figyelmet')}</span>
            </h2>
            <span className="text-[11px] font-mono text-slate-500">
              {attentionItems.length} {tx('tétel')}
            </span>
          </div>
          {attentionItems.length === 0 ? (
            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {tx('Minden rendben — jelenleg nincs azonnali beavatkozást igénylő teendő.')}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {attentionItems.map((item) => (
                <div
                  key={item.id}
                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                    item.severity === 'critical'
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-900 dark:text-red-100'
                      : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold">{item.title}</div>
                    <div className="text-[11px] opacity-85 truncate">{item.detail}</div>
                  </div>
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    {item.cta}
                  </button>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-slate-600 dark:text-slate-400 shrink-0" />
              <span>{tx('Gyors műveletek')}</span>
            </h2>
            <button
              type="button"
              onClick={() => setReorderingActions((v) => !v)}
              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
            >
              {reorderingActions ? tx('Sorrend kész') : tx('Sorrend módosítása')}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {actionOrder.map((actionId, idx) => {
              const def = quickActionCatalog[actionId];
              if (!def) return null;
              return (
                <div
                  key={actionId}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-1"
                >
                  <button
                    type="button"
                    onClick={() => void def.run()}
                    className="flex-1 min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 rounded-md flex items-center gap-2 text-start"
                  >
                    {def.icon}
                    <span className="truncate">{def.label}</span>
                  </button>
                  {reorderingActions && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={tx('Feljebb: {0}', def.label)}
                        onClick={() =>
                          setActionOrder((prev) => moveTodayQuickAction(prev, actionId, 'up'))
                        }
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === actionOrder.length - 1}
                        aria-label={tx('Lejjebb: {0}', def.label)}
                        onClick={() =>
                          setActionOrder((prev) => moveTodayQuickAction(prev, actionId, 'down'))
                        }
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SurfaceCard>
      </div>

      {/* 3. Autonomy Summary & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SurfaceCard className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              <span>{tx('Autonómia állapot')}</span>
            </h2>
            <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {autonomyPresetLabel}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {state.settings.lockdownActive
              ? tx('Vészhelyzeti zárolás aktív — minden autonóm futás szünetel.')
              : tx(
                  'A 3 sérthetetlen garancia (/stop vészleállító, hamisításbiztos audit lánc, pillanatképek) figyeli a rendszert.'
                )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('autonomy')}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90"
            >
              {tx('Autonómia-mód váltása')}
            </button>
            {!state.settings.lockdownActive && (
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/total-autonomy/lockdown', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ reason: tx('Ma kezdőlap vészleállítás') }),
                  });
                  await onRefreshState();
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 rounded-lg hover:bg-red-100"
              >
                <OctagonAlert className="h-3.5 w-3.5" />
                {tx('Vészleállító (/stop)')}
              </button>
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Activity className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              <span>{tx('Legutóbbi tevékenységek')}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('system', 'diagnostics')}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 font-mono"
            >
              {tx('Teljes napló →')}
            </button>
          </div>
          {state.auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">
              {tx('Még nem történt naplózott rendszeresemény.')}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {state.auditLogs
                .slice(-6)
                .reverse()
                .map((log) => (
                  <div
                    key={log.id}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono text-[11px] text-slate-500 me-1.5">
                        [{log.sourceAgentName}]
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {log.message}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      {new Date(log.timestamp).toLocaleTimeString(intlLocale)}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </SurfaceCard>
      </div>

      <OverviewDashboardSection1
        ctx={{
          briefing,
          cardOrder,
          configuring,
          doneCards,
          handleNightShiftRollback,
          hardening,
          hardware,
          inProgCards,
          intlLocale,
          isVisible,
          loadBriefing,
          morningReport,
          nightMsg,
          omniBusy,
          omniHits,
          omniQuery,
          omniRan,
          onNavigate,
          onRefreshState,
          projection,
          rollbackBusyId,
          setOmniBusy,
          setOmniHits,
          setOmniQuery,
          setOmniRan,
          setWidgetsBusy,
          state,
          t,
          todayStr,
          todoCards,
          toggleHabitToday,
          tx,
          uiMode,
          weather,
          widgetsBusy,
        }}
      />
    </div>
  );
};
