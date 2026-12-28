// 0.9.38: CI flaky skill race regresszió + setup-kód kikényszerítés
// élő szerverrel + Host/Origin/fejléc/healthz éles ellenőrzés.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawn } from "node:child_process";
import http from "node:http";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v0938-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.writeFileSync(process.env.NOVASWARM_CONFIG, JSON.stringify({}), { mode: 0o600 });
const srv = await import("../dist/server/index.js");
const p2 = await import("../dist/server/skills/phase2.js");
after(() => { srv.mcpStopAll(); srv.server.close?.(); });

test("verzió 0.9.38", () => assert.equal(srv.VERSION, "0.9.38"));

test("párhuzamos skill létrehozás/szerkesztés nem ütközik (flaky race)", async () => {
  // Korábban közös .sandbox-runner.mjs + fix .edit-<név>.mjs fájlra írt
  // minden hívás; seed + teszt párhuzamosan CI-ban időzítésfüggően bukott.
  const mk = (n) => p2.createSkill({ name: `race-${n}`,
    description: `Race teszt ${n}`, trigger: `race${n}`,
    code: `export default function(){ return 'ok-${n}' }`,
    testInput: {}, testExpected: `ok-${n}` }, "test");
  const rs = await Promise.all([mk(1), mk(2), mk(3), mk(4)]);
  for (const r of rs) assert.equal(r.ok, true, JSON.stringify(r));
  const edits = await Promise.all([1, 2, 3, 4].map((n) =>
    p2.updateSkill(`race-${n}`, { description: `Race teszt ${n} szerkesztve` })));
  for (const r of edits) assert.equal(r.ok, true, JSON.stringify(r));
  for (const n of [1, 2, 3, 4])
    assert.equal(p2.deleteSkill(`race-${n}`, `race-${n}`).ok, true);
  // A seed párhuzamosan futhat még; runner fájl nem maradhat hátra.
  let leftovers = ["x"];
  for (let i = 0; i < 50 && leftovers.length; i++) {
    leftovers = fs.readdirSync(path.join(tmp, "data", "skills"))
      .filter((f) => f.startsWith(".sandbox-runner") || f.startsWith(".edit-"));
    if (leftovers.length) await new Promise((r) => setTimeout(r, 200));
  }
  assert.deepEqual(leftovers, []);
});

test("élő szerver: setup-kód kötelező, Host/Origin/fejléc/healthz", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v0938-live-"));
  const port = 20000 + (process.pid % 20000);
  const env = { ...process.env, PORT: String(port),
    NOVASWARM_DATA_DIR: path.join(dir, "data"),
    NOVASWARM_CONFIG: path.join(dir, "config.json") };
  delete env.NOVASWARM_ALLOW_SETUP_WITHOUT_CODE;
  const child = spawn(process.execPath, ["dist/server/index.js"],
    { cwd: path.join(process.cwd()), env, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  try {
    const base = `http://127.0.0.1:${port}`;
    let up = false;
    for (let i = 0; i < 100 && !up; i++) {
      try { up = (await fetch(base + "/healthz")).ok; }
      catch { await new Promise((r) => setTimeout(r, 200)); }
    }
    assert.equal(up, true, out.slice(-500));
    // healthz loopbackról részletes, de fejlécvédelem él.
    const hz = await fetch(base + "/healthz");
    assert.match(hz.headers.get("content-security-policy") || "", /default-src 'self'/);
    assert.equal(hz.headers.get("x-frame-options"), "DENY");
    assert.equal(hz.headers.get("x-content-type-options"), "nosniff");
    // Idegen Host 403.
    const evilStatus = await new Promise((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port, path: "/healthz",
        headers: { host: "evil.example" } },
        (res) => { res.resume(); res.on("end", () => resolve(res.statusCode)); });
      req.on("error", reject); req.end();
    });
    assert.equal(evilStatus, 403);
    // Idegen Origin állapotváltásnál 403.
    const xo = await fetch(base + "/api/setup", { method: "POST",
      headers: { "content-type": "application/json", origin: "http://evil.example" },
      body: JSON.stringify({ password: "teszt-jelszo-123" }) });
    assert.equal(xo.status, 403);
    // Setup-kód nélkül 403 (korábban 200 volt: első jelszó átvétele).
    const noCode = await fetch(base + "/api/setup", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "teszt-jelszo-123" }) });
    assert.equal(noCode.status, 403);
    const badCode = await fetch(base + "/api/setup", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "teszt-jelszo-123",
        setupCode: "0000-0000-0000-0000-0000" }) });
    assert.equal(badCode.status, 403);
    // Jó kód a 0600 fájlból: 200, utána második setup 403.
    const codeFile = path.join(dir, "data", ".setup-code");
    assert.equal(fs.statSync(codeFile).mode & 0o777, 0o600);
    const code = fs.readFileSync(codeFile, "utf8").trim();
    const good = await fetch(base + "/api/setup", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "teszt-jelszo-123", setupCode: code }) });
    assert.equal(good.status, 200);
    assert.equal(fs.existsSync(codeFile), false);
    const again = await fetch(base + "/api/setup", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "masik-jelszo-123", setupCode: code }) });
    assert.equal(again.status, 403);
  } finally {
    child.kill("SIGKILL");
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("pénzügyi számolók skillből: paritás, letiltás, törlés tartós", async () => {
  await p2.seedBuiltinSkills();
  const cases = [
    ["kedvezmény 20000 15%", "17 000 Ft"],
    ["változás 100 125", "+25%"],
    ["osztás 12000 4 fő", "3 000 Ft"],
    ["borravaló 8500 10%", "9 350 Ft"],
    ["hitel 5000000 7% 20 év", "38 765 Ft"],
    ["megtakarítás 1000000 0% 1 év 10000", "1 120 000 Ft"],
    ["kedvezmény 20000 101", "Használat:"],
    ["kedvezmény 20000 1e1", "18 000 Ft"],
    ["kedvezmény 20000 1e999", "Használat:"],
    ["hitel 1000000 5% 0", "Használat:"],
    ["hitel 1200000 0% 1 év", "100 000 Ft"],
    ["megtakarítás 100000 -5% 10 1000", "Használat:"],
  ];
  for (const [cmd, want] of cases) {
    const r = await p2.runBuiltinSkillCommand(cmd);
    assert.ok(r && r.includes(want), `${cmd} -> ${r}`);
  }
  const { round50Deterministic } = await import("../dist/server/system/round50.js");
  assert.equal(round50Deterministic("kedvezmény 20000 15%"), null);
  assert.match(round50Deterministic("áfa bruttó 12700"), /10 000 Ft/);
  p2.setSkillEnabled("borravalo-szamolo", false);
  assert.match(await p2.runBuiltinSkillCommand("borravaló 8500 10%"),
    /ki van kapcsolva/);
  p2.setSkillEnabled("borravalo-szamolo", true);
  assert.match(await p2.runBuiltinSkillCommand("borravaló 8500 10%"), /9 350 Ft/);
  assert.equal(p2.deleteSkill("borravalo-szamolo", "borravalo-szamolo").ok, true);
  await p2.seedBuiltinSkills();
  assert.equal(p2.skillDetail("borravalo-szamolo"), null);
  assert.match(await p2.runBuiltinSkillCommand("borravaló 8500 10%"), /törölve/);
});
