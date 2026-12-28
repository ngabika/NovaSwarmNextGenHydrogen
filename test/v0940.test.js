// 0.9.40: Google auto-probe/diagnosztika, CSP/healthz/OTA hardening,
// Telegram teszt előkészítés, új skill csomag core-ból.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawn } from "node:child_process";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v0940-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.writeFileSync(process.env.NOVASWARM_CONFIG, JSON.stringify({}), { mode: 0o600 });
const srv = await import("../dist/server/index.js");
const p2 = await import("../dist/server/skills/phase2.js");
const p5 = await import("../dist/server/system/phase5b.js");
const p4c = await import("../dist/server/memory/phase4c.js");
after(() => { srv.mcpStopAll(); srv.server.close?.(); });

const jsonRes = (body, status = 200) => ({ ok: status >= 200 && status < 300,
  status, headers: { get: () => null }, json: async () => body });
const googleCfg = () => ({ googleClientId: "client-1",
  googleClientSecret: "secret-1", googleAccessToken: "access-1",
  googleRefreshToken: "refresh-1",
  googleTokenExpiresAt: new Date(Date.now() + 3600e3).toISOString(),
  googleScopes: [...p5.ALL_GOOGLE_SCOPES] });

test("verzió 0.9.40", () => assert.equal(srv.VERSION, "0.9.40"));

test("google probe: token nélkül 0/22, fetch sem indul", async () => {
  let calls = 0;
  const r = await p5.probeGoogleServices({ cfg: {},
    fetchImpl: async () => { calls++; return jsonRes({}); } });
  assert.equal(calls, 0);
  assert.equal(r.summary, "0/22");
  assert.equal(r.connectedCount, 0);
  assert.equal(r.total, 22);
});

test("google probe: párhuzamos 22/22, timeout és diagnosztika", async () => {
  const ok = await p5.probeGoogleServices({ cfg: googleCfg(),
    fetchImpl: async () => jsonRes({ files: [] }) });
  assert.equal(ok.summary, "22/22");
  assert.equal(ok.results.docs.probeKind, "drive_search_no_file");

  const slow = await p5.probeGoogleService("gmail", { cfg: googleCfg(),
    timeoutMs: 20, fetchImpl: () => new Promise(() => {}) });
  assert.equal(slow.connected, false);
  assert.equal(slow.code, "timeout");
  assert.match(slow.error, /időtúllépés/);

  const disabled = await p5.probeGoogleService("gmail", { cfg: googleCfg(),
    fetchImpl: async () => jsonRes({ error: { status: "SERVICE_DISABLED",
      message: "Gmail API has not been used in project" } }, 403) });
  assert.equal(disabled.code, "api_not_enabled");
  assert.match(disabled.error, /nincs engedélyezve/);

  const scope = await p5.probeGoogleService("gmail", { cfg: googleCfg(),
    fetchImpl: async () => jsonRes({ error: {
      status: "ACCESS_TOKEN_SCOPE_INSUFFICIENT",
      message: "insufficient scope" } }, 403) });
  assert.equal(scope.code, "scope_missing");
});

test("google probe: Docs szolgáltatás-saját GET fájl esetén", async () => {
  const urls = [];
  const r = await p5.probeGoogleService("docs", { cfg: googleCfg(),
    fetchImpl: async (url) => { urls.push(url);
      return url.includes("drive/v3/files")
        ? jsonRes({ files: [{ id: "doc-1" }] }) : jsonRes({ title: "Teszt" }); } });
  assert.equal(r.connected, true);
  assert.equal(r.probeKind, "service_get");
  assert.equal(urls.length, 2);
  assert.match(urls[1], /docs\.googleapis\.com\/v1\/documents\/doc-1/);
});

test("új skillek: paritás, letiltás, törlés seed után sem támad fel", async () => {
  await p2.seedBuiltinSkills();
  const cases = [
    ["útiköltség 300 km 6,5 l/100km 650 Ft/l", "12 675 Ft"],
    ["fogyasztás 420 km 27 liter", "6,43 l/100 km"],
    ["vízbevitel 85 kg", "3 liter"],
    ["alvásciklus 23:00", "6 ciklus"],
    ["hány nap 2026-12-26 2027-01-01", "6 nap"],
    ["munkanapok 2026-12-01 2026-12-31", "23 nap"],
    ["útiköltség 300 -1 650", "Használat:"],
  ];
  for (const [cmd, want] of cases) {
    const r = await p2.runBuiltinSkillCommand(cmd);
    assert.ok(r && r.includes(want), `${cmd} -> ${r}`);
  }
  const { round50Deterministic } = await import("../dist/server/system/round50.js");
  assert.equal(round50Deterministic("útiköltség 300 km 6,5 l/100km 650 Ft/l"), null);
  assert.equal(round50Deterministic("munkanapok 2026-12-01 2026-12-31"), null);
  p2.setSkillEnabled("utikoltseg-szamolo", false);
  assert.match(await p2.runBuiltinSkillCommand(
    "útiköltség 300 km 6,5 l/100km 650 Ft/l"), /ki van kapcsolva/);
  p2.setSkillEnabled("utikoltseg-szamolo", true);
  assert.equal(p2.deleteSkill("fogyasztas-szamolo", "fogyasztas-szamolo").ok, true);
  await p2.seedBuiltinSkills();
  assert.equal(p2.skillDetail("fogyasztas-szamolo"), null);
  assert.match(await p2.runBuiltinSkillCommand("fogyasztás 420 km 27 liter"),
    /törölve/);
});

