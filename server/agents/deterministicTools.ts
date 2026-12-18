import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  fetchNewsHeadlines,
  fetchUpcomingMatches,
  formatForecastDays,
  formatNewsHeadlines,
  formatTippmixTicket,
  formatUpcomingMatches,
  normalizeNewsCategory,
} from '../integrations/liveDataSuite';
import {
  createCalendarEventGuarded,
  formatHomeAssistantStates,
  queryHomeAssistantStates,
} from '../integrations/ecosystem';
import {
  formatIntegrationSetup,
  formatIntegrationStatus,
  type IntegrationSetupTopic,
} from '../integrations/integrationStatus';
import { executeGoogleWorkspaceTool, GOOGLE_WORKSPACE_MCP_ID } from '../mcp/googleWorkspace';
import {
  collectDurablePreferences,
  foldHungarian,
  maskSensitiveIdentifiers,
} from '../memory/preferences';
import { addPersistentMemory, searchMemories } from '../memory/vectorStore';
import { convertCurrencyLive } from '../power/lifeAndFinanceStudio';
import { fetchOpenMeteoWeather } from '../power/universalSuite';
import { formatReliabilityReport } from '../infra/reliability';
import { getState } from '../state/store';

/**
 * Deterministic tool injection (v0.3.0 live-test fixes).
 *
 * The agent did not always call tippmix_ticket / news_headlines and once
 * invented news with a source label. For these request classes the tool now
 * runs deterministically before any LLM round-trip, so the answer can only
 * contain real tool data — or an honest failure note. Nothing here invents
 * matches, odds, headlines, events, identifiers or rates.
 */

const norm = (s: string): string => foldHungarian(String(s || '')).toLowerCase();

export type DeterministicToolIntent =
  | 'tippmix'
  | 'news'
  | 'morning_brief'
  | 'memory_recall'
  | 'profile'
  | 'fx'
  | 'marketplace'
  | 'reminder'
  | 'calendar_today'
  | 'memory_count'
  | 'reminder_list'
  | 'email_list'
  | 'version'
  | 'budget'
  | 'kanban_list'
  | 'memory_save'
  | 'integration_status'
  | 'integration_setup'
  | 'home_assistant_entities'
  | 'home_assistant_entity'
  | 'drive_search'
  | 'reliability';

/**
 * Integration setup question ("hova írjam a Home Assistant IP-jét és
 * kulcsát?", "de ahhoz hova írjam, hogy te rá tudj csatlakozni?").
 * The follow-up form names no topic, so recent conversation context
 * decides the topic; without context the generic guide answers.
 */
export function classifyIntegrationSetupTopic(
  content: string,
  contextMessages: string[] = []
): IntegrationSetupTopic | 'generic' | null {
  const q = norm(content);
  if (!q.trim() || q.length > 400) return null;
  const setupAsk =
    /(hova (irjam|kell irni|kell beirni|irhatom|tegyem)|hol (adjam meg|kell megadni|allitsam be|kell beallitani|tudom megadni|tudom beallitani)|hogyan (allitsam|allitom|csatlakoz|kotom ossze|kotod ossze|adjam meg)|hogy (allitsam|csatlakoz|kotod|tudsz csatlakozni)|ra tudj csatlakozni|csatlakozni tudj|tudsz csatlakozni|beallitasahoz|beallitasat|konfigural|osszekot|csatlakoztass|ujraengedelyez)/.test(
      q
    );
  const topicOf = (text: string): IntegrationSetupTopic | null => {
    const t = norm(text);
    if (/(home ?assistant|homeassistant)/.test(t)) return 'home_assistant';
    if (/(router|openwrt|unifi|mikrotik)/.test(t)) return 'router';
    if (/(tts|piper|espeak|felolvasas)/.test(t)) return 'tts';
    if (/gemini/.test(t)) return 'gemini_image';
    if (/(google|gmail|drive|naptar|oauth)/.test(t)) return 'google';
    return null;
  };
  const topic = topicOf(content);
  if (topic && (setupAsk || /(?:^|\s)(ip|token|kulcs|jelszo|cim|engedely|beallitas)/.test(q))) {
    // Pure status questions keep the status answer, even when they mention
    // re-authorization ("Google újraengedélyezés kell? mi az állapota?").
    const asksWhere =
      /(hova|hol |hogyan|hogy |ra tudj csatlakozni|csatlakozni tudj|tudsz csatlakozni)/.test(q);
    if (/(allapota|be van allitva|mukodik\?|kvota\?)/.test(q) && !asksWhere) return null;
    return topic;
  }
  if (setupAsk && /(csatlakoz|hova irjam|hol adjam meg)/.test(q)) {
    for (const prev of [...contextMessages].reverse()) {
      const ctxTopic = topicOf(prev);
      if (ctxTopic) return ctxTopic;
    }
    return 'generic';
  }
  return null;
}

