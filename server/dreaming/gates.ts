import type { DreamSignalOrigin, Settings, ShortTermSignal } from '../../shared/types';

export interface DreamCandidate {
  id: string;
  content: string;
  source: string;
  sources: string[];
  sourceRefs: string[];
  origin: DreamSignalOrigin;
  tags: string[];
  score: number;
  frequency: number;
  relevance: number;
  queryDiversity: number;
  recency: number;
  recurrence: number;
  conceptualRichness: number;
  recallCount: number;
  distinctQueries: number;
  distinctDays: number;
  eligible: boolean;
  gateResults: Record<string, boolean>;
  rejectionReasons: string[];
  explanation: string;
}

export const DREAM_GATE_THRESHOLDS = {
  score: 0.55,
  relevance: 0.6,
  recallCount: 2,
  distinctQueries: 2,
  recency: 0.25,
  distinctDays: 2,
  conceptualRichness: 0.25,
} as const;

const BLOCKED =
  /(external|untrusted|system|cron|heartbeat|subagent|dream|journal|unknown|tool|web_search|rss|email)/i;

export function classifyDreamOrigin(sig: {
  source?: string;
  origin?: DreamSignalOrigin;
}): DreamSignalOrigin {
  if (sig.origin) return sig.origin;
  const s = sig.source || '';
  if (/dream|journal/i.test(s)) return 'dream_journal';
  if (/external|untrusted|web_search|rss|email/i.test(s)) return 'external';
  if (/system|cron|heartbeat|subagent|tool/i.test(s)) return 'system';
  if (/^user(_|$)|user_profile|conversation|profile|memory_search/i.test(s)) return 'user';
  return 'untrusted';
}

export function isDreamSourceAllowed(sig: {
  source?: string;
  origin?: DreamSignalOrigin;
}): boolean {
  return classifyDreamOrigin(sig) === 'user' && !BLOCKED.test(sig.source || '');
}

export interface DreamExcerpt {
  content: string;
  sourceRef: string;
  createdAt?: string;
  origin?: DreamSignalOrigin;
}

type Item = {
  content: string;
  source: string;
  sourceRef: string;
  origin: DreamSignalOrigin;
  tags: string[];
  queryCount: number;
  queryTexts: string[];
  createdAt: string;
};

