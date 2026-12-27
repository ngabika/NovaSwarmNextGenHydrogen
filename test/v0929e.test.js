import test from "node:test";
import assert from "node:assert/strict";
import {
  ciMatrixPlan, coverageGate, generateAuditChain, verifyAuditChain,
  mutateInput, classifyFuzzOutcome, runFuzzCases, mockProviderResponse,
  checkRecordedResponse, CHAT_CONTRACT, createTelegramRecorder,
  parseTelegramUpdate, checkLegacySchema, powerLossDecision,
  piLoadTestPlan, evaluateLoadResult, soakTestPlan, evaluateSoakLog,
  SECURITY_REGRESSION_SUITE, evaluateSecuritySuite, a11yRegression,
  LANGS_11, i18nSnapshotCompare, visualHash, visualDiff, evaluateVisualSet,
  checkDependencies, buildManifest, verifyManifest, flakyDecision,
  RELEASE_CHECKLIST, releaseChecklistEval,
  PROPOSALS_501E, proposals501eSummary, handleRound501e,
} from "../dist/server/system/round501e.js";

// 481–499 planned/partial tételek élő magja (tiszta függvények).
const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);

test("481 CI mátrix terv ARM64-gyel, workflow-szerkesztés nélkül", () => {
  const plan = ciMatrixPlan();
  assert.ok(plan.jobs.some((j) => j.arch === "arm64"));
  assert.ok(plan.jobs.some((j) => j.arch === "x64"));
  assert.match(plan.yaml, /ubuntu-24\.04-arm/);
  assert.match(plan.note, /nem módosítja/);
  assert.equal(ciMatrixPlan({ includeArm64: false }).jobs
    .every((j) => j.arch === "x64"), true);
  assert.equal(ciMatrixPlan({ nodeVersions: ["20", "22"] }).jobs.length, 4);
});

test("482 lefedettségi küszöb: kritikus modul szigorúbb", () => {
  const ok = coverageGate([
    { name: "audit", linesPct: 95 }, { name: "ui", linesPct: 82 }]);
  assert.equal(ok.ok, true);
  const bad = coverageGate([
    { name: "vault", linesPct: 85 }, { name: "ui", linesPct: 82 }]);
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.failures,
    [{ name: "vault", linesPct: 85, thresholdPct: 90 }]);
  assert.equal(coverageGate([]).ok, false);
});

test("483 audit hash-lánc: seedelt generátor ép, manipuláció lebukik", () => {
  const a = generateAuditChain(42, 50);
  const b = generateAuditChain(42, 50);
  assert.deepEqual(a, b); // determinisztikus
  assert.equal(verifyAuditChain(a).ok, true);
  const tampered = a.map((e) => ({ ...e }));
  tampered[10].action = "hamisított";
  const v = verifyAuditChain(tampered);
  assert.equal(v.ok, false);
  assert.equal(v.brokenAt, 11);
  const cut = a.filter((_, i) => i !== 5);
  assert.equal(verifyAuditChain(cut).ok, false);
  for (let seed = 1; seed <= 20; seed++)
    assert.equal(verifyAuditChain(generateAuditChain(seed, 30)).ok, true);
});

test("484 fuzzing: determinisztikus mutátor és osztályozó", () => {
  assert.deepEqual(mutateInput(7, "{\"a\":1}", 10),
    mutateInput(7, "{\"a\":1}", 10));
  assert.notDeepEqual(mutateInput(7, "{\"a\":1}", 10),
    mutateInput(8, "{\"a\":1}", 10));
  assert.equal(classifyFuzzOutcome({}), "ok");
  assert.equal(classifyFuzzOutcome(
    { threw: true, errorName: "SyntaxError" }), "kezelt-hiba");
  assert.equal(classifyFuzzOutcome(
    { threw: true, errorName: "SegfaultError" }), "összeomlás");
  assert.equal(classifyFuzzOutcome({ timedOut: true }), "időtúllépés");
  assert.equal(classifyFuzzOutcome({ exitCode: 139 }), "összeomlás");
  const r = runFuzzCases(3, ["{\"parancs\":\"backup\"}"],
    (s) => JSON.parse(s), 50);
  assert.equal(r.total, 50);
  assert.equal(r.counts["összeomlás"], 0);
  const crash = runFuzzCases(3, ["x"], () => {
    const e = new Error("boom"); e.name = "BoomError"; throw e;
  }, 5);
  assert.equal(crash.counts["összeomlás"], 5);
  assert.equal(crash.crashes.length, 5);
});

