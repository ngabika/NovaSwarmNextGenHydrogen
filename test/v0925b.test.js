// 0.9.25b: phase3/features/plus hibajavítások regressziós tesztjei.
// Minden külső hívás mock fetch — éles HA/router/Google/Gemini nincs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const p3 = await import("../dist/server/system/phase3.js");
const feat = await import("../dist/server/system/features.js");
const plus = await import("../dist/server/system/plus.js");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ns0925b-"));
let cfg;
function setup(over = {}) {
  cfg = { haUrl: "http://192.168.1.88:8123", haToken: "fixture-token",
    routerType: "sagemcom", routerHost: "192.168.1.1",
    routerUser: "admin", routerPassword: "fixture-pw",
    lanWatchEnabled: true, lanTrusted: [], lanAlerted: [],
    lanDevices: [], lockdown: false, ...over };
  p3.initPhase3({ cfg, audit: () => {}, saveCfg: () => {},
    DATA: over.DATA || tmp(),
    telegramSend: async () => true, fetchImpl: over.fetchImpl });
  return cfg;
}
const jsonRes = (data, ok = true, status = 200) => ({
  ok, status, headers: new Headers(),
  json: async () => data, text: async () => JSON.stringify(data) });

// ---------- phase3: LAN host / HA ----------
test("isLanHost: záró pont és host:port érvényes, publikus port nem", () => {
  assert.equal(p3.isLanHost("localhost."), true);
  assert.equal(p3.isLanHost("router.local."), true);
  assert.equal(p3.isLanHost("192.168.1.1:8080"), true);
  assert.equal(p3.isLanHost("[fd00::1]:8080"), true);
  assert.equal(p3.isLanHost("192.168.1.1:99999"), false);
  assert.equal(p3.isLanHost("192.168.1.1:abc"), false);
  assert.equal(p3.isLanHost("example.com:80"), false);
  assert.equal(p3.isLanHost("8.8.8.8:53"), false);
});

test("HA: tárgyragos név (lámpát) talál, hibás állapot nem dob", () => {
  const states = [
    { entity_id: "light.szoba", state: "off",
      attributes: { friendly_name: "Szoba lámpa" } },
    { state: "on", attributes: {} }, // entity_id nélküli hibás sor
  ];
  const r = p3.resolveHaEntity(states, "szoba lámpát");
  assert.equal(r.entity?.entity_id, "light.szoba");
  assert.match(p3.formatHaList(states, "Light."), /light\.szoba/);
  assert.match(p3.formatHaList(states, "switch"), /0 db/);
});

test("HA kapcsolás: sikertelen readback nem állít sikert", async () => {
  setup({ fetchImpl: async (url) => {
    if (url.endsWith("/api/states"))
      return jsonRes([{ entity_id: "switch.konyha", state: "off",
        attributes: {} }]);
    if (url.includes("/api/services/")) return jsonRes([]);
    return jsonRes({}, false, 500); // readback hiba
  } });
  const r = await p3.haSwitch("switch.konyha", true);
  assert.match(r, /visszaolvasás nem sikerült/);
  assert.doesNotMatch(r, /kapcsolva BE/);
});

// ---------- phase3: router ----------
test("router írás őr: üres/DNS/jelszó/tűzfal tiltott, preset/wlan nem", () => {
  setup();
  assert.ok(p3.validateRouterWrite(""));
  assert.ok(p3.validateRouterWrite("dns change"));
  assert.ok(p3.validateRouterWrite("admin password change"));
  assert.ok(p3.validateRouterWrite("firewall disable"));
  assert.ok(p3.validateRouterWrite("upnp enable"));
  assert.equal(p3.validateRouterWrite("apply preset wifi"), null);
  assert.equal(p3.validateRouterWrite("wlan channel 11"), null);
  assert.equal(p3.validateRouterWrite("wifi csatorna"), null);
});

test("router redaktálás: WPAKey/SecurityKey/WEPKey sem szivárog", () => {
  const out = p3.redactRouterData({ WPAKey: "titok1",
    SecurityKey: "titok2", WEPKey: "titok3", SSID: "GRL" });
  assert.equal(out.WPAKey, "[redaktálva]");
  assert.equal(out.SecurityKey, "[redaktálva]");
  assert.equal(out.WEPKey, "[redaktálva]");
  assert.equal(out.SSID, "GRL");
});

