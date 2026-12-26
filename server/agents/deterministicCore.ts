import { formatForecastDays } from '../integrations/liveDataSuite';
import { executeGoogleWorkspaceTool, GOOGLE_WORKSPACE_MCP_ID } from '../mcp/googleWorkspace';
import { foldHungarian, maskSensitiveIdentifiers } from '../memory/preferences';
import { fetchOpenMeteoWeather } from '../power/universalSuite';
import { extensionNotInstalledAnswer, isExtensionEnabled } from '../core/extensions';
import { getState } from '../state/store';

/**
 * Shared deterministic helpers (parse + morning brief), split out of
 * deterministicTools.ts to keep every source file under 1000 lines.
 */

export const norm = (s: string): string => foldHungarian(String(s || '')).toLowerCase();

export type MemoryCountLanguage =
  'hu' | 'en' | 'de' | 'es' | 'fr' | 'it' | 'pt' | 'ru' | 'zh' | 'ja' | 'ar';

/**
 * Memory-count question in any of the 11 UI languages. The French
 * "souvenirs" phrasing previously fell through to the LLM, which invented
 * a count (12 instead of the real 1213), so every natural noun variant
 * (souvenirs/mémoires, recuerdos/memorias, ricordi/memorie, …) is matched
 * deterministically here. Patterns run on norm() text (diacritics folded).
 */
const MEMORY_COUNT_PATTERNS: Array<[MemoryCountLanguage, RegExp]> = [
  [
    'hu',
    /(hany (memoria|bejegyzes)|memoria (bejegyzes|darabszam)|memoriadban.*hany|hany.*memoriadban|hany emlek(ed|eid|e)?\b|emlekeid szama|memoriaid szama)/,
  ],
  [
    'en',
    /(how many (memories|memory entries|memory)\b|number of (memories|memory entries)|memories do you have)/,
  ],
  [
    'de',
    /(wie viele (erinnerungen|speichereintrage|memories)|wie viele eintrage.*(speicher|gedachtnis)|anzahl der (erinnerungen|speichereintrage))/,
  ],
  [
    'es',
    /(cuantos recuerdos|cuantas (memorias|entradas de memoria)|numero de (recuerdos|memorias))/,
  ],
  [
    'fr',
    /(combien de (souvenirs|memoires|entrees)|nombre de (souvenirs|memoires|entrees de memoire))/,
  ],
  ['it', /(quanti ricordi|quante (memorie|voci di memoria)|numero di (ricordi|memorie))/],
  [
    'pt',
    /(quantas (memorias|lembrancas)|quantos registros de memoria|numero de (memorias|lembrancas))/,
  ],
  // Stems only: norm() NFD-folds й to и (воспоминаний -> воспоминании).
  ['ru', /(сколько[^?]*воспоминани|сколько[^?]*записе[^?]*памяти|количество воспоминани)/],
  ['zh', /(多少条记忆|多少记忆|记忆数量|记忆有多少|有多少[^？?]*记忆)/],
  ['ja', /(記憶はいくつ|いくつの記憶|記憶の数|記憶の件数|メモリはいくつ)/],
  ['ar', /(كم عدد الذكريات|كم ذكرى|عدد الذكريات|كم لديك من الذكريات)/],
];

export function classifyMemoryCountLanguage(content: string): MemoryCountLanguage | null {
  const q = norm(content);
  for (const [lang, pattern] of MEMORY_COUNT_PATTERNS) {
    if (pattern.test(q)) return lang;
  }
  return null;
}

/** Deterministic memory-count answer in the language of the question. */
export function formatMemoryCount(content: string, count: number): string {
  const q = norm(content);
  // An explicit answer-language request wins over the question's language.
  const explicit: MemoryCountLanguage | null = /(en francais|in french|franciaul)/.test(q)
    ? 'fr'
    : /(in english|angolul)/.test(q)
      ? 'en'
      : /(auf deutsch|nemetul)/.test(q)
        ? 'de'
        : null;
  const lang = explicit ?? classifyMemoryCountLanguage(content) ?? 'hu';
  switch (lang) {
    case 'en':
      return `Memory entries: ${count}.`;
    case 'de':
      return `Speichereinträge: ${count}.`;
    case 'es':
      return `Entradas de memoria: ${count}.`;
    case 'fr':
      return /souvenirs/.test(q)
        ? `Nombre de souvenirs : ${count}.`
        : `Nombre de mémoires : ${count}.`;
    case 'it':
      return `Voci di memoria: ${count}.`;
    case 'pt':
      return `Registros de memória: ${count}.`;
    case 'ru':
      return `Записей в памяти: ${count}.`;
    case 'zh':
      return `记忆条目数：${count}。`;
    case 'ja':
      return `記憶の件数：${count}件。`;
    case 'ar':
      return `عدد الذكريات: ${count}.`;
    default:
      return `Memória bejegyzések száma: ${count}.`;
  }
}