test("telegram teszt: kódos küldés, csak Telegram válasz bizonyít", async () => {
  const oldFetch = globalThis.fetch;
  const sent = [];
  srv.cfg.telegramToken = "test-token";
  srv.cfg.telegramChatId = "12345";
  delete srv.cfg.telegramTestVerifiedAt;
  globalThis.fetch = async (url, opts) => {
    sent.push([String(url), JSON.parse(opts.body)]);
    return jsonRes({ ok: true, result: { message_id: 4242 } });
  };
  try {
    const started = await srv.handleMessage("telegram teszt", "web");
    assert.match(started, /message_id=4242/);
    assert.match(started, /Még nem bizonyított/);
    const code = srv.cfg.telegramTestPending.code;
    assert.match(sent[0][1].text, new RegExp(code));
    const webAnswer = await srv.handleMessage(
      `telegram teszt ok ${code}`, "web");
    assert.match(webAnswer, /csak Telegramról/);
    assert.equal(srv.cfg.telegramTestVerifiedAt, undefined);
    const tgAnswer = await srv.handleMessage(
      `telegram teszt ok ${code}`, "telegram");
    assert.match(tgAnswer, /Telegram teszt bizonyítva/);
    assert.ok(srv.cfg.telegramTestVerifiedAt);
    assert.match(await srv.handleMessage("telegram státusz", "web"),
      /éles teszt bizonyítva/);
  } finally {
    globalThis.fetch = oldFetch;
    srv.cfg.telegramToken = ""; srv.cfg.telegramChatId = "";
    delete srv.cfg.telegramTestPending;
    delete srv.cfg.telegramTestVerifiedAt;
    srv.saveCfg();
  }
});

test("OTA: injektált fetch működik, alapút safeFetch a kódban", async () => {
  const r = await p4c.otaCheck({ currentVersion: "0.9.40",
    url: "https://example.com/releases/latest",
    fetchImpl: async () => jsonRes({ tag_name: "v0.9.41" }) });
  assert.equal(r.ok, true);
  assert.equal(r.updateAvailable, true);
  const src = fs.readFileSync("server/memory/phase4c.ts", "utf8");
  assert.match(src, /safeFetchResponse\(url/);
  assert.match(src, /safeFetchResponse\(branchesUrl/);
});

test("systemd unit finomítás install.sh-ban", () => {
  const sh = fs.readFileSync("install.sh", "utf8");
  for (const want of ["RequiresMountsFor=", "ExecStartPre=/usr/bin/test -f",
    "Environment=NODE_ENV=production", "ProtectKernelTunables=true",
    "ProtectControlGroups=true", "LockPersonality=true",
    "Restart=always", "UMask=0077", "NoNewPrivileges=true"])
    assert.ok(sh.includes(want), want);
  assert.doesNotMatch(sh, /ProtectHome=/);
});

test("élő szerver: CSP szigorú API-n, healthz, google connect kapu", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v0940-live-"));
  const port = 22000 + (process.pid % 15000);
  const env = { ...process.env, PORT: String(port),
    NOVASWARM_DATA_DIR: path.join(dir, "data"),
    NOVASWARM_CONFIG: path.join(dir, "config.json"),
    NOVASWARM_ALLOW_SETUP_WITHOUT_CODE: "1" };
  fs.writeFileSync(env.NOVASWARM_CONFIG, JSON.stringify({}), { mode: 0o600 });
  const child = spawn(process.execPath, ["dist/server/index.js"],
    { cwd: process.cwd(), env, stdio: ["ignore", "pipe", "pipe"] });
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
    const hz = await fetch(base + "/healthz");
    const csp = hz.headers.get("content-security-policy") || "";
    assert.match(csp, /script-src 'self';/);
    assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
    const health = await hz.json();
    assert.equal(health.version, "0.9.40");
    // Setup + login, majd Google connect kliens nélkül őszinte 400 0/22.
    const setup = await fetch(base + "/api/setup", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "teszt-jelszo-123" }) });
    assert.equal(setup.status, 200);
    const cookie = setup.headers.get("set-cookie")?.split(";")[0] || "";
    assert.ok(cookie);
    const connect = await fetch(
      base + "/api/phase5b/google/connect-shared-browser",
      { method: "POST", headers: { "content-type": "application/json", cookie },
        body: "{}" });
    assert.equal(connect.status, 400);
    const connectBody = await connect.json();
    assert.equal(connectBody.summary, "0/22");
    const tg = await fetch(base + "/api/telegram/test",
      { headers: { cookie } });
    assert.equal(tg.status, 200);
    const tgBody = await tg.json();
    assert.equal(tgBody.verified, false);
  } finally {
    child.kill("SIGKILL");
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
