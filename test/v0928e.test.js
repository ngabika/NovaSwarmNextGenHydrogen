import test from "node:test";
import assert from "node:assert/strict";
import {
  scanSecrets, redactSecrets, passwordStrength, sessionStatus,
  loginBackoffSeconds, totpCode, securityHeaders, egressAllowed,
  approvalDigest, summarizePermissions, summarizeAudit, normalizeHu,
  huSearchMatch, formatHuNumber, formatHuMoney, formatHuDate,
  relativeHuTime, sortHu, i18nCoverage, checkBackup, compareVersions,
  otaGate, installerCheckJson, preflight, healthz, clockSkew, checkDocs,
  qualityGate, knownLimitations, licenseCheck, quarantineCheck,
  PROPOSALS_E, proposalsESummary, handleRound500e,
} from "../dist/server/system/round500e.js";

// 401–500 javaslatok (5. csomag) determinisztikus magja.
const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);
const FAKE_AWS = "AKIA" + "1234567890ABCDEF";
const FAKE_GH = "ghp_" + "Ab1".repeat(12);

test("titokszkenner talál, de értéket nem ad ki", () => {
  const text = `kulcs: ${FAKE_AWS}\ntoken ${FAKE_GH}\npassword=hunter2secret`;
  const r = scanSecrets(text);
  assert.equal(r.clean, false);
  assert.equal(r.total, 3);
  assert.ok(!JSON.stringify(r).includes(FAKE_AWS));
  assert.ok(!JSON.stringify(r).includes("hunter2secret"));
  assert.deepEqual(r.findings.find((f) => f.kind === "aws-access-key").lines, [1]);
  const red = redactSecrets(text);
  assert.ok(!red.includes(FAKE_GH));
  assert.match(red, /\[REDAKTÁLVA:github-token\]/);
  assert.equal(scanSecrets("sima szöveg kulcs nélkül").clean, true);
  assert.equal(scanSecrets("api_key=example-placeholder-value").clean, true);
});

test("jelszóerősség", () => {
  assert.equal(passwordStrength("123456").score, 0);
  assert.ok(passwordStrength("Korrekt-Ló-Üzemanyag-42!").score >= 3);
  assert.ok(passwordStrength("abcdefgh").issues.length > 0);
  assert.ok(!JSON.stringify(passwordStrength("titkos123")).includes("titkos123"));
});

test("munkamenet, belépés-fékezés, TOTP, fejlécek, egress, jóváhagyás-hash", () => {
  assert.equal(sessionStatus({ issuedAt: NOW, lastSeenAt: NOW, now: NOW }).valid, true);
  assert.equal(sessionStatus({
    issuedAt: NOW - 13 * 3_600_000, lastSeenAt: NOW, now: NOW,
  }).valid, false);
  assert.equal(loginBackoffSeconds(2), 0);
  assert.equal(loginBackoffSeconds(3), 5);
  assert.ok(loginBackoffSeconds(30) <= 900);
  // RFC 6238 tesztvektor: "12345678901234567890" base32-ben, t=59 mp.
  assert.equal(
    totpCode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59_000, 8), "94287082");
  assert.match(securityHeaders("abc123")["Content-Security-Policy"], /nonce-abc123/);
  assert.equal(egressAllowed("https://api.example.org/x", ["example.org"]).allowed, true);
  assert.equal(egressAllowed("https://192.168.1.1/admin", ["example.org"]).allowed, false);
  assert.equal(egressAllowed("https://evil.org/", ["example.org"]).allowed, false);
  assert.notEqual(approvalDigest("restart", "n1"), approvalDigest("restart", "n2"));
  assert.equal(approvalDigest("restart", "n1").length, 64);
});