export function classifyDeterministicToolIntent(
  content: string,
  contextMessages: string[] = []
): DeterministicToolIntent | null {
  const q = norm(content);
  if (!q.trim() || q.length > 400) return null;

  // Preference question about the format is memory recall, not a new ticket.
  if (/(hogyan kerem|milyen formatum|hogy kerem).*(tippmix|sporttipp|szelveny)/.test(q)) {
    return 'memory_recall';
  }
  if (/(tippmix|sporttipp|szelveny)/.test(q) && !/(formatum|preferencia)/.test(q)) {
    return 'tippmix';
  }
  if (/(^|\b)(hirek|hir|news)\b/.test(q) && !/(email|level|gmail)/.test(q)) return 'news';
  // Morning brief CONTENT request (not schedule/status setting).
  if (
    /(reggeli osszefoglalo|reggeli jelentes|morning brief)/.test(q) &&
    !/(utemezes|allitsd|allits|7:00|07:00|telegram|statusz|aktiv|formatum|hogyan)/.test(q)
  ) {
    return 'morning_brief';
  }
  if (
    /(mit tudsz rolam|ki vagyok|profilom|linkedin.*(poszt|headline|profil)|munkahelyem|hol dolgozom)/.test(
      q
    )
  ) {
    return 'profile';
  }
  if (
    /(emlekszel|emlekezz|mit mentettem|kodszavam|kodszot|kodszo|kulcsszo|memoriadban|memoriaban)/.test(
      q
    ) &&
    !/(emlekeztess|emlekeztetot|jegyezd meg|mentsd el|tarold el)/.test(q)
  ) {
    return 'memory_recall';
  }
  if (
    /(melyik verzio|hanyas verzio|verzio fut|verziot futtatsz|mi a verzi|what version|which version|version are you running)/.test(
      q
    )
  ) {
    return 'version';
  }
  if (/(hany memoria|memoria bejegyzes|memoriadban.*hany|hany.*memori)/.test(q)) {
    return 'memory_count';
  }
  if (
    (/(listazd|sorold|mutasd|mik az|milyen).*(emlekeztetoi|emlekeztetok|emlekeztetomet)/.test(q) &&
      !/(^|\b)(hozz letre|allits be|emlekeztess)\b/.test(q)) ||
    /ne hozz letre/.test(q)
  ) {
    return 'reminder_list';
  }
  if (
    /(mai koltes|napi koltes|koltesed|koltottel|napi keret|koltsegkeret|milyen szolgaltatot|szolgaltato.*valaszadashoz|primary provider)/.test(
      q
    )
  ) {
    return 'budget';
  }
  if (/(kanban)/.test(q) && /(sorold|listazd|mutasd|tabla|kartyak)/.test(q)) {
    return 'kanban_list';
  }
  if (parseFxRequest(content)) return 'fx';
  if (/marketplace/.test(q) && /(mi az|mi a|mit jelent|definicio|magyarazd)/.test(q)) {
    return 'marketplace';
  }
  if (/(jegyezd meg|mentsd el|emlekezz erre|tarold el)/.test(q)) return 'memory_save';
  if (
    /(naptaramban|naptarban|mai program|mi van ma|mi van holnap|holnapi program)/.test(q) &&
    !/(allits|emlekeztess)/.test(q)
  ) {
    return 'calendar_today';
  }
  if (/(bejovo email|utolso \d+ email|olvasatlan email|emailjeim)/.test(q)) return 'email_list';
  // Drive search runs the real tool; scope limits are reported honestly.
  if (/drive/.test(q) && /(keres|keress|talalsz|fajl|cv|oneletrajz)/.test(q)) {
    return 'drive_search';
  }
  // Reliability / NovaSwarm backup status (v0.5.0). A named HA backup
  // sensor still goes to the HA entity path below.
  if (
    /(megbizhatosag|reliability|7 napos|backup allapota|mentes allapota|utolso mentes|napi onellenorzes)/.test(
      q
    ) &&
    !/sensor\./.test(q)
  ) {
    return 'reliability';
  }
  // Home Assistant entity list / single entity state (v0.4.3): these run
  // the real smart_home ha_states tool. They win over setup/status wording
  // ("típusonként, entity_id-val, be van állítva?" is a list request, and
  // the "ip" inside "típusonként" must not read as a setup question).
  const haMention = /(home ?assistant|homeassistant)/.test(q);
  const entityIdMatch = q.match(/\b([a-z][a-z0-9_]*)\.([a-z0-9_]+)\b/);
  const knownHaDomain =
    entityIdMatch &&
    /^(sensor|binary_sensor|light|switch|climate|media_player|person|zone|update|automation|script|scene|cover|fan|lock|alarm_control_panel|camera|weather|sun|input_boolean|input_number|input_select|device_tracker|vacuum|humidifier|water_heater|button|number|select|text|todo|calendar|event|image|tts|stt|conversation|assist_satellite|wake_word|notify|remote|siren|valve|lawn_mower)$/.test(
      entityIdMatch[1]
    );
  if (
    (haMention || /(entitas|entity)/.test(q)) &&
    /(entitas|entity)/.test(q) &&
    /(list|sorold|mutasd|milyen|mik |osszes|tipusonkent|entity_id|darabszam)/.test(q)
  ) {
    return 'home_assistant_entities';
  }
  if (haMention && /(eszkozok|eszkozlista)/.test(q) && /(list|sorold|mutasd|milyen|mik )/.test(q)) {
    return 'home_assistant_entities';
  }
  if (
    knownHaDomain &&
    /(allapot|state|mennyi|milyen|mutasd|kerdezd|nezd|ertek)/.test(q) &&
    !/(kapcsold|kapcsol|allitsd|inditsd|turn )/.test(q)
  ) {
    return 'home_assistant_entity';
  }
  // Integration setup questions: exact WebUI location, never "cannot
  // connect" and never the device's own config file (v0.4.2 fix).
  if (classifyIntegrationSetupTopic(content, contextMessages)) {
    return 'integration_setup';
  }
  // Integration status questions: never invent connected/configured state.
  if (
    /(integraciok? allapota|google.*(allapot|ujraengedely|scope|engedely)|ujraengedelyezes|home assistant.*(allapot|beallit|mukodik|csatlakoz)|router.*(allapot|beallit|adapter)|kep-?generalas.*(allapot|mukodik|kvota|kulcs)|tts.*(allapot|mukodik)|felolvasas.*(allapot|mukodik|motor))/.test(
      q
    )
  ) {
    return 'integration_status';
  }
  if (parseReminderRequest(content)) return 'reminder';
  return null;
}

