// 0.9.6 hibajavító kör regressziós tesztek. Mock fetch, költés $0.
import { test, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v096-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(tmp, "no-frontend");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.mkdirSync(process.env.NOVASWARM_DATA_DIR, { recursive: true });
// Törött történelmi audit lánc előkészítése: 2. sor prev-je hamis.
const auditFile = path.join(process.env.NOVASWARM_DATA_DIR, "audit.jsonl");
const mkRec = (event, prev) => {
  const rec = { ts: new Date().toISOString(), event, detail: "", prev };
  rec.hash = crypto.createHash("sha256")
    .update(prev + JSON.stringify([rec.ts, rec.event, rec.detail])).digest("hex");
  return rec;
};
const r1 = mkRec("start", "0".repeat(64));
const r2 = mkRec("teszt", "f".repeat(64)); // törés a 2. sorban
fs.writeFileSync(auditFile, [r1, r2].map((r) => JSON.stringify(r)).join("\n") + "\n",
  { mode: 0o600 });
fs.writeFileSync(process.env.NOVASWARM_CONFIG,
  JSON.stringify({ dailyCostLimitUsd: 100 }), { mode: 0o600 });

const srv = await import("../dist/server/index.js");
const p2 = await import("../dist/server/skills/phase2.js");
const p3 = await import("../dist/server/system/phase3.js");
const p4a = await import("../dist/server/agents/phase4a.js");
const p4b = await import("../dist/server/providers/phase4b.js");
const p4c = await import("../dist/server/memory/phase4c.js");
const p5b = await import("../dist/server/system/phase5b.js");
const { cfg, handleMessage, chat, audit, auditVerify, memorySave, runRoot,
  costStatus, cronRunner, mcpStopAll, server } = srv;
after(() => { mcpStopAll(); server.close?.(); });

test("1 audit: törött történelmi lánc szegmens-jelöléssel lezárva, nem hamisítva", () => {
  const v = auditVerify();
  assert.equal(v.ok, true);
  assert.deepEqual(v.historicalBrokenAt, [2]);
  assert.deepEqual(v.brokenAt, []);
  assert.ok(v.segments >= 2);
  const lines = fs.readFileSync(auditFile, "utf8").trim().split("\n");
  assert.equal(JSON.parse(lines[1]).prev, "f".repeat(64)); // történelem változatlan
  assert.ok(lines.some((l) => JSON.parse(l).event === "audit.chain.segment"));
  audit("teszt.096", "append zár után");
  assert.equal(auditVerify().ok, true);
  assert.equal(fs.existsSync(auditFile + ".lock"), false);
});

test("2 Obsidian írás memorySave-hez + dreaming Light/Deep/REM + LOCKDOWN nem hiba", async () => {
  const id = memorySave("Obsidian teszt memória 096", "test");
  const vault = path.join(process.env.NOVASWARM_DATA_DIR, "memory-vault");
  assert.ok(fs.existsSync(path.join(vault, `memoria-${id}.md`)));
  const before = p2.dreamingMetrics().errors;
  await handleMessage("/lockdown", "test");
  await handleMessage("/unlock", "test");
  assert.equal(p2.dreamingMetrics().errors, before);
  const r = await p2.runDreaming("test", false);
  assert.equal(r.ok, true);
  assert.ok(r.actions.some((a) => a.includes("Light/Deep/REM")), r.actions.join(";"));
  assert.ok(fs.readdirSync(vault).some((f) => f.startsWith("alomnaplo-")));
});

test("2 napi költséglimit chat-úton is megállít", async () => {
  srv.addSpend("bedrock", 1000, 1000); // ~$0.006
  cfg.dailyCostLimitUsd = 0.001;
  cfg.ollamaUrl = ""; cfg.ollamaModel = "";
  assert.equal(costStatus().state, "stop");
  await assert.rejects(() => chat([{ role: "user", text: "szia" }]),
    /költséglimit|limit elérve/);
  cfg.dailyCostLimitUsd = 100;
});

test("3 destruktív kapu: rm -rf / és shutdown blokkolva runRoot úton", async () => {
  assert.equal(p4b.classifyDestructive("rm -rf /").id, "root-delete");
  assert.equal(p4b.classifyDestructive("sudo shutdown -h now").id, "shutdown");
  assert.equal(p4b.classifyDestructive("reboot").id, "shutdown");
  const out = await runRoot("rm -rf /");
  assert.match(out, /BLOKKOLVA/);
  assert.match(out, /NEM futott/);
});

test("3 selfModify git identity + sandbox őszinte jelölés", async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "ns-selfmod-"));
  execFileSync("git", ["init", "-q"], { cwd: repo });
  fs.writeFileSync(path.join(repo, "a.txt"), "egy\n");
  const r = p4c.selfModify({ repoDir: repo, files: { "a.txt": "kettő\n" },
    message: "teszt" });
  assert.equal(r.ok, true, r.error);
  const author = execFileSync("git", ["log", "-1", "--format=%an <%ae>"],
    { cwd: repo, encoding: "utf8" }).trim();
  assert.equal(author, "NovaSwarm <novaswarm@localhost>");
  const sb = await p4c.sandboxDryRun({ sourceDir: repo, command: "ls" });
  assert.equal(sb.ok, true);
  assert.match(sb.isolation, /nem konténer/);
});

