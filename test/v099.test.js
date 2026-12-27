// 0.9.10 regresszió: HA frissítés valódi update.install eszközzel.
// Gábor 2026-12-26: „Frissíts mindent kérlek” → a modell azt állította,
// update entitás nem telepíthető, majd helyi `ha core update` parancsot
// futtatott a Pi-n (HA külön gépen van), és Gáborra hárította a feladatot.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns099-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend-build");
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const p3 = await import("../dist/server/system/phase3.js");
const { VERSION } = await import("../dist/server/state/index.js");

const STATES = [
  { entity_id: "update.home_assistant_core_update", state: "on",
    attributes: { title: "Home Assistant Core",
      installed_version: "2026.12.2", latest_version: "2026.12.3",
      in_progress: false } },
  { entity_id: "update.qbittorrent_frissites", state: "on",
    attributes: { title: "qBittorrent",
      installed_version: "5.3.1.3", latest_version: "5.3.2",
      in_progress: false } },
  { entity_id: "update.sonarr_frissites", state: "off",
    attributes: { title: "Sonarr",
      installed_version: "0.5.2", latest_version: "0.5.2",
      in_progress: false } },
  { entity_id: "switch.konyha", state: "off",
    attributes: { friendly_name: "Konyha kapcsoló" } },
];
function setup(calls, over = {}) {
  const cfg = { haUrl: "http://192.168.1.88:8123", haToken: "fixture-token",
    routerType: "sagemcom", routerHost: "192.168.1.1", routerUser: "admin",
    routerPassword: "fixture-pw", lanWatchEnabled: true,
    lanTrusted: [], lanAlerted: undefined, lanDevices: [],
    lockdown: false, ...over };
  const fetchImpl = async (url, opts = {}) => {
    calls.push([url, opts]);
    const json = (data, ok = true, status = 200) =>
      ({ ok, status, headers: new Headers(), json: async () => data,
         text: async () => JSON.stringify(data) });
    if (url.endsWith("/api/states")) return json(STATES);
    if (url.endsWith("/api/services/update/install")) return json([]);
    return json({}, false, 404);
  };
  p3.initPhase3({ cfg, audit: () => {}, saveCfg: () => {}, DATA: dir,
    telegramSend: async () => true, fetchImpl });
  return cfg;
}

test("verzió 0.9.29", () => assert.equal(VERSION, "0.9.29"));

test("HA frissítés ellenőrzés verziókkal, nem csak entitásszám", async () => {
  setup([]);
  const r = await p3.phase3Deterministic(
    "Lépj fel a homeassistantra és nézd meg hogy van-e frissítés!");
  assert.match(r, /2 elérhető frissítés/);
  assert.match(r, /Home Assistant Core: 2026\.12\.2 → 2026\.12\.3/);
  assert.match(r, /qBittorrent: 5\.3\.1\.3 → 5\.3\.2/);
  assert.doesNotMatch(r, /Sonarr/);
});

test("„Frissíts mindent” valódi update.install, Core utoljára backuppal",
  async () => {
    const calls = []; setup(calls);
    const r = await p3.phase3Deterministic("Frissíts mindent kérlek", "telegram");
    const svc = calls.filter(([u]) => u.endsWith("/api/services/update/install"));
    assert.equal(svc.length, 2);
    assert.equal(JSON.parse(svc[0][1].body).entity_id,
      "update.qbittorrent_frissites");
    const core = JSON.parse(svc[1][1].body);
    assert.equal(core.entity_id, "update.home_assistant_core_update");
    assert.equal(core.backup, true);
    assert.match(r, /telepítés elindítva/);
    assert.match(r, /Visszaolvasva/);
  });

test("ha_update_install eszköz létezik, egyedi és naprakész eset", async () => {
  const calls = []; setup(calls);
  const tools = p3.phase3Tools();
  assert.ok(tools.some((t) => t.name === "ha_updates"));
  assert.ok(tools.some((t) => t.name === "ha_update_install"));
  assert.match(await p3.haUpdateInstall("Sonarr"), /nincs elérhető frissítés/);
  assert.match(await p3.haUpdateInstall("switch.konyha"),
    /nem update entitás/);
  assert.equal(calls.filter(([u]) =>
    u.endsWith("/api/services/update/install")).length, 0);
});

test("LOCKDOWN alatt HA frissítés tiltva, hívás nélkül", async () => {
  const calls = []; setup(calls, { lockdown: true });
  assert.match(await p3.haUpdateInstall("all"), /LOCKDOWN/);
  assert.equal(calls.length, 0);
});

test("update.install timeout: visszaolvasott in_progress = elindítva", async () => {
  let statesCalls = 0;
  const cfg = { haUrl: "http://192.168.1.88:8123", haToken: "fixture-token",
    lockdown: false, lanTrusted: [], lanDevices: [] };
  const fetchImpl = async (url) => {
    const json = (data) => ({ ok: true, status: 200,
      headers: new Headers(), json: async () => data });
    if (url.endsWith("/api/states")) {
      statesCalls++;
      return json(STATES.map((s) => statesCalls > 1 &&
        s.entity_id === "update.qbittorrent_frissites"
        ? { ...s, attributes: { ...s.attributes, in_progress: true } } : s));
    }
    if (url.endsWith("/api/services/update/install"))
      throw new Error("The operation was aborted due to timeout");
    return json({});
  };
  p3.initPhase3({ cfg, audit: () => {}, saveCfg: () => {}, DATA: dir,
    telegramSend: async () => true, fetchImpl });
  const r = await p3.haUpdateInstall("update.qbittorrent_frissites");
  assert.match(r, /telepítés elindítva, folyamatban/);
  assert.doesNotMatch(r, /sikertelen/);
});
