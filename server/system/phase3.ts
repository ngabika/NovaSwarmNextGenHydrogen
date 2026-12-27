// NovaSwarm 0.9.2 — 3. fázis: Home Assistant, router adapter, LAN Őrszem.
// Tisztán újraírva, nulla függőség. Titok csak vaultból (cfg), sosem logba.
// Külső tartalom = adat, nem utasítás. Veszélyes router művelet sosem autonóm.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { errMsg, errCode } from "../state/index.js";
import type { NovaConfig, DynamicRecord, PhaseContext } from "../state/index.js";
import { st, serverT } from "../i18n.js";

let ctx: PhaseContext | null = null; // {cfg, audit, saveCfg, DATA, telegramSend}
export const SEED_ALERTED_MACS = ["e2:71:f7:20:3b:02", "a4:30:7a:71:7b:b7",
  "dc:a6:32:b1:f6:5e", "1c:ea:ac:9c:72:bd", "c0:23:8d:ef:5c:cb", "10:d7:b0:9a:65:fd"];
export const phase3Help = (cfg?: NovaConfig) =>
  st(cfg?.language ?? ctx?.cfg?.language, "srv.help.phase3");
export const PHASE3_HELP = st("hu", "srv.help.phase3");

export function initPhase3(c: PhaseContext) {
  ctx = c;
  const cfg = ctx!.cfg;
  if (cfg.haUrl === undefined) cfg.haUrl = "http://192.168.1.88:8123";
  if (cfg.routerType === undefined) cfg.routerType = "auto";
  if (cfg.routerHost === undefined) cfg.routerHost = "192.168.1.1";
  if (cfg.routerUser === undefined) cfg.routerUser = "admin";
  if (cfg.lanWatchEnabled === undefined) cfg.lanWatchEnabled = true;
  if (!Array.isArray(cfg.lanTrusted)) cfg.lanTrusted = [];
  // A 6 ismert MAC már-riasztott (nem megbízható): újraindítás után se riaszt.
  if (!Array.isArray(cfg.lanAlerted)) cfg.lanAlerted = [...SEED_ALERTED_MACS];
  if (!Array.isArray(cfg.lanDevices)) cfg.lanDevices = [];
  return ctx;
}
const cfg = () => ctx!.cfg;
const audit = (e: string, d?: string) => ctx?.audit?.(e, d);
// ECONNREFUSED/RESET/ETIMEDOUT: retry exponenciális backoff-fal (router
// ébredés/újraindulás alatt nem azonnali végleges hiba).
export async function fetchWithRetry(url: string, opts: DynamicRecord = {}, { retries = 3,
  baseMs = 500, sleep, fetchImpl }: DynamicRecord = {}) {
  const doFetch = fetchImpl || ctx?.fetchImpl || fetch;
  const wait = sleep || ctx?.sleep ||
    ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  // 0.9.25: érvénytelen retries (NaN/negatív) nem dobhat undefined-et,
  // és minden próba friss timeout-signalt kaphat (signalFactory), különben
  // az első próba AbortSignal.timeout-ja a retry-t is azonnal eldobná.
  const maxRetries = Number.isFinite(Number(retries))
    ? Math.min(10, Math.max(0, Math.floor(Number(retries)))) : 3;
  let lastErr;
  for (let i = 0; i <= maxRetries; i++) {
    try {
      const attemptOpts = typeof opts.signalFactory === "function"
        ? { ...opts, signal: opts.signalFactory() } : opts;
      if (attemptOpts !== opts) delete attemptOpts.signalFactory;
      return await doFetch(url, attemptOpts);
    }
    catch (e) {
      lastErr = e;
      const code = (e as DynamicRecord).cause?.code || errCode(e) || "";
      if (!/ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN/.test(code) || i === maxRetries)
        throw e;
      await wait(baseMs * 2 ** i);
    }
  }
  throw lastErr;
}

// ---- LAN-only ellenőrzés (token/jelszó sosem megy publikus címre) ----
export function isLanHost(host: string) {
  let h = String(host || "").trim().toLowerCase();
  // 0.9.25: host:port is érvényes router-cím (nem szabványos port),
  // de csak érvényes porttal; a záró pont (localhost. / router.local.)
  // FQDN-forma, nem publikus cím.
  const bracketed = h.match(/^\[([^\]]+)\](?::(\d{1,5}))?$/);
  if (bracketed) {
    if (bracketed[2] !== undefined &&
        (Number(bracketed[2]) < 1 || Number(bracketed[2]) > 65535))
      return false;
    h = bracketed[1] ?? "";
  } else if ((h.match(/:/g) || []).length === 1) {
    const [name = "", port = ""] = h.split(":");
    if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535)
      return false;
    h = name;
  }
  h = h.replace(/\.$/, "");
  // 0.9.23: numerikus álcázott címek (010.0.0.1, 134744072) tiltva.
  if (/^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) &&
      h.split(".").some((o) => (o.length > 1 && o.startsWith("0")) ||
        Number(o) > 255)) return false;
  if (["metadata.google.internal", "169.254.169.254", "100.100.100.200"].includes(h))
    return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const [a = 0, b = 0] = h.split(".").map(Number);
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (h.includes(":")) return h === "::1" || /^(fc|fd)/.test(h) || /^fe[89ab]/.test(h);
  // 0.9.23: egyetlen címke (pl. „evil”) nem automatikusan LAN,
  // DNS-rebinding ellen csak localhost és LAN utótag engedélyezett.
  return h === "localhost" ||
    /\.(local|lan|home|home\.arpa|internal)$/.test(h);
}
export function validateLanUrl(raw: string, label = "URL"): DynamicRecord {
  let url;
  try { url = new URL(String(raw || "").trim()); }
  catch { return { error: `${label} érvénytelen.` }; }
  if (!/^https?:$/.test(url.protocol)) return { error: `${label} csak http/https lehet.` };
  if (url.username || url.password) return { error: `${label} nem tartalmazhat hitelesítő adatot.` };
  if (!isLanHost(url.hostname))
    return { error: `${label} csak privát LAN cím lehet (titok nem megy publikus címre): ${url.hostname}` };
  return { base: url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "")) };
}
async function fetchJson(url: string, opts: DynamicRecord = {}, timeoutMs = 8000) {
  const r = await (ctx?.fetchImpl || fetch)(url,
    { ...opts, signal: AbortSignal.timeout(timeoutMs) });
  const data = (await r.json().catch(() => ({}))) as DynamicRecord;
  return { ok: r.ok, status: r.status, data, headers: r.headers };
}

