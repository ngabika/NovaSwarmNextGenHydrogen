import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// 0.9.34 E csomag: gated böngésző/voice/kamera + skill/plugin/hook +
// Claude Code engedélyek. A modul a szülő integrációs lépésében kerül
// be az index/tsconfig alá; addig a teszt maga fordítja le a saját
// fájlját, hogy önállóan is zöld legyen.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
{
  execFileSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"),
    "server/system/round934e.ts",
    "--outDir", "dist/server/system",
    "--rootDir", "server/system",
    "--module", "NodeNext", "--moduleResolution", "NodeNext",
    "--target", "ES2022", "--strict", "--skipLibCheck",
    "--types", "node",
  ], { cwd: root, stdio: "inherit" });
}
const {
  DEFAULT_MEDIA_GATE, mediaGateDecision, mediaGateStatusHu,
  classifyBrowserField, scanBrowserFields, browserStepDecision,
  redactBrowserForm, scoreExtensionRisk, riskLevelForScore,
  extensionGateDecision, validateAllowlist, DEFAULT_EXTENSION_ALLOWLIST,
  HOOK_EVENTS, matchHooks, planHookExecution, interpretHookResult,
  PERMISSION_MODES, permissionModeDecision, recommendPermissionMode,
  validatePersistentPermissionSettings, SETTINGS_PRECEDENCE,
  mergeSettings, explainSettingProvenance, createApprovalCard,
  verifyApprovalCard, decideApprovalCard, isApprovalUsableFor,
  createGoogleSendApproval, createGoogleDeleteApproval,
  canonicalJson934e, contentHash934e, redactSecrets934e,
  round934eSummary, handleRound934e,
} = await import("../dist/server/system/round934e.js");

test("voice/kamera alapból KI", () => {
  assert.equal(DEFAULT_MEDIA_GATE.voiceEnabled, false);
  assert.equal(DEFAULT_MEDIA_GATE.cameraEnabled, false);
  const d = mediaGateDecision({ kind: "voice" });
  assert.equal(d.allowed, false);
  assert.equal(d.gated, true);
  assert.equal(d.status, "off");
  assert.match(d.reasonHu, /alapból KI/);
  assert.equal(mediaGateDecision({ kind: "camera" }).status, "off");
  assert.match(mediaGateStatusHu(), /KI \(alapból\)/);
});

test("media kapu: eszköz, OS-engedély, jóváhagyás, jelzés sorrend", () => {
  const full = { kind: "camera", enabled: true, devicePresent: true,
    osPermission: "granted", sessionApproved: true,
    recordingIndicator: true };
  assert.equal(mediaGateDecision(full).allowed, true);
  assert.equal(mediaGateDecision({ ...full, devicePresent: false })
    .status, "no-device");
  assert.equal(mediaGateDecision({ ...full, osPermission: "denied" })
    .status, "os-denied");
  assert.equal(mediaGateDecision({ ...full, osPermission: "prompt" })
    .status, "needs-os-permission");
  assert.equal(mediaGateDecision({ ...full, sessionApproved: false })
    .status, "needs-session-approval");
  assert.equal(mediaGateDecision({ ...full, recordingIndicator: false })
    .status, "needs-indicator");
  // bekapcsolva sem elég önmagában
  assert.equal(mediaGateDecision({ kind: "voice", enabled: true })
    .allowed, false);
});

test("böngésző mező-osztályozás: jelszó/OTP/kártya/normál", () => {
  assert.equal(classifyBrowserField({ type: "password" }), "password");
  assert.equal(classifyBrowserField(
    { name: "jelszo", type: "text" }), "password");
  assert.equal(classifyBrowserField(
    { autocomplete: "current-password" }), "password");
  assert.equal(classifyBrowserField(
    { autocomplete: "one-time-code" }), "one-time-code");
  assert.equal(classifyBrowserField(
    { autocomplete: "cc-number" }), "payment-card");
  assert.equal(classifyBrowserField(
    { type: "email", name: "email" }), "normal");
  const scan = scanBrowserFields([
    { type: "email" }, { type: "password" }]);
  assert.equal(scan.hasPasswordField, true);
  assert.deepEqual(scan.sensitiveIndexes, [1]);
});

