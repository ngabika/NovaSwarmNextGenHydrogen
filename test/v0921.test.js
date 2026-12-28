import test from "node:test";
import assert from "node:assert/strict";
import { round50Deterministic, ROUND50_FEATURES, parseHuNumber }
  from "../dist/server/system/round50.js";

const cases = [
  ["áfa bruttó 12700", /nettó 10 000 Ft/],
  ["áfa nettó 10000", /bruttó 12 700 Ft/],
  ["bmi 80 kg 180 cm", /24,7/],
  ["életkor 2000-01-01", /Életkor: \d+ év/],
  ["időtartam 150 perc", /2 óra 30 perc/],
  ["sebesség 90 km/h", /25 m\/s/],
  ["hőmérséklet 25 c", /77 °F/],
  ["hosszúság 5 km m", /5 000 m/],
  ["tömeg 2 kg g", /2 000 g/],
  ["térfogat 2 l ml", /2 000 ml/],
  ["terület 1 ha m2", /10 000 m2/],
  ["adatméret 2 gb mb", /2 000 mb/],
  ["guminyomás 2,4 bar", /34,8 psi/],
  ["teljesítmény 110 kw", /149,6 LE/],
  ["energiaköltség 250 kwh 70 ft", /17 500 Ft/],
  ["készülék költség 2000 w 3 óra 70 ft", /420 Ft/],
  ["vízköltség 5000 liter 1000", /5 000 Ft/],
  ["kalória séta 60 perc 80 kg", /280 kcal/],
  ["lépés 10000 80 kg", /7,5 km/],
  ["pulzuszóna 40 év", /108–126/],
  ["jelszó erősség: Abcdef123!xyz", /erős|kiváló|jó/],
  ["jelszó generálás 20", /Generált jelszó \(20/],
  ["uuid", /UUID: [0-9a-f-]{36}/],
  ["hash abc", /ba7816bf/],
  ["base64 kódolás: áb", /w6Fi/],
  ["base64 dekódolás: w6Fi", /áb/],
  ["url kódolás: á b", /%C3%A1%20b/],
  ["url dekódolás: %C3%A1%20b", /á b/],
  ['json: {"a":1}', /Érvényes JSON/],
  ["szöveg statisztika: Egy kettő három.", /3 szó/],
  ["szöveg fordítva: abc", /^cba$/],
  ["nagybetű: árvíz", /ÁRVÍZ/],
  ["kisbetű: ÁRVÍZ", /árvíz/],
  ["címbetű: nagy gábor", /Nagy Gábor/],
  ["ékezet nélkül: árvíztűrő", /arvizturo/],
  ["slug: Nagy Gábor teszt!", /nagy-gabor-teszt/],
  ["ip ellenőrzés: 192.168.1.1", /privát/],
  ["ip ellenőrzés: 999.1.1.1", /nem érvényes/],
  ["mac ellenőrzés: aa-bb-cc-dd-ee-ff", /AA:BB:CC:DD:EE:FF/],
  ["koordináta távolság 47.56 19.09 47.50 19.04", /km/],
  ["római 2026", /MMXXVI/],
  ["római MMXXVI", /= 2026/],
  ["számrendszer 255", /0xFF/],
  ["prím 97", /prímszám/],
  ["átlag 10 20 30", /átlag 20/],
  ["visszaszámlálás 2099-01-01", /még \d+ nap/],
  ["50 funkció", /50\. Visszaszámlálás/],
];
test("0.9.23: 50 funkció lista és parancsok", () => {
  assert.equal(ROUND50_FEATURES.length, 50);
  for (const [input, re] of cases) {
    const out = round50Deterministic(input);
    assert.ok(out !== null, `null: ${input}`);
    assert.match(out, re, `${input} -> ${out}`);
  }
});
test("0.9.23: magyar számformátum és hibás bemenet", () => {
  assert.equal(parseHuNumber("1.234,56"), 1234.56);
  assert.equal(parseHuNumber("6,5"), 6.5);
  assert.equal(parseHuNumber("abc"), null);
  assert.equal(round50Deterministic("hitel abc"), null); // 0.9.38: skillben
  // 0.9.40: ezek is skillben vannak, core nem válaszol rájuk
  for (const moved of ["útiköltség 300 km 6,5 650", "fogyasztás 420 km 27 liter",
    "vízbevitel 80 kg", "alvásciklus 23:00",
    "hány nap 2026-12-26 2027-01-01", "munkanapok 2026-12-21 2026-12-27"])
    assert.equal(round50Deterministic(moved), null, moved);
  assert.match(round50Deterministic("json: {hibás"), /Hibás JSON/);
  assert.equal(round50Deterministic("szia, hogy vagy"), null);
});

test("0.9.23 hibajavítások: ár, naptár, emlékeztető, fájl, HA, böngésző", async () => {
  const feat = await import("../dist/server/system/features.js");
  const plus = await import("../dist/server/system/plus.js");
  const phase3 = await import("../dist/server/system/phase3.js");
  const browser = await import("../dist/server/system/browser.js");
  const action = await import("../dist/server/system/action.js");
  // árfigyelés tizedes + pénznem
  assert.equal(feat.parsePriceWatch(
    "figyeld az árat https://x.hu/p 19.99 € Foo").target, 19.99);
  assert.deepEqual(feat.extractPricePairs("1 299,99 Ft és €499")
    .map((p) => p.amount), [1299.99, 499]);
  // naptár napszak + érvénytelen idő
  const ev = plus.parseCalendarAdd("naptárba: holnap délután 3-kor fogorvos",
    new Date("2026-12-26T10:00:00"));
  assert.equal(new Date(ev.start).getHours(), 15);
  assert.equal(plus.parseCalendarAdd("naptárba: holnap 25:99 fogorvos"), null);
  // emlékeztető napszak
  const rem = feat.parseReminder("emlékeztess holnap délután 3-kor a fogorvosra",
    new Date("2026-12-26T10:00:00"));
  assert.equal(new Date(rem.at).getHours(), 15);
  // fájlkezelő titok útvonalak
  assert.equal(plus.isSecretName(".ssh/authorized_keys"), true);
  assert.equal(plus.isSecretName("prod.env"), true);
  assert.equal(plus.isSecretName(".netrc"), true);
  assert.equal(plus.isSecretName("jegyzet.txt"), false);
  // LAN egyetlen címke nem LAN
  assert.equal(phase3.isLanHost("evil"), false);
  assert.equal(phase3.isLanHost("192.168.1.88"), true);
  // böngésző veszélyes séma + üres kattintás
  assert.match(browser.normalizeBrowserUrl("javascript:alert(1)"),
    /duckduckgo/);
  assert.match(await browser.browserClick("/tmp", ""), /üres kattintási cél/);
  assert.match(await browser.browserFill("/tmp", "", "x"), /üres mezőnév/);
  // webkeresés relevancia rövid szóval
  assert.equal(action.hitsRelevant("OTP ár",
    [{ title: "Időjárás holnap" }]), false);
  assert.equal(action.hitsRelevant("OTP ár",
    [{ title: "OTP részvény árfolyam" }]), true);
  // HA lista korlát
  assert.match(phase3.formatHaList([], "", -5), /0 db/);
});
