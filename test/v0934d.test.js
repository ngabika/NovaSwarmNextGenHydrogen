import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// 0.9.34 D csomag: gated platform/dashboard/enterprise. A modul a
// szülő integrációs lépésében kerül be az index/tsconfig alá; addig
// a teszt maga fordítja le a saját fájlját, hogy önállóan is zöld
// legyen (v0933e minta).
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
{
  execFileSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"),
    "server/system/round934d.ts",
    "--outDir", "dist/server/system",
    "--rootDir", "server/system",
    "--module", "NodeNext", "--moduleResolution", "NodeNext",
    "--target", "ES2022", "--strict", "--skipLibCheck",
    "--types", "node",
  ], { cwd: root, stdio: "inherit" });
}
const {
  PLATFORM_PROFILES, platformById, decidePlatform, planInstall,
  decideCliCommand, DASHBOARD_ROLES, DEFAULT_AUTH_POLICY,
  dashboardRoleById, authGateDecision, planUserProvisioning,
  TELEMETRY_POLICY, TELEMETRY_ALLOWED_FIELDS, buildTelemetryPreview,
  telemetryGateDecision, ENTERPRISE_FEATURES, enterpriseFeatureById,
  enterpriseGateDecision, HIDDEN_DEBUG_COMMANDS, debugGateDecision,
  scrubDebugText, ROUTER_FIELD_LABELS_HU, isWithinWindow,
  planRouterOptimizationWindow, evaluateRouterReadback,
  HA_DOMAIN_ACTIONS, HA_SENSITIVE_DOMAINS, haApprovalFingerprint,
  planHaControl, round934dSummary, handleRound934d,
} = await import("../dist/server/system/round934d.js");

test("platform regiszter: Pi az első és elsődleges, mac/win gated", () => {
  assert.equal(PLATFORM_PROFILES[0].id, "raspberry-pi");
  assert.equal(PLATFORM_PROFILES[0].support, "primary");
  assert.equal(platformById("macos").support, "prepared-gated");
  assert.equal(platformById("windows").support, "prepared-gated");
  assert.equal(platformById("nincs"), null);
  for (const p of PLATFORM_PROFILES) {
    assert.ok(p.prerequisitesHu.length >= 2);
    assert.ok(p.recommendedRamMb >= p.minRamMb);
  }
});

test("platform döntés: Pi Docker-kérés ellenére is natív elsődleges", () => {
  const pi = decidePlatform({ os: "linux", arch: "arm64",
    isRaspberryPi: true, ramMb: 2048, hasDocker: true,
    preferDocker: true });
  assert.equal(pi.ok, true);
  assert.equal(pi.recommendedId, "raspberry-pi");
  assert.equal(pi.isPrimary, true);
  assert.equal(pi.gated, false);
  assert.ok(pi.warningsHu.some((w) => w.includes("Docker")));
});

test("platform döntés: linux/docker/mac/win és ismeretlen kapu", () => {
  assert.equal(decidePlatform({ os: "linux", arch: "x64" })
    .recommendedId, "linux-x64");
  assert.equal(decidePlatform({ os: "linux", arch: "aarch64" })
    .recommendedId, "linux-arm64");
  assert.equal(decidePlatform({ os: "linux", arch: "x64",
    hasDocker: true, preferDocker: true }).recommendedId, "docker");
  const mac = decidePlatform({ os: "darwin", arch: "arm64" });
  assert.equal(mac.recommendedId, "macos");
  assert.equal(mac.gated, true);
  assert.equal(decidePlatform({ os: "windows", arch: "x64" }).gated,
    true);
  const unknown = decidePlatform({ os: "plan9", arch: "mips" });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.gated, true);
  assert.equal(unknown.recommendedId, null);
});

