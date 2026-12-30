// NovaSwarm 0.9.32: beépített MCP csoportok (Gábor szabálya 2026-12-27:
// minden további funkció MCP vagy skill; meglévő funkciók MCP-be/skillbe).
// A csoportok az MCP menüben névvel/leírással látszanak, szerkeszthetők,
// törölhetők, ki/be kapcsolhatók; kikapcsolt csoport eszközei nem élnek.
import type { NovaConfig, DynamicRecord } from "../state/index.js";

export interface BuiltinMcpGroup { id: string; name: string;
  description: string; tools: string[] }
export const BUILTIN_MCP_GROUPS: BuiltinMcpGroup[] = [
  { id: "otthon", name: "otthon",
    description: "Otthon MCP: Home Assistant jelentés/frissítés/kapcsolás, router elemzés és terv, LAN Őrszem.",
    tools: ["ha_status", "ha_list", "ha_switch_named", "ha_updates",
      "ha_update_install", "ha_report", "ha_alerts", "ha_suggestions",
      "router_status", "router_analyze", "router_plan", "router_activity",
      "lan_status"] },
  { id: "bongeszo", name: "bongeszo",
    description: "Böngésző MCP: közös Chromium böngésző megnyitás, olvasás, kattintás, űrlap, képernyőkép, letöltések.",
    tools: ["browser_open", "browser_read", "browser_click", "browser_fill",
      "browser_tabs", "browser_new_tab", "browser_close_tab",
      "browser_switch_tab", "browser_navigate", "browser_find",
      "browser_screenshot_save", "browser_downloads"] },
  { id: "fajlok", name: "fajlok",
    description: "Fájlok MCP: fájllista, olvasás és keresés a Pi home könyvtárában, titokfájlok kihagyva.",
    tools: ["file_list", "file_read", "file_search"] },
  { id: "rendszer", name: "rendszer",
    description: "Rendszer MCP: időjárás, közlekedés, biztonsági jelentés, árfigyelés, cron, emlékeztető, Telegram küldés, webkeresés, felolvasás.",
    tools: ["weather", "transit", "security_report", "price_watch_add",
      "price_watch_check", "cron_add", "cron_list", "reminder_add",
      "telegram_send", "web_search", "host_speak", "set_provider"] },
  { id: "memoria", name: "memoria",
    description: "Memória MCP: tartós memória mentése és keresése magyar szinonimákkal.",
    tools: ["save_memory", "search_memory"] },
  { id: "ugynokok", name: "ugynokok",
    description: "Ügynökök MCP: delegálás, Kanban kártyák, felügyelő-ellenőrzés, dreaming előnézet.",
    tools: ["delegate_to_agent", "kanban_add", "kanban_move",
      "auditor_check", "dreaming_preview"] },
  { id: "email-infrastruktura", name: "email-infrastruktura",
    description: "Cold-Email Ops MCP: infrastruktúra terv, warmup, SPF/DKIM/DMARC/PTR, listaellenőrzés, compliance. Küldés kapuzott.",
    tools: ["cold_email_plan", "email_list_verify"] },
  { id: "trading", name: "trading",
    description: "TradingAgents MCP: quant/news/risk paper elemzés és paper portfólió. Valós kereskedés kapuzott.",
    tools: ["trading_analysis", "paper_trade"] },
  { id: "sales-marketing", name: "sales-marketing",
    description: "Sales+Marketing MCP: 56 alügynök, 9 osztály, 27 modul, workflow és lead minősítés. Külső kapcsolat kapuzott.",
    tools: ["sales_workflow", "lead_score", "growth_status"] },
  { id: "pixel-iroda", name: "pixel-iroda",
    description: "Pixel Iroda MCP: CEO/főnökök/osztályvezetők/alügynökök hierarchiája, emeletek, státusz, eszkaláció.",
    tools: ["pixel_office", "growth_status"] },
  { id: "naptar-helyi", name: "naptar-helyi",
    description: "Helyi naptár MCP: Google naptár események és felvétel a Google MCP mellett, ICS tartalékkal.",
    tools: ["calendar_events", "calendar_add"] },
];
const toolGroup = new Map<string, string>();
for (const g of BUILTIN_MCP_GROUPS) for (const t of g.tools) toolGroup.set(t, g.id);
// Magban maradó eszközök: skill/MCP létrehozás (meta), root/sandbox kapu.
export const CORE_TOOLS = ["create_skill", "list_skills", "create_mcp",
  "run_command", "self_modify", "sandbox_dry_run"];
export const CORE_REASONS: Record<string, string> = {
  auth: "Belépés/jelszó/session: biztonsági mag, nem kapcsolható ki menüből.",
  lockdown: "LOCKDOWN/vészleállító: biztonsági mag.",
  vault: "Titkosított vault és kulcskezelés: biztonsági mag, titok sosem megy MCP-n át.",
  audit: "Hash-lánc audit napló: biztonsági mag.",
  telegramSync: "Telegram–WebUI szinkron és üzenettár: kommunikációs mag.",
  providers: "Modell szolgáltatók/failover/költségkapu: működési mag.",
  skillMcpMeta: "Skill/MCP létrehozás és menükezelés: meta-mag, különben nem lehetne újat felvenni.",
  rootGate: "Root parancs/sandbox/self-modify: host kapu mögötti biztonsági mag.",
  deterministic: "Deterministic parancsértelmezés: a skill/MCP eszközöket hívja, maga a router mag.",
};

export function ensureBuiltinMcpEntries(cfg: NovaConfig) {
  cfg.mcpServers = Array.isArray(cfg.mcpServers) ? cfg.mcpServers : [];
  let changed = false;
  for (const g of BUILTIN_MCP_GROUPS) {
    let e = cfg.mcpServers.find((x) => x.builtin === g.id || x.name === g.name);
    if (!e) {
      e = { name: g.name, builtin: g.id, command: `builtin:${g.id}-mcp`,
        description: g.description, enabled: true, approved: true, auto: false };
      cfg.mcpServers.push(e); changed = true;
    } else {
      if (e.builtin !== g.id) { e.builtin = g.id; changed = true; }
      if (!e.command) { e.command = `builtin:${g.id}-mcp`; changed = true; }
      if (!e.description) { e.description = g.description; changed = true; }
      e.approved = true;
    }
  }
  return changed;
}
export function builtinMcpEnabled(cfg: NovaConfig, id: string) {
  const e = (cfg.mcpServers || []).find((x) => x.builtin === id);
  return !!e && e.enabled !== false;
}
/** Eszközlista szűrése MCP csoportok szerint; mag eszközök maradnak. */
export function gateToolsByMcp<T extends DynamicRecord>(cfg: NovaConfig,
    tools: T[]): T[] {
  return tools.filter((t) => {
    const g = toolGroup.get(String(t.name));
    if (!g) return true; // mag vagy külső MCP eszköz
    return builtinMcpEnabled(cfg, g);
  });
}
export function builtinMcpStatusText(cfg: NovaConfig) {
  const lines = BUILTIN_MCP_GROUPS.map((g) =>
    `- ${g.name}: ${builtinMcpEnabled(cfg, g.id) ? "BE" : "KI"} — ${g.description}`);
  return ["Beépített MCP csoportok (MCP menüben kapcsolható):", ...lines,
    "Magban marad: " + Object.values(CORE_REASONS).join(" ")].join("\n");
}