test("485 mock szolgáltató válaszok jelölt mockként", () => {
  const ok = mockProviderResponse({ text: "szia" });
  assert.equal(ok.status, 200);
  assert.equal(ok.mock, true);
  assert.equal(ok.body.choices[0].message.content, "szia");
  assert.equal(mockProviderResponse({ scenario: "hiba" }).status, 500);
  assert.equal(mockProviderResponse({ scenario: "rate-limit" }).status, 429);
  assert.equal(mockProviderResponse({ scenario: "üres" })
    .body.choices[0].message.content, "");
  const tool = mockProviderResponse({ scenario: "tool-call",
    toolName: "backup", toolArgs: { cel: "pi" } });
  assert.equal(tool.body.choices[0].message.tool_calls[0]
    .function.name, "backup");
});

test("486 rögzített válasz szerződésellenőrzése", () => {
  const recorded = mockProviderResponse({}).body;
  assert.equal(checkRecordedResponse(recorded, CHAT_CONTRACT).ok, true);
  const broken = checkRecordedResponse({ id: 5 }, CHAT_CONTRACT);
  assert.equal(broken.ok, false);
  assert.ok(broken.missing.includes("choices"));
  assert.ok(broken.typeMismatch.some((t) => t.startsWith("id:")));
});

test("487 Telegram mock rögzítő és update-olvasó", () => {
  const rec = createTelegramRecorder(() => NOW);
  rec.sendMessage(7, "kész a backup");
  rec.sendMessage(8, "másik");
  assert.equal(rec.assertSentContains("backup"), true);
  assert.equal(rec.lastTo(7).text, "kész a backup");
  assert.equal(rec.lastTo(99), null);
  rec.clear();
  assert.equal(rec.sent.length, 0);
  const parsed = parseTelegramUpdate(
    { message: { chat: { id: 7 }, text: "/backup most" } });
  assert.deepEqual(parsed, { chatId: 7, text: "/backup most",
    command: "backup" });
  assert.equal(parseTelegramUpdate({}).chatId, null);
});

test("488 régi DB séma ellenőrző és migrációs terv", () => {
  const v1 = { messages: ["id", "role", "text", "ts"],
    settings: ["key", "value"] };
  const r = checkLegacySchema(v1, 1);
  assert.equal(r.ok, true);
  assert.equal(r.migrationSteps.length, 2); // v1→v2, v2→v3
  const broken = checkLegacySchema({ messages: ["id"] }, 1);
  assert.equal(broken.ok, false);
  assert.ok(broken.missingTables.includes("settings"));
  assert.ok(broken.missingColumns.includes("messages.text"));
  assert.equal(checkLegacySchema({}, 99).ok, false);
});

test("489 áramszünet-döntés fázisonként", () => {
  assert.equal(powerLossDecision(
    { phase: "idle", hasSnapshot: false }).safe, true);
  assert.equal(powerLossDecision(
    { phase: "ota-letoltes", hasSnapshot: false }).safe, true);
  const ota = powerLossDecision(
    { phase: "ota-telepites", hasSnapshot: true });
  assert.equal(ota.action, "visszaállítás snapshotból");
  assert.equal(powerLossDecision(
    { phase: "ota-telepites", hasSnapshot: false }).safe, false);
  assert.equal(powerLossDecision(
    { phase: "backup-iras", hasSnapshot: false }).safe, false);
  assert.equal(powerLossDecision({ phase: "backup-ellenorzes",
    hasSnapshot: true, checksumOk: true }).safe, true);
});

test("490 Pi terhelésteszt: terv, kapu és értékelés", () => {
  const plan = piLoadTestPlan();
  assert.ok(plan.stages.length >= 4);
  assert.equal(plan.limits.memMb, Math.floor(2048 * 0.85));
  const gated = evaluateLoadResult(
    [{ cpuPct: 10, memMb: 100, tempC: 40, latencyMs: 50 }],
    { liveRunApproved: false });
  assert.match(gated.verdict, /kapu/);
  const good = evaluateLoadResult(
    [{ cpuPct: 50, memMb: 900, tempC: 60, latencyMs: 400 }],
    { liveRunApproved: true });
  assert.equal(good.verdict, "megfelelt");
  const hot = evaluateLoadResult(
    [{ cpuPct: 99, memMb: 2000, tempC: 85, latencyMs: 9000 }],
    { liveRunApproved: true });
  assert.equal(hot.verdict, "bukott");
  assert.equal(hot.breaches.length, 4);
});