test("4 router ECONNREFUSED retry/backoff + LAN zero-MAC + saveCfg csak változáskor", async () => {
  let calls = 0; const sleeps = [];
  const ok = await p3.fetchWithRetry("http://192.168.1.1/", {}, {
    retries: 3, baseMs: 100, sleep: async (ms) => sleeps.push(ms),
    fetchImpl: async () => {
      calls++;
      if (calls < 3) { const e = new Error("refused"); e.cause = { code: "ECONNREFUSED" }; throw e; }
      return { ok: true };
    } });
  assert.equal(ok.ok, true); assert.equal(calls, 3);
  assert.deepEqual(sleeps, [100, 200]);
  assert.equal(p3.normalizeMac("00:00:00:00:00:00"), null);
  assert.equal(p3.parseArp("192.168.1.5 0x1 0x2 00:00:00:00:00:00 * eth0\n" +
    "192.168.1.6 0x1 0x2 aa:bb:cc:dd:ee:ff * eth0").length, 1);
  let saves = 0;
  p3.initPhase3({ cfg, audit: () => {}, saveCfg: () => saves++,
    DATA: tmp, telegramSend: async () => {} });
  const dev = [{ ip: "192.168.1.6", mac: "aa:bb:cc:dd:ee:ff" }];
  cfg.lanTrusted = ["aa:bb:cc:dd:ee:ff"]; cfg.lanDevices = [];
  await p3.lanCheck(dev);
  const afterFirst = saves;
  await p3.lanCheck(dev); // nincs változás
  assert.equal(saves, afterFirst);
  p3.initPhase3({ cfg, audit, saveCfg: srv.saveCfg, DATA: tmp,
    telegramSend: async () => {} });
});

test("5 backup végrehajtó+lastBackupAt, OTA GitHub forrás+ETag perzisztálás", async () => {
  const r = p4c.runBackupNow();
  assert.equal(r.ok, true, r.error);
  assert.ok(cfg.lastBackupAt);
  assert.ok(p4c.listBackups().length >= 1);
  assert.ok(p4c.backupStatus().backups[0].files.includes("config.json"));
  assert.match(cfg.otaUrl, /api\.github\.com\/repos\/ngabika\/NovaSwarmNextGenHydrogen/);
  const ota = await p4c.otaCheckConfigured({ fetchImpl: async (url, opts) => ({
    ok: true, status: 200,
    headers: new Headers({ etag: '"abc"' }),
    json: async () => ({ tag_name: "v0.9.99" }) }) });
  assert.equal(ota.ok, true); assert.equal(ota.updateAvailable, true);
  assert.equal(cfg.otaCache.etag, '"abc"');
  const ota2 = await p4c.otaCheckConfigured({ fetchImpl: async (url, opts) => {
    assert.equal(opts.headers["if-none-match"], '"abc"');
    return { ok: false, status: 304, headers: new Headers(),
      json: async () => ({}) };
  } });
  assert.equal(ota2.fromCache, true); assert.equal(ota2.latestVersion, "0.9.99");
  assert.equal(p4c.selfDocumentation().version, "0.9.31");
});