test("platform döntés: kevés RAM kapu, szűk RAM figyelmeztetés", () => {
  const low = decidePlatform({ isRaspberryPi: true, ramMb: 512 });
  assert.equal(low.gated, true);
  assert.ok(low.warningsHu.some((w) => w.includes("Kevés memória")));
  const tight = decidePlatform({ isRaspberryPi: true, ramMb: 1024 });
  assert.equal(tight.gated, false);
  assert.ok(tight.warningsHu.some((w) => w.includes("Szűk memória")));
});

test("telepítési terv: dry-run alap, kapuk, execute-ready feltételek", () => {
  const dry = planInstall("raspberry-pi");
  assert.equal(dry.mode, "dry-run");
  assert.equal(dry.canExecute, false);
  assert.equal(dry.executed, false);
  assert.ok(dry.stepsHu.some((s) => s.includes("readback")));
  assert.ok(dry.cliCommands.includes("novaswarm doctor"));
  const noBackup = planInstall("raspberry-pi",
    { approved: true, dryRun: false });
  assert.equal(noBackup.mode, "gated");
  assert.ok(noBackup.gateReasonsHu.some((r) => r.includes("mentés")));
  const ready = planInstall("raspberry-pi",
    { approved: true, backupDone: true, dryRun: false });
  assert.equal(ready.mode, "execute-ready");
  assert.equal(ready.canExecute, true);
  assert.equal(ready.executed, false); // a hívó hajt végre
  const mac = planInstall("macos",
    { approved: true, backupDone: true, dryRun: false });
  assert.equal(mac.canExecute, false); // platform-jóváhagyás is kell
  assert.equal(planInstall("macos", { approved: true,
    backupDone: true, platformApproved: true, dryRun: false })
    .canExecute, true);
  assert.equal(planInstall("nincs").ok, false);
});

test("CLI döntés: olvasó szabad, módosító jóváhagyással, ismeretlen nem", () => {
  for (const intent of ["status", "doctor", "logs"]) {
    const d = decideCliCommand(intent);
    assert.equal(d.ok, true);
    assert.equal(d.mutating, false);
    assert.equal(d.approvalRequired, false);
  }
  for (const intent of ["install", "update", "rollback"]) {
    const d = decideCliCommand(intent);
    assert.equal(d.mutating, true);
    assert.equal(d.approvalRequired, true);
  }
  const uninstall = decideCliCommand("uninstall");
  assert.equal(uninstall.approvalRequired, true);
  assert.equal(uninstall.confirmPhraseRequired, true);
  const unknown = decideCliCommand("rm-rf");
  assert.equal(unknown.ok, false);
  assert.equal(unknown.command, null);
});

test("auth alapállás: single-user, szerepkörök kapu mögött", () => {
  assert.equal(DEFAULT_AUTH_POLICY.mode, "single-user");
  assert.equal(DEFAULT_AUTH_POLICY.defaultRole, "owner");
  assert.equal(DEFAULT_AUTH_POLICY.multiUserEnabledByDefault, false);
  assert.equal(DEFAULT_AUTH_POLICY.rolesBehindGate, true);
  assert.deepEqual(DASHBOARD_ROLES.map((r) => r.id),
    ["owner", "operator", "viewer"]);
  assert.deepEqual(dashboardRoleById("viewer").permissions, ["read"]);
  assert.equal(dashboardRoleById("nincs"), null);
});

test("auth kapu: bejelentkezés, owner, viewer/operator korlátai", () => {
  assert.equal(authGateDecision({ action: "read" }).allowed, false);
  assert.equal(authGateDecision({ authenticated: true,
    role: "owner", action: "configure" }).allowed, true);
  assert.equal(authGateDecision({ authenticated: true,
    role: "ismeretlen", action: "read" }).allowed, false);
  // nem-owner szerepkör multi-user jóváhagyás nélkül nem él
  const viewerGated = authGateDecision({ authenticated: true,
    role: "viewer", action: "read" });
  assert.equal(viewerGated.allowed, false);
  assert.equal(viewerGated.gated, true);
  assert.equal(authGateDecision({ authenticated: true, role: "viewer",
    action: "read", multiUserApproved: true }).allowed, true);
  assert.equal(authGateDecision({ authenticated: true, role: "viewer",
    action: "operate", multiUserApproved: true }).allowed, false);
  assert.equal(authGateDecision({ authenticated: true,
    role: "operator", action: "operate",
    multiUserApproved: true }).allowed, true);
  assert.equal(authGateDecision({ authenticated: true,
    role: "operator", action: "debug",
    multiUserApproved: true }).allowed, false);
});

