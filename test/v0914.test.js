// 0.9.16: router auth diagnózis (GUI-azonos folyamat, trim, autofill
// védelem), emlékeztető, napi összefoglaló, HA jelentés, fájlkeresés,
// router változásfigyelés, cron Telegram értesítés, determinisztikus
// hamis-pozitív javítás. Gábor 2026-12-26: „elemezd tovább és a hibás
// működést javítsd. Minden funkcióját próbáld ki, ha kész jöhetnek a
// szerinted jó új funkciók!”
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const __isoDir = fs.mkdtempSync(path.join(os.tmpdir(), "ns-iso-"));
process.env.NOVASWARM_DATA_DIR = path.join(__isoDir, "data");
process.env.NOVASWARM_CONFIG = path.join(__isoDir, "config.json");
const srv = await import("../dist/server/index.js");
const p3 = await import("../dist/server/system/phase3.js");
const p4c = await import("../dist/server/memory/phase4c.js");
const p5b = await import("../dist/server/system/phase5b.js");
const feat = await import("../dist/server/system/features.js");
const { VERSION } = await import("../dist/server/state/index.js");

test("verzió 0.9.36", () => assert.equal(VERSION, "0.9.36"));

test("emlékeztető értelmezés magyarul", () => {
  const now = new Date("2026-12-26T18:00:00");
  const a = feat.parseReminder("emlékeztess holnap 9-kor hogy hívjam fel anyát", now);
  assert.equal(a.text, "hívjam fel anyát");
  assert.equal(new Date(a.at).getDate(), 27);
  assert.equal(new Date(a.at).getHours(), 9);
  const b = feat.parseReminder("emlékeztess 20 perc múlva a sütőre", now);
  assert.equal(new Date(b.at) - now, 20 * 60000);
  assert.equal(b.text, "a sütőre");
  const c = feat.parseReminder("emlékeztess ma 7:30-kor indulni", now);
  assert.equal(new Date(c.at).getDate(), 27); // ma már elmúlt -> holnap
  assert.equal(feat.parseReminder("emlékeztess valamikor", now), null);
  assert.equal(feat.parseReminder("mi újság?", now), null);
});

test("once cron: validálás, ütemezés, lefutás után kikapcsol", async () => {
  const job = feat.reminderJob({ at: new Date(Date.now() + 60000).toISOString(),
    text: "teszt" });
  assert.equal(p4c.validateCronJob(job).ok, true);
  assert.ok(p4c.nextCronRun(job) > new Date());
  assert.equal(p4c.nextCronRun({ ...job,
    schedule: { type: "once", at: "2020-01-01T00:00:00Z" } }), null);
  const due = { ...job, nextRunAt: new Date(Date.now() - 1000).toISOString() };
  const r = await p5b.runDueCronJobs({ jobs: [due], cfg: {},
    runner: async () => ({ output: "ok" }), auditFn: () => {} });
  assert.equal(r.ran, 1);
  assert.equal(due.enabled, false);
  assert.equal(due.nextRunAt, null);
});

test("HA jelentés: elérhetetlen, frissítés, akku, bekapcsolt", () => {
  const states = [
    { entity_id: "switch.konyha", state: "on",
      attributes: { friendly_name: "Konyha kapcsoló" } },
    { entity_id: "sensor.homerseklet", state: "unavailable", attributes: {} },
    { entity_id: "sensor.akku", state: "12",
      attributes: { device_class: "battery", friendly_name: "Szenzor akku" } },
    { entity_id: "update.core", state: "on",
      attributes: { title: "HA Core", installed_version: "1", latest_version: "2" } },
    { entity_id: "light.nappali", state: "off", attributes: {} },
  ];
  const out = p3.formatHaReport(states);
  assert.match(out, /5 entitás/);
  assert.match(out, /Elérhetetlen: 1/);
  assert.match(out, /sensor\.homerseklet/);
  assert.match(out, /Alacsony akku/);
  assert.match(out, /Konyha kapcsoló/);
  assert.match(out, /1 elérhető frissítés/);
});

test("fájlkeresés talál, titokfájlt kihagy", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0914-"));
  fs.writeFileSync(path.join(dir, "szamla-2026.pdf"), "x");
  fs.writeFileSync(path.join(dir, "szamla-secret.txt"), "x");
  fs.mkdirSync(path.join(dir, "al"));
  fs.writeFileSync(path.join(dir, "al", "szamla-masik.pdf"), "yy");
  const out = feat.searchFiles("szamla", { root: dir });
  assert.match(out, /2 találat/);
  assert.doesNotMatch(out, /secret/);
  assert.match(feat.searchFiles("nincsilyen", { root: dir }), /nincs találat/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("router változásfigyelés diff", () => {
  const before = ["Device/WiFi/Radio Radio[0].Channel=1",
    "Device/DeviceInfo DeviceInfo.UpTime=100"];
  const after = ["Device/WiFi/Radio Radio[0].Channel=11",
    "Device/DeviceInfo DeviceInfo.UpTime=100",
    "Device/Services UPnP.Enable=false"];
  const diff = p3.diffRouterRows(before, after);
  assert.ok(diff.some((d) => d.includes("Channel: 1 → 11")));
  assert.ok(diff.some((d) => d.startsWith("+ új")));
  assert.equal(p3.diffRouterRows(before, before).length, 0);
});

test("kijelentő mondat nem indít router elemzést (hamis pozitív)", async () => {
  p3.initPhase3({ cfg: { routerHost: "192.168.1.1", routerUser: "admin",
    routerPassword: "", language: "hu" }, audit: () => {}, saveCfg: () => {} });
  const r = await p3.phase3Deterministic(
    "Ren üzenete: elkezdtem a router belépés hibájának elemzését");
  assert.equal(r, null);
  const r2 = await p3.phase3Deterministic("Elemezd a router beállításait!");
  assert.match(r2, /nincs jelszó megadva/);
});

test("router jelszó mentéskor trim-mel tárolódik", () => {
  const cfg = { routerHost: "192.168.1.1", routerUser: "admin",
    routerPassword: "", language: "hu", lanTrusted: [], lanAlerted: [],
    lanDevices: [] };
  p3.initPhase3({ cfg, audit: () => {}, saveCfg: () => {} });
  p3.applyPhase3Settings({ routerPassword: "  titok123  " });
  assert.equal(cfg.routerPassword, "titok123");
});
