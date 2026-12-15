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

export function PlatformFoundationsPanelSection3(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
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
                    {serviceGraph.nodes.map((node: any) => (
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
                  onChange={(e: any) => setJobName(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                />
                <select
                  value={jobPriority}
                  onChange={(e: any) => setJobPriority(e.target.value as JobPriority)}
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
                {jobs.slice(0, 12).map((job: any) => (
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
                {quotas.map((q: any) => {
                  const agName =
                    state?.agents.find((a: any) => a.id === q.agentId)?.name || q.agentId;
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
                {cacheLayers.map((layer: any) => (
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
                    {eventBusData.events.slice(0, 5).map((ev: any) => (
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
                onChange={(e: any) => setNewTokenLabel(e.target.value)}
                placeholder={tx('Token megnevezése (pl. Grafana figyelő)')}
                className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <select
                value={newTokenScope}
                onChange={(e: any) => setNewTokenScope(e.target.value as ScopedApiTokenScope)}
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
              {tokens.map((tok: any) => (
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
    </>
  );
}