test("böngésző jelszómezőnél megáll és átad, olvasás mehet", () => {
  const fields = [{ type: "email" }, { type: "password" }];
  const fill = browserStepDecision({ fields, action: "fill" });
  assert.equal(fill.allowed, false);
  assert.equal(fill.action, "stop-and-handoff");
  assert.match(fill.handoffHu, /Gábornak/);
  assert.match(fill.reasonHu, /nem tölt ki/);
  assert.equal(browserStepDecision({ fields, action: "submit" })
    .allowed, false);
  const read = browserStepDecision({ fields, action: "read" });
  assert.equal(read.allowed, true);
  assert.equal(read.action, "proceed");
  assert.equal(browserStepDecision({
    fields: [{ type: "text", name: "kereses" }], action: "fill",
  }).allowed, true);
  // OTP kitöltés is megáll
  assert.equal(browserStepDecision({
    fields: [{ autocomplete: "one-time-code" }], action: "fill",
  }).action, "stop-and-handoff");
});

test("űrlapértékek maszkolása érzékeny mezőknél", () => {
  const out = redactBrowserForm(
    [{ type: "email" }, { type: "password" }],
    ["gabor@example.hu", "titkos-jelszo"]);
  assert.deepEqual(out, ["gabor@example.hu", "***"]);
});

test("kockázatpontozás: jogosultság, forrás, aláírás", () => {
  const safe = scoreExtensionRisk({ id: "a", kind: "skill",
    source: "builtin", permissions: [] });
  assert.equal(safe.score, 0);
  assert.equal(safe.level, "low");
  const risky = scoreExtensionRisk({ id: "b", kind: "plugin",
    source: "unknown", permissions: ["shell", "secrets"] });
  // 25 ismeretlen + 30 shell + 30 titok + 10 aláírás + 5 verzió + 5 karbantartó
  assert.equal(risky.score, 100);
  assert.equal(risky.level, "critical");
  const mid = scoreExtensionRisk({ id: "c", kind: "mcp",
    source: "official", permissions: ["network"],
    signed: true, versionPinned: true, maintainerKnown: true });
  assert.equal(mid.score, 20);
  assert.equal(mid.level, "medium");
  assert.equal(riskLevelForScore(19), "low");
  assert.equal(riskLevelForScore(44), "medium");
  assert.equal(riskLevelForScore(45), "high");
  assert.equal(riskLevelForScore(70), "critical");
  const unknownPerm = scoreExtensionRisk({ id: "d", kind: "skill",
    source: "builtin", permissions: ["teleport"] });
  assert.equal(unknownPerm.score, 10);
});

test("allowlist: alapból üres, ami nincs rajta nem fut", () => {
  assert.equal(DEFAULT_EXTENSION_ALLOWLIST.length, 0);
  const cand = { id: "szep-skill", kind: "skill", source: "builtin",
    permissions: [] };
  const denied = extensionGateDecision(cand, []);
  assert.equal(denied.allowed, false);
  assert.equal(denied.allowlisted, false);
  assert.match(denied.reasonHu, /allowlisten/);
  const allowed = extensionGateDecision(cand, [{ id: "szep-skill" }]);
  assert.equal(allowed.allowed, true);
  // típushoz kötött bejegyzés más típusra nem érvényes
  assert.equal(extensionGateDecision(cand,
    [{ id: "szep-skill", kind: "mcp" }]).allowed, false);
});

