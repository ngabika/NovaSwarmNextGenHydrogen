// 0.9.14 új funkciók (Ren javaslata, Gábor jóváhagyásával 2026-12-26):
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
