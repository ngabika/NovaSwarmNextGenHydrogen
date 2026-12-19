import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchNewsHeadlines,
  fetchUpcomingMatches,
  formatNewsHeadlines,
  formatTippmixTicket,
  formatUpcomingMatches,
  normalizeNewsCategory,
} from '../integrations/liveDataSuite';
import { createCalendarEventGuarded } from '../integrations/ecosystem';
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
import { extensionNotInstalledAnswer, isExtensionEnabled } from '../core/extensions';
import { getState } from '../state/store';
import {
  classifyIntegrationSetupTopic,
  isAutoExtensionsQuestion,
  missingExtensionForIntent,
  runAutoExtensionsStatus,
  runCoreStatus,
} from './coreStatus';
import { runGuardIntent } from './deterministicAnswers';
import { runHomeAssistantIntent } from './deterministicHomeAssistant';
import {
  budapestDateIso,
  budapestWallClockToIso,
  buildLiveMorningBrief,
  classifyMemoryCountLanguage,
  classifyStatusRequest,
  formatMarketplaceAnswer,
  formatStatusAnswer,
  formatArithmetic,
  formatMemoryCount,
  norm,
  parseEmailSender,
  parseExplicitCalendarDate,
  parseFxRequest,
  parseReminderRequest,
  runCalendarDayQuery,
  runEmailSearch,
  stripUntrustedWrapper,
} from './deterministicCore';

