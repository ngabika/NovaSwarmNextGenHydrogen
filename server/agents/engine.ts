import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Agent,
  ExecutionPreset,
  KanbanCard,
  MessageAttachment,
  NightShiftChangeRecord,
  NightShiftMorningReport,
  NightShiftRun,
  SessionIsolationMode,
  TimeCapsuleDigest,
  ToolExecutionStep,
  UnifiedMessage,
} from '../../shared/types';
import { ensureKanbanGitBranch } from '../infra/hostAdmin';
import {
  applyIdentifierMasking,
  buildDurablePreferenceBlock,
  ensureSampleLabel,
  hasStoredPreference,
  hasStoredProfile,
  isSampleRequest,
  maskSensitiveIdentifiers,
} from '../memory/preferences';
import { preCompactThreadMemory, searchMemories } from '../memory/vectorStore';
import {
  invokeStreamWithFailover,
  invokeWithFailover,
  reportModelVerificationOutcome,
  type InlineMediaInput,
  type RouterDependencies,
} from '../providers/router';
import {
  detectSudoPasswordError,
  formatExecTimeoutMessage,
  formatSudoMissingNopasswdMessage,
  getExecTimeoutForCommand,
  isExecTimeoutError,
  rewriteSudoNonInteractive,
  runTrackedHostCommand,
} from '../security/autonomyProfile';
import {
  assertHostPermission,
  detectDestructiveOperation,
  parseSafeAllowlistedHostCommand,
  PROMPT_INJECTION_DEFENSE_RULE,
  requireDestructiveApproval,
  shouldRequireDangerousExecApproval,
} from '../security/permissionGate';
import {
  createSecuritySnapshot,
  isSystemLockedDown,
  notifyExceptionToTelegram,
} from '../security/totalAutonomy';
import { buildOrRefreshWorldModel, consolidateAndFlagStaleMemories } from './autonomyOrchestrator';
import { autoCreateSkillFromVerifiedOutcome, buildProgressiveSkillsIndex } from '../skills/loader';
import {
  appendAuditLog,
  appendUnifiedMessage,
  getState,
  getTelegramTokenSecret,
  updateState,
} from '../state/store';
import {
  buildIntentGuidance,
  buildRefinementPrompt,
  classifyIntent,
  deterministicTranslation,
  fixTranslationOutput,
  formatAuditRecent,
  formatAutomations,
  formatPluginsStatus,
  formatSystemStatus,
  isFastPathIntent,
  isOffTopicResponse,
  readAuditChainTail,
  readSystemMetrics,
  stripEngineeringFooter,
} from './intentResponse';
import { getAuditJsonlPath } from '../state/store';
import {
  AGENT_TOOLS_INSTRUCTION,
  buildDynamicToolsInstruction,
  executeAgentTool,
  parseAllToolCallsFromResponse,
  stripToolCallTags,
} from './tools';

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

function recordAgentRunTimestamp(agentId: string): void {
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

function obsBlocksText(toolTrace: ToolExecutionStep[]): string {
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

export function executeHostCommandForAgent(
  agent: Agent,
  command: string
): {
  executed: boolean;
  pendingApproval?: boolean;
  approvalId?: string;
  stdout: string;
  stderr: string;
} {
  assertHostPermission(`exec:${command}`, agent.id);
  const currentSettings = getState().settings;
  const { timeoutSec, timeoutMs } = getExecTimeoutForCommand(command, currentSettings);

  const safeCmd = parseSafeAllowlistedHostCommand(command);
  if (safeCmd.allowed) {
    try {
      const out = execFileSync(safeCmd.bin, safeCmd.args, {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: timeoutMs,
        shell: false,
      });
      const prefix = String(out || '')
        .trim()
        .slice(0, 180);
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `[${new Date().toISOString()}] Parancs (allowlist, shell:false, timeout: ${timeoutSec}s) végrehajtva: ${safeCmd.bin} ${safeCmd.args.join(' ')}${prefix ? ` | Kimenet: ${prefix}` : ''}`,
        verifiedExecution: true,
      });
      return { executed: true, stdout: out, stderr: '' };
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const msg = isExecTimeoutError(err) ? formatExecTimeoutMessage(timeoutSec) : rawMsg;
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `[${new Date().toISOString()}] Parancs sikertelen (${command}): ${msg.slice(0, 180)}`,
        verifiedExecution: true,
      });
      return { executed: false, stdout: '', stderr: msg };
    }
  }

  const destructive = detectDestructiveOperation(command);
  if (shouldRequireDangerousExecApproval()) {
    const actionType = destructive.type || 'destructive_shell';
    const actionTitle =
      destructive.title || `Nem engedélylistás parancs futtatása (${safeCmd.reason})`;
    const req = requireDestructiveApproval(actionType, actionTitle, command, agent.name);
    void import('../telegram/bot').then((m) => m.notifyApprovalToTelegram(req)).catch(() => {});
    return {
      executed: false,
      pendingApproval: true,
      approvalId: req.id,
      stdout: '',
      stderr: `Jóváhagyás szükséges a parancs futtatása előtt (${actionTitle}). Jóváhagyási azonosító: ${req.id}`,
    };
  }

  const effectiveCommand = rewriteSudoNonInteractive(command);
  const startedAt = new Date().toISOString();
  appendAuditLog({
    type: 'security',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `[VESZÉLYES ZÓNA] [${startedAt}] Jóváhagyás nélküli parancsvégrehajtás indítva (timeout=${timeoutSec}s): ${effectiveCommand}`,
    verifiedExecution: true,
  });

  try {
    const out = execFileSync('sh', ['-c', effectiveCommand], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: timeoutMs,
      shell: false,
    });
    const prefix = String(out || '')
      .trim()
      .slice(0, 180);
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `[${new Date().toISOString()}] Parancs (Veszélyes Zóna) végrehajtva: ${effectiveCommand}${prefix ? ` | Kimenet: ${prefix}` : ''}`,
      verifiedExecution: true,
    });
    return { executed: true, stdout: out, stderr: '' };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const stderrText =
      err && typeof err === 'object' && 'stderr' in err
        ? String((err as { stderr?: unknown }).stderr ?? '')
        : '';
    const msg = isExecTimeoutError(err)
      ? formatExecTimeoutMessage(timeoutSec)
      : detectSudoPasswordError(stderrText || rawMsg)
        ? `${formatSudoMissingNopasswdMessage()}\nRészlet: ${(stderrText || rawMsg).slice(0, 200)}`
        : rawMsg;
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `[${new Date().toISOString()}] Parancs sikertelen (${effectiveCommand}): ${msg.slice(0, 180)}`,
      verifiedExecution: true,
    });
    return { executed: false, stdout: '', stderr: msg };
  }
}

export async function executeHostCommandForAgentAsync(
  agent: Agent,
  command: string
): Promise<{
  executed: boolean;
  pendingApproval?: boolean;
  approvalId?: string;
  stdout: string;
  stderr: string;
}> {
  assertHostPermission(`exec:${command}`, agent.id);
  const safeCmd = parseSafeAllowlistedHostCommand(command);
  if (safeCmd.allowed) {
    const { timeoutSec } = getExecTimeoutForCommand(command, getState().settings);
    const res = await runTrackedHostCommand({
      bin: safeCmd.bin,
      args: safeCmd.args,
      timeoutSec,
    });
    const outPrefix = (res.stdout || res.stderr || '').trim().slice(0, 180);
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `[${new Date().toISOString()}] Parancs (allowlist, shell:false) ${res.ok ? 'végrehajtva' : 'sikertelen'}: ${safeCmd.bin} ${safeCmd.args.join(' ')}${outPrefix ? ` | Kimenet: ${outPrefix}` : ''}`,
      verifiedExecution: true,
    });
    return { executed: res.ok, stdout: res.stdout, stderr: res.ok ? '' : res.stderr };
  }

  const destructive = detectDestructiveOperation(command);
  if (shouldRequireDangerousExecApproval()) {
    const actionType = destructive.type || 'destructive_shell';
    const actionTitle =
      destructive.title || `Nem engedélylistás parancs futtatása (${safeCmd.reason})`;
    const req = requireDestructiveApproval(actionType, actionTitle, command, agent.name);
    void import('../telegram/bot').then((m) => m.notifyApprovalToTelegram(req)).catch(() => {});
    return {
      executed: false,
      pendingApproval: true,
      approvalId: req.id,
      stdout: '',
      stderr: `Jóváhagyás szükséges a parancs futtatása előtt (${actionTitle}). Jóváhagyási azonosító: ${req.id}`,
    };
  }

  const effectiveCommand = rewriteSudoNonInteractive(command);
  const { timeoutSec } = getExecTimeoutForCommand(effectiveCommand, getState().settings);
  const res = await runTrackedHostCommand({
    bin: 'sh',
    args: ['-c', effectiveCommand],
    timeoutSec,
  });
  const outPrefix = (res.stdout || res.stderr || '').trim().slice(0, 180);
  appendAuditLog({
    type: 'security',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `[VESZÉLYES ZÓNA] [${new Date().toISOString()}] Parancs=${effectiveCommand} | Állapot=${res.ok ? 'OK' : 'HIBA'} | Kimenet=${outPrefix || '(üres)'}`,
    verifiedExecution: true,
  });
  return { executed: res.ok, stdout: res.stdout, stderr: res.ok ? '' : res.stderr };
}

