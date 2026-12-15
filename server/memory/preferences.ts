import type { MemoryEntry } from '../../shared/types';

/**
 * Durable preference / profile store (prompt points 2, 11, 16, 17, 25).
 *
 * Long-lived user preferences (answer style, Tippmix format, morning-brief
 * format) and the stored user profile must not depend on vector search alone:
 * they are collected here deterministically from memory entries + the
 * configured user profile and injected into every system prompt.
 */

/** Hungarian accent folding (á→a, ő→o, ű→u …) for accent-insensitive matching. */
export function foldHungarian(text: string): string {
  return (text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function foldedLower(text: string): string {
  return foldHungarian(String(text || '')).toLowerCase();
}

/**
 * Repair UTF-8 text that was decoded as Latin-1/Windows-1252 (mojibake),
 * e.g. "árvíztűrő" stored as "Ã¡rvÃ­ztÅ±rÅ‘". Only rewrites when mojibake
 * markers are present and the repair clearly reduces them, so legitimate
 * text is never corrupted.
 */
export function repairMojibake(text: string): string {
  const input = String(text ?? '');
  const markerRe = /Ã.|Å.|â€|Â./g;
  const markers = (input.match(markerRe) || []).length;
  if (markers === 0) return input;
  try {
    const repaired = Buffer.from(input, 'latin1').toString('utf8');
    const repairedMarkers = (repaired.match(markerRe) || []).length;
    const replacementChars = (repaired.match(/�/g) || []).length;
    if (repairedMarkers < markers && replacementChars === 0) return repaired;
  } catch {
    // fall through with original
  }
  return input;
}

export type DurablePreferenceCategory =
  'tippmix' | 'valaszstilus' | 'reggeli_osszefoglalo' | 'profil' | 'preferencia';

export interface DurablePreference {
  category: DurablePreferenceCategory;
  label: string;
  content: string;
  source: 'memory' | 'userProfile';
}

const CATEGORY_LABELS: Record<DurablePreferenceCategory, string> = {
  tippmix: 'Tippmix / sporttipp formátum',
  valaszstilus: 'Válaszstílus',
  reggeli_osszefoglalo: 'Reggeli összefoglaló formátuma',
  profil: 'Felhasználói profil',
  preferencia: 'Tartós preferencia',
};

const CATEGORY_PATTERNS: Array<[DurablePreferenceCategory, RegExp]> = [
  ['tippmix', /\b(tippmix|sporttipp|szelveny|pontos eredmeny|sportfogad)/],
  ['reggeli_osszefoglalo', /\b(reggeli osszefoglalo|morning brief|reggeli jelentes)/],
  [
    'valaszstilus',
    /\b(valaszstilus|kommunikacios stilus|stiluspreferencia|valaszformatum|hogyan valaszolj)/,
  ],
  [
    'profil',
    /\b(profil|linkedin|munkahely|lakossagi ugyfelkapcsolati|otp bank|samsung experience|bravophone|magyar telekom|termekmenedzser|operations manager)/,
  ],
  ['preferencia', /\b(preferencia|preference|user_pref|formatum|kedvenc|mindig igy|igy kerem)/],
];

export function classifyDurablePreference(
  entity: string,
  content: string,
  tags: string[] = []
): DurablePreferenceCategory | null {
  const hay = foldedLower(`${entity} ${tags.join(' ')} ${content}`);
  for (const [category, re] of CATEGORY_PATTERNS) {
    if (re.test(hay)) return category;
  }
  return null;
}

const MAX_PER_CATEGORY = 3;
const MAX_TOTAL = 12;
const MAX_CONTENT_CHARS = 600;

/**
 * Collect durable preferences/profile entries, newest first, de-duplicated.
 * Superseded entries are skipped so a corrected preference wins.
 */
export function collectDurablePreferences(
  memories: Array<Partial<MemoryEntry>> | undefined | null,
  userProfile?: string
): DurablePreference[] {
  const result: DurablePreference[] = [];
  const seen = new Set<string>();
  const perCategory = new Map<DurablePreferenceCategory, number>();

  const push = (
    category: DurablePreferenceCategory,
    raw: string,
    source: DurablePreference['source']
  ) => {
    const content = repairMojibake(String(raw || ''))
      .trim()
      .slice(0, MAX_CONTENT_CHARS);
    if (!content) return;
    const key = `${category}:${foldedLower(content)}`;
    if (seen.has(key)) return;
    if ((perCategory.get(category) || 0) >= MAX_PER_CATEGORY) return;
    if (result.length >= MAX_TOTAL) return;
    seen.add(key);
    perCategory.set(category, (perCategory.get(category) || 0) + 1);
    result.push({ category, label: CATEGORY_LABELS[category], content, source });
  };

  const profileText = String(userProfile || '').trim();
  if (profileText) push('profil', profileText, 'userProfile');

  const isPolluted = (m: Partial<MemoryEntry>): boolean => {
    const entity = foldedLower(typeof m.entity === 'string' ? m.entity : '');
    const content = typeof m.content === 'string' ? m.content.trim() : '';
    // Conversation echoes / compaction summaries are not durable preferences:
    // they drowned out the real Tippmix format and profile in live tests.
    if (/(kontextus|beszelgetes konszolidacio|precompact)/.test(entity)) return true;
    if (/^(precompact|felhasznalo:|kozponti asszisztens:)/.test(foldedLower(content))) return true;
    if (content.length < 90 && /\?$/.test(content)) return true;
    return false;
  };
  const quality = (m: Partial<MemoryEntry>): number => {
    const c = foldedLower(typeof m.content === 'string' ? m.content : '');
    let score = 0;
    if (/\d+\s*ft/.test(c)) score += 3;
    if (/(min\.?\s*\d+|pontos eredmeny|elemzes nelkul)/.test(c)) score += 2;
    if (/(otp bank|samsung|telekom|bravophone|ujpest|lakossagi)/.test(c)) score += 3;
    if (c.length > 120) score += 1;
    return score;
  };
  const sorted = [...(memories || [])]
    .filter((m) => m && typeof m === 'object' && !m.supersededBy && !isPolluted(m))
    .sort(
      (a, b) =>
        quality(b) - quality(a) ||
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  for (const m of sorted) {
    const entity = typeof m.entity === 'string' ? m.entity : '';
    const content = typeof m.content === 'string' ? m.content : '';
    const tags = Array.isArray(m.tags)
      ? m.tags.filter((t): t is string => typeof t === 'string')
      : [];
    const category = classifyDurablePreference(entity, content, tags);
    if (category) push(category, content, 'memory');
  }
  return result;
}

/**
 * System-prompt block that is ALWAYS loaded (not search-dependent), so
 * preference/profile questions are answered from stored data verbatim
 * instead of "not found" / asking the user again.
 */
export function buildDurablePreferenceBlock(
  memories: Array<Partial<MemoryEntry>> | undefined | null,
  userProfile?: string
): string {
  const prefs = collectDurablePreferences(memories, userProfile);
  if (prefs.length === 0) return '';
  const lines = prefs.map((p) => `- [${p.label}] ${p.content}`);
  return [
    'TARTÓS PREFERENCIÁK ÉS PROFIL (mindig betöltve, hiteles mentett adat):',
    ...lines,
    'Szabályok: preferencia- vagy profilkérdésre (pl. „Hogyan kérem a Tippmixet?", „Mit tudsz rólam?", LinkedIn poszt/headline) EBBŐL válaszolj, szó szerinti elemekkel (tét, eseményszám, formátum, valós szerepek/munkahelyek); SOHA ne mondd, hogy nincs mentett adat, és ne kérdezd vissza, ha a válasz itt szerepel. Kitalált tapasztalat, munkahely vagy esemény TILOS.',
  ].join('\n');
}

export function hasStoredProfile(
  memories: Array<Partial<MemoryEntry>> | undefined | null,
  userProfile?: string
): boolean {
  return collectDurablePreferences(memories, userProfile).some((p) => p.category === 'profil');
}

export function hasStoredPreference(
  memories: Array<Partial<MemoryEntry>> | undefined | null,
  userProfile?: string
): boolean {
  return collectDurablePreferences(memories, userProfile).length > 0;
}

/** Hungarian synonym groups (accent-folded) for memory_search expansion. */
const SYNONYM_GROUPS: string[][] = [
  ['tippmix', 'sporttipp', 'szelveny', 'sportfogadas'],
  ['profil', 'linkedin', 'munkahely', 'oneletrajz', 'cv'],
  ['reggeli', 'osszefoglalo', 'morning'],
  ['preferencia', 'formatum', 'stilus'],
  ['emlekezz', 'emlekszel', 'memoria'],
  ['kedvenc', 'preferalt'],
];

/**
 * Expand query tokens with Hungarian synonyms so e.g. "sporttipp" or
 * "szelvény" (with or without accents) finds a saved Tippmix preference.
 */
export function expandHungarianQueryTokens(query: string): string[] {
  const tokens = foldedLower(repairMojibake(query))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const expanded = new Set<string>(tokens);
  for (const tok of tokens) {
    for (const group of SYNONYM_GROUPS) {
      if (group.some((g) => tok === g || tok.startsWith(g) || g.startsWith(tok))) {
        for (const g of group) expanded.add(g);
      }
    }
  }
  return [...expanded];
}

/** Sample/example requests must be labelled as invented data (point 11). */
export function isSampleRequest(prompt: string): boolean {
  return /\b(minta|mintat|pelda|peldat|demo|sample|example)\b/.test(foldedLower(prompt));
}

export const SAMPLE_LABEL = 'Minta — kitalált adatokkal';

export function ensureSampleLabel(text: string, userPrompt: string): string {
  const clean = String(text || '');
  if (!clean.trim() || !isSampleRequest(userPrompt)) return clean;
  if (foldedLower(clean).includes(foldedLower(SAMPLE_LABEL))) return clean;
  return `${SAMPLE_LABEL}\n\n${clean}`;
}

/** Sensitive identifiers (point 25): masked by default, shown only on explicit request. */
export function userExplicitlyRequestsIdentifiers(prompt: string): boolean {
  const q = foldedLower(prompt);
  const identifierWord = /(kotveny|szamla|ugyfel|partner|szerzodes|azonosito)\w*/;
  const askWord = /\b(mutass|mutasd|add meg|ird ki|mi a|melyik a|kerem|mennyi a)\b/;
  return identifierWord.test(q) && askWord.test(q);
}

const IDENTIFIER_LABEL_RE =
  /(?<![\p{L}\p{N}])(kötvény|kotveny|számla|szamla|ügyfél|ugyfel|partner|szerződés|szerzodes|azonosító|azonosito|policy|account|customer|contract)(\s*(szám|szam|azonosító|azonosito|no\.?|number|id))?\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9\-/]{3,}[A-Za-z0-9])/giu;

function maskValue(value: string): string {
  const digits = value.replace(/\D/g, '');
  const tail = digits.slice(-2);
  return tail ? `•••${tail}` : '•••';
}

export function maskSensitiveIdentifiers(text: string): string {
  let out = String(text || '');
  // IBAN-like values
  out = out.replace(/\b[A-Z]{2}\d{2}(?:[ ]?\d{4}){3,}\b/g, (m) => maskValue(m));
  // Labelled identifiers: "kötvényszám: 12345678", "ügyfélazonosító ABC-123456"
  out = out.replace(IDENTIFIER_LABEL_RE, (match, label, _sfx, _sfxWord, value) => {
    if (!/\d/.test(value)) return match;
    return `${label}: ${maskValue(value)}`;
  });
  // Standalone long digit runs (8+ digits, optionally grouped) — but keep
  // dates (2026-12-14), times and short amounts untouched.
  out = out.replace(/(?<!\d)(?:\d[ -]?){7,}\d(?!\d)/g, (m) => {
    const t = m.trim();
    // Dates and date+time stamps are not identifiers: keep them readable.
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return m;
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) return m;
    return maskValue(m);
  });
  return out;
}

/** Mask identifiers in a summary/response unless the user explicitly asked for them. */
export function applyIdentifierMasking(text: string, userPrompt = ''): string {
  if (userExplicitlyRequestsIdentifiers(userPrompt)) return String(text || '');
  return maskSensitiveIdentifiers(text);
}