test("allowlist: kockázati plafon, sandbox és jóváhagyás", () => {
  const shellPlugin = { id: "shellos", kind: "plugin",
    source: "official", permissions: ["shell"],
    signed: true, versionPinned: true, maintainerKnown: true };
  // pont: 5 + 30 = 35, plafon alatt, de sandbox+jóváhagyás kell
  const list = [{ id: "shellos" }];
  assert.equal(extensionGateDecision(shellPlugin, list).allowed, false);
  assert.match(extensionGateDecision(shellPlugin, list).reasonHu,
    /sandbox/);
  assert.equal(extensionGateDecision(shellPlugin, list,
    { sandboxPassed: true }).allowed, false); // jóváhagyás is kell
  assert.equal(extensionGateDecision(shellPlugin, list,
    { sandboxPassed: true, approved: true }).allowed, true);
  // plafon fölött az allowlist sem enged
  const critical = { id: "veszelyes", kind: "mcp", source: "unknown",
    permissions: ["shell", "secrets", "money"] };
  const over = extensionGateDecision(critical, [{ id: "veszelyes" }],
    { sandboxPassed: true, approved: true });
  assert.equal(over.allowed, false);
  assert.match(over.reasonHu, /plafon|fölött/);
  // emelt plafonnal és minden kapuval átmehet
  assert.equal(extensionGateDecision(critical,
    [{ id: "veszelyes", maxRisk: 100 }],
    { sandboxPassed: true, approved: true }).allowed, true);
});

test("allowlist validálás: duplikátum, maxRisk, figyelmeztetés", () => {
  const bad = validateAllowlist([
    { id: "a" }, { id: "a" }, { id: "b", maxRisk: 120 }]);
  assert.equal(bad.ok, false);
  assert.ok(bad.errorsHu.length >= 2);
  const warn = validateAllowlist([{ id: "c", maxRisk: 80 }]);
  assert.equal(warn.ok, true);
  assert.equal(warn.warningsHu.length, 1);
  assert.equal(validateAllowlist([]).ok, true);
});

test("hook események és minta-illesztés", () => {
  assert.ok(HOOK_EVENTS.includes("pre-tool"));
  assert.ok(HOOK_EVENTS.includes("session-start"));
  const hooks = [
    { id: "h1", event: "pre-tool", matcher: "Bash", command: "x" },
    { id: "h2", event: "pre-tool", matcher: "Edit|Write", command: "y" },
    { id: "h3", event: "session-stop", command: "z" },
  ];
  assert.deepEqual(matchHooks(hooks, "pre-tool", "Bash")
    .map((h) => h.id), ["h1"]);
  assert.deepEqual(matchHooks(hooks, "pre-tool", "Write")
    .map((h) => h.id), ["h2"]);
  assert.deepEqual(matchHooks(hooks, "session-stop")
    .map((h) => h.id), ["h3"]);
  assert.equal(matchHooks(hooks, "post-tool", "Bash").length, 0);
});

test("hook sandbox kapu: KI, nem sandboxos, sandbox hiányzik", () => {
  const hook = { id: "h1", event: "pre-tool", matcher: "Bash",
    command: "ellenoriz.sh", enabled: true, sandbox: true };
  const ok = planHookExecution(hook, "pre-tool", { tool: "Bash" },
    { sandboxAvailable: true }, "Bash");
  assert.equal(ok.allowed, true);
  assert.equal(ok.timeoutMs, 5000);
  assert.equal(planHookExecution({ ...hook, enabled: false },
    "pre-tool", {}, { sandboxAvailable: true }, "Bash").allowed, false);
  const noSandboxFlag = planHookExecution({ ...hook, sandbox: false },
    "pre-tool", {}, { sandboxAvailable: true }, "Bash");
  assert.equal(noSandboxFlag.allowed, false);
  assert.match(noSandboxFlag.reasonHu, /sandboxban/);
  const noSandbox = planHookExecution(hook, "pre-tool", {}, {}, "Bash");
  assert.equal(noSandbox.allowed, false);
  assert.match(noSandbox.reasonHu, /fail-closed/);
  // nem illeszkedő eszköz: nem fut, de nem is kapu-hiba
  const skip = planHookExecution(hook, "pre-tool", {},
    { sandboxAvailable: true }, "Read");
  assert.equal(skip.allowed, false);
  assert.equal(skip.gated, false);
});

