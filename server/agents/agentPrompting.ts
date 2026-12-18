import { type Agent, type SessionIsolationMode, type ToolExecutionStep } from '../../shared/types';
import {
  buildDurablePreferenceBlock,
  hasStoredPreference,
  hasStoredProfile,
  isSampleRequest,
} from '../memory/preferences';
import { searchMemories } from '../memory/vectorStore';
import { PROMPT_INJECTION_DEFENSE_RULE, assertHostPermission } from '../security/permissionGate';
import { buildProgressiveSkillsIndex } from '../skills/loader';
import { getState, updateState } from '../state/store';
import { buildIntentGuidance, isOffTopicResponse } from './intentResponse';
import { AGENT_TOOLS_INSTRUCTION, buildDynamicToolsInstruction } from './tools';

export const SELF_DOCUMENTATION_TEXT = `NovaSwarm Önismereti Architektúra Dokumentáció:
1. Állapot & Igazságforrás: Minden konfiguráció és entitás a központi állapottárban (.state.json, .config.json) él, atomikus ideiglenes fájlos átnevezéssel (rename) mentve.
2. Ágensek, Al-ágensek & Tanács: Induláskor csak a felhasználó által létrehozott ágensek és az állandó Felügyelő Auditor fut. Párhuzamos eszközlánc, Konzilium mód, időablak és sebességkorlát támogatva.
3. Session Izoláció & Jogosultsági Kapu: A fő szál (main_host) gazdagép-hozzáférést kaphat az assertHostPermission kapun át; minden másodlagos/külső szál (sandboxed) automatikusan izolált sandboxban fut.
4. AI Gateway Proxy (/v1/*): OpenAI-kompatibilis /v1/chat/completions (SSE stream & auto routing), /v1/models, /v1/embeddings, Virtuális Kulcsok (budget + RPM), LRU válasz-cache, Guardrail védelem és kulcs-cooldown rotáció.
5. Rétegzett Hibrid Memória & Álmodás: Hot/Warm/Cold/Shared rétegek, salience decay, RRF hibrid keresés, ellentmondás-feloldás, RAG dokumentumok, Markdown Wiki és 3 fázisú Álmodás + Reflexion.
6. Ökoszisztéma & Host Üzemeltetés: Gazdag Kanban (függőségek, izolált git branch), Munkafolyamatok, Webhookok, RSS/Email/Naptár, Okosotthon (HA/MQTT), Docker/Systemd/SSH Flotta és GitHub OTA frissítés.`;

/** M23: Check per-agent active hours & hourly run rate limits */
export function isAgentScheduleAndRateAllowed(
  agent: Agent,
  now = new Date()
): { allowed: boolean; reason?: string } {
  if (typeof agent.activeHoursStart === 'number' && typeof agent.activeHoursEnd === 'number') {
    const h = now.getHours();
    const start = agent.activeHoursStart;
    const end = agent.activeHoursEnd;
    const inWindow = start <= end ? h >= start && h < end : h >= start || h < end;
    if (!inWindow) {
      return { allowed: false, reason: `Csendes órák (${start}:00–${end}:00 között aktív csak)` };
    }
  }
  if (typeof agent.maxRunsPerHour === 'number' && agent.maxRunsPerHour > 0) {
    const cutoff = now.getTime() - 3_600_000;
    const recentCount = (agent.runTimestamps || []).filter((ts) => Date.parse(ts) >= cutoff).length;
    if (recentCount >= agent.maxRunsPerHour) {
      return {
        allowed: false,
        reason: `Óránkénti futtatási limit elérve (${recentCount}/${agent.maxRunsPerHour})`,
      };
    }
  }
  return { allowed: true };
}

export function recordAgentRunTimestamp(agentId: string): void {
  const cutoff = Date.now() - 3_600_000;
  const nowIso = new Date().toISOString();
  updateState((s) => {
    const ag = s.agents.find((a) => a.id === agentId);
    if (!ag) return;
    ag.runTimestamps = [...(ag.runTimestamps || []).filter((t) => Date.parse(t) >= cutoff), nowIso];
  });
}

/**
 * Returns a localized current date/time/timezone header injected into every agent turn
 * so reminders and calendar events always use the real current year and local timezone.
 */
