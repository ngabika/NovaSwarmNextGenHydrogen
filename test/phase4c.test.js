// 0.9.3-C fázismodul tesztek: vektor-memória, Obsidian, dreaming, költséglimit,
// önmódosítás git/rollback/tiltott zóna/kulcs-blokk, sandbox destruktív próba,
// backup/restore, OTA ETag, Telegram parancsok, üzenet-tár/cron/kanban,
// hardver/lassítás, scriptek, server bekötés. Mock/injektált függőségek, $0.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns093c-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend-build"); // legacy PAGE teszt, build-sorrendtől függetlenül
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const p4 = await import("../dist/server/memory/phase4c.js");
const srv = await import("../dist/server/index.js");

// ---- server bekötés (élő adat, deterministic, modellhívás nélkül) ----
test("bekötés: alap költséglimit BE 1 USD, státusz sorok, help", async () => {
  assert.equal(srv.cfg.dailyCostLimitEnabled, true);
  assert.equal(srv.cfg.dailyCostLimitUsd, 1);
  assert.match(srv.statusText(), /Napi költséglimit: \$1\/nap BE/);
  assert.match(srv.statusText(), /Hardver:/);
  assert.match(await srv.handleMessage("/help", "web"), /\/veszleallito/);
});
test("bekötés: /kanban /modell /keres /memoria élő adatból", async () => {
  assert.match(await srv.handleMessage("/kanban", "telegram"), /Teendő \(0\)/);
  assert.match(await srv.handleMessage("/modell", "telegram"), /bedrock: 0 kulcs/);
  await srv.handleMessage("jegyezd meg: a körte és az alma gyümölcs", "web");
  assert.match(await srv.handleMessage("/keres gyümölcs alma", "telegram"),
    /körte és az alma/);
  assert.match(await srv.handleMessage("/memoria", "telegram"), /körte/);
  assert.match(await srv.handleMessage("/statusz", "telegram"), /költséglimit/);
});
test("bekötés: /veszleallito lockdownt kapcsol, /unlock feloldja", async () => {
  assert.match(await srv.handleMessage("/veszleallito", "telegram"),
    /VÉSZLEÁLLÍTÓ BE/);
  assert.equal(srv.cfg.lockdown, true);
  assert.match(await srv.handleMessage("/unlock", "telegram"), /LOCKDOWN KI/);
  assert.equal(srv.cfg.lockdown, false);
});

