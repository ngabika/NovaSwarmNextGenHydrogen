// 0.9.19: Google naptár/email, hang/kép, fájlkezelő, HA javaslatok,
// router elemzés őszinte hiba, biztonsági jelentés, időjárás/közlekedés.
// Gábor kérése 2026-12-26: „Mehet mind, építsd be őket”.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const __isoDir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0919-"));
process.env.NOVASWARM_DATA_DIR = path.join(__isoDir, "data");
process.env.NOVASWARM_CONFIG = path.join(__isoDir, "config.json");
const srv = await import("../dist/server/index.js");
const plus = await import("../dist/server/system/plus.js");
const phase5b = await import("../dist/server/system/phase5b.js");

test("verzió 0.9.41", () => assert.equal(srv.VERSION, "0.9.41"));

test("időjárás Open-Meteo mock válasszal, forrásjelöléssel", async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({
    current: { time: "2026-12-27T07:00", temperature_2m: 2,
      apparent_temperature: 0, relative_humidity_2m: 80,
      weather_code: 3, wind_speed_10m: 10, precipitation: 0 },
    daily: { time: ["2026-12-27", "2026-12-28", "2026-12-29"],
      weather_code: [3, 61, 0], temperature_2m_max: [5, 6, 4],
      temperature_2m_min: [0, 1, -1],
      precipitation_probability_max: [10, 70, 0],
      sunrise: ["2026-12-27T07:30"], sunset: ["2026-12-27T16:00"] },
  }) });
  const text = await plus.weatherText("Budapest Újpest", fetchImpl);
  assert.match(text, /Open-Meteo/);
  assert.match(text, /2 °C/);
  assert.match(text, /borult/);
  assert.match(text, /Holnap: gyenge eső/);
});

test("közlekedés keresésből, forrásjelöléssel, nem kitalált menetrend", async () => {
  const text = await plus.transitText(async () => "BKK találat szöveg");
  assert.match(text, /webkeresés/);
  assert.match(text, /BKK találat/);
});

test("biztonsági jelentés: portok, érzékeny port jelzés", () => {
  const ports = plus.parseListeningPorts(
    "tcp LISTEN 0 4096 0.0.0.0:3000 0.0.0.0:*\n" +
    "tcp LISTEN 0 4096 127.0.0.1:11434 0.0.0.0:*\n" +
    "tcp LISTEN 0 4096 0.0.0.0:23 0.0.0.0:*");
  assert.equal(ports.length, 3);
  const text = plus.formatSecurityReport({ ports,
    lanHosts: [{ ip: "192.168.1.88", mac: "aa:bb", openPorts: [8123] }],
    findings: ["teszt megállapítás"], at: "2026-12-27" });
  assert.match(text, /Biztonsági jelentés/);
  assert.match(text, /Telnet/);
  assert.match(text, /192\.168\.1\.88/);
  assert.match(text, /nem módosítottam/);
});

test("HA javaslatok: elérhetetlen, akku, bekapcsolt, frissítés", () => {
  const states = [
    { entity_id: "sensor.x", state: "unavailable", attributes: {} },
    { entity_id: "sensor.batt", state: "10",
      attributes: { device_class: "battery", friendly_name: "Növény" } },
    { entity_id: "light.konyha", state: "on",
      attributes: { friendly_name: "Konyha" } },
    { entity_id: "update.ha", state: "on",
      attributes: { installed_version: "1", latest_version: "2" } },
  ];
  const list = plus.haSuggestions(states);
  assert.ok(list.length >= 4);
  const off = list.find((s) => s.action);
  assert.equal(off.action.entityId, "light.konyha");
  assert.match(plus.haSuggestionsText(states), /jóváhagyással/);
});

test("fájlkezelő: lista, írás, olvasás, törlés, titok és kilépés blokk", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nsfiles-"));
  fs.writeFileSync(path.join(root, ".env"), "SECRET=1");
  fs.writeFileSync(path.join(root, "jegyzet.txt"), "szia");
  const list = plus.listHomeFiles("", root);
  assert.ok(list.entries.some((e) => e.name === "jegyzet.txt"));
  assert.ok(!list.entries.some((e) => e.name === ".env"));
  assert.equal(plus.readHomeTextFile("jegyzet.txt", root), "szia");
  assert.throws(() => plus.readHomeTextFile(".env", root), /titokfájl/);
  assert.throws(() => plus.resolveHomePath("../etc/passwd", root),
    /kívülre/);
  plus.writeHomeFile("al/uj.txt", Buffer.from("adat"), root);
  assert.equal(plus.readHomeTextFile("al/uj.txt", root), "adat");
  assert.equal(plus.deleteHomeFile("al/uj.txt", root), "al/uj.txt");
  assert.throws(() => plus.writeHomeFile(".env", Buffer.from("x"), root),
    /titokfájl/);
});

test("hang/kép kulcs nélkül őszinte korlát, mock Gemini válasszal működik", async () => {
  const noKey = await plus.transcribeAudio({}, Buffer.from("x"));
  assert.match(noKey, /Nincs Gemini kulcs/);
  const fetchImpl = async (url, opts) => {
    assert.match(String(url), /generateContent/);
    const body = JSON.parse(opts.body);
    assert.ok(body.contents[0].parts[1].inlineData.data);
    return { ok: true, json: async () => ({ candidates: [{ content: {
      parts: [{ text: "átirat kész" }] } }] }) };
  };
  const text = await plus.transcribeAudio(
    { geminiKey: "teszt", geminiModel: "gemini-2.5-flash" },
    Buffer.from("hang"), "audio/ogg", fetchImpl);
  assert.equal(text, "átirat kész");
  const img = await plus.describeImage(
    { geminiKey: "teszt" }, Buffer.from("kep"), "image/jpeg", "",
    fetchImpl);
  assert.equal(img, "átirat kész");
});

test("Google naptár: teljes scope, felvétel parse, bekötés nélkül őszinte", async () => {
  assert.equal(phase5b.GOOGLE_SERVICES.calendar.scope, "https://www.googleapis.com/auth/calendar");
  const ev = plus.parseCalendarAdd(
    "vedd fel a naptárba: holnap 9-kor fogorvos",
    new Date("2026-12-26T22:00:00"));
  assert.equal(ev.summary, "fogorvos");
  assert.match(ev.start, /2026-12-27/);
  const noConn = await plus.googleCalendarAdd({}, ev);
  assert.match(noConn, /nincs bekötve/);
  const list = await plus.googleCalendarEvents({});
  assert.match(list, /nincs bekötve/);
});

test("Google naptár esemény felvétel mock API-val", async () => {
  const cfg = { googleAccessToken: "tok",
    googleTokenExpiresAt: new Date(Date.now() + 3600000).toISOString() };
  const fetchImpl = async (url, opts) => {
    assert.match(String(url), /calendars\/primary\/events/);
    assert.equal(opts.method, "POST");
    return { ok: true, json: async () => ({ id: "ev1" }) };
  };
  const text = await plus.googleCalendarAdd(cfg,
    { summary: "teszt", start: "2026-12-27T08:00:00.000Z",
      end: "2026-12-27T09:00:00.000Z" }, fetchImpl);
  assert.match(text, /Esemény felvéve/);
});

test("deterministic magyar utak: fájlok, naptár bekötés nélkül", async () => {
  const files = await srv.handleMessage("fájlok", "web");
  assert.match(files, /📁/);
  const cal = await srv.handleMessage("naptár események", "web");
  assert.match(cal, /naptár|Naptár/);
});
