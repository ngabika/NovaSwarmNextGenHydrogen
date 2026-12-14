import { safeFetch } from '../security/safeFetch';

const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'public', caller: 'tools' });

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Agent,
  KanbanCard,
  KanbanStatus,
  SessionIsolationMode,
  ToolExecutionStep,
} from '../../shared/types';
import {
  buildSvgChartArtifact,
  runSandboxedCodeInterpreter,
} from '../automation/workflowsAndProductivity';
import { checkSslCertificate, executeSshProfileCommand } from '../infra/hostAdmin';
import { exploreDatabase } from '../infra/superAdmin';
import {
  callHomeAssistantService,
  createCalendarEventGuarded,
  publishMqttMessage,
  queryHomeAssistantStates,
} from '../integrations/ecosystem';
import { callMcpTool, listMcpTools } from '../mcp/manager';
import { collectDurablePreferences } from '../memory/preferences';
import {
  fetchGithubCiStatus,
  formatBudgetStatus,
  isValidRepoSlug,
  normalizeRepoSlug,
  resolveConfiguredCiRepo,
} from './budgetCiStatus';
import {
  fetchNewsHeadlines,
  fetchUpcomingMatches,
  formatForecastDays,
  formatNewsHeadlines,
  formatTippmixTicket,
  normalizeNewsCategory,
} from '../integrations/liveDataSuite';
import { addPersistentMemory, searchMemories } from '../memory/vectorStore';
import {
  executeApiStudioRequest,
  executeDynamicTool,
  fetchOpenMeteoWeather,
  runDeepResearch,
} from '../power/universalSuite';
import { generateImageArtifactWithGemini } from '../providers/router';
import { searchOfflineKnowledgePack } from '../rag/documents';
import { runInSupervisorSandbox } from '../sandbox/supervisorSandbox';
import { evaluateRegexAndCron, runCveVulnerabilityScan } from '../power/devOpsStudio';
import { addCrmContact, convertCurrencyLive, generateQrSvg } from '../power/lifeAndFinanceStudio';
import { pingClusterNodes, sendWakeOnLanPacket } from '../infra/networkAndCluster';
import {
  getExecTimeoutForCommand,
  isForbiddenAgentControlPlaneUrl,
  rewriteSudoNonInteractive,
  runTrackedHostCommand,
} from '../security/autonomyProfile';
import { evaluateOutboundAgentUrl } from '../security/defensiveSuite';
import { notarizeDocumentHash, validateSafeOutboundUrl } from '../security/egressAndCrypto';
import {
  assertHostPermission,
  detectDestructiveOperation,
  KillSwitchActiveError,
  parseSafeAllowlistedHostCommand,
  requireDestructiveApproval,
  shouldRequireDangerousExecApproval,
} from '../security/permissionGate';
import {
  applyAgentSettingsAdmin,
  createSecuritySnapshot,
  evaluateUntrustedActionGuard,
  isSystemLockedDown,
  runSecurityWatchdog,
  tagUntrustedContent,
} from '../security/totalAutonomy';
import {
  discoverLanDevicesSafe,
  executeDeviceControl,
} from '../network/deviceDiscoveryAndAdapters';
import { assertNotForbiddenModificationZone } from '../selfmod/gitGuard';
import { createAndValidateSkill } from '../skills/loader';
import {
  appendAuditLog,
  getAuditJsonlPath,
  getState,
  getTelegramTokenSecret,
  updateState,
} from '../state/store';
import {
  formatAuditRecent,
  formatAutomations,
  formatHonestToolError,
  formatPluginsStatus,
  formatSystemStatus,
  readAuditChainTail,
  readSystemMetrics,
  repairToolCallJson,
} from './intentResponse';
import {
  cleanHtmlToMarkdown,
  performWebSearch,
  runHeadlessBrowserAction,
} from '../web/searchAndBrowser';
import {
  analyzeNumericSeries,
  auditSqlQuery,
  calculateFinancialModel,
  convertUnitsAndTimezones,
  evaluateDecisionMatrix,
  generateArchitectureBlueprint,
  lintInfraManifest,
  processMeetingNotes,
  queryFactVault,
  runRedTeamCritique,
  runScenarioSimulation,
  sanitizeSensitiveText,
  transformTextTone,
  upsertFactVault,
} from '../power/ecosystemBlueprintsEngine';

export const AGENT_TOOLS_INSTRUCTION = `Eszköz-használati protokoll (párhuzamos és többlépéses eszköz-lánc):
Ha egy művelethez valós rendszeradat, fájl, webes keresés, memória, Kanban kártya, kép, diagram, okosotthon vagy al-ágens szükséges, válaszolj egy vagy akár több <tool_call>{"name":"...","args":{...}}</tool_call> blokkal, és várd meg az eredményt!
Elérhető eszközök:
1. exec_shell: {"command": "..."} — parancs futtatása (main_host szálon host kapuval, sandboxed szálon elszigetelt sandboxban).
2. read_file: {"path": "relatív/útvonal"} — fájl olvasása.
3. write_file: {"path": "relatív/útvonal", "content": "..."} — teljes fájl írása (tiltott titkos zónák blokkolva).
4. patch_file: {"path": "relatív/útvonal", "search": "...", "replace": "..."} — célzott kódrészlet csere teljes újraírás nélkül.
5. web_fetch: {"url": "https://..."} — élő weboldal lekérdezése tiszta Markdown és fő linkek kivonatolásával.
6. web_search: {"query": "..."} — élő internetes keresés (DuckDuckGo / SearXNG / Brave).
7. browser_action: {"action": "navigate_dom|screenshot|extract_links", "url": "https://..."} — headless böngésző vezérlés.
8. memory_search: {"query": "..."} — hibrid RRF keresés a tartós memóriában.
9. memory_save: {"entity": "...", "content": "...", "tags": ["..."]} — új tartós memória mentése.
10. offline_knowledge: {"query": "..."} — internet nélküli keresés a helyi RAG dokumentumokban, Vaultban és Linux man oldalakban.
11. kanban_create: {"title": "...", "description": "...", "priority": "medium|high", "status": "opcionális: todo|in_progress|done"} — új Kanban feladat felvétele; ha a kérés mozgatást is tartalmaz, add meg a cél státuszt itt vagy hívd utána a kanban_move eszközt a kapott cardId-val, majd kanban_listtel igazold vissza!
12. kanban_move: {"cardId": "...", "status": "todo|in_progress|done"} — Kanban kártya mozgatása. Ha nem tudod a cardId-t, előbb hívd a kanban_list eszközt!
41. kanban_list: {"status": "opcionális: todo|in_progress|done"} — Kanban kártyák listázása használható cardId azonosítókkal.
13. spawn_subagent: {"name": "...", "role": "...", "systemPrompt": "..."} — új al-ágens létrehozása a csapatban.
14. create_skill: {"name": "...", "description": "...", "code": "..."} — új Node.js skill létrehozása (Felügyelő Sandbox teszteli).
15. mcp_list_tools: {"mcpId": "opcionális-mcp-id"} — engedélyezett MCP szerverek eszközeinek lekérdezése.
16. mcp_call: {"mcpId": "...", "toolName": "...", "args": {...}} — külső MCP eszköz meghívása. Google Workspace (mcp-google-workspace) elérhető eszközei: search_messages, get_message, list_calendar_events, create_calendar_event, search_drive_files. Gmail-kérdésnél (pl. "nézd meg az olvasatlan leveleimet" vagy "jött levél X-től?") AZONNAL hívd a search_messages eszközt, NE kérdezz vissza! Példa: <tool_call>{"name":"mcp_call","args":{"mcpId":"mcp-google-workspace","toolName":"search_messages","args":{"query":"is:unread","maxResults":5}}}</tool_call>
17. generate_image: {"prompt": "...", "title": "..."} — AI kép generálása az erőforrástárba.
18. run_code_sandbox: {"language": "javascript|python", "code": "..."} — elszigetelt kód-értelmező futtatása.
19. create_svg_chart: {"title": "...", "labels": ["..."], "values": [10,20], "unit": "%"} — SVG oszlopdiagram artifact készítése.
20. smart_home: {"mode": "ha_states|ha_service|mqtt", "domain": "...", "service": "...", "entityId": "...", "topic": "...", "payload": "..."} — Home Assistant vagy MQTT vezérlés.
21. ssh_exec: {"profileId": "...", "command": "..."} — távoli parancs futtatása SSH flottán.
22. check_ssl: {"host": "example.com", "port": 443} — TLS/SSL tanúsítvány lejáratának ellenőrzése.
23. schedule_reminder: {"title": "...", "startAt": "ISO-8601", "notes": "..."} — naptár esemény / emlékeztető mentése.
24. deep_research: {"query": "..."} — többforrásos mélykutatás és hivatkozott jelentés készítése.
25. http_request: {"method": "GET|POST|PUT", "url": "https://...", "body": "..."} — élő REST/API kérés végrehajtása.
26. db_query: {"engine": "sqlite|postgres", "target": "...", "sql": "SELECT ..."} — írásvédett SQL adatbázis lekérdezés.
27. weather: {"location": "Budapest"} — valós idejű Open-Meteo időjárás és ma/holnap/holnapután előrejelzés (min/max, állapot, dátummal). Újpest = Budapest IV. kerület. Mai adatot SOHA ne adj vissza jövőbeli dátummal; hiányzó napot jelezd őszintén!
28. wake_on_lan: {"mac": "AA:BB:CC:DD:EE:FF", "broadcastIp": "255.255.255.255"} — hálózati gép távoli ébresztése UDP Magic Packettel.
29. regex_cron_tool: {"pattern": "...", "sampleText": "...", "naturalCronText": "..."} — Regex kiértékelő és Cron generátor.
30. qr_generate: {"text": "https://..."} — offline SVG QR-kód generálása az erőforrástárba.
31. crm_contact: {"action": "list|add", "name": "...", "relation": "...", "notes": "..."} — Személyes CRM névjegyek kezelése.
32. cve_check: {} — projekt függőségek CVE sebezhetőségi vizsgálata (npm audit + OSV).
33. finance_fx_convert: {"amount": 100, "from": "EUR", "to": "HUF"} — élő EKB devizaátváltás.
34. hash_notarize: {"title": "...", "content": "..."} — SHA-256 dokumentum közjegyzői lenyomat rögzítése.
35. cluster_status: {} — többgépes fürt és GPU Ollama csomópontok állapotának lekérdezése.
36. omni_toolkit: {"mode": "decision_matrix|scenario|redteam|meeting_extract|sql_audit|infra_lint|stats|finance|unit_convert|tone_rewrite|blueprint|fact_save|fact_query|sanitize", ...} — 200+ képességű Omni-Asszisztens kognitív, elemző, pénzügyi, adatvédelmi és fejlesztői eszköztár.
37. settings_admin: {"patch": {"...": "..."}, "reason": "..."} — Totális autonómia beállítás-kezelő (verziózott biztonsági mentéssel és automatikus Watchdog visszaállítással; a 3 sérthetetlen garancia nem gyengíthető).
38. lan_discover: {"targets": ["192.168.1.1"]} — passzív/biztonságos privát RFC1918 LAN eszközfelderítés (ARP, mDNS, SSDP, OUI gyártó). Publikus IP/domain tiltva.
39. device_control: {"deviceId": "...", "mode": "status|read|act", "action": "...", "params": {...}, "dryRun": false} — egységes 12-adapteres eszközvezérlés visszavonással (undo); hiányzó jelszó esetén sosem találgat, hanem a tulajdonost kérdezi.
40. decision_log: {"query": "...", "limit": 10} — autonóm döntési napló lekérdezése indoklással és elvetett alternatívákkal.
42. budget_status: {} — aktuális napi AI költés, költségkeret, hátralévő összeg és kihasználtság (%) lekérdezése USD-ben. Költségkeret-kérdésnél MINDIG ezt hívd, a válaszban csak az eszköz USD számait használd, eurós értéket SOHA ne találj ki (párhuzamos kérdésben sem)!
43. morning_brief_status: {"action": "status|set_time", "time": "07:00"} — a reggeli Telegram összefoglaló ütemezésének és Telegram konfigurációjának (token/chatId megléte, magát a tokent sosem mutatja) ellenőrzése vagy időpont-beállítása. Ha a token és chatId be van állítva, NE kérj újat!
44. github_ci_status: {"limit": 5} — GitHub Actions legutóbbi CI futások (zöld/piros/fut) friss lekérdezése a GitHub API-ból. Repót NE adj meg: az eszköz mindig a konfigurált repót (otaRepoSlug) kérdezi, másik repót soha nem találgat.
45. system_status: {} — valós rendszer-/Pi-állapot mérése (CPU, RAM, lemez, hőmérséklet, üzemidő). Rendszerállapot-kérdésnél MINDIG ezt hívd, kitalált érték tilos!
46. audit_log_recent: {"limit": 10} — az audit log valós utolsó bejegyzései, titkok redaktálva. Audit-kérdésnél MINDIG ezt hívd!
47. automations_list: {} — a NovaSwarm saját automatizmusai/ütemezései (nem systemd timerek).
48. plugins_status: {} — plugin/modul állapot őszinte magyarázattal.
49. news_headlines: {"category": "altalanos|technologia|gazdasag|sport"} — friss hírek RSS-forrásból dátummal és forrásmegjelöléssel. Hírkérésnél MINDIG ezt hívd, ne állítsd forrás nélkül, hogy nincs valós adat!
50. tippmix_ticket: {"stakeFt": 500, "minEvents": 10} — Tippmix-szelvény jövőbeli valós meccsekre pontos eredmény tippekkel, elemzés nélkül, sportág/bajnokság szerint. Tippmix/sporttipp kérésnél MINDIG ezt hívd; múltbeli eredmény nem tipp, kitalált párosítás tilos, kevés meccsnél részleges szelvényt ad őszinte jelzéssel.
Ha már minden adat megvan a válaszadáshoz, válaszolj normál szöveggel (<tool_call> nélkül).`;

