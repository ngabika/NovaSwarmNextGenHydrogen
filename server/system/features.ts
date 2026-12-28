// 0.9.16 új funkciók (Ren javaslata, Gábor jóváhagyásával 2026-12-26):
// emlékeztető természetes magyar nyelven, fájlkeresés a gazdagépen
// (korlátozott, titokfájlokat kihagyva). Külső tartalom = adat.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DynamicRecord } from "../state/index.js";
import { safeFetchResponse } from "./safeFetch.js";

// ---- Emlékeztető: „emlékeztess holnap 9-kor ...", „20 perc múlva ..." ----
export function parseReminder(text: string, now = new Date()): DynamicRecord | null {
  const t = String(text || "").trim();
  const m = t.match(/^(?:emlékeztess|emlekeztess|szólj|szolj)\s+(.+)$/i);
  if (!m) return null;
  let rest = (m[1] ?? "").trim();
  let at: Date | null = null;
  let mm = rest.match(/^(\d{1,4})\s*(perc|óra|ora|nap)\s+múlva\s*[:,-]?\s*(.+)$/i);
  if (mm) {
    const n = Number(mm[1]);
    const unit = (mm[2] ?? "").toLowerCase();
    const ms = unit === "perc" ? n * 60000
      : unit === "nap" ? n * 86400000 : n * 3600000;
    if (!(n >= 1) || ms > 366 * 86400000) return null;
    at = new Date(now.getTime() + ms);
    rest = (mm[3] ?? "").trim();
  } else {
    // 0.9.25: az időjelölésnek (-kor/órakor vagy ÓÓ:PP) ténylegesen
    // szerepelnie kell, különben a regex backtrackelve „kor”/„30”
    // szövegű emlékeztetőt gyártott tárgy nélkül („holnap 9-kor”).
    mm = rest.match(/^(ma|holnap|holnapután)?\s*(reggel|délelőtt|délben|délután|este)?\s*(?:(\d{1,2})(?:[:.](\d{2}))?\s*(?:-kor|órakor|kor)|(\d{1,2})[:.](\d{2}))\s*[:,-]?\s*(.+)$/i);
    if (!mm) return null;
    // A két idő-alak csoportjai egységesítve: óra=3|5, perc=4|6.
    mm = [mm[0], mm[1], mm[2], mm[3] ?? mm[5], mm[4] ?? mm[6], mm[7]] as unknown as RegExpMatchArray;
    let hour = Number(mm[3]); const minute = Number(mm[4] || 0);
    // 0.9.23: napszak (délután 3 = 15:00).
    if (/délután|este/.test(mm[2] || "") && hour < 12) hour += 12;
    if (/délben/.test(mm[2] || "") && hour < 11) hour += 12;
    if (!(hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59)) return null;
    at = new Date(now);
    at.setHours(hour, minute, 0, 0);
    const day = (mm[1] ?? "").toLowerCase();
    if (day === "holnap") at.setDate(at.getDate() + 1);
    else if (day === "holnapután") at.setDate(at.getDate() + 2);
    else if (at <= now) at.setDate(at.getDate() + 1); // ma már elmúlt -> holnap
    rest = (mm[5] ?? "").trim();
  }
  const what = rest.replace(/^(hogy|arra,? hogy|arról,? hogy)\s+/i, "").trim();
  if (!at || !what) return null;
  return { at: at.toISOString(), text: what.slice(0, 300) };
}
export function reminderJob(parsed: DynamicRecord): DynamicRecord {
  return { id: "cron-" + Date.now().toString(36) +
      Math.floor(Math.random() * 1e4).toString(36),
    name: `emlékeztető: ${String(parsed.text).slice(0, 60)}`,
    action: `/emlékeztető: ${parsed.text}`,
    schedule: { type: "once", at: parsed.at }, enabled: true };
}

// ---- Fájlkeresés a gazdagépen: csak a home alatt, mélység/darab
// korláttal, titok- és rendszerkönyvtárak kihagyásával. Csak olvasás.
const SKIP_DIRS = new Set(["node_modules", ".git", ".ssh", ".gnupg",
  ".aws", ".cache", "dist", "__pycache__"]);