// ---- vektor-memória ----
test("vektor: TF-IDF szemantikai rangsor + őszinte módszerjelölés", () => {
  const vm = new p4.VectorMemory();
  vm.add(1, "alma körte szilva gyümölcs kert");
  vm.add(2, "autó motor kerék sebesség út");
  vm.add(3, "almafa virágzik tavasszal a kertben gyümölcs");
  const hits = vm.search("gyümölcs alma kert");
  assert.ok(hits.length >= 2);
  assert.notEqual(hits[0].id, 2);
  assert.ok(hits[0].score > (hits.find((h) => h.id === 2)?.score || 0));
  assert.match(vm.method, /nem neurális/);
  assert.deepEqual(vm.search(""), []);
});
test("hash embedding: determinisztikus, önmagával koszinusz 1", () => {
  const a = p4.hashEmbedding("alma körte"), b = p4.hashEmbedding("alma körte");
  assert.deepEqual(a, b);
  assert.ok(Math.abs(p4.cosine(a, b) - 1) < 1e-9);
  assert.equal(p4.cosine(a, [1, 2]), 0);
});
test("Obsidian: frontmatter, tagek, [[hivatkozás]], traversal-mentes fájlnév", () => {
  const vault = path.join(dir, "vault");
  const file = p4.writeObsidianNote(vault, { title: "../Rossz Név Ékezet",
    body: "Tartalom.", tags: ["#Memory", "skill"], links: ["Másik Jegyzet"] });
  assert.equal(path.dirname(file), vault);
  const md = fs.readFileSync(file, "utf8");
  assert.match(md, /^---\ntitle:/);
  assert.match(md, /tags: \[memory, skill\]/);
  assert.match(md, /#memory #skill/);
  assert.match(md, /\[\[Másik Jegyzet\]\]/);
});

// ---- költséglimit + dreaming ----
test("költségkapu: ok -> Ollama-jelölés -> Ollama -> leállás+értesítés", () => {
  assert.equal(p4.costGate({ spentUsd: 0.5 }).state, "ok");
  const near = p4.costGate({ spentUsd: 0.85 });
  assert.equal(near.state, "ollama"); assert.equal(near.ollamaSwitch, true);
  const atOllama = p4.costGate({ spentUsd: 1.2, ollamaAvailable: true });
  assert.equal(atOllama.state, "ollama"); assert.equal(atOllama.notify, true);
  const stop = p4.costGate({ spentUsd: 1.2, ollamaAvailable: false });
  assert.equal(stop.state, "stop"); assert.equal(stop.provider, null);
  assert.deepEqual(stop.notification.channels, ["web", "telegram"]);
  assert.equal(p4.costGate({ spentUsd: 99, enabled: false }).state, "ok");
  assert.equal(p4.DEFAULT_DAILY_COST_LIMIT_USD, 1);
});
test("dreaming: Light nem ír, csak Deep ír pontozás alapján, REM nem promótál", () => {
  const items = [
    { text: "fontos döntés alma projekt", frequency: 5, relevance: 1,
      diversity: 1, recurrence: 4, ts: new Date().toISOString() },
    { text: "fontos döntés alma projekt", frequency: 5, relevance: 1 },
    { text: "egyszeri apróság", frequency: 1, relevance: 0, diversity: 0,
      recurrence: 1, ageDays: 90 },
  ];
  const light = p4.dreamingLight(items);
  assert.equal(light.persisted, false);
  assert.equal(light.duplicatesRemoved, 1);
  const persisted = [];
  const deep = p4.dreamingDeep(light.candidates,
    { persist: (r) => persisted.push(r) });
  assert.equal(deep.persisted, true);
  assert.equal(persisted.length, deep.promoted.length);
  assert.ok(deep.promoted.some((r) => r.text.includes("fontos")));
  assert.ok(deep.rejected.some((r) => r.text.includes("apróság")));
  assert.ok(deep.promoted[0].score >= 0.5 && deep.promoted[0].parts.frequency > 0);
  let diary = "";
  const rem = p4.dreamingRem(items, { writeDiary: (d) => { diary = d; } });
  assert.equal(rem.persisted, false); assert.deepEqual(rem.promoted, []);
  assert.match(diary, /NEM promóciós/);
});
test("dreaming ciklus: költség-stop blokkol, Ollama módban fut", () => {
  const persisted = [];
  const blocked = p4.runDreamingCycle({ items: [{ text: "alma" }],
    persist: (r) => persisted.push(r),
    cost: p4.costGate({ spentUsd: 5 }) });
  assert.equal(blocked.ok, false); assert.equal(persisted.length, 0);
  assert.ok(blocked.notification);
  const ok = p4.runDreamingCycle({ items: [{ text: "alma körte gyümölcs",
    frequency: 5, relevance: 1, diversity: 1, recurrence: 4 }],
    persist: (r) => persisted.push(r),
    cost: p4.costGate({ spentUsd: 0.9, ollamaAvailable: true }) });
  assert.equal(ok.ok, true); assert.equal(ok.provider, "ollama");
  assert.equal(persisted.length, 1);
});

// ---- önmódosítás ----
function gitRepo() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "ns093c-git-"));
  const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
  git("init", "-q"); git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Teszt");
  fs.writeFileSync(path.join(repo, "app.js"), "export const v = 1;\n");
  git("add", "-A"); git("commit", "-qm", "alap");
  return { repo, git };
}
test("önmódosítás: snapshot commit előbb, siker commit, érzékeny jelölés", () => {
  const { repo, git } = gitRepo();
  const r = p4.selfModify({ repoDir: repo, message: "v2",
    files: { "app.js": "export const v = 2;\n", "server.js": "// core\n" } });
  assert.equal(r.ok, true);
  assert.notEqual(r.before, r.after);
  assert.deepEqual(r.sensitive, ["server.js"]);
  assert.ok(r.notification);
  const log = git("log", "--oneline").trim().split("\n");
  assert.match(log[1], /snapshot módosítás előtt/);
  assert.match(fs.readFileSync(path.join(repo, "app.js"), "utf8"), /v = 2/);
});
test("önmódosítás: verify hiba -> rollback, új fájl eltűnik, régi visszaáll", () => {
  const { repo } = gitRepo();
  const r = p4.selfModify({ repoDir: repo,
    files: { "app.js": "TÖRT\n", "uj.js": "új\n" },
    verify: () => { throw new Error("teszt bukott"); } });
  assert.equal(r.ok, false); assert.equal(r.rolledBack, true);
  assert.match(fs.readFileSync(path.join(repo, "app.js"), "utf8"), /v = 1/);
  assert.equal(fs.existsSync(path.join(repo, "uj.js")), false);
});
test("tiltott zónák: rollback kód/.env/.config.json/unit/.gitignore/kulcs", () => {
  const { repo, git } = gitRepo();
  const headBefore = git("rev-parse", "HEAD").trim();
  for (const f of ["phase4c.js", "rollback.js", ".env", ".config.json",
    "novaswarm.service", ".gitignore", "vault.key", "cert.pem", "../ki.js"])
    assert.ok(p4.forbiddenZone(f), f);
  assert.equal(p4.forbiddenZone("src/app.js"), null);
  const r = p4.selfModify({ repoDir: repo, files: { ".env": "X=1\n" } });
  assert.equal(r.blocked, true);
  assert.equal(fs.existsSync(path.join(repo, ".env")), false);
  assert.equal(git("rev-parse", "HEAD").trim(), headBefore);
});
test("kulcsminta: commit előtti blokk, érték sehol nem jelenik meg", () => {
  const { repo, git } = gitRepo();
  const fake = "sk-" + "A".repeat(24); // összeállítva, nem valódi kulcs
  assert.ok(p4.scanSecrets("x " + fake).includes("openai-key"));
  const r = p4.selfModify({ repoDir: repo,
    files: { "app.js": `export const k = "${fake}";\n` } });
  assert.equal(r.blocked, true);
  assert.ok(!JSON.stringify(r).includes(fake));
  assert.match(fs.readFileSync(path.join(repo, "app.js"), "utf8"), /v = 1/);
  assert.equal(git("log", "--oneline").trim().split("\n").length, 1);
  // Staged (előre meglévő) kulcs is blokkolja a snapshotot.
  fs.writeFileSync(path.join(repo, "szivargas.txt"), fake + "\n");
  const r2 = p4.selfModify({ repoDir: repo, files: { "app.js": "v2\n" } });
  assert.equal(r2.blocked, true);
  assert.ok(!JSON.stringify(r2).includes(fake));
});

