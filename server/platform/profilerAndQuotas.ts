import crypto from 'node:crypto';
import os from 'node:os';
import type { AgentResourceQuota, ProfilerSample, ProfilerSummary } from '../../shared/types';
import { getState, updateState } from '../state/store';

const MAX_SAMPLES = 300;
const samples: ProfilerSample[] = [];

export function recordProfilerSample(
  operation: string,
  category: string,
  durationMs: number,
  ok = true
): ProfilerSample {
  const sample: ProfilerSample = {
    id: `prof-${crypto.randomUUID().slice(0, 8)}`,
    operation: operation.trim() || 'unknown_op',
    category: category.trim() || 'general',
    durationMs: Math.max(0, Math.round(durationMs * 100) / 100),
    ok,
    timestamp: new Date().toISOString(),
  };
  samples.unshift(sample);
  if (samples.length > MAX_SAMPLES) {
    samples.length = MAX_SAMPLES;
  }
  return sample;
}

export function measureOperationSync<T>(
  operation: string,
  category: string,
  fn: () => T,
  overrideDurationMs?: number
): T {
  const t0 = performance.now();
  let ok = true;
  try {
    return fn();
  } catch (err) {
    ok = false;
    throw err;
  } finally {
    const elapsed = overrideDurationMs ?? performance.now() - t0;
    recordProfilerSample(operation, category, elapsed, ok);
  }
}

export async function measureOperationAsync<T>(
  operation: string,
  category: string,
  fn: () => Promise<T>
): Promise<T> {
  const t0 = performance.now();
  let ok = true;
  try {
    return await fn();
  } catch (err) {
    ok = false;
    throw err;
  } finally {
    recordProfilerSample(operation, category, performance.now() - t0, ok);
  }
}

export function getProfilerSummary(limitRecent = 25): ProfilerSummary {
  if (samples.length === 0) {
    return {
      totalSamples: 0,
      p50Ms: 0,
      p95Ms: 0,
      maxMs: 0,
      slowestOps: [],
      recentSamples: [],
    };
  }
  const sorted = [...samples].map((s) => s.durationMs).sort((a, b) => a - b);
  const p50Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.5));
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));

  const byOp = new Map<
    string,
    { category: string; count: number; totalMs: number; maxMs: number }
  >();
  for (const s of samples) {
    const prev = byOp.get(s.operation) || { category: s.category, count: 0, totalMs: 0, maxMs: 0 };
    prev.count += 1;
    prev.totalMs += s.durationMs;
    if (s.durationMs > prev.maxMs) prev.maxMs = s.durationMs;
    byOp.set(s.operation, prev);
  }

  const slowestOps = Array.from(byOp.entries())
    .map(([operation, stat]) => ({
      operation,
      category: stat.category,
      count: stat.count,
      avgMs: Math.round((stat.totalMs / stat.count) * 100) / 100,
      maxMs: stat.maxMs,
    }))
    .sort((a, b) => b.maxMs - a.maxMs)
    .slice(0, 10);

  return {
    totalSamples: samples.length,
    p50Ms: sorted[p50Idx] ?? 0,
    p95Ms: sorted[p95Idx] ?? 0,
    maxMs: sorted[sorted.length - 1] ?? 0,
    slowestOps,
    recentSamples: samples.slice(0, Math.max(1, Math.min(50, limitRecent))),
  };
}

export function resetProfilerForTests(): void {
  samples.length = 0;
}

