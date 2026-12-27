import test from "node:test";
import assert from "node:assert/strict";
import {
  PROPOSALS_501C, proposals501cSummary, redactSecrets, redactText,
  checkPrerequisites, formatInstallerCheckJson, installDryRunPlan,
  INSTALL_STEPS, installResumeDecision, installTransition,
  validateOtaManifest, signOtaManifest, verifyOtaManifest,
  otaRollbackDecision, rollbackDrillPlan, evaluateRollbackDrill,
  validateExternalBackupTarget, exportConfigVersioned, validateConfigImport,
  CONFIG_SCHEMA_VERSION, healthReadyResponses, logRotationDecision,
  systemdResourceLimits, dbMaintenanceDecision, timeSyncAssessment,
  sdWearPlan, inMaintenanceWindow, updateChannelDecision,
  uninstallDataPlan, diagnosticBundle, disasterRecoveryPlan,
  handleRound501c,
} from "../dist/server/system/round501c.js";

test("PROPOSALS_501C: 441-460 teljes, oszinte statuszok, 447 mashol kesz", () => {
  assert.equal(PROPOSALS_501C.length, 20);
  assert.deepEqual(PROPOSALS_501C.map((p) => p.id),
    Array.from({ length: 20 }, (_, i) => 441 + i));
  assert.ok(PROPOSALS_501C.every((p) =>
    ["implemented-core", "prepared-gated", "implemented"].includes(p.status) &&
    p.title && p.note));
  assert.equal(PROPOSALS_501C.find((p) => p.id === 447).status, "implemented");
  assert.equal(PROPOSALS_501C.find((p) => p.id === 449).status, "prepared-gated");
  assert.equal(PROPOSALS_501C.find((p) => p.id === 458).status, "prepared-gated");
  assert.match(proposals501cSummary(), /20 javaslat/);
});

test("443 elofeltetelek: node/lemez/RAM/port", () => {
  const ok = checkPrerequisites({ nodeVersion: "v22.11.0", freeDiskMb: 8192,
    ramMb: 4096, arch: "arm64", os: "linux", portFree: true });
  assert.equal(ok.ok, true);
  const bad = checkPrerequisites({ nodeVersion: "v20.0.0", freeDiskMb: 100,
    ramMb: 512, portFree: false });
  assert.equal(bad.ok, false);
  assert.equal(bad.problems.length, 4);
  const warn = checkPrerequisites({ nodeVersion: "22", freeDiskMb: 1500, ramMb: 2048 });
  assert.equal(warn.ok, true);
  assert.equal(warn.warnings.length, 2);
  assert.equal(checkPrerequisites({}).ok, false);
});

test("441 telepito --check gepi JSON + exit code", () => {
  const pre = checkPrerequisites({ nodeVersion: "22", freeDiskMb: 4096, ramMb: 4096 });
  const good = formatInstallerCheckJson({ version: "0.9.30", checks: pre.checks });
  assert.equal(good.exitCode, 0);
  const parsed = JSON.parse(good.json);
  assert.equal(parsed.mode, "check");
  assert.equal(parsed.ok, true);
  assert.equal(parsed.summary.failed, 0);
  const bad = formatInstallerCheckJson({ checks: [{ name: "node", ok: false, detail: "regi" }] });
  assert.equal(bad.exitCode, 1);
  assert.equal(JSON.parse(bad.json).summary.failed, 1);
  assert.equal(formatInstallerCheckJson({ checks: [] }).ok, false);
});

test("442 dry-run terv: nem ir, jovahagyas kell", () => {
  const plan = installDryRunPlan({ version: "0.9.30" });
  assert.equal(plan.dryRun, true);
  assert.equal(plan.writes, false);
  assert.equal(plan.requiresApprovalToExecute, true);
  assert.equal(plan.steps.length, INSTALL_STEPS.length);
  assert.ok(plan.steps.every((s) => s.writes === false));
  assert.equal(plan.estimatedDiskMb, 900);
});

