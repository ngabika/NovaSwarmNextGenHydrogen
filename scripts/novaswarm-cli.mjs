#!/usr/bin/env node
// NovaSwarm helyi admin CLI (0.9.37d): csak helyi fájlművelet a
// config.json + data/ felett, hálózat és szerverhívás nélkül.
// Parancsok: status, set-password, remove-password, reset-login-lock,
// setup-code, lockdown, unlock, doctor.
//
// Fontos korlát (őszintén): a futó szerver a cfg-t memóriában tartja és
// saveCfg()-vel felülírhatja a CLI módosítását, ezért configot író
// parancs után a szolgáltatást újra kell indítani. A loginFails és a
// sessionök a 0.9.36 szerverben csak memóriában élnek: a
// reset-login-lock ezért jelölőfájlt ír (data/login-lock-reset.json),
// amit a szervernek induláskor/figyeléssel kell feldolgoznia; addig az
// újraindítás oldja a memóriabeli zárat. A setup-code hash-e
// (config.setupCodeHash + setupCodeExpiresAt) szintén szerveroldali
// ellenőrzést igényel, önmagában nem védi a /api/setup végpontot.
//
// Jelszó sosem argv-ból jön (látszana ps/history-ban): TTY-n rejtett
// prompt + megerősítés, pipe esetén stdin.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const COMMANDS = ["status", "set-password", "remove-password",
  "reset-login-lock", "setup-code", "lockdown", "unlock", "doctor"];
// A szerver SECRETS listája (server/index.ts): ezek plain formában
// sosem maradhatnak a config tetején, csak vaultban.
const SECRETS = ["bedrockKey", "geminiKey", "openaiKey", "anthropicKey",
  "openrouterKey", "deepseekKey", "telegramToken", "haToken",
  "routerPassword", "googleClientSecret", "googleRefreshToken",
  "googleAccessToken", "calendarIcsUrl"];
const AUTH_HASH_RE = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;
const AUDIT_GENESIS = "0".repeat(64);
const RESTART_NOTE = "Figyelem: futó szerver esetén újraindítás kell, " +
  "különben a memóriában tartott config felülírhatja ezt a módosítást.";

class UsageError extends Error {}
class CliError extends Error {}

// ---- jelszó-hash: azonos formátum a szerver hashPassword()-jával ----
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return salt.toString("hex") + ":" +
    crypto.scryptSync(String(pw), salt, 64).toString("hex");
}
export function verifyPassword(pw, stored) {
  if (!stored?.includes(":")) return false;
  const [salt, hash] = String(stored).split(":");
  const got = crypto.scryptSync(String(pw), Buffer.from(salt ?? "", "hex"), 64);
  const expected = Buffer.from(hash ?? "", "hex");
  return expected.length === got.length && crypto.timingSafeEqual(got, expected);
}
export function generateSetupCode() {
  // Félreolvasható karakterek (0/O, 1/I/L) nélkül, 12 jel ~59 bit.
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const chars = Array.from({ length: 12 },
    () => alphabet[crypto.randomInt(alphabet.length)]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12)]
    .map((g) => g.join("")).join("-");
}