// 0.9.25: .envrc, auth.json, config.yaml/toml/ini és kubeconfig is
// titokfájl (korábban kereshető volt a nevük).
const SECRET_FILE_RE =
  /(^\.env($|\.)|\.env$|^\.envrc$|credentials|secret|\.pem$|\.key$|\.p12$|\.pfx$|id_(rsa|ed25519|ecdsa|dsa)|vault|config[^/]*\.(json|ya?ml|toml|ini)$|^auth\.json$|^kubeconfig$|password|jelszo|jelszó|ren-key|ren-session|api[-_]?key|token|session|\.netrc$|\.npmrc$|authorized_keys$|ns-[^/]*(token|key|session))/i;
const foldHu = (s: string) => s.toLowerCase()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function searchFiles(query: string,
    opts: DynamicRecord = {}): string {
  const q = foldHu(String(query || "").trim());
  if (!q) return "Fájlkeresés: üres keresőszó.";
  const root = opts.root || os.homedir();
  // 0.9.25: érvénytelen korlát nem adhat „nincs találat”-ot 0 vizsgálattal.
  const maxHits = Number.isFinite(Number(opts.maxHits)) && Number(opts.maxHits) >= 1
    ? Math.min(200, Math.floor(Number(opts.maxHits))) : 30;
  const maxDepth = Number.isFinite(Number(opts.maxDepth)) && Number(opts.maxDepth) >= 0
    ? Math.min(12, Math.floor(Number(opts.maxDepth))) : 6;
  const hits: string[] = [];
  let scanned = 0;
  const walk = (dir: string, depth: number) => {
    if (hits.length >= maxHits || depth > maxDepth || scanned > 20000) return;
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { return; }
    for (const e of entries) {
      if (hits.length >= maxHits || scanned > 20000) return;
      scanned++;
      const full = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue; // symlink cél nem kereshető
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !e.name.startsWith("."))
          walk(full, depth + 1);
      } else if (e.isFile() && !SECRET_FILE_RE.test(e.name) &&
          // 0.9.25: ékezet nélküli keresés is talál („jelentes” →
          // „jelentés.pdf”).
          foldHu(e.name).includes(q)) {
        let size = "?";
        try { size = `${Math.round(fs.statSync(full).size / 1024)} KB`; }
        catch {}
        hits.push(`- ${full.replace(root, "~")} (${size})`);
      }
    }
  };
  walk(root, 0);
  return hits.length
    ? `Fájlkeresés („${query}”, home alatt, titokfájlok kihagyva): ` +
      `${hits.length} találat\n${hits.join("\n")}`
    : `Fájlkeresés („${query}”): nincs találat a home alatt ` +
      `(${scanned} bejegyzés átnézve, titokfájlok kihagyva).`;
}

