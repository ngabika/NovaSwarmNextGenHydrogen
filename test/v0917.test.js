// 0.9.19: közös böngésző a WebUI-n belül. Gábor kérése 2026-12-26:
// „A böngészőt a webui-on keresztül lehessen elérni :)”
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");

test("verzió 0.9.23", async () => {
  const { VERSION } = await import("../dist/server/state/index.js");
  assert.equal(VERSION, "0.9.23");
});

test("WebUI: böngésző fül és panel beépítve", () => {
  const app = read("../src/App.tsx");
  assert.match(app, /import BrowserPanel/);
  assert.match(app, /"browser"/);
  assert.match(app, /nav\.browser/);
  assert.match(app, /tab === "browser" && <BrowserPanel \/>/);
  assert.match(app, /#browser/);
});

test("panel: élő kép, átvétel/visszaadás, kattintás, szöveg, görgetés", () => {
  const panel = read("../src/components/BrowserPanel.tsx");
  assert.match(panel, /\/api\/browser\/screenshot/);
  assert.match(panel, /\/api\/browser\/state/);
  assert.match(panel, /\/api\/browser\/control/);
  assert.match(panel, /controller: "human"/);
  assert.match(panel, /controller: "novaswarm"/);
  assert.match(panel, /type: "click"/);
  assert.match(panel, /type: "paste"/);
  assert.match(panel, /"Enter"/);
  assert.match(panel, /"Backspace"/);
  assert.match(panel, /type: "scroll"/);
  assert.match(panel, /\/api\/browser\/nav/);
});

test("szerver: /browser-live a WebUI böngésző fülére irányít", () => {
  const src = read("../server/index.ts");
  assert.match(src, /location", "\/#browser"/);
  assert.match(src, /encodeURIComponent\("\/#browser"\)/);
  assert.match(src, /app\.post\("\/api\/browser\/open"/);
  assert.doesNotMatch(src, /browserLiveHtml\(\)/);
});

test("i18n: böngésző kulcsok minden nyelven", () => {
  for (const lang of ["hu", "en", "de", "es", "fr", "it", "pt", "ru", "zh", "ja", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${lang}.json`));
    assert.ok(d["nav.browser"], lang);
    assert.ok(d["browser.take"], lang);
    assert.ok(d["browser.give"], lang);
  }
});