test("444 megszakadt telepites: folytatas es allapotgep", () => {
  const p = { state: "interrupted",
    completedSteps: [INSTALL_STEPS[0], INSTALL_STEPS[1], INSTALL_STEPS[2]] };
  const d = installResumeDecision(p);
  assert.equal(d.canResume, true);
  assert.equal(d.resumeFromStep, INSTALL_STEPS[3]);
  assert.equal(d.skipSteps.length, 3);
  assert.equal(d.needsApproval, true);
  assert.equal(installResumeDecision({ state: "done",
    completedSteps: [...INSTALL_STEPS] }).canResume, false);
  let s = installTransition({ state: "not-started", completedSteps: [] }, "start");
  assert.equal(s.state, "preflight");
  s = installTransition(s, "step-done");
  assert.equal(s.state, "downloading");
  assert.ok(s.completedSteps.includes(INSTALL_STEPS[0]));
  s = installTransition(s, "interrupt");
  assert.equal(s.state, "interrupted");
  s = installTransition(s, "resume");
  assert.equal(s.allowed, true);
  assert.equal(installTransition({ state: "done", completedSteps: [] }, "start").allowed, false);
  const failed = installTransition({ state: "installing", completedSteps: [] }, "fail");
  assert.equal(failed.failedStep, INSTALL_STEPS[3]);
});

const MANIFEST = { version: "0.9.30", channel: "stable",
  sha256: "a".repeat(64), sizeBytes: 123456, releasedAt: "2026-12-27T00:00:00Z" };
const SECRET = "teszt-alairo-titok-0123456789";

test("445 alairt OTA-manifeszt HMAC generalas/ellenorzes", () => {
  assert.deepEqual(validateOtaManifest(MANIFEST), []);
  assert.ok(validateOtaManifest({ ...MANIFEST, sha256: "xyz" }).length > 0);
  const signed = signOtaManifest(MANIFEST, SECRET);
  assert.equal(signed.algorithm, "HMAC-SHA256");
  assert.match(signed.signature, /^[0-9a-f]{64}$/);
  assert.equal(verifyOtaManifest(signed, SECRET).valid, true);
  // kulcssorrend nem szamit (kanonikus JSON)
  const reordered = { releasedAt: MANIFEST.releasedAt, sizeBytes: MANIFEST.sizeBytes,
    sha256: MANIFEST.sha256, channel: "stable", version: "0.9.30" };
  assert.equal(signOtaManifest(reordered, SECRET).signature, signed.signature);
  const tampered = { manifest: { ...MANIFEST, version: "0.9.31" },
    signature: signed.signature };
  assert.equal(verifyOtaManifest(tampered, SECRET).valid, false);
  assert.equal(verifyOtaManifest(signed, "masik-titok-0123456789").valid, false);
  assert.equal(verifyOtaManifest({ manifest: MANIFEST, signature: "zz" }, SECRET).valid, false);
  assert.throws(() => signOtaManifest(MANIFEST, "rovid"));
  assert.throws(() => signOtaManifest({ ...MANIFEST, version: "x" }, SECRET));
});

test("446 OTA health-visszaallitas dontes", () => {
  assert.equal(otaRollbackDecision({ probes: [{ name: "db", ok: false, critical: true }] }).decision, "rollback");
  assert.equal(otaRollbackDecision({ probes: [{ name: "ui", ok: true }],
    consecutiveFailures: 3 }).decision, "rollback");
  assert.equal(otaRollbackDecision({ probes: [{ name: "ui", ok: false }] }).decision, "várj");
  assert.equal(otaRollbackDecision({ probes: [{ name: "ui", ok: true }],
    soakMinutesElapsed: 3 }).decision, "várj");
  assert.equal(otaRollbackDecision({ probes: [{ name: "ui", ok: true }],
    soakMinutesElapsed: 10 }).decision, "commit");
});

