import { type ProviderId } from '../../shared/types';
import { appendAuditLog, getState, updateState } from '../state/store';
import crypto from 'node:crypto';
import { resolveEffectiveOllamaUrl } from './providerKeyPool';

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
