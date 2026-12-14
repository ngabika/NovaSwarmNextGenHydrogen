import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Boxes,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileJson,
  Flag,
  GitBranch,
  Globe,
  History,
  KeyRound,
  Layers,
  ListChecks,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AgentResourceQuota,
  AnonymizedCrashReport,
  CacheLayerStats,
  CacheNamespace,
  DbMaintenanceReport,
  DbMigrationRecord,
  DependencyHealthReport,
  DoctorFullReport,
  FeatureFlagConfig,
  FeatureFlagStage,
  JobPriority,
  LanguageCode,
  ModuleCatalogItem,
  ModuleResourceBudget,
  NovaSwarmState,
  PlatformEventRecord,
  PlatformPluginRecord,
  PluginExecutionResult,
  PreUpdateCheckpoint,
  ProfilerSummary,
  QueuedBackgroundJob,
  ScopedApiTokenRecord,
  ScopedApiTokenScope,
  SelfTestRunReport,
  ServiceGraphReport,
} from '../../shared/types';
import { searchChangelog } from '../data/changelog';
import { searchFeatureManifest } from '../featureManifest';
import {
  getTranslationCoverageReport,
  loadAllLocales,
  SUPPORTED_LANGUAGES,
  useLocale,
  type TranslationCoverageItem,
} from '../locales/translations';
import { HU_PHRASE_LIST } from '../locales/phraseKeys';
import {
  getCustomPhraseOverrides,
  getHiddenModules,
  resetCustomPhraseOverrides,
  setCustomPhraseOverride,
} from '../utils/uiPrefs';
import { InfoHint } from './InfoHint';

interface Props {
  state?: NovaSwarmState;
  requestedInnerTab?: { id: string; nonce: number } | null;
  onNavigate?: (viewId: string, subTab?: string, innerTab?: string) => void;
  onRefreshState: () => Promise<void>;
}

type SubPanelId = 'store' | 'reliability' | 'architecture' | 'discover';

interface HostBudgetOverview {
  ramTotalMb: number;
  lowRamPiMode: boolean;
  heavyModuleLimit: number;
  activeHeavyPluginsCount: number;
  budgets: ModuleResourceBudget[];
}