test("router javaslat: Supported-mező és WPS mód önmagában nem riaszt", () => {
  const quiet = p3.routerRecommendations(
    "UPnPSupported=true\nAutoChannelSupported=true\n" +
    "EncryptionModesSupported=TKIP,AES\n" +
    "WPSEnabled=false\nWPSMode=PushButton").join("\n");
  assert.doesNotMatch(quiet, /P1|P2/);
  const loud = p3.routerRecommendations(
    "UPnP.Enable=true\nWPS.Enable=true\n" +
    "WPS.ConfigMethodsEnabled=PushButton\n" +
    "Security.EncryptionMode=AES+TKIP").join("\n");
  assert.match(loud, /P1 UPnP/);
  assert.match(loud, /P1 WPS/);
  assert.match(loud, /P1 Titkosítás: TKIP/);
});

test("flattenRouterBranch: lapos sokmezős ág is korlátozott", () => {
  const big = {};
  for (let i = 0; i < 5000; i++) big["Enable" + i] = true;
  const rows = p3.flattenRouterBranch(big);
  assert.ok(rows.length <= 221, `rows=${rows.length}`);
});

test("őrzött router írás: sikertelen restore őszintén jelentve", async () => {
  setup();
  const r = await p3.guardedRouterWrite("wifi csatorna",
    async () => { throw new Error("apply hiba"); },
    async () => ({ v: 1 }),
    async () => { throw new Error("restore hiba"); });
  assert.equal(r.ok, false);
  assert.equal(r.restored, false);
  assert.match(r.error, /VISSZAÁLLÍTÁS IS SIKERTELEN/);
});

test("fetchWithRetry: érvénytelen retries és friss signal próbánként", async () => {
  setup();
  let calls = 0;
  const signals = [];
  const flaky = async (url, opts) => {
    calls++; signals.push(opts.signal);
    if (calls < 3) {
      const e = new Error("refused");
      e.cause = { code: "ECONNREFUSED" };
      throw e;
    }
    return { ok: true };
  };
  const r = await p3.fetchWithRetry("http://192.168.1.1/",
    { signalFactory: () => AbortSignal.timeout(5000) },
    { retries: Number.NaN, sleep: async () => {}, fetchImpl: flaky });
  assert.equal(r.ok, true);
  assert.equal(calls, 3);
  assert.equal(new Set(signals).size, 3); // próbánként friss signal
  await assert.rejects(
    p3.fetchWithRetry("http://192.168.1.1/", {},
      { retries: -1, sleep: async () => {},
        fetchImpl: async () => { throw new Error("egyszer"); } }),
    /egyszer/);
});

test("Sagemcom több ág: extra akció nem tolja el az xpath-hozzárendelést",
  async () => {
    setup();
    const fetchImpl = async (url, opts) => {
      const payload = JSON.parse(decodeURIComponent(opts.body.slice(4)));
      const act = payload.request.actions[0];
      if (act.method === "logIn")
        return jsonRes({ reply: {
          error: { code: 16777239, description: "XMO_NO_ERR" },
          auth: { token: "jwt" },
          actions: [{ callbacks: [{ parameters:
            { id: 42, nonce: "n" } }] }] } });
      if (act.method === "logOut")
        return jsonRes({ reply: {
          error: { code: 16777239, description: "XMO_NO_ERR" },
          actions: [] } });
      // Minden getValue két akciót ad vissza: a sajátját és egy idegent.
      return jsonRes({ reply: {
        error: { code: 16777239, description: "XMO_NO_ERR" },
        actions: [
          { id: act.id, callbacks: [{ parameters:
            { value: { xpath: act.xpath } } }] },
          { id: 999, callbacks: [{ parameters:
            { value: { xpath: "IDEgen" } } }] },
        ] } });
    };
    const data = await p3.sagemcomSession("192.168.1.1", "admin", "pw",
      [{ id: 0, method: "getValue", xpath: "Device/DeviceInfo" },
       { id: 1, method: "getValue", xpath: "Device/WiFi/Radios" }],
      { fetchImpl });
    const acts = data.reply.actions;
    assert.equal(acts.length, 2);
    assert.equal(acts[0].callbacks[0].parameters.value.xpath,
      "Device/DeviceInfo");
    assert.equal(acts[1].callbacks[0].parameters.value.xpath,
      "Device/WiFi/Radios");
  });

