import { test, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-p2-test-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(tmp, "no-frontend-build"); // legacy PAGE teszt, build-sorrendtől függetlenül
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.writeFileSync(process.env.NOVASWARM_CONFIG, JSON.stringify({}), { mode: 0o600 });
const srv = await import("../dist/server/index.js");
const p2 = await import("../dist/server/skills/phase2.js");
const { cfg, handleMessage, statusText, mcpTools, executeTool, mcpStopAll,
  memorySave, memorySearch, saveCfg, server } = srv;
after(() => { mcpStopAll(); server.close?.(); });

test("validateCode: import/fetch/titok/felhasználói szöveg tiltva", () => {
  assert.ok(p2.validateCode('import fs from "node:fs"; export default function(){return "x"}'));
  assert.ok(p2.validateCode('export default async function(){ return await fetch("http://x") }'));
  assert.ok(p2.validateCode('export default function(){ return "sk-1234567890abcdef" }'));
  assert.ok(p2.validateCode(
    'export default function(){ return "ez egy hosszú felhasználói szöveg" }',
    "ez egy hosszú felhasználói szöveg"));
  assert.equal(p2.validateCode(
    'export default function(input){ return String(input.text||"").length }'), null);
});

test("sandbox: fájlolvasás permission modellel tiltva, timeout működik", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sbx-"));
  const evil = path.join(dir, "evil.mjs");
  fs.writeFileSync(evil,
    'import fs from "node:fs"; export default function(){ return fs.readFileSync("/etc/passwd","utf8") }');
  const r = await p2.sandboxRun(evil, {});
  assert.equal(r.ok, false);
  const slow = path.join(dir, "slow.mjs");
  fs.writeFileSync(slow, "export default function(){ let x=0; for(let i=0;i<1e12;i++) x+=i; return String(x) }");
  const r2 = await p2.sandboxRun(slow, {}, 800);
  assert.equal(r2.ok, false);
  assert.match(r2.error, /időtúllépés/);
});

test("skill létrehozás sandbox teszttel, futtatás, verzió", async () => {
  const r = await p2.createSkill({ name: "duplazo", description: "Duplázás",
    trigger: "duplázd", code: "export default function(input){ return String(Number(input.n)*2) }",
    testInput: { n: 21 }, testExpected: "42" }, "test");
  assert.equal(r.ok, true); assert.equal(r.version, 1); assert.equal(r.enabled, true);
  const skill = p2.listSkills().find((s) => s.name === "duplazo");
  const out = await p2.runSkill(skill, { n: 5 });
  assert.equal(out.out, "10");
  const r2 = await p2.createSkill({ name: "duplazo", description: "Duplázás v2",
    trigger: "duplázd", code: "export default function(input){ return String(Number(input.n)*2) }",
    testInput: { n: 1 }, testExpected: "2" }, "test");
  assert.equal(r2.version, 2);
});

test("hibás tesztű skill letiltva, nem kapcsolható be, őszinte jelölés", async () => {
  const r = await p2.createSkill({ name: "rossz-skill", description: "Rossz",
    trigger: "rossz", code: "export default function(){ return 'nem ez' }",
    testInput: {}, testExpected: "ezt vártam" }, "test");
  assert.equal(r.ok, false); assert.equal(r.enabled, false);
  assert.match(r.error, /teszt nem egyezik/);
  const on = p2.setSkillEnabled("rossz-skill", true);
  assert.equal(on.ok, false);
  assert.match(await handleMessage("/skills", "web"), /rossz-skill v1 \[KI\]/);
});

