import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import {
  PROPOSALS_502C, proposals502cSummary, canonicalJson, hashFileSha256,
  collectLiveEnvironment, checkPortFree, checkPrerequisitesLive,
  parseInstallerCheckArgs, installerCheckJsonLive,
  generateOtaKeyPair, manifestFromFileLive, signOtaManifestLive,
  verifyOtaManifestLive, collectLiveProbes, healthReadyLive,
  updateHealthFailureStreak, rollbackDecisionFromLiveHealth,
  validateBackupFileLive, validateExternalBackupLive,
  exportConfigFileLive, importConfigPlanLive, inspectLogsLive,
  inspectDatabaseLive, validateDbMaintenancePlan,
  estimateTimeOffsetFromSamples, timeOffsetFromHttpDate,
  parseDiskStats, sdWearFromWrites, sdWearLive,
  compareVersions, checkUpdateWindowLive, diagnosticBundleLive,
  createRecoveryRun, advanceRecovery, handleRound502c,
} from "../dist/server/system/round502c.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ns502c-"));
const write = (name, content) => {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, content);
  return p;
};

test("PROPOSALS_502C: 441-460 teljes, oszinte statuszok", () => {
  assert.equal(PROPOSALS_502C.length, 20);
  assert.deepEqual(PROPOSALS_502C.map((p) => p.id),
    Array.from({ length: 20 }, (_, i) => 441 + i));
  assert.ok(PROPOSALS_502C.every((p) =>
    ["implemented-live", "implemented-core", "prepared-gated",
      "implemented"].includes(p.status) && p.title && p.note));
  assert.equal(PROPOSALS_502C.filter((p) =>
    p.status === "implemented-live").length, 14);
  assert.equal(PROPOSALS_502C.find((p) => p.id === 447).status, "implemented");
  assert.equal(PROPOSALS_502C.find((p) => p.id === 458).status,
    "prepared-gated");
  assert.match(proposals502cSummary(), /14 implemented-live/);
});

test("443 elofeltetelek valos Node/OS adatokbol", () => {
  const env = collectLiveEnvironment({ diskPath: tmp });
  assert.equal(env.nodeVersion, process.version);
  assert.equal(env.arch, process.arch);
  assert.ok(env.ramMb > 0 && env.cpuCores >= 1);
  assert.ok(env.freeDiskMb === null || env.freeDiskMb >= 0);
  const r = checkPrerequisitesLive({ diskPath: tmp });
  assert.ok(r.checks.some((c) => c.name === "node" && c.ok));
  assert.ok(r.checks.some((c) => c.name === "írhatóság"));
  // lehetetlen minimumokkal biztosan bukik
  const bad = checkPrerequisitesLive({ diskPath: tmp, minNodeMajor: 999 });
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.length >= 1);
});

test("443 portellenorzes elo: szabad es foglalt", async () => {
  const free = await checkPortFree(0);
  assert.equal(free.free, true);
  const srv = net.createServer();
  await new Promise((res) => srv.listen(0, "127.0.0.1", res));
  try {
    const occupied = await checkPortFree(srv.address().port);
    assert.equal(occupied.free, false);
  } finally {
    await new Promise((res) => srv.close(res));
  }
});

test("441 telepito --check JSON generator + argv parser", () => {
  const args = parseInstallerCheckArgs(
    ["--check", "--version=0.9.31", "--disk-path", tmp]);
  assert.equal(args.mode, "check");
  assert.equal(args.json, true);
  assert.equal(args.version, "0.9.31");
  assert.equal(args.diskPath, tmp);
  assert.ok(parseInstallerCheckArgs(["--bogus"]).errors.length === 1);
  const r = installerCheckJsonLive({ version: "0.9.31", diskPath: tmp });
  const parsed = JSON.parse(r.json);
  assert.equal(parsed.tool, "novaswarm-installer");
  assert.equal(parsed.mode, "check");
  assert.equal(parsed.environment.node, process.version);
  assert.equal(parsed.summary.total, parsed.checks.length);
  assert.equal(r.exitCode, r.ok ? 0 : 1);
  const bad = installerCheckJsonLive({ diskPath: tmp, minNodeMajor: 999 });
  assert.equal(bad.ok, false);
  assert.equal(bad.exitCode, 1);
});