test("448 visszaallitasi proba terv + ertekelo", () => {
  const plan = rollbackDrillPlan({ backupAgeHours: 100 });
  assert.equal(plan.executesRestore, false);
  assert.equal(plan.needsApproval, true);
  assert.ok(plan.warnings.length > 0);
  assert.ok(plan.steps.some((s) => s.includes("ideiglenes")));
  const pass = evaluateRollbackDrill({ checksumOk: true, integrityOk: true,
    healthOk: true, smokeOk: true, durationMinutes: 12 });
  assert.equal(pass.passed, true);
  const fail = evaluateRollbackDrill({ checksumOk: false, integrityOk: true,
    healthOk: true, smokeOk: true, durationMinutes: 99 });
  assert.equal(fail.passed, false);
  assert.equal(fail.withinRto, false);
  assert.equal(fail.failures.length, 2);
});

test("449 kulso backupcel validator kapuval", () => {
  const ok = validateExternalBackupTarget({ kind: "s3",
    url: "https://example.com/bucket", encrypted: true,
    retentionDays: 30, testRestorePlanned: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.gate.autoEnable, false);
  assert.equal(ok.gate.requiresApproval, true);
  assert.equal(validateExternalBackupTarget({ kind: "local", path: "/tmp/b",
    encrypted: true }).ok, false);
  assert.equal(validateExternalBackupTarget({ kind: "sftp",
    url: "sftp://user:pass@example.com/b", encrypted: true }).ok, false);
  assert.equal(validateExternalBackupTarget({ kind: "usb",
    path: "/mnt/usb", encrypted: false }).ok, false);
  assert.ok(validateExternalBackupTarget({ kind: "nas", path: "/mnt/nas",
    encrypted: true, retentionDays: 2 }).warnings.length >= 1);
});

test("450 verziozott config export/import titokszuressel", () => {
  const exp = exportConfigVersioned({ language: "hu",
    apiKey: "sk-1234567890abcdefghij", nested: { password: "x", port: 8080 } },
    { appVersion: "0.9.30" });
  assert.equal(exp.schemaVersion, CONFIG_SCHEMA_VERSION);
  assert.equal(exp.includesSecrets, false);
  assert.equal(exp.config.language, "hu");
  assert.equal(exp.config.apiKey, "[REDAKTÁLVA]");
  assert.equal(exp.config.nested.password, "[REDAKTÁLVA]");
  assert.equal(exp.config.nested.port, 8080);
  assert.deepEqual(exp.removedSecrets.sort(), ["apiKey", "nested.password"]);
  const imp = validateConfigImport(exp, { knownKeys: ["language", "apiKey", "nested"] });
  assert.equal(imp.ok, true);
  assert.equal(validateConfigImport({ schemaVersion: 99, config: {} }).ok, false);
  assert.equal(validateConfigImport(null).ok, false);
  const withSecret = validateConfigImport({ schemaVersion: 1,
    config: { token: "abc", ismeretlen: 1 } }, { knownKeys: ["token"] });
  assert.equal(withSecret.ok, true);
  assert.equal(withSecret.config.token, "[REDAKTÁLVA]");
  assert.ok(withSecret.warnings.some((w) => w.includes("ismeretlen")));
});

test("451 health/ready valaszok", () => {
  const good = healthReadyResponses({ version: "0.9.30", uptimeSec: 61.9,
    components: { db: { ok: true, critical: true }, ui: { ok: true } } });
  assert.equal(good.health.statusCode, 200);
  assert.equal(good.ready.statusCode, 200);
  assert.equal(good.health.body.uptimeSec, 61);
  const bad = healthReadyResponses({ version: "0.9.30", uptimeSec: 5,
    components: { db: { ok: false, critical: true }, cache: { ok: false } } });
  assert.equal(bad.health.statusCode, 200);
  assert.equal(bad.health.body.status, "degraded");
  assert.equal(bad.ready.statusCode, 503);
  assert.deepEqual(bad.ready.body.down, ["db"]);
});

test("452 naplorotacio es lemezbeteles", () => {
  assert.equal(logRotationDecision({ logSizeMb: 10, diskUsedPct: 50 }).action, "none");
  assert.equal(logRotationDecision({ logSizeMb: 80, diskUsedPct: 50 }).action, "rotate");
  assert.equal(logRotationDecision({ logSizeMb: 10, diskUsedPct: 90 }).action, "rotate-and-prune");
  const crit = logRotationDecision({ logSizeMb: 10, diskUsedPct: 97 });
  assert.equal(crit.action, "critical-prune");
  assert.equal(crit.keepFiles, 2);
});

test("453 systemd eroforraskorlatok 2 GB Pi-re", () => {
  const r = systemdResourceLimits({ ramMb: 2048, cpuCores: 4 });
  assert.equal(r.memoryMaxMb, 1228);
  assert.equal(r.cpuQuotaPct, 300);
  assert.match(r.unitSnippet, /MemoryMax=1228M/);
  assert.match(r.unitSnippet, /CPUQuota=300%/);
  assert.match(r.unitSnippet, /TasksMax=512/);
  assert.ok(systemdResourceLimits({ ramMb: 256 }).memoryMaxMb >= 256);
});

test("454 DB karbantartas utemezes ablakkal", () => {
  const vacuum = dbMaintenanceDecision({ dbSizeMb: 400, freelistPct: 25, hour: 3 });
  assert.equal(vacuum.action, "vacuum-and-analyze");
  assert.equal(vacuum.runNow, true);
  const outside = dbMaintenanceDecision({ dbSizeMb: 400, freelistPct: 25, hour: 12 });
  assert.equal(outside.runNow, false);
  assert.equal(dbMaintenanceDecision({ dbSizeMb: 100, freelistPct: 12,
    daysSinceVacuum: 3, hour: 3 }).action, "analyze");
  assert.equal(dbMaintenanceDecision({ dbSizeMb: 100, freelistPct: 2,
    daysSinceVacuum: 3, hour: 3 }).action, "none");
});

test("455 idoszinkron elteres", () => {
  assert.equal(timeSyncAssessment(200).level, "ok");
  assert.equal(timeSyncAssessment(-5000).level, "figyelmeztetés");
  assert.equal(timeSyncAssessment(45000).level, "kritikus");
  assert.equal(timeSyncAssessment(-45000).offsetSec, -45);
});

test("456 SD kopas becsles es intezkedesek", () => {
  const light = sdWearPlan({ writesPerDayMb: 200, cardSizeGb: 32 });
  assert.equal(light.level, "ok");
  assert.ok(light.estimatedYears > 5);
  assert.match(light.assumption, /becsült/);
  const heavy = sdWearPlan({ writesPerDayMb: 100000, cardSizeGb: 32,
    swapOnSd: true });
  assert.equal(heavy.level, "kritikus");
  assert.ok(heavy.measures.some((m) => m.includes("swap")));
  assert.ok(heavy.measures.some((m) => m.includes("tmpfs")));
  assert.equal(sdWearPlan({ writesPerDayMb: 0 }).estimatedYears, null);
  assert.match(sdWearPlan({ writesPerDayMb: 100, enduranceTbw: 100 }).assumption,
    /gyártói/);
});

test("457 frissitesi csatorna es karbantartasi ablak", () => {
  assert.equal(inMaintenanceWindow(3, 2, 5), true);
  assert.equal(inMaintenanceWindow(12, 2, 5), false);
  assert.equal(inMaintenanceWindow(23, 22, 2), true);
  assert.equal(inMaintenanceWindow(1, 22, 2), true);
  assert.equal(updateChannelDecision({ channel: "stable",
    targetVersion: "0.9.30-beta.1", hour: 3 }).decision, "tiltott");
  assert.equal(updateChannelDecision({ channel: "beta",
    targetVersion: "0.9.30-beta.1", hour: 3 }).decision, "mehet");
  assert.equal(updateChannelDecision({ channel: "stable",
    targetVersion: "0.9.30", hour: 12 }).decision, "várakozás");
  assert.equal(updateChannelDecision({ channel: "stable",
    targetVersion: "0.9.30", hour: 12, emergency: true }).decision, "mehet");
});

test("458 eltavolito terv: adat alapbol marad, torles kapu mogott", () => {
  const def = uninstallDataPlan();
  assert.equal(def.executed, false);
  const byCat = Object.fromEntries(def.plan.map((p) => [p.category, p.action]));
  assert.equal(byCat["adatok és memória"], "megőrzés");
  assert.equal(byCat["biztonsági mentések"], "megőrzés");
  assert.equal(byCat["alkalmazásfájlok"], "törlés");
  assert.equal(def.canExecute, true);
  const wipe = uninstallDataPlan({ data: true, backups: true });
  assert.equal(wipe.canExecute, false);
  assert.match(wipe.gate, /TÖRLÉS/);
  assert.equal(uninstallDataPlan({ data: true },
    { confirmation: "TÖRLÉS" }).canExecute, true);
});

test("459 redaktalt diagnosztikai csomag", () => {
  const d = diagnosticBundle({ version: "0.9.30", uptimeSec: 100,
    components: { db: { ok: true } },
    config: { apiKey: "sk-1234567890abcdefghij", language: "hu" },
    environment: { TOKEN: "abc", LANG: "hu_HU" },
    logLines: ["indul", "Authorization: Bearer abcdef123456",
      "password=titok123 kesz", "https://user:pass@example.com/x"] });
  assert.equal(d.includesSecrets, false);
  assert.ok(d.redactions >= 4);
  const s = JSON.stringify(d.bundle);
  assert.ok(!s.includes("sk-1234567890"));
  assert.ok(!s.includes("titok123"));
  assert.ok(!s.includes("user:pass"));
  assert.equal(d.bundle.config.language, "hu");
  assert.ok(d.files.every((f) => f.bytes > 0));
  assert.equal(redactText("token: abc").redactions, 1);
  assert.deepEqual(redactSecrets({ a: { secret: "x" } }).redactedPaths, ["a.secret"]);
});

test("460 katasztrofa-helyreallitasi forgatokonyvek", () => {
  for (const sc of ["sd-death", "db-corrupt", "pi-death",
    "accidental-delete", "ransomware"]) {
    const p = disasterRecoveryPlan(sc, { backupAgeHours: 2,
      hasExternalBackup: true });
    assert.ok(p.steps.length >= 3, sc);
    assert.ok(p.rtoMinutes > 0, sc);
    assert.equal(p.warnings.length, 0, sc);
  }
  const noBackup = disasterRecoveryPlan("sd-death", {});
  assert.equal(noBackup.warnings.length, 2);
  assert.ok(disasterRecoveryPlan("ransomware", { backupAgeHours: 1 })
    .steps.some((s) => s.includes("leválasztása")));
});

test("magyar parancsok", () => {
  assert.match(handleRound501c("telepítési terv"), /dry-run/);
  assert.match(handleRound501c("előfeltételek"), /Node 22/);
  assert.match(handleRound501c("előfeltételek node 20 lemez 100 ram 512"),
    /hibák/);
  assert.match(handleRound501c("előfeltételek node 22 lemez 4096 ram 4096"),
    /rendben/);
  assert.match(handleRound501c("systemd limitek ram 2048"), /MemoryMax=1228M/);
  assert.match(handleRound501c("diagnosztika"), /Redaktált/);
  assert.match(handleRound501c("helyreállítási terv sd kártya"), /SD-kártya/);
  assert.match(handleRound501c("helyreállítási terv"), /Raspberry Pi/);
  assert.match(handleRound501c("visszaállítási próba"), /RTO/);
  assert.match(handleRound501c("külső backupcél"), /titkosítva/);
  assert.match(handleRound501c("config export"), /schemaVersion 1/);
  assert.match(handleRound501c("naplórotáció"), /85%/);
  assert.match(handleRound501c("időszinkron 45 másodperc"), /kritikus/);
  assert.match(handleRound501c("sd kopás írás 100000"), /kritikus/);
  assert.match(handleRound501c("frissítési csatorna"), /stable/);
  assert.match(handleRound501c("eltávolító"), /megőrzés/);
  assert.match(handleRound501c("441-460 javaslat státusz"), /20 javaslat/);
  assert.equal(handleRound501c("milyen az idő holnap?"), null);
});
