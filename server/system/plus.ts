// 0.9.19 (Gábor: „Mehet mind, építsd be őket” 2026-12-26):
// időjárás+közlekedés, biztonsági jelentés, HA automatizmus-javaslatok,
// fájlkezelő (home, titokvédelemmel), hang átírás + képfelismerés
// (Gemini modell, őszinte korlát kulcs nélkül), Google naptár
// olvasás/esemény-felvétel OAuth tokennel. Külső tartalom = adat.
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import type { DynamicRecord, NovaConfig } from "../state/index.js";
import { ensureFreshGoogleToken } from "./phase5b.js";

const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : String(e);

// ================= Időjárás (Open-Meteo, kulcs nélkül) =================
const WMO_HU: Record<number, string> = {
  0: "derült", 1: "túlnyomóan derült", 2: "részben felhős", 3: "borult",
  45: "köd", 48: "zúzmarás köd", 51: "szitálás", 53: "szitálás",
  55: "szitálás", 56: "ónos szitálás", 57: "ónos szitálás",
  61: "gyenge eső", 63: "eső", 65: "erős eső", 66: "ónos eső",
  67: "ónos eső", 71: "gyenge havazás", 73: "havazás", 75: "erős havazás",
  77: "hódara", 80: "zápor", 81: "zápor", 82: "heves zápor",
  85: "hózápor", 86: "hózápor", 95: "zivatar", 96: "zivatar jégesővel",
  99: "zivatar jégesővel",
};
export const wmoHu = (code: unknown) =>
  code === null || code === undefined || code === ""
    ? "ismeretlen időjárás"
    : WMO_HU[Number(code)] || `ismeretlen időjárási kód (${code})`;