test("auth kapu: felhasználó-kezelés csak multi-user jóváhagyással", () => {
  const gated = authGateDecision({ authenticated: true, role: "owner",
    action: "manage_users" });
  assert.equal(gated.allowed, false);
  assert.match(gated.reasonHu, /kapu mögött/);
  assert.equal(authGateDecision({ authenticated: true, role: "owner",
    action: "manage_users", multiUserApproved: true }).allowed, true);
});

test("felhasználó-terv: single-user kapu, második owner tilos", () => {
  const gated = planUserProvisioning({ requestedRole: "viewer" });
  assert.equal(gated.canCreate, false);
  assert.equal(gated.gated, true);
  assert.equal(gated.created, false);
  const noOwnerApproval = planUserProvisioning({
    requestedRole: "viewer", multiUserApproved: true });
  assert.equal(noOwnerApproval.canCreate, false);
  const ok = planUserProvisioning({ requestedRole: "operator",
    multiUserApproved: true, approvedByOwner: true });
  assert.equal(ok.canCreate, true);
  assert.equal(ok.created, false);
  const secondOwner = planUserProvisioning({ requestedRole: "owner",
    existingUserCount: 1, multiUserApproved: true,
    approvedByOwner: true });
  assert.equal(secondOwner.canCreate, false);
  assert.match(secondOwner.reasonHu, /egy tulajdonos/);
  assert.equal(planUserProvisioning({ requestedRole: "nincs" }).ok,
    false);
});

test("telemetria politika és előnézet: csak allowlist mezők mennek", () => {
  assert.equal(TELEMETRY_POLICY.enabledByDefault, false);
  assert.equal(TELEMETRY_POLICY.previewRequired, true);
  assert.ok(TELEMETRY_ALLOWED_FIELDS.includes("version"));
  const preview = buildTelemetryPreview({
    version: "0.9.34", platform: "raspberry-pi",
    user_name: "valaki", prompt: "titkos tartalom",
    api_key: "xyz", nested: { a: 1 },
  });
  assert.deepEqual(Object.keys(preview.fields).sort(),
    ["platform", "version"]);
  assert.ok(preview.droppedFields.includes("prompt"));
  assert.ok(preview.droppedFields.includes("api_key"));
  assert.ok(!preview.previewTextHu.includes("titkos tartalom"));
  assert.match(preview.previewHash, /^[0-9a-f]{16}$/);
  // determinisztikus hash
  assert.equal(buildTelemetryPreview({ version: "0.9.34",
    platform: "raspberry-pi" }).previewHash, preview.previewHash);
});

test("telemetria kapu: KI alapból, előnézet és jóváhagyás nélkül nem küld", () => {
  const off = telemetryGateDecision();
  assert.equal(off.canSend, false);
  assert.equal(off.sent, false);
  assert.match(off.reasonHu, /KI/);
  assert.equal(telemetryGateDecision({ enabled: true }).canSend,
    false); // nincs végpont
  const noPreview = telemetryGateDecision({ enabled: true,
    endpointConfigured: true });
  assert.equal(noPreview.canSend, false);
  assert.match(noPreview.reasonHu, /Előnézet nélkül/);
  const payload = { version: "0.9.34", platform: "raspberry-pi" };
  const preview = buildTelemetryPreview(payload);
  const noApproval = telemetryGateDecision({ enabled: true,
    endpointConfigured: true, payload });
  assert.equal(noApproval.canSend, false);
  const ok = telemetryGateDecision({ enabled: true,
    endpointConfigured: true, payload,
    approvedPreviewHash: preview.previewHash });
  assert.equal(ok.canSend, true);
  assert.equal(ok.sent, false); // a hívó küld, nem a modul
});