const SECRET = "teszt-alairo-titok-0123456789";

test("445 OTA manifeszt fajlbol + HMAC alairas/ellenorzes", () => {
  const pkg = write("pkg.bin", Buffer.alloc(4096, 7));
  const manifest = manifestFromFileLive(pkg,
    { version: "0.9.31", channel: "stable" });
  assert.equal(manifest.sizeBytes, 4096);
  assert.equal(manifest.sha256, hashFileSha256(pkg));
  const signed = signOtaManifestLive(manifest, { hmacSecret: SECRET });
  assert.equal(signed.algorithm, "HMAC-SHA256");
  assert.equal(verifyOtaManifestLive(signed, { hmacSecret: SECRET }).valid,
    true);
  const tampered = { ...signed,
    manifest: { ...manifest, version: "0.9.99" } };
  assert.equal(verifyOtaManifestLive(tampered,
    { hmacSecret: SECRET }).valid, false);
  assert.equal(verifyOtaManifestLive(signed,
    { hmacSecret: "masik-titok-0123456789" }).valid, false);
  assert.throws(() => signOtaManifestLive(manifest, { hmacSecret: "rovid" }));
});

test("445 OTA manifeszt Ed25519 kulcsparral", () => {
  const manifest = { version: "0.9.31", channel: "beta",
    sha256: "b".repeat(64), sizeBytes: 10,
    releasedAt: "2026-12-27T00:00:00Z" };
  const keys = generateOtaKeyPair();
  assert.match(keys.publicKeyPem, /BEGIN PUBLIC KEY/);
  assert.match(keys.privateKeyPem, /BEGIN PRIVATE KEY/);
  const signed = signOtaManifestLive(manifest,
    { privateKeyPem: keys.privateKeyPem });
  assert.equal(signed.algorithm, "Ed25519");
  assert.equal(verifyOtaManifestLive(signed,
    { publicKeyPem: keys.publicKeyPem }).valid, true);
  const other = generateOtaKeyPair();
  assert.equal(verifyOtaManifestLive(signed,
    { publicKeyPem: other.publicKeyPem }).valid, false);
  const tampered = { ...signed,
    manifest: { ...manifest, sizeBytes: 11 } };
  assert.equal(verifyOtaManifestLive(tampered,
    { publicKeyPem: keys.publicKeyPem }).valid, false);
  // rossz kulcstipus oszinten bukik, nem dob
  assert.equal(verifyOtaManifestLive(signed,
    { hmacSecret: SECRET }).valid, false);
  // kanonikus JSON: kulcssorrend nem szamit
  assert.equal(canonicalJson({ b: 1, a: [2] }), canonicalJson({ a: [2], b: 1 }));
});

test("451 health/ready elo adatokbol", () => {
  const r = healthReadyLive({ version: "0.9.31", diskPath: tmp });
  assert.equal(r.health.statusCode, 200);
  assert.equal(JSON.parse(r.health.json).version, "0.9.31");
  assert.ok(r.probes.some((p) => p.name === "folyamat" && p.ok));
  const bad = healthReadyLive({ version: "0.9.31", diskPath: tmp,
    components: { db: { ok: false, critical: true } } });
  assert.equal(bad.health.statusCode, 200);
  assert.equal(bad.ready.statusCode, 503);
  assert.ok(bad.ready.body.down.includes("db"));
});

test("446 rollback dontes elo health adatokbol, vegrehajtas kapu mogott", () => {
  const crit = rollbackDecisionFromLiveHealth({ diskPath: tmp,
    components: { db: { ok: false, critical: true } },
    soakMinutesElapsed: 60 });
  assert.equal(crit.decision, "rollback");
  assert.equal(crit.executesRollback, false);
  assert.equal(crit.needsApproval, true);
  const streak = rollbackDecisionFromLiveHealth({ diskPath: tmp,
    consecutiveFailures: 3, soakMinutesElapsed: 60 });
  assert.equal(streak.decision, "rollback");
  const soak = rollbackDecisionFromLiveHealth({ diskPath: tmp,
    soakMinutesElapsed: 0, requiredSoakMinutes: 10 });
  assert.equal(soak.decision, "várj");
  assert.equal(updateHealthFailureStreak(2, false), 3);
  assert.equal(updateHealthFailureStreak(2, true), 0);
  assert.ok(collectLiveProbes({ diskPath: tmp }).length >= 4);
});

