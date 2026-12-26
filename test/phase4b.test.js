// 0.9.3-B tesztek: mock fetch, valódi API kulcs nincs, költés $0.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns093b-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend-build"); // legacy PAGE teszt, build-sorrendtől függetlenül
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const p4 = await import("../dist/server/providers/phase4b.js");
const srv = await import("../dist/server/index.js");

let cfg, audits, sleeps, lockdownCalls, mcpStops;
function setup(over = {}) {
  cfg = { rootAccess: false, lockdown: false, bedrockRegion: "us-east-1",
    bedrockModel: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
    geminiModel: "gemini-2.5-flash", bedrockKey: "", geminiKey: "",
    providerKeys: {}, providerKeyIndex: {}, providerOrder: undefined,
    ollamaUrl: "http://127.0.0.1:11434", ollamaModel: "llama3.1:8b",
    modelPriority: {}, discoveredModels: {},
    modelRefresh: { lastAt: null, intervalDays: 7 },
    emergencyStop: undefined, ...over.cfg };
  audits = []; sleeps = []; lockdownCalls = []; mcpStops = 0;
  p4.initPhase4b({ cfg, audit: (e, d) => audits.push([e, d]),
    saveCfg: () => {}, fetchImpl: over.fetchImpl,
    sleep: async (ms) => { sleeps.push(ms); },
    now: over.now, spawnImpl: over.spawnImpl, ptyImpl: over.ptyImpl,
    setLockdown: (on, src) => { cfg.lockdown = on; lockdownCalls.push([on, src]); },
    stopMcp: () => { mcpStops++; } });
  return cfg;
}
const jsonRes = (data, { ok = true, status = 200, headers = {} } = {}) =>
  ({ ok, status, headers: new Headers(headers), json: async () => data });

test("kulcs-pool round-robin rotáció, kulcsérték sehol nem jelenik meg", async () => {
  const seenAuth = [];
  setup({ fetchImpl: async (url, opts) => {
    seenAuth.push(opts.headers.authorization);
    return jsonRes({ choices: [{ message: { content: "ok válasz" } }] });
  } });
  assert.equal(p4.addProviderKey("openai", "TESTKEY-AAA").poolSize, 1);
  assert.equal(p4.addProviderKey("openai", "TESTKEY-BBB").poolSize, 2);
  assert.equal(p4.addProviderKey("openai", "TESTKEY-CCC").poolSize, 3);
  assert.equal(p4.addProviderKey("openai", "TESTKEY-AAA").ok, false); // duplikált
  const results = [];
  for (let i = 0; i < 4; i++)
    results.push(await p4.callWithFailover({ prompt: "szia",
      providers: ["openai"], models: { openai: "gpt-4o-mini" } }));
  assert.deepEqual(seenAuth, ["Bearer TESTKEY-AAA", "Bearer TESTKEY-BBB",
    "Bearer TESTKEY-CCC", "Bearer TESTKEY-AAA"]); // körbeforog
  assert.deepEqual(results.map((r) => r.keyIndex), [0, 1, 2, 0]);
  const everything = JSON.stringify(results) + JSON.stringify(p4.phase4bStatus()) +
    JSON.stringify(p4.phase4bSettingsView()) + JSON.stringify(audits);
  assert.ok(!everything.includes("TESTKEY"), "kulcsérték kiszivárgott!");
  assert.equal(p4.poolStatus().openai.poolSize, 3);
});

test("legacy bedrock/gemini kulcs a pool első tagja", () => {
  setup({ cfg: { bedrockKey: "LEGACY-BEDROCK", geminiKey: "LEGACY-GEMINI" } });
  p4.addProviderKey("gemini", "TESTKEY-G2");
  assert.deepEqual(p4.getKeys("bedrock"), ["LEGACY-BEDROCK"]);
  assert.equal(p4.getKeys("gemini").length, 2);
  assert.equal(p4.nextKey("gemini").index, 0);
  assert.equal(p4.nextKey("gemini").index, 1);
});

