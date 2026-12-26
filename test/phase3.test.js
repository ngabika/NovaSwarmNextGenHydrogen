// 3. fázis tesztek: HA őr/fixture, Sagemcom XMO fixture, LAN Őrszem dedup.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns092-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend-build"); // legacy PAGE teszt, build-sorrendtől függetlenül
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const p3 = await import("../dist/server/system/phase3.js");
const srv = await import("../dist/server/index.js");

const audits = [];
let cfg, sent = [];
function setup(over = {}) {
  cfg = { haUrl: "http://192.168.1.88:8123", haToken: "fixture-token",
    routerType: "sagemcom", routerHost: "192.168.1.1", routerUser: "admin",
    routerPassword: "fixture-pw", lanWatchEnabled: true,
    lanTrusted: [], lanAlerted: undefined, lanDevices: [], lockdown: false, ...over };
  sent = [];
  p3.initPhase3({ cfg, audit: (e, d) => audits.push([e, d]),
    saveCfg: () => {}, DATA: dir,
    telegramSend: async (t) => { sent.push(t); return true; },
    fetchImpl: over.fetchImpl });
  return cfg;
}
const HA_STATES = [
  { entity_id: "switch.konyha", state: "off", attributes: { friendly_name: "Konyha kapcsoló" } },
  { entity_id: "light.nappali", state: "on", attributes: { friendly_name: "Nappali lámpa" } },
  { entity_id: "sensor.homerseklet", state: "21.5", attributes: { friendly_name: "Hőmérséklet" } },
];
function haFetch(calls) {
  return async (url, opts = {}) => {
    calls.push([url, opts]);
    const json = (data, ok = true, status = 200) =>
      ({ ok, status, headers: new Headers(), json: async () => data,
         text: async () => JSON.stringify(data) });
    if (url.endsWith("/api/states")) return json(HA_STATES);
    if (url.includes("/api/services/")) return json([]);
    if (url.includes("/api/states/")) return json({ entity_id: "switch.konyha", state: "on" });
    return json({}, false, 404);
  };
}

test("verzió 0.9.20, státuszban HA/router/LAN sor", () => {
  assert.equal(srv.VERSION, "0.9.20");
  const st = srv.statusText();
  assert.match(st, /Home Assistant:/); assert.match(st, /Router:/);
  assert.match(st, /LAN Őrszem:/);
});

test("HA deterministic entitásszám fixture-rel, token nélkül őszinte", async () => {
  setup({ fetchImpl: haFetch([]) });
  const r = await p3.phase3Deterministic("hány entitás van a home assistantban?");
  assert.match(r, /összesen 3 entitás/); assert.match(r, /switch 1/);
  setup({ haToken: "" });
  assert.match(await p3.haStatusText(), /token nincs megadva/);
});

test("HA lista típus szűrővel", async () => {
  setup({ fetchImpl: haFetch([]) });
  const r = await p3.phase3Deterministic("ha lista switch");
  assert.match(r, /switch\.konyha/); assert.doesNotMatch(r, /light\.nappali/);
});

test("HA bulk/névtelen kapcsolás elutasítva, fixture hívás nélkül", async () => {
  const calls = []; setup({ fetchImpl: haFetch(calls) });
  assert.match(await p3.phase3Deterministic("kapcsold be mindent"), /Tömeges/);
  assert.ok(p3.validateHaSwitch("")); assert.ok(p3.validateHaSwitch("all"));
  assert.ok(p3.validateHaSwitch("*")); assert.ok(p3.validateHaSwitch("switch.a,switch.b"));
  assert.ok(p3.validateHaSwitch("switch.konyha", { area_id: "konyha" }));
  assert.equal(p3.validateHaSwitch("switch.konyha"), null);
  assert.equal(calls.filter(([u]) => u.includes("/services/")).length, 0);
});

test("HA egyedi megnevezett kapcsolás + readback", async () => {
  const calls = []; setup({ fetchImpl: haFetch(calls) });
  const r = await p3.phase3Deterministic("kapcsold be a Konyha kapcsoló");
  assert.match(r, /switch\.konyha kapcsolva BE/);
  assert.match(r, /visszaolvasott állapot: on/);
  const svc = calls.find(([u]) => u.includes("/services/"));
  assert.equal(JSON.parse(svc[1].body).entity_id, "switch.konyha");
  assert.match(await p3.haSwitch("nincs ilyen", true), /Nem találtam/);
  assert.match(await p3.haSwitch("sensor.homerseklet", true), /nem kapcsolható/);
});

