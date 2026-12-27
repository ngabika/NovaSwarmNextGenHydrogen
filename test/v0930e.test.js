import test from "node:test";
import assert from "node:assert/strict";
import {
  runAuditPropertyTest, runSeededFuzzLive, FUZZ_MAX_TOTAL_502E,
  runMockProviderLive, runContractChecks, runTelegramMockIntegration,
  simulateMigration, evaluateLoadMeasurements, runSafeMiniLoad,
  PI_MINI_LIMITS_502E, startSoakTest, recordSoakCheckpoint,
  evaluateSoakState, runSecurityRegressionLive, redactSecrets502e,
  isPrivateHost502e, isPathInside502e, compareI18nSnapshotsLive,
  licenseCheckFromPackageData, reproducibleBuildManifest,
  flakyQuarantineBatch, releaseRehearsal,
  PROPOSALS_502E, proposals502eSummary, handleRound502e,
} from "../dist/server/system/round502e.js";

// 481–499 partial tételek élő futtatása (E csomag, 0.9.32).
const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);
const HOUR = 3_600_000;

test("483 élő audit tulajdonságteszt: manipuláció/kivágás/átrendezés lebukik", () => {
  const r = runAuditPropertyTest({ seed: 42, chains: 20, entriesPerChain: 30 });
  assert.equal(r.ok, true);
  assert.equal(r.chainsTested, 20);
  assert.equal(r.entriesTested, 600);
  assert.equal(r.tamperDetected, 20);
  assert.equal(r.truncationDetected, 20);
  assert.equal(r.reorderDetected, 20);
  assert.deepEqual(r.failures, []);
  // Korlátok: túl nagy kérés vágva, nem fut végtelenig.
  assert.equal(runAuditPropertyTest({ chains: 99999 }).chainsTested, 200);
});

