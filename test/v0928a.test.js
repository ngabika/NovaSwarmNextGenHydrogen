import test from "node:test";
import assert from "node:assert/strict";
import {
  PROPOSALS_A, coverageA, handleRound500a, haHealth, batteryForecast,
  automationConflicts, sensorAnomalies, routerAudit, channelRecommendation,
  unknownDevices, calibrationOffset, dewPoint, comfortScore, frostRisk,
  dedupeAlerts, notificationBatch, maintenanceSchedule, deviceInventory,
  weeklyReport, electricityForecast, configDiff, updatePlan, trafficReport,
  leavingChecklist, voiceCommandParse,
} from "../dist/server/system/round500a.js";

// 500 javaslat 1. csomag (1-100): otthon/HA, router, energia/fűtés,
// biztonság, kényelem. Determinisztikus funkciók + őszinte kapuk.

test("lefedettség: 1-100 minden id pontosan egyszer, érvényes státusszal", () => {
  assert.equal(PROPOSALS_A.length, 100);
  assert.deepEqual(PROPOSALS_A.map((p) => p.id),
    Array.from({ length: 100 }, (_, i) => i + 1));
  for (const p of PROPOSALS_A)
    assert.ok(["implemented", "prepared-gated", "needs-hardware"].includes(p.status), p.id);
  const c = coverageA();
  assert.equal(c.implemented + c["prepared-gated"] + c["needs-hardware"], 100);
  assert.ok(c.implemented >= 70, `implemented=${c.implemented}`);
  assert.equal(PROPOSALS_A[20].status, "prepared-gated"); // #21 router alkalmazás
  assert.equal(PROPOSALS_A[64].status, "needs-hardware"); // #65 kamera
});

test("HA egészség: unavailable csoportosítás, kritikus offline, elem", () => {
  const h = haHealth([
    { entity_id: "sensor.a", state: "21", integration: "tuya", battery: 10 },
    { entity_id: "sensor.b", state: "unavailable", integration: "tuya" },
    { entity_id: "sensor.c", state: "unknown", integration: "tuya" },
    { entity_id: "binary_sensor.smoke", state: "unavailable", integration: "zigbee" },
    { entity_id: "light.d", state: "on", integration: "zigbee" },
  ], 1);
  assert.equal(h.total, 5);
  assert.equal(h.unavailable, 3);
  assert.equal(h.trend, 2);
  assert.equal(h.groups[0].integration, "tuya");
  assert.deepEqual(h.criticalOffline, ["binary_sensor.smoke"]);
  assert.equal(h.lowBattery[0].level, 10);
  assert.match(h.text, /HA egészség/);
});

test("elem-előrejelzés trendből és 0% elavult jelölés", () => {
  const f = batteryForecast([
    { t: "2026-12-01T00:00:00Z", level: 50 },
    { t: "2026-12-11T00:00:00Z", level: 40 },
    { t: "2026-12-21T00:00:00Z", level: 30 },
  ]);
  assert.equal(f.ok, true);
  assert.equal(f.slopePerDay, -1);
  assert.equal(f.daysTo10, 20);
  const dead = batteryForecast([
    { t: "2026-12-01T00:00:00Z", level: 5 },
    { t: "2026-12-02T00:00:00Z", level: 0 },
  ]);
  assert.equal(dead.stale, true);
  assert.match(dead.advice, /elavult/);
});

test("automatizálás-ütközés és szenzor-anomália", () => {
  const conflicts = automationConflicts([
    { id: "a", target: "switch.x", action: "on", at: "07:00" },
    { id: "b", target: "switch.x", action: "off", at: "07:00" },
    { id: "c", target: "switch.y", action: "off", at: "07:00" },
  ]);
  assert.equal(conflicts.length, 1);
  assert.ok(sensorAnomalies([21, 21, 21, 21, 21, 21, 21, 21]).some((s) => /beragadt/.test(s)));
  assert.ok(sensorAnomalies([21, 45]).some((s) => /ugrás/.test(s)));
});

test("router audit szövegelemzés: WPS/WPA/TKIP/hotspot/UPnP/távoli/port", () => {
  const a = routerAudit("WPS bekapcsolva, WPA-WPA2 AES+TKIP, Telekom hotspot aktív, " +
    "UPnP bekapcsolva, távoli elérés bekapcsolva, port 8080 nyitva");
  const ids = a.findings.map((f) => f.id);
  for (const id of ["wps", "tkip", "wpa", "hotspot", "upnp", "remote", "ports"])
    assert.ok(ids.includes(id), id);
  assert.deepEqual(a.openPorts, [8080]);
  assert.equal(a.applied, false);
  assert.ok(a.score < 50);
  const clean = routerAudit("WPS kikapcsolva, WPA2 AES, UPnP kikapcsolva, távoli elérés kikapcsolva");
  assert.equal(clean.findings.length, 0);
  assert.equal(clean.score, 100);
});

test("csatornajavaslat és ismeretlen LAN-eszköz auto-trust nélkül", () => {
  const ch = channelRecommendation([
    { channel: 1, rssi: -40 }, { channel: 6, rssi: -45 }, { channel: 3, rssi: -50 },
  ]);
  assert.equal(ch.best, 11);
  const u = unknownDevices(
    [{ mac: "AA:BB:CC:00:00:01", name: "Pi" }, { mac: "AA:BB:CC:00:00:02", name: "?" }],
    ["aa:bb:cc:00:00:01"]);
  assert.equal(u.unknown.length, 1);
  assert.equal(u.autoTrusted, false);
  assert.match(u.alert, /Nem jelöltem megbízhatónak/);
});

