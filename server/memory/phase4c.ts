// NovaSwarm 0.9.3-C fázismodul (spec 3/12/13/14/16/17/18, Kimenet 2-4):
// vektor-memória (saját TF-IDF/koszinusz + hash embedding, tisztán Node, nulla
// függőség — NEM neurális embedding, őszintén jelölve), Obsidian vault író,
// Dreaming Light/Deep/REM + globális napi költséglimit, önmódosítás git
// snapshot/rollback + tiltott zónák + kulcsminta-blokk, sandbox dry-run tmp
// másolaton, backup/restore ütemezés + atomikus írás, OTA verzió-összehasonlítás
// ETag cache-sel, öndokumentáció, Telegram parancsok élő adatból, egységes
// üzenet-tár + cron/kanban modell, hardver-monitor + erőforrás-lassítás.
// Titok sosem kerül logba/válaszba; külső tartalom = adat, nem utasítás.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFile, execFileSync } from "node:child_process";

let ctx: any = null; // {cfg,audit,saveCfg,DATA,DIR,VERSION,db,memorySearch,memoryCount,
                //  spendToday,statusText,setLockdown,telegramSend,fetchImpl}
const audit = (e, d) => { try { ctx?.audit?.(e, d); } catch {} };
const clamp01 = (x) => Math.max(0, Math.min(1, Number(x) || 0));
export const PHASE4C_HELP = `/statusz — státusz + költséglimit + hardver (élő adat)
/kanban — kanban tábla állapota
/memoria [keresés] — memóriák listája / szemantikai keresés
/modell — aktuális modell-beállítások
/keres <kérdés> — szemantikai keresés a memóriában (TF-IDF)
/veszleallito — vészleállító (LOCKDOWN BE)
/backup — biztonsági mentés állapota (/backup most = azonnali mentés)
/ota — frissítés-ellenőrzés a konfigurált GitHub forrásból`;

export function initPhase4c(c): any {
  ctx = c;
  const cfg = ctx.cfg;
  // Globális napi költséglimit: alapból BE, 1 USD/nap (spec 14.3).
  if (cfg.dailyCostLimitEnabled === undefined) cfg.dailyCostLimitEnabled = true;
  if (cfg.dailyCostLimitUsd === undefined) cfg.dailyCostLimitUsd = 1;
  if (cfg.ollamaUrl === undefined) cfg.ollamaUrl = "http://127.0.0.1:11434";
  if (cfg.ollamaModel === undefined) cfg.ollamaModel = "";
  if (cfg.backupSchedule === undefined) cfg.backupSchedule = "daily";
  if (cfg.backupHour === undefined) cfg.backupHour = 2;
  if (cfg.lastBackupAt === undefined) cfg.lastBackupAt = null;
  if (!Array.isArray(cfg.cronJobs)) cfg.cronJobs = [];
  if (cfg.otaCache === undefined) cfg.otaCache = null;
  // OTA konfigurált GitHub forrás (felülírható otaUrl beállítással).
  if (!cfg.otaUrl) cfg.otaUrl =
    "https://api.github.com/repos/ngabika/NovaSwarmNextGenHydrogen/releases/latest";
  return ctx;
}

// ================= 14.1 Vektor-memória (TF-IDF + hash embedding) =================
// Őszinte jelölés: ez lexikális TF-IDF/koszinusz és hash embedding, nem tanult
// neurális embedding — rokon értelmű, de közös szót nem tartalmazó szöveget
// nem talál meg. Cserébe beágyazható, tisztán Node, nulla függőség/költés.
export const VECTOR_METHOD =
  "saját TF-IDF + koszinusz és hash embedding (lexikális, nem neurális)";
const STOP = new Set(("a az és is hogy nem van volt el meg le fel ki be át rá " +
  "the and for with this that from are was were").split(" "));
