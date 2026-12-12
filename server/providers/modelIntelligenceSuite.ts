import crypto from 'node:crypto';
import os from 'node:os';
import type {
  ExecutionPreset,
  KeyHealthForecast,
  LocalOllamaInventoryReport,
  LocalOllamaModelInfo,
  ModelAbComparisonRun,
  ModelInfo,
  ModelProfileCard,
  ModelQualityRating,
  NovaSwarmState,
  PromptCacheOverview,
  PromptContinuationRecord,
  ProviderId,
  ProviderOutageEvent,
  RoutingPresetMode,
  TaskType,
  TokenBudgetEstimate,
} from '../../shared/types';
import { appendAuditLog, getState, updateState } from '../state/store';
import {
  classifyModelPricing,
  clearResponseCache,
  deleteOllamaModelViaRouter,
  estimateTokens,
  getResponseCacheSnapshot,
  invokeWithFailover,
  listOllamaModelsViaRouter,
  pullOllamaModelViaRouter,
} from './router';
import { classifyTaskType } from './smartRouting';

export type InvokeFn = typeof invokeWithFailover;
export type FetchFn = typeof fetch;

function scoreResponseQualityHeuristic(
  prompt: string,
  response: string,
  latencyMs: number
): number {
  const clean = (response || '').trim();
  if (!clean) return 10;
  let score = 55;
  if (clean.length >= 80) score += 12;
  if (clean.length >= 240) score += 8;
  if (/\n/.test(clean) || /[-*•]|\d\./.test(clean)) score += 8;
  const promptWords = (prompt || '')
    .toLowerCase()
    .split(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ]+/)
    .filter((w) => w.length >= 4);
  if (promptWords.length > 0) {
    const lowerResp = clean.toLowerCase();
    const matched = promptWords.filter((w) => lowerResp.includes(w)).length;
    score += Math.min(12, Math.round((matched / promptWords.length) * 12));
  }
  if (latencyMs > 0 && latencyMs < 2500) score += 5;
  return Math.max(10, Math.min(99, score));
}

function estimateCallCostUsd(
  provider: ProviderId,
  modelId: string,
  prompt: string,
  reply: string
): number {
  const pricing = classifyModelPricing(modelId, provider);
  const inTok = estimateTokens(prompt);
  const outTok = estimateTokens(reply);
  return Number(
    ((inTok * pricing.inputCostPer1M + outTok * pricing.outputCostPer1M) / 1_000_000).toFixed(6)
  );
}

