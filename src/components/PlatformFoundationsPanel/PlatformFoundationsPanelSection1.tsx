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
} from '../../../shared/types';
import { searchChangelog } from '../../data/changelog';
import { searchFeatureManifest } from '../../featureManifest';
import {
  getTranslationCoverageReport,
  loadAllLocales,
  SUPPORTED_LANGUAGES,
  useLocale,
  type TranslationCoverageItem,
} from '../../locales/translations';
import { HU_PHRASE_LIST } from '../../locales/phraseKeys';
import {
  getCustomPhraseOverrides,
  getHiddenModules,
  resetCustomPhraseOverrides,
  setCustomPhraseOverride,
} from '../../utils/uiPrefs';
import { InfoHint } from '../InfoHint';

export function PlatformFoundationsPanelSection1(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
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
                {pendingPlugins.map((p: any) => (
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
                  onChange={(e: any) => setRemoteUrl(e.target.value)}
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
                {catalogItems.map((item: any) => (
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
                {remoteItems.map((item: any) => (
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
                  {installedPlugins.map((p: any) => (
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
                {flags.map((fl: any) => (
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
                        onChange={async (e: any) => {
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
                {(budget?.budgets || []).map((b: any) => {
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
    </>
  );
}
