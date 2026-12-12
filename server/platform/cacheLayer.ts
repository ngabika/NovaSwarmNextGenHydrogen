import os from 'node:os';
import type { CacheLayerStats, CacheNamespace } from '../../shared/types';

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
  byteSize: number;
  lastAccessMs: number;
}

interface NamespaceStore {
  maxEntries: number;
  maxBytes: number;
  defaultTtlMs: number;
  hits: number;
  misses: number;
  items: Map<string, CacheEntry<unknown>>;
}

function getBudgetMultiplier(): number {
  const ramMb = Math.round(os.totalmem() / (1024 * 1024));
  return ramMb <= 2200 ? 0.4 : 1;
}

function createInitialNamespaces(): Record<CacheNamespace, NamespaceStore> {
  const m = getBudgetMultiplier();
  return {
    model: {
      maxEntries: Math.max(40, Math.round(200 * m)),
      maxBytes: Math.max(512 * 1024, Math.round(4 * 1024 * 1024 * m)),
      defaultTtlMs: 10 * 60_000,
      hits: 0,
      misses: 0,
      items: new Map(),
    },
    web: {
      maxEntries: Math.max(30, Math.round(150 * m)),
      maxBytes: Math.max(512 * 1024, Math.round(3 * 1024 * 1024 * m)),
      defaultTtlMs: 15 * 60_000,
      hits: 0,
      misses: 0,
      items: new Map(),
    },
    compute: {
      maxEntries: Math.max(50, Math.round(250 * m)),
      maxBytes: Math.max(256 * 1024, Math.round(2 * 1024 * 1024 * m)),
      defaultTtlMs: 5 * 60_000,
      hits: 0,
      misses: 0,
      items: new Map(),
    },
  };
}

let namespaces: Record<CacheNamespace, NamespaceStore> = createInitialNamespaces();

function estimateBytes(val: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(val) ?? 'null', 'utf8');
  } catch {
    return 128;
  }
}

function currentBytesUsed(store: NamespaceStore): number {
  let total = 0;
  for (const entry of store.items.values()) total += entry.byteSize;
  return total;
}

function evictExpiredAndExcess(store: NamespaceStore, now: number): void {
  for (const [k, entry] of store.items.entries()) {
    if (entry.expiresAtMs <= now) {
      store.items.delete(k);
    }
  }
  while (
    store.items.size > store.maxEntries ||
    (store.items.size > 0 && currentBytesUsed(store) > store.maxBytes)
  ) {
    // Map preserves insertion order; refresh moves entry to tail so head is LRU
    const oldestKey = store.items.keys().next().value;
    if (!oldestKey) break;
    store.items.delete(oldestKey);
  }
}

export function setCacheValue<T>(
  namespace: CacheNamespace,
  key: string,
  value: T,
  ttlMs?: number
): void {
  const store = namespaces[namespace];
  const now = Date.now();
  const cleanKey = key.trim();
  if (!cleanKey) return;
  const bytes = estimateBytes(value);
  if (bytes > store.maxBytes) return;

  store.items.delete(cleanKey);
  store.items.set(cleanKey, {
    value,
    expiresAtMs: now + Math.max(100, ttlMs ?? store.defaultTtlMs),
    byteSize: bytes,
    lastAccessMs: now,
  });
  evictExpiredAndExcess(store, now);
}

export function getCacheValue<T>(namespace: CacheNamespace, key: string): T | null {
  const store = namespaces[namespace];
  const cleanKey = key.trim();
  const entry = store.items.get(cleanKey);
  const now = Date.now();
  if (!entry || entry.expiresAtMs <= now) {
    if (entry) store.items.delete(cleanKey);
    store.misses += 1;
    return null;
  }
  // LRU promote
  store.items.delete(cleanKey);
  entry.lastAccessMs = now;
  store.items.set(cleanKey, entry);
  store.hits += 1;
  return entry.value as T;
}

export function invalidateCacheKey(namespace: CacheNamespace, key: string): boolean {
  return namespaces[namespace].items.delete(key.trim());
}

export function invalidateCacheNamespace(namespace: CacheNamespace): number {
  const count = namespaces[namespace].items.size;
  namespaces[namespace].items.clear();
  return count;
}

export function getMultiLayerCacheStats(): CacheLayerStats[] {
  const now = Date.now();
  const result: CacheLayerStats[] = [];
  for (const ns of ['model', 'web', 'compute'] as CacheNamespace[]) {
    const store = namespaces[ns];
    evictExpiredAndExcess(store, now);
    const total = store.hits + store.misses;
    result.push({
      namespace: ns,
      entries: store.items.size,
      maxEntries: store.maxEntries,
      bytesUsed: currentBytesUsed(store),
      maxBytes: store.maxBytes,
      hits: store.hits,
      misses: store.misses,
      hitRatePct: total > 0 ? Math.round((store.hits / total) * 1000) / 10 : 0,
    });
  }
  return result;
}

export function resetCacheLayersForTests(): void {
  namespaces = createInitialNamespaces();
}
