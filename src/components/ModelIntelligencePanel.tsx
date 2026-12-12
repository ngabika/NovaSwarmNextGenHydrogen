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
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  settings: Settings;
  discoveredModels: ModelInfo[];
  onRefreshState: () => Promise<void>;
}

interface QualitySummaryItem {
  provider: ProviderId;
  modelId: string;
  taskType: TaskType;
  avgScore: number;
  count: number;
}

export const ModelIntelligencePanel: React.FC<Props> = ({
  settings,
  discoveredModels,
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [section, setSection] = useState<
    'routing_budget' | 'ab_quality' | 'cache_health' | 'ollama_outage'
  >('routing_budget');

  const [routingPreset, setRoutingPreset] = useState<RoutingPresetMode>(
    settings.routingPreset || 'balanced'
  );
  const [providerOrder, setProviderOrder] = useState<ProviderId[]>(settings.providerOrder || []);
  const [forecasts, setForecasts] = useState<KeyHealthForecast[]>([]);
  const [cacheOverview, setCacheOverview] = useState<PromptCacheOverview | null>(null);
  const [qualitySummary, setQualitySummary] = useState<QualitySummaryItem[]>([]);
  const [profileCards, setProfileCards] = useState<ModelProfileCard[]>([]);
  const [outages, setOutages] = useState<ProviderOutageEvent[]>([]);
  const [abRuns, setAbRuns] = useState<ModelAbComparisonRun[]>([]);
  const [continuations, setContinuations] = useState<PromptContinuationRecord[]>([]);
  const [ollamaInv, setOllamaInv] = useState<LocalOllamaInventoryReport | null>(null);

  // Interactive form states
  const [budgetPrompt, setBudgetPrompt] = useState('');
  const [budgetOutTok, setBudgetOutTok] = useState(400);
  const [budgetProvider, setBudgetProvider] = useState<ProviderId>(
    settings.primaryProvider || 'gemini'
  );
  const [budgetModel, setBudgetModel] = useState('gemini-2.5-flash');
  const [budgetResult, setBudgetResult] = useState<TokenBudgetEstimate | null>(null);

  const [abPrompt, setAbPrompt] = useState('');
  const [abProviderA, setAbProviderA] = useState<ProviderId>('gemini');
  const [abModelA, setAbModelA] = useState('gemini-2.5-flash');
  const [abProviderB, setAbProviderB] = useState<ProviderId>('ollama');
  const [abModelB, setAbModelB] = useState(settings.ollamaModel || 'qwen2.5:3b');
  const [abBusy, setAbBusy] = useState(false);

  const [rateProvider, setRateProvider] = useState<ProviderId>('gemini');
  const [rateModel, setRateModel] = useState('gemini-2.5-flash');
  const [rateTask, setRateTask] = useState<TaskType>('code_simple');
  const [rateScore, setRateScore] = useState(85);
  const [rateNote, setRateNote] = useState('');

  const [contOrigPrompt, setContOrigPrompt] = useState('');
  const [contPartial, setContPartial] = useState('');
  const [contFailedProv, setContFailedProv] = useState<ProviderId>('gemini');
  const [contFailedModel, setContFailedModel] = useState('gemini-2.5-flash');
  const [contNextProv, setContNextProv] = useState<ProviderId>('ollama');
  const [contBusy, setContBusy] = useState(false);

  const [ttlInput, setTtlInput] = useState(settings.responseCacheTtlSec || 600);
  const [pullModelName, setPullModelName] = useState('qwen2.5:1.5b');
  const [ollamaBusy, setOllamaBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, olRes] = await Promise.all([
        fetch('/api/batch03/models/overview'),
        fetch('/api/batch03/models/ollama/inventory'),
      ]);
      if (ovRes.ok) {
        const d = (await ovRes.json()) as {
          routingPreset: RoutingPresetMode;
          providerOrder: ProviderId[];
          forecasts: KeyHealthForecast[];
          cacheOverview: PromptCacheOverview;
          qualitySummary: QualitySummaryItem[];
          profileCards: ModelProfileCard[];
          outages: ProviderOutageEvent[];
          abComparisons: ModelAbComparisonRun[];
          continuations: PromptContinuationRecord[];
        };
        setRoutingPreset(d.routingPreset);
        setProviderOrder(d.providerOrder || []);
        setForecasts(d.forecasts || []);
        setCacheOverview(d.cacheOverview);
        if (d.cacheOverview) setTtlInput(d.cacheOverview.ttlSec);
        setQualitySummary(d.qualitySummary || []);
        setProfileCards(d.profileCards || []);
        setOutages(d.outages || []);
        setAbRuns(d.abComparisons || []);
        setContinuations(d.continuations || []);
      }
      if (olRes.ok) {
        const o = (await olRes.json()) as { inventory: LocalOllamaInventoryReport };
        setOllamaInv(o.inventory);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePresetSwitch = async (mode: RoutingPresetMode) => {
    const res = await fetch('/api/batch03/models/preset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    const d = (await res.json()) as { summary?: string; error?: string };
    setStatusMsg(d.summary || d.error || tx('Útválasztási profil frissítve.'));
    await loadAll();
    await onRefreshState();
  };

  const handleEstimateBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/batch03/models/estimate-budget', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: budgetPrompt,
        expectedOutputTokens: budgetOutTok,
        provider: budgetProvider,
        modelId: budgetModel,
      }),
    });
    const d = (await res.json()) as { estimate?: TokenBudgetEstimate; error?: string };
    if (d.estimate) setBudgetResult(d.estimate);
    else if (d.error) setStatusMsg(d.error);
  };

  const handleRunAb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abPrompt.trim()) return;
    setAbBusy(true);
    try {
      const res = await fetch('/api/batch03/models/ab-compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: abPrompt,
          modelA: { provider: abProviderA, modelId: abModelA },
          modelB: { provider: abProviderB, modelId: abModelB },
        }),
      });
      const d = (await res.json()) as { run?: ModelAbComparisonRun; error?: string };
      if (d.run) {
        setStatusMsg(d.run.rationale);
        await loadAll();
      } else if (d.error) {
        setStatusMsg(d.error);
      }
    } finally {
      setAbBusy(false);
    }
  };

  const handleRateQuality = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/batch03/models/quality-rate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: rateProvider,
        modelId: rateModel,
        taskType: rateTask,
        score: rateScore,
        note: rateNote,
      }),
    });
    if (res.ok) {
      setRateNote('');
      setStatusMsg(tx('Minőségi értékelés rögzítve.'));
      await loadAll();
    }
  };

  const handleContinuePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contOrigPrompt.trim() || !contPartial.trim()) return;
    setContBusy(true);
    try {
      const res = await fetch('/api/batch03/models/continue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalPrompt: contOrigPrompt,
          partialResponse: contPartial,
          failedProvider: contFailedProv,
          failedModelId: contFailedModel,
          continuationProvider: contNextProv,
        }),
      });
      const d = (await res.json()) as { continuation?: PromptContinuationRecord; error?: string };
      if (d.continuation) {
        setStatusMsg(
          tx(
            'Félbeszakadt válasz folytatva: {0}/{1}',
            d.continuation.continuationProvider,
            d.continuation.continuationModelId
          )
        );
        await loadAll();
      } else if (d.error) {
        setStatusMsg(d.error);
      }
    } finally {
      setContBusy(false);
    }
  };

  const handleSaveCache = async (clear = false) => {
    const res = await fetch('/api/batch03/models/cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: true,
        ttlSec: ttlInput,
        clear,
      }),
    });
    const d = (await res.json()) as { overview?: PromptCacheOverview; clearedCount?: number };
    if (d.overview) setCacheOverview(d.overview);
    setStatusMsg(
      clear
        ? tx('Gyorsítótár ürítve ({0} bejegyzés törölve).', d.clearedCount ?? 0)
        : tx('Gyorsítótár TTL beállítás mentve.')
    );
    await onRefreshState();
  };

  const handlePullOllama = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pullModelName.trim()) return;
    setOllamaBusy(true);
    try {
      const res = await fetch('/api/batch03/models/ollama/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelName: pullModelName.trim() }),
      });
      const d = (await res.json()) as { message?: string; error?: string };
      setStatusMsg(d.message || d.error || tx('Ollama letöltés lefutott.'));
      await loadAll();
    } finally {
      setOllamaBusy(false);
    }
  };

  const handleDeleteOllama = async (name: string) => {
    setOllamaBusy(true);
    try {
      const res = await fetch(`/api/batch03/models/ollama/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
      const d = (await res.json()) as { message?: string; error?: string };
      setStatusMsg(d.message || d.error || tx('Modell törölve.'));
      await loadAll();
    } finally {
      setOllamaBusy(false);
    }
  };

  const handleScanOutages = async () => {
    const res = await fetch('/api/batch03/models/outages/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autoBypass: true }),
    });
    if (res.ok) {
      setStatusMsg(tx('Szolgáltatói kimaradás-vizsgálat és kikerülés frissítve.'));
      await loadAll();
      await onRefreshState();
    }
  };

  const handleToggleBypass = async (provider: ProviderId, bypassed: boolean) => {
    await fetch('/api/batch03/models/outages/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, bypassed }),
    });
    await loadAll();
    await onRefreshState();
  };

  return (
    <div className="space-y-6" data-testid="model-intelligence-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {tx('Modell-intelligencia, Költségkeret és Helyi Készlet')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Útválasztási profilok, A/B tesztelés, kulcs-előrejelzés, TTL gyorsítótár és helyi Ollama kezelés.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'routing_budget', label: tx('Profil és Költségkeret') },
              { id: 'ab_quality', label: tx('A/B Teszt és Folytatás') },
              { id: 'cache_health', label: tx('Gyorsítótár és Kulcsok') },
              { id: 'ollama_outage', label: tx('Ollama és Kimaradások') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                section === item.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {tx('Frissítés')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {section === 'routing_budget' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Útválasztási Előbeállítások')}
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {tx('Sorrend')}: {providerOrder.join(' -> ')}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'eco',
                    title: tx('Takarékos'),
                    desc: tx(
                      'Helyi Ollama és ingyenes/olcsó modellek előnyben, tömörített prompttal.'
                    ),
                  },
                  {
                    id: 'balanced',
                    title: tx('Kiegyensúlyozott'),
                    desc: tx('Feladattípus-alapú intelligens ár és minőség egyensúly.'),
                  },
                  {
                    id: 'max_quality',
                    title: tx('Maximum minőség'),
                    desc: tx('Csúcsteljesítményű felhős modellek és mélyebb következtetés.'),
                  },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`routing-preset-${preset.id}`}
                  onClick={() => void handlePresetSwitch(preset.id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    routingPreset === preset.id
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-sm font-semibold">{preset.title}</div>
                  <div
                    className={`text-xs mt-1 ${routingPreset === preset.id ? 'text-slate-200 dark:text-slate-700' : 'text-slate-500 dark:text-slate-400'}`}
                  >
                    {preset.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Hívás előtti Token- és Költségkeret-becslő')}
            </h3>
            <form onSubmit={handleEstimateBudget} className="space-y-3">
              <textarea
                rows={3}
                value={budgetPrompt}
                onChange={(e) => setBudgetPrompt(e.target.value)}
                placeholder={tx(
                  'Illeszd be a tervezett promptot a token- és USD költségbecsléshez...'
                )}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={budgetProvider}
                  onChange={(e) => setBudgetProvider(e.target.value as ProviderId)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
                >
                  <option value="gemini">gemini</option>
                  <option value="openrouter">openrouter</option>
                  <option value="openai">openai</option>
                  <option value="anthropic">anthropic</option>
                  <option value="ollama">ollama</option>
                </select>
                <input
                  type="text"
                  value={budgetModel}
                  onChange={(e) => setBudgetModel(e.target.value)}
                  placeholder="gemini-2.5-flash"
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 min-w-[180px]"
                />
                <input
                  type="number"
                  min={64}
                  max={32768}
                  value={budgetOutTok}
                  onChange={(e) => setBudgetOutTok(Number(e.target.value) || 256)}
                  aria-label={tx('Várt kimeneti token')}
                  className="w-28 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 tabular-nums"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Költség Becslése')}
                </button>
              </div>
            </form>
            {budgetResult && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs font-mono tabular-nums">
                <div>
                  {tx('Bemenet')}: {budgetResult.promptTokens} tok · {tx('Kimenet')}:{' '}
                  {budgetResult.expectedOutputTokens} tok · {tx('Összesen')}:{' '}
                  {budgetResult.totalEstimatedTokens} tok
                </div>
                <div>
                  {tx('Becsült ár')}: ${budgetResult.estimatedCostUsd.toFixed(6)} ·{' '}
                  {tx('Híváskorlát')}: ${budgetResult.budgetGuardUsd.toFixed(2)} ·{' '}
                  {budgetResult.withinBudget ? tx('Kereten belül') : tx('Kerettúllépés!')}
                </div>
                {budgetResult.warning && (
                  <div className="text-amber-700 dark:text-amber-300 font-sans font-medium flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {budgetResult.warning}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Modell-profil Kártyák')} ({profileCards.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {profileCards.slice(0, 12).map((card) => (
                <div
                  key={`${card.provider}-${card.id}`}
                  className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {card.name}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {card.provider}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {(card.contextWindow / 1000).toFixed(0)}k ctx · ${card.inputCostPer1M}/$
                    {card.outputCostPer1M} /1M
                    {card.avgLatencyMs ? ` · ${card.avgLatencyMs} ms` : ''}
                    {card.qualityScoreAvg ? ` · ${card.qualityScoreAvg}/100` : ''}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {card.strengths.join(' · ')}
                  </div>
                  {card.outageActive && (
                    <div className="text-[11px] font-medium text-red-700 dark:text-red-400">
                      {tx('Aktív kimaradás / kikerülve')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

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
                onChange={(e) => setAbPrompt(e.target.value)}
                placeholder={tx('Add meg az azonos promptot mindkét modell teszteléséhez...')}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500 shrink-0">A:</span>
                  <select
                    value={abProviderA}
                    onChange={(e) => setAbProviderA(e.target.value as ProviderId)}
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
                    onChange={(e) => setAbModelA(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500 shrink-0">B:</span>
                  <select
                    value={abProviderB}
                    onChange={(e) => setAbProviderB(e.target.value as ProviderId)}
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
                    onChange={(e) => setAbModelB(e.target.value)}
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
                {abRuns.slice(0, 3).map((r) => (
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
                    onChange={(e) => setRateProvider(e.target.value as ProviderId)}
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
                    onChange={(e) => setRateModel(e.target.value)}
                    placeholder={discoveredModels[0]?.id || 'gemini-2.5-flash'}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={rateTask}
                    onChange={(e) => setRateTask(e.target.value as TaskType)}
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
                    onChange={(e) => setRateScore(Number(e.target.value) || 80)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  value={rateNote}
                  onChange={(e) => setRateNote(e.target.value)}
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
                  qualitySummary.slice(0, 8).map((q) => (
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
                  onChange={(e) => setContOrigPrompt(e.target.value)}
                  placeholder={tx('Eredeti feladat / prompt')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  value={contPartial}
                  onChange={(e) => setContPartial(e.target.value)}
                  placeholder={tx('Eddigi félbeszakadt szöveg...')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={contFailedProv}
                    onChange={(e) => setContFailedProv(e.target.value as ProviderId)}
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
                    onChange={(e) => setContFailedModel(e.target.value)}
                    className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <select
                    value={contNextProv}
                    onChange={(e) => setContNextProv(e.target.value as ProviderId)}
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

      {section === 'cache_health' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Prompt-gyorsítótár (TTL) és Megtakarítás')}
                </h3>
              </div>
              {cacheOverview && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {cacheOverview.entriesCount}/{cacheOverview.maxEntries} {tx('elem')} ·{' '}
                  {cacheOverview.hitRatePct}% {tx('találat')} · ${cacheOverview.savedUsd.toFixed(4)}{' '}
                  {tx('megtakarítás')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-slate-600 dark:text-slate-300">
                {tx('TTL (másodperc)')}:
              </label>
              <input
                type="number"
                min={10}
                max={86400}
                value={ttlInput}
                onChange={(e) => setTtlInput(Number(e.target.value) || 600)}
                className="w-28 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
              />
              <button
                type="button"
                onClick={() => void handleSaveCache(false)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('TTL Mentése')}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveCache(true)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Gyorsítótár Ürítése')}
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Kulcs-egészség és Kvóta-kimerülés Előrejelzés')}
              </h3>
            </div>
            {forecasts.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx('Nincs rögzített felhős API kulcs — helyi Ollama módban nincs kvótakimerülés.')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">{tx('Kulcs')}</th>
                      <th className="py-2 pr-3">{tx('Állapot')}</th>
                      <th className="py-2 pr-3">{tx('Napi használat')}</th>
                      <th className="py-2 pr-3">{tx('Becsült kimerülés')}</th>
                      <th className="py-2">{tx('Javaslat')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {forecasts.map((f) => (
                      <tr key={f.keyId}>
                        <td className="py-2 pr-3 font-sans font-medium">
                          {f.provider} / {f.label}
                        </td>
                        <td className="py-2 pr-3">{f.status}</td>
                        <td className="py-2 pr-3">
                          {f.dailyRequests}/{f.dailyLimit}
                        </td>
                        <td className="py-2 pr-3">
                          {f.estimatedHoursToDailyExhaustion !== null
                            ? `${f.estimatedHoursToDailyExhaustion} óra`
                            : '-'}
                        </td>
                        <td className="py-2 font-sans text-slate-600 dark:text-slate-300">
                          {f.recommendation}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'ollama_outage' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Helyi Ollama Modellkezelő és Kvantálási Tanácsadó')}
                </h3>
              </div>
              {ollamaInv && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {ollamaInv.ollamaUrl} · {ollamaInv.totalDiskGb} GB · {ollamaInv.ramTotalMb} MB RAM
                </span>
              )}
            </div>
            {ollamaInv && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-200">
                {ollamaInv.quantizationRecommendation}
              </div>
            )}
            <form onSubmit={handlePullOllama} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={pullModelName}
                onChange={(e) => setPullModelName(e.target.value)}
                placeholder="qwen2.5:1.5b"
                className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={ollamaBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {ollamaBusy ? tx('Letöltés...') : tx('Modell Letöltése (Pull)')}
              </button>
            </form>
            <div className="space-y-1.5">
              {!ollamaInv || !ollamaInv.reachable ? (
                <p className="text-xs text-slate-500">
                  {ollamaInv?.error || tx('Helyi Ollama kiszolgáló jelenleg nem elérhető.')}
                </p>
              ) : ollamaInv.models.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Nincs telepített helyi Ollama modell.')}
                </p>
              ) : (
                ollamaInv.models.map((m) => (
                  <div
                    key={m.name}
                    className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
                  >
                    <div className="font-mono tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {m.name}
                      </span>
                      <span className="text-slate-500 ml-2">
                        {m.sizeGb} GB · {m.quantization} · {m.parameterSize}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteOllama(m.name)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs text-red-700 border border-red-200 rounded hover:bg-red-50 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3 w-3" />
                      {tx('Törlés')}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Szolgáltatói Kimaradás-figyelő és Kikerülés')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleScanOutages()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Activity className="h-3.5 w-3.5" />
                {tx('Kimaradások Ellenőrzése')}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['gemini', 'openrouter', 'openai', 'anthropic', 'ollama'] as ProviderId[]).map(
                (prov) => {
                  const active = outages.find(
                    (o) => o.provider === prov && o.status !== 'recovered' && o.bypassed
                  );
                  return (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => void handleToggleBypass(prov, !active)}
                      className={`px-3 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-red-600 text-white border-red-700'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {prov}: {active ? tx('Kikerülve (Visszaállítás)') : tx('Aktív (Kikerülés)')}
                    </button>
                  );
                }
              )}
            </div>
            {outages.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                {outages.slice(0, 6).map((o) => (
                  <div key={o.id} className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    [{o.status}] {o.provider} · {o.reason}{' '}
                    {o.bypassed ? `-> ${o.bypassTargetProvider || 'tartalék'}` : ''}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