export function tokenize(text): any {
  return String(text || "").toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
}
export function hashEmbedding(text, dim = 128): any {
  const v = new Array(dim).fill(0);
  for (const tok of tokenize(text)) {
    const h = crypto.createHash("sha256").update(tok).digest();
    const idx = h.readUInt32BE(0) % dim;
    v[idx] += (h[4] & 1) ? 1 : -1; // előjeles hashing: ütközés kevésbé torzít
  }
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}
export function cosine(a, b): any {
  if (!a?.length || a.length !== b?.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}
export class VectorMemory {
  docs: any; method: any;
  constructor() { this.docs = new Map(); this.method = VECTOR_METHOD; }
  add(id, text, meta: any = {}) {
    this.docs.set(String(id), { id, text: String(text), meta,
      tokens: tokenize(text), embedding: hashEmbedding(text) });
    return this;
  }
  remove(id) { return this.docs.delete(String(id)); }
  get size() { return this.docs.size; }
  #idf() {
    const df = new Map();
    for (const d of this.docs.values())
      for (const t of new Set(d.tokens)) df.set(t, (df.get(t) || 0) + 1);
    const n = this.docs.size;
    return (t) => Math.log(1 + n / (1 + (df.get(t) || 0)));
  }
  search(query, limit = 10) {
    const qTokens = tokenize(query);
    if (!qTokens.length || !this.docs.size) return [];
    const idf = this.#idf();
    const vec = (tokens) => {
      const tf = new Map();
      for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
      return new Map([...tf].map(([t, c]) => [t, (1 + Math.log(c)) * idf(t)]));
    };
    const qv = vec(qTokens), qEmb = hashEmbedding(query);
    const qNorm = Math.hypot(...qv.values()) || 1;
    const hits = [];
    for (const d of this.docs.values()) {
      const dv = vec(d.tokens);
      let dot = 0;
      for (const [t, w] of qv) dot += w * (dv.get(t) || 0);
      const tfidf = dot / (qNorm * (Math.hypot(...dv.values()) || 1));
      const hash = Math.max(0, cosine(qEmb, d.embedding));
      const score = 0.8 * tfidf + 0.2 * hash;
      if (score > 0) hits.push({ id: d.id, text: d.text, meta: d.meta,
        score: +score.toFixed(6), tfidf: +tfidf.toFixed(6),
        hashCosine: +hash.toFixed(6) });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
// Élő szemantikai keresés a server.js SQLite memóriáin (minden híváskor friss
// index — kis méretnél ez őszinte és mindig aktuális, nincs elavult cache).
export function semanticMemorySearch(query, limit = 10, db = ctx?.db): any {
  if (!db) return { hits: [], method: VECTOR_METHOD,
    note: "nincs bekötött memória-adatbázis" };
  const rows = db.prepare(
    "SELECT id,ts,text,source FROM memories WHERE COALESCE(archived,0)=0").all();
  const vm = new VectorMemory();
  for (const r of rows) vm.add(r.id, r.text, { ts: r.ts, source: r.source });
  return { hits: vm.search(query, limit), method: VECTOR_METHOD,
    indexed: rows.length };
}

// ================= 14.1 Obsidian vault író =================
export const slugify = (s) => String(s || "jegyzet").toLowerCase()
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "jegyzet";
export function obsidianNote({ title, body = "", tags = [], links = [],
  created = new Date().toISOString(), source = "novaswarm" }: any = {}): any {
  const cleanTags = [...new Set(tags.map((t) =>
    String(t).replace(/^#/, "").trim().toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9/_-]+/g, "-"))
    .filter(Boolean))];
  const cleanLinks = [...new Set(links.map((l) =>
    String(l).replace(/[\[\]|]/g, "").trim()).filter(Boolean))];
  const lines = ["---", `title: ${JSON.stringify(String(title || "Jegyzet"))}`,
    `created: ${created}`, `source: ${source}`,
    `tags: [${cleanTags.join(", ")}]`, "---", "",
    `# ${String(title || "Jegyzet")}`, "", String(body).trim(), ""];
  if (cleanTags.length) lines.push(cleanTags.map((t) => "#" + t).join(" "), "");
  if (cleanLinks.length) {
    lines.push("## Kapcsolódó", ...cleanLinks.map((l) => `- [[${l}]]`), "");
  }
  return lines.join("\n");
}
export function writeObsidianNote(vaultDir, note): any {
  fs.mkdirSync(vaultDir, { recursive: true, mode: 0o700 });
  const file = path.join(vaultDir, slugify(note.title) + ".md"); // slug: nincs traversal
  atomicWriteFile(file, obsidianNote(note));
  audit("obsidian.write", path.basename(file));
  return file;
}

// ================= 17.3 Atomikus írás (tmp + rename) =================
export function atomicWriteFile(file, content, mode = 0o600): any {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
  fs.writeFileSync(tmp, content, { mode });
  const fd = fs.openSync(tmp, "r"); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file); // atomikus: áramszünetnél régi vagy új, sosem fél
  try { fs.chmodSync(file, mode); } catch {}
  return file;
}

// ================= 14.3 Globális napi költséglimit =================
export const DEFAULT_DAILY_COST_LIMIT_USD = 1;
export function costGate({ spentUsd = 0, limitUsd = DEFAULT_DAILY_COST_LIMIT_USD,
  enabled = true, ollamaAvailable = false, warnRatio = 0.8 }: any = {}): any {
  const spent = Math.max(0, Number(spentUsd) || 0);
  const limit = Number(limitUsd);
  if (!enabled || !(limit > 0))
    return { state: "ok", provider: "cloud", notify: false, enabled: !!enabled,
      spentUsd: spent, limitUsd: limit, remainingUsd: null,
      message: "Napi költséglimit kikapcsolva." };
  const base = { enabled: true, spentUsd: spent, limitUsd: limit,
    remainingUsd: +Math.max(0, limit - spent).toFixed(6) };
  if (spent < limit * warnRatio)
    return { ...base, state: "ok", provider: "cloud", notify: false,
      message: `Költés ma $${spent.toFixed(4)} / $${limit} napi limit.` };
  if (spent < limit)
    return { ...base, state: "ollama", provider: "ollama", notify: false,
      ollamaSwitch: true,
      message: `Közeledik a napi $${limit} limit ($${spent.toFixed(4)}): ` +
        "átváltás jelölve lokális Ollama modellre." };
  if (ollamaAvailable)
    return { ...base, state: "ollama", provider: "ollama", notify: true,
      ollamaSwitch: true,
      notification: { channels: ["web", "telegram"], kind: "cost-limit-ollama",
        text: `Napi költséglimit elérve ($${spent.toFixed(4)} / $${limit}): ` +
          "csak lokális Ollama fut tovább." },
      message: `Napi limit elérve ($${spent.toFixed(4)} / $${limit}): Ollama mód.` };
  return { ...base, state: "stop", provider: null, notify: true,
    ollamaSwitch: false,
    notification: { channels: ["web", "telegram"], kind: "cost-limit-stop",
      text: `Napi költséglimit elérve ($${spent.toFixed(4)} / $${limit}), ` +
        "Ollama nem elérhető: modellhívások leállítva holnapig." },
    message: `Napi limit elérve ($${spent.toFixed(4)} / $${limit}), Ollama ` +
      "nem elérhető: leállás + értesítés." };
}
export function dailyCostStatus(over: any = {}): any {
  const cfg = ctx?.cfg || {};
  return costGate({
    spentUsd: over.spentUsd ?? ctx?.spendToday?.().usd ?? 0,
    limitUsd: over.limitUsd ?? cfg.dailyCostLimitUsd ?? DEFAULT_DAILY_COST_LIMIT_USD,
    enabled: over.enabled ?? cfg.dailyCostLimitEnabled !== false,
    ollamaAvailable: over.ollamaAvailable ?? !!cfg.ollamaModel,
    warnRatio: over.warnRatio });
}

// ================= 14.2 Dreaming Light / Deep / REM =================
// Szabály: Light nem ír tartósan, CSAK Deep ír (súlyozott pontozás alapján),
// REM álomnapló nem promóciós forrás.
export const DREAM_WEIGHTS = { frequency: 0.25, relevance: 0.25,
  diversity: 0.15, recency: 0.15, recurrence: 0.10, richness: 0.10 };
export function scoreCandidate(c, now = Date.now()): any {
  const ageDays = c.ts ? Math.max(0, (now - new Date(c.ts).getTime()) / 864e5)
    : (c.ageDays ?? 0);
  const unique = new Set(tokenize(c.text || "")).size;
  const parts = {
    frequency: clamp01((c.frequency ?? c.count ?? 1) / 5),
    relevance: clamp01(c.relevance ?? 0.5),
    diversity: clamp01(c.diversity ?? (c.queryCount ? c.queryCount / 4 : 0.25)),
    recency: Math.exp(-ageDays / 14),
    recurrence: clamp01((c.recurrence ?? c.daysSeen ?? 1) / 4),
    richness: clamp01(c.richness ?? unique / 20),
  };
  const score = Object.entries(DREAM_WEIGHTS)
    .reduce((a, [k, w]) => a + w * parts[k], 0);
  return { score: +score.toFixed(6), parts };
}
export function dreamingLight(items = []): any {
  const seen = new Map();
  for (const it of items) {
    const key = tokenize(it.text || "").join(" ") ||
      String(it.text || "").trim().toLowerCase();
    if (!key) continue;
    const prev = seen.get(key);
    if (prev) { prev.count++; prev.frequency = prev.count; }
    else seen.set(key, { ...it, count: it.count || 1,
      frequency: it.frequency ?? it.count ?? 1 });
  }
  // Light: csak jelölt-sorok, tartós írás NINCS.
  return { phase: "light", persisted: false,
    candidates: [...seen.values()],
    duplicatesRemoved: items.length - seen.size };
}
export function dreamingDeep(candidates = [], { threshold = 0.5, persist,
  now = Date.now() }: any = {}): any {
  if (typeof persist !== "function")
    throw new Error("Deep fázishoz persist függvény kell (csak ez ír tartósan)");
  const promoted = [], rejected = [];
  for (const c of candidates) {
    const { score, parts } = scoreCandidate(c, now);
    const row = { ...c, score, parts };
    if (score >= threshold) { persist(row); promoted.push(row); }
    else rejected.push(row);
  }
  return { phase: "deep", persisted: true, threshold, promoted, rejected };
}
export function dreamingRem(items = [], { writeDiary }: any = {}): any {
  const freq = new Map();
  for (const it of items)
    for (const t of new Set(tokenize(it.text || "")))
      freq.set(t, (freq.get(t) || 0) + 1);
  const themes = [...freq].filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([theme, count]) => ({ theme, count }));
  const diary = ["# Álomnapló (REM)", "",
    "Ez összegzés emberi olvasásra, NEM promóciós forrás: innen semmi nem " +
    "kerül tartós memóriába.", "",
    themes.length ? "Visszatérő témák: " +
      themes.map((t) => `${t.theme} (${t.count}×)`).join(", ")
      : "Nem találtam visszatérő témát a friss emlékanyagban.", ""].join("\n");
  if (writeDiary) writeDiary(diary);
  return { phase: "rem", persisted: false, promoted: [], themes, diary };
}
export function runDreamingCycle({ items = [], persist, writeDiary,
  threshold = 0.5, cost = dailyCostStatus(), now = Date.now() }: any = {}): any {
  if (cost.state === "stop")
    return { ok: false, phase: "blocked", cost,
      error: cost.message, notification: cost.notification };
  const light = dreamingLight(items);
  const deep = dreamingDeep(light.candidates, { threshold, persist, now });
  const rem = dreamingRem(items, { writeDiary });
  audit("dreaming4c.run",
    `jelölt=${light.candidates.length} promótált=${deep.promoted.length} ` +
    `provider=${cost.provider}`);
  return { ok: true, cost, provider: cost.provider, light, deep, rem };
}

// ================= 13 + 8.5/8.6 Önmódosítás: tiltott zóna, kulcs-scan, git =================
// Tiltott zóna: rollback/önmódosító kód (ez a modul), .env/.config.json,
// systemd unit, .gitignore, kulcsfájlok. Ezeket önmódosítás sosem írhatja.
export const FORBIDDEN_ZONES = [
  { name: "rollback/önmódosító kód", re: /(^|\/)(phase4c\.js|[^/]*rollback[^/]*|[^/]*selfmod[^/]*)$/i },
  { name: ".env", re: /(^|\/)\.env(\..*)?$/i },
  { name: ".config.json/config.json", re: /(^|\/)\.?config\.json$/i },
  { name: "systemd unit", re: /\.service$/i },
  { name: ".gitignore", re: /(^|\/)\.gitignore$/i },
  { name: "kulcsfájl", re: /(^|\/)(vault\.key|id_rsa[^/]*|id_ed25519[^/]*|credentials[^/]*)$|\.(key|pem|p12|pfx)$/i },
];
export function forbiddenZone(relPath): any {
  const rel = String(relPath || "").replace(/\\/g, "/");
  if (!rel || rel.startsWith("/") || rel.split("/").includes(".."))
    return "repo-n kívüli/abszolút útvonal";
  return FORBIDDEN_ZONES.find((z) => z.re.test(rel))?.name || null;
}
export const SENSITIVE_CORE = ["server.js", "phase2.js", "phase3.js",
  "package.json", "server/index.ts", "server/providers/phase4b.ts",
  "server/agents/phase4a.ts", "server/skills/phase2.ts",
  "server/system/phase3.ts", "server/memory/phase4c.ts",
  "server/system/phase5b.ts", "tsconfig.json"]; // 13.4: nem tiltott, de értesítés-jelölést kap
// Kulcsminták: a találat csak mintanevet ad vissza, értéket SOSEM.
export const SECRET_PATTERNS = [
  { name: "anthropic-key", re: /sk-ant-[A-Za-z0-9_-]{12,}/ },
  { name: "openai-key", re: /sk-[A-Za-z0-9]{20,}/ },
  { name: "aws-access-key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "github-token", re: /(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/ },
  { name: "slack-token", re: /xox[bap]-[A-Za-z0-9-]{10,}/ },
  { name: "google-api-key", re: /AIza[0-9A-Za-z_-]{20,}/ },
  { name: "private-key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "bearer-token", re: /Bearer\s+[A-Za-z0-9._-]{20,}/ },
  { name: "generic-secret-assignment",
    re: /(api[_-]?key|secret|password|passwd|token)\s*[:=]\s*["'][^"'\s]{8,}["']/i },
];
export function scanSecrets(text): any {
  const s = String(text || "");
  return SECRET_PATTERNS.filter((p) => p.re.test(s)).map((p) => p.name);
}
export function defaultGit(repoDir, args) {
  // Git identity mindig adott: Pi-n nincs globális user.name/email beállítva.
  return execFileSync("git",
    ["-c", "user.name=NovaSwarm", "-c", "user.email=novaswarm@localhost", ...args],
    { cwd: repoDir, encoding: "utf8",
      env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "NovaSwarm", GIT_AUTHOR_EMAIL: "novaswarm@localhost",
        GIT_COMMITTER_NAME: "NovaSwarm",
        GIT_COMMITTER_EMAIL: "novaswarm@localhost" } }).trim();
}
// Önmódosítás: (1) tiltott zóna + kulcs-scan a tervezett tartalmon,
// (2) git snapshot commit MÓDOSÍTÁS ELŐTT (staged kulcs-scan után),
// (3) atomikus írás, (4) verify, hiba esetén rollback a snapshotra,
// (5) siker esetén commit. runGit/verify injektálható (teszt, $0).
export function selfModify({ repoDir, files, message = "önmódosítás",
  runGit = defaultGit, verify = () => true }: any = {}): any {
  const rels = Object.keys(files || {});
  if (!repoDir || !rels.length)
    return { ok: false, error: "repoDir és legalább egy fájl kell" };
  for (const rel of rels) {
    const zone = forbiddenZone(rel);
    if (zone) { audit("selfmod.blocked", `${rel}: ${zone}`);
      return { ok: false, blocked: true, error:
        `Tiltott módosítási zóna (${zone}): ${rel} — nem írtam semmit.` }; }
    const found = scanSecrets(files[rel]);
    if (found.length) { audit("selfmod.blocked", `${rel}: ${found.join(",")}`);
      return { ok: false, blocked: true, secretPatterns: found, error:
        `Kulcsminta a tervezett tartalomban (${found.join(", ")}): ${rel} — ` +
        "commit és írás blokkolva, érték nem került logba." }; }
  }
  const git = (args) => runGit(repoDir, args);
  let before;
  try {
    git(["rev-parse", "--git-dir"]);
    git(["add", "-A"]);
    const staged = git(["diff", "--cached"]);
    const stagedSecrets = scanSecrets(staged);
    if (stagedSecrets.length) {
      git(["reset"]); // unstage, semmi nem commitolódott
      audit("selfmod.blocked", "staged:" + stagedSecrets.join(","));
      return { ok: false, blocked: true, secretPatterns: stagedSecrets, error:
        `Kulcsminta staged fájlban (${stagedSecrets.join(", ")}): ` +
        "snapshot-commit blokkolva." };
    }
    git(["commit", "--allow-empty", "-m", "selfmod: snapshot módosítás előtt"]);
    before = git(["rev-parse", "HEAD"]);
  } catch (e) {
    return { ok: false, error: `Git snapshot nem készült, nem módosítottam: ${e.message}` };
  }
  const existed = new Map(rels.map((rel) =>
    [rel, fs.existsSync(path.join(repoDir, rel))]));
  const rollback = (why) => {
    for (const rel of rels)
      if (!existed.get(rel)) fs.rmSync(path.join(repoDir, rel), { force: true });
    git(["reset", "--hard", before]);
    audit("selfmod.rollback", why);
    return { ok: false, rolledBack: true, before, error:
      `Módosítás visszavonva a snapshotra (${before.slice(0, 8)}): ${why}` };
  };
  try {
    for (const rel of rels)
      atomicWriteFile(path.join(repoDir, rel), String(files[rel]), 0o644);
    const verdict = verify({ repoDir, files: rels });
    if (verdict === false) return rollback("verify false");
    git(["add", "--", ...rels]);
    const stagedSecrets = scanSecrets(git(["diff", "--cached"]));
    if (stagedSecrets.length) { git(["reset"]); return rollback(
      "kulcsminta staged diffben: " + stagedSecrets.join(",")); }
    git(["commit", "-m", `selfmod: ${String(message).slice(0, 120)}`]);
    const after = git(["rev-parse", "HEAD"]);
    const sensitive = rels.filter((r) => SENSITIVE_CORE.includes(r));
    audit("selfmod.ok", `${rels.join(",")} ${before.slice(0, 8)}->${after.slice(0, 8)}`);
    return { ok: true, before, after, files: rels, sensitive,
      ...(sensitive.length ? { notification: { channels: ["telegram"],
        kind: "sensitive-core-change",
        text: `Érzékeny core fájl módosult önmódosítással: ${sensitive.join(", ")} ` +
          `(commit ${after.slice(0, 8)}, rollback: ${before.slice(0, 8)})` } } : {}) };
  } catch (e) {
    try { return rollback(e.message); }
    catch (e2) { return { ok: false, before,
      error: `Hiba és rollback-hiba is: ${e.message} / ${e2.message}` }; }
  }
}
export function rollbackTo(repoDir, hash, runGit = defaultGit): any {
  if (!/^[0-9a-f]{7,64}$/i.test(String(hash || "")))
    return { ok: false, error: "érvénytelen commit hash" };
  runGit(repoDir, ["reset", "--hard", String(hash)]);
  audit("selfmod.rollback", String(hash).slice(0, 8));
  return { ok: true, hash: String(hash) };
}

// ================= 13.3 Sandbox dry-run izolált tmp másolaton =================
// Őszinte határ: tmp másolat + scrubbed env + timeout + cwd a másolatban.
// Ez NEM Docker/hálózat-izoláció; abszolút útvonalra író parancsot nem fog meg.
// A destruktív teszt azt bizonyítja, hogy relatív törlés csak a másolatot éri.
export const SANDBOX_NOTE =
  "izolált tmp másolat + scrubbed env + timeout (nem konténer, hálózat nincs tiltva)";
export function sandboxDryRun({ sourceDir, command, args = [],
  timeoutMs = 10000, keepSandbox = false, exclude = [".git", "node_modules"] }: any = {}): any {
  if (!sourceDir || !command) return Promise.resolve(
    { ok: false, error: "sourceDir és command kell" });
  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-sandbox-"));
  fs.cpSync(sourceDir, sandboxDir, { recursive: true,
    filter: (src) => !exclude.includes(path.basename(src)) });
  return new Promise((resolve) => {
    let out = "", err = "", done = false;
    const proc = execFile(command, args, { cwd: sandboxDir, timeout: timeoutMs,
      env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8", TZ: "Europe/Budapest",
        HOME: sandboxDir }, maxBuffer: 1 << 20 },
      (e) => {
        if (done) return; done = true;
        const filesAfter = [];
        const walk = (d, rel = "") => {
          for (const name of fs.readdirSync(d)) {
            const r = rel ? rel + "/" + name : name;
            if (fs.statSync(path.join(d, name)).isDirectory()) walk(path.join(d, name), r);
            else filesAfter.push(r);
          }
        };
        try { walk(sandboxDir); } catch {}
        const result = { ok: !e, exitCode: e ? (e.code ?? null) : 0,
          stdout: out.slice(0, 4000), stderr: err.slice(0, 4000),
          sandboxDir, filesAfter, isolation: SANDBOX_NOTE,
          cleaned: !keepSandbox };
        if (!keepSandbox) fs.rmSync(sandboxDir, { recursive: true, force: true });
        audit("sandbox.dryrun", `ok=${result.ok} exit=${result.exitCode}`);
        resolve(result);
      });
    proc.stdout?.on("data", (d) => { out += d; });
    proc.stderr?.on("data", (d) => { err += d; });
  });
}

// ================= 17 Backup/restore ütemezés + manifest =================
export const BACKUP_SCHEDULES = ["daily", "weekly", "monthly", "manual"];
export function nextBackupAt({ schedule = "daily", hour = 2, weekday = 1,
  dayOfMonth = 1, now = new Date() }: any = {}): any {
  if (schedule === "manual") return null;
  const d = new Date(now); d.setMinutes(0, 0, 0); d.setHours(hour);
  if (schedule === "daily") {
    if (d <= now) d.setDate(d.getDate() + 1);
    return d;
  }
  if (schedule === "weekly") {
    let add = (weekday - d.getDay() + 7) % 7;
    if (add === 0 && d <= now) add = 7;
    d.setDate(d.getDate() + add);
    return d;
  }
  if (schedule === "monthly") {
    d.setDate(Math.min(dayOfMonth, 28));
    if (d <= now) { d.setMonth(d.getMonth() + 1); d.setDate(Math.min(dayOfMonth, 28)); }
    return d;
  }
  return null;
}
export function backupDue({ schedule, hour, weekday, dayOfMonth,
  lastBackupAt = null, now = new Date() }: any = {}): any {
  if (schedule === "manual") return { due: false, next: null, reason: "manuális" };
  const next = nextBackupAt({ schedule, hour, weekday, dayOfMonth, now });
  if (!lastBackupAt) return { due: true, next, reason: "még nem volt mentés" };
  // Esedékes, ha az utolsó mentés óta eltelt egy teljes ütemezési pont.
  const prevPoint = nextBackupAt({ schedule, hour, weekday, dayOfMonth,
    now: new Date(now.getTime() - 1) });
  const due = new Date(lastBackupAt) < new Date(now) &&
    (schedule === "daily" ? now.getTime() - new Date(lastBackupAt).getTime() >= 24 * 3600e3
      : schedule === "weekly" ? now.getTime() - new Date(lastBackupAt).getTime() >= 7 * 24 * 3600e3
      : now.getTime() - new Date(lastBackupAt).getTime() >= 28 * 24 * 3600e3);
  return { due, next, prevPoint, reason: due ? "ütemezés szerint esedékes" : "nem esedékes" };
}
const sha256File = (f) => crypto.createHash("sha256")
  .update(fs.readFileSync(f)).digest("hex");
export function createBackup({ files = [], backupRoot, now = new Date(),
  label = "backup" }: any = {}): any {
  if (!backupRoot || !files.length)
    return { ok: false, error: "backupRoot és legalább egy fájl kell" };
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const dir = path.join(backupRoot, `${label}-${stamp}`);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const entries = [];
  for (const f of files) {
    if (!fs.existsSync(f)) return { ok: false, error: `mentendő fájl hiányzik: ${f}` };
    const name = path.basename(f);
    if (entries.some((e) => e.name === name))
      return { ok: false, error: `névütközés a mentésben: ${name}` };
    fs.copyFileSync(f, path.join(dir, name));
    entries.push({ name, sha256: sha256File(f), bytes: fs.statSync(f).size });
  }
  const manifest = { createdAt: now.toISOString(), label, files: entries,
    cloud: false, note: "csak lokális mentés (felhő nincs bekötve, nem állítjuk)" };
  atomicWriteFile(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  audit("backup.create", `${path.basename(dir)} (${entries.length} fájl, lokális)`);
  return { ok: true, dir, manifest };
}
export function restoreBackup({ backupDir, targetDir }: any = {}): any {
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(path.join(backupDir, "manifest.json"), "utf8")); }
  catch { return { ok: false, error: "manifest nem olvasható" }; }
  // Előbb minden hash ellenőrzése, csak utána írás (nem félkész restore).
  for (const e of manifest.files) {
    const src = path.join(backupDir, path.basename(e.name));
    if (!fs.existsSync(src) || sha256File(src) !== e.sha256)
      return { ok: false, error: `hash eltérés/hiány: ${e.name} — nem írtam semmit` };
  }
  fs.mkdirSync(targetDir, { recursive: true });
  const restored = [];
  for (const e of manifest.files) {
    const name = path.basename(e.name);
    atomicWriteFile(path.join(targetDir, name),
      fs.readFileSync(path.join(backupDir, name)));
    restored.push(name);
  }
  audit("backup.restore", restored.join(","));
  return { ok: true, restored, note: "nem-roncsoló: meglévő extra fájl nem törlődött" };
}

// Ütemezett backup végrehajtó + lista (API/UI/Telegram ezt hívja).
export function backupFiles(): any {
  const files = [ctx?.configPath, ctx?.DATA && path.join(ctx.DATA, "novaswarm.db"),
    ctx?.DATA && path.join(ctx.DATA, "audit.jsonl")].filter(Boolean)
    .filter((f) => fs.existsSync(f));
  return files;
}
export function listBackups(backupRoot = ctx?.DATA && path.join(ctx.DATA, "backups")): any {
  if (!backupRoot) return [];
  try {
    return fs.readdirSync(backupRoot).filter((n) => n.startsWith("backup-"))
      .sort().reverse().map((name) => {
        let manifest = null;
        try { manifest = JSON.parse(fs.readFileSync(
          path.join(backupRoot, name, "manifest.json"), "utf8")); } catch {}
        return { name, createdAt: manifest?.createdAt || null,
          files: manifest?.files?.map((f) => f.name) || [] };
      });
  } catch { return []; }
}
export function runBackupNow({ now = new Date() }: any = {}): any {
  const cfg = ctx?.cfg || {};
  const files = backupFiles();
  if (!files.length) return { ok: false, error: "nincs mentendő fájl (config/db/audit)" };
  const r = createBackup({ files, backupRoot: path.join(ctx.DATA, "backups"), now });
  if (r.ok) {
    cfg.lastBackupAt = now.toISOString();
    ctx.saveCfg?.();
  }
  return { ...r, lastBackupAt: cfg.lastBackupAt || null };
}
let backupTimer = null;
export function startBackupScheduler(checkMs = 60000): any {
  if (backupTimer) return backupTimer;
  const tick = () => {
    try {
      const cfg = ctx?.cfg || {};
      if (cfg.lockdown) return;
      const due = backupDue({ schedule: cfg.backupSchedule || "daily",
        hour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt });
      // Csak az ütemezett órában fut, nem azonnal induláskor minden alkalommal.
      const hourBudapest = Number(new Intl.DateTimeFormat("en-GB",
        { timeZone: "Europe/Budapest", hour: "2-digit", hour12: false })
        .format(new Date()));
      if (due.due && hourBudapest === (cfg.backupHour ?? 2)) runBackupNow();
    } catch (e) { console.error("backup", e.message); }
  };
  backupTimer = setInterval(tick, checkMs);
  backupTimer.unref?.();
  return backupTimer;
}
export function backupStatus(): any {
  const cfg = ctx?.cfg || {};
  return { schedule: cfg.backupSchedule || "daily", hour: cfg.backupHour ?? 2,
    lastBackupAt: cfg.lastBackupAt || null,
    due: backupDue({ schedule: cfg.backupSchedule || "daily",
      hour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt }),
    backups: listBackups() };
}

// ================= 18 OTA: valós verzió-összehasonlítás + ETag cache =================
export function parseVersion(v): any {
  const m = String(v || "").trim().replace(/^v/i, "")
    .match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] || "" } : null;
}
export function compareVersions(a, b): any {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return null;
  for (const k of ["major", "minor", "patch"])
    if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1;
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1; if (!y.pre) return -1;
  return x.pre < y.pre ? -1 : 1;
}
// fetchImpl injektálható; token csak fejlécben megy, sosem logba/válaszba.
export async function otaCheck({ currentVersion, url, fetchImpl, cache = null,
  token = "" }: any = {}): Promise<any> {
  if (!parseVersion(currentVersion))
    return { ok: false, error: `érvénytelen lokális verzió: ${currentVersion}` };
  if (!url) return { ok: false, currentVersion, updateAvailable: null,
    error: "OTA forrás URL nincs konfigurálva (nincs ellenőrizve)" };
  const headers: any = { accept: "application/json" };
  if (cache?.etag) headers["if-none-match"] = cache.etag;
  if (token) headers.authorization = `Bearer ${token}`;
  let r;
  try { r = await (fetchImpl || ctx?.fetchImpl || fetch)(url, { headers }); }
  catch (e) { return { ok: false, currentVersion, updateAvailable: null,
    error: `OTA lekérdezés sikertelen: ${e.message}` }; }
  if (r.status === 304 && cache?.latestVersion) {
    const cmp = compareVersions(cache.latestVersion, currentVersion);
    return { ok: true, currentVersion, latestVersion: cache.latestVersion,
      updateAvailable: cmp > 0, fromCache: true, etag: cache.etag,
      note: "304: ETag cache alapján, nincs új lekérdezett adat" };
  }
  if (!r.ok) return { ok: false, currentVersion, updateAvailable: null,
    error: `OTA forrás hiba: HTTP ${r.status}` };
  const data = await r.json().catch(() => ({}));
  const first = Array.isArray(data) ? data[0] : data;
  const latest = String(first?.tag_name || first?.name || first?.version ||
    first?.latest || "").replace(/^v/i, "").replace(/^release\/v/i, "");
  if (!parseVersion(latest))
    return { ok: false, currentVersion, updateAvailable: null,
      error: "OTA válaszban nincs érvényes verziószám" };
  const etag = r.headers?.get?.("etag") || null;
  const cmp = compareVersions(latest, currentVersion);
  return { ok: true, currentVersion, latestVersion: latest,
    updateAvailable: cmp > 0, fromCache: false, etag,
    cache: { etag, latestVersion: latest, checkedAt: new Date().toISOString() },
    note: "frissítés csak forráskódot érinthet, memóriát/skilleket nem törölhet" };
}
export async function otaCheckConfigured({ fetchImpl }: any = {}): Promise<any> {
  const cfg = ctx?.cfg || {};
  const r = await otaCheck({ currentVersion: ctx?.VERSION || "0.9.6",
    url: cfg.otaUrl, cache: cfg.otaCache, fetchImpl });
  if (r.ok && r.cache) { // ETag cache perzisztálás
    cfg.otaCache = r.cache;
    ctx.saveCfg?.();
  }
  return { ...r, source: cfg.otaUrl || null };
}
export function selfDocumentation(): any {
  return { version: ctx?.VERSION || "0.9.6",
    module: `NovaSwarm ${ctx?.VERSION || "0.9.6"} (phase4c)`,
    sections: [
      { id: "memory", title: "Vektor-memória és Obsidian",
        body: `${VECTOR_METHOD}; Obsidian Markdown tagekkel és [[hivatkozásokkal]].` },
      { id: "dreaming", title: "Dreaming Light/Deep/REM",
        body: "Light csak jelölteket gyűjt, csak Deep ír tartósan súlyozott " +
          "pontozással, REM álomnapló nem promóciós. Globális napi " +
          "költséglimit alapból BE (1 USD), limitnél Ollama-jelölés, " +
          "Ollama nélkül leállás + értesítés-adat." },
      { id: "selfmod", title: "Önmódosítás és rollback",
        body: "Git snapshot commit módosítás előtt, tiltott zónák " +
          "(rollback kód, .env/.config.json, systemd unit, .gitignore, " +
          "kulcsfájlok), commit előtti kulcsminta-blokk, verify-hibánál " +
          "automatikus rollback. Sandbox dry-run: " + SANDBOX_NOTE + "." },
      { id: "backup-ota", title: "Backup/restore és OTA",
        body: "Ütemezett (napi/heti/havi/manuális) lokális mentés manifesttel " +
          "és hash-ellenőrzéssel, atomikus írás (tmp+rename), OTA valós " +
          "verzió-összehasonlítással és ETag cache-sel. Felhőmentést csak " +
          "bekötött OAuth után állítunk." },
      { id: "telegram", title: "Telegram parancsok",
        body: PHASE4C_HELP },
      { id: "hardware", title: "Hardver-monitor",
        body: "CPU/RAM/tárhely valós mérésből; hőmérséklet/akku csak ha " +
          "olvasható, különben őszinte 'nem olvasható' jelölés. Hő/akku " +
          "küszöbnél háttérfolyamat-lassítási logika." },
    ] };
}

