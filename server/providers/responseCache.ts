import { type ExecutionPreset, type ProviderId } from '../../shared/types';
import crypto from 'node:crypto';

export interface CacheEntry {
  text: string;
  provider: ProviderId;
  model: string;
  estimatedCostUsd: number;
  expiresAt: number;
  normPrompt: string;
  trigrams: Map<string, number>;
  preset: ExecutionPreset;
  hits?: number;
}
export const responseCache = new Map<string, CacheEntry>();
export const MAX_CACHE_ENTRIES = 200;

export function computeTrigramFreq(text: string): Map<string, number> {
  const clean = text.toLowerCase().replace(/\s+/g, ' ').trim();
  const vec = new Map<string, number>();
  for (let i = 0; i <= Math.max(0, clean.length - 3); i++) {
    const tri = clean.slice(i, i + 3);
    vec.set(tri, (vec.get(tri) || 0) + 1);
  }
  return vec;
}

export function trigramCosine(a: Map<string, number>, b: Map<string, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, va] of a.entries()) {
    normA += va * va;
    const vb = b.get(k);
    if (vb) dot += va * vb;
  }
  for (const vb of b.values()) normB += vb * vb;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function clearResponseCache(): number {
  const count = responseCache.size;
  responseCache.clear();
  return count;
}

export function getResponseCacheSize(): number {
  return responseCache.size;
}

export function getResponseCacheSnapshot(): {
  entriesCount: number;
  maxEntries: number;
  entries: Array<{
    keyPreview: string;
    provider: ProviderId;
    model: string;
    preset: ExecutionPreset;
    hits: number;
    expiresInSec: number;
  }>;
} {
  const now = Date.now();
  const entries: Array<{
    keyPreview: string;
    provider: ProviderId;
    model: string;
    preset: ExecutionPreset;
    hits: number;
    expiresInSec: number;
  }> = [];
  for (const [k, v] of responseCache.entries()) {
    entries.push({
      keyPreview: `${k.slice(0, 10)}...`,
      provider: v.provider,
      model: v.model,
      preset: v.preset,
      hits: v.hits || 0,
      expiresInSec: Math.max(0, Math.round((v.expiresAt - now) / 1000)),
    });
  }
  return {
    entriesCount: responseCache.size,
    maxEntries: MAX_CACHE_ENTRIES,
    entries: entries.slice(-20).reverse(),
  };
}

export function makeCacheKey(
  provider: ProviderId,
  model: string,
  prompt: string,
  systemInstruction?: string,
  preset?: ExecutionPreset
): string {
  const normPrompt = (prompt || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const normSys = (systemInstruction || '').trim().replace(/\s+/g, ' ').toLowerCase();
  return crypto
    .createHash('sha256')
    .update(`${provider}|${model}|${preset || 'fast'}|${normSys}|${normPrompt}`)
    .digest('hex');
}

export function findSemanticCacheHit(prompt: string, preset: ExecutionPreset): CacheEntry | null {
  const clean = (prompt || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (clean.length < 24) return null;
  const qVec = computeTrigramFreq(clean);
  const now = Date.now();
  let best: CacheEntry | null = null;
  let bestSim = 0.995;
  for (const entry of responseCache.values()) {
    if (entry.expiresAt <= now || entry.preset !== preset) continue;
    const lenRatio =
      Math.min(clean.length, entry.normPrompt.length) /
      Math.max(clean.length, entry.normPrompt.length);
    if (lenRatio < 0.98) continue;
    const sim = trigramCosine(qVec, entry.trigrams);
    if (sim >= bestSim) {
      bestSim = sim;
      best = entry;
    }
  }
  return best;
}

/** Ú153: Remote GPU Ollama Offload resolver */