test("router pillanatkép: üres elemzés nem írja felül a jót", async () => {
  const dir = tmp();
  const snap = path.join(dir, "router-snapshot.json");
  const original = JSON.stringify({ at: "korábbi", rows: ["x=1"] });
  fs.writeFileSync(snap, original);
  setup({ DATA: dir, fetchImpl: async (url, opts) => {
    const payload = JSON.parse(decodeURIComponent(opts.body.slice(4)));
    const act = payload.request.actions[0];
    if (act.method === "logIn")
      return jsonRes({ reply: {
        error: { code: 16777239, description: "XMO_NO_ERR" },
        auth: { token: "jwt" },
        actions: [{ callbacks: [{ parameters:
          { id: 42, nonce: "n" } }] }] } });
    if (act.method === "logOut")
      return jsonRes({ reply: {
        error: { code: 16777239, description: "XMO_NO_ERR" },
        actions: [] } });
    return jsonRes({ reply: {
      error: { code: 16777239, description: "XMO_NO_ERR" },
      actions: [{ id: act.id,
        error: { description: "XMO_UNKNOWN_PATH_ERR" },
        callbacks: [] }] } });
  } });
  const out = await p3.routerAnalyze();
  assert.match(out, /korábbi pillanatképet megtartottam/);
  assert.equal(fs.readFileSync(snap, "utf8"), original);
});

// ---------- phase3: LAN + beállítások ----------
test("ARP: érvénytelen IP kiszűrve, MAC dedup; kötőjeles trusted ismert",
  () => {
    const arp = "999.999.1.1 0x1 0x2 aa:bb:cc:dd:ee:01 * eth0\n" +
      "192.168.1.5 0x1 0x2 aa:bb:cc:dd:ee:01 * eth0\n" +
      "192.168.1.6 0x1 0x2 aa:bb:cc:dd:ee:01 * eth0\n";
    assert.deepEqual(p3.parseArp(arp),
      [{ ip: "192.168.1.5", mac: "aa:bb:cc:dd:ee:01" }]);
    assert.deepEqual(
      p3.lanNewDevices([{ mac: "aa:bb:cc:dd:ee:01", ip: "192.168.1.5" }],
        ["AA-BB-CC-DD-EE-01"], []), []);
  });

test("beállítások: típus-hiba atomi, érvénytelen típus/MAC hiba, null töröl",
  () => {
    setup();
    const before = cfg.haUrl;
    const bad = p3.applyPhase3Settings(
      { haUrl: "http://192.168.1.99:8123", haToken: { x: 1 } });
    assert.ok(bad.error);
    assert.equal(cfg.haUrl, before); // mutáció nem történt
    assert.equal(cfg.haToken, "fixture-token");
    assert.ok(p3.applyPhase3Settings({ routerType: "rossz" }).error);
    assert.ok(p3.applyPhase3Settings({ lanTrust: ["nem-mac"] }).error);
    const cleared = p3.applyPhase3Settings(
      { haToken: null, routerPassword: null });
    assert.equal(cfg.haToken, "");
    assert.equal(cfg.routerPassword, "");
    assert.ok(cleared.changed.some((c) => c.includes("törölve")));
    // Üres string továbbra is „nem változik” (felület minden mentéskor küldi).
    p3.applyPhase3Settings({ haToken: "új-token" });
    p3.applyPhase3Settings({ haToken: "" });
    assert.equal(cfg.haToken, "új-token");
  });

// ---------- features: emlékeztető / fájlkeresés ----------
test("emlékeztető: tárgy nélküli idő nem gyárt „kor”/„30” szöveget", () => {
  const now = new Date("2026-12-27T10:00:00");
  assert.equal(feat.parseReminder("emlékeztess holnap 9-kor", now), null);
  assert.equal(feat.parseReminder("emlékeztess 9:30", now), null);
  const ok = feat.parseReminder(
    "emlékeztess holnap 9-kor hogy hívjam fel anyát", now);
  assert.equal(ok.text, "hívjam fel anyát");
  assert.equal(new Date(ok.at).getHours(), 9);
  const ok2 = feat.parseReminder("emlékeztess 20 perc múlva a sütőre", now);
  assert.equal(ok2.text, "a sütőre");
});

test("fájlkeresés: .envrc/auth.json/config.yaml rejtett, ékezet tűrt", () => {
  const dir = tmp();
  for (const n of [".envrc", "auth.json", "config.yaml", "kubeconfig",
    "jelentés.pdf"])
    fs.writeFileSync(path.join(dir, n), "x");
  assert.match(feat.searchFiles("envrc", { root: dir }), /nincs találat/);
  assert.match(feat.searchFiles("auth", { root: dir }), /nincs találat/);
  assert.match(feat.searchFiles("config", { root: dir }), /nincs találat/);
  assert.match(feat.searchFiles("kubeconfig", { root: dir }),
    /nincs találat/);
  assert.match(feat.searchFiles("jelentes", { root: dir }), /jelentés\.pdf/);
});