test("telemetria kapu: előnézet utáni tartalomcsere hash-sel bukik", () => {
  const approved = buildTelemetryPreview({ version: "0.9.34" });
  const swapped = telemetryGateDecision({ enabled: true,
    endpointConfigured: true,
    payload: { version: "0.9.34", error_codes: "E1" },
    approvedPreviewHash: approved.previewHash });
  assert.equal(swapped.canSend, false);
  assert.match(swapped.reasonHu, /hash nem egyezik/);
  const empty = telemetryGateDecision({ enabled: true,
    endpointConfigured: true, payload: { prompt: "x" },
    approvedPreviewHash: buildTelemetryPreview({ prompt: "x" })
      .previewHash });
  assert.equal(empty.canSend, false);
});

test("enterprise regiszter: MDM/föderáció és társai prepared-gated", () => {
  assert.deepEqual(ENTERPRISE_FEATURES.map((f) => f.id),
    ["mdm-managed-settings", "federation", "sso", "audit-export",
      "otel-export", "support-access"]);
  for (const f of ENTERPRISE_FEATURES) {
    assert.equal(f.status, "prepared-gated");
    assert.ok(f.requirementsHu.length >= 2);
  }
  assert.equal(enterpriseFeatureById("nincs"), null);
});

test("enterprise kapu: jóváhagyás+beállítás, föderáció/MDM extra feltételek", () => {
  const bare = enterpriseGateDecision("sso");
  assert.equal(bare.allowed, false);
  assert.equal(bare.activated, false);
  assert.ok(bare.missingHu.includes("tulajdonosi jóváhagyás"));
  assert.equal(enterpriseGateDecision("sso",
    { approved: true, configured: true }).allowed, true);
  const fed = enterpriseGateDecision("federation",
    { approved: true, configured: true });
  assert.equal(fed.allowed, false);
  assert.ok(fed.missingHu.includes("HTTPS társvégpont"));
  assert.ok(fed.missingHu.includes("társankénti token"));
  assert.equal(enterpriseGateDecision("federation",
    { approved: true, configured: true, httpsPeer: true,
      peerTokenConfigured: true }).allowed, true);
  const mdm = enterpriseGateDecision("mdm-managed-settings",
    { approved: true, configured: true });
  assert.equal(mdm.allowed, false);
  assert.ok(mdm.missingHu.includes("kezelt eszköz igazolása"));
  assert.equal(enterpriseGateDecision("mdm-managed-settings",
    { approved: true, configured: true,
      managedDeviceConfirmed: true }).allowed, true);
  assert.equal(enterpriseGateDecision("nincs",
    { approved: true, configured: true }).ok, false);
});

test("debug kapu: owner-only, másnak a létezés sem derül ki", () => {
  assert.ok(HIDDEN_DEBUG_COMMANDS.every((c) => c.ownerOnly));
  const owner = debugGateDecision({ command: "debug",
    authenticated: true, isOwner: true });
  assert.equal(owner.allowed, true);
  const stranger = debugGateDecision({ command: "debug",
    authenticated: true, isOwner: false });
  assert.equal(stranger.allowed, false);
  assert.equal(stranger.revealExistence, false);
  assert.equal(stranger.responseHu, "Ismeretlen parancs.");
  const anon = debugGateDecision({ command: "raw-state" });
  assert.equal(anon.allowed, false);
  assert.equal(anon.responseHu, "Ismeretlen parancs.");
  assert.equal(debugGateDecision({ command: "nincs-ilyen",
    authenticated: true, isOwner: true }).ok, false);
});