test("jogosultság- és audit-összesítő", () => {
  const p = summarizePermissions([
    { agent: "a", scope: "mail:read", expiresAt: NOW + 3_600_000 },
    { agent: "b", scope: "*", expiresAt: null },
    { agent: "c", scope: "files:write", expiresAt: NOW - 1000 },
  ], NOW);
  assert.equal(p.active, 2);
  assert.equal(p.expired, 1);
  assert.equal(p.wildcard, 1);
  assert.ok(p.warnings.length >= 2);
  const a = summarizeAudit([
    { ts: 1, actor: "gabor", action: "approval", seq: 1 },
    { ts: 2, actor: "agent", action: "denied", seq: 3 },
  ]);
  assert.equal(a.approvals, 1);
  assert.equal(a.denials, 1);
  assert.deepEqual(a.sequenceGaps, [2]);
});

test("magyar normalizálás, keresés, formázás, rendezés", () => {
  assert.equal(normalizeHu("  Őrült Űrhajó  "), "orult urhajo");
  assert.equal(huSearchMatch("Biztonsági mentés kész", "mentes"), true);
  assert.equal(huSearchMatch("alma körte", "szilva"), false);
  assert.match(formatHuNumber(1234567), /1.234.567/);
  assert.match(formatHuMoney(1234567), /1.234.567 Ft/);
  assert.match(formatHuDate(NOW), /2026\. 12\. 27\./);
  assert.equal(relativeHuTime(NOW - 2 * 3_600_000, NOW), "2 órája");
  assert.equal(relativeHuTime(NOW + 3 * 86_400_000, NOW), "3 nap múlva");
  assert.deepEqual(sortHu(["Őrs", "Ábel", "Béla"]), ["Ábel", "Béla", "Őrs"]);
});

test("i18n lefedettség", () => {
  const r = i18nCoverage({
    en: { hello: "Hello {name}", bye: "Bye" },
    hu: { hello: "Szia", extra: "x" },
    de: { hello: "Hallo {name}", bye: "Tschüss" },
  });
  assert.equal(r.reference, "en");
  assert.equal(r.languages.de.coveragePct, 100);
  assert.deepEqual(r.languages.hu.missing, ["bye"]);
  assert.deepEqual(r.languages.hu.placeholderMismatch, ["hello"]);
  assert.deepEqual(r.languages.hu.extra, ["extra"]);
});

test("backup frissesség és retenció", () => {
  const backups = Array.from({ length: 10 }, (_, i) => ({
    createdAt: NOW - i * 86_400_000, sizeBytes: 1000, verified: i === 0,
  }));
  const r = checkBackup(backups, { now: NOW, keepDaily: 3, keepWeekly: 1, keepMonthly: 1 });
  assert.equal(r.stale, false);
  assert.equal(r.freshestAgeHours, 0);
  assert.ok(r.keep.includes(NOW));
  assert.ok(r.deleteCandidates.length > 0);
  assert.equal(checkBackup([], { now: NOW }).stale, true);
  assert.equal(checkBackup(
    [{ createdAt: NOW - 72 * 3_600_000, sizeBytes: 1 }], { now: NOW }).stale, true);
});

test("verzió-összehasonlítás és OTA kapu", () => {
  assert.equal(compareVersions("0.9.28", "0.9.27"), 1);
  assert.equal(compareVersions("1.0.0", "1.0.0-beta"), 1);
  assert.equal(compareVersions("x.y", "1.0.0"), null);
  assert.equal(otaGate({
    current: "0.9.27", target: "0.9.28", freeDiskMb: 4000,
    requiredMb: 500, backupAgeHours: 2,
  }).decision, "mehet");
  assert.equal(otaGate({
    current: "0.9.28", target: "0.9.28", backupAgeHours: 2,
  }).decision, "nincs-frissítés");
  const blocked = otaGate({
    current: "0.9.27", target: "0.9.28", freeDiskMb: 100,
    requiredMb: 500, backupAgeHours: null,
  });
  assert.equal(blocked.decision, "tiltott");
  assert.ok(blocked.reasons.length >= 2);
});