test("HA publikus URL elutasítva (token nem megy ki)", () => {
  assert.ok(p3.validateLanUrl("http://8.8.8.8:8123").error);
  assert.ok(p3.validateLanUrl("http://user:pw@192.168.1.88:8123").error);
  assert.equal(p3.validateLanUrl("http://192.168.1.88:8123").base,
    "http://192.168.1.88:8123");
  assert.equal(p3.isLanHost("192.168.1.1"), true);
  assert.equal(p3.isLanHost("example.com"), false);
});

test("router detektálás típusonként", () => {
  assert.equal(p3.detectRouterType("Sagemcom Fast5670AX"), "sagemcom");
  assert.equal(p3.detectRouterType("LuCI OpenWrt"), "openwrt");
  assert.equal(p3.detectRouterType("UniFi Network"), "unifi");
  assert.equal(p3.detectRouterType("MikroTik RouterOS"), "mikrotik");
  assert.equal(p3.detectRouterType("valami"), "generic");
});

test("XMO parser: NO_ERR 16777239 siker, callbacks parameters, max-session", () => {
  const ok = { reply: { error: { code: 16777239, description: "XMO_NO_ERR" },
    actions: [{ callbacks: [{ parameters: { id: 7, nonce: "n1" } }] }] } };
  assert.equal(p3.parseXmoError(ok).ok, true);
  assert.equal(p3.xmoParams(ok).id, 7);
  const max = { reply: { error: { code: 16777226, description: "XMO_MAX_SESSION_COUNT_ERR" } } };
  assert.equal(p3.parseXmoError(max).maxSession, true);
  assert.equal(p3.parseXmoError({ reply: { error: { description: "XMO_AUTHENTICATION_ERR" } } }).ok, false);
  // valós firmware: hiba beágyazva actions[0].error-ban, kódokkal
  const nested = { reply: { error: { code: 16777237, description: "XMO_REQUEST_ACTION_ERR" },
    actions: [{ error: { code: 16777226, description: "XMO_MAX_SESSION_COUNT_ERR" } }] } };
  assert.equal(p3.parseXmoError(nested).maxSession, true);
});

function xmoFetch(calls, { maxFirst = false } = {}) {
  let logins = 0;
  return async (url, opts = {}) => {
    assert.match(opts.body, /^req=/); // form-encoded, mint a valós GUI
    const payload = JSON.parse(decodeURIComponent(opts.body.slice(4)));
    calls.authKeys = calls.authKeys || [];
    calls.authKeys.push(payload.request["auth-key"]);
    const methods = payload.request.actions.map((a) => a.method);
    calls.push(methods);
    const json = (data) => ({ ok: true, status: 200, headers: new Headers(),
      json: async () => data, text: async () => JSON.stringify(data) });
    if (methods.includes("logIn")) {
      logins++;
      if (maxFirst && logins === 1)
        return json({ reply: { error: { code: 16777226, description: "XMO_MAX_SESSION_COUNT_ERR" },
          actions: [{ callbacks: [{ parameters: {} }] }] } });
      return json({ reply: { error: { code: 16777239, description: "XMO_NO_ERR" },
        auth: { token: "fixture-jwt" },
        actions: [{ callbacks: [{ parameters: { id: 42, nonce: "servernonce" } }] }] } });
    }
    if (methods.includes("logOut"))
      return json({ reply: { error: { code: 16777239, description: "XMO_NO_ERR" }, actions: [] } });
    const v = (value) => ({ callbacks: [{ parameters: { value } }] });
    return json({ reply: { error: { code: 16777239, description: "XMO_NO_ERR" },
      actions: [v({ DeviceInfo: { ModelName: "Fast5670AX",
        SoftwareVersion: "SGFm100330", UpTime: 12345 } })] } });
  };
}

test("Sagemcom fixture: logIn -> getValue -> tiszta logOut, olvasás", async () => {
  const calls = []; setup({ fetchImpl: xmoFetch(calls) });
  const r = await p3.routerReadStatus();
  assert.match(r, /Fast5670AX/); assert.match(r, /SGFm100330/);
assert.match(r, /nem módosítottam/);
  assert.equal(calls.authKeys[1], "fixture-jwt"); // jwt token auth-key-ként megy tovább
  assert.deepEqual(calls.map((c) => c[0]), ["logIn", "getValue", "logOut"]);
});

test("Sagemcom max-session: egyszeri várakozás + újrapróba, aztán logOut", async () => {
  const calls = []; setup({ fetchImpl: xmoFetch(calls, { maxFirst: true }) });
  const data = await p3.sagemcomSession("192.168.1.1", "admin", "fixture-pw",
    [{ id: 0, method: "getValue", xpath: "Device/DeviceInfo/ModelName" }],
    { maxSessionWaitMs: 1 });
  assert.equal(p3.xmoParams(data).value.DeviceInfo.ModelName, "Fast5670AX");
  assert.deepEqual(calls.map((c) => c[0]), ["logIn", "logIn", "getValue", "logOut"]);
});

