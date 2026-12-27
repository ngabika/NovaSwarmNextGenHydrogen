import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PROPOSALS_502D, proposals502dSummary, quickStartChecklist,
  architectureFromModules, threatRiskScoring, guideSearch,
  hardeningFromSettings, extractRoutes, apiDocsFromRoutes, devGuideCheck,
  changelogCheck, supportPolicyLive, issueTemplateFilled, prTemplateFilled,
  contributorPathLive, demoTransition, demoModeLive, allProposals500,
  roadmapFromProposals, bilingualCheck, faqSearchSynonyms,
  comparisonFromText, feedbackGate, translatorCreditsLive, usabilityLive,
  collectLiveContext, handleRound502d, expandSynonyms,
} from "../dist/server/system/round502d.js";

// 461–480 élő bekötés (0.9.32 D csomag).
test("461 gyorsindítás ellenőrzőlista állapottal, ismeretlen nem kész", () => {
  const r = quickStartChecklist({ installed: true, serviceUp: true,
    wizardDone: false, version: "0.9.32" });
  assert.equal(r.doneCount, 2);
  assert.equal(r.knownCount, 3);
  assert.equal(r.percent, 67);
  assert.match(r.nextStep, /varázsló/);
  assert.match(r.text, /❓/);
  const none = quickStartChecklist({});
  assert.equal(none.percent, null);
  assert.match(none.text, /nem találok ki/);
});

test("462 architektúra modulokból, ismeretlen modul őszintén", () => {
  const r = architectureFromModules([
    { name: "system", files: 21 }, { name: "telegram", files: 1 },
    { name: "rejtélymodul" }]);
  assert.equal(r.modules.length, 3);
  assert.deepEqual(r.unknown, ["rejtélymodul"]);
  assert.match(r.mermaid, /flowchart/);
  assert.match(r.text, /21 fájl/);
  assert.match(r.text, /nem találom ki/);
});

test("463 fenyegetés pontozás élő jelzésekből", () => {
  const bad = threatRiskScoring({ rootAccess: true, remoteAccess: true,
    sandboxOn: false, vaultUsed: false, backupAgeDays: 30,
    spendCapUsd: null, auditChainOk: false, strongPassword: false,
    wpsOn: true });
  const good = threatRiskScoring({ rootAccess: false, remoteAccess: false,
    sandboxOn: true, vaultUsed: true, backupAgeDays: 0, spendCapUsd: 50,
    auditChainOk: true, strongPassword: true, wpsOn: false });
  assert.ok(bad.overall > good.overall);
  assert.ok(bad.threats[0].score >= bad.threats.at(-1).score);
  assert.ok(bad.threats.some((t) => t.adjustments.some((a) => /root/.test(a))));
  assert.equal(good.unknownSignals.length, 0);
  assert.ok(threatRiskScoring({}).unknownSignals.length >= 5);
  assert.match(bad.text, /Ismeretlen|összesített/);
});

test("464 útmutató kereső magyar szinonimákkal", () => {
  const r = guideSearch("biztonsági másolat visszaállítás");
  assert.ok(r.results.length >= 1);
  assert.match(r.results[0].title, /mentés/i);
  assert.ok(r.synonymsUsed.length >= 1);
  assert.match(guideSearch("elfelejtettem a belépést").results[0].title,
    /jelszó/i);
  assert.equal(guideSearch("űrhajó kvantum").results.length, 0);
  assert.ok(expandSynonyms("ota").expanded.includes("frissites"));
});

test("465 keményítés valós beállításokból, hash nem bizonyít erősséget", () => {
  const r = hardeningFromSettings({ authHashSet: true, vaultKeyCount: 3,
    sandboxOn: true, remoteAccess: false, wpsOn: false, rootAccess: true,
    spendCapUsd: null, skillsEnabled: true });
  assert.ok(r.score > 0);
  assert.ok(r.findings.some((f) => /Root/.test(f)));
  assert.ok(r.findings.some((f) => /költési keret/.test(f)));
  assert.ok(r.findings.some((f) => /erőssége nem mérhető/.test(f)));
  assert.ok(r.unknown.length > 0);
  assert.match(hardeningFromSettings({}).text, /nem találok ki|nincs mért/);
});