test("telepítő-check, előfeltétel, health, óraeltérés", () => {
  assert.equal(installerCheckJson([{ name: "node", ok: true }]).exitCode, 0);
  assert.equal(installerCheckJson([{ name: "node", ok: false }]).exitCode, 1);
  assert.equal(preflight({
    freeDiskMb: 5000, ramMb: 2048, nodeMajor: 22, portFree: true,
  }).ok, true);
  assert.equal(preflight({
    freeDiskMb: 100, ramMb: 512, nodeMajor: 18, portFree: false,
  }).problems.length, 4);
  assert.equal(healthz({ version: "0.9.28", uptimeSec: 61.9, ready: true }).status, "ok");
  assert.equal(clockSkew(NOW + 120_000, NOW).warning, true);
});

test("dokumentáció teljesség", () => {
  const long = "x".repeat(300);
  const r = checkDocs({ "README.md": long, "SECURITY.md": "rövid" },
    ["README.md", "SECURITY.md", "CHANGELOG.md"]);
  assert.deepEqual(r.present, ["README.md"]);
  assert.deepEqual(r.tooShort, ["SECURITY.md"]);
  assert.deepEqual(r.missing, ["CHANGELOG.md"]);
  assert.ok(Math.abs(r.scorePct - 33.3) < 0.1);
});

test("minőségkapu, korlátok, licenc, karantén", () => {
  assert.equal(qualityGate({
    testsPassed: 100, testsFailed: 0, ciStatus: "success", coveragePct: 90,
  }).verdict, "mehet");
  const bad = qualityGate({
    testsPassed: 90, testsFailed: 2, ciStatus: "failure", secretHits: 1,
  });
  assert.equal(bad.verdict, "tiltott");
  assert.ok(bad.blockers.length >= 3);
  assert.match(knownLimitations({ skippedTests: ["pi-terhelés"] }), /kihagyott/);
  assert.equal(licenseCheck([{ name: "a", license: "MIT" }]).ok, true);
  assert.equal(licenseCheck([{ name: "b", license: "GPL-3.0" }]).ok, false);
  assert.equal(quarantineCheck(
    { test: "x", owner: "gabor", expiresAt: NOW + 1000 }, NOW).valid, true);
  assert.equal(quarantineCheck({ test: "x" }, NOW).valid, false);
});

test("javaslatlista 401–500", () => {
  assert.equal(PROPOSALS_E.length, 100);
  assert.equal(PROPOSALS_E[0].id, 401);
  assert.equal(PROPOSALS_E[99].id, 500);
  const s = proposalsESummary();
  assert.equal(s.implemented + s.partial + s.planned, 100);
  assert.ok(s.implemented >= 5);
});

test("magyar parancsok", () => {
  const secretReply = handleRound500e(`titok ellenőrzés kulcs ${FAKE_AWS}`);
  assert.match(secretReply, /Titokszkenner/);
  assert.ok(!secretReply.includes(FAKE_AWS));
  assert.match(handleRound500e("titok ellenőrzés tiszta szöveg"), /nem találtam/);
  assert.match(handleRound500e("backup ellenőrzés"), /nincs ismert/);
  assert.match(handleRound500e("backup ellenőrzés", {
    now: NOW,
    backups: [{ createdAt: NOW - 3_600_000, sizeBytes: 2_097_152, verified: true }],
  }), /friss/);
  assert.match(handleRound500e("minőségkapu", {
    quality: { testsPassed: 10, testsFailed: 0, ciStatus: "success" },
  }), /mehet/);
  assert.match(handleRound500e("frissítés ellenőrzés 0.9.27 0.9.28",
    { backupAgeHours: 1 }), /mehet/);
  assert.match(handleRound500e("pénz formázás 1234567"), /Ft/);
  assert.match(handleRound500e("javaslatok lista"), /401–500/);
  assert.equal(handleRound500e("hány óra van"), null);
  assert.equal(handleRound500e(""), null);
});