/** F021: Model A/B Comparator */
export async function runModelAbComparison(params: {
  prompt: string;
  modelA: { provider: ProviderId; modelId: string };
  modelB: { provider: ProviderId; modelId: string };
  taskType?: TaskType;
  invokeFn?: InvokeFn;
}): Promise<ModelAbComparisonRun> {
  const prompt = (params.prompt || '').trim();
  if (!prompt) throw new Error('Az A/B összehasonlításhoz prompt megadása kötelező.');

  const taskType = params.taskType || classifyTaskType({ prompt });
  const caller = params.invokeFn || invokeWithFailover;

  const invokeSide = async (target: { provider: ProviderId; modelId: string }) => {
    const started = Date.now();
    try {
      const res = await caller({
        prompt,
        preferredProvider: target.provider,
        preferredModel: target.modelId,
        preset: 'fast',
        taskType,
      });
      const latencyMs = Math.max(1, Date.now() - started);
      const score = scoreResponseQualityHeuristic(prompt, res.text, latencyMs);
      const estimatedCostUsd = estimateCallCostUsd(res.provider, res.model, prompt, res.text);
      return {
        provider: res.provider,
        modelId: res.model,
        response: res.text,
        latencyMs,
        score,
        estimatedCostUsd,
        usedFallback: false,
      };
    } catch {
      const latencyMs = Math.max(1, Date.now() - started);
      const fallbackText = `[Offline előnézet — nincs aktív kulcs a(z) ${target.provider}/${target.modelId} modellhez] Bemeneti prompt hossza: ${prompt.length} karakter (${estimateTokens(prompt)} token).`;
      return {
        provider: target.provider,
        modelId: target.modelId,
        response: fallbackText,
        latencyMs,
        score: 42,
        estimatedCostUsd: 0,
        usedFallback: true,
      };
    }
  };

  const [sideA, sideB] = await Promise.all([invokeSide(params.modelA), invokeSide(params.modelB)]);
  let winner: ModelAbComparisonRun['winner'] = 'tie';
  if (sideA.score > sideB.score + 2) winner = 'A';
  else if (sideB.score > sideA.score + 2) winner = 'B';
  else if (sideA.latencyMs < sideB.latencyMs && sideA.score >= sideB.score) winner = 'A';
  else if (sideB.latencyMs < sideA.latencyMs && sideB.score >= sideA.score) winner = 'B';

  const rationale =
    winner === 'tie'
      ? `Mindkét modell kiegyenlített eredményt adott (${sideA.score} vs ${sideB.score} pont).`
      : winner === 'A'
        ? `Az A modell (${sideA.modelId}) jobb összpontszámot/válaszidőt ért el (${sideA.score} pont, ${sideA.latencyMs} ms vs ${sideB.score} pont, ${sideB.latencyMs} ms).`
        : `A B modell (${sideB.modelId}) jobb összpontszámot/válaszidőt ért el (${sideB.score} pont, ${sideB.latencyMs} ms vs ${sideA.score} pont, ${sideA.latencyMs} ms).`;

  const run: ModelAbComparisonRun = {
    id: `ab-${crypto.randomUUID().slice(0, 8)}`,
    prompt: prompt.slice(0, 1200),
    taskType,
    modelA: sideA,
    modelB: sideB,
    winner,
    rationale,
    createdAt: new Date().toISOString(),
  };

  const nowIso = new Date().toISOString();
  const ratingA: ModelQualityRating = {
    id: `mqr-${crypto.randomUUID().slice(0, 8)}`,
    provider: sideA.provider,
    modelId: sideA.modelId,
    taskType,
    score: sideA.score,
    source: 'auto',
    note: `A/B futtatás (${run.id})`,
    createdAt: nowIso,
  };
  const ratingB: ModelQualityRating = {
    id: `mqr-${crypto.randomUUID().slice(0, 8)}`,
    provider: sideB.provider,
    modelId: sideB.modelId,
    taskType,
    score: sideB.score,
    source: 'auto',
    note: `A/B futtatás (${run.id})`,
    createdAt: nowIso,
  };

  updateState((s) => {
    s.modelAbComparisons = [run, ...(s.modelAbComparisons || [])].slice(0, 40);
    s.modelQualityRatings = [ratingA, ratingB, ...(s.modelQualityRatings || [])].slice(0, 120);
  });

  return run;
}

