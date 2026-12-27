// 0.9.19: teljes értékű böngésző + árfigyelés/HA riasztás/napi ütemezés.
// Gábor kérése 2026-12-26: „Úgy működjön a böngésző rész mint neked
// teljeles mértékben. Jöhet közben a következő fejlesztés is :)”
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");

test("verzió 0.9.35", async () => {
  const { VERSION } = await import("../dist/server/state/index.js");
  assert.equal(VERSION, "0.9.35");
});

test("címmező: URL, IP, keresés", async () => {
  const { normalizeBrowserUrl } = await import("../dist/server/system/browser.js");
  assert.equal(normalizeBrowserUrl("https://example.com/x"), "https://example.com/x");
  assert.equal(normalizeBrowserUrl("192.168.1.1"), "http://192.168.1.1/");
  assert.equal(normalizeBrowserUrl("example.com"), "http://example.com/");
  assert.match(normalizeBrowserUrl("időjárás Budapest"), /duckduckgo\.com\/\?q=/);
});

test("böngésző kérések magyarul: fülek, navigáció, keresés az oldalon", async () => {
  const { isBrowserRequest } = await import("../dist/server/system/browser.js");
  assert.equal(isBrowserRequest("új fül a böngészőben: example.com").action, "newtab");
  assert.equal(isBrowserRequest("böngésző fülek").action, "tabs");
  assert.equal(isBrowserRequest("zárd be a 2. fület").action, "closetab");
  assert.equal(isBrowserRequest("válts a 1. fülre").action, "switchtab");
  assert.equal(isBrowserRequest("böngésző vissza").action, "back");
  assert.equal(isBrowserRequest("böngésző előre").action, "forward");
  assert.equal(isBrowserRequest("frissítsd az oldalt").action, "reload");
  assert.equal(isBrowserRequest("képernyőkép").action, "screenshot");
  assert.equal(isBrowserRequest("letöltések a böngészőben").action, "downloads");
  const f = isBrowserRequest("keresd meg az oldalon: Bejelentkezés");
  assert.equal(f.action, "find"); assert.equal(f.text, "Bejelentkezés");
});

test("böngésző eszközök és végpontok bekötve", () => {
  const src = read("../server/index.ts");
  for (const name of ["browser_tabs", "browser_new_tab", "browser_close_tab",
    "browser_switch_tab", "browser_navigate", "browser_find",
    "browser_screenshot_save", "browser_downloads",
    "price_watch_add", "price_watch_check", "ha_alerts"])
    assert.match(src, new RegExp(name), name);
  assert.match(src, /\/api\/browser\/nav/);
  assert.match(src, /\/api\/browser\/screenshot-save/);
  assert.match(src, /\/api\/browser\/downloads/);
});

test("panel: fülek, navigáció, dupla/jobb kattintás, húzás", () => {
  const panel = read("../src/components/BrowserPanel.tsx");
  for (const re of [/role="tablist"/, /action: "newtab"/, /action: "closetab"/,
    /action: "switchtab"/, /action: "back"/, /action: "forward"/,
    /action: "reload"/, /type: "dblclick"/, /type: "rightclick"/,
    /type: "drag"/, /type: "paste"/, /screenshot-save/, /browser\/downloads/])
    assert.match(panel, re);
});

test("árfigyelés: parse, árkinyerés, ellenőrzés mock fetch-csel", async () => {
  const { parsePriceWatch, extractPrices, addPriceWatch, checkPriceWatches,
    priceWatchListText } = await import("../dist/server/system/features.js");
  const p = parsePriceWatch("figyeld az árat: https://example.com/x 50 000 Ft teszt termék");
  assert.equal(p.target, 50000); assert.equal(p.currency, "Ft");
  assert.deepEqual(extractPrices("<p>Ár: 49 990 Ft</p><p>59.990 Ft</p>"),
    [49990, 59990]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns-pw-"));
  assert.match(addPriceWatch(dir, p), /Árfigyelés beállítva/);
  assert.match(priceWatchListText(dir), /teszt termék/);
  const out = await checkPriceWatches(dir, async () =>
    new Response("<html>49 990 Ft</html>", { status: 200 }));
  assert.match(out, /CÉLÁR ALATT/);
  const out2 = await checkPriceWatches(dir, async () =>
    new Response("<html>nincs ár</html>", { status: 200 }));
  assert.match(out2, /nem találtam árat/);
});

test("HA riasztás összegzés", async () => {
  const { haAlertSummary } = await import("../dist/server/system/features.js");
  assert.match(haAlertSummary("⚠️ Elérhetetlen: 2 db — x, y\n🪫 Alacsony akku (≤20%): szenzor 0%"),
    /riasztások/);
  assert.match(haAlertSummary("✅ Nincs elérhetetlen entitás.\nHome Assistant: nincs elérhető frissítés"),
    /nincs riasztás/);
});

test("napi összefoglaló/árfigyelés/riasztás ütemezhető", async () => {
  const { parseDailyCron } = await import("../dist/server/system/action.js");
  assert.equal(parseDailyCron("minden nap 7:30-kor küldj napi összefoglalót").action,
    "napi összefoglaló");
  assert.equal(parseDailyCron("minden nap 8-kor árfigyelés ellenőrzés").action,
    "árfigyelés ellenőrzés");
  assert.equal(parseDailyCron("minden nap 9-kor ha riasztások").action,
    "ha riasztások");
});

test("i18n: új böngésző kulcsok minden nyelven", () => {
  for (const lang of ["hu", "en", "de", "es", "fr", "it", "pt", "ru", "zh", "ja", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${lang}.json`));
    for (const k of ["browser.tabs", "browser.newTab", "browser.back",
      "browser.forward", "browser.addressPlaceholder",
      "browser.screenshotSave", "browser.downloads"])
      assert.ok(d[k], `${lang} ${k}`);
  }
});