test("ismétlődő feladat: 3. alkalomra auto skill készül és használja", async () => {
  // Kulcs nélkül az első két alkalom modellhibát ad, a minta mégis számolódik.
  await handleMessage("mennyi 19+23?", "web");
  await handleMessage("mennyi 20+22?", "web");
  const third = await handleMessage("mennyi 19+23?", "web");
  assert.match(third, /Ismétlődő feladatot észleltem/);
  assert.match(third, /szamologep/);
  assert.match(third, /42/);
  const fourth = await handleMessage("számolj: (6*7)", "telegram");
  assert.match(fourth, /\[skill: szamologep/);
  assert.match(fourth, /42/);
  assert.match(await handleMessage("skill ki szamologep", "web"), /KI/);
  assert.match(await handleMessage("skill be szamologep", "web"), /BE/);
});

test("explicit skill kérés sablonnal", async () => {
  const r = await handleMessage("csinálj skillt: szószámláló", "web");
  assert.match(r, /szoszamlalo|már létezik/);
  assert.match(await handleMessage("hány szó ez: egy kettő három", "web"), /3 szó/);
});

test("auto-MCP: létrehozás, azonnali használat, hash allowlist", async () => {
  const r = await handleMessage("csinálj MCP szervert: számológép", "web");
  assert.match(r, /Helyi MCP szerver létrehozva/);
  assert.match(r, /szamologep-mcp/);
  assert.match(await handleMessage("/mcp", "web"), /szamologep-mcp \[auto-generált/);
  const tools = await mcpTools();
  const calc = tools.find((t) => t.name === "szamologep-mcp__szamol");
  assert.ok(calc, "auto-MCP eszköz nem jelent meg: " + tools.map((t) => t.name));
  assert.match(await executeTool(tools, calc.name, { expression: "19+23" }), /42/);
  // Hash tamper: fájl módosítása után fail-closed.
  const entry = cfg.mcpServers.find((x) => x.name === "szamologep-mcp");
  assert.equal(p2.verifyMcpEntry(entry).ok, true);
  const file = entry.command.split(/\s+/).pop();
  const orig = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, orig + "\n// tamper");
  assert.equal(p2.verifyMcpEntry(entry).ok, false);
  mcpStopAll();
  const tools2 = await mcpTools();
  assert.ok(!tools2.some((t) => t.name.startsWith("szamologep-mcp")),
    "tamperelt MCP mégis elindult");
  fs.writeFileSync(file, orig);
  mcpStopAll();
});

test("auto-MCP hiányzó vault kulccsal fail-closed", async () => {
  const r = await p2.createAutoMcp({ name: "kulcsos-mcp", description: "Kulcsos",
    secretEnv: "TESZT_INTEGRATION_KEY",
    tools: [{ name: "x", description: "x",
      code: "export default function(){ return 'ok' }",
      testInput: {}, testExpected: "ok" }] }, "test");
  assert.equal(r.ok, false);
  assert.match(r.error, /fail-closed/);
  assert.ok(!(cfg.mcpServers || []).some((x) => x.name === "kulcsos-mcp"));
  // Kulcs vaultba téve már készülhet, érték configban plain nem marad.
  cfg.mcpSecrets = { TESZT_INTEGRATION_KEY: "teszt-ertek-999" };
  saveCfg();
  const raw = fs.readFileSync(process.env.NOVASWARM_CONFIG, "utf8");
  assert.ok(!raw.includes("teszt-ertek-999"), "MCP kulcs plain maradt");
  const r2 = await p2.createAutoMcp({ name: "kulcsos-mcp", description: "Kulcsos",
    secretEnv: "TESZT_INTEGRATION_KEY",
    tools: [{ name: "x", description: "x",
      code: "export default function(){ return 'ok' }",
      testInput: {}, testExpected: "ok" }] }, "test");
  assert.equal(r2.ok, true);
  cfg.mcpServers = cfg.mcpServers.filter((x) => x.name !== "kulcsos-mcp");
  saveCfg(); mcpStopAll();
});

test("dreaming preview deterministic, futás archivál és visszaállítható", async () => {
  memorySave("dreaming teszt duplikátum", "test");
  memorySave("dreaming teszt duplikátum", "test");
  const preview = await handleMessage("/dreaming", "web");
  assert.match(preview, /Dreaming BE/);
  assert.match(preview, /preview, modellhívás nélkül/);
  assert.match(preview, /memória-duplikátum: [1-9]/);
  const before = memorySearch("dreaming teszt duplikátum").length;
  const run = await p2.runDreaming("test", false);
  assert.equal(run.ok, true);
  assert.match(run.report, /archiválva/);
  assert.equal(memorySearch("dreaming teszt duplikátum").length, before - 1);
  assert.match(await handleMessage("dreaming visszaállít", "web"), /visszaállítva/);
  assert.equal(memorySearch("dreaming teszt duplikátum").length, before);
  assert.match(await handleMessage("dreaming ki", "web"), /Dreaming: KI/);
  assert.match(await handleMessage("dreaming be", "web"), /Dreaming: BE/);
});

test("dreaming hibás skillt letilt (reverzibilis)", async () => {
  await p2.createSkill({ name: "hibazo", description: "Hibázó", trigger: "hibazo",
    code: "export default function(input){ if(input.boom) throw new Error('bumm'); return 'ok' }",
    testInput: {}, testExpected: "ok" }, "test");
  const skill = p2.listSkills().find((s) => s.name === "hibazo");
  for (let i = 0; i < 3; i++) await p2.runSkill(skill, { boom: true });
  const run = await p2.runDreaming("test", false);
  assert.match(run.report, /skill letiltva: hibazo/);
  assert.equal(p2.listSkills().find((s) => s.name === "hibazo").enabled, 0);
});

test("státusz tartalmaz skill/dreaming/auto-MCP sort, kulcsot nem", () => {
  const s = statusText();
  assert.match(s, /Skillek: \d+ db/);
  assert.match(s, /Dreaming: BE/);
  assert.match(s, /Auto-MCP: BE/);
  assert.ok(!s.includes("teszt-ertek"));
});

test("lockdown blokkol skill/MCP/dreaming létrehozást", async () => {
  await handleMessage("/lockdown", "web");
  try {
    assert.match(await handleMessage("csinálj skillt: nagybetűsítő", "web"), /LOCKDOWN/);
    assert.match(await handleMessage("csinálj MCP szervert: szöveg", "web"), /LOCKDOWN/);
    const r = await p2.runDreaming("test", false);
    assert.equal(r.ok, false);
  } finally { await handleMessage("/unlock", "web"); }
});

test("API: settings skill/dreaming mezők, /api/skills, /api/dreaming", async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const j = async (p, body, cookie) => {
    const r = await fetch(base + p, { method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return [r, await r.json().catch(() => ({}))];
  };
  const page = await (await fetch(base + "/")).text();
  assert.match(page, /NovaSwarm 0\.9\.10/);
  assert.match(page, /id="rootBadge"/); assert.match(page, /id="skillBadge"/);
  assert.match(page, /id="dreamBadge"/); assert.match(page, /settings-grid/);
  assert.match(page, /\.msg\.me/); assert.match(page, /max-width:640px/);
  let [r, d] = await j("/api/skills");
  assert.equal(r.status, 401); // fail-closed setup előtt
  [r, d] = await j("/api/setup", { password: "teszt-jelszo-123" });
  assert.equal(r.status, 200);
  const cookie = r.headers.get("set-cookie").split(";")[0];
  [r, d] = await j("/api/settings", null, cookie);
  assert.equal(d.dreamingEnabled, true);
  assert.equal(d.dreamingHour, 3);
  assert.ok(Array.isArray(d.skills) && d.skills.length >= 1);
  assert.ok(!JSON.stringify(d).includes("teszt-ertek"));
  [r, d] = await j("/api/skills", null, cookie);
  assert.ok(d.skills.some((s) => s.name === "szamologep"));
  [r, d] = await j("/api/dreaming", null, cookie);
  assert.equal(d.enabled, true);
  assert.ok(Array.isArray(d.plannedActions));
  [r, d] = await j("/api/settings",
    { dreamingHour: 4, skillToggle: { name: "szamologep", on: false } }, cookie);
  assert.equal(d.dreamingHour, 4);
  assert.equal(d.skills.find((s) => s.name === "szamologep").enabled, false);
  [r, d] = await j("/api/settings",
    { dreamingHour: 3, skillToggle: { name: "szamologep", on: true } }, cookie);
  assert.equal(d.skills.find((s) => s.name === "szamologep").enabled, true);
  server.close();
});