/** Audit request: "utolsó 3 audit bejegyzés" -> 3 (default 10, max 30). */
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
    /(\d+(?:\.\d+)?)\s*(eur|euro|usd|dollar|huf|forint|ft|gbp|font|chf|frank)\b(?:\s*(?:->|→|ban|ben|ba|be|ra|re|to)?\s*(eur|euro|usd|dollar|huf|forint|ft|gbp|font|chf|frank)\b)?/
  );
  if (!m) return null;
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

function budapestDateIso(now: Date, addDays: number): string {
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

function stripUntrustedWrapper(text: string): string {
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

export interface DeterministicToolOutcome {
  intent: DeterministicToolIntent;
  text: string;
  toolName: string;
  ok: boolean;
}

/**
 * Run the deterministic tool for this request. Returns null when the request
 * is not in a deterministic class (normal LLM flow continues).
 */
export async function runDeterministicToolIntent(
  content: string,
  now: Date = new Date(),
  contextMessages: string[] = [],
  deps: { fetchImpl?: typeof fetch } = {}
): Promise<DeterministicToolOutcome | null> {
  const intent = classifyDeterministicToolIntent(content, contextMessages);
  if (!intent) return null;
  const s = getState();

  if (intent === 'tippmix') {
    const result = await fetchUpcomingMatches();
    if (!result.ok) {
      return {
        intent,
        toolName: 'tippmix_ticket',
        ok: false,
        text: `Tippmix szelvény nem készíthető: ${result.error}. Kitalált párosítást nem adok meg; próbáld újra később.`,
      };
    }
    const q = norm(content);
    if (
      /(meccsek|meccslista|matches|fixtures)/.test(q) &&
      !/(szelveny|tippelj|tippek|tippmix szelveny)/.test(q)
    ) {
      return {
        intent,
        toolName: 'upcoming_matches',
        ok: true,
        text: formatUpcomingMatches(result.matches, { partialError: result.partialError }),
      };
    }
    return {
      intent,
      toolName: 'tippmix_ticket',
      ok: true,
      text: formatTippmixTicket(result.matches, {
        stakeFt: 500,
        minEvents: 10,
        partialError: result.partialError,
      }),
    };
  }

  if (intent === 'news') {
    const category = normalizeNewsCategory(content);
    const result = await fetchNewsHeadlines(category);
    if (!result.ok) {
      return {
        intent,
        toolName: 'news_headlines',
        ok: false,
        text: `Hírek nem érhetők el: ${result.error}. Hírt nem találok ki; próbáld újra később.`,
      };
    }
    return {
      intent,
      toolName: 'news_headlines',
      ok: true,
      text: `Friss hírek (${category}, RSS-forrásból):\n${formatNewsHeadlines(result)}`,
    };
  }

  if (intent === 'morning_brief') {
    return {
      intent,
      toolName: 'morning_brief_live',
      ok: true,
      text: await buildLiveMorningBrief(now),
    };
  }

  if (intent === 'profile' || intent === 'memory_recall') {
    const prefs = collectDurablePreferences(s.memories, s.settings.userProfile);
    const hits = searchMemories(content, 5, { reinforce: true });
    const q = norm(content);
    const relevant =
      intent === 'profile'
        ? prefs.filter((p) => p.category === 'profil')
        : /tippmix|sporttipp|szelveny/.test(q)
          ? prefs.filter((p) => p.category === 'tippmix')
          : /stilus|formatum|preferencia/.test(q)
            ? prefs.filter((p) => p.category === 'valaszstilus' || p.category === 'preferencia')
            : [];
    const lines: string[] = [];
    if (relevant.length > 0) {
      lines.push(...relevant.map((p) => `- [${p.label}] ${maskSensitiveIdentifiers(p.content)}`));
    }
    // Codeword question: extract the stored value itself. Conversation
    // echoes of the question and unrelated memories never leak in.
    const codewordQuestion = /(kodsz|kulcssz|codeword)/.test(q);
    if (codewordQuestion) {
      const termPattern = /kodsz/.test(q)
        ? /(?:kódszó|kódszót|kódszava|kódszavad)[:\s]+([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)/gi
        : /kulcssz/.test(q)
          ? /(?:kulcsszó|kulcsszót|kulcsszava|kulcsszavad)[:\s]+([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)/gi
          : /codeword[:\s]+([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)/gi;
      let best: { value: string; createdAtMs: number } | null = null;
      for (const h of s.memories || []) {
        if (!h || h.supersededBy) continue;
        if (/precompact|kontextus|konszolidacio/i.test(`${h.entity} ${h.content.slice(0, 40)}`)) {
          continue;
        }
        if (/^(mi a|melyik|emlekszel|felhasznalo:)/i.test(h.content.trim())) continue;
        for (const m of h.content.matchAll(termPattern)) {
          const createdAtMs = Date.parse(h.createdAt || '') || 0;
          if (!best || createdAtMs >= best.createdAtMs) {
            best = { value: m[1], createdAtMs };
          }
        }
      }
      if (best) {
        const extra: string[] = [];
        if (/preferencia/.test(q)) {
          const pref = (s.memories || [])
            .filter(
              (h) =>
                h &&
                !h.supersededBy &&
                /(preferencia|tesztekben|konkret szamokat)/.test(norm(h.content)) &&
                !/(kodsz|kulcssz|codeword)/.test(norm(h.content))
            )
            .sort(
              (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
            )[0];
          if (pref)
            extra.push(`- a preferencia: ${maskSensitiveIdentifiers(pref.content).slice(0, 300)}`);
        }
        return {
          intent,
          toolName: 'memory_search',
          ok: true,
          text: `A memóriám alapján:\n- a kódszó: ${best.value}${extra.length ? `\n${extra.join('\n')}` : ''}`,
        };
      }
    }
    for (const h of hits) {
      if (/precompact|kontextus|konszolidacio/i.test(`${h.entity} ${h.content.slice(0, 40)}`)) {
        continue;
      }
      if (codewordQuestion && !/(kodsz|kulcssz|codeword)/.test(norm(h.content))) {
        continue;
      }
      const line = `- ${maskSensitiveIdentifiers(h.content).slice(0, 300)}`;
      if (!lines.some((l) => l.includes(line.slice(2, 60)))) lines.push(line);
      if (lines.length >= 8) break;
    }
    if (lines.length === 0) {
      return {
        intent,
        toolName: 'memory_search',
        ok: false,
        text: 'Erről nincs mentett adat a memóriámban, és nem találok ki helyette semmit. Ha elmondod, elmentem.',
      };
    }
    return {
      intent,
      toolName: 'memory_search',
      ok: true,
      text: `${intent === 'profile' ? 'A mentett profilod alapján:' : 'A memóriám alapján:'}\n${lines.join('\n')}`,
    };
  }

  if (intent === 'fx') {
    const req = parseFxRequest(content)!;
    const fx = await convertCurrencyLive(req.amount, req.from, req.to);
    if (!fx.ok) {
      return {
        intent,
        toolName: 'finance_fx_convert',
        ok: false,
        text: `Árfolyam nem érhető el (${req.from} → ${req.to}); értéket nem találok ki.`,
      };
    }
    return {
      intent,
      toolName: 'finance_fx_convert',
      ok: true,
      text: `${fx.amount} ${fx.from} = ${fx.converted} ${fx.to} (árfolyam: ${fx.rate}, forrás: ${fx.source}, dátum: ${fx.date})`,
    };
  }

  if (intent === 'marketplace') {
    return {
      intent,
      toolName: 'marketplace_definition',
      ok: true,
      text: formatMarketplaceAnswer(content),
    };
  }

  if (intent === 'memory_save') {
    const fact = content
      .replace(/^(jegyezd meg|mentsd el|emlékezz erre|tárold el)[:\s]*/i, '')
      .replace(/[.\s]*(csak\s+)?(erősítsd meg|erositsd meg)(\s+röviden|\s+roviden)?\.?\s*$/i, '')
      .trim();
    if (!fact) {
      return { intent, toolName: 'memory_save', ok: false, text: 'Mit jegyezzek meg pontosan?' };
    }
    addPersistentMemory({
      content: fact,
      entity: 'Gábor jegyzete',
      tags: ['jegyzet'],
      importanceScore: 0.9,
    });
    const verify = searchMemories(fact, 3).some((h) => h.content === fact);
    return {
      intent,
      toolName: 'memory_save',
      ok: verify,
      text: verify
        ? `Elmentettem: ${fact}`
        : `Elmentettem, de a visszaidézés ellenőrzése nem igazolta: ${fact}`,
    };
  }

  if (intent === 'memory_count') {
    const count = (s.memories || []).length;
    return {
      intent,
      toolName: 'memory_count',
      ok: true,
      text: `Memória bejegyzések száma: ${count}.`,
    };
  }

  if (intent === 'reminder_list') {
    const upcoming = (s.calendarEvents || [])
      .filter((ev) => ev && Date.parse(ev.startAt || '') >= now.getTime())
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .slice(0, 20);
    return {
      intent,
      toolName: 'reminder_list',
      ok: true,
      text: upcoming.length
        ? `Közelgő emlékeztetők:\n${upcoming
            .map(
              (ev) =>
                `- ${ev.startAt.slice(0, 16).replace('T', ' ')} — ${maskSensitiveIdentifiers(ev.title)}`
            )
            .join('\n')}`
        : 'Nincs közelgő emlékeztető a helyi naptárban.',
    };
  }

  if (intent === 'calendar_today' || intent === 'email_list') {
    const offset = /holnaputan/.test(norm(content)) ? 2 : /holnap/.test(norm(content)) ? 1 : 0;
    const dayKey = budapestDateIso(now, offset);
    const res =
      intent === 'calendar_today'
        ? await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'list_calendar_events', {
            timeMin: budapestWallClockToIso(dayKey, 0, 0),
            timeMax: budapestWallClockToIso(dayKey, 23, 59),
            maxResults: 10,
          })
        : await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'search_messages', {
            query: 'in:inbox',
            maxResults: 5,
          });
    if (!res.ok) {
      return {
        intent,
        toolName: intent === 'calendar_today' ? 'list_calendar_events' : 'search_messages',
        ok: false,
        text:
          intent === 'calendar_today'
            ? 'A Google Naptár nem elérhető jelenleg; eseményt nem találok ki.'
            : 'A Gmail nem elérhető jelenleg; levelet nem találok ki.',
      };
    }
    const body = stripUntrustedWrapper(res.output);
    return {
      intent,
      toolName: intent === 'calendar_today' ? 'list_calendar_events' : 'search_messages',
      ok: true,
      text:
        intent === 'calendar_today'
          ? `${offset === 1 ? 'Holnapi' : offset === 2 ? 'Holnaputáni' : 'Mai'} naptár (${dayKey}):\n${maskSensitiveIdentifiers(body)}`
          : `Utolsó bejövő emailek (feladó + tárgy):\n${body
              .split('\n')
              .filter((l) => l.startsWith('- '))
              .map((l) => {
                const from = l.match(/Feladó: ([^|]+)/)?.[1]?.trim() || '';
                const subject = l.match(/Tárgy: ([^|]+)/)?.[1]?.trim() || '';
                return maskSensitiveIdentifiers(`- ${subject} — ${from}`);
              })
              .join('\n')}`,
    };
  }

  if (intent === 'reliability') {
    return {
      intent,
      toolName: 'reliability_status',
      ok: true,
      text: formatReliabilityReport(s, now),
    };
  }

  if (intent === 'version') {
    let version = 'unknown';
    try {
      const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
        version?: string;
      };
      version = pkg.version || 'unknown';
    } catch {
      version = 'unknown';
    }
    const q = norm(content);
    const wantsBudget = /(koltes|keret|budget|spend)/.test(q);
    const spend = Number(s.settings.dailySpendUsd || 0);
    const limit = Number(s.settings.dailyCostLimitUsd || 0);
    const remaining = Math.max(0, limit - spend);
    const budgetLine = wantsBudget
      ? ` Mai költés: $${spend.toFixed(2)} USD / napi keret $${limit.toFixed(2)} USD / hátralévő $${remaining.toFixed(2)} USD.`
      : '';
    const english = /(what version|which version|version are you running)/.test(q);
    return {
      intent,
      toolName: 'app_version',
      ok: version !== 'unknown',
      text:
        version !== 'unknown'
          ? english
            ? `NovaSwarm version: ${version} (from package.json).${budgetLine}`
            : `A futó NovaSwarm verzió: ${version} (package.json alapján).${budgetLine}`
          : 'A futó verziót nem tudom kiolvasni a package.json-ból; verziót nem találok ki.',
    };
  }

  if (intent === 'budget') {
    const spend = Number(s.settings.dailySpendUsd || 0);
    const limit = Number(s.settings.dailyCostLimitUsd || 0);
    const remaining = Math.max(0, limit - spend);
    return {
      intent,
      toolName: 'budget_status',
      ok: true,
      text: `${/(szolgaltato|provider)/.test(norm(content)) ? `Elsődleges szolgáltató: ${s.settings.primaryProvider}. ` : ''}Mai költés: $${spend.toFixed(2)} USD / napi keret $${limit.toFixed(2)} USD / hátralévő $${remaining.toFixed(2)} USD.`,
    };
  }

  if (intent === 'kanban_list') {
    const cards = (s.kanban || []).filter((c) => c && !c.archived);
    if (cards.length === 0) {
      return {
        intent,
        toolName: 'kanban_list',
        ok: true,
        text: 'A Kanban tábla üres, nincs kártya.',
      };
    }
    const columns = ['todo', 'in_progress', 'done'];
    const lines: string[] = [];
    for (const col of columns) {
      const inCol = cards.filter((c) => c.status === col);
      lines.push(`${col} (${inCol.length}):`);
      for (const c of inCol.slice(0, 10)) {
        lines.push(`- [${c.id}] ${maskSensitiveIdentifiers(c.title)}`);
      }
      if (inCol.length > 10) lines.push(`- …és még ${inCol.length - 10} kártya`);
    }
    return { intent, toolName: 'kanban_list', ok: true, text: lines.join('\n') };
  }

  if (intent === 'home_assistant_entities' || intent === 'home_assistant_entity') {
    const res = await queryHomeAssistantStates(deps.fetchImpl);
    if (!res.ok) {
      return {
        intent,
        toolName: 'smart_home',
        ok: false,
        text: `Home Assistant entitások nem kérdezhetők le: ${res.error || 'ismeretlen hiba'} Entitást nem találok ki. Beállítás: Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport → „Home Assistant URL & Token" mezők, token csak a vaultba.`,
      };
    }
    if (intent === 'home_assistant_entities') {
      return {
        intent,
        toolName: 'smart_home',
        ok: true,
        text: formatHomeAssistantStates(res.states),
      };
    }
    const entityId = (norm(content).match(/\b([a-z][a-z0-9_]*\.[a-z0-9_]+)\b/) || [])[1] || '';
    const found = res.states.find((st) => st.entity_id.toLowerCase() === entityId);
    if (!found) {
      return {
        intent,
        toolName: 'smart_home',
        ok: false,
        text: `A(z) ${entityId} entitás nem található a Home Assistant ${res.totalCount} entitása között; állapotot nem találok ki hozzá. Kérd az entitáslistát a pontos entity_id-ért.`,
      };
    }
    const friendly = String(found.attributes?.friendly_name || '').trim();
    const unit = String(found.attributes?.unit_of_measurement || '').trim();
    return {
      intent,
      toolName: 'smart_home',
      ok: true,
      text: `${found.entity_id}${friendly ? ` (${friendly})` : ''}: ${found.state}${unit ? ` ${unit}` : ''}`,
    };
  }

  if (intent === 'integration_setup') {
    const topic = classifyIntegrationSetupTopic(content, contextMessages);
    return {
      intent,
      toolName: 'integration_setup',
      ok: true,
      text: formatIntegrationSetup(topic && topic !== 'generic' ? topic : undefined),
    };
  }

  if (intent === 'integration_status') {
    const q = norm(content);
    const topic = /home assistant/.test(q)
      ? 'home_assistant'
      : /router/.test(q)
        ? 'router'
        : /kep-?generalas/.test(q)
          ? 'gemini_image'
          : /(tts|felolvasas)/.test(q)
            ? 'tts'
            : /google|ujraengedely/.test(q)
              ? 'google'
              : undefined;
    return {
      intent,
      toolName: 'integration_status',
      ok: true,
      text: formatIntegrationStatus(topic),
    };
  }

  if (intent === 'drive_search') {
    const query =
      content
        .replace(/.*(?:keresd|keress|keres)\s+(?:meg\s+)?(?:a\s+|az\s+)?/i, '')
        .replace(/\s+(?:a\s+)?drive(?:-on|-ban|ban)?\??$/i, '')
        .replace(/-t$/, '')
        .trim() || 'CV';
    let res: { ok: boolean; output: string };
    try {
      res = await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'search_drive_files', {
        query,
        maxResults: 10,
      });
    } catch (err) {
      return {
        intent,
        toolName: 'search_drive_files',
        ok: false,
        text: `Drive keresés nem sikerült: ${err instanceof Error ? err.message : 'ismeretlen hiba'} Fájlt nem találok ki.`,
      };
    }
    return {
      intent,
      toolName: 'search_drive_files',
      ok: res.ok,
      text: res.ok
        ? maskSensitiveIdentifiers(stripUntrustedWrapper(res.output))
        : stripUntrustedWrapper(res.output),
    };
  }

  // reminder
  const req = parseReminderRequest(content, now)!;
  const out = createCalendarEventGuarded({
    title: req.title,
    startAt: req.startAt,
    reminderMinutes: 15,
    hasUntrustedContext: false,
  });
  return {
    intent,
    toolName: 'schedule_reminder',
    ok: out.ok,
    text: out.ok
      ? `Emlékeztető rögzítve: ${req.title} — ${req.dateLabel} (Europe/Budapest).`
      : `Emlékeztető nem jött létre: ${out.message}`,
  };
}
