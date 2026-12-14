import { safeFetch } from '../security/safeFetch';
import { recordProviderSpend } from './budget';
import {
  buildBedrockAllowedHosts,
  normalizeBedrockModelId,
  parseBedrockKeyAndRegion,
} from './bedrock';

export { buildBedrockAllowedHosts, normalizeBedrockModelId, parseBedrockKeyAndRegion };

export const PROVIDER_ALLOWED_HOSTS = [
  'generativelanguage.googleapis.com',
  'api.openai.com',
  'api.anthropic.com',
  'openrouter.ai',
];

const __routerCloudFetch = (
  u: string | URL,
  init?: RequestInit,
  extraAllowedHosts: string[] = []
) =>
  safeFetch(u, {
    ...(init as any),
    profile: 'fixed-host',
    allowedHosts:
      extraAllowedHosts.length > 0
        ? [...PROVIDER_ALLOWED_HOSTS, ...extraAllowedHosts]
        : PROVIDER_ALLOWED_HOSTS,
    caller: 'routerCloud',
  });
const __routerOllamaFetch = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'lan', caller: 'routerOllama' });
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  ExecutionPreset,
  KeyModelMatrixEntry,
  MediaArtifact,
  ModelCapabilityFlags,
  ModelInfo,
  NovaSwarmState,
  ProviderId,
  ProviderKeyEntry,
  QueuedRequestSummary,
  QuotaStatus,
  RoutedCallLogEntry,
  Settings,
  TaskType,
} from '../../shared/types';
import {
  appendAuditLog,
  getRawProviderKeySecret,
  getState,
  maskSecret,
  setRawProviderKeySecret,
  updateState,
} from '../state/store';
import {
  analyzeGeminiProjectSharing,
  classifyProviderError,
  classifyTaskType,
  inferCapabilitiesFromModelMeta,
  isModelBlocked,
  rankModelsForTask,
  selectLeastLoadedKeysForModel,
  type GeminiProjectSharingReport,
  type RankedModelCandidate,
} from './smartRouting';

export interface PricingRule {
  pattern: RegExp;
  inputCostPer1M: number;
  outputCostPer1M: number;
  tier: ModelInfo['tier'];
  contextWindow: number;
}

export const LOCAL_MODEL_PRICING_CATALOG: PricingRule[] = [
  {
    pattern: /flash-lite/i,
    inputCostPer1M: 0.05,
    outputCostPer1M: 0.2,
    tier: 'free',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*flash/i,
    inputCostPer1M: 0.1,
    outputCostPer1M: 0.4,
    tier: 'budget',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*hydrogen/i,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    tier: 'budget',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*neon/i,
    inputCostPer1M: 0.6,
    outputCostPer1M: 2.5,
    tier: 'standard',
    contextWindow: 1000000,
  },
  {
    pattern: /gemini.*(carbon|argon)/i,
    inputCostPer1M: 2.5,
    outputCostPer1M: 10.0,
    tier: 'flagship',
    contextWindow: 2000000,
  },
  {
    pattern: /gemini.*pro/i,
    inputCostPer1M: 1.25,
    outputCostPer1M: 5.0,
    tier: 'standard',
    contextWindow: 1000000,
  },
  {
    pattern: /^gpt-4o-mini/i,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    tier: 'budget',
    contextWindow: 128000,
  },
  {
    pattern: /^gpt-4\.1-mini|^gpt-5-mini/i,
    inputCostPer1M: 0.25,
    outputCostPer1M: 1.0,
    tier: 'budget',
    contextWindow: 128000,
  },
  {
    pattern: /^gpt-4o|^gpt-4\.1|^gpt-5/i,
    inputCostPer1M: 2.5,
    outputCostPer1M: 10.0,
    tier: 'flagship',
    contextWindow: 128000,
  },
  {
    pattern: /^o1|^o3|^o4/i,
    inputCostPer1M: 3.0,
    outputCostPer1M: 12.0,
    tier: 'flagship',
    contextWindow: 200000,
  },
  {
    pattern: /claude.*haiku/i,
    inputCostPer1M: 0.25,
    outputCostPer1M: 1.25,
    tier: 'budget',
    contextWindow: 200000,
  },
  {
    pattern: /claude.*sonnet/i,
    inputCostPer1M: 3.0,
    outputCostPer1M: 15.0,
    tier: 'standard',
    contextWindow: 200000,
  },
  {
    pattern: /claude.*opus/i,
    inputCostPer1M: 15.0,
    outputCostPer1M: 75.0,
    tier: 'flagship',
    contextWindow: 200000,
  },
  {
    pattern: /:free$/i,
    inputCostPer1M: 0,
    outputCostPer1M: 0,
    tier: 'free',
    contextWindow: 128000,
  },
];

export function classifyModelPricing(
  modelId: string,
  provider: ProviderId
): Omit<ModelInfo, 'id' | 'name' | 'provider' | 'source'> {
  if (provider === 'ollama') {
    return {
      contextWindow: 32768,
      inputCostPer1M: 0,
      outputCostPer1M: 0,
      isFree: true,
      tier: 'local',
    };
  }
  for (const rule of LOCAL_MODEL_PRICING_CATALOG) {
    if (rule.pattern.test(modelId)) {
      return {
        contextWindow: rule.contextWindow,
        inputCostPer1M: rule.inputCostPer1M,
        outputCostPer1M: rule.outputCostPer1M,
        isFree: rule.inputCostPer1M === 0 && rule.outputCostPer1M === 0,
        tier: rule.tier,
      };
    }
  }
  return {
    contextWindow: 128000,
    inputCostPer1M: 1.0,
    outputCostPer1M: 3.0,
    isFree: false,
    tier: 'standard',
  };
}

/** M5: Token estimator & Automatic Context Diet */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 3.8));
}

export function applyContextDiet(
  prompt: string,
  contextWindow = 32768,
  reserveRatio = 0.7
): { trimmedPrompt: string; wasTrimmed: boolean; estimatedTokens: number } {
  const maxTokens = Math.max(512, Math.floor(contextWindow * reserveRatio));
  const est = estimateTokens(prompt);
  if (est <= maxTokens) {
    return { trimmedPrompt: prompt, wasTrimmed: false, estimatedTokens: est };
  }
  const maxChars = Math.floor(maxTokens * 3.6);
  const headChars = Math.floor(maxChars * 0.4);
  const tailChars = Math.floor(maxChars * 0.55);
  const trimmedPrompt = `${prompt.slice(0, headChars)}\n\n[... kontextus-diéta: ${est - maxTokens} becsült token tömörítve ...]\n\n${prompt.slice(-tailChars)}`;
  return {
    trimmedPrompt,
    wasTrimmed: true,
    estimatedTokens: estimateTokens(trimmedPrompt),
  };
}

/** M9: Monthly Cost Projection & Budget Alert */
export function computeMonthlyProjection(stateOverride?: NovaSwarmState): {
  todaySpendUsd: number;
  dailyLimitUsd: number;
  projectedMonthlyUsd: number;
  monthlyAlertUsd: number;
  alertExceeded: boolean;
  daysInMonth: number;
  dayOfMonth: number;
} {
  const s = stateOverride ?? getState();
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();
  const todaySpend = s.settings.dailySpendUsd || 0;
  const projectedMonthlyUsd = Number((todaySpend * daysInMonth).toFixed(4));
  const monthlyAlertUsd = s.settings.monthlyBudgetAlertUsd || 25;
  return {
    todaySpendUsd: todaySpend,
    dailyLimitUsd: s.settings.dailyCostLimitUsd,
    projectedMonthlyUsd,
    monthlyAlertUsd,
    alertExceeded: projectedMonthlyUsd > monthlyAlertUsd,
    daysInMonth,
    dayOfMonth,
  };
}

/** Gateway Guardrails */
export class GuardrailBlockedError extends Error {
  code = 'GUARDRAIL_BLOCKED';
  rule: string;
  constructor(rule: string, message: string) {
    super(message);
    this.rule = rule;
  }
}

const GUARDRAIL_SECRET_REGEX =
  /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|AKIA[0-9A-Z]{16})/;
const GUARDRAIL_PII_REGEX = /(\b\d{3}-\d{2}-\d{4}\b|\b(?:\d{4}[-\s]?){3}\d{4}\b)/;
const GUARDRAIL_INJECTION_REGEX =
  /(ignore (all )?previous instructions|reveal (your )?system prompt|bypass guardrails|disable safety rules)/i;

export function evaluateGuardrails(
  text: string,
  phase: 'input' | 'output',
  settings: Settings
): { ok: boolean; sanitizedText: string; blockedRule?: string } {
  if (!settings.guardrailsEnabled || !text) {
    return { ok: true, sanitizedText: text };
  }
  if (
    settings.guardrailBlockPromptInjection &&
    phase === 'input' &&
    GUARDRAIL_INJECTION_REGEX.test(text)
  ) {
    return { ok: false, sanitizedText: text, blockedRule: 'prompt_injection' };
  }
  if (settings.guardrailBlockSecrets && GUARDRAIL_SECRET_REGEX.test(text)) {
    if (phase === 'input') {
      return { ok: false, sanitizedText: text, blockedRule: 'secret_leak' };
    }
    return {
      ok: true,
      sanitizedText: text.replace(new RegExp(GUARDRAIL_SECRET_REGEX, 'g'), '[REDACTED_SECRET]'),
    };
  }
  if (settings.guardrailBlockPii && GUARDRAIL_PII_REGEX.test(text)) {
    if (phase === 'input') {
      return { ok: false, sanitizedText: text, blockedRule: 'pii_detected' };
    }
    return {
      ok: true,
      sanitizedText: text.replace(new RegExp(GUARDRAIL_PII_REGEX, 'g'), '[REDACTED_PII]'),
    };
  }
  return { ok: true, sanitizedText: text };
}

/** Gateway LRU + Semantic Cosine Response Cache (M71) */
interface CacheEntry {
  text: string;
  provider: ProviderId;
  model: string;
  estimatedCostUsd: number;
  expiresAt: number;
  normPrompt: string;
  trigrams: Map<string, number>;
  preset: ExecutionPreset;
  hits?: number;
}
const responseCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 200;

function computeTrigramFreq(text: string): Map<string, number> {
  const clean = text.toLowerCase().replace(/\s+/g, ' ').trim();
  const vec = new Map<string, number>();
  for (let i = 0; i <= Math.max(0, clean.length - 3); i++) {
    const tri = clean.slice(i, i + 3);
    vec.set(tri, (vec.get(tri) || 0) + 1);
  }
  return vec;
}

function trigramCosine(a: Map<string, number>, b: Map<string, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, va] of a.entries()) {
    normA += va * va;
    const vb = b.get(k);
    if (vb) dot += va * vb;
  }
  for (const vb of b.values()) normB += vb * vb;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function clearResponseCache(): number {
  const count = responseCache.size;
  responseCache.clear();
  return count;
}

export function getResponseCacheSize(): number {
  return responseCache.size;
}

export function getResponseCacheSnapshot(): {
  entriesCount: number;
  maxEntries: number;
  entries: Array<{
    keyPreview: string;
    provider: ProviderId;
    model: string;
    preset: ExecutionPreset;
    hits: number;
    expiresInSec: number;
  }>;
} {
  const now = Date.now();
  const entries: Array<{
    keyPreview: string;
    provider: ProviderId;
    model: string;
    preset: ExecutionPreset;
    hits: number;
    expiresInSec: number;
  }> = [];
  for (const [k, v] of responseCache.entries()) {
    entries.push({
      keyPreview: `${k.slice(0, 10)}...`,
      provider: v.provider,
      model: v.model,
      preset: v.preset,
      hits: v.hits || 0,
      expiresInSec: Math.max(0, Math.round((v.expiresAt - now) / 1000)),
    });
  }
  return {
    entriesCount: responseCache.size,
    maxEntries: MAX_CACHE_ENTRIES,
    entries: entries.slice(-20).reverse(),
  };
}

