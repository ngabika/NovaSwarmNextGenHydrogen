// 0.9.7-B: szerver által generált tartalom i18n (11 nyelv, srv.* kulcsok).
// Bizonyítja: hu alapértelmezés változatlan, de nyelven eltérő és helyes
// szerverüzenet jön státusz/docs/Telegram/auditor/hiba felületeken.
import { test, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v097b-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(tmp, "no-frontend");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.mkdirSync(process.env.NOVASWARM_DATA_DIR, { recursive: true });

const srv = await import("../dist/server/index.js");
const p4a = await import("../dist/server/agents/phase4a.js");
const p4c = await import("../dist/server/memory/phase4c.js");
const i18n = await import("../dist/server/i18n.js");
after(() => { srv.mcpStopAll(); srv.server.close?.(); });

test("státusz: hu alapértelmezés, de eltérő helyes szöveg (settings nyelv)", () => {
  srv.cfg.language = "hu";
  const hu = srv.statusText();
  assert.match(hu, /NovaSwarm 0\.9\.29 státusz \(deterministic, modellhívás nélkül\):/);
  assert.match(hu, /Memória: \d+ bejegyzés/);
  assert.match(hu, /Ágensek: \d+ \(\d+ aktív\) \+ Felügyelő \(technikai\) \| Nyelv: hu/);
  assert.match(hu, /Napi költséglimit: \$1\/nap BE/);
  srv.cfg.language = "de";
  const de = srv.statusText();
  assert.match(de, /NovaSwarm 0\.9\.29 Status \(deterministisch, ohne Modellaufruf\):/);
  assert.match(de, /Gedächtnis: \d+ Einträge/);
  assert.match(de, /Agenten: \d+ \(\d+ aktiv\) \+ Prüfer \(technisch\) \| Sprache: de/);
  assert.match(de, /Tägliches Kostenlimit: \$1\/Tag EIN/);
  assert.match(de, /Modelle \(0\.9\.29\):/);
  assert.notEqual(hu, de);
  srv.cfg.language = "hu";
});

test("docs/öndokumentáció + Telegram + auditor + hiba két nyelven", async () => {
  srv.cfg.language = "hu";
  const docsHu = p4c.selfDocumentation();
  assert.equal(docsHu.sections[0].title, "Vektor-memória és Obsidian");
  assert.match(docsHu.sections[4].body, /\/statusz — státusz/);
  const tgHu = await p4c.handleTelegramCommand("/modell", { cfg: srv.cfg });
  assert.match(tgHu, /Modellek \(élő beállítás, kulcs nélkül\):/);
  const auditHu = p4a.auditClaims([{ text: "Elmentettem.", evidence: [] }]);
  assert.match(auditHu[0].detail, /bizonyíték nélküli siker-állítás/);

  srv.cfg.language = "de";
  const docsDe = p4c.selfDocumentation();
  assert.equal(docsDe.sections[0].title, "Vektorgedächtnis und Obsidian");
  assert.match(docsDe.sections[4].body, /\/statusz — Status/);
  assert.notEqual(docsHu.sections[1].body, docsDe.sections[1].body);
  const tgDe = await p4c.handleTelegramCommand("/modell", { cfg: srv.cfg });
  assert.match(tgDe, /Modelle \(Live-Einstellung, ohne Schlüssel\):/);
  const auditDe = p4a.auditClaims([{ text: "Elmentettem.", evidence: [] }]);
  assert.match(auditDe[0].detail, /unbelegte Erfolgsbehauptung/);
  const helpDe = await srv.handleMessage("/help", "web");
  assert.match(helpDe, /Befehle \(ohne Modellaufruf\):/);
  assert.match(helpDe, /Agenten und Organigramm/);
  srv.cfg.language = "hu";
  const helpHu = await srv.handleMessage("/help", "web");
  assert.match(helpHu, /Parancsok \(modellhívás nélkül\):/);
});

test("fallback: ismeretlen nyelv -> magyar; placeholder helyettesítés", () => {
  assert.equal(i18n.st("xx", "srv.on"), "BE");
  assert.equal(i18n.st(undefined, "srv.memorySaved", { id: 7, text: "x" }),
    "Elmentettem a tartós memóriába (#7): x");
  assert.equal(i18n.st("de", "srv.memorySaved", { id: 7, text: "x" }),
    "Im Langzeitgedächtnis gespeichert (#7): x");
  // Mind a 11 nyelven van fordítás, nem a kulcs jön vissza.
  for (const lang of i18n.SERVER_LANGS)
    assert.notEqual(i18n.st(lang, "srv.status.title", { version: "0.9.7" }),
      "srv.status.title", lang);
});