test("491 72 órás tartóssági terv és naplóértékelés", () => {
  assert.equal(soakTestPlan().hours, 72);
  const good = evaluateSoakLog([
    { tHours: 0, memMb: 500 }, { tHours: 36, memMb: 510, errors: 1 },
    { tHours: 72, memMb: 520 }]);
  assert.equal(good.verdict, "megfelelt");
  assert.equal(good.durationHours, 72);
  const leak = evaluateSoakLog([
    { tHours: 0, memMb: 500 }, { tHours: 72, memMb: 900, restarts: 2 }]);
  assert.equal(leak.verdict, "problémás");
  assert.ok(leak.leakMbPerHour > 1);
  assert.match(evaluateSoakLog([{ tHours: 0, memMb: 1 }]).verdict,
    /nincs elég/);
});

test("492 biztonsági regressziós csomag: skip is bukás", () => {
  const all = Object.fromEntries(
    SECURITY_REGRESSION_SUITE.map((s) => [s.id, "pass"]));
  assert.equal(evaluateSecuritySuite(all).ok, true);
  const skipped = { ...all, "sec-lockdown": "skip" };
  const r = evaluateSecuritySuite(skipped);
  assert.equal(r.ok, false);
  assert.deepEqual(r.skipped, ["sec-lockdown"]);
  assert.equal(evaluateSecuritySuite({}).missing.length,
    SECURITY_REGRESSION_SUITE.length);
});

test("493 akadálymentességi regresszió", () => {
  const base = [{ rule: "color-contrast", count: 2, impact: "serious" }];
  assert.equal(a11yRegression(base, base).ok, true);
  const worse = a11yRegression(
    [{ rule: "color-contrast", count: 5, impact: "serious" }], base);
  assert.equal(worse.ok, false);
  assert.equal(worse.worsened.length, 1);
  const fresh = a11yRegression(
    [{ rule: "label", count: 1, impact: "critical" }], base);
  assert.equal(fresh.ok, false);
  assert.deepEqual(fresh.newViolations, ["label"]);
  const minor = a11yRegression(
    [{ rule: "heading-order", count: 1, impact: "minor" }], base);
  assert.equal(minor.ok, true); // minor új nem blokkol, de látszik
  assert.deepEqual(minor.newViolations, ["heading-order"]);
});

test("494 11 nyelv pillanatkép összehasonlítás", () => {
  assert.equal(LANGS_11.length, 11);
  const snaps = Object.fromEntries(LANGS_11.map((l) => [l,
    { hello: `${l}-szia`, bye: `${l}-viszlat` }]));
  snaps.hu = { hello: "Szia világ", bye: "Viszlát holnap" };
  assert.equal(i18nSnapshotCompare(snaps).ok, true);
  delete snaps.de.bye;
  snaps.fr.hello = "Szia világ"; // fordítatlan
  const r = i18nSnapshotCompare(snaps);
  assert.equal(r.ok, false);
  assert.deepEqual(r.perLanguage.de.missing, ["bye"]);
  assert.deepEqual(r.perLanguage.fr.untranslated, ["hello"]);
  delete snaps.sk;
  assert.deepEqual(i18nSnapshotCompare(snaps).missingLanguages, ["sk"]);
});

test("495 vizuális regresszió hash/küszöb", () => {
  const h = visualHash("kepernyo-v1");
  assert.equal(visualDiff({ baselineHash: h, currentHash: h }).ok, true);
  const small = visualDiff({ baselineHash: h, currentHash: "mas",
    diffPct: 0.05 });
  assert.equal(small.ok, true);
  assert.equal(small.changed, true);
  assert.equal(visualDiff({ baselineHash: h, currentHash: "mas",
    diffPct: 3 }).ok, false);
  assert.equal(visualDiff({ baselineHash: h, currentHash: "mas" }).ok,
    false); // diff% nélkül nem zöldül csendben
  const set = evaluateVisualSet([
    { name: "chat", baselineHash: h, currentHash: h },
    { name: "beallitas", baselineHash: h, currentHash: "x", diffPct: 2 }]);
  assert.equal(set.ok, false);
  assert.equal(set.identical, 1);
  assert.equal(set.flagged.length, 1);
});

test("496 licenc/függőség ellenőrző", () => {
  const ok = checkDependencies([
    { name: "a", license: "MIT" }, { name: "b", license: "Apache-2.0" }]);
  assert.equal(ok.ok, true);
  const bad = checkDependencies([
    { name: "gpl-csomag", license: "GPL-3.0" },
    { name: "ismeretlen", license: "UNKNOWN" },
    { name: "sebezheto", license: "MIT",
      vulnerabilities: [{ severity: "critical" }, { severity: "low" }] },
  ]);
  assert.equal(bad.ok, false);
  assert.equal(bad.copyleft.length, 1);
  assert.deepEqual(bad.unknownLicense, ["ismeretlen"]);
  assert.equal(bad.vulnCounts.critical, 1);
  assert.equal(bad.blockingVulns.length, 1);
});