test("484 élő seedelt fuzzing valós parserre, korlátozott körszámmal", () => {
  const r = runSeededFuzzLive({ seed: 3, roundsPerInput: 30 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.parsers, ["JSON.parse", "parseTelegramUpdate", "URL"]);
  assert.equal(r.total, 270); // 3 parser × 3 korpusz × 30
  assert.equal(r.counts["összeomlás"], 0);
  assert.ok(r.counts.ok + r.counts["kezelt-hiba"] === r.total);
  const capped = runSeededFuzzLive({ seed: 3, roundsPerInput: 100000 });
  assert.equal(capped.capped, true);
  assert.ok(capped.total <= FUZZ_MAX_TOTAL_502E);
  // Determinisztikus: ugyanaz a seed ugyanazt adja.
  assert.deepEqual(runSeededFuzzLive({ seed: 9, roundsPerInput: 10 }).counts,
    runSeededFuzzLive({ seed: 9, roundsPerInput: 10 }).counts);
});

test("485 mock szolgáltató élő válaszok minden forgatókönyvre", () => {
  const r = runMockProviderLive();
  assert.equal(r.ok, true);
  assert.equal(r.scenarios.length, 5);
  assert.equal(r.scenarios.find((s) => s.scenario === "hiba").status, 500);
  assert.equal(r.scenarios.find((s) => s.scenario === "rate-limit").status, 429);
  assert.match(r.scenarios.find((s) => s.scenario === "tool-call").detail,
    /backup/);
  assert.equal(r.scenarios.find((s) => s.scenario === "ok").contractOk, true);
});

test("486 szerződésteszt ellenőrző + törött rögzítés negatív kontroll", () => {
  const r = runContractChecks();
  assert.equal(r.ok, true);
  assert.equal(r.checked, 2);
  assert.equal(r.brokenFixtureDetected, true);
  const bad = runContractChecks([{ id: 5 }]);
  assert.equal(bad.ok, false);
  assert.ok(bad.results[0].missing.includes("choices"));
});

test("487 Telegram mock integráció végponttól végig, hálózat nélkül", () => {
  const r = runTelegramMockIntegration(NOW);
  assert.equal(r.ok, true);
  assert.equal(r.sentCount, 4);
  assert.ok(r.replies.some((x) => x.includes("backup elindítva")));
  assert.ok(r.replies.some((x) => x.includes("ismeretlen parancs")));
  assert.match(r.note, /hálózati Telegram küldés nem történt/);
});

test("488 migrációs ellenőrző in-memory próbával", () => {
  const v1 = { messages: ["id", "role", "text", "ts"],
    settings: ["key", "value"] };
  const r = simulateMigration(v1, 1);
  assert.equal(r.ok, true);
  assert.ok(r.steps.some((s) => s.includes("audit")));
  assert.ok(r.finalSchema.audit.includes("prev_hash"));
  assert.ok(r.finalSchema.memories.includes("created_at"));
  const broken = simulateMigration({ messages: ["id"] }, 1);
  assert.equal(broken.ok, false);
  assert.ok(broken.problems.some((p) => p.includes("settings")));
  assert.equal(simulateMigration(v1, 99).ok, false);
});

test("490 terhelés-értékelő valós mérési adatokból, kapuval", () => {
  const samples = [
    { cpuPct: 40, memMb: 800, tempC: 55, latencyMs: 200 },
    { cpuPct: 60, memMb: 1000, tempC: 62, latencyMs: 400 },
    { cpuPct: 50, memMb: 900, tempC: 58, latencyMs: 300 },
  ];
  const gated = evaluateLoadMeasurements(samples, { liveRunApproved: false });
  assert.match(gated.verdict, /kapu/);
  assert.equal(gated.averages, null);
  const r = evaluateLoadMeasurements(samples, { liveRunApproved: true });
  assert.equal(r.verdict, "megfelelt");
  assert.equal(r.averages.cpuPct, 50);
  assert.equal(r.peaks.memMb, 1000);
  assert.ok(r.p95LatencyMs >= 300);
  const hot = evaluateLoadMeasurements(
    [{ cpuPct: 99, memMb: 2000, tempC: 85, latencyMs: 9000 }],
    { liveRunApproved: true });
  assert.equal(hot.verdict, "bukott");
  assert.equal(hot.breaches.length, 4);
});

test("490 biztonságos mini terheléspróba Pi 2GB korlátokkal", () => {
  assert.equal(PI_MINI_LIMITS_502E.ramMb, 2048);
  assert.equal(PI_MINI_LIMITS_502E.maxMemMb, Math.floor(2048 * 0.85));
  const r = runSafeMiniLoad({ iterations: 500 });
  assert.equal(r.ok, true);
  assert.equal(r.iterationsDone, 500);
  assert.equal(r.aborted, false);
  assert.match(r.verdict, /mini próba kész/);
  assert.match(r.verdict, /nem helyettesít/);
  // Túl nagy kérés korlátra vágva, injektált órával determinisztikusan.
  let t = 0;
  const clamped = runSafeMiniLoad({ iterations: 10_000_000,
    budgetMs: 999_999, nowFn: () => t, memMbFn: () => 100 });
  assert.equal(clamped.clamped, true);
  assert.equal(clamped.iterationsDone,
    PI_MINI_LIMITS_502E.miniMaxIterations);
  // Időbüdzsé túllépéskor megszakít, nem terhel tovább.
  let calls = 0;
  const aborted = runSafeMiniLoad({ iterations: 20000, budgetMs: 10,
    nowFn: () => (calls++ === 0 ? 0 : 9999), memMbFn: () => 100 });
  assert.equal(aborted.aborted, true);
  assert.equal(aborted.ok, false);
  assert.ok(aborted.iterationsDone < 20000);
});

test("491 tartóssági állapotkövető: 72h nem fut le most, őszintén jelölve", () => {
  let state = startSoakTest(NOW, 72);
  state = recordSoakCheckpoint(state, NOW, { memMb: 500 });
  state = recordSoakCheckpoint(state, NOW + 2 * HOUR, { memMb: 505 });
  const mid = evaluateSoakState(state, NOW + 2 * HOUR);
  assert.equal(mid.status, "folyamatban");
  assert.equal(mid.complete, false);
  assert.equal(mid.elapsedHours, 2);
  assert.equal(mid.remainingHours, 70);
  assert.match(mid.verdict, /nem futott le, késznek nem jelölöm/);
  // 72 óra elteltével kiértékelhető a naplóból.
  let done = startSoakTest(NOW, 72);
  done = recordSoakCheckpoint(done, NOW, { memMb: 500 });
  done = recordSoakCheckpoint(done, NOW + 72 * HOUR, { memMb: 520 });
  const fin = evaluateSoakState(done, NOW + 72 * HOUR);
  assert.equal(fin.complete, true);
  assert.equal(fin.status, "kész");
  // Szivárgás + újraindulás problémásnak jelölve.
  let leaky = startSoakTest(NOW, 72);
  leaky = recordSoakCheckpoint(leaky, NOW, { memMb: 500 });
  leaky = recordSoakCheckpoint(leaky, NOW + 72 * HOUR,
    { memMb: 900, restarts: 2 });
  assert.equal(evaluateSoakState(leaky, NOW + 72 * HOUR).status, "problémás");
});

test("492 biztonsági regresszió ellenőrzőlista futtató", () => {
  const r = runSecurityRegressionLive();
  assert.equal(r.total, 10);
  assert.equal(r.passed, 10);
  assert.equal(r.ok, true);
  assert.match(r.note, /mini ellenőrzések/);
  assert.equal(redactSecrets502e("token: abcdefghij").includes("abcdefghij"),
    false);
  assert.equal(isPrivateHost502e("192.168.1.138"), true);
  assert.equal(isPrivateHost502e("100.84.36.126"), false); // CGNAT nem privát lista
  assert.equal(isPrivateHost502e("example.com"), false);
  assert.equal(isPathInside502e("sandbox", "sandbox/../titok"), false);
  assert.equal(isPathInside502e("sandbox", "sandbox/ok.txt"), true);
});

test("494 i18n pillanatkép összehasonlító hash-sel", () => {
  const langs = ["hu", "en", "de", "fr", "es", "it", "pt", "nl", "pl",
    "cs", "sk"];
  const snaps = Object.fromEntries(langs.map((l) => [l,
    { hello: `${l}-szia`, bye: `${l}-viszlat` }]));
  snaps.hu = { hello: "Szia világ", bye: "Viszlát holnap" };
  const ok = compareI18nSnapshotsLive(snaps);
  assert.equal(ok.ok, true);
  assert.equal(Object.keys(ok.snapshotHashes).length, 11);
  delete snaps.de.bye;
  const bad = compareI18nSnapshotsLive(snaps);
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.perLanguage.de.missing, ["bye"]);
  assert.notEqual(bad.snapshotHashes.de, ok.snapshotHashes.de);
});

