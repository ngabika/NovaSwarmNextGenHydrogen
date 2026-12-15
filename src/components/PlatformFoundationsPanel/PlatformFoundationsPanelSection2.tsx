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

export function PlatformFoundationsPanelSection2(props: { ctx: Record<string, any> }) {
  const {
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
  } = props.ctx;
  return (
    <>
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
                  {lastSelfTest.checks.map((chk: any) => (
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
                  {doctorReport.recommendations.map((rec: any, idx: any) => (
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
                  {checkpoints.slice(0, 5).map((cp: any) => (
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
                  {migrations.map((m: any) => (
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
                {(depsReport?.items || []).slice(0, 25).map((dep: any) => (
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
                  {crashReports.slice(0, 4).map((cr: any) => (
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
                onChange={(e: any) => setConfigImportText(e.target.value)}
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
    </>
  );
}
