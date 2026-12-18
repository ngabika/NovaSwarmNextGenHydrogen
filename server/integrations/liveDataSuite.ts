import { safeFetch } from '../security/safeFetch';

/**
 * Élő adat eszközök kulcs nélküli, ingyenes forrásokból:
 * - időjárás-előrejelzés dátumvalidálással (ma/holnap/holnapután),
 * - hírek RSS-ből (Google News HU) dátummal és forrásmegjelöléssel,
 * - jövőbeli meccslista (ESPN nyilvános scoreboard API, kulcs nélkül)
 *   Tippmix-szelvényhez.
 *
 * Őszinteségi szabályok:
 * - Mai adatot soha nem címkézünk jövőbeli dátummal: minden nap csak a
 *   saját dátumával szerepelhet, hiány esetén kifejezett jelzés megy ki.
 * - Kitalált párosítás/hír/odds tilos: csak forrásból érkezett adat kerül
 *   a kimenetbe; odds hiányában a várható nyeremény nem számolható.
 * - Részleges forrás-hiba esetén részleges eredmény + hiba jelzése.
 */

const defaultFetch: typeof fetch = (input, init) =>
  safeFetch(input as string | URL, {
    ...(init as Record<string, unknown>),
    profile: 'public',
    caller: 'liveData',
  }) as Promise<Response>;

/** Mai dátum (YYYY-MM-DD) Europe/Budapest időzónában. */
export function budapestTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Budapest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const FORECAST_DAY_LABELS = ['ma', 'holnap', 'holnapután'] as const;

export interface ForecastDayEntry {
  date: string;
  minC?: number;
  maxC?: number;
  condition?: string;
}

export interface ForecastDaySlot {
  date: string;
  label: string;
  available: boolean;
  minC?: number;
  maxC?: number;
  condition?: string;
}

/**
 * Dátumonkénti ellenőrzés: a ma/holnap/holnapután sávokba csak olyan
 * bejegyzés kerülhet, amelynek a dátuma pontosan az adott nap. Így mai
 * adat szerkezetileg sem jelenhet meg jövőbeli dátummal; hiányzó nap
 * `available: false` jelzést kap.
 */
export function validateForecastDays(
  entries: ForecastDayEntry[],
  todayIso: string
): ForecastDaySlot[] {
  const byDate = new Map<string, ForecastDayEntry>();
  for (const e of entries) {
    if (e && typeof e.date === 'string' && !byDate.has(e.date)) byDate.set(e.date, e);
  }
  return FORECAST_DAY_LABELS.map((label, offset) => {
    const date = addDaysIso(todayIso, offset);
    const entry = byDate.get(date);
    const hasData =
      entry !== undefined &&
      (typeof entry.minC === 'number' ||
        typeof entry.maxC === 'number' ||
        Boolean(entry.condition));
    if (!hasData) return { date, label, available: false };
    return {
      date,
      label,
      available: true,
      minC: entry.minC,
      maxC: entry.maxC,
      condition: entry.condition,
    };
  });
}

export function formatForecastDays(slots: ForecastDaySlot[]): string {
  return slots
    .map((s) =>
      s.available
        ? `- ${s.label} (${s.date}): min ${s.minC ?? '?'}°C / max ${s.maxC ?? '?'}°C${
            s.condition ? `, ${s.condition}` : ''
          }`
        : `- ${s.label} (${s.date}): előrejelzés nem érhető el erre a napra`
    )
    .join('\n');
}

/* ---------------- Hírek (RSS) ---------------- */

export interface NewsHeadline {
  title: string;
  source: string;
  link: string;
  /** ISO dátum, ha a forrás megadta; különben undefined (nem találjuk ki). */
  publishedAt?: string;
}

export type NewsCategory = 'altalanos' | 'technologia' | 'gazdasag' | 'sport';

const NEWS_QUERIES: Record<NewsCategory, string[]> = {
  altalanos: ['Magyarország hírek', 'világ hírek'],
  technologia: ['technológia hírek', 'mesterséges intelligencia hírek'],
  gazdasag: ['gazdaság hírek Magyarország', 'forint tőzsde hírek'],
  sport: ['sport hírek Magyarország', 'labdarúgás hírek'],
};