// ---- Router felületi aktivitás (0.9.16): a Pi-n futó továbbítás
// (scripts/router-forward.py) csak metaadatot naplóz JSONL-be: idő,
// metódus, útvonal (query nélkül), státusz, válaszméret, eseménycímke.
// Jelszó, token, süti, kérés/válasz törzs SOHA nem kerül a naplóba,
// ezért a NovaSwarm látja, mit csinált Gábor a router felületén,
// de a jelszót nem látja és nem rögzíti. A router jelszót a
// NovaSwarm csak a saját vaultjában tárolja, ha Gábor a Beállítások
// Router jelszó mezőben megadja.
export function sanitizeRouterPath(raw: unknown): string {
  const p = String(raw || "/").split("?")[0]?.split("#")[0]?.slice(0, 200) || "/";
  // 0.9.25: JWT/reset-token szegmens is redaktálva (nem csak hex):
  // hosszú, betű+szám kevert szegmens útvonalban szinte mindig token.
  return p.split("/").map((seg) =>
    seg.length >= 20 && /^[A-Za-z0-9._~%+-]+$/.test(seg) &&
    /[A-Za-z]/.test(seg) && /\d/.test(seg) ? "[redacted]" : seg)
    .join("/") || "/";
}
const ROUTER_EVENT_HU: Record<string, string> = {
  login_page: "bejelentkező oldal megnyitva",
  login_attempt_ok_or_redirect: "belépési kísérlet (router elfogadta/átirányított)",
  login_attempt_failed: "belépési kísérlet elutasítva",
  logout: "kijelentkezés",
  api: "router API hívás",
  page: "oldalbetöltés",
};
export function routerActivityText(logPath: string, limit = 15): string {
  let lines: string[] = [];
  try {
    // 0.9.25: csak a napló vége olvasódik (max 256 KB), egy korlátlanul
    // növő JSONL nem töltheti meg a Pi memóriáját.
    const fd = fs.openSync(logPath, "r");
    try {
      const size = fs.fstatSync(fd).size;
      const take = Math.min(size, 256 * 1024);
      const buf = Buffer.alloc(take);
      fs.readSync(fd, buf, 0, take, size - take);
      let text = buf.toString("utf8");
      if (take < size) text = text.slice(text.indexOf("\n") + 1);
      lines = text.trim().split("\n").filter(Boolean);
    } finally { fs.closeSync(fd); }
  } catch {
    return "Router aktivitás: még nincs napló. A továbbítás a Pi-n fut " +
      "(Tailscale 100.84.36.126:18080 → router), amint megnyitod a " +
      "router felületét rajta keresztül, itt látom az eseményeket. " +
      "Jelszót nem naplózok és nem látok.";
  }
  const events: DynamicRecord[] = [];
  for (const ln of lines.slice(-200)) {
    try {
      const r = JSON.parse(ln) as DynamicRecord;
      // Csak ismert metaadat-mezők, minden más eldobva (titokvédelem).
      // 0.9.25: ismeretlen event-érték sem kerül ki nyersen (a napló
      // tartalma adat, nem megbízható szöveg).
      const ev = String(r.event || "page");
      events.push({ at: String(r.at || ""),
        method: /^[A-Z]{2,10}$/.test(String(r.method || ""))
          ? String(r.method) : "?",
        path: sanitizeRouterPath(r.path), status: Number(r.status) || 0,
        responseBytes: Number(r.responseBytes) || 0,
        event: ROUTER_EVENT_HU[ev] ? ev : "page" });
    } catch { /* hibás sor kihagyva */ }
  }
  if (!events.length)
    return "Router aktivitás: a napló üres, még nem volt esemény a " +
      "továbbításon keresztül. Jelszót nem naplózok és nem látok.";
  // 0.9.25: NaN limit nem jelenthet „minden eseményt”.
  const lim = Number.isFinite(Number(limit)) && Number(limit) >= 1
    ? Math.min(100, Math.floor(Number(limit))) : 15;
  const last = events.slice(-lim);
  const fmt = (e: DynamicRecord) => {
    const parsed = e.at ? new Date(e.at) : null;
    const when = parsed && !Number.isNaN(parsed.getTime())
      ? parsed.toLocaleString("hu-HU", { timeZone: "Europe/Budapest" }) : "?";
    const label = ROUTER_EVENT_HU[e.event] || e.event;
    return `- ${when} — ${label}: ${e.method} ${e.path} → HTTP ${e.status}` +
      ` (${e.responseBytes} bájt válasz)`;
  };
  const logins = events.filter((e) => String(e.event).startsWith("login_attempt"));
  // 0.9.25: az összesítő a vizsgált ablakot mondja, nem állítja a
  // teljes naplóról azt, amit csak az utolsó 200 sorból tud.
  const windowNote = lines.length > events.length
    ? `, a napló utolsó ${events.length} eseményét vizsgáltam` : "";
  return [
    `Router felületi aktivitás (utolsó ${last.length} esemény${windowNote}):`,
    ...last.map(fmt),
    logins.length
      ? `Belépési kísérletek: ${logins.length} db a vizsgált ablakban, utolsó: ` +
        `${ROUTER_EVENT_HU[logins[logins.length - 1]?.event] || ""}.`
      : "Belépési kísérlet nem volt a vizsgált ablakban.",
    "Amit látok: idő, metódus, útvonal, státusz, válaszméret, " +
      "belépési esemény. Amit nem látok és nem rögzítek: jelszó, " +
      "token, süti, kérés/válasz tartalma.",
  ].join("\n");
}
export function isRouterActivityRequest(text: string): boolean {
  const t = String(text || "").trim().toLowerCase();
  return /^\/router-aktivitas\b/.test(t) ||
    /router.*(aktivitás|aktivitas|mit csináltam|mit csinaltam|láttad|lattad|mit látsz|mit latsz|esemény|esemeny)/.test(t) ||
    /(mit csináltam|mit csinaltam).{0,30}router/.test(t) ||
    /^router aktivitás/.test(t);
}