// ================= 16 Kanban + egységes üzenet-tár + cron modell =================
export const KANBAN_STATUSES = ["todo", "in_progress", "done"];
export function normalizeKanbanCard(c: any = {}): any {
  const status = KANBAN_STATUSES.includes(c.status) ? c.status : "todo";
  return { id: String(c.id || crypto.randomUUID()), title: String(c.title || "").slice(0, 200),
    description: String(c.description || "").slice(0, 2000), status,
    assignee: c.assignee ? String(c.assignee) : null,
    createdAt: c.createdAt || new Date().toISOString(),
    updatedAt: c.updatedAt || new Date().toISOString() };
}
export function kanbanSummary(cards = []): any {
  const norm = cards.map(normalizeKanbanCard);
  const by = Object.fromEntries(KANBAN_STATUSES.map((s) =>
    [s, norm.filter((c) => c.status === s)]));
  return { total: norm.length,
    counts: Object.fromEntries(KANBAN_STATUSES.map((s) => [s, by[s].length])),
    by };
}
export function kanbanText(cards = []): any {
  const s = kanbanSummary(cards);
  if (!s.total) return "Kanban: üres tábla (0 kártya, élő adat).";
  const label = { todo: "Todo", in_progress: "In Progress", done: "Done" };
  return ["Kanban (élő adat):", ...KANBAN_STATUSES.map((st) =>
    `${label[st]} (${s.counts[st]}): ` +
    (s.by[st].map((c) => c.title + (c.assignee ? ` @${c.assignee}` : ""))
      .join("; ") || "—"))].join("\n");
}
// Egységes üzenet-tár modell (spec 16.1): web és Telegram ugyanannak a
// tárnak két kliense. A server.js SQLite messages táblája a tartós példány;
// ez a modell a közös alakot/validációt adja és tesztelhető önmagában.
export const MESSAGE_CHANNELS = ["web", "telegram", "agent", "system"];
export class MessageStore {
  rows: any; seq: any;
  constructor() { this.rows = []; this.seq = 0; }
  add({ channel, role, text, agentId = null, threadId = "main",
    ts = new Date().toISOString() }: any = {}) {
    if (!MESSAGE_CHANNELS.includes(channel))
      throw new Error(`ismeretlen csatorna: ${channel}`);
    if (!["user", "assistant", "system"].includes(role))
      throw new Error(`ismeretlen szerep: ${role}`);
    const row = { id: ++this.seq, channel, role, agentId, threadId, ts,
      text: String(text || "").slice(0, 8000) };
    this.rows.push(row);
    return row;
  }
  list({ channel, threadId, limit = 50 }: any = {}) {
    return this.rows.filter((r) =>
      (!channel || r.channel === channel) &&
      (!threadId || r.threadId === threadId)).slice(-limit);
  }
  // Mindkét kliens ugyanazt látja: csatorna-szűrés nélkül közös előzmény.
  sharedHistory(threadId = "main", limit = 50) {
    return this.list({ threadId, limit });
  }
}
export const CRON_TYPES = ["daily", "weekly", "interval", "manual"];
export function validateCronJob(job: any = {}): any {
  const errors = [];
  if (!String(job.name || "").trim()) errors.push("név kell");
  if (!String(job.action || "").trim()) errors.push("akció kell");
  const s = job.schedule || {};
  if (!CRON_TYPES.includes(s.type)) errors.push(`ütemezés típusa: ${CRON_TYPES.join("/")}`);
  if (["daily", "weekly"].includes(s.type)) {
    if (!(Number.isInteger(s.hour) && s.hour >= 0 && s.hour <= 23)) errors.push("óra 0-23");
    if (!(Number.isInteger(s.minute ?? 0) && s.minute >= 0 && s.minute <= 59))
      errors.push("perc 0-59");
  }
  if (s.type === "weekly" && !(s.weekday >= 0 && s.weekday <= 6))
    errors.push("hét napja 0-6");
  if (s.type === "interval" && !(Number(s.intervalMinutes) >= 1))
    errors.push("intervallum legalább 1 perc");
  return { ok: !errors.length, errors };
}
export function nextCronRun(job, now = new Date()): any {
  const v = validateCronJob(job);
  if (!v.ok || job.enabled === false || job.schedule.type === "manual") return null;
  const s = job.schedule;
  if (s.type === "interval")
    return new Date(now.getTime() + Number(s.intervalMinutes) * 60000);
  const d = new Date(now);
  d.setHours(s.hour, s.minute ?? 0, 0, 0);
  if (s.type === "daily") { if (d <= now) d.setDate(d.getDate() + 1); return d; }
  let add = (s.weekday - d.getDay() + 7) % 7;
  if (add === 0 && d <= now) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}