// ---- sandbox dry-run destruktív bizonyíték ----
test("sandbox: destruktív törlés csak a tmp másolatot éri, valós fájl marad", async () => {
  const src = fs.mkdtempSync(path.join(os.tmpdir(), "ns093c-src-"));
  fs.writeFileSync(path.join(src, "victim.txt"), "valós adat");
  fs.writeFileSync(path.join(src, "marad.txt"), "marad");
  const r = await p4.sandboxDryRun({ sourceDir: src,
    command: process.execPath,
    args: ["-e", "require('fs').rmSync('victim.txt')"] });
  assert.equal(r.ok, true);
  assert.ok(!r.filesAfter.includes("victim.txt"), "másolatban törlődött");
  assert.ok(r.filesAfter.includes("marad.txt"));
  assert.equal(fs.readFileSync(path.join(src, "victim.txt"), "utf8"),
    "valós adat", "valós fájl érintetlen");
  assert.equal(r.cleaned, true);
  assert.equal(fs.existsSync(r.sandboxDir), false);
  assert.match(r.isolation, /nem konténer/);
});

// ---- backup/restore + atomikus írás ----
test("atomikus írás: tartalom kész, tmp nem marad", () => {
  const f = path.join(dir, "atom", "config.json");
  p4.atomicWriteFile(f, '{"a":1}');
  assert.equal(fs.readFileSync(f, "utf8"), '{"a":1}');
  assert.deepEqual(fs.readdirSync(path.dirname(f)), ["config.json"]);
});
test("backup ütemezés: napi/heti/havi/manuális következő időpont + esedékesség", () => {
  const now = new Date("2026-12-26T10:00:00");
  assert.equal(p4.nextBackupAt({ schedule: "daily", hour: 2, now }).getDate(), 27);
  assert.equal(p4.nextBackupAt({ schedule: "manual", now }), null);
  assert.ok(p4.nextBackupAt({ schedule: "weekly", hour: 2, weekday: 1, now }) > now);
  assert.ok(p4.nextBackupAt({ schedule: "monthly", hour: 2, dayOfMonth: 1, now }) > now);
  assert.equal(p4.backupDue({ schedule: "daily", hour: 2, now }).due, true);
  assert.equal(p4.backupDue({ schedule: "daily", hour: 2, now,
    lastBackupAt: "2026-12-26T09:00:00" }).due, false);
  assert.equal(p4.backupDue({ schedule: "manual", now }).due, false);
});
test("backup/restore: manifest+hash, tamper blokkol, extra fájl megmarad", () => {
  const srcDir = path.join(dir, "bk-src"); fs.mkdirSync(srcDir, { recursive: true });
  fs.writeFileSync(path.join(srcDir, "memoria.txt"), "emlék");
  const bk = p4.createBackup({ files: [path.join(srcDir, "memoria.txt")],
    backupRoot: path.join(dir, "backups") });
  assert.equal(bk.ok, true); assert.equal(bk.manifest.cloud, false);
  const target = path.join(dir, "bk-target"); fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "extra.txt"), "extra");
  const rs = p4.restoreBackup({ backupDir: bk.dir, targetDir: target });
  assert.equal(rs.ok, true);
  assert.equal(fs.readFileSync(path.join(target, "memoria.txt"), "utf8"), "emlék");
  assert.equal(fs.readFileSync(path.join(target, "extra.txt"), "utf8"), "extra");
  fs.writeFileSync(path.join(bk.dir, "memoria.txt"), "hamisított");
  const bad = p4.restoreBackup({ backupDir: bk.dir, targetDir: target });
  assert.equal(bad.ok, false); assert.match(bad.error, /hash/);
});