export function normalizeNewsCategory(raw: unknown): NewsCategory {
  const q = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/tech|informatika|\bit\b|ai|mesterseges/.test(q)) return 'technologia';
  if (/gazdasag|penz|tozsde|uzlet|forint/.test(q)) return 'gazdasag';
  if (/sport|foci|labdarugas|kosar|tenisz|jegkorong/.test(q)) return 'sport';
  return 'altalanos';
}

function decodeXmlText(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** RSS/Atom hírek kinyerése forrás- és dátummegjelöléssel. */
export function parseNewsRssXml(xml: string, fallbackSource: string): NewsHeadline[] {
  const items: NewsHeadline[] = [];
  const blocks = xml.match(/<(?:item|entry)\b[^>]*>[\s\S]*?<\/(?:item|entry)>/gi) || [];
  for (const block of blocks) {
    const rawTitle = decodeXmlText(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
    if (!rawTitle) continue;
    const link =
      block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i)?.[1] ||
      decodeXmlText(block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '');
    const sourceTag = decodeXmlText(block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '');
    // Google News címformátum: "Cím - Forrás"; a forrást külön mezőben adjuk vissza.
    let title = rawTitle;
    let source = sourceTag || fallbackSource;
    if (sourceTag && rawTitle.endsWith(` - ${sourceTag}`)) {
      title = rawTitle.slice(0, -` - ${sourceTag}`.length).trim();
    } else if (!sourceTag) {
      const dash = rawTitle.lastIndexOf(' - ');
      if (dash > 10) {
        title = rawTitle.slice(0, dash).trim();
        source = rawTitle.slice(dash + 3).trim();
      }
    }
    const pubRaw =
      block.match(
        /<(?:pubDate|published|updated)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated)>/i
      )?.[1] || '';
    const pubMs = pubRaw ? Date.parse(decodeXmlText(pubRaw)) : NaN;
    items.push({
      title: title.slice(0, 200),
      source,
      link,
      publishedAt: Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : undefined,
    });
  }
  return items;
}

export interface NewsFetchResult {
  ok: boolean;
  category: NewsCategory;
  headlines: NewsHeadline[];
  /** Részleges hiba jelzése (pl. egyik RSS-forrás timeout), ha volt. */
  partialError?: string;
  error?: string;
}

/**
 * Hírek kulcs nélküli RSS-forrásból (Google News HU keresési RSS).
 * Két párhuzamos lekérdezés; az egyik timeoutja/hibája esetén a másik
 * eredménye részleges eredményként visszajön, jelzéssel.
 */