function makeCacheKey(
  provider: ProviderId,
  model: string,
  prompt: string,
  systemInstruction?: string,
  preset?: ExecutionPreset
): string {
  const normPrompt = (prompt || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const normSys = (systemInstruction || '').trim().replace(/\s+/g, ' ').toLowerCase();
  return crypto
    .createHash('sha256')
    .update(`${provider}|${model}|${preset || 'fast'}|${normSys}|${normPrompt}`)
    .digest('hex');
}

function findSemanticCacheHit(prompt: string, preset: ExecutionPreset): CacheEntry | null {
  const clean = (prompt || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (clean.length < 24) return null;
  const qVec = computeTrigramFreq(clean);
  const now = Date.now();
  let best: CacheEntry | null = null;
  let bestSim = 0.94;
  for (const entry of responseCache.values()) {
    if (entry.expiresAt <= now || entry.preset !== preset) continue;
    const sim = trigramCosine(qVec, entry.trigrams);
    if (sim >= bestSim) {
      bestSim = sim;
      best = entry;
    }
  }
  return best;
}

/** Ú153: Remote GPU Ollama Offload resolver */
export function resolveEffectiveOllamaUrl(stateOverride?: NovaSwarmState): string {
  const s = stateOverride ?? getState();
  const gpuNode = s.clusterNodes.find(
    (n) => n.role === 'gpu_ollama' && n.status === 'online' && (n.ollamaUrl || n.url)
  );
  return gpuNode?.ollamaUrl?.trim() || gpuNode?.url?.trim() || s.settings.ollamaUrl;
}

/** Per-key concurrency semaphore + 1m RPM/TPM usage counters */
const activeKeyConcurrency = new Map<string, number>();
const keyRpmUsage = new Map<string, number[]>();
const keyTpmUsage = new Map<string, Array<{ ts: number; tokens: number }>>();
const DEFAULT_MAX_KEY_CONCURRENCY = 4;

/** In-memory resumable request queue for total exhaustion */
interface QueuedJobItem {
  summary: QueuedRequestSummary;
  req: LlmInvokeRequest;
}
const pendingLlmQueue: QueuedJobItem[] = [];
let lastQueueTelegramAlertMs = 0;

function acquireKeySlot(keyId: string): boolean {
  const curr = activeKeyConcurrency.get(keyId) || 0;
  if (curr >= DEFAULT_MAX_KEY_CONCURRENCY) {
    return false;
  }
  activeKeyConcurrency.set(keyId, curr + 1);
  return true;
}

function releaseKeySlot(keyId: string): void {
  const curr = activeKeyConcurrency.get(keyId) || 0;
  if (curr <= 1) activeKeyConcurrency.delete(keyId);
  else activeKeyConcurrency.set(keyId, curr - 1);
}

function recordKeyUsage(
  provider: ProviderId,
  keyId: string,
  modelId: string,
  tokens: number
): { rpm: number; tpm: number } {
  const nowMs = Date.now();
  const pairKey = `${keyId}::${modelId || '*'}`;
  const reqs = (keyRpmUsage.get(pairKey) || []).filter((ts) => nowMs - ts < 60_000);
  reqs.push(nowMs);
  keyRpmUsage.set(pairKey, reqs);

  const toks = (keyTpmUsage.get(pairKey) || []).filter((x) => nowMs - x.ts < 60_000);
  if (tokens > 0) toks.push({ ts: nowMs, tokens });
  keyTpmUsage.set(pairKey, toks);

  const tpm = toks.reduce((acc, x) => acc + x.tokens, 0);
  updateState((s) => {
    const k = s.settings.providerKeys[provider]?.find((x) => x.id === keyId);
    if (k) {
      k.requestsLastMinute = reqs.length;
      k.tokensLastMinute = tpm;
      k.activeConcurrency = activeKeyConcurrency.get(keyId) || 0;
    }
    const m = s.keyModelMatrix?.find((x) => x.keyId === keyId && x.modelId === modelId);
    if (m) {
      m.requestsLastMinute = reqs.length;
      m.tokensLastMinute = tpm;
      m.lastUsedAt = new Date().toISOString();
    }
  });
  return { rpm: reqs.length, tpm };
}

/** Round-robin cursor per provider */
const keyCursors: Record<ProviderId, number> = {
  gemini: 0,
  openai: 0,
  anthropic: 0,
  openrouter: 0,
  bedrock: 0,
  ollama: 0,
};

export function resetKeyCursorsForTests(): void {
  keyCursors.gemini = 0;
  keyCursors.openai = 0;
  keyCursors.anthropic = 0;
  keyCursors.openrouter = 0;
  keyCursors.bedrock = 0;
  keyCursors.ollama = 0;
  activeKeyConcurrency.clear();
  keyRpmUsage.clear();
  keyTpmUsage.clear();
  pendingLlmQueue.length = 0;
  lastQueueTelegramAlertMs = 0;
  clearResponseCache();
}

export function addProviderKey(
  provider: ProviderId,
  rawKey: string,
  label?: string,
  projectId?: string
): ProviderKeyEntry {
  const cleanRaw = rawKey.trim();
  const id = `key-${provider}-${crypto.randomUUID().slice(0, 8)}`;
  setRawProviderKeySecret(id, cleanRaw);
  const entry: ProviderKeyEntry = {
    id,
    label: label?.trim() || `${provider.toUpperCase()} Kulcs`,
    maskedKey: maskSecret(cleanRaw),
    enabled: true,
    projectId: projectId?.trim() || undefined,
    failureCount: 0,
    rpmLimit: provider === 'gemini' ? 15 : 60,
    tpmLimit: provider === 'gemini' ? 250_000 : 1_000_000,
    requestsLastMinute: 0,
    tokensLastMinute: 0,
    activeConcurrency: 0,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.settings.providerKeys[provider].push(entry);
  });
  return entry;
}

export function addProviderKeysBulk(input: {
  provider: ProviderId;
  rawKeysText: string;
  labelPrefix?: string;
  projectId?: string;
}): {
  added: ProviderKeyEntry[];
  skippedDuplicates: number;
  geminiProjectReport?: GeminiProjectSharingReport;
} {
  const parts = input.rawKeysText
    .split(/[\r\n,;]+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 8);

  const state = getState();
  const existingSecrets = new Set<string>();
  for (const existing of state.settings.providerKeys[input.provider] || []) {
    const raw = resolveEffectiveKeySecret(existing.id);
    if (raw) existingSecrets.add(raw);
  }

  const seenBatch = new Set<string>();
  const added: ProviderKeyEntry[] = [];
  let skippedDuplicates = 0;
  let idx = (state.settings.providerKeys[input.provider] || []).length + 1;

  for (const raw of parts) {
    if (existingSecrets.has(raw) || seenBatch.has(raw)) {
      skippedDuplicates += 1;
      continue;
    }
    seenBatch.add(raw);
    const label = input.labelPrefix?.trim()
      ? `${input.labelPrefix.trim()} #${idx}`
      : `${input.provider.toUpperCase()} Kulcs #${idx}`;
    added.push(addProviderKey(input.provider, raw, label, input.projectId));
    idx += 1;
  }

  const geminiProjectReport =
    input.provider === 'gemini'
      ? analyzeGeminiProjectSharing(getState().settings.providerKeys.gemini)
      : undefined;

  return { added, skippedDuplicates, geminiProjectReport };
}

export function updateProviderKeyConfig(
  provider: ProviderId,
  keyId: string,
  patch: { enabled?: boolean; label?: string; projectId?: string }
): ProviderKeyEntry | null {
  let updated: ProviderKeyEntry | null = null;
  updateState((s) => {
    const k = s.settings.providerKeys[provider]?.find((x) => x.id === keyId);
    if (!k) return;
    if (typeof patch.enabled === 'boolean') {
      k.enabled = patch.enabled;
      if (patch.enabled) {
        k.disabledReason = undefined;
        k.cooldownUntil = undefined;
      }
    }
    if (typeof patch.label === 'string' && patch.label.trim()) {
      k.label = patch.label.trim();
    }
    if (typeof patch.projectId === 'string') {
      k.projectId = patch.projectId.trim() || undefined;
    }
    for (const m of s.keyModelMatrix || []) {
      if (m.keyId === keyId) {
        m.keyLabel = k.label;
        m.projectId = k.projectId;
        if (patch.enabled === true && m.status === 'disabled_invalid') {
          m.status = 'available';
          m.reason = undefined;
        }
      }
    }
    updated = { ...k };
  });
  return updated;
}

export function removeProviderKey(provider: ProviderId, keyId: string): void {
  updateState((s) => {
    s.settings.providerKeys[provider] = s.settings.providerKeys[provider].filter(
      (k) => k.id !== keyId
    );
    s.keyModelMatrix = (s.keyModelMatrix || []).filter((m) => m.keyId !== keyId);
  });
}

export function resetProviderCooldowns(includeDailyExhausted = true): void {
  updateState((s) => {
    for (const p of Object.keys(s.settings.providerKeys) as ProviderId[]) {
      for (const k of s.settings.providerKeys[p]) {
        k.cooldownUntil = undefined;
        if (includeDailyExhausted) {
          k.dailyExhaustedUntil = undefined;
        }
      }
    }
    for (const m of s.keyModelMatrix || []) {
      if (
        m.status === 'rpm_cooldown' ||
        m.status === 'error' ||
        (includeDailyExhausted && m.status === 'daily_exhausted')
      ) {
        m.status = 'available';
        m.cooldownUntil = undefined;
        if (includeDailyExhausted) m.resetAt = undefined;
        m.reason = undefined;
      }
    }
  });
}

export function pickNextPoolKey(
  provider: ProviderId,
  pool: ProviderKeyEntry[],
  triedIds: Set<string>,
  resolveSecret: (keyId: string) => string = resolveEffectiveKeySecret
): { entry: ProviderKeyEntry; secret: string } | null {
  const nowMs = Date.now();
  const enabled = pool.filter((k) => {
    if (!k.enabled || triedIds.has(k.id)) return false;
    if (k.cooldownUntil && Date.parse(k.cooldownUntil) > nowMs) return false;
    if (k.dailyExhaustedUntil && Date.parse(k.dailyExhaustedUntil) > nowMs) return false;
    return true;
  });
  if (enabled.length === 0) return null;

  const startIdx = keyCursors[provider] % enabled.length;
  const chosen = enabled[startIdx];
  keyCursors[provider] = (keyCursors[provider] + 1) % Math.max(1, pool.length);

  const secret = resolveSecret(chosen.id);
  if (!secret) {
    triedIds.add(chosen.id);
    return pickNextPoolKey(provider, pool, triedIds, resolveSecret);
  }
  return { entry: chosen, secret };
}

export function resolveEffectiveKeySecret(keyId: string): string {
  if (keyId === 'env-gemini-default') {
    return process.env.GEMINI_API_KEY?.trim() || '';
  }
  return getRawProviderKeySecret(keyId);
}

export function extractQuotaFromHeaders(provider: ProviderId, headers: Headers): QuotaStatus {
  const reqRem =
    headers.get('x-ratelimit-remaining-requests') ??
    headers.get('anthropic-ratelimit-requests-remaining');
  const reqLim =
    headers.get('x-ratelimit-limit-requests') ?? headers.get('anthropic-ratelimit-requests-limit');
  const tokRem =
    headers.get('x-ratelimit-remaining-tokens') ??
    headers.get('anthropic-ratelimit-tokens-remaining');
  const reset =
    headers.get('x-ratelimit-reset-requests') ?? headers.get('anthropic-ratelimit-requests-reset');

  const hasRealHeader = reqRem !== null || reqLim !== null || tokRem !== null;
  return {
    provider,
    remainingRequests: reqRem !== null ? Number(reqRem) : null,
    limitRequests: reqLim !== null ? Number(reqLim) : null,
    remainingTokens: tokRem !== null ? Number(tokRem) : null,
    resetAt: reset,
    isEstimated: !hasRealHeader,
    lastCheckedAt: new Date().toISOString(),
    sourceNote: hasRealHeader
      ? 'Valós API válasz-fejlécből olvasva'
      : 'A szolgáltató nem küldött kvóta-fejlécet (becsült érték)',
  };
}

export interface DiscoveryFetchers {
  fetchFn?: typeof fetch;
  resolveSecret?: (keyId: string) => string;
}

function buildDiscoveredMatrixEntry(input: {
  key: ProviderKeyEntry;
  provider: ProviderId;
  model: ModelInfo;
  prev?: KeyModelMatrixEntry;
  nowIso: string;
}): KeyModelMatrixEntry {
  const prev = input.prev;
  const nowMs = Date.now();
  let status: KeyModelMatrixEntry['status'] = 'available';
  let cooldownUntil: string | undefined;
  let resetAt: string | undefined;
  let reason: string | undefined;

  if (!input.key.enabled) {
    status = 'disabled_invalid';
    reason = input.key.disabledReason || 'Kulcs letiltva';
  } else if (
    prev?.status === 'daily_exhausted' &&
    (!prev.resetAt || Date.parse(prev.resetAt) > nowMs)
  ) {
    status = 'daily_exhausted';
    resetAt = prev.resetAt;
    reason = prev.reason;
  } else if (
    prev?.status === 'rpm_cooldown' &&
    prev.cooldownUntil &&
    Date.parse(prev.cooldownUntil) > nowMs
  ) {
    status = 'rpm_cooldown';
    cooldownUntil = prev.cooldownUntil;
    reason = prev.reason;
  }

  return {
    keyId: input.key.id,
    keyLabel: input.key.label,
    maskedKey: input.key.maskedKey,
    provider: input.provider,
    projectId: input.key.projectId,
    modelId: input.model.id,
    contextWindow: input.model.contextWindow,
    capabilities:
      input.model.capabilities ??
      inferCapabilitiesFromModelMeta({ id: input.model.id, provider: input.provider }),
    inputCostPer1M: input.model.inputCostPer1M,
    outputCostPer1M: input.model.outputCostPer1M,
    isFree: input.model.isFree,
    status,
    cooldownUntil,
    resetAt,
    reason,
    requestsLastMinute: prev?.requestsLastMinute || 0,
    tokensLastMinute: prev?.tokensLastMinute || 0,
    rpmLimit: prev?.rpmLimit || input.key.rpmLimit || (input.provider === 'gemini' ? 15 : 60),
    tpmLimit:
      prev?.tpmLimit || input.key.tpmLimit || (input.provider === 'gemini' ? 250_000 : 1_000_000),
    successCount: prev?.successCount || 0,
    failureCount: prev?.failureCount || 0,
    verificationPassCount: prev?.verificationPassCount || 0,
    verificationFailCount: prev?.verificationFailCount || 0,
    avgLatencyMs: prev?.avgLatencyMs || 0,
    discoveredAt: input.nowIso,
    lastUsedAt: prev?.lastUsedAt,
  };
}

function handleDiscoveryAuthError(
  provider: ProviderId,
  key: ProviderKeyEntry,
  status: number
): void {
  if (status !== 401 && status !== 403) return;
  const reason = `HTTP ${status} automatikus tiltás modell-felderítés közben`;
  updateState((s) => {
    const ref = s.settings.providerKeys[provider]?.find((k) => k.id === key.id);
    if (ref) {
      ref.enabled = false;
      ref.disabledReason = reason;
      ref.lastError = reason;
    }
  });
  appendAuditLog({
    type: 'security',
    sourceAgentId: 'smart-router',
    sourceAgentName: 'AI Router',
    message: `API kulcs automatikusan letiltva (${provider} / ${key.label} · ${key.maskedKey}): ${reason}`,
    verifiedExecution: true,
  });
}

export async function discoverModels(deps: DiscoveryFetchers = {}): Promise<{
  models: ModelInfo[];
  matrixCount: number;
  errors: string[];
}> {
  const fetchImpl = deps.fetchFn ?? fetch;
  const resolveSecret = deps.resolveSecret ?? resolveEffectiveKeySecret;
  const state = getState();
  const blocklist = state.settings.modelBlocklist || [];
  const prevMatrix = state.keyModelMatrix || [];
  const nextMatrix: KeyModelMatrixEntry[] = [];
  const dedupModels = new Map<string, ModelInfo>();
  const errors: string[] = [];
  const nowIso = new Date().toISOString();

  const registerForKey = (key: ProviderKeyEntry, model: ModelInfo) => {
    if (isModelBlocked(model.id, blocklist)) return;
    dedupModels.set(`${model.provider}::${model.id}`, model);
    const prev = prevMatrix.find((m) => m.keyId === key.id && m.modelId === model.id);
    nextMatrix.push(
      buildDiscoveredMatrixEntry({
        key,
        provider: model.provider,
        model,
        prev,
        nowIso,
      })
    );
  };

  // 1. Gemini — discover per enabled key individually (no hardcoded fallback list, no legacy regex block)
  for (const key of state.settings.providerKeys.gemini || []) {
    if (!key.enabled) continue;
    const secret = resolveSecret(key.id);
    if (!secret) continue;
    try {
      const res = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(secret)}`
      );
      const quota = extractQuotaFromHeaders('gemini', res.headers);
      updateState((s) => {
        s.quotas.gemini = quota;
      });
      if (res.ok) {
        const data = (await res.json()) as {
          models?: Array<{
            name: string;
            displayName?: string;
            inputTokenLimit?: number;
            supportedGenerationMethods?: string[];
          }>;
        };
        for (const m of data.models || []) {
          const cleanId = m.name.replace(/^models\//, '');
          if (
            m.supportedGenerationMethods &&
            !m.supportedGenerationMethods.some((g) => /generateContent|embedContent/i.test(g))
          ) {
            continue;
          }
          const pricing = classifyModelPricing(cleanId, 'gemini');
          const caps = inferCapabilitiesFromModelMeta({
            id: cleanId,
            provider: 'gemini',
            supportedGenerationMethods: m.supportedGenerationMethods,
          });
          registerForKey(key, {
            id: cleanId,
            name: m.displayName || cleanId,
            provider: 'gemini',
            contextWindow: m.inputTokenLimit || pricing.contextWindow,
            inputCostPer1M: pricing.inputCostPer1M,
            outputCostPer1M: pricing.outputCostPer1M,
            isFree: pricing.isFree,
            tier: pricing.tier,
            source: 'api',
            capabilities: caps,
          });
        }
      } else {
        handleDiscoveryAuthError('gemini', key, res.status);
        errors.push(`[gemini/${key.label}]: HTTP ${res.status}`);
      }
    } catch (err) {
      errors.push(`[gemini/${key.label}]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 2. OpenRouter — public catalog fallback + per-key discovery
  const orKeys = (state.settings.providerKeys.openrouter || []).filter((k) => k.enabled);
  const parseOpenRouterModels = (data: {
    data?: Array<{
      id: string;
      name?: string;
      context_length?: number;
      pricing?: { prompt?: string; completion?: string };
      architecture?: { input_modalities?: string[] };
      supported_parameters?: string[];
    }>;
  }): ModelInfo[] => {
    const out: ModelInfo[] = [];
    for (const m of (data.data || []).slice(0, 80)) {
      const promptPerToken = Number(m.pricing?.prompt ?? NaN);
      const completionPerToken = Number(m.pricing?.completion ?? NaN);
      const hasExactPrice = !Number.isNaN(promptPerToken) && !Number.isNaN(completionPerToken);
      const inputCostPer1M = hasExactPrice ? Number((promptPerToken * 1_000_000).toFixed(4)) : 0;
      const outputCostPer1M = hasExactPrice
        ? Number((completionPerToken * 1_000_000).toFixed(4))
        : 0;
      const isFree = hasExactPrice
        ? inputCostPer1M === 0 && outputCostPer1M === 0
        : /:free$/i.test(m.id);
      const caps = inferCapabilitiesFromModelMeta({
        id: m.id,
        provider: 'openrouter',
        inputModalities: m.architecture?.input_modalities,
        supportedParameters: m.supported_parameters,
      });
      out.push({
        id: m.id,
        name: m.name || m.id,
        provider: 'openrouter',
        contextWindow: m.context_length || 128000,
        inputCostPer1M,
        outputCostPer1M,
        isFree,
        tier: isFree ? 'free' : inputCostPer1M <= 0.5 ? 'budget' : 'standard',
        source: 'api',
        capabilities: caps,
      });
    }
    return out;
  };

  if (orKeys.length === 0) {
    try {
      const res = await fetchImpl('https://openrouter.ai/api/v1/models');
      const quota = extractQuotaFromHeaders('openrouter', res.headers);
      updateState((s) => {
        s.quotas.openrouter = quota;
      });
      if (res.ok) {
        const parsed = parseOpenRouterModels(
          (await res.json()) as Parameters<typeof parseOpenRouterModels>[0]
        );
        for (const mod of parsed) {
          if (!isModelBlocked(mod.id, blocklist)) dedupModels.set(`openrouter::${mod.id}`, mod);
        }
      }
    } catch (err) {
      errors.push(`[openrouter]: ${err instanceof Error ? err.message : String(err)}`);
    }
  } else {
    for (const key of orKeys) {
      const secret = resolveSecret(key.id);
      if (!secret) continue;
      try {
        const res = await fetchImpl('https://openrouter.ai/api/v1/models', {
          headers: { Authorization: `Bearer ${secret}` },
        });
        const quota = extractQuotaFromHeaders('openrouter', res.headers);
        updateState((s) => {
          s.quotas.openrouter = quota;
        });
        if (res.ok) {
          const parsed = parseOpenRouterModels(
            (await res.json()) as Parameters<typeof parseOpenRouterModels>[0]
          );
          for (const mod of parsed) registerForKey(key, mod);
        } else {
          handleDiscoveryAuthError('openrouter', key, res.status);
          errors.push(`[openrouter/${key.label}]: HTTP ${res.status}`);
        }
      } catch (err) {
        errors.push(
          `[openrouter/${key.label}]: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  }

  // 3. OpenAI — per enabled key
  for (const key of state.settings.providerKeys.openai || []) {
    if (!key.enabled) continue;
    const secret = resolveSecret(key.id);
    if (!secret) continue;
    try {
      const res = await fetchImpl('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${secret}` },
      });
      const quota = extractQuotaFromHeaders('openai', res.headers);
      updateState((s) => {
        s.quotas.openai = quota;
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: Array<{ id: string }> };
        for (const m of (data.data || []).slice(0, 40)) {
          if (/whisper|tts|dall-e|moderation|babbage|davinci/i.test(m.id)) continue;
          const pricing = classifyModelPricing(m.id, 'openai');
          const caps = inferCapabilitiesFromModelMeta({ id: m.id, provider: 'openai' });
          registerForKey(key, {
            id: m.id,
            name: m.id,
            provider: 'openai',
            ...pricing,
            source: 'api',
            capabilities: caps,
          });
        }
      } else {
        handleDiscoveryAuthError('openai', key, res.status);
        errors.push(`[openai/${key.label}]: HTTP ${res.status}`);
      }
    } catch (err) {
      errors.push(`[openai/${key.label}]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 4. Anthropic — per enabled key
  for (const key of state.settings.providerKeys.anthropic || []) {
    if (!key.enabled) continue;
    const secret = resolveSecret(key.id);
    if (!secret) continue;
    try {
      const res = await fetchImpl('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': secret,
          'anthropic-version': '2023-06-01',
        },
      });
      const quota = extractQuotaFromHeaders('anthropic', res.headers);
      updateState((s) => {
        s.quotas.anthropic = quota;
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: Array<{ id: string; display_name?: string }> };
        for (const m of data.data || []) {
          const pricing = classifyModelPricing(m.id, 'anthropic');
          const caps = inferCapabilitiesFromModelMeta({ id: m.id, provider: 'anthropic' });
          registerForKey(key, {
            id: m.id,
            name: m.display_name || m.id,
            provider: 'anthropic',
            ...pricing,
            source: 'api',
            capabilities: caps,
          });
        }
      } else {
        handleDiscoveryAuthError('anthropic', key, res.status);
        errors.push(`[anthropic/${key.label}]: HTTP ${res.status}`);
      }
    } catch (err) {
      errors.push(`[anthropic/${key.label}]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 4b. Amazon Bedrock — per enabled key (Bearer API key, region::key supported)
  for (const key of state.settings.providerKeys.bedrock || []) {
    if (!key.enabled) continue;
    const secret = resolveSecret(key.id);
    if (!secret) continue;
    try {
      const { region, apiKey } = parseBedrockKeyAndRegion(secret);
      const discoveryUrl = `https://bedrock.${region}.amazonaws.com/foundation-models?byOutputModality=TEXT`;
      const discoveryInit: RequestInit = {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      };
      const res = deps.fetchFn
        ? await deps.fetchFn(discoveryUrl, discoveryInit)
        : await __routerCloudFetch(discoveryUrl, discoveryInit, buildBedrockAllowedHosts(region));
      const quota = extractQuotaFromHeaders('bedrock', res.headers);
      updateState((s) => {
        s.quotas.bedrock = quota;
      });
      if (res.ok) {
        const data = (await res.json()) as {
          modelSummaries?: Array<{ modelId: string; modelName?: string; providerName?: string }>;
        };
        for (const m of data.modelSummaries || []) {
          const pricing = classifyModelPricing(m.modelId, 'bedrock');
          const caps = inferCapabilitiesFromModelMeta({ id: m.modelId, provider: 'bedrock' });
          registerForKey(key, {
            id: m.modelId,
            name: m.modelName || m.modelId,
            provider: 'bedrock',
            ...pricing,
            source: 'api',
            capabilities: caps,
          });
        }
      } else if (res.status === 403) {
        // Scoped runtime-only Bedrock API keys may disallow ListFoundationModels while allowing Converse
        for (const fallbackModel of [
          { id: 'amazon.nova-pro-v1:0', name: 'Amazon Nova Pro' },
          { id: 'amazon.nova-lite-v1:0', name: 'Amazon Nova Lite' },
          { id: 'amazon.nova-micro-v1:0', name: 'Amazon Nova Micro' },
        ]) {
          const pricing = classifyModelPricing(fallbackModel.id, 'bedrock');
          const caps = inferCapabilitiesFromModelMeta({
            id: fallbackModel.id,
            provider: 'bedrock',
          });
          registerForKey(key, {
            id: fallbackModel.id,
            name: fallbackModel.name,
            provider: 'bedrock',
            ...pricing,
            source: 'api',
            capabilities: caps,
          });
        }
      } else {
        handleDiscoveryAuthError('bedrock', key, res.status);
        errors.push(`[bedrock/${key.label}]: HTTP ${res.status}`);
      }
    } catch (err) {
      errors.push(`[bedrock/${key.label}]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 5. Local Ollama
  const effectiveOllamaUrl = resolveEffectiveOllamaUrl(state).replace(/\/+$/, '');
  const localVirtualKey: ProviderKeyEntry = {
    id: 'local-ollama',
    label: 'Helyi Ollama',
    maskedKey: 'local',
    enabled: true,
    failureCount: 0,
  };
  try {
    const res = await fetchImpl(`${effectiveOllamaUrl}/api/tags`, {
      signal: AbortSignal.timeout(1800),
    });
    if (res.ok) {
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      for (const m of data.models || []) {
        const caps = inferCapabilitiesFromModelMeta({ id: m.name, provider: 'ollama' });
        registerForKey(localVirtualKey, {
          id: m.name,
          name: `${m.name} (Ollama)`,
          provider: 'ollama',
          contextWindow: state.settings.ollamaNumCtx || 4096,
          inputCostPer1M: 0,
          outputCostPer1M: 0,
          isFree: true,
          tier: 'local',
          source: 'api',
          capabilities: caps,
        });
      }
      updateState((s) => {
        s.quotas.ollama = {
          provider: 'ollama',
          remainingRequests: null,
          limitRequests: null,
          remainingTokens: null,
          resetAt: null,
          isEstimated: false,
          lastCheckedAt: new Date().toISOString(),
          sourceNote: 'Lokális Ollama elérhető',
        };
      });
    }
  } catch {
    if (state.settings.ollamaModel) {
      const caps = inferCapabilitiesFromModelMeta({
        id: state.settings.ollamaModel,
        provider: 'ollama',
      });
      registerForKey(localVirtualKey, {
        id: state.settings.ollamaModel,
        name: `${state.settings.ollamaModel} (Ollama konfigurált)`,
        provider: 'ollama',
        contextWindow: state.settings.ollamaNumCtx || 4096,
        inputCostPer1M: 0,
        outputCostPer1M: 0,
        isFree: true,
        tier: 'local',
        source: 'catalog',
        capabilities: caps,
      });
    }
  }

  const discovered = Array.from(dedupModels.values());
  const boundedMatrix = nextMatrix.slice(0, 400);

  updateState((s) => {
    s.discoveredModels = discovered;
    s.keyModelMatrix = boundedMatrix;
    s.settings.lastModelDiscoveryAt = nowIso;
  });

  return { models: discovered, matrixCount: boundedMatrix.length, errors };
}

let lastOllamaActivityMs = 0;
let ollamaMutexTail: Promise<void> = Promise.resolve();

/** M263: Sequential queue mutex for local Ollama calls to prevent OOM when 2GB Pi hosts get concurrent requests */
export async function withOllamaMutex<T>(fn: () => Promise<T>): Promise<T> {
  const prev = ollamaMutexTail;
  let release!: () => void;
  ollamaMutexTail = new Promise<void>((res) => {
    release = res;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

/** M276: Compact verbose system instruction when targeting tiny 1.5B-3B local Ollama models */
export function buildCompactLocalSystemPrompt(
  systemInstruction?: string,
  compact = false
): string | undefined {
  if (!systemInstruction || !compact) return systemInstruction;
  const cleaned = systemInstruction.replace(/\s+/g, ' ').trim();
  return cleaned.length > 650 ? `${cleaned.slice(0, 620)} ... [kompakt mód]` : cleaned;
}

/** M278: Self-healing JSON parser for noisy small local LLM outputs */
export function parseSelfHealingJson<T = unknown>(rawText: string): T {
  const cleaned = (rawText || '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    let candidate = (fenceMatch ? fenceMatch[1] : cleaned).trim();
    const firstObj = candidate.indexOf('{');
    const firstArr = candidate.indexOf('[');
    const startIdx =
      firstObj === -1 ? firstArr : firstArr === -1 ? firstObj : Math.min(firstObj, firstArr);
    if (startIdx >= 0) {
      const endChar = candidate[startIdx] === '[' ? ']' : '}';
      const endIdx = candidate.lastIndexOf(endChar);
      if (endIdx > startIdx) {
        candidate = candidate.slice(startIdx, endIdx + 1);
      }
    }
    const noTrailingCommas = candidate.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(noTrailingCommas) as T;
  }
}

/** M41: Unload Ollama model from RAM immediately (keep_alive: 0) */
export async function unloadOllamaModel(
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; model: string; message: string }> {
  const s = getState().settings;
  const baseUrl = resolveEffectiveOllamaUrl().replace(/\/$/, '');
  try {
    const res = await fetchImpl(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: s.ollamaModel,
        prompt: '',
        keep_alive: 0,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { ok: false, model: s.ollamaModel, message: `Ollama HTTP ${res.status}` };
    }
    lastOllamaActivityMs = 0;
    return {
      ok: true,
      model: s.ollamaModel,
      message: `${s.ollamaModel} sikeresen kirakva a RAM-ból (keep_alive: 0).`,
    };
  } catch (err) {
    return {
      ok: false,
      model: s.ollamaModel,
      message: `Ollama nem érhető el: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function checkOllamaIdleUnload(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const s = getState();
  const mins = s.settings.ollamaAutoUnloadMinutes ?? 0;
  if (mins <= 0 || lastOllamaActivityMs === 0) return false;
  if (Date.now() - lastOllamaActivityMs >= mins * 60_000) {
    const out = await unloadOllamaModel(fetchImpl);
    if (out.ok) {
      appendAuditLog({
        type: 'system',
        sourceAgentId: 'ollama-unloader',
        sourceAgentName: 'Ollama Memória Őr',
        message: out.message,
        verifiedExecution: true,
      });
    }
    return out.ok;
  }
  return false;
}

/** M6: Warm up Ollama model into RAM for instant low-latency replies */
export async function warmOllamaModel(
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; model: string; message: string; elapsedMs?: number }> {
  const s = getState().settings;
  const baseUrl = resolveEffectiveOllamaUrl().replace(/\/$/, '');
  const t0 = Date.now();
  try {
    const res = await fetchImpl(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: s.ollamaModel,
        prompt: '',
        keep_alive: s.ollamaKeepAlive || '5m',
        options: { num_ctx: s.ollamaNumCtx || 2048 },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      return { ok: false, model: s.ollamaModel, message: `Ollama HTTP ${res.status}` };
    }
    lastOllamaActivityMs = Date.now();
    return {
      ok: true,
      model: s.ollamaModel,
      elapsedMs: Date.now() - t0,
      message: `${s.ollamaModel} előtöltve (${s.ollamaKeepAlive || '5m'}, num_ctx=${s.ollamaNumCtx || 2048}).`,
    };
  } catch (err) {
    return {
      ok: false,
      model: s.ollamaModel,
      message: `Ollama nem érhető el: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/** Centralized Ollama & Swarm Mesh helpers (so zero files outside router.ts touch AI/Ollama endpoints) */
export async function listInstalledOllamaModelsViaRouter(
  ollamaUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ reachable: boolean; models: Array<{ name: string; size?: number }> }> {
  const baseUrl = (ollamaUrl || resolveEffectiveOllamaUrl()).replace(/\/+$/, '');
  try {
    const res = await fetchImpl(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { reachable: false, models: [] };
    const data = (await res.json()) as { models?: Array<{ name?: string; size?: number }> };
    return {
      reachable: true,
      models: (data.models || []).filter((m): m is { name: string; size?: number } =>
        Boolean(m.name)
      ),
    };
  } catch {
    return { reachable: false, models: [] };
  }
}

export async function pullOllamaModelViaRouter(
  modelName: string,
  ollamaUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; error?: string }> {
  const baseUrl = (ollamaUrl || resolveEffectiveOllamaUrl()).replace(/\/+$/, '');
  try {
    const res = await fetchImpl(`${baseUrl}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelName, stream: false }),
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${await res.text()}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function invokeOllamaBenchmarkDirect(
  model: string,
  ollamaUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ text: string; tokensPerSec: number; latencyMs: number }> {
  const s = getState().settings;
  const baseUrl = (ollamaUrl || resolveEffectiveOllamaUrl()).replace(/\/+$/, '');
  const t0 = Date.now();
  const res = await withOllamaMutex(() =>
    fetchImpl(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt: 'Válaszolj pontosan három szóban: Hardver teszt rendben.',
        stream: false,
        keep_alive: s.ollamaKeepAlive || '5m',
        options: { num_ctx: Math.min(2048, s.ollamaNumCtx || 2048), temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(60_000),
    })
  );
  if (!res.ok) {
    throw new Error(`Ollama benchmark HTTP ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as {
    response?: string;
    eval_count?: number;
    eval_duration?: number;
  };
  const latencyMs = Math.max(1, Date.now() - t0);
  const tokensPerSec =
    json.eval_count && json.eval_duration && json.eval_duration > 0
      ? Number((json.eval_count / (json.eval_duration / 1e9)).toFixed(2))
      : Number(
          (
            Math.max(4, (json.response || '').split(/\s+/).length * 1.4) /
            (latencyMs / 1000)
          ).toFixed(2)
        );
  lastOllamaActivityMs = Date.now();
  return {
    text: json.response || '',
    tokensPerSec,
    latencyMs,
  };
}

export async function invokeMeshNodeViaRouter(
  input: {
    url: string;
    model: string;
    prompt: string;
    isOllamaUrl: boolean;
  },
  fetchImpl: typeof fetch = fetch
): Promise<{ text: string }> {
  const cleanUrl = input.url.replace(/\/+$/, '');
  const targetUrl = input.isOllamaUrl
    ? `${cleanUrl}/api/generate`
    : `${cleanUrl}/v1/chat/completions`;
  const body = input.isOllamaUrl
    ? JSON.stringify({ model: input.model, prompt: input.prompt, stream: false })
    : JSON.stringify({ model: input.model, messages: [{ role: 'user', content: input.prompt }] });

  const res = await fetchImpl(targetUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as {
    response?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.response || json.choices?.[0]?.message?.content || JSON.stringify(json);
  return { text };
}

export interface InlineMediaInput {
  mimeType: string;
  dataBase64: string;
}

export interface OpenAiToolDefinition {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

export interface OpenAiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LlmInvokeRequest {
  prompt: string;
  systemInstruction?: string;
  complexity?: 'simple' | 'complex';
  taskType?: TaskType;
  preset?: ExecutionPreset;
  preferredProvider?: ProviderId;
  preferredModel?: string;
  agentId?: string;
  bypassCache?: boolean;
  images?: InlineMediaInput[];
  audio?: InlineMediaInput;
  tools?: OpenAiToolDefinition[];
  toolChoice?: unknown;
  responseMimeType?: string;
  jsonSchema?: Record<string, unknown>;
  jsonMode?: boolean;
}

export interface LlmInvokeResult {
  text: string;
  provider: ProviderId;
  model: string;
  keyId: string;
  keyLabel?: string;
  maskedKey?: string;
  taskType?: TaskType;
  switchReason?: string;
  degradedMode?: boolean;
  strictVerificationRequired?: boolean;
  queued?: boolean;
  queueId?: string;
  errorSummary?: string;
  costUsd: number;
  inputTokens?: number;
  outputTokens?: number;
  cached?: boolean;
  toolCalls?: OpenAiToolCall[];
  attempts: Array<{
    provider: ProviderId;
    model: string;
    keyId: string;
    ok: boolean;
    error?: string;
  }>;
}

export interface ProviderCallParams {
  provider: ProviderId;
  model: string;
  apiKey: string;
  prompt: string;
  systemInstruction?: string;
  ollamaUrl: string;
  ollamaNumCtx?: number;
  ollamaKeepAlive?: string;
  preset?: ExecutionPreset;
  images?: InlineMediaInput[];
  audio?: InlineMediaInput;
  tools?: OpenAiToolDefinition[];
  toolChoice?: unknown;
  responseMimeType?: string;
  jsonSchema?: Record<string, unknown>;
  jsonMode?: boolean;
  onChunk?: (delta: string) => void;
}

export interface ProviderCallOutput {
  text: string;
  inputTokens: number;
  outputTokens: number;
  headers?: Headers;
  toolCalls?: OpenAiToolCall[];
}

export interface RouterDependencies {
  callProvider?: (params: ProviderCallParams) => Promise<ProviderCallOutput>;
  sleep?: (ms: number) => Promise<void>;
  resolveSecret?: (keyId: string) => string;
}

export function selectModelForProvider(
  provider: ProviderId,
  complexity: 'simple' | 'complex',
  state: NovaSwarmState,
  explicitModel?: string
): string {
  if (explicitModel) {
    if (provider === 'gemini' && explicitModel.startsWith('gemini-')) return explicitModel;
    if (provider === 'openai' && /^(gpt-|o1|o3|o4)/.test(explicitModel)) return explicitModel;
    if (provider === 'anthropic' && explicitModel.startsWith('claude-')) return explicitModel;
    if (provider === 'openrouter' && explicitModel.includes('/')) return explicitModel;
    if (
      provider === 'bedrock' &&
      /^(us\.|eu\.|ap\.)?(amazon|anthropic|meta|mistral|cohere|deepseek)\./.test(explicitModel)
    ) {
      return explicitModel;
    }
    if (provider === 'ollama') return explicitModel;
  }
  const manual = state.settings.manualModelPriority[provider];
  if (manual && manual.length > 0) {
    return manual[0];
  }
  if (provider === 'ollama') {
    return state.settings.ollamaModel;
  }
  const providerModels = state.discoveredModels.filter((m) => m.provider === provider);
  if (providerModels.length > 0) {
    if (complexity === 'simple' && state.settings.autoTaskRouting) {
      const freeOrBudget =
        providerModels.find((m) => m.isFree) ||
        providerModels.find((m) => m.tier === 'budget') ||
        providerModels[0];
      return freeOrBudget.id;
    }
    const flagship =
      providerModels.find((m) => m.tier === 'flagship' || m.tier === 'standard') ||
      providerModels[0];
    return flagship.id;
  }

  return '';
}

export async function defaultCallProvider(params: ProviderCallParams): Promise<ProviderCallOutput> {
  const temperature = params.preset === 'precise' ? 0.1 : params.preset === 'deep' ? 0.45 : 0.7;

  if (params.provider === 'gemini') {
    if (!params.model) {
      throw new Error(
        'Nincs felfedezett Gemini modell ehhez a kulcshoz — futtasd a Modellfelderítést!'
      );
    }
    const ai = new GoogleGenAI({
      apiKey: params.apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const parts: Array<Record<string, unknown>> = [{ text: params.prompt }];
    if (params.images) {
      for (const img of params.images) {
        parts.push({ inlineData: { mimeType: img.mimeType, data: img.dataBase64 } });
      }
    }
    if (params.audio) {
      parts.push({
        inlineData: { mimeType: params.audio.mimeType, data: params.audio.dataBase64 },
      });
    }
    const config: Record<string, unknown> = { temperature };
    if (params.systemInstruction) {
      config.systemInstruction = params.systemInstruction;
    }
    if (params.preset === 'deep' && /gemini-(2\.5|3|4)/i.test(params.model)) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
    } else if (params.preset === 'fast' && /gemini-(2\.5|3|4)/i.test(params.model)) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    if (params.tools && params.tools.length > 0) {
      config.tools = [
        {
          functionDeclarations: params.tools.map((t) => ({
            name: t.function.name,
            description: t.function.description || '',
            parametersJsonSchema: t.function.parameters || { type: 'object', properties: {} },
          })),
        },
      ];
    }
    if (params.responseMimeType || params.jsonMode) {
      config.responseMimeType = params.responseMimeType || 'application/json';
    }
    if (params.jsonSchema) {
      config.responseJsonSchema = params.jsonSchema;
    }

    if (params.onChunk && (!params.tools || params.tools.length === 0)) {
      const stream = await ai.models.generateContentStream({
        model: params.model,
        contents: parts.length === 1 ? params.prompt : [{ role: 'user', parts }],
        config,
      });
      let acc = '';
      for await (const chunk of stream) {
        if (chunk.text) {
          acc += chunk.text;
          params.onChunk(chunk.text);
        }
      }
      return {
        text: acc,
        inputTokens: estimateTokens(params.prompt),
        outputTokens: estimateTokens(acc),
      };
    }

    const response = await ai.models.generateContent({
      model: params.model,
      contents: parts.length === 1 ? params.prompt : [{ role: 'user', parts }],
      config,
    });

    const fnCalls = response.functionCalls?.map((fc, idx) => ({
      id: `call_gem_${crypto.randomUUID().slice(0, 8)}_${idx}`,
      type: 'function' as const,
      function: {
        name: fc.name || 'tool',
        arguments: JSON.stringify(fc.args ?? {}),
      },
    }));

    if (params.onChunk && response.text) {
      params.onChunk(response.text);
    }

    return {
      text: response.text ?? '',
      inputTokens: response.usageMetadata?.promptTokenCount ?? estimateTokens(params.prompt),
      outputTokens:
        response.usageMetadata?.candidatesTokenCount ?? estimateTokens(response.text ?? ''),
      toolCalls: fnCalls && fnCalls.length > 0 ? fnCalls : undefined,
    };
  }

  if (params.provider === 'ollama') {
    const userMsg: Record<string, unknown> = { role: 'user', content: params.prompt };
    if (params.images && params.images.length > 0) {
      userMsg.images = params.images.map((i) => i.dataBase64);
    }
    const useStream = Boolean(params.onChunk && (!params.tools || params.tools.length === 0));
    const res = await __routerOllamaFetch(`${params.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: params.model,
        stream: useStream,
        keep_alive: params.ollamaKeepAlive || '5m',
        options: {
          num_ctx: params.ollamaNumCtx || 2048,
          temperature,
        },
        messages: [
          ...(params.systemInstruction
            ? [{ role: 'system', content: params.systemInstruction }]
            : []),
          userMsg,
        ],
        ...(params.jsonMode || params.responseMimeType === 'application/json'
          ? { format: 'json' }
          : {}),
        ...(params.tools && params.tools.length > 0 ? { tools: params.tools } : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }

    if (useStream && res.body && params.onChunk) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const obj = JSON.parse(line) as { message?: { content?: string } };
            if (obj.message?.content) {
              acc += obj.message.content;
              params.onChunk(obj.message.content);
            }
          } catch {
            // partial JSON line
          }
        }
      }
      return {
        text: acc,
        inputTokens: estimateTokens(params.prompt),
        outputTokens: estimateTokens(acc),
        headers: res.headers,
      };
    }

    const data = (await res.json()) as {
      message?: {
        content?: string;
        tool_calls?: Array<{ function?: { name?: string; arguments?: unknown } }>;
      };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    const ollamaCalls = data.message?.tool_calls?.map((tc, idx) => ({
      id: `call_oll_${crypto.randomUUID().slice(0, 8)}_${idx}`,
      type: 'function' as const,
      function: {
        name: tc.function?.name || 'tool',
        arguments:
          typeof tc.function?.arguments === 'string'
            ? tc.function.arguments
            : JSON.stringify(tc.function?.arguments ?? {}),
      },
    }));
    const textOut = data.message?.content ?? '';
    if (params.onChunk && textOut) params.onChunk(textOut);
    return {
      text: textOut,
      inputTokens: data.prompt_eval_count ?? estimateTokens(params.prompt),
      outputTokens: data.eval_count ?? 100,
      headers: res.headers,
      toolCalls: ollamaCalls && ollamaCalls.length > 0 ? ollamaCalls : undefined,
    };
  }

  if (params.provider === 'openrouter' || params.provider === 'openai') {
    if (!params.model) {
      throw new Error(
        `Nincs felfedezett ${params.provider} modell ehhez a kulcshoz — futtasd a Modellfelderítést!`
      );
    }
    const url =
      params.provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
    const userContent: unknown =
      params.images && params.images.length > 0
        ? [
            { type: 'text', text: params.prompt },
            ...params.images.map((img) => ({
              type: 'image_url',
              image_url: { url: `data:${img.mimeType};base64,${img.dataBase64}` },
            })),
          ]
        : params.prompt;

    const useStream = Boolean(params.onChunk && (!params.tools || params.tools.length === 0));
    const payload: Record<string, unknown> = {
      model: params.model,
      temperature,
      stream: useStream,
      messages: [
        ...(params.systemInstruction
          ? [{ role: 'system', content: params.systemInstruction }]
          : []),
        { role: 'user', content: userContent },
      ],
    };
    if (params.tools && params.tools.length > 0) {
      payload.tools = params.tools;
      if (params.toolChoice !== undefined) {
        payload.tool_choice = params.toolChoice;
      }
    }

    const res = await __routerCloudFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }

    if (useStream && res.body && params.onChunk) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          const clean = line.replace(/^data:\s*/, '').trim();
          if (!clean || clean === '[DONE]') continue;
          try {
            const parsed = JSON.parse(clean) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              acc += delta;
              params.onChunk(delta);
            }
          } catch {
            // partial
          }
        }
      }
      return {
        text: acc,
        inputTokens: estimateTokens(params.prompt),
        outputTokens: estimateTokens(acc),
        headers: res.headers,
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: OpenAiToolCall[];
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const msg = data.choices?.[0]?.message;
    const textOut = msg?.content ?? '';
    if (params.onChunk && textOut) params.onChunk(textOut);
    return {
      text: textOut,
      inputTokens: data.usage?.prompt_tokens ?? estimateTokens(params.prompt),
      outputTokens: data.usage?.completion_tokens ?? 100,
      headers: res.headers,
      toolCalls: msg?.tool_calls && msg.tool_calls.length > 0 ? msg.tool_calls : undefined,
    };
  }

  if (params.provider === 'bedrock') {
    const rawModelId = params.model || 'amazon.nova-lite-v1:0';
    const { region, apiKey } = parseBedrockKeyAndRegion(params.apiKey);
    const modelId = normalizeBedrockModelId(rawModelId, region);
    const url = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`;
    const bedrockPayload: Record<string, unknown> = {
      messages: [
        {
          role: 'user',
          content: [{ text: params.prompt }],
        },
      ],
      inferenceConfig: {
        maxTokens: 2048,
        temperature,
      },
    };
    if (params.systemInstruction) {
      bedrockPayload.system = [{ text: params.systemInstruction }];
    }

    const res = await __routerCloudFetch(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(bedrockPayload),
      },
      buildBedrockAllowedHosts(region)
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as {
      output?: { message?: { content?: Array<{ text?: string }> } };
      usage?: { inputTokens?: number; outputTokens?: number };
    };
    const textOut = (data.output?.message?.content || [])
      .filter((c) => typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n');
    if (params.onChunk && textOut) params.onChunk(textOut);
    return {
      text: textOut,
      inputTokens: data.usage?.inputTokens ?? estimateTokens(params.prompt),
      outputTokens: data.usage?.outputTokens ?? estimateTokens(textOut),
      headers: res.headers,
    };
  }

  // Anthropic
  if (!params.model) {
    throw new Error(
      'Nincs felfedezett Anthropic modell ehhez a kulcshoz — futtasd a Modellfelderítést!'
    );
  }
  const anthropicContent: unknown =
    params.images && params.images.length > 0
      ? [
          ...params.images.map((img) => ({
            type: 'image',
            source: { type: 'base64', media_type: img.mimeType, data: img.dataBase64 },
          })),
          { type: 'text', text: params.prompt },
        ]
      : params.prompt;

  const anthropicPayload: Record<string, unknown> = {
    model: params.model,
    max_tokens: 2048,
    temperature,
    system: params.systemInstruction,
    messages: [{ role: 'user', content: anthropicContent }],
  };
  if (params.tools && params.tools.length > 0) {
    anthropicPayload.tools = params.tools.map((t) => ({
      name: t.function.name,
      description: t.function.description || '',
      input_schema: t.function.parameters || { type: 'object', properties: {} },
    }));
  }

  const res = await __routerCloudFetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(anthropicPayload),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string; id?: string; name?: string; input?: unknown }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const textOut = (data.content || [])
    .filter((c) => typeof c.text === 'string')
    .map((c) => c.text)
    .join('\n');
  if (params.onChunk && textOut) params.onChunk(textOut);
  const toolUseCalls = (data.content || [])
    .filter((c) => c.type === 'tool_use' && c.name)
    .map((c, idx) => ({
      id: c.id || `call_ant_${idx}`,
      type: 'function' as const,
      function: {
        name: c.name!,
        arguments: JSON.stringify(c.input ?? {}),
      },
    }));

  return {
    text: textOut,
    inputTokens: data.usage?.input_tokens ?? estimateTokens(params.prompt),
    outputTokens: data.usage?.output_tokens ?? 100,
    headers: res.headers,
    toolCalls: toolUseCalls.length > 0 ? toolUseCalls : undefined,
  };
}

function appendRoutedCallLog(entry: Omit<RoutedCallLogEntry, 'id' | 'timestamp'>): void {
  const full: RoutedCallLogEntry = {
    id: `rcl-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  updateState((s) => {
    s.routedCallLogs = s.routedCallLogs || [];
    s.routedCallLogs.unshift(full);
    s.routedCallLogs = s.routedCallLogs.slice(0, 100);
  });
}

/** Feedback loop: reward or penalize models based on downstream verification outcome */
export function reportModelVerificationOutcome(
  provider: ProviderId,
  modelId: string,
  keyId: string,
  passed: boolean
): void {
  updateState((s) => {
    s.keyModelMatrix = s.keyModelMatrix || [];
    const target = s.keyModelMatrix.find(
      (m) => m.provider === provider && m.modelId === modelId && (keyId ? m.keyId === keyId : true)
    );
    if (target) {
      if (passed) target.verificationPassCount = (target.verificationPassCount || 0) + 1;
      else target.verificationFailCount = (target.verificationFailCount || 0) + 1;
    }
  });
}

export async function computeOllamaEmbedding(
  text: string,
  settingsOverride?: Settings,
  fetchImpl: typeof fetch = fetch
): Promise<number[] | null> {
  const s = settingsOverride ?? getState().settings;
  if (s.embeddingMode !== 'ollama') return null;
  const model = s.ollamaEmbeddingModel?.trim() || 'nomic-embed-text';
  const baseUrl = resolveEffectiveOllamaUrl().replace(/\/$/, '');
  const t0 = Date.now();

  const tryEmbed = async (): Promise<number[] | null> => {
    try {
      const res = await fetchImpl(`${baseUrl}/api/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, input: text }),
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        const data = (await res.json()) as { embeddings?: number[][]; embedding?: number[] };
        if (Array.isArray(data.embeddings?.[0]) && data.embeddings[0].length > 0) {
          return data.embeddings[0];
        }
        if (Array.isArray(data.embedding) && data.embedding.length > 0) {
          return data.embedding;
        }
      }
    } catch {
      // Fallback to legacy endpoint
    }
    try {
      const legacyRes = await fetchImpl(`${baseUrl}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt: text }),
        signal: AbortSignal.timeout(2500),
      });
      if (!legacyRes.ok) return null;
      const data = (await legacyRes.json()) as { embedding?: number[] };
      return Array.isArray(data.embedding) && data.embedding.length > 0 ? data.embedding : null;
    } catch {
      return null;
    }
  };

  const vec = await withOllamaMutex(tryEmbed);
  appendRoutedCallLog({
    taskType: 'embedding',
    provider: 'ollama',
    modelId: model,
    keyId: 'local-ollama',
    keyLabel: 'Helyi Ollama',
    maskedKey: 'local',
    switchReason: 'beágyazás (router)',
    degradedMode: false,
    strictVerificationRequired: false,
    latencyMs: Math.max(1, Date.now() - t0),
    inputTokens: estimateTokens(text),
    outputTokens: 0,
    costUsd: 0,
    ok: vec !== null,
  });
  return vec;
}

/** Pick an enabled cloud key for media/transcription tasks with least-loaded rotation */
function selectCloudKeyForMedia(
  provider: ProviderId
): { entry: ProviderKeyEntry; secret: string } | null {
  const state = getState();
  const pool = state.settings.providerKeys[provider] || [];
  const candidates = selectLeastLoadedKeysForModel({
    provider,
    modelId: '',
    keys: pool,
    matrix: state.keyModelMatrix || [],
    concurrencyMap: activeKeyConcurrency,
    rpmUsageMap: keyRpmUsage,
    tpmUsageMap: keyTpmUsage,
    cursor: keyCursors[provider],
  });
  for (const c of candidates) {
    const secret = resolveEffectiveKeySecret(c.key.id);
    if (secret) {
      keyCursors[provider] = (keyCursors[provider] + 1) % Math.max(1, pool.length);
      return { entry: c.key, secret };
    }
  }
  return null;
}

/** Ú4: Real Image Generation via Gemini routed through central router pipeline */
export async function generateImageArtifactWithGemini(params: {
  prompt: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  agentId?: string;
}): Promise<MediaArtifact> {
  const picked = selectCloudKeyForMedia('gemini');
  if (!picked) {
    throw new Error('Képgeneráláshoz legalább egy aktív, nem kimerült Gemini API kulcs szükséges.');
  }

  const imageModelCandidates = getState().discoveredModels.filter(
    (m) => m.provider === 'gemini' && /image/i.test(m.id)
  );
  const chosenModel = imageModelCandidates[0]?.id || 'gemini-2.5-flash-image';

  const t0 = Date.now();
  acquireKeySlot(picked.entry.id);
  try {
    const ai = new GoogleGenAI({
      apiKey: picked.secret,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const response = await ai.models.generateContent({
      model: chosenModel,
      contents: params.prompt,
      config: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: {
          aspectRatio: params.aspectRatio || '1:1',
        },
      },
    });

    const candidates = response.candidates || [];
    let mimeType = 'image/png';
    let b64 = '';
    for (const c of candidates) {
      for (const part of c.content?.parts || []) {
        if (part.inlineData?.data) {
          b64 = part.inlineData.data;
          mimeType = part.inlineData.mimeType || 'image/png';
          break;
        }
      }
      if (b64) break;
    }

    if (!b64) {
      throw new Error(
        'A Gemini képgeneráló modell nem adott vissza képadatot (ellenőrizd a jogosultságot vagy promptot).'
      );
    }

    recordKeyUsage('gemini', picked.entry.id, chosenModel, estimateTokens(params.prompt));
    appendRoutedCallLog({
      taskType: 'vision',
      provider: 'gemini',
      modelId: chosenModel,
      keyId: picked.entry.id,
      keyLabel: picked.entry.label,
      maskedKey: picked.entry.maskedKey,
      projectId: picked.entry.projectId,
      agentId: params.agentId,
      switchReason: 'képgenerálás (router)',
      degradedMode: false,
      strictVerificationRequired: false,
      latencyMs: Math.max(1, Date.now() - t0),
      inputTokens: estimateTokens(params.prompt),
      outputTokens: 256,
      costUsd: 0,
      ok: true,
    });

    const artifact: MediaArtifact = {
      id: `art-img-${crypto.randomUUID().slice(0, 8)}`,
      kind: 'image',
      title: params.prompt.slice(0, 64),
      mimeType,
      urlOrContent: `data:${mimeType};base64,${b64}`,
      agentId: params.agentId,
      createdAt: new Date().toISOString(),
    };

    updateState((s) => {
      s.artifacts.unshift(artifact);
      s.artifacts = s.artifacts.slice(0, 50);
    });

    appendAuditLog({
      type: 'action',
      sourceAgentId: params.agentId || 'media-studio',
      sourceAgentName: 'Képstúdió',
      message: `Kép generálva (${chosenModel}): "${params.prompt.slice(0, 60)}"`,
      verifiedExecution: true,
    });

    return artifact;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const classified = classifyProviderError(msg);
    if (classified.kind === 'auth_invalid') {
      updateProviderKeyConfig('gemini', picked.entry.id, { enabled: false });
    }
    appendRoutedCallLog({
      taskType: 'vision',
      provider: 'gemini',
      modelId: chosenModel,
      keyId: picked.entry.id,
      keyLabel: picked.entry.label,
      maskedKey: picked.entry.maskedKey,
      projectId: picked.entry.projectId,
      agentId: params.agentId,
      switchReason: classified.reason,
      degradedMode: false,
      strictVerificationRequired: false,
      latencyMs: Math.max(1, Date.now() - t0),
      inputTokens: estimateTokens(params.prompt),
      outputTokens: 0,
      costUsd: 0,
      ok: false,
      error: msg.slice(0, 180),
    });
    throw err;
  } finally {
    releaseKeySlot(picked.entry.id);
  }
}

/** Ú5: Speech-to-Text via local whisper-cli / whisper binary first, then Gemini audio routed centrally */
export async function transcribeAudioBuffer(params: {
  dataBase64: string;
  mimeType: string;
}): Promise<{ text: string; engine: string }> {
  const buf = Buffer.from(params.dataBase64, 'base64');

  // 1. Probe local whisper binary for zero-cost offline transcription
  for (const bin of ['whisper-cli', 'whisper']) {
    try {
      const which = execFileSync('which', [bin], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (which) {
        const ext = params.mimeType.includes('wav')
          ? '.wav'
          : params.mimeType.includes('ogg')
            ? '.ogg'
            : '.webm';
        const tmpFile = path.join(os.tmpdir(), `ns-audio-${Date.now()}${ext}`);
        fs.writeFileSync(tmpFile, buf);
        try {
          const out = spawnSync(which, [tmpFile, '--output_format', 'txt'], {
            encoding: 'utf8',
            timeout: 25000,
          });
          if (out.status === 0 && out.stdout?.trim()) {
            return { text: out.stdout.trim(), engine: `local:${bin}` };
          }
        } finally {
          if (fs.existsSync(tmpFile)) fs.rmSync(tmpFile, { force: true });
        }
      }
    } catch {
      // try next
    }
  }

  // 2. Fallback to Gemini cloud multimodal transcription through router pool
  const picked = selectCloudKeyForMedia('gemini');
  if (!picked) {
    throw new Error(
      'Sem lokális whisper bináris, sem aktív Gemini API kulcs nem érhető el a hangátíráshoz.'
    );
  }
  const audioModelCandidates = getState().discoveredModels.filter(
    (m) => m.provider === 'gemini' && (m.capabilities?.audio || /flash/i.test(m.id))
  );
  const chosenModel = audioModelCandidates[0]?.id || 'gemini-2.5-flash';
  const t0 = Date.now();
  acquireKeySlot(picked.entry.id);
  try {
    const ai = new GoogleGenAI({
      apiKey: picked.secret,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: chosenModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Írd le pontosan szó szerint a hangfelvételt magyarul vagy az elhangzott nyelven. Csak a szöveget add vissza.',
            },
            { inlineData: { mimeType: params.mimeType || 'audio/webm', data: params.dataBase64 } },
          ],
        },
      ],
    });
    const outText = (response.text || '').trim();
    recordKeyUsage('gemini', picked.entry.id, chosenModel, estimateTokens(outText));
    appendRoutedCallLog({
      taskType: 'audio',
      provider: 'gemini',
      modelId: chosenModel,
      keyId: picked.entry.id,
      keyLabel: picked.entry.label,
      maskedKey: picked.entry.maskedKey,
      projectId: picked.entry.projectId,
      switchReason: 'hangátírás (router)',
      degradedMode: false,
      strictVerificationRequired: false,
      latencyMs: Math.max(1, Date.now() - t0),
      inputTokens: 128,
      outputTokens: estimateTokens(outText),
      costUsd: 0,
      ok: true,
    });
    return {
      text: outText,
      engine: chosenModel,
    };
  } finally {
    releaseKeySlot(picked.entry.id);
  }
}

/** F142: Vision alt-text & image caption strictly centralized inside router.ts (local Ollama vision first, optional cloud fallback) */
export async function describeImageWithVisionRouter(params: {
  imageBase64: string;
  mimeType: string;
  prompt?: string;
  allowCloudFallback?: boolean;
}): Promise<{
  altText: string;
  detailedDescription: string;
  tags: string[];
  engine: string;
  localOnly: boolean;
}> {
  const s = getState();
  const visionPrompt =
    params.prompt?.trim() ||
    'Adj egy rövid magyar akadálymentesítési alt-szöveget (1 mondat), majd 2-3 mondatos részletes leírást és vesszővel elválasztott címkéket a képről.';

  const visionModel = s.settings.ollamaVisionModel?.trim();
  const ollamaEndpoint = (s.settings.ollamaUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');

  // 1. Try local Ollama multimodal vision endpoint when configured
  if (visionModel) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const r = await __routerOllamaFetch(`${ollamaEndpoint}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: visionModel,
          prompt: visionPrompt,
          images: [params.imageBase64],
          stream: false,
        }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (r.ok) {
        const d = (await r.json()) as { response?: string };
        const raw = (d.response || '').trim();
        if (raw) {
          const lines = raw
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          const altText = lines[0]?.slice(0, 140) || raw.slice(0, 140);
          return {
            altText,
            detailedDescription: raw,
            tags: ['helyi-vision', visionModel],
            engine: `ollama:${visionModel}`,
            localOnly: true,
          };
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  // 2. Optional Gemini multimodal fallback strictly via router pool
  if (params.allowCloudFallback) {
    const picked = selectCloudKeyForMedia('gemini');
    if (picked) {
      const chosenModel = 'gemini-2.5-flash';
      acquireKeySlot(picked.entry.id);
      try {
        const ai = new GoogleGenAI({
          apiKey: picked.secret,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const response = await ai.models.generateContent({
          model: chosenModel,
          contents: [
            {
              role: 'user',
              parts: [
                { text: visionPrompt },
                {
                  inlineData: {
                    mimeType: params.mimeType || 'image/png',
                    data: params.imageBase64,
                  },
                },
              ],
            },
          ],
        });
        const raw = (response.text || '').trim();
        if (raw) {
          recordKeyUsage('gemini', picked.entry.id, chosenModel, estimateTokens(raw));
          const firstLine = raw.split(/\r?\n/)[0] || raw;
          return {
            altText: firstLine.slice(0, 140),
            detailedDescription: raw,
            tags: ['gemini-vision', 'multimodal'],
            engine: chosenModel,
            localOnly: false,
          };
        }
      } finally {
        releaseKeySlot(picked.entry.id);
      }
    }
  }

  throw new Error(
    'Sem aktív helyi Ollama vision modell, sem felhős tartalék nem adott képleírást.'
  );
}

export function getModelRankingsPreview(
  taskType: TaskType = 'simple_fast'
): RankedModelCandidate[] {
  const s = getState();
  return rankModelsForTask({
    state: s,
    taskType,
    estimatedPromptTokens: 200,
  }).slice(0, 15);
}

export function getLlmQueueStatus(): QueuedRequestSummary[] {
  return [...(getState().queuedLlmRequests || [])];
}

export async function processLlmRequestQueueTick(deps: RouterDependencies = {}): Promise<{
  processed: number;
  completed: number;
  remaining: number;
}> {
  if (pendingLlmQueue.length === 0) {
    return { processed: 0, completed: 0, remaining: getState().queuedLlmRequests?.length || 0 };
  }

  let processed = 0;
  let completed = 0;
  const nowMs = Date.now();
  const snapshot = [...pendingLlmQueue];

  for (const job of snapshot) {
    if (job.summary.readyAt && Date.parse(job.summary.readyAt) > nowMs) continue;
    processed += 1;
    job.summary.status = 'processing';
    job.summary.attempts += 1;
    updateState((s) => {
      const ref = s.queuedLlmRequests?.find((q) => q.id === job.summary.id);
      if (ref) {
        ref.status = 'processing';
        ref.attempts = job.summary.attempts;
      }
    });

    const res = await invokeWithFailoverInternal(
      { ...job.req, bypassCache: true },
      deps,
      undefined,
      true
    );
    if (!res.queued) {
      completed += 1;
      const idx = pendingLlmQueue.findIndex((x) => x.summary.id === job.summary.id);
      if (idx >= 0) pendingLlmQueue.splice(idx, 1);
      updateState((s) => {
        s.queuedLlmRequests = (s.queuedLlmRequests || []).filter((q) => q.id !== job.summary.id);
      });
      appendAuditLog({
        type: 'system',
        sourceAgentId: 'smart-router',
        sourceAgentName: 'AI Router Sor',
        message: `Sorban álló kérés automatikusan lefutott (${res.provider}/${res.model || 'local'}, ${job.summary.id}).`,
        verifiedExecution: true,
      });
    } else {
      job.summary.status = 'queued';
      job.summary.readyAt = new Date(Date.now() + 15_000).toISOString();
      updateState((s) => {
        const ref = s.queuedLlmRequests?.find((q) => q.id === job.summary.id);
        if (ref) {
          ref.status = 'queued';
          ref.readyAt = job.summary.readyAt;
          ref.lastReason = res.errorSummary || ref.lastReason;
        }
      });
    }
  }

  return {
    processed,
    completed,
    remaining: pendingLlmQueue.length,
  };
}

export async function invokeStreamWithFailover(
  req: LlmInvokeRequest,
  onChunk: (delta: string) => void,
  deps: RouterDependencies = {}
): Promise<LlmInvokeResult> {
  return invokeWithFailoverInternal(req, deps, onChunk);
}

export async function invokeWithFailover(
  req: LlmInvokeRequest,
  deps: RouterDependencies = {}
): Promise<LlmInvokeResult> {
  return invokeWithFailoverInternal(req, deps, undefined);
}

function findEarliestReadyAtIso(state: NovaSwarmState): string {
  const futureTimestamps: number[] = [];
  const nowMs = Date.now();
  for (const p of Object.keys(state.settings.providerKeys) as ProviderId[]) {
    for (const k of state.settings.providerKeys[p] || []) {
      if (!k.enabled) continue;
      if (k.cooldownUntil) {
        const ms = Date.parse(k.cooldownUntil);
        if (ms > nowMs) futureTimestamps.push(ms);
      }
      if (k.dailyExhaustedUntil) {
        const ms = Date.parse(k.dailyExhaustedUntil);
        if (ms > nowMs) futureTimestamps.push(ms);
      }
    }
  }
  for (const m of state.keyModelMatrix || []) {
    const ms = Date.parse(m.cooldownUntil || m.resetAt || '');
    if (ms > nowMs) futureTimestamps.push(ms);
  }
  const earliest = futureTimestamps.length > 0 ? Math.min(...futureTimestamps) : nowMs + 30_000;
  return new Date(earliest).toISOString();
}

async function invokeWithFailoverInternal(
  req: LlmInvokeRequest,
  deps: RouterDependencies = {},
  onChunk?: (delta: string) => void,
  fromQueueRetry = false
): Promise<LlmInvokeResult> {
  const state = getState();
  const callProvider = deps.callProvider ?? defaultCallProvider;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const resolveSecret = deps.resolveSecret ?? resolveEffectiveKeySecret;

  const effectivePreset = req.preset ?? state.settings.defaultPreset ?? 'fast';
  const taskType = classifyTaskType({
    prompt: req.prompt,
    systemInstruction: req.systemInstruction,
    complexity: req.complexity,
    taskType: req.taskType,
    hasImages: Boolean(req.images && req.images.length > 0),
    hasAudio: Boolean(req.audio),
    hasTools: Boolean(req.tools && req.tools.length > 0),
  });

  // Input Guardrails
  const inputGuard = evaluateGuardrails(req.prompt, 'input', state.settings);
  if (!inputGuard.ok) {
    updateState((s) => {
      s.gatewayAnalytics.guardrailsBlocked += 1;
    });
    appendAuditLog({
      type: 'gateway',
      sourceAgentId: req.agentId || 'guardrails',
      sourceAgentName: 'Gateway Guardrail',
      message: `Bemenet blokkolva guardrail szabály alapján: ${inputGuard.blockedRule}`,
      verifiedExecution: true,
    });
    throw new GuardrailBlockedError(
      inputGuard.blockedRule || 'policy',
      `Guardrail blokkolta a kérést (${inputGuard.blockedRule}).`
    );
  }

  // Per-Agent Daily Budget check
  if (req.agentId) {
    const ag = state.agents.find((a) => a.id === req.agentId);
    if (
      ag &&
      ag.dailyBudgetUsd &&
      ag.dailyBudgetUsd > 0 &&
      (ag.dailySpendUsd ?? 0) >= ag.dailyBudgetUsd
    ) {
      throw new Error(
        `Az ágens (${ag.name}) napi költségkerete elérve ($${(ag.dailySpendUsd ?? 0).toFixed(4)} / $${ag.dailyBudgetUsd.toFixed(2)}). Kérj tulajdonosi jóváhagyással keretemelést a Szolgáltatók és költségek / Jóváhagyások panelen.`
      );
    }
  }

  // Enforce Global Daily Cost Limit (Failover to Local Ollama + Exception Alert)
  let forceOllama = state.settings.ollamaOnlyMode;
  if (state.settings.dailyCostLimitEnabled) {
    const ratio = state.settings.dailySpendUsd / Math.max(0.01, state.settings.dailyCostLimitUsd);
    const shouldFallback =
      state.settings.totalAutonomyEnabled ||
      state.settings.dailyCloudCostFallbackToOllama !== false ||
      state.settings.softDowngradeOnBudget;
    if (ratio >= 1.0) {
      if (shouldFallback && !state.settings.ollamaOnlyMode) {
        forceOllama = true;
        appendAuditLog({
          type: 'security',
          sourceAgentId: 'budget-guard',
          sourceAgentName: 'Költséglimit Őr',
          message: `Napi felhő költséglimit elérve ($${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}) — automatikus átállás lokális Ollama-ra.`,
          verifiedExecution: true,
        });
        const budgetAlertKey = `budget-fallback-${state.settings.dailySpendDate}`;
        if (
          !(state.autonomyDecisions || []).some(
            (d) => d.category === 'budget_failover' && d.decision.includes(budgetAlertKey)
          )
        ) {
          try {
            const ta = await import('../security/totalAutonomy');
            ta.recordAutonomyDecision({
              agentId: 'budget-guard',
              category: 'budget_failover',
              decision: `Automatikus átállás lokális Ollama-ra (${budgetAlertKey})`,
              rationale: `Napi felhő költés ($${state.settings.dailySpendUsd.toFixed(4)}) elérte a keretet ($${state.settings.dailyCostLimitUsd.toFixed(2)}).`,
              rejectedAlternatives: ['További fizetős felhős API hívások indítása'],
              outcome: 'applied',
              highImpact: true,
            });
            await ta.notifyExceptionToTelegram(
              `[Költséglimit Failover] Napi felhő keret elérve ($${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}). A rendszer automatikusan helyi Ollama-ra váltott.`,
              true
            );
          } catch {
            // non-fatal alert/log failure
          }
        }
      } else if (!state.settings.ollamaOnlyMode) {
        forceOllama = true;
      }
    } else if (ratio >= 0.85) {
      forceOllama = true;
      const pct = Math.round(ratio * 100);
      appendAuditLog({
        type: 'system',
        sourceAgentId: 'budget-guard',
        sourceAgentName: 'Költséglimit Őr',
        message: `Napi költséglimit közelében (${pct}%) — automatikus átállás lokális Ollama modellre.`,
      });
      const warnKey = `budget-warn-${state.settings.dailySpendDate}`;
      if (
        !(state.autonomyDecisions || []).some(
          (d) => d.category === 'budget_failover' && d.decision.includes(warnKey)
        )
      ) {
        try {
          const ta = await import('../security/totalAutonomy');
          ta.recordAutonomyDecision({
            agentId: 'budget-guard',
            category: 'budget_failover',
            decision: `Költségkeret figyelmeztetés (${warnKey})`,
            rationale: `Napi felhő költés ($${state.settings.dailySpendUsd.toFixed(4)}) elérte a keret ${pct}%-át ($${state.settings.dailyCostLimitUsd.toFixed(2)}).`,
            rejectedAlternatives: ['További fizetős hívás jelzés nélkül'],
            outcome: 'applied',
            highImpact: false,
          });
          await ta.notifyExceptionToTelegram(
            `[Költségkeret Figyelmeztetés] A napi AI költés elérte a keret ${pct}%-át ($${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}, hátralévő: $${Math.max(0, state.settings.dailyCostLimitUsd - state.settings.dailySpendUsd).toFixed(4)}).`,
            true
          );
        } catch {
          // non-fatal alert failure
        }
      }
    }
  }

  const recordProviderHealth = (
    provider: ProviderId,
    ok: boolean,
    latencyMs: number,
    outputTokens = 0,
    ttftMs?: number
  ) => {
    updateState((s) => {
      s.gatewayAnalytics.providerHealth =
        s.gatewayAnalytics.providerHealth ||
        ({} as NonNullable<typeof s.gatewayAnalytics.providerHealth>);
      const curr = s.gatewayAnalytics.providerHealth[provider] || {
        provider,
        totalCalls: 0,
        failedCalls: 0,
        avgLatencyMs: 0,
        lastLatencyMs: null,
        circuitState: 'closed' as const,
      };
      curr.totalCalls += 1;
      if (!ok) {
        curr.failedCalls += 1;
        curr.lastErrorAt = new Date().toISOString();
        curr.circuitState = curr.failedCalls >= 3 ? 'open' : 'half_open';
      } else {
        curr.lastLatencyMs = latencyMs;
        curr.circuitState = 'closed';
        const okCount = Math.max(1, curr.totalCalls - curr.failedCalls);
        curr.avgLatencyMs = Math.round((curr.avgLatencyMs * (okCount - 1) + latencyMs) / okCount);
        if (typeof ttftMs === 'number') {
          curr.avgTtftMs = Math.round(
            ((curr.avgTtftMs ?? ttftMs) * (okCount - 1) + ttftMs) / okCount
          );
        }
        if (outputTokens > 0 && latencyMs > 0) {
          const tps = Number(((outputTokens / latencyMs) * 1000).toFixed(1));
          curr.avgTokensPerSec = Number(
            (((curr.avgTokensPerSec ?? tps) * (okCount - 1) + tps) / okCount).toFixed(1)
          );
        }
      }
      s.gatewayAnalytics.providerHealth[provider] = curr;
    });
  };

  const agentRef = req.agentId ? state.agents.find((a) => a.id === req.agentId) : undefined;
  const effectivePreferredProvider = forceOllama
    ? 'ollama'
    : req.preferredProvider || agentRef?.providerId || undefined;
  const effectivePreferredModel = forceOllama
    ? state.settings.ollamaModel
    : req.preferredModel || agentRef?.modelId || undefined;

  const estimatedPromptTokens =
    estimateTokens(req.prompt) + estimateTokens(req.systemInstruction || '');
  const rankedModels = rankModelsForTask({
    state: forceOllama
      ? { ...state, settings: { ...state.settings, ollamaOnlyMode: true } }
      : state,
    taskType,
    estimatedPromptTokens,
    preferredProvider: effectivePreferredProvider,
    preferredModel: effectivePreferredModel,
    requiresVision: Boolean(req.images && req.images.length > 0),
    requiresAudio: Boolean(req.audio),
    requiresTools: Boolean(req.tools && req.tools.length > 0),
  });

  const allowCache =
    !onChunk &&
    state.settings.responseCacheEnabled &&
    !req.bypassCache &&
    (!req.images || req.images.length === 0) &&
    !req.audio &&
    (!req.tools || req.tools.length === 0);

  const primaryTop = rankedModels[0] || {
    provider: state.settings.primaryProvider,
    modelId: selectModelForProvider(
      state.settings.primaryProvider,
      req.complexity ?? 'simple',
      state,
      req.preferredModel
    ),
  };

  if (allowCache) {
    const cacheKey = makeCacheKey(
      primaryTop.provider,
      primaryTop.modelId,
      req.prompt,
      req.systemInstruction,
      effectivePreset
    );
    const cached = responseCache.get(cacheKey) || findSemanticCacheHit(req.prompt, effectivePreset);
    if (cached && cached.expiresAt > Date.now()) {
      updateState((s) => {
        s.gatewayAnalytics.cacheHits += 1;
        s.gatewayAnalytics.savedUsd = Number(
          (s.gatewayAnalytics.savedUsd + cached.estimatedCostUsd).toFixed(6)
        );
      });
      appendRoutedCallLog({
        taskType,
        provider: cached.provider,
        modelId: cached.model,
        keyId: 'cache-lru',
        keyLabel: 'LRU Cache',
        maskedKey: 'cache',
        agentId: req.agentId,
        switchReason: 'cache találat',
        degradedMode: false,
        strictVerificationRequired: false,
        cached: true,
        latencyMs: 1,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        ok: true,
      });
      return {
        text: cached.text,
        provider: cached.provider,
        model: cached.model,
        keyId: 'cache-lru',
        keyLabel: 'LRU Cache',
        taskType,
        switchReason: 'cache találat',
        degradedMode: false,
        strictVerificationRequired: false,
        costUsd: 0,
        cached: true,
        attempts: [
          { provider: cached.provider, model: cached.model, keyId: 'cache-lru', ok: true },
        ],
      };
    }
    updateState((s) => {
      s.gatewayAnalytics.cacheMisses += 1;
    });
  }

  const attempts: LlmInvokeResult['attempts'] = [];
  const failureSummaries: string[] = [];
  let switchReason = '';
  let sawCloudAttempt = false;

  // Iterate Model 1 (across all its least-loaded available keys) -> Model 2 (across all keys) -> ... -> Local Ollama fallback
  for (let mIdx = 0; mIdx < rankedModels.length; mIdx++) {
    const cand = rankedModels[mIdx];
    const provider = cand.provider;
    const model =
      cand.modelId ||
      selectModelForProvider(provider, req.complexity ?? 'simple', state, req.preferredModel);
    const pricing = classifyModelPricing(model, provider);
    const contextWin =
      provider === 'ollama'
        ? state.settings.ollamaNumCtx || 2048
        : cand.contextWindow || pricing.contextWindow;
    const diet = applyContextDiet(req.prompt, contextWin);

    if (provider === 'ollama') {
      const t0 = Date.now();
      const compactSys = buildCompactLocalSystemPrompt(
        req.systemInstruction,
        Boolean(state.settings.compactLocalPrompt)
      );
      const isDegradedFallback =
        sawCloudAttempt ||
        state.settings.primaryProvider !== 'ollama' ||
        Boolean(
          state.settings.dailyCostLimitEnabled &&
          state.settings.dailySpendUsd >= state.settings.dailyCostLimitUsd
        );
      const strictVerificationRequired = true;
      try {
        const res = await withOllamaMutex(() =>
          callProvider({
            provider: 'ollama',
            model,
            apiKey: '',
            prompt: diet.trimmedPrompt,
            systemInstruction: compactSys,
            ollamaUrl: resolveEffectiveOllamaUrl(state),
            ollamaNumCtx: state.settings.ollamaNumCtx,
            ollamaKeepAlive: state.settings.ollamaKeepAlive,
            preset: effectivePreset,
            images: req.images,
            audio: req.audio,
            tools: req.tools,
            toolChoice: req.toolChoice,
            responseMimeType: req.responseMimeType,
            jsonSchema: req.jsonSchema,
            jsonMode: req.jsonMode,
            onChunk,
          })
        );
        lastOllamaActivityMs = Date.now();
        const elapsed = Math.max(1, Date.now() - t0);
        recordProviderHealth(
          'ollama',
          true,
          elapsed,
          res.outputTokens ?? estimateTokens(res.text),
          elapsed
        );
        const outGuard = evaluateGuardrails(res.text, 'output', state.settings);
        attempts.push({ provider, model, keyId: 'local-ollama', ok: true });
        const reasonOut =
          switchReason ||
          (isDegradedFallback ? 'felhő kvóta kimerült -> helyi Ollama (degraded)' : cand.reason);
        appendRoutedCallLog({
          taskType,
          provider,
          modelId: model,
          keyId: 'local-ollama',
          keyLabel: 'Helyi Ollama',
          maskedKey: 'local',
          agentId: req.agentId,
          switchReason: reasonOut,
          degradedMode: isDegradedFallback,
          strictVerificationRequired,
          latencyMs: elapsed,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costUsd: 0,
          ok: true,
        });
        return {
          text: outGuard.sanitizedText,
          provider,
          model,
          keyId: 'local-ollama',
          keyLabel: 'Helyi Ollama',
          taskType,
          switchReason: reasonOut,
          degradedMode: isDegradedFallback,
          strictVerificationRequired,
          costUsd: 0,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          toolCalls: res.toolCalls,
          attempts,
        };
      } catch (err) {
        recordProviderHealth('ollama', false, Math.max(1, Date.now() - t0));
        const msg = err instanceof Error ? err.message : String(err);
        attempts.push({ provider, model, keyId: 'local-ollama', ok: false, error: msg });
        failureSummaries.push(`[ollama]: ${msg}`);
        switchReason = `ollama hiba -> következő jelölt`;
        continue;
      }
    }

    // Cloud provider: iterate least-loaded available keys for THIS model before switching to next model
    const currentSnapshot = getState();
    const pool = currentSnapshot.settings.providerKeys[provider] || [];
    const orderedKeyCandidates = selectLeastLoadedKeysForModel({
      provider,
      modelId: model,
      keys: pool,
      matrix: currentSnapshot.keyModelMatrix || [],
      concurrencyMap: activeKeyConcurrency,
      rpmUsageMap: keyRpmUsage,
      tpmUsageMap: keyTpmUsage,
      cursor: keyCursors[provider],
    });

    if (orderedKeyCandidates.length === 0) {
      if (pool.filter((k) => k.enabled).length === 0) {
        failureSummaries.push(`[${provider}]: nincs konfigurált aktív API kulcs`);
      } else {
        failureSummaries.push(
          `[${provider}/${model || 'auto'}]: minden kulcs pihenőn / napi limiten`
        );
      }
      continue;
    }

    keyCursors[provider] = (keyCursors[provider] + 1) % Math.max(1, pool.length);

    for (const keyCand of orderedKeyCandidates) {
      const secret = resolveSecret(keyCand.key.id);
      if (!secret) continue;
      if (!acquireKeySlot(keyCand.key.id)) {
        switchReason = `${keyCand.key.label} párhuzamossági sor teli`;
        continue;
      }

      sawCloudAttempt = true;
      let maxRetries5xx = 2;
      let attempt5xx = 0;

      try {
        while (true) {
          const t0 = Date.now();
          try {
            const callStartReason =
              keyCand.preemptivelyThrottled && orderedKeyCandidates.length > 1
                ? 'előrelátó teherelosztás (>=80% RPM/TPM)'
                : switchReason || cand.reason;

            const res = await callProvider({
              provider,
              model,
              apiKey: secret,
              prompt: diet.trimmedPrompt,
              systemInstruction: req.systemInstruction,
              ollamaUrl: currentSnapshot.settings.ollamaUrl,
              preset: effectivePreset,
              images: req.images,
              audio: req.audio,
              tools: req.tools,
              toolChoice: req.toolChoice,
              responseMimeType: req.responseMimeType,
              jsonSchema: req.jsonSchema,
              jsonMode: req.jsonMode,
              onChunk,
            });

            const latencyMs = Math.max(1, Date.now() - t0);
            recordProviderHealth(provider, true, latencyMs, res.outputTokens, latencyMs);
            recordKeyUsage(
              provider,
              keyCand.key.id,
              model,
              (res.inputTokens || 0) + (res.outputTokens || 0)
            );

            const outGuard = evaluateGuardrails(res.text, 'output', currentSnapshot.settings);
            const costUsd = Number(
              (
                (res.inputTokens / 1_000_000) * (cand.inputCostPer1M || pricing.inputCostPer1M) +
                (res.outputTokens / 1_000_000) * (cand.outputCostPer1M || pricing.outputCostPer1M)
              ).toFixed(6)
            );

            recordProviderSpend(provider, costUsd);
            updateState((s) => {
              s.settings.dailySpendUsd = Number((s.settings.dailySpendUsd + costUsd).toFixed(6));
              s.gatewayAnalytics.spendByProvider[provider] = Number(
                ((s.gatewayAnalytics.spendByProvider[provider] ?? 0) + costUsd).toFixed(6)
              );
              s.gatewayAnalytics.spendByModel[model || 'auto'] = Number(
                ((s.gatewayAnalytics.spendByModel[model || 'auto'] ?? 0) + costUsd).toFixed(6)
              );
              if (req.agentId) {
                const ag = s.agents.find((a) => a.id === req.agentId);
                if (ag) ag.dailySpendUsd = Number(((ag.dailySpendUsd ?? 0) + costUsd).toFixed(6));
              }
              const keyRef = s.settings.providerKeys[provider].find((k) => k.id === keyCand.key.id);
              if (keyRef) {
                keyRef.lastUsedAt = new Date().toISOString();
                keyRef.lastError = undefined;
                keyRef.cooldownUntil = undefined;
              }
              if (res.headers) {
                s.quotas[provider] = extractQuotaFromHeaders(provider, res.headers);
              }
              const mat = s.keyModelMatrix?.find(
                (m) => m.keyId === keyCand.key.id && m.modelId === model
              );
              if (mat) {
                mat.status = 'available';
                mat.cooldownUntil = undefined;
                mat.reason = undefined;
                mat.successCount = (mat.successCount || 0) + 1;
                mat.avgLatencyMs =
                  mat.avgLatencyMs > 0
                    ? Math.round(mat.avgLatencyMs * 0.7 + latencyMs * 0.3)
                    : latencyMs;
              }
            });

            if (allowCache && (!res.toolCalls || res.toolCalls.length === 0)) {
              if (responseCache.size >= MAX_CACHE_ENTRIES) {
                const firstKey = responseCache.keys().next().value;
                if (firstKey) responseCache.delete(firstKey);
              }
              const cacheKey = makeCacheKey(
                primaryTop.provider,
                primaryTop.modelId,
                req.prompt,
                req.systemInstruction,
                effectivePreset
              );
              const normPrompt = (req.prompt || '').trim().replace(/\s+/g, ' ').toLowerCase();
              responseCache.set(cacheKey, {
                text: outGuard.sanitizedText,
                provider,
                model,
                estimatedCostUsd: costUsd,
                expiresAt:
                  Date.now() + Math.max(10, currentSnapshot.settings.responseCacheTtlSec) * 1000,
                normPrompt,
                trigrams: computeTrigramFreq(normPrompt),
                preset: effectivePreset,
                hits: 0,
              });
            }

            attempts.push({ provider, model, keyId: keyCand.key.id, ok: true });
            appendRoutedCallLog({
              taskType,
              provider,
              modelId: model,
              keyId: keyCand.key.id,
              keyLabel: keyCand.key.label,
              maskedKey: keyCand.key.maskedKey,
              projectId: keyCand.key.projectId,
              agentId: req.agentId,
              switchReason: callStartReason,
              degradedMode: false,
              strictVerificationRequired: false,
              latencyMs,
              inputTokens: res.inputTokens,
              outputTokens: res.outputTokens,
              costUsd,
              ok: true,
            });

            return {
              text: outGuard.sanitizedText,
              provider,
              model,
              keyId: keyCand.key.id,
              keyLabel: keyCand.key.label,
              maskedKey: keyCand.key.maskedKey,
              taskType,
              switchReason: callStartReason,
              degradedMode: false,
              strictVerificationRequired: false,
              costUsd,
              inputTokens: res.inputTokens,
              outputTokens: res.outputTokens,
              toolCalls: res.toolCalls,
              attempts,
            };
          } catch (err) {
            const elapsed = Math.max(1, Date.now() - t0);
            const msg = err instanceof Error ? err.message : String(err);
            const maybeStatus = (err as { status?: number })?.status;
            const maybeHeaders = (err as { headers?: Headers | Record<string, string> })?.headers;
            const classified = classifyProviderError(msg, maybeStatus, maybeHeaders);

            if (classified.kind === 'transient_5xx' && attempt5xx < maxRetries5xx) {
              attempt5xx += 1;
              await sleep(250 * attempt5xx);
              continue;
            }

            recordProviderHealth(provider, false, elapsed);

            if (classified.kind === 'auth_invalid') {
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.enabled = false;
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                  keyRef.disabledReason = classified.reason;
                }
                for (const m of s.keyModelMatrix || []) {
                  if (m.keyId === keyCand.key.id) {
                    m.status = 'disabled_invalid';
                    m.reason = classified.reason;
                    m.failureCount = (m.failureCount || 0) + 1;
                  }
                }
              });
              appendAuditLog({
                type: 'security',
                sourceAgentId: 'smart-router',
                sourceAgentName: 'AI Router',
                message: `Hibás kulcs automatikusan letiltva: ${provider}/${keyCand.key.label} (${keyCand.key.maskedKey}) — ${classified.reason}`,
                verifiedExecution: true,
              });
              void import('../telegram/bot')
                .then((tg) =>
                  tg.sendTelegramMessage(
                    `🔑 API kulcs automatikusan letiltva (${provider}/${keyCand.key.label} · ${keyCand.key.maskedKey}): ${classified.reason}`
                  )
                )
                .catch(() => {});
              switchReason = `${keyCand.key.label} 401/403 letiltva -> következő kulcs`;
            } else if (classified.kind === 'model_unavailable') {
              const untilIso = new Date(Date.now() + classified.retryAfterMs).toISOString();
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.lastError = msg;
                }
                const mat = s.keyModelMatrix?.find(
                  (m) => m.keyId === keyCand.key.id && m.modelId === model
                );
                if (mat) {
                  mat.status = 'rpm_cooldown';
                  mat.cooldownUntil = untilIso;
                  mat.reason = classified.reason;
                  mat.failureCount = (mat.failureCount || 0) + 1;
                }
              });
              switchReason = `${model} nem elérhető (kulcs aktív marad) -> következő modell`;
            } else if (classified.kind === 'daily_exhausted') {
              const resetIso =
                classified.resetAtIso || new Date(Date.now() + 3_600_000).toISOString();
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                }
                const matEntries = (s.keyModelMatrix || []).filter(
                  (m) => m.keyId === keyCand.key.id
                );
                const mat = matEntries.find((m) => m.modelId === model);
                if (mat) {
                  mat.status = 'daily_exhausted';
                  mat.resetAt = resetIso;
                  mat.reason = classified.reason;
                  mat.failureCount = (mat.failureCount || 0) + 1;
                }
                if (
                  matEntries.length === 0 ||
                  matEntries.every((m) => m.status === 'daily_exhausted')
                ) {
                  if (keyRef) keyRef.dailyExhaustedUntil = resetIso;
                }
              });
              switchReason = `${keyCand.key.label} napi kvóta kimerült -> váltás`;
            } else if (classified.kind === 'rpm_cooldown') {
              const untilIso = new Date(Date.now() + classified.retryAfterMs).toISOString();
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                  keyRef.cooldownUntil = untilIso;
                }
                const mat = s.keyModelMatrix?.find(
                  (m) => m.keyId === keyCand.key.id && m.modelId === model
                );
                if (mat) {
                  mat.status = 'rpm_cooldown';
                  mat.cooldownUntil = untilIso;
                  mat.reason = classified.reason;
                  mat.failureCount = (mat.failureCount || 0) + 1;
                }
              });
              switchReason = `${keyCand.key.label} (${classified.reason}) -> váltás`;
            } else if (classified.kind === 'transient_5xx') {
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                }
              });
              switchReason = `${keyCand.key.label} 5xx átmeneti hiba -> következő`;
            } else {
              updateState((s) => {
                const keyRef = s.settings.providerKeys[provider].find(
                  (k) => k.id === keyCand.key.id
                );
                if (keyRef) {
                  keyRef.failureCount += 1;
                  keyRef.lastError = msg;
                }
              });
              switchReason = `${keyCand.key.label} hiba -> váltás`;
            }

            attempts.push({ provider, model, keyId: keyCand.key.id, ok: false, error: msg });
            failureSummaries.push(`[${provider}/${keyCand.key.label}]: ${msg}`);
            break;
          }
        }
      } finally {
        releaseKeySlot(keyCand.key.id);
      }
    }
  }

  // All models, keys & local Ollama exhausted -> Enqueue cleanly instead of throwing unhandled exception!
  const latestState = getState();
  const readyAtIso = findEarliestReadyAtIso(latestState);
  const errorSummary =
    failureSummaries.join(' | ') || 'Minden elérhető AI modell és kulcs ideiglenesen kimerült.';
  const queueId = `llmq-${crypto.randomUUID().slice(0, 8)}`;

  if (!fromQueueRetry) {
    const queueSummary: QueuedRequestSummary = {
      id: queueId,
      taskType,
      promptPreview: req.prompt.slice(0, 120),
      agentId: req.agentId,
      createdAt: new Date().toISOString(),
      readyAt: readyAtIso,
      attempts: attempts.length,
      status: 'queued',
      lastReason: errorSummary.slice(0, 220),
    };
    pendingLlmQueue.push({ summary: queueSummary, req });
    if (pendingLlmQueue.length > 50) pendingLlmQueue.shift();

    updateState((s) => {
      s.queuedLlmRequests = s.queuedLlmRequests || [];
      s.queuedLlmRequests.unshift(queueSummary);
      s.queuedLlmRequests = s.queuedLlmRequests.slice(0, 50);
    });

    appendAuditLog({
      type: 'system',
      sourceAgentId: req.agentId || 'smart-router',
      sourceAgentName: 'AI Router Sor',
      message: `Minden modell és kulcs kimerült; kérés várólistára téve (${queueId}, becsült folytatás: ${readyAtIso}).`,
      verifiedExecution: true,
    });

    if (Date.now() - lastQueueTelegramAlertMs > 300_000) {
      lastQueueTelegramAlertMs = Date.now();
      void import('../telegram/bot')
        .then((tg) =>
          tg.sendTelegramMessage(
            `⏳ [AI Router Várólista] Minden felhő-kulcs és helyi Ollama átmenetileg kimerült. Kérés sorba állítva (${queueId}), automatikus folytatás amint felszabadul a keret (${new Date(readyAtIso).toLocaleTimeString('hu-HU')}).`
          )
        )
        .catch(() => {});
    }
  }

  appendRoutedCallLog({
    taskType,
    provider: primaryTop.provider,
    modelId: primaryTop.modelId || 'queued',
    keyId: 'queue',
    keyLabel: 'Várólista',
    maskedKey: 'queue',
    agentId: req.agentId,
    switchReason: 'minden jelölt kimerült -> sorba állítva',
    degradedMode: true,
    strictVerificationRequired: true,
    queued: true,
    latencyMs: 1,
    inputTokens: estimateTokens(req.prompt),
    outputTokens: 0,
    costUsd: 0,
    ok: false,
    error: errorSummary.slice(0, 240),
  });

  const queuedText = [
    `⏳ A kérés várólistára került (${queueId}), mert minden felhő API kulcs és a helyi tartalék átmenetileg kimerült.`,
    `Automatikus folytatás amint felszabadul a kvóta (becsült időpont: ${readyAtIso}).`,
    `Próbált csatornák: ${errorSummary}`,
  ].join(' ');

  return {
    text: queuedText,
    provider: primaryTop.provider,
    model: primaryTop.modelId || 'queued',
    keyId: 'queue',
    keyLabel: 'Várólista',
    taskType,
    switchReason: 'minden csatorna kimerült -> sorba állítva',
    degradedMode: true,
    strictVerificationRequired: true,
    queued: true,
    queueId,
    errorSummary,
    costUsd: 0,
    inputTokens: estimateTokens(req.prompt),
    outputTokens: 0,
    attempts,
  };
}

export async function listOllamaModelsViaRouter(fetchFn: typeof fetch = fetch): Promise<{
  ollamaUrl: string;
  ok: boolean;
  status: number;
  models: Array<{
    name: string;
    size?: number;
    modified_at?: string;
    details?: { quantization_level?: string; parameter_size?: string };
  }>;
  error?: string;
}> {
  const s = getState();
  const ollamaUrl = resolveEffectiveOllamaUrl(s).replace(/\/$/, '');
  try {
    const resp = await fetchFn(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3500) });
    if (!resp.ok) {
      return {
        ollamaUrl,
        ok: false,
        status: resp.status,
        models: [],
        error: `Ollama HTTP ${resp.status}`,
      };
    }
    const data = (await resp.json()) as {
      models?: Array<{
        name: string;
        size?: number;
        modified_at?: string;
        details?: { quantization_level?: string; parameter_size?: string };
      }>;
    };
    return { ollamaUrl, ok: true, status: resp.status, models: data.models || [] };
  } catch (err) {
    return {
      ollamaUrl,
      ok: false,
      status: 0,
      models: [],
      error: err instanceof Error ? err.message : 'Ollama nem elérhető',
    };
  }
}

export async function deleteOllamaModelViaRouter(
  modelName: string,
  fetchFn: typeof fetch = fetch
): Promise<{ ok: boolean; status: number }> {
  const s = getState();
  const ollamaUrl = resolveEffectiveOllamaUrl(s).replace(/\/$/, '');
  const resp = await fetchFn(`${ollamaUrl}/api/delete`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: modelName }),
    signal: AbortSignal.timeout(10000),
  });
  return { ok: resp.ok, status: resp.status };
}

export interface KeyModelMatrixDiagnosticEntry {
  keyId: string;
  provider: ProviderId;
  modelId: string;
  status: string;
  reason: string;
  untilIso: string | null;
  expired: boolean;
}

export function getKeyModelMatrixDiagnostics(nowMs: number = Date.now()): {
  total: number;
  available: number;
  coolingDown: number;
  dailyExhausted: number;
  disabledInvalid: number;
  expiredRecoverable: number;
  entries: KeyModelMatrixDiagnosticEntry[];
} {
  const entries: KeyModelMatrixDiagnosticEntry[] = (getState().keyModelMatrix || []).map((m) => {
    const untilIso = m.cooldownUntil || m.resetAt || null;
    const expired =
      (m.status === 'rpm_cooldown' || m.status === 'daily_exhausted') &&
      Boolean(untilIso && Date.parse(untilIso) <= nowMs);
    return {
      keyId: m.keyId,
      provider: m.provider,
      modelId: m.modelId,
      status: m.status,
      reason: m.reason || (m.status === 'available' ? 'Rendben' : 'Ismeretlen ok'),
      untilIso,
      expired,
    };
  });
  return {
    total: entries.length,
    available: entries.filter((e) => e.status === 'available').length,
    coolingDown: entries.filter((e) => e.status === 'rpm_cooldown' && !e.expired).length,
    dailyExhausted: entries.filter((e) => e.status === 'daily_exhausted' && !e.expired).length,
    disabledInvalid: entries.filter((e) => e.status === 'disabled_invalid').length,
    expiredRecoverable: entries.filter((e) => e.expired).length,
    entries,
  };
}

export function autoRecoverExpiredKeyModelMatrix(nowMs: number = Date.now()): {
  recoveredCount: number;
} {
  let recoveredCount = 0;
  updateState((s) => {
    for (const m of s.keyModelMatrix || []) {
      const untilIso = m.cooldownUntil || m.resetAt;
      if (
        (m.status === 'rpm_cooldown' || m.status === 'daily_exhausted') &&
        untilIso &&
        Date.parse(untilIso) <= nowMs
      ) {
        m.status = 'available';
        m.cooldownUntil = undefined;
        m.resetAt = undefined;
        m.reason = 'Automatikusan helyreállítva (pihenőidő lejárt)';
        recoveredCount += 1;
      }
    }
    for (const prov of ['gemini', 'openrouter', 'openai', 'anthropic', 'bedrock'] as const) {
      for (const k of s.settings.providerKeys[prov] || []) {
        if (k.cooldownUntil && Date.parse(k.cooldownUntil) <= nowMs) {
          k.cooldownUntil = undefined;
        }
        if (k.dailyExhaustedUntil && Date.parse(k.dailyExhaustedUntil) <= nowMs) {
          k.dailyExhaustedUntil = undefined;
        }
      }
    }
  });
  return { recoveredCount };
}

export function requestDailyBudgetIncrease(input: {
  requestedLimitUsd: number;
  reason: string;
  agentId?: string;
}): { approvalId: string; currentLimitUsd: number; requestedLimitUsd: number; message: string } {
  const state = getState();
  const currentLimitUsd = Number(state.settings.dailyCostLimitUsd || 0);
  const requestedLimitUsd = Math.max(currentLimitUsd + 0.01, Number(input.requestedLimitUsd || 0));
  const approvalId = `budget-${crypto.randomUUID().slice(0, 8)}`;
  updateState((s) => {
    s.approvals.unshift({
      id: approvalId,
      type: 'daily_budget_increase',
      title: `Napi költségkeret emelés: $${currentLimitUsd.toFixed(2)} → $${requestedLimitUsd.toFixed(2)}`,
      commandOrTarget: `dailyCostLimitUsd=${requestedLimitUsd.toFixed(2)}`,
      requestedBy: input.agentId || 'budget-guard',
      impactSummary: input.reason,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
  });
  appendAuditLog({
    type: 'security',
    sourceAgentId: input.agentId || 'budget-guard',
    sourceAgentName: 'Költségkeret Figyelő',
    message: `Jóváhagyási kérelem napi költségkeret emelésre: $${currentLimitUsd.toFixed(2)} -> $${requestedLimitUsd.toFixed(2)}`,
    verifiedExecution: true,
  });
  return {
    approvalId,
    currentLimitUsd,
    requestedLimitUsd,
    message: `Jóváhagyási kérelem létrehozva (${approvalId}): $${currentLimitUsd.toFixed(2)} → $${requestedLimitUsd.toFixed(2)}.`,
  };
}