test("466 API doksi végpontlistából és forrásból, auth következtetve", () => {
  const routes = extractRoutes(
    'app.get("/api/status", h); app.post("/api/lockdown", h);' +
    'app.get("/api/status", h); router.post("/api/login", h);');
  assert.equal(routes.length, 3);
  const r = apiDocsFromRoutes(routes);
  assert.equal(r.count, 3);
  assert.equal(r.inferredAuth, 3);
  assert.match(r.markdown, /approval/);
  assert.match(r.markdown, /következtetett/);
  const open = apiDocsFromRoutes([
    { method: "POST", path: "/api/veszely", auth: "none", summary: "x" }]);
  assert.ok(open.warnings.some((w) => /hitelesítés nélkül/.test(w)));
});

test("467 skill/MCP útmutató ellenőrző", () => {
  const full = devGuideCheck("skill");
  assert.ok(full.score >= 80);
  const thin = devGuideCheck("mcp", "Ez egy rövid leírás.");
  assert.ok(thin.score < 50);
  assert.ok(thin.missing.length >= 4);
  assert.match(thin.text, /Hiányzik/);
});

test("468 changelog ellenőrző valós szövegre", () => {
  const ok = changelogCheck([
    "## 0.9.32 — 2026-12-28", "### Újdonságok", "- Élő D csomag",
    "", "## 0.9.29 — 2026-12-27", "### Hibajavítások", "- Napló hiba",
  ].join("\n"));
  assert.equal(ok.ok, true);
  assert.equal(ok.entries.length, 2);
  const bad = changelogCheck([
    "## 1.0.0", "### Eltávolítva", "- Régi API",
    "## 1.0.0 — 2026-01-01", "- duplikált",
  ].join("\n"));
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.some((p) => /migrációs/.test(p)));
  assert.ok(bad.problems.some((p) => /Duplikált/.test(p)));
  assert.ok(bad.warnings.some((w) => /dátum/.test(w)));
  assert.equal(changelogCheck("nincs fejléc").ok, false);
  const secret = changelogCheck("## 0.1.0 — 2026-01-01\n- kulcs ghp_" +
    "A".repeat(24));
  assert.ok(secret.problems.some((p) => /Titoknak/.test(p)));
});

test("469/472 támogatás és közreműködés élő adatokkal", () => {
  assert.match(supportPolicyLive("0.9.32").text, /0\.9\.32/);
  assert.match(supportPolicyLive().text, /SLA nincs/);
  const c = contributorPathLive(allProposals500());
  assert.ok(c.openCount > 0);
  assert.match(c.text, /Nyitott tételek az 500-ból/);
});

test("470/471 issue/PR sablon kitöltve, nem pipál helyetted", () => {
  const issue = issueTemplateFilled("bug",
    { version: "0.9.32", hardware: "Pi 4, 2 GB" });
  assert.match(issue.markdown, /NovaSwarm verzió: 0\.9\.32/);
  assert.deepEqual(issue.unfilled, ["Telepítés módja:"]);
  const pr = prTemplateFilled({ testsGreen: true, ciGreen: true });
  assert.equal(pr.checked, 2);
  assert.match(pr.markdown, /- \[x\] GitHub CI zöld/);
  assert.match(pr.markdown, /nem pipáltam be helyetted/);
});

test("473 demómód állapotgép", () => {
  assert.equal(demoTransition("demo", "provider-call").allowed, false);
  assert.equal(demoTransition("demo", "local-command").allowed, true);
  assert.equal(demoTransition("demo", "key-added").mode, "full");
  assert.equal(demoTransition("full", "key-removed").mode, "demo");
  assert.equal(demoTransition("full", "lockdown").mode, "locked");
  assert.equal(demoTransition("locked", "provider-call").allowed, false);
  assert.equal(demoTransition("locked", "resume", false).mode, "demo");
  assert.equal(demoTransition("locked", "resume", true).mode, "full");
  assert.match(demoModeLive(false).text, /DEMÓ/);
  assert.match(demoModeLive(true, true).text, /LOCKDOWN/);
});

