import { type ProviderId, type RoutedCallLogEntry, type Settings } from '../../shared/types';
import { getState, updateState } from '../state/store';
import crypto from 'node:crypto';
import { estimateTokens } from './modelPricing';
import { withOllamaMutex } from './ollamaRuntime';
import { resolveEffectiveOllamaUrl } from './providerKeyPool';

export function appendRoutedCallLog(entry: Omit<RoutedCallLogEntry, 'id' | 'timestamp'>): void {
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