// ---------- features: router aktivitás ----------
test("router aktivitás: JWT redaktálva, ismeretlen event nem szivárog", () => {
  assert.equal(
    feat.sanitizeRouterPath(
      "/reset/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturepart"),
    "/reset/[redacted]");
  const dir = tmp();
  const log = path.join(dir, "act.jsonl");
  const lines = [];
  for (let i = 0; i < 250; i++)
    lines.push(JSON.stringify({ at: "2026-12-27T07:00:00Z",
      method: "GET", path: "/gui/", status: 200, responseBytes: 10,
      event: i === 249 ? "token=SECRETVALUE" : "page" }));
  fs.writeFileSync(log, lines.join("\n"));
  const out = feat.routerActivityText(log, Number.NaN);
  assert.doesNotMatch(out, /SECRETVALUE/);
  assert.match(out, /utolsó 15 esemény/); // NaN limit nem „mind”
  assert.match(out, /vizsgáltam/); // ablak őszintén jelölve
});

// ---------- features: árfigyelés ----------
test("árfigyelés parse: tizedes vessző, számmal kezdődő név, SSRF tilos",
  () => {
    const a = feat.parsePriceWatch(
      "figyeld az árat: https://example.com/x 19,99 € teszt");
    assert.equal(a.target, 19.99);
    assert.equal(a.currency, "€");
    const b = feat.parsePriceWatch(
      "figyeld az árat: https://example.com/x 50000 2 db-os csomag");
    assert.equal(b.target, 50000);
    assert.equal(b.name, "2 db-os csomag");
    assert.equal(feat.parsePriceWatch(
      "figyeld az árat: http://169.254.169.254/latest 100 Ft x"), null);
    assert.equal(feat.parsePriceWatch(
      "figyeld az árat: http://192.168.1.88:8123/api 100 Ft x"), null);
    assert.equal(feat.isPublicPriceUrl("https://example.com/x"), true);
    assert.equal(feat.isPublicPriceUrl("https://user:pw@example.com/x"),
      false);
  });

test("árkinyerés: &nbsp;/&euro; entitás és $1,299.99 formátum", () => {
  assert.deepEqual(feat.extractPricePairs("<p>12&nbsp;990 Ft</p>"),
    [{ amount: 12990, currency: "Ft" }]);
  assert.deepEqual(feat.extractPricePairs("<p>19,99 &euro;</p>"),
    [{ amount: 19.99, currency: "€" }]);
  assert.deepEqual(feat.extractPricePairs("<p>$1,299.99</p>"),
    [{ amount: 1299.99, currency: "$" }]);
  assert.deepEqual(
    feat.extractPricePairs("1 299,99 Ft és €499").map((p) => p.amount),
    [1299.99, 499]);
});

test("árfigyelés tárolás/ellenőrzés: belső URL nem töltődik le", async () => {
  const dir = tmp();
  const rejected = feat.addPriceWatch(dir,
    { url: "http://192.168.1.88:8123/api/states", target: 100,
      currency: "Ft", name: "belső" });
  assert.match(rejected, /nem állítottam be/);
  assert.equal(feat.listPriceWatches(dir).length, 0);
  // Kézzel beírt belső URL ellenőrzéskor sem fetch-elődik.
  fs.writeFileSync(path.join(dir, "price-watches.json"), JSON.stringify([
    { id: "1", url: "http://192.168.1.88:8123/api/states", target: 100,
      currency: "Ft", name: "belső", addedAt: "x" },
    { id: "2", url: "https://example.com/x", target: 100,
      currency: "Ft", name: "átirányítós", addedAt: "x" },
    { id: "3", url: "https://example.com/y", target: 100,
      currency: "Ft", name: "óriás", addedAt: "x" },
  ]));
  const called = [];
  const out = await feat.checkPriceWatches(dir, async (url) => {
    called.push(String(url));
    if (String(url).endsWith("/x"))
      return { ok: true, status: 200,
        url: "http://192.168.1.88:8123/api/states",
        headers: new Headers(), text: async () => "<p>50 Ft</p>" };
    return { ok: true, status: 200, url: String(url),
      headers: new Headers({ "content-length": "9000000" }),
      text: async () => "<p>50 Ft</p>" };
  });
  assert.deepEqual(called,
    ["https://example.com/x", "https://example.com/y"]);
  assert.match(out, /SSRF-védelem/);
  assert.match(out, /átirányítás nem publikus/);
  assert.match(out, /túl nagy válasz/);
  assert.doesNotMatch(out, /CÉLÁR ALATT/);
});