// ================= Home Assistant =================
export function haConfigured() { return !!(cfg().haUrl && cfg().haToken); }
export function haCounts(states: DynamicRecord[]) {
  const by: Record<string, number> = {};
  for (const s of states) {
    const d = String(s.entity_id || "").split(".")[0] || "ismeretlen";
    by[d] = (by[d] || 0) + 1;
  }
  return { total: states.length, byDomain: by };
}
export function formatHaCounts(states: DynamicRecord[]) {
  const { total, byDomain } = haCounts(states);
  const named = ["sensor", "switch", "light"].map((d) => `${d} ${byDomain[d] || 0}`).join(", ");
  const rest = Object.entries(byDomain).filter(([d]) => !["sensor", "switch", "light"].includes(d))
    .sort().map(([d, n]) => `${d} ${n}`).join(", ");
  return `Home Assistant: összesen ${total} entitás (${named}${rest ? `; további: ${rest}` : ""}).`;
}
export function formatHaList(states: DynamicRecord[], domain = "", max = 60) {
  max = Math.min(500, Math.max(1, Math.floor(max) || 60));
  // 0.9.25: hibás (entity_id nélküli) állapot nem dobhat kivételt,
  // a domain szűrő kisbetűsítve, záró pont nélkül értendő.
  const dom = String(domain || "").trim().toLowerCase().replace(/\.$/, "");
  const valid = (states || []).filter((s: DynamicRecord) =>
    typeof s?.entity_id === "string" && s.entity_id.includes("."));
  const list = dom ? valid.filter((s: DynamicRecord) =>
    s.entity_id.toLowerCase().startsWith(dom + ".")) : valid;
  const lines = list.slice(0, max).map((s: DynamicRecord) => {
    const f = s.attributes?.friendly_name;
    return `- ${s.entity_id}: ${s.state}${f ? ` (${f})` : ""}`;
  });
  return [`Home Assistant entitások${dom ? ` (${dom})` : ""}: ${list.length} db` +
    (list.length > max ? `, az első ${max}:` : ":"), ...lines].join("\n");
}
// Kapcsolás őr: csak egyetlen megnevezett entitás. Bulk/névtelen/wildcard tilos.
const BULK_RE = /^(all|\*|minden|mindet|összes|osszes|mindenki|everything)$/i;
export function validateHaSwitch(entityId: string, extra: DynamicRecord = {}) {
  for (const k of ["area_id", "device_id", "label_id", "floor_id"])
    if (extra[k]) return `Tömeges célzás (${k}) nem engedélyezett; egyetlen megnevezett entitás kell.`;
  const e = String(entityId || "").trim().toLowerCase();
  if (!e || BULK_RE.test(e) || e.includes(",") || e.includes("*") || e === "group.all")
    return "Kapcsolás csak egyetlen megnevezett entitásra engedélyezett; tömeges/névtelen kapcsolást nem hajtok végre.";
  if (!/^[a-z][a-z0-9_]*\.[a-z0-9_]+$/.test(e))
    return `Érvénytelen entity_id: ${e}. Pontos formátum kell, pl. switch.konyha.`;
  return null;
}
export function resolveHaEntity(states: DynamicRecord[], name: string): DynamicRecord {
  // Magyar ragozás tűrése: névelő és tárgyrag (-t) levágása, hogy
  // „kapcsold fel a konyha kapcsolót” is a Konyha kapcsolóra találjon.
  const rawQ = String(name || "").trim().toLowerCase().replace(/^(a|az)\s+/, "");
  const valid = (states || []).filter((s: DynamicRecord) =>
    typeof s?.entity_id === "string");
  // 0.9.23: tárgyrag csak akkor vágódik, ha eredetiben nincs találat
  // (pl. „light” név vége nem rag). 0.9.25: a magyar tárgyrag a szóvégi
  // a/e hangot megnyújtja (lámpa→lámpát, mese→mesét), ezért a levágott
  // alak á→a / é→e végű változata is jelölt.
  const noT = rawQ.replace(/t$/, "");
  const variants = [...new Set([rawQ, noT,
    noT.replace(/á$/, "a").replace(/é$/, "e")])].filter(Boolean);
  const q = variants[0] ?? "";
  if (!q || BULK_RE.test(q)) return { error: validateHaSwitch(q) };
  const exact = valid.filter((s: DynamicRecord) => variants.some((v) =>
    s.entity_id.toLowerCase() === v ||
    String(s.attributes?.friendly_name || "").toLowerCase() === v));
  if (exact.length === 1) return { entity: exact[0] };
  if (exact.length > 1) return { error: `Több entitás is erre a névre hallgat: ${exact.map((s: DynamicRecord) => s.entity_id).join(", ")}. Pontos entity_id kell.` };
  const part = valid.filter((s: DynamicRecord) => variants.some((v) =>
    s.entity_id.toLowerCase().includes(v) ||
    String(s.attributes?.friendly_name || "").toLowerCase().includes(v)));
  if (part.length === 1) return { entity: part[0] };
  if (part.length > 1) return { error: `Nem egyértelmű: ${part.slice(0, 8).map((s: DynamicRecord) => s.entity_id).join(", ")}. Pontos nevet/entity_id-t adj.` };
  return { error: `Nem találtam ilyen HA entitást: ${name}` };
}
async function haStates() {
  if (!cfg().haToken)
    throw new Error("Home Assistant token nincs megadva a beállításokban (vault). Add meg a felületen, utána olvasok.");
  const v = validateLanUrl(cfg().haUrl ?? "", "Home Assistant URL");
  if (v.error) throw new Error(v.error);
  const r = await fetchJson(`${v.base}/api/states`,
    { headers: { authorization: `Bearer ${cfg().haToken}` } });
  if (!r.ok) throw new Error(`Home Assistant hiba ${r.status}`);
  if (!Array.isArray(r.data)) throw new Error("Home Assistant: váratlan válasz");
  return r.data;
}
// 0.9.16 HA jelentés: nem csak darabszám — elérhetetlen entitások,
// frissítések, alacsony akkumulátor, bekapcsolt kapcsolók/lámpák.
export function formatHaReport(states: DynamicRecord[]): string {
  const { total, byDomain } = haCounts(states);
  const unavail = states.filter((x) => x.state === "unavailable");
  const unknown = states.filter((x) => x.state === "unknown");
  const on = states.filter((x) =>
    /^(switch|light|fan)\./.test(x.entity_id) && x.state === "on");
  const lowBatt = states.filter((x) => {
    const dc = x.attributes?.device_class;
    const n = Number(x.state);
    return dc === "battery" && Number.isFinite(n) && n <= 20;
  });
  const lines = [
    `Home Assistant jelentés: ${total} entitás ` +
      `(${Object.entries(byDomain).sort().map(([d, n]) => `${d} ${n}`).join(", ")}).`,
    formatHaUpdates(states),
    unavail.length
      ? `⚠️ Elérhetetlen: ${unavail.length} db — ` +
        unavail.slice(0, 12).map((x) => x.entity_id).join(", ") +
        (unavail.length > 12 ? ` … (+${unavail.length - 12})` : "")
      : "✅ Nincs elérhetetlen entitás.",
    ...(unknown.length
      ? [`Ismeretlen állapotú: ${unknown.length} db (jellemzően kikapcsolt telefon/tablet szenzorai).`]
      : []),
    on.length
      ? `Bekapcsolva (${on.length}): ` +
        on.slice(0, 12).map((x) =>
          x.attributes?.friendly_name || x.entity_id).join(", ")
      : "Nincs bekapcsolt kapcsoló/lámpa/ventilátor.",
  ];
  if (lowBatt.length)
    lines.push("🪫 Alacsony akku (≤20%): " + lowBatt.slice(0, 12).map((x) =>
      `${x.attributes?.friendly_name || x.entity_id} ${x.state}%`).join(", "));
  return lines.join("\n");
}
export async function haReportText() {
  if (!cfg().haToken)
    return "Home Assistant: token nincs megadva (vault üres), jelentést nem tudok készíteni.";
  const states = await haStates();
  audit("ha.report", `${states.length} entitás`);
  return formatHaReport(states);
}
export async function haStatusText() {
  if (!cfg().haToken)
    return "Home Assistant: token nincs megadva (vault üres). Add meg a felület Beállítások → Home Assistant részén; addig nem tudok olvasni, állapotot nem találok ki.";
  const states = await haStates();
  audit("ha.read", `${states.length} entitás`);
  return formatHaCounts(states);
}
export async function haSwitch(name: string, on: boolean, source = "chat") {
  if (cfg().lockdown) return "LOCKDOWN BE: HA kapcsolás letiltva. Feloldás: /unlock";
  const states = await haStates();
  const { entity, error } = resolveHaEntity(states, name);
  if (error) { audit("ha.switch.rejected", String(name).slice(0, 60)); return error; }
  const guard = validateHaSwitch(entity.entity_id);
  if (guard) { audit("ha.switch.rejected", entity.entity_id); return guard; }
  const domain = entity.entity_id.split(".")[0];
  if (!["switch", "light", "input_boolean", "fan"].includes(domain))
    return `A(z) ${entity.entity_id} (${domain}) nem kapcsolható típus (switch/light/input_boolean/fan lehet).`;
  const v = validateLanUrl(cfg().haUrl ?? "", "Home Assistant URL");
  const r = await fetchJson(`${v.base}/api/services/${domain}/turn_${on ? "on" : "off"}`,
    { method: "POST", headers: { authorization: `Bearer ${cfg().haToken}`,
      "content-type": "application/json" },
      body: JSON.stringify({ entity_id: entity.entity_id }) });
  if (!r.ok) { audit("ha.switch.fail", entity.entity_id);
    return `HA kapcsolás sikertelen (${r.status}): ${entity.entity_id}`; }
  audit("ha.switch", `${entity.entity_id} ${on ? "BE" : "KI"} (${source})`);
  // Readback: tényleges állapot visszaolvasása. 0.9.25: sikertelen
  // visszaolvasásnál nem állítjuk, hogy a kapcsolás megtörtént.
  let state = "";
  try {
    const s = await fetchJson(`${v.base}/api/states/${entity.entity_id}`,
      { headers: { authorization: `Bearer ${cfg().haToken}` } });
    if (s.ok && typeof s.data?.state === "string") state = s.data.state;
  } catch {}
  const expected = on ? "on" : "off";
  if (!state)
    return `⚠️ ${entity.entity_id} kapcsolási parancs elküldve (${on ? "BE" : "KI"}), de a visszaolvasás nem sikerült — a tényleges állapotot nem tudtam ellenőrizni.`;
  return state === expected
    ? `${entity.entity_id} kapcsolva ${on ? "BE" : "KI"}; visszaolvasott állapot: ${state}.`
    : `⚠️ ${entity.entity_id} kapcsolási parancs elküldve (${on ? "BE" : "KI"}), de visszaolvasott állapot: ${state} — még nem állt át vagy nem sikerült.`;
}