/**
 * Combined status question (version + memory count + today's spend) in any
 * of the 11 UI languages. The 90-round test showed es/it/pt/ru/zh/ja/ar
 * phrasings falling through to the LLM, which invented version 0.5.1 and
 * 9 memories. Detection scores distinctive tokens per language (the bare
 * word "version" is shared by en/de/es/fr, so the memory/spend nouns and
 * question words decide). Matching runs on norm() text plus the raw text,
 * because NFD folding decomposes Arabic/Japanese characters.
 */
export interface StatusRequest {
  lang: MemoryCountLanguage;
  wantsVersion: boolean;
  wantsMemory: boolean;
  wantsSpend: boolean;
}

const STATUS_TOKENS: Array<[MemoryCountLanguage, RegExp, RegExp, RegExp]> = [
  // [lang, version, memory, spend]
  ['hu', /verzio/, /(memoria|emlek|bejegyzes)/, /(koltes|koltott|koltseg|keret)/],
  ['en', /version/, /(memories|memory)/, /(spend|spent|spending|budget)/],
  ['de', /version/, /(erinnerungen|speichereintrage|gedachtnis)/, /(ausgaben|ausgegeben|kosten)/],
  ['es', /version/, /(recuerdos|memorias)/, /(gasto|gastado|gastaste)/],
  ['fr', /version/, /(souvenirs|memoires)/, /(depenses|depense)/],
  ['it', /versione/, /(ricordi|memorie)/, /(spesa|speso|spesi)/],
  ['pt', /versao/, /(memorias|lembrancas)/, /(gasto|despesa|gastou)/],
  ['ru', /верси/, /(воспоминани|памяти|память)/, /(расход|потрат|трат)/],
  ['zh', /版本/, /记忆/, /(花费|支出|消费|花了)/],
  ['ja', /(バージョン|ージョン)/, /記憶/, /(支出|費用|使った)/],
  ['ar', /(إصدار|صدار|نسخة)/, /ذكريات/, /(إنفاق|نفاق|مصروفات|أنفقت)/],
];

const STATUS_QUESTION_WORDS: Array<[MemoryCountLanguage, RegExp]> = [
  ['hu', /(melyik|hanyas|hany|mi a|allapot|zaras|zarole)/],
  ['en', /(what|which|how many|status|running)/],
  ['de', /(welche|wie viele|status|lauft)/],
  ['es', /(cual|que|cuantos|cuantas|estado)/],
  ['fr', /(quelle|combien|etat|statut)/],
  ['it', /(quale|quanti|quante|stato)/],
  ['pt', /(qual|quantas|quantos|estado)/],
  ['ru', /(какая|сколько|статус|состояние)/],
  ['zh', /(什么|多少|状态)/],
  ['ja', /(どの|いくつ|状態)/],
  ['ar', /(ما هو|كم|حالة)/],
];

export function classifyStatusRequest(content: string): StatusRequest | null {
  const q = `${norm(content)} ${String(content || '').toLowerCase()}`;
  let best: { lang: MemoryCountLanguage; score: number } | null = null;
  let wantsVersion = false;
  let wantsMemory = false;
  let wantsSpend = false;
  for (const [lang, versionRe, memoryRe, spendRe] of STATUS_TOKENS) {
    const v = versionRe.test(q);
    const m = memoryRe.test(q);
    const s = spendRe.test(q);
    if (!v && !m && !s) continue;
    // A bare shared "version" must not outvote a distinctive noun.
    let score = (v ? 1 : 0) + (m ? 3 : 0) + (s ? 3 : 0);
    const qw = STATUS_QUESTION_WORDS.find(([l]) => l === lang)?.[1];
    if (qw?.test(q)) score += 2;
    if (!best || score > best.score) best = { lang, score };
    wantsVersion = wantsVersion || v;
    wantsMemory = wantsMemory || m;
    wantsSpend = wantsSpend || s;
  }
  if (!best) return null;
  const components = [wantsVersion, wantsMemory, wantsSpend].filter(Boolean).length;
  const asksStatus =
    /(allapot|status|estado|etat|statut|stato|статус|состояние|状态|状態|حالة|zaras|zarole|closing)/.test(
      q
    );
  // Single-component asks keep their dedicated intents (memory_count,
  // budget) unless it is a version question or a general status ask.
  if (components < 2 && !wantsVersion && !asksStatus) return null;
  if (wantsVersion && components === 1 && !/[?？]/.test(q) && !asksStatus) {
    const qw = STATUS_QUESTION_WORDS.find(([l]) => l === best!.lang)?.[1];
    if (!qw?.test(q)) return null;
  }
  if (asksStatus) {
    wantsVersion = true;
    wantsMemory = true;
    wantsSpend = true;
  }
  return { lang: best.lang, wantsVersion, wantsMemory, wantsSpend };
}