export const PlatformFoundationsPanel: React.FC<Props> = ({
  state,
  requestedInnerTab,
  onNavigate,
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [tab, setTab] = useState<SubPanelId>('store');
  const [busy, setBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Subtab 1: Store, Plugins & Flags
  const [budget, setBudget] = useState<HostBudgetOverview | null>(null);
  const [catalogItems, setCatalogItems] = useState<ModuleCatalogItem[]>([]);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [remoteItems, setRemoteItems] = useState<ModuleCatalogItem[]>([]);
  const [installedPlugins, setInstalledPlugins] = useState<PlatformPluginRecord[]>([]);
  const [pendingPlugins, setPendingPlugins] = useState<PlatformPluginRecord[]>([]);
  const [flags, setFlags] = useState<FeatureFlagConfig[]>([]);
  const [lazyStatus, setLazyStatus] = useState<{ loaded: string[]; deferred: string[] }>({
    loaded: [],
    deferred: [],
  });
  const [pluginExecOut, setPluginExecOut] = useState<PluginExecutionResult | null>(null);
  const [confirmHeavyPluginId, setConfirmHeavyPluginId] = useState<string | null>(null);

  // Subtab 2: Reliability & Maintenance
  const [checkpoints, setCheckpoints] = useState<PreUpdateCheckpoint[]>([]);
  const [lastSelfTest, setLastSelfTest] = useState<SelfTestRunReport | null>(null);
  const [crashReports, setCrashReports] = useState<AnonymizedCrashReport[]>([]);
  const [depsReport, setDepsReport] = useState<DependencyHealthReport | null>(null);
  const [dbMaintReport, setDbMaintReport] = useState<DbMaintenanceReport | null>(null);
  const [migrations, setMigrations] = useState<DbMigrationRecord[]>([]);
  const [doctorReport, setDoctorReport] = useState<DoctorFullReport | null>(null);
  const [configImportText, setConfigImportText] = useState('');
  const [configExportJson, setConfigExportJson] = useState('');

  // Subtab 3: Architecture, Performance, OpenAPI & Tokens
  const [serviceGraph, setServiceGraph] = useState<ServiceGraphReport | null>(null);
  const [jobs, setJobs] = useState<QueuedBackgroundJob[]>([]);
  const [jobName, setJobName] = useState('Rendszer ellenőrzési feladat');
  const [jobPriority, setJobPriority] = useState<JobPriority>('normal');
  const [quotas, setQuotas] = useState<AgentResourceQuota[]>([]);
  const [profiler, setProfiler] = useState<ProfilerSummary | null>(null);
  const [cacheLayers, setCacheLayers] = useState<CacheLayerStats[]>([]);
  const [eventBusData, setEventBusData] = useState<{
    events: PlatformEventRecord[];
    activeSubscriptions: number;
    deadLetterCount: number;
  } | null>(null);
  const [openApiPreview, setOpenApiPreview] = useState<{
    title: string;
    version: string;
    pathCount: number;
    pathsSample: string[];
  } | null>(null);
  const [tokensEnabled, setTokensEnabled] = useState(false);
  const [tokens, setTokens] = useState<ScopedApiTokenRecord[]>([]);
  const [newTokenLabel, setNewTokenLabel] = useState('');
  const [newTokenScope, setNewTokenScope] = useState<ScopedApiTokenScope>('read:status');
  const [mintedRawToken, setMintedRawToken] = useState<string | null>(null);

  // Subtab 4: "Mit tud?" Catalog, Changelog & Custom Language Overrides
  const [capQuery, setCapQuery] = useState('');
  const [changelogQuery, setChangelogQuery] = useState('');
  const [overrideLang, setOverrideLang] = useState<LanguageCode>('en');
  const [overrideSearch, setOverrideSearch] = useState('');
  const [selectedPhrase, setSelectedPhrase] = useState<string>(HU_PHRASE_LIST[0] || '');
  const [overrideValue, setOverrideValue] = useState('');
  const [overridesMap, setOverridesMap] = useState(() => getCustomPhraseOverrides());

  useEffect(() => {
    const id = requestedInnerTab?.id;
    if (!id) return;
    if (id === 'store' || id === 'reliability' || id === 'architecture' || id === 'discover') {
      setTab(id);
    } else if (id === 'catalog' || id === 'changelog' || id === 'translations') {
      setTab('discover');
    } else if (id === 'tokens' || id === 'openapi' || id === 'jobs' || id === 'graph') {
      setTab('architecture');
    } else if (id === 'doctor' || id === 'migrations' || id === 'selftest') {
      setTab('reliability');
    }
  }, [requestedInnerTab]);

  const loadAll = useCallback(async () => {
    setBusy(true);
    try {
      const [
        stRes,
        catRes,
        plugRes,
        flagRes,
        relRes,
        migRes,
        dagRes,
        jobRes,
        quotaRes,
        profRes,
        cacheRes,
        evtRes,
        tokRes,
      ] = await Promise.all([
        fetch('/api/platform/status'),
        fetch('/api/platform/catalog'),
        fetch('/api/platform/plugins'),
        fetch('/api/platform/flags'),
        fetch('/api/platform/reliability/summary'),
        fetch('/api/platform/migrations'),
        fetch('/api/platform/service-graph'),
        fetch('/api/platform/jobs'),
        fetch('/api/platform/quotas'),
        fetch('/api/platform/profiler'),
        fetch('/api/platform/cache'),
        fetch('/api/platform/events'),
        fetch('/api/platform/tokens'),
      ]);

      if (stRes.ok) {
        const d = (await stRes.json()) as {
          budget?: HostBudgetOverview;
          lazy?: { loaded: string[]; deferred: string[] };
          lastSelfTestReport?: SelfTestRunReport | null;
        };
        if (d.budget) setBudget(d.budget);
        if (d.lazy) setLazyStatus(d.lazy);
        if (d.lastSelfTestReport) setLastSelfTest(d.lastSelfTestReport);
      }
      if (catRes.ok) {
        const d = (await catRes.json()) as { localItems?: ModuleCatalogItem[] };
        setCatalogItems(d.localItems || []);
      }
      if (plugRes.ok) {
        const d = (await plugRes.json()) as {
          installed?: PlatformPluginRecord[];
          pendingApprovals?: PlatformPluginRecord[];
        };
        setInstalledPlugins(d.installed || []);
        setPendingPlugins(d.pendingApprovals || []);
      }
      if (flagRes.ok) {
        const d = (await flagRes.json()) as {
          flags?: FeatureFlagConfig[];
          lazy?: { loaded: string[]; deferred: string[] };
        };
        setFlags(d.flags || []);
        if (d.lazy) setLazyStatus(d.lazy);
      }
      if (relRes.ok) {
        const d = (await relRes.json()) as {
          checkpoints?: PreUpdateCheckpoint[];
          lastSelfTest?: SelfTestRunReport | null;
          crashReports?: AnonymizedCrashReport[];
          dependencies?: DependencyHealthReport;
        };
        setCheckpoints(d.checkpoints || []);
        if (d.lastSelfTest) setLastSelfTest(d.lastSelfTest);
        setCrashReports(d.crashReports || []);
        if (d.dependencies) setDepsReport(d.dependencies);
      }
      if (migRes.ok) {
        const d = (await migRes.json()) as { records?: DbMigrationRecord[] };
        setMigrations(d.records || []);
      }
      if (dagRes.ok) {
        setServiceGraph((await dagRes.json()) as ServiceGraphReport);
      }
      if (jobRes.ok) {
        const d = (await jobRes.json()) as { jobs?: QueuedBackgroundJob[] };
        setJobs(d.jobs || []);
      }
      if (quotaRes.ok) {
        const d = (await quotaRes.json()) as { quotas?: AgentResourceQuota[] };
        setQuotas(d.quotas || []);
      }
      if (profRes.ok) {
        setProfiler((await profRes.json()) as ProfilerSummary);
      }
      if (cacheRes.ok) {
        const d = (await cacheRes.json()) as { layers?: CacheLayerStats[] };
        setCacheLayers(d.layers || []);
      }
      if (evtRes.ok) {
        setEventBusData(
          (await evtRes.json()) as {
            events: PlatformEventRecord[];
            activeSubscriptions: number;
            deadLetterCount: number;
          }
        );
      }
      if (tokRes.ok) {
        const d = (await tokRes.json()) as { enabled?: boolean; tokens?: ScopedApiTokenRecord[] };
        setTokensEnabled(Boolean(d.enabled));
        setTokens(d.tokens || []);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const showFeedback = (okMsg: string | null, errMsg: string | null = null) => {
    setBannerMsg(okMsg);
    setBannerErr(errMsg);
  };

  const handleInstallCatalogPlugin = async (
    item: ModuleCatalogItem,
    sourceOrigin: 'local_catalog' | 'trusted_url'
  ) => {
    showFeedback(null, null);
    const res = await fetch('/api/platform/plugins/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: item.id,
        name: item.name,
        version: item.version,
        description: item.description,
        kind: item.kind,
        riskLevel: item.riskLevel,
        requestedPermissions: item.requestedPermissions,
        entrypointCode: item.entrypointCode,
        endpointUrl: item.endpointUrl,
        sourceOrigin,
        sourceRef: sourceOrigin === 'trusted_url' ? remoteUrl.trim() : 'config/module-catalog.json',
        resourceEstimate: item.resourceEstimate,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      error?: string;
    };
    if (!res.ok) {
      showFeedback(null, d.error || tx('Plugin telepítési hiba'));
    } else {
      showFeedback(d.message || tx('Plugin művelet kész.'));
      await Promise.all([loadAll(), onRefreshState()]);
    }
  };

  const handleTogglePlugin = async (plugin: PlatformPluginRecord, ackWarning = false) => {
    showFeedback(null, null);
    const nextEnabled = !plugin.enabled;
    if (nextEnabled && plugin.resourceEstimate?.heavy && budget?.lowRamPiMode && !ackWarning) {
      setConfirmHeavyPluginId(plugin.id);
      return;
    }
    setConfirmHeavyPluginId(null);
    const res = await fetch(`/api/platform/plugins/${encodeURIComponent(plugin.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: nextEnabled, acknowledgeResourceWarning: ackWarning }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      showFeedback(null, d.error || tx('Plugin állapotváltás sikertelen.'));
      return;
    }
    showFeedback(nextEnabled ? tx('Plugin engedélyezve.') : tx('Plugin kikapcsolva.'));
    await Promise.all([loadAll(), onRefreshState()]);
  };

  const handleExecutePlugin = async (pluginId: string) => {
    showFeedback(null, null);
    const res = await fetch(`/api/platform/plugins/${encodeURIComponent(pluginId)}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { probe: true, timestamp: new Date().toISOString() } }),
    });
    const d = (await res.json().catch(() => ({}))) as PluginExecutionResult;
    setPluginExecOut(d);
    if (!res.ok || !d.ok) {
      showFeedback(null, d.error || tx('Plugin futtatás sikertelen a szigorú sandboxban.'));
    } else {
      showFeedback(tx('Plugin sandbox futtatás kész ({0} ms).', d.durationMs));
    }
  };

  const filteredManifestEntries = useMemo(() => searchFeatureManifest(capQuery), [capQuery]);

  const filteredChangelog = useMemo(() => searchChangelog(changelogQuery), [changelogQuery]);

  const budgetByModuleId = useMemo(
    () => new Map((budget?.budgets || []).map((b) => [b.moduleId, b])),
    [budget]
  );

  const [translationCoverage, setTranslationCoverage] = useState<TranslationCoverageItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadAllLocales().then(() => {
      if (!cancelled) setTranslationCoverage(getTranslationCoverageReport(HU_PHRASE_LIST));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPhraseOptions = useMemo(() => {
    const q = overrideSearch.trim().toLowerCase();
    const list = q ? HU_PHRASE_LIST.filter((p) => p.toLowerCase().includes(q)) : HU_PHRASE_LIST;
    return list.slice(0, 60);
  }, [overrideSearch]);

  return (
    <div className="space-y-5">
      {/* Header + Sub-tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Boxes className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <span>{tx('Platform Alapok, Modul-áruház & Megbízhatóság')}</span>
              <InfoHint
                theme="light"
                label={tx('Platform Alapok')}
                description={tx(
                  'Egyetlen központi hely a bővítmények (sandbox), feature flagek, függőségi gráf, DB karbantartás, OpenAPI tokenek, „Mit tud?” katalógus és nyelvi bővítő kezelésére.'
                )}
              />
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tx(
                'Szigorú JS sandbox · Pi 2 GB RAM védőkorlát · Verziózott SQLite migrációk · Csak-olvasási OpenAPI tokenek'
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            {tx('Frissítés')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
          {(
            [
              { id: 'store', label: tx('Modul-áruház & Flagek') },
              { id: 'reliability', label: tx('Megbízhatóság & Karbantartás') },
              { id: 'architecture', label: tx('Teljesítmény, Gráf & OpenAPI') },
              { id: 'discover', label: tx('Mit tud?, Napló & Nyelvek') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`platform-subtab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {bannerMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 font-mono">
            {bannerMsg}
          </div>
        )}
        {bannerErr && (
          <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-900 dark:text-red-200 font-mono">
            {bannerErr}
          </div>
        )}
      </div>

      {/* TAB 1: MODUL STORE, PLUGINS & FEATURE FLAGS */}
      {tab === 'store' && (
        <div className="space-y-5">
          {/* Pi 2GB RAM Budget Overview */}
          {budget && (
            <div
              className={`p-4 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                budget.lowRamPiMode
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
              }`}
            >
              <div className="space-y-0.5">
                <div className="font-semibold flex items-center gap-1.5">
                  <Cpu className="h-4 w-4" />
                  <span>
                    {budget.lowRamPiMode
                      ? tx('Raspberry Pi / Alacsony RAM védőmód aktív ({0} MB)', budget.ramTotalMb)
                      : tx('Gazdagép memória-profil: {0} MB RAM', budget.ramTotalMb)}
                  </span>
                </div>
                <div className="text-[11px] opacity-80">
                  {tx(
                    'Aktív nehéz pluginok: {0}/{1} · Betöltött lusta modulok: {2} · Halasztott: {3}',
                    budget.activeHeavyPluginsCount,
                    budget.heavyModuleLimit,
                    lazyStatus.loaded.length,
                    lazyStatus.deferred.length
                  )}
                </div>
              </div>
              <span className="font-mono text-[11px] px-2.5 py-1 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                {tx('Szigorú JS Sandbox kötelező')}
              </span>
            </div>
          )}

          {/* Pending Approvals */}
          {pendingPlugins.length > 0 && (
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100 flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4" />
                {tx(
                  'Jóváhagyásra váró külső / magas kockázatú pluginok ({0})',
                  pendingPlugins.length
                )}
              </h3>
              <div className="space-y-2">
                {pendingPlugins.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold">
                        {p.name} ({p.version})
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {p.sourceOrigin} · {p.riskLevel} · {p.requestedPermissions.join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(
                            `/api/platform/plugins/${encodeURIComponent(p.id)}/approval`,
                            {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ decision: 'approve' }),
                            }
                          );
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded font-medium"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {tx('Jóváhagyás')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(
                            `/api/platform/plugins/${encodeURIComponent(p.id)}/approval`,
                            {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ decision: 'reject' }),
                            }
                          );
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-700 text-white rounded font-medium"
                      >
                        <X className="h-3.5 w-3.5" />
                        {tx('Elutasítás')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Local & Trusted Remote Catalog */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Helyi & Fehérlistás Modul-katalógus')}
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {catalogItems.length} {tx('elem')}
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  value={remoteUrl}
                  onChange={(e) => setRemoteUrl(e.target.value)}
                  placeholder="https://raw.githubusercontent.com/..."
                  aria-label={tx('Megbízható külső katalógus URL')}
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={!remoteUrl.trim()}
                  onClick={async () => {
                    showFeedback(null, null);
                    const r = await fetch(
                      `/api/platform/catalog?remoteUrl=${encodeURIComponent(remoteUrl.trim())}`
                    );
                    const d = (await r.json().catch(() => ({}))) as {
                      remoteItems?: ModuleCatalogItem[];
                      error?: string;
                    };
                    if (!r.ok) showFeedback(null, d.error || tx('Külső katalógus letöltési hiba'));
                    else setRemoteItems(d.remoteItems || []);
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {tx('Katalógus lekérése')}
                </button>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto">
                {catalogItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}{' '}
                          <span className="font-mono text-[11px] text-slate-500">
                            v{item.version}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleInstallCatalogPlugin(item, 'local_catalog')}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap shrink-0"
                      >
                        {tx('Telepítés')}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 font-mono text-[10px] text-slate-500">
                      <span>RAM: {item.resourceEstimate.ramMb} MB</span>
                      <span>CPU: {item.resourceEstimate.cpuPct}%</span>
                      <span>
                        {tx('Kockázat:')} {item.riskLevel}
                      </span>
                      {item.resourceEstimate.heavy && (
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">
                          {tx('Nehéz modul')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {remoteItems.map((item) => (
                  <div
                    key={`remote-${item.id}`}
                    className="p-3 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">
                          {item.name} (v{item.version})
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleInstallCatalogPlugin(item, 'trusted_url')}
                        className="px-2.5 py-1 text-[11px] font-medium bg-blue-700 text-white rounded whitespace-nowrap shrink-0"
                      >
                        {tx('Telepítés')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Installed Plugins */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Telepített Pluginok ({0})', installedPlugins.length)}
              </h3>
              {installedPlugins.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Még nincs telepített platform plugin. Válassz a bal oldali katalógusból!')}
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {installedPlugins.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {p.name}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              v{p.version}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {p.kind} · {p.resourceEstimate.ramMb} MB RAM
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleExecutePlugin(p.id)}
                            disabled={!p.enabled}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-600 rounded hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Play className="h-3 w-3" />
                            {tx('Sandbox Teszt')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleTogglePlugin(p)}
                            className={`px-2 py-1 text-[11px] font-medium rounded ${
                              p.enabled
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {p.enabled ? tx('Aktív') : tx('Kikapcsolva')}
                          </button>
                          <button
                            type="button"
                            aria-label={tx('Eltávolítás')}
                            onClick={async () => {
                              await fetch(`/api/platform/plugins/${encodeURIComponent(p.id)}`, {
                                method: 'DELETE',
                              });
                              await Promise.all([loadAll(), onRefreshState()]);
                            }}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {confirmHeavyPluginId === p.id && (
                        <div className="p-2.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded text-[11px] flex flex-wrap items-center justify-between gap-2">
                          <span>
                            {tx(
                              'Figyelem: ez egy nehéz modul ({0} MB RAM) alacsony memóriájú gépen.',
                              p.resourceEstimate.ramMb
                            )}
                          </span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleTogglePlugin(p, true)}
                              className="px-2 py-0.5 bg-amber-800 text-white rounded font-medium"
                            >
                              {tx('Bekapcsolás mégis')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmHeavyPluginId(null)}
                              className="px-2 py-0.5 border border-amber-400 rounded"
                            >
                              {tx('Mégse')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {pluginExecOut && (
                <div className="p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px] space-y-1">
                  <div>
                    backend: {pluginExecOut.backendUsed} · {pluginExecOut.durationMs}ms ·{' '}
                    {pluginExecOut.ok ? 'OK' : pluginExecOut.code || 'BLOCKED'}
                  </div>
                  <pre className="whitespace-pre-wrap text-emerald-300">
                    {pluginExecOut.stdout || pluginExecOut.error || '—'}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* Feature Flags & Lazy Module Loader */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Flag className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Feature Flagek & Fokozatos Bevezetés')}
              </h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {flags.map((fl) => (
                  <div
                    key={fl.id}
                    className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {fl.id}
                      </div>
                      {fl.description && (
                        <div className="text-[11px] text-slate-500">{fl.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={fl.stage}
                        onChange={async (e) => {
                          const stage = e.target.value as FeatureFlagStage;
                          await fetch(`/api/platform/flags/${encodeURIComponent(fl.id)}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              stage,
                              rolloutPct: stage === 'off' ? 0 : stage === 'beta' ? 50 : 100,
                            }),
                          });
                          await loadAll();
                        }}
                        className="px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                      >
                        <option value="off">off (0%)</option>
                        <option value="beta">beta (50%)</option>
                        <option value="on">on (100%)</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Lusta Modulbetöltés & Költségbecslés')}
              </h3>
              <div className="space-y-1.5 text-xs max-h-72 overflow-y-auto">
                {(budget?.budgets || []).map((b) => {
                  const loaded = lazyStatus.loaded.includes(b.moduleId);
                  return (
                    <div
                      key={b.moduleId}
                      className="p-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{b.nameHu}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {b.ramMb} MB RAM · {b.cpuPct}% CPU · ${b.estimatedCostUsd.toFixed(2)}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                          loaded
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {loaded ? tx('Betöltve') : tx('Lusta')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RELIABILITY, MAINTENANCE, SELF-TEST & CONFIG EXPORT */}
      {tab === 'reliability' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Self-Test & Unified Doctor */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Önteszt & Egységes Rendszer Doktor')}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/platform/reliability/self-test', {
                        method: 'POST',
                      });
                      if (r.ok) {
                        const d = (await r.json()) as SelfTestRunReport;
                        setLastSelfTest(d);
                        showFeedback(
                          tx('Önteszt kész: {0}/{1} rendben.', d.passedCount, d.totalCount)
                        );
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg"
                  >
                    {tx('Önteszt futtatása')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/platform/reliability/doctor', { method: 'POST' });
                      if (r.ok) {
                        const d = (await r.json()) as DoctorFullReport;
                        setDoctorReport(d);
                        showFeedback(tx('Egységes Doktor kész: {0}', d.overallOk ? 'OK' : 'WARN'));
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Wrench className="h-3 w-3 inline me-1" />
                    {tx('Teljes Doktor')}
                  </button>
                </div>
              </div>

              {lastSelfTest && (
                <div className="space-y-1.5 text-xs">
                  <div className="font-mono text-[11px] text-slate-500">
                    {new Date(lastSelfTest.ranAt).toLocaleString(intlLocale)} ·{' '}
                    {lastSelfTest.passedCount}/{lastSelfTest.totalCount}
                  </div>
                  {lastSelfTest.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 font-mono text-[11px]"
                    >
                      <span
                        className={
                          chk.ok
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-red-700 font-semibold'
                        }
                      >
                        {chk.ok ? '[PASS]' : '[FAIL]'} {chk.name}
                      </span>
                      <span className="text-slate-500 truncate">{chk.detail}</span>
                    </div>
                  ))}
                </div>
              )}

              {doctorReport && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                  <div className="font-semibold">
                    {tx('Egységes Doktor eredmény:')}{' '}
                    {doctorReport.overallOk ? 'OK' : tx('Figyelmeztetés')}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    DAG: {doctorReport.serviceGraphOk ? 'OK' : 'CYCLE'} · DB:{' '}
                    {doctorReport.dbIntegrityOk ? 'OK' : 'WARN'} · {tx('Függő migráció:')}{' '}
                    {doctorReport.migrationsPending}
                  </div>
                  {doctorReport.recommendations.map((rec, idx) => (
                    <div key={idx} className="text-[11px] text-amber-800 dark:text-amber-300">
                      • {rec}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pre-Update Checkpoint + Rollback & SQLite Maintenance */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <RotateCcw className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                    {tx('Frissítés Előtti Pillanatkép & Rollback')}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/platform/reliability/checkpoint', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ label: 'Kézi ellenőrzési pont' }),
                        });
                        await loadAll();
                      }}
                      className="px-2.5 py-1 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
                    >
                      {tx('Pillanatkép mentése')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/platform/reliability/verify-or-rollback', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ forceFailForTest: false }),
                        });
                        const d = (await r.json()) as { healthy?: boolean; message?: string };
                        showFeedback(d.message || tx('Frissítés utáni ellenőrzés kész.'));
                        await loadAll();
                      }}
                      className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded"
                    >
                      {tx('Állapot ellenőrzése')}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                  {checkpoints.slice(0, 5).map((cp) => (
                    <div
                      key={cp.id}
                      className="p-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium">{cp.label}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {new Date(cp.createdAt).toLocaleString(intlLocale)} · {cp.healthStatus}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch('/api/platform/reliability/verify-or-rollback', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ checkpointId: cp.id, forceFailForTest: true }),
                          });
                          const d = (await r.json()) as { message?: string };
                          showFeedback(d.message || tx('Visszaállítás kész.'));
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="px-2 py-1 text-[11px] border border-amber-300 text-amber-800 dark:text-amber-300 rounded"
                      >
                        {tx('Visszaállítás')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold flex items-center gap-1.5">
                    <Database className="h-3.5 w-3.5" />
                    {tx('SQLite VACUUM, Integrity Check & Migrációk')}
                  </h4>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/platform/reliability/db-maintenance', {
                          method: 'POST',
                        });
                        if (r.ok) setDbMaintReport((await r.json()) as DbMaintenanceReport);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded"
                    >
                      {tx('VACUUM + Integrity')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/platform/migrations/run', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ dryRun: false }),
                        });
                        await loadAll();
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
                    >
                      {tx('Migrációk futtatása')}
                    </button>
                  </div>
                </div>
                {dbMaintReport && (
                  <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 font-mono text-[11px]">
                    quick: {dbMaintReport.quickCheck} · integrity: {dbMaintReport.integrityCheck} ·
                    saved: {dbMaintReport.savedBytes} B
                  </div>
                )}
                <div className="space-y-1 text-[11px] font-mono">
                  {migrations.map((m) => (
                    <div
                      key={m.version}
                      className="flex justify-between gap-2 px-2 py-1 bg-slate-50 dark:bg-slate-800/60 rounded"
                    >
                      <span>
                        v{m.version} · {m.name}
                      </span>
                      <span
                        className={
                          m.status === 'applied'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700'
                        }
                      >
                        {m.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Dependency Health & Versioned Config Export/Import */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {tx('Függőségek & Biztonsági Állapot (package.json)')}
                </h3>
                {depsReport && (
                  <span className="text-[11px] font-mono text-slate-500">
                    Node {depsReport.nodeVersion} · {depsReport.totalPackages} pkg
                  </span>
                )}
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1 text-xs font-mono">
                {(depsReport?.items || []).slice(0, 25).map((dep) => (
                  <div
                    key={dep.name}
                    className="px-2 py-1 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex justify-between gap-2 text-[11px]"
                  >
                    <span className="truncate">{dep.name}</span>
                    <span
                      className={
                        dep.status === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700'
                      }
                    >
                      {dep.installedVersion || dep.declaredRange} ({dep.status})
                    </span>
                  </div>
                ))}
              </div>
              {crashReports.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-xs font-semibold">
                    {tx('Helyi PII-mentes hibanapló ({0})', crashReports.length)}
                  </div>
                  {crashReports.slice(0, 4).map((cr) => (
                    <div key={cr.id} className="text-[11px] font-mono text-slate-500 truncate">
                      [{cr.category}] {cr.redactedMessage}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <FileJson className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Verziózott Konfiguráció Export & Import')}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const hidden = getHiddenModules().join(',');
                    const r = await fetch(
                      `/api/platform/reliability/config/export?hiddenModules=${encodeURIComponent(hidden)}`
                    );
                    if (r.ok) {
                      const d = await r.json();
                      setConfigExportJson(JSON.stringify(d, null, 2));
                      showFeedback(tx('Maszkolt konfiguráció exportálva (titkok nélkül).'));
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  <Download className="h-3.5 w-3.5" />
                  {tx('Exportálás')}
                </button>
              </div>
              {configExportJson && (
                <textarea
                  readOnly
                  rows={4}
                  value={configExportJson}
                  className="w-full p-2 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              )}
              <textarea
                rows={3}
                value={configImportText}
                onChange={(e) => setConfigImportText(e.target.value)}
                placeholder={tx('Illeszd be a korábban exportált JSON konfigurációt...')}
                className="w-full p-2 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={!configImportText.trim()}
                onClick={async () => {
                  try {
                    const parsed = JSON.parse(configImportText);
                    const r = await fetch('/api/platform/reliability/config/import', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(parsed),
                    });
                    const d = (await r.json().catch(() => ({}))) as {
                      appliedKeys?: string[];
                      error?: string;
                    };
                    if (!r.ok) showFeedback(null, d.error || tx('Import hiba'));
                    else {
                      showFeedback(
                        tx('Konfiguráció importálva ({0} kulcs).', d.appliedKeys?.length ?? 0)
                      );
                      await Promise.all([loadAll(), onRefreshState()]);
                    }
                  } catch {
                    showFeedback(null, tx('Érvénytelen JSON formátum.'));
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {tx('Konfiguráció visszatöltése')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SERVICE GRAPH, JOBS, QUOTAS, PROFILER, CACHE, EVENTS & OPENAPI */}
      {tab === 'architecture' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Service Dependency Graph */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <GitBranch className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Szolgáltatás-függőségi Gráf (DAG)')}
                </h3>
                {serviceGraph && (
                  <span
                    className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                      serviceGraph.hasCycle
                        ? 'bg-red-100 text-red-800'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {serviceGraph.hasCycle
                      ? tx('CIKLUS ÉSZLELVE')
                      : tx('Ciklusmentes · {0} MB', serviceGraph.totalEstimatedRamMb)}
                  </span>
                )}
              </div>
              {serviceGraph && (
                <div className="space-y-2 text-xs">
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 font-mono text-[11px]">
                    {tx('Indítási sorrend:')} {serviceGraph.startupOrder.join(' → ')}
                  </div>
                  <div className="space-y-1 max-h-52 overflow-y-auto">
                    {serviceGraph.nodes.map((node) => (
                      <div
                        key={node.id}
                        className="p-2 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-medium">{node.name}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {node.dependsOn.length > 0
                              ? `deps: ${node.dependsOn.join(', ')}`
                              : 'root'}{' '}
                            · {node.estimatedRamMb} MB
                          </div>
                        </div>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          {node.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Priority Background Job Queue */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <ListChecks className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Prioritásos Háttérfeladat-Sor ({0})', jobs.length)}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/platform/jobs/process', { method: 'POST' });
                    await loadAll();
                  }}
                  className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  {tx('Sor feldolgozása')}
                </button>
              </div>
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  value={jobName}
                  onChange={(e) => setJobName(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
                <select
                  value={jobPriority}
                  onChange={(e) => setJobPriority(e.target.value as JobPriority)}
                  className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 font-mono"
                >
                  <option value="critical">critical</option>
                  <option value="high">high</option>
                  <option value="normal">normal</option>
                  <option value="low">low</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/platform/jobs', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        name: jobName,
                        kind: 'noop_check',
                        priority: jobPriority,
                      }),
                    });
                    await loadAll();
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium"
                >
                  {tx('Sorba állítás')}
                </button>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {jobs.slice(0, 12).map((job) => (
                  <div
                    key={job.id}
                    className="p-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2 font-mono text-[11px]"
                  >
                    <span className="truncate">
                      [{job.priority}] {job.name} · {job.status}
                    </span>
                    {job.status === 'queued' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/platform/jobs/${encodeURIComponent(job.id)}/cancel`, {
                            method: 'POST',
                          });
                          await loadAll();
                        }}
                        className="text-red-700 hover:underline shrink-0"
                      >
                        {tx('Mégse')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Quotas, Profiler, Multi-Layer Cache & Event Bus */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold">
                {tx('Teljesítmény Profiler & Ágens Kvóták')}
              </h3>
              {profiler && (
                <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                  <div className="p-2 bg-slate-50 dark:bg-slate-800/60 rounded border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500">p50</div>
                    <div className="font-bold">{profiler.p50Ms} ms</div>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-slate-800/60 rounded border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500">p95</div>
                    <div className="font-bold">{profiler.p95Ms} ms</div>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-slate-800/60 rounded border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-500">max</div>
                    <div className="font-bold">{profiler.maxMs} ms</div>
                  </div>
                </div>
              )}
              <div className="space-y-1.5 text-xs max-h-44 overflow-y-auto">
                {quotas.map((q) => {
                  const agName = state?.agents.find((a) => a.id === q.agentId)?.name || q.agentId;
                  return (
                    <div
                      key={q.agentId}
                      className="p-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2 font-mono text-[11px]"
                    >
                      <span className="truncate">{agName}</span>
                      <span>
                        RAM {q.maxRamMb}MB · tok {q.usedDailyTokens}/{q.maxDailyTokens} · viol:
                        {q.violations}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{tx('3-Rétegű Cache & Belső Event Bus')}</h3>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/platform/events', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ topic: 'platform:ping', payload: { ok: true } }),
                    });
                    await loadAll();
                  }}
                  className="px-2.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded"
                >
                  {tx('Teszt esemény')}
                </button>
              </div>
              <div className="space-y-1.5 text-xs font-mono">
                {cacheLayers.map((layer) => (
                  <div
                    key={layer.namespace}
                    className="p-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2"
                  >
                    <span>
                      {layer.namespace}: {layer.entries}/{layer.maxEntries} · hit {layer.hitRatePct}
                      %
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/platform/cache/invalidate', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ namespace: layer.namespace as CacheNamespace }),
                        });
                        await loadAll();
                      }}
                      className="text-[11px] text-amber-700 hover:underline"
                    >
                      {tx('Ürítés')}
                    </button>
                  </div>
                ))}
              </div>
              {eventBusData && (
                <div className="text-[11px] font-mono text-slate-500 space-y-1">
                  <div>
                    subs: {eventBusData.activeSubscriptions} · DLQ: {eventBusData.deadLetterCount}
                  </div>
                  <div className="max-h-24 overflow-y-auto space-y-0.5">
                    {eventBusData.events.slice(0, 5).map((ev) => (
                      <div key={ev.id} className="truncate">
                        [{ev.topic}] {ev.payloadSummary}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* OpenAPI 3.1 + Scoped Read-Only API Tokens */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('OpenAPI 3.1 Specifikáció & Korlátozott Külső API Tokenek')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tx(
                    'Alapértelmezésben kikapcsolva. Csak szigorúan olvasási (GET) végpontokra érvényes — soha nem módosíthat beállításokat vagy autonómiát.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/platform/openapi');
                    if (r.ok) {
                      const d = (await r.json()) as {
                        info?: { title?: string; version?: string };
                        paths?: Record<string, unknown>;
                      };
                      const keys = Object.keys(d.paths || {});
                      setOpenApiPreview({
                        title: d.info?.title || 'NovaSwarm API',
                        version: d.info?.version || '3.1',
                        pathCount: keys.length,
                        pathsSample: keys.slice(0, 12),
                      });
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  {tx('OpenAPI előnézet')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/platform/tokens/toggle', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ enabled: !tokensEnabled }),
                    });
                    await Promise.all([loadAll(), onRefreshState()]);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                    tokensEnabled
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {tokensEnabled ? tx('Külső Tokenek: BE') : tx('Külső Tokenek: KI')}
                </button>
              </div>
            </div>

            {openApiPreview && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-mono space-y-1">
                <div className="font-semibold">
                  {openApiPreview.title} v{openApiPreview.version} · {openApiPreview.pathCount}{' '}
                  végpont (/api/openapi.json)
                </div>
                <div className="text-[11px] text-slate-500 break-all">
                  {openApiPreview.pathsSample.join(' · ')}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="text"
                value={newTokenLabel}
                onChange={(e) => setNewTokenLabel(e.target.value)}
                placeholder={tx('Token megnevezése (pl. Grafana figyelő)')}
                className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <select
                value={newTokenScope}
                onChange={(e) => setNewTokenScope(e.target.value as ScopedApiTokenScope)}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 font-mono"
              >
                <option value="read:status">read:status</option>
                <option value="read:platform">read:platform</option>
                <option value="read:openapi">read:openapi</option>
                <option value="read:state">read:state</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/platform/tokens', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      label: newTokenLabel.trim() || 'Olvasási kulcs',
                      scopes: [newTokenScope, 'read:openapi'],
                    }),
                  });
                  const d = (await r.json().catch(() => ({}))) as {
                    rawToken?: string;
                    error?: string;
                  };
                  if (!r.ok) showFeedback(null, d.error || tx('Token létrehozási hiba'));
                  else {
                    setMintedRawToken(d.rawToken || null);
                    setNewTokenLabel('');
                    await Promise.all([loadAll(), onRefreshState()]);
                  }
                }}
                className="px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium"
              >
                {tx('+ Csak-olvasási Token')}
              </button>
            </div>

            {mintedRawToken && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs font-mono">
                <div className="font-semibold text-amber-900 dark:text-amber-200 mb-1">
                  {tx('Egyszeri token (másold ki most, később csak maszkolva látszik):')}
                </div>
                <div className="select-all break-all">{mintedRawToken}</div>
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              {tokens.map((tok) => (
                <div
                  key={tok.id}
                  className="p-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2 font-mono text-[11px]"
                >
                  <span>
                    {tok.label} · {tok.maskedPrefix} · [{tok.scopes.join(', ')}]
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/platform/tokens/${encodeURIComponent(tok.id)}`, {
                        method: 'DELETE',
                      });
                      await loadAll();
                    }}
                    className="text-red-700 hover:underline"
                  >
                    {tx('Visszavonás')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: "MIT TUD?" CAPABILITY CATALOG, CHANGELOG & TRANSLATION EXTENDER */}
      {tab === 'discover' && (
        <div className="space-y-5">
          {/* "Mit tud?" Live Searchable Capability Catalog (F210) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx(
                  'Mit tud a NovaSwarm? — Élő Képességkatalógus ({0})',
                  filteredManifestEntries.length
                )}
              </h3>
              <div className="relative w-full sm:w-72">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute start-2.5 top-2.5" />
                <input
                  type="text"
                  value={capQuery}
                  onChange={(e) => setCapQuery(e.target.value)}
                  placeholder={tx('Keresés funkcióra, modulra vagy kulcsszóra...')}
                  className="w-full ps-8 pe-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto">
              {filteredManifestEntries.map((entry) => {
                const modBudget = budgetByModuleId.get(entry.moduleId);
                return (
                  <div
                    key={entry.id}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg flex flex-col justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {entry.name}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        {entry.description}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700">
                      <span className="font-mono text-[10px] text-slate-500">
                        {entry.newLocation}
                        {modBudget ? ` · ~${modBudget.ramMb}MB` : ''}
                      </span>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(entry.targetView, entry.targetSubTab, entry.targetInnerTab)
                          }
                          className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 hover:underline whitespace-nowrap"
                        >
                          {tx('Ugrás →')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Versioned Changelog (F206) */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <History className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Változásnapló (Újdonságok)')}
                </h3>
                <input
                  type="text"
                  value={changelogQuery}
                  onChange={(e) => setChangelogQuery(e.target.value)}
                  placeholder={tx('Keresés a verziókban...')}
                  className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
              </div>
              <div className="space-y-3 max-h-80 overflow-y-auto text-xs">
                {filteredChangelog.map((ch) => (
                  <div
                    key={ch.version}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {ch.version}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{ch.date}</span>
                    </div>
                    <div className="font-semibold">{ch.title}</div>
                    <ul className="list-disc ps-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      {ch.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* 11-Language Completeness & Live Phrase Override Extender (F209) */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <Globe className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Nyelvi lefedettség & Egyéni Kifejezés-bővítő')}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setOverridesMap(resetCustomPhraseOverrides());
                    showFeedback(tx('Egyéni nyelvi felülírások törölve.'));
                  }}
                  className="text-[11px] text-slate-500 hover:underline"
                >
                  {tx('Alaphelyzet')}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] font-mono">
                {translationCoverage.map((item) => (
                  <div
                    key={item.code}
                    className="p-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-1"
                  >
                    <span className="truncate">{item.nativeName}</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {item.completionPct}%
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={overrideLang}
                    onChange={(e) => setOverrideLang(e.target.value as LanguageCode)}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.nativeName} ({l.code})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={overrideSearch}
                    onChange={(e) => setOverrideSearch(e.target.value)}
                    placeholder={tx('Kifejezés szűrése...')}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                </div>
                <select
                  value={selectedPhrase}
                  onChange={(e) => {
                    const p = e.target.value;
                    setSelectedPhrase(p);
                    setOverrideValue(overridesMap?.[overrideLang]?.[p] || '');
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 font-mono text-[11px]"
                >
                  {filteredPhraseOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={overrideValue}
                    onChange={(e) => setOverrideValue(e.target.value)}
                    placeholder={tx('Egyéni fordítás szövege...')}
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = setCustomPhraseOverride(
                        overrideLang,
                        selectedPhrase,
                        overrideValue
                      );
                      setOverridesMap(updated);
                      showFeedback(tx('Egyéni fordítás mentve ({0}).', overrideLang));
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {tx('Mentés')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