test("HA riasztás-összegzés: frissítés-tételek is szerepelnek", () => {
  const out = feat.haAlertSummary(
    "Home Assistant: 2 elérhető frissítés (5 update entitásból):\n" +
    "- Core: 2026.12.2 → 2026.12.3\n- FordPass: 1 → 2\n" +
    "✅ Nincs elérhetetlen entitás.");
  assert.match(out, /Core: 2026\.12\.2/);
  assert.match(out, /FordPass/);
});

// ---------- plus: időjárás / biztonság / HA javaslat ----------
test("időjárás: hely időzónája, timeout signal, nincs undefined", async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push([String(url), opts]);
    if (String(url).includes("geocoding"))
      return { ok: true, json: async () => ({ results: [
        { name: "Tokyo", latitude: 35.6, longitude: 139.7,
          country: "Japan", timezone: "Asia/Tokyo" }] }) };
    return { ok: true, json: async () => ({
      current: { time: "2026-12-27T07:00", temperature_2m: 5 },
      daily: { time: ["2026-12-27"], weather_code: [0],
        temperature_2m_min: [0], temperature_2m_max: [9],
        precipitation_probability_max: [0],
        sunrise: ["2026-12-27T06:00"], sunset: ["2026-12-27T16:00"] },
    }) };
  };
  const text = await plus.weatherText("Tokyo", fetchImpl);
  assert.doesNotMatch(text, /undefined/);
  assert.match(text, /5 °C/);
  assert.ok(calls.every(([, o]) => o?.signal instanceof AbortSignal));
  assert.match(calls[1][0], /timezone=Asia%2FTokyo/);
});

test("biztonsági jelentés: üres portlista nem kap ✅-t", () => {
  const text = plus.formatSecurityReport(
    { ports: [], lanHosts: [], findings: [], at: "2026-12-27" });
  assert.match(text, /nem tudtam lekérdezni/);
  assert.doesNotMatch(text, /✅ Érzékeny port/);
});

test("HA javaslatok: kW egység, V-os akku nem %, hűtés nem fűtés", () => {
  const list = plus.haSuggestions([
    { entity_id: "sensor.power", state: "2",
      attributes: { device_class: "power",
        unit_of_measurement: "kW", friendly_name: "Fogyasztás" } },
    { entity_id: "sensor.battv", state: "3.9",
      attributes: { device_class: "battery",
        unit_of_measurement: "V" } },
    { entity_id: "climate.x", state: "cool",
      attributes: { temperature: 22, current_temperature: 25 } },
    { entity_id: "climate.y", state: "unknown", attributes: {} },
  ]);
  const titles = list.map((s) => s.title).join("\n");
  assert.match(titles, /Magas fogyasztás: Fogyasztás 2 kW/);
  assert.doesNotMatch(titles, /Alacsony akku/);
  assert.match(titles, /Hűtés aktív/);
  assert.doesNotMatch(titles, /climate\.y/);
});

// ---------- plus: fájlkezelő ----------
test("fájlkezelő: symlink mögötti titok nem olvasható/írható/listázható",
  () => {
    const root = tmp();
    fs.mkdirSync(path.join(root, ".ssh"));
    fs.writeFileSync(path.join(root, ".ssh", "id_rsa"), "PRIVATEKEY");
    fs.writeFileSync(path.join(root, ".ssh", "jegyzet.txt"), "x");
    fs.symlinkSync(path.join(root, ".ssh", "id_rsa"),
      path.join(root, "link.txt"));
    fs.symlinkSync(path.join(root, ".ssh"), path.join(root, "linkdir"));
    assert.throws(() => plus.readHomeTextFile("link.txt", root),
      /titokfájl/);
    assert.throws(() => plus.listHomeFiles("linkdir", root), /titokfájl/);
    assert.throws(
      () => plus.writeHomeFile("linkdir/uj.txt", Buffer.from("x"), root),
      /titokfájl/);
    assert.equal(fs.existsSync(path.join(root, ".ssh", "uj.txt")), false);
    assert.equal(plus.isSecretName(".envrc"), true);
    assert.equal(plus.isSecretName("auth.json"), true);
    assert.equal(plus.isSecretName(".git/config"), true);
    assert.equal(plus.isSecretName("config.yaml"), true);
    assert.equal(plus.isSecretName("jegyzet.txt"), false);
  });

