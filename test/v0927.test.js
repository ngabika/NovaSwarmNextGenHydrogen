import test from "node:test";
import assert from "node:assert/strict";
import { round51Deterministic } from "../dist/server/system/round51.js";
import { round50Deterministic } from "../dist/server/system/round50.js";
import { expandSynonyms } from "../dist/server/memory/phase4c.js";
import { VERSION } from "../dist/server/state/index.js";

// 200 körös éles teszt (2026-12-27) talált hibái.
test("verzió 0.9.36", () => assert.equal(VERSION, "0.9.36"));
test("m2/m3 számjegye nem paraméter", () => {
  assert.match(round51Deterministic("fűtés költség 100 m3 gáz 120 ft/m3"), /12 000 Ft/);
  assert.match(round51Deterministic("festék 40 m2 2 réteg 10 m2/liter"), /8 liter/);
  assert.match(round51Deterministic("öntözés 100 m2 5 mm"), /500 liter/);
  assert.match(round51Deterministic("csempe 12 m2 30 60 cm 10% ráhagyás"), /74 darab/);
  assert.match(round50Deterministic("vízköltség 5000 liter 1000 ft/m3"), /5 000 Ft/);
});
test("szinonima bővítés kocsi->auto", () => {
  assert.ok(expandSynonyms(["kocsi"]).includes("auto"));
});