test("6 cron valós runner + CRUD modell + runDue", async () => {
  const job = p5b.scheduleCronJob({ id: "cron-teszt", name: "státusz",
    action: "/status", enabled: true,
    schedule: { type: "interval", intervalMinutes: 60 } },
    new Date(Date.now() - 7200e3));
  cfg.cronJobs = [job];
  const r = await p5b.runDueCronJobs({ now: new Date(), runner: cronRunner });
  assert.equal(r.ran, 1);
  assert.equal(r.results[0].status, "ok");
  assert.ok(job.lastRunAt);
  await assert.rejects(() => cronRunner({ action: "rm -rf /" }),
    /nem engedélyezett/);
});

test("7 letiltott skill nem kapcsol vissza magától", async () => {
  const spec = { name: "teszt096", description: "t", trigger: "teszt096trigger",
    code: "export default function(){ return 'ok096' }",
    testInput: {}, testExpected: "ok096" };
  const r1 = await p2.createSkill(spec, "test");
  assert.equal(r1.enabled, true);
  p2.setSkillEnabled("teszt096", false);
  const r2 = await p2.createSkill(spec, "auto");
  assert.equal(r2.enabled, false);
  assert.equal(r2.disabledPreserved, true);
  const hook = await p2.phase2ChatHook("teszt096trigger most", "test");
  assert.equal(hook, null);
  assert.equal(p2.listSkills().find((s) => s.name === "teszt096").enabled, 0);
});

test("8 MCP kézi hash nélkül fail-closed, generált version 0.9.23", async () => {
  assert.equal(p2.verifyMcpEntry({ name: "x", command: "node x.js" }).ok, false);
  assert.equal(p2.verifyMcpEntry({ name: "x", command: "node x.js",
    approved: true }).ok, true);
  const r = await p2.createAutoMcp({ name: "szamologep-mcp",
    description: "t", tools: [{ name: "szamol", description: "t",
      code: "export default function(i){ return String(Number(i.a)+Number(i.b)) }",
      testInput: { a: 1, b: 2 }, testExpected: "3",
      inputSchema: { type: "object", properties: {} } }] }, "test");
  assert.equal(r.ok, true, r.error);
  const entry = cfg.mcpServers.find((x) => x.name === "szamologep-mcp");
  const src = fs.readFileSync(entry.command.split(" ").pop(), "utf8");
  assert.match(src, /0\.9\.31/);
  assert.equal(p2.verifyMcpEntry(entry).ok, true);
});

test("9 koordinátor gyökér, név szerinti megszólítás, kanban egy forrás", async () => {
  const boss = p4a.createAgent({ name: "Fonok096", role: "koordinátor",
    systemPrompt: "Te vagy a főnök." }).agent;
  const worker = p4a.createAgent({ name: "Dolgozo096", supervisor: "Fonok096",
    systemPrompt: "Te vagy a dolgozó." }).agent;
  p4a.createAgent({ name: "Masik096", systemPrompt: "Másik." });
  assert.equal(p4a.coordinatorAgent().id, boss.id);
  assert.equal(worker.supervisorId, boss.id);
  // Címzett feldolgozza: Bedrock mock fetch.
  cfg.bedrockKey = "teszt-kulcs"; cfg.providerOrder = ["bedrock"];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200,
    headers: new Headers(),
    json: async () => ({ output: { message: { content: [{ text: "dolgozó válasz" }] } },
      usage: { inputTokens: 1, outputTokens: 1 } }) });
  try {
    const reply = await handleMessage("Dolgozo096: végezd el", "test");
    assert.match(reply, /\[Dolgozo096\] dolgozó válasz/);
  } finally { globalThis.fetch = origFetch; cfg.bedrockKey = ""; }
  const deleg = p4a.listDelegations().find((m) => m.to === "Dolgozo096");
  assert.equal(deleg.status, "done");
  p4a.createCard({ title: "Kártya096", agent: "Dolgozo096" });
  assert.equal(cfg.kanbanCards, undefined);
  assert.ok(p4c.phase4cSettingsView().kanban.total >= 1);
  assert.match(await handleMessage("/kanban", "test"), /Kártya096/);
});

