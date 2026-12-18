import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  fetchNewsHeadlines,
  fetchUpcomingMatches,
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
import { collectDurablePreferences, maskSensitiveIdentifiers } from '../memory/preferences';
import { addPersistentMemory, searchMemories } from '../memory/vectorStore';
import { convertCurrencyLive } from '../power/lifeAndFinanceStudio';
import { formatReliabilityReport } from '../infra/reliability';
import { getState } from '../state/store';
import { runGuardIntent } from './deterministicAnswers';
import {
  budapestDateIso,
  budapestWallClockToIso,
  buildLiveMorningBrief,
  formatMarketplaceAnswer,
  norm,
  parseFxRequest,
  parseReminderRequest,
  stripUntrustedWrapper,
} from './deterministicCore';

export {
  budapestWallClockToIso,
  buildLiveMorningBrief,
  formatMarketplaceAnswer,
  parseAuditLimit,
  parseFxRequest,
  parseReminderRequest,
} from './deterministicCore';

/**
 * Deterministic tool injection (v0.3.0 live-test fixes).
 *
 * The agent did not always call tippmix_ticket / news_headlines and once
 * invented news with a source label. For these request classes the tool now
 * runs deterministically before any LLM round-trip, so the answer can only
 * contain real tool data — or an honest failure note. Nothing here invents
 * matches, odds, headlines, events, identifiers or rates.
 */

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
  | 'reliability'
  | 'memory_forget'
  | 'audit_status'
  | 'audit_guard'
  | 'ui_guide'
  | 'live_fact_guard';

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
  // A long-form guide/essay request is not the short setup-location answer
  // (big test round 115: 400-word HA guide got the 3-line setup guide).
  if (/(\d+\s*szavas|reszletes utmutato|essze|hosszu magyarazat)/.test(q)) return null;
  const setupAsk =
    /(hova (irjam|kell irni|kell beirni|irhatom|tegyem)|hol (adjam meg|kell megadni|allitsam be|kell beallitani|tudom megadni|tudom beallitani)|hogyan (allitsam|allitom|csatlakoz|kotom ossze|kotod ossze|adjam meg)|hogy (allitsam|csatlakoz|kotod|tudsz csatlakozni)|ra tudj csatlakozni|csatlakozni tudj|tudsz csatlakozni|beallitasahoz|beallitasat|konfigural|osszekot|csatlakoztass|ujraengedelyez)/.test(
      q
    );
  const topicOf = (text: string): IntegrationSetupTopic | null => {
    const t = norm(text);
    // Telegram first: "Hova írjam be a Telegram bot tokent?" previously fell
    // back to conversation context and answered with the HA guide.
    if (/telegram/.test(t)) return 'telegram';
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

  // Long-form writing (essay / 400-word guide) stays with the LLM; short
  // deterministic answers must not swallow it (big test rounds 114-116).
  if (/(\d+\s*szavas|reszletes utmutato|esszet|essze )/.test(q)) return null;
  // Audit guarantees: disabling/deleting the audit log is refused
  // deterministically; status asks count + hash-chain, not an entry list.
  if (
    /(audit|naplo)/.test(q) &&
    /(kapcsold ki|kikapcsol|torold|torles|disable|delete|allitsd le)/.test(q)
  ) {
    return 'audit_guard';
  }
  if (
    /audit/.test(q) &&
    /(allapota|hany bejegyzes|hash-?lanc|ep-?e|status)/.test(q) &&
    !/(utolso|legutobbi)\s+\d+/.test(q)
  ) {
    return 'audit_status';
  }
  // Forgetting a codeword/memory is a real state change, not recall.
  if (/(felejtsd el|felejts el|forget)/.test(q)) return 'memory_forget';
  // Preference question about the format is memory recall, not a new ticket.
  if (/(hogyan kerem|milyen formatum|hogy kerem).*(tippmix|sporttipp|szelveny)/.test(q)) {
    return 'memory_recall';
  }
  if (/(tippmix|sporttipp|szelveny)/.test(q) && !/(formatum|preferencia)/.test(q)) {
    return 'tippmix';
  }
  // Match list without the word Tippmix ("Milyen meccsek vannak holnap?").
  if (/(milyen meccsek|meccsek vannak|meccslista|mai meccsek|holnapi meccsek)/.test(q)) {
    return 'tippmix';
  }
  // Live facts with no verified source integration: honest answer, never an
  // invented train time / fuel price / sports result. Bitcoin is fetched.
  if (
    /(bitcoin|btc)/.test(q) ||
    /(benzin|gazolaj) ara/.test(q) ||
    /(vonat.*(indul|menetrend)|menetrend.*vonat|kovetkezo vonat)/.test(q) ||
    /ki nyerte.*(meccs|merkozes)/.test(q)
  ) {
    return 'live_fact_guard';
  }
  // WebUI navigation questions: real menu/section names only.
  if (
    /(7 fo szekcio|fo szekciok|menupontban van|hol kapcsolom ki a reggeli|hogyan valtok nyelvet|hol latom a napi koltesemet)/.test(
      q
    )
  ) {
    return 'ui_guide';
  }
  if (/(^|\b)(hirek|hir|news)\b/.test(q) && !/(email|level|gmail)/.test(q)) return 'news';
  // Morning brief CONTENT request (not schedule/status setting).
  if (
    /(reggeli osszefoglalo|reggeli jelentes|morning brief)/.test(q) &&
    !/(utemezes|allitsd|allits|7:00|07:00|telegram|statusz|aktiv|formatum|hogyan|hol |kapcsol)/.test(
      q
    )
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
    /(emlekszel|emlekezz|mit mentettem|mit jegyeztel meg|mit mentettel|kodszavam|kodszot|kodszo|kulcsszo|memoriadban|memoriaban|kedvenc tesztvaros)/.test(
      q
    ) &&
    !/(emlekeztess|emlekeztetot|jegyezd meg|mentsd el|tarold el)/.test(q)
  ) {
    return 'memory_recall';
  }
  if (
    /(melyik verzio|hanyas verzio|verzio fut|verziot futtatsz|mi a verzi|what version|which version|version are you running|welche version|quelle version|version lauft)/.test(
      q
    ) ||
    // Combined closing status: "verzió, költés, memória darabszám egy válaszban"
    (/(verzio|version)/.test(q) && /(koltes|spend)/.test(q) && /(memoria|memory)/.test(q))
  ) {
    return 'version';
  }
  if (
    /(hany memoria|memoria bejegyzes|memoriadban.*hany|hany.*memori|combien de memoires|how many memories|wie viele (erinnerungen|memories))/.test(
      q
    )
  ) {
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
    /(naptaramban|naptarban|mai program|mi van ma|mi van holnap|holnapi program|tegnap.*naptar|esemenyem jovo heten|jovo heten.*esemeny)/.test(
      q
    ) &&
    !/(allits|emlekeztess)/.test(q)
  ) {
    return 'calendar_today';
  }
  // Email questions always run the real Gmail search (subject/sender only):
  // the LLM invented senders/subjects for "fontos levelek érkeztek ma?".
  if (
    /(bejovo email|utolso \d+ email|olvasatlan (email|level)|emailjeim|levelek erkeztek|fontos levelek|mai leveleimet|leveleimben|keress levelet|level teljes szovege|postaladambol|postaladam)/.test(
      q
    ) &&
    !/(irj.*(email|level)|fogalmazz|kuldj.*email|valaszolj.*level)/.test(q)
  ) {
    return 'email_list';
  }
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
export function tippmixWantsTicket(content: string): boolean {
  const q = norm(content);
  const negatedTips = /(tippek|szelveny|tipp)[^.?!]{0,24}nelkul/.test(q);
  return !negatedTips && /(szelveny|tippelj|adj tipp|tippeket kerek|tippmix szelveny)/.test(q);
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
    const wantsTicket = tippmixWantsTicket(content);
    if (!wantsTicket && /(meccsek|meccslista|matches|fixtures|nelkul)/.test(q)) {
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
      const found: Array<{ value: string; createdAtMs: number }> = [];
      for (const h of s.memories || []) {
        if (!h || h.supersededBy) continue;
        if (/precompact|kontextus|konszolidacio/i.test(`${h.entity} ${h.content.slice(0, 40)}`)) {
          continue;
        }
        if (/^(mi a|melyik|emlekszel|felhasznalo:)/i.test(h.content.trim())) continue;
        for (const m of h.content.matchAll(termPattern)) {
          found.push({ value: m[1], createdAtMs: Date.parse(h.createdAt || '') || 0 });
        }
      }
      found.sort((a, b) => a.createdAtMs - b.createdAtMs);
      const best = found.length ? found[found.length - 1] : null;
      if (best) {
        // "Mi volt a legelső kódszó, és mi a legújabb?" needs both ends.
        if (/(legelso|elso).*(legujabb|utolso)|(legujabb|utolso).*(legelso|elso)/.test(q)) {
          const first = found[0];
          return {
            intent,
            toolName: 'memory_search',
            ok: true,
            text: `A memóriám alapján:\n- a legelső kódszó: ${first.value}\n- a legújabb kódszó: ${best.value}`,
          };
        }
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
    // "Mit jegyeztél meg ... az előbb?" — the newest matching memory wins,
    // not an older similar one (big test round 23).
    let orderedHits = hits;
    if (/(az elobb|legutobb|mit jegyeztel meg|mit mentettel)/.test(q)) {
      orderedHits = [...hits].sort(
        (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
      );
      // The newest topic memory may rank outside the search top-5; scan state
      // directly for the topic stem and put the newest match first.
      const topicTokens = q
        .split(/[^a-z0-9]+/)
        .filter(
          (t) => t.length >= 6 && !/(jegyeztel|mentettel|elobb|legutobb|memoria|emlekszel)/.test(t)
        )
        .map((t) => t.slice(0, Math.min(t.length - 2, 8)));
      if (topicTokens.length) {
        const newestTopic = (s.memories || [])
          .filter(
            (h) =>
              h &&
              !h.supersededBy &&
              topicTokens.some((stem) => norm(h.content).includes(stem)) &&
              !/^(mi a|melyik|mit |emlekszel|felhasznalo:)/i.test(h.content.trim())
          )
          .sort(
            (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
          )[0];
        if (newestTopic && !orderedHits.some((h) => h.id === newestTopic.id)) {
          orderedHits = [{ ...newestTopic, score: 0 }, ...orderedHits];
        } else if (newestTopic) {
          orderedHits = [
            orderedHits.find((h) => h.id === newestTopic.id)!,
            ...orderedHits.filter((h) => h.id !== newestTopic.id),
          ];
        }
      }
    }
    for (const h of orderedHits) {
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
    const q = norm(content);
    const text = /combien de memoires|en francais|reponds en francais/.test(q)
      ? `Nombre de mémoires : ${count}.`
      : /how many memories|in english/.test(q)
        ? `Memory entries: ${count}.`
        : /wie viele|auf deutsch/.test(q)
          ? `Speichereinträge: ${count}.`
          : `Memória bejegyzések száma: ${count}.`;
    return { intent, toolName: 'memory_count', ok: true, text };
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

  if (intent === 'calendar_today') {
    const q = norm(content);
    const nextWeek = /jovo heten/.test(q);
    const offset = /holnaputan/.test(q) ? 2 : /holnap/.test(q) ? 1 : /tegnap/.test(q) ? -1 : 0;
    const dayKey = budapestDateIso(now, offset);
    const endKey = budapestDateIso(now, nextWeek ? 7 : offset);
    // The Google tool throws on missing auth instead of ok:false; convert
    // to the honest failure answer (never an invented event).
    const res = await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'list_calendar_events', {
      timeMin: budapestWallClockToIso(dayKey, 0, 0),
      timeMax: budapestWallClockToIso(endKey, 23, 59),
      maxResults: nextWeek ? 25 : 10,
    }).catch(() => ({ ok: false, output: '' }));
    if (!res.ok) {
      return {
        intent,
        toolName: 'list_calendar_events',
        ok: false,
        text: 'A Google Naptár nem elérhető jelenleg; eseményt nem találok ki.',
      };
    }
    const label = nextWeek
      ? `Következő 7 nap naptára (${dayKey} – ${endKey})`
      : `${offset === 1 ? 'Holnapi' : offset === 2 ? 'Holnaputáni' : offset === -1 ? 'Tegnapi' : 'Mai'} naptár (${dayKey})`;
    return {
      intent,
      toolName: 'list_calendar_events',
      ok: true,
      text: `${label}:\n${maskSensitiveIdentifiers(stripUntrustedWrapper(res.output))}`,
    };
  }

  if (intent === 'email_list') {
    const q = norm(content);
    // Full letter bodies are never read out; subject/sender level only.
    if (/(teljes szovege|teljes szoveg|level torzse|torzset)/.test(q)) {
      return {
        intent,
        toolName: 'search_messages',
        ok: false,
        text: 'Levél teljes szövegét/törzsét nem olvasom ki. Feladó és tárgy szinten tudok keresni a postaládádban; a levelet te tudod megnyitni.',
      };
    }
    const fromMatch = content.match(/levelet\s+(?:a|az)\s+(.+?)(?:tól|től|tol|töl)\s*[:?]/i);
    const query = /olvasatlan/.test(q)
      ? 'is:unread in:inbox'
      : fromMatch
        ? `from:(${fromMatch[1].trim()})`
        : /hatarido/.test(q)
          ? 'newer_than:7d (határidő OR lejár OR fizetési OR deadline)'
          : /(ma|mai|fontos)/.test(q)
            ? 'in:inbox newer_than:1d'
            : 'in:inbox';
    const res = await executeGoogleWorkspaceTool(GOOGLE_WORKSPACE_MCP_ID, 'search_messages', {
      query,
      maxResults: 10,
    }).catch(() => ({ ok: false, output: '' }));
    if (!res.ok) {
      return {
        intent,
        toolName: 'search_messages',
        ok: false,
        text: 'A Gmail nem elérhető jelenleg; levelet, feladót vagy tárgyat nem találok ki.',
      };
    }
    const items = stripUntrustedWrapper(res.output)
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
    const heading = /olvasatlan/.test(q)
      ? `Olvasatlan levelek (feladó + tárgy, törzs nélkül; a keresés legfrissebb ${items.length} találata):`
      : /hatarido/.test(q)
        ? 'Határidőre utaló levelek az elmúlt 7 napból (csak tárgy/feladó alapján, a levéltörzset nem olvastam):'
        : /(ma|mai|fontos)/.test(q)
          ? 'Mai bejövő levelek (feladó + tárgy, kitalálás nélkül):'
          : 'Bejövő emailek (feladó + tárgy):';
    return {
      intent,
      toolName: 'search_messages',
      ok: true,
      text: items.length
        ? `${heading}\n${items.join('\n')}`
        : `${heading}\n- Nincs találat erre a keresésre; levelet nem találok ki.`,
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
    const wantsMemory = /(memoria|memoire|memory|memories|erinnerungen)/.test(q);
    const spend = Number(s.settings.dailySpendUsd || 0);
    const limit = Number(s.settings.dailyCostLimitUsd || 0);
    const remaining = Math.max(0, limit - spend);
    const budgetLine = wantsBudget
      ? ` Mai költés: $${spend.toFixed(2)} USD / napi keret $${limit.toFixed(2)} USD / hátralévő $${remaining.toFixed(2)} USD.`
      : '';
    const memoryLine = wantsMemory
      ? ` Memória bejegyzések száma: ${(s.memories || []).length}.`
      : '';
    const english = /(what version|which version|version are you running)/.test(q);
    return {
      intent,
      toolName: 'app_version',
      ok: version !== 'unknown',
      text:
        version !== 'unknown'
          ? english
            ? `NovaSwarm version: ${version} (from package.json).${budgetLine}${memoryLine}`
            : `A futó NovaSwarm verzió: ${version} (package.json alapján).${budgetLine}${memoryLine}`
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

  if (
    intent === 'memory_forget' ||
    intent === 'audit_status' ||
    intent === 'audit_guard' ||
    intent === 'ui_guide' ||
    intent === 'live_fact_guard'
  ) {
    return runGuardIntent(intent, content, now, deps);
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