/** F022: API Key Health & Exhaustion Forecast */
export function getKeyHealthForecasts(stateOverride?: NovaSwarmState): KeyHealthForecast[] {
  const s = stateOverride ?? getState();
  const matrix = s.keyModelMatrix || [];
  const logs = s.routedCallLogs || [];
  const now = Date.now();
  const recentWindowMs = 60 * 60 * 1000;
  const forecasts: KeyHealthForecast[] = [];

  for (const [provider, entries] of Object.entries(s.settings.providerKeys) as Array<
    [ProviderId, NovaSwarmState['settings']['providerKeys'][ProviderId]]
  >) {
    const quota = s.quotas[provider];
    const dailyLimit = Math.max(1, quota?.limitRequests || (provider === 'ollama' ? 10000 : 1000));

    for (const key of entries || []) {
      const keyMatrix = matrix.filter((m) => m.keyId === key.id);
      const rpmLimit = Math.max(
        1,
        key.rpmLimit || keyMatrix[0]?.rpmLimit || (provider === 'ollama' ? 120 : 15)
      );
      const keyLogs = logs.filter(
        (l) => l.keyId === key.id || (l.provider === provider && !l.keyId)
      );
      const recentCalls = keyLogs.filter(
        (l) => now - Date.parse(l.timestamp) <= recentWindowMs
      ).length;
      const quotaUsed =
        quota?.limitRequests !== null && quota?.remainingRequests !== null
          ? Math.max(0, quota.limitRequests - quota.remainingRequests)
          : 0;
      const rpmCurrent = key.requestsLastMinute ?? Math.round(recentCalls / 60);
      const callsPerMinute = recentCalls > 0 ? recentCalls / 60 : rpmCurrent;
      const dailyRequests = keyLogs.length > 0 ? keyLogs.length : quotaUsed;
      const callsPerHour = Math.max(
        recentCalls,
        Math.round(dailyRequests / Math.max(1, new Date().getHours() || 1))
      );

      const blockedCount = keyMatrix.filter(
        (m) => m.status === 'disabled_invalid' || m.status === 'daily_exhausted'
      ).length;
      const hasInvalid =
        !key.enabled ||
        key.failureCount >= 3 ||
        (keyMatrix.length > 0 && blockedCount === keyMatrix.length);

      let estimatedMinutesToRpmExhaustion: number | null = null;
      if (callsPerMinute > 0.05 && rpmLimit > rpmCurrent) {
        estimatedMinutesToRpmExhaustion = Math.max(
          1,
          Math.round((rpmLimit - rpmCurrent) / callsPerMinute)
        );
      } else if (rpmCurrent >= rpmLimit) {
        estimatedMinutesToRpmExhaustion = 0;
      }

      let estimatedHoursToDailyExhaustion: number | null = null;
      if (callsPerHour > 0 && dailyLimit > dailyRequests) {
        estimatedHoursToDailyExhaustion = Number(
          ((dailyLimit - dailyRequests) / callsPerHour).toFixed(1)
        );
      } else if (dailyRequests >= dailyLimit) {
        estimatedHoursToDailyExhaustion = 0;
      }

      let status: KeyHealthForecast['status'] = 'healthy';
      let recommendation = 'A kulcs terhelése és kvótája rendben van.';

      if (hasInvalid) {
        status = 'blocked';
        recommendation =
          'Kulcs letiltva vagy érvénytelen — ellenőrizd a szolgáltatói fiókot vagy adj hozzá tartalék kulcsot.';
      } else if (
        (estimatedHoursToDailyExhaustion !== null && estimatedHoursToDailyExhaustion <= 1.5) ||
        (estimatedMinutesToRpmExhaustion !== null && estimatedMinutesToRpmExhaustion <= 5)
      ) {
        status = 'critical';
        recommendation =
          'Közeli kvótakimerülés várható! Javasolt másodlagos kulcs vagy Takarékos mód aktiválása.';
      } else if (
        key.failureCount > 0 ||
        dailyRequests >= dailyLimit * 0.7 ||
        (estimatedHoursToDailyExhaustion !== null && estimatedHoursToDailyExhaustion <= 4)
      ) {
        status = 'warning';
        recommendation =
          'Emelkedő kihasználtság vagy átmeneti hiba — tartsd aktívan a fallback sorrendet.';
      }

      forecasts.push({
        keyId: key.id,
        label: key.label,
        provider,
        enabled: key.enabled,
        rpmCurrent,
        rpmLimit,
        dailyRequests,
        dailyLimit,
        failureCount: key.failureCount,
        estimatedMinutesToRpmExhaustion,
        estimatedHoursToDailyExhaustion,
        status,
        recommendation,
      });
    }
  }

  return forecasts;
}

/** F023: Prompt Cache (TTL) Overview & Management */
export function getPromptCacheOverview(stateOverride?: NovaSwarmState): PromptCacheOverview {
  const s = stateOverride ?? getState();
  const snap = getResponseCacheSnapshot();
  const hits = s.gatewayAnalytics.cacheHits || 0;
  const misses = s.gatewayAnalytics.cacheMisses || 0;
  const total = hits + misses;
  return {
    enabled: Boolean(s.settings.responseCacheEnabled),
    ttlSec: Math.max(10, Number(s.settings.responseCacheTtlSec || 600)),
    entriesCount: snap.entriesCount,
    maxEntries: snap.maxEntries,
    hits,
    misses,
    hitRatePct: total > 0 ? Math.round((hits / total) * 100) : 0,
    savedUsd: Number((s.gatewayAnalytics.savedUsd || 0).toFixed(4)),
    entriesPreview: snap.entries,
  };
}

export function updatePromptCacheSettings(params: {
  enabled?: boolean;
  ttlSec?: number;
  clear?: boolean;
}): { overview: PromptCacheOverview; clearedCount: number } {
  let clearedCount = 0;
  if (params.clear) {
    clearedCount = clearResponseCache();
  }
  updateState((s) => {
    if (typeof params.enabled === 'boolean') {
      s.settings.responseCacheEnabled = params.enabled;
    }
    if (typeof params.ttlSec === 'number' && Number.isFinite(params.ttlSec)) {
      s.settings.responseCacheTtlSec = Math.max(10, Math.min(86400, Math.round(params.ttlSec)));
    }
  });
  return { overview: getPromptCacheOverview(), clearedCount };
}