export async function weatherText(
  place = "Budapest Újpest",
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string> {
  const f = fetchImpl;
  if (typeof f !== "function") return "Időjárás: nincs fetch bekötve.";
  try {
    let lat = 47.562, lon = 19.093, name = "Budapest, Újpest";
    let tz = "Europe/Budapest";
    const q = String(place || "").trim().slice(0, 100);
    // 0.9.25: csak a pontos otthoni hely nem keres geokódot („Újpest,
    // Szeged” vagy „Budapest III. kerület” nem Újpest), és minden
    // hívás timeoutot kap, nem lóghat korlátlanul.
    const homePlace = /^(budapest[,\s]+)?(újpest|ujpest)$|^budapest$/i.test(q);
    if (q && !homePlace) {
      const gr = await f("https://geocoding-api.open-meteo.com/v1/search?" +
        new URLSearchParams({ name: q, count: "1", language: "hu" }),
        { signal: AbortSignal.timeout(10000) });
      if (!gr.ok) return `Időjárás: helykeresés sikertelen (${gr.status}).`;
      const gd = (await gr.json().catch(() => ({}))) as DynamicRecord;
      const hit = gd.results?.[0];
      if (!hit) return `Időjárás: nem találtam ilyen helyet: ${q}`;
      lat = Number(hit.latitude); lon = Number(hit.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) ||
          Math.abs(lat) > 90 || Math.abs(lon) > 180)
        return `Időjárás: érvénytelen koordináta a helykeresésből: ${q}`;
      // 0.9.25: a napi bontás/napkelte a hely saját időzónájában értendő.
      if (typeof hit.timezone === "string" && hit.timezone)
        tz = hit.timezone;
      name = [hit.name, hit.admin1, hit.country].filter(Boolean)
        .join(", ").replace(/[\r\n]+/g, " ");
    }
    const url = "https://api.open-meteo.com/v1/forecast?" +
      new URLSearchParams({
        latitude: String(lat), longitude: String(lon),
        current: "temperature_2m,apparent_temperature,relative_humidity_2m," +
          "weather_code,wind_speed_10m,precipitation",
        daily: "weather_code,temperature_2m_max,temperature_2m_min," +
          "precipitation_probability_max,sunrise,sunset",
        timezone: tz, forecast_days: "3",
      });
    const r = await f(url, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return `Időjárás: Open-Meteo hiba (${r.status}).`;
    const d = (await r.json().catch(() => ({}))) as DynamicRecord;
    const c = d.current || {}, daily = d.daily || {};
    // 0.9.25: hiányzó mező „?” — nem „undefined °C”.
    const num = (v: unknown) =>
      v === null || v === undefined || v === "" ? "?" : String(v);
    const day = (i: number, label: string) =>
      daily.time?.[i]
        ? `${label}: ${wmoHu(daily.weather_code?.[i])}, ` +
          `${num(daily.temperature_2m_min?.[i])}–${num(daily.temperature_2m_max?.[i])} °C, ` +
          `csapadék esély ${daily.precipitation_probability_max?.[i] ?? "?"}%`
        : "";
    return [
      `🌦️ Időjárás — ${name} (Open-Meteo, ${String(c.time || "").replace("T", " ")})`,
      `Most: ${num(c.temperature_2m)} °C (hőérzet ${num(c.apparent_temperature)} °C), ` +
        `${wmoHu(c.weather_code)}, páratartalom ${num(c.relative_humidity_2m)}%, ` +
        `szél ${num(c.wind_speed_10m)} km/h, csapadék ${num(c.precipitation)} mm`,
      day(0, "Ma"), day(1, "Holnap"), day(2, "Holnapután"),
      daily.sunrise?.[0]
        ? `Napkelte ${String(daily.sunrise[0]).slice(11, 16)}, ` +
          `napnyugta ${String(daily.sunset?.[0] || "").slice(11, 16)}`
        : "",
    ].filter(Boolean).join("\n");
  } catch (e) {
    return `Időjárás: nem elérhető (${errMsg(e)}).`;
  }
}

// Közlekedés: nincs kulcsos BKK/MÁV API bekötve, ezért valós webkeresés
// eredményét adjuk forrásjelöléssel, nem találunk ki menetrendet.
export async function transitText(
  search: (q: string) => Promise<string>,
): Promise<string> {
  try {
    const r = await search("BKK forgalmi változások Budapest ma");
    return `🚌 Közlekedés (webkeresés, ${new Date().toLocaleString("hu-HU",
      { timeZone: "Europe/Budapest" })}):\n${String(r).slice(0, 1500)}`;
  } catch (e) {
    return `Közlekedés: keresés nem sikerült (${errMsg(e)}). ` +
      "Kulcsos BKK/MÁV API nincs bekötve, menetrendet nem találok ki.";
  }
}

// ================= Biztonsági jelentés =================
export function parseListeningPorts(ssOut: string): DynamicRecord[] {
  const out: DynamicRecord[] = [];
  for (const line of String(ssOut || "").split("\n")) {
    const m = line.match(/^(tcp|udp)\s+\S+\s+\d+\s+\d+\s+(\[[^\]]+\]|\S+):(\d+)\s/);
    if (!m) continue;
    const row = { proto: m[1], addr: m[2], port: Number(m[3]) };
    if (!out.some((x) => x.proto === row.proto && x.addr === row.addr &&
        x.port === row.port)) out.push(row);
  }
  return out;
}
export const RISKY_PORTS: Record<number, string> = {
  21: "FTP (titkosítatlan)", 23: "Telnet (titkosítatlan)",
  445: "SMB fájlmegosztás", 3389: "RDP távoli asztal",
  5900: "VNC távoli asztal", 6379: "Redis", 27017: "MongoDB",
  3306: "MySQL", 5432: "PostgreSQL", 8123: "Home Assistant",
  1883: "MQTT (titkosítatlan)", 8080: "HTTP alternatív",
};
export function formatSecurityReport(input: {
  ports: DynamicRecord[];
  lanHosts: DynamicRecord[];
  findings: string[];
  at?: string;
}): string {
  const exposed = input.ports.filter((p) =>
    !/^(127\.|::1|\[::1\])/.test(String(p.addr)));
  const risky = exposed.filter((p) => RISKY_PORTS[Number(p.port)]);
  const lines = [
    `🛡️ Biztonsági jelentés (${input.at ||
      new Date().toLocaleString("hu-HU", { timeZone: "Europe/Budapest" })})`,
    `Pi figyelő portok: ${input.ports.length} db, ebből nem csak ` +
      `localhoston: ${exposed.length} db` +
      (exposed.length
        ? ` — ${exposed.slice(0, 20).map((p) =>
            `${p.proto}/${p.port} (${p.addr})`).join(", ")}`
        : ""),
    // 0.9.25: üres portlista (ss hiba/hiány) nem bizonyíték a
    // biztonságra — nem kap ✅-t.
    !input.ports.length
      ? "⚠️ A Pi figyelő portjait nem tudtam lekérdezni (üres lista), " +
        "ezért nyitott érzékeny portról nem tudok nyilatkozni."
      : risky.length
      ? `⚠️ Érzékeny szolgáltatás elérhető a hálózaton: ` +
        risky.map((p) => `${p.port} ${RISKY_PORTS[Number(p.port)]}`)
          .join(", ") +
        ". LAN/Tailscale mögött ez rendben lehet, internetre ne nyisd ki."
      : "✅ Érzékeny port (FTP/Telnet/SMB/RDP/VNC/DB) nincs nyitva a Pi-n.",
  ];
  if (input.lanHosts.length) {
    lines.push(`LAN eszközök nyitott portokkal (${input.lanHosts.length}):`);
    for (const h of input.lanHosts.slice(0, 25))
      lines.push(`- ${h.ip}${h.mac ? ` (${h.mac})` : ""}: ` +
        `${(h.openPorts || []).join(", ") || "nincs nyitott vizsgált port"}` +
        ((h.openPorts || []).some((p: number) => RISKY_PORTS[p])
          ? " ⚠️ érzékeny port" : ""));
  } else lines.push("LAN szkennelés: nem találtam ARP-eszközt vagy " +
    "nem futott (őszinte korlát).");
  if (input.findings.length)
    lines.push("Megállapítások:\n" +
      input.findings.map((x) => `- ${x}`).join("\n"));
  lines.push("Módszertan: Pi portok ss alapján, LAN eszközök ARP táblából, " +
    "óvatos TCP connect vizsgálat gyakori portokon. Beállítást nem módosítottam.");
  return lines.join("\n");
}
function tcpOpen(ip: string, port: number, timeoutMs = 350): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ host: ip, port });
    const done = (v: boolean) => { s.destroy(); resolve(v); };
    s.setTimeout(timeoutMs);
    s.once("connect", () => done(true));
    s.once("timeout", () => done(false));
    s.once("error", () => done(false));
  });
}
export async function securityReport(cfg: NovaConfig): Promise<string> {
  const ssOut = await new Promise<string>((resolve) => {
    execFile("ss", ["-tuln"], { timeout: 8000 }, (err, stdout) =>
      resolve(err ? "" : String(stdout)));
  });
  const ports = parseListeningPorts(ssOut);
  // LAN eszközök ARP táblából (csak privát IP, max 32 eszköz).
  const hosts: DynamicRecord[] = [];
  try {
    const arp = fs.readFileSync("/proc/net/arp", "utf8");
    for (const line of arp.split("\n").slice(1)) {
      const [ip, , flags, mac] = line.trim().split(/\s+/);
      if (!ip || flags === "0x0" ||
          !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) continue;
      if (hosts.length >= 32) break;
      hosts.push({ ip, mac: mac && mac !== "00:00:00:00:00:00" ? mac : "",
        openPorts: [] });
    }
  } catch { /* ARP nem olvasható: őszinte üres lista */ }
  const scanPorts = [21, 22, 23, 53, 80, 443, 445, 1883, 3000, 3389,
    5432, 5900, 6379, 8080, 8123, 27017];
  await Promise.all(hosts.map(async (h) => {
    const open: number[] = [];
    await Promise.all(scanPorts.map(async (p) => {
      if (await tcpOpen(String(h.ip), p)) open.push(p);
    }));
    h.openPorts = open.sort((a, b) => a - b);
  }));
  const findings: string[] = [];
  if (!ports.length)
    findings.push("A Pi portlistája üres (ss nem futott vagy hibázott): " +
      "a jelentés port-része nem teljes.");
  if (cfg.rootAccess)
    findings.push("Root hozzáférés BE van kapcsolva (Gábor beállítása): " +
      "a NovaSwarm parancsot futtathat, audit naplózva.");
  if (cfg.lockdown) findings.push("LOCKDOWN aktív.");
  if (!cfg.haToken) findings.push("Home Assistant token nincs megadva.");
  if (!cfg.googleRefreshToken && !cfg.googleAccessToken)
    findings.push("Google nincs bekötve (naptár/email nem olvasható).");
  const routerHost = String(cfg.routerHost || "");
  if (routerHost)
    findings.push(`Router (${routerHost}) elemzése a router_analyze ` +
      "eszközzel fut; belépési hiba esetén a tárolt jelszó nem egyezik " +
      "a router admin jelszavával (beállítást nem módosítok).");
  findings.push("Frissítésre váró eszközök: HA frissítések a " +
    "„ha frissítések” paranccsal, Pi csomagfrissítés csak jóváhagyással.");
  return formatSecurityReport({ ports, lanHosts: hosts, findings });
}

