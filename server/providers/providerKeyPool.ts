import {
  type NovaSwarmState,
  type ProviderId,
  type ProviderKeyEntry,
  type QueuedRequestSummary,
  type QuotaStatus,
} from '../../shared/types';
import {
  getRawProviderKeySecret,
  getState,
  maskSecret,
  setRawProviderKeySecret,
  updateState,
} from '../state/store';
import { type GeminiProjectSharingReport, analyzeGeminiProjectSharing } from './smartRouting';
import crypto from 'node:crypto';
import type { LlmInvokeRequest } from './providerCall';
import { providerRuntimeState } from './providerTransport';
import { clearResponseCache } from './responseCache';

export function resolveEffectiveOllamaUrl(stateOverride?: NovaSwarmState): string {
  const s = stateOverride ?? getState();
  const gpuNode = s.clusterNodes.find(
    (n) => n.role === 'gpu_ollama' && n.status === 'online' && (n.ollamaUrl || n.url)
  );
  return gpuNode?.ollamaUrl?.trim() || gpuNode?.url?.trim() || s.settings.ollamaUrl;
}

/** Per-key concurrency semaphore + 1m RPM/TPM usage counters */
export const activeKeyConcurrency = new Map<string, number>();
export const keyRpmUsage = new Map<string, number[]>();
export const keyTpmUsage = new Map<string, Array<{ ts: number; tokens: number }>>();
export const DEFAULT_MAX_KEY_CONCURRENCY = 4;

/** In-memory resumable request queue for total exhaustion */
export interface QueuedJobItem {
  summary: QueuedRequestSummary;
  req: LlmInvokeRequest;
}
export const pendingLlmQueue: QueuedJobItem[] = [];

export function acquireKeySlot(keyId: string): boolean {
  const curr = activeKeyConcurrency.get(keyId) || 0;
  if (curr >= DEFAULT_MAX_KEY_CONCURRENCY) {
    return false;
  }
  activeKeyConcurrency.set(keyId, curr + 1);
  return true;
}

export function releaseKeySlot(keyId: string): void {
  const curr = activeKeyConcurrency.get(keyId) || 0;
  if (curr <= 1) activeKeyConcurrency.delete(keyId);
  else activeKeyConcurrency.set(keyId, curr - 1);
}

export function recordKeyUsage(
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
export const keyCursors: Record<ProviderId, number> = {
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
  providerRuntimeState.lastQueueTelegramAlertMs = 0;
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
