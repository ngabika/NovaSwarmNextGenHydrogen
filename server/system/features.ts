// 0.9.15 új funkciók (Ren javaslata, Gábor jóváhagyásával 2026-12-26):
// emlékeztető természetes magyar nyelven, fájlkeresés a gazdagépen
// (korlátozott, titokfájlokat kihagyva). Külső tartalom = adat.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DynamicRecord } from "../state/index.js";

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
    mm = rest.match(/^(ma|holnap|holnapután)?\s*(?:reggel|délelőtt|délben|délután|este)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:-?kor|órakor|h)?\s*[:,-]?\s*(.+)$/i);
    if (!mm || !/kor|órakor|\d[:.]\d{2}/i.test(rest)) return null;
    const hour = Number(mm[2]), minute = Number(mm[3] || 0);
    if (!(hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59)) return null;
    at = new Date(now);
    at.setHours(hour, minute, 0, 0);
    const day = (mm[1] ?? "").toLowerCase();
    if (day === "holnap") at.setDate(at.getDate() + 1);
    else if (day === "holnapután") at.setDate(at.getDate() + 2);
    else if (at <= now) at.setDate(at.getDate() + 1); // ma már elmúlt -> holnap
    rest = (mm[4] ?? "").trim();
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
const SECRET_FILE_RE =
  /(^\.env|credentials|secret|\.pem$|\.key$|id_rsa|id_ed25519|vault|config\.json$|password|jelszo|jelszó)/i;
export function searchFiles(query: string,
    opts: DynamicRecord = {}): string {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return "Fájlkeresés: üres keresőszó.";
  const root = opts.root || os.homedir();
  const maxHits = opts.maxHits ?? 30, maxDepth = opts.maxDepth ?? 6;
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
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !e.name.startsWith("."))
          walk(full, depth + 1);
      } else if (e.isFile() && !SECRET_FILE_RE.test(e.name) &&
          e.name.toLowerCase().includes(q)) {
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

// ---- Router felületi aktivitás (0.9.15): a Pi-n futó továbbítás
// (scripts/router-forward.py) csak metaadatot naplóz JSONL-be: idő,
// metódus, útvonal (query nélkül), státusz, válaszméret, eseménycímke.
// Jelszó, token, süti, kérés/válasz törzs SOHA nem kerül a naplóba,
// ezért a NovaSwarm látja, mit csinált Gábor a router felületén,
// de a jelszót nem látja és nem rögzíti. A router jelszót a
// NovaSwarm csak a saját vaultjában tárolja, ha Gábor a Beállítások
// Router jelszó mezőben megadja.
export function sanitizeRouterPath(raw: unknown): string {
  const p = String(raw || "/").split("?")[0]?.split("#")[0]?.slice(0, 200) || "/";
  return p.split("/").map((seg) =>
    seg.length >= 24 && /^[0-9a-fA-F._-]+$/.test(seg) ? "[redacted]" : seg)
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
    lines = fs.readFileSync(logPath, "utf8").trim().split("\n")
      .filter(Boolean);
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
      events.push({ at: String(r.at || ""), method: String(r.method || "?").slice(0, 10),
        path: sanitizeRouterPath(r.path), status: Number(r.status) || 0,
        responseBytes: Number(r.responseBytes) || 0,
        event: String(r.event || "page") });
    } catch { /* hibás sor kihagyva */ }
  }
  if (!events.length)
    return "Router aktivitás: a napló üres, még nem volt esemény a " +
      "továbbításon keresztül. Jelszót nem naplózok és nem látok.";
  const last = events.slice(-limit);
  const fmt = (e: DynamicRecord) => {
    const when = e.at ? new Date(e.at).toLocaleString("hu-HU",
      { timeZone: "Europe/Budapest" }) : "?";
    const label = ROUTER_EVENT_HU[e.event] || e.event;
    return `- ${when} — ${label}: ${e.method} ${e.path} → HTTP ${e.status}` +
      ` (${e.responseBytes} bájt válasz)`;
  };
  const logins = events.filter((e) => String(e.event).startsWith("login_attempt"));
  return [
    `Router felületi aktivitás (utolsó ${last.length} esemény, összesen ` +
      `${events.length} a naplóban):`,
    ...last.map(fmt),
    logins.length
      ? `Belépési kísérletek: ${logins.length} db, utolsó: ` +
        `${ROUTER_EVENT_HU[logins[logins.length - 1]?.event] || ""}.`
      : "Belépési kísérlet még nem volt a naplóban.",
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