test("474 roadmap összesítő az 500 státuszból", () => {
  const all = allProposals500();
  assert.equal(all.length, 500);
  assert.equal(all[0].id, 1);
  assert.equal(all.at(-1).id, 500);
  // 478/480 őszinte státusza felülírja a régi listát.
  assert.equal(all.find((p) => p.id === 478).status, "prepared-gated");
  assert.equal(all.find((p) => p.id === 480).status, "needs-data");
  const r = roadmapFromProposals();
  assert.equal(r.total, 500);
  assert.equal(r.byRange.length, 5);
  assert.ok(r.donePercent > 0 && r.donePercent < 100);
  assert.match(r.text, /dátumígéret nélkül/);
  assert.match(r.text, /nem késznek számolva|nincsenek késznek/);
});

test("475 kétnyelvű jegyzet ellenőrző", () => {
  const ok = bilingualCheck(
    "# NovaSwarm 0.9.32\n## Magyar\n- Egy\n- Kettő\n## English\n- One\n- Two");
  assert.equal(ok.parity, true);
  assert.equal(ok.huCount, 2);
  const bad = bilingualCheck("## Magyar\n- Egy\n- Kettő\n## English\n- One");
  assert.equal(bad.parity, false);
});

test("476 GYIK szinonimákkal: csend -> nem válaszol", () => {
  const r = faqSearchSynonyms("csend van, a bot néma");
  assert.ok(r.results.length >= 1);
  assert.match(r.results[0].entry.q, /Telegram/);
  assert.ok(r.synonymsUsed.includes("csend"));
  assert.equal(faqSearchSynonyms("kvantum űrhajó").results.length, 0);
});

test("477 összehasonlító tábla szövegből", () => {
  const r = comparisonFromText(
    "Helyi futtatás | igen | \nÁr | ingyenes | havidíj");
  assert.equal(r.rows, 2);
  assert.equal(r.unknownCount, 1);
  assert.match(r.markdown, /nincs adat/);
  assert.equal(comparisonFromText("").rows, 0);
});

test("478 visszajelzés kapu alapból ki, payload ellenőrzéssel", () => {
  const off = feedbackGate();
  assert.equal(off.state, "off");
  assert.equal(off.canSend, false);
  assert.match(off.text, /Alapból ki/);
  assert.equal(feedbackGate("opted-in", "send", "jó volt").canSend, true);
  const secret = feedbackGate("opted-in", "send",
    "kulcs: ghp_" + "B".repeat(24));
  assert.equal(secret.canSend, false);
  assert.equal(secret.payloadOk, false);
  assert.equal(feedbackGate("asked", "send", "x").canSend, false);
});

test("479 fordítói elismerés locale-lefedettséggel, név kitalálás nélkül", () => {
  const r = translatorCreditsLive(
    [{ code: "hu", keys: 490 }, { code: "en", keys: 490 },
     { code: "de", keys: 245 }], []);
  assert.equal(r.languages, 3);
  assert.equal(r.people, 0);
  assert.equal(r.coverage.find((c) => c.code === "de").percent, 50);
  assert.match(r.text, /nem találok ki/);
  const named = translatorCreditsLive([{ code: "de", keys: 10 }],
    [{ name: "Anna", language: "német", strings: 10 }]);
  assert.equal(named.people, 1);
  assert.match(named.markdown, /Anna/);
});

test("480 használhatóság needs-data marad valódi teszt nélkül", () => {
  const r = usabilityLive([]);
  assert.equal(r.status, "partial");
  assert.equal(r.needsData, true);
  assert.match(r.text, /needs-data/);
});

