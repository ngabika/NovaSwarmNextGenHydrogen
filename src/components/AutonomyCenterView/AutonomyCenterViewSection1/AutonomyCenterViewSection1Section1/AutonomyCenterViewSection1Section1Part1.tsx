import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  DollarSign,
  Home,
  KeyRound,
  Lock,
  Network,
  OctagonAlert,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Unlock,
  Zap,
} from 'lucide-react';
import type {
  AutonomousGoalCycle,
  AutonomyDecisionRecord,
  AutonomyRule,
  CircuitBreakerTaskRecord,
  CostAndEnergyReport,
  DeviceAdapterActionRecord,
  LanDeviceInventoryItem,
  PendingDeviceCredentialPrompt,
  SecuritySnapshot,
  Settings,
  SmartHomeHabitProposal,
  WeeklySelfEvaluationReport,
  WorldModelEdge,
  WorldModelNode,
} from '../../../../../shared/types';
import { useLocale } from '../../../../locales/translations';
import { AutonomyModeSelector } from '../../../AutonomyModeSelector';
import { CollapsibleSection } from '../../../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../../../utils/uiPrefs';

export function AutonomyCenterViewSection1Section1Part1(props: { ctx: Record<string, any> }) {
  const {
    busyAction,
    goalInput,
    handleGoalCycle,
    latestBench,
    loadAll,
    onRefreshState,
    setBusyAction,
    setGoalInput,
    statusData,
    t,
    tx,
  } = props.ctx;
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Cpu className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {t('autonomyCloudBudgetTitle')}
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
              ${statusData.cloudBudget.spendUsd.toFixed(3)} / $
              {statusData.cloudBudget.limitUsd.toFixed(2)}
            </span>
          </div>
          <div className="space-y-1.5">
            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  statusData.cloudBudget.ratioPct >= 95
                    ? 'bg-red-600'
                    : statusData.cloudBudget.ratioPct >= 75
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                }`}
                style={{ width: `${Math.min(100, statusData.cloudBudget.ratioPct)}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              {t('autonomyFallbackOllama')}:{' '}
              <strong>{statusData.cloudBudget.fallbackToOllama ? 'ON' : 'OFF'}</strong>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {t('autonomyActiveCircuitBreakers')} ({statusData.circuitBreakers.length})
            </div>
            {statusData.circuitBreakers.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t('autonomyNoCircuitBreakers')}
              </div>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {statusData.circuitBreakers.map((cb: any) => (
                  <div
                    key={cb.taskKey}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold truncate">{cb.taskKey}</div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {cb.state.toUpperCase()} · err={cb.consecutiveFailures} · rollback=
                        {cb.rollbacksCount}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/total-autonomy/circuit-breaker/reset', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ taskKey: cb.taskKey }),
                        });
                        await Promise.all([loadAll(), onRefreshState()]);
                      }}
                      className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-600 rounded hover:bg-white dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                    >
                      {t('autonomyResetBtn')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Autonomous Goal Cycle & Weekly Benchmark */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Target className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {t('autonomyGoalCycleTitle')}
            </h3>
            <button
              type="button"
              disabled={busyAction === 'benchmark'}
              onClick={async () => {
                setBusyAction('benchmark');
                try {
                  await fetch('/api/total-autonomy/benchmark/run', { method: 'POST' });
                  await Promise.all([loadAll(), onRefreshState()]);
                } finally {
                  setBusyAction(null);
                }
              }}
              className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {busyAction === 'benchmark'
                ? t('autonomyRunningBenchmark')
                : t('autonomyRunBenchmarkBtn')}
            </button>
          </div>

          <form onSubmit={handleGoalCycle} className="flex gap-2">
            <input
              type="text"
              value={goalInput}
              onChange={(e: any) => setGoalInput(e.target.value)}
              placeholder={t('autonomyGoalPlaceholder')}
              className="flex-1 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={
                busyAction === 'goal-cycle' || !goalInput.trim() || statusData.lockdownActive
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              {busyAction === 'goal-cycle'
                ? t('autonomyRunningBenchmark')
                : t('autonomyGoalCycleBtn')}
            </button>
          </form>

          {latestBench && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span>{tx('Legutóbbi Heti Önértékelés')}</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                  {latestBench.successRatePct}% · {latestBench.verifiedTasks} ✓ ·{' '}
                  {latestBench.failedOrRolledBackTasks} ✕ · $
                  {(latestBench.totalSpendUsd ?? 0).toFixed(4)} ($
                  {latestBench.avgCostPerTaskUsd.toFixed(4)})
                </span>
              </div>
              <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                {latestBench.recommendations.map((rec: any, i: any) => (
                  <div key={i}>• {rec}</div>
                ))}
              </div>
              {latestBench.autoGeneratedGoals && latestBench.autoGeneratedGoals.length > 0 && (
                <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700 text-[11px] text-amber-800 dark:text-amber-300">
                  <span className="font-semibold">
                    {tx('Automatikusan generált fejlesztési célok (Kanban):')}{' '}
                  </span>
                  {latestBench.autoGeneratedGoals.join(' · ')}
                </div>
              )}
              {latestBench.solvedItems && latestBench.solvedItems.length > 0 && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  <span className="font-semibold">{tx('Összesítve')} ✓: </span>
                  {latestBench.solvedItems.slice(0, 3).join(' | ')}
                </div>
              )}
              {latestBench.failedItems && latestBench.failedItems.length > 0 && (
                <div className="text-[11px] text-red-700 dark:text-red-400">
                  <span className="font-semibold">{tx('Sikertelen / Visszaállított:')} </span>
                  {latestBench.failedItems.slice(0, 3).join(' | ')}
                </div>
              )}
              <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                {typeof latestBench.avgDurationMs === 'number' && (
                  <span>
                    {tx('Átlag idő:')} {latestBench.avgDurationMs}ms
                  </span>
                )}
                {typeof latestBench.rollbackCount === 'number' && (
                  <span>
                    {tx('Rollback:')} {latestBench.rollbackCount}
                  </span>
                )}
                {latestBench.topModel && (
                  <span>
                    {tx('Top modell:')} {latestBench.topModel}
                  </span>
                )}
                {latestBench.trendSummary && (
                  <span>
                    {tx('Trend:')} {latestBench.trendSummary}
                  </span>
                )}
              </div>
              {latestBench.errorBreakdown && Object.keys(latestBench.errorBreakdown).length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                  {Object.entries(latestBench.errorBreakdown).map(([k, v]) => (
                    <span
                      key={k}
                      className="px-1.5 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded"
                    >
                      {k}: {v as any}
                    </span>
                  ))}
                </div>
              )}
              {latestBench.routingRecommendations &&
                latestBench.routingRecommendations.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {tx('Routing javaslatok (jóváhagyásra vár):')}
                    </div>
                    {latestBench.routingRecommendations.map((rec: any) => (
                      <div
                        key={rec.id}
                        className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {rec.taskType}: {rec.suggestedModels.join(' → ')}
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">{rec.reason}</div>
                        </div>
                        {rec.status === 'pending' ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch('/api/total-autonomy/benchmark/recommendations', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    reportId: latestBench.id,
                                    recommendationId: rec.id,
                                    decision: 'accepted',
                                  }),
                                });
                                await Promise.all([loadAll(), onRefreshState()]);
                              }}
                              className="px-2 py-1 bg-emerald-700 text-white rounded font-medium"
                            >
                              {tx('Elfogadás és Alkalmazás')}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch('/api/total-autonomy/benchmark/recommendations', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    reportId: latestBench.id,
                                    recommendationId: rec.id,
                                    decision: 'dismissed',
                                  }),
                                });
                                await Promise.all([loadAll(), onRefreshState()]);
                              }}
                              className="px-2 py-1 border border-slate-300 dark:border-slate-600 rounded"
                            >
                              {tx('Elutasítás')}
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono font-semibold text-slate-500">
                            {rec.status === 'accepted' ? tx('Elfogadva') : tx('Elutasítva')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
            </div>
          )}

          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {statusData.goalCycles.slice(0, 6).map((gc: any) => (
              <div
                key={gc.id}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{gc.goal}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {gc.verifierOutput || gc.plannerNotes || gc.phase}
                  </div>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold shrink-0 ${
                    gc.verifiedSuccess
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {gc.verifiedSuccess ? 'VERIFIED' : gc.phase.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