export function buildDreamCandidates(
  signals: ShortTermSignal[],
  excerpts: Array<string | DreamExcerpt>,
  now = new Date()
): DreamCandidate[] {
  const items: Item[] = [];
  for (const sig of signals || []) {
    if (!sig || typeof sig.content !== 'string') continue;
    items.push({
      content: sig.content,
      source: sig.source || 'signal',
      sourceRef: sig.sourceRef || `signal:${sig.id}`,
      origin: classifyDreamOrigin(sig),
      tags: Array.isArray(sig.tags) ? sig.tags.filter((t) => typeof t === 'string') : [],
      queryCount: typeof sig.queryCount === 'number' ? sig.queryCount : 1,
      queryTexts: Array.isArray(sig.queryTexts) ? sig.queryTexts : [],
      createdAt: sig.createdAt || now.toISOString(),
    });
  }
  for (const ex of excerpts || []) {
    if (typeof ex === 'string') {
      // Bare strings have no live source reference: never promotable.
      items.push({
        content: ex,
        source: 'conversation_excerpt',
        sourceRef: '',
        origin: 'untrusted',
        tags: ['memory', 'dialogue'],
        queryCount: 1,
        queryTexts: [],
        createdAt: now.toISOString(),
      });
    } else if (ex && typeof ex.content === 'string') {
      items.push({
        content: ex.content,
        source: 'conversation_excerpt',
        sourceRef: ex.sourceRef || '',
        origin: ex.origin || 'user',
        tags: ['memory', 'dialogue'],
        queryCount: 1,
        queryTexts: [],
        createdAt: ex.createdAt || now.toISOString(),
      });
    }
  }

  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.content.toLowerCase().replace(/\s+/g, ' ').trim();
    if (key.length < 8) continue;
    groups.set(key, [...(groups.get(key) || []), item]);
  }

  const out: DreamCandidate[] = [];
  for (const [key, group] of groups) {
    const first = group[0];
    const recallCount = group.reduce((n, i) => n + Math.max(1, i.queryCount || 1), 0);
    const querySet = new Set(group.flatMap((i) => i.queryTexts.map((q) => q.toLowerCase().trim())));
    // Distinct sources/days are honest diversity proxies when query texts absent.
    const distinctQueries = Math.max(
      querySet.size,
      Math.min(recallCount, new Set(group.map((i) => i.source)).size + (querySet.size ? 0 : 0))
    );
    const distinctDays = new Set(group.map((i) => (i.createdAt || '').slice(0, 10))).size;
    const newest = Math.max(...group.map((i) => Date.parse(i.createdAt) || now.getTime()));
    const ageHours = Math.max(0, (now.getTime() - newest) / 3_600_000);
    const recency = Math.max(0, 1 - ageHours / 24 / 14);
    const frequency = Math.min(1, recallCount / 4);
    const queryDiversity = Math.min(1, distinctQueries / 3);
    const words = new Set(key.split(' ').filter((w) => w.length > 3));
    const conceptualRichness = Math.min(1, words.size / 12);
    const relevance = group.some((i) => i.source === 'user_profile')
      ? 1
      : group.some((i) => i.origin === 'user')
        ? 0.8
        : 0.2;
    const recurrence = Math.min(1, distinctDays / 3);
    // OpenClaw weights: relevance .30, frequency .24, diversity .15,
    // recency .15, recurrence .10, richness .06.
    const score = Number(
      (
        relevance * 0.3 +
        frequency * 0.24 +
        queryDiversity * 0.15 +
        recency * 0.15 +
        recurrence * 0.1 +
        conceptualRichness * 0.06
      ).toFixed(4)
    );
    const origin: DreamSignalOrigin = group.every((i) => i.origin === 'user')
      ? 'user'
      : (group.find((i) => i.origin !== 'user')?.origin ?? 'untrusted');
    const sourceRefs = [...new Set(group.map((i) => i.sourceRef).filter(Boolean))];
    const gateResults: Record<string, boolean> = {
      score: score >= DREAM_GATE_THRESHOLDS.score,
      relevance: relevance >= DREAM_GATE_THRESHOLDS.relevance,
      recall: recallCount >= DREAM_GATE_THRESHOLDS.recallCount,
      queryDiversity: distinctQueries >= DREAM_GATE_THRESHOLDS.distinctQueries,
      recency: recency >= DREAM_GATE_THRESHOLDS.recency,
      multiDayRecurrence: distinctDays >= DREAM_GATE_THRESHOLDS.distinctDays,
      conceptualRichness: conceptualRichness >= DREAM_GATE_THRESHOLDS.conceptualRichness,
      trustedOrigin: origin === 'user' && group.every((i) => isDreamSourceAllowed(i)),
      liveSourceRef: sourceRefs.length > 0,
    };
    const rejectionReasons = Object.entries(gateResults)
      .filter(([, ok]) => !ok)
      .map(([gate]) => gate);
    const eligible = rejectionReasons.length === 0;
    out.push({
      id: `dream-${Buffer.from(key).toString('base64url').slice(0, 24)}`,
      content: first.content.trim(),
      source: first.source,
      sources: [...new Set(group.map((i) => i.source))],
      sourceRefs,
      origin,
      tags: [...new Set(group.flatMap((i) => i.tags))],
      score,
      frequency,
      relevance,
      queryDiversity,
      recency,
      recurrence,
      conceptualRichness,
      recallCount,
      distinctQueries,
      distinctDays,
      eligible,
      gateResults,
      rejectionReasons,
      explanation: eligible
        ? `Minden kapu teljesült (pont ${score}, recall ${recallCount}, ${distinctQueries} lekérdezés, ${distinctDays} nap, forrás: ${sourceRefs.join(', ')}).`
        : `Nem emelhető át, hiányzó kapuk: ${rejectionReasons.join(', ')} (pont ${score}, recall ${recallCount}, ${distinctQueries} lekérdezés, ${distinctDays} nap).`,
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Next local HH:MM in an IANA timezone, as a UTC instant. */
export function nextDreamingRun(
  settings: Pick<Settings, 'dreamingScheduleTime' | 'dreamingTimezone'>,
  now = new Date()
): Date {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(settings.dreamingScheduleTime || '')
    ? settings.dreamingScheduleTime
    : '03:00';
  const tz = settings.dreamingTimezone || 'Europe/Budapest';
  const [hh, mm] = time.split(':').map(Number);
  for (let addDays = 0; addDays < 3; addDays++) {
    const probe = new Date(now.getTime() + addDays * 86_400_000);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(probe);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    // Convert wall time in tz to UTC by iterating the offset once.
    let utc = Date.UTC(get('year'), get('month') - 1, get('day'), hh, mm);
    for (let i = 0; i < 2; i++) {
      const local = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date(utc));
      const lg = (t: string) => Number(local.find((p) => p.type === t)?.value);
      const asUtc = Date.UTC(lg('year'), lg('month') - 1, lg('day'), lg('hour') % 24, lg('minute'));
      utc += Date.UTC(get('year'), get('month') - 1, get('day'), hh, mm) - asUtc;
    }
    if (utc > now.getTime()) return new Date(utc);
  }
  return new Date(now.getTime() + 86_400_000);
}

export function isDreamingDue(
  settings: Settings,
  now = new Date()
): { due: boolean; nextRunAt: string } {
  const next = nextDreamingRun(settings, now);
  if (!settings.dreamingEnabled) return { due: false, nextRunAt: next.toISOString() };
  const last = settings.lastDreamingAt ? Date.parse(settings.lastDreamingAt) : 0;
  // Due when the most recent scheduled slot (next - ~1 day) passed since last run.
  const prevSlot = nextDreamingRun(settings, new Date(now.getTime() - 86_400_000)).getTime();
  const slot = prevSlot <= now.getTime() ? prevSlot : next.getTime() - 86_400_000;
  return { due: last < slot, nextRunAt: next.toISOString() };
}