test("kalibrálás: offset korláttal, lépésenként, visszaállítással", () => {
  const c = calibrationOffset({ thermostat: 21, external: 23.5 });
  assert.equal(c.targetOffset, 2.5);
  assert.equal(c.nextOffset, 0.5); // egy lépés max 0.5
  assert.equal(c.applied, false);
  assert.equal(c.rollback.restoreOffset, 0);
  const capped = calibrationOffset({ thermostat: 18, external: 24, currentOffset: 2.8 });
  assert.equal(capped.capped, true);
  assert.equal(capped.targetOffset, 3);
  assert.equal(capped.nextOffset, 3);
});

test("harmatpont/penész, komfort, fagy", () => {
  const d = dewPoint(22, 60);
  assert.ok(Math.abs(d.dewPointC - 13.9) < 0.3, d.dewPointC);
  assert.equal(dewPoint(22, 80).moldRisk, "magas");
  assert.ok(comfortScore({ tempC: 21.5, humidityPct: 45 }).score >= 90);
  assert.ok(comfortScore({ tempC: 16, humidityPct: 80 }).score < 50);
  assert.equal(frostRisk(4).level, "kritikus");
  assert.equal(frostRisk(21).level, "rendben");
});

test("riasztás prioritás, spam-összevonás, csendes időszak", () => {
  const alerts = [
    { id: "1", title: "Füst riasztás", t: "2026-12-27T02:00:00" },
    { id: "2", title: "Elem alacsony", t: "2026-12-27T02:05:00" },
    { id: "3", title: "Elem alacsony", t: "2026-12-27T02:10:00" },
    { id: "4", title: "Elem alacsony", t: "2026-12-27T02:15:00" },
  ];
  const deduped = dedupeAlerts(alerts);
  assert.equal(deduped[0].priority, "kritikus");
  assert.equal(deduped.find((a) => a.title === "Elem alacsony").count, 3);
  const night = notificationBatch(alerts, 2);
  assert.equal(night.quiet, true);
  assert.equal(night.sendNow.length, 1); // csak kritikus megy ki éjjel
  assert.equal(night.deferred.length, 1);
});

test("karbantartási ütemezés számítás", () => {
  const m = maintenanceSchedule([
    { name: "szűrőcsere", intervalDays: 90, lastDone: "2026-09-01" },
    { name: "szenzortisztítás", intervalDays: 30, lastDone: "2026-12-20" },
    { name: "ismeretlen", intervalDays: 30 },
  ], "2026-12-27T00:00:00Z");
  assert.equal(m[0].name, "szűrőcsere");
  assert.ok(m[0].overdueDays > 0);
  assert.match(m[0].status, /lejárt/);
  assert.equal(m.find((x) => x.name === "ismeretlen").nextDue, null);
});

test("eszközleltár összefűzés és heti jelentés", () => {
  const inv = deviceInventory([
    [{ name: "Pi", mac: "aa:01", room: "nappali", source: "lan", online: true }],
    [{ name: "Pi", mac: "aa:01", ip: "192.168.1.138", source: "router" },
     { name: "HA", mac: "aa:02", room: "nappali", source: "ha", online: false }],
  ]);
  assert.equal(inv.total, 2);
  assert.deepEqual(inv.offline, ["HA"]);
  assert.equal(inv.devices.find((d) => d.name === "Pi").ip, "192.168.1.138");
  assert.match(weeklyReport({ haHealthPct: 90, unavailable: 3, routerScore: 70 }),
    /Heti otthoni jelentés/);
});

test("kapuk őszinték: frissítés/forgalom/voice nem állít végrehajtást", () => {
  const u = updatePlan({ name: "FordPass", backupOk: false });
  assert.equal(u.executed, false);
  assert.equal(u.ready, false);
  assert.match(trafficReport(null).note, /nem találok ki/);
  assert.equal(voiceCommandParse("zárd be az ajtót").allowed, false);
  assert.equal(voiceCommandParse("fűtés 22 fok").allowed, true);
  const diff = configDiff({ wps: "on", password: "titok1" }, { wps: "off", password: "titok2" });
  assert.ok(!JSON.stringify(diff).includes("titok1"));
  assert.equal(leavingChecklist({ openLocks: ["bejárati"] }).ok, false);
  assert.equal(electricityForecast({ prevReading: 1000, reading: 1200, pricePerKwh: 40 })
    .estimateFt, 8000);
});

test("magyar parancsok handleRound500a", () => {
  assert.match(handleRound500a("kalibrálás számítás 21 23.5"), /Cél-offset 2.5/);
  assert.match(handleRound500a("harmatpont 22 60"), /Harmatpont.*13\./);
  assert.match(handleRound500a("router audit WPS bekapcsolva, port 23 nyitva"), /Router audit/);
  assert.match(handleRound500a("ha egészség", { entities: [
    { entity_id: "sensor.a", state: "unavailable", integration: "tuya" }] }), /HA egészség/);
  assert.match(handleRound500a("ha egészség"), /nincs entitás-adat/);
  assert.match(handleRound500a("lefedettség"), /implemented/);
  assert.equal(handleRound500a("mi a főváros?"), null);
  assert.equal(handleRound500a(""), null);
});