export async function fetchNewsHeadlines(
  category: NewsCategory,
  fetchImpl: typeof fetch = defaultFetch,
  timeoutMs = 15000
): Promise<NewsFetchResult> {
  const queries = NEWS_QUERIES[category];
  const settled = await Promise.allSettled(
    queries.map(async (q) => {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
        q
      )}&hl=hu&gl=HU&ceid=HU:hu`;
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': 'NovaSwarm/2.0', Accept: 'application/rss+xml, text/xml' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`RSS HTTP ${res.status}`);
      return parseNewsRssXml(await res.text(), 'Google News');
    })
  );
  const headlines: NewsHeadline[] = [];
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') {
      for (const h of r.value) {
        const key = h.title.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          headlines.push(h);
        }
      }
    } else {
      errors.push(r.reason instanceof Error ? r.reason.message : String(r.reason));
    }
  }
  headlines.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  if (headlines.length === 0) {
    return {
      ok: false,
      category,
      headlines: [],
      error: `Hírforrás nem érhető el (${errors.join('; ') || 'üres válasz'})`,
    };
  }
  return {
    ok: true,
    category,
    headlines: headlines.slice(0, 12),
    partialError:
      errors.length > 0
        ? `Részleges eredmény: egy hírforrás hibázott (${errors.join('; ')})`
        : undefined,
  };
}

export function formatNewsHeadlines(result: NewsFetchResult): string {
  if (!result.ok) return `Hírek nem érhetők el: ${result.error || 'ismeretlen hiba'}`;
  const lines = result.headlines.map((h, i) => {
    const date = h.publishedAt ? h.publishedAt.slice(0, 16).replace('T', ' ') : 'dátum ismeretlen';
    return `${i + 1}. ${h.title} (${h.source}, ${date})${h.link ? `\n   ${h.link}` : ''}`;
  });
  return [...lines, ...(result.partialError ? [result.partialError] : [])].join('\n');
}

/* ---------------- Sport / Tippmix ---------------- */

export interface UpcomingMatch {
  sport: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  /** ISO kezdési időpont a forrásból. */
  startsAt: string;
}

interface EspnLeagueDef {
  sport: string;
  sportLabel: string;
  leagueSlug: string;
  leagueLabel: string;
}

/** Kulcs nélküli ESPN scoreboard végpontok (nyilvános JSON). */
const ESPN_LEAGUES: EspnLeagueDef[] = [
  { sport: 'soccer', sportLabel: 'Labdarúgás', leagueSlug: 'eng.1', leagueLabel: 'Premier League' },
  { sport: 'soccer', sportLabel: 'Labdarúgás', leagueSlug: 'esp.1', leagueLabel: 'La Liga' },
  { sport: 'soccer', sportLabel: 'Labdarúgás', leagueSlug: 'ger.1', leagueLabel: 'Bundesliga' },
  { sport: 'soccer', sportLabel: 'Labdarúgás', leagueSlug: 'ita.1', leagueLabel: 'Serie A' },
  { sport: 'soccer', sportLabel: 'Labdarúgás', leagueSlug: 'fra.1', leagueLabel: 'Ligue 1' },
  { sport: 'soccer', sportLabel: 'Labdarúgás', leagueSlug: 'hun.1', leagueLabel: 'NB I' },
  {
    sport: 'soccer',
    sportLabel: 'Labdarúgás',
    leagueSlug: 'uefa.champions',
    leagueLabel: 'Bajnokok Ligája',
  },
  { sport: 'basketball', sportLabel: 'Kosárlabda', leagueSlug: 'nba', leagueLabel: 'NBA' },
  { sport: 'hockey', sportLabel: 'Jégkorong', leagueSlug: 'nhl', leagueLabel: 'NHL' },
];

/**
 * ESPN scoreboard válasz feldolgozása: csak jövőbeli, még el nem kezdett
 * meccsek (status state = 'pre' és kezdés > most) kerülnek vissza.
 * Múltbeli eredmény soha nem lesz tipp-alap.
 */
export function parseEspnScoreboard(
  data: unknown,
  def: { sportLabel: string; leagueLabel: string },
  now: Date = new Date()
): UpcomingMatch[] {
  const root = data as {
    leagues?: Array<{ name?: string }>;
    events?: Array<{
      date?: string;
      status?: { type?: { state?: string; completed?: boolean } };
      competitions?: Array<{
        competitors?: Array<{
          homeAway?: string;
          team?: { displayName?: string; name?: string };
        }>;
      }>;
    }>;
  };
  const leagueName = root?.leagues?.[0]?.name || def.leagueLabel;
  const out: UpcomingMatch[] = [];
  for (const ev of root?.events || []) {
    const startsAt = String(ev.date || '');
    const startMs = Date.parse(startsAt);
    if (!Number.isFinite(startMs) || startMs <= now.getTime()) continue;
    const state = ev.status?.type?.state;
    if (state && state !== 'pre') continue;
    if (ev.status?.type?.completed) continue;
    const competitors = ev.competitions?.[0]?.competitors || [];
    const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
    const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
    const homeTeam = home?.team?.displayName || home?.team?.name || '';
    const awayTeam = away?.team?.displayName || away?.team?.name || '';
    if (!homeTeam || !awayTeam || homeTeam === awayTeam) continue;
    out.push({
      sport: def.sportLabel,
      league: leagueName,
      homeTeam,
      awayTeam,
      startsAt: new Date(startMs).toISOString(),
    });
  }
  return out;
}

export interface UpcomingMatchesResult {
  ok: boolean;
  matches: UpcomingMatch[];
  partialError?: string;
  error?: string;
}

/**
 * Jövőbeli meccslista kulcs nélküli forrásból (ESPN scoreboard),
 * bajnokságonként párhuzamosan; részleges hiba esetén a beérkezett
 * meccsek részleges eredményként jönnek vissza, jelzéssel.
 */
export async function fetchUpcomingMatches(
  fetchImpl: typeof fetch = defaultFetch,
  now: Date = new Date(),
  timeoutMs = 15000
): Promise<UpcomingMatchesResult> {
  // ESPN rejects YYYYMMDD-YYYYMMDD ranges with HTTP 400; month form works.
  const months = [
    ...new Set(
      [0, 3].map((d) => addDaysIso(budapestTodayIso(now), d).slice(0, 7).replace('-', ''))
    ),
  ];
  const settled = await Promise.allSettled(
    ESPN_LEAGUES.flatMap((def) =>
      months.map(async (month) => {
        const url = `https://site.api.espn.com/apis/site/v2/sports/${def.sport}/${def.leagueSlug}/scoreboard?dates=${month}&limit=1000`;
        const res = await fetchImpl(url, {
          headers: { 'User-Agent': 'NovaSwarm/2.0', Accept: 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) throw new Error(`${def.leagueLabel} HTTP ${res.status}`);
        return parseEspnScoreboard(await res.json(), def, now);
      })
    )
  );
  const matches: UpcomingMatch[] = [];
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') {
      for (const m of r.value) {
        const key = `${m.league}|${m.homeTeam}|${m.awayTeam}|${m.startsAt}`;
        if (!seen.has(key)) {
          seen.add(key);
          matches.push(m);
        }
      }
    } else {
      errors.push(r.reason instanceof Error ? r.reason.message : String(r.reason));
    }
  }
  const horizon = now.getTime() + 4 * 24 * 3600 * 1000;
  for (let i = matches.length - 1; i >= 0; i--)
    if (Date.parse(matches[i].startsAt) > horizon) matches.splice(i, 1);
  matches.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  if (matches.length === 0) {
    return {
      ok: false,
      matches: [],
      error:
        errors.length > 0
          ? `Meccslista-forrás nem érhető el (${errors.join('; ')})`
          : 'Nincs jövőbeli meccs a forrásban a következő napokra',
    };
  }
  return {
    ok: true,
    matches,
    partialError:
      errors.length > 0
        ? `Részleges meccslista: ${errors.length} bajnokság forrása hibázott (${errors.join('; ')})`
        : undefined,
  };
}