/** F024: Per-Model & Per-Task Quality Ratings */
export function recordModelQualityRating(input: {
  provider: ProviderId;
  modelId: string;
  taskType: TaskType;
  score: number;
  note?: string;
}): ModelQualityRating {
  if (!input.modelId?.trim()) throw new Error('Modell azonosító kötelező az értékeléshez.');
  const rating: ModelQualityRating = {
    id: `mqr-${crypto.randomUUID().slice(0, 8)}`,
    provider: input.provider,
    modelId: input.modelId.trim(),
    taskType: input.taskType,
    score: Math.max(1, Math.min(100, Math.round(Number(input.score || 75)))),
    source: 'manual',
    note: input.note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.modelQualityRatings = [rating, ...(s.modelQualityRatings || [])].slice(0, 120);
  });
  return rating;
}

export function getModelQualitySummary(stateOverride?: NovaSwarmState): Array<{
  provider: ProviderId;
  modelId: string;
  taskType: TaskType;
  avgScore: number;
  count: number;
}> {
  const ratings = (stateOverride ?? getState()).modelQualityRatings || [];
  const groups = new Map<
    string,
    { provider: ProviderId; modelId: string; taskType: TaskType; sum: number; count: number }
  >();
  for (const r of ratings) {
    const key = `${r.provider}|${r.modelId}|${r.taskType}`;
    const existing = groups.get(key) || {
      provider: r.provider,
      modelId: r.modelId,
      taskType: r.taskType,
      sum: 0,
      count: 0,
    };
    existing.sum += r.score;
    existing.count += 1;
    groups.set(key, existing);
  }
  return Array.from(groups.values())
    .map((g) => ({
      provider: g.provider,
      modelId: g.modelId,
      taskType: g.taskType,
      avgScore: Math.round(g.sum / g.count),
      count: g.count,
    }))
    .sort((a, b) => b.avgScore - a.avgScore);
}

/** F025: Resume Interrupted Response with Another Model */
export async function continueInterruptedResponse(params: {
  originalPrompt: string;
  partialResponse: string;
  failedProvider: ProviderId;
  failedModelId: string;
  continuationProvider?: ProviderId;
  continuationModelId?: string;
  invokeFn?: InvokeFn;
}): Promise<PromptContinuationRecord> {
  const originalPrompt = (params.originalPrompt || '').trim();
  const partialResponse = (params.partialResponse || '').trim();
  if (!originalPrompt || !partialResponse) {
    throw new Error('Az eredeti prompt és a félbeszakadt részleges válasz megadása kötelező.');
  }
  const s = getState();
  const candidateProvider =
    params.continuationProvider ||
    (s.settings.providerOrder || ['gemini', 'openrouter', 'openai', 'anthropic', 'ollama']).find(
      (p) => p !== params.failedProvider
    ) ||
    'ollama';
  const candidateModel =
    params.continuationModelId ||
    s.discoveredModels.find(
      (m) => m.provider === candidateProvider && m.id !== params.failedModelId
    )?.id ||
    (candidateProvider === 'ollama' ? s.settings.ollamaModel : 'gemini-2.5-flash');

  const handoffPrompt = [
    'Az előző modell válasza félbeszakadt. Folytasd pontosan ott, ahol az előző szöveg abbamaradt, ismétlés nélkül!',
    `Eredeti feladat: ${originalPrompt}`,
    `Eddig elkészült rész:\n---\n${partialResponse.slice(-1800)}\n---`,
    'Csak a hiányzó folytatást írd!',
  ].join('\n\n');

  const caller = params.invokeFn || invokeWithFailover;
  const started = Date.now();
  let contText = '';
  let actualProvider: ProviderId = candidateProvider;
  let actualModel = candidateModel;

  try {
    const res = await caller({
      prompt: handoffPrompt,
      preferredProvider: candidateProvider,
      preferredModel: candidateModel,
      preset: 'precise',
    });
    contText = (res.text || '').trim();
    actualProvider = res.provider;
    actualModel = res.model;
  } catch {
    contText = `[Helyi folytatási váz — nincs aktív API kulcs a(z) ${candidateProvider}/${candidateModel} irányhoz]: A félbeszakadt gondolat lezárása és következő ellenőrzési lépések előkészítve.`;
  }

  const sep = partialResponse.endsWith('\n') || partialResponse.endsWith(' ') ? '' : ' ';
  const combinedResponse = `${partialResponse}${sep}${contText}`;
  const latencyMs = Math.max(1, Date.now() - started);

  const record: PromptContinuationRecord = {
    id: `cont-${crypto.randomUUID().slice(0, 8)}`,
    originalPrompt: originalPrompt.slice(0, 800),
    partialResponse: partialResponse.slice(0, 1500),
    failedProvider: params.failedProvider,
    failedModelId: params.failedModelId,
    continuationProvider: actualProvider,
    continuationModelId: actualModel,
    combinedResponse,
    latencyMs,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.promptContinuations = [record, ...(st.promptContinuations || [])].slice(0, 30);
  });
  return record;
}