test("10 allokáció konfigurált modell, Ollama kvóta/options/hiba-parse", async () => {
  cfg.ollamaUrl = "http://127.0.0.1:11434"; cfg.ollamaModel = "qwen2.5:3b";
  cfg.discoveredModels = { ollama: [
    { id: "llama3.2:1b", tier: "free", estimated: false },
    { id: "qwen2.5:3b", tier: "free", estimated: false }] };
  const alloc = p4b.allocateTask({ complexity: "simple",
    providerOrder: ["ollama"] });
  assert.equal(alloc.model, "qwen2.5:3b");
  assert.match(p4b.quotaStatus("ollama").label, /nincs API-kvóta/);
  let body;
  p4b.initPhase4b({ cfg, audit, saveCfg: srv.saveCfg,
    fetchImpl: async (url, opts) => { body = JSON.parse(opts.body);
      return { ok: true, status: 200, headers: new Headers(),
        json: async () => ({ message: { content: "ollama ok" } }) }; },
    sleep: async () => {}, setLockdown: srv.setLockdown, stopMcp: mcpStopAll });
  const r = await p4b.callWithFailover({ prompt: "szia", providers: ["ollama"] });
  assert.equal(r.text, "ollama ok");
  assert.equal(body.options.num_ctx, 512);
  assert.equal(body.options.num_thread, 2);
  assert.ok(body.keep_alive);
  p4b.initPhase4b({ cfg, audit, saveCfg: srv.saveCfg,
    fetchImpl: async () => ({ ok: false, status: 404, headers: new Headers(),
      json: async () => ({ error: "model 'x' not found" }) }),
    sleep: async () => {}, setLockdown: srv.setLockdown, stopMcp: mcpStopAll });
  await assert.rejects(
    () => p4b.callWithFailover({ prompt: "szia", providers: ["ollama"] }),
    /ollama\/qwen2\.5:3b kulcs#-\].*model 'x' not found/);
});

test("10 chat failover: Bedrock hiba után Gemini, pool-rotációval", async () => {
  cfg.bedrockKey = "b-kulcs"; cfg.geminiKey = "g-kulcs";
  cfg.providerKeys = { bedrock: [], gemini: ["g-kulcs-2"] };
  cfg.providerOrder = ["bedrock", "gemini", "ollama"];
  cfg.ollamaUrl = ""; cfg.ollamaModel = "";
  const seen = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    seen.push(String(url));
    if (String(url).includes("bedrock"))
      return { ok: false, status: 500, headers: new Headers(),
        json: async () => ({ message: "bedrock down" }) };
    return { ok: true, status: 200, headers: new Headers(),
      json: async () => ({ candidates: [{ content: { parts: [{ text: "gemini válasz" }] } }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 } }) };
  };
  try {
    const reply = await chat([{ role: "user", text: "szia" }]);
    assert.equal(reply, "gemini válasz");
    assert.ok(seen.some((u) => u.includes("bedrock")));
    assert.ok(seen.some((u) => u.includes("generativelanguage")));
  } finally {
    globalThis.fetch = origFetch;
    cfg.bedrockKey = ""; cfg.geminiKey = ""; cfg.providerKeys = {};
  }
});

test("11 terminál REST kimenet-olvasó puffer", async () => {
  cfg.rootAccess = true;
  try {
    const s = await p4b.createTerminalSession({ owner: "test" });
    assert.equal(s.ok, true, s.error);
    p4b.writeTerminal(s.id, "echo kimenet096\n");
    await new Promise((r) => setTimeout(r, 800));
    const out = p4b.readTerminalOutput(s.id, { since: 0 });
    assert.equal(out.ok, true);
    assert.match(out.output, /kimenet096/);
    assert.ok(out.nextOffset > 0);
    p4b.killTerminal(s.id);
  } finally { cfg.rootAccess = false; }
});