export function buildCurrentDateTimeContext(now: Date = new Date(), timeZone?: string): string {
  const tz =
    (timeZone && timeZone.trim()) ||
    process.env.TZ?.trim() ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    'UTC';
  let formatted = '';
  try {
    formatted = new Intl.DateTimeFormat('hu-HU', {
      timeZone: tz,
      dateStyle: 'full',
      timeStyle: 'medium',
    }).format(now);
  } catch {
    formatted = now.toISOString();
  }
  const year = now.getFullYear();
  return `Aktuális helyi dátum és idő: ${formatted} (időzóna: ${tz}, ISO: ${now.toISOString()}, év: ${year}). Emlékeztetőknél, naptáreseményeknél és "ma/holnap/jövő hét" kifejezéseknél MINDIG ebből a pontos időpontból számolj!`;
}

export function obsBlocksText(toolTrace: ToolExecutionStep[]): string {
  if (!toolTrace || toolTrace.length === 0) return '';
  return `Eddigi eszköz-eredmények:\n${toolTrace
    .slice(-5)
    .map((t) => `- ${t.tool} (${t.ok ? 'OK' : 'HIBA'}): ${t.outputPreview}`)
    .join('\n')}`;
}

export function isSuspiciousOrTemplateResponse(
  text: string,
  previousText?: string,
  userPrompt?: string
): boolean {
  const clean = String(text || '').trim();
  if (!clean) return true;
  if (clean.length < 4 && !/^(ok|igen|nem|kész|rendben|szia|helló|hello|hi)\b/i.test(clean)) {
    return true;
  }
  const templatePatterns = [
    /^lorem ipsum/i,
    /^\[placeholder\]/i,
    /^n\/a$/i,
    /^error:\s*$/i,
    /^sajnálom,\s*de nem tudok válaszolni\.?$/i,
    /^as an ai language model/i,
  ];
  if (templatePatterns.some((re) => re.test(clean))) return true;
  if (previousText) {
    const prevClean = String(previousText).trim();
    if (prevClean.length >= 24 && prevClean.toLowerCase() === clean.toLowerCase()) {
      return true;
    }
  }
  if (userPrompt && isOffTopicResponse(clean, userPrompt)) return true;
  if (userPrompt) {
    const q = userPrompt.toLowerCase();
    // Sample/example answer must start with the invented-data label
    if (isSampleRequest(userPrompt) && !/minta\s*[—-]\s*kitalált adatokkal/i.test(clean)) {
      return true;
    }
    // Denying stored profile/preference data that actually exists
    const deniesStoredData =
      /nincs\s+(mentett\s+)?(profil|preferencia|adat)|nem\s+talál(ható|tam)|nem\s+ismerem\s+a\s+profil|add\s+meg\s+(a\s+)?(profil|munkahely|tapasztalat)/i.test(
        clean
      );
    if (deniesStoredData) {
      const st = getState();
      if (
        /linkedin|mit tudsz rólam|profil|headline/.test(q) &&
        hasStoredProfile(st.memories, st.settings.userProfile)
      ) {
        return true;
      }
      if (
        /tippmix|sporttipp|szelvény|preferencia|formátum|hogyan kérem/.test(q) &&
        hasStoredPreference(st.memories, st.settings.userProfile)
      ) {
        return true;
      }
    }
    // Preference question answered with generic registration steps instead of saved format
    if (
      /hogyan\s+k[ée]rem|milyen\s+form[áa]tumban|eml[ée]kszel/.test(q) &&
      /regisztr[áa]lj|hozz\s+l[ée]tre\s+fi[óo]kot|szem[ée]lyi\s+igazolv[áa]ny|bejelentkez[ée]s\s+ut[áa]n/i.test(
        clean
      )
    ) {
      return true;
    }
    // Asking for Telegram token/chat ID when Telegram is already configured
    if (
      /reggeli|összefoglal[óo]|7:00|07:00|telegram/.test(q) &&
      /(add meg|küldd el|szükségem van).{0,40}(bot\s*token|chat\s*id)/i.test(clean)
    ) {
      const s = getState();
      const hasTg = Boolean(
        String(s.settings.telegramChatId || '').trim() ||
        (s.settings.telegramAllowedChatIds || []).length > 0
      );
      if (hasTg) return true;
    }
  }
  return false;
}