// Vizuális konfigurációhoz kész nézet (felületi mezők + emberi címke).
export function cronJobView(job, now = new Date()): any {
  const s = job.schedule || {};
  const label = s.type === "daily" ? `naponta ${s.hour}:${String(s.minute ?? 0).padStart(2, "0")}`
    : s.type === "weekly" ? `hetente (nap ${s.weekday}) ${s.hour}:${String(s.minute ?? 0).padStart(2, "0")}`
    : s.type === "interval" ? `${s.intervalMinutes} percenként` : "manuális";
  const next = nextCronRun(job, now);
  return { id: job.id || null, name: job.name, action: job.action,
    enabled: job.enabled !== false, schedule: s, label,
    nextRun: next ? next.toISOString() : null,
    fields: ["name", "action", "enabled", "schedule.type", "schedule.hour",
      "schedule.minute", "schedule.weekday", "schedule.intervalMinutes"],
    validation: validateCronJob(job) };
}

// ================= 15.1/4.3 Hardver-monitor + erőforrás-tudatosság =================
function readSysNumber(file, scale = 1) {
  try { const n = Number(fs.readFileSync(file, "utf8").trim());
    return Number.isFinite(n) ? n / scale : null; } catch { return null; }
}
export function hardwareSnapshot(deps: any = {}): any {
  const cpus = deps.cpus || os.cpus();
  const totalMem = deps.totalMem ?? os.totalmem();
  const freeMem = deps.freeMem ?? os.freemem();
  let disk = deps.disk;
  if (disk === undefined) {
    try { const st = fs.statfsSync(deps.diskPath || ctx?.DATA || ".");
      disk = { totalBytes: st.blocks * st.bsize, freeBytes: st.bavail * st.bsize }; }
    catch { disk = null; }
  }
  const tempC = deps.tempC !== undefined ? deps.tempC
    : readSysNumber("/sys/class/thermal/thermal_zone0/temp", 1000);
  const batteryPct = deps.batteryPct !== undefined ? deps.batteryPct
    : readSysNumber("/sys/class/power_supply/BAT0/capacity");
  const unavailable = (what) => ({ available: false, value: null,
    note: `${what} nem olvasható ezen a gépen (nincs szenzor/jogosultság)` });
  return {
    cpu: { model: cpus[0]?.model?.trim() || "ismeretlen", cores: cpus.length,
      loadAvg1m: +(deps.loadAvg ?? os.loadavg())[0].toFixed(2) },
    ram: { totalBytes: totalMem, freeBytes: freeMem,
      usedRatio: totalMem ? +(1 - freeMem / totalMem).toFixed(3) : null },
    disk: disk ? { ...disk, freeRatio: disk.totalBytes
        ? +(disk.freeBytes / disk.totalBytes).toFixed(3) : null }
      : unavailable("tárhely"),
    temperature: tempC === null || tempC === undefined
      ? unavailable("hőmérséklet") : { available: true, value: +tempC.toFixed(1), unit: "°C" },
    battery: batteryPct === null || batteryPct === undefined
      ? unavailable("akku") : { available: true, value: batteryPct, unit: "%" },
    measuredAt: new Date().toISOString(),
  };
}
export function resourceThrottle({ tempC = null, batteryPct = null,
  memFreeRatio = null, tempSlowC = 80, tempPauseC = 90,
  batterySlowPct = 20, batteryPausePct = 10 }: any = {}): any {
  const reasons = [];
  let level = "normal";
  const raise = (l, why) => { reasons.push(why);
    if (l === "pause" || level === "normal") level = l; };
  if (tempC !== null && tempC >= tempPauseC) raise("pause", `CPU ${tempC}°C >= ${tempPauseC}°C`);
  else if (tempC !== null && tempC >= tempSlowC) raise("slow", `CPU ${tempC}°C >= ${tempSlowC}°C`);
  if (batteryPct !== null && batteryPct <= batteryPausePct)
    raise("pause", `akku ${batteryPct}% <= ${batteryPausePct}%`);
  else if (batteryPct !== null && batteryPct < batterySlowPct)
    raise("slow", `akku ${batteryPct}% < ${batterySlowPct}%`);
  if (memFreeRatio !== null && memFreeRatio < 0.1)
    raise("slow", `szabad RAM ${(memFreeRatio * 100).toFixed(0)}% < 10%`);
  return { level, reasons,
    intervalMultiplier: level === "pause" ? null : level === "slow" ? 4 : 1,
    backgroundAllowed: level !== "pause",
    note: level === "normal" ? "nincs lassítás"
      : level === "slow" ? "háttérfolyamatok 4× ritkábban"
      : "háttérfolyamatok szünetelnek (core folyamatok maradnak)" };
}
export function hardwareText(snap = hardwareSnapshot()): any {
  const gb = (b) => (b / 2 ** 30).toFixed(1) + " GB";
  return [`Hardver: CPU ${snap.cpu.cores} mag (${snap.cpu.model}), ` +
      `load ${snap.cpu.loadAvg1m}`,
    `RAM: ${gb(snap.ram.freeBytes)} szabad / ${gb(snap.ram.totalBytes)}`,
    snap.disk.available === false ? `Tárhely: ${snap.disk.note}`
      : `Tárhely: ${gb(snap.disk.freeBytes)} szabad / ${gb(snap.disk.totalBytes)}`,
    snap.temperature.available
      ? `Hőmérséklet: ${snap.temperature.value}°C`
      : `Hőmérséklet: ${snap.temperature.note}`,
    snap.battery.available ? `Akku: ${snap.battery.value}%`
      : `Akku: ${snap.battery.note}`].join("\n");
}