// ================= HA automatizmus-javaslatok =================
export interface HaSuggestion {
  title: string; detail: string;
  action?: { entityId: string; service: string };
}
export function haSuggestions(states: DynamicRecord[]): HaSuggestion[] {
  const out: HaSuggestion[] = [];
  const name = (x: DynamicRecord) =>
    x.attributes?.friendly_name || x.entity_id;
  for (const x of states.filter((s) => s.state === "unavailable").slice(0, 5))
    out.push({ title: `Elérhetetlen: ${name(x)}`,
      detail: "Ellenőrizd az eszköz áramellátását/Wi-Fi kapcsolatát; " +
        "automatizmusban érdemes elérhetetlenség-riasztást beállítani." });
  for (const x of states.filter((s) =>
    s.attributes?.device_class === "battery" &&
    // 0.9.25: feszültségben (V) mérő akku-szenzor 3,9-es értéke nem 3,9%.
    !/^[a-z]*v$/i.test(String(s.attributes?.unit_of_measurement || "%")) &&
    Number.isFinite(Number(s.state)) && Number(s.state) <= 20).slice(0, 5))
    out.push({ title: `Alacsony akku: ${name(x)} ${x.state}%`,
      detail: "Elemcsere/töltés javasolt; riasztás 20% alatt automatizálható." });
  for (const x of states.filter((s) =>
    /^(light|switch|fan)\./.test(s.entity_id) && s.state === "on").slice(0, 8))
    out.push({ title: `Bekapcsolva maradt: ${name(x)}`,
      detail: "Kikapcsolható most jóváhagyással, vagy időzített " +
        "automatizmus javasolt (pl. éjfélkor minden lámpa ki).",
      action: { entityId: x.entity_id, service: "turn_off" } });
  for (const x of states.filter((s) =>
    /^update\./.test(s.entity_id) && s.state === "on").slice(0, 5))
    out.push({ title: `Frissítés elérhető: ${name(x)}`,
      detail: `${x.attributes?.installed_version || "?"} → ` +
        `${x.attributes?.latest_version || "?"}; telepítés: „frissíts mindent”.` });
  for (const x of states.filter((s) =>
    /^climate\./.test(s.entity_id) &&
    // 0.9.25: hűtés nem „fűtés”, unknown állapot nem aktív klíma.
    ["heat", "cool", "heat_cool", "auto", "dry", "fan_only"]
      .includes(String(s.state))).slice(0, 3))
    out.push({ title: `${x.state === "cool" ? "Hűtés" :
      x.state === "heat" ? "Fűtés" : "Klíma"} aktív: ${name(x)}`,
      detail: `Mód: ${x.state}, célhőmérséklet: ` +
        `${x.attributes?.temperature ?? "?"} °C, aktuális: ` +
        `${x.attributes?.current_temperature ?? "?"} °C. ` +
        "Éjszakai csökkentés automatizálható." });
  const power = states.filter((s) => {
    if (s.attributes?.device_class !== "power") return false;
    const v = Number(s.state);
    const watts = /kw/i.test(String(s.attributes?.unit_of_measurement || ""))
      ? v * 1000 : v;
    return Number.isFinite(watts) && watts > 500;
  });
  for (const x of power.slice(0, 3))
    // 0.9.25: kW-ban mért érték nem „2 W”-ként jelenik meg.
    out.push({ title: `Magas fogyasztás: ${name(x)} ${x.state} ` +
        `${x.attributes?.unit_of_measurement || "W"}`,
      detail: "Ellenőrizd, mi fogyaszt ennyit; küszöb-riasztás javasolt." });
  return out.slice(0, 20);
}
export function haSuggestionsText(states: DynamicRecord[]): string {
  const list = haSuggestions(states);
  if (!list.length)
    return "💡 HA automatizmus-javaslatok: nincs cselekvést igénylő " +
      "tétel a jelenlegi állapot alapján.";
  return ["💡 HA automatizmus-javaslatok (alkalmazás csak jóváhagyással, " +
    "pl. „alkalmazd a 2. javaslatot”):",
    ...list.map((s, i) => `${i + 1}. ${s.title} — ${s.detail}` +
      (s.action ? " [alkalmazható: kikapcsolás]" : ""))].join("\n");
}