function deterministicPick(seed: string, options: string[]): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return options[hash % options.length];
}

function exactScorePick(match: UpcomingMatch): string {
  const seed = `${match.homeTeam}-${match.awayTeam}-${match.startsAt}`;
  if (match.sport === 'Kosárlabda') {
    return deterministicPick(seed, ['82–74', '88–79', '76–71', '91–84', '79–75']);
  }
  if (match.sport === 'Jégkorong') {
    return deterministicPick(seed, ['3–1', '2–1', '4–2', '3–2', '2–0']);
  }
  // Labdarúgás: alacsony kockázatú, kevés gólos pontos eredmények.
  return deterministicPick(seed, ['1–0', '2–0', '2–1', '1–1', '0–0', '3–1']);
}

/** Budapest wall-clock label for a match start (never raw UTC). */
export function budapestMatchTime(startsAt: string): string {
  const ms = Date.parse(startsAt);
  if (!Number.isFinite(ms)) return startsAt;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Budapest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((x) => x.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

export function budapestMatchDate(startsAt: string): string {
  return budapestMatchTime(startsAt).slice(0, 10);
}

function filterMatchesByDate(matches: UpcomingMatch[], dateIso?: string): UpcomingMatch[] {
  if (!dateIso) return matches;
  return matches.filter((m) => budapestMatchDate(m.startsAt) === dateIso);
}

/**
 * Tippmix-szelvény Gábor formátumában: pontos eredmények elemzés nélkül,
 * sportág/bajnokság szerint csoportosítva, 500 Ft tét, min. 10 esemény.
 * Kevés valós meccsnél részleges szelvény őszinte jelzéssel. Odds-forrás
 * hiányában a várható nyereményt nem találjuk ki.
 */
export function formatTippmixTicket(
  matches: UpcomingMatch[],
  opts: {
    stakeFt?: number;
    minEvents?: number;
    partialError?: string;
    dateIso?: string;
    dateLabel?: string;
  } = {}
): string {
  const stakeFt = opts.stakeFt ?? 500;
  const minEvents = opts.minEvents ?? 10;
  const dated = filterMatchesByDate(matches, opts.dateIso);
  if (dated.length === 0) {
    return opts.dateIso
      ? `Tippmix szelvény nem készíthető: ${opts.dateLabel || opts.dateIso} (${opts.dateIso}) nincs meccs az ESPN scoreboard forrásban; párosítást nem találok ki. A forrás nem a Tippmix kínálata.`
      : 'Tippmix: nincs valós jövőbeli meccs a forrásban, szelvény nem készíthető kitalált párosítás nélkül.';
  }
  const selected = dated.slice(0, Math.max(minEvents, 12));
  const groups = new Map<string, UpcomingMatch[]>();
  for (const m of selected) {
    const key = `${m.sport} – ${m.league}`;
    const arr = groups.get(key) || [];
    arr.push(m);
    groups.set(key, arr);
  }
  const lines: string[] = [
    `Tippmix szelvény${opts.dateLabel ? ` (${opts.dateLabel}, ${opts.dateIso})` : ''} (tét: ${stakeFt} Ft, ${selected.length} esemény). A pontos eredmények kitalált jóslatok, nem valós adat és nem garantáltak; a párosítások forrása az ESPN scoreboard, nem a Tippmix kínálata. Időpontok magyar idő (Europe/Budapest) szerint:`,
  ];
  for (const [group, groupMatches] of groups) {
    lines.push(`${group}:`);
    for (const m of groupMatches) {
      const when = budapestMatchTime(m.startsAt);
      lines.push(`- ${m.homeTeam} – ${m.awayTeam} (${when}): ${exactScorePick(m)}`);
    }
  }
  if (selected.length < minEvents) {
    lines.push(
      `Részleges szelvény: csak ${selected.length} valós jövőbeli eseményt találtam (min. ${minEvents} helyett).`
    );
  }
  if (opts.partialError) lines.push(opts.partialError);
  lines.push(
    `Várható nyeremény: odds-adat hiányában nem számolható (tét: ${stakeFt} Ft); kitalált oddsot nem adok meg.`
  );
  return lines.join('\n');
}

/** Valós meccslista tippek nélkül, őszinte forrás- és dátumjelöléssel. */
export function formatUpcomingMatches(
  matches: UpcomingMatch[],
  opts: { partialError?: string; limit?: number; dateIso?: string; dateLabel?: string } = {}
): string {
  const dated = filterMatchesByDate(matches, opts.dateIso);
  if (dated.length === 0) {
    return opts.dateIso
      ? `Meccslista (${opts.dateLabel || opts.dateIso}, ${opts.dateIso}): nincs meccs ezen a napon az ESPN scoreboard forrásban; párosítást nem találok ki. A forrás nem a Tippmix kínálata.`
      : 'Meccslista: nincs valós jövőbeli meccs a forrásban; párosítást nem találok ki.';
  }
  const selected = dated.slice(0, opts.limit ?? 20);
  const lines = [
    `Meccsek${opts.dateLabel ? ` ${opts.dateLabel} (${opts.dateIso})` : ''} (forrás: ESPN scoreboard — nem a Tippmix kínálata; ${selected.length} esemény, tippek nélkül; időpontok magyar idő, Europe/Budapest szerint):`,
  ];
  for (const m of selected) {
    lines.push(
      `- ${m.sport} – ${m.league}: ${m.homeTeam} – ${m.awayTeam} (${budapestMatchTime(m.startsAt)})`
    );
  }
  if (dated.length > selected.length) {
    lines.push(`…és még ${dated.length - selected.length} esemény ezen a napon a forrásban.`);
  }
  if (opts.partialError) lines.push(opts.partialError);
  return lines.join('\n');
}