test("496 licencellenőrző package adatokból, adathiány őszintén", () => {
  const pkg = { name: "novaswarm", license: "MIT",
    dependencies: { express: "^4.21.2", ws: "^8.18.0" },
    devDependencies: { typescript: "^5.8.3" } };
  const lock = { packages: {
    "node_modules/express": { version: "4.21.2", license: "MIT" },
    "node_modules/ws": { version: "8.18.0", license: "MIT" },
    "node_modules/typescript": { version: "5.8.3", license: "Apache-2.0" },
  } };
  const r = licenseCheckFromPackageData(pkg, lock);
  assert.equal(r.ok, true);
  assert.equal(r.dependencyCount, 3);
  assert.equal(r.withLicenseData, 3);
  assert.deepEqual(r.withoutLicenseData, []);
  const noLock = licenseCheckFromPackageData(pkg);
  assert.equal(noLock.withLicenseData, 0);
  assert.equal(noLock.withoutLicenseData.length, 3);
  assert.match(noLock.verdict, /adathiányos/);
  const gpl = licenseCheckFromPackageData(pkg, { packages: {
    "node_modules/express": { license: "GPL-3.0" } } });
  assert.equal(gpl.ok, false);
  assert.equal(gpl.copyleft.length, 1);
  assert.equal(licenseCheckFromPackageData(
    { license: "GPL-3.0", dependencies: {} }).ok, false);
});

test("497 reprodukálható build manifest kétszeri építéssel", () => {
  const files = [{ path: "b.js", content: "ketto\r\n" },
    { path: "a.js", content: "egy\n" }];
  const r = reproducibleBuildManifest(files, [...files].reverse());
  assert.equal(r.ok, true);
  assert.equal(r.manifestHash, r.rebuildHash);
  assert.equal(r.fileCount, 2);
  const changed = reproducibleBuildManifest(files,
    [{ path: "a.js", content: "mas\n" }, { path: "b.js", content: "ketto\n" }]);
  assert.equal(changed.ok, false);
  assert.deepEqual(changed.mismatched, ["a.js"]);
});