// ================= Fájlkezelő (home, titokvédelem) =================
// 0.9.25: .envrc, auth.json, config.yaml/toml/ini, kubeconfig és a
// .git könyvtár (remote URL-ben token lehet) is titok.
const SECRET_RE =
  /(^\.env($|\.)|\.env$|^\.envrc$|credentials|secret|\.pem$|\.key$|\.p12$|\.pfx$|id_(rsa|ed25519|ecdsa|dsa)|vault|password|jelszo|jelszó|ren-key|ren-session|\.npmrc|\.netrc|\.pypirc|api[-_]?key|token|config[^/]*\.(json|ya?ml|toml|ini)$|^auth\.json$|^kubeconfig$|ns-[^/]*(token|key|session)|session|^\.(bashrc|zshrc|profile|bash_profile)$|authorized_keys$|known_hosts$)/i;
const SECRET_DIRS = new Set([".ssh", ".gnupg", ".aws", ".config", ".kube",
  ".docker", ".mozilla", ".password-store", ".git"]);
export const isSecretName = (name: string) =>
  String(name || "").split(/[\\/]/).some((seg) =>
    SECRET_DIRS.has(seg.toLowerCase()) || SECRET_RE.test(seg));
export function resolveHomePath(rel: string, root = os.homedir()): string {
  const clean = String(rel || "").replace(/^~(?=\/|$)/, "");
  const full = path.resolve(root, "." + path.sep + clean.replace(/^\/+/, ""));
  if (full !== root && !full.startsWith(root + path.sep))
    throw new Error("útvonal a home könyvtáron kívülre mutat");
  // 0.9.23: symlink-kiszökés ellen a valós útvonalat is ellenőrizzük
  // (létező cél, vagy írásnál a legközelebbi létező szülő).
  try {
    const realRoot = fs.realpathSync(root);
    let probe = full;
    while (!fs.existsSync(probe) && probe !== path.dirname(probe))
      probe = path.dirname(probe);
    const realProbe = fs.realpathSync(probe);
    if (realProbe !== realRoot && !realProbe.startsWith(realRoot + path.sep))
      throw new Error("útvonal symlinken keresztül a home-on kívülre mutat");
    // 0.9.25: ártatlan nevű symlink titokfájlra/könyvtárra mutatva sem
    // olvasható/írható (link.txt → .ssh/id_rsa, linkdir → .ssh).
    const relReal = path.relative(realRoot, realProbe);
    if (relReal && isSecretName(relReal))
      throw new Error("titokfájl nem érhető el a fájlkezelőből");
  } catch (e) {
    if (e instanceof Error && /symlinken|titokfájl/.test(e.message)) throw e;
  }
  return full;
}
export function listHomeFiles(rel = "", root = os.homedir()): DynamicRecord {
  const dir = resolveHomePath(rel, root);
  // 0.9.25: rendezés a csonkolás előtt (különben readdir-sorrendben
  // tűntek el fájlok), és a csonkolás ténye/összes darabszám jelentve.
  const all = fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => !isSecretName(e.name) && e.name !== ".ssh" &&
      e.name !== ".gnupg" && e.name !== "node_modules")
    .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) ||
      a.name.localeCompare(b.name));
  const entries = all.slice(0, 300)
    .map((e) => {
      let size: number | null = null, mtime = "";
      try {
        const st = fs.statSync(path.join(dir, e.name));
        size = e.isFile() ? st.size : null;
        mtime = st.mtime.toISOString();
      } catch { /* eltűnt bejegyzés */ }
      return { name: e.name, dir: e.isDirectory(), size, mtime,
        path: path.relative(root, path.join(dir, e.name)) };
    });
  return { dir: path.relative(root, dir) || ".", entries,
    total: all.length, truncated: all.length > entries.length };
}
export function fileListText(rel = "", root = os.homedir()): string {
  try {
    const r = listHomeFiles(rel, root);
    if (!r.entries.length) return `📁 ~/${r.dir}: üres (titokfájlok kihagyva).`;
    const shown = r.entries.slice(0, 60);
    const hidden = (r.total ?? r.entries.length) - shown.length;
    return [`📁 ~/${r.dir} (${r.total ?? r.entries.length} bejegyzés, titokfájlok kihagyva):`,
      ...shown.map((e: DynamicRecord) =>
        `${e.dir ? "📁" : "📄"} ${e.name}` +
        (e.size !== null ? ` (${Math.round(e.size / 1024)} KB)` : "")),
      // 0.9.25: a 60 feletti rész nem tűnik el némán.
      ...(hidden > 0 ? [`… további ${hidden} bejegyzés`] : [])]
      .join("\n");
  } catch (e) { return `Fájlkezelő hiba: ${errMsg(e)}`; }
}
export function readHomeTextFile(rel: string, root = os.homedir(),
    maxBytes = 65536): string {
  if (isSecretName(rel))
    throw new Error("titokfájl nem olvasható a fájlkezelőből");
  const full = resolveHomePath(rel, root);
  const st = fs.statSync(full);
  if (!st.isFile()) throw new Error("nem fájl");
  // 0.9.25: csak maxBytes olvasódik be — egy GB-os fájl előnézete nem
  // töltheti meg a memóriát. Érvénytelen korlát alapértékre esik.
  const cap = Number.isFinite(Number(maxBytes)) && Number(maxBytes) >= 1
    ? Math.min(1024 * 1024, Math.floor(Number(maxBytes))) : 65536;
  const buf = Buffer.alloc(Math.min(st.size, cap));
  const fd = fs.openSync(full, "r");
  try {
    let off = 0;
    while (off < buf.length) {
      const n = fs.readSync(fd, buf, off, buf.length - off, off);
      if (!n) break;
      off += n;
    }
  } finally { fs.closeSync(fd); }
  if (buf.includes(0)) throw new Error("bináris fájl, szövegként nem olvasható");
  return buf.toString("utf8") +
    (st.size > cap ? `\n…[csonkolva: ${cap} / ${st.size} bájt]` : "");
}
export function writeHomeFile(rel: string, data: Buffer,
    root = os.homedir()): string {
  if (isSecretName(rel))
    throw new Error("titokfájl nem írható a fájlkezelőből");
  if (data.length > 25 * 1024 * 1024)
    throw new Error("fájl túl nagy (max 25 MB)");
  const full = resolveHomePath(rel, root);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  // 0.9.25: atomi írás (tmp + rename) 0600 joggal — félbeszakadt írás
  // nem hagy csonka fájlt, feltöltött fájl nem világ-olvasható.
  const tmp = path.join(path.dirname(full),
    `.ns-tmp-${process.pid}-${Math.floor(Math.random() * 1e9).toString(36)}`);
  try {
    fs.writeFileSync(tmp, data, { mode: 0o600 });
    fs.renameSync(tmp, full);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* tmp már nincs */ }
    throw e;
  }
  return path.relative(root, full);
}
export function deleteHomeFile(rel: string, root = os.homedir()): string {
  if (isSecretName(rel))
    throw new Error("titokfájl nem törölhető a fájlkezelőből");
  const full = resolveHomePath(rel, root);
  const st = fs.statSync(full);
  if (st.isDirectory()) throw new Error("könyvtár nem törölhető innen");
  fs.unlinkSync(full);
  return path.relative(root, full);
}

