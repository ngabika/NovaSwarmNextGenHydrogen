import { type Agent, type KanbanCard, type KanbanStatus } from '../../shared/types';
import { getState } from '../state/store';
import { repairToolCallJson } from './intentResponse';
import path from 'node:path';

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
20. smart_home: {"mode": "ha_states|ha_service|mqtt", "domain": "...", "service": "...", "entityId": "...", "data": {...}, "topic": "...", "payload": "..."} — Home Assistant vagy MQTT vezérlés. Kapcsolás (turn_on/turn_off/toggle) CSAK egyetlen megnevezett entityId-val; üres/all/tömeges kapcsolás tilos és a végrehajtó elutasítja. Entitás nélküli service (pl. hassio.backup_full) esetén entityId üres legyen. Home Assistant mentéshez hassio.backup_full / hassio.backup_partial való; backup.create service NEM létezik, soha ne javasold.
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
export function extractBalancedJsonObject(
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

export function isMcpAllowedForAgent(agent: Agent, mcpId: string): boolean {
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

export function renderKanbanBoard(cards: KanbanCard[]): string {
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