test("failover részletes hiba csatornánként + exponenciális backoff", async () => {
  setup({ fetchImpl: async (url) => {
    if (url.includes("generativelanguage"))
      return jsonRes({ error: { message: "túl sok kérés" } }, { ok: false, status: 429 });
    if (url.includes("openrouter"))
      return jsonRes({ error: { message: "érvénytelen kulcs" } }, { ok: false, status: 401 });
    throw Object.assign(new Error("időtúllépés"), { name: "TimeoutError" });
  } });
  p4.addProviderKey("gemini", "TESTKEY-G1");
  p4.addProviderKey("openrouter", "TESTKEY-OR1");
  await assert.rejects(
    p4.callWithFailover({ prompt: "x", baseBackoffMs: 100,
      providers: ["gemini", "openrouter", "ollama"],
      models: { gemini: "gemini-2.5-flash", openrouter: "x/y:free", ollama: "llama3.1:8b" } }),
    (e) => {
      assert.match(e.message, /\[gemini\/gemini-2\.5-flash kulcs#0\]: HTTP 429: túl sok kérés/);
      assert.match(e.message, /\[openrouter\/x\/y:free kulcs#0\]: HTTP 401: érvénytelen kulcs/);
      assert.match(e.message, /\[ollama\/llama3\.1:8b kulcs#-\]: időtúllépés/);
      assert.ok(!e.message.includes("TESTKEY"));
      assert.equal(e.attempts.length, 3);
      return true;
    });
  assert.deepEqual(sleeps, [100, 200, 400]); // exponenciális
});

test("failover siker a második csatornán, előzmény részletezve", async () => {
  setup({ fetchImpl: async (url) => url.includes("generativelanguage")
    ? jsonRes({ error: { message: "quota" } }, { ok: false, status: 429 })
    : jsonRes({ choices: [{ message: { content: "openrouter válasz" } }] },
        { headers: { "x-ratelimit-remaining-requests": "17",
                     "x-ratelimit-limit-requests": "20" } }) });
  p4.addProviderKey("gemini", "TESTKEY-G1");
  p4.addProviderKey("openrouter", "TESTKEY-OR1");
  const r = await p4.callWithFailover({ prompt: "x",
    providers: ["gemini", "openrouter"],
    models: { gemini: "gemini-2.5-flash", openrouter: "x/y:free" } });
  assert.equal(r.provider, "openrouter");
  assert.match(r.detail, /\[gemini\/gemini-2\.5-flash kulcs#0\]: HTTP 429/);
  assert.match(r.detail, /\[openrouter\/x\/y:free kulcs#0\]: ok/);
  // valós kvóta fejlécből
  assert.equal(r.quota.source, "header");
  assert.equal(r.quota.remaining, 17);
  assert.equal(r.quota.estimated, false);
});

test("kvóta fejléc nélkül explicit becsült jelölés", () => {
  setup();
  const q = p4.quotaStatus("anthropic");
  assert.equal(q.estimated, true);
  assert.match(q.label, /becsült érték/);
  assert.equal(q.remaining, null);
});

test("árkategória: mintázat-tábla + OpenRouter 0-költség szűrés", async () => {
  setup({ fetchImpl: async () => jsonRes({ data: [
    { id: "meta-llama/llama-3.1-8b:free", pricing: { prompt: "0", completion: "0" } },
    { id: "openai/gpt-4o-mini", pricing: { prompt: "0.00000015", completion: "0.0000006" } },
    { id: "anthropic/claude-opus-4", pricing: { prompt: "0.000015", completion: "0.000075" } },
  ] }) });
  p4.addProviderKey("openrouter", "TESTKEY-OR1");
  const all = await p4.discoverModels("openrouter");
  assert.equal(all.ok, true);
  const byId = Object.fromEntries(all.models.map((m) => [m.id, m]));
  assert.equal(byId["meta-llama/llama-3.1-8b:free"].tier, "free");
  assert.equal(byId["meta-llama/llama-3.1-8b:free"].estimated, false); // valós pricing
  assert.equal(byId["openai/gpt-4o-mini"].tier, "cheap");
  assert.equal(byId["anthropic/claude-opus-4"].tier, "strong");
  const free = await p4.discoverModels("openrouter", { freeOnly: true });
  assert.deepEqual(free.models.map((m) => m.id), ["meta-llama/llama-3.1-8b:free"]);
  // lokális mintázat (becsült jelöléssel)
  assert.equal(p4.categorizeModel("gemini", "gemini-2.5-flash-lite").tier, "cheap");
  assert.equal(p4.categorizeModel("anthropic", "claude-opus-4").tier, "strong");
  assert.equal(p4.categorizeModel("anthropic", "claude-opus-4").estimated, true);
  assert.equal(p4.categorizeModel("ollama", "llama3.1:8b").tier, "free");
  assert.equal(p4.categorizeModel("openai", "valami-ismeretlen").tier, "unknown");
});

test("dinamikus felfedezés szolgáltatónként (mock), bedrock őszinte", async () => {
  const urls = [];
  setup({ fetchImpl: async (url) => { urls.push(url);
    if (url.includes("generativelanguage"))
      return jsonRes({ models: [{ name: "models/gemini-2.5-flash", displayName: "Flash" }] });
    if (url.includes("api.anthropic.com"))
      return jsonRes({ data: [{ id: "claude-sonnet-4", display_name: "Sonnet" }] });
    if (url.endsWith("/api/tags"))
      return jsonRes({ models: [{ name: "llama3.1:8b" }] });
    return jsonRes({ data: [{ id: "gpt-4o-mini" }] });
  } });
  p4.addProviderKey("gemini", "TESTKEY-G1");
  p4.addProviderKey("anthropic", "TESTKEY-A1");
  p4.addProviderKey("openai", "TESTKEY-O1");
  assert.equal((await p4.discoverModels("gemini")).models[0].id, "gemini-2.5-flash");
  assert.equal((await p4.discoverModels("anthropic")).models[0].tier, "standard");
  assert.equal((await p4.discoverModels("openai")).models[0].id, "gpt-4o-mini");
  assert.equal((await p4.discoverModels("ollama")).models[0].tier, "free");
  const br = await p4.discoverModels("bedrock");
  assert.equal(br.source, "configured");
  assert.match(br.note, /nem listázható/);
  assert.ok(urls.every((u) => !u.includes("TESTKEY")), "kulcs URL-be került!");
});

test("heti frissítés esedékesség + manuális prioritás felülírás", async () => {
  let t = Date.parse("2026-12-26T10:00:00Z");
  setup({ now: () => t, fetchImpl: async () =>
    jsonRes({ data: [{ id: "gpt-4o-mini" }, { id: "gpt-5" }] }) });
  p4.addProviderKey("openai", "TESTKEY-O1");
  assert.equal(p4.refreshDue(), true); // még sosem futott
  await p4.refreshModels("test");
  assert.equal(p4.refreshDue(), false);
  t += 6 * 864e5; assert.equal(p4.refreshDue(), false);
  t += 2 * 864e5; assert.equal(p4.refreshDue(), true); // 8 nap > 1 hét
  // automatikus: olcsó elöl; manuális felülírja
  assert.equal(p4.effectiveModels("openai")[0].id, "gpt-4o-mini");
  p4.setManualPriority("openai", ["gpt-5", "gpt-4o-mini"]);
  assert.equal(p4.effectiveModels("openai")[0].id, "gpt-5");
  assert.equal(p4.defaultModel("openai"), "gpt-5");
  p4.setManualPriority("openai", []);
  assert.equal(p4.effectiveModels("openai")[0].id, "gpt-4o-mini");
});

test("feladat-allokáció: egyszerű→olcsó/ingyenes, összetett→erős", () => {
  setup({ cfg: { discoveredModels: {
    openai: [{ id: "gpt-5", tier: "strong" }, { id: "gpt-4o-mini", tier: "cheap" }],
    ollama: [{ id: "llama3.1:8b", tier: "free" }] } } });
  p4.addProviderKey("openai", "TESTKEY-O1");
  const simple = p4.allocateTask({ complexity: "simple" });
  assert.equal(simple.tier, "free"); assert.equal(simple.provider, "ollama");
  const complex = p4.allocateTask({ complexity: "complex" });
  assert.equal(complex.model, "gpt-5"); assert.equal(complex.tier, "strong");
  assert.equal(p4.classifyTask("szia, mizu?"), "simple");
  assert.equal(p4.classifyTask("debugold ezt a kódot és tervezd újra az architektúrát"), "complex");
});

test("host kapu KI blokkolja a terminált magyarázattal, spawn nélkül", async () => {
  let spawned = 0;
  setup({ cfg: { rootAccess: false },
    spawnImpl: () => { spawned++; throw new Error("nem szabadna"); } });
  const r = await p4.createTerminalSession({ owner: "user" });
  assert.equal(r.ok, false);
  assert.equal(r.blocked, true);
  assert.match(r.error, /Host hozzáférés KI/);
  assert.equal(spawned, 0);
  assert.ok(audits.some(([e]) => e === "terminal.blocked"));
});

test("terminál session (node-pty vagy őszintén jelölt fallback) + audit", async () => {
  setup({ cfg: { rootAccess: true } });
  const pty = await p4.probePty();
  const mode = p4.terminalMode();
  // A jelölésnek a valós probe-ot kell követnie, nem ígéretet (spec 3.3).
  if (pty) { assert.equal(mode.mode, "node-pty"); assert.equal(mode.realPty, true); }
  else { assert.equal(mode.mode, "script-fallback");
    assert.match(mode.label, /node-pty NEM elérhető/); }
  const r = await p4.createTerminalSession({ owner: "user", shell: "/bin/bash" });
  assert.equal(r.ok, true);
  assert.equal(r.mode, mode.mode);
  let out = "";
  r.onData((d) => { out += d; });
  p4.writeTerminal(r.id, "echo NS093B-TERMINAL-OK\n");
  const deadline = Date.now() + 8000;
  while (!out.includes("NS093B-TERMINAL-OK") && Date.now() < deadline)
    await new Promise((res) => setTimeout(res, 100));
  assert.ok(out.includes("NS093B-TERMINAL-OK"), "terminál kimenet: " + out.slice(0, 200));
  // audit: terminal típus, parancssorral és tulajdonossal
  assert.ok(audits.some(([e, d]) => e === "terminal" &&
    d.includes("user") && d.includes("$ echo NS093B-TERMINAL-OK")),
    JSON.stringify(audits));
  // több session párhuzamosan
  const r2 = await p4.createTerminalSession({ owner: "agent-1", shell: "/bin/bash" });
  assert.equal(p4.listTerminalSessions().length, 2);
  assert.equal(p4.killTerminal(r2.id).ok, true);
  assert.equal(p4.killTerminal(r.id).ok, true);
  assert.equal(p4.listTerminalSessions().length, 0);
});

test("WebSocket keret-kódolás és accept kulcs (RFC6455 példa)", () => {
  assert.equal(p4.wsAcceptKey("dGhlIHNhbXBsZSBub25jZQ=="),
    "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
  const frame = p4.wsEncodeFrame("hello");
  assert.equal(frame[0], 0x81); assert.equal(frame[1], 5);
  // maszkolt kliens-keret dekódolása
  const payload = Buffer.from("szia");
  const mask = Buffer.from([1, 2, 3, 4]);
  const masked = Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask,
    Buffer.from(payload.map((b, i) => b ^ mask[i % 4]))]);
  const { frames, rest } = p4.wsDecodeFrames(masked);
  assert.equal(frames[0].text, "szia"); assert.equal(rest.length, 0);
});

test("destruktív lista (8.3) kapu: blokkol jóváhagyás nélkül, egyszer használható", async () => {
  setup();
  assert.equal(p4.classifyDestructive("apt update"), null);
  assert.equal(p4.classifyDestructive("ls -la"), null);
  assert.equal(p4.classifyDestructive("sudo apt-get dist-upgrade").id, "os-upgrade");
  assert.equal(p4.classifyDestructive("apt remove nginx").id, "package-remove");
  assert.equal(p4.classifyDestructive("mkfs.ext4 /dev/sda1").id, "partitioning");
  assert.equal(p4.classifyDestructive("iptables -A INPUT -j DROP").id, "firewall");
  assert.equal(p4.classifyDestructive("teljes rendszer visszaállítás mentésből").id, "full-restore");
  let ran = 0;
  const blocked = await p4.guardDestructive("apt purge nginx",
    { execute: async () => { ran++; } });
  assert.equal(blocked.ok, false); assert.equal(blocked.blocked, true);
  assert.equal(ran, 0); // nem futott le
  assert.match(blocked.message, /jóváhagyást igényel/);
  const id = blocked.approvalId;
  assert.equal(p4.decideApproval(id, true, "user").ok, true);
  const okRun = await p4.guardDestructive("apt purge nginx",
    { approvalId: id, execute: async () => { ran++; return "kész"; } });
  assert.equal(okRun.ok, true); assert.equal(ran, 1);
  // másodszor ugyanaz az id már nem jó
  const again = await p4.guardDestructive("apt purge nginx",
    { approvalId: id, execute: async () => { ran++; } });
  assert.equal(again.ok, false); assert.equal(ran, 1);
  // nem destruktív: kapu nélkül fut
  const free = await p4.guardDestructive("echo szia",
    { execute: async () => "szia" });
  assert.equal(free.gated, false); assert.equal(free.result, "szia");
  assert.ok(audits.some(([e]) => e === "destructive.approved"));
});

test("vészleállító: ágens/MCP jelölés, lockdown, terminál leáll", async () => {
  setup({ cfg: { rootAccess: true } });
  const term = await p4.createTerminalSession({ owner: "user", shell: "/bin/bash" });
  assert.equal(term.ok, true);
  const r = p4.emergencyStop("test");
  assert.equal(r.active, true);
  assert.equal(r.agentsStopped, true);
  assert.equal(r.mcpStopped, true);
  assert.equal(r.terminalsStopped, 1);
  assert.equal(mcpStops, 1);
  assert.deepEqual(lockdownCalls.at(-1), [true, "emergency:test"]);
  assert.equal(p4.listTerminalSessions().length, 0);
  // lockdown alatt terminál és modellhívás is blokkolt
  assert.equal((await p4.createTerminalSession({})).ok, false);
  await assert.rejects(p4.callWithFailover({ prompt: "x" }), /LOCKDOWN/);
  const back = p4.emergencyResume("test");
  assert.equal(back.active, false);
  assert.deepEqual(lockdownCalls.at(-1), [false, "emergency-resume:test"]);
});

test("deterministic parancsok + server bekötés (státusz sor, help)", async () => {
  setup();
  p4.addProviderKey("openai", "TESTKEY-O1");
  const modell = await p4.phase4bDeterministic("/modell");
  assert.match(modell, /openai: 1 kulcs a poolban/);
  assert.match(modell, /becsült érték/);
  assert.ok(!modell.includes("TESTKEY"));
  assert.match(await p4.phase4bDeterministic("/terminal"), /host kapu KI/);
  assert.equal(await p4.phase4bDeterministic("sima üzenet"), null);
  // server.js minimális bekötés bizonyítéka
  assert.match(srv.statusText(), /Modellek \(0\.9\.16\)/);
  assert.match(srv.statusText(), /Terminál: host kapu/);
  assert.equal(typeof srv.phase4bStatus, "function");
  assert.ok(!JSON.stringify(srv.phase4bStatus()).includes("TESTKEY"));
});