test("hook: időkorlát vágás, hálózat jóváhagyás, payload tisztítás", () => {
  const hook = { id: "h2", event: "post-tool", command: "x",
    enabled: true, sandbox: true, timeoutMs: 999999, network: true };
  const denied = planHookExecution(hook, "post-tool",
    { apiKey: "titok", tool: "Bash" }, { sandboxAvailable: true });
  assert.equal(denied.allowed, false);
  assert.equal(denied.timeoutMs, 30000);
  assert.equal(denied.sanitizedPayload.apiKey, "***");
  assert.equal(denied.sanitizedPayload.tool, "Bash");
  const ok = planHookExecution(hook, "post-tool", {},
    { sandboxAvailable: true, approved: true });
  assert.equal(ok.allowed, true);
});

test("hook eredmény értelmezése: allow/block/warn", () => {
  assert.equal(interpretHookResult({ exitCode: 0 }).decision, "allow");
  assert.equal(interpretHookResult({ exitCode: 2, stderr: "tilos" })
    .decision, "block");
  assert.equal(interpretHookResult({ exitCode: 0,
    stdoutJson: { decision: "block", reason: "veszélyes" } })
    .decision, "block");
  assert.equal(interpretHookResult({ exitCode: 1 }).decision, "warn");
});

test("permission módok: default/plan/acceptEdits szabad", () => {
  assert.deepEqual([...PERMISSION_MODES],
    ["default", "plan", "acceptEdits", "dontAsk", "bypassPermissions"]);
  assert.equal(permissionModeDecision("default").allowed, true);
  assert.equal(permissionModeDecision("plan").allowed, true);
  assert.equal(permissionModeDecision("acceptEdits").allowed, true);
  assert.equal(permissionModeDecision("ismeretlen").ok, false);
  assert.equal(recommendPermissionMode({ readOnly: true }).mode, "plan");
  assert.equal(recommendPermissionMode({ editsFiles: true }).mode,
    "acceptEdits");
  assert.equal(recommendPermissionMode(
    { editsFiles: true, runsCommands: true }).mode, "default");
});