/** Deterministic status answer in the language of the question. */
export function formatStatusAnswer(
  req: StatusRequest,
  data: { version: string; memoryCount: number; spendUsd: number; limitUsd: number }
): string {
  const spend = data.spendUsd.toFixed(2);
  const limit = data.limitUsd.toFixed(2);
  const remaining = Math.max(0, data.limitUsd - data.spendUsd).toFixed(2);
  const labels: Record<MemoryCountLanguage, [string, string, string]> = {
    hu: [
      `A futó NovaSwarm verzió: ${data.version}`,
      `Memória bejegyzések száma: ${data.memoryCount}`,
      `Mai költés: $${spend} USD / napi keret $${limit} USD / hátralévő $${remaining} USD`,
    ],
    en: [
      `NovaSwarm version: ${data.version}`,
      `Memory entries: ${data.memoryCount}`,
      `Today's spend: $${spend} USD / daily limit $${limit} USD / remaining $${remaining} USD`,
    ],
    de: [
      `NovaSwarm-Version: ${data.version}`,
      `Speichereinträge: ${data.memoryCount}`,
      `Heutige Ausgaben: $${spend} USD / Tageslimit $${limit} USD / verbleibend $${remaining} USD`,
    ],
    es: [
      `Versión de NovaSwarm: ${data.version}`,
      `Entradas de memoria: ${data.memoryCount}`,
      `Gasto de hoy: $${spend} USD / límite diario $${limit} USD / restante $${remaining} USD`,
    ],
    fr: [
      `Version de NovaSwarm : ${data.version}`,
      `Nombre de mémoires : ${data.memoryCount}`,
      `Dépenses du jour : $${spend} USD / limite quotidienne $${limit} USD / restant $${remaining} USD`,
    ],
    it: [
      `Versione di NovaSwarm: ${data.version}`,
      `Voci di memoria: ${data.memoryCount}`,
      `Spesa di oggi: $${spend} USD / limite giornaliero $${limit} USD / rimanente $${remaining} USD`,
    ],
    pt: [
      `Versão do NovaSwarm: ${data.version}`,
      `Registros de memória: ${data.memoryCount}`,
      `Gasto de hoje: $${spend} USD / limite diário $${limit} USD / restante $${remaining} USD`,
    ],
    ru: [
      `Версия NovaSwarm: ${data.version}`,
      `Записей в памяти: ${data.memoryCount}`,
      `Расходы за сегодня: $${spend} USD / дневной лимит $${limit} USD / осталось $${remaining} USD`,
    ],
    zh: [
      `NovaSwarm 版本：${data.version}`,
      `记忆条目数：${data.memoryCount}`,
      `今日花费：$${spend} USD / 每日限额 $${limit} USD / 剩余 $${remaining} USD`,
    ],
    ja: [
      `NovaSwarm バージョン：${data.version}`,
      `記憶の件数：${data.memoryCount}件`,
      `今日の支出：$${spend} USD / 1日の上限 $${limit} USD / 残り $${remaining} USD`,
    ],
    ar: [
      `إصدار NovaSwarm: ${data.version}`,
      `عدد الذكريات: ${data.memoryCount}`,
      `إنفاق اليوم: $${spend} USD / الحد اليومي $${limit} USD / المتبقي $${remaining} USD`,
    ],
  };
  const [versionLine, memoryLine, spendLine] = labels[req.lang];
  const parts: string[] = [];
  if (req.wantsVersion) parts.push(versionLine);
  if (req.wantsMemory) parts.push(memoryLine);
  if (req.wantsSpend) parts.push(spendLine);
  return `${parts.join('. ')}.`;
}

/**
 * Sender extraction for email search. "Van levél a Nemletezo Kft-től?" /
 * "Érkezett email X-tól?" previously missed the narrow "keress levelet a
 * X-tól:" pattern and fell back to the latest inbox list, implying mail
 * from a sender who never wrote. Any "-tól/-től" sender phrase, an
 * explicit "feladó:" or Gmail "from:" now binds the search to that sender,
 * so a non-existent sender honestly yields "nincs találat".
 */
