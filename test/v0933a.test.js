import test from "node:test";
import assert from "node:assert/strict";
import {
  MARVEEN_FEATURES, MARVEEN_GROUPS, marveenSummary, handleRound1693a,
  fleetHealth, fleetAssign, channelRoute, vaultSecurityScore,
  skillMcpRisk, integrationHealth, scheduleConflicts, budgetGuard,
  alertPriority, bridgeEnrollTransition, fleetFreezeGate,
  supportAccessGate, securityResetPlan, quotaGate, modelFallbackDecision,
} from "../dist/server/system/round1693a.js";

// Marveen integrációs csomag A (537 funkció) tesztek.

test("regiszter: 537 tétel, egyedi id, érvényes kind/status, 20 csoport", () => {
  assert.equal(MARVEEN_FEATURES.length, 537);
  assert.equal(new Set(MARVEEN_FEATURES.map((f) => f.id)).size, 537);
  assert.equal(MARVEEN_GROUPS.length, 20);
  const kinds = new Set(["mcp", "skill"]);
  const statuses = new Set(["implemented", "implemented-core",
    "prepared-gated", "needs-data", "needs-hardware"]);
  for (const f of MARVEEN_FEATURES) {
    assert.ok(kinds.has(f.kind), f.id);
    assert.ok(statuses.has(f.status), f.id);
    assert.ok(f.name.length > 0 && f.desc.length > 0 && f.group.length > 0, f.id);
    assert.match(f.id, /^marveen-\d{3}-/);
  }
  // Sorszámok 001..537 hiánytalanul.
  const nums = MARVEEN_FEATURES.map((f) => Number(f.id.slice(8, 11)));
  assert.deepEqual(nums, Array.from({ length: 537 }, (_, i) => i + 1));
});

test("summary: státusz- és kind-számlálás összege 537", () => {
  const s = marveenSummary();
  assert.equal(s.total, 537);
  assert.equal(Object.values(s.byStatus).reduce((a, b) => a + b, 0), 537);
  assert.equal(s.byKind.mcp + s.byKind.skill, 537);
  assert.ok(s.byKind.mcp > 0);
  assert.equal(s.groups.length, 20);
  assert.equal(s.groups.reduce((a, g) => a + g.total, 0), 537);
  for (const g of s.groups)
    assert.equal(g.implemented + g.core + g.gated + g.needsData + g.needsHardware, g.total);
});

test("flotta: health és terhelés-elosztás", () => {
  const agents = [
    { id: "a", status: "running", loadPct: 95, queue: 12, contextPct: 50, capabilities: ["kod"] },
    { id: "b", status: "idle", loadPct: 5, queue: 0, contextPct: 10, capabilities: ["kod"] },
    { id: "c", status: "frozen", loadPct: 0, queue: 0, contextPct: 0, capabilities: ["kod"] },
    { id: "d", status: "error", loadPct: 0, queue: 0, contextPct: 0, capabilities: [] },
  ];
  const h = fleetHealth(agents);
  assert.equal(h.total, 4); assert.equal(h.error, 1);
  assert.deepEqual(h.overloaded, ["a"]); assert.equal(h.verdict, "kritikus");
  assert.equal(fleetAssign(agents, { capability: "kod" }).agentId, "b");
  assert.equal(fleetAssign(agents, { capability: "hang" }).agentId, null);
  assert.equal(fleetAssign(agents, { heavy: true, capability: "kod" }).agentId, "b");
});

test("csatorna-útválasztás: preferált, képesség, tartalék, üres eset", () => {
  const ch = [
    { id: "tg", kind: "telegram", healthy: true, latencyMs: 300, supportsButtons: true },
    { id: "web", kind: "webui", healthy: true, latencyMs: 50 },
    { id: "slack", kind: "slack", healthy: false, latencyMs: 10, supportsButtons: true },
  ];
  assert.equal(channelRoute(ch, {}).channelId, "web");
  assert.equal(channelRoute(ch, { needsButtons: true }).channelId, "tg");
  assert.equal(channelRoute(ch, { preferred: "tg" }).channelId, "tg");
  assert.deepEqual(channelRoute(ch, {}).fallbacks, ["tg"]);
  assert.equal(channelRoute([], {}).channelId, null);
});

