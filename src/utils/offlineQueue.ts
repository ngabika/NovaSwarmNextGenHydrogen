import type { StorageLike } from './uiPrefs';

export interface OfflineQueuedAction {
  id: string;
  url: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  bodyJson?: string;
  label: string;
  createdAt: string;
}

const OFFLINE_QUEUE_KEY = 'novaswarm_offline_queue_v1';

function getStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

export function getOfflineQueue(storage: StorageLike | null = getStorage()): OfflineQueuedAction[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineQueuedAction =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as OfflineQueuedAction).id === 'string' &&
        typeof (item as OfflineQueuedAction).url === 'string' &&
        typeof (item as OfflineQueuedAction).method === 'string'
    );
  } catch {
    return [];
  }
}

function saveOfflineQueue(
  items: OfflineQueuedAction[],
  storage: StorageLike | null = getStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(-50)));
  } catch {
    // ignore quota errors
  }
}

export function enqueueOfflineAction(
  action: Omit<OfflineQueuedAction, 'id' | 'createdAt'>,
  storage: StorageLike | null = getStorage()
): OfflineQueuedAction[] {
  const existing = getOfflineQueue(storage);
  const entry: OfflineQueuedAction = {
    ...action,
    id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [...existing, entry];
  saveOfflineQueue(next, storage);
  return next;
}

export function removeOfflineAction(
  id: string,
  storage: StorageLike | null = getStorage()
): OfflineQueuedAction[] {
  const next = getOfflineQueue(storage).filter((item) => item.id !== id);
  saveOfflineQueue(next, storage);
  return next;
}

export function clearOfflineQueue(
  storage: StorageLike | null = getStorage()
): OfflineQueuedAction[] {
  saveOfflineQueue([], storage);
  return [];
}

export type OfflineFetchFn = (
  input: string,
  init?: RequestInit
) => Promise<{ ok: boolean; status: number }>;

export async function flushOfflineQueue(
  fetchFn: OfflineFetchFn = fetch,
  storage: StorageLike | null = getStorage()
): Promise<{ sent: number; failed: number; remaining: OfflineQueuedAction[] }> {
  const items = getOfflineQueue(storage);
  if (items.length === 0) {
    return { sent: 0, failed: 0, remaining: [] };
  }
  const remaining: OfflineQueuedAction[] = [];
  let sent = 0;
  let failed = 0;
  for (const item of items) {
    try {
      const res = await fetchFn(item.url, {
        method: item.method,
        headers: item.bodyJson ? { 'Content-Type': 'application/json' } : undefined,
        body: item.bodyJson,
      });
      if (res.ok) {
        sent += 1;
      } else {
        failed += 1;
        remaining.push(item);
      }
    } catch {
      failed += 1;
      remaining.push(item);
    }
  }
  saveOfflineQueue(remaining, storage);
  return { sent, failed, remaining };
}