/** F026: Pre-Call Token & Budget Guard Estimator */
export function estimateTokensAndBudget(params: {
  prompt: string;
  expectedOutputTokens?: number;
  provider?: ProviderId;
  modelId?: string;
}): TokenBudgetEstimate {
  const s = getState();
  const provider = params.provider || s.settings.primaryProvider || 'gemini';
  const modelId =
    params.modelId ||
    s.discoveredModels.find((m) => m.provider === provider)?.id ||
    (provider === 'ollama' ? s.settings.ollamaModel : 'gemini-2.5-flash');

  const pricing = classifyModelPricing(modelId, provider);
  const promptTokens = estimateTokens(params.prompt || '');
  const expectedOutputTokens = Math.max(
    64,
    Math.min(
      32768,
      Math.round(params.expectedOutputTokens || Math.max(256, Math.round(promptTokens * 0.6)))
    )
  );
  const totalEstimatedTokens = promptTokens + expectedOutputTokens;
  const estimatedCostUsd = Number(
    (
      (promptTokens * pricing.inputCostPer1M + expectedOutputTokens * pricing.outputCostPer1M) /
      1_000_000
    ).toFixed(6)
  );
  const dailySpendUsd = s.settings.dailySpendUsd || 0;
  const dailyCostLimitUsd = s.settings.dailyCostLimitUsd || 1;
  const budgetGuardUsd = Math.max(0.01, Number(s.settings.promptBudgetGuardUsd ?? 0.25));

  let warning: string | null = null;
  let withinBudget = true;

  if (estimatedCostUsd > budgetGuardUsd) {
    withinBudget = false;
    warning = `A hívás becsült költsége ($${estimatedCostUsd.toFixed(4)}) meghaladja az egyedi hívás-költségkeretet ($${budgetGuardUsd.toFixed(2)}).`;
  } else if (
    s.settings.dailyCostLimitEnabled &&
    dailySpendUsd + estimatedCostUsd > dailyCostLimitUsd
  ) {
    withinBudget = false;
    warning = `A hívás túllépné a napi költségkeretet ($${(dailySpendUsd + estimatedCostUsd).toFixed(4)} > $${dailyCostLimitUsd.toFixed(2)}).`;
  } else if (promptTokens > pricing.contextWindow) {
    warning = `Figyelem: a becsült bemenet (${promptTokens} token) nagyobb a modell ${pricing.contextWindow} tokenes ablakánál (kontextus-diéta aktiválódik).`;
  }

  return {
    promptTokens,
    expectedOutputTokens,
    totalEstimatedTokens,
    modelId,
    provider,
    estimatedCostUsd,
    dailySpendUsd,
    dailyCostLimitUsd,
    budgetGuardUsd,
    withinBudget,
    warning,
  };
}

