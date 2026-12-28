import test from "node:test";
import assert from "node:assert/strict";
import { round51Deterministic, ROUND51_FEATURES }
  from "../dist/server/system/round51.js";
import { VERSION } from "../dist/server/state/index.js";

const cases = [
  ["egységár 1299 750 g", /1 732 Ft\/kg/],
  ["árfolyam 100 euró 405", /40 500 Ft/],
  ["infláció 100000 0% 3 év", /100 000 Ft/],
  ["órabér 3000 168", /504 000 Ft/],
  ["túlóra 3000 10 50", /45 000 Ft/],
  ["arányos szabadság 24 6", /12 nap/],
  ["munkaidő 8:00 16:30 szünet 30", /nettó 8 óra/],
  ["munkanap hozzáadás 2026-12-24 3", /2026-12-29/],
  ["hét száma 2026-12-27", /52\. hete/],
  ["hét napja 2026-12-27", /vasárnap/],
  ["év napja 2026-12-27", /361\. napja/],
  ["holdfázis 2026-12-27", /holdkor/],
  ["időzóna 12:00 +1 +9", /20:00/],
  ["recept 4 6 500", /750 egység/],
  ["sütő hőfok 180", /160 °C légkeveréses/],
  ["koffein 2 eszpresszó", /126 mg/],
  ["véralkohol 85 40 2", /ezrelék/],
  ["testzsír férfi 85 180 34", /23,1%/],
  ["ideális testsúly 180", /59,9–80,7 kg/],
  ["bmr férfi 85 180 34", /1 810 kcal/],
  ["napi kalória férfi 85 180 34 közepes", /2 489 kcal/],
  ["makró 2500", /fehérje 188 g/],
  ["futó tempó 10 50", /5:00 perc\/km/],
  ["tempó sebesség 5:00", /12 km\/h/],
  ["versenyidő 10 50 21,1", /1 óra 50 perc/],
  ["kerékpár áttétel 50 11 90", /54 km\/h/],
  ["gumi méret 205/55 R16", /631,9 mm/],
  ["hatótáv 50 6,5", /769 km/],
  ["töltési idő 58 11", /5 óra 52 perc/],
  ["napelem 5", /5 500 kWh\/év/],
  ["akku üzemidő 100 20", /4,3 óra/],
  ["led megtakarítás 60 9 4", /74,5 kWh/],
  ["fűtés költség 100", /1 055 kWh/],
  ["festék 40 2 10", /8 liter/],
  ["csempe 12 30 60", /74 darab/],
  ["beton 5 3 0,15", /2,25 m³/],
  ["öntözés 100 5", /500 liter/],
  ["medence 8 4 1,5", /48 000 liter/],
  ["nyomás 200 kpa", /2 bar/],
  ["nyomaték 200 nm", /147,5 lb-ft/],
  ["szög 90 fok", /1,5708 radián/],
  ["dms 47 33 36", /47,56/],
  ["iránytű 135", /délkelet/],
  ["szélhűtés -5 30", /-13 °C/],
  ["hőérzet 32 70", /40,4 °C/],
  ["harmatpont 25 60", /16,7 °C/],
  ["hangsebesség 20", /343,4 m\/s/],
  ["fényév 1", /9,46 billió km/],
  ["morse: szia", /\.\.\. --\.\. \.\. \.-/],
  ["caesar 3 abc xyz", /def abc/],
];

test("verzió 0.9.40", () => assert.equal(VERSION, "0.9.40"));
test("újabb 50 funkció lista", () => {
  assert.equal(ROUND51_FEATURES.length, 50);
  assert.match(round51Deterministic("újabb 50 funkció"), /50\. Caesar/);
});
for (const [cmd, re] of cases)
  test(`round51: ${cmd}`, () => assert.match(round51Deterministic(cmd) || "", re));
test("round51 hibás bemenet őszinte hiba", () => {
  assert.match(round51Deterministic("egységár 100 0"), /Hiányos/);
  assert.match(round51Deterministic("gumi méret rossz"), /Hiányos/);
  assert.equal(round51Deterministic("szia, hogy vagy"), null);
});