test("veszélyes router művelet sosem autonóm, őrzött írás visszaállít", async () => {
  setup();
  for (const a of ["firmware update", "factory reset", "WAN PPPoE", "remote access be"])
    assert.ok(p3.validateRouterWrite(a), a);
  let state = "régi";
  const r = await p3.guardedRouterWrite("wifi csatorna", async () => {
    state = "új"; throw new Error("hiba"); },
    async () => state, async (before) => { state = before; });
  assert.equal(r.ok, false); assert.equal(state, "régi");
  const ok = await p3.guardedRouterWrite("wifi csatorna",
    async () => { state = "új"; }, async () => state, async () => {});
  assert.equal(ok.ok, true); assert.equal(ok.after, "új");
});

test("LAN Őrszem: 6 seed MAC már-riasztott, nem megbízható, nem riaszt újra", async () => {
  setup();
  assert.deepEqual([...cfg.lanAlerted].sort(), [...p3.SEED_ALERTED_MACS].sort());
  assert.deepEqual(cfg.lanTrusted, []);
  const devices = p3.SEED_ALERTED_MACS.map((mac, i) => ({ mac, ip: `192.168.1.${10 + i}` }));
  const r = await p3.lanCheck(devices);
  assert.equal(r.fresh.length, 0); assert.equal(sent.length, 0);
  // újraindítás szimuláció: alerted tartósan megmarad
  const cfg2 = { ...cfg }; setup({ lanAlerted: cfg2.lanAlerted, lanTrusted: [] });
  assert.equal((await p3.lanCheck(devices)).fresh.length, 0);
});

test("LAN új eszköz: egyszer riaszt összes /trustmac paranccsal, multi-MAC trust", async () => {
  setup();
  const devices = [{ mac: "aa:bb:cc:dd:ee:01", ip: "192.168.1.50" },
                   { mac: "aa:bb:cc:dd:ee:02", ip: "192.168.1.51" }];
  const r = await p3.lanCheck(devices);
  assert.equal(r.fresh.length, 2); assert.equal(sent.length, 1);
  assert.match(sent[0], /\/trustmac aa:bb:cc:dd:ee:01 aa:bb:cc:dd:ee:02/);
  assert.equal((await p3.lanCheck(devices)).fresh.length, 0); // nem riaszt újra
  const t = await p3.phase3Deterministic("/trustmac aa:bb:cc:dd:ee:01 aa:bb:cc:dd:ee:02");
  assert.match(t, /Megbízhatónak jelölve/);
  assert.equal(cfg.lanTrusted.length, 2);
  assert.match(await p3.phase3Deterministic("/lan"), /LAN Őrszem: BE/);
});

test("ARP parse + MAC normalizálás", () => {
  const arp = "IP address HW type Flags HW address Mask Device\n" +
    "192.168.1.1 0x1 0x2 aa:bb:cc:dd:ee:ff * eth0\n" +
    "192.168.1.255 0x1 0x2 ff:ff:ff:ff:ff:ff * eth0\n";
  assert.deepEqual(p3.parseArp(arp), [{ ip: "192.168.1.1", mac: "aa:bb:cc:dd:ee:ff" }]);
  assert.equal(p3.normalizeMac("AA-BB-CC-DD-EE-01"), "aa:bb:cc:dd:ee:01");
  assert.equal(p3.normalizeMac("nem-mac"), null);
});

test("beállítás nézet titkot nem ad vissza, apply vault-mezőket tölt", () => {
  setup();
  const view = p3.phase3SettingsView();
  assert.equal(view.hasHaToken, true); assert.equal(view.hasRouterPassword, true);
  assert.ok(!JSON.stringify(view).includes("fixture-token"));
  assert.ok(!JSON.stringify(view).includes("fixture-pw"));
  const bad = p3.applyPhase3Settings({ haUrl: "http://8.8.8.8:8123" });
  assert.ok(bad.error);
  const ok = p3.applyPhase3Settings({ haToken: "új-token", lanWatchEnabled: false });
  assert.ok(ok.changed.includes("haToken")); assert.equal(cfg.lanWatchEnabled, false);
});

test("felület: HA/router/LAN chip és kártya a PAGE-ben", async () => {
  const { server } = srv;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const page = await (await fetch(base + "/")).text();
    for (const id of ["haBadge", "routerBadge", "lanBadge", "haUrl", "haToken",
      "routerType", "routerPassword", "lanWatchEnabled", "lanList"])
      assert.ok(page.includes(`id="${id}"`), id);
    const health = await (await fetch(base + "/healthz")).json();
    assert.equal(health.version, "0.9.20");
  } finally { server.close(); }
});
