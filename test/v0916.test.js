// 0.9.16: /browser-live belépés nélkül bejelentkező felületre irányít.
// Gábor képernyőképe 2026-12-26: JSON {"error":"belépés szükséges"} jött
// bejelentkező oldal helyett.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("verzió 0.9.17", async () => {
  const { VERSION } = await import("../dist/server/state/index.js");
  assert.equal(VERSION, "0.9.17");
});

test("szerver: GET /browser-live belépés nélkül 302 a belépésre next-tel", () => {
  const src = fs.readFileSync(new URL("../server/index.ts", import.meta.url), "utf8");
  assert.match(src, /req\.method === "GET" && req\.path === "\/browser-live"/);
  assert.match(src, /location", "\/\?next=" \+ encodeURIComponent\("\/#browser"\)/);
  assert.match(src, /res\.status\(302\)/);
});

test("frontend: belépés után csak engedélyezett next útvonalra tér vissza", () => {
  const src = fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(src, /next === "\/browser-live" \|\| next === "\/#browser"/);
  assert.match(src, /setTab\("browser"\)/);
  assert.doesNotMatch(src, /location\.assign\(new URLSearchParams/);
});
