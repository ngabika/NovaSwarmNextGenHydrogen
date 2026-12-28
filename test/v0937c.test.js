// 0.9.38 C csomag: autonómia-profilok (Biztonságos/Önálló/Teljes/
// Egyéni) leképezése a meglévő cfg-kapcsolókra, garanciák, sudo -n
// exec-terv, exec-timeoutok. A modul a szülő integrációs lépésében
// kerül be az index/tsconfig alá; addig a teszt maga fordítja le a
// saját fájlját egy ideiglenes mappába, hogy önállóan is zöld legyen
// és ne hagyjon új fájlt a repóban.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(tmpdir(), "novaswarm-autonomy-"));
execFileSync(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  "server/system/autonomy.ts",
  "--outDir", outDir,
  "--rootDir", "server/system",
  "--module", "NodeNext", "--moduleResolution", "NodeNext",
  "--target", "ES2022", "--strict", "--skipLibCheck",
  "--noUncheckedIndexedAccess", "--types", "node",
], { cwd: root, stdio: "inherit" });
const A = await import(pathToFileURL(join(outDir, "autonomy.js")).href);
test.after(() => rmSync(outDir, { recursive: true, force: true }));

test("négy profil, magyar címkék, ismeretlenre fail-closed Biztonságos", () => {
  assert.deepEqual([...A.AUTONOMY_PROFILE_IDS],
    ["safe", "independent", "full", "custom"]);
  assert.equal(A.autonomyProfileLabelHu("safe"), "Biztonságos");
  assert.equal(A.autonomyProfileLabelHu("independent"), "Önálló");
  assert.equal(A.autonomyProfileLabelHu("full"), "Teljes");
  assert.equal(A.autonomyProfileLabelHu("custom"), "Egyéni");
  assert.equal(A.autonomyProfileLabelHu("akarmi"), "Biztonságos");
  assert.equal(A.resolveAutonomyProfile("akarmi").profileId, "safe");
  assert.equal(A.resolveAutonomyProfile(undefined).profileId, "safe");
  assert.equal(A.isAutonomyProfileId("full"), true);
  assert.equal(A.isAutonomyProfileId("FULL"), false);
});

test("Biztonságos: root/skill/auto-MCP/dreaming KI, őrszem+keret BE", () => {
  const r = A.resolveAutonomyProfile("safe");
  assert.deepEqual(r.switches, {
    rootAccess: false, skillsEnabled: false, autoMcpEnabled: false,
    dreamingEnabled: false, lanWatchEnabled: true,
    dailyCostLimitEnabled: true, backupSchedule: "daily",
  });
  assert.ok(Object.values(r.approval).every((v) => v === true));
  assert.deepEqual(r.timeouts,
    { rootExecMs: 30000, sandboxMs: 10000, mcpRequestMs: 15000 });
});

test("Önálló és Teljes kapcsolói azonosak (telítődés), szabályuk eltér", () => {
  const ind = A.resolveAutonomyProfile("independent");
  const full = A.resolveAutonomyProfile("full");
  assert.deepEqual(ind.switches, full.switches);
  assert.ok(Object.values(ind.switches).every((v) => v === true || v === "daily"));
  // Önálló: destruktív/külső/OS/router jóváhagyással, a többi maga.
  assert.equal(ind.approval.destructive, true);
  assert.equal(ind.approval.externalWrite, true);
  assert.equal(ind.approval.osUpdate, true);
  assert.equal(ind.approval.routerChange, true);
  assert.equal(ind.approval.selfModify, false);
  assert.equal(ind.approval.haControl, false);
  // Teljes: nincs jóváhagyás-kérés, de költségkeret BE marad.
  assert.ok(Object.values(full.approval).every((v) => v === false));
  assert.equal(full.switches.dailyCostLimitEnabled, true);
  assert.deepEqual(ind.timeouts,
    { rootExecMs: 60000, sandboxMs: 60000, mcpRequestMs: 30000 });
  assert.deepEqual(full.timeouts,
    { rootExecMs: 300000, sandboxMs: 300000, mcpRequestMs: 60000 });
});

test("profil-patch csak kezelt kapcsolókat tartalmaz, pénzt/állapotot nem", () => {
  for (const id of A.AUTONOMY_PROFILE_IDS) {
    const r = A.resolveAutonomyProfile(id, { lockdown: true }, {
      spendCapUsd: 9999, lockdown: false, mcpServers: [],
    });
    assert.deepEqual(Object.keys(r.switches).sort(), [
      "autoMcpEnabled", "backupSchedule", "dailyCostLimitEnabled",
      "dreamingEnabled", "lanWatchEnabled", "rootAccess", "skillsEnabled",
    ]);
    for (const banned of ["lockdown", "emergencyStop", "spendCapUsd",
      "dailyCostLimitUsd", "dreamingCapUsd", "mcpServers", "authHash"])
      assert.equal(banned in r.switches, false, `${id}:${banned}`);
  }
});

