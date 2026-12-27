// 0.9.16 regresszió: cselekvés-első. Gábor állandó utasítása
// 2026-12-26: „Bármit kérek, majd tőle azt csinálja meg! Ne azt írja
// vissza hogy hogyan tudom megcsinálni, hanem a novaswarm csinálja meg”
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0911-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend-build");
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const act = await import("../dist/server/system/action.js");
const p3 = await import("../dist/server/system/phase3.js");
const p5 = await import("../dist/server/system/phase5b.js");
const { VERSION } = await import("../dist/server/state/index.js");

test("verzió 0.9.32", () => assert.equal(VERSION, "0.9.32"));

test("cselekvés-első szabály a rendszerpromptban és delegálásban", () => {
  const src = fs.readFileSync("dist/server/index.js", "utf8");
  const actionSrc = fs.readFileSync("dist/server/system/action.js", "utf8");
  assert.match(actionSrc, /CSELEKVÉS-ELSŐ SZABÁLY/);
  assert.match(actionSrc, /TILOS hárítani/);
  assert.ok((src.match(/ACTION_FIRST_RULE/g) || []).length >= 3,
    "SYSTEM + delegálás + retry");
  for (const tool of ["web_search", "set_provider", "cron_add", "cron_list"])
    assert.match(src, new RegExp(tool));
});

test("hárító válaszminták felismerése, cselekvő kérésre retry kell", () => {
  assert.equal(act.isDeflectionReply(
    "Így tudod megcsinálni: menj a Home Assistant felületre és kattints a frissítésre."), true);
  assert.equal(act.isDeflectionReply(
    "Futtasd le ezt a parancsot: sudo ha core update"), true);
  assert.equal(act.isDeflectionReply(
    "Kész: mindhárom frissítés telepítve, visszaolvasva 0 elérhető."), false);
  assert.equal(act.needsActionRetry("Frissíts mindent kérlek",
    "A HA felületen tudod frissíteni."), true);
  assert.equal(act.needsActionRetry("Frissíts mindent kérlek",
    "Kész, telepítve és visszaolvasva."), false);
  assert.equal(act.needsActionRetry("Mi a véleményed a kávéról?",
    "Így tudod megcsinálni otthon."), false);
});

test("webkeresés valódi hívással, találatok visszaadva", async () => {
  const html = `<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.hu%2F">Teszt lekérdezés példa cím</a>` +
    `<a class="result__snippet">Példa kivonat szöveg.</a>`;
  const r = await act.webSearch("teszt lekérdezés", async (url) => {
    assert.match(String(url), /duckduckgo/);
    return { ok: true, status: 200, text: async () => html };
  });
  assert.match(r, /Teszt lekérdezés példa cím/);
  assert.match(r, /https:\/\/example\.hu\//);
});

test("természetes napi cron értelmezése", () => {
  const j = act.parseDailyCron("Minden nap 7:30-kor küldj státuszt");
  assert.equal(j.action, "/statusz");
  assert.deepEqual(j.schedule, { type: "daily", hour: 7, minute: 30 });
  assert.equal(act.parseDailyCron("Szia, hogy vagy?"), null);
});

const STATES = [
  { entity_id: "switch.konyha", state: "off",
    attributes: { friendly_name: "Konyha kapcsoló" } },
];
function setupHa(calls) {
  const cfg = { haUrl: "http://192.168.1.88:8123", haToken: "fixture",
    routerType: "sagemcom", routerHost: "192.168.1.1",
    routerUser: "admin", routerPassword: "fixture",
    lanWatchEnabled: true, lanTrusted: [], lanDevices: [],
    lockdown: false };
  const fetchImpl = async (url, opts = {}) => {
    calls.push([url, opts]);
    const json = (data, ok = true, status = 200) =>
      ({ ok, status, headers: new Headers(), json: async () => data,
         text: async () => JSON.stringify(data) });
    if (url.endsWith("/api/states")) return json(STATES);
    if (url.includes("/api/services/switch/turn_")) return json([]);
    if (url.endsWith("/api/states/switch.konyha"))
      return json({ entity_id: "switch.konyha", state: "on" });
    return json({}, false, 404);
  };
  p3.initPhase3({ cfg, audit: () => {}, saveCfg: () => {}, DATA: dir,
    telegramSend: async () => true, fetchImpl });
}
test("HA kapcsolás természetes változatokkal valódi szolgáltatáshívás",
  async () => {
    for (const phrase of ["Kapcsold fel a konyha kapcsolót",
        "Gyújtsd fel a switch.konyha", "Indítsd el a konyha kapcsolót"]) {
      const calls = []; setupHa(calls);
      const r = await p3.phase3Deterministic(phrase, "telegram");
      assert.ok(calls.some(([u]) =>
        u.endsWith("/api/services/switch/turn_on")), phrase);
      assert.match(r, /visszaolvasott állapot: on/);
    }
    const calls = []; setupHa(calls);
    await p3.phase3Deterministic("Oltsd el a konyha kapcsolót", "telegram");
    assert.ok(calls.some(([u]) =>
      u.endsWith("/api/services/switch/turn_off")));
  });

test("email/naptár természetes kérés őszinte állapottal, nem hárítás",
  async () => {
    const cfg = { language: "hu", cronJobs: [] };
    p5.initPhase5b({ cfg, audit: () => {}, saveCfg: () => {} });
    const r = await p5.phase5bDeterministic(
      "Nézd meg az emaileket kérlek", "telegram", { cfg });
    assert.ok(r && !act.isDeflectionReply(r), r);
    const c = await p5.phase5bDeterministic(
      "Mi van a naptárban?", "telegram", { cfg });
    assert.ok(c && !act.isDeflectionReply(c), c);
  });

test("beszélgetési szálak és gazdagép TTS őszinte jelöléssel", () => {
  const src = fs.readFileSync("dist/server/index.js", "utf8");
  assert.match(src, /activeThread/);
  assert.match(src, /host_speak/);
  assert.match(src, /espeak-ng/);
});