test("vault pontozás: teljes védelem 100, hiányok levonnak", () => {
  const full = vaultSecurityScore({ encryptedAtRest: true,
    masterKeyInKeychainOrFile600: true, aclEnabled: true,
    plaintextSecretsFound: 0, staleSecrets: 0, totalSecrets: 10,
    auditLogOn: true, loginThrottleOn: true, totpEnabled: true,
    csrfProtectionOn: true });
  assert.equal(full.score, 100); assert.equal(full.grade, "kivalo");
  const weak = vaultSecurityScore({ encryptedAtRest: false,
    masterKeyInKeychainOrFile600: false, aclEnabled: false,
    plaintextSecretsFound: 5, staleSecrets: 9, totalSecrets: 10,
    auditLogOn: false, loginThrottleOn: false, totpEnabled: false,
    csrfProtectionOn: false });
  assert.equal(weak.grade, "gyenge");
  assert.ok(weak.findings.length >= 7);
});

test("skill/MCP kockázat: kapuk szint szerint", () => {
  const safe = skillMcpRisk({ kind: "skill", permissions: ["read"],
    source: "builtin", runsCode: false, networkAccess: false,
    writesFiles: false, accessesSecrets: false });
  assert.equal(safe.gate, "auto");
  const mid = skillMcpRisk({ kind: "mcp", permissions: ["read"],
    source: "external", runsCode: true, networkAccess: true,
    writesFiles: false, accessesSecrets: false });
  assert.equal(mid.level, "magas"); assert.equal(mid.gate, "gazda-jovahagyas");
  const crit = skillMcpRisk({ kind: "mcp", permissions: ["payment"],
    source: "unknown", runsCode: true, networkAccess: true,
    writesFiles: true, accessesSecrets: true });
  assert.equal(crit.level, "kritikus"); assert.equal(crit.gate, "tiltott");
});

test("integráció-egészség állapotok", () => {
  const r = integrationHealth([
    { id: "gmail", configured: true, tokenValid: true, lastOkMinAgo: 5 },
    { id: "slack", configured: false },
    { id: "wise", configured: true, tokenValid: false },
    { id: "notion", configured: true, tokenValid: true, lastOkMinAgo: 5000 },
  ]);
  assert.equal(r.perIntegration.find((p) => p.id === "gmail").state, "ok");
  assert.equal(r.perIntegration.find((p) => p.id === "slack").state, "nem-konfiguralt");
  assert.equal(r.perIntegration.find((p) => p.id === "wise").state, "token-hibas");
  assert.equal(r.perIntegration.find((p) => p.id === "notion").state, "elavult");
  assert.equal(r.overall, "reszleges");
});

test("ütemezés-konfliktus: azonos ágens és két nehéz feladat", () => {
  const r = scheduleConflicts([
    { id: "t1", agentId: "a", startMin: 600, durationMin: 60, heavy: true },
    { id: "t2", agentId: "a", startMin: 630, durationMin: 30 },
    { id: "t3", agentId: "b", startMin: 620, durationMin: 30, heavy: true },
    { id: "t4", agentId: "b", startMin: 900, durationMin: 30 },
  ]);
  assert.equal(r.ok, false); assert.equal(r.conflicts.length, 2);
  assert.equal(scheduleConflicts([
    { id: "x", agentId: "a", startMin: 0, durationMin: 30 },
    { id: "y", agentId: "a", startMin: 30, durationMin: 30 }]).ok, true);
});

test("budget őr: engedélyez / figyelmeztet / blokkol", () => {
  assert.equal(budgetGuard({ spentUsd: 10, monthlyLimitUsd: 100,
    projectedTaskUsd: 1, dayOfMonth: 15, daysInMonth: 30 }).decision, "engedelyezett");
  assert.equal(budgetGuard({ spentUsd: 85, monthlyLimitUsd: 100,
    projectedTaskUsd: 1, dayOfMonth: 15, daysInMonth: 30 }).decision, "figyelmeztetes");
  assert.equal(budgetGuard({ spentUsd: 99, monthlyLimitUsd: 100,
    projectedTaskUsd: 5, dayOfMonth: 15, daysInMonth: 30 }).decision, "blokkolva");
});