test("debug scrub: token/jelszó/Bearer/hosszú hex kitakarva", () => {
  const scrubbed = scrubDebugText(
    "token=abc123 password: titok Bearer xyz.123 " +
    "hash deadbeefdeadbeefdeadbeefdeadbeef version=0.9.34");
  assert.ok(!scrubbed.includes("abc123"));
  assert.ok(!scrubbed.includes("titok"));
  assert.ok(!scrubbed.includes("xyz.123"));
  assert.ok(!scrubbed.includes("deadbeefdeadbeef"));
  assert.ok(scrubbed.includes("version=0.9.34"));
});

test("router időablak: ablaklogika éjfélen át is", () => {
  assert.equal(isWithinWindow(3, 2, 5), true);
  assert.equal(isWithinWindow(5, 2, 5), false);
  assert.equal(isWithinWindow(1, 2, 5), false);
  assert.equal(isWithinWindow(23, 22, 2), true);
  assert.equal(isWithinWindow(1, 22, 2), true);
  assert.equal(isWithinWindow(12, 22, 2), false);
  assert.equal(isWithinWindow(2, 2, 2), false);
  assert.equal(isWithinWindow(25, 2, 5), false);
});

test("router terv: időablak, lépések, readback-lista, alkalmazás nélkül", () => {
  const plan = planRouterOptimizationWindow({
    changes: [
      { field: "wps_enabled", from: true, to: false },
      { field: "security_mode", from: "wpa-wpa2-tkip",
        to: "wpa2-aes" },
      { field: "wifi24_channel", from: 1, to: 11 },
    ],
    nowHour: 12,
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.applied, false);
  assert.equal(plan.canApplyNow, false); // terv sosem alkalmaz
  assert.equal(plan.requiresSeparateApproval, true);
  assert.deepEqual(plan.window,
    { startHour: 2, endHour: 5, durationHours: 3 });
  assert.equal(plan.inWindowNow, false);
  assert.equal(plan.readbackChecklistHu.length, 3);
  assert.ok(plan.readbackChecklistHu[0].includes("WPS"));
  assert.ok(plan.stepsHu.some((s) => s.includes("Readback")));
  assert.match(plan.rollbackHu, /visszaállítás/);
  const inWindow = planRouterOptimizationWindow({
    changes: [{ field: "hotspot_enabled", from: true, to: false }],
    nowHour: 3, approved: true,
  });
  assert.equal(inWindow.inWindowNow, true);
  assert.equal(inWindow.requiresSeparateApproval, false);
  assert.equal(inWindow.canApplyNow, false); // jóváhagyva is csak terv
  assert.ok(ROUTER_FIELD_LABELS_HU.wps_enabled);
});

test("router terv: veszélyes/érvénytelen változások elutasítva", () => {
  const bad = (changes, extra = {}) =>
    planRouterOptimizationWindow({ changes, ...extra });
  assert.equal(bad([]).ok, false);
  assert.equal(bad([{ field: "wps_enabled", from: false, to: true }])
    .ok, false); // WPS bekapcsolás nem terv
  assert.equal(bad([{ field: "remote_access_enabled", from: false,
    to: true }]).ok, false);
  assert.equal(bad([{ field: "security_mode", from: "wpa2-aes",
    to: "open" }]).ok, false); // gyengítés tilos
  assert.equal(bad([{ field: "wifi24_channel", from: 1, to: 3 }])
    .ok, false);
  assert.equal(bad([{ field: "wifi5_bandwidth_mhz", from: 40,
    to: 33 }]).ok, false);
  assert.equal(bad([{ field: "wps_enabled", from: true, to: true }])
    .ok, false); // nincs változás
  assert.equal(bad([
    { field: "wps_enabled", from: true, to: false },
    { field: "wps_enabled", from: true, to: false },
  ]).ok, false); // duplikált mező
  assert.equal(bad([{ field: "admin_password", from: "a", to: "b" }])
    .ok, false); // jelszómező nincs a whitelistben
  assert.equal(bad([{ field: "wps_enabled", from: true, to: false }],
    { windowStartHour: 2, windowEndHour: 12 }).ok, false); // túl hosszú
  assert.equal(bad([{ field: "wps_enabled", from: true, to: false }],
    { windowStartHour: 2, windowEndHour: 2 }).ok, false);
});

test("router readback: egyezés ok, eltérés/hiány rollback", () => {
  const changes = [
    { field: "wps_enabled", from: true, to: false },
    { field: "wifi24_channel", from: 1, to: 11 },
  ];
  const ok = evaluateRouterReadback(changes,
    { wps_enabled: false, wifi24_channel: 11 });
  assert.equal(ok.ok, true);
  assert.equal(ok.rollbackRequired, false);
  assert.deepEqual(ok.matched, ["wps_enabled", "wifi24_channel"]);
  const mismatch = evaluateRouterReadback(changes,
    { wps_enabled: true, wifi24_channel: 11 });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.rollbackRequired, true);
  assert.ok(mismatch.mismatchesHu[0].includes("WPS"));
  const missing = evaluateRouterReadback(changes, {});
  assert.equal(missing.ok, false);
  assert.equal(missing.mismatchesHu.length, 2);
});