// ---- OTA ----
test("OTA: valós verzió-összehasonlítás (nem heurisztika)", () => {
  assert.equal(p4.compareVersions("0.9.3", "0.9.2"), 1);
  assert.equal(p4.compareVersions("0.9.2", "0.9.2"), 0);
  assert.equal(p4.compareVersions("v1.0.0", "0.9.10"), 1);
  assert.equal(p4.compareVersions("0.9.3-beta", "0.9.3"), -1);
  assert.equal(p4.compareVersions("nem-verzio", "0.9.2"), null);
});
test("OTA: ETag feltételes kérés, 304 cache, hiba őszinte (nem hamis frissítés)", async () => {
  const seen = [];
  const fetchImpl = async (url, opts) => {
    seen.push(opts.headers);
    if (opts.headers["if-none-match"] === '"abc"')
      return { ok: false, status: 304, headers: new Headers(),
        json: async () => ({}) };
    return { ok: true, status: 200,
      headers: new Headers({ etag: '"abc"' }),
      json: async () => ({ tag_name: "v0.9.3" }) };
  };
  const first = await p4.otaCheck({ currentVersion: "0.9.2",
    url: "https://example.invalid/releases/latest", fetchImpl,
    token: "teszt-token-nem-valodi" });
  assert.equal(first.updateAvailable, true);
  assert.equal(first.latestVersion, "0.9.3");
  assert.ok(!JSON.stringify(first).includes("teszt-token"));
  const second = await p4.otaCheck({ currentVersion: "0.9.2",
    url: "https://example.invalid/releases/latest", fetchImpl,
    cache: first.cache });
  assert.equal(second.fromCache, true);
  assert.equal(second.updateAvailable, true);
  assert.equal(seen[1]["if-none-match"], '"abc"');
  const older = await p4.otaCheck({ currentVersion: "9.9.9",
    url: "https://example.invalid/x", fetchImpl });
  assert.equal(older.updateAvailable, false);
  const noUrl = await p4.otaCheck({ currentVersion: "0.9.2", url: "" });
  assert.equal(noUrl.updateAvailable, null);
  assert.match(noUrl.error, /nincs konfigurálva/);
});
test("öndokumentáció + install/update/uninstall scriptek vázlata", () => {
  const doc = p4.selfDocumentation();
  assert.deepEqual(doc.sections.map((s) => s.id),
    ["memory", "dreaming", "selfmod", "backup-ota", "telegram", "hardware"]);
  const root = path.join(import.meta.dirname, "..");
  for (const sh of ["install.sh", "update.sh", "uninstall.sh"]) {
    const file = path.join(root, sh);
    execFileSync("bash", ["-n", file]); // szintaxis bizonyíték
    const text = fs.readFileSync(file, "utf8");
    assert.match(text, /set -euo pipefail/);
    assert.ok(!/rm -rf \/( |$)/m.test(text));
  }
  assert.match(fs.readFileSync(path.join(root, "update.sh"), "utf8"),
    /SOHA nem törli/);
  assert.match(fs.readFileSync(path.join(root, "install.sh"), "utf8"),
    /systemd/);
});