/** F285: Per-agent CPU/RAM/Time/Token Quotas */
export function getDefaultAgentQuota(agentId: string): AgentResourceQuota {
  const ramMb = Math.round(os.totalmem() / (1024 * 1024));
  const isLowRam = ramMb <= 2200;
  return {
    agentId,
    maxCpuMs: isLowRam ? 15_000 : 45_000,
    maxRamMb: isLowRam ? 256 : 1024,
    maxExecutionSec: isLowRam ? 25 : 90,
    maxDailyTokens: 250_000,
    usedCpuMs: 0,
    usedDailyTokens: 0,
    violations: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function listAgentQuotas(): AgentResourceQuota[] {
  const state = getState();
  const map = state.agentResourceQuotas || {};
  return state.agents.map((a) => ({
    ...getDefaultAgentQuota(a.id),
    ...(map[a.id] || {}),
    agentId: a.id,
  }));
}

export function updateAgentQuotaLimits(
  agentId: string,
  limits: Partial<
    Pick<AgentResourceQuota, 'maxCpuMs' | 'maxRamMb' | 'maxExecutionSec' | 'maxDailyTokens'>
  >
): AgentResourceQuota {
  let updated!: AgentResourceQuota;
  updateState((s) => {
    s.agentResourceQuotas = s.agentResourceQuotas ?? {};
    const current = { ...getDefaultAgentQuota(agentId), ...(s.agentResourceQuotas[agentId] || {}) };
    updated = {
      ...current,
      maxCpuMs:
        typeof limits.maxCpuMs === 'number'
          ? Math.max(500, Math.round(limits.maxCpuMs))
          : current.maxCpuMs,
      maxRamMb:
        typeof limits.maxRamMb === 'number'
          ? Math.max(32, Math.round(limits.maxRamMb))
          : current.maxRamMb,
      maxExecutionSec:
        typeof limits.maxExecutionSec === 'number'
          ? Math.max(1, Math.round(limits.maxExecutionSec))
          : current.maxExecutionSec,
      maxDailyTokens:
        typeof limits.maxDailyTokens === 'number'
          ? Math.max(100, Math.round(limits.maxDailyTokens))
          : current.maxDailyTokens,
      updatedAt: new Date().toISOString(),
    };
    s.agentResourceQuotas[agentId] = updated;
  });
  return updated;
}

export function evaluateAndRecordAgentQuotaUsage(
  agentId: string,
  usage: { cpuMs?: number; ramMb?: number; executionSec?: number; tokens?: number }
): { allowed: boolean; violations: string[]; quota: AgentResourceQuota } {
  let result!: { allowed: boolean; violations: string[]; quota: AgentResourceQuota };
  updateState((s) => {
    s.agentResourceQuotas = s.agentResourceQuotas ?? {};
    const q = { ...getDefaultAgentQuota(agentId), ...(s.agentResourceQuotas[agentId] || {}) };
    const violations: string[] = [];

    if ((usage.ramMb ?? 0) > q.maxRamMb) {
      violations.push(`RAM limit túllépve (${usage.ramMb} MB > ${q.maxRamMb} MB)`);
    }
    if ((usage.executionSec ?? 0) > q.maxExecutionSec) {
      violations.push(`Futási idő limit túllépve (${usage.executionSec}s > ${q.maxExecutionSec}s)`);
    }
    if (q.usedCpuMs + (usage.cpuMs ?? 0) > q.maxCpuMs) {
      violations.push(
        `CPU keret kimerült (${q.usedCpuMs + (usage.cpuMs ?? 0)} ms > ${q.maxCpuMs} ms)`
      );
    }
    if (q.usedDailyTokens + (usage.tokens ?? 0) > q.maxDailyTokens) {
      violations.push(
        `Napi token kvóta kimerült (${q.usedDailyTokens + (usage.tokens ?? 0)} > ${q.maxDailyTokens})`
      );
    }

    if (violations.length === 0) {
      q.usedCpuMs += Math.max(0, Math.round(usage.cpuMs ?? 0));
      q.usedDailyTokens += Math.max(0, Math.round(usage.tokens ?? 0));
    } else {
      q.violations += 1;
    }
    q.updatedAt = new Date().toISOString();
    s.agentResourceQuotas[agentId] = q;
    result = { allowed: violations.length === 0, violations, quota: q };
  });
  return result;
}