test("498 flaky karantén döntés kötegelve", () => {
  const r = flakyQuarantineBatch({
    "backup-teszt": [...Array(14).fill("pass"), ...Array(6).fill("fail")],
    "stabil": Array(20).fill("pass"),
    "torott": Array(10).fill("fail"),
  }, NOW);
  assert.deepEqual(r.quarantine, ["backup-teszt"]);
  assert.deepEqual(r.fixNeeded, ["torott"]);
  assert.equal(r.decisions.find((d) => d.test === "stabil").decision, "marad");
});

test("499 kiadási próba ellenőrzőlista automatizált élő résszel", () => {
  const r = releaseRehearsal({
    files: [{ path: "a.js", content: "egy\n" }],
    pkg: { license: "MIT", dependencies: {} },
  });
  assert.equal(r.ok, false); // kézi tételek nélkül nem mehet
  assert.ok(r.automated.includes("audit-lanc"));
  assert.ok(r.automated.includes("checksum"));
  assert.ok(r.manualOnly.includes("tiszta-pi"));
  assert.ok(r.missing.some((m) => m.startsWith("tiszta-pi")));
  assert.match(r.verdict, /nem mehet/);
  const allManual = Object.fromEntries(
    ["tiszta-pi", "telepito-check", "setup-wizard", "elso-chat", "telegram",
     "backup-restore", "ota", "lockdown", "ujraindulas", "dokumentacio"]
      .map((id) => [id, true]));
  const done = releaseRehearsal({ manualChecks: allManual,
    files: [{ path: "a.js", content: "egy\n" }] });
  assert.equal(done.ok, true);
  assert.equal(done.scorePct, 100);
});

test("PROPOSALS_502E őszinte státuszok 481–499", () => {
  assert.equal(PROPOSALS_502E.length, 19);
  assert.deepEqual(PROPOSALS_502E.map((p) => p.id),
    Array.from({ length: 19 }, (_, i) => 481 + i));
  assert.ok(PROPOSALS_502E.every((p) => p.note.length > 10));
  const s = proposals502eSummary();
  assert.equal(s.implemented + s.partial + s.planned, 19);
  // Élő környezet kell: ezek nem lehetnek implemented.
  for (const id of [481, 482, 488, 489, 490, 491, 492, 493, 494, 495, 499])
    assert.equal(PROPOSALS_502E.find((p) => p.id === id).status, "partial",
      `${id} partial kell legyen`);
  assert.match(PROPOSALS_502E.find((p) => p.id === 491).note,
    /nem futott le/);
});

test("handleRound502e magyar parancsok", () => {
  assert.match(handleRound502e("élő audit teszt 42 5"), /manipuláció lebukott: 5\/5/);
  assert.match(handleRound502e("élő fuzz 3 10"), /nincs összeomlás/);
  assert.match(handleRound502e("élő mock"), /HTTP 500/);
  assert.match(handleRound502e("szerződésteszt"), /törött rögzítés lebukik/);
  assert.match(handleRound502e("telegram integráció"), /4 válasz/);
  assert.match(handleRound502e("migráció próba"), /in-memory/);
  assert.match(handleRound502e("mini terheléspróba 200"), /mini próba kész/);
  assert.match(handleRound502e("terhelés értékelés"), /nincs mérési minta/);
  assert.match(handleRound502e("tartóssági állapot"), /nincs indított teszt/);
  assert.match(handleRound502e("tartóssági állapot",
    { now: NOW + HOUR, soakState: startSoakTest(NOW) }),
    /folyamatban: 1\/72 óra/);
  assert.match(handleRound502e("biztonsági futtatás"), /10\/10 zöld/);
  assert.match(handleRound502e("i18n pillanatkép"), /nincs pillanatkép/);
  assert.match(handleRound502e("licenc package",
    { pkg: { license: "MIT", dependencies: { express: "^4" } } }),
    /adathiányos/);
  assert.match(handleRound502e("reprodukálható build",
    { files: [{ path: "a.js", content: "egy\n" }] }), /reprodukálható/);
  assert.match(handleRound502e("flaky karantén"), /nincs futástörténet/);
  assert.match(handleRound502e("kiadási próba élő"), /nem mehet/);
  assert.match(handleRound502e("502e"), /481–499 javaslatok élő kör után/);
  assert.equal(handleRound502e("valami teljesen más"), null);
  assert.equal(handleRound502e(""), null);
});