test("garanciák minden profilban BE, kikapcsolási kísérlet elutasítva", () => {
  for (const id of A.AUTONOMY_PROFILE_IDS) {
    const r = A.resolveAutonomyProfile(id, {}, {
      auditLog: false, lockdown: false, snapshotBeforeSelfModify: false,
      snapshotBeforeDestructive: false, execTimeoutAlways: false,
      vaultSecretsOnly: false,
    });
    assert.ok(Object.values(r.guarantees).every((v) => v === true), id);
  }
  const e = A.enforceGuarantees({ auditLog: false, lockdown: false, x: 1 });
  assert.deepEqual(e.rejectedDisableAttempts.sort(), ["auditLog", "lockdown"]);
  assert.ok(Object.values(e.guarantees).every((v) => v === true));
  assert.deepEqual(A.enforceGuarantees().rejectedDisableAttempts, []);
  assert.ok(Object.isFrozen(A.AUTONOMY_GUARANTEES));
  assert.ok(Object.isFrozen(A.AUTONOMY_PROFILES.full.switches));
});

test("readAutonomySwitches: meglévő alapérték-szemantika, fail-closed", () => {
  // Üres cfg: root KI (csak ===true BE), többi BE (!==false), backup daily.
  assert.deepEqual(A.readAutonomySwitches({}), {
    rootAccess: false, skillsEnabled: true, autoMcpEnabled: true,
    dreamingEnabled: true, lanWatchEnabled: true,
    dailyCostLimitEnabled: true, backupSchedule: "daily",
  });
  assert.equal(A.readAutonomySwitches({ rootAccess: "igen" }).rootAccess, false);
  assert.equal(A.readAutonomySwitches({ skillsEnabled: false }).skillsEnabled, false);
  assert.equal(A.readAutonomySwitches({ backupSchedule: "soha" }).backupSchedule, "daily");
  assert.equal(A.readAutonomySwitches({ backupSchedule: "weekly" }).backupSchedule, "weekly");
  assert.equal(A.readAutonomySwitches(null).rootAccess, false);
  const evil = {};
  Object.defineProperty(evil, "rootAccess", { get() { throw new Error("x"); } });
  assert.equal(A.readAutonomySwitches(evil).rootAccess, false);
});

test("detect: kész profilok, Önálló/Teljes csak tárolt id-val különül el", () => {
  const safeCfg = { ...A.AUTONOMY_PROFILES.safe.switches };
  const indCfg = { ...A.AUTONOMY_PROFILES.independent.switches };
  assert.equal(A.detectAutonomyProfile(safeCfg), "safe");
  assert.equal(A.detectAutonomyProfile(indCfg), "independent");
  assert.equal(A.detectAutonomyProfile(indCfg, "full"), "full");
  // Tárolt "full" nem érvényes, ha a kapcsolók nem Teljes-állásúak.
  assert.equal(A.detectAutonomyProfile(safeCfg, "full"), "safe");
  assert.equal(A.detectAutonomyProfile({ rootAccess: false }), "custom");
  assert.equal(A.detectAutonomyProfile({}), "custom");
});

test("Egyéni: cfg-állás + érvényes felülírás, tiltott kulcs elutasítva", () => {
  const r = A.resolveAutonomyProfile("custom",
    { rootAccess: true, skillsEnabled: true },
    { rootAccess: false, backupSchedule: "weekly", destructive: false,
      rootExecMs: 5000, auditLog: false, spendCapUsd: 1,
      lockdown: false, ismeretlen: true, skillsEnabled: "igen" });
  assert.equal(r.profileId, "custom");
  assert.equal(r.switches.rootAccess, false);
  assert.equal(r.switches.backupSchedule, "weekly");
  assert.equal(r.switches.skillsEnabled, true); // érvénytelen felülírás nem ír
  assert.equal(r.approval.destructive, false);
  assert.equal(r.approval.externalWrite, true); // óvatos Önálló-alap
  assert.equal(r.timeouts.rootExecMs, 5000);
  const rejected = r.rejected.map((x) => x.key).sort();
  assert.deepEqual(rejected,
    ["auditLog", "ismeretlen", "lockdown", "skillsEnabled", "spendCapUsd"]);
  assert.match(r.rejected.find((x) => x.key === "auditLog").reasonHu,
    /garancia/);
  assert.deepEqual(A.validateCustomOverrides(null).rejected, []);
  assert.equal(A.validateCustomOverrides("x").rejected.length, 1);
  assert.equal(A.validateCustomOverrides([1]).rejected.length, 1);
});

