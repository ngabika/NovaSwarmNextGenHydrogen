// 0.9.25a: server/index.ts regressziós javítások (settings rekurzió,
// lockdown-kerülés, ext-dedup, szál-pár, audit-horgony, cron, auth,
// MCP puffer, shell-idézés, symlink-titok, chat-validáció, memória).
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0925a-"));
const home = path.join(dir, "home");
fs.mkdirSync(home, { recursive: true });
process.env.HOME = home;
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const srv = await import("../dist/server/index.js");
await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.server.address().port}`;
after(() => { srv.mcpStopAll?.(); srv.server.close?.(); });
let cookie = "";
async function api(p, body, headers = {}) {
  const r = await fetch(base + p, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json",
      ...(cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = r.headers.get("set-cookie");
  if (sc && sc.startsWith("ns_session=") && !sc.startsWith("ns_session=;"))
    cookie = sc.split(";")[0];
  return [r, await r.json().catch(() => ({}))];
}
const boardTitles = async () => {
  const [, d] = await api("/api/phase4a");
  return Object.values(d.kanban || {}).flat().map((c) => c.title);
};

test("settings: hibás jelszó/MCP/skill nem rekurzió, atomi visszaállítás", async () => {
  const [rs] = await api("/api/setup", { password: "teszt-jelszo-123" });
  assert.equal(rs.status, 200);
  const [r1] = await api("/api/settings",
    { rootAccess: true, newPassword: "rovid" });
  assert.equal(r1.status, 400);
  const [, s1] = await api("/api/settings");
  assert.equal(s1.rootAccess, false); // visszaállt, session él
  const [r2] = await api("/api/settings",
    { mcpAdd: { name: "rossz név!", command: "x" } });
  assert.equal(r2.status, 400);
  const [r3] = await api("/api/settings",
    { rootAccess: true, skillToggle: { name: "nincs-ilyen", on: true } });
  assert.equal(r3.status, 400);
  const [, s3] = await api("/api/settings");
  assert.equal(s3.rootAccess, false);
  const [r4] = await api("/api/settings",
    { newPassword: "x".repeat(300) });
  assert.equal(r4.status, 400);
});

test("settings: spendCapUsd tényleg beállítható és validált", async () => {
  const [r, d] = await api("/api/settings", { spendCapUsd: 5 });
  assert.equal(r.status, 200);
  assert.equal(d.spendCapUsd, 5);
  const [r2] = await api("/api/settings", { spendCapUsd: -1 });
  assert.equal(r2.status, 400);
  const [, s] = await api("/api/settings");
  assert.equal(s.spendCapUsd, 5);
  await api("/api/settings", { spendCapUsd: 50 });
});

test("auth: jelszóváltás visszavonja a régi API tokent", async () => {
  const [, gen] = await api("/api/settings", { generateApiToken: true });
  assert.ok(gen.apiToken);
  const bearer = { authorization: `Bearer ${gen.apiToken}` };
  const [ok] = await api("/api/settings", null,
    { ...bearer, cookie: "" });
  assert.equal(ok.status, 200);
  const [chg] = await api("/api/settings",
    { newPassword: "uj-jelszo-456" });
  assert.equal(chg.status, 200);
  const [revoked] = await fetch(base + "/api/settings",
    { headers: bearer }).then(async (r) => [r, await r.json()]);
  assert.equal(revoked.status, 401);
  const [oldPw] = await api("/api/login", { password: "teszt-jelszo-123" });
  assert.equal(oldPw.status, 401);
  const [newPw] = await api("/api/login", { password: "uj-jelszo-456" });
  assert.equal(newPw.status, 200);
  const [huge] = await api("/api/login",
    { password: "y".repeat(5000) });
  assert.equal(huge.status, 401);
});

test("deterministic: verzió és lockdown-kérdés nem módosít", async () => {
  assert.match(await srv.handleMessage("verzió", "web"), /NovaSwarm/);
  assert.equal(srv.cfg.lockdown, false);
  assert.match(await srv.handleMessage("lockdown ki van kapcsolva?", "web"),
    /NovaSwarm/);
  assert.equal(srv.cfg.lockdown, false);
  await srv.handleMessage("/lockdown", "web");
  assert.equal(srv.cfg.lockdown, true);
  await srv.handleMessage("lockdown ki van kapcsolva?", "web");
  assert.equal(srv.cfg.lockdown, true); // kérdés nem old fel
  await srv.handleMessage("feloldas", "web");
  assert.equal(srv.cfg.lockdown, false);
});

test("lockdown: kanban/cron mellékhatás blokkolt, olvasás megy", async () => {
  assert.match(await srv.handleMessage(
    "kanban kártya: lockdown-teszt", "web"), /létrehozva/);
  await srv.handleMessage("/lockdown", "web");
  const jobsBefore = (srv.cfg.cronJobs || []).length;
  assert.match(await srv.handleMessage(
    "kanban kártya: tiltott-kartya", "web"), /LOCKDOWN/);
  assert.match(await srv.handleMessage(
    "cron minden nap 9-kor státusz", "web"), /LOCKDOWN/);
  assert.equal((srv.cfg.cronJobs || []).length, jobsBefore);
  const board = await srv.handleMessage("kanban", "web");
  assert.match(board, /lockdown-teszt/);
  assert.doesNotMatch(board, /tiltott-kartya/);
  assert.match(await srv.handleMessage("cron", "web"),
    /Ütemezett|Nincs ütemezett/);
  await srv.handleMessage("lockdown ki", "web");
  assert.equal(srv.cfg.lockdown, false);
});

test("ext dedup: ismételt üzenet nem futtat mellékhatást újra", async () => {
  const before = srv.memoryCount();
  const a = await srv.handleMessage("jegyezd meg dedup-egyedi-123",
    "web", undefined, { ext: "web:dedup-1" });
  const b = await srv.handleMessage("jegyezd meg dedup-egyedi-123",
    "web", undefined, { ext: "web:dedup-1" });
  assert.equal(a, b);
  assert.equal(srv.memoryCount(), before + 1);
  const [, c1] = await api("/api/chat",
    { text: "kanban kártya: dedup-kartya", clientId: "dedup-kanban" });
  const [, c2] = await api("/api/chat",
    { text: "kanban kártya: dedup-kartya", clientId: "dedup-kanban" });
  assert.equal(c2.userId, c1.userId);
  assert.equal(c2.duplicate, true);
  assert.equal((await boardTitles())
    .filter((t) => t === "dedup-kartya").length, 1);
});

test("szálváltás: kérdés és válasz egy szálban marad", async () => {
  await api("/api/threads", { thread: "fő" });
  await srv.handleMessage("új szál: v0925a-szál", "web");
  assert.equal(srv.cfg.activeThread, "v0925a-szál");
  const main = srv.listMessages({ thread: "fő", limit: 500 });
  assert.ok(main.messages.some((m) =>
    m.text.includes("Aktív beszélgetési szál: v0925a-szál")));
  const fresh = srv.listMessages({ thread: "v0925a-szál" });
  assert.equal(fresh.messages.length, 0);
  await api("/api/threads", { thread: "fő" });
});

test("listMessages: tört limit/after nem 500", async () => {
  const [r, d] = await api("/api/messages?limit=2.5&after=1.5");
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(d.messages));
  assert.ok(d.messages.length <= 2);
});

test("cron: múltbeli once elutasítva, duplikáció nem készül", async () => {
  const [past] = await api("/api/cron", { job: {
    name: "multbeli", action: "/status",
    schedule: { type: "once",
      at: new Date(Date.now() - 60000).toISOString() } } });
  assert.equal(past.status, 400);
  const job = { name: "dedup-cron", action: "/status",
    schedule: { type: "daily", hour: 9, minute: 0 } };
  const [c1] = await api("/api/cron", { job });
  assert.equal(c1.status, 200);
  const [, c2] = await api("/api/cron", { job });
  assert.equal(c2.duplicate, true);
  assert.equal(srv.cfg.cronJobs
    .filter((j) => j.name === "dedup-cron").length, 1);
  await srv.handleMessage(
    "emlékeztess 30 perc múlva dedup-emlekezteto", "web");
  const again = await srv.handleMessage(
    "emlékeztess 30 perc múlva dedup-emlekezteto", "web");
  assert.match(again, /már létezik/);
  assert.equal(srv.cfg.cronJobs.filter((j) =>
    String(j.action).includes("dedup-emlekezteto")).length, 1);
});

test("cronRunner: HA kapcsolás/dreaming futtatás ütemezve tilos", async () => {
  await assert.rejects(() => srv.cronRunner(
    { action: "/ha on switch.teszt" }), /nem engedélyezett/);
  await assert.rejects(() => srv.cronRunner(
    { action: "/ha update all" }), /nem engedélyezett/);
  await assert.rejects(() => srv.cronRunner(
    { action: "/dreaming futtatás" }), /nem engedélyezett/);
  const ok = await srv.cronRunner({ action: "/status" });
  assert.match(ok.output, /NovaSwarm/);
});

test("lockdown cron run-due nem fogyasztja el az egyszeri feladatot", async () => {
  const at = new Date(Date.now() - 1000).toISOString();
  srv.cfg.cronJobs.push({ id: "due-once", name: "due-teszt",
    action: "/emlékeztető: due-teszt",
    schedule: { type: "once", at }, enabled: true, nextRunAt: at });
  srv.saveCfg();
  srv.setLockdown(true, "test");
  const [r] = await api("/api/cron", { action: "run-due" });
  assert.equal(r.status, 409);
  assert.equal(srv.cfg.cronJobs
    .find((j) => j.id === "due-once").enabled, true);
  srv.setLockdown(false, "test");
  const [r2, d2] = await api("/api/cron", { action: "run-due" });
  assert.equal(r2.status, 200);
  assert.ok(d2.ran >= 1);
  assert.equal(srv.cfg.cronJobs
    .find((j) => j.id === "due-once").enabled, false);
});

test("audit: hamis prev-ű szegmens nem zár le törést", async () => {
  const auditFile = path.join(dir, "data", "audit.jsonl");
  const saved = fs.readFileSync(auditFile);
  try {
    srv.audit("test.before", "x");
    const broken = { ts: new Date().toISOString(), event: "x",
      detail: "y", prev: "0".repeat(64), hash: "f".repeat(64) };
    fs.appendFileSync(auditFile, JSON.stringify(broken) + "\n");
    const seg = { ts: new Date().toISOString(),
      event: "audit.chain.segment", detail: "hamis lezárás",
      prev: "a".repeat(64) };
    seg.hash = crypto.createHash("sha256").update(seg.prev +
      JSON.stringify([seg.ts, seg.event, seg.detail])).digest("hex");
    fs.appendFileSync(auditFile, JSON.stringify(seg) + "\n");
    const v = srv.auditVerify();
    assert.equal(v.ok, false);
    assert.ok(v.brokenAt.length >= 2);
  } finally {
    fs.writeFileSync(auditFile, saved);
  }
  assert.equal(srv.auditVerify().ok, true);
});

test("MCP: újsor nélküli áradat nem nő korlátlanul, nem cache-elődik", async () => {
  const script = path.join(home, "spew.mjs");
  fs.writeFileSync(script,
    "process.stdout.write('x'.repeat(2000000));" +
    "setInterval(() => {}, 1000);\n");
  srv.cfg.mcpServers = [{ name: "spew",
    command: `node ${script}`, approved: true }];
  const tools = await Promise.race([srv.mcpTools(),
    new Promise((_, rej) =>
      setTimeout(() => rej(new Error("mcpTools timeout")), 10000))]);
  assert.deepEqual(tools, []);
  const tools2 = await Promise.race([srv.mcpTools(),
    new Promise((_, rej) =>
      setTimeout(() => rej(new Error("mcpTools2 timeout")), 10000))]);
  assert.deepEqual(tools2, []);
  srv.cfg.mcpServers = [];
  srv.mcpStopAll();
});

test("runRoot: $() és többsoros parancs nem torzul", async (t) => {
  const out = await srv.runRoot(
    "echo 'x $(echo belso) y'\nprintf 'masodik\\n'");
  if (!/\[exit 0\]/.test(out)) {
    t.skip("sudo nem elérhető ebben a környezetben: " + out.slice(0, 120));
    return;
  }
  assert.match(out, /x \$\(echo belso\) y/);
  assert.doesNotMatch(out, /x belso y/);
  assert.match(out, /masodik/);
});

test("fájl: symlink titokfájlba letöltés/feltöltés blokkolt", async () => {
  fs.mkdirSync(path.join(home, ".ssh"), { recursive: true });
  fs.writeFileSync(path.join(home, ".ssh", "id_testkey"), "TITOK-123");
  fs.symlinkSync(path.join(home, ".ssh", "id_testkey"),
    path.join(home, "link.txt"));
  fs.symlinkSync(path.join(home, ".ssh"), path.join(home, "linkdir"));
  const dl = await fetch(base + "/api/files/download?path=link.txt",
    { headers: { cookie } });
  assert.equal(dl.status, 403);
  assert.doesNotMatch(await dl.text(), /TITOK-123/);
  const [up] = await api("/api/files/upload", {
    path: "linkdir/evil.txt",
    base64: Buffer.from("evil").toString("base64") });
  assert.equal(up.status, 400);
  assert.equal(fs.existsSync(path.join(home, ".ssh", "evil.txt")), false);
  fs.writeFileSync(path.join(home, "normal.txt"), "normal-tartalom");
  const ok = await fetch(base + "/api/files/download?path=normal.txt",
    { headers: { cookie } });
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /normal-tartalom/);
});

test("chat API validáció + előzmény-normalizálás", async () => {
  const [r1] = await api("/api/chat", { text: { rossz: true } });
  assert.equal(r1.status, 400);
  const [r2] = await api("/api/chat",
    { text: "státusz", provider: "evil" });
  assert.equal(r2.status, 400);
  assert.deepEqual(srv.normalizeHistory([
    { role: "assistant", text: "vezető" },
    { role: "user", text: "a" },
    { role: "user", text: "b" },
    { role: "assistant", text: "" },
    { role: "assistant", text: "c" },
    { role: "assistant", text: "d" },
    { role: "user", text: "e" },
  ]), [
    { role: "user", text: "a\nb" },
    { role: "assistant", text: "c\nd" },
    { role: "user", text: "e" },
  ]);
});

test("szolgáltatóváltás: hamis suffix nem vált, rag igen, sorrend tiszta", async () => {
  srv.cfg.providerOrder = ["gemini", "gemini", "evil", "bedrock"];
  srv.cfg.ollamaOnly = false;
  await srv.handleMessage("válts geminixyz", "web");
  assert.ok(srv.cfg.providerOrder.includes("evil"));
  await srv.handleMessage("válts bedrockra", "web");
  assert.deepEqual(srv.cfg.providerOrder, ["bedrock", "gemini"]);
});

test("memória-keresés: AI és ékezet nélküli keresés", async () => {
  srv.memorySave("AI különleges v0925a jel", "test");
  srv.memorySave("másik bejegyzés v0925a", "test");
  const ai = srv.memorySearch("AI");
  assert.ok(ai.some((m) => m.text.includes("különleges")));
  assert.ok(!ai.some((m) => m.text.includes("másik bejegyzés")));
  assert.ok(srv.memorySearch("kulonleges")
    .some((m) => m.text.includes("különleges")));
});

test("kanban API: több művelet egyszerre elutasítva", async () => {
  const [r] = await api("/api/kanban",
    { create: { title: "multi-teszt" }, delete: 99999 });
  assert.equal(r.status, 400);
  assert.ok(!(await boardTitles()).includes("multi-teszt"));
});

test("spend NaN/Infinity nem kapcsolja ki a capet, chunk méret védett", async () => {
  const before = srv.spendToday().usd;
  srv.addSpend("bedrock", Number.NaN, Number.POSITIVE_INFINITY);
  assert.ok(Number.isFinite(srv.spendToday().usd));
  assert.equal(srv.spendToday().usd, before);
  srv.cfg.spendCapUsd = Number.POSITIVE_INFINITY;
  assert.equal(srv.capUsd(), 50);
  srv.cfg.spendCapUsd = 50;
  assert.deepEqual(srv.chunkTelegramText("abcdef", 0), ["abcdef"]);
});