test("449 backup validator hash+meret+kor valos fajlon", () => {
  const backup = write("backup.tar", "mentes-tartalom".repeat(100));
  const sha = hashFileSha256(backup);
  const ok = validateBackupFileLive(backup,
    { expectedSha256: sha, maxAgeHours: 24 });
  assert.equal(ok.ok, true);
  assert.equal(ok.sha256, sha);
  assert.ok(ok.sizeBytes > 0 && ok.ageHours < 1);
  assert.equal(validateBackupFileLive(backup,
    { expectedSha256: "0".repeat(64) }).ok, false);
  assert.equal(validateBackupFileLive(backup,
    { expectedSizeBytes: 1 }).ok, false);
  const old = validateBackupFileLive(backup,
    { maxAgeHours: 1, nowMs: Date.now() + 48 * 3600000 });
  assert.equal(old.ok, false);
  assert.equal(validateBackupFileLive(path.join(tmp, "nincs")).ok, false);
  const ext = validateExternalBackupLive({
    target: { kind: "s3", url: "https://example.com/bucket",
      encrypted: true, retentionDays: 30, testRestorePlanned: true },
    filePath: backup, expectedSha256: sha });
  assert.equal(ext.ok, true);
  assert.equal(ext.gate.autoEnable, false);
  const local = validateExternalBackupLive({
    target: { kind: "local", path: tmp, encrypted: true },
    filePath: backup });
  assert.equal(local.ok, false);
});

test("450 config export/import elo fajlbol titokszuressel", () => {
  const cfgPath = write("config.json", JSON.stringify({
    language: "hu", apiKey: "sk-1234567890abcdefghij",
    nested: { password: "titok123", port: 8080 } }));
  const exp = exportConfigFileLive(cfgPath, { appVersion: "0.9.31" });
  assert.equal(exp.ok, true);
  assert.equal(exp.payload.config.language, "hu");
  assert.equal(exp.payload.config.apiKey, "[REDAKTÁLVA]");
  assert.ok(!exp.json.includes("titok123"));
  assert.deepEqual(exp.removedSecrets.sort(),
    ["apiKey", "nested.password"]);
  assert.equal(exportConfigFileLive(path.join(tmp, "nincs.json")).ok, false);
  const plan = importConfigPlanLive(exp.json, {
    currentConfig: { language: "en", apiKey: "meglevo-titok" },
    knownKeys: ["language", "apiKey", "nested"] });
  assert.equal(plan.ok, true);
  assert.equal(plan.writes, false);
  assert.equal(plan.requiresApproval, true);
  assert.equal(plan.mergedConfig.language, "hu");
  // redaktalt ertek nem irja felul a meglevo titkot
  assert.equal(plan.mergedConfig.apiKey, "meglevo-titok");
  assert.ok(plan.changedKeys.includes("language"));
  assert.equal(importConfigPlanLive("{nem json").ok, false);
  assert.equal(importConfigPlanLive(
    { schemaVersion: 99, config: {} }).ok, false);
});

test("452 naplorotacio elo fajlokbol, torles kapu mogott", () => {
  const dir = fs.mkdtempSync(path.join(tmp, "logs-"));
  for (let i = 0; i < 9; i++)
    fs.writeFileSync(path.join(dir, `app.log.${i}`), "x".repeat(1024));
  const r = inspectLogsLive({ logDir: dir, maxLogMb: 0.0001, keepFiles: 7 });
  assert.equal(r.ok, true);
  assert.equal(r.files.length, 9);
  assert.ok(r.totalMb > 0);
  assert.ok(r.decision.action !== "none" || r.diskUsedPct >= 85);
  assert.equal(r.executes, false);
  assert.equal(inspectLogsLive({ logDir: path.join(tmp, "nincs") }).ok, false);
});