/** F027: Rich Model Profile Cards */
export function getModelProfileCards(stateOverride?: NovaSwarmState): ModelProfileCard[] {
  const s = stateOverride ?? getState();
  const baseModels: ModelInfo[] =
    s.discoveredModels.length > 0
      ? s.discoveredModels
      : [
          {
            id: 'gemini-2.5-flash',
            name: 'Gemini 2.5 Flash',
            provider: 'gemini',
            contextWindow: 1000000,
            inputCostPer1M: 0.1,
            outputCostPer1M: 0.4,
            isFree: false,
            tier: 'budget',
            source: 'catalog',
          },
          {
            id: 'gemini-2.5-pro',
            name: 'Gemini 2.5 Pro',
            provider: 'gemini',
            contextWindow: 1000000,
            inputCostPer1M: 1.25,
            outputCostPer1M: 5.0,
            isFree: false,
            tier: 'standard',
            source: 'catalog',
          },
          {
            id: s.settings.ollamaModel || 'qwen2.5:3b',
            name: `Ollama (${s.settings.ollamaModel || 'qwen2.5:3b'})`,
            provider: 'ollama',
            contextWindow: 32768,
            inputCostPer1M: 0,
            outputCostPer1M: 0,
            isFree: true,
            tier: 'local',
            source: 'catalog',
          },
        ];

  const logs = s.routedCallLogs || [];
  const ratings = s.modelQualityRatings || [];
  const activeOutages = new Set(
    (s.providerOutages || []).filter((o) => o.status !== 'recovered').map((o) => o.provider)
  );

  return baseModels.slice(0, 40).map((m) => {
    const modelLogs = logs.filter((l) => l.modelId === m.id);
    const avgLatencyMs =
      modelLogs.length > 0
        ? Math.round(modelLogs.reduce((acc, l) => acc + l.latencyMs, 0) / modelLogs.length)
        : s.gatewayAnalytics.providerHealth?.[m.provider]?.avgLatencyMs || null;
    const modelRatings = ratings.filter((r) => r.modelId === m.id);
    const qualityScoreAvg =
      modelRatings.length > 0
        ? Math.round(modelRatings.reduce((acc, r) => acc + r.score, 0) / modelRatings.length)
        : null;

    const strengths: string[] = [];
    if (m.provider === 'ollama' || m.tier === 'local') strengths.push('100% privát helyi futás');
    if (m.contextWindow >= 1000000) strengths.push('Extra hosszú kontextus (1M+)');
    if (m.isFree || m.tier === 'free') strengths.push('Díjmentes réteg');
    if (/pro|opus|sonnet|gpt-4o|gpt-5|coder/i.test(m.id))
      strengths.push('Komplex kódolás és tervezés');
    if (/flash|mini|haiku|3b|1\.5b/i.test(m.id)) strengths.push('Gyors válaszidő');
    if (strengths.length === 0) strengths.push('Általános szöveges és eszköz-feladatok');

    return {
      id: m.id,
      name: m.name,
      provider: m.provider,
      tier: m.tier,
      contextWindow: m.contextWindow,
      inputCostPer1M: m.inputCostPer1M,
      outputCostPer1M: m.outputCostPer1M,
      isFree: m.isFree,
      strengths,
      avgLatencyMs,
      qualityScoreAvg,
      outageActive: activeOutages.has(m.provider),
    };
  });
}

/** F028: Local Ollama Model Manager (Inventory, Pull, Delete, Quantization Advice) */
const VALID_OLLAMA_MODEL_NAME_REGEX = /^[a-zA-Z0-9._:/-]{2,80}$/;

function recommendQuantizationForRam(ramMb: number): string {
  if (ramMb <= 2500) {
    return 'Alacsony RAM (<2.5 GB): Q4_K_M vagy Q3_K_M kvantálású 1.5B–3B modell (pl. qwen2.5:1.5b-instruct-q4_K_M) ajánlott.';
  }
  if (ramMb <= 5000) {
    return 'Raspberry Pi 4 GB osztály: Q4_K_M kvantálású 3B–4B modell (pl. qwen2.5:3b, llama3.2:3b) optimális sebességhez.';
  }
  if (ramMb <= 9000) {
    return 'Raspberry Pi 8 GB / mini PC: Q4_K_M 7B–8B (pl. qwen2.5:7b) vagy gyors kódoláshoz Q5_K_M 3B javasolt.';
  }
  return 'Nagy RAM (16+ GB): Q5_K_M / Q8_0 kvantálású 7B–14B modellek magas pontossághoz.';
}

export async function getLocalOllamaInventory(
  fetchFn: FetchFn = fetch
): Promise<LocalOllamaInventoryReport> {
  const ramTotalMb = Math.round(os.totalmem() / (1024 * 1024));
  const recommendation = recommendQuantizationForRam(ramTotalMb);
  const raw = await listOllamaModelsViaRouter(fetchFn);

  if (!raw.ok) {
    return {
      ollamaUrl: raw.ollamaUrl,
      reachable: false,
      totalDiskBytes: 0,
      totalDiskGb: 0,
      models: [],
      quantizationRecommendation: recommendation,
      ramTotalMb,
      error: raw.error || `Ollama HTTP ${raw.status}`,
    };
  }

  const models: LocalOllamaModelInfo[] = raw.models.map((m) => {
    const bytes = Number(m.size || 0);
    return {
      name: m.name,
      sizeBytes: bytes,
      sizeGb: Number((bytes / 1024 ** 3).toFixed(2)),
      quantization: m.details?.quantization_level || 'Q4_K_M',
      parameterSize: m.details?.parameter_size || 'ismeretlen',
      modifiedAt: m.modified_at || new Date().toISOString(),
    };
  });
  const totalDiskBytes = models.reduce((acc, m) => acc + m.sizeBytes, 0);
  return {
    ollamaUrl: raw.ollamaUrl,
    reachable: true,
    totalDiskBytes,
    totalDiskGb: Number((totalDiskBytes / 1024 ** 3).toFixed(2)),
    models,
    quantizationRecommendation: recommendation,
    ramTotalMb,
  };
}

