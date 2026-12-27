import test from "node:test";
import assert from "node:assert/strict";
import {
  PROPOSALS_501D, proposals501dSummary, quickStartGuide,
  architectureDiagram, threatModel, taskGuide, hardeningChecklist,
  apiDocs, devGuide, formatStructuredChangelog, validateChangelogEntry,
  supportPolicy, issueTemplate, prTemplate, contributorPath,
  demoModeDecision, roadmap, bilingualReleaseNotes, faqSearch,
  comparisonTable, initialFeedbackState, feedbackTransition,
  translatorCredits, usabilityTestPlan, evaluateUsability, handleRound501d,
} from "../dist/server/system/round501d.js";

// 461–480 javaslatok determinisztikus magja.
test("461 gyorsindítás: 5 perc, lépések, őszinte megjegyzés", () => {
  const g = quickStartGuide({ host: "192.168.1.50", port: 8080 });
  assert.equal(g.totalMinutes, 5);
  assert.equal(g.steps.length, 5);
  assert.match(g.text, /192\.168\.1\.50:8080/);
  assert.match(g.text, /Őszintén/);
  assert.match(quickStartGuide().text, /demómódban/);
});

test("462 architektúra mermaid bizalmi határokkal", () => {
  const d = architectureDiagram();
  assert.match(d.mermaid, /flowchart/);
  assert.match(d.mermaid, /bizalmi határ/);
  assert.match(d.mermaid, /vault/i);
  assert.match(d.text, /külső tartalom adat, nem utasítás/i);
});

test("463 fenyegetésmodell maradék kockázattal", () => {
  const m = threatModel();
  assert.ok(m.threats.length >= 8);
  assert.ok(m.highRisk.includes("T2"));
  assert.ok(m.threats.every((t) => t.mitigation && t.residual));
});

test("464 feladat útmutatók és ismeretlen téma", () => {
  assert.equal(taskGuide("router").found, true);
  assert.match(taskGuide("mentés").text, /visszaállítás/i);
  const unknown = taskGuide("űrhajó");
  assert.equal(unknown.found, false);
  assert.match(unknown.text, /Elérhető témák/);
});

test("465 keményítés: pontszám, hiány, adat nélkül nincs kitalált pont", () => {
  const empty = hardeningChecklist({});
  assert.equal(empty.grade, "nincs adat");
  assert.match(empty.text, /nem találok ki/);
  const r = hardeningChecklist({ strongPassword: true, vaultUsed: true,
    sandboxOn: false });
  assert.equal(r.score, 75);
  assert.equal(r.missing.length, 1);
  assert.ok(r.unknown.length > 0);
});

test("466 API doksi útvonal-listából, hibákkal", () => {
  const r = apiDocs([
    { method: "get", path: "/api/status", summary: "Állapot", auth: "none" },
    { method: "POST", path: "/api/approve", auth: "approval" },
    { method: "GET", path: "/api/status" },
    { method: "FETCH", path: "/api/x" },
    { method: "GET", path: "nincs-perjel" },
  ]);
  assert.equal(r.count, 2);
  assert.equal(r.problems.length, 3);
  assert.match(r.markdown, /\| GET \| `\/api\/status`/);
  assert.match(r.markdown, /approval/);
});

test("467 skill/MCP fejlesztői útmutató", () => {
  assert.match(devGuide("skill").text, /sandbox/i);
  assert.match(devGuide("mcp").text, /allowlist/i);
  assert.match(devGuide("mcp").text, /Titkot soha/);
});