// ---- 0.9.19 árfigyelés: URL + célár, ellenőrzéskor az oldalon talált
// legkisebb pénznemes ár. Őszinte korlát: JS-renderelt árakat a sima
// letöltés nem lát, ilyenkor „nem találtam árat” a válasz, nem tipp.
export interface PriceWatch { id: string; url: string; target: number;
  currency: string; name: string; addedAt: string; lastPrice?: number;
  lastCheckAt?: string }
// 0.9.25: árfigyelés csak publikus http(s) URL-re — a szerveroldali
// letöltés nem érhet el LAN/metadata címet (SSRF), hitelesítő adatot
// tartalmazó URL sem tárolható.
export function isPublicPriceUrl(raw: unknown): boolean {
  let url: URL;
  try { url = new URL(String(raw || "")); } catch { return false; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password)
    return false;
  const h = url.hostname.toLowerCase().replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (!h || h === "localhost" ||
      /\.(local|lan|home|home\.arpa|internal)$/.test(h)) return false;
  if (/^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const o = h.split(".").map(Number);
    if (o.some((n) => n > 255)) return false;
    const [a = 0, b = 0] = o;
    return !(a === 0 || a === 10 || a === 127 ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) ||
      a >= 224);
  }
  if (h.includes(":")) // IPv6: csak globális unicast (2000::/3)
    return /^[23][0-9a-f]{3}:/.test(h);
  return h.includes(".");
}
export function parsePriceWatch(text: string): DynamicRecord | null {
  const t = String(text || "").trim();
  // 0.9.25: a célár egyetlen szám-token (ezres csoportokkal vagy
  // tizedessel, magyar vesszővel is: 19,99 €), a számmal kezdődő
  // terméknév („2 db-os csomag”) nem olvad bele a célárba.
  const m = t.match(/^(?:figyeld az árat|árfigyelés|figyelj árat)[:\s]+(\S+)\s+(?:célár\s*)?(\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(ft|huf|€|eur|\$|usd)?\s*(.*)$/i);
  if (!m) return null;
  const rawTarget = String(m[2]).trim();
  const target = /^\d{1,3}([ .]\d{3})+(,\d{1,2})?$/.test(rawTarget)
    ? Number(rawTarget.replace(/[ .]/g, "").replace(",", "."))
    : Number(rawTarget.replace(/\s/g, "").replace(",", "."));
  if (!isPublicPriceUrl(m[1]) || !(target > 0) ||
      !Number.isFinite(target)) return null;
  return { url: m[1], target,
    currency: /€|eur/i.test(m[3] || "") ? "€"
      : /\$|usd/i.test(m[3] || "") ? "$" : "Ft",
    name: (m[4] ?? "").trim().slice(0, 80) };
}
export interface ExtractedPrice { amount: number; currency: string }
export function extractPricePairs(html: string): ExtractedPrice[] {
  // 0.9.25: HTML-entitások dekódolva — „12&nbsp;990 Ft” nem 990 Ft,
  // „19,99 &euro;” is ár. Az &amp; utoljára, dupla dekódolás ellen.
  const text = String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const n = Number(dec);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
    })
    .replace(/&nbsp;/gi, "\u00a0").replace(/&euro;/gi, "€")
    .replace(/&dollar;/gi, "$").replace(/&pound;/gi, "£")
    .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
  const out: ExtractedPrice[] = [];
  const amount = (raw: string, currency: string): number => {
    const s = raw.trim();
    // 0.9.25: amerikai formátum csak dollárnál ($1,299.99 nem 1,29 $);
    // €/Ft esetén a vessző tizedesjel marad.
    if (currency === "$" && /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s))
      return Number(s.replace(/,/g, ""));
    if (/^\d{1,3}([\s.]\d{3})+(,\d{1,2})?$/.test(s))
      return Number(s.replace(/[\s.]/g, "").replace(",", "."));
    return Number(s.replace(/\s/g, "").replace(",", "."));
  };
  const cur = (c: string) => /€|eur/i.test(c) ? "€" : /\$|usd/i.test(c) ? "$" : "Ft";
  const num = String.raw`\d{1,3}(?:[\s.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
  const suffix = new RegExp(`(${num})\\s*(Ft|HUF|€|EUR|\\$|USD)`, "gi");
  const prefix = new RegExp(`(€|EUR|\\$|USD)\\s*(${num})`, "gi");
  let m: RegExpExecArray | null;
  while ((m = suffix.exec(text)) && out.length < 50) {
    const c = cur(m[2] ?? ""), n = amount(m[1] ?? "", c);
    if (n >= 1 && n <= 100_000_000) out.push({ amount: n, currency: c });
  }
  while ((m = prefix.exec(text)) && out.length < 50) {
    const c = cur(m[1] ?? ""), n = amount(m[2] ?? "", c);
    if (n >= 1 && n <= 100_000_000) out.push({ amount: n, currency: c });
  }
  return out;
}
export function extractPrices(html: string): number[] {
  return extractPricePairs(html).map((p) => p.amount)
    .filter((n) => n >= 100);
}
function priceWatchFile(dataDir: string) {
  return path.join(dataDir, "price-watches.json");
}
export function listPriceWatches(dataDir: string): PriceWatch[] {
  try {
    const v = JSON.parse(fs.readFileSync(priceWatchFile(dataDir), "utf8"));
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function savePriceWatches(dataDir: string, list: PriceWatch[]) {
  const file = priceWatchFile(dataDir);
  fs.writeFileSync(file + ".tmp", JSON.stringify(list, null, 2),
    { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
}
export function addPriceWatch(dataDir: string,
    parsed: DynamicRecord): string {
  // 0.9.25: a tárolás sem bízik a hívóban — belső URL / érvénytelen
  // célár nem kerülhet a listába (ellenőrzéskor SSRF lenne).
  const target = Number(parsed.target);
  if (!isPublicPriceUrl(parsed.url) || !(target > 0) ||
      !Number.isFinite(target))
    return "🏷️ Árfigyelést nem állítottam be: csak publikus http(s) " +
      "URL és pozitív célár adható meg (belső/LAN cím nem figyelhető).";
  const list = listPriceWatches(dataDir);
  const curRaw = String(parsed.currency || "Ft");
  const w: PriceWatch = {
    id: "pw-" + Date.now().toString(36) + "-" +
      Math.floor(Math.random() * 1e6).toString(36),
    url: String(parsed.url), target,
    currency: /€|eur/i.test(curRaw) ? "€"
      : /\$|usd/i.test(curRaw) ? "$" : "Ft",
    name: String(parsed.name || "").slice(0, 80),
    addedAt: new Date().toISOString() };
  list.push(w);
  savePriceWatches(dataDir, list);
  return `🏷️ Árfigyelés beállítva: ${w.name || w.url} — célár ` +
    `${w.target.toLocaleString("hu-HU")} ${w.currency}. ` +
    "Ellenőrzés: „árfigyelés ellenőrzés”.";
}
export function priceWatchListText(dataDir: string): string {
  const list = listPriceWatches(dataDir);
  if (!list.length)
    return "🏷️ Nincs árfigyelés. Beállítás: „figyeld az árat: " +
      "https://… 50000 Ft terméknév”.";
  return "🏷️ Árfigyelések:\n" + list.map((w, i) =>
    `${i + 1}. ${w.name || w.url} — célár ` +
    `${Number(w.target || 0).toLocaleString("hu-HU")} ${w.currency || "Ft"}` +
    (w.lastPrice ? `, utolsó ár ${Number(w.lastPrice).toLocaleString("hu-HU")} ` +
      `${w.currency || "Ft"} (${w.lastCheckAt || "?"})` : ", még nem ellenőrizve")
  ).join("\n");
}
export async function checkPriceWatches(dataDir: string,
    fetchFn?: typeof fetch): Promise<string> {
  const list = listPriceWatches(dataDir);
  if (!list.length) return priceWatchListText(dataDir);
  const lines: string[] = [];
  for (const w of list) {
    // 0.9.25: kézzel szerkesztett/régi lista belső URL-je sem töltődik le.
    if (!isPublicPriceUrl(w.url)) {
      lines.push(`- ${w.name || w.url}: nem publikus URL, ellenőrzést nem futtattam (SSRF-védelem).`);
      continue;
    }
    try {
      const r = fetchFn
        ? await fetchFn(w.url, { signal: AbortSignal.timeout(15000),
            headers: { "user-agent": "Mozilla/5.0 NovaSwarm" } })
        : await safeFetchResponse(w.url,
            { headers: { "user-agent": "Mozilla/5.0 NovaSwarm" } });
      if (!r.ok) {
        lines.push(`- ${w.name || w.url}: ellenőrzés hiba (HTTP ${r.status}), árat nem frissítettem.`);
        continue;
      }
      // 0.9.25: átirányítás belső címre nem dolgozható fel, és a
      // válaszméret korlátozott (óriás oldal nem tölti meg a memóriát).
      if (r.url && !isPublicPriceUrl(r.url)) {
        lines.push(`- ${w.name || w.url}: átirányítás nem publikus címre, árat nem frissítettem.`);
        continue;
      }
      const declared = Number(r.headers?.get?.("content-length") || 0);
      if (declared > 2_000_000) {
        lines.push(`- ${w.name || w.url}: túl nagy válasz (${declared} bájt), árat nem frissítettem.`);
        continue;
      }
      // 0.9.23: csak a figyelt pénznem árai számítanak.
      const prices = extractPricePairs((await r.text()).slice(0, 1_000_000))
        .filter((p) => p.currency === w.currency).map((p) => p.amount);
      w.lastCheckAt = new Date().toISOString();
      if (!prices.length) {
        lines.push(`- ${w.name || w.url}: nem találtam árat az oldalon ` +
          "(lehet JS-renderelt ár, ilyenkor a böngészőben nézem meg).");
        continue;
      }
      w.lastPrice = Math.min(...prices);
      lines.push(`- ${w.name || w.url}: legkisebb talált ár ` +
        `${w.lastPrice.toLocaleString("hu-HU")} ${w.currency}, célár ` +
        `${w.target.toLocaleString("hu-HU")} ${w.currency} — ` +
        (w.lastPrice <= w.target ? "✅ CÉLÁR ALATT!" : "még felette van."));
    } catch (e) {
      lines.push(`- ${w.name || w.url}: ellenőrzés hiba ` +
        `(${e instanceof Error ? e.message : String(e)}).`);
    }
  }
  savePriceWatches(dataDir, list);
  return "🏷️ Árfigyelés ellenőrzés:\n" + lines.join("\n");
}

// ---- 0.9.19 HA riasztás-összegzés a jelentésből: csak a cselekvést
// igénylő tételek (elérhetetlen, alacsony akku, frissítés).
export function haAlertSummary(report: string): string {
  const lines = String(report || "").split("\n");
  const alerts: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i] ?? "";
    if (!(/⚠️|🪫|elérhető frissítés|Alacsony akku|Elérhetetlen/.test(l) &&
        !/nincs elérhető frissítés|Nincs elérhetetlen|^[^0-9]*0\s+(elérhetetlen|riasztás)/i.test(l)))
      continue;
    alerts.push(l);
    // 0.9.25: a frissítés-fejléc után a konkrét tételek („- Core: 1 → 2”)
    // is az összegzésbe tartoznak, különben nem derül ki, mi frissíthető.
    if (/elérhető frissítés/.test(l))
      while (i + 1 < lines.length && /^- /.test(lines[i + 1] ?? ""))
        alerts.push(lines[++i] ?? "");
  }
  return alerts.length
    ? "🚨 Home Assistant riasztások:\n" + alerts.join("\n")
    : "✅ Home Assistant: nincs riasztás (nincs elérhetetlen entitás, " +
      "alacsony akku vagy elérhető frissítés a jelentés alapján).";
}