test("élő gyűjtő: modulok/végpontok/locale, titokérték nem szivárog", () => {
  const root = mkdtempSync(join(tmpdir(), "ns502d-"));
  try {
    mkdirSync(join(root, "server", "system"), { recursive: true });
    mkdirSync(join(root, "src", "locales"), { recursive: true });
    writeFileSync(join(root, "package.json"),
      JSON.stringify({ version: "0.9.32" }));
    writeFileSync(join(root, "server", "system", "a.ts"), "export {};");
    writeFileSync(join(root, "server", "index.ts"),
      'app.get("/api/status", h); app.post("/api/lockdown", h);');
    writeFileSync(join(root, "src", "locales", "hu.json"),
      JSON.stringify({ a: "1", b: { c: "2" } }));
    writeFileSync(join(root, "config.json"), JSON.stringify({
      rootAccess: false, spendCapUsd: 50, authHash: "HASH-TITOK-ERTEK",
      wizard: { done: true }, lastBackupAt: "2026-12-27T00:00:00Z",
      vault: { geminiKey: "KULCS-TITOK-ERTEK", telegramToken: "TG-TITOK" },
    }));
    writeFileSync(join(root, "README.md"),
      "## 0.9.32 — 2026-12-28\n- tétel\n");
    const ctx = collectLiveContext(root, Date.parse("2026-12-28T00:00:00Z"));
    assert.equal(ctx.version, "0.9.32");
    assert.equal(ctx.hasApiKey, true);
    assert.equal(ctx.telegramConfigured, true);
    assert.equal(ctx.modules.length, 1);
    assert.equal(ctx.routes.length, 2);
    assert.deepEqual(ctx.locales, [{ code: "hu", keys: 2 }]);
    assert.equal(ctx.quickStart.wizardDone, true);
    const dumped = JSON.stringify(ctx);
    assert.ok(!dumped.includes("TITOK"), "titokérték nem kerülhet a kontextusba");
    assert.match(handleRound502d("api doksi", { rootDir: root }),
      /\/api\/status/);
    assert.match(handleRound502d("changelog ellenőrző", { rootDir: root }),
      /1 bejegyzés/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("PROPOSALS_502D őszinte státuszok", () => {
  assert.equal(PROPOSALS_502D.length, 20);
  assert.equal(PROPOSALS_502D[0].id, 461);
  assert.equal(PROPOSALS_502D.at(-1).id, 480);
  assert.equal(PROPOSALS_502D.find((p) => p.id === 478).status,
    "prepared-gated");
  assert.equal(PROPOSALS_502D.find((p) => p.id === 480).status, "needs-data");
  const s = proposals502dSummary();
  assert.equal(s.byStatus.implemented, 18);
  assert.match(s.text, /461–480/);
});

test("magyar parancsok", () => {
  assert.match(handleRound502d("javaslat státusz 461-480 élő"), /461–480/);
  assert.match(handleRound502d("roadmap állapot 500"), /500 javaslat/);
  assert.match(handleRound502d("gyorsindítás ellenőrzőlista állapot"),
    /ellenőrzőlista/);
  assert.match(handleRound502d("architektúra modulokból"), /modulból/);
  assert.match(handleRound502d("fenyegetésmodell kockázati pontozás"),
    /pontozással/);
  assert.match(handleRound502d("útmutató kereső biztonsági másolat"),
    /mentés/i);
  assert.match(handleRound502d("keményítés értékelő beállításokból"),
    /Keményítés/);
  assert.match(handleRound502d("api doksi GET /api/status"), /\/api\/status/);
  assert.match(handleRound502d("skill útmutató ellenőrző"), /ellenőrzés/);
  assert.match(handleRound502d("issue sablon kitöltve",
    { version: "0.9.32" }), /0\.9\.32/);
  assert.match(handleRound502d("pr sablon kitöltve"), /Ellenőrzött pontok/);
  assert.match(handleRound502d("demómód állapotgép"), /Demómód/);
  assert.match(handleRound502d("gyik csend van a botnál"), /Telegram/);
  assert.match(handleRound502d("összehasonlító tábla: Ár | ingyenes | havidíj"),
    /ingyenes/);
  assert.match(handleRound502d("visszajelzés kapu"), /Alapból ki/);
  assert.match(handleRound502d("fordítói elismerés",
    { locales: [{ code: "hu", keys: 10 }] }), /hu: 10 kulcs/);
  assert.match(handleRound502d("használhatósági teszt"), /needs-data/);
  assert.equal(handleRound502d("mennyi az idő?"), null);
  assert.equal(handleRound502d(""), null);
});
