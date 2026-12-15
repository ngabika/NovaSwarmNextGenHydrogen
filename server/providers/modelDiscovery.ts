import {
  type KeyModelMatrixEntry,
  type ModelInfo,
  type ProviderId,
  type ProviderKeyEntry,
} from '../../shared/types';
import { appendAuditLog, getState, updateState } from '../state/store';
import { buildBedrockAllowedHosts, parseBedrockKeyAndRegion } from './bedrock';
import { inferCapabilitiesFromModelMeta, isModelBlocked } from './smartRouting';
import { classifyModelPricing } from './modelPricing';
import {
  extractQuotaFromHeaders,
  resolveEffectiveKeySecret,
  resolveEffectiveOllamaUrl,
} from './providerKeyPool';
import { __routerCloudFetch } from './providerTransport';

export interface DiscoveryFetchers {
  fetchFn?: typeof fetch;
  resolveSecret?: (keyId: string) => string;
}

export function buildDiscoveredMatrixEntry(input: {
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

export function handleDiscoveryAuthError(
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