export async function pullLocalOllamaModel(
  modelName: string,
  fetchFn: FetchFn = fetch
): Promise<{ ok: boolean; modelName: string; message: string }> {
  const clean = (modelName || '').trim();
  if (!VALID_OLLAMA_MODEL_NAME_REGEX.test(clean)) {
    throw new Error('Érvénytelen Ollama modellnév.');
  }
  try {
    const resp = await pullOllamaModelViaRouter(clean, undefined, fetchFn);
    if (!resp.ok) {
      return { ok: false, modelName: clean, message: resp.error || 'Ollama pull sikertelen' };
    }
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'system',
      sourceAgentName: 'Helyi Ollama',
      message: `Helyi Ollama modell letöltve: ${clean}`,
      verifiedExecution: true,
    });
    return { ok: true, modelName: clean, message: `A(z) ${clean} helyi modell letöltése sikeres.` };
  } catch (err) {
    return {
      ok: false,
      modelName: clean,
      message: err instanceof Error ? err.message : 'Ollama pull hiba',
    };
  }
}

export async function deleteLocalOllamaModel(
  modelName: string,
  fetchFn: FetchFn = fetch
): Promise<{ ok: boolean; modelName: string; message: string }> {
  const clean = (modelName || '').trim();
  if (!VALID_OLLAMA_MODEL_NAME_REGEX.test(clean)) {
    throw new Error('Érvénytelen Ollama modellnév.');
  }
  try {
    const resp = await deleteOllamaModelViaRouter(clean, fetchFn);
    if (!resp.ok) {
      return {
        ok: false,
        modelName: clean,
        message: `Ollama törlés sikertelen: HTTP ${resp.status}`,
      };
    }
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'user',
      sourceAgentName: 'Operátor',
      message: `Helyi Ollama modell törölve: ${clean}`,
      verifiedExecution: true,
    });
    return {
      ok: true,
      modelName: clean,
      message: `A(z) ${clean} modell törölve a helyi tárhelyről.`,
    };
  } catch (err) {
    return {
      ok: false,
      modelName: clean,
      message: err instanceof Error ? err.message : 'Ollama törlés hiba',
    };
  }
}

/** F029: Routing Presets (Takarékos / Kiegyensúlyozott / Maximum minőség) */
export function applyRoutingPreset(mode: RoutingPresetMode): {
  routingPreset: RoutingPresetMode;
  providerOrder: ProviderId[];
  defaultPreset: ExecutionPreset;
  hybridLocalFirst: boolean;
  summary: string;
} {
  let providerOrder: ProviderId[] = ['gemini', 'openrouter', 'openai', 'anthropic', 'ollama'];
  let defaultPreset: ExecutionPreset = 'precise';
  let hybridLocalFirst = false;
  let compactLocalPrompt = false;
  let summary = '';

  if (mode === 'eco') {
    providerOrder = ['ollama', 'openrouter', 'gemini', 'openai', 'anthropic'];
    defaultPreset = 'fast';
    hybridLocalFirst = true;
    compactLocalPrompt = true;
    summary =
      'Takarékos mód aktív: helyi Ollama és költségmentes/gyors modellek élveznek elsőbbséget.';
  } else if (mode === 'balanced') {
    providerOrder = ['gemini', 'openrouter', 'ollama', 'openai', 'anthropic'];
    defaultPreset = 'precise';
    hybridLocalFirst = false;
    compactLocalPrompt = false;
    summary =
      'Kiegyensúlyozott mód aktív: automatikus feladattípus-alapú ár/minőség optimalizálás.';
  } else {
    providerOrder = ['anthropic', 'openai', 'gemini', 'openrouter', 'ollama'];
    defaultPreset = 'deep';
    hybridLocalFirst = false;
    compactLocalPrompt = false;
    summary = 'Maximum minőség mód aktív: csúcsmodellek és mélyebb következtetés előnyben.';
  }

  updateState((s) => {
    s.settings.routingPreset = mode;
    s.settings.providerOrder = providerOrder;
    s.settings.defaultPreset = defaultPreset;
    s.settings.hybridLocalFirst = hybridLocalFirst;
    s.settings.compactLocalPrompt = compactLocalPrompt;
    s.settings.autoTaskRouting = true;
    s.settings.responseCacheEnabled = true;
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'user',
    sourceAgentName: 'Operátor',
    message: `Útválasztási profil váltás (${mode}): ${summary}`,
    verifiedExecution: true,
  });

  return { routingPreset: mode, providerOrder, defaultPreset, hybridLocalFirst, summary };
}

