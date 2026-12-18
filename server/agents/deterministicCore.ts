import { formatForecastDays } from '../integrations/liveDataSuite';
import { executeGoogleWorkspaceTool, GOOGLE_WORKSPACE_MCP_ID } from '../mcp/googleWorkspace';
import { foldHungarian, maskSensitiveIdentifiers } from '../memory/preferences';
import { fetchOpenMeteoWeather } from '../power/universalSuite';
import { getState } from '../state/store';

/**
 * Shared deterministic helpers (parse + morning brief), split out of
 * deterministicTools.ts to keep every source file under 1000 lines.
 */

export const norm = (s: string): string => foldHungarian(String(s || '')).toLowerCase();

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

  const [calendarRes, mailRes, weatherRes] = await Promise.allSettled([
    executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'list_calendar_events', {
      timeMin: budapestWallClockToIso(dayKey, 0, 0),
      timeMax: budapestWallClockToIso(dayKey, 23, 59),
      maxResults: 10,
    }),
    executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'search_messages', {
      query: 'is:unread newer_than:2d',
      maxResults: 5,
    }),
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