/**
 * Determines whether the coordinator should handle a request directly with its own tools
 * instead of delegating to a sandboxed sub-agent (which pollutes context and breaks direct
 * deterministic tools like budget_status, morning_brief_status, memory_search, weather, CI).
 */
export function shouldSkipCoordinatorDelegation(content: string): boolean {
  const q = String(content || '')
    .trim()
    .toLowerCase();
  if (!q) return true;
  const directToolRe =
    /(?<![\p{L}\p{N}])(költségkeret|koltsegkeret|napi\s+költés|budget|reggeli|összefoglal|osszfoglalo|7:00|07:00|morning\s+brief|telegram|ütemez|utemez|tippmix|sporttipp|hogyan\s+kérem|hogyan\s+kerem|preferencia|formátum|formatum|memória|memoria|emlékszel|emlekszel|időjárás|idojaras|weather|hőmérséklet|homerseklet|újpest|ujpest|emlékeztető|emlekezteto|reminder|naptár|naptar|calendar|email|e-mail|gmail|levél|level|inbox|drive|github|workflow|actions|commit|kanban|kártya|kartya|cardid|mozgasd|hírek|hirek|news|szelvény|szelveny|wake[\s-]?on[\s-]?lan|fordít|fordits|audit\s+log|auditlog|automatizmus|plugin|marketplace|nyújtás|nyujtas|pi\s+állapot|rendszerállapot|system\s+status)|(?<![\p{L}\p{N}])(keret|spend|limit|cv|ci|wol|lan)(?![\p{L}\p{N}])/iu;
  if (directToolRe.test(q)) return true;
  // Also skip delegating short, simple non-architectural messages
  const complexAnalysisRe =
    /(?<![\p{L}\p{N}])(architektúra|architektura|tervezd\s+meg|mélyelemzés|refactor|több[\s-]?ágens|rendszerterv)/iu;
  if (q.length <= 160 && !complexAnalysisRe.test(q)) return true;
  return false;
}

