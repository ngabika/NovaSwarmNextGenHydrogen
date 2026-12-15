import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Database,
  Download,
  Gauge,
  Play,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Trash2,
} from 'lucide-react';
import type {
  KeyHealthForecast,
  LocalOllamaInventoryReport,
  ModelAbComparisonRun,
  ModelInfo,
  ModelProfileCard,
  PromptCacheOverview,
  PromptContinuationRecord,
  ProviderId,
  ProviderOutageEvent,
  RoutingPresetMode,
  Settings,
  TaskType,
  TokenBudgetEstimate,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function ModelIntelligencePanelSection1(props: { ctx: Record<string, any> }) {
  const {
    abBusy,
    abModelA,
    abModelB,
    abPrompt,
    abProviderA,
    abProviderB,
    abRuns,
    contBusy,
    contFailedModel,
    contFailedProv,
    contNextProv,
    contOrigPrompt,
    contPartial,
    continuations,
    discoveredModels,
    handleContinuePrompt,
    handleRateQuality,
    handleRunAb,
    intlLocale,
    qualitySummary,
    rateModel,
    rateNote,
    rateProvider,
    rateScore,
    rateTask,
    section,
    setAbModelA,
    setAbModelB,
    setAbPrompt,
    setAbProviderA,
    setAbProviderB,
    setContFailedModel,
    setContFailedProv,
    setContNextProv,
    setContOrigPrompt,
    setContPartial,
    setRateModel,
    setRateNote,
    setRateProvider,
    setRateScore,
    setRateTask,
    tx,
  } = props.ctx;
  return (
    <>
      {section === 'ab_quality' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Modell A/B Összehasonlító')}
            </h3>
            <form onSubmit={handleRunAb} className="space-y-3">
              <textarea
                rows={2}
                value={abPrompt}
                onChange={(e: any) => setAbPrompt(e.target.value)}
                placeholder={tx('Add meg az azonos promptot mindkét modell teszteléséhez...')}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500 shrink-0">A:</span>
                  <select
                    value={abProviderA}
                    onChange={(e: any) => setAbProviderA(e.target.value as ProviderId)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="gemini">gemini</option>
                    <option value="openrouter">openrouter</option>
                    <option value="openai">openai</option>
                    <option value="anthropic">anthropic</option>
                    <option value="ollama">ollama</option>
                  </select>
                  <input
                    type="text"
                    value={abModelA}
                    onChange={(e: any) => setAbModelA(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500 shrink-0">B:</span>
                  <select
                    value={abProviderB}
                    onChange={(e: any) => setAbProviderB(e.target.value as ProviderId)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="ollama">ollama</option>
                    <option value="gemini">gemini</option>
                    <option value="openrouter">openrouter</option>
                    <option value="openai">openai</option>
                    <option value="anthropic">anthropic</option>
                  </select>
                  <input
                    type="text"
                    value={abModelB}
                    onChange={(e: any) => setAbModelB(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={abBusy}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                {abBusy ? tx('Összehasonlítás fut...') : tx('A/B Futtatás')}
              </button>
            </form>

            {abRuns.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                {abRuns.slice(0, 3).map((r: any) => (
                  <div
                    key={r.id}
                    className="p-3 border border-slate-200 dark:border-slate-800 rounded-lg space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500 tabular-nums">
                      <span>
                        {tx('Győztes')}: {r.winner} · {r.taskType}
                      </span>
                      <span>{new Date(r.createdAt).toLocaleString(intlLocale)}</span>
                    </div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {r.rationale}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-[11px]">
                      <div className="p-2 bg-slate-50 dark:bg-slate-800/60 rounded">
                        <div className="font-mono text-slate-500">
                          A: {r.modelA.provider}/{r.modelA.modelId} · {r.modelA.score}/100 ·{' '}
                          {r.modelA.latencyMs}ms
                        </div>
                        <div className="mt-1 line-clamp-3">{r.modelA.response}</div>
                      </div>
                      <div className="p-2 bg-slate-50 dark:bg-slate-800/60 rounded">
                        <div className="font-mono text-slate-500">
                          B: {r.modelB.provider}/{r.modelB.modelId} · {r.modelB.score}/100 ·{' '}
                          {r.modelB.latencyMs}ms
                        </div>
                        <div className="mt-1 line-clamp-3">{r.modelB.response}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Válasz-minőség Pontozó Modellenként')}
              </h3>
              <form onSubmit={handleRateQuality} className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={rateProvider}
                    onChange={(e: any) => setRateProvider(e.target.value as ProviderId)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="gemini">gemini</option>
                    <option value="openrouter">openrouter</option>
                    <option value="openai">openai</option>
                    <option value="anthropic">anthropic</option>
                    <option value="ollama">ollama</option>
                  </select>
                  <input
                    type="text"
                    value={rateModel}
                    onChange={(e: any) => setRateModel(e.target.value)}
                    placeholder={discoveredModels[0]?.id || 'gemini-2.5-flash'}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={rateTask}
                    onChange={(e: any) => setRateTask(e.target.value as TaskType)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="code_simple">code_simple</option>
                    <option value="code_hard">code_hard</option>
                    <option value="complex_planning">complex_planning</option>
                    <option value="summarization">summarization</option>
                    <option value="simple_fast">simple_fast</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={rateScore}
                    onChange={(e: any) => setRateScore(Number(e.target.value) || 80)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  value={rateNote}
                  onChange={(e: any) => setRateNote(e.target.value)}
                  placeholder={tx('Megjegyzés (opcionális)')}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Értékelés Mentése')}
                </button>
              </form>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 max-h-48 overflow-y-auto">
                {qualitySummary.length === 0 ? (
                  <p className="text-xs text-slate-500">{tx('Még nincs minőségi pontszám.')}</p>
                ) : (
                  qualitySummary.slice(0, 8).map((q: any) => (
                    <div
                      key={`${q.provider}-${q.modelId}-${q.taskType}`}
                      className="flex justify-between text-xs font-mono tabular-nums py-1 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span>
                        {q.provider}/{q.modelId} · {q.taskType}
                      </span>
                      <span>
                        {q.avgScore}/100 ({q.count})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Megszakadt Válasz Folytatása Másik Modellel')}
              </h3>
              <form onSubmit={handleContinuePrompt} className="space-y-2">
                <input
                  type="text"
                  value={contOrigPrompt}
                  onChange={(e: any) => setContOrigPrompt(e.target.value)}
                  placeholder={tx('Eredeti feladat / prompt')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  value={contPartial}
                  onChange={(e: any) => setContPartial(e.target.value)}
                  placeholder={tx('Eddigi félbeszakadt szöveg...')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={contFailedProv}
                    onChange={(e: any) => setContFailedProv(e.target.value as ProviderId)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="gemini">gemini</option>
                    <option value="openai">openai</option>
                    <option value="anthropic">anthropic</option>
                    <option value="openrouter">openrouter</option>
                  </select>
                  <input
                    type="text"
                    value={contFailedModel}
                    onChange={(e: any) => setContFailedModel(e.target.value)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <select
                    value={contNextProv}
                    onChange={(e: any) => setContNextProv(e.target.value as ProviderId)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="ollama">ollama</option>
                    <option value="openrouter">openrouter</option>
                    <option value="gemini">gemini</option>
                    <option value="openai">openai</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={contBusy}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {contBusy ? tx('Folytatás...') : tx('Folytatás Másik Modellel')}
                </button>
              </form>
              {continuations.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1">
                  <div className="font-mono text-[11px] text-slate-500">
                    {continuations[0].failedProvider} {'->'} {continuations[0].continuationProvider}
                    /{continuations[0].continuationModelId}
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-slate-800/50 rounded max-h-28 overflow-y-auto">
                    {continuations[0].combinedResponse}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