test("HA terv: csak tételesen jóváhagyott entitás+akció futhat", () => {
  const plan = planHaControl(
    [
      { entityId: "light.nappali", action: "turn_on" },
      { entityId: "switch.ventilator", action: "turn_off" },
    ],
    [{ entityId: "light.nappali", action: "turn_on" }],
  );
  assert.equal(plan.executed, false);
  assert.equal(plan.items[0].status, "approved");
  assert.equal(plan.items[1].status, "gated"); // nincs rá jóváhagyás
  assert.deepEqual(plan.executable.map((e) => e.entityId),
    ["light.nappali"]);
  // jóváhagyás másik akcióra nem érvényes erre
  const wrongAction = planHaControl(
    [{ entityId: "light.nappali", action: "turn_off" }],
    [{ entityId: "light.nappali", action: "turn_on" }]);
  assert.equal(wrongAction.items[0].status, "gated");
  assert.equal(wrongAction.executable.length, 0);
});

test("HA terv: wildcard jóváhagyás és kérés elutasítva", () => {
  const wildcardApproval = planHaControl(
    [{ entityId: "light.nappali", action: "turn_on" }],
    [{ entityId: "light.*", action: "*" }]);
  assert.equal(wildcardApproval.items[0].status, "gated");
  assert.ok(wildcardApproval.warningsHu
    .some((w) => w.includes("Wildcard")));
  const wildcardRequest = planHaControl(
    [{ entityId: "light.*", action: "turn_on" }],
    [{ entityId: "light.*", action: "turn_on" }]);
  assert.equal(wildcardRequest.items[0].status, "invalid");
  assert.equal(wildcardRequest.executable.length, 0);
});

test("HA terv: érzékeny domain tulajdonosi megerősítéssel", () => {
  assert.ok(HA_SENSITIVE_DOMAINS.includes("lock"));
  assert.ok(HA_DOMAIN_ACTIONS.lock.includes("unlock"));
  const gated = planHaControl(
    [{ entityId: "lock.bejarati", action: "unlock" }],
    [{ entityId: "lock.bejarati", action: "unlock" }]);
  assert.equal(gated.items[0].status, "gated");
  assert.match(gated.items[0].reasonHu, /tulajdonosi megerősítés/);
  const ok = planHaControl(
    [{ entityId: "lock.bejarati", action: "unlock" }],
    [{ entityId: "lock.bejarati", action: "unlock",
      ownerConfirmed: true }]);
  assert.equal(ok.items[0].status, "approved");
});

