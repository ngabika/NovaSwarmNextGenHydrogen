// 0.9.16: router felületi aktivitás láthatósága. Gábor kérése
// 2026-12-26: „Meg tudod úgy csinálni, hogy a novaswarm is lássa hogy
// mit csinálok?” + „Lássa a jelszót is :)” — a jelszót nem naplózzuk,
// nem rögzítjük, csak belépési eseményt és metaadatot lát a NovaSwarm.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { routerActivityText, sanitizeRouterPath,
  isRouterActivityRequest } from "../dist/server/system/features.js";

function tmpLog(lines) {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ns0915-")),
    "router-activity.jsonl");
  fs.writeFileSync(p, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  return p;
}

test("router aktivitás: események jelentése, titokmezők eldobva", () => {
  const p = tmpLog([
    { at: "2026-12-26T18:40:00Z", method: "GET",
      path: "/2.1/gui/login/?token=SECRETVALUE", status: 200,
      responseBytes: 1234, event: "login_page",
      password: "SECRETVALUE", cookie: "SECRETVALUE" },
    { at: "2026-12-26T18:41:00Z", method: "POST",
      path: "/2.1/gui/login/", status: 302, responseBytes: 0,
      event: "login_attempt_ok_or_redirect", body: "password=SECRETVALUE" },
  ]);
  const out = routerActivityText(p);
  assert.match(out, /bejelentkező oldal megnyitva/);
  assert.match(out, /belépési kísérlet/);
  assert.match(out, /Belépési kísérletek: 1 db/);
  assert.doesNotMatch(out, /SECRETVALUE/);
  assert.match(out, /jelszó/);
});

test("router aktivitás: hiányzó napló őszinte válasz", () => {
  const out = routerActivityText("/nonexistent/router-activity.jsonl");
  assert.match(out, /még nincs napló/);
  assert.match(out, /Jelszót nem naplózok/);
});

test("sanitizeRouterPath: query és token-szegmens redaktálva", () => {
  assert.equal(sanitizeRouterPath("/gui/login/?a=b"), "/gui/login/");
  assert.equal(
    sanitizeRouterPath("/x/0123456789abcdef0123456789abcdef/y"),
    "/x/[redacted]/y");
});

test("isRouterActivityRequest magyar változatok", () => {
  assert.ok(isRouterActivityRequest("Mit csináltam a router felületén?"));
  assert.ok(isRouterActivityRequest("router aktivitás"));
  assert.ok(isRouterActivityRequest("/router-aktivitas"));
  assert.ok(isRouterActivityRequest("Láttad, mit csináltam a routeren?"));
  assert.ok(!isRouterActivityRequest("nézd meg a router beállításait"));
});

test("router-forward.py: csak metaadat, törzs/fejléc nem naplózva", () => {
  const src = fs.readFileSync(new URL("../scripts/router-forward.py",
    import.meta.url), "utf8");
  assert.match(src, /NEVER logged/);
  assert.doesNotMatch(src, /log_event\([^)]*body/);
  assert.match(src, /0o600/);
  assert.match(src, /clean_path/);
});

import { isBrowserRequest, formatSnapshot } from "../dist/server/system/browser.js";
test("böngésző kérés felismerés magyarul", () => {
  assert.equal(isBrowserRequest("nyisd meg a böngészőben: http://192.168.1.1/").action, "open");
  assert.equal(isBrowserRequest("mit látsz a böngészőben?").action, "read");
  assert.equal(isBrowserRequest("kattints a böngészőben: Bejelentkezés").action, "click");
  const f = isBrowserRequest("töltsd ki a böngészőben: username = admin");
  assert.equal(f.action, "fill"); assert.equal(f.field, "username");
  assert.equal(isBrowserRequest("nyisd meg a kaput"), null);
});
test("böngésző snapshot formázás", () => {
  const out = formatSnapshot({ title: "Login", url: "http://x/",
    text: "hello", links: ["A"], fields: [{ type: "password", name: "pw" }] });
  assert.match(out, /Cím: Login/); assert.match(out, /password:pw/);
});
test("böngésző: jelszómező kitöltése kódban tiltva", () => {
  const src = fs.readFileSync(new URL("../server/system/browser.ts",
    import.meta.url), "utf8");
  assert.match(src, /password-refused/);
  assert.match(src, /headless/);
});
import { browserLiveHtml, setBrowserController, browserController }
  from "../dist/server/system/browser.js";
test("közös böngésző: élő nézet átvétel/visszaadás gombokkal", () => {
  const html = browserLiveHtml();
  assert.match(html, /Átveszem az irányítást/);
  assert.match(html, /Visszaadom a NovaSwarmnak/);
  assert.match(html, /nem naplózódik/);
  assert.equal(setBrowserController("human"), "human");
  assert.equal(setBrowserController("novaswarm"), "novaswarm");
});