test("497 reprodukálható build manifest", () => {
  const files = [{ path: "b.js", content: "ketto\r\n" },
    { path: "a.js", content: "egy\n" }];
  const m1 = buildManifest(files);
  const m2 = buildManifest([...files].reverse());
  assert.equal(m1.manifestHash, m2.manifestHash); // sorrendfüggetlen
  assert.deepEqual(m1.entries.map((e) => e.path), ["a.js", "b.js"]);
  assert.equal(verifyManifest(m1, files).ok, true);
  const changed = verifyManifest(m1,
    [{ path: "a.js", content: "mas\n" }, { path: "b.js", content: "ketto\n" }]);
  assert.equal(changed.ok, false);
  assert.deepEqual(changed.mismatched, ["a.js"]);
  const extra = verifyManifest(m1, [...files, { path: "c.js", content: "x" }]);
  assert.deepEqual(extra.extra, ["c.js"]);
});

test("498 flaky karantén szabály", () => {
  const history = [...Array(14).fill("pass"), ...Array(6).fill("fail")];
  const r = flakyDecision({ test: "backup-teszt", history }, NOW);
  assert.equal(r.decision, "karantén");
  assert.equal(r.flakeRatePct, 30);
  assert.ok(r.reasons.some((x) => x.includes("felelős")));
  assert.equal(flakyDecision(
    { test: "stabil", history: Array(20).fill("pass") }, NOW).decision,
    "marad");
  assert.equal(flakyDecision(
    { test: "torott", history: Array(10).fill("fail") }, NOW).decision,
    "javítás-szükséges");
  assert.equal(flakyDecision({ test: "kint", quarantined: true,
    history: Array(20).fill("pass") }, NOW).decision, "visszaengedés");
  assert.equal(flakyDecision({ test: "lejart", quarantined: true,
    quarantineExpiresAt: NOW - 1,
    history: ["pass", "fail"] }, NOW).decision, "javítás-szükséges");
});

test("499 kiadási próba ellenőrzőlista", () => {
  const none = releaseChecklistEval({});
  assert.equal(none.ok, false);
  assert.equal(none.missing.length, RELEASE_CHECKLIST.length);
  const all = Object.fromEntries(RELEASE_CHECKLIST.map((c) => [c.id, true]));
  const done = releaseChecklistEval(all);
  assert.equal(done.ok, true);
  assert.equal(done.scorePct, 100);
  delete all.ota;
  assert.equal(releaseChecklistEval(all).missing.length, 1);
});

test("PROPOSALS_501E őszinte státuszok 481–499", () => {
  assert.equal(PROPOSALS_501E.length, 19);
  assert.deepEqual(PROPOSALS_501E.map((p) => p.id),
    Array.from({ length: 19 }, (_, i) => 481 + i));
  assert.ok(PROPOSALS_501E.every((p) => p.note.length > 10));
  const s = proposals501eSummary();
  assert.equal(s.implemented + s.partial + s.planned, 19);
  assert.equal(s.implemented, 0); // élő bekötés nélkül nem állítunk kész-t
});

test("handleRound501e magyar parancsok", () => {
  assert.match(handleRound501e("ci mátrix"), /arm64/);
  assert.match(handleRound501e("lefedettség audit 95 auth 88"),
    /küszöb alatt/);
  assert.match(handleRound501e("lefedettség audit 95 ui 85"),
    /küszöb felett/);
  assert.match(handleRound501e("audit lánc teszt 42 50"), /ép/);
  assert.match(handleRound501e("fuzz 3 {\"a\":1}"), /50 eset/);
  assert.match(handleRound501e("mock válasz hiba"), /500/);
  assert.match(handleRound501e("telegram mock"), /rögzítve 1/);
  assert.match(handleRound501e("áramszünet ota-telepites snapshot"),
    /visszaállítás snapshotból/);
  assert.match(handleRound501e("áramszünet backup-iras nincs-snapshot"),
    /nem biztonságos/);
  assert.match(handleRound501e("terhelésteszt"), /kapu/);
  assert.match(handleRound501e("72 órás tartóssági teszt"), /72 órás/);
  assert.match(handleRound501e("biztonsági regresszió"), /sec-lockdown/);
  assert.match(handleRound501e("licenc ellenőrzés"), /nincs függőség/);
  assert.match(handleRound501e("flaky 14 6 backup-teszt"), /karantén/);
  assert.match(handleRound501e("kiadási próba"), /ellenőrzőlista/);
  assert.match(handleRound501e("kiadási próba",
    { releaseChecks: {} }), /nem mehet/);
  assert.match(handleRound501e("481-499"), /19 részben/);
  assert.equal(handleRound501e("valami teljesen más"), null);
  assert.equal(handleRound501e(""), null);
});