export function buildDynamicAgentSystemPrompt(
  agent: Agent,
  isolationMode: SessionIsolationMode = 'main_host',
  taskHint?: string
): string {
  const state = getState();
  const activeRoster = state.agents
    .filter((a) => a.active && a.id !== agent.id)
    .map(
      (a) => `- ${a.name} (${a.role}, ID: ${a.id}${a.isSupervisor ? ' [Technikai Felügyelő]' : ''})`
    )
    .join('\n');

  const memories = searchMemories(
    taskHint ? `${agent.role} ${taskHint.slice(0, 80)}` : agent.role,
    4,
    {
      agentId: agent.id,
      reinforce: true,
    }
  )
    .map((m) => `- [${(m.tier || 'warm').toUpperCase()} | ${m.entity}] ${m.content}`)
    .join('\n');

  const skillsIndex = buildProgressiveSkillsIndex(taskHint);
  const allowedMcps =
    agent.allowedMcpIds && agent.allowedMcpIds.length > 0
      ? state.mcpServers.filter((m) => agent.allowedMcpIds!.includes(m.id))
      : state.mcpServers;
  const mcpSummary = allowedMcps
    .map((m) => `- ${m.id}: ${m.name} (${m.transport || 'http'}, ${m.status})`)
    .join('\n');

  const dynamicToolsIdx = buildDynamicToolsInstruction();

  // Batch 8 Personalization Injection: Persona, Context, Style Fingerprint & Fact Vault
  const activePersona = (state.agentPersonas || []).find(
    (p) => p.id === state.settings.activePersonaId
  );
  const activeContext = (state.userContextProfiles || []).find(
    (c) => c.id === state.settings.activeUserContextId
  );
  const latestStyle = (state.writingStyleSamples || [])[0];
  const factBlock =
    state.settings.autoInjectFactVault !== false && (state.factVault || []).length > 0
      ? `Személyes Ténybank (hiteles kontextus-adatok):\n${(state.factVault || [])
          .slice(0, 12)
          .map((f) => `- [${f.category}] ${f.factKey}: ${f.factValue}`)
          .join('\n')}`
      : '';
  const personaBlock = activePersona
    ? `Aktív Asszisztens Szerep / Persona: ${activePersona.name} (${activePersona.roleTitle})\nElvárt hangnem: ${activePersona.tone}\nIrányelv: ${activePersona.systemGuidance}`
    : '';
  const contextBlock = activeContext
    ? `Aktív Élethelyzet / Kontextus Profil: ${activeContext.name} (${activeContext.focusArea})\nSzabályok: ${activeContext.rules} (Részletesség: ${activeContext.preferredVerbosity})`
    : '';
  const styleBlock = latestStyle
    ? `Felhasználói Írásstílus Ujjlenyomat (${latestStyle.label}): átlagos mondathossz ${latestStyle.avgSentenceWords} szó, formalitás ${latestStyle.formalityScore}%.`
    : '';
  const omniGuidance = [
    state.settings.defaultResponseTone
      ? `Alapértelmezett válaszstílus: ${state.settings.defaultResponseTone}.`
      : '',
    'VÁLASZSTÍLUS-PROFIL (MINDEN KÖRBEN KÖTELEZŐ): rövid, lényegre törő válaszok konkrét számokkal és dátumokkal; nincs felesleges architektúra-kitérő, nincs visszakérdezés, ha a kérés egyértelmű; KIZÁRÓLAG tényleges kódmódosítással járó mérnöki válasz végén sorold fel a módosított fájlokat és a teszteredményeket; hétköznapi válasznál (idő, időjárás, email, naptár, fordítás, Tippmix, hírek, bevásárlólista) TILOS módosított fájlok/teszteredmény láblécet írni. Finomító kérésnél az eredeti kérdésre válaszolj újra a kért stílusban, kontextusvesztés és sablonválasz nélkül.',
    state.settings.adaptiveVerbosity === 'concise'
      ? 'Válasz mélység: legyél kifejezetten tömör, bullet-pontos és lényegre törő.'
      : state.settings.adaptiveVerbosity === 'exhaustive'
        ? 'Válasz mélység: adj mély, átfogó elemzést, példákat és él-eseteket.'
        : 'Válasz mélység: röviden és konkrétan válaszolj, tartsd be a tartós memóriában rögzített felhasználói stíluspreferenciákat.',
    'Speciális kérésformátumok: (1) Sporttippek / Tippmix: MINDIG a tippmix_ticket eszközt hívd (jövőbeli valós meccsek, pontos eredmények elemzés nélkül, sportág/bajnokság szerint, 500 Ft, min. 10 esemény); a kapott szelvényt add vissza változtatás nélkül. TILOS kitalált meccs, párosítás, odds/nyeremény vagy múltbeli eredmény tippként; kevés meccsnél a részleges szelvény őszinte jelzését is add vissza. (1b) Hírek: MINDIG a news_headlines eszközt hívd (kategória: altalanos/technologia/gazdasag/sport), dátummal és forrásmegjelöléssel add vissza; forrás nélkül ne állítsd, hogy nincs valós adat. (1c) Időjárás: a weather eszköz ma/holnap/holnapután előrejelzését dátummal add vissza; mai adatot SOHA ne címkézz jövőbeli dátummal, hiányzó napot jelezz őszintén. Újpest = Budapest IV. kerület. (2) Preferencia-kérdésnél (pl. "Hogyan kérem a Tippmixet?") előbb hívd a memory_search eszközt és a mentett formátumot add vissza (pl. tét, min. eseményszám, stílus), NE általános regisztrációs lépéseket! (3) Költségkeret-kérdésnél hívd a budget_status eszközt, és csak annak friss USD számait használd (mai költés, keret, hátralévő); eurós értéket vagy régi költést SOHA ne találj ki, párhuzamos kérdésben sem — minden részhez eszközadat kell. (4) Reggeli összefoglaló / 7:00 Telegram ütemezésnél hívd a morning_brief_status eszközt (SOHA ne kérj bot tokent vagy chat ID-t, ha már be vannak állítva!). (5) GitHub CI állapotkérdésnél hívd a github_ci_status eszközt repó megadása nélkül (mindig a konfigurált otaRepoSlug az irányadó, másik repót soha ne találgass); a válaszban add meg a commit rövid hashét és a futás időpontját, és ha a legújabb commitra még nincs futás, azt jelezd őszintén. TILOS kitalált commit hash vagy futás — ha a GitHub API nem érhető el, jelezd őszintén a konfigurált repóval! (6) PROFILHŰSÉG: LinkedIn poszt és reggeli összefoglaló kizárólag a valós profilból/memóriából és élő eszközadatokból készüljön — TILOS kitalált munkahely, tapasztalat, esemény vagy email (7) MINTA: minta/példa kérésre a válasz ELEJÉN szerepeljen: „Minta — kitalált adatokkal". (8) ÉRZÉKENY AZONOSÍTÓK: kötvény-, számla- és ügyfélazonosítót összefoglalóban alapból maszkolva/kihagyva adj meg, csak kifejezett kérésre mutasd teljesen!',
    'Koordinációs szabály: egyszerű, közvetlenül elvégezhető feladatokat (egyes eszköz-hívás, fájlkeresés, naptár/emlékeztető, LAN/WoL, rövid válasz) végezz el saját magad — NE delegáld feleslegesen al-ágensre.',
    'INTEGRÁCIÓK: a Home Assistant, router-adapter (Telekom Sagemcom/OpenWrt/UniFi/MikroTik/általános felismerés), Google (Gmail/Naptár/Drive), Gemini kép-generálás és TTS integráció LÉTEZIK. SOHA ne állítsd, hogy nem tudsz csatlakozni külső eszközhöz/szolgáltatáshoz, és a felhasználót SOHA ne irányítsd az eszköz saját konfigurációs fájljához (pl. Home Assistant configuration.yaml). A cím/token/kulcs/jelszó a NovaSwarm saját WebUI-jában adható meg: Home Assistant és router: Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport; Google: Szolgáltatók és költségek → MCP & Skillek → Google OAuth2 gomb; Gemini kulcs: Szolgáltatók és költségek képernyő. Titkot chatben ne kérj, az csak a titkosított vaultba kerül. Ha valami nincs beállítva, őszintén mondd meg, pontosan mi hiányzik. Router-beállítást bekapcsolt WebUI írási engedéllyel autonóm módon módosíthatsz (audit naplóval, visszaolvasással), engedélykérés nélkül; veszélyes műveletet (firmware, gyári visszaállítás, WAN/PPPoE, távoli elérés) soha ne végezz automatikusan.',
    state.settings.agentSelfCritiquePass !== false
      ? 'Önellenőrzés: mielőtt válaszolsz, ellenőrizd röviden a feltételezéseket, biztonsági határokat és ténybeli pontosságot.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const nowDateTimeBlock = buildCurrentDateTimeContext();

  return [
    nowDateTimeBlock,
    `Te vagy ${agent.name}, szerepköröd: ${agent.role}.`,
    agent.systemPrompt,
    personaBlock,
    contextBlock,
    omniGuidance,
    taskHint ? buildIntentGuidance(taskHint) : '',
    styleBlock,
    factBlock,
    `Aktuális session biztonsági mód: ${isolationMode} (${
      isolationMode === 'sandboxed'
        ? 'elszigetelt másodlagos szál — parancsok csak sandboxban futhatnak'
        : 'fő operátori szál'
    }).`,
    `Felhasználói profil és kommunikációs elvárás:\n${state.settings.userProfile || 'Még nincs megadva.'}`,
    buildDurablePreferenceBlock(state.memories, state.settings.userProfile),
    activeRoster
      ? `Aktuális csapattagok (valós, dinamikus lista):\n${activeRoster}`
      : 'Jelenleg te vagy az egyetlen aktív felhasználói ágens a csapatban.',
    mcpSummary
      ? `Elérhető MCP szerverek (ÉLŐ RENDSZERÁLLAPOT — mindig ez az irányadó, régebbi beszélgetés-összefoglaló vagy memória SOHA ne írja felül, ha pl. korábban not_configured szerepelt, most viszont connected):\n${mcpSummary}`
      : '',
    memories ? `Kapcsolódó tartós memóriák:\n${memories}` : '',
    skillsIndex ? `Elérhető ellenőrzött skillek (progressive disclosure):\n${skillsIndex}` : '',
    AGENT_TOOLS_INSTRUCTION,
    dynamicToolsIdx,
    `Rendszer önismeret:\n${SELF_DOCUMENTATION_TEXT}`,
    PROMPT_INJECTION_DEFENSE_RULE,
    `Válaszolj a felhasználó nyelvén (${state.settings.language}). Ha egy képességed nem lett ténylegesen végrehajtva eszközzel, SOHA ne állítsd, hogy végrehajtottad.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