test("454 DB karbantartas: SQLite-fejlec, terv, tervellenorzo", () => {
  const head = Buffer.alloc(4096);
  head.write("SQLite format 3\0", 0, "latin1");
  head.writeUInt16BE(4096, 16); // page size
  head.writeUInt32BE(100, 28); // page count
  head.writeUInt32BE(30, 36); // freelist pages -> 30%
  const dbPath = write("test.db", head);
  const r = inspectDatabaseLive(dbPath, { hour: 3 });
  assert.equal(r.ok, true);
  assert.equal(r.isSqlite, true);
  assert.equal(r.pageSize, 4096);
  assert.equal(r.freelistPct, 30);
  assert.equal(r.decision.action, "vacuum-and-analyze");
  assert.equal(r.decision.runNow, true);
  assert.ok(r.plan.some((s) => s.includes("mentés")));
  assert.equal(r.executes, false);
  const notDb = inspectDatabaseLive(write("nem.db", "hello"));
  assert.equal(notDb.ok, false);
  assert.equal(inspectDatabaseLive(path.join(tmp, "nincs.db")).ok, false);
  assert.equal(validateDbMaintenancePlan({ steps: r.plan, inWindow: true,
    backupVerified: true }).ok, true);
  assert.equal(validateDbMaintenancePlan({ steps: ["VACUUM"],
    inWindow: true, backupVerified: false }).ok, false);
  assert.equal(validateDbMaintenancePlan({ steps: r.plan, inWindow: false,
    backupVerified: true }).ok, false);
});

test("455 idoszinkron elteres mintakbol medianal", () => {
  const r = estimateTimeOffsetFromSamples([
    { sentAtMs: 0, serverTimeMs: 5000, receivedAtMs: 100 },
    { sentAtMs: 1000, serverTimeMs: 6100, receivedAtMs: 1200 },
    { sentAtMs: 2000, serverTimeMs: 999999, receivedAtMs: 2100 },
  ]);
  assert.equal(r.ok, true);
  assert.equal(r.sampleCount, 3);
  assert.ok(Math.abs(r.offsetMs - 5000) < 200); // median, kilogo minta nem szamit
  assert.equal(r.level, "figyelmeztetés");
  assert.equal(estimateTimeOffsetFromSamples([]).ok, false);
  const http = timeOffsetFromHttpDate(new Date(60000).toUTCString(),
    { sentAtMs: 0, receivedAtMs: 0 });
  assert.equal(http.offsetMs, 60000);
  assert.equal(http.level, "kritikus");
  assert.equal(timeOffsetFromHttpDate("nem datum",
    { sentAtMs: 0, receivedAtMs: 0 }).ok, false);
});

test("456 SD kopas irasmennyisegbol es diskstats-bol", () => {
  const light = sdWearFromWrites({ totalWrittenMb: 2000, periodDays: 10,
    cardSizeGb: 32 });
  assert.equal(light.writesPerDayMb, 200);
  assert.equal(light.level, "ok");
  assert.ok(light.remainingYears > 5);
  const heavy = sdWearFromWrites({ totalWrittenMb: 100000, periodDays: 1,
    cardSizeGb: 32, swapOnSd: true });
  assert.equal(heavy.level, "kritikus");
  assert.ok(heavy.measures.some((m) => m.includes("swap")));
  const worn = sdWearFromWrites({ totalWrittenMb: 200, periodDays: 1,
    enduranceTbw: 32, alreadyWrittenTb: 31 });
  assert.ok(worn.remainingYears < worn.estimatedYears);
  const stats = parseDiskStats(
    " 179 0 mmcblk0 100 0 2000 10 50 0 204800 5 0 15 20\n" +
    " 8 0 sda 1 0 2 3 4 0 5 6 0 7 8\n", "mmcblk0");
  assert.equal(stats.sectorsWritten, 204800);
  assert.equal(stats.writtenMb, 100);
  assert.equal(parseDiskStats("", "mmcblk0"), null);
  const live = sdWearLive({ periodDays: 30,
    diskStatsPath: path.join(tmp, "nincs-diskstats") });
  assert.equal(live.ok, false); // oszinten jelzi, nem talal ki adatot
});

