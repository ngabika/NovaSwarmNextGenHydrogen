// 0.9.4-A UI tesztek: wizard/terminál/TTS/docs/org/kanban panelek a PAGE-ben,
// wizard API sorrend változatlan, kulcs nem jelenik meg, docs végpont elérhető.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns094a-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend-build"); // legacy PAGE teszt, build-sorrendtől függetlenül
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const ui = await import("../dist/server/routes/legacyUi.js");
const srv = await import("../dist/server/index.js");

test("UI modul: panelek, őszinte terminál-jelölés, TTS nyelvkövetés", () => {
  for (const id of ["panel-wizard", "panel-terminal", "panel-org",
    "panel-kanban", "panel-docs", "ttsBtn", "wizSteps", "termScreen",
    "termSessions", "docsSearch", "kanbanBody", "orgBody"])
    assert.ok(ui.phase5aHtml.includes(`id="${id}"`), id);
  assert.match(ui.phase5aHtml, /nem xterm\.js/); // őszinte határ, nem hazudik
  assert.match(ui.phase5aHtml, /\/api\/terminal\/ws/);
  assert.match(ui.phase5aHtml, /\/api\/phase4c\/docs/);
  assert.match(ui.phase5aScript, /speechSynthesis/);
  assert.match(ui.phase5aScript, /NS_BCP/);
  assert.match(ui.phase5aScript, /ar:'ar-SA'/); // 11 nyelv TTS-leképezése
  assert.match(ui.phase5aScript, /localStorage\.getItem\('ns-tts'\)/);
  assert.match(ui.phase5aCss, /@media\(max-width:760px\)/); // telefon
  assert.match(ui.phase5aCss, /kanban-grid\{grid-template-columns:1fr\}/);
  // Kliens-script szintaktikailag ép (szerver-sablonba ágyazva is).
  assert.doesNotThrow(() => new Function(ui.phase5aScript));
});

test("HTTP: oldal panelekkel, wizard sorrend + kulcs-titok, docs/terminal állapot", async () => {
  await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const j = async (p, body, cookie) => {
    const r = await fetch(base + p, { method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return [r, await r.json().catch(() => ({}))];
  };
  try {
    const page = await (await fetch(base + "/")).text();
    for (const needle of ["panel-wizard", "panel-terminal", "panel-org",
      "panel-kanban", "panel-docs", "ttsBtn", "nsSpeak", "Setup Wizard",
      "nem xterm.js", "Hang: KI"])
      assert.ok(page.includes(needle), needle);
    assert.ok(!page.includes("teszt-ui-kulcs"), "kulcs az oldalban");
    // Regresszió: a PAGE kliens-scriptje szintaktikailag ép (0.9.3-ban
    // a sablonbeli '\n' valódi sortörést adott és törte az egész scriptet).
    const script = page.match(/<script>([\s\S]*)<\/script>/)[1];
    assert.doesNotThrow(() => new Function(script));
    let [r, d] = await j("/api/wizard");
    assert.equal(r.status, 401); // auth fail-closed
    [r] = await j("/api/setup", { password: "teszt-jelszo-123" });
    assert.equal(r.status, 200);
    const cookie = r.headers.get("set-cookie").split(";")[0];
    // Sorrend változatlan: provider nyelv előtt tilos.
    [r, d] = await j("/api/wizard", { step: "provider", ollamaOnly: true }, cookie);
    assert.equal(r.status, 400); assert.match(d.error, /sorrend-kapu/);
    [r, d] = await j("/api/phase4a", null, cookie);
    assert.equal(d.locales.length, 11);
    assert.equal(d.archetypes.length, 4);
    assert.ok(Array.isArray(d.orgChart));
    [r, d] = await j("/api/wizard", { step: "language", language: "hu" }, cookie);
    assert.equal(r.status, 200);
    [r, d] = await j("/api/wizard",
      { step: "provider", provider: "gemini", apiKey: "teszt-ui-kulcs-123" }, cookie);
    assert.equal(r.status, 200);
    assert.ok(!JSON.stringify(d).includes("teszt-ui-kulcs"), "kulcs a válaszban");
    [r, d] = await j("/api/wizard", null, cookie);
    assert.equal(d.wizard.stepName, "telegram");
    assert.ok(!JSON.stringify(d).includes("teszt-ui-kulcs"));
    [r] = await j("/api/wizard", { step: "telegram", skip: true }, cookie);
    assert.equal(r.status, 200);
    [r, d] = await j("/api/wizard",
      { step: "intro", text: "Rendszergazda vagyok, Linux szervert üzemeltetek." }, cookie);
    assert.equal(d.wizard.recommendation.archetype, "sysadmin");
    [r] = await j("/api/wizard", { step: "firstAgent", archetype: "sysadmin" }, cookie);
    assert.equal(r.status, 200);
    [r, d] = await j("/api/wizard", { step: "hostGate", allow: false }, cookie);
    assert.equal(d.wizard.done, true);
    // Host kapu KI: terminál állapot őszintén inaktív, session nincs.
    [r, d] = await j("/api/phase4b/status", null, cookie);
    assert.equal(d.terminal.hostGateOpen, false);
    assert.deepEqual(d.terminal.sessions, []);
    // Öndokumentáció végpont elérhető (korábban chat-blokkban ragadt).
    [r, d] = await j("/api/phase4c/docs", null, cookie);
    assert.equal(r.status, 200);
    assert.ok(d.sections.length >= 5);
    assert.ok(d.sections.some((s) => s.id === "selfmod"));
    // Kanban vizuális adat + mozgatás valós API-n.
    [r, d] = await j("/api/kanban", { create: { title: "UI teszt kártya" } }, cookie);
    assert.equal(r.status, 200);
    const id = d.card.id;
    [r, d] = await j("/api/kanban", { move: { id, status: "done" } }, cookie);
    assert.equal(d.card.status, "done");
    [r, d] = await j("/api/phase4a", null, cookie);
    assert.equal(d.kanban.done.length, 1);
    assert.ok(d.orgChart.some((n) => n.technical)); // Felügyelő a fában
  } finally { srv.server.close(); }
});