// ---- Telegram / üzenet-tár / cron / kanban (injektált élő adat) ----
test("telegram parancsok: mind a hat, élő (változó) adatból", async () => {
  let locked = null;
  const deps = { cfg: { bedrockModel: "b-modell", bedrockKey: "x",
      geminiModel: "g-modell", geminiKey: "", ollamaModel: "",
      ollamaUrl: "http://127.0.0.1:11434", kanbanCards: [] },
    statusText: () => "STÁTUSZ-ÉLŐ", cost: p4.costGate({ spentUsd: 0.1 }),
    hardware: p4.hardwareSnapshot({ tempC: 55, batteryPct: null }),
    memories: [{ id: 7, text: "emlék alma" }],
    semanticSearch: (q) => ({ method: p4.VECTOR_METHOD,
      hits: [{ id: 7, text: "emlék " + q, score: 0.9 }] }),
    setLockdown: (on) => { locked = on; } };
  assert.match(await p4.handleTelegramCommand("/statusz", deps), /STÁTUSZ-ÉLŐ/);
  assert.match(await p4.handleTelegramCommand("/kanban", deps), /üres/);
  deps.kanbanCards = [{ title: "Új kártya", status: "done" }]; // DB kanban injektálva
  assert.match(await p4.handleTelegramCommand("/kanban", deps), /Új kártya/);
  assert.match(await p4.handleTelegramCommand("/memoria", deps), /#7 emlék alma/);
  const modell = await p4.handleTelegramCommand("/modell", deps);
  assert.match(modell, /b-modell/); assert.ok(!modell.includes("kulcs megadva)") === false);
  assert.match(await p4.handleTelegramCommand("/keres alma", deps), /emlék alma/);
  assert.match(await p4.handleTelegramCommand("/keres", deps), /Használat/);
  assert.match(await p4.handleTelegramCommand("/veszleallito", deps), /VÉSZLEÁLLÍTÓ/);
  assert.equal(locked, true);
  assert.equal(await p4.handleTelegramCommand("sima üzenet", deps), null);
  assert.equal(p4.parseTelegramCommand("/státusz").cmd, "statusz");
});
test("egységes üzenet-tár: web+Telegram közös előzmény, validáció", () => {
  const store = new p4.MessageStore();
  store.add({ channel: "web", role: "user", text: "web üzenet" });
  store.add({ channel: "telegram", role: "user", text: "telegram üzenet" });
  store.add({ channel: "agent", role: "assistant", text: "válasz", agentId: "a1" });
  assert.deepEqual(store.sharedHistory().map((r) => r.channel),
    ["web", "telegram", "agent"]);
  assert.equal(store.list({ channel: "telegram" }).length, 1);
  assert.throws(() => store.add({ channel: "sms", role: "user", text: "x" }));
});
test("cron modell: validáció, következő futás, vizuális nézet", () => {
  const job = { name: "reggeli", action: "összefoglaló",
    schedule: { type: "daily", hour: 7, minute: 30 } };
  assert.equal(p4.validateCronJob(job).ok, true);
  assert.equal(p4.validateCronJob({ name: "", schedule: { type: "x" } }).ok, false);
  const now = new Date("2026-12-26T08:00:00");
  assert.equal(p4.nextCronRun(job, now).getDate(), 27);
  assert.equal(p4.nextCronRun({ ...job, enabled: false }, now), null);
  const view = p4.cronJobView(job, now);
  assert.match(view.label, /naponta 7:30/);
  assert.ok(view.fields.includes("schedule.hour") && view.nextRun);
});
test("kanban modell: státusz-csoportok, hibás státusz todo lesz", () => {
  const s = p4.kanbanSummary([{ title: "a", status: "todo" },
    { title: "b", status: "in_progress", assignee: "Ren" },
    { title: "c", status: "rossz" }]);
  assert.deepEqual(s.counts, { todo: 2, in_progress: 1, done: 0 });
  assert.match(p4.kanbanText([{ title: "b", status: "in_progress",
    assignee: "Ren" }]), /b @Ren/);
});

// ---- hardver + lassítás + settings ----
test("hardver: injektált mérés, hiány őszinte jelölés", () => {
  const snap = p4.hardwareSnapshot({ tempC: null, batteryPct: null,
    disk: { totalBytes: 100, freeBytes: 40 } });
  assert.ok(snap.cpu.cores >= 1 && snap.ram.totalBytes > 0);
  assert.equal(snap.temperature.available, false);
  assert.match(snap.temperature.note, /nem olvasható/);
  assert.match(p4.hardwareText(snap), /Hőmérséklet: .*nem olvasható/);
  const hot = p4.hardwareSnapshot({ tempC: 82.34, batteryPct: 15 });
  assert.equal(hot.temperature.value, 82.3);
  assert.equal(hot.battery.value, 15);
});
test("erőforrás-lassítás: hő/akku/RAM küszöbök", () => {
  assert.equal(p4.resourceThrottle({ tempC: 60, batteryPct: 90 }).level, "normal");
  const slow = p4.resourceThrottle({ tempC: 85 });
  assert.equal(slow.level, "slow"); assert.equal(slow.intervalMultiplier, 4);
  assert.equal(p4.resourceThrottle({ batteryPct: 15 }).level, "slow");
  const pause = p4.resourceThrottle({ tempC: 95 });
  assert.equal(pause.level, "pause"); assert.equal(pause.backgroundAllowed, false);
  assert.equal(p4.resourceThrottle({ batteryPct: 5 }).level, "pause");
  assert.equal(p4.resourceThrottle({ memFreeRatio: 0.05 }).level, "slow");
  assert.equal(p4.resourceThrottle({}).level, "normal"); // nincs adat != lassítás
});
test("settings: validált alkalmazás, hibás érték elutasítva", () => {
  const cfg = {};
  p4.initPhase4c({ cfg, audit: () => {}, DATA: dir, VERSION: "0.9.2",
    spendToday: () => ({ usd: 0.2, calls: 1 }) });
  assert.equal(cfg.dailyCostLimitUsd, 1);
  const ok = p4.applyPhase4cSettings({ dailyCostLimitUsd: 2.5,
    backupSchedule: "weekly", backupHour: 3,
    cronJobs: [{ name: "x", action: "y", schedule: { type: "interval",
      intervalMinutes: 30 } }] });
  assert.equal(ok.error, undefined);
  assert.equal(cfg.dailyCostLimitUsd, 2.5);
  assert.ok(p4.applyPhase4cSettings({ dailyCostLimitUsd: 999 }).error);
  assert.ok(p4.applyPhase4cSettings({ backupSchedule: "óránként" }).error);
  assert.ok(p4.applyPhase4cSettings({ cronJobs: [{ name: "x" }] }).error);
  const view = p4.phase4cSettingsView();
  assert.equal(view.cost.state, "ok");
  assert.equal(view.cronJobs.length, 1);
});
