import {
  type NovaSwarmState,
  type ProviderId,
  type QueuedRequestSummary,
  type TaskType,
} from '../../shared/types';
import { appendAuditLog, getState, updateState } from '../state/store';
import { type RankedModelCandidate, rankModelsForTask } from './smartRouting';
import { invokeWithFailoverInternal } from './failoverInvocation';
import type { LlmInvokeRequest, LlmInvokeResult, RouterDependencies } from './providerCall';
import { pendingLlmQueue } from './providerKeyPool';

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

export function findEarliestReadyAtIso(state: NovaSwarmState): string {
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
