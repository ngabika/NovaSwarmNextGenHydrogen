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
import { PlatformFoundationsPanelSection1 } from './PlatformFoundationsPanel/PlatformFoundationsPanelSection1';
import { PlatformFoundationsPanelSection2 } from './PlatformFoundationsPanel/PlatformFoundationsPanelSection2';
import { PlatformFoundationsPanelSection3 } from './PlatformFoundationsPanel/PlatformFoundationsPanelSection3';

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
      <PlatformFoundationsPanelSection1
        ctx={{
          budget,
          catalogItems,
          confirmHeavyPluginId,
          flags,
          handleExecutePlugin,
          handleInstallCatalogPlugin,
          handleTogglePlugin,
          installedPlugins,
          lazyStatus,
          loadAll,
          onRefreshState,
          pendingPlugins,
          pluginExecOut,
          remoteItems,
          remoteUrl,
          setConfirmHeavyPluginId,
          setRemoteItems,
          setRemoteUrl,
          showFeedback,
          tab,
          tx,
        }}
      />

      {/* TAB 2: RELIABILITY, MAINTENANCE, SELF-TEST & CONFIG EXPORT */}
      <PlatformFoundationsPanelSection2
        ctx={{
          checkpoints,
          configExportJson,
          configImportText,
          crashReports,
          dbMaintReport,
          depsReport,
          doctorReport,
          intlLocale,
          lastSelfTest,
          loadAll,
          migrations,
          onRefreshState,
          setConfigExportJson,
          setConfigImportText,
          setDbMaintReport,
          setDoctorReport,
          setLastSelfTest,
          showFeedback,
          tab,
          tx,
        }}
      />

      {/* TAB 3: SERVICE GRAPH, JOBS, QUOTAS, PROFILER, CACHE, EVENTS & OPENAPI */}
      <PlatformFoundationsPanelSection3
        ctx={{
          cacheLayers,
          eventBusData,
          jobName,
          jobPriority,
          jobs,
          loadAll,
          mintedRawToken,
          newTokenLabel,
          newTokenScope,
          onRefreshState,
          openApiPreview,
          profiler,
          quotas,
          serviceGraph,
          setJobName,
          setJobPriority,
          setMintedRawToken,
          setNewTokenLabel,
          setNewTokenScope,
          setOpenApiPreview,
          showFeedback,
          state,
          tab,
          tokens,
          tokensEnabled,
          tx,
        }}
      />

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