// ---- Home Assistant frissítések (update.* entitások) ----
// Az update entitás state=on: elérhető frissítés; telepítés a HA REST
// update.install szolgáltatásával történik a HA gépen (192.168.1.88),
// sosem helyi `ha` CLI-vel a Pi-n (ott nincs ilyen parancs).
export function haUpdateEntities(states: DynamicRecord[]) {
  return states.filter((s: DynamicRecord) =>
    String(s.entity_id || "").startsWith("update."));
}
export function formatHaUpdates(states: DynamicRecord[]) {
  const all = haUpdateEntities(states);
  const avail = all.filter((s: DynamicRecord) => s.state === "on");
  if (!avail.length)
    return `Home Assistant: nincs elérhető frissítés (${all.length} update entitás, mind naprakész).`;
  const lines = avail.map((s: DynamicRecord) => {
    const a = s.attributes || {};
    return `- ${a.title || a.friendly_name || s.entity_id}: ` +
      `${a.installed_version ?? "?"} → ${a.latest_version ?? "?"}` +
      (a.in_progress ? " (telepítés folyamatban)" : "");
  });
  return [`Home Assistant: ${avail.length} elérhető frissítés ` +
    `(${all.length} update entitásból):`, ...lines,
    "Telepítés: „frissíts mindent” vagy ha_update_install eszköz."].join("\n");
}
export async function haUpdatesText() {
  if (!cfg().haToken)
    return "Home Assistant: token nincs megadva (vault üres), frissítést nem tudok ellenőrizni.";
  const states = await haStates();
  audit("ha.updates.read",
    `${haUpdateEntities(states).filter((s: DynamicRecord) => s.state === "on").length} elérhető`);
  return formatHaUpdates(states);
}
const HA_CORE_UPDATE_RE =
  /home_assistant_(core|supervisor|operating_system)_update/;
export async function haUpdateInstall(target = "all", source = "chat") {
  if (cfg().lockdown) return "LOCKDOWN BE: HA frissítés letiltva. Feloldás: /unlock";
  const states = await haStates();
  const all = haUpdateEntities(states);
  const q = String(target || "all").trim().toLowerCase();
  let todo: DynamicRecord[];
  if (/^(all|minden|mindet|összes|osszes|everything)$/.test(q)) {
    todo = all.filter((s: DynamicRecord) =>
      s.state === "on" && !s.attributes?.in_progress);
    // Core/Supervisor/OS utoljára: újraindulásuk megszakíthatja a többit.
    todo.sort((a: DynamicRecord, b: DynamicRecord) =>
      Number(HA_CORE_UPDATE_RE.test(a.entity_id)) -
      Number(HA_CORE_UPDATE_RE.test(b.entity_id)));
  } else {
    const { entity, error } = resolveHaEntity(states, q);
    if (error) return error;
    if (!String(entity.entity_id).startsWith("update."))
      return `A(z) ${entity.entity_id} nem update entitás, frissíteni nem tudom.`;
    if (entity.state !== "on")
      return `${entity.entity_id}: nincs elérhető frissítés ` +
        `(${entity.attributes?.installed_version ?? "?"} naprakész).`;
    if (entity.attributes?.in_progress)
      return `${entity.entity_id}: telepítés már folyamatban.`;
    todo = [entity];
  }
  if (!todo.length)
    return "Home Assistant: nincs telepíthető frissítés, minden naprakész.";
  const v = validateLanUrl(cfg().haUrl ?? "", "Home Assistant URL");
  const results: string[] = [];
  for (const e of todo) {
    const a = e.attributes || {};
    const body: DynamicRecord = { entity_id: e.entity_id };
    if (HA_CORE_UPDATE_RE.test(e.entity_id)) body.backup = true;
    try {
      // A HA update.install hívás a telepítés végéig blokkolhat; rövid
      // timeout + visszaolvasás: ha in_progress, az indulás bizonyított,
      // a kliens-oldali abort a HA-oldali telepítést nem állítja le.
      const r = await fetchJson(`${v.base}/api/services/update/install`,
        { method: "POST", headers: { authorization: `Bearer ${cfg().haToken}`,
          "content-type": "application/json" }, body: JSON.stringify(body) },
        15000);
      if (!r.ok) {
        audit("ha.update.fail", `${e.entity_id} ${r.status}`);
        results.push(`- ${a.title || e.entity_id}: sikertelen (HA hiba ${r.status})`);
        continue;
      }
      audit("ha.update.install", `${e.entity_id} ${a.installed_version ?? "?"}->${a.latest_version ?? "?"} (${source})`);
      results.push(`- ${a.title || e.entity_id}: telepítés elindítva ` +
        `(${a.installed_version ?? "?"} → ${a.latest_version ?? "?"})`);
    } catch (err) {
      let started = false;
      try {
        const now = haUpdateEntities(await haStates())
          .find((s: DynamicRecord) => s.entity_id === e.entity_id);
        started = !!(now?.attributes?.in_progress || now?.state === "off");
      } catch {}
      if (started) {
        audit("ha.update.install", `${e.entity_id} ${a.installed_version ?? "?"}->${a.latest_version ?? "?"} (${source}, timeout után visszaolvasva)`);
        results.push(`- ${a.title || e.entity_id}: telepítés elindítva, folyamatban ` +
          `(${a.installed_version ?? "?"} → ${a.latest_version ?? "?"})`);
      } else {
        audit("ha.update.fail", `${e.entity_id} ${errMsg(err)}`);
        results.push(`- ${a.title || e.entity_id}: sikertelen (${errMsg(err)})`);
      }
    }
  }
  // Readback: tényleges in_progress/állapot visszaolvasása.
  let after = "";
  try {
    const now = haUpdateEntities(await haStates());
    const running = now.filter((s: DynamicRecord) => s.attributes?.in_progress)
      .map((s: DynamicRecord) => s.entity_id);
    const still = now.filter((s: DynamicRecord) => s.state === "on").length;
    after = `\nVisszaolvasva: ${running.length ? `települ: ${running.join(", ")}` : "telepítés nem fut már"}; ` +
      `elérhető frissítés még: ${still}. A Core frissítés a HA újraindulásával járhat.`;
  } catch { after = "\nVisszaolvasás nem sikerült (HA esetleg újraindul frissítés miatt)."; }
  return [`Home Assistant frissítés (${todo.length} db):`, ...results].join("\n") + after;
}

// ================= Router adapterek =================
export const ROUTER_TYPES = ["auto", "sagemcom", "openwrt", "unifi", "mikrotik", "generic"];
export function detectRouterType(text = "", headers = "") {
  const s = `${headers}\n${text}`.toLowerCase();
  if (/sagemcom|fast ?5670|f@st|xmo/.test(s)) return "sagemcom";
  if (/openwrt|luci/.test(s)) return "openwrt";
  if (/unifi|ubiquiti|udm|usg/.test(s)) return "unifi";
  if (/mikrotik|routeros/.test(s)) return "mikrotik";
  return "generic";
}
// Veszélyes művelet sosem autonóm, bármely adapteren. 0.9.25: a rövid
// angol szavak szóhatárral illeszkednek („preset”/„wlan” nem veszélyes),
// viszont a DNS/DHCP/tűzfal/UPnP/jelszó/SSH/VPN/NAT módosítás is az.
export const DANGEROUS_ROUTER_RE =
  /\b(firmware|factory|reset|pppoe|wan|dmz|reboot|dns|dhcp|upnp|ssh|telnet|vpn|nat|vlan|bridge|password|admin|firewall)\b|gyári vissza|remote.?access|távoli elérés|port.?forward|újraindít|tűzfal|jelszó|portnyitás/i;