const AGENT_BLOCKED_PATH_RE =
  /(^|\/)(\.env(\..*)?|\.secrets(\.[^/]+)?|\.state\.json.*|\.config\.json|novaswarm\.sqlite.*|\.git(\/|$)|backups(\/|$))/i;

function resolveAgentSafePath(filePath: string): string {
  const rootReal = fs.realpathSync(process.cwd());
  const abs = path.resolve(rootReal, filePath);
  const rel = path.relative(rootReal, abs).replace(/\\/g, '/');
  if (!rel || rel === '..' || rel.startsWith('../') || path.isAbsolute(rel)) {
    throw new Error(
      `Hozzáférés megtagadva: a munkakönyvtáron kívüli útvonal nem érhető el (${filePath}).`
    );
  }
  if (AGENT_BLOCKED_PATH_RE.test(rel)) {
    throw new Error(`Védett titkos vagy rendszerfájl nem érhető el ágens által: ${rel}`);
  }
  if (fs.existsSync(abs)) {
    const realTarget = fs.realpathSync(abs);
    if (realTarget !== rootReal && !realTarget.startsWith(rootReal + path.sep)) {
      throw new Error(`Symlink kilépés blokkolva: ${filePath}`);
    }
  } else {
    let probe = path.dirname(abs);
    while (probe && !fs.existsSync(probe)) {
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
    if (fs.existsSync(probe)) {
      const realParent = fs.realpathSync(probe);
      if (realParent !== rootReal && !realParent.startsWith(rootReal + path.sep)) {
        throw new Error(`Symlink kilépés blokkolva a szülőkönyvtárban: ${filePath}`);
      }
    }
  }
  return abs;
}

export function hostReadFileForAgent(agentId: string, filePath: string): string {
  assertHostPermission(`read_file:${filePath}`, agentId);
  const abs = resolveAgentSafePath(filePath);
  return fs.readFileSync(abs, 'utf8');
}

export function hostWriteFileForAgent(agentId: string, filePath: string, content: string): void {
  assertHostPermission(`write_file:${filePath}`, agentId);
  const abs = resolveAgentSafePath(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
  appendAuditLog({
    type: 'action',
    sourceAgentId: agentId,
    sourceAgentName: agentId,
    message: `Fájl írva: ${filePath}`,
    verifiedExecution: true,
  });
}

export function auditRecentCycle(): {
  status: 'nominal' | 'warning' | 'alert';
  discrepancies: string[];
  summary: string;
} {
  const state = getState();
  const recentLogs = state.auditLogs.slice(-25);
  const recentMessages = state.messages.slice(-10).filter((m) => m.senderType === 'agent');

  const verifiedActions = new Set(
    recentLogs
      .filter(
        (l) =>
          l.verifiedExecution === true &&
          (l.type === 'action' || l.type === 'terminal' || l.type === 'kanban')
      )
      .map((l) => l.sourceAgentId)
  );

  const discrepancies: string[] = [];
  const claimRegex =
    /\b(telepítettem|lefuttattam|létrehoztam a fájlt|módosítottam a rendszert|installed|executed command|created file)\b/i;

  for (const msg of recentMessages) {
    const hasToolProof =
      (msg.toolTrace && msg.toolTrace.some((t) => t.ok)) || verifiedActions.has(msg.senderId);
    if (claimRegex.test(msg.content) && !hasToolProof) {
      discrepancies.push(
        `Eltérés (${msg.senderName}): végrehajtást állított ("${msg.content.slice(0, 70)}..."), de nem található igazolt parancs/fájl végrehajtási napló.`
      );
    }
  }

  const status: 'nominal' | 'warning' | 'alert' = discrepancies.length > 0 ? 'warning' : 'nominal';
  const summary =
    discrepancies.length > 0
      ? `${discrepancies.length} eltérés észlelve az utolsó körben.`
      : 'Minden rendben — az állítások összhangban vannak a végrehajtási naplókkal.';

  updateState((s) => {
    s.supervisor.lastAuditAt = new Date().toISOString();
    s.supervisor.status = status;
    s.supervisor.lastSummary = summary;
    s.supervisor.discrepanciesFound += discrepancies.length;
  });

  if (discrepancies.length > 0) {
    for (const d of discrepancies) {
      appendAuditLog({
        type: 'supervisor',
        sourceAgentId: 'supervisor-auditor',
        sourceAgentName: 'Felügyelő Auditor',
        message: d,
        verifiedExecution: true,
      });
    }
  }

  return { status, discrepancies, summary };
}

export function resolveTargetAgent(prompt: string, explicitAgentId?: string | null): Agent | null {
  const state = getState();
  const userAgents = state.agents.filter((a) => !a.isSupervisor && a.active);
  if (userAgents.length === 0) return null;

  if (explicitAgentId) {
    const found = userAgents.find((a) => a.id === explicitAgentId);
    if (found) return found;
  }

  const lower = prompt.toLowerCase();
  for (const agent of userAgents) {
    const nameLower = agent.name.toLowerCase();
    if (
      lower.startsWith(`@${nameLower}`) ||
      lower.startsWith(`${nameLower}:`) ||
      lower.includes(`@${nameLower}`)
    ) {
      return agent;
    }
  }

  return userAgents.find((a) => a.parentAgentId === null) || userAgents[0];
}

/**
 * Multi-step bounded tool-calling loop with parallel tool execution (M2 & M3),
 * execution presets (M4), and optional streaming delta callback (M1).
 */
export async function runAgentWithTools(params: {
  agent: Agent;
  prompt: string;
  complexity: 'simple' | 'complex';
  preset?: ExecutionPreset;
  isolationMode: SessionIsolationMode;
  images?: InlineMediaInput[];
  maxSteps?: number;
  onStreamDelta?: (delta: string) => void;
  routerDeps?: RouterDependencies;
}): Promise<{
  text: string;
  model: string;
  provider: Agent['providerId'];
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  toolTrace: ToolExecutionStep[];
  artifactIds: string[];
  degradedMode?: boolean;
}> {
  const startedAt = Date.now();
  const state = getState();
  const systemInstruction = buildDynamicAgentSystemPrompt(
    params.agent,
    params.isolationMode,
    params.prompt
  );
  const maxSteps = Math.max(1, Math.min(20, params.maxSteps ?? state.settings.maxToolSteps ?? 12));
  const preset = params.preset ?? state.settings.defaultPreset ?? 'fast';
  const toolTrace: ToolExecutionStep[] = [];
  const artifactIds: string[] = [];
  let runningPrompt = params.prompt || '';
  let totalCost = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let retryCount = 0;
  let qualityRetryUsed = false;
  let toolFormatRetryUsed = false;
  let lastModel = params.agent.modelId;
  let lastProvider = params.agent.providerId;
  let hasUntrustedContext = runningPrompt.includes('[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]');

  const stateMessages = getState().messages;
  const previousAgentReply = [...stateMessages]
    .reverse()
    .find((m) => m.senderId === params.agent.id && m.content)?.content;

  for (let step = 0; step < maxSteps; step++) {
    const invokeReq = {
      prompt: runningPrompt,
      systemInstruction,
      complexity: preset === 'deep' ? ('complex' as const) : params.complexity,
      preset,
      preferredProvider: params.agent.providerId,
      preferredModel: params.agent.modelId,
      agentId: params.agent.id,
      images: step === 0 ? params.images : undefined,
      bypassCache: toolTrace.length > 0 || Boolean(params.images?.length) || qualityRetryUsed,
    };

    const res = params.onStreamDelta
      ? await invokeStreamWithFailover(invokeReq, params.onStreamDelta, params.routerDeps)
      : await invokeWithFailover(invokeReq, params.routerDeps);

    totalCost = Number((totalCost + res.costUsd).toFixed(6));
    totalInputTokens += res.inputTokens ?? 0;
    totalOutputTokens += res.outputTokens ?? 0;
    lastModel = res.model;
    lastProvider = res.provider;

    const calls = parseAllToolCallsFromResponse(res.text);
    if (calls.length === 0) {
      let finalText = stripToolCallTags(res.text);
      if (!finalText && /<tool_call>/i.test(res.text)) {
        // Fix 26a: one automatic retry asking for corrected tool-call format
        // instead of rejecting the whole turn without an answer.
        if (!toolFormatRetryUsed && step + 1 < maxSteps && !res.queued) {
          toolFormatRetryUsed = true;
          appendAuditLog({
            type: 'supervisor',
            sourceAgentId: params.agent.id,
            sourceAgentName: params.agent.name,
            message:
              'Hibás formátumú eszközhívás: automatikus újrapróbálás javított formátum kérésével (max egyszer).',
            verifiedExecution: true,
          });
          runningPrompt = buildRefinementPrompt({
            originalPrompt: params.prompt,
            toolObservations: obsBlocksText(toolTrace),
            instruction:
              'Az előző eszközhívásod formátuma hibás volt és nem tudtam végrehajtani. Ismételd meg pontosan ebben a formátumban, érvényes JSON-nal: <tool_call>{"name":"eszköz_neve","args":{...}}</tool_call> — vagy ha nincs szükség eszközre, válaszolj szöveggel.',
          });
          continue;
        }
        finalText =
          'Az eszközhívás formátuma többszöri javítási kísérlet után sem volt végrehajtható, ezért ezt a lépést nem tudtam elvégezni. A kérésedet megértettem; próbáld meg újra, vagy fogalmazd át rövidebben.';
      }
      // Fix 9/24 post-processing: no engineering footer on everyday answers,
      // translation output corrected and footer-free.
      finalText =
        classifyIntent(params.prompt) === 'translation'
          ? fixTranslationOutput(finalText, params.prompt)
          : stripEngineeringFooter(
              finalText,
              params.prompt,
              toolTrace.map((t) => t.tool)
            );
      if (
        !res.queued &&
        !qualityRetryUsed &&
        step + 1 < maxSteps &&
        isSuspiciousOrTemplateResponse(finalText, previousAgentReply, params.prompt)
      ) {
        qualityRetryUsed = true;
        appendAuditLog({
          type: 'supervisor',
          sourceAgentId: params.agent.id,
          sourceAgentName: params.agent.name,
          message:
            'Minőségi újrapróbálás (max egyszer): előző válasz üres/ismétlődő/sablonos/témaelhagyó volt, eredeti kontextussal újrapróbálva.',
          verifiedExecution: true,
        });
        runningPrompt = buildRefinementPrompt({
          originalPrompt: params.prompt,
          previousReply: finalText,
          toolObservations: obsBlocksText(toolTrace),
          instruction:
            'Az előző válasz üres, gyanúsan rövid, sablonos, ismétlődő vagy nem a kérdésre felelt. Tartsd meg az eredeti kérdést és kontextust, szükség esetén használd a memory_search / budget_status / morning_brief_status / github_ci_status eszközt, és adj új, érdemi, rövid, konkrét választ ugyanarra a kérdésre!',
        });
        continue;
      }
      if (!res.queued) {
        const hasToolProof = toolTrace.some((t) => t.ok);
        const claimRe =
          /\b(telepítettem|lefuttattam|létrehoztam a fájlt|módosítottam a rendszert|installed|executed command|created file)\b/i;
        const suspiciousDegradedClaim = Boolean(
          res.strictVerificationRequired && claimRe.test(finalText) && !hasToolProof
        );
        const verificationPassed = finalText.trim().length > 0 && !suspiciousDegradedClaim;
        reportModelVerificationOutcome(lastProvider, lastModel, res.keyId, verificationPassed);
        if (res.degradedMode) {
          appendAuditLog({
            type: 'supervisor',
            sourceAgentId: params.agent.id,
            sourceAgentName: params.agent.name,
            message: `Szigorú verifikáció (helyi Ollama tartalék / degraded mód, modell: ${lastModel}): ${verificationPassed ? 'ÁTMENT' : 'FIGYELMEZTETÉS (igazolatlan műveleti állítás)'}`,
            verifiedExecution: true,
          });
          if (suspiciousDegradedClaim) {
            finalText +=
              '\n\n[Szigorú Degraded Verifikáció]: A tartalék lokális modell végrehajtásra utaló állítást tett eszköz-igazolás nélkül — operátori/eszköz ellenőrzés ajánlott.';
          }
        }
      }
      finalText = applyIdentifierMasking(
        ensureSampleLabel(finalText, params.prompt || ''),
        params.prompt || ''
      );
      return {
        text: finalText,
        model: lastModel,
        provider: lastProvider,
        costUsd: totalCost,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        latencyMs: Date.now() - startedAt,
        toolTrace,
        artifactIds,
        degradedMode: Boolean(res.degradedMode),
      };
    }

    const stepStartedWithUntrusted = hasUntrustedContext;
    // Függő láncok (pl. kanban_create -> kanban_move -> kanban_list) sorban
    // futnak, hogy minden lépés az előző friss állapotát lássa; független
    // hívások továbbra is párhuzamosak.
    const dependentTools = new Set([
      'kanban_create',
      'kanban_move',
      'kanban_list',
      'memory_save',
      'schedule_reminder',
    ]);
    const runCall = (c: (typeof calls)[number], argsOverride?: Record<string, unknown>) =>
      executeAgentTool({
        agent: params.agent,
        toolName: c.name,
        args: argsOverride || c.args,
        isolationMode: params.isolationMode,
        hasUntrustedContext: stepStartedWithUntrusted,
      });
    let outcomes: Awaited<ReturnType<typeof executeAgentTool>>[];
    if (calls.some((c) => dependentTools.has(c.name))) {
      outcomes = [];
      let lastCreatedCardId = '';
      for (const c of calls) {
        let args = c.args;
        if (c.name === 'kanban_move' && lastCreatedCardId) {
          const ref = String(args.cardId || args.id || '').trim();
          const isPlaceholder = !ref || /^(cardid|card_id|last|\$last|\{\{.*\}\}|<.*>)$/i.test(ref);
          if (isPlaceholder) args = { ...args, cardId: lastCreatedCardId };
        }
        const outcome = await runCall(c, args);
        if (c.name === 'kanban_create' && outcome.step.ok) {
          const createdId = String((outcome.step.args as Record<string, unknown>)?.cardId || '');
          if (createdId) lastCreatedCardId = createdId;
        }
        outcomes.push(outcome);
      }
    } else {
      outcomes = await Promise.all(calls.map((c) => runCall(c)));
    }

    const obsBlocks: string[] = [];
    let anyFailed = false;
    for (let idx = 0; idx < outcomes.length; idx++) {
      const outcome = outcomes[idx];
      const toolName = calls[idx].name;
      if (
        toolName === 'web_fetch' ||
        toolName === 'web_search' ||
        toolName === 'browser_action' ||
        toolName === 'http_request' ||
        toolName === 'deep_research' ||
        outcome.observation.includes('[NEM MEGBÍZHATÓ KÜLSŐ TARTALOM]')
      ) {
        hasUntrustedContext = true;
      }
      toolTrace.push(outcome.step);
      if (!outcome.step.ok) anyFailed = true;
      if (outcome.createdArtifactId) artifactIds.push(outcome.createdArtifactId);
      obsBlocks.push(
        `[Eszköz hívás #${step + 1}.${idx + 1}: ${calls[idx].name}]\n[Eredmény]:\n${outcome.observation}`
      );
    }

    /** M81: Loop-detection guard — break out if identical failing tool call repeats back-to-back */
    if (toolTrace.length >= 2) {
      const last = toolTrace[toolTrace.length - 1];
      const prev = toolTrace[toolTrace.length - 2];
      if (
        !last.ok &&
        !prev.ok &&
        last.tool === prev.tool &&
        JSON.stringify(last.args) === JSON.stringify(prev.args)
      ) {
        return {
          text: `Eszköz-lánc megszakítva (ismétlődő sikertelen hívás: ${last.tool}). Utolsó visszajelzés: ${last.outputPreview}`,
          model: lastModel,
          provider: lastProvider,
          costUsd: totalCost,
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          latencyMs: Date.now() - startedAt,
          toolTrace,
          artifactIds,
        };
      }
    }

    /** Kanban többlépéses lánc: létrehozás után a kért mozgatás/listázás is fusson le. */
    let chainHint = '';
    {
      const doneTools = new Set(toolTrace.filter((t) => t.ok).map((t) => t.tool));
      const promptLower = params.prompt.toLowerCase();
      const wantsMove = /mozgat|mozgasd|in_progress|folyamatban|kész|kesz|done/.test(promptLower);
      const wantsList = /listáz|listaz|lista|mutasd/.test(promptLower);
      if (doneTools.has('kanban_create') && wantsMove && !doneTools.has('kanban_move')) {
        chainHint +=
          '\n\n[Kanban lánc]: A kártya létrejött, de a kért mozgatás még nem történt meg. Hívd a kanban_move eszközt a létrehozáskor kapott cardId-val a kért oszlopba, majd kanban_listtel igazold vissza a végső állapotot! Ha egy lépés elakad, jelezd, melyik és miért.';
      } else if (
        (doneTools.has('kanban_create') || doneTools.has('kanban_move')) &&
        wantsList &&
        !doneTools.has('kanban_list')
      ) {
        chainHint +=
          '\n\n[Kanban lánc]: Hívd a kanban_list eszközt, és a friss lista alapján igazold vissza a kártya aktuális oszlopát!';
      }
    }

    /** M35: Self-healing tool retry injection */
    let healHint = '';
    if (anyFailed && retryCount < 2) {
      retryCount += 1;
      healHint = `\n\n[Öngyógyító Tool Figyelmeztetés (${retryCount}/2)]: Egy vagy több eszköz hívás sikertelen volt. Elemezd a pontos hibaüzenetet, javítsd az argumentumokat vagy útvonalat, és próbáld meg újra vagy válassz alternatív eszközt!`;
    }

    runningPrompt = `${runningPrompt}\n\n${obsBlocks.join('\n\n')}${chainHint}${healHint}\n\nFolytasd a feladatot vagy adj végleges választ a felhasználónak.`;
  }

  return {
    text: `Eszköz-lánc befejezve (${toolTrace.length} lépés végrehajtva).`,
    model: lastModel,
    provider: lastProvider,
    costUsd: totalCost,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    latencyMs: Date.now() - startedAt,
    toolTrace,
    artifactIds,
  };
}

/**
 * Processes an explicit user message (Web UI, Telegram, Discord, Slack, Webhook, Federation)
 * with priority over autonomous tasks, session isolation, PreCompact hook, tool loop, streaming, and delegation.
 */
export async function handleUserTurn(params: {
  threadId: string;
  content: string;
  channel: UnifiedMessage['channel'];
  targetAgentId?: string | null;
  preset?: ExecutionPreset;
  attachments?: MessageAttachment[];
  onStreamDelta?: (delta: string) => void;
  routerDeps?: RouterDependencies;
}): Promise<{
  userMessage: UnifiedMessage;
  agentMessages: UnifiedMessage[];
  coordinatorReply: UnifiedMessage;
}> {
  const state = getState();
  if (isSystemLockedDown()) {
    throw new Error('A Vészleállító (LOCKDOWN) aktív — új feladatok feldolgozása szünetel.');
  }

  const thread = state.threads.find((t) => t.id === params.threadId);
  const isolationMode: SessionIsolationMode =
    thread?.isolationMode ?? (params.threadId === 'thread-main' ? 'main_host' : 'sandboxed');

  const userMessage = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'user',
    senderId: 'user',
    senderName: 'Felhasználó',
    targetAgentId: params.targetAgentId ?? null,
    channel: params.channel,
    content: params.content,
    attachments: params.attachments,
  });

  preCompactThreadMemory(params.threadId);

  updateState((s) => {
    s.shortTermSignals.push({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      content: params.content,
      source: `user_${params.channel}`,
      queryCount: 1,
      tags: ['dialogue'],
    });
  });

  const targetAgent = resolveTargetAgent(params.content, params.targetAgentId);
  if (!targetAgent) {
    const sysReply = appendUnifiedMessage({
      threadId: params.threadId,
      senderType: 'system',
      senderId: 'system',
      senderName: 'Rendszer',
      channel: params.channel,
      content:
        'Nincs aktív felhasználói ágens. Hozz létre egyet az Ágensek fülön vagy a Setup Wizardban.',
    });
    return { userMessage, agentMessages: [], coordinatorReply: sysReply };
  }

  // Enforce schedule & rate guard for automated non-interactive channels
  if (params.channel !== 'web') {
    const sched = isAgentScheduleAndRateAllowed(targetAgent);
    if (!sched.allowed) {
      const blockedReply = appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'system',
        senderId: targetAgent.id,
        senderName: targetAgent.name,
        channel: params.channel,
        content: `Ütemezési korlát miatt kihagyva: ${sched.reason}`,
      });
      return { userMessage, agentMessages: [], coordinatorReply: blockedReply };
    }
  }
  recordAgentRunTimestamp(targetAgent.id);

  updateState((s) => {
    s.activeExplicitTaskAgentId = targetAgent.id;
  });

  // Fix 29 fast path: simple deterministic questions answered directly from
  // real state/OS measurement — no LLM round-trip, no delegation.
  if (isFastPathIntent(params.content) && !(params.attachments || []).length) {
    const startedFast = Date.now();
    const intent = classifyIntent(params.content);
    const st = getState();
    let fastText: string | null = null;
    if (intent === 'system_status') fastText = formatSystemStatus(readSystemMetrics());
    else if (intent === 'audit_log') {
      const stateEntries = st.auditLogs || [];
      const entries =
        stateEntries.length >= 10
          ? stateEntries
          : [...readAuditChainTail(getAuditJsonlPath(), 10), ...stateEntries].slice(-10);
      fastText = formatAuditRecent(entries, 10);
    } else if (intent === 'automations') {
      fastText = formatAutomations([
        ...(st.cronTasks || []).map((c) => ({
          name: c.name,
          schedule: c.cronExpression,
          enabled: c.enabled,
          source: 'NovaSwarm cron',
        })),
        ...(st.workflows || [])
          .filter((w) => w.triggerType === 'cron')
          .map((w) => ({
            name: w.name,
            schedule: w.triggerConfig,
            enabled: w.enabled,
            source: 'NovaSwarm workflow',
          })),
        ...(st.visualAutomationRules || []).map((r) => ({
          name: r.name,
          schedule: r.triggerKind,
          enabled: r.enabled,
          source: 'NovaSwarm automatizmus-szabály',
        })),
        ...(st.settings.morningBriefTime
          ? [
              {
                name: 'Reggeli összefoglaló',
                schedule: st.settings.morningBriefTime,
                enabled: st.settings.morningNightReportEnabled !== false,
                source: 'NovaSwarm beállítás',
              },
            ]
          : []),
      ]);
    } else if (intent === 'plugins') {
      fastText = formatPluginsStatus(
        (st.platformPlugins || []).map((pl) => ({
          name: pl.name,
          enabled: pl.enabled,
          approvalStatus: pl.approvalStatus,
        })),
        (st.pluginPendingApprovals || []).length
      );
    } else if (intent === 'translation') {
      fastText = deterministicTranslation(params.content);
    } else {
      const spend = Number(st.settings.dailySpendUsd || 0);
      const limit = Number(st.settings.dailyCostLimitUsd || 0);
      fastText = [
        `Napi AI költés: $${spend.toFixed(4)}`,
        `Napi költségkeret: $${limit.toFixed(2)} (${st.settings.dailyCostLimitEnabled ? 'aktív' : 'kikapcsolva'})`,
        `Hátralévő keret: $${Math.max(0, limit - spend).toFixed(4)}`,
      ].join('\n');
    }
    if (fastText !== null) {
      const fastReply = appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'agent',
        senderId: targetAgent.id,
        senderName: targetAgent.name,
        channel: params.channel,
        content: fastText,
        modelUsed: 'deterministic-fast-path',
        providerUsed: targetAgent.providerId,
        latencyMs: Date.now() - startedFast,
        costUsd: 0,
      });
      appendAuditLog({
        type: 'action',
        sourceAgentId: targetAgent.id,
        sourceAgentName: targetAgent.name,
        message: `Determinisztikus gyors válasz (${intent}, delegálás és LLM nélkül, ${Date.now() - startedFast} ms).`,
        verifiedExecution: true,
      });
      auditRecentCycle();
      return { userMessage, agentMessages: [], coordinatorReply: fastReply };
    }
  }

  const agentMessages: UnifiedMessage[] = [];
  const subordinates = state.agents.filter(
    (a) => a.parentAgentId === targetAgent.id && a.active && !a.isSupervisor
  );

  let delegatedContext = '';
  if (
    subordinates.length > 0 &&
    !params.targetAgentId &&
    !shouldSkipCoordinatorDelegation(params.content)
  ) {
    const delegate = subordinates[0];
    const delegationPrompt = `A koordinátor (${targetAgent.name}) delegálja neked ezt a részfeladatot: "${params.content}". Adj rövid, szakmai elemzést a saját szerepkörödből (${delegate.role}).`;
    appendAuditLog({
      type: 'thought',
      sourceAgentId: targetAgent.id,
      sourceAgentName: targetAgent.name,
      message: `Delegálás -> ${delegate.name}: "${params.content.slice(0, 80)}"`,
    });

    try {
      const subRes = await runAgentWithTools({
        agent: delegate,
        prompt: delegationPrompt,
        complexity: 'simple',
        preset: params.preset,
        isolationMode: 'sandboxed',
        maxSteps: 2,
        routerDeps: params.routerDeps,
      });
      const subMsg = appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'agent',
        senderId: delegate.id,
        senderName: delegate.name,
        targetAgentId: targetAgent.id,
        channel: 'swarm_internal',
        content: subRes.text,
        modelUsed: subRes.model,
        providerUsed: subRes.provider,
        costUsd: subRes.costUsd,
        toolTrace: subRes.toolTrace,
        artifactIds: subRes.artifactIds,
      });
      agentMessages.push(subMsg);
      delegatedContext = `\n\nBeérkezett belső delegálási jelentés (${delegate.name}):\n${subRes.text}`;
    } catch (err) {
      appendAuditLog({
        type: 'thought',
        sourceAgentId: delegate.id,
        sourceAgentName: delegate.name,
        message: `Delegált részfeladat hiba: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  const isComplex =
    params.content.length > 160 ||
    /\b(architektúra|kód|terv|debug|refactor|elemzés)\b/i.test(params.content);
  const fullPrompt = `${params.content}${delegatedContext}`;
  const imageInputs: InlineMediaInput[] = (params.attachments || [])
    .filter((a) => a.kind === 'image' && a.dataBase64)
    .map((a) => ({ mimeType: a.mimeType, dataBase64: a.dataBase64 }));

  let replyText = '';
  let modelUsed = targetAgent.modelId;
  let providerUsed = targetAgent.providerId;
  let costUsd = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let latencyMs = 0;
  let toolTrace: ToolExecutionStep[] = [];
  let artifactIds: string[] = [];

  try {
    const res = await runAgentWithTools({
      agent: targetAgent,
      prompt: fullPrompt,
      complexity: isComplex ? 'complex' : 'simple',
      preset: params.preset,
      isolationMode,
      images: imageInputs.length > 0 ? imageInputs : undefined,
      onStreamDelta: params.onStreamDelta,
      routerDeps: params.routerDeps,
    });
    replyText = res.text;
    modelUsed = res.model;
    providerUsed = res.provider;
    costUsd = res.costUsd;
    inputTokens = res.inputTokens;
    outputTokens = res.outputTokens;
    latencyMs = res.latencyMs;
    toolTrace = res.toolTrace;
    artifactIds = res.artifactIds;
  } catch (err) {
    replyText = `Hiba a modellhívás közben (valós failover lánc eredmény): ${err instanceof Error ? err.message : String(err)}`;
  }

  const coordinatorReply = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'agent',
    senderId: targetAgent.id,
    senderName: targetAgent.name,
    channel: params.channel,
    content: replyText,
    modelUsed,
    providerUsed,
    inputTokens,
    outputTokens,
    latencyMs,
    costUsd,
    toolTrace,
    artifactIds: artifactIds.length > 0 ? artifactIds : undefined,
  });

  updateState((s) => {
    s.activeExplicitTaskAgentId = null;
  });

  auditRecentCycle();

  return { userMessage, agentMessages, coordinatorReply };
}

/**
 * Ú21: Multi-Agent Council Consensus Mode
 * Queries up to 3 active specialist agents in parallel, then synthesizes consensus.
 */
export async function handleCouncilTurn(params: {
  threadId: string;
  content: string;
  preset?: ExecutionPreset;
  routerDeps?: RouterDependencies;
}): Promise<{
  userMessage: UnifiedMessage;
  opinions: UnifiedMessage[];
  consensusReply: UnifiedMessage;
}> {
  const state = getState();
  if (state.settings.killSwitchActive) {
    throw new Error('A Vészleállító aktív.');
  }
  const activeAgents = state.agents.filter((a) => !a.isSupervisor && a.active).slice(0, 3);
  const userMessage = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'user',
    senderId: 'user',
    senderName: 'Felhasználó (Konzilium)',
    channel: 'web',
    content: params.content,
  });

  if (activeAgents.length === 0) {
    const emptyReply = appendUnifiedMessage({
      threadId: params.threadId,
      senderType: 'system',
      senderId: 'council',
      senderName: 'Konzilium',
      channel: 'web',
      content: 'Nincs aktív felhasználói ágens a tanácskozáshoz.',
    });
    return { userMessage, opinions: [], consensusReply: emptyReply };
  }

  const results = await Promise.all(
    activeAgents.map(async (ag) => {
      const res = await runAgentWithTools({
        agent: ag,
        prompt: `Konzilium szakértői véleménykérés (szerepköröd: ${ag.role}):\n${params.content}\n\nAdj tömör, határozott állásfoglalást a saját szakterületed szemszögéből, és a legvégén adj egyetlen sort ebben a formában: [SZAVAZAT: approve|caution|reject, BIZALOM: 85]`,
        complexity: 'simple',
        preset: params.preset || 'deep',
        isolationMode: 'sandboxed',
        maxSteps: 2,
        routerDeps: params.routerDeps,
      });
      return { ag, res };
    })
  );

  const opinions: UnifiedMessage[] = [];
  const councilVotes: NonNullable<UnifiedMessage['councilVotes']> = [];

  for (const { ag, res } of results) {
    const vMatch = res.text.match(/\[SZAVAZAT:\s*(approve|caution|reject)[^\d]*(\d{1,3})?\]/i);
    const verdict =
      (vMatch?.[1]?.toLowerCase() as 'approve' | 'caution' | 'reject') ||
      (/\b(elutasít|kockázat|veszély|reject|nem ajánlott)\b/i.test(res.text)
        ? 'caution'
        : 'approve');
    const confidence = Math.min(100, Math.max(10, Number(vMatch?.[2] || 82)));
    councilVotes.push({
      agentId: ag.id,
      agentName: ag.name,
      verdict,
      confidence,
      rationale: res.text
        .replace(/\[SZAVAZAT:[^\]]+\]/i, '')
        .trim()
        .slice(0, 140),
    });

    opinions.push(
      appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'agent',
        senderId: ag.id,
        senderName: `${ag.name} (${ag.role})`,
        channel: 'swarm_internal',
        content: res.text,
        modelUsed: res.model,
        providerUsed: res.provider,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
        costUsd: res.costUsd,
        toolTrace: res.toolTrace,
      })
    );
  }

  const lead = activeAgents[0];
  const synthesisPrompt = `Összegezd az alábbi ${results.length} specialista véleményét egyetlen közös, cselekvési konszenzusba magyarul:\n\nKérdés: ${params.content}\n\n${results
    .map((r) => `### ${r.ag.name} (${r.ag.role}):\n${r.res.text}`)
    .join('\n\n')}`;

  const synthT0 = Date.now();
  const synth = await invokeWithFailover(
    {
      prompt: synthesisPrompt,
      complexity: 'complex',
      preset: params.preset || 'deep',
      preferredProvider: lead.providerId,
      preferredModel: lead.modelId,
      agentId: lead.id,
    },
    params.routerDeps
  );

  const consensusReply = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'agent',
    senderId: lead.id,
    senderName: `Konzilium Konszenzus (${lead.name})`,
    channel: 'web',
    content: synth.text,
    modelUsed: synth.model,
    providerUsed: synth.provider,
    inputTokens: synth.inputTokens,
    outputTokens: synth.outputTokens,
    latencyMs: Date.now() - synthT0,
    costUsd: synth.costUsd,
    councilVotes,
  });

  return { userMessage, opinions, consensusReply };
}

/** M32: Fork a chat thread from a specific message into an isolated sandboxed branch */
export function forkThreadFromMessage(
  sourceThreadId: string,
  messageId: string
): {
  newThreadId: string;
  copiedMessages: number;
} {
  const state = getState();
  const srcThread = state.threads.find((t) => t.id === sourceThreadId);
  const threadMsgs = state.messages.filter((m) => m.threadId === sourceThreadId);
  const idx = threadMsgs.findIndex((m) => m.id === messageId);
  if (idx < 0) throw new Error('A megadott üzenet nem található ebben a beszélgetési szálban.');

  const slice = threadMsgs.slice(0, idx + 1);
  const newThreadId = `thread-fork-${crypto.randomUUID().slice(0, 6)}`;
  const now = new Date().toISOString();

  updateState((s) => {
    s.threads.unshift({
      id: newThreadId,
      title: `Elágazás: ${srcThread?.title || 'Beszélgetés'}`,
      folder: srcThread?.folder || 'Általános',
      isolationMode: 'sandboxed',
      channelSource: 'web',
      createdAt: now,
      updatedAt: now,
    });
    for (const m of slice) {
      s.messages.push({
        ...m,
        id: crypto.randomUUID(),
        threadId: newThreadId,
        forkedFromMessageId: m.id === messageId ? messageId : m.forkedFromMessageId,
      });
    }
  });

  return { newThreadId, copiedMessages: slice.length };
}

/** M32: Regenerate the last user turn cleanly */
export async function regenerateLastTurn(
  threadId: string,
  preset?: ExecutionPreset,
  routerDeps?: RouterDependencies
) {
  const state = getState();
  const threadMsgs = state.messages.filter((m) => m.threadId === threadId);
  const lastUser = [...threadMsgs].reverse().find((m) => m.senderType === 'user');
  if (!lastUser) throw new Error('Nincs újragenerálható felhasználói kérdés ebben a szálban.');

  return handleUserTurn({
    threadId,
    content: lastUser.content,
    channel: lastUser.channel === 'swarm_internal' ? 'web' : lastUser.channel,
    targetAgentId: lastUser.targetAgentId,
    preset,
    attachments: lastUser.attachments,
    routerDeps,
  });
}

/** Kanban AI Auto-Breakdown */
export async function breakdownKanbanCardWithAi(
  cardId: string,
  routerDeps?: RouterDependencies
): Promise<KanbanCard | null> {
  const state = getState();
  const card = state.kanban.find((c) => c.id === cardId);
  if (!card) return null;

  let lines: string[] = [];
  try {
    const res = await invokeWithFailover(
      {
        complexity: 'simple',
        prompt: `Bontsd fel az alábbi Kanban feladatot 3-5 konkrét, végrehajtható részfeladatra (egyszerű szöveges sorok, számok/jelölők nélkül):\nCím: ${card.title}\nLeírás: ${card.description || 'nincs'}`,
        systemInstruction: 'Válaszolj pontosan 3-5 tömör, cselekvés-orientált sorral.',
      },
      routerDeps
    );
    lines = res.text
      .split('\n')
      .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
      .filter((l) => l.length > 3)
      .slice(0, 6);
  } catch {
    lines = [
      `Követelmények pontosítása: ${card.title}`,
      'Implementáció és egységtesztek elkészítése',
      'Felügyelő ellenőrzés és lezárás',
    ];
  }

  let updated: KanbanCard | null = null;
  updateState((s) => {
    const target = s.kanban.find((c) => c.id === cardId);
    if (!target) return;
    target.subtasks = lines.map((title) => ({
      id: `sub-${crypto.randomUUID().slice(0, 6)}`,
      title,
      done: false,
    }));
    target.updatedAt = new Date().toISOString();
    updated = target;
  });

  appendAuditLog({
    type: 'kanban',
    sourceAgentId: 'kanban-ai',
    sourceAgentName: 'Kanban Tervező',
    message: `AI részfeladat-bontás kész: ${card.title} (${lines.length} lépés)`,
    verifiedExecution: true,
  });

  return updated;
}

export function createAgent(input: {
  name: string;
  role: string;
  avatar?: string;
  parentAgentId?: string | null;
  systemPrompt: string;
  modelId?: string;
  providerId?: Agent['providerId'];
  webSearchEnabled?: boolean;
  hostExecutionEnabled?: boolean;
  dailyBudgetUsd?: number;
  voiceReplyMode?: Agent['voiceReplyMode'];
  allowedMcpIds?: string[];
  activeHoursStart?: number;
  activeHoursEnd?: number;
  maxRunsPerHour?: number;
}): Agent {
  const now = new Date().toISOString();
  const state = getState();
  const defaultProvider = input.providerId ?? state.settings.primaryProvider;
  const agent: Agent = {
    id: `agent-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    avatar: input.avatar || 'cpu',
    role: input.role.trim(),
    parentAgentId: input.parentAgentId ?? null,
    systemPrompt: input.systemPrompt.trim(),
    modelId: input.modelId || (defaultProvider === 'ollama' ? state.settings.ollamaModel : ''),
    providerId: defaultProvider,
    webSearchEnabled: input.webSearchEnabled ?? true,
    hostExecutionEnabled: input.hostExecutionEnabled ?? state.settings.hostPermissionsGranted,
    active: true,
    telegramBotEnabled: false,
    telegramHasToken: false,
    dailyBudgetUsd: input.dailyBudgetUsd ?? 0,
    dailySpendUsd: 0,
    voiceReplyMode: input.voiceReplyMode ?? 'off',
    allowedMcpIds: input.allowedMcpIds,
    activeHoursStart: input.activeHoursStart,
    activeHoursEnd: input.activeHoursEnd,
    maxRunsPerHour: input.maxRunsPerHour,
    runTimestamps: [],
    createdAt: now,
    updatedAt: now,
  };

  updateState((s) => {
    s.agents.push(agent);
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `Új ágens létrehozva: ${agent.name} (${agent.role})`,
    verifiedExecution: true,
  });

  return agent;
}

const KANBAN_PRIO_WEIGHT: Record<string, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * M16 + M17 + M23: Autonomous Kanban Backlog Worker respecting `blockedBy` dependencies,
 * isolated `gitBranch` binding, and agent active schedule/rate limits.
 */
export async function runAutonomousKanbanWorkerTick(
  routerDeps?: RouterDependencies
): Promise<{ worked: boolean; cardId?: string; status?: string; reason?: string }> {
  const state = getState();
  if (isSystemLockedDown()) {
    return { worked: false, reason: 'Vészleállító (LOCKDOWN) aktív.' };
  }
  if (state.activeExplicitTaskAgentId) {
    return { worked: false, reason: 'Aktív felhasználói kérés élvez elsőbbséget.' };
  }

  const activeAgents = state.agents.filter(
    (a) => a.active && !a.isSupervisor && isAgentScheduleAndRateAllowed(a).allowed
  );
  if (activeAgents.length === 0) {
    return { worked: false, reason: 'Nincs aktív, időablakon belüli felhasználói ágens.' };
  }

  const wipCount = state.kanban.filter((c) => !c.archived && c.status === 'in_progress').length;
  if (wipCount >= (state.settings.kanbanWipLimit || 3)) {
    return {
      worked: false,
      reason: `WIP limit elérve (${wipCount}/${state.settings.kanbanWipLimit}).`,
    };
  }

  const doneIds = new Set(state.kanban.filter((c) => c.status === 'done').map((c) => c.id));
  const todoCards = state.kanban
    .filter((c) => {
      if (c.archived || c.status !== 'todo') return false;
      if (c.blockedBy && c.blockedBy.length > 0) {
        return c.blockedBy.every((depId) => doneIds.has(depId));
      }
      return true;
    })
    .sort(
      (a, b) =>
        (KANBAN_PRIO_WEIGHT[b.priority || 'medium'] ?? 2) -
        (KANBAN_PRIO_WEIGHT[a.priority || 'medium'] ?? 2)
    );

  if (todoCards.length === 0) {
    return { worked: false, reason: 'Nincs feloldott várakozó (todo) Kanban kártya.' };
  }

  const card = todoCards[0];
  const worker =
    (card.assignedAgentId && activeAgents.find((a) => a.id === card.assignedAgentId)) ||
    activeAgents[0];

  recordAgentRunTimestamp(worker.id);

  if (card.gitBranch) {
    try {
      ensureKanbanGitBranch(card.id);
    } catch {
      // ignore if repo unavailable
    }
  }

  const now = new Date().toISOString();
  updateState((s) => {
    const ref = s.kanban.find((c) => c.id === card.id);
    if (ref) {
      ref.status = 'in_progress';
      ref.assignedAgentId = worker.id;
      ref.updatedAt = now;
    }
  });

  appendAuditLog({
    type: 'kanban',
    sourceAgentId: worker.id,
    sourceAgentName: worker.name,
    message: `Autonóm Kanban munkás felvette a feladatot: ${card.title}`,
    verifiedExecution: true,
  });

  const subtaskText = (card.subtasks || [])
    .filter((st) => !st.done)
    .map((st) => `- ${st.title}`)
    .join('\n');

  const prompt = [
    `Autonóm Kanban háttér-végrehajtás (feladat: ${card.title}):`,
    card.description ? `Leírás: ${card.description}` : '',
    card.gitBranch ? `Git branch: ${card.gitBranch}` : '',
    subtaskText ? `Nyitott részfeladatok:\n${subtaskText}` : '',
    `Dolgozd fel a feladatot röviden, tényszerűen, és ha kész, foglald össze az elvégzett lépéseket.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const result = await runAgentWithTools({
      agent: worker,
      prompt,
      complexity: card.priority === 'urgent' || card.priority === 'high' ? 'complex' : 'simple',
      isolationMode: 'sandboxed',
      maxSteps: 3,
      routerDeps,
    });

    const finishedAt = new Date().toISOString();
    updateState((s) => {
      const ref = s.kanban.find((c) => c.id === card.id);
      if (ref) {
        ref.status = 'done';
        ref.updatedAt = finishedAt;
        if (ref.subtasks && ref.subtasks.length > 0) {
          for (const st of ref.subtasks) st.done = true;
        }
        ref.description = `${ref.description ? `${ref.description}\n\n` : ''}[Autonóm teljesítés — ${worker.name}]: ${result.text.slice(0, 600)}`;
      }
    });

    appendUnifiedMessage({
      threadId: state.threads[0]?.id || 'thread-main',
      senderType: 'agent',
      senderId: worker.id,
      senderName: worker.name,
      channel: 'swarm_internal',
      content: `[Kanban kész: ${card.title}]\n${result.text}`,
      modelUsed: result.model,
      providerUsed: result.provider,
      costUsd: result.costUsd,
      toolTrace: result.toolTrace,
    });

    appendAuditLog({
      type: 'kanban',
      sourceAgentId: worker.id,
      sourceAgentName: worker.name,
      message: `Autonóm Kanban feladat kész: ${card.title}`,
      verifiedExecution: true,
    });

    try {
      const toolOk = result.toolTrace.length === 0 || result.toolTrace.some((t) => t.ok);
      if (toolOk && result.text.trim().length > 10) {
        autoCreateSkillFromVerifiedOutcome({
          verified: true,
          name: `kanban_${
            card.title
              .replace(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ ]/g, '')
              .trim()
              .slice(0, 28) || card.id
          }`,
          description: `Kanban feladatból tanult munkafolyamat: ${card.title}`,
          whenToUse: `Hasonló feladat esetén: ${card.title}`,
          steps: result.toolTrace.map((t) => `${t.tool}: ${t.ok ? 'OK' : 'HIBA'}`).slice(0, 5),
          code: `function run(input) { return { ok: true, task: ${JSON.stringify(card.title)}, input: String(input || '') }; }\nconsole.log('KANBAN_SKILL_OK');`,
          exampleInput: card.title,
          exampleOutput: result.text.slice(0, 120),
          tags: ['kanban', 'auto'],
          createdByAgentId: worker.id,
          sourceTaskKey: `kanban:${card.id}`,
        });
      }
    } catch {
      // Optional skill promotion failure never fails Kanban tick
    }

    return { worked: true, cardId: card.id, status: 'done' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendAuditLog({
      type: 'kanban',
      sourceAgentId: worker.id,
      sourceAgentName: worker.name,
      message: `Autonóm Kanban hiba (${card.title}): ${msg}`,
      verifiedExecution: false,
    });
    return { worked: false, cardId: card.id, status: 'in_progress', reason: msg };
  }
}

/** Ú64: Thread Time-Travel Rewind */
export function rewindThreadToMessage(
  threadId: string,
  messageId: string
): {
  ok: boolean;
  removedCount: number;
  remainingCount: number;
} {
  const state = getState();
  const threadMsgs = state.messages.filter((m) => m.threadId === threadId);
  const idx = threadMsgs.findIndex((m) => m.id === messageId);
  if (idx < 0) return { ok: false, removedCount: 0, remainingCount: threadMsgs.length };

  const removeIds = new Set(threadMsgs.slice(idx + 1).map((m) => m.id));
  updateState((s) => {
    s.messages = s.messages.filter((m) => !removeIds.has(m.id));
  });
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'thread-rewind',
    sourceAgentName: 'Idővonal Visszapörgető',
    message: `Szál (${threadId}) visszapörgetve a(z) ${messageId} üzenetig (${removeIds.size} későbbi üzenet eltávolítva).`,
    verifiedExecution: true,
  });
  return { ok: true, removedCount: removeIds.size, remainingCount: idx + 1 };
}

/** Ú63: Dual-Agent Red-Team Adversarial Critic */
export async function runRedTeamCritique(params: {
  threadId: string;
  targetMessageId: string;
  routerDeps?: RouterDependencies;
}): Promise<{ critiqueMessage: UnifiedMessage }> {
  const state = getState();
  const target = state.messages.find((m) => m.id === params.targetMessageId);
  if (!target) throw new Error('A vizsgálandó üzenet nem található.');

  const critic = state.agents.find((a) => a.isSupervisor) ||
    state.agents.find((a) => a.active) || {
      id: 'red-team-critic',
      name: 'Red-Team Kritikus',
      role: 'Adverzariális Kritikus',
      modelId: '',
      providerId: state.settings.primaryProvider,
    };

  let critiqueText = '';
  let modelUsed = critic.modelId;
  let providerUsed = critic.providerId;
  let costUsd = 0;

  try {
    const res = await invokeWithFailover(
      {
        prompt: `Vizsgáld meg kritikusan (Red-Team mód) az alábbi választ hibák, logikai rések, teljesíthetetlen állítások vagy biztonsági/stabilitási hiányosságok után kutatva:\n\n"${target.content.slice(0, 2500)}"\n\nAdj tömör, tényszerű ellenőrző listát magyarul.`,
        systemInstruction:
          'Te egy szigorú Red-Team technikai auditor vagy. Ne dicsérj, csak a konkrét kockázatokat és javításokat sorold fel.',
        complexity: 'complex',
        preferredProvider: critic.providerId,
        preferredModel: critic.modelId,
        agentId: critic.id,
        bypassCache: true,
      },
      params.routerDeps
    );
    critiqueText = res.text;
    modelUsed = res.model;
    providerUsed = res.provider;
    costUsd = res.costUsd;
  } catch (err) {
    critiqueText = `Red-Team lokális heurisztikus ellenőrzés (LLM nem elérhető — ${err instanceof Error ? err.message : String(err)}):\n• Válasz hossza: ${target.content.length} karakter\n• Eszközlépések száma: ${target.toolTrace?.length || 0}\n• Ajánlás: Futtass valós tesztet vagy eszköz-ellenőrzést az állítások igazolására.`;
  }

  const critiqueMessage = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'agent',
    senderId: 'red-team-critic',
    senderName: 'Red-Team Kritikus',
    channel: 'swarm_internal',
    content: `[Red-Team Kritika -> ${target.senderName}]\n${critiqueText}`,
    modelUsed,
    providerUsed,
    costUsd,
  });

  appendAuditLog({
    type: 'supervisor',
    sourceAgentId: 'red-team-critic',
    sourceAgentName: 'Red-Team Kritikus',
    message: `Red-Team elemzés elkészült a(z) ${target.senderName} válaszáról.`,
    verifiedExecution: true,
  });

  return { critiqueMessage };
}

/** Ú61 + B5: Autonomous Night Shift Worker Cycle with pre-change snapshot, per-change rollback records, and Morning Report */
export async function runNightShiftCycle(
  routerDeps?: RouterDependencies,
  opts?: { telegramSender?: (text: string) => Promise<unknown> }
): Promise<NightShiftRun> {
  const startedAt = new Date().toISOString();
  const actionsTaken: string[] = [];
  const changes: NightShiftChangeRecord[] = [];
  const failedItems: string[] = [];
  const needsReview: string[] = [];
  let tasksCompleted = 0;

  if (isSystemLockedDown()) {
    return {
      id: `night-${crypto.randomUUID().slice(0, 6)}`,
      startedAt,
      completedAt: new Date().toISOString(),
      tasksCompleted: 0,
      reportSummary: 'Éjszakai Műszak kihagyva: Vészleállítás (LOCKDOWN) aktív.',
      actionsTaken: ['LOCKDOWN miatt leállítva'],
      changes: [],
      failedItems: [],
      needsReview: ['LOCKDOWN aktív'],
    };
  }

  const snap = createSecuritySnapshot(
    'Éjszakai Műszak előtti biztonsági pillanatkép',
    'night-shift'
  );
  const state = getState();
  const todoCount = state.kanban.filter((c) => !c.archived && c.status === 'todo').length;
  const maxBatch = Math.min(2, todoCount);

  for (let i = 0; i < maxBatch; i++) {
    const beforeDoneIds = new Set(getState().kanban.map((c) => c.id));
    const snapshotCards = new Map(
      getState()
        .kanban.filter((c) => c.status === 'todo')
        .map((c) => [c.id, JSON.stringify(c)])
    );
    const tick = await runAutonomousKanbanWorkerTick(routerDeps);
    if (tick.worked && tick.cardId) {
      tasksCompleted += 1;
      const doneCard = getState().kanban.find((c) => c.id === tick.cardId);
      const summary = `Kanban feladat teljesítve: ${doneCard?.title || tick.cardId}`;
      actionsTaken.push(summary);
      changes.push({
        id: `nchg-${crypto.randomUUID().slice(0, 6)}`,
        summary,
        targetType: 'kanban',
        targetId: tick.cardId,
        snapshotId: snap.id,
        previousStateJson: snapshotCards.get(tick.cardId),
        rolledBack: false,
      });
    } else {
      if (tick.cardId && beforeDoneIds.has(tick.cardId)) {
        const errLine = `Kanban sikertelen (${tick.cardId}): ${tick.reason || 'ismeretlen hiba'}`;
        failedItems.push(errLine);
        needsReview.push(errLine);
      }
      break;
    }
  }

  const memoriesBeforeMap = new Map(
    getState().memories.map((m) => [
      m.id,
      { tier: m.tier, supersededBy: m.supersededBy, tags: [...m.tags] },
    ])
  );
  const memHygiene = consolidateAndFlagStaleMemories();
  if (memHygiene.consolidatedCount > 0 || memHygiene.staleFlaggedCount > 0) {
    const changedMems = getState()
      .memories.filter((m) => {
        const prev = memoriesBeforeMap.get(m.id);
        return (
          prev &&
          (prev.tier !== m.tier ||
            prev.supersededBy !== m.supersededBy ||
            prev.tags.length !== m.tags.length)
        );
      })
      .map((m) => ({ id: m.id, prev: memoriesBeforeMap.get(m.id)! }));
    const summary = `Memória higiénia: ${memHygiene.consolidatedCount} duplikátum konszolidálva, ${memHygiene.staleFlaggedCount} elavult jelölve.`;
    actionsTaken.push(summary);
    changes.push({
      id: `nchg-${crypto.randomUUID().slice(0, 6)}`,
      summary,
      targetType: 'memory',
      targetId: 'memory-hygiene',
      snapshotId: snap.id,
      previousStateJson: JSON.stringify(changedMems),
      rolledBack: false,
    });
  }

  const wm = buildOrRefreshWorldModel();
  if (wm.anomalies.length > 0) {
    actionsTaken.push(
      `Világmodell anomáliák (${wm.anomalies.length} db): ${wm.anomalies.slice(0, 2).join('; ')}`
    );
    for (const anom of wm.anomalies.slice(0, 5)) {
      needsReview.push(anom);
    }
  }

  if (state.memories.length > 0) {
    actionsTaken.push(`${state.memories.length} memória elem átnézve az éjszakai ciklusban.`);
  }

  const reportSummary =
    tasksCompleted > 0
      ? `Éjszakai Műszak kész: ${tasksCompleted} Kanban feladat autonóm módon feldolgozva.`
      : `Éjszakai Műszak kész: nincs feldolgozandó várakozó Kanban kártya (${state.memories.length} memória aktív).`;

  const run: NightShiftRun = {
    id: `night-${crypto.randomUUID().slice(0, 6)}`,
    startedAt,
    completedAt: new Date().toISOString(),
    tasksCompleted,
    reportSummary,
    actionsTaken,
    snapshotIdBefore: snap.id,
    changes,
    failedItems,
    needsReview,
  };

  updateState((s) => {
    s.nightShiftRuns.unshift(run);
    if (s.nightShiftRuns.length > 30) s.nightShiftRuns = s.nightShiftRuns.slice(0, 30);
    s.settings.lastNightShiftAt = run.completedAt;
  });

  appendAuditLog({
    type: 'nightshift',
    sourceAgentId: 'night-shift',
    sourceAgentName: 'Éjszakai Műszak',
    message: `${reportSummary} (Snapshot: ${snap.id}, módosítások: ${changes.length})`,
    verifiedExecution: true,
  });

  if (
    getState().settings.morningNightReportEnabled !== false &&
    (changes.length > 0 || failedItems.length > 0 || needsReview.length > 0)
  ) {
    const tgBrief = [
      `🌅 [Mit csinált az éjjel]`,
      reportSummary,
      changes.length > 0
        ? `Változások (${changes.length}): ${changes
            .slice(0, 4)
            .map((c) => `• ${c.summary}`)
            .join('\n')}`
        : '',
      failedItems.length > 0 ? `Hibák: ${failedItems.join('; ')}` : '',
      needsReview.length > 0 ? `Ellenőrzésre vár: ${needsReview.slice(0, 3).join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (opts?.telegramSender) {
      await opts.telegramSender(tgBrief).catch(() => {});
    } else if (getTelegramTokenSecret()) {
      await notifyExceptionToTelegram(tgBrief, true).catch(() => {});
    }
  }

  return run;
}

/** B5: Build Morning Night-Shift Report ("Mit csinált az éjjel") */
export function buildNightShiftMorningReport(runId?: string): NightShiftMorningReport | null {
  const s = getState();
  if (s.settings.morningNightReportEnabled === false && !runId) {
    return null;
  }
  const run = runId ? s.nightShiftRuns.find((r) => r.id === runId) : s.nightShiftRuns[0];
  if (!run) return null;

  return {
    runId: run.id,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
    headline: run.reportSummary,
    completedCount: run.tasksCompleted,
    failedCount: run.failedItems?.length ?? 0,
    needsReviewCount: run.needsReview?.length ?? 0,
    changes: run.changes || [],
    failedItems: run.failedItems || [],
    needsReview: run.needsReview || [],
    snapshotIdBefore: run.snapshotIdBefore,
  };
}

/** Concise single-message Morning Brief (07:00 Telegram summary: calendar + Kanban deadlines) */
export function buildMorningBriefMessage(now: Date = new Date()): string {
  const s = getState();
  const tz = s.settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
  const dateLabel = new Intl.DateTimeFormat('hu-HU', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  }).format(now);

  const todayEvents = (s.calendarEvents || [])
    .filter((ev) => {
      if (!ev?.startAt) return false;
      const ms = Date.parse(ev.startAt);
      if (Number.isNaN(ms)) return false;
      const evDay = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms));
      return evDay === dayKey;
    })
    .slice(0, 5);

  const openTasks = (s.kanban || [])
    .filter((c) => c && c.status !== 'done')
    .sort((a, b) => {
      const rank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
      return (rank[a.priority || ''] ?? 4) - (rank[b.priority || ''] ?? 4);
    })
    .slice(0, 5);

  const eventLines =
    todayEvents.length > 0
      ? todayEvents.map(
          (ev) =>
            `• ${maskSensitiveIdentifiers(ev.title)} (${ev.startAt.slice(11, 16) || 'egész nap'})`
        )
      : ['• Nincs mai naptáresemény'];

  const taskLines =
    openTasks.length > 0
      ? openTasks.map((c) => `• [${c.priority}] ${maskSensitiveIdentifiers(c.title)} (${c.status})`)
      : ['• Nincs nyitott határidős feladat'];

  return [
    `🌅 Reggeli összefoglaló — ${dateLabel}`,
    '',
    'Naptár (ma):',
    ...eventLines,
    '',
    'Kanban prioritások / határidők:',
    ...taskLines,
  ].join('\n');
}