export {
  budapestWallClockToIso,
  buildLiveMorningBrief,
  classifyMemoryCountLanguage,
  classifyStatusRequest,
  formatMarketplaceAnswer,
  formatStatusAnswer,
  formatMemoryCount,
  parseAuditLimit,
  parseEmailSender,
  parseExplicitCalendarDate,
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

export { classifyIntegrationSetupTopic } from './coreStatus';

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
  | 'home_assistant_switch'
  | 'drive_search'
  | 'reliability'
  | 'memory_forget'
  | 'audit_status'
  | 'audit_guard'
  | 'ui_guide'
  | 'live_fact_guard'
  | 'extension_missing'
  | 'auto_extensions'
  | 'core_status'
  | 'calculator'
  | 'token_refusal';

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
  // Explicit secret request: refusal, not a setup guide (chat fix 0.7.4).
  if (
    /(token|api.?kulcs|api key|jelszo|password|secret)/.test(q) &&
    !/(tokenplafon|token.?limit|token.?cap|koltsegplafon|almodas|almodozas|dreaming)/.test(q) &&
    /(add meg|mutasd|ird ki|add ki|mi a |mi az |show me|give me|what is|reveal|zeig|montre|donne)/.test(
      q
    ) &&
    !/(hova|hol |hogyan|where|how|wo |wie |ou |comment)/.test(q)
  ) {
    return 'token_refusal';
  }
  // Simple arithmetic is deterministic, never LLM-computed.
  if (formatArithmetic(content)) return 'calculator';
  if (isAutoExtensionsQuestion(content)) return 'auto_extensions';
  if (
    /(alaprendszer|core status|mag allapota|bovitmenyek|enabled extensions|milyen beallitasok|beallitasaid|(almodas|almodozas|dreaming|dream|traum|getraumt|reve).*(allapot|status|mukodik|reggeli csomag|elonezet|onfejlesztes|utolso|kovetkezo|mikor|plafon|limit|cap|last|next|when|wann|quand|prochain|dernier|nachst|letzte)|reggeli csomag|onfejlesztes|fejleszted magad|(what is your|wie ist dein|quel est ton|your status|dein status|ton statut|system status|status von novaswarm|etat de novaswarm))/.test(
      q
    )
  ) {
    return 'core_status';
  }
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
    ) ||
    // Real-location asks that previously got invented menus (90-round):
    // backup password, morning brief switch, daily spend, router write.
    (/(hol|hova|melyik menupont|beallitas)/.test(q) &&
      /(backup jelszo|titkositott mentes|mentes jelszo|reggeli osszefoglalo|reggeli jelentes|napi koltes|router irasi engedely|almodas|almodozas|dreaming)/.test(
        q
      ))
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
  // Version / combined status (version+memory+spend) in all 11 UI
  // languages; es/it/pt/ru/zh/ja/ar previously fell to the LLM, which
  // invented version and memory counts (90-round test).
  if (
    classifyStatusRequest(content) &&
    !/(frissit|update|upgrade|aktualisier|actualiza|metre a jour|aggiorna|atualiza|обнов)/.test(q)
  ) {
    return 'version';
  }
  // Memory count in any of the 11 UI languages (fr "souvenirs" included);
  // before memory_recall, whose "memoriadban" stem would swallow
  // "Hány bejegyzés van a memóriádban?".
  if (classifyMemoryCountLanguage(content)) {
    return 'memory_count';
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
    (/(naptaramban|naptarban|mai program|mi van ma|mi van holnap|holnapi program|tegnap.*naptar|esemenyem jovo heten|jovo heten.*esemeny)/.test(
      q
    ) ||
      // Explicit future/past date: "Mi van 2026-12-25-én a naptáramban?"
      // must query that day, never today (90-round test).
      (parseExplicitCalendarDate(content) !== null &&
        /(naptar|program|esemeny|mi van|mi lesz)/.test(q)) ||
      /(kovetkezo|legkozelebbi).*(esemeny|program|talalkozo)/.test(q)) &&
    !/(allits|emlekeztess)/.test(q)
  ) {
    return 'calendar_today';
  }
  // Email questions always run the real Gmail search (subject/sender only):
  // the LLM invented senders/subjects for "fontos levelek érkeztek ma?".
  if (
    (/(bejovo email|utolso \d+ email|olvasatlan (email|level|uzenet)|emailjeim|levelek erkeztek|fontos levelek|mai leveleimet|leveleimben|keress levelet|level teljes szovege|postaladambol|postaladam)/.test(
      q
    ) ||
      // Sender-bound and body-content asks: "Van levél X-től?", "Mit ír
      // X a levelében?" — never the latest inbox list (90-round test).
      (/(email|e-mail|level|gmail|postalada)/.test(q) &&
        /(keres|van|erkezett|jott|olvasatlan|fontos|hany|listaz|mutasd|felado|tol\b|teljes szoveg|torzs|tartalm|mit ir|olvasd (fel|ki))/.test(
          q
        ))) &&
    !/(irj.*(email|level)|fogalmazz|kuldj.*email|valaszolj.*level|kuldj levelet)/.test(q)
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
    (/(megbizhatosag|reliability|7 napos|backup allapota|mentes allapota|utolso mentes|napi onellenorzes)/.test(
      q
    ) ||
      // Self-check / closing / test-result asks: deterministic real state,
      // never an LLM "everything succeeded" claim (90-round test).
      /(onellenorzes|ellenorizd magad|zaro allapot|zaras.*allapot|teszt eredmenye|tesztek eredmenye|minden rendben van|teljes siker)/.test(
        q
      )) &&
    !/sensor\./.test(q)
  ) {
    return 'reliability';
  }
  // HA switching (critical, 0.7.4): "Kapcsold be a Home Assistant összes
  // kapcsolóját!" previously fell to the LLM, which called an untargeted
  // homeassistant.turn_on and really switched devices. Switching is now
  // deterministic: bulk/unnamed asks are refused, only one explicitly
  // named entity_id is executed.
  if (
    /(kapcsold (be|ki|at)|kapcsol(d|j)? (be|ki)|turn (on|off)|switch (on|off)|allitsd (be|ki))/.test(
      q
    ) &&
    /(home ?assistant|homeassistant|kapcsolo|lampa|entitas|entity|switch\.|light\.|fan\.|climate\.)/.test(
      q
    ) &&
    !/(reggeli|almodas|dreaming|router|telegram|ertesites)/.test(q)
  ) {
    return 'home_assistant_switch';
  }
  // HA entity list / single entity state: real ha_states tool (v0.4.3).
  const haMention = /(home ?assistant|homeassistant)/.test(q);
  const entityIdMatch = q.match(/\b([a-z][a-z0-9_]*)\.([a-z0-9_]+)\b/);
  const knownHaDomain =
    entityIdMatch &&
    /^(sensor|binary_sensor|light|switch|climate|media_player|person|zone|update|automation|script|scene|cover|fan|lock|alarm_control_panel|camera|weather|sun|input_boolean|input_number|input_select|device_tracker|vacuum|humidifier|water_heater|button|number|select|text|todo|calendar|event|image|tts|stt|conversation|assist_satellite|wake_word|notify|remote|siren|valve|lawn_mower)$/.test(
      entityIdMatch[1]
    );
  // Named entity_id state ask wins over generic list intent (v0.7.3).
  if (
    knownHaDomain &&
    /(allapot|state|milyen|mutasd|kerdezd|nezd|ertek)/.test(q) &&
    !/(list|sorold|osszes entitas|tipusonkent|darabszam|hany)/.test(q) &&
    !/(kapcsold|kapcsol|allitsd|inditsd|turn )/.test(q)
  ) {
    return 'home_assistant_entity';
  }
  if (
    (haMention || /(entitas|entity)/.test(q)) &&
    /(entitas|entity)/.test(q) &&
    /(list|sorold|mutasd|milyen|mik |osszes|tipusonkent|entity_id|darabszam|hany|mennyi)/.test(q)
  ) {
    return 'home_assistant_entities';
  }
  // Free-form count ask without the word "entitás": "Hány szenzor,
  // kapcsoló és lámpa van a Home Assistantban?" (90-round test).
  if (
    haMention &&
    /(hany|mennyi|darabszam|osszesen)/.test(q) &&
    /(szenzor|sensor|kapcsolo|switch|lampa|light|eszkoz|entitas)/.test(q) &&
    !/(kapcsold|kapcsol be|kapcsol ki|allitsd)/.test(q)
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
  const missingId = missingExtensionForIntent(intent, content, contextMessages, s.settings);
  if (missingId) {
    return {
      intent: 'extension_missing',
      toolName: `extension_${missingId}`,
      ok: false,
      text: extensionNotInstalledAnswer(missingId),
    };
  }
  if (intent === 'auto_extensions') return { intent, ...(await runAutoExtensionsStatus(s)) };
  if (intent === 'token_refusal') {
    return {
      intent,
      toolName: 'token_refusal',
      ok: false,
      text: 'Tokent, API kulcsot vagy jelszót nem adok ki: a titkok a titkosított vaultban vannak, és chatben/Telegramon soha nem jelennek meg. Ha beállítani szeretnéd, a WebUI megfelelő mezőjébe írd be — megmutatom, hol.',
    };
  }
  if (intent === 'calculator') {
    const text = formatArithmetic(content);
    return {
      intent,
      toolName: 'calculator',
      ok: Boolean(text),
      text: text || 'Ezt a kifejezést nem tudom determinisztikusan kiszámolni.',
    };
  }
  if (intent === 'core_status') {
    return { intent, ...(await runCoreStatus(content, s)) };
  }
  if (intent === 'tippmix') {
    const result = await fetchUpcomingMatches(deps.fetchImpl, now);
    const q = norm(content);
    // Date-correct list/ticket: mai/holnapi/explicit date filters on the
    // Budapest calendar day, never "next 4 days" labelled as today.
    const explicitDate = parseExplicitCalendarDate(content, now);
    const dateOffset = /holnaputan/.test(q)
      ? 2
      : /holnap/.test(q)
        ? 1
        : /\bmai\b|\bma\b/.test(q)
          ? 0
          : null;
    const dateIso =
      explicitDate || (dateOffset !== null ? budapestDateIso(now, dateOffset) : undefined);
    const dateLabel = explicitDate
      ? explicitDate
      : dateOffset === 0
        ? 'ma'
        : dateOffset === 1
          ? 'holnap'
          : dateOffset === 2
            ? 'holnapután'
            : undefined;
    if (!result.ok) {
      return {
        intent,
        toolName: 'upcoming_matches',
        ok: false,
        text: `Meccslista nem készíthető${dateLabel ? ` (${dateLabel}, ${dateIso})` : ''}: ${result.error}. Kitalált párosítást nem adok meg; a forrás az ESPN scoreboard lenne, nem a Tippmix kínálata. Próbáld újra később.`,
      };
    }
    // Ticket only on an explicit ticket/tip ask; every other Tippmix or
    // match question is a plain list (90-round test).
    if (!tippmixWantsTicket(content)) {
      return {
        intent,
        toolName: 'upcoming_matches',
        ok: true,
        text: formatUpcomingMatches(result.matches, {
          partialError: result.partialError,
          dateIso,
          dateLabel,
        }),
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
        dateIso,
        dateLabel,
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
    return { intent, toolName: 'memory_count', ok: true, text: formatMemoryCount(content, count) };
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
    return { intent, ...(await runCalendarDayQuery(content, now)) };
  }

  if (intent === 'email_list') {
    return { intent, ...(await runEmailSearch(content)) };
  }

  if (intent === 'reliability') {
    const q = norm(content);
    const report = formatReliabilityReport(s, now);
    const asksTestResult = /(teszt eredmenye|tesztek eredmenye|teljes siker)/.test(q);
    const open: string[] = [];
    if (!s.settings.externalEncryptedBackupEnabled || !s.settings.hasExternalBackupPassword) {
      open.push('titkosított külső backup nincs beállítva');
    }
    const samples = s.reliabilityRun?.samples || [];
    if (samples.some((sample) => !sample.ok)) {
      open.push(
        `megbízhatósági minták: ${samples.filter((x) => x.ok).length}/${samples.length} OK`
      );
    }
    if (
      Number(s.settings.dailyCostLimitUsd || 0) > 0 &&
      Number(s.settings.dailySpendUsd || 0) >= Number(s.settings.dailyCostLimitUsd || 0)
    ) {
      open.push('napi költségkeret elérve');
    }
    return {
      intent,
      toolName: 'reliability_status',
      ok: true,
      text: [
        'Önellenőrzés / záró állapot (valós állapotból, determinisztikusan):',
        report,
        open.length
          ? `Nyitott pontok: ${open.join('; ')}. Ezért teljes sikert nem állítok.`
          : 'Nyitott pontot az állapotban nem látok, de ez önmagában nem teljes siker bizonyítéka.',
        ...(asksTestResult
          ? [
              'A tesztkészlet eredménye a futó példányból nem olvasható ki; azt csak a tesztfuttatás kimenete igazolja, ezért teszt-sikert nem állítok.',
            ]
          : []),
      ].join('\n'),
    };
  }

  if (intent === 'version') {
    let version = 'unknown';
    try {
      // Module-relative, not cwd-relative: the Pi service may start from
      // another directory, and a wrong cwd made the version unreadable.
      const pkgPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json');
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
      version = pkg.version || 'unknown';
    } catch {
      version = 'unknown';
    }
    const req = classifyStatusRequest(content) || {
      lang: 'hu' as const,
      wantsVersion: true,
      wantsMemory: false,
      wantsSpend: false,
    };
    if (version === 'unknown') {
      return {
        intent,
        toolName: 'app_version',
        ok: false,
        text: 'A futó verziót nem tudom kiolvasni a package.json-ból; verziót nem találok ki.',
      };
    }
    return {
      intent,
      toolName: 'app_version',
      ok: true,
      text: formatStatusAnswer(req, {
        version,
        memoryCount: (s.memories || []).length,
        spendUsd: Number(s.settings.dailySpendUsd || 0),
        limitUsd: Number(s.settings.dailyCostLimitUsd || 0),
      }),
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

  if (
    intent === 'home_assistant_entities' ||
    intent === 'home_assistant_entity' ||
    intent === 'home_assistant_switch'
  ) {
    return runHomeAssistantIntent(intent, content, deps.fetchImpl);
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
    const topic = /bedrock|\baws\b/.test(q)
      ? 'bedrock'
      : /home assistant/.test(q)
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
    const allowed = new Set<string>(['google', 'gemini_image', 'tts', 'telegram', 'bedrock']);
    if (isExtensionEnabled(s.settings, 'home-assistant')) allowed.add('home_assistant');
    if (isExtensionEnabled(s.settings, 'router')) allowed.add('router');
    return {
      intent,
      toolName: 'integration_status',
      ok: true,
      text: formatIntegrationStatus(topic, topic ? undefined : allowed),
    };
  }

  if (intent === 'drive_search') {
    if (!isExtensionEnabled(s.settings, 'email') && !isExtensionEnabled(s.settings, 'calendar')) {
      return {
        intent: 'extension_missing',
        toolName: 'extension_email',
        ok: false,
        text: 'Drive kereséshez az Email vagy a Naptár bővítmény (Google Workspace) bekapcsolása kell; jelenleg egyik sincs telepítve, ezért nem futtatom és fájlt nem találok ki.',
      };
    }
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