test("riasztási prioritás: sorrend, dedup, eszkaláció", () => {
  const r = alertPriority([
    { id: "i1", severity: "info", ageMin: 500, dedupeKey: "k1" },
    { id: "c1", severity: "critical", ageMin: 20, dedupeKey: "k2" },
    { id: "c2", severity: "critical", ageMin: 30, dedupeKey: "k2" },
    { id: "w1", severity: "warning", ageMin: 300, dedupeKey: "k3" },
  ]);
  assert.deepEqual(r.ordered, ["c1", "w1", "i1"]);
  assert.equal(r.suppressedDuplicates, 1);
  assert.deepEqual(r.escalate, ["c1", "w1"]);
});

test("bridge enroll állapotgép fail-closed", () => {
  assert.equal(bridgeEnrollTransition("idle", "request", "device").next, "requested");
  assert.equal(bridgeEnrollTransition("requested", "approve", "device").allowed, false);
  assert.equal(bridgeEnrollTransition("requested", "approve", "owner").next, "owner-approved");
  assert.equal(bridgeEnrollTransition("idle", "activate", "device").allowed, false);
  assert.equal(bridgeEnrollTransition("active", "revoke", "owner").next, "revoked");
  assert.equal(bridgeEnrollTransition("revoked", "request", "device").allowed, false);
});

test("fleet freeze kapu: csak gazda oldhat", () => {
  assert.equal(fleetFreezeGate({ frozen: true, action: "tool-call", actor: "agent" }).allowed, false);
  assert.equal(fleetFreezeGate({ frozen: true, action: "unfreeze", actor: "agent" }).allowed, false);
  assert.equal(fleetFreezeGate({ frozen: true, action: "unfreeze", actor: "owner" }).allowed, true);
  assert.equal(fleetFreezeGate({ frozen: true, action: "owner-message", actor: "owner" }).allowed, true);
  assert.equal(fleetFreezeGate({ frozen: false, action: "tool-call", actor: "agent" }).allowed, true);
  assert.equal(fleetFreezeGate({ frozen: false, action: "freeze", actor: "agent" }).allowed, false);
});

test("support access és security reset kapuk", () => {
  assert.equal(supportAccessGate({ ownerConsent: false, consentAgeMin: 0,
    requestedScope: ["logs"], allowedScopes: ["logs"], tokenAgeMin: 0 }).allowed, false);
  assert.equal(supportAccessGate({ ownerConsent: true, consentAgeMin: 10,
    requestedScope: ["logs", "shell"], allowedScopes: ["logs"],
    tokenAgeMin: 5 }).grantedScopes.join(), "logs");
  assert.equal(supportAccessGate({ ownerConsent: true, consentAgeMin: 10,
    requestedScope: ["logs"], allowedScopes: ["logs"], tokenAgeMin: 999 }).allowed, false);
  const plan = securityResetPlan({ confirmedByOwner: false,
    typedPhraseMatches: false, backupExists: true, reason: "teszt" });
  assert.equal(plan.allowed, false); assert.ok(plan.steps.length >= 4);
  assert.equal(securityResetPlan({ confirmedByOwner: true,
    typedPhraseMatches: true, backupExists: false, reason: "x" }).allowed, false);
  assert.equal(securityResetPlan({ confirmedByOwner: true,
    typedPhraseMatches: true, backupExists: true, reason: "x" }).allowed, true);
});

test("kvóta kapu és modell fallback", () => {
  assert.equal(quotaGate({ usedPct: 50 }).decision, "ok");
  assert.equal(quotaGate({ usedPct: 85 }).decision, "ertesites");
  assert.equal(quotaGate({ usedPct: 99 }).decision, "kemeny-stop");
  const m = modelFallbackDecision([
    { id: "nagy", healthy: true, quotaPct: 99, tier: 3 },
    { id: "kozep", healthy: true, quotaPct: 40, tier: 2 },
    { id: "kicsi", healthy: true, quotaPct: 10, tier: 1 }], 2);
  assert.equal(m.modelId, "kozep");
  assert.equal(modelFallbackDecision([], 1).modelId, null);
});

test("magyar parancsok és null idegen szövegre", () => {
  assert.match(handleRound1693a("marveen státusz"), /537 funkció/);
  assert.match(handleRound1693a("marveen funkciók"), /Kanban/);
  assert.match(handleRound1693a("marveen csoportok"), /Vault/);
  assert.match(handleRound1693a("marveen keres kanban"), /Kanban tábla/);
  assert.match(handleRound1693a("marveen hiányzó"), /Még nem élő/);
  assert.equal(handleRound1693a("szia, hogy vagy?"), null);
  assert.equal(handleRound1693a("kanban státusz"), null);
});