test("exec-timeout nem kapcsolható ki és plafonja van", () => {
  assert.equal(A.normalizeExecTimeout("rootExecMs", 0), 60000);
  assert.equal(A.normalizeExecTimeout("rootExecMs", -5), 60000);
  assert.equal(A.normalizeExecTimeout("rootExecMs", NaN), 60000);
  assert.equal(A.normalizeExecTimeout("rootExecMs", Infinity), 60000);
  assert.equal(A.normalizeExecTimeout("rootExecMs", undefined), 60000);
  assert.equal(A.normalizeExecTimeout("rootExecMs", 10 ** 12), 300000);
  assert.equal(A.normalizeExecTimeout("sandboxMs", 1), 50);
  assert.equal(A.normalizeExecTimeout("sandboxMs", undefined), 10000);
  assert.equal(A.normalizeExecTimeout("mcpRequestMs", 10 ** 9), 120000);
  assert.deepEqual(A.normalizeExecTimeouts(null),
    { rootExecMs: 60000, sandboxMs: 10000, mcpRequestMs: 30000 });
  for (const id of A.AUTONOMY_PROFILE_IDS) {
    const t = A.resolveAutonomyProfile(id).timeouts;
    for (const [k, v] of Object.entries(t)) {
      assert.ok(v >= A.EXEC_TIMEOUT_LIMITS[k].minMs, `${id}:${k}`);
      assert.ok(v <= A.EXEC_TIMEOUT_LIMITS[k].maxMs, `${id}:${k}`);
    }
  }
});

test("LOCKDOWN/vészleállító minden profilt blokkol, Teljest is", () => {
  for (const id of A.AUTONOMY_PROFILE_IDS) {
    const d = A.decideAutonomyExecution(
      { profileId: id, action: "haControl", lockdown: true });
    assert.equal(d.allowed, false, id);
    assert.equal(d.blockedByLockdown, true, id);
  }
  const e = A.decideAutonomyExecution(
    { profileId: "full", action: "destructive", emergencyStopActive: true });
  assert.equal(e.allowed, false);
  assert.equal(e.snapshotRequired, true);
});

test("döntés: jóváhagyás profilonként, snapshot destruktív/önmódosítás előtt", () => {
  const full = A.decideAutonomyExecution(
    { profileId: "full", action: "destructive" });
  assert.equal(full.allowed, true);
  assert.equal(full.needsApproval, false);
  assert.equal(full.snapshotRequired, true); // Teljesben is garancia
  const ind = A.decideAutonomyExecution(
    { profileId: "independent", action: "destructive" });
  assert.equal(ind.allowed, false);
  assert.equal(ind.needsApproval, true);
  assert.equal(ind.snapshotRequired, true);
  const indHa = A.decideAutonomyExecution(
    { profileId: "independent", action: "haControl" });
  assert.equal(indHa.allowed, true);
  assert.equal(indHa.snapshotRequired, false);
  const self = A.decideAutonomyExecution(
    { profileId: "independent", action: "selfModify" });
  assert.equal(self.snapshotRequired, true);
  // Ismeretlen műveletfajta: fail-closed jóváhagyás kell.
  const unknown = A.decideAutonomyExecution(
    { profileId: "full", action: "akarmi" });
  assert.equal(unknown.needsApproval, true);
  assert.equal(unknown.allowed, false);
});

test("sudo -n terv: argv-forma, külső shell és escape nélkül, scrubbed env", () => {
  const cmd = "echo 'a b' && systemctl restart x; echo $(whoami)";
  const p = A.planSudoExec(cmd, { profileId: "independent", uid: 1000 });
  assert.equal(p.ok, true);
  assert.equal(p.file, "sudo");
  assert.deepEqual(p.args, ["-n", "--", "/bin/bash", "-c", cmd]);
  assert.equal(p.shell, false);
  assert.equal(p.interactive, false);
  assert.equal(p.usesSudo, true);
  assert.equal(p.timeoutMs, 60000);
  assert.equal(p.maxBufferBytes, 1024 * 1024);
  assert.deepEqual(Object.keys(p.env).sort(),
    ["HOME", "LANG", "PATH", "TZ"]);
  assert.equal(p.env.HOME, "/root");
  // Profil-timeout és felülírás normalizálva; timeout nem kapcsolható ki.
  assert.equal(A.planSudoExec("id", { profileId: "full" }).timeoutMs, 300000);
  assert.equal(A.planSudoExec("id", { timeoutMs: 0 }).timeoutMs, 60000);
  assert.equal(A.planSudoExec("id", { timeoutMs: 10 ** 9 }).timeoutMs, 300000);
  // Már root folyamatnál sudo kihagyható, egyébként kötelező.
  const rootPlan = A.planSudoExec("id", { uid: 0 });
  assert.equal(rootPlan.file, "/bin/bash");
  assert.deepEqual(rootPlan.args, ["-c", "id"]);
  assert.equal(rootPlan.usesSudo, false);
  // Üres/NUL parancs elutasítva, nem futtatható tervvel.
  for (const bad of ["", "   ", "id\0rm", null, undefined, 42]) {
    const b = A.planSudoExec(bad);
    assert.equal(b.ok, false, String(bad));
    assert.deepEqual(b.args, []);
    assert.ok(b.errorHu);
  }
});

test("összefoglaló magyarul, garanciát Teljesnél is kimondja", () => {
  const s = A.autonomySummaryHu("full");
  assert.match(s, /Autonómia: Teljes/);
  assert.match(s, /root=BE/);
  assert.match(s, /audit \+ LOCKDOWN \+ snapshot marad/);
  assert.match(s, /root exec 300000 ms/);
  const safe = A.autonomySummaryHu("safe");
  assert.match(safe, /root=KI/);
  assert.match(safe, /Jóváhagyással fut: destructive/);
});