test("fájlkezelő: rendezett lista csonkolás-jelzéssel, korlátos olvasás, 0600 írás",
  () => {
    const root = tmp();
    for (let i = 0; i < 305; i++)
      fs.writeFileSync(
        path.join(root, "f" + String(i).padStart(3, "0") + ".txt"), "x");
    const list = plus.listHomeFiles("", root);
    assert.equal(list.total, 305);
    assert.equal(list.truncated, true);
    assert.equal(list.entries[0].name, "f000.txt");
    assert.match(plus.fileListText("", root), /további 245 bejegyzés/);
    fs.writeFileSync(path.join(root, "nagy.txt"), "a".repeat(200000));
    const head = plus.readHomeTextFile("nagy.txt", root, 1024);
    assert.ok(head.length < 1200);
    assert.match(head, /csonkolva: 1024 \/ 200000/);
    plus.writeHomeFile("al/uj.txt", Buffer.from("adat"), root);
    assert.equal(plus.readHomeTextFile("al/uj.txt", root), "adat");
    assert.equal(
      fs.statSync(path.join(root, "al", "uj.txt")).mode & 0o777, 0o600);
  });

// ---------- plus: hang/kép + Google ----------
test("hang/kép: üres bemenet, modell-injekció és rossz MIME nem hív API-t",
  async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls++;
      return { ok: true, json: async () => ({ candidates: [
        { content: { parts: [{ text: "ok" }] } }] }) };
    };
    assert.match(await plus.transcribeAudio(
      { geminiKey: "k" }, Buffer.alloc(0), "audio/ogg", fetchImpl),
      /üres hangfájl/);
    assert.match(await plus.transcribeAudio(
      { geminiKey: "k", geminiModel: "../../evil?x=1" },
      Buffer.from("hang"), "audio/ogg", fetchImpl), /érvénytelen modellnév/);
    assert.match(await plus.describeImage(
      { geminiKey: "k" }, Buffer.from("kep"), "text/html", "", fetchImpl),
      /nem támogatott képformátum/);
    assert.equal(calls, 0);
  });

test("naptár parse: 2026-13-01 nem dob, cím nélküli idő null, csupasz óra ok",
  () => {
    const now = new Date("2026-12-27T10:00:00");
    assert.equal(plus.parseCalendarAdd(
      "naptárba: 2026-13-01 10:00 x", now), null);
    assert.equal(plus.parseCalendarAdd(
      "naptárba: 2026-02-31 10:00 x", now), null);
    assert.equal(plus.parseCalendarAdd("naptárba: holnap 9-kor", now),
      null);
    const bare = plus.parseCalendarAdd(
      "naptárba: holnap 9 fogorvos", now);
    assert.equal(bare.summary, "fogorvos");
    assert.equal(new Date(bare.start).getHours(), 9);
  });

test("Google naptár: tört limit, timeout signal, törölt esemény kiszűrve",
  async () => {
    const gcfg = { googleAccessToken: "tok",
      googleTokenExpiresAt: new Date(Date.now() + 3600000).toISOString() };
    let seenUrl = "", seenOpts = null;
    const text = await plus.googleCalendarEvents(gcfg, async (url, opts) => {
      seenUrl = String(url); seenOpts = opts;
      return { ok: true, json: async () => ({ items: [
        { summary: "törölt", status: "cancelled",
          start: { dateTime: "2026-12-28T09:00:00+01:00" } },
        { summary: "fogorvos\nrossz sor",
          start: { dateTime: "2026-12-28T10:00:00+01:00" } },
      ] }) };
    }, 10.5);
    assert.match(seenUrl, /maxResults=10(&|$)/);
    assert.ok(seenOpts.signal instanceof AbortSignal);
    assert.doesNotMatch(text, /törölt/);
    assert.match(text, /fogorvos rossz sor/);
    let addOpts = null;
    await plus.googleCalendarAdd(gcfg,
      { summary: "teszt", start: "2026-12-28T08:00:00.000Z",
        end: "2026-12-28T09:00:00.000Z" },
      async (url, opts) => {
        addOpts = opts;
        return { ok: true, json: async () => ({ id: "ev1" }) };
      });
    assert.ok(addOpts.signal instanceof AbortSignal);
  });
