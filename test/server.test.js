import { test, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Izolált config+data, hogy teszt sose nyúljon valódi kulcshoz/adathoz.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-test-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(tmp, "no-frontend-build"); // legacy PAGE teszt, build-sorrendtől függetlenül
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
// Plain kulcs a configban: migrálnia kell vaultba, érték kiírása nélkül.
fs.writeFileSync(process.env.NOVASWARM_CONFIG,
  JSON.stringify({ bedrockKey: "teszt-titok-123" }), { mode: 0o600 });
const { chat, cfg, VERSION, mcpTools, executeTool, mcpStopAll, handleMessage,
  statusText, memorySave, memorySearch, memoryCount, memoryForget, auditVerify,
  spendToday, addSpend, capReached, setLockdown, isPrivateIp, vaultEncrypt,
  vaultDecrypt, hashPassword, verifyPassword, server } = await import("../dist/server/index.js");
after(() => { mcpStopAll(); server.close?.(); });

test("verzió 0.9.26, root alap KI, lockdown alap KI", () => {
  assert.equal(VERSION, "0.9.26");
  assert.equal(cfg.rootAccess, false);
  assert.equal(cfg.lockdown, false);
});
test("plain kulcs vaultba migrál, configban nem marad plain", () => {
  const raw = fs.readFileSync(process.env.NOVASWARM_CONFIG, "utf8");
  assert.ok(!raw.includes("teszt-titok-123"), "plain kulcs maradt a configban");
  assert.ok(raw.includes('"vault"'));
  assert.equal(cfg.bedrockKey, "teszt-titok-123");
  assert.equal(fs.statSync(process.env.NOVASWARM_CONFIG).mode & 0o777, 0o600);
});
test("vault körbe-körbe, rossz adat hibát ad", () => {
  const enc = vaultEncrypt("titok");
  assert.ok(!enc.includes("titok"));
  assert.equal(vaultDecrypt(enc), "titok");
  assert.throws(() => vaultDecrypt(enc.slice(0, -4) + "AAAA"));
});
test("kulcs nélkül őszinte hiba", async () => {
  const b = cfg.bedrockKey, g = cfg.geminiKey;
  cfg.bedrockKey = ""; cfg.geminiKey = "";
  await assert.rejects(chat([{ role: "user", text: "szia" }], "bedrock"), /Bedrock/);
  await assert.rejects(chat([{ role: "user", text: "szia" }], "gemini"), /Gemini/);
  cfg.bedrockKey = b; cfg.geminiKey = g;
});
test("memória mentés, keresés, törlés", () => {
  const id = memorySave("A kedvenc színem a kék", "test");
  assert.ok(memoryCount() >= 1);
  assert.ok(memorySearch("kék").some((m) => m.id === id));
  assert.equal(memorySearch("zzzqqq").length, 0);
  assert.ok(memoryForget(id));
  assert.ok(!memorySearch("kék").some((m) => m.id === id));
});
test("deterministic parancsok modell nélkül", async () => {
  assert.match(await handleMessage("státusz", "web"), /NovaSwarm 0\.9\.26 státusz/);
  assert.match(await handleMessage("jegyezd meg: teszt emlék alma", "telegram"),
    /Elmentettem a tartós memóriába \(#\d+\)/);
  assert.match(await handleMessage("memória keresés: alma", "web"), /teszt emlék alma/);
  assert.match(await handleMessage("mire emlékszel?", "web"), /teszt emlék alma/);
  assert.match(await handleMessage("/help", "web"), /Parancsok/);
});
test("státusz tartalmaz root/memória/spend/cap adatot, kulcsot nem", () => {
  const s = statusText();
  assert.match(s, /Root: KI/); assert.match(s, /Memória: \d+ bejegyzés/);
  assert.match(s, /\$50 cap/); assert.ok(!s.includes("teszt-titok"));
});
test("audit lánc ép", () => {
  const a = auditVerify();
  assert.ok(a.ok); assert.ok(a.count >= 2);
});
test("spend mérés és cap", () => {
  const before = spendToday().usd;
  addSpend("bedrock", 1_000_000, 1_000_000); // $1+$5
  assert.ok(Math.abs(spendToday().usd - before - 6) < 1e-9);
  assert.equal(capReached(), false);
  const cap = cfg.spendCapUsd; cfg.spendCapUsd = 1;
  assert.equal(capReached(), true);
  cfg.spendCapUsd = cap;
});
test("cap elérve chat őszintén elutasít modellhívás nélkül", async () => {
  const cap = cfg.spendCapUsd; cfg.spendCapUsd = 0.0001;
  try {
    assert.match(await handleMessage("szia, mi újság?", "web"), /költési capet/);
    assert.match(await handleMessage("státusz", "web"), /státusz/);
  } finally { cfg.spendCapUsd = cap; }
});
test("lockdown blokkol, /unlock felold", async () => {
  assert.match(await handleMessage("/lockdown", "telegram"), /LOCKDOWN BE/);
  assert.equal(cfg.lockdown, true);
  assert.match(await handleMessage("szia", "web"), /LOCKDOWN BE/);
  assert.match(await handleMessage("/status", "web"), /LOCKDOWN: BE/);
  assert.match(await handleMessage("/unlock", "web"), /LOCKDOWN KI/);
  assert.equal(cfg.lockdown, false);
});
test("jelszó hash és ellenőrzés", () => {
  const h = hashPassword("helyes-jelszo");
  assert.ok(!h.includes("helyes"));
  assert.ok(verifyPassword("helyes-jelszo", h));
  assert.ok(!verifyPassword("rossz", h));
});
test("helyi IP felismerés", () => {
  for (const ip of ["127.0.0.1", "192.168.1.10", "10.0.0.5", "172.16.0.1",
    "::1", "::ffff:192.168.1.10"]) assert.ok(isPrivateIp(ip), ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", ""]) assert.ok(!isPrivateIp(ip), ip);
});
test("auth fail-closed: setup előtt api zárva, setup+login után nyitva", async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const j = async (p, body, cookie) => {
    const r = await fetch(base + p, { method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return [r, await r.json().catch(() => ({}))];
  };
  let [r, d] = await j("/healthz");
  assert.equal(r.status, 200); assert.equal(d.version, "0.9.26");
  [r, d] = await j("/api/settings");
  assert.equal(r.status, 401); assert.equal(d.setupRequired, true);
  [r] = await j("/api/chat", { text: "státusz" });
  assert.equal(r.status, 401);
  [r] = await j("/api/setup", { password: "rovid" });
  assert.equal(r.status, 400);
  [r, d] = await j("/api/setup", { password: "teszt-jelszo-123" });
  assert.equal(r.status, 200);
  const cookie = r.headers.get("set-cookie").split(";")[0];
  [r, d] = await j("/api/settings", null, cookie);
  assert.equal(r.status, 200);
  assert.equal(d.hasBedrockKey, true);
  assert.ok(!JSON.stringify(d).includes("teszt-titok"), "kulcs kiszivárgott");
  [r, d] = await j("/api/chat", { text: "jegyezd meg: web teszt körte" }, cookie);
  assert.match(d.reply, /Elmentettem/);
  [r, d] = await j("/api/chat", { text: "memória keresés: körte" }, cookie);
  assert.match(d.reply, /web teszt körte/);
  [r] = await j("/api/login", { password: "rossz-jelszo" });
  assert.equal(r.status, 401);
  [r] = await j("/api/login", { password: "teszt-jelszo-123" });
  assert.equal(r.status, 200);
  [r] = await j("/api/setup", { password: "masik-jelszo-123" });
  assert.equal(r.status, 403);
  server.close();
});
test("MCP eszköz listázás és hívás fixture szerverrel", async () => {
  const fixture = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mcp-")), "fixture.js");
  fs.writeFileSync(fixture, `
    import readline from "node:readline";
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    readline.createInterface({ input: process.stdin }).on("line", (line) => {
      const m = JSON.parse(line);
      if (m.method === "initialize") send({ jsonrpc: "2.0", id: m.id, result: {
        protocolVersion: "2024-11-05", capabilities: { tools: {} },
        serverInfo: { name: "fixture", version: "1" } } });
      else if (m.method === "tools/list") send({ jsonrpc: "2.0", id: m.id, result: { tools: [{
        name: "osszead", description: "Két szám összeadása",
        inputSchema: { type: "object", properties: { a: { type: "number" },
          b: { type: "number" } }, required: ["a", "b"] } }] } });
      else if (m.method === "tools/call") send({ jsonrpc: "2.0", id: m.id, result: {
        content: [{ type: "text", text: String(m.params.arguments.a + m.params.arguments.b) }] } });
    });`);
  cfg.mcpServers = [{ name: "teszt", command: `node ${fixture}`, approved: true }]; // kézi MCP explicit jóváhagyással
  try {
    const tools = await mcpTools();
    assert.deepEqual(tools.map((t) => t.name), ["teszt__osszead"]);
    assert.match(await executeTool(tools, "teszt__osszead", { a: 19, b: 23 }), /42$/);
    assert.match(await executeTool(tools, "nincs__ilyen", {}), /Ismeretlen eszköz/);
  } finally { mcpStopAll(); cfg.mcpServers = []; }
});