test("457 frissitesi ablak elo oraval es verzio-osszehasonlitas", () => {
  assert.equal(compareVersions("0.9.31", "0.9.29"), 1);
  assert.equal(compareVersions("0.9.31", "0.9.31"), 0);
  assert.equal(compareVersions("0.9.31-beta.1", "0.9.31"), -1);
  const inWin = checkUpdateWindowLive({ channel: "stable",
    targetVersion: "0.9.31", currentVersion: "0.9.29",
    now: new Date(2026, 11, 27, 3, 0) });
  assert.equal(inWin.decision, "mehet");
  assert.equal(inWin.inWindow, true);
  assert.equal(inWin.updateAvailable, true);
  const out = checkUpdateWindowLive({ channel: "stable",
    targetVersion: "0.9.31", currentVersion: "0.9.29",
    now: new Date(2026, 11, 27, 12, 0) });
  assert.equal(out.decision, "várakozás");
  assert.equal(out.minutesUntilWindowStart, 14 * 60);
  const none = checkUpdateWindowLive({ channel: "stable",
    targetVersion: "0.9.31", currentVersion: "0.9.31",
    now: new Date(2026, 11, 27, 3, 0) });
  assert.equal(none.decision, "nincs-frissítés");
  const pre = checkUpdateWindowLive({ channel: "stable",
    targetVersion: "0.9.32-beta.1", currentVersion: "0.9.31",
    now: new Date(2026, 11, 27, 3, 0) });
  assert.equal(pre.decision, "tiltott");
  assert.equal(inWin.executes, false);
});

test("459 redaktalt diagnosztika elo adatokbol, titok nelkul", () => {
  const logPath = write("app.log",
    "indul\nAuthorization: Bearer titoktoken123\npassword=titok123\n");
  const d = diagnosticBundleLive({ version: "0.9.31", diskPath: tmp,
    config: { language: "hu", apiKey: "sk-1234567890abcdefghij" },
    logFiles: [logPath] });
  assert.equal(d.includesSecrets, false);
  assert.equal(d.writes, false);
  assert.ok(d.redactions >= 3);
  assert.ok(!d.json.includes("titoktoken123"));
  assert.ok(!d.json.includes("titok123"));
  assert.ok(!d.json.includes("sk-1234567890"));
  assert.equal(d.bundle.system.node, process.version);
  assert.equal(d.bundle.config.language, "hu");
});

test("460 helyreallitasi allapotgep teljes ut es ervenytelen atmenet", () => {
  let run = createRecoveryRun("sd-death",
    { backupAgeHours: 2, hasExternalBackup: true });
  assert.equal(run.state, "idle");
  assert.equal(advanceRecovery(run, "restored").allowed, false);
  const seq = ["start", "assessed", "backup-ok", "restored", "verified",
    "smoke-ok"];
  let last;
  for (const ev of seq) {
    last = advanceRecovery(run, ev);
    assert.equal(last.allowed, true, ev);
    if (ev === "backup-ok") assert.equal(last.requiresApproval, true);
    run = last.run;
  }
  assert.equal(run.state, "done");
  assert.equal(last.progressPct, 100);
  assert.equal(run.history.length, seq.length);
  // backup-bad -> failed, onnan ujraindithato
  let r2 = createRecoveryRun("db-corrupt");
  r2 = advanceRecovery(r2, "start").run;
  r2 = advanceRecovery(r2, "assessed").run;
  const bad = advanceRecovery(r2, "backup-bad");
  assert.equal(bad.run.state, "failed");
  assert.equal(advanceRecovery(bad.run, "start").allowed, true);
  assert.equal(advanceRecovery(bad.run, "reset").run.state, "idle");
});

test("magyar parancsok elo adatokkal", () => {
  assert.match(handleRound502c("441-460 elo javaslat statusz"),
    /14 implemented-live/);
  assert.match(handleRound502c("elo elofeltetelek"), /Node/);
  const check = handleRound502c("telepito --check");
  assert.match(check, /novaswarm-installer/);
  assert.match(handleRound502c("elo health"), /Health: 200/);
  assert.match(handleRound502c("frissitesi ablak most 0.9.31"),
    /Frissítési ablak/);
  assert.match(handleRound502c("elo diagnosztika"), /Redaktált/);
  assert.match(handleRound502c("helyreallitasi allapotgep"), /restoring/);
  assert.match(handleRound502c("ota manifeszt alairas"), /Ed25519/);
  assert.match(handleRound502c("backup validalas"), /sha256/);
  assert.match(handleRound502c("sd kopas elo iras 100000"), /kritikus/);
  assert.match(handleRound502c("idoszinkron elteres 45 masodperc"),
    /kritikus/);
  assert.equal(handleRound502c("milyen az ido holnap?"), null);
});