// ================= 16.3 Telegram parancskészlet élő adatból =================
export function parseTelegramCommand(text): any {
  const m = String(text || "").trim()
    .match(/^\/(statusz|státusz|kanban|memoria|memória|modell|keres|veszleallito|vészleállító|backup|ota)\b\s*(.*)$/is);
  if (!m) return null;
  const cmd = m[1].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return { cmd, args: (m[2] || "").trim() };
}
// deps injektálható; alapból ctx élő adatai (cfg/db/spend/status).
export async function handleTelegramCommand(text, deps: any = {}): Promise<any> {
  const parsed = parseTelegramCommand(text);
  if (!parsed) return null;
  const cfg = deps.cfg || ctx?.cfg || {};
  const { cmd, args } = parsed;
  if (cmd === "statusz") {
    const cost = deps.cost || dailyCostStatus();
    const base = deps.statusText?.() || ctx?.statusText?.() ||
      `NovaSwarm ${ctx?.VERSION || ""} státusz`;
    return [base, `Napi költséglimit: ${cost.message}`,
      hardwareText(deps.hardware || hardwareSnapshot())].join("\n");
  }
  if (cmd === "kanban") {
    // Egyetlen igazság-forrás: DB kanban_cards (phase4a), ctx.kanbanCards().
    const cards = deps.kanbanCards ?? ctx?.kanbanCards?.() ?? [];
    return kanbanText(cards.map((c) => ({ ...c, assignee: c.assignee ?? c.agent })));
  }
  if (cmd === "backup") {
    if (/most|now/.test(args)) {
      const r = runBackupNow();
      return r.ok ? `Biztonsági mentés kész: ${path.basename(r.dir)} (${r.manifest.files.length} fájl, lokális). Utolsó mentés: ${r.lastBackupAt}`
        : `Mentés hiba: ${r.error}`;
    }
    const s = backupStatus();
    return `Backup: ${s.schedule} ${s.hour} óra, utolsó=${s.lastBackupAt || "még nem volt"}, ` +
      `esedékes=${s.due.due ? "igen" : "nem"}, mentések: ${s.backups.length}` +
      (s.backups[0] ? ` (legutóbbi: ${s.backups[0].name})` : "");
  }
  if (cmd === "ota") {
    const r = await otaCheckConfigured({});
    return r.ok
      ? `OTA: jelenlegi ${r.currentVersion}, legújabb ${r.latestVersion} — ` +
        (r.updateAvailable ? "frissítés elérhető" : "nincs újabb verzió") +
        ` (forrás: ${r.source}${r.fromCache ? ", ETag cache" : ""})`
      : `OTA ellenőrzés sikertelen: ${r.error} (forrás: ${r.source || "nincs"})`;
  }
  if (cmd === "memoria") {
    if (args) {
      const r = deps.semanticSearch?.(args) ?? semanticMemorySearch(args);
      return r.hits.length
        ? `Memória-találatok (${r.method}):\n` +
          r.hits.map((h) => `#${h.id} [${h.score}] ${h.text}`).join("\n")
        : `Nincs memória-találat erre: ${args}`;
    }
    const list = deps.memories ?? ctx?.memorySearch?.("", 20) ?? [];
    return list.length ? "Memóriák (élő adat):\n" +
      list.map((x) => `#${x.id} ${x.text}`).join("\n")
      : "Még nincs mentett memória.";
  }
  if (cmd === "modell") {
    const cost = deps.cost || dailyCostStatus();
    return ["Modellek (élő beállítás, kulcs nélkül):",
      `Bedrock: ${cfg.bedrockModel || "nincs beállítva"} (kulcs ${cfg.bedrockKey ? "megadva" : "nincs"})`,
      `Gemini: ${cfg.geminiModel || "nincs beállítva"} (kulcs ${cfg.geminiKey ? "megadva" : "nincs"})`,
      `Ollama: ${cfg.ollamaModel || "nincs modell beállítva"} @ ${cfg.ollamaUrl || "-"}`,
      `Költség-állapot: ${cost.state} (provider: ${cost.provider || "leállítva"})`,
    ].join("\n");
  }
  if (cmd === "keres") {
    if (!args) return "Használat: /keres <kérdés>";
    const r = deps.semanticSearch?.(args) ?? semanticMemorySearch(args);
    return r.hits.length
      ? `Szemantikai találatok (${r.method}):\n` +
        r.hits.map((h) => `#${h.id} [${h.score}] ${h.text}`).join("\n")
      : `Nincs találat erre: ${args} (${r.method})`;
  }
  if (cmd === "veszleallito") {
    const setLockdown = deps.setLockdown || ctx?.setLockdown;
    if (!setLockdown) return "Vészleállító nincs bekötve (nem állítottam le semmit).";
    setLockdown(true, "telegram:/veszleallito");
    audit("telegram.veszleallito", "lockdown BE");
    return "VÉSZLEÁLLÍTÓ BE: LOCKDOWN aktív, chat és eszközök leállítva. " +
      "Feloldás: /unlock";
  }
  return null;
}
export async function phase4cDeterministic(text, channel): Promise<any> {
  return handleTelegramCommand(text);
}
export function phase4cStatusLines(): any {
  const cfg = ctx?.cfg || {};
  const cost = dailyCostStatus();
  const snap = hardwareSnapshot();
  const throttle = resourceThrottle({
    tempC: snap.temperature.available ? snap.temperature.value : null,
    batteryPct: snap.battery.available ? snap.battery.value : null,
    memFreeRatio: snap.ram.totalBytes ? snap.ram.freeBytes / snap.ram.totalBytes : null });
  const backup = backupDue({ schedule: cfg.backupSchedule || "daily",
    hour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt });
  return [
    `Napi költséglimit: ${cost.enabled ? `$${cost.limitUsd}/nap BE` : "KI"}, ` +
      `állapot=${cost.state}, provider=${cost.provider || "leállítva"}`,
    `Hardver: ${snap.cpu.cores} mag, load ${snap.cpu.loadAvg1m}, ` +
      `RAM szabad ${(snap.ram.freeBytes / 2 ** 30).toFixed(1)} GB, ` +
      (snap.temperature.available ? `${snap.temperature.value}°C`
        : "hőmérséklet nem olvasható") +
      `, lassítás=${throttle.level}`,
    `Backup: ${cfg.backupSchedule || "daily"} ${cfg.backupHour ?? 2} óra, ` +
      `utolsó=${cfg.lastBackupAt || "még nem volt"}, esedékes=${backup.due ? "igen" : "nem"}` +
      (backup.next ? `, következő=${backup.next.toISOString()}` : ""),
    `Kanban: ${kanbanSummary(ctx?.kanbanCards?.() || []).total} kártya | ` +
      `Cron feladatok: ${(cfg.cronJobs || []).length}`,
  ];
}
export function phase4cSettingsView(): any {
  const cfg = ctx?.cfg || {};
  return { dailyCostLimitEnabled: cfg.dailyCostLimitEnabled !== false,
    dailyCostLimitUsd: cfg.dailyCostLimitUsd ?? DEFAULT_DAILY_COST_LIMIT_USD,
    ollamaUrl: cfg.ollamaUrl || "", ollamaModel: cfg.ollamaModel || "",
    backupSchedule: cfg.backupSchedule || "daily",
    backupHour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt || null,
    kanban: kanbanSummary(ctx?.kanbanCards?.() || []),
    otaUrl: cfg.otaUrl || "", otaCache: cfg.otaCache || null,
    backup: backupStatus(),
    cronJobs: (cfg.cronJobs || []).map((j) => cronJobView(j)),
    cost: dailyCostStatus() };
}
export function applyPhase4cSettings(data: any = {}): any {
  const cfg = ctx.cfg, changed = [];
  if (typeof data.dailyCostLimitEnabled === "boolean" &&
      data.dailyCostLimitEnabled !== cfg.dailyCostLimitEnabled) {
    cfg.dailyCostLimitEnabled = data.dailyCostLimitEnabled;
    changed.push("dailyCostLimit=" + (data.dailyCostLimitEnabled ? "BE" : "KI"));
  }
  if (data.dailyCostLimitUsd !== undefined) {
    const v = Number(data.dailyCostLimitUsd);
    if (!(v >= 0 && v <= 100)) return { error: "napi költséglimit 0-100 USD lehet", changed };
    cfg.dailyCostLimitUsd = v; changed.push("dailyCostLimitUsd=" + v);
  }
  for (const k of ["ollamaUrl", "ollamaModel"])
    if (typeof data[k] === "string" && data[k] !== cfg[k]) {
      cfg[k] = data[k].trim().slice(0, 200); changed.push(k);
    }
  if (data.backupSchedule !== undefined) {
    if (!BACKUP_SCHEDULES.includes(data.backupSchedule))
      return { error: `backup ütemezés: ${BACKUP_SCHEDULES.join("/")}`, changed };
    cfg.backupSchedule = data.backupSchedule;
    changed.push("backupSchedule=" + data.backupSchedule);
  }
  if (data.backupHour !== undefined) {
    if (!(Number.isInteger(data.backupHour) && data.backupHour >= 0 && data.backupHour <= 23))
      return { error: "backup óra 0-23", changed };
    cfg.backupHour = data.backupHour; changed.push("backupHour=" + data.backupHour);
  }
  if (Array.isArray(data.kanbanCards)) {
    // Egyetlen igazság-forrás a DB: cfg.kanbanCards nem tárolunk külön.
    if (ctx?.replaceKanbanCards) {
      ctx.replaceKanbanCards(data.kanbanCards.map(normalizeKanbanCard));
      changed.push("kanbanCards=" + data.kanbanCards.length);
    } else return { error: "kanban DB nincs bekötve", changed };
  }
  if (typeof data.otaUrl === "string" && data.otaUrl.trim() !== (cfg.otaUrl || "")) {
    if (!/^https:\/\//i.test(data.otaUrl.trim()))
      return { error: "otaUrl https URL kell legyen", changed };
    cfg.otaUrl = data.otaUrl.trim().slice(0, 500);
    cfg.otaCache = null;
    changed.push("otaUrl");
  }
  if (Array.isArray(data.cronJobs)) {
    for (const j of data.cronJobs) {
      const v = validateCronJob(j);
      if (!v.ok) return { error: `cron feladat hibás (${j.name || "?"}): ${v.errors.join(", ")}`, changed };
    }
    cfg.cronJobs = data.cronJobs; changed.push("cronJobs=" + data.cronJobs.length);
  }
  return { changed };
}