test("468 strukturált changelog formázás és ellenőrzés", () => {
  const ok = formatStructuredChangelog({ version: "0.9.31",
    date: "2026-12-27", sections: { added: ["GYIK kereső"],
      fixed: ["Naplózási hiba"] } });
  assert.equal(ok.ok, true);
  assert.match(ok.markdown, /## 0\.9\.31 — 2026-12-27/);
  assert.match(ok.markdown, /### Újdonságok/);
  const bad = validateChangelogEntry({ version: "x", sections:
    { removed: ["Régi API"] }, breaking: true });
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.some((p) => /migrációs/.test(p)));
  assert.ok(bad.problems.some((p) => /semver/.test(p)));
  const withMigration = formatStructuredChangelog({ version: "1.0.0",
    sections: { removed: ["Régi API"] }, breaking: true,
    migration: ["Állj át az új API-ra"] });
  assert.equal(withMigration.ok, true);
  assert.match(withMigration.markdown, /### Migráció/);
});

test("469 támogatás/sebezhetőség: nincs SLA- és bounty-ígéret", () => {
  const t = supportPolicy().text;
  assert.match(t, /NE nyilvános issue-ban/);
  assert.match(t, /SLA nincs/);
  assert.match(t, /bug bounty.*nincs/);
});

test("470/471/472 issue, PR sablon és közreműködési út", () => {
  assert.match(issueTemplate("bug").markdown, /Reprodukálás/);
  assert.match(issueTemplate("feature").markdown, /Funkciókérés/);
  assert.match(issueTemplate("bug").markdown, /Titkot.*soha/);
  const pr = prTemplate();
  assert.ok(pr.checklist.length >= 6);
  assert.match(pr.markdown, /- \[ \] GitHub CI zöld/);
  const path = contributorPath();
  assert.equal(path.steps.length, 5);
  assert.match(path.text, /nem állítjuk késznek/);
});

test("473 demómód kulcs nélkül korlátozott, kulccsal teljes", () => {
  const demo = demoModeDecision({ hasApiKey: false });
  assert.equal(demo.mode, "demo");
  assert.ok(demo.blocked.some((b) => /Valódi AI-válasz/.test(b)));
  assert.match(demo.text, /DEMÓ/);
  assert.equal(demoModeDecision({ hasApiKey: true }).mode, "full");
});

test("474 roadmap dátumígéret nélkül, dátumra figyelmeztet", () => {
  const r = roadmap();
  assert.match(r.markdown, /dátumot szándékosan nem adunk/);
  assert.equal(r.warnings.length, 0);
  const dated = roadmap([{ title: "Kész 2027-03-01-re", horizon: "most" }]);
  assert.equal(dated.warnings.length, 1);
});

test("475 kétnyelvű kiadási jegyzet paritás-ellenőrzéssel", () => {
  const ok = bilingualReleaseNotes({ version: "0.9.31",
    hu: ["Új GYIK"], en: ["New FAQ"] });
  assert.equal(ok.parity, true);
  assert.match(ok.markdown, /## Magyar/);
  assert.match(ok.markdown, /## English/);
  const bad = bilingualReleaseNotes({ version: "0.9.31",
    hu: ["Egy", "Kettő"], en: ["One"] });
  assert.equal(bad.parity, false);
  assert.ok(bad.problems.some((p) => /eltér/.test(p)));
});

test("476 GYIK kereső ékezet nélkül is talál, nem talál ki választ", () => {
  const hit = faqSearch("nem valaszol a telegram");
  assert.ok(hit.results.length >= 1);
  assert.match(hit.text, /Telegram/);
  const miss = faqSearch("kvantumszámítógép űrhajó");
  assert.equal(miss.results.length, 0);
  assert.match(miss.text, /nem találok ki/);
});

test("477 összehasonlító tábla: hiányzó adat őszintén jelölve", () => {
  const r = comparisonTable([
    { feature: "Helyi futtatás", novaswarm: "igen", other: "" },
    { feature: "Ár", novaswarm: "ingyenes", other: "havidíj | éves" },
  ], "Versenytárs");
  assert.equal(r.unknownCount, 1);
  assert.match(r.markdown, /nincs adat/);
  assert.match(r.markdown, /havidíj \\\| éves/);
  assert.match(r.markdown, /Őszintén/);
});

test("478 opt-in visszajelzés: alapból ki, küldés csak hozzájárulással", () => {
  assert.equal(initialFeedbackState(), "off");
  assert.equal(feedbackTransition("off", "send").canSend, false);
  assert.equal(feedbackTransition("asked", "accept").state, "opted-in");
  assert.equal(feedbackTransition("opted-in", "send").canSend, true);
  assert.equal(feedbackTransition("opted-in", "revoke").state, "off");
  assert.equal(feedbackTransition("asked", "decline").state, "opted-out");
  assert.equal(feedbackTransition("opted-out", "ask").state, "cooldown");
  assert.equal(feedbackTransition("cooldown", "ask").canSend, false);
});

test("479 fordítói elismerés csoportosítva, duplikátum nélkül", () => {
  const r = translatorCredits([
    { name: "Anna", language: "német", strings: 120 },
    { name: "Anna", language: "német", strings: 50 },
    { name: "Béla", language: "angol" },
    { name: "", language: "francia" },
  ]);
  assert.equal(r.languages, 2);
  assert.equal(r.people, 2);
  assert.match(r.markdown, /Anna \(120 szöveg\)/);
});

test("480 használhatóság: valódi felhasználó nélkül partial", () => {
  const plan = usabilityTestPlan();
  assert.ok(plan.tasks.length >= 5);
  assert.equal(plan.minParticipants, 3);
  const partial = evaluateUsability([
    { participant: "fejlesztő", realUser: false,
      tasks: [{ id: "U1", success: true, seconds: 60 }] }]);
  assert.equal(partial.status, "partial");
  assert.equal(partial.successRate, null);
  const mk = (name) => ({ participant: name, realUser: true,
    tasks: [{ id: "U1", success: true, seconds: 100 },
      { id: "U2", success: true, seconds: 50 }] });
  const done = evaluateUsability([mk("A"), mk("B"), mk("C")]);
  assert.equal(done.status, "evaluated");
  assert.equal(done.successRate, 100);
  assert.equal(done.avgSeconds, 75);
});

test("PROPOSALS_501D őszinte státuszok", () => {
  assert.equal(PROPOSALS_501D.length, 20);
  assert.equal(PROPOSALS_501D[0].id, 461);
  assert.equal(PROPOSALS_501D[19].id, 480);
  assert.equal(PROPOSALS_501D.find((p) => p.id === 478).status,
    "prepared-gated");
  assert.equal(PROPOSALS_501D.find((p) => p.id === 480).status, "needs-data");
  const s = proposals501dSummary();
  assert.equal(s.byStatus.implemented, 18);
  assert.match(s.text, /461–480/);
});

test("magyar parancsok", () => {
  assert.match(handleRound501d("gyorsindítás"), /Ötperces/);
  assert.match(handleRound501d("fenyegetésmodell"), /Fenyegetésmodell/);
  assert.match(handleRound501d("gyik nem válaszol a telegram"), /Telegram/);
  assert.match(handleRound501d("roadmap"), /Roadmap/);
  assert.match(handleRound501d("demómód"), /Demómód/);
  assert.match(handleRound501d("architektúra diagram"), /mermaid/);
  assert.match(handleRound501d("útmutató router"), /Router/);
  assert.match(handleRound501d("keményítés ellenőrzőlista"), /Keményítési/);
  assert.match(handleRound501d("api dokumentáció GET /api/status"),
    /\/api\/status/);
  assert.match(handleRound501d("skill fejlesztői útmutató"), /Skill/);
  assert.match(handleRound501d("issue sablon"), /Hibajelentés/);
  assert.match(handleRound501d("pr sablon"), /ellenőrzőlista/i);
  assert.match(handleRound501d("közreműködés kezdőknek"), /közreműködési/);
  assert.match(handleRound501d("használhatósági teszt"), /partial/);
  assert.match(handleRound501d("javaslat státusz 461-480"), /461–480/);
  assert.match(handleRound501d("visszajelzés állapot"), /off/);
  assert.equal(handleRound501d("mennyi az idő?"), null);
  assert.equal(handleRound501d(""), null);
});