// ---- audit: azonos hash-lánc a szerver audit()-jával ----
export function verifyAuditLines(lines) {
  let prev = AUDIT_GENESIS, segments = 1;
  const brokenAt = [], historicalBrokenAt = [];
  lines.forEach((line, i) => {
    let r;
    try { r = JSON.parse(line); } catch { brokenAt.push(i + 1); return; }
    const h = crypto.createHash("sha256")
      .update(String(r.prev) + JSON.stringify([r.ts, r.event, r.detail]))
      .digest("hex");
    if (r.event === "audit.chain.segment") {
      if (r.hash !== h || r.prev !== prev) brokenAt.push(i + 1);
      else { historicalBrokenAt.push(...brokenAt.splice(0)); segments++; }
      prev = r.hash; return;
    }
    if (r.prev !== prev || r.hash !== h) brokenAt.push(i + 1);
    prev = r.hash || prev;
  });
  return { ok: brokenAt.length === 0, count: lines.length,
    brokenAt, historicalBrokenAt, segments };
}
function auditLines(auditPath) {
  try {
    return fs.readFileSync(auditPath, "utf8").trim().split("\n").filter(Boolean);
  } catch { return []; }
}
function auditLastHash(auditPath) {
  const lines = auditLines(auditPath);
  for (let i = lines.length - 1; i >= 0; i--) {
    try { const h = JSON.parse(lines[i]).hash; if (h) return h; } catch {}
  }
  return AUDIT_GENESIS;
}
// Fájlzár a szerver withAuditLock() protokolljával (wx + elavult zár).
function withFileLock(lockPath, fn, staleMs = 10000) {
  const deadline = Date.now() + 5000;
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, "wx", 0o600);
      try { return fn(); } finally {
        fs.closeSync(fd);
        try { fs.unlinkSync(lockPath); } catch {}
      }
    } catch (e) {
      if (e?.code !== "EEXIST") throw e;
      try {
        if (Date.now() - fs.statSync(lockPath).mtimeMs > staleMs)
          fs.unlinkSync(lockPath);
      } catch {}
      if (Date.now() > deadline)
        throw new CliError(`fájlzár időtúllépés: ${lockPath}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
}
function appendAudit(ctx, event, detail = "") {
  fs.mkdirSync(ctx.dataDir, { recursive: true, mode: 0o700 });
  const auditPath = path.join(ctx.dataDir, "audit.jsonl");
  return withFileLock(auditPath + ".lock", () => {
    const rec = { ts: new Date().toISOString(), event,
      detail: String(detail).slice(0, 200), prev: auditLastHash(auditPath) };
    rec.hash = crypto.createHash("sha256")
      .update(rec.prev + JSON.stringify([rec.ts, rec.event, rec.detail]))
      .digest("hex");
    fs.appendFileSync(auditPath, JSON.stringify(rec) + "\n", { mode: 0o600 });
    return rec.hash;
  });
}

// ---- config olvasás/írás: vault és ismeretlen mezők érintetlenül ----
function readConfig(ctx) {
  let raw;
  try { raw = fs.readFileSync(ctx.configPath, "utf8"); }
  catch (e) {
    if (e?.code === "ENOENT") return { exists: false, cfg: {} };
    throw new CliError(`config nem olvasható: ${e.message}`);
  }
  let cfg;
  try { cfg = JSON.parse(raw); }
  catch { throw new CliError("config.json hibás JSON, nem írom felül (fail-closed)"); }
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg))
    throw new CliError("config.json nem objektum, nem írom felül (fail-closed)");
  return { exists: true, cfg };
}
function atomicWriteJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
  const fd = fs.openSync(tmp, "wx", 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(value, null, 2) + "\n");
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
  fs.chmodSync(file, 0o600);
  try { // könyvtár-fsync: az átnevezés is tartós legyen, ahol támogatott
    const dfd = fs.openSync(path.dirname(file), "r");
    try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); }
  } catch {}
}
// Config-módosítás CLI-zár alatt, majd audit sor. A mutator a cfg-t
// helyben módosítja; hibája esetén semmi nem íródik.
function mutateConfig(ctx, event, detail, mutator) {
  fs.mkdirSync(ctx.dataDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.dirname(ctx.configPath), { recursive: true });
  return withFileLock(ctx.configPath + ".cli-lock", () => {
    const { cfg } = readConfig(ctx);
    const result = mutator(cfg) ?? {};
    atomicWriteJson(ctx.configPath, cfg);
    appendAudit(ctx, event, typeof detail === "function" ? detail(result) : detail);
    return result;
  }, 30000);
}

function statOrNull(file) {
  try { return fs.statSync(file); } catch { return null; }
}
function modeOf(st) { return st ? "0" + (st.mode & 0o777).toString(8) : null; }
function setupCodeState(cfg, now = Date.now()) {
  if (!cfg.setupCodeHash) return "nincs";
  const exp = Date.parse(cfg.setupCodeExpiresAt || "");
  if (!Number.isFinite(exp)) return "lejárat nélkül (hibás)";
  return exp > now ? `aktív, lejár: ${new Date(exp).toISOString()}` : "lejárt";
}
function collectStatus(ctx) {
  const { exists, cfg } = readConfig(ctx);
  const auditPath = path.join(ctx.dataDir, "audit.jsonl");
  const lines = auditLines(auditPath);
  const vault = (cfg.vault && typeof cfg.vault === "object") ? cfg.vault : {};
  let version = null;
  try {
    version = JSON.parse(fs.readFileSync(
      path.join(ctx.root, "package.json"), "utf8")).version ?? null;
  } catch {}
  return {
    version, root: ctx.root, configPath: ctx.configPath,
    dataDir: ctx.dataDir, configExists: exists,
    authSet: !!cfg.authHash, setupRequired: !cfg.authHash,
    apiTokenSet: !!cfg.apiTokenHash,
    lockdown: cfg.lockdown === true, rootAccess: cfg.rootAccess === true,
    language: typeof cfg.language === "string" ? cfg.language : null,
    setupCode: setupCodeState(cfg),
    vaultSecrets: Object.values(vault).filter(
      (v) => typeof v === "string" && v).length,
    vaultKeyExists: !!statOrNull(path.join(ctx.dataDir, "vault.key")),
    dbExists: !!statOrNull(path.join(ctx.dataDir, "novaswarm.db")),
    audit: verifyAuditLines(lines),
  };
}

// ---- doctor: csak olvas, semmit nem hoz létre és nem javít ----
function collectDoctor(ctx) {
  const checks = [];
  const add = (level, name, detail) => checks.push({ level, name, detail });
  const major = Number(process.versions.node.split(".")[0]);
  add(major >= 22 ? "ok" : "fail", "node", `Node ${process.versions.node} (22+ kell)`);
  const rootSt = statOrNull(ctx.root);
  add(rootSt?.isDirectory() ? "ok" : "fail", "root", ctx.root);

  let cfg = null, configExists = false;
  try { ({ exists: configExists, cfg } = readConfig(ctx)); }
  catch (e) { add("fail", "config", e.message); }
  if (cfg) {
    const st = statOrNull(ctx.configPath);
    if (!configExists) add("warn", "config", "még nincs config.json (első indítás/beállítás hozza létre)");
    else {
      add("ok", "config", `parse-olható, mód ${modeOf(st)}`);
      if (st && (st.mode & 0o077)) add("warn", "config mód", `${modeOf(st)}, ajánlott 0600`);
    }
    const plain = SECRETS.filter((k) => typeof cfg[k] === "string" && cfg[k]);
    if (plain.length) add("fail", "plain titok configban", plain.join(", ") + " (csak vaultban lehet)");
    else add("ok", "plain titok configban", "nincs");
    if (!cfg.authHash) add("warn", "webjelszó", "nincs beállítva, setup szükséges");
    else if (!AUTH_HASH_RE.test(String(cfg.authHash)))
      add("fail", "webjelszó", "authHash formátuma hibás (scrypt salt:hash kell)");
    else add("ok", "webjelszó", "beállítva (scrypt hash)");
    if (cfg.apiTokenHash && !/^[0-9a-f]{64}$/i.test(String(cfg.apiTokenHash)))
      add("fail", "apiTokenHash", "formátuma hibás (sha256 hex kell)");
    if (cfg.setupCodeHash && !AUTH_HASH_RE.test(String(cfg.setupCodeHash)))
      add("fail", "setup-code", "setupCodeHash formátuma hibás");
    else if (cfg.setupCodeHash)
      add(setupCodeState(cfg).startsWith("aktív") ? "warn" : "ok",
        "setup-code", setupCodeState(cfg));
    add(cfg.lockdown === true ? "warn" : "ok", "lockdown",
      cfg.lockdown === true ? "BE (ügynökök megállítva)" : "KI");
    add(cfg.rootAccess === true ? "warn" : "ok", "rootAccess (host kapu)",
      cfg.rootAccess === true ? "BE" : "KI");
    const vault = (cfg.vault && typeof cfg.vault === "object") ? cfg.vault : {};
    const badVault = Object.entries(vault)
      .filter(([, v]) => typeof v === "string" && v && !v.startsWith("v1:"))
      .map(([k]) => k);
    if (badVault.length) add("fail", "vault formátum", `nem v1: ${badVault.join(", ")}`);
    else add("ok", "vault formátum", "minden bejegyzés v1 vagy üres");
  }

  const dataSt = statOrNull(ctx.dataDir);
  if (!dataSt) add("warn", "data", `nincs: ${ctx.dataDir}`);
  else {
    add("ok", "data", `${ctx.dataDir}, mód ${modeOf(dataSt)}`);
    if (dataSt.mode & 0o077) add("warn", "data mód", `${modeOf(dataSt)}, ajánlott 0700`);
  }
  const keyPath = path.join(ctx.dataDir, "vault.key");
  const keySt = statOrNull(keyPath);
  if (!keySt) add("warn", "vault.key", "nincs (szerver első induláskor létrehozza)");
  else {
    let keyOk = false;
    try { keyOk = /^[0-9a-f]{64}$/i.test(fs.readFileSync(keyPath, "utf8").trim()); }
    catch {}
    add(keyOk ? "ok" : "fail", "vault.key",
      keyOk ? `32 bájt hex, mód ${modeOf(keySt)}` : "nem 32 bájt hex");
    if (keySt.mode & 0o077) add("warn", "vault.key mód", `${modeOf(keySt)}, ajánlott 0600`);
  }
  const lines = auditLines(path.join(ctx.dataDir, "audit.jsonl"));
  if (!lines.length) add("warn", "audit", "üres vagy hiányzik");
  else {
    const v = verifyAuditLines(lines);
    add(v.ok ? "ok" : "fail", "audit",
      v.ok ? `${v.count} sor, lánc OK${v.historicalBrokenAt.length ? `, lezárt történelmi törés: ${v.historicalBrokenAt.join(",")}. sor` : ""}`
        : `${v.count} sor, törés: ${v.brokenAt.join(",")}. sor`);
  }
  add(statOrNull(path.join(ctx.dataDir, "novaswarm.db")) ? "ok" : "warn",
    "adatbázis", "data/novaswarm.db");
  add(statOrNull(path.join(ctx.root, "dist/server/index.js")) ? "ok" : "warn",
    "build", "dist/server/index.js (hiányában: npm run build)");
  return checks;
}

// ---- jelszó beolvasása stdinről, sosem argv-ból ----
function promptHidden(label) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let value = "";
    process.stderr.write(label);
    input.setRawMode(true); input.resume(); input.setEncoding("utf8");
    const done = (fn, arg) => {
      input.setRawMode(false); input.pause();
      input.removeListener("data", onData);
      process.stderr.write("\n"); fn(arg);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") return done(resolve, value);
        if (ch === "\u0003") return done(reject, new CliError("megszakítva"));
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else if (ch >= " ") value += ch;
        if (value.length > 256) return done(reject,
          new CliError("jelszó legfeljebb 256 karakter lehet"));
      }
    };
    input.on("data", onData);
  });
}
async function readPassword() {
  let pw;
  if (process.stdin.isTTY) {
    pw = await promptHidden("Új webjelszó: ");
    const again = await promptHidden("Új webjelszó újra: ");
    if (pw !== again) throw new CliError("a két jelszó nem egyezik, semmit nem módosítottam");
  } else {
    const chunks = []; let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > 4096) throw new CliError("stdin túl hosszú jelszónak");
      chunks.push(chunk);
    }
    pw = Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
  }
  if (pw.length < 8 || pw.length > 256)
    throw new CliError("jelszó 8–256 karakter lehet (szerver-szabály), semmit nem módosítottam");
  return pw;
}

// ---- argumentumok ----
const USAGE = `Használat: novaswarm-cli [--root <mappa>] [--config <fájl>] [--data-dir <mappa>] [--json] <parancs>

Parancsok (csak helyi fájlművelet config/data felett):
  status              állapot titkok/hash-ek kiírása nélkül
  set-password        webjelszó beállítása stdinről (TTY: rejtett prompt)
  remove-password     webjelszó + API token törlése (--yes kötelező)
  reset-login-lock    login-zár jelölő írása, perzisztens zárfájlok törlése
  setup-code          egyszeri setup-kód generálása (csak hash tárolódik)
                      [--ttl-minutes 1..1440] [--revoke]
  lockdown            LOCKDOWN bekapcsolása configban
  unlock              LOCKDOWN kikapcsolása configban
  doctor              csak olvasó ellenőrzések, javítás nélkül

Környezet: NOVASWARM_ROOT, NOVASWARM_CONFIG, NOVASWARM_DATA_DIR
(alap: a scripts/ szülőmappája, config.json, data/).
Jelszót argumentumként megadni tilos és nem is működik.`;
function parseArgs(argv) {
  const opts = { json: false, yes: false, revoke: false, ttlMinutes: 15 };
  let command = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new UsageError(`${arg} után érték kell`);
      return argv[++i];
    };
    if (arg === "--root") opts.root = value();
    else if (arg === "--config") opts.config = value();
    else if (arg === "--data-dir") opts.dataDir = value();
    else if (arg === "--json") opts.json = true;
    else if (arg === "--yes") opts.yes = true;
    else if (arg === "--revoke") opts.revoke = true;
    else if (arg === "--ttl-minutes") opts.ttlMinutes = Number(value());
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg.startsWith("-")) throw new UsageError(`ismeretlen kapcsoló: ${arg}`);
    else if (!command) command = arg;
    else throw new UsageError(command === "set-password"
      ? "jelszó nem adható meg argumentumként, csak stdinről"
      : "túl sok argumentum");
  }
  if (opts.help) return { ...opts, command: null };
  if (!command || !COMMANDS.includes(command))
    throw new UsageError(command ? `ismeretlen parancs: ${command}` : "parancs kell");
  if (opts.revoke && command !== "setup-code")
    throw new UsageError("--revoke csak setup-code mellett használható");
  if (command === "setup-code" && !opts.revoke &&
      (!Number.isInteger(opts.ttlMinutes) || opts.ttlMinutes < 1 || opts.ttlMinutes > 1440))
    throw new UsageError("--ttl-minutes 1 és 1440 közötti egész legyen");
  return { ...opts, command };
}
function resolveContext(opts) {
  const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const root = path.resolve(opts.root || process.env.NOVASWARM_ROOT || scriptRoot);
  return {
    root,
    configPath: path.resolve(opts.config || process.env.NOVASWARM_CONFIG ||
      path.join(root, "config.json")),
    dataDir: path.resolve(opts.dataDir || process.env.NOVASWARM_DATA_DIR ||
      path.join(root, "data")),
  };
}
function printResult(opts, result, humanLines) {
  if (opts.json) console.log(JSON.stringify(result, null, 2));
  else for (const line of humanLines) console.log(line);
}

async function main(argv) {
  const opts = parseArgs(argv);
  if (opts.help) { console.log(USAGE); return 0; }
  const ctx = resolveContext(opts);
  const cmd = opts.command;

  if (cmd === "status") {
    const s = collectStatus(ctx);
    printResult(opts, { ok: true, command: cmd, ...s }, [
      `NovaSwarm ${s.version ?? "?"}  root=${s.root}`,
      `config=${s.configPath} (${s.configExists ? "van" : "nincs"})  data=${s.dataDir}`,
      `webjelszó=${s.authSet ? "beállítva" : "NINCS (setup kell)"}  apiToken=${s.apiTokenSet ? "beállítva" : "nincs"}`,
      `lockdown=${s.lockdown ? "BE" : "KI"}  rootAccess=${s.rootAccess ? "BE" : "KI"}  nyelv=${s.language ?? "?"}`,
      `setup-code=${s.setupCode}  vault-titkok=${s.vaultSecrets}  vault.key=${s.vaultKeyExists ? "van" : "nincs"}  db=${s.dbExists ? "van" : "nincs"}`,
      `audit=${s.audit.count} sor, lánc ${s.audit.ok ? "OK" : `TÖRÖTT (${s.audit.brokenAt.join(",")}. sor)`}`,
    ]);
    return 0;
  }
  if (cmd === "doctor") {
    const checks = collectDoctor(ctx);
    const failed = checks.filter((c) => c.level === "fail").length;
    const warned = checks.filter((c) => c.level === "warn").length;
    printResult(opts, { ok: failed === 0, command: cmd, failed, warned, checks },
      [...checks.map((c) =>
        `${c.level === "ok" ? "OK  " : c.level === "warn" ? "WARN" : "FAIL"} ${c.name}: ${c.detail}`),
       `Összesen: ${failed} hiba, ${warned} figyelmeztetés (doctor nem módosított semmit).`]);
    return failed ? 1 : 0;
  }
  if (cmd === "set-password") {
    const hash = hashPassword(await readPassword());
    mutateConfig(ctx, "cli.set-password", "webjelszó beállítva CLI-ból", (cfg) => {
      cfg.authHash = hash;
      // Jelszóváltás a régi API tokent és setup-kódot is visszavonja,
      // ahogy a szerver settings-útja is teszi a tokennel.
      cfg.apiTokenHash = "";
      delete cfg.setupCodeHash; delete cfg.setupCodeExpiresAt;
    });
    printResult(opts, { ok: true, command: cmd },
      ["Webjelszó beállítva (scrypt hash), API token és setup-kód visszavonva.", RESTART_NOTE]);
    return 0;
  }
  if (cmd === "remove-password") {
    if (!opts.yes) throw new UsageError(
      "remove-password csak --yes kapcsolóval fut (webjelszó és API token törlődik)");
    const r = mutateConfig(ctx, "cli.remove-password",
      "webjelszó törölve CLI-ból", (cfg) => {
        const had = !!cfg.authHash;
        cfg.authHash = ""; cfg.apiTokenHash = "";
        return { had, setupCode: setupCodeState(cfg) };
      });
    printResult(opts, { ok: true, command: cmd, ...r }, [
      r.had ? "Webjelszó és API token törölve." : "Nem volt webjelszó, API token törölve.",
      `Setup-code állapota: ${r.setupCode}.`,
      "Veszély: amíg nincs jelszó, aki eléri a /api/setup végpontot, új jelszót állíthat be. " +
        "Állíts be azonnal újat (set-password), vagy tartsd leállítva/korlátozva a szervert.",
      RESTART_NOTE]);
    return 0;
  }
  if (cmd === "reset-login-lock") {
    fs.mkdirSync(ctx.dataDir, { recursive: true, mode: 0o700 });
    const removed = withFileLock(ctx.configPath + ".cli-lock", () => {
      const gone = [];
      for (const name of ["login-fails.json", "login-lock.json"]) {
        try { fs.unlinkSync(path.join(ctx.dataDir, name)); gone.push(name); }
        catch (e) { if (e?.code !== "ENOENT") throw e; }
      }
      atomicWriteJson(path.join(ctx.dataDir, "login-lock-reset.json"), {
        version: 1, resetAt: new Date().toISOString(),
        id: crypto.randomBytes(16).toString("hex"),
      });
      appendAudit(ctx, "cli.reset-login-lock",
        `jelölő írva${gone.length ? `, törölve: ${gone.join(",")}` : ""}`);
      return gone;
    }, 30000);
    printResult(opts, { ok: true, command: cmd, removed }, [
      `Login-zár reset jelölő írva: ${path.join(ctx.dataDir, "login-lock-reset.json")}` +
        (removed.length ? `, törölve: ${removed.join(", ")}` : ""),
      "A 0.9.36 szerver login-zára csak memóriában él: a jelölő feldolgozásáig " +
        "a szolgáltatás újraindítása oldja a zárat."]);
    return 0;
  }
  if (cmd === "setup-code") {
    if (opts.revoke) {
      mutateConfig(ctx, "cli.setup-code.revoke", "setup-kód visszavonva", (cfg) => {
        delete cfg.setupCodeHash; delete cfg.setupCodeExpiresAt;
      });
      printResult(opts, { ok: true, command: cmd, revoked: true },
        ["Setup-kód visszavonva.", RESTART_NOTE]);
      return 0;
    }
    const code = generateSetupCode();
    const expiresAt = new Date(Date.now() + opts.ttlMinutes * 60000).toISOString();
    mutateConfig(ctx, "cli.setup-code",
      `setup-kód generálva, lejár ${expiresAt}`, (cfg) => {
        cfg.setupCodeHash = hashPassword(code.replace(/-/g, ""));
        cfg.setupCodeExpiresAt = expiresAt;
      });
    printResult(opts,
      { ok: true, command: cmd, setupCode: code, expiresAt },
      [`Setup-kód (csak most látszik, hash tárolódott): ${code}`,
       `Lejár: ${expiresAt} (${opts.ttlMinutes} perc). Kötőjelek nélkül is elfogadandó formában hashelve.`,
       "Szerveroldali ellenőrzés kell hozzá: a 0.9.36 /api/setup még nem kéri.", RESTART_NOTE]);
    return 0;
  }
  if (cmd === "lockdown" || cmd === "unlock") {
    const on = cmd === "lockdown";
    mutateConfig(ctx, on ? "cli.lockdown" : "cli.unlock",
      `lockdown ${on ? "BE" : "KI"} CLI-ból`, (cfg) => { cfg.lockdown = on; });
    printResult(opts, { ok: true, command: cmd, lockdown: on },
      [`LOCKDOWN ${on ? "BE" : "KI"} configban.`, RESTART_NOTE]);
    return 0;
  }
  throw new UsageError(`ismeretlen parancs: ${cmd}`);
}

const isMain = (() => {
  try {
    return process.argv[1] &&
      fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return process.argv[1] &&
      pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
  }
})();
if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (e) => {
      console.error(`HIBA: ${e?.message ?? e}`);
      if (e instanceof UsageError) console.error(USAGE);
      process.exitCode = e instanceof UsageError ? 2 : 1;
    });
}