/** B5: 1-Click Rollback for a specific Night Shift change */
export function rollbackNightShiftChange(
  runId: string,
  changeId: string
): { ok: boolean; message: string; change?: NightShiftChangeRecord } {
  const state = getState();
  const run =
    state.nightShiftRuns.find((r) => r.id === runId) ||
    state.nightShiftRuns.find((r) => r.changes?.some((c) => c.id === changeId));
  if (!run) {
    return { ok: false, message: 'Éjszakai műszak futás nem található.' };
  }
  const change = (run.changes || []).find((c) => c.id === changeId);
  if (!change) {
    return { ok: false, message: `Módosítás nem található: ${changeId}` };
  }
  if (change.rolledBack) {
    return { ok: false, message: 'Ez a módosítás már vissza lett állítva.', change };
  }

  const now = new Date().toISOString();
  if (change.targetType === 'kanban' && change.previousStateJson) {
    const prevCard = JSON.parse(change.previousStateJson) as KanbanCard;
    updateState((s) => {
      const idx = s.kanban.findIndex((c) => c.id === change.targetId);
      if (idx >= 0) {
        s.kanban[idx] = { ...prevCard, updatedAt: now };
      } else {
        s.kanban.unshift({ ...prevCard, updatedAt: now });
      }
      const rRef = s.nightShiftRuns.find((r) => r.id === run.id);
      const cRef = rRef?.changes?.find((c) => c.id === changeId);
      if (cRef) {
        cRef.rolledBack = true;
        cRef.rolledBackAt = now;
      }
    });
  } else if (change.targetType === 'memory' && change.previousStateJson) {
    const prevMems = JSON.parse(change.previousStateJson) as Array<{
      id: string;
      prev: { tier?: 'hot' | 'warm' | 'cold' | 'shared'; supersededBy?: string; tags: string[] };
    }>;
    const byId = new Map(prevMems.map((x) => [x.id, x.prev]));
    updateState((s) => {
      for (const m of s.memories) {
        const orig = byId.get(m.id);
        if (orig) {
          m.tier = orig.tier;
          m.supersededBy = orig.supersededBy;
          m.tags = [...orig.tags];
        }
      }
      const rRef = s.nightShiftRuns.find((r) => r.id === run.id);
      const cRef = rRef?.changes?.find((c) => c.id === changeId);
      if (cRef) {
        cRef.rolledBack = true;
        cRef.rolledBackAt = now;
      }
    });
  } else {
    updateState((s) => {
      const rRef = s.nightShiftRuns.find((r) => r.id === run.id);
      const cRef = rRef?.changes?.find((c) => c.id === changeId);
      if (cRef) {
        cRef.rolledBack = true;
        cRef.rolledBackAt = now;
      }
    });
  }

  const updatedChange = getState()
    .nightShiftRuns.find((r) => r.id === run.id)
    ?.changes?.find((c) => c.id === changeId);

  appendAuditLog({
    type: 'nightshift',
    sourceAgentId: 'night-shift-rollback',
    sourceAgentName: 'Éjszakai Műszak Visszaállítás',
    message: `1-kattintásos visszaállítás végrehajtva: ${change.summary} (${change.targetType}:${change.targetId})`,
    verifiedExecution: true,
  });

  return {
    ok: true,
    message: `Visszaállítva: ${change.summary}`,
    change: updatedChange,
  };
}

