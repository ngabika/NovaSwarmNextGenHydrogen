import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Brain,
  CheckCircle2,
  Clock,
  FileWarning,
  GitBranch,
  HelpCircle,
  Layers,
  ListOrdered,
  RefreshCw,
} from 'lucide-react';
import type {
  Agent,
  AgentHandoffLogEntry,
  AgentReflectionNote,
  AlternativePlanComparison,
  ClarifyingQuestionRecord,
  EisenhowerPriorityItem,
  HierarchicalGoalNode,
  PackedContextResult,
  PostMortemReport,
  TaskDurationEstimateRecord,
  UncertaintyCheckRecord,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function AgentIntelligencePanelSection1(props: { ctx: Record<string, any> }) {
  const {
    abPlanRuns,
    actualMinutesMap,
    ctxBudget,
    ctxQuery,
    durBaseline,
    durCategory,
    durTitle,
    durationEstimates,
    handleAbPlan,
    handleCompleteDuration,
    handleEstimateDuration,
    handlePackContext,
    packedCtx,
    planConstraints,
    planGoal,
    setActualMinutesMap,
    setCtxBudget,
    setCtxQuery,
    setDurBaseline,
    setDurCategory,
    setDurTitle,
    setPlanConstraints,
    setPlanGoal,
    subSection,
    tx,
  } = props.ctx;
  return (
    <>
      {subSection === 'planning_context' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Tanuló Feladat-időbecslő (Becsült vs Valós)')}
                </h3>
              </div>
              <form
                onSubmit={handleEstimateDuration}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  value={durCategory}
                  onChange={(e: any) => setDurCategory(e.target.value)}
                  placeholder={tx('Kategória')}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={durTitle}
                  onChange={(e: any) => setDurTitle(e.target.value)}
                  placeholder={tx('Feladat')}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  min={1}
                  value={durBaseline}
                  onChange={(e: any) => setDurBaseline(Number(e.target.value) || 15)}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Időbecslés Létrehozása')}
                </button>
              </form>
              <div className="space-y-2 max-h-56 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
                {durationEstimates.map((d: any) => (
                  <div
                    key={d.id}
                    className="p-2 border border-slate-200 dark:border-slate-800 rounded text-xs space-y-1 font-mono tabular-nums"
                  >
                    <div className="flex justify-between">
                      <span className="font-sans font-semibold">
                        {d.taskTitle} ({d.category})
                      </span>
                      <span>
                        {tx('Becsült')}: {d.estimatedMinutes}p · {d.learnedMultiplierAfter}x
                      </span>
                    </div>
                    {d.actualMinutes === null ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={actualMinutesMap[d.id] ?? d.estimatedMinutes}
                          onChange={(e: any) =>
                            setActualMinutesMap((m: any) => ({
                              ...m,
                              [d.id]: Number(e.target.value) || 1,
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCompleteDuration(d.id)}
                          className="px-2.5 py-1 text-[11px] font-sans border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          {tx('Valós idő rögzítése')}
                        </button>
                      </div>
                    ) : (
                      <div className="text-slate-500">
                        {tx('Valós')}: {d.actualMinutes}p · arány={d.errorRatio}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Tokenkeretes Kontextus-csomagoló')}
                </h3>
              </div>
              <form onSubmit={handlePackContext} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={ctxQuery}
                  onChange={(e: any) => setCtxQuery(e.target.value)}
                  placeholder={tx('Keresési téma / kontextus')}
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  min={50}
                  max={32000}
                  value={ctxBudget}
                  onChange={(e: any) => setCtxBudget(Number(e.target.value) || 500)}
                  className="w-24 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Csomagolás')}
                </button>
              </form>
              {packedCtx && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div className="font-mono tabular-nums text-slate-500">
                    {packedCtx.usedTokens}/{packedCtx.tokenBudget} token · {packedCtx.items.length}{' '}
                    {tx('kiválasztva')} · {packedCtx.droppedCount} {tx('kihagyva')}
                  </div>
                  <pre className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded text-[11px] max-h-44 overflow-auto whitespace-pre-wrap">
                    {packedCtx.compiledContext || tx('Nincs releváns találat a memóriában.')}
                  </pre>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Alternatív Megoldások (A/B Terv) Verifikációval')}
              </h3>
            </div>
            <form onSubmit={handleAbPlan} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={planGoal}
                onChange={(e: any) => setPlanGoal(e.target.value)}
                placeholder={tx('Megoldandó cél')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={planConstraints}
                onChange={(e: any) => setPlanConstraints(e.target.value)}
                placeholder={tx('Megkötések (opcionális)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('A/B Terv Készítése')}
              </button>
            </form>
            {abPlanRuns.slice(0, 2).map((run: any) => (
              <div
                key={run.id}
                className="p-3 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-2"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {run.goal} — {tx('Ajánlott')}: {run.recommendedPlan}
                </div>
                <div className="text-slate-600 dark:text-slate-300">{run.comparisonSummary}</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded">
                    <div className="font-semibold">
                      A: {run.planA.strategyName} ({run.planA.confidencePct}%)
                    </div>
                    <ul className="list-disc pl-4 mt-1">
                      {run.planA.steps.map((s: any, i: any) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded">
                    <div className="font-semibold">
                      B: {run.planB.strategyName} ({run.planB.confidencePct}%)
                    </div>
                    <ul className="list-disc pl-4 mt-1">
                      {run.planB.steps.map((s: any, i: any) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