test("HA terv: érvénytelen entitás/akció/hőmérséklet, duplikátum", () => {
  const plan = planHaControl(
    [
      { entityId: "nincs-pont", action: "turn_on" },
      { entityId: "light.nappali", action: "explode" },
      { entityId: "unknown_domain.x", action: "turn_on" },
      { entityId: "climate.termosztat", action: "set_temperature",
        params: { temperature: 45 } },
      { entityId: "light.nappali", action: "turn_on" },
      { entityId: "light.nappali", action: "turn_on" },
    ],
    [{ entityId: "light.nappali", action: "turn_on" },
      { entityId: "climate.termosztat", action: "set_temperature" }],
  );
  assert.equal(plan.ok, false);
  assert.deepEqual(plan.items.map((i) => i.status),
    ["invalid", "invalid", "invalid", "invalid", "approved"]);
  assert.ok(plan.warningsHu.some((w) => w.includes("Duplikált")));
  const tempOk = planHaControl(
    [{ entityId: "climate.termosztat", action: "set_temperature",
      params: { temperature: 21.5 } }],
    [{ entityId: "climate.termosztat", action: "set_temperature" }]);
  assert.equal(tempOk.items[0].status, "approved");
});

test("HA ujjlenyomat: lista változása érvényteleníti a jóváhagyást", () => {
  const requests = [{ entityId: "light.nappali", action: "turn_on" }];
  const approvals = [{ entityId: "light.nappali", action: "turn_on" },
    { entityId: "switch.x", action: "turn_on" }];
  const fp = haApprovalFingerprint(requests);
  assert.match(fp, /^[0-9a-f]{16}$/);
  assert.equal(haApprovalFingerprint([...requests].reverse()), fp);
  const ok = planHaControl(requests, approvals,
    { approvedFingerprint: fp });
  assert.equal(ok.items[0].status, "approved");
  const changed = planHaControl(
    [...requests, { entityId: "switch.x", action: "turn_on" }],
    approvals, { approvedFingerprint: fp });
  assert.ok(changed.items.every((i) => i.status === "gated"));
  assert.equal(changed.executable.length, 0);
});

test("summary és handleRound934d magyar parancsok, különben null", () => {
  const s = round934dSummary();
  assert.equal(s.primaryPlatform, "raspberry-pi");
  assert.equal(s.authMode, "single-user");
  assert.equal(s.multiUserEnabledByDefault, false);
  assert.equal(s.telemetryEnabledByDefault, false);
  assert.equal(s.telemetryPreviewRequired, true);
  assert.equal(s.enterpriseFeatures, 6);
  assert.equal(s.routerAppliesChanges, false);
  assert.equal(s.haWildcardApproval, false);
  assert.match(s.noteHu, /0\.9\.34 D/);

  assert.match(handleRound934d("platform státusz"),
    /Raspberry Pi/);
  assert.match(handleRound934d("platform státusz"), /elsődleges/);
  assert.match(handleRound934d("telemetria kapu"), /alapból KI/);
  assert.match(handleRound934d("telemetria kapu"), /előnézet/);
  assert.match(handleRound934d("router időablak"), /readback/i);
  assert.match(handleRound934d("router időablak"),
    /alkalmazás nélkül/);
  assert.match(handleRound934d("dashboard auth"), /single-user|Tulajdonos/);
  assert.match(handleRound934d("enterprise kapu"), /Föderáció/);
  assert.match(handleRound934d("mdm kapu"), /MDM/);
  assert.match(handleRound934d("debug kapu"), /owner-only/);
  assert.match(handleRound934d("ha vezérlés kapu"), /tételes/);
  assert.match(handleRound934d("cli döntés"), /jóváhagyással/);
  assert.equal(handleRound934d("szia, mi újság?"), null);
  assert.equal(handleRound934d(""), null);
  assert.equal(handleRound934d("időjárás holnap"), null);
  assert.equal(handleRound934d("router terv"), null); // más modulé
});
