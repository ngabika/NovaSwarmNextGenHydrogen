import crypto from 'node:crypto';
import os from 'node:os';
import type { JobPriority, QueuedBackgroundJob } from '../../shared/types';
import { publishPlatformEvent } from './eventBus';
import { measureOperationSync } from './profilerAndQuotas';

type JobHandler = (payload: Record<string, unknown>) => Promise<string> | string;

const PRIORITY_RANK: Record<JobPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

interface InternalJobEntry {
  meta: QueuedBackgroundJob;
  payload: Record<string, unknown>;
}

const jobs = new Map<string, InternalJobEntry>();
const jobHandlers = new Map<string, JobHandler>();
let activeWorkers = 0;

function getMaxConcurrency(): number {
  const ramMb = Math.round(os.totalmem() / (1024 * 1024));
  return ramMb <= 2200 ? 1 : 3;
}

export function registerJobHandler(kind: string, handler: JobHandler): void {
  jobHandlers.set(kind, handler);
}

registerJobHandler('noop_check', async (payload) => {
  return `Ellenőrzés kész (${String(payload?.label || 'platform')})`;
});

export function enqueuePriorityJob(input: {
  name: string;
  kind: string;
  priority?: JobPriority;
  maxAttempts?: number;
  payload?: Record<string, unknown>;
}): QueuedBackgroundJob {
  const now = new Date().toISOString();
  const job: QueuedBackgroundJob = {
    id: `job-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim() || 'Háttérfeladat',
    kind: input.kind.trim() || 'noop_check',
    priority: input.priority || 'normal',
    status: 'queued',
    attempts: 0,
    maxAttempts: Math.max(1, Math.min(8, Math.round(input.maxAttempts ?? 3))),
    nextRunAt: now,
    createdAt: now,
    updatedAt: now,
  };
  jobs.set(job.id, { meta: job, payload: input.payload || {} });
  publishPlatformEvent('job:queued', 'jobQueue', {
    id: job.id,
    priority: job.priority,
    kind: job.kind,
  });
  return { ...job };
}

export function cancelPriorityJob(jobId: string): QueuedBackgroundJob | null {
  const entry = jobs.get(jobId);
  if (!entry) return null;
  if (entry.meta.status === 'completed' || entry.meta.status === 'cancelled') {
    return { ...entry.meta };
  }
  entry.meta.status = 'cancelled';
  entry.meta.updatedAt = new Date().toISOString();
  publishPlatformEvent('job:cancelled', 'jobQueue', { id: jobId });
  return { ...entry.meta };
}

export function listPriorityJobs(limit = 50): {
  jobs: QueuedBackgroundJob[];
  maxConcurrency: number;
  activeWorkers: number;
} {
  const list = Array.from(jobs.values())
    .map((e) => ({ ...e.meta }))
    .sort((a, b) => {
      const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (pDiff !== 0) return pDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  return {
    jobs: list.slice(0, Math.max(1, Math.min(200, limit))),
    maxConcurrency: getMaxConcurrency(),
    activeWorkers,
  };
}

export async function processNextPriorityJobs(
  nowMs = Date.now(),
  customHandlers?: Record<string, JobHandler>
): Promise<{ processed: number; completed: number; retried: number; failed: number }> {
  const maxConc = getMaxConcurrency();
  if (activeWorkers >= maxConc) {
    return { processed: 0, completed: 0, retried: 0, failed: 0 };
  }

  const eligible = Array.from(jobs.values())
    .filter((e) => e.meta.status === 'queued' && Date.parse(e.meta.nextRunAt) <= nowMs)
    .sort((a, b) => {
      const pDiff = PRIORITY_RANK[b.meta.priority] - PRIORITY_RANK[a.meta.priority];
      if (pDiff !== 0) return pDiff;
      return a.meta.createdAt.localeCompare(b.meta.createdAt);
    })
    .slice(0, maxConc - activeWorkers);

  let processed = 0;
  let completed = 0;
  let retried = 0;
  let failed = 0;

  for (const entry of eligible) {
    activeWorkers += 1;
    processed += 1;
    entry.meta.status = 'running';
    entry.meta.attempts += 1;
    entry.meta.updatedAt = new Date().toISOString();
    const start = Date.now();
    try {
      const handler = customHandlers?.[entry.meta.kind] || jobHandlers.get(entry.meta.kind);
      if (!handler) {
        throw new Error(`Ismeretlen feladat-típus: ${entry.meta.kind}`);
      }
      const summary = await handler(entry.payload);
      entry.meta.status = 'completed';
      entry.meta.durationMs = Math.max(1, Date.now() - start);
      entry.meta.resultSummary = String(summary).slice(0, 300);
      entry.meta.lastError = undefined;
      entry.meta.updatedAt = new Date().toISOString();
      completed += 1;
      measureOperationSync(
        `job:${entry.meta.kind}`,
        'job_queue',
        () => undefined,
        entry.meta.durationMs
      );
      publishPlatformEvent('job:completed', 'jobQueue', {
        id: entry.meta.id,
        attempts: entry.meta.attempts,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      entry.meta.durationMs = Math.max(1, Date.now() - start);
      entry.meta.lastError = errMsg.slice(0, 240);
      entry.meta.updatedAt = new Date().toISOString();
      if (entry.meta.attempts < entry.meta.maxAttempts) {
        const backoffMs = Math.min(300_000, 1000 * Math.pow(2, entry.meta.attempts - 1));
        entry.meta.status = 'queued';
        entry.meta.nextRunAt = new Date(nowMs + backoffMs).toISOString();
        retried += 1;
        publishPlatformEvent('job:retry', 'jobQueue', {
          id: entry.meta.id,
          attempt: entry.meta.attempts,
          backoffMs,
        });
      } else {
        entry.meta.status = 'failed';
        failed += 1;
        publishPlatformEvent('job:failed', 'jobQueue', {
          id: entry.meta.id,
          error: entry.meta.lastError,
        });
      }
    } finally {
      activeWorkers = Math.max(0, activeWorkers - 1);
    }
  }

  return { processed, completed, retried, failed };
}

export function resetPriorityJobQueueForTests(): void {
  jobs.clear();
  activeWorkers = 0;
}