// ================= Hang átírás + képfelismerés (Gemini) =================
const geminiInlineRetried = new Set<string>();
async function geminiInline(cfg: NovaConfig, prompt: string,
    mime: string, base64: string,
    fetchImpl: typeof fetch = globalThis.fetch): Promise<string> {
  const key = String(cfg.geminiKey || "");
  if (!key)
    return "Nincs Gemini kulcs megadva, ezért átírás/képfelismerés " +
      "nem elérhető (helyi whisper/tesseract nincs telepítve a Pi-n). " +
      "Add meg a kulcsot a Beállításokban, utána működik.";
  const model = String(cfg.geminiModel || "gemini-2.5-flash");
  // 0.9.25: a modellnév URL-útvonalba kerül — „../../” alak nem
  // irányíthatja át a kérést más API-útvonalra.
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(model))
    return "Gemini hiba: érvénytelen modellnév a beállításokban.";
  let r: Response;
  try {
    r = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { method: "POST", signal: AbortSignal.timeout(60000),
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [
        { text: prompt },
        { inlineData: { mimeType: mime, data: base64 } },
      ] }], generationConfig: { maxOutputTokens: 2048,
        thinkingConfig: { thinkingBudget: 0 } } }) });
  } catch (e) {
    return `Gemini hiba: hálózati hiba vagy időtúllépés (${errMsg(e)}).`;
  }
  const d = (await r.json().catch(() => ({}))) as DynamicRecord;
  if (!r.ok)
    return `Gemini hiba (${r.status}): ` +
      String(d.error?.message || "ismeretlen").slice(0, 200);
  const text = (d.candidates?.[0]?.content?.parts || [])
    .map((p: DynamicRecord) => p.text || "").join("").trim();
  if (text) return text;
  // 0.9.23 éles hiba: üres válasz (thinking/finishReason) — egyszer
  // újrapróbáljuk, utána őszinte okkal jelentünk.
  const reason = String(d.candidates?.[0]?.finishReason || "ismeretlen");
  if (!geminiInlineRetried.has(base64.slice(0, 64))) {
    geminiInlineRetried.add(base64.slice(0, 64));
    try { return await geminiInline(cfg, prompt, mime, base64, fetchImpl); }
    finally { geminiInlineRetried.delete(base64.slice(0, 64)); }
  }
  return `A modell nem adott vissza szöveget (finishReason: ${reason}). ` +
    "Próbáld újra, vagy küldj kisebb/élesebb anyagot.";
}
export async function transcribeAudio(cfg: NovaConfig, buf: Buffer,
    mime = "audio/ogg",
    fetchImpl: typeof fetch = globalThis.fetch): Promise<string> {
  // 0.9.25: üres/hibás típusú bemenet nem megy ki API-hívásként.
  if (!buf?.length) return "Gemini hiba: üres hangfájl, nincs mit átírni.";
  if (!/^audio\/[a-z0-9.+-]+(;.*)?$/i.test(String(mime || "")))
    return `Gemini hiba: nem támogatott hangformátum (${mime}).`;
  if (buf.length > 15 * 1024 * 1024)
    return "Hangfájl túl nagy átíráshoz (max 15 MB).";
  return geminiInline(cfg,
    "Írd át szó szerint magyarul ezt a hangüzenetet. Csak az átiratot " +
    "add vissza, magyarázat nélkül.",
    mime, buf.toString("base64"), fetchImpl);
}
export async function describeImage(cfg: NovaConfig, buf: Buffer,
    mime = "image/jpeg", question = "",
    fetchImpl: typeof fetch = globalThis.fetch): Promise<string> {
  if (!buf?.length) return "Gemini hiba: üres kép, nincs mit felismerni.";
  if (!/^image\/(jpeg|png|webp|gif|heic|heif)$/i.test(String(mime || "")))
    return `Gemini hiba: nem támogatott képformátum (${mime}).`;
  if (buf.length > 10 * 1024 * 1024)
    return "Kép túl nagy felismeréshez (max 10 MB).";
  return geminiInline(cfg,
    "Írd le magyarul, mi látható a képen. A képen lévő szöveget " +
    "röviden foglald össze, címet és rövid feliratokat kiolvashatsz, " +
    "hosszú szövegrészt ne idézz szó szerint." +
    (question ? ` Kérdés a képhez: ${question}` : ""),
    mime, buf.toString("base64"), fetchImpl);
}

