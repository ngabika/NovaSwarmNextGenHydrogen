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
import { execFileSync } from "node:child_process";
import { errMsg } from "../state/index.js";
import type { NovaConfig, DynamicRecord, PhaseContext } from "../state/index.js";
import { st, serverT } from "../i18n.js";
import { runSandboxed, SANDBOX_NOTE } from "../system/sandbox.js";
import { safeFetchResponse } from "../system/safeFetch.js";
export { SANDBOX_NOTE };

let ctx: PhaseContext | null = null; // {cfg,audit,saveCfg,DATA,DIR,VERSION,db,memorySearch,memoryCount,
                //  spendToday,statusText,setLockdown,telegramSend,fetchImpl}
const audit = (e: string, d?: string) => { try { ctx?.audit?.(e, d); } catch {} };
const clamp01 = (x: number) => Math.max(0, Math.min(1, Number(x) || 0));
export const phase4cHelp = (cfg?: NovaConfig) =>
  st(cfg?.language ?? ctx?.cfg?.language, "srv.help.phase4c");
export const PHASE4C_HELP = st("hu", "srv.help.phase4c");

export function initPhase4c(c: PhaseContext) {
  ctx = c;
  const cfg = ctx!.cfg;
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
  "saját TF-IDF + koszinusz, hash embedding és magyar szinonima-bővítés (lexikális, nem neurális)";
const SYNONYMS: Record<string, string[]> = {
  auto: ["kocsi", "gepjarmu", "ford"], kocsi: ["auto", "gepjarmu"],
  telefon: ["mobil", "okostelefon"], mobil: ["telefon"],
  otthon: ["lakas", "haz"], lakas: ["otthon", "haz"],
  munka: ["allas", "munkahely"], allas: ["munka", "munkahely"],
  penz: ["fizetes", "ber", "koltseg"], fizetes: ["penz", "ber"],
  egeszseg: ["orvos", "fogorvos"], orvos: ["egeszseg"],
  utazas: ["nyaralas", "repulo"], nyaralas: ["utazas"],
  szamla: ["befizetes", "dij"], befizetes: ["szamla"],
  kutya: ["eb"], macska: ["cica"],
};
export function expandSynonyms(tokens: string[]): string[] {
  const out = [...tokens];
  for (const t of tokens) for (const s of SYNONYMS[t] || [])
    if (!out.includes(s)) out.push(s);
  return out;
}
const STOP = new Set(("a az és is hogy nem van volt el meg le fel ki be át rá " +
  "the and for with this that from are was were").split(" "));
export function tokenize(text: string) {
  return String(text || "").toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
}
export function hashEmbedding(text: string, dim = 128) {
  const v: number[] = new Array(dim).fill(0);
  for (const tok of tokenize(text)) {
    const h = crypto.createHash("sha256").update(tok).digest();
    const idx = h.readUInt32BE(0) % dim;
    v[idx] = (v[idx] ?? 0) + (((h[4] ?? 0) & 1) ? 1 : -1); // előjeles hashing: ütközés kevésbé torzít
  }
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}
export function cosine(a: number[], b: number[]) {
  if (!a?.length || a.length !== b?.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { const ai = a[i] ?? 0, bi = b[i] ?? 0; dot += ai * bi; na += ai ** 2; nb += bi ** 2; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}
export class VectorMemory {
  docs: Map<string, DynamicRecord>; method: string;
  constructor() { this.docs = new Map(); this.method = VECTOR_METHOD; }
  add(id: string | number, text: string, meta: DynamicRecord = {}) {
    this.docs.set(String(id), { id, text: String(text), meta,
      tokens: tokenize(text), embedding: hashEmbedding(text) });
    return this;
  }
  remove(id: string | number) { return this.docs.delete(String(id)); }
  get size() { return this.docs.size; }
  #idf() {
    const df = new Map<string, number>();
    for (const d of this.docs.values())
      for (const t of new Set(d.tokens as string[])) df.set(t, (df.get(t) || 0) + 1);
    const n = this.docs.size;
    return (t: string) => Math.log(1 + n / (1 + (df.get(t) || 0)));
  }
  search(query: string, limit = 10) {
    const qTokens = expandSynonyms(tokenize(query));
    if (!qTokens.length || !this.docs.size) return [];
    const idf = this.#idf();
    const vec = (tokens: string[]) => {
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
      return new Map([...tf].map(([t, c]) => [t, (1 + Math.log(c)) * idf(t)]));
    };
    const qv = vec(qTokens), qEmb = hashEmbedding(qTokens.join(" "));
    const qNorm = Math.hypot(...qv.values()) || 1;
    const hits: DynamicRecord[] = [];
    for (const d of this.docs.values()) {
      const dv = vec(d.tokens);
      let dot = 0;
      for (const [t, w] of qv) dot += w * (dv.get(t) || 0);
      const tfidf = dot / (qNorm * (Math.hypot(...dv.values()) || 1));
      const hash = Math.max(0, cosine(qEmb, d.embedding));
      const score = 0.8 * tfidf + 0.2 * hash;
      // Hash-ütközés önmagában nem találat: közös token (tfidf>0) kell.
      if (tfidf > 0 && score > 0) hits.push({ id: d.id, text: d.text, meta: d.meta,
        score: +score.toFixed(6), tfidf: +tfidf.toFixed(6),
        hashCosine: +hash.toFixed(6) });
    }
    const lim = Number.isFinite(limit) ? Math.max(0, Math.floor(limit))
      : hits.length;
    return hits.sort((a, b) => b.score - a.score).slice(0, lim);
  }
}
// Élő szemantikai keresés a server.js SQLite memóriáin (minden híváskor friss
// index — kis méretnél ez őszinte és mindig aktuális, nincs elavult cache).
export function semanticMemorySearch(query: string, limit = 10, db = ctx?.db) {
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
export const slugify = (s: string) => String(s || "jegyzet").toLowerCase()
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "jegyzet";
export function obsidianNote({ title, body = "", tags = [], links = [],
  created = new Date().toISOString(), source = "novaswarm" }: DynamicRecord = {}) {
  const cleanTags = [...new Set(tags.map((t: string) =>
    String(t).replace(/^#/, "").trim().toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9/_-]+/g, "-")
      .replace(/^-+|-+$/g, ""))
    .filter(Boolean))];
  const cleanLinks = [...new Set(links.map((l: string) =>
    String(l).replace(/[\[\]|\r\n]+/g, " ").trim()).filter(Boolean))];
  // Egysoros mezők: sortörés nem injektálhat frontmatter-kulcsot/címsort.
  const oneLine = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  const safeTitle = oneLine(title) || "Jegyzet";
  const lines = ["---", `title: ${JSON.stringify(safeTitle)}`,
    `created: ${oneLine(created)}`,
    `source: ${JSON.stringify(oneLine(source) || "novaswarm")}`,
    `tags: [${cleanTags.join(", ")}]`, "---", "",
    `# ${safeTitle}`, "", String(body).trim(), ""];
  if (cleanTags.length) lines.push(cleanTags.map((t) => "#" + t).join(" "), "");
  if (cleanLinks.length) {
    lines.push("## Kapcsolódó", ...cleanLinks.map((l) => `- [[${l}]]`), "");
  }
  return lines.join("\n");
}
export function writeObsidianNote(vaultDir: string, note: DynamicRecord) {
  fs.mkdirSync(vaultDir, { recursive: true, mode: 0o700 });
  const file = path.join(vaultDir, slugify(note.title) + ".md"); // slug: nincs traversal
  atomicWriteFile(file, obsidianNote(note));
  audit("obsidian.write", path.basename(file));
  return file;
}

// ================= 17.3 Atomikus írás (tmp + rename) =================
export function atomicWriteFile(file: string, content: string | Buffer, mode = 0o600) {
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
  enabled = true, ollamaAvailable = false, warnRatio = 0.8,
  language }: DynamicRecord = {}) {
  const tr = (key: string, params: Record<string, unknown> = {}) =>
    st(language ?? ctx?.cfg?.language, key, params);
  const spent = Math.max(0, Number(spentUsd) || 0);
  const limit = Number(limitUsd);
  if (!enabled || !(limit > 0))
    return { state: "ok", provider: "cloud", notify: false, enabled: !!enabled,
      spentUsd: spent, limitUsd: limit, remainingUsd: null,
      message: tr("srv.cost.off") };
  const base = { enabled: true, spentUsd: spent, limitUsd: limit,
    remainingUsd: +Math.max(0, limit - spent).toFixed(6) };
  if (spent < limit * warnRatio)
    return { ...base, state: "ok", provider: "cloud", notify: false,
      message: tr("srv.cost.spent", { spent: spent.toFixed(4), limit }) };
  if (spent < limit)
    return { ...base, state: "ollama", provider: "ollama", notify: false,
      ollamaSwitch: true,
      message: tr("srv.cost.near", { limit, spent: spent.toFixed(4) }) };
  if (ollamaAvailable)
    return { ...base, state: "ollama", provider: "ollama", notify: true,
      ollamaSwitch: true,
      notification: { channels: ["web", "telegram"], kind: "cost-limit-ollama",
        text: tr("srv.cost.reachedOllamaNote",
          { spent: spent.toFixed(4), limit }) },
      message: tr("srv.cost.reachedOllama", { spent: spent.toFixed(4), limit }) };
  return { ...base, state: "stop", provider: null, notify: true,
    ollamaSwitch: false,
    notification: { channels: ["web", "telegram"], kind: "cost-limit-stop",
      text: tr("srv.cost.reachedStopNote",
        { spent: spent.toFixed(4), limit }) },
    message: tr("srv.cost.reachedStop", { spent: spent.toFixed(4), limit }) };
}
export function dailyCostStatus(over: DynamicRecord = {}) {
  const cfg: NovaConfig = ctx?.cfg || ({} as NovaConfig);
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
export const DREAM_WEIGHTS: Record<string, number> = { frequency: 0.25, relevance: 0.25,
  diversity: 0.15, recency: 0.15, recurrence: 0.10, richness: 0.10 };
export function scoreCandidate(c: DynamicRecord, now = Date.now()) {
  const ageDays = c.ts ? Math.max(0, (now - new Date(c.ts).getTime()) / 864e5)
    : (c.ageDays ?? 0);
  const unique = new Set(tokenize(c.text || "")).size;
  const parts: Record<string, number> = {
    frequency: clamp01((c.frequency ?? c.count ?? 1) / 5),
    relevance: clamp01(c.relevance ?? 0.5),
    diversity: clamp01(c.diversity ?? (c.queryCount ? c.queryCount / 4 : 0.25)),
    recency: Math.exp(-ageDays / 14),
    recurrence: clamp01((c.recurrence ?? c.daysSeen ?? 1) / 4),
    richness: clamp01(c.richness ?? unique / 20),
  };
  const score = Object.entries(DREAM_WEIGHTS)
    .reduce((a, [k, w]) => a + w * (parts[k] ?? 0), 0);
  return { score: +score.toFixed(6), parts };
}
export function dreamingLight(items: DynamicRecord[] = []) {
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
export function dreamingDeep(candidates: DynamicRecord[] = [], { threshold = 0.5, persist,
  now = Date.now() }: DynamicRecord = {}) {
  if (typeof persist !== "function")
    throw new Error("Deep fázishoz persist függvény kell (csak ez ír tartósan)");
  const promoted: DynamicRecord[] = [], rejected = [];
  for (const c of candidates) {
    const { score, parts } = scoreCandidate(c, now);
    const row = { ...c, score, parts };
    if (score >= threshold) { persist(row); promoted.push(row); }
    else rejected.push(row);
  }
  return { phase: "deep", persisted: true, threshold, promoted, rejected };
}
export function dreamingRem(items: DynamicRecord[] = [], { writeDiary }: DynamicRecord = {}) {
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
  threshold = 0.5, cost = dailyCostStatus(), now = Date.now() }: DynamicRecord = {}) {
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
  { name: "rollback/önmódosító kód", re: /(^|\/)(phase4c\.(js|ts)|[^/]*rollback[^/]*|[^/]*selfmod[^/]*|sandbox\.(js|ts))$/i },
  { name: "CI/install/update", re: /(^|\/)(\.github\/.*|install\.sh|update\.sh|uninstall\.sh)$/i },
  { name: ".env", re: /(^|\/)\.(env(\..*)?|envrc)$/i },
  { name: ".config.json/config.json", re: /(^|\/)\.?config\.json$/i },
  { name: "systemd unit", re: /\.service$/i },
  { name: ".gitignore", re: /(^|\/)\.gitignore$/i },
  { name: "kulcsfájl", re: /(^|\/)(vault\.key|id_rsa[^/]*|id_ed25519[^/]*|credentials[^/]*)$|\.(key|pem|p12|pfx)(\.|$)/i },
];
export function forbiddenZone(relPath: string) {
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
export function scanSecrets(text: string) {
  const s = String(text || "");
  return SECRET_PATTERNS.filter((p) => p.re.test(s)).map((p) => p.name);
}
export function defaultGit(repoDir: string, args: string[]) {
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
  runGit = defaultGit, verify = () => true }: DynamicRecord = {}): DynamicRecord {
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
  const git = (args: unknown[]) => runGit(repoDir, args);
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
    return { ok: false, error: `Git snapshot nem készült, nem módosítottam: ${errMsg(e)}` };
  }
  const existed = new Map(rels.map((rel) =>
    [rel, fs.existsSync(path.join(repoDir, rel))]));
  const rollback = (why: string) => {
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
    try { return rollback(errMsg(e)); }
    catch (e2) { return { ok: false, before,
      error: `Hiba és rollback-hiba is: ${errMsg(e)} / ${errMsg(e2)}` }; }
  }
}
export function rollbackTo(repoDir: string, hash: string, runGit = defaultGit) {
  if (!/^[0-9a-f]{7,64}$/i.test(String(hash || "")))
    return { ok: false, error: "érvénytelen commit hash" };
  runGit(repoDir, ["reset", "--hard", String(hash)]);
  audit("selfmod.rollback", String(hash).slice(0, 8));
  return { ok: true, hash: String(hash) };
}

// ================= 13.3 Sandbox dry-run izolált tmp másolaton =================
// A parancs a runSandboxed()-on át fut: systemd-run+bwrap, ha elérhető,
// különben őszintén jelölt bwrap-only / izoláció nélküli fallback.
// Csak a tmp másolat írható, hálózat alapból tiltva (namespace módban).
// Titokfájlok (config.json, data/, .env, vault) sosem kerülnek a másolatba.
export async function sandboxDryRun({ sourceDir, command, args = [],
  timeoutMs = 10000, keepSandbox = false, network = false,
  exclude = [".git", "node_modules", "config.json", "data", ".env",
    "memory-vault"] }: DynamicRecord = {}): Promise<DynamicRecord> {
  if (!sourceDir || !command)
    return { ok: false, error: "sourceDir és command kell" };
  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-sandbox-"));
  fs.cpSync(sourceDir, sandboxDir, { recursive: true,
    filter: (src) => !exclude.includes(path.basename(src)) });
  // A dedikált sandbox usernek is hozzá kell férnie a throwaway
  // másolathoz (titok nincs benne, lásd exclude).
  const chmodTree = (d: string) => {
    try { fs.chmodSync(d, 0o777); } catch {}
    for (const name of fs.readdirSync(d)) {
      const p = path.join(d, name);
      try {
        if (fs.statSync(p).isDirectory()) chmodTree(p);
        else fs.chmodSync(p, 0o666);
      } catch {}
    }
  };
  try { chmodTree(sandboxDir); } catch {}
  const r = await runSandboxed({ command, args, cwd: sandboxDir,
    timeoutMs, network });
  const filesAfter: string[] = [];
  const walk = (d: string, rel = "") => {
    for (const name of fs.readdirSync(d)) {
      const relPath = rel ? rel + "/" + name : name;
      if (fs.statSync(path.join(d, name)).isDirectory())
        walk(path.join(d, name), relPath);
      else filesAfter.push(relPath);
    }
  };
  try { walk(sandboxDir); } catch {}
  const result = { ok: r.ok, exitCode: r.exitCode,
    stdout: String(r.stdout ?? "").slice(0, 4000),
    stderr: String(r.stderr ?? "").slice(0, 4000),
    sandboxDir, filesAfter, isolation: r.isolation, mode: r.mode,
    networkIsolated: r.networkIsolated,
    ...(r.fallbackReason ? { fallbackReason: r.fallbackReason } : {}),
    cleaned: !keepSandbox };
  if (!keepSandbox) {
    try { fs.rmSync(sandboxDir, { recursive: true, force: true }); } catch {}
  }
  audit("sandbox.dryrun",
    `ok=${result.ok} exit=${result.exitCode} mode=${r.mode}`);
  return result;
}

// ================= 17 Backup/restore ütemezés + manifest =================
export const BACKUP_SCHEDULES = ["daily", "weekly", "monthly", "manual"];
export function nextBackupAt({ schedule = "daily", hour = 2, weekday = 1,
  dayOfMonth = 1, now = new Date() }: DynamicRecord = {}) {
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
  lastBackupAt = null, now = new Date() }: DynamicRecord = {}) {
  if (schedule === "manual") return { due: false, next: null, reason: "manuális" };
  const next = nextBackupAt({ schedule, hour, weekday, dayOfMonth, now });
  if (!lastBackupAt) return { due: true, next, reason: "még nem volt mentés" };
  // Esedékes, ha a legutóbbi ütemezési pont óta nem volt mentés
  // (nem eltelt idő alapján: tegnap 3-kor mentve ma 2:30-kor már esedékes).
  const prevPoint = (() => {
    const d = new Date(now); d.setMinutes(0, 0, 0); d.setHours(hour ?? 2);
    if (schedule === "daily") {
      if (d > now) d.setDate(d.getDate() - 1);
    } else if (schedule === "weekly") {
      d.setDate(d.getDate() + ((weekday ?? 1) - d.getDay() + 7) % 7);
      if (d > now) d.setDate(d.getDate() - 7);
    } else {
      d.setDate(Math.min(dayOfMonth ?? 1, 28));
      if (d > now) {
        d.setMonth(d.getMonth() - 1);
        d.setDate(Math.min(dayOfMonth ?? 1, 28));
      }
    }
    return d;
  })();
  const last = new Date(lastBackupAt);
  const due = !Number.isNaN(last.getTime()) && last < prevPoint;
  return { due, next, prevPoint, reason: due ? "ütemezés szerint esedékes" : "nem esedékes" };
}
const sha256File = (f: string) => crypto.createHash("sha256")
  .update(fs.readFileSync(f)).digest("hex");
export function createBackup({ files = [], backupRoot, now = new Date(),
  label = "backup" }: DynamicRecord = {}) {
  if (!backupRoot || !files.length)
    return { ok: false, error: "backupRoot és legalább egy fájl kell" };
  // Előbb validálunk: hiányzó/ütköző fájlnál ne maradjon félkész mappa.
  const names = files.map((f: string) => path.basename(f));
  for (const f of files)
    if (!fs.existsSync(f) || !fs.statSync(f).isFile())
      return { ok: false, error: `mentendő fájl hiányzik: ${f}` };
  if (new Set(names).size !== names.length)
    return { ok: false,
      error: `névütközés a mentésben: ${names.find((n: string, i: number) =>
        names.indexOf(n) !== i)}` };
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  // A label nem léphet ki a backupRoot alól (../../).
  const safeLabel = String(label || "backup")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "backup";
  const dir = path.join(backupRoot, `${safeLabel}-${stamp}`);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const entries: DynamicRecord[] = [];
  for (const f of files) {
    const name = path.basename(f);
    fs.copyFileSync(f, path.join(dir, name));
    entries.push({ name, sha256: sha256File(f), bytes: fs.statSync(f).size });
  }
  const manifest = { createdAt: now.toISOString(), label, files: entries,
    cloud: false, note: "csak lokális mentés (felhő nincs bekötve, nem állítjuk)" };
  atomicWriteFile(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  audit("backup.create", `${path.basename(dir)} (${entries.length} fájl, lokális)`);
  return { ok: true, dir, manifest };
}
export function restoreBackup({ backupDir, targetDir }: DynamicRecord = {}) {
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
  const restored: string[] = [];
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
export function backupFiles() {
  const files = [ctx?.configPath, ctx?.DATA && path.join(ctx!.DATA, "novaswarm.db"),
    ctx?.DATA && path.join(ctx!.DATA, "audit.jsonl")]
    .filter((f): f is string => !!f && fs.existsSync(f));
  return files;
}
export function listBackups(backupRoot = ctx?.DATA && path.join(ctx!.DATA, "backups")) {
  if (!backupRoot) return [];
  try {
    return fs.readdirSync(backupRoot).filter((n) => n.startsWith("backup-"))
      .sort().reverse().map((name) => {
        let manifest = null;
        try { manifest = JSON.parse(fs.readFileSync(
          path.join(backupRoot, name, "manifest.json"), "utf8")); } catch {}
        return { name, createdAt: manifest?.createdAt || null,
          files: manifest?.files?.map((f: DynamicRecord) => f.name) || [] };
      });
  } catch { return []; }
}
export function runBackupNow({ now = new Date() }: DynamicRecord = {}): DynamicRecord {
  const cfg: NovaConfig = ctx?.cfg || ({} as NovaConfig);
  const files = backupFiles();
  if (!files.length) return { ok: false, error: "nincs mentendő fájl (config/db/audit)" };
  const r = createBackup({ files, backupRoot: path.join(ctx!.DATA!, "backups"), now });
  if (r.ok) {
    cfg.lastBackupAt = now.toISOString();
    ctx!.saveCfg?.();
  }
  return { ...r, lastBackupAt: cfg.lastBackupAt || null };
}
let backupTimer: ReturnType<typeof setInterval> | null = null;
export function startBackupScheduler(checkMs = 60000) {
  if (backupTimer) return backupTimer;
  const tick = () => {
    try {
      const cfg: NovaConfig = ctx?.cfg || ({} as NovaConfig);
      if (cfg.lockdown) return;
      const due = backupDue({ schedule: cfg.backupSchedule || "daily",
        hour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt });
      // Csak az ütemezett órában fut, nem azonnal induláskor minden alkalommal.
      const hourBudapest = Number(new Intl.DateTimeFormat("en-GB",
        { timeZone: "Europe/Budapest", hour: "2-digit", hour12: false })
        .format(new Date()));
      if (due.due && hourBudapest === (cfg.backupHour ?? 2)) runBackupNow();
    } catch (e) { console.error("backup", errMsg(e)); }
  };
  backupTimer = setInterval(tick, checkMs);
  backupTimer.unref?.();
  return backupTimer;
}
export function backupStatus(): DynamicRecord {
  const cfg: NovaConfig = ctx?.cfg || ({} as NovaConfig);
  return { schedule: cfg.backupSchedule || "daily", hour: cfg.backupHour ?? 2,
    lastBackupAt: cfg.lastBackupAt || null,
    due: backupDue({ schedule: cfg.backupSchedule || "daily",
      hour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt }),
    backups: listBackups() };
}

// ================= 18 OTA: valós verzió-összehasonlítás + ETag cache =================
export function parseVersion(v: string) {
  const m = String(v || "").trim().replace(/^v/i, "")
    .match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  return m ? { major: +(m[1] ?? 0), minor: +(m[2] ?? 0), patch: +(m[3] ?? 0), pre: m[4] || "" } : null;
}
export function compareVersions(a: string, b: string) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return null;
  for (const k of ["major", "minor", "patch"] as const)
    if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1;
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1; if (!y.pre) return -1;
  // SemVer prerelease: pontozott azonosítók, numerikus számszerűen
  // (alpha.2 < alpha.10), rövidebb lista a kisebb, ha prefix.
  const xp = x.pre.split("."), yp = y.pre.split(".");
  for (let i = 0; i < Math.max(xp.length, yp.length); i++) {
    if (xp[i] === undefined) return -1;
    if (yp[i] === undefined) return 1;
    if (xp[i] === yp[i]) continue;
    const xn = /^\d+$/.test(xp[i] ?? ""), yn = /^\d+$/.test(yp[i] ?? "");
    if (xn && yn) return Number(xp[i]) < Number(yp[i]) ? -1 : 1;
    if (xn !== yn) return xn ? -1 : 1;
    return (xp[i] ?? "") < (yp[i] ?? "") ? -1 : 1;
  }
  return 0;
}
// fetchImpl injektálható; token csak fejlécben megy, sosem logba/válaszba.
export async function otaCheck({ currentVersion, url, fetchImpl, cache = null,
  token = "" }: DynamicRecord = {}) {
  if (!parseVersion(currentVersion))
    return { ok: false, error: `érvénytelen lokális verzió: ${currentVersion}` };
  if (!url) return { ok: false, currentVersion, updateAvailable: null,
    error: "OTA forrás URL nincs konfigurálva (nincs ellenőrizve)" };
  const headers: Record<string, string> = { accept: "application/json" };
  if (cache?.etag) headers["if-none-match"] = cache.etag;
  if (token) headers.authorization = `Bearer ${token}`;
  let r;
  // 0.9.40: OTA lekérdezés alapból safeFetch public profillal
  // (SSRF védelem, redirect újraellenőrzés, méret/időkorlát).
  // Injektált fetch csak tesztben használatos.
  try { r = fetchImpl || ctx?.fetchImpl
      ? await (fetchImpl || ctx?.fetchImpl)(url, { headers })
      : await safeFetchResponse(url, { headers, timeoutMs: 15000,
          maxBytes: 1_000_000 }); }
  catch (e) { return { ok: false, currentVersion, updateAvailable: null,
    error: `OTA lekérdezés sikertelen: ${errMsg(e)}` }; }
  if (r.status === 304 && cache?.latestVersion) {
    const cmp = compareVersions(cache.latestVersion, currentVersion);
    return { ok: true, currentVersion, latestVersion: cache.latestVersion,
      updateAvailable: (cmp ?? 0) > 0, fromCache: true, etag: cache.etag,
      note: "304: ETag cache alapján, nincs új lekérdezett adat" };
  }
  if (!r.ok) return { ok: false, currentVersion, updateAvailable: null,
    error: `OTA forrás hiba: HTTP ${r.status}` };
  const data = (await r.json().catch(() => ({}))) as DynamicRecord;
  const first = Array.isArray(data) ? data[0] : data;
  const latest = String(first?.tag_name || first?.name || first?.version ||
    first?.latest || "").replace(/^v/i, "").replace(/^release\/v/i, "");
  if (!parseVersion(latest))
    return { ok: false, currentVersion, updateAvailable: null,
      error: "OTA válaszban nincs érvényes verziószám" };
  const etag = r.headers?.get?.("etag") || null;
  const cmp = compareVersions(latest, currentVersion);
  return { ok: true, currentVersion, latestVersion: latest,
    updateAvailable: (cmp ?? 0) > 0, fromCache: false, etag,
    cache: { etag, latestVersion: latest, checkedAt: new Date().toISOString() },
    note: "frissítés csak forráskódot érinthet, memóriát/skilleket nem törölhet" };
}
export async function otaCheckConfigured({ fetchImpl }: DynamicRecord = {}) {
  const cfg: NovaConfig = ctx?.cfg || ({} as NovaConfig);
  let r = await otaCheck({ currentVersion: ctx?.VERSION || "0.9.7",
    url: cfg.otaUrl, cache: cfg.otaCache, fetchImpl });
  // 0.9.16: ha nincs GitHub Release (404), a release/vX.Y.Z branch-ek
  // közül a legnagyobb verzió az OTA forrás (élesben így publikálunk).
  if (!r.ok && /releases\/latest/.test(cfg.otaUrl || "")) {
    try {
      const branchesUrl = String(cfg.otaUrl).replace(
        /releases\/latest$/, "branches?per_page=100");
      const resp = fetchImpl || ctx?.fetchImpl
        ? await (fetchImpl || ctx?.fetchImpl)(branchesUrl,
            { headers: { accept: "application/json" } })
        : await safeFetchResponse(branchesUrl, {
            headers: { accept: "application/json" }, timeoutMs: 15000,
            maxBytes: 1_000_000 });
      if (resp.ok) {
        const arr = await resp.json().catch(() => []);
        const versions = (Array.isArray(arr) ? arr : [])
          .map((b: DynamicRecord) =>
            /^release\/v(\d+\.\d+\.\d+)$/.exec(String(b?.name || ""))?.[1])
          .filter(Boolean) as string[];
        versions.sort((a, b) => compareVersions(a, b) ?? 0);
        const latest = versions[versions.length - 1];
        if (latest) {
          const cmp = compareVersions(latest, ctx?.VERSION || "0.9.7");
          r = { ok: true, currentVersion: ctx?.VERSION,
            latestVersion: latest, updateAvailable: (cmp ?? 0) > 0,
            fromCache: false, etag: resp.headers?.get?.("etag") || null,
            cache: { etag: resp.headers?.get?.("etag") || null,
              latestVersion: latest, checkedAt: new Date().toISOString() },
            note: "GitHub Release nincs, release branch alapján" };
        }
      }
    } catch {}
  }
  if (r.ok && r.cache) { // ETag cache perzisztálás
    cfg.otaCache = r.cache;
    ctx!.saveCfg?.();
  }
  return { ...r, source: cfg.otaUrl || null };
}
export function selfDocumentation(lang?: unknown) {
  const tr = (key: string, params: Record<string, unknown> = {}) =>
    st(lang ?? ctx?.cfg?.language, key, params);
  return { version: ctx?.VERSION || "0.9.7",
    module: `NovaSwarm ${ctx?.VERSION || "0.9.7"} (phase4c)`,
    sections: [
      { id: "memory", title: tr("srv.docs.memoryTitle"),
        body: tr("srv.docs.memoryBody",
          { method: tr("srv.docs.vectorMethod") }) },
      { id: "dreaming", title: tr("srv.docs.dreamingTitle"),
        body: tr("srv.docs.dreamingBody") },
      { id: "selfmod", title: tr("srv.docs.selfmodTitle"),
        body: tr("srv.docs.selfmodBody",
          { sandbox: tr("srv.docs.sandboxNote") }) },
      { id: "backup-ota", title: tr("srv.docs.backupTitle"),
        body: tr("srv.docs.backupBody") },
      { id: "telegram", title: tr("srv.docs.telegramTitle"),
        body: phase4cHelp(ctx?.cfg) },
      { id: "hardware", title: tr("srv.docs.hardwareTitle"),
        body: tr("srv.docs.hardwareBody") },
    ] };
}

// ================= 16 Kanban + egységes üzenet-tár + cron modell =================
export const KANBAN_STATUSES = ["todo", "in_progress", "done"];
export function normalizeKanbanCard(c: DynamicRecord = {}) {
  const status = KANBAN_STATUSES.includes(c.status) ? c.status : "todo";
  return { id: String(c.id || crypto.randomUUID()), title: String(c.title || "").slice(0, 200),
    description: String(c.description || "").slice(0, 2000), status,
    assignee: c.assignee ? String(c.assignee) : null,
    createdAt: c.createdAt || new Date().toISOString(),
    updatedAt: c.updatedAt || new Date().toISOString() };
}
export function kanbanSummary(cards: DynamicRecord[] = []) {
  const norm = cards.map(normalizeKanbanCard);
  const by: Record<string, DynamicRecord[]> = Object.fromEntries(KANBAN_STATUSES.map((s) =>
    [s, norm.filter((c) => c.status === s)]));
  return { total: norm.length,
    counts: Object.fromEntries(KANBAN_STATUSES.map((s) => [s, (by[s] ?? []).length])) as Record<string, number>,
    by };
}
export function kanbanText(cards: DynamicRecord[] = [], lang?: unknown) {
  const s = kanbanSummary(cards);
  const tr = (key: string) => st(lang ?? ctx?.cfg?.language, key);
  if (!s.total) return tr("srv.kanbanEmpty");
  const label: Record<string, string> = { todo: "Todo", in_progress: "In Progress", done: "Done" };
  return [tr("srv.kanbanLive"), ...KANBAN_STATUSES.map((st) =>
    `${label[st]} (${s.counts[st]}): ` +
    ((s.by[st] ?? []).map((c) => c.title + (c.assignee ? ` @${c.assignee}` : ""))
      .join("; ") || "—"))].join("\n");
}
// Egységes üzenet-tár modell (spec 16.1): web és Telegram ugyanannak a
// tárnak két kliense. A server.js SQLite messages táblája a tartós példány;
// ez a modell a közös alakot/validációt adja és tesztelhető önmagában.
export const MESSAGE_CHANNELS = ["web", "telegram", "agent", "system"];
export class MessageStore {
  rows: DynamicRecord[]; seq: number;
  constructor() { this.rows = []; this.seq = 0; }
  add({ channel, role, text, agentId = null, threadId = "main",
    ts = new Date().toISOString() }: DynamicRecord = {}) {
    if (!MESSAGE_CHANNELS.includes(channel))
      throw new Error(`ismeretlen csatorna: ${channel}`);
    if (!["user", "assistant", "system"].includes(role))
      throw new Error(`ismeretlen szerep: ${role}`);
    const row = { id: ++this.seq, channel, role, agentId, threadId, ts,
      text: String(text || "").slice(0, 8000) };
    this.rows.push(row);
    return row;
  }
  list({ channel, threadId, limit = 50 }: DynamicRecord = {}) {
    const rows = this.rows.filter((r) =>
      (!channel || r.channel === channel) &&
      (!threadId || r.threadId === threadId));
    // limit=0 üres lista (slice(-0) az egészet adná), negatív is üres.
    const lim = Number.isFinite(limit) ? Math.max(0, Math.floor(limit))
      : rows.length;
    return lim ? rows.slice(-lim) : [];
  }
  // Mindkét kliens ugyanazt látja: csatorna-szűrés nélkül közös előzmény.
  sharedHistory(threadId = "main", limit = 50) {
    return this.list({ threadId, limit });
  }
}
export const CRON_TYPES = ["daily", "weekly", "interval", "manual", "once"];
export function validateCronJob(job: DynamicRecord = {}) {
  const errors = [];
  if (!String(job.name || "").trim()) errors.push("név kell");
  if (!String(job.action || "").trim()) errors.push("akció kell");
  const s = job.schedule || {};
  if (!CRON_TYPES.includes(s.type)) errors.push(`ütemezés típusa: ${CRON_TYPES.join("/")}`);
  if (["daily", "weekly"].includes(s.type)) {
    if (!(Number.isInteger(s.hour) && s.hour >= 0 && s.hour <= 23)) errors.push("óra 0-23");
    const minute = s.minute ?? 0; // perc elhagyható (nextCronRun is így kezeli)
    if (!(Number.isInteger(minute) && minute >= 0 && minute <= 59))
      errors.push("perc 0-59");
  }
  if (s.type === "weekly" &&
      !(Number.isInteger(s.weekday) && s.weekday >= 0 && s.weekday <= 6))
    errors.push("hét napja 0-6");
  if (s.type === "interval" &&
      !(Number.isFinite(Number(s.intervalMinutes)) &&
        Number(s.intervalMinutes) >= 1))
    errors.push("intervallum legalább 1 perc");
  if (s.type === "once" && !(s.at && !Number.isNaN(Date.parse(s.at))))
    errors.push("egyszeri időpont (schedule.at) kell");
  return { ok: !errors.length, errors };
}
export function nextCronRun(job: DynamicRecord, now = new Date()) {
  const v = validateCronJob(job);
  if (!v.ok || job.enabled === false || job.schedule.type === "manual") return null;
  const s = job.schedule;
  if (s.type === "interval")
    return new Date(now.getTime() + Number(s.intervalMinutes) * 60000);
  if (s.type === "once") {
    const at = new Date(s.at);
    return at > now ? at : null; // lejárt egyszeri nem ütemeződik újra
  }
  const d = new Date(now);
  d.setHours(s.hour, s.minute ?? 0, 0, 0);
  if (s.type === "daily") { if (d <= now) d.setDate(d.getDate() + 1); return d; }
  let add = (s.weekday - d.getDay() + 7) % 7;
  if (add === 0 && d <= now) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}
// Vizuális konfigurációhoz kész nézet (felületi mezők + emberi címke).
export function cronJobView(job: DynamicRecord, now = new Date()) {
  const s = job.schedule || {};
  const label = s.type === "once" ? `egyszer: ${s.at}`
    : s.type === "daily" ? `naponta ${s.hour}:${String(s.minute ?? 0).padStart(2, "0")}`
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
function readSysNumber(file: string, scale = 1) {
  try { const n = Number(fs.readFileSync(file, "utf8").trim());
    return Number.isFinite(n) ? n / scale : null; } catch { return null; }
}
export function hardwareSnapshot(deps: DynamicRecord = {}): DynamicRecord {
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
  const unavailable = (what: string) => ({ available: false, value: null,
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
  batterySlowPct = 20, batteryPausePct = 10 }: DynamicRecord = {}) {
  const reasons: string[] = [];
  let level = "normal";
  const raise = (l: string, why: string) => { reasons.push(why);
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
export function hardwareText(snap = hardwareSnapshot(), lang?: unknown) {
  const gb = (b: number) => (b / 2 ** 30).toFixed(1) + " GB";
  const tr = (key: string, params: Record<string, unknown> = {}) =>
    st(lang ?? ctx?.cfg?.language, key, params);
  return [tr("srv.hw.cpu", { cores: snap.cpu.cores, model: snap.cpu.model,
      load: snap.cpu.loadAvg1m }),
    tr("srv.hw.ram", { free: gb(snap.ram.freeBytes),
      total: gb(snap.ram.totalBytes) }),
    snap.disk.available === false
      ? tr("srv.hw.diskNote", { note: snap.disk.note })
      : tr("srv.hw.disk", { free: gb(snap.disk.freeBytes),
          total: gb(snap.disk.totalBytes) }),
    tr("srv.hw.temp", { value: snap.temperature.available
      ? `${snap.temperature.value}°C` : snap.temperature.note }),
    tr("srv.hw.battery", { value: snap.battery.available
      ? `${snap.battery.value}%` : snap.battery.note })].join("\n");
}

// ================= 16.3 Telegram parancskészlet élő adatból =================
export function parseTelegramCommand(text: string) {
  const m = String(text || "").trim()
    .match(/^\/(statusz|státusz|kanban|memoria|memória|modell|keres|veszleallito|vészleállító|backup|ota)\b\s*(.*)$/is);
  if (!m) return null;
  const cmd = (m[1] ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return { cmd, args: (m[2] || "").trim() };
}
// deps injektálható; alapból ctx élő adatai (cfg/db/spend/status).
export async function handleTelegramCommand(text: string, deps: DynamicRecord = {}) {
  const parsed = parseTelegramCommand(text);
  if (!parsed) return null;
  const cfg = deps.cfg || ctx?.cfg || {};
  const tr = serverT(cfg);
  const { cmd, args } = parsed;
  if (cmd === "statusz") {
    const cost = deps.cost || dailyCostStatus();
    const base = deps.statusText?.() || ctx?.statusText?.() ||
      tr("srv.tg.statusFallback", { version: ctx?.VERSION || "" });
    return [base, tr("srv.tg.costLimit", { message: cost.message }),
      hardwareText(deps.hardware || hardwareSnapshot(),
        cfg.language)].join("\n");
  }
  if (cmd === "kanban") {
    // Egyetlen igazság-forrás: DB kanban_cards (phase4a), ctx!.kanbanCards().
    const cards = deps.kanbanCards ?? ctx?.kanbanCards?.() ?? [];
    return kanbanText(cards.map((c: DynamicRecord) => ({ ...c, assignee: c.assignee ?? c.agent })));
  }
  if (cmd === "backup") {
    if (/most|now/.test(args)) {
      const r = runBackupNow();
      return r.ok ? tr("srv.tg.backupDone", { name: path.basename(r.dir),
          files: r.manifest.files.length, last: r.lastBackupAt })
        : tr("srv.tg.backupError", { error: r.error });
    }
    const s = backupStatus();
    return tr("srv.tg.backupStatus", { schedule: s.schedule, hour: s.hour,
      last: s.lastBackupAt || tr("srv.p4c.backupNever"),
      due: tr(s.due.due ? "srv.yes" : "srv.no"), count: s.backups.length,
      latest: s.backups[0]
        ? tr("srv.tg.backupLatest", { name: s.backups[0].name }) : "" });
  }
  if (cmd === "ota") {
    const r = await otaCheckConfigured({});
    return r.ok
      ? tr("srv.tg.otaResult", { current: r.currentVersion,
          latest: r.latestVersion,
          update: tr(r.updateAvailable ? "srv.tg.otaUpdate"
            : "srv.tg.otaNoUpdate"), source: r.source,
          cache: r.fromCache ? ", ETag cache" : "" })
      : tr("srv.tg.otaFailed",
          { error: r.error, source: r.source || tr("srv.none") });
  }
  if (cmd === "memoria") {
    if (args) {
      const r = deps.semanticSearch?.(args) ?? semanticMemorySearch(args);
      return r.hits.length
        ? tr("srv.tg.memoriaHits", { method: r.method }) + "\n" +
          r.hits.map((h: DynamicRecord) => `#${h.id} [${h.score}] ${h.text}`).join("\n")
        : tr("srv.tg.memoriaNoHit", { query: args });
    }
    const list = deps.memories ?? ctx?.memorySearch?.("", 20) ?? [];
    return list.length ? tr("srv.tg.memoriesLive") + "\n" +
      list.map((x: DynamicRecord) => `#${x.id} ${x.text}`).join("\n")
      : tr("srv.tg.memoriesNone");
  }
  if (cmd === "modell") {
    const cost = deps.cost || dailyCostStatus();
    const modelLine = (name: string, model: unknown, key: unknown) => tr("srv.tg.modelLine",
      { name, model: model || tr("srv.notSet"),
        key: tr(key ? "srv.keySet" : "srv.none") });
    return [tr("srv.tg.modelsLive"),
      modelLine("Bedrock", cfg.bedrockModel, cfg.bedrockKey),
      modelLine("Gemini", cfg.geminiModel, cfg.geminiKey),
      tr("srv.tg.ollamaLine", {
        model: cfg.ollamaModel || tr("srv.tg.noModelSet"),
        url: cfg.ollamaUrl || "-" }),
      tr("srv.tg.costState", { state: cost.state,
        provider: cost.provider || tr("srv.stopped") }),
    ].join("\n");
  }
  if (cmd === "keres") {
    if (!args) return tr("srv.tg.keresUsage");
    const r = deps.semanticSearch?.(args) ?? semanticMemorySearch(args);
    return r.hits.length
      ? tr("srv.tg.keresHits", { method: r.method }) + "\n" +
        r.hits.map((h: DynamicRecord) => `#${h.id} [${h.score}] ${h.text}`).join("\n")
      : tr("srv.tg.keresNoHit", { query: args, method: r.method });
  }
  if (cmd === "veszleallito") {
    const setLockdown = deps.setLockdown || ctx?.setLockdown;
    if (!setLockdown) return tr("srv.tg.emergencyNotWired");
    setLockdown(true, "telegram:/veszleallito");
    audit("telegram.veszleallito", "lockdown BE");
return tr("srv.tg.emergencyOn");
  }
  return null;
}
export async function phase4cDeterministic(text: string, channel: string) {
  return handleTelegramCommand(text);
}
export function phase4cStatusLines() {
  const cfg: NovaConfig = ctx?.cfg || ({} as NovaConfig);
  const cost = dailyCostStatus();
  const snap = hardwareSnapshot();
  const throttle = resourceThrottle({
    tempC: snap.temperature.available ? snap.temperature.value : null,
    batteryPct: snap.battery.available ? snap.battery.value : null,
    memFreeRatio: snap.ram.totalBytes ? snap.ram.freeBytes / snap.ram.totalBytes : null });
  const backup = backupDue({ schedule: cfg.backupSchedule || "daily",
    hour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt });
  const tr = serverT(cfg);
  return [
    tr("srv.p4c.costLine", {
      limit: cost.enabled
        ? tr("srv.p4c.costLimitOn", { limit: cost.limitUsd })
        : tr("srv.off"),
      state: cost.state, provider: cost.provider || tr("srv.stopped") }),
    tr("srv.p4c.hardwareLine", { cores: snap.cpu.cores,
      load: snap.cpu.loadAvg1m,
      ram: (snap.ram.freeBytes / 2 ** 30).toFixed(1),
      temp: snap.temperature.available ? `${snap.temperature.value}°C`
        : tr("srv.p4c.tempUnreadable"),
      throttle: throttle.level }),
    tr("srv.p4c.backupLine", { schedule: cfg.backupSchedule || "daily",
      hour: cfg.backupHour ?? 2,
      last: cfg.lastBackupAt || tr("srv.p4c.backupNever"),
      due: tr(backup.due ? "srv.yes" : "srv.no"),
      next: backup.next
        ? tr("srv.p4c.backupNext", { next: backup.next.toISOString() })
        : "" }),
    tr("srv.p4c.kanbanCron", {
      cards: kanbanSummary(ctx?.kanbanCards?.() || []).total,
      cron: (cfg.cronJobs || []).length }),
  ];
}
export function phase4cSettingsView(): DynamicRecord {
  const cfg: NovaConfig = ctx?.cfg || ({} as NovaConfig);
  return { dailyCostLimitEnabled: cfg.dailyCostLimitEnabled !== false,
    dailyCostLimitUsd: cfg.dailyCostLimitUsd ?? DEFAULT_DAILY_COST_LIMIT_USD,
    ollamaUrl: cfg.ollamaUrl || "", ollamaModel: cfg.ollamaModel || "",
    backupSchedule: cfg.backupSchedule || "daily",
    backupHour: cfg.backupHour ?? 2, lastBackupAt: cfg.lastBackupAt || null,
    kanban: kanbanSummary(ctx?.kanbanCards?.() || []),
    otaUrl: cfg.otaUrl || "", otaCache: cfg.otaCache || null,
    backup: backupStatus(),
    cronJobs: (cfg.cronJobs || []).map((j: DynamicRecord) => cronJobView(j)),
    cost: dailyCostStatus() };
}
export function applyPhase4cSettings(data: DynamicRecord = {}): DynamicRecord {
  const cfg = ctx!.cfg, changed = [];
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
      ctx!.replaceKanbanCards(data.kanbanCards.map(normalizeKanbanCard));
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