test("bypass csak jóváhagyással, munkamenetre, időkorláttal", () => {
  const noApproval = permissionModeDecision("bypassPermissions");
  assert.equal(noApproval.allowed, false);
  assert.match(noApproval.reasonHu, /jóváhagyásával/);
  const ok = permissionModeDecision("bypassPermissions",
    { approved: true, durationMinutes: 30 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.effectiveMinutes, 30);
  const capped = permissionModeDecision("bypassPermissions",
    { approved: true, durationMinutes: 600 });
  assert.equal(capped.effectiveMinutes, 60);
  assert.ok(capped.warningsHu.length >= 1);
  // dontAsk szintén emelt mód
  assert.equal(permissionModeDecision("dontAsk").allowed, false);
  assert.equal(permissionModeDecision("dontAsk",
    { approved: true }).allowed, true);
});

test("állandó bypass tilos minden hatókörben, rootként is", () => {
  for (const scope of ["project", "user", "permanent"]) {
    const d = permissionModeDecision("bypassPermissions",
      { approved: true, scope });
    assert.equal(d.allowed, false, scope);
    assert.match(d.reasonHu, /Állandó/);
  }
  const root = permissionModeDecision("bypassPermissions",
    { approved: true, runningAsRoot: true });
  assert.equal(root.allowed, false);
  assert.match(root.reasonHu, /rootként/);
  const persistent = validatePersistentPermissionSettings(
    { permissions: { defaultMode: "bypassPermissions" } });
  assert.equal(persistent.ok, false);
  assert.equal(validatePersistentPermissionSettings(
    { permissions: { defaultMode: "default" } }).ok, true);
  assert.equal(validatePersistentPermissionSettings({}).ok, true);
});

test("settings precedencia: managed > cli > local > project > user", () => {
  assert.deepEqual([...SETTINGS_PRECEDENCE],
    ["managed", "cli", "local", "project", "user"]);
  const merged = mergeSettings({
    user: { model: "user-model", theme: "dark" },
    project: { model: "project-model" },
    local: { model: "local-model" },
    cli: { verbose: true },
    managed: { theme: "light" },
  });
  assert.equal(merged.settings.model, "local-model");
  assert.equal(merged.settings.theme, "light");
  assert.equal(merged.settings.verbose, true);
  assert.equal(merged.provenance.model, "local");
  assert.equal(merged.provenance.theme, "managed");
  assert.match(explainSettingProvenance(merged, "model"), /local/);
  assert.match(explainSettingProvenance(merged, "nincs"), /nincs/);
});

test("settings mély egyesítés és tömb-unió (deny nem vehető el)", () => {
  const merged = mergeSettings({
    user: { permissions: { allow: ["Read"], deny: ["Bash(rm)"] } },
    project: { permissions: { allow: ["Edit", "Read"], deny: [] } },
    managed: { permissions: { deny: ["WebFetch"] } },
  });
  assert.deepEqual(merged.settings.permissions.allow.sort(),
    ["Edit", "Read"]);
  assert.ok(merged.settings.permissions.deny.includes("Bash(rm)"));
  assert.ok(merged.settings.permissions.deny.includes("WebFetch"));
});

test("settings: tartós bypass visszaáll defaultra", () => {
  const fromProject = mergeSettings({
    project: { permissions: { defaultMode: "bypassPermissions" } },
  });
  assert.equal(fromProject.settings.permissions.defaultMode, "default");
  assert.ok(fromProject.warningsHu.length >= 1);
  const fromCliNoApproval = mergeSettings({
    cli: { permissions: { defaultMode: "bypassPermissions" } },
  });
  assert.equal(fromCliNoApproval.settings.permissions.defaultMode,
    "default");
  const fromCliApproved = mergeSettings({
    cli: { permissions: { defaultMode: "bypassPermissions" } },
  }, { bypassApproved: true });
  assert.equal(fromCliApproved.settings.permissions.defaultMode,
    "bypassPermissions");
  const normal = mergeSettings({
    user: { permissions: { defaultMode: "acceptEdits" } },
  });
  assert.equal(normal.settings.permissions.defaultMode, "acceptEdits");
  assert.equal(normal.warningsHu.length, 0);
});

test("approval-kártya: hash-kötés, módosítás érvénytelenít", () => {
  const payload = { to: "a@example.hu", subject: "Szia", body: "Törzs" };
  const card = createApprovalCard({ action: "send", payload,
    nowMs: 1000000 });
  assert.match(card.id, /^apr-[0-9a-f]{12}$/);
  assert.equal(card.status, "pending");
  assert.equal(card.ttlMinutes, 10);
  assert.equal(card.expiresAtMs, 1000000 + 10 * 60000);
  assert.equal(verifyApprovalCard(card, payload, 1001000).valid, true);
  // kulcssorrend nem számít, tartalom igen
  assert.equal(verifyApprovalCard(card,
    { body: "Törzs", subject: "Szia", to: "a@example.hu" },
    1001000).valid, true);
  const changed = verifyApprovalCard(card,
    { ...payload, to: "b@example.hu" }, 1001000);
  assert.equal(changed.valid, false);
  assert.equal(changed.status, "hash-mismatch");
});

test("approval-kártya: lejárat, döntés, végrehajtási ellenőrzés", () => {
  const payload = { x: 1 };
  const card = createApprovalCard({ action: "act", payload,
    nowMs: 0, ttlMinutes: 5 });
  const expired = verifyApprovalCard(card, payload, 5 * 60000 + 1);
  assert.equal(expired.status, "expired");
  const lateApprove = decideApprovalCard(card, "approve", payload,
    5 * 60000 + 1);
  assert.equal(lateApprove.ok, false);
  assert.equal(lateApprove.card.status, "expired");
  const approved = decideApprovalCard(card, "approve", payload, 1000);
  assert.equal(approved.ok, true);
  assert.equal(approved.card.status, "approved");
  assert.equal(card.status, "pending"); // eredeti nem módosult
  assert.equal(isApprovalUsableFor(approved.card, payload, 2000), true);
  assert.equal(isApprovalUsableFor(approved.card, { x: 2 }, 2000), false);
  assert.equal(isApprovalUsableFor(approved.card, payload,
    5 * 60000 + 1), false);
  const rejected = decideApprovalCard(card, "reject", payload, 1000);
  assert.equal(rejected.card.status, "rejected");
  assert.equal(isApprovalUsableFor(rejected.card, payload, 1000), false);
  // TTL vágás
  assert.equal(createApprovalCard({ action: "a", payload,
    nowMs: 0, ttlMinutes: 9999 }).ttlMinutes, 60);
});

test("Google küldés/törlés approval ugyanazzal a maggal", () => {
  const send = createGoogleSendApproval({ service: "gmail",
    to: ["b@example.hu", "a@example.hu"], subject: "Tárgy",
    body: "Szöveg", nowMs: 1000 });
  assert.equal(send.kind, "google-send");
  assert.match(send.titleHu, /a@example\.hu, b@example\.hu/);
  const sendPayload = { service: "gmail",
    to: ["a@example.hu", "b@example.hu"], subject: "Tárgy",
    body: "Szöveg" };
  assert.equal(verifyApprovalCard(send, sendPayload, 2000).valid, true);
  assert.equal(verifyApprovalCard(send,
    { ...sendPayload, body: "Más szöveg" }, 2000).valid, false);
  const del = createGoogleDeleteApproval({ service: "drive",
    resourceId: "file-123", resourceTitle: "Jelentés.pdf",
    nowMs: 1000 });
  assert.equal(del.kind, "google-delete");
  assert.match(del.titleHu, /Jelentés\.pdf/);
  const delPayload = { service: "drive", resourceId: "file-123",
    resourceTitle: "Jelentés.pdf" };
  assert.equal(verifyApprovalCard(del, delPayload, 2000).valid, true);
  // másik fájl törlésére nem használható a kártya
  assert.equal(verifyApprovalCard(del,
    { ...delPayload, resourceId: "file-999" }, 2000).valid, false);
});

test("kanonikus JSON, hash és titok-maszkolás", () => {
  assert.equal(canonicalJson934e({ b: 1, a: 2 }),
    canonicalJson934e({ a: 2, b: 1 }));
  assert.equal(contentHash934e({ a: 1 }), contentHash934e({ a: 1 }));
  assert.notEqual(contentHash934e({ a: 1 }), contentHash934e({ a: 2 }));
  const redacted = redactSecrets934e(
    { user: "gabor", password: "titok", nested: { token: "abc" } });
  assert.equal(redacted.user, "gabor");
  assert.equal(redacted.password, "***");
  assert.equal(redacted.nested.token, "***");
  const card = createApprovalCard({ action: "x",
    payload: { password: "titok-jelszo" }, nowMs: 0 });
  assert.ok(!card.previewHu.includes("titok-jelszo"));
});

test("summary és handleRound934e magyar parancsok, különben null", () => {
  const s = round934eSummary();
  assert.equal(s.mediaDefaultOff, true);
  assert.equal(s.defaultAllowlistSize, 0);
  assert.equal(s.permissionModes, 5);
  assert.equal(s.settingsLayers, 5);
  assert.match(s.noteHu, /állandó bypass tilos/);
  assert.match(handleRound934e("voice kapu"), /alapból/);
  assert.match(handleRound934e("kamera kapu"), /Kamera/);
  assert.match(handleRound934e("plugin allowlist"), /allowlisten/);
  assert.match(handleRound934e("skill allowlist"), /Kockázat/);
  assert.match(handleRound934e("approval kártya"), /hash/);
  assert.match(handleRound934e("approval kártya"), /Google/);
  assert.match(handleRound934e("permission mód"), /bypassPermissions/);
  assert.match(handleRound934e("permission mód"), /Állandó bypass tilos/);
  assert.match(handleRound934e("böngésző jelszó"), /átad/);
  assert.match(handleRound934e("hook motor"), /sandboxban/);
  assert.match(handleRound934e("settings egyesítés"), /managed/);
  assert.equal(handleRound934e("szia, mi újság?"), null);
  assert.equal(handleRound934e(""), null);
  assert.equal(handleRound934e("időjárás holnap"), null);
});