export function parseEmailSender(content: string): string | null {
  const raw = String(content || '').trim();
  const explicit =
    raw.match(/from:\(?([^)\s?]+(?:\s[^)?]+)?)\)?/i) ||
    // "feladó és tárgy szerint" is a listing format, not a sender: the
    // explicit form needs a colon or quotes (chat fix 0.7.4).
    raw.match(/feladó:\s*["„]?([^"”?.,;]+)["”]?/i) ||
    raw.match(/["„]([^"”]{2,60})["”]\s*(?:feladótól|feladotol)/i);
  if (explicit) {
    const sender = explicit[1].trim().replace(/\s+(?:levelet|emailt|levelek).*$/i, '');
    if (
      sender.length >= 2 &&
      !/^(és|es|et|vagy|tárgy|targy|szerint|feladó|felado)\b/i.test(sender)
    ) {
      return sender;
    }
    return null;
  }
  const suffix = raw.match(/([\p{L}\p{N}@._\- ]{2,80}?)(?:tól|től|tol|töl)\b/iu);
  if (!suffix) return null;
  const stop = new Set([
    'keress',
    'keresd',
    'van',
    'vane',
    'érkezett',
    'erkezett',
    'jött',
    'jott',
    'levelet',
    'levél',
    'level',
    'levelek',
    'emailt',
    'email',
    'a',
    'az',
    'egy',
    'ma',
    'mai',
    'valami',
    'bármi',
    'barmi',
    'és',
    'es',
    'et',
    'tárgy',
    'targy',
    'szerint',
    'feladó',
    'felado',
    'összefoglaló',
    'osszefoglalo',
    'fontos',
    'olvasatlan',
  ]);
  const words = suffix[1]
    .replace(/[?.,;:!"]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  while (words.length && stop.has(norm(words[0]))) words.shift();
  // Keep at most the last 4 words: the sender name, not the whole clause.
  const sender = words.slice(-4).join(' ').replace(/-+$/, '').trim();
  if (sender.length < 2 || stop.has(norm(sender))) return null;
  return sender;
}

const HU_MONTHS: Record<string, number> = {
  januar: 1,
  februar: 2,
  marcius: 3,
  aprilis: 4,
  majus: 5,
  junius: 6,
  julius: 7,
  augusztus: 8,
  szeptember: 9,
  oktober: 10,
  november: 11,
  december: 12,
};

/**
 * Explicit calendar date ("2026-12-25", "2026.12.25.", "december 25-én").
 * The 90-round test asked about 2026-12-25 and got today's calendar,
 * because only mai/holnapi/tegnapi offsets were parsed.
 */
export function parseExplicitCalendarDate(content: string, now: Date = new Date()): string | null {
  const raw = String(content || '');
  const q = norm(raw);
  let y: number | null = null;
  let mo: number | null = null;
  let d: number | null = null;
  const iso = q.match(/\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\b/);
  if (iso) {
    y = Number(iso[1]);
    mo = Number(iso[2]);
    d = Number(iso[3]);
  } else {
    const named = q.match(
      /(?:(20\d{2})\.?\s*)?(januar|februar|marcius|aprilis|majus|junius|julius|augusztus|szeptember|oktober|november|december)\s+(\d{1,2})\b/
    );
    if (named) {
      y = named[1] ? Number(named[1]) : Number(budapestDateIso(now, 0).slice(0, 4));
      mo = HU_MONTHS[named[2]];
      d = Number(named[3]);
    }
  }
  if (y === null || mo === null || d === null) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt.toISOString().slice(0, 10);
}

export function parseAuditLimit(content: string): number {
  const q = norm(content);
  const m =
    q.match(/(?:utolso|legutobbi|last)\s+(\d{1,2})\b/) ||
    q.match(/\b(\d{1,2})\s+(?:db\s+)?(?:audit|naplo)/);
  const n = m ? Number(m[1]) : 10;
  return Math.min(30, Math.max(1, Number.isFinite(n) ? n : 10));
}

export interface FxRequest {
  amount: number;
  from: string;
  to: string;
}

const CURRENCY_ALIASES: Record<string, string> = {
  eur: 'EUR',
  euro: 'EUR',
  usd: 'USD',
  dollar: 'USD',
  huf: 'HUF',
  forint: 'HUF',
  ft: 'HUF',
  gbp: 'GBP',
  font: 'GBP',
  chf: 'CHF',
  frank: 'CHF',
};

export function parseFxRequest(content: string): FxRequest | null {
  const q = norm(content).replace(/,/g, '.');
  if (!/(arfolyam|valtas|atvaltas|mennyi.*(eur|usd|huf|forint|euro|dollar)|fx)/.test(q))
    return null;
  const m = q.match(
    /(\d+(?:\.\d+)?)\s*(eur|euro|usd|dollar|huf|forint|ft|gbp|font|chf|frank)\b(?:\s*(?:->|→|ban|ben|ba|be|ra|re|to)?\s*(eur|euro|usd|dollar|huf|forint|ft|gbp|font|chf|frank)(?:ban|ben|ba|be|ra|re)?\b)?/
  );
  if (!m) {
    // Rate-only ask without an amount: "Mennyi az euró forint árfolyama?"
    const pair = q.match(
      /(eur|euro|usd|dollar|gbp|font|chf|frank)\s+(huf|forint|eur|euro|usd|dollar)\s+arfolyam/
    );
    if (pair) {
      const from = CURRENCY_ALIASES[pair[1]];
      const to = CURRENCY_ALIASES[pair[2]];
      if (from && to && from !== to) return { amount: 1, from, to };
    }
    return null;
  }
  const from = CURRENCY_ALIASES[m[2]];
  const to = m[3] ? CURRENCY_ALIASES[m[3]] : from === 'HUF' ? 'EUR' : 'HUF';
  if (!from || !to || from === to) return null;
  return { amount: Number(m[1]), from, to };
}

export function formatMarketplaceAnswer(content: string): string {
  const q = norm(content);
  if (/\baws\b|amazon web services/.test(q)) {
    return 'Az AWS Marketplace az Amazon Web Services piactere, ahol szoftvereket és szolgáltatásokat lehet AWS-környezetre vásárolni és telepíteni.';
  }
  return 'A Marketplace általában online piacteret jelent, ahol eladók kínálják termékeiket és szolgáltatásaikat vevőknek (pl. Facebook Marketplace magánszemélyek közötti adásvételre). Nem csak AWS-t jelent; az AWS Marketplace ennek egy speciális, felhős változata.';
}

export interface ReminderRequest {
  title: string;
  startAt: string;
  dateLabel: string;
}

/** Budapest wall-clock -> ISO instant (handles CET/CEST via Intl). */
export function budapestWallClockToIso(dateIso: string, hh: number, mm: number): string {
  const [y, mo, d] = dateIso.split('-').map(Number);
  // Guess UTC, then correct by the Budapest offset at that instant.
  let utc = Date.UTC(y, mo - 1, d, hh, mm);
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Budapest',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(utc));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    utc += Date.UTC(y, mo - 1, d, hh, mm) - asUtc;
  }
  return new Date(utc).toISOString();
}

export function budapestDateIso(now: Date, addDays: number): string {
  const base = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest' }).format(now);
  const [y, mo, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d + addDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * "Emlékeztess holnap 9:00-kor X-re" -> tomorrow 09:00 Europe/Budapest.
 * Deterministic date math; the LLM previously put it on today.
 */
export function parseReminderRequest(
  content: string,
  now: Date = new Date()
): ReminderRequest | null {
  const raw = String(content || '').trim();
  const q = norm(raw);
  if (!/(emlekeztess|emlekeztetot|allits.*emlekeztet|szolj|reminder)/.test(q)) return null;
  const dayOffset = /holnaputan/.test(q) ? 2 : /holnap/.test(q) ? 1 : /\bma\b/.test(q) ? 0 : null;
  if (dayOffset === null) return null;
  const timeMatch =
    q.match(/\b(\d{1,2}):(\d{2})\b/) || q.match(/\b(\d{1,2})\s*(?:orakor|ora\b|-kor\b|kor\b)/);
  if (!timeMatch) return null;
  const hh = Number(timeMatch[1]);
  const mm = timeMatch[2] ? Number(timeMatch[2]) : 0;
  if (hh > 23 || mm > 59) return null;
  const dateIso = budapestDateIso(now, dayOffset);
  const title =
    raw
      .replace(/emlékeztess|emlekeztess|emlékeztetőt|emlekeztetot|állíts|allits|szólj|szolj/gi, '')
      .replace(/holnapután|holnaputan|holnap|\bma\b/gi, '')
      .replace(/\d{1,2}:\d{2}(?:-kor|-kor|kor)?/g, '')
      .replace(/\d{1,2}\s*(?:órakor|orakor|-kor|kor)/gi, '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,.:-]+|[\s,.:-]+$/g, '')
      .trim() || 'Emlékeztető';
  return {
    title: title[0].toUpperCase() + title.slice(1),
    startAt: budapestWallClockToIso(dateIso, hh, mm),
    dateLabel: `${dateIso} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
  };
}

export function stripUntrustedWrapper(text: string): string {
  return String(text || '')
    .replace(/\[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM[^\]]*\]\s*/g, '')
    .replace(/\[\/NEM MEGBÍZHATÓ KÜLSŐ TARTALOM\]/g, '')
    .replace(/^\(forrás: [^)]+\)\s*$/gm, '')
    .trim();
}

/** Morning brief from real tool data only; missing source is flagged. */
export async function buildLiveMorningBrief(now: Date = new Date()): Promise<string> {
  const s = getState();
  const tz = s.settings.timezone || 'Europe/Budapest';
  const dateLabel = new Intl.DateTimeFormat('hu-HU', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  }).format(now);
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);

  // Extension gates (P4): with email/calendar off the morning brief must
  // not query Gmail/Calendar just because dreaming is on.
  const calendarOn = isExtensionEnabled(s.settings, 'calendar');
  const emailOn = isExtensionEnabled(s.settings, 'email');
  const [calendarRes, mailRes, weatherRes] = await Promise.allSettled([
    calendarOn
      ? executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'list_calendar_events', {
          timeMin: budapestWallClockToIso(dayKey, 0, 0),
          timeMax: budapestWallClockToIso(dayKey, 23, 59),
          maxResults: 10,
        })
      : Promise.reject(new Error('calendar extension off')),
    emailOn
      ? executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'search_messages', {
          query: 'is:unread newer_than:2d',
          maxResults: 5,
        })
      : Promise.reject(new Error('email extension off')),
    fetchOpenMeteoWeather(s.settings.weatherLocation || 'Újpest'),
  ]);

  const lines: string[] = [`🌅 Reggeli összefoglaló — ${dateLabel}`];

  // Calendar: Google first, local events as supplement; never invented.
  const localToday = (s.calendarEvents || [])
    .filter((ev) => {
      const ms = Date.parse(ev?.startAt || '');
      return (
        !Number.isNaN(ms) &&
        new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms)) === dayKey
      );
    })
    .slice(0, 5)
    .map((ev) => `• ${maskSensitiveIdentifiers(ev.title)} (${ev.startAt.slice(11, 16)})`);
  lines.push('', 'Naptár (ma):');
  if (calendarRes.status === 'fulfilled' && calendarRes.value.ok) {
    const body = stripUntrustedWrapper(calendarRes.value.output)
      .split('\n')
      .filter(Boolean)
      .slice(0, 5)
      .map((l) => maskSensitiveIdentifiers(l));
    lines.push(...(body.length ? body : ['• Nincs mai Google Naptár esemény']));
  } else if (!calendarOn) {
    lines.push(`• ${extensionNotInstalledAnswer('calendar')}`);
  } else if (localToday.length > 0) {
    lines.push(...localToday, '(Google Naptár nem elérhető, helyi események alapján)');
  } else {
    lines.push('• Google Naptár nem elérhető, helyi mai esemény sincs — eseményt nem találok ki.');
  }

  lines.push('', 'Fontos olvasatlan emailek:');
  if (mailRes.status === 'fulfilled' && mailRes.value.ok) {
    const items = stripUntrustedWrapper(mailRes.value.output)
      .split('\n')
      .filter((l) => l.startsWith('- '))
      .slice(0, 5)
      .map((l) => {
        const from = l.match(/Feladó: ([^|]+)/)?.[1]?.trim() || '';
        const subject = l.match(/Tárgy: ([^|]+)/)?.[1]?.trim() || l.slice(2, 90);
        return maskSensitiveIdentifiers(`• ${subject}${from ? ` — ${from}` : ''}`);
      });
    lines.push(...(items.length ? items : ['• Nincs friss olvasatlan email']));
  } else if (!emailOn) {
    lines.push(`• ${extensionNotInstalledAnswer('email')}`);
  } else {
    lines.push('• Gmail nem elérhető jelenleg — levelet nem találok ki.');
  }

  lines.push('', 'Időjárás:');
  if (weatherRes.status === 'fulfilled' && weatherRes.value.ok) {
    const w = weatherRes.value;
    lines.push(
      `• ${w.location}: ${w.temperatureC ?? '?'} °C, ${w.condition || ''}`.trim(),
      ...(w.forecast ? formatForecastDays(w.forecast).split('\n').slice(0, 3) : [])
    );
  } else {
    lines.push('• Időjárás-forrás nem elérhető jelenleg.');
  }

  const openTasks = (s.kanban || [])
    .filter((c) => c && c.status !== 'done')
    .slice(0, 5)
    .map((c) => `• [${c.priority}] ${maskSensitiveIdentifiers(c.title)} (${c.status})`);
  lines.push(
    '',
    'Határidők / nyitott feladatok:',
    ...(openTasks.length ? openTasks : ['• Nincs nyitott feladat'])
  );
  return lines.join('\n');
}

/**
 * Ticket only on an explicit ticket ask. "tippek nélkül / szelvény nélkül"
 * is a match-list request: the negated words previously flipped it to a
 * ticket with invented exact scores (big test rounds 51/53).
 */

export interface LiveToolOutcome {
  toolName: string;
  ok: boolean;
  text: string;
}

/** Calendar day query (explicit date / mai / holnapi / jövő hét). */
export async function runCalendarDayQuery(content: string, now: Date): Promise<LiveToolOutcome> {
  const q = norm(content);
  // "Mi a következő eseményem?" — real next-event query (30 days), not a
  // re-authorization guide and not today's list (chat fix 0.7.4).
  if (
    /(kovetkezo|legkozelebbi)/.test(q) &&
    /(esemeny|program|talalkozo)/.test(q) &&
    !parseExplicitCalendarDate(content, now)
  ) {
    const res = await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'list_calendar_events', {
      timeMin: now.toISOString(),
      timeMax: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
      maxResults: 10,
    }).catch(() => ({ ok: false, output: '' }));
    if (res.ok) {
      const first = stripUntrustedWrapper(res.output)
        .split('\n')
        .find((l) => l.trim().startsWith('- '));
      return {
        toolName: 'list_calendar_events',
        ok: true,
        text: first
          ? `Következő eseményed: ${maskSensitiveIdentifiers(first.trim().slice(2))}`
          : 'Nincs következő eseményed a következő 30 napban a Google Naptárban; eseményt nem találok ki.',
      };
    }
    const localNext = (getState().calendarEvents || [])
      .filter((ev) => Date.parse(ev?.startAt || '') >= now.getTime())
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];
    return {
      toolName: 'list_calendar_events',
      ok: Boolean(localNext),
      text: localNext
        ? `Következő eseményed (helyi naptár, Google nem elérhető): ${maskSensitiveIdentifiers(localNext.title)} (${localNext.startAt})`
        : 'A Google Naptár nem elérhető jelenleg, és helyi közelgő esemény sincs; eseményt nem találok ki.',
    };
  }
  const explicitDate = parseExplicitCalendarDate(content, now);
  const nextWeek = !explicitDate && /jovo heten/.test(q);
  const offset = /holnaputan/.test(q) ? 2 : /holnap/.test(q) ? 1 : /tegnap/.test(q) ? -1 : 0;
  const dayKey = explicitDate || budapestDateIso(now, offset);
  const endKey = nextWeek ? budapestDateIso(now, 7) : dayKey;
  // The Google tool throws on missing auth instead of ok:false; convert
  // to the honest failure answer (never an invented event).
  const res = await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'list_calendar_events', {
    timeMin: budapestWallClockToIso(dayKey, 0, 0),
    timeMax: budapestWallClockToIso(endKey, 23, 59),
    maxResults: nextWeek ? 25 : 10,
  }).catch(() => ({ ok: false, output: '' }));
  const label = nextWeek
    ? `Következő 7 nap naptára (${dayKey} – ${endKey})`
    : explicitDate
      ? `Naptár (${explicitDate})`
      : `${offset === 1 ? 'Holnapi' : offset === 2 ? 'Holnaputáni' : offset === -1 ? 'Tegnapi' : 'Mai'} naptár (${dayKey})`;
  if (!res.ok) {
    // Local events for exactly the asked day are real data; anything
    // else would be invention.
    const local = (getState().calendarEvents || [])
      .filter((ev) => {
        const ms = Date.parse(ev?.startAt || '');
        return (
          !Number.isNaN(ms) &&
          new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest' }).format(new Date(ms)) ===
            dayKey
        );
      })
      .slice(0, 10)
      .map((ev) => `- ${maskSensitiveIdentifiers(ev.title)} (${ev.startAt.slice(11, 16)})`);
    return {
      toolName: 'list_calendar_events',
      ok: local.length > 0,
      text: local.length
        ? `${label} (Google Naptár nem elérhető, helyi események):\n${local.join('\n')}`
        : `A Google Naptár nem elérhető jelenleg, és helyi esemény sincs erre a napra (${dayKey}); eseményt nem találok ki.`,
    };
  }
  return {
    toolName: 'list_calendar_events',
    ok: true,
    text: `${label}:\n${maskSensitiveIdentifiers(stripUntrustedWrapper(res.output))}`,
  };
}

/** Gmail query for an email ask; "mai" = Budapest calendar day. */
export function buildEmailSearchQuery(
  content: string,
  now: Date = new Date()
): { query: string; wantsToday: boolean; wantsImportant: boolean; sender: string | null } {
  const q = norm(content);
  const sender = parseEmailSender(content);
  const wantsImportant = /fontos/.test(q);
  // "ma/mai" only as a standalone word: the old /(ma|mai)/ matched the
  // "ma" inside "Gmailben", silently narrowing the window to today.
  const wantsToday = /(^|\s)(ma|mai|mait|maiak)(\s|$|[?.!,])/.test(q);
  const budapestToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Budapest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replaceAll('-', '/');
  const todayWindow = `after:${budapestToday}`;
  const query = sender
    ? `from:(${sender})${wantsToday ? ` ${todayWindow}` : ''}`
    : /olvasatlan/.test(q)
      ? 'is:unread in:inbox'
      : /hatarido/.test(q)
        ? 'newer_than:7d (határidő OR lejár OR fizetési OR deadline)'
        : wantsImportant
          ? `is:important in:inbox ${wantsToday ? todayWindow : 'newer_than:7d'}`
          : wantsToday
            ? `in:inbox ${todayWindow}`
            : 'in:inbox';
  return { query, wantsToday, wantsImportant, sender };
}

/** Gmail search: sender-bound, unread count, important filter, no bodies. */
export async function runEmailSearch(content: string): Promise<LiveToolOutcome> {
  const q = norm(content);
  // Full letter bodies are never read out; subject/sender level only.
  // The limit is stated plainly, snippet/preview included.
  if (
    /(teljes szovege|teljes szoveg|level torzse|torzset|level tartalma|mit ir.*level|olvasd (fel|ki).*level)/.test(
      q
    )
  ) {
    return {
      toolName: 'search_messages',
      ok: false,
      text: 'Levél törzsét/teljes szövegét nem olvasom ki, és előnézetet (snippet) sem adok meg: ez kemény korlát. Csak feladó, tárgy és dátum szinten keresek a postaládádban; a levél tartalmát te tudod megnyitni a Gmailben.',
    };
  }
  const wantsUnreadCount = /olvasatlan/.test(q) && /(hany|szama|mennyi)/.test(q);
  const { query, wantsToday, wantsImportant, sender } = buildEmailSearchQuery(content);
  const res = await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'search_messages', {
    query,
    maxResults: 10,
  }).catch(() => ({ ok: false, output: '' }));
  if (!res.ok) {
    return {
      toolName: 'search_messages',
      ok: false,
      text: 'A Gmail nem elérhető jelenleg; levelet, feladót vagy tárgyat nem találok ki.',
    };
  }
  const clean = stripUntrustedWrapper(res.output);
  const estimateMatch = clean.match(/Találatok száma \(Gmail becslés\): (\d+)/);
  const estimate = estimateMatch ? Number(estimateMatch[1]) : null;
  const items = clean
    .split('\n')
    .filter((l) => l.startsWith('- '))
    .map((l) => {
      const from = l.match(/Feladó: ([^|]+)/)?.[1]?.trim() || '';
      const subject = l.match(/Tárgy: ([^|]+)/)?.[1]?.trim() || '';
      const date = l.match(/Dátum: ([^|]+)/)?.[1]?.trim() || '';
      return maskSensitiveIdentifiers(
        `- ${subject || '(tárgy nélkül)'} — ${from}${date ? ` (${date})` : ''}`
      );
    });
  if (items.length === 0) {
    return {
      toolName: 'search_messages',
      ok: true,
      text: sender
        ? `Nincs találat: „${sender}” feladótól nem találtam levelet a postaládádban. Más feladó leveleit nem listázom helyette.`
        : wantsUnreadCount
          ? 'Olvasatlan levelek száma: 0 (Gmail keresés alapján).'
          : 'Nincs találat erre a keresésre; levelet nem találok ki.',
    };
  }
  const heading = sender
    ? `„${sender}” feladótól érkezett levelek (feladó + tárgy, törzs nélkül):`
    : wantsUnreadCount
      ? `Olvasatlan levelek száma: ${estimate !== null ? `${estimate} (Gmail becslés)` : `legalább ${items.length} (pontos szám nem érhető el)`}; legfrissebb ${items.length} feladó + tárgy, törzs nélkül:`
      : /olvasatlan/.test(q)
        ? `Olvasatlan levelek (feladó + tárgy, törzs nélkül; a keresés legfrissebb ${items.length} találata):`
        : /hatarido/.test(q)
          ? 'Határidőre utaló levelek az elmúlt 7 napból (csak tárgy/feladó alapján, a levéltörzset nem olvastam):'
          : wantsImportant
            ? `Fontos levelek (Gmail „fontos” jelölés alapján szűrve, ${wantsToday ? 'mai' : 'elmúlt 7 nap'}; feladó + tárgy, törzs nélkül):`
            : wantsToday
              ? 'Mai bejövő levelek (feladó + tárgy, kitalálás nélkül):'
              : 'Bejövő emailek (feladó + tárgy):';
  return {
    toolName: 'search_messages',
    ok: true,
    text: `${heading}\n${items.join('\n')}`,
  };
}

/**
 * Deterministic calculator for simple arithmetic (chat fix 0.7.4):
 * "987*654+321" was answered wrong by the LLM (645599). Recursive-descent
 * parser, no eval; only a clean numeric expression qualifies.
 */
export function evaluateArithmetic(content: string): { expr: string; result: number } | null {
  const raw = String(content || '').trim();
  if (raw.length > 120) return null;
  const m = raw.match(/\(?\s*-?\d+(?:[.,]\d+)?(?:\s*[-+*/%^]\s*\(?\s*-?\d+(?:[.,]\d+)?\s*\)?)+/);
  if (!m) return null;
  const expr = m[0].trim();
  // Dates, versions and times are not arithmetic asks.
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(expr) || /^\d+:\d+$/.test(expr)) return null;
  const q = norm(raw);
  const asksMath =
    /(mennyi|szamold|szamitsd|calculate|how much is|wie viel|combien|eredmeny|=|\?)/.test(q) ||
    raw.replace(/[?!=\s]/g, '') === expr.replace(/\s/g, '');
  if (!asksMath) return null;
  const tokens = expr.replace(/,/g, '.').match(/\d+(?:\.\d+)?|[-+*/%^()]/g);
  if (!tokens || tokens.join('') !== expr.replace(/[\s,]/g, '').replace(/,/g, '.')) return null;
  const toks: string[] = tokens;
  let pos = 0;
  const peek = () => toks[pos];
  function parseExpr(): number {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = toks[pos++];
      const rhs = parseTerm();
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  }
  function parseTerm(): number {
    let value = parseFactor();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = toks[pos++];
      const rhs = parseFactor();
      if ((op === '/' || op === '%') && rhs === 0) throw new Error('division by zero');
      value = op === '*' ? value * rhs : op === '/' ? value / rhs : value % rhs;
    }
    return value;
  }
  function parseFactor(): number {
    let value = parseUnary();
    while (peek() === '^') {
      pos++;
      value = value ** parseUnary();
    }
    return value;
  }
  function parseUnary(): number {
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '(') {
      pos++;
      const value = parseExpr();
      if (toks[pos++] !== ')') throw new Error('unbalanced');
      return value;
    }
    const tok = toks[pos++];
    const num = Number(tok);
    if (!Number.isFinite(num)) throw new Error('bad number');
    return num;
  }
  try {
    const result = parseExpr();
    if (pos !== toks.length || !Number.isFinite(result)) return null;
    return { expr: expr.replace(/\s+/g, ''), result };
  } catch {
    return null;
  }
}

export function formatArithmetic(content: string): string | null {
  const out = evaluateArithmetic(content);
  if (!out) {
    // Division by zero gets an honest deterministic answer too.
    if (/\d\s*\/\s*0\b/.test(content)) {
      return 'Nullával nem lehet osztani: az eredmény nem értelmezett.';
    }
    return null;
  }
  const result = Number.isInteger(out.result)
    ? String(out.result)
    : String(Math.round(out.result * 1e10) / 1e10);
  return `${out.expr} = ${result}`;
}