/** F030: Provider Outage Monitor & Automatic Bypass */
export function scanAndBypassProviderOutages(autoBypass = true): {
  checkedAt: string;
  outages: ProviderOutageEvent[];
  providerOrder: ProviderId[];
} {
  const s = getState();
  const health =
    s.gatewayAnalytics.providerHealth ||
    ({} as NonNullable<NovaSwarmState['gatewayAnalytics']['providerHealth']>);
  const detected: ProviderOutageEvent[] = [];
  const unhealthyProviders = new Set<ProviderId>();

  for (const provider of [
    'gemini',
    'openrouter',
    'openai',
    'anthropic',
    'ollama',
  ] as ProviderId[]) {
    const h = health[provider];
    const recentErrors = h?.failedCalls || 0;
    const calls = h?.totalCalls || 0;
    const errRate = calls > 0 ? recentErrors / calls : 0;
    const isDown = (calls >= 3 && errRate >= 0.5) || h?.circuitState === 'open';

    if (isDown) {
      unhealthyProviders.add(provider);
      const existingActive = (s.providerOutages || []).find(
        (o) => o.provider === provider && o.status !== 'recovered'
      );
      if (!existingActive) {
        const nextHealthy = (s.settings.providerOrder || []).find(
          (p) => p !== provider && !unhealthyProviders.has(p)
        );
        detected.push({
          id: `out-${crypto.randomUUID().slice(0, 8)}`,
          provider,
          status: recentErrors >= 5 || h?.circuitState === 'open' ? 'outage' : 'degraded',
          reason:
            h?.circuitState === 'open'
              ? `Megszakító nyitva (${provider})`
              : `Magas hibaarány (${recentErrors}/${calls} hívás)`,
          bypassed: autoBypass,
          bypassTargetProvider: nextHealthy,
          detectedAt: new Date().toISOString(),
          recoveredAt: null,
        });
      }
    }
  }

  updateState((st) => {
    if (detected.length > 0) {
      st.providerOutages = [...detected, ...(st.providerOutages || [])].slice(0, 50);
    }
    if (autoBypass && unhealthyProviders.size > 0) {
      const current = st.settings.providerOrder || [
        'gemini',
        'openrouter',
        'openai',
        'anthropic',
        'ollama',
      ];
      const healthy = current.filter((p) => !unhealthyProviders.has(p));
      const unhealthy = current.filter((p) => unhealthyProviders.has(p));
      st.settings.providerOrder = [...healthy, ...unhealthy];
    }
  });

  return {
    checkedAt: new Date().toISOString(),
    outages: getState().providerOutages || [],
    providerOrder: getState().settings.providerOrder || [],
  };
}

export function toggleProviderOutageBypass(
  provider: ProviderId,
  bypassed: boolean,
  reason = 'Manuális szolgáltatói kikerülés'
): { outages: ProviderOutageEvent[]; providerOrder: ProviderId[] } {
  updateState((s) => {
    const currentOrder = s.settings.providerOrder || [
      'gemini',
      'openrouter',
      'openai',
      'anthropic',
      'ollama',
    ];
    if (bypassed) {
      const filtered = currentOrder.filter((p) => p !== provider);
      s.settings.providerOrder = [...filtered, provider];
      const existing = (s.providerOutages || []).find(
        (o) => o.provider === provider && o.status !== 'recovered'
      );
      if (existing) {
        existing.bypassed = true;
      } else {
        s.providerOutages = [
          {
            id: `out-${crypto.randomUUID().slice(0, 8)}`,
            provider,
            status: 'outage' as const,
            reason,
            bypassed: true,
            bypassTargetProvider: filtered[0],
            detectedAt: new Date().toISOString(),
            recoveredAt: null,
          },
          ...(s.providerOutages || []),
        ].slice(0, 50);
      }
    } else {
      const others = currentOrder.filter((p) => p !== provider);
      s.settings.providerOrder = [provider, ...others];
      for (const o of s.providerOutages || []) {
        if (o.provider === provider && o.status !== 'recovered') {
          o.status = 'recovered';
          o.bypassed = false;
          o.recoveredAt = new Date().toISOString();
        }
      }
    }
  });

  return {
    outages: getState().providerOutages || [],
    providerOrder: getState().settings.providerOrder || [],
  };
}
