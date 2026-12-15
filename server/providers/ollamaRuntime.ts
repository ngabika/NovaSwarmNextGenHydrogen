import { appendAuditLog, getState } from '../state/store';
import { resolveEffectiveOllamaUrl } from './providerKeyPool';
import { providerRuntimeState } from './providerTransport';

/** M263: Sequential queue mutex for local Ollama calls to prevent OOM when 2GB Pi hosts get concurrent requests */
export async function withOllamaMutex<T>(fn: () => Promise<T>): Promise<T> {
  const prev = providerRuntimeState.ollamaMutexTail;
  let release!: () => void;
  providerRuntimeState.ollamaMutexTail = new Promise<void>((res) => {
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
    providerRuntimeState.lastOllamaActivityMs = 0;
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
  if (mins <= 0 || providerRuntimeState.lastOllamaActivityMs === 0) return false;
  if (Date.now() - providerRuntimeState.lastOllamaActivityMs >= mins * 60_000) {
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
    providerRuntimeState.lastOllamaActivityMs = Date.now();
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
  providerRuntimeState.lastOllamaActivityMs = Date.now();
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