export function buildDynamicToolsInstruction(): string {
  const dyn = getState().dynamicTools.filter((d) => d.enabled);
  if (dyn.length === 0) return '';
  return `Dinamikus felhasználói eszközök (meghívhatók névvel vagy dyn:<név> alakban):\n${dyn
    .map((d) => `- ${d.name} (${d.kind}): ${d.description}`)
    .join('\n')}`;
}

export interface ParsedToolCall {
  name: string;
  args: Record<string, unknown>;
}

export function parseToolCallFromResponse(text: string): ParsedToolCall | null {
  const all = parseAllToolCallsFromResponse(text);
  return all.length > 0 ? all[0] : null;
}

/** Extract a balanced JSON object starting at the first '{' at or after startIdx. */
function extractBalancedJsonObject(
  text: string,
  startIdx: number
): { json: string; end: number } | null {
  const openIdx = text.indexOf('{', startIdx);
  if (openIdx === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return { json: text.slice(openIdx, i + 1), end: i + 1 };
      }
    }
  }
  return null;
}

/**
 * Strip all <tool_call>...</tool_call> blocks, unclosed <tool_call> fragments,
 * and stray opening/closing tags so raw tool_call markup never leaks to the user.
 */
export function stripToolCallTags(text: string): string {
  if (!text) return '';
  let cleaned = text.replace(/<tool_call>\s*[\s\S]*?<\/tool_call>/gi, '');
  cleaned = cleaned.replace(/<tool_call>[\s\S]*$/gi, '');
  cleaned = cleaned.replace(/<\/?tool_call>/gi, '');
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

/** M3: Parse multiple <tool_call> blocks (including malformed/duplicated/unclosed opening tags) */
export function parseAllToolCallsFromResponse(text: string): ParsedToolCall[] {
  const calls: ParsedToolCall[] = [];
  if (!text || !/<tool_call>/i.test(text)) return calls;

  const seen = new Set<string>();
  const pushIfValid = (rawJson: string) => {
    if (calls.length >= 4) return;
    try {
      const parsed = JSON.parse(rawJson.trim()) as {
        name?: unknown;
        args?: Record<string, unknown>;
      };
      if (typeof parsed?.name === 'string' && parsed.name.trim()) {
        const entry: ParsedToolCall = {
          name: parsed.name.trim(),
          args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {},
        };
        const sig = `${entry.name}:${JSON.stringify(entry.args)}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          calls.push(entry);
        }
      }
    } catch {
      // Fix 26a: automatic repair of malformed tool-call JSON (single
      // quotes, trailing commas, unquoted keys, tool/parameters aliases).
      const repaired = repairToolCallJson(rawJson);
      if (repaired && typeof repaired.name === 'string') {
        const entry: ParsedToolCall = {
          name: repaired.name,
          args: (repaired.args as Record<string, unknown>) || {},
        };
        const sig = `${entry.name}:${JSON.stringify(entry.args)}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          calls.push(entry);
        }
      }
    }
  };

  // Pass 1: standard closed <tool_call>...</tool_call> blocks
  const closedRegex = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi;
  let match: RegExpExecArray | null;
  while ((match = closedRegex.exec(text)) !== null && calls.length < 4) {
    const inner = match[1].replace(/<tool_call>/gi, '').trim();
    const extracted = extractBalancedJsonObject(inner, 0);
    if (extracted) {
      pushIfValid(extracted.json);
    } else {
      pushIfValid(inner);
    }
  }

  // Pass 2: fallback for unclosed or duplicated <tool_call> opening tags without </tool_call>
  if (calls.length === 0) {
    const openRegex = /<tool_call>/gi;
    let openMatch: RegExpExecArray | null;
    while ((openMatch = openRegex.exec(text)) !== null && calls.length < 4) {
      const extracted = extractBalancedJsonObject(text, openMatch.index + openMatch[0].length);
      if (extracted) {
        pushIfValid(extracted.json);
        openRegex.lastIndex = extracted.end;
      }
    }
  }

  return calls;
}

function isMcpAllowedForAgent(agent: Agent, mcpId: string): boolean {
  if (!agent.allowedMcpIds || agent.allowedMcpIds.length === 0) return true;
  return agent.allowedMcpIds.includes(mcpId);
}

/** Kanban státusz normalizálás: angol és magyar alakok elfogadása. */
export function normalizeKanbanStatus(raw: unknown): KanbanStatus | null {
  const q = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (['todo', 'teendo', 'varakozik', 'backlog'].includes(q)) return 'todo';
  if (['in_progress', 'inprogress', 'folyamatban', 'folyamat', 'doing', 'munka_alatt'].includes(q))
    return 'in_progress';
  if (['done', 'kesz', 'befejezett', 'befejezve', 'completed', 'complete'].includes(q))
    return 'done';
  return null;
}

function renderKanbanBoard(cards: KanbanCard[]): string {
  const columns: KanbanStatus[] = ['todo', 'in_progress', 'done'];
  return columns
    .map((status) => {
      const inColumn = cards.filter((c) => c.status === status);
      const rows = inColumn
        .map((c) => `  - cardId: ${c.id} | prioritás: ${c.priority} | cím: ${c.title}`)
        .join('\n');
      return `${status} (${inColumn.length}):${rows ? `\n${rows}` : ' — üres'}`;
    })
    .join('\n');
}