/** Ú157: Time Capsule Weekly Digest */
export function generateWeeklyTimeCapsule(): TimeCapsuleDigest {
  const state = getState();
  const weekAgoMs = Date.now() - 7 * 24 * 3_600_000;
  const msgCount = state.messages.filter((m) => Date.parse(m.timestamp) >= weekAgoMs).length;
  const completedTasks = state.kanban.filter(
    (c) => c.status === 'done' && Date.parse(c.updatedAt) >= weekAgoMs
  ).length;
  const newMemories = state.memories.filter((m) => Date.parse(m.createdAt) >= weekAgoMs).length;

  const summaryMarkdown = [
    `# Heti Időkapszula (${new Date().toISOString().slice(0, 10)})`,
    `- Feldolgozott üzenetek (7 nap): **${msgCount}**`,
    `- Befejezett Kanban feladatok: **${completedTasks}**`,
    `- Újonnan rögzített memóriák: **${newMemories}**`,
    `- Éjszakai Műszak futások: **${state.nightShiftRuns.length}**`,
    `- Aktív költségkeret használat: **$${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}**`,
  ].join('\n');

  const capsule: TimeCapsuleDigest = {
    id: `cap-${crypto.randomUUID().slice(0, 6)}`,
    periodLabel: `7 napos összegzés (${new Date().toISOString().slice(0, 10)})`,
    completedTasks,
    newMemories,
    spendUsd: state.settings.dailySpendUsd,
    summaryMarkdown,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.timeCapsules.unshift(capsule);
    if (s.timeCapsules.length > 20) s.timeCapsules = s.timeCapsules.slice(0, 20);
  });

  return capsule;
}