// ================= Google naptár API (OAuth tokennel) =================
export async function googleCalendarEvents(cfg: NovaConfig,
    fetchImpl: typeof fetch = globalThis.fetch,
    limit = 10): Promise<string> {
  const fresh = await ensureFreshGoogleToken({ cfg, fetchImpl });
  if (!fresh.ok || !cfg.googleAccessToken)
    return "Naptár: Google nincs bekötve. Bekötés: Beállítások → Google " +
      "(saját Google Cloud projekt OAuth kliens, titok csak a felületen). " +
      (fresh.error ? `(${fresh.error})` : "");
  // 0.9.25: tört/érvénytelen limit nem megy ki maxResults=10.5-ként,
  // a hívás timeoutot kap.
  const lim = Number.isFinite(Number(limit)) && Number(limit) >= 1
    ? Math.min(50, Math.floor(Number(limit))) : 10;
  const url = "https://www.googleapis.com/calendar/v3/calendars/primary/events?" +
    new URLSearchParams({ timeMin: new Date().toISOString(),
      maxResults: String(lim),
      singleEvents: "true", orderBy: "startTime" });
  const r = await fetchImpl(url,
    { headers: { authorization: `Bearer ${cfg.googleAccessToken}` },
      signal: AbortSignal.timeout(15000) });
  const d = (await r.json().catch(() => ({}))) as DynamicRecord;
  if (!r.ok) return `Naptár hiba (${r.status}): ` +
    String(d.error?.message || "").slice(0, 200);
  // 0.9.25: törölt esemény nem közelgő esemény; cím/helyszín egy sor.
  const clean = (v: unknown) => String(v || "").replace(/[\r\n]+/g, " ");
  const items = (d.items || []).filter((e: DynamicRecord) =>
    e.status !== "cancelled");
  if (!items.length) return "📅 Naptár: nincs közelgő esemény.";
  return ["📅 Közelgő naptáresemények:",
    ...items.map((e: DynamicRecord) =>
      `- ${String(e.start?.dateTime || e.start?.date || "")
        .slice(0, 16).replace("T", " ")} | ${clean(e.summary) || "(nincs cím)"}` +
      (e.location ? ` | ${clean(e.location)}` : ""))].join("\n");
}
export function parseCalendarAdd(text: string, now = new Date()):
    DynamicRecord | null {
  const m = String(text || "").trim().match(
    /^(?:vedd fel a naptárba|naptárba|új esemény|esemény felvétel)[:\s]+(.+)$/i);
  if (!m) return null;
  let rest = (m[1] ?? "").trim();
  let at: Date | null = null;
  // 0.9.25: cím nélküli „holnap 9-kor” nem gyárt „kor” című eseményt:
  // vagy explicit időjelölés (-kor/órakor/ÓÓ:PP) + cím, vagy csupasz
  // óra + cím kell, a cím nem kezdődhet időjelöléssel.
  const dmRaw = rest.match(/^(ma|holnap|holnapután)\s+(?:(reggel|délelőtt|délben|délután|este)\s+)?(?:(\d{1,2})(?:[:.](\d{2}))?\s*(?:-kor|órakor|kor)|(\d{1,2})[:.](\d{2})|(\d{1,2})(?=\s+(?!(?:-kor|órakor|kor)\b)))\s*[:,-]?\s*(.+)$/i);
  const dm = dmRaw ? [dmRaw[0], dmRaw[1], dmRaw[2],
    dmRaw[3] ?? dmRaw[5] ?? dmRaw[7], dmRaw[4] ?? dmRaw[6],
    dmRaw[8]] as unknown as RegExpMatchArray : null;
  if (dm) {
    let hour = Number(dm[3]); const minute = Number(dm[4] || 0);
    if (hour > 23 || minute > 59) return null;
    // 0.9.23: napszak alkalmazása (délután 3 = 15:00, nem 03:00).
    if (/délután|este/.test(dm[2] || "") && hour < 12) hour += 12;
    if (/délben/.test(dm[2] || "") && hour < 11) hour += 12;
    at = new Date(now);
    at.setHours(hour, minute, 0, 0);
    const day = (dm[1] ?? "").toLowerCase();
    if (day === "holnap") at.setDate(at.getDate() + 1);
    else if (day === "holnapután") at.setDate(at.getDate() + 2);
    else if (at <= now) at.setDate(at.getDate() + 1);
    rest = (dm[5] ?? "").trim();
  } else {
    const iso = rest.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})\s*[:,-]?\s*(.+)$/);
    if (!iso) return null;
    if (Number(iso[2]) > 23 || Number(iso[3]) > 59) return null;
    at = new Date(`${iso[1]}T${String(iso[2]).padStart(2, "0")}:${iso[3]}:00`);
    // 0.9.23: érvénytelen dátum (2026-02-31) nem gördül át márciusra.
    // 0.9.25: 2026-13-01 Invalid Date — toISOString() kivételt dobna,
    // ezért előbb NaN-ellenőrzés, utána helyi komponens-egyezés.
    if (Number.isNaN(at.getTime()) ||
        `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}` !== iso[1])
      return null;
    rest = (iso[4] ?? "").trim();
  }
  if (!at || Number.isNaN(at.getTime()) || !rest) return null;
  return { summary: rest.slice(0, 200), start: at.toISOString(),
    end: new Date(at.getTime() + 3600000).toISOString() };
}
export async function googleCalendarAdd(cfg: NovaConfig,
    ev: DynamicRecord,
    fetchImpl: typeof fetch = globalThis.fetch): Promise<string> {
  const fresh = await ensureFreshGoogleToken({ cfg, fetchImpl });
  if (!fresh.ok || !cfg.googleAccessToken)
    return "Esemény nem készült: Google nincs bekötve. Bekötés: " +
      "Beállítások → Google (titok csak a felületen, chatbe ne írd).";
  const r = await fetchImpl(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    { method: "POST", signal: AbortSignal.timeout(15000),
      headers: { authorization: `Bearer ${cfg.googleAccessToken}`,
        "content-type": "application/json" },
      body: JSON.stringify({ summary: ev.summary,
        start: { dateTime: ev.start, timeZone: "Europe/Budapest" },
        end: { dateTime: ev.end, timeZone: "Europe/Budapest" } }) });
  const d = (await r.json().catch(() => ({}))) as DynamicRecord;
  if (!r.ok) return `Esemény felvétel sikertelen (${r.status}): ` +
    String(d.error?.message || "").slice(0, 200) +
    " (calendar.events scope kell, újra-bekötés lehet szükséges)";
  return `📅 Esemény felvéve a naptárba: ${ev.summary} — ` +
    `${String(ev.start).slice(0, 16).replace("T", " ")} (id: ${d.id || "?"})`;
}