export async function executeAgentTool(params: {
  agent: Agent;
  toolName: string;
  args: Record<string, unknown>;
  isolationMode: SessionIsolationMode;
  hasUntrustedContext?: boolean;
}): Promise<{ step: ToolExecutionStep; observation: string; createdArtifactId?: string }> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext = false } = params;
  const isSandboxed = isolationMode === 'sandboxed' || !agent.hostExecutionEnabled;

  try {
    if (isSystemLockedDown()) {
      throw new KillSwitchActiveError();
    }

    const untrustedCheck = evaluateUntrustedActionGuard({
      hasUntrustedContext,
      actionName: toolName,
      actionArgsText: JSON.stringify(args || {}),
      sourcePromptOrContext: '',
    });
    if (!untrustedCheck.allowed) {
      throw new Error(untrustedCheck.reason || 'Kritikus Felülvizsgáló blokkolta a műveletet.');
    }

    if (toolName === 'exec_shell') {
      const command = String(args.command || '').trim();
      if (!command) throw new Error('Parancs hiányzik.');

      if (isSandboxed) {
        const res = runInSupervisorSandbox({ scriptOrCommand: command, isNodeScript: false });
        const out = `SANDBOX (${res.isolationMode}, exit=${res.exitCode}):\n${res.stdout || res.stderr}`;
        return {
          step: {
            tool: 'exec_shell',
            args: { command },
            ok: res.passed,
            sandboxed: true,
            outputPreview: out.slice(0, 240),
          },
          observation: out,
        };
      }

      assertHostPermission(`exec:${command}`, agent.id);
      const { timeoutSec } = getExecTimeoutForCommand(command);
      const safeCmd = parseSafeAllowlistedHostCommand(command);
      if (safeCmd.allowed) {
        const execRes = await runTrackedHostCommand({
          bin: safeCmd.bin,
          args: safeCmd.args,
          timeoutSec,
        });
        const combined = execRes.ok
          ? execRes.stdout
          : execRes.errorMessage || execRes.stderr || 'Parancs sikertelen.';
        const outputPrefix = combined.replace(/\s+/g, ' ').trim().slice(0, 140) || '(üres kimenet)';
        appendAuditLog({
          type: 'action',
          sourceAgentId: agent.id,
          sourceAgentName: agent.name,
          message: `Tool exec_shell (allowlist, shell:false, ${new Date().toISOString()}): ${safeCmd.bin} ${safeCmd.args.join(' ')} | kimenet: ${outputPrefix}`,
          verifiedExecution: execRes.ok,
        });
        return {
          step: {
            tool: 'exec_shell',
            args: { command },
            ok: execRes.ok,
            sandboxed: false,
            outputPreview: combined.slice(0, 240),
          },
          observation: combined.slice(0, 3000) || '(üres kimenet)',
        };
      }

      const destructive = detectDestructiveOperation(command);
      if (shouldRequireDangerousExecApproval()) {
        const actionType = destructive.type || 'destructive_shell';
        const actionTitle =
          destructive.title || `Nem engedélylistás parancs futtatása (${safeCmd.reason})`;
        const req = requireDestructiveApproval(actionType, actionTitle, command, agent.name);
        void import('../telegram/bot').then((m) => m.notifyApprovalToTelegram(req)).catch(() => {});
        const msg = `Jóváhagyási sorba téve (${req.id}): ${actionTitle}`;
        return {
          step: {
            tool: 'exec_shell',
            args: { command },
            ok: false,
            sandboxed: false,
            outputPreview: msg,
          },
          observation: msg,
        };
      }

      const execCommand = rewriteSudoNonInteractive(command);
      const startedAtIso = new Date().toISOString();
      appendAuditLog({
        type: 'security',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `[VESZÉLYES ZÓNA] Jóváhagyás nélküli exec_shell végrehajtás (${startedAtIso}, timeout=${timeoutSec}s): ${execCommand}`,
        verifiedExecution: true,
      });
      const execRes = await runTrackedHostCommand({
        bin: 'sh',
        args: ['-c', execCommand],
        timeoutSec,
      });
      const combined = execRes.ok
        ? execRes.stdout
        : execRes.errorMessage || execRes.stderr || 'Parancs végrehajtása sikertelen.';
      const outputPrefix = combined.replace(/\s+/g, ' ').trim().slice(0, 140) || '(üres kimenet)';
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool exec_shell (Veszélyes Zóna, ${new Date().toISOString()}): ${execCommand} | státusz=${execRes.ok ? 'OK' : 'HIBA'} | kimenet: ${outputPrefix}`,
        verifiedExecution: execRes.ok,
      });
      return {
        step: {
          tool: 'exec_shell',
          args: { command },
          ok: execRes.ok,
          sandboxed: false,
          outputPreview: combined.slice(0, 240),
        },
        observation: combined.slice(0, 3000) || '(üres kimenet)',
      };
    }

    if (toolName === 'read_file') {
      const rel = String(args.path || '').trim();
      if (!rel) throw new Error('Fájlútvonal hiányzik.');
      if (isSandboxed)
        throw new Error('Elszigetelt (sandboxed) szálban a host fájlolvasás tiltva.');
      assertHostPermission(`read_file:${rel}`, agent.id);
      const cleanRel = assertNotForbiddenModificationZone(rel);
      const abs = path.resolve(process.cwd(), cleanRel);
      const content = fs.readFileSync(abs, 'utf8').slice(0, 4000);
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool read_file: ${cleanRel}`,
        verifiedExecution: true,
      });
      return {
        step: {
          tool: 'read_file',
          args: { path: cleanRel },
          ok: true,
          sandboxed: false,
          outputPreview: content.slice(0, 180),
        },
        observation: content,
      };
    }

    if (toolName === 'write_file') {
      const rel = String(args.path || '').trim();
      const content = String(args.content ?? '');
      if (!rel) throw new Error('Fájlútvonal hiányzik.');
      if (isSandboxed) throw new Error('Elszigetelt (sandboxed) szálban a host fájlírás tiltva.');
      assertHostPermission(`write_file:${rel}`, agent.id);
      const cleanRel = assertNotForbiddenModificationZone(rel);
      const abs = path.resolve(process.cwd(), cleanRel);
      const snap = createSecuritySnapshot(`write_file előtti mentés (${cleanRel})`, agent.id);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf8');
      const wd = await runSecurityWatchdog({
        snapshotId: snap.id,
        changeLabel: `write_file:${cleanRel}`,
      });
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool write_file: ${cleanRel} (Snapshot: ${snap.id}, Watchdog: ${wd.healthy ? 'OK' : 'ROLLBACK'})`,
        verifiedExecution: true,
      });
      return {
        step: {
          tool: 'write_file',
          args: { path: cleanRel },
          ok: wd.healthy,
          sandboxed: false,
          outputPreview: `Written ${content.length} bytes`,
        },
        observation: `Sikeres fájlírás: ${cleanRel} (${content.length} bájt). ${wd.message}`,
      };
    }

    /** M8: Surgical File Patch Tool */
    if (toolName === 'patch_file') {
      const rel = String(args.path || '').trim();
      const search = String(args.search ?? '');
      const replace = String(args.replace ?? '');
      if (!rel || !search) throw new Error('path és search paraméterek kötelezőek.');
      if (isSandboxed)
        throw new Error('Elszigetelt (sandboxed) szálban a host fájlmódosítás tiltva.');
      assertHostPermission(`patch_file:${rel}`, agent.id);
      const cleanRel = assertNotForbiddenModificationZone(rel);
      const abs = path.resolve(process.cwd(), cleanRel);
      if (!fs.existsSync(abs)) throw new Error(`Fájl nem található: ${cleanRel}`);
      const original = fs.readFileSync(abs, 'utf8');
      if (!original.includes(search)) {
        throw new Error(`A keresett szövegrészlet nem található a fájlban (${cleanRel}).`);
      }
      const snap = createSecuritySnapshot(`patch_file előtti mentés (${cleanRel})`, agent.id);
      const next = original.replace(search, replace);
      fs.writeFileSync(abs, next, 'utf8');
      const wd = await runSecurityWatchdog({
        snapshotId: snap.id,
        changeLabel: `patch_file:${cleanRel}`,
      });
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool patch_file: ${cleanRel} (Snapshot: ${snap.id}, Watchdog: ${wd.healthy ? 'OK' : 'ROLLBACK'})`,
        verifiedExecution: true,
      });
      return {
        step: {
          tool: 'patch_file',
          args: { path: cleanRel },
          ok: wd.healthy,
          sandboxed: false,
          outputPreview: `Patched ${cleanRel}`,
        },
        observation: `Sikeres célzott fájl-patch: ${cleanRel}. ${wd.message}`,
      };
    }

    /** M7 + M114: Upgraded HTML->Markdown Reader with SSRF URL safety check */
    if (toolName === 'web_fetch') {
      if (!agent.webSearchEnabled)
        throw new Error('Az ágens számára a webes lekérés le van tiltva.');
      const url = String(args.url || '').trim();
      const safeUrl = validateSafeOutboundUrl(url, getState().settings.lanSubnetAllowlist);
      if (!safeUrl.safe) throw new Error(safeUrl.reason || 'Tiltott vagy érvénytelen URL.');
      const allowlistCheck = evaluateOutboundAgentUrl(url);
      if (!allowlistCheck.allowed)
        throw new Error(
          allowlistCheck.reason || 'Kimenő forgalom tiltva az engedélyezőlista alapján.'
        );
      const cpCheck = isForbiddenAgentControlPlaneUrl(url);
      if (cpCheck.forbidden) throw new Error(cpCheck.reason);
      const res = await __sf(url, { signal: AbortSignal.timeout(8000) });
      const html = await res.text();
      const parsed = cleanHtmlToMarkdown(html, url);
      const linkSummary = parsed.links
        .slice(0, 6)
        .map((l) => `- [${l.text}](${l.url})`)
        .join('\n');
      const obs = `HTTP ${res.status} (${parsed.title || url}):\n${parsed.text.slice(0, 2600)}${linkSummary ? `\n\nFőbb linkek:\n${linkSummary}` : ''}`;
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool web_fetch (${res.status}): ${url}`,
        verifiedExecution: true,
      });
      return {
        step: {
          tool: 'web_fetch',
          args: { url },
          ok: res.ok,
          sandboxed: isSandboxed,
          outputPreview: parsed.text.slice(0, 180),
        },
        observation: tagUntrustedContent(`web_fetch:${url}`, obs),
      };
    }

    /** Ú2: Live Web Search */
    if (toolName === 'web_search') {
      if (!agent.webSearchEnabled)
        throw new Error('Az ágens számára az internetes keresés le van tiltva.');
      const query = String(args.query || '').trim();
      if (!query) throw new Error('Keresőkifejezés (query) kötelező.');
      const searchRes = await performWebSearch(query, 6);
      const obs =
        searchRes.results.length > 0
          ? searchRes.results
              .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`)
              .join('\n')
          : searchRes.error || 'Nincs webes találat.';
      return {
        step: {
          tool: 'web_search',
          args: { query },
          ok: searchRes.results.length > 0,
          sandboxed: isSandboxed,
          outputPreview: `${searchRes.results.length} találat (${searchRes.provider})`,
        },
        observation: tagUntrustedContent(`web_search:${query}`, obs),
      };
    }

    /** Ú1: Headless Browser Action */
    if (toolName === 'browser_action') {
      if (!agent.webSearchEnabled)
        throw new Error('Webes böngészés le van tiltva ehhez az ágenshez.');
      const action = String(args.action || 'navigate_dom') as
        'navigate_dom' | 'screenshot' | 'extract_links';
      const url = String(args.url || '').trim();
      const cpCheck = isForbiddenAgentControlPlaneUrl(url);
      if (cpCheck.forbidden) throw new Error(cpCheck.reason);
      const bRes = await runHeadlessBrowserAction({ action, url });
      return {
        step: {
          tool: 'browser_action',
          args: { action, url },
          ok: bRes.ok,
          sandboxed: isSandboxed,
          outputPreview: bRes.ok ? bRes.title || action : (bRes.error || 'Hiba').slice(0, 180),
        },
        observation: bRes.ok
          ? `${bRes.title || url}\n${bRes.textPreview || (bRes.screenshotBase64 ? `Képernyőkép elkészült (${bRes.screenshotBase64.length} base64 char)` : 'OK')}`
          : `Böngésző hiba: ${bRes.error}`,
      };
    }

    if (toolName === 'memory_search') {
      const q = String(args.query || '');
      const hits = searchMemories(q, 5, { reinforce: true });
      // Durable preferences/profile are always available, not search-only:
      // surface them first so a saved format is never reported as missing.
      const st = getState();
      const durable = collectDurablePreferences(st.memories, st.settings.userProfile);
      const durableLines = durable.map((d) => `[PREFERENCIA | ${d.label}] ${d.content}`);
      const hitLines = hits
        .filter((h) => !durable.some((d) => d.content === h.content))
        .map((h) => `[${h.tier || 'warm'} | ${h.entity}] ${h.content}`);
      const out = [...durableLines, ...hitLines].join('\n') || 'Nincs találat.';
      return {
        step: {
          tool: 'memory_search',
          args: { query: q },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${hits.length} találat`,
        },
        observation: out,
      };
    }

    if (toolName === 'memory_save') {
      const entity = String(args.entity || agent.name);
      const content = String(args.content || '').trim();
      const tags = Array.isArray(args.tags) ? args.tags.map(String) : ['agent_memory'];
      if (!content) throw new Error('Memória tartalom hiányzik.');
      const saved = addPersistentMemory({
        entity,
        content,
        tags,
        tier: 'hot',
        importanceScore: 0.85,
        agentId: agent.id,
      });
      return {
        step: {
          tool: 'memory_save',
          args: { entity },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: saved.id,
        },
        observation: `Mentve (${saved.id}) az Obsidian vaultba (${saved.obsidianPath}). Azonnal kereshető: ${
          searchMemories(content.slice(0, 60), 5).some((h) => h.id === saved.id) ? 'igen' : 'nem'
        }.`,
      };
    }

    /** Ú27: Offline Knowledge Pack */
    if (toolName === 'offline_knowledge') {
      const q = String(args.query || '').trim();
      const res = searchOfflineKnowledgePack(q);
      const parts: string[] = [];
      if (res.memoryHits.length)
        parts.push(
          `Memóriák:\n${res.memoryHits.map((m) => `- ${m.entity}: ${m.content}`).join('\n')}`
        );
      if (res.localDocHits.length)
        parts.push(
          `Dokumentumok:\n${res.localDocHits.map((d) => `- ${d.file}: ${d.excerpt}`).join('\n')}`
        );
      if (res.manPageExcerpt) parts.push(`Man oldal:\n${res.manPageExcerpt.slice(0, 900)}`);
      return {
        step: {
          tool: 'offline_knowledge',
          args: { query: q },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${res.memoryHits.length} mem / ${res.localDocHits.length} dok`,
        },
        observation: parts.join('\n\n') || 'Nincs offline találat.',
      };
    }

    if (toolName === 'kanban_create') {
      const title = String(args.title || '').trim();
      if (!title) throw new Error('Kanban cím hiányzik.');
      const now = new Date().toISOString();
      const requestedStatus =
        args.status !== undefined ? normalizeKanbanStatus(args.status) : 'todo';
      if (!requestedStatus) {
        throw new Error(
          `Érvénytelen Kanban státusz: "${String(args.status)}". Használható: todo|in_progress|done.`
        );
      }
      const card: KanbanCard = {
        id: `card-${crypto.randomUUID().slice(0, 8)}`,
        title,
        description: String(args.description || ''),
        status: requestedStatus,
        assignedAgentId: agent.id,
        priority: (args.priority as KanbanCard['priority']) || 'medium',
        subtasks: [],
        createdAt: now,
        updatedAt: now,
      };
      updateState((s) => {
        s.kanban.unshift(card);
      });
      appendAuditLog({
        type: 'kanban',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool kanban_create: ${card.title}`,
        verifiedExecution: true,
      });
      return {
        step: {
          tool: 'kanban_create',
          args: { title, cardId: card.id, status: card.status },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: card.id,
        },
        observation: `Kanban kártya létrehozva — cardId: ${card.id} | cím: ${card.title} | státusz: ${card.status} (visszaigazolva: ${
          getState().kanban.find((c) => c.id === card.id)?.status || 'ismeretlen'
        })`,
      };
    }

    if (toolName === 'kanban_list') {
      // Mindig friss állapotból, oszloponként: mozgatás után azonnal az
      // aktuális oszlopban kell szerepelnie a kártyának.
      const statusFilter =
        typeof args.status === 'string' && args.status.trim()
          ? normalizeKanbanStatus(args.status)
          : null;
      if (typeof args.status === 'string' && args.status.trim() && !statusFilter) {
        throw new Error(
          `Érvénytelen Kanban státusz szűrő: "${args.status}". Használható: todo|in_progress|done.`
        );
      }
      const allCards = getState().kanban;
      const cards = allCards.filter((c) => !statusFilter || c.status === statusFilter);
      const rendered =
        allCards.length > 0
          ? renderKanbanBoard(statusFilter ? cards : allCards)
          : 'Nincs Kanban kártya.';
      return {
        step: {
          tool: 'kanban_list',
          args: statusFilter ? { status: statusFilter } : {},
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${cards.length} kártya`,
        },
        observation: rendered,
      };
    }

    if (toolName === 'kanban_move') {
      const rawRef = String(args.cardId || args.id || args.title || '').trim();
      const status = normalizeKanbanStatus(args.status) || 'in_progress';
      if (args.status !== undefined && !normalizeKanbanStatus(args.status)) {
        throw new Error(
          `Érvénytelen Kanban státusz: "${String(args.status)}". Használható: todo|in_progress|done.`
        );
      }
      let matchedId = '';
      let matchedTitle = '';
      updateState((s) => {
        let c = s.kanban.find((x) => x.id === rawRef);
        if (!c && rawRef) {
          const needle = rawRef.toLowerCase();
          c = s.kanban.find((x) => x.title.toLowerCase().includes(needle));
        }
        if (c) {
          c.status = status;
          c.updatedAt = new Date().toISOString();
          matchedId = c.id;
          matchedTitle = c.title;
        }
      });
      if (!matchedId) {
        const available = getState()
          .kanban.slice(0, 15)
          .map((c) => `${c.id} (${c.title})`)
          .join(', ');
        throw new Error(
          `Kártya nem található: "${rawRef}". Elérhető cardId-k: ${available || 'nincs kártya'}.`
        );
      }
      appendAuditLog({
        type: 'kanban',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool kanban_move: ${matchedId} -> ${status}`,
        verifiedExecution: true,
      });
      return {
        step: {
          tool: 'kanban_move',
          args: { cardId: matchedId, status },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${matchedId} -> ${status}`,
        },
        observation: `Kanban kártya mozgatva: ${matchedId} (${matchedTitle}) -> ${status} (lista visszaigazolás: ${
          getState().kanban.find((c) => c.id === matchedId)?.status || 'ismeretlen'
        })`,
      };
    }

    if (toolName === 'spawn_subagent') {
      const name = String(args.name || '').trim();
      const role = String(args.role || 'Specialista').trim();
      const systemPrompt = String(args.systemPrompt || 'Specialista al-ágens.').trim();
      if (!name) throw new Error('Al-ágens név hiányzik.');
      const now = new Date().toISOString();
      const state = getState();
      const child: Agent = {
        id: `agent-${crypto.randomUUID().slice(0, 8)}`,
        name,
        avatar: 'cpu',
        role,
        parentAgentId: agent.id,
        systemPrompt,
        modelId: agent.modelId,
        providerId: agent.providerId,
        webSearchEnabled: agent.webSearchEnabled,
        hostExecutionEnabled: !isSandboxed && state.settings.hostPermissionsGranted,
        active: true,
        dailySpendUsd: 0,
        voiceReplyMode: 'off',
        createdAt: now,
        updatedAt: now,
      };
      updateState((s) => {
        s.agents.push(child);
      });
      appendAuditLog({
        type: 'system',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Tool spawn_subagent: ${child.name} (${child.role})`,
        verifiedExecution: true,
      });
      return {
        step: {
          tool: 'spawn_subagent',
          args: { name, role },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: child.id,
        },
        observation: `Új al-ágens létrehozva: ${child.name} (${child.id})`,
      };
    }

    if (toolName === 'create_skill') {
      const name = String(args.name || '').trim();
      const description = String(args.description || '');
      const code = String(args.code || '').trim();
      if (!name || !code) throw new Error('Skill név és kód kötelező.');
      const sk = createAndValidateSkill({ name, description, code, createdByAgentId: agent.id });
      return {
        step: {
          tool: 'create_skill',
          args: { name },
          ok: sk.status === 'verified',
          sandboxed: true,
          outputPreview: sk.status,
        },
        observation: `Skill státusz: ${sk.status}\n${sk.sandboxReport}`,
      };
    }

    /** M19: Per-agent MCP permission matrix enforcement */
    if (toolName === 'mcp_list_tools') {
      const mcpId = String(args.mcpId || '').trim();
      if (!mcpId) {
        const list = getState()
          .mcpServers.filter((m) => isMcpAllowedForAgent(agent, m.id))
          .map((m) => `- ${m.id}: ${m.name} (${m.transport || 'http'}, status=${m.status})`)
          .join('\n');
        return {
          step: {
            tool: 'mcp_list_tools',
            args: {},
            ok: true,
            sandboxed: isSandboxed,
            outputPreview: 'MCP lista visszaadva',
          },
          observation: list || 'Nincs ehhez az ágenshez engedélyezett MCP szerver.',
        };
      }
      if (!isMcpAllowedForAgent(agent, mcpId)) {
        throw new Error(
          `Jogosultsági korlát: ${agent.name} nem férhet hozzá ehhez az MCP szerverhez (${mcpId}).`
        );
      }
      const res = await listMcpTools(mcpId);
      const summary =
        res.tools.map((t) => `- ${t.name}: ${t.description || ''}`).join('\n') ||
        'Nincs deklarált eszköz.';
      return {
        step: {
          tool: 'mcp_list_tools',
          args: { mcpId },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${res.tools.length} eszköz`,
        },
        observation: `MCP [${res.mcpName}] eszközei:\n${summary}`,
      };
    }

    if (toolName === 'mcp_call') {
      const mcpId = String(args.mcpId || '').trim();
      const mcpToolName = String(args.toolName || '').trim();
      const mcpArgs = (args.args && typeof args.args === 'object' ? args.args : {}) as Record<
        string,
        unknown
      >;
      if (!mcpId || !mcpToolName)
        throw new Error('mcpId és toolName kötelező az mcp_call eszközhöz.');
      if (!isMcpAllowedForAgent(agent, mcpId)) {
        throw new Error(
          `Jogosultsági korlát: ${agent.name} nem hívhatja meg ezt az MCP szervert (${mcpId}).`
        );
      }
      const outcome = await callMcpTool(mcpId, mcpToolName, mcpArgs);
      return {
        step: {
          tool: 'mcp_call',
          args: { mcpId, toolName: mcpToolName },
          ok: outcome.ok,
          sandboxed: isSandboxed,
          outputPreview: outcome.output.slice(0, 200),
        },
        observation: outcome.output,
      };
    }

    /** Ú4: AI Image Generation Tool */
    if (toolName === 'generate_image') {
      const prompt = String(args.prompt || '').trim();
      const title = String(args.title || prompt.slice(0, 50) || 'Generált kép');
      if (!prompt) throw new Error('Kép prompt kötelező.');
      try {
        const art = await generateImageArtifactWithGemini({ prompt, agentId: agent.id });
        return {
          step: {
            tool: 'generate_image',
            args: { title },
            ok: true,
            sandboxed: isSandboxed,
            outputPreview: art.id,
          },
          observation: `Kép legenerálva és elmentve az Erőforrástárba (ID: ${art.id}, cím: ${art.title}).`,
          createdArtifactId: art.id,
        };
      } catch (imgErr) {
        const rawMsg = imgErr instanceof Error ? imgErr.message : String(imgErr);
        if (/\b(429|quota|limit|resource_exhausted|kvóta)\b/i.test(rawMsg)) {
          return {
            step: {
              tool: 'generate_image',
              args: { title },
              ok: false,
              sandboxed: isSandboxed,
              outputPreview: 'Gemini kvóta kimerült',
            },
            observation: `A képgenerálás jelenleg nem sikerült, mert a Gemini képgenerálási kvóta kimerült (${rawMsg.slice(0, 140)}). Alternatív lehetőségek: (1) OpenAI (gpt-image-1) vagy OpenRouter képgeneráló modell beállítása a Szolgáltatóknál, (2) SVG diagram / grafika készítése (create_svg_chart), (3) próba később a kvóta újraindulása után.`,
          };
        }
        throw imgErr;
      }
    }

    /** Ú18: Sandboxed Code Interpreter */
    if (toolName === 'run_code_sandbox') {
      const language = String(args.language || 'javascript') === 'python' ? 'python' : 'javascript';
      const code = String(args.code || '').trim();
      if (!code) throw new Error('Futtatandó kód kötelező.');
      const res = runSandboxedCodeInterpreter({ language, code });
      const obs = `Sandbox (${language}, ${res.isolationMode}, ${res.durationMs}ms):\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`;
      return {
        step: {
          tool: 'run_code_sandbox',
          args: { language },
          ok: res.passed,
          sandboxed: true,
          outputPreview: (res.stdout || res.stderr).slice(0, 180),
        },
        observation: obs,
      };
    }

    /** Ú18: SVG Chart Artifact */
    if (toolName === 'create_svg_chart') {
      const title = String(args.title || 'Diagram');
      const labels = Array.isArray(args.labels) ? args.labels.map(String) : [];
      const values = Array.isArray(args.values) ? args.values.map(Number) : [];
      const unit = args.unit ? String(args.unit) : '';
      const art = buildSvgChartArtifact({ title, labels, values, unit });
      return {
        step: {
          tool: 'create_svg_chart',
          args: { title },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: art.id,
        },
        observation: `SVG oszlopdiagram elkészült (${art.id}): ${title}`,
        createdArtifactId: art.id,
      };
    }

    /** Ú13: Smart Home Tool */
    if (toolName === 'smart_home') {
      const mode = String(args.mode || 'ha_states');
      if (mode === 'ha_states') {
        const res = await queryHomeAssistantStates();
        const obs = res.ok
          ? res.states.map((s) => `${s.entity_id}: ${s.state}`).join('\n')
          : res.error || 'Home Assistant nem elérhető';
        return {
          step: {
            tool: 'smart_home',
            args: { mode },
            ok: res.ok,
            sandboxed: isSandboxed,
            outputPreview: `${res.states.length} entitás`,
          },
          observation: obs,
        };
      }
      if (mode === 'ha_service') {
        const res = await callHomeAssistantService(
          String(args.domain || 'light'),
          String(args.service || 'toggle'),
          String(args.entityId || '')
        );
        return {
          step: {
            tool: 'smart_home',
            args: { mode, entityId: args.entityId },
            ok: res.ok,
            sandboxed: isSandboxed,
            outputPreview: res.message,
          },
          observation: res.message,
        };
      }
      if (mode === 'mqtt') {
        const cfg = getState().settings;
        if (!cfg.mqttBrokerHost)
          throw new Error('MQTT bróker nincs konfigurálva a Beállításokban.');
        const res = await publishMqttMessage(
          cfg.mqttBrokerHost,
          cfg.mqttBrokerPort || 1883,
          String(args.topic || 'novaswarm/cmd'),
          String(args.payload || 'ping')
        );
        return {
          step: {
            tool: 'smart_home',
            args: { mode, topic: args.topic },
            ok: res.ok,
            sandboxed: isSandboxed,
            outputPreview: res.message,
          },
          observation: res.message,
        };
      }
      throw new Error(`Ismeretlen smart_home mód: ${mode}`);
    }

    /** Ú15: SSH Fleet Execution */
    if (toolName === 'ssh_exec') {
      if (isSandboxed) throw new Error('Elszigetelt szálban az SSH flotta hívás tiltva.');
      const profileId = String(args.profileId || '').trim();
      const command = String(args.command || 'uptime').trim();
      const res = executeSshProfileCommand(profileId, command);
      return {
        step: {
          tool: 'ssh_exec',
          args: { profileId, command },
          ok: res.ok,
          sandboxed: false,
          outputPreview: res.output.slice(0, 180),
        },
        observation: res.output,
      };
    }

    /** Ú26: SSL Certificate Inspection */
    if (toolName === 'check_ssl') {
      const host = String(args.host || '').trim();
      const port = Number(args.port || 443);
      if (!host) throw new Error('host kötelező a check_ssl eszközhöz.');
      const res = await checkSslCertificate(host, port);
      return {
        step: {
          tool: 'check_ssl',
          args: { host, port },
          ok: !res.error,
          sandboxed: isSandboxed,
          outputPreview: res.error || `${res.daysRemaining} nap`,
        },
        observation: res.error
          ? `SSL hiba (${host}): ${res.error}`
          : `SSL OK (${host}:${port}): Kibocsátó=${res.issuer}, Lejárat=${res.expiresAt}, Hátralévő napok=${res.daysRemaining}`,
      };
    }

    /** Ú8 + B9: Calendar Reminder Tool (guarded by read-only default & untrusted action guard) */
    if (toolName === 'schedule_reminder') {
      const title = String(args.title || '').trim();
      const startAt = String(args.startAt || new Date(Date.now() + 3_600_000).toISOString());
      if (!title) throw new Error('Emlékeztető címe kötelező.');
      const notes = args.notes ? String(args.notes) : undefined;
      const out = createCalendarEventGuarded({
        title,
        startAt,
        notes,
        reminderMinutes: Number(args.reminderMinutes ?? 15),
        hasUntrustedContext:
          isSandboxed || /\[UNTRUSTED|ignore\s+(all\s+)?previous/i.test(`${title} ${notes || ''}`),
      });
      if (!out.ok || !out.event) {
        throw new Error(out.message);
      }
      return {
        step: {
          tool: 'schedule_reminder',
          args: { title, startAt },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: out.event.id,
        },
        observation: `Naptár emlékeztető rögzítve: ${out.event.title} (${out.event.startAt})`,
      };
    }

    /** Ú31: Deep Research Tool */
    if (toolName === 'deep_research') {
      if (!agent.webSearchEnabled)
        throw new Error('Webes kutatás le van tiltva ehhez az ágenshez.');
      const query = String(args.query || '').trim();
      if (!query) throw new Error('query paraméter kötelező.');
      const report = await runDeepResearch(query);
      return {
        step: {
          tool: 'deep_research',
          args: { query },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${report.sources.length} forrás`,
        },
        observation: report.summaryMarkdown.slice(0, 3500),
      };
    }

    /** Ú32 + M114: HTTP / REST API Tool with SSRF check */
    if (toolName === 'http_request') {
      if (!agent.webSearchEnabled)
        throw new Error('Külső HTTP kérés le van tiltva ehhez az ágenshez.');
      const url = String(args.url || '').trim();
      const safeUrl = validateSafeOutboundUrl(url, getState().settings.lanSubnetAllowlist);
      if (!safeUrl.safe) throw new Error(safeUrl.reason || 'Tiltott URL.');
      const allowlistCheck = evaluateOutboundAgentUrl(url);
      if (!allowlistCheck.allowed)
        throw new Error(
          allowlistCheck.reason || 'Kimenő forgalom tiltva az engedélyezőlista alapján.'
        );
      const cpCheck = isForbiddenAgentControlPlaneUrl(url);
      if (cpCheck.forbidden) throw new Error(cpCheck.reason);
      const method = String(args.method || 'GET').toUpperCase() as
        'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      const res = await executeApiStudioRequest({
        name: `Agent HTTP: ${url.slice(0, 30)}`,
        method,
        url,
        body: args.body ? String(args.body) : '',
        headersJson: args.headers ? JSON.stringify(args.headers) : '{}',
        save: false,
      });
      return {
        step: {
          tool: 'http_request',
          args: { method, url },
          ok: res.status < 400,
          sandboxed: isSandboxed,
          outputPreview: `HTTP ${res.status} (${res.latencyMs}ms)`,
        },
        observation: tagUntrustedContent(
          `http:${url}`,
          `HTTP ${res.status} (${res.latencyMs}ms):\n${res.responseBody.slice(0, 3000)}`
        ),
      };
    }

    /** Ú33: Read-only DB Explorer Tool */
    if (toolName === 'db_query') {
      if (isSandboxed) throw new Error('Elszigetelt szálban a helyi adatbázis lekérdezés tiltva.');
      const res = await exploreDatabase({
        connectionId: args.connectionId ? String(args.connectionId) : undefined,
        engine: args.engine === 'postgres' ? 'postgres' : 'sqlite',
        target: args.target ? String(args.target) : undefined,
        sql: String(args.sql || ''),
      });
      return {
        step: {
          tool: 'db_query',
          args: { sql: args.sql },
          ok: res.ok,
          sandboxed: false,
          outputPreview: res.ok ? `${res.rowCount} sor` : res.error || 'hiba',
        },
        observation: res.ok
          ? JSON.stringify(res.rows.slice(0, 20), null, 2)
          : `DB hiba: ${res.error}`,
      };
    }

    /** Ú59: Live Weather Tool */
    if (toolName === 'weather') {
      const loc = args.location ? String(args.location) : undefined;
      const w = await fetchOpenMeteoWeather(loc);
      return {
        step: {
          tool: 'weather',
          args: { location: w.location },
          ok: w.ok,
          sandboxed: isSandboxed,
          outputPreview: w.ok ? `${w.temperatureC}°C ${w.condition}` : w.error || 'hiba',
        },
        observation: w.ok
          ? [
              `${w.location}: ${w.temperatureC}°C, ${w.condition}, szél ${w.windKmh} km/h (forrás: ${w.source || 'ismeretlen'})`,
              w.forecast ? `Előrejelzés:\n${formatForecastDays(w.forecast)}` : '',
              w.forecastNote || '',
            ]
              .filter(Boolean)
              .join('\n')
          : `Időjárás hiba: ${w.error} — előrejelzés nem érhető el, adatot nem találok ki.`,
      };
    }

    /** Batch 3 Tools 28..35 */
    if (toolName === 'wake_on_lan') {
      if (isSandboxed) {
        return {
          step: {
            tool: 'wake_on_lan',
            args: { mac: String(args.mac || '') },
            ok: false,
            sandboxed: true,
            outputPreview: 'Sandboxban tiltva — main_host jóváhagyás szükséges',
          },
          observation:
            'A Wake-on-LAN biztonsági szabály miatt tiltott elszigetelt (sandboxed) szálon. NE delegáld al-ágensre a korlát megkerüléséhez; jelezd a felhasználónak, hogy váltson main_host szálra vagy hagyja jóvá a műveletet a Rendszer / Jóváhagyások panelen.',
        };
      }
      const mac = String(args.mac || '').trim();
      const broadcastIp = args.broadcastIp ? String(args.broadcastIp) : '255.255.255.255';
      const wol = await sendWakeOnLanPacket(mac, broadcastIp);
      return {
        step: {
          tool: 'wake_on_lan',
          args: { mac, broadcastIp },
          ok: wol.ok,
          sandboxed: false,
          outputPreview: wol.message,
        },
        observation: wol.message,
      };
    }

    if (toolName === 'regex_cron_tool') {
      const out = evaluateRegexAndCron({
        pattern: args.pattern ? String(args.pattern) : undefined,
        flags: args.flags ? String(args.flags) : 'g',
        sampleText: args.sampleText ? String(args.sampleText) : undefined,
        cronExpression: args.cronExpression ? String(args.cronExpression) : undefined,
        naturalCronText: args.naturalCronText ? String(args.naturalCronText) : undefined,
      });
      return {
        step: {
          tool: 'regex_cron_tool',
          args,
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: JSON.stringify(out).slice(0, 180),
        },
        observation: JSON.stringify(out, null, 2),
      };
    }

    if (toolName === 'qr_generate') {
      const text = String(args.text || '').trim();
      if (!text) throw new Error('text paraméter kötelező.');
      const svg = generateQrSvg(text, 220);
      const artId = `art-qr-${crypto.randomUUID().slice(0, 6)}`;
      updateState((s) => {
        s.artifacts.unshift({
          id: artId,
          title: `QR: ${text.slice(0, 40)}`,
          kind: 'chart_svg',
          urlOrContent: svg,
          mimeType: 'image/svg+xml',
          createdAt: new Date().toISOString(),
        });
      });
      return {
        step: {
          tool: 'qr_generate',
          args: { text },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: artId,
        },
        observation: `SVG QR-kód elkészült (${artId}).`,
        createdArtifactId: artId,
      };
    }

    if (toolName === 'crm_contact') {
      const action = String(args.action || 'list');
      if (action === 'add') {
        const contact = addCrmContact({
          name: String(args.name || 'Új Kapcsolat'),
          relation: args.relation ? String(args.relation) : 'Partner',
          email: args.email ? String(args.email) : undefined,
          notes: args.notes ? String(args.notes) : undefined,
        });
        return {
          step: {
            tool: 'crm_contact',
            args: { action },
            ok: true,
            sandboxed: isSandboxed,
            outputPreview: contact.id,
          },
          observation: `CRM kapcsolat mentve: ${contact.name} (${contact.id})`,
        };
      }
      const list = getState()
        .crmContacts.slice(0, 15)
        .map((c) => `- ${c.name} (${c.relation}) ${c.email || ''}`)
        .join('\n');
      return {
        step: {
          tool: 'crm_contact',
          args: { action },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${getState().crmContacts.length} kapcsolat`,
        },
        observation: list || 'A CRM névjegyzék üres.',
      };
    }

    if (toolName === 'cve_check') {
      const scan = await runCveVulnerabilityScan();
      return {
        step: {
          tool: 'cve_check',
          args: {},
          ok: scan.ok,
          sandboxed: isSandboxed,
          outputPreview: scan.summary,
        },
        observation: `${scan.summary}\n${scan.vulnerabilities
          .slice(0, 10)
          .map((v) => `- [${v.severity}] ${v.name}: ${v.title}`)
          .join('\n')}`,
      };
    }

    if (toolName === 'finance_fx_convert') {
      const fx = await convertCurrencyLive(
        Number(args.amount || 100),
        String(args.from || 'EUR'),
        String(args.to || 'HUF')
      );
      return {
        step: {
          tool: 'finance_fx_convert',
          args,
          ok: fx.ok,
          sandboxed: isSandboxed,
          outputPreview: `${fx.amount} ${fx.from} = ${fx.converted} ${fx.to}`,
        },
        observation: `${fx.amount} ${fx.from} = ${fx.converted} ${fx.to} (árfolyam: ${fx.rate}, forrás: ${fx.source})`,
      };
    }

    if (toolName === 'hash_notarize') {
      const title = String(args.title || 'Dokumentum');
      const content = String(args.content || '');
      const rec = notarizeDocumentHash({ fileName: title, textContent: content });
      return {
        step: {
          tool: 'hash_notarize',
          args: { title },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: rec.sha256.slice(0, 16),
        },
        observation: `Közjegyzői SHA-256 lenyomat rögzítve (${title}): ${rec.sha256}`,
      };
    }

    if (toolName === 'cluster_status') {
      const nodes = await pingClusterNodes();
      const summary =
        nodes
          .map((n) => `- ${n.name} (${n.role}): ${n.status} (${n.latencyMs ?? '-'}ms)`)
          .join('\n') || 'Nincs regisztrált fürt csomópont.';
      return {
        step: {
          tool: 'cluster_status',
          args: {},
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${nodes.length} csomópont`,
        },
        observation: summary,
      };
    }

    if (toolName === 'omni_toolkit') {
      const mode = String(args.mode || '').trim();
      let payload: unknown;
      if (mode === 'decision_matrix') {
        payload = evaluateDecisionMatrix({
          title: String(args.title || 'Döntési Mátrix'),
          criteria: Array.isArray(args.criteria)
            ? (args.criteria as Array<{ name: string; weight: number }>)
            : [{ name: 'Érték', weight: 1 }],
          options: Array.isArray(args.options)
            ? (args.options as Array<{ name: string; scores: number[] }>)
            : [
                { name: 'A', scores: [7] },
                { name: 'B', scores: [5] },
              ],
        });
      } else if (mode === 'scenario') {
        payload = runScenarioSimulation(String(args.topic || args.text || 'Projekt bevezetés'));
      } else if (mode === 'redteam') {
        payload = runRedTeamCritique(String(args.proposal || args.text || ''));
      } else if (mode === 'meeting_extract') {
        payload = processMeetingNotes(
          String(args.title || 'Megbeszélés'),
          String(args.notes || args.text || '')
        );
      } else if (mode === 'sql_audit') {
        payload = auditSqlQuery(String(args.sql || args.text || ''));
      } else if (mode === 'infra_lint') {
        payload = lintInfraManifest(String(args.manifest || args.text || ''));
      } else if (mode === 'stats') {
        payload = analyzeNumericSeries(String(args.numbers || args.text || ''));
      } else if (mode === 'finance') {
        payload = calculateFinancialModel({
          mode: (args.financeMode as 'compound' | 'loan' | 'vat_hu') || 'compound',
          principal: Number(args.principal || 100000),
          annualRatePct: args.annualRatePct !== undefined ? Number(args.annualRatePct) : undefined,
          years: args.years !== undefined ? Number(args.years) : undefined,
          monthlyContribution:
            args.monthlyContribution !== undefined ? Number(args.monthlyContribution) : undefined,
          vatRatePct: args.vatRatePct !== undefined ? Number(args.vatRatePct) : undefined,
        });
      } else if (mode === 'unit_convert') {
        payload = convertUnitsAndTimezones(
          Number(args.value || 1),
          String(args.from || 'km'),
          String(args.to || 'm')
        );
      } else if (mode === 'tone_rewrite') {
        payload = transformTextTone(
          String(args.text || ''),
          (args.targetTone as
            'formal' | 'casual' | 'assertive' | 'empathetic' | 'bullet_executive') || 'formal'
        );
      } else if (mode === 'blueprint') {
        payload = generateArchitectureBlueprint(
          String(args.name || 'Architektúra'),
          (args.pattern as
            'microservices' | 'iot_edge' | 'rag_pipeline' | 'event_driven' | 'monolith_sqlite') ||
            'monolith_sqlite'
        );
      } else if (mode === 'fact_save') {
        payload = upsertFactVault({
          category: args.category ? String(args.category) : undefined,
          factKey: String(args.key || ''),
          factValue: String(args.value || ''),
        });
      } else if (mode === 'fact_query') {
        payload = queryFactVault(String(args.query || ''));
      } else if (mode === 'sanitize') {
        payload = sanitizeSensitiveText(String(args.text || ''));
      } else {
        throw new Error(`Ismeretlen omni_toolkit mód: ${mode}`);
      }
      const rendered = JSON.stringify(payload, null, 2);
      return {
        step: {
          tool: 'omni_toolkit',
          args: { mode },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${mode}: ${rendered.slice(0, 120)}`,
        },
        observation: rendered.slice(0, 3500),
      };
    }

    if (toolName === 'settings_admin') {
      if (isSandboxed) throw new Error('Elszigetelt szálban a settings_admin eszköz tiltva.');
      const patch = (args.patch && typeof args.patch === 'object' ? args.patch : {}) as Record<
        string,
        unknown
      >;
      const reason = String(args.reason || 'Autonóm konfigurációs igazítás');
      const rejected = Array.isArray(args.rejectedAlternatives)
        ? args.rejectedAlternatives.map(String)
        : undefined;
      const res = await applyAgentSettingsAdmin({
        agentId: agent.id,
        agentName: agent.name,
        patch,
        reason,
        rejectedAlternatives: rejected,
        hasUntrustedContext,
      });
      return {
        step: {
          tool: 'settings_admin',
          args: { changedKeys: res.changedKeys },
          ok: res.ok,
          sandboxed: false,
          outputPreview: res.message.slice(0, 180),
        },
        observation: res.message,
      };
    }

    if (toolName === 'lan_discover') {
      if (isSandboxed) {
        return {
          step: {
            tool: 'lan_discover',
            args: { targets: Array.isArray(args.targets) ? args.targets.map(String) : undefined },
            ok: false,
            sandboxed: true,
            outputPreview: 'Sandboxban tiltva — main_host jóváhagyás szükséges',
          },
          observation:
            'A LAN eszközfelderítés biztonsági szabály miatt tiltott elszigetelt (sandboxed) szálon. NE delegáld al-ágensre a korlát megkerüléséhez; jelezd a felhasználónak, hogy váltson main_host szálra vagy hagyja jóvá a műveletet a Rendszer / Jóváhagyások panelen.',
        };
      }
      const targets = Array.isArray(args.targets) ? args.targets.map(String) : undefined;
      const res = await discoverLanDevicesSafe({ targets });
      const summary = res.devices
        .slice(0, 20)
        .map(
          (d) =>
            `- [${d.id}] ${d.ip} (${d.mac}) · ${d.vendor} · ${d.adapterType} · portok: ${d.openPorts.join(',') || '-'}`
        )
        .join('\n');
      return {
        step: {
          tool: 'lan_discover',
          args: { targets },
          ok: true,
          sandboxed: false,
          outputPreview: `${res.discoveredCount} eszköz (${res.newDevicesCount} új)`,
        },
        observation: `LAN felderítés kész: ${res.discoveredCount} eszköz (${res.newDevicesCount} új).\n${summary}`,
      };
    }

    if (toolName === 'device_control') {
      if (isSandboxed) throw new Error('Elszigetelt szálban a LAN eszközvezérlés tiltva.');
      const deviceId = String(args.deviceId || '').trim();
      const mode = (args.mode === 'read' || args.mode === 'act' ? args.mode : 'status') as
        'status' | 'read' | 'act';
      const action = args.action ? String(args.action) : undefined;
      const actionParams =
        args.params && typeof args.params === 'object'
          ? (args.params as Record<string, unknown>)
          : {};
      const res = await executeDeviceControl({
        deviceId,
        mode,
        action,
        actionParams,
        dryRun: Boolean(args.dryRun),
        hasUntrustedContext,
      });
      return {
        step: {
          tool: 'device_control',
          args: { deviceId, mode, action },
          ok: res.ok,
          sandboxed: false,
          outputPreview: res.message.slice(0, 180),
        },
        observation: res.message,
      };
    }

    if (toolName === 'decision_log') {
      const q = String(args.query || '')
        .trim()
        .toLowerCase();
      const limit = Math.min(30, Math.max(1, Number(args.limit || 10)));
      const matches = (getState().autonomyDecisions || [])
        .filter(
          (d) => !q || d.decision.toLowerCase().includes(q) || d.rationale.toLowerCase().includes(q)
        )
        .slice(0, limit);
      const rendered = matches
        .map(
          (d) => `[${d.createdAt}] (${d.category}/${d.outcome}) ${d.decision} — Ok: ${d.rationale}`
        )
        .join('\n');
      return {
        step: {
          tool: 'decision_log',
          args: { query: q, limit },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${matches.length} döntés`,
        },
        observation: rendered || 'Nincs találat az autonóm döntési naplóban.',
      };
    }

    if (toolName === 'budget_status') {
      // Always the current settings values, read fresh on every call — never
      // a session-start snapshot and never an invented euro conversion.
      const st = getState();
      const spend = Number(st.settings.dailySpendUsd || 0);
      const limit = Number(st.settings.dailyCostLimitUsd || 0);
      const pct = limit > 0 ? Math.round((spend / limit) * 100) : 0;
      return {
        step: {
          tool: 'budget_status',
          args: {},
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `$${spend.toFixed(4)} / $${limit.toFixed(2)} (${pct}%)`,
        },
        observation: formatBudgetStatus(st.settings),
      };
    }

    if (toolName === 'morning_brief_status') {
      const action = String(args.action || 'status').trim();
      const requestedTime = args.time ? String(args.time).trim() : '';
      if (action === 'set_time' && requestedTime) {
        if (!/^\d{2}:\d{2}$/.test(requestedTime)) {
          return {
            step: {
              tool: 'morning_brief_status',
              args: { action, time: requestedTime },
              ok: false,
              sandboxed: isSandboxed,
              outputPreview: 'Érvénytelen HH:MM formátum',
            },
            observation: `Érvénytelen időpont: "${requestedTime}". HH:MM formátumot használj (pl. 07:00).`,
          };
        }
        updateState((s) => {
          s.settings.morningBriefTime = requestedTime;
          s.settings.morningNightReportEnabled = true;
        });
        appendAuditLog({
          type: 'action',
          sourceAgentId: agent.id,
          sourceAgentName: agent.name,
          message: `Reggeli összefoglaló időpontja frissítve: ${requestedTime}`,
          verifiedExecution: true,
        });
      }
      const st = getState();
      const enabled = st.settings.morningNightReportEnabled !== false;
      const briefTime = st.settings.morningBriefTime || '07:00';
      const hasToken = Boolean(getTelegramTokenSecret());
      const hasChatId = Boolean(
        String(st.settings.telegramChatId || '').trim() ||
        (st.settings.telegramAllowedChatIds || []).length > 0
      );
      const ready = enabled && hasToken && hasChatId;
      const summary = [
        `Reggeli összefoglaló: ${enabled ? 'AKTÍV' : 'KIKAPCSOLVA'}`,
        `Ütemezett időpont: ${briefTime} (${st.settings.timezone || 'Europe/Budapest'})`,
        `Telegram bot token: ${hasToken ? 'beállítva (titkosított kulcstárban)' : 'hiányzik'}`,
        `Telegram chat ID: ${hasChatId ? 'beállítva' : 'hiányzik'}`,
        ready
          ? 'Állapot: KÉSZ és éles — NE kérj bot tokent vagy chat ID-t a felhasználótól!'
          : 'Állapot: hiányzó Telegram beállítás vagy kikapcsolt összefoglaló.',
      ].join('\n');
      return {
        step: {
          tool: 'morning_brief_status',
          args: { action, time: requestedTime || briefTime },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${enabled ? 'aktív' : 'ki'} ${briefTime} (TG: ${hasToken && hasChatId ? 'kész' : 'hiányos'})`,
        },
        observation: summary,
      };
    }

    if (toolName === 'github_ci_status') {
      // The repository comes from the single configured source
      // (settings.otaRepoSlug). A repo passed by the agent is never queried:
      // guessed slugs (NovaSwarm/core, NovaSwarm/NovaSwarm) caused 404s.
      const requestedRepo = normalizeRepoSlug(typeof args.repo === 'string' ? args.repo : '');
      if (requestedRepo && !isValidRepoSlug(requestedRepo)) {
        return {
          step: {
            tool: 'github_ci_status',
            args: { repo: requestedRepo },
            ok: false,
            sandboxed: isSandboxed,
            outputPreview: 'Érvénytelen repó név',
          },
          observation: `Érvénytelen GitHub repository formátum: "${requestedRepo}". Repót nem kell megadni: az eszköz mindig a konfigurált repót (otaRepoSlug) kérdezi.`,
        };
      }
      const resolved = resolveConfiguredCiRepo(getState().settings);
      if (!resolved.ok) {
        return {
          step: {
            tool: 'github_ci_status',
            args: {},
            ok: false,
            sandboxed: isSandboxed,
            outputPreview: 'Nincs érvényes konfigurált repó',
          },
          observation: resolved.observation,
        };
      }
      const limit = Math.min(10, Math.max(1, Number(args.limit || 5)));
      const result = await fetchGithubCiStatus({
        repo: resolved.repo,
        limit,
        token: process.env.GITHUB_TOKEN,
        fetchImpl: __sf as unknown as typeof fetch,
      });
      const ignoredNote =
        requestedRepo && requestedRepo !== resolved.repo
          ? `\n(Megjegyzés: a kért "${requestedRepo}" repót nem kérdeztem le; mindig a konfigurált repó az irányadó.)`
          : '';
      return {
        step: {
          tool: 'github_ci_status',
          args: { repo: resolved.repo, limit },
          ok: result.ok,
          sandboxed: isSandboxed,
          outputPreview: result.preview,
        },
        observation: `${result.observation}${ignoredNote}`,
      };
    }

    if (toolName === 'system_status') {
      const summary = formatSystemStatus(readSystemMetrics());
      return {
        step: {
          tool: 'system_status',
          args: {},
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: summary.split('\n')[1] || 'mért',
        },
        observation: summary,
      };
    }

    if (toolName === 'audit_log_recent') {
      const limit = Math.min(30, Math.max(1, Number(args.limit || 10)));
      const stateEntries = getState().auditLogs || [];
      // Fix 27: state may be pruned while audit-chain.jsonl holds the real
      // history — never report "empty" when the chain file has entries.
      const entries =
        stateEntries.length >= limit
          ? stateEntries
          : [...readAuditChainTail(getAuditJsonlPath(), limit), ...stateEntries].slice(-limit);
      const summary = formatAuditRecent(entries, limit);
      return {
        step: {
          tool: 'audit_log_recent',
          args: { limit },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${Math.min(entries.length, limit)} bejegyzés`,
        },
        observation: summary,
      };
    }

    if (toolName === 'automations_list') {
      const st = getState();
      const items = [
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
      ];
      const summary = formatAutomations(items);
      return {
        step: {
          tool: 'automations_list',
          args: {},
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${items.length} automatizmus`,
        },
        observation: summary,
      };
    }

    if (toolName === 'plugins_status') {
      const st = getState();
      const summary = formatPluginsStatus(
        (st.platformPlugins || []).map((pl) => ({
          name: pl.name,
          enabled: pl.enabled,
          approvalStatus: pl.approvalStatus,
        })),
        (st.pluginPendingApprovals || []).length
      );
      return {
        step: {
          tool: 'plugins_status',
          args: {},
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: summary.split(':')[1]?.trim().slice(0, 80) || 'plugin állapot',
        },
        observation: summary,
      };
    }

    if (toolName === 'news_headlines') {
      if (!agent.webSearchEnabled)
        throw new Error('Az ágens számára az internetes keresés le van tiltva.');
      const category = normalizeNewsCategory(args.category || args.query);
      const result = await fetchNewsHeadlines(category);
      if (result.ok) {
        return {
          step: {
            tool: 'news_headlines',
            args: { category },
            ok: true,
            sandboxed: isSandboxed,
            outputPreview: `${result.headlines.length} hír (${category})`,
          },
          observation: tagUntrustedContent(
            `news:${category}`,
            `Friss hírek (${category}, RSS-forrásból):\n${formatNewsHeadlines(result)}`
          ),
        };
      }
      // RSS hiba/timeout: web_search tartalék, részleges eredménnyel is.
      const queryByCategory: Record<string, string> = {
        altalanos: 'friss hírek Magyarország ma',
        technologia: 'friss technológia hírek ma',
        gazdasag: 'friss gazdaság hírek Magyarország ma',
        sport: 'friss sport hírek ma',
      };
      const searchRes = await performWebSearch(queryByCategory[category], 6);
      const obs =
        searchRes.results.length > 0
          ? `Hír RSS nem érhető el (${result.error}); web_search részleges eredmény (${searchRes.provider}):\n${searchRes.results
              .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`)
              .join('\n')}`
          : `Hírek nem érhetők el: ${result.error}; web_search sem adott találatot (${searchRes.error || 'nincs találat'}). Hírt nem találok ki.`;
      return {
        step: {
          tool: 'news_headlines',
          args: { category },
          ok: searchRes.results.length > 0,
          sandboxed: isSandboxed,
          outputPreview: `${searchRes.results.length} webes találat (RSS hiba után)`,
        },
        observation: tagUntrustedContent(`news:${category}`, obs),
      };
    }

    if (toolName === 'tippmix_ticket') {
      if (!agent.webSearchEnabled)
        throw new Error('Az ágens számára az internetes keresés le van tiltva.');
      const stakeFt = typeof args.stakeFt === 'number' && args.stakeFt > 0 ? args.stakeFt : 500;
      const minEvents =
        typeof args.minEvents === 'number' && args.minEvents > 0
          ? Math.min(20, Math.floor(args.minEvents))
          : 10;
      const result = await fetchUpcomingMatches();
      if (!result.ok) {
        return {
          step: {
            tool: 'tippmix_ticket',
            args: { stakeFt, minEvents },
            ok: false,
            sandboxed: isSandboxed,
            outputPreview: 'nincs valós meccsadat',
          },
          observation: `Tippmix szelvény nem készíthető: ${result.error}. Kitalált párosítást nem adok meg; próbáld újra később.`,
        };
      }
      const ticket = formatTippmixTicket(result.matches, {
        stakeFt,
        minEvents,
        partialError: result.partialError,
      });
      return {
        step: {
          tool: 'tippmix_ticket',
          args: { stakeFt, minEvents },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${Math.min(result.matches.length, Math.max(minEvents, 12))} esemény valós meccsekből`,
        },
        observation: tagUntrustedContent('tippmix:matches', ticket),
      };
    }

    /** B2: Dynamic User-Registered Runtime Tool Dispatch */
    const cleanDynName = toolName.replace(/^dyn:/, '');
    const dynDef = getState().dynamicTools.find((d) => d.enabled && d.name === cleanDynName);
    if (dynDef) {
      const out = await executeDynamicTool(dynDef, args);
      return {
        step: {
          tool: toolName,
          args,
          ok: out.ok,
          sandboxed: dynDef.kind === 'sandbox_js',
          outputPreview: out.output.slice(0, 180),
        },
        observation: out.output.slice(0, 3500),
      };
    }

    throw new Error(`Ismeretlen eszköz: ${toolName}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      step: {
        tool: toolName,
        args,
        ok: false,
        sandboxed: isSandboxed,
        outputPreview: msg.slice(0, 200),
      },
      observation: formatHonestToolError(toolName, msg),
    };
  }
}