export function validateRouterWrite(action: string, opts: DynamicRecord = {}) {
  if (!String(action || "").trim())
    return "Üres router művelet nem hajtható végre.";
  if (DANGEROUS_ROUTER_RE.test(String(action || "")))
    return `Veszélyes router művelet (${action}) sosem autonóm; ezt Gábor hagyja jóvá kézzel.`;
  if (!isLanHost(opts.host || cfg().routerHost || ""))
    return "Router csak LAN címen érhető el.";
  return null;
}
// --- Sagemcom XMO (javított parser) ---
export const XMO_NO_ERR = 16777239, XMO_MAX_SESSION = 16777226;
export function parseXmoError(data: DynamicRecord): DynamicRecord {
  const nested = data?.reply?.actions?.find((a: DynamicRecord) => a?.error?.description &&
    !/XMO_(REQUEST_)?NO_ERR/i.test(a.error.description))?.error;
  const e = nested || data?.reply?.error || data?.error || {};
  const code = Number(e.code ?? e.errorCode ?? NaN);
  const desc = String(e.description || e.desc || "");
  if (code === XMO_NO_ERR || /XMO_(REQUEST_)?NO_ERR|^Ok$/i.test(desc))
    return { ok: true, code, desc };
  if (code === XMO_MAX_SESSION || /MAX_SESSION/i.test(desc))
    return { ok: false, maxSession: true, code, desc };
  if (!desc && Number.isNaN(code)) return { ok: true, code, desc }; // nincs hibamező
  return { ok: false, code, desc };
}
export function xmoParams(data: DynamicRecord, index = 0) {
  return data?.reply?.actions?.[index]?.callbacks?.[0]?.parameters || {};
}
const sha512 = (s: string) => crypto.createHash("sha512").update(String(s), "utf8").digest("hex");
export function sagemcomAuthKey(username: string, password: string, serverNonce: string, requestId: string | number, cnonce: string | number) {
  const credential = sha512(`${username}:${serverNonce}:${sha512(password)}`);
  return sha512(`${credential}:${requestId}:${cnonce}:JSON:/cgi/json-req`);
}
// XMO munkamenet: logIn (callbacks[0].parameters id+nonce), max-session esetén
// egyszeri várakozás+újrapróba, végén mindig tiszta logOut.
export async function sagemcomSession(host: string, username: string, password: string, actions: DynamicRecord[], opts: DynamicRecord = {}) {
  if (!isLanHost(host)) throw new Error("Router csak LAN címen érhető el.");
  const base = `http://${host}/cgi/json-req`;
  // Valós GUI 2.1 folyamat: form-encoded req=, session-id kezdetben "0",
  // logIn után reply.auth.token megy auth-key-ként (jwt-auth), cnonce szám.
  let requestId = -1, sessionId = "0", nonce = "", authToken = "";
  const send = async (acts: DynamicRecord[], priority = false) => {
    requestId++;
    const cnonce = crypto.randomInt(0, 4294967295);
    const credential = sha512(`${username}:${nonce}:${sha512(password)}`);
    const payload = { request: { id: requestId, "session-id": sessionId, priority,
      actions: acts, cnonce,
      "auth-key": authToken || sha512(`${credential}:${requestId}:${cnonce}:JSON:/cgi/json-req`) } };
    let r;
    try { r = await fetchWithRetry(base, { method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        accept: "application/json", "x-requested-with": "XMLHttpRequest",
        referer: `http://${host}/2.1/gui/login/` },
      body: `req=${encodeURIComponent(JSON.stringify(payload))}`,
      // 0.9.25: próbánként friss timeout (retry ne örökölje az abortot).
      signalFactory: () => AbortSignal.timeout(opts.timeoutMs || 10000) },
      { retries: opts.retries ?? 3, baseMs: opts.retryBaseMs ?? 500,
        sleep: opts.sleep, fetchImpl: opts.fetchImpl }); }
    catch (e) { throw new Error(`Sagemcom kapcsolat hiba: ${(e as DynamicRecord).cause?.code || errMsg(e)}`); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Sagemcom HTTP ${r.status}`);
    if (data?.reply?.auth?.token) authToken = data.reply.auth.token;
    return data;
  };
  const login = async (): Promise<DynamicRecord> => {
    const data = await send([{ id: 0, method: "logIn", parameters:
      { user: username, persistent: "true", "session-options":
        { nss: [{ name: "gtw", uri: "http://sagemcom.com/gateway-data" }],
          "context-flags": { "get-content-name": true, "local-time": true },
          "capability-depth": 2,
          "capability-flags": { name: true, "default-value": false, restriction: true, description: false },
          "time-format": "ISO_8601", "jwt-auth": "true" } } }], true);
    const err = parseXmoError(data), p = xmoParams(data);
    if (err.ok && p.id !== undefined && p.id !== "0" && p.id !== 0) {
      sessionId = p.id; nonce = p.nonce || ""; return { ok: true }; }
    return { ok: false, ...err };
  };
  let li = await login();
  if (!li.ok && li.maxSession) { // egyszeri várakozás + újrapróba
    audit("router.xmo.maxsession", "várakozás+újrapróba");
    await new Promise((r) => setTimeout(r, opts.maxSessionWaitMs ?? 60000));
    li = await login();
  }
  if (!li.ok) throw new Error(`Sagemcom logIn hiba: ${li.desc || li.code || "ismeretlen"}`);
  try {
    // A Fast5670AX firmware több getValue akciót egy kérésben üres
    // JSON-nal dob el (élesben mérve 2026-12-27); áganként külön
    // kérés ugyanabban a munkamenetben, válaszok összefűzve.
    if (actions.length > 1) {
      const merged: DynamicRecord[] = [];
      let last: DynamicRecord = {};
      for (const act of actions) {
        const d = await send([act]);
        const e = parseXmoError(d);
        // Ágankénti hiba (pl. XMO_UNKNOWN_PATH_ERR) ne vigye el az
        // egész elemzést: a hibás ág őszintén jelölve kerül be.
        if (!e.ok || !(d?.reply?.actions || []).length) {
          merged.push({ id: act.id, error: { description:
            e.desc || "üres válasz" }, callbacks: [] });
          if (d?.reply) last = d;
          continue;
        }
        // 0.9.25: áganként pontosan egy válasz kerül a listába (id
        // alapján, vagy az első), különben a több akciós válasz
        // eltolná a következő ágak xpath-hozzárendelését.
        const acts = d?.reply?.actions || [];
        merged.push(acts.find((a: DynamicRecord) => a?.id === act.id) ??
          acts[0]);
        last = d;
      }
      if (last.reply) last.reply.actions = merged;
      return last;
    }
    const data = await send(actions);
    const err = parseXmoError(data);
    if (!err.ok) throw new Error(`Sagemcom XMO hiba: ${err.desc || err.code}`);
    return data;
  } finally {
    try { await send([{ id: 0, method: "logOut" }]); } catch {} // tiszta logOut
  }
}
export async function routerReadStatus() {
  const host = cfg().routerHost || "192.168.1.1";
  if (!isLanHost(host)) return "Router: csak LAN cím engedélyezett.";
  let type = cfg().routerType || "auto";
  if (type === "auto") {
    try {
      const r = await fetchWithRetry(`http://${host}/`,
        { signal: AbortSignal.timeout(5000), redirect: "manual" });
      const text = await r.text().catch(() => "");
      type = detectRouterType(text.slice(0, 4000),
        [...r.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n"));
    } catch { type = "generic"; }
  }
  const hasPw = !!cfg().routerPassword;
  if (type === "sagemcom" && hasPw) {
    const data = await sagemcomSession(host, String(cfg().routerUser || "admin").trim(),
      String(cfg().routerPassword ?? "").trim(),
      [{ id: 0, method: "getValue", xpath: "Device/DeviceInfo", options: {} }]);
    const raw = xmoParams(data, 0).value || {};
    const info = raw.DeviceInfo || raw.device_info || raw;
    const hostCount = null; // Hosts xpath üres választ ad ezen a firmware-en
    const model = info.ModelName || info.ModelNumber || info.ProductClass,
      fw = info.SoftwareVersion, up = info.UpTime ?? info.Uptime;
    audit("router.read", `sagemcom ${host}`);
    return `Router (${host}, sagemcom, csak olvasás): modell ${model ?? "?"}, firmware ${fw ?? "?"}, uptime ${up ?? "?"} mp${hostCount !== null ? `, hostok ${hostCount}` : ""}. Beállítást nem módosítottam.`;
  }
  audit("router.read", `${type} ${host} jelszó=${hasPw ? "beállítva" : "nincs"}`);
  return `Router (${host}): típus ${type}, jelszó ${hasPw ? "beállítva (vault)" : "nincs megadva"}. ` +
    (hasPw ? "Olvasás fixture/adapter úton; éles beállítást nem módosítok."
           : "Add meg a jelszót a felületen az olvasáshoz.");
}
// ---- Teljes router-elemzés (0.9.13): belépés a vaultban tárolt
// felhasználóval/jelszóval, minden releváns XMO ág olvasása, titkok
// redaktálva, prioritásos módosítási javaslatokkal. Csak olvasás:
// beállítást sosem módosít, alkalmazás Gábor döntésére vár.
export const ROUTER_ANALYZE_XPATHS = [
  "Device/DeviceInfo", "Device/WiFi/Radios", "Device/WiFi/SSIDs",
  "Device/WiFi/AccessPoints", "Device/DHCPv4/Server", "Device/DNS",
  "Device/NAT", "Device/Firewall",
  "Device/ManagementServer", "Device/UserInterface", "Device/IP", "Device/Hosts",
  "Device/Services", "Device/Ethernet",
];
// 0.9.25: WPAKey/SecurityKey/WEPKey/NetworkKey is titok — a „key”
// bármely kulcsnévben redaktál (túl-redaktálás biztonságosabb a szivárgásnál).
const SECRET_KEY_RE = /password|passwd|passphrase|psk|secret|pre.?shared|key|wps.?pin|^pin$|credential|token/i;
export function redactRouterData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactRouterData);
  if (value && typeof value === "object") {
    const out: DynamicRecord = {};
    for (const [k, v] of Object.entries(value as DynamicRecord))
      out[k] = SECRET_KEY_RE.test(k) && v !== "" && v != null
        ? "[redaktálva]" : redactRouterData(v);
    return out;
  }
  return value;
}
// Érdekes mezők lapos listája egy XMO ágból (kulcs=érték sorok).
const INTERESTING_RE = /enable|status|channel|bandwidth|width|standard|mode|security|encryption|wpa|wps|ssid|name|version|model|uptime|address|mask|gateway|dns|pool|min|max|lease|upnp|remote|firewall|level|frequency|band|power|noise|client|host|interface|type|protocol|mtu|isolation|broadcast|hidden|auto|dfs|radar|mfp|rekey|wmm|uapsd|beacon|guard|short|long|preamble|aggregation|beam|mu.?mimo|ofdma|twt|bss|roaming|fast.?transition/i;
export function flattenRouterBranch(value: unknown, prefix = "",
    rows: string[] = [], depth = 0): string[] {
  if (rows.length > 220 || depth > 7) return rows;
  if (Array.isArray(value)) {
    value.slice(0, 24).forEach((v, i) =>
      flattenRouterBranch(v, `${prefix}[${i}]`, rows, depth + 1));
    return rows;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as DynamicRecord)) {
      // 0.9.25: a sor-korlát a cikluson belül is érvényes (egy lapos,
      // sokmezős ág sem termelhet korlátlan kimenetet).
      if (rows.length > 220) return rows;
      const p = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object") flattenRouterBranch(v, p, rows, depth + 1);
      else if ((INTERESTING_RE.test(k) || v === "[redaktálva]") && v !== "" && v != null)
        rows.push(`${p}=${String(v).slice(0, 90)}`);
    }
    return rows;
  }
  if (prefix && value !== "" && value != null)
    rows.push(`${prefix}=${String(value).slice(0, 90)}`);
  return rows;
}
export function routerRecommendations(allText: string): string[] {
  // 0.9.25: képesség-mezők (…Supported/…Capable) nem jelenlegi beállítás:
  // „UPnPSupported=true” vagy „EncryptionModesSupported=TKIP,AES” nem
  // jelent bekapcsolt UPnP-t / engedélyezett TKIP-et.
  const t = String(allText || "").split("\n")
    .filter((ln) => !/(supported|capable|capability)[^=\n]*=/i.test(ln))
    .join("\n");
  const low = t.toLowerCase(), rec: string[] = [];
  const has = (re: RegExp) => re.test(t);
  if (/tkip/i.test(t))
    rec.push("🔴 P1 Titkosítás: TKIP is engedélyezett → WPA2-Personal + AES only (vagy WPA3 transition, ha minden kliens bírja). Indok: TKIP elavult, lassítja is a Wi-Fi-t. Kockázat: nagyon régi kliens kieshet; Wi-Fi jelszó nem változik.");
  else if (/wpa-?wpa2|wpa2?-personal/i.test(t) && !/wpa3/i.test(t))
    rec.push("🟡 P2 Titkosítás: WPA2 rendben van; WPA3 transition akkor, ha minden kliens támogatja. Kockázat: régi eszközök csatlakozása.");
  // 0.9.25: a WPS mód-mező (ConfigMethodsEnabled=PushButton) önmagában,
  // kikapcsolt WPS mellett nem riasztás; engedélyező mező kell hozzá.
  if (/wps[^=\n]*(enable|enabled|status)[^=\n]*=(true|1|enabled)/i.test(t) ||
      (/configmethods[^=\n]*=.*pushbutton/i.test(t) &&
        !/wps[^=\n]*(enable|enabled)[^=\n]*=(false|0|disabled)/i.test(t) &&
        /wps[^=\n]*=(true|1|enabled)/i.test(t)))
    rec.push("🔴 P1 WPS be van kapcsolva → kapcsold ki mindkét sávon. Indok: felesleges támadási felület, PIN-es WPS különösen gyenge. Kockázat: új eszköz csak jelszóval csatlakozik.");
  if (/autochannel[^=\n]*=(true|1)/i.test(t))
    rec.push("🟡 P2 AutoChannel be → rögzített csatorna (2,4 GHz: 1/6/11 közül a legkevésbé terhelt, 5 GHz: DFS-mentes vagy bevált csatorna). Indok: az automata váltás ledobhatja a klienseket és kiszámíthatatlan. Kockázat: alkalmazáskor rövid Wi-Fi kiesés.");
  if (/operatingstandards?[^=\n]*=[^\n]*\bb\b/i.test(t) ||
      /standards?[^=\n]*=[^\n]*802\.11b/i.test(t))
    rec.push("🟡 P2 Régi 802.11b mód engedélyezett → g/n/ax (2,4 GHz). Indok: a b mód lassítja az egész cellát. Kockázat: csak b-t tudó ősi eszköz nem csatlakozik.");
  if (/channelwidth[^=\n]*=(auto|40|80\/40)/i.test(t))
    rec.push("🟡 P2 Csatornaszélesség AUTO → 2,4 GHz-en fix 20 MHz, 5 GHz-en explicit 80 MHz. Indok: 2,4 GHz-en a 40 MHz interferenciát okoz, 5 GHz-en a fix 80 kiszámítható. Kockázat: alkalmazáskor rövid kiesés.");
  if (/upnp[^=\n]*=(true|1|enabled)/i.test(t))
    rec.push("🔴 P1 UPnP be → kapcsold ki, ha nincs rá konkrét szükség. Indok: alkalmazások kérdezés nélkül nyithatnak portot befelé. Kockázat: egyes játékok/kamerák kézi portnyitást igényelhetnek.");
  if (/remote(access|management)?[^=\n]*=(true|1|enabled)/i.test(t))
    rec.push("🔴 P1 Távoli elérés be → kapcsold ki (vagy csak VPN mögül). Indok: admin felület internet felől felesleges kockázat. Kockázat: kívülről nem éred el a routert.");
  if (/(guest|hotspot|telekom)[^\n]*enable[^=\n]*=(true|1)/i.test(t) ||
      /ssid[^=\n]*=(telekom|guest|vendég)/i.test(t))
    rec.push("🟡 P2 Vendég/Hotspot SSID aktív → ha nem használod, kapcsold ki. Indok: felesleges rádiós terhelés és felület. Kockázat: vendégek nem tudnak arra csatlakozni.");
  if (/firewall[^=\n]*=(off|disabled|low|0|false)/i.test(t))
    rec.push("🔴 P1 Tűzfal ki/alacsony → legalább közepes/alapértelmezett szint. Indok: bejövő védelem. Kockázat: ritkán szolgáltatásokat érinthet.");
  if (!rec.length)
    rec.push("🟢 A kiolvasott beállítások alapján nincs sürgős módosítási javaslat; a jelenlegi állapot rendben lévőnek látszik.");
  rec.push("ℹ️ Firmware: frissítést csak szolgáltatói/gyártói forrásból, kézzel jóváhagyva telepíts; automatikusan nem módosítok semmit.");
  return rec;
}
export function formatRouterAnalysis(branches: DynamicRecord): string {
  const sections: string[] = [], allRows: string[] = [];
  for (const [xpath, raw] of Object.entries(branches)) {
    const rows = flattenRouterBranch(redactRouterData(raw));
    allRows.push(...rows);
    const hiba = (raw as DynamicRecord)?.hiba;
    sections.push(`— ${xpath} (${rows.length} mező)\n` +
      (rows.length ? rows.slice(0, 60).join("\n")
        : hiba ? `(hiba: ${hiba})` : "(nincs kiolvasható mező)"));
  }
  return "Router teljes elemzés (beléptem, csak olvasás, semmit nem módosítottam):\n\n" +
    "JELENLEGI BEÁLLÍTÁSOK:\n" + sections.join("\n\n") +
    "\n\nMÓDOSÍTÁSI JAVASLATOK (prioritással, alkalmazás csak Gábor döntésére):\n" +
    routerRecommendations(allRows.join("\n")).join("\n");
}
// 0.9.16 router változásfigyelés: minden sikeres elemzés pillanatképet
// ment (redaktált mezők), a következő elemzés jelzi a változásokat.
export function routerSnapshotRows(branches: DynamicRecord): string[] {
  const rows: string[] = [];
  for (const [xpath, raw] of Object.entries(branches))
    for (const r of flattenRouterBranch(redactRouterData(raw)))
      rows.push(`${xpath} ${r}`);
  return rows.sort();
}
export function diffRouterRows(before: string[], after: string[]): string[] {
  const b = new Map(before.map((r) => [r.split("=")[0], r]));
  const a = new Map(after.map((r) => [r.split("=")[0], r]));
  const out: string[] = [];
  for (const [k, v] of a) {
    if (!b.has(k)) out.push(`+ új: ${v}`);
    else if (b.get(k) !== v) out.push(`~ ${k}: ${b.get(k)?.split("=").slice(1).join("=")} → ${v.split("=").slice(1).join("=")}`);
  }
  for (const [k, v] of b) if (!a.has(k)) out.push(`- eltűnt: ${v}`);
  return out.slice(0, 40);
}
function routerSnapshotDiff(branches: DynamicRecord): string {
  try {
    const file = path.join(ctx?.DATA || ".", "router-snapshot.json");
    const rows = routerSnapshotRows(branches);
    // 0.9.25: üres (minden ág hibás) elemzés nem írhatja felül a jó
    // pillanatképet, különben a változásfigyelés némán újraindul.
    if (!rows.length)
      return "\n\nVÁLTOZÁSFIGYELÉS: az elemzés nem adott kiolvasható mezőt, a korábbi pillanatképet megtartottam.";
    let prev: DynamicRecord | null = null;
    try { prev = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
    fs.writeFileSync(file, JSON.stringify(
      { at: new Date().toISOString(), rows }, null, 1), { mode: 0o600 });
    if (!prev?.rows?.length)
      return "\n\nVÁLTOZÁSFIGYELÉS: első pillanatkép elmentve, a következő elemzésnél jelzem a változásokat.";
    const diff = diffRouterRows(prev.rows, rows);
    return diff.length
      ? `\n\nVÁLTOZÁSOK az előző elemzés (${prev.at}) óta:\n${diff.join("\n")}`
      : `\n\nVÁLTOZÁSFIGYELÉS: nincs változás az előző elemzés (${prev.at}) óta.`;
  } catch { return ""; }
}
export async function routerAnalyze(): Promise<string> {
  const host = cfg().routerHost || "192.168.1.1";
  if (!isLanHost(host)) return "Router: csak LAN cím engedélyezett.";
  if (!String(cfg().routerPassword || "").trim())
    return "Router elemzés: nincs jelszó megadva a NovaSwarm beállításokban. Add meg ott (vaultba kerül, chatbe ne írd), és azonnal elemzek.";
  const actions = ROUTER_ANALYZE_XPATHS.map((xpath, i) =>
    ({ id: i, method: "getValue", xpath, options: {} }));
  let data: DynamicRecord;
  try {
    data = await sagemcomSession(host, String(cfg().routerUser || "admin").trim(),
      String(cfg().routerPassword ?? "").trim(), actions, { timeoutMs: 20000 });
  } catch (e) {
    const msg = errMsg(e);
    audit("router.analyze.fail", msg.slice(0, 80));
    if (/AUTHENTICATION/i.test(msg))
      return `Router elemzés: a router elutasította a tárolt jelszót a(z) ${cfg().routerUser || "admin"} felhasználóhoz (XMO_AUTHENTICATION_ERR). ` +
        "A belépési folyamat a router saját GUI-jával azonos (SHA512 auth-key, 2026-12-26 GUI kódból ellenőrizve), tehát a tárolt jelszó nem egyezik a router jelenlegi admin jelszavával — lehet megváltozott jelszó, címke-jelszó helyett régi, vagy böngésző-autofill töltött be mást mentéskor. " +
        "Egy lépés kell tőled: próbáld ki ugyanezt a jelszót a router webes felületén, és ha ott sem jó, add meg újra a NovaSwarm Beállítások → Router jelszó mezőben (vaultba kerül, chatbe ne írd), szólj, és azonnal újra elemzek. Beállítást nem módosítottam.";
    return `Router elemzés hiba: ${msg}. Beállítást nem módosítottam.`;
  }
  const branches: DynamicRecord = {};
  const acts = data?.reply?.actions || [];
  ROUTER_ANALYZE_XPATHS.forEach((xpath, i) => {
    const a = acts[i] || {};
    const v = a?.callbacks?.[0]?.parameters?.value;
    branches[xpath] = v ?? { hiba: a?.error?.description || "üres válasz" };
  });
  audit("router.analyze", `${host} ágak=${ROUTER_ANALYZE_XPATHS.length}`);
  return formatRouterAnalysis(branches) + routerSnapshotDiff(branches);
}
// Őrzött írás keret: audit + readback + visszaállítás hibánál. Veszélyes tilos.
export async function guardedRouterWrite(action: string, apply: () => Promise<DynamicRecord>, readback: () => Promise<DynamicRecord>, restore: (before: DynamicRecord) => Promise<unknown>) {
  const bad = validateRouterWrite(action);
  if (bad) { audit("router.write.rejected", String(action).slice(0, 60)); return { ok: false, error: bad }; }
  if (cfg().lockdown) return { ok: false, error: "LOCKDOWN BE: router írás letiltva." };
  const before = await readback();
  audit("router.write.start", String(action).slice(0, 80));
  try {
    await apply();
    const after = await readback();
    audit("router.write.ok", String(action).slice(0, 80));
    return { ok: true, before, after };
  } catch (e) {
    // 0.9.25: a visszaállítás eredménye őszinte — sikertelen restore
    // nem jelenthető restored:true-ként.
    let restored = true, restoreErr = "";
    try { await restore(before); audit("router.write.restored", String(action).slice(0, 80)); }
    catch (re) { restored = false; restoreErr = errMsg(re);
      audit("router.write.restore.fail", String(action).slice(0, 80)); }
    return { ok: false, restored,
      error: errMsg(e) + (restored ? "" :
        `; VISSZAÁLLÍTÁS IS SIKERTELEN: ${restoreErr}`) };
  }
}

// ================= LAN Őrszem =================
export function normalizeMac(mac: string) {
  const m = String(mac || "").trim().toLowerCase().replace(/-/g, ":");
  if (m === "00:00:00:00:00:00" || m === "ff:ff:ff:ff:ff:ff") return null;
  return /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(m) ? m : null;
}
export function parseArp(text: string) {
  const out: DynamicRecord[] = [], seenMac = new Set<string>();
  for (const line of String(text).split("\n")) {
    const m = line.match(/(\d+\.\d+\.\d+\.\d+)\s+.*?\b([0-9a-f]{2}(?::[0-9a-f]{2}){5})\b/i);
    if (!m) continue;
    // 0.9.25: érvénytelen IP (999.x) nem eszköz; egy MAC egyszer szerepel
    // (több IP mögött is), különben duplán riaszt/listáz az Őrszem.
    if ((m[1] ?? "").split(".").some((o) => Number(o) > 255)) continue;
    const mac = normalizeMac(m[2] ?? ""); // zero/broadcast MAC kiszűrve
    if (mac && !seenMac.has(mac)) {
      seenMac.add(mac);
      out.push({ ip: m[1], mac });
    }
  }
  return out;
}
export function lanNewDevices(devices: DynamicRecord[], trusted: string[] = [], alerted: string[] = []) {
  // 0.9.25: a tárolt MAC-ok normalizálva (kötőjeles/nagybetűs alak is
  // ismertnek számít, nem riaszt újra).
  const known = new Set([...trusted, ...alerted]
    .map((x) => normalizeMac(String(x))).filter(Boolean));
  const seen = new Set<string>(), fresh: DynamicRecord[] = [];
  for (const d of devices) {
    const mac = normalizeMac(d.mac);
    if (!mac || known.has(mac) || seen.has(mac)) continue;
    seen.add(mac); fresh.push({ ...d, mac });
  }
  return fresh;
}
export function trustMacs(macs: string[]) {
  const valid: string[] = [], invalid: string[] = [];
  for (const m of macs) { const n = normalizeMac(m); (n ? valid : invalid).push(n || m); }
  const beforeT = JSON.stringify([cfg().lanTrusted || [], cfg().lanAlerted || []]);
  cfg().lanTrusted = [...new Set([...(cfg().lanTrusted || []), ...valid])];
  cfg().lanAlerted = (cfg().lanAlerted || []).filter((x) => !valid.includes(x));
  if (JSON.stringify([cfg().lanTrusted, cfg().lanAlerted]) !== beforeT)
    ctx?.saveCfg?.(); // csak változáskor
  audit("lan.trust", valid.join(","));
  return { valid, invalid };
}
export function lanAlertText(fresh: DynamicRecord[]) {
  const lines = fresh.map((d: DynamicRecord) => `- ${d.mac}${d.ip ? ` (${d.ip})` : ""}${d.name ? ` ${d.name}` : ""}`);
  return [`LAN Őrszem: ${fresh.length} új eszköz a hálózaton:`, ...lines,
    `Megbízhatónak jelölés: /trustmac ${fresh.map((d: DynamicRecord) => d.mac).join(" ")}`].join("\n");
}
// Egy ellenőrző kör: új MAC-enként egyszer riaszt (Telegram), tartósan emlékszik.
export async function lanCheck(devices?: DynamicRecord[]) {
  if (cfg().lanWatchEnabled === false) return { fresh: [], disabled: true };
  const raw = devices || await readLanDevices();
  const list = raw.filter((d) => normalizeMac(d.mac)); // zero-MAC nem eszköz
  const seen = list.map((d) => ({ ip: d.ip || "", mac: normalizeMac(d.mac),
    name: d.name || "" }));
  const prevKey = JSON.stringify((cfg().lanDevices || [])
    .map(({ ip, mac, name }) => ({ ip, mac, name })));
  const changed = prevKey !== JSON.stringify(seen);
  cfg().lanDevices = seen.map((d) => ({ ...d, lastSeen: new Date().toISOString() }));
  const fresh = lanNewDevices(list, cfg().lanTrusted ?? [], cfg().lanAlerted ?? []);
  if (fresh.length) {
    // 0.9.23: csak sikeres küldés után jelöljük riasztottnak.
    let sent = !ctx!.telegramSend;
    if (ctx!.telegramSend) {
      try { sent = !!(await ctx!.telegramSend(lanAlertText(fresh))); }
      catch { sent = false; }
    }
    if (sent) {
      cfg().lanAlerted = [...new Set([...(cfg().lanAlerted || []), ...fresh.map((d) => d.mac)])];
      audit("lan.alert", fresh.map((d) => d.mac).join(","));
    } else audit("lan.alert.failed", fresh.map((d) => d.mac).join(","));
    ctx?.saveCfg?.();
  } else if (changed) ctx?.saveCfg?.(); // saveCfg csak változáskor
  return { fresh, total: list.length, changed };
}
async function readLanDevices(): Promise<DynamicRecord[]> {
  for (const f of ["/proc/net/arp"]) {
    try { return parseArp(fs.readFileSync(f, "utf8")); } catch {}
  }
  return [];
}
let lanTimer: ReturnType<typeof setInterval> | null = null;
export function startLanWatch(intervalMs = 5 * 60000) {
  if (lanTimer) return lanTimer;
  const tick = () => lanCheck().catch(() => {});
  setTimeout(tick, 15000).unref?.();
  lanTimer = setInterval(tick, intervalMs);
  lanTimer.unref?.();
  return lanTimer;
}
export function lanStatusText() {
  const t = cfg().lanTrusted || [], a = cfg().lanAlerted || [], d = cfg().lanDevices || [];
  const tr = serverT(cfg());
  return tr("srv.p3.lanText", { state: tr(cfg().lanWatchEnabled === false
      ? "srv.off" : "srv.on"), seen: d.length, trusted: t.length,
      alerted: a.length }) +
    (d.length ? "\n" + d.slice(0, 20).map((x) =>
      `- ${x.mac} ${x.ip || ""} ${t.includes(x.mac) ? tr("srv.p3.trustedTag") : a.includes(x.mac) ? tr("srv.p3.alertedTag") : ""}`).join("\n") : "");
}

// ================= közös felület =================
export function phase3StatusLines() {
  const tr = serverT(cfg());
  return [
    tr("srv.p3.ha", { token: tr(cfg().haToken ? "srv.p3.tokenSet"
      : "srv.p3.tokenMissing"), url: cfg().haUrl || "-" }),
    tr("srv.p3.router", { type: cfg().routerType || "auto",
      host: cfg().routerHost || "-",
      password: tr(cfg().routerPassword ? "srv.set" : "srv.none") }),
    tr("srv.p3.lan", { state: tr(cfg().lanWatchEnabled === false
      ? "srv.off" : "srv.on"), trusted: (cfg().lanTrusted || []).length,
      alerted: (cfg().lanAlerted || []).length }),
  ];
}
export function phase3SettingsView(): DynamicRecord {
  return { haUrl: cfg().haUrl || "", hasHaToken: !!cfg().haToken,
    routerType: cfg().routerType || "auto", routerHost: cfg().routerHost || "",
    routerUser: cfg().routerUser || "", hasRouterPassword: !!cfg().routerPassword,
    lanWatchEnabled: cfg().lanWatchEnabled !== false,
    lanTrusted: cfg().lanTrusted || [], lanAlerted: cfg().lanAlerted || [],
    lanDevices: (cfg().lanDevices || []).slice(0, 30) };
}
export function applyPhase3Settings(data: DynamicRecord): DynamicRecord {
  // 0.9.23: minden validáció mutáció előtt (atomi alkalmazás).
  // 0.9.25: típus-hibás mező (pl. objektum tokenként) nem kerülhet
  // „[object Object]”-ként a vaultba; érvénytelen routerType/lanTrust
  // hiba, nem néma kihagyás. Üres string továbbra is „nem változik”
  // (a felület minden mentéskor küldi), explicit null törli a titkot.
  for (const k of ["haUrl", "routerHost", "routerUser"])
    if (data[k] !== undefined && typeof data[k] !== "string")
      return { error: `${k} csak szöveg lehet.` };
  for (const k of ["haToken", "routerPassword"])
    if (data[k] !== undefined && data[k] !== null &&
        typeof data[k] !== "string")
      return { error: `${k} csak szöveg lehet.` };
  if (data.routerType !== undefined &&
      !ROUTER_TYPES.includes(data.routerType))
    return { error: `Érvénytelen routerType: ${String(data.routerType)}` };
  if (data.lanWatchEnabled !== undefined &&
      typeof data.lanWatchEnabled !== "boolean")
    return { error: "lanWatchEnabled csak boolean lehet." };
  if (data.lanTrust !== undefined) {
    if (!Array.isArray(data.lanTrust))
      return { error: "lanTrust csak lista lehet." };
    const badMac = data.lanTrust.filter((m: unknown) =>
      !normalizeMac(String(m)));
    if (badMac.length)
      return { error: `Érvénytelen MAC a lanTrust listában: ${badMac.join(", ")}` };
  }
  if (typeof data.haUrl === "string" && data.haUrl.trim()) {
    const v = validateLanUrl(data.haUrl, "Home Assistant URL");
    if (v.error) return { error: v.error };
  }
  if (typeof data.routerHost === "string" && data.routerHost.trim() &&
      !isLanHost(data.routerHost.trim()))
    return { error: "Router csak LAN cím lehet." };
  const changed: string[] = [];
  if (typeof data.haUrl === "string" && data.haUrl.trim()) {
    const v = validateLanUrl(data.haUrl, "Home Assistant URL");
    if (v.error) return { error: v.error };
    cfg().haUrl = v.base; changed.push("haUrl");
  }
  if (data.haToken === null) {
    if (cfg().haToken) { cfg().haToken = ""; changed.push("haToken:törölve"); }
  } else if (typeof data.haToken === "string" && data.haToken.trim()) {
    cfg().haToken = data.haToken.trim(); changed.push("haToken");
  }
  if (data.routerType) {
    cfg().routerType = data.routerType; changed.push("routerType=" + data.routerType); }
  if (typeof data.routerHost === "string" && data.routerHost.trim()) {
    cfg().routerHost = data.routerHost.trim(); changed.push("routerHost"); }
  if (typeof data.routerUser === "string" && data.routerUser.trim()) {
    cfg().routerUser = data.routerUser.trim().slice(0, 64); changed.push("routerUser"); }
  if (data.routerPassword === null) {
    if (cfg().routerPassword) {
      cfg().routerPassword = ""; changed.push("routerPassword:törölve"); }
  } else if (typeof data.routerPassword === "string" &&
      data.routerPassword.trim()) {
    cfg().routerPassword = data.routerPassword.trim();
    changed.push("routerPassword");
  }
  if (typeof data.lanWatchEnabled === "boolean") {
    cfg().lanWatchEnabled = data.lanWatchEnabled;
    changed.push("lanWatch=" + (data.lanWatchEnabled ? "BE" : "KI")); }
  if (Array.isArray(data.lanTrust) && data.lanTrust.length) {
    const r = trustMacs(data.lanTrust);
    if (r.valid.length) changed.push("lanTrust:" + r.valid.join(",")); }
  return { changed };
}
export function phase3Tools() {
  return [
    { name: "ha_status", description: "Home Assistant entitásszám deterministic olvasása.",
      inputSchema: { type: "object", properties: {} },
      call: async () => haStatusText() },
    { name: "ha_list", description: "HA entitások listája, opcionális domain szűrővel.",
      inputSchema: { type: "object", properties: { domain: { type: "string" } } },
      call: async (a: DynamicRecord) => formatHaList(await haStates(), String(a.domain || "").toLowerCase()) },
    { name: "ha_switch_named",
      description: "Egyetlen megnevezett HA entitás kapcsolása. Tömeges/névtelen tilos.",
      inputSchema: { type: "object", properties: {
        entity: { type: "string" }, on: { type: "boolean" } }, required: ["entity", "on"] },
      call: async (a: DynamicRecord) => haSwitch(a.entity, !!a.on, "model") },
    { name: "ha_updates",
      description: "Home Assistant elérhető frissítések listája (update.* entitások, installed→latest verzióval). Frissítés-kérdésre ezt használd, ne csak entitásszámot mondj.",
      inputSchema: { type: "object", properties: {} },
      call: async () => haUpdatesText() },
    { name: "ha_update_install",
      description: "Home Assistant frissítés telepítése a HA REST update.install szolgáltatásával. entity=\"all\" minden elérhető frissítést telepít (Core utoljára, backuppal), vagy egyetlen update.* entity_id/név. A HA külön gépen fut: helyi `ha` CLI parancsot SOHA ne futtass a Pi-n, az nem létezik ott.",
      inputSchema: { type: "object", properties: {
        entity: { type: "string" } } },
      call: async (a: DynamicRecord) =>
        haUpdateInstall(String(a.entity || "all"), "model") },
    { name: "ha_report",
      description: "Home Assistant jelentés: entitások, elérhetetlen eszközök, frissítések, alacsony akku, bekapcsolt eszközök.",
      inputSchema: { type: "object", properties: {} },
      call: async () => haReportText() },
    { name: "router_status", description: "Router állapot olvasása (LAN, módosítás nélkül).",
      inputSchema: { type: "object", properties: {} },
      call: async () => routerReadStatus() },
    { name: "router_analyze",
      description: "Router TELJES elemzése: belépés a vaultban tárolt felhasználóval/jelszóval, minden beállítás (Wi-Fi sávok/csatorna/szélesség/titkosítás, WPS, vendég/hotspot, DHCP, DNS, NAT, UPnP, távoli elérés, tűzfal, firmware) olvasása és prioritásos módosítási javaslatok. Csak olvasás, nem módosít. Router elemzés/javaslat kérésére EZT hívd, ne mondd meg Gábornak, hogyan lépjen be maga.",
      inputSchema: { type: "object", properties: {} },
      call: async () => routerAnalyze() },
    { name: "lan_status", description: "LAN Őrszem állapot és eszközlista.",
      inputSchema: { type: "object", properties: {} },
      call: async () => lanStatusText() },
  ];
}
export async function phase3Deterministic(text: string, channel = "web") {
  const t = String(text).trim(), low = t.toLowerCase();
  let m;
  if ((m = t.match(/^\/trustmac\s+(.+)$/i))) {
    const r = trustMacs((m[1] ?? "").split(/[\s,]+/).filter(Boolean));
    return `Megbízhatónak jelölve: ${r.valid.join(", ") || "egy sem"}` +
      (r.invalid.length ? ` | érvénytelen MAC: ${r.invalid.join(", ")}` : "") + " :)";
  }
  if (/^(\/lan|lan őrszem|lan orszem|hálózati eszközök|halozati eszkozok)\b/.test(low))
    return lanStatusText();
  if (/(home ?assistant|\bha\b).{0,25}(jelentés|jelentes|riport)|^(ha|home assistant) jelentés/.test(low)) {
    try { return await haReportText(); }
    catch (e) { return `Home Assistant hiba: ${errMsg(e)}`; }
  }
  if (/router/.test(low) &&
      /(elemezd|elemeztesd|nézd át|ellenőrizd át|optimalizáld|javasolj|mit javasolsz|összes beállítást|minden beállítást)/.test(low)) {
    try { return await routerAnalyze(); }
    catch (e) { return `Router elemzés hiba: ${errMsg(e)}`; }
  }
  if (/^(\/router|router állapot|router allapot)\b/.test(low)) {
    try { return await routerReadStatus(); }
    catch (e) { return `Router olvasás hiba: ${errMsg(e)}`; }
  }
  if (/hány (entitás|entitas|szenzor|kapcsoló|kapcsolo|lámpa|lampa)/.test(low) ||
      /^(home assistant|ha)\b.*(hány|darab|állapot|allapot)/.test(low) ||
      /^\/ha$/.test(low)) {
    try { return await haStatusText(); }
    catch (e) { return `Home Assistant hiba: ${errMsg(e)}`; }
  }
  if ((m = low.match(/^(?:ha|home assistant) lista(?:\s+([a-z_]+))?$/)) ||
      (m = low.match(/^\/ha lista(?:\s+([a-z_]+))?$/))) {
    try { return formatHaList(await haStates(), m[1] ?? ""); }
    catch (e) { return `Home Assistant hiba: ${errMsg(e)}`; }
  }
  // HA frissítés telepítése deterministic: „frissíts mindent” Gábor
  // explicit kérése, modell nélkül is a valódi update.install fut.
  if (/^\/ha update(?:\s+(.+))?$/.test(low) ||
      /^friss[ií]ts(d)?\s+(mindent|összes|osszes|minden)\b/.test(low) ||
      /^(home assistant|ha)\b.*\bfriss[ií]ts/.test(low)) {
    const m2 = low.match(/^\/ha update\s+(.+)$/);
    try { return await haUpdateInstall(m2?.[1]?.trim() || "all", channel); }
    catch (e) { return `Home Assistant frissítés hiba: ${errMsg(e)}`; }
  }
  // HA frissítés ellenőrzése deterministic, verziókkal.
  if (/(friss[ií]tés|frissites|update)/.test(low) &&
      /(home ?assistant|\bha\b|van-e|elérhető|elerheto)/.test(low)) {
    try { return await haUpdatesText(); }
    catch (e) { return `Home Assistant hiba: ${errMsg(e)}`; }
  }
  // Bulk kapcsolás deterministic elutasítás, modell nélkül.
  if (/kapcsold (be|ki).*(mindent|összes|minden)/.test(low) ||
      /turn (on|off) all/.test(low)) {
    audit("ha.switch.rejected", "bulk");
    return "Tömeges kapcsolást nem hajtok végre; egyetlen megnevezett entitást adj meg (pl. kapcsold be a switch.konyha).";
  }
  if ((m = t.match(/^kapcsold (be|ki|fel|le)(?: a| az)?\s+(.+)$/i)) ||
      (m = t.match(/^\/ha (on|off)\s+(.+)$/i))) {
    const on = /^(be|on|fel)$/i.test(m[1] ?? "");
    try { return await haSwitch((m[2] ?? "").trim(), on, channel); }
    catch (e) { return `Home Assistant hiba: ${errMsg(e)}`; }
  }
  // Természetes kapcsolás-változatok (cselekvés-első): gyújtsd fel /
  // oltsd el / indítsd el / állítsd le egyetlen megnevezett entitásra.
  if ((m = t.match(/^(?:gyújtsd fel|kapcsold fel)(?: a| az)?\s+(.+)$/i)) ||
      (m = t.match(/^indítsd el(?: a| az)?\s+(.+)$/i))) {
    try { return await haSwitch((m[1] ?? "").trim(), true, channel); }
    catch (e) { return `Home Assistant hiba: ${errMsg(e)}`; }
  }
  if ((m = t.match(/^(?:oltsd el|kapcsold le)(?: a| az)?\s+(.+)$/i)) ||
      (m = t.match(/^állítsd le(?: a| az)?\s+(.+)$/i))) {
    try { return await haSwitch((m[1] ?? "").trim(), false, channel); }
    catch (e) { return `Home Assistant hiba: ${errMsg(e)}`; }
  }
  // Router/LAN természetes olvasás.
  if (/(nézd meg|ellenőrizd|mi van|állapot).{0,20}router|router.{0,20}(állapot|nézd|ellenőriz)/.test(low)) {
    try { return await routerReadStatus(); }
    catch (e) { return `Router olvasás hiba: ${errMsg(e)}`; }
  }
  if (/(nézd meg|ellenőrizd|mik vannak|eszközök).{0,20}(hálózat|lan\b)|lan őrszem/.test(low))
    return lanStatusText();
  return null;
}
export { haStates };
