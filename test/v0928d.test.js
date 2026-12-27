import test from "node:test";
import assert from "node:assert/strict";
import {
  PROPOSALS_D, planTask, planStateTransition, budgetGuard, costReport,
  recommendModel, failoverLogLine, shouldUseSecondAgent, skillRiskScore,
  findDuplicateSkill, mcpAllowlistCheck, normalizeMcpResponse,
  circuitBreakerDecision, idempotencyKey, retryPolicy, envSchemaCheck,
  formatChangelog, coverageSummary, flakyTestDecision, testDataScan,
  proposalsSummary, perfBudgetCheck, contextWindowPlan, summarizeLogs,
  healthScore, alertDecision, configChangeLog, otaPrecheck,
  releaseChecklist, handleRound500d,
} from "../dist/server/system/round500d.js";

// 500 javaslat, 4. csomag (301–400).
test("PROPOSALS_D: 100 tétel, 301–400, érvényes státuszok", () => {
  assert.equal(PROPOSALS_D.length, 100);
  assert.equal(PROPOSALS_D[0].id, 301);
  assert.equal(PROPOSALS_D[99].id, 400);
  const ids = new Set(PROPOSALS_D.map((p) => p.id));
  assert.equal(ids.size, 100);
  for (const p of PROPOSALS_D)
    assert.ok(["implemented", "prepared-gated", "needs-data"].includes(p.status));
  const s = proposalsSummary();
  assert.equal(s.total, 100);
  assert.equal(s.byStatus.implemented + s.byStatus["prepared-gated"] +
    s.byStatus["needs-data"], 100);
  assert.ok(s.byStatus.implemented >= 40);
});

test("feladatbontás: szerződés, jóváhagyási pont kockázatos célra", () => {
  const p = planTask("router optimalizálás és kód javítás");
  assert.equal(p.risk, "magas");
  assert.ok(p.steps.some((s) => s.needsApproval));
  assert.ok(p.forbidden.length >= 3);
  const safe = planTask("összefoglaló készítése");
  assert.equal(safe.risk, "alacsony");
});

test("állapotgép: érvényes és érvénytelen átmenet", () => {
  assert.equal(planStateTransition("terv", "terv-kesz").state, "jóváhagyásra-vár");
  const bad = planStateTransition("terv", "ellenorizve");
  assert.equal(bad.ok, false);
  assert.equal(bad.state, "terv");
});

test("költségkeret-őr: folytathat / figyelmeztetés / megállás", () => {
  assert.equal(budgetGuard({ tokens: 100, calls: 1, seconds: 10 }).decision, "folytathat");
  assert.equal(budgetGuard({ tokens: 170000, calls: 1, seconds: 10 }).decision, "figyelmeztetés");
  const stop = budgetGuard({ tokens: 200000, calls: 1, seconds: 10 });
  assert.equal(stop.decision, "megállás");
  assert.equal(stop.remaining.tokens, 0);
  assert.match(costReport([{ provider: "bedrock", usd: 0.5, calls: 10 },
    { provider: "dreaming", usd: 0.25, calls: 3 }]), /Összesen: \$0\.7500/);
});

test("modellválasztás szabályokkal", () => {
  assert.equal(recommendModel("nehéz kód refaktor").provider, "bedrock");
  assert.equal(recommendModel("rövid válasz kérlek").provider, "ollama");
  assert.equal(recommendModel("bármi", { offline: true }).provider, "ollama");
  assert.equal(recommendModel("bármi", { budgetLeftUsd: 0 }).provider, "ollama");
  assert.equal(recommendModel("hosszú dokumentum összefoglalása").provider, "gemini");
  assert.match(failoverLogLine("bedrock", "gemini", "timeout"), /időtúllépés/);
  assert.equal(shouldUseSecondAgent("alacsony", 0.01), false);
  assert.equal(shouldUseSecondAgent("magas", 0.01), true);
});

test("skill kockázat és karantén, duplikátum", () => {
  const risky = skillRiskScore({ name: "x", shell: true, secrets: true });
  assert.ok(risky.score >= 65);
  assert.equal(risky.quarantine, true);
  const safe = skillRiskScore({ name: "y", tested: true, approved: true });
  assert.equal(safe.quarantine, false);
  assert.equal(safe.score, 0);
  const dup = findDuplicateSkill(
    { name: "időjárás jelentés", description: "napi időjárás előrejelzés" },
    [{ name: "időjárás jelentés", description: "napi időjárás előrejelzés készítése" }]);
  assert.equal(dup.duplicate, true);
});

test("MCP allowlist paramétertartománnyal és válasz-normalizálás", () => {
  const rules = [{ server: "ha", tool: "set_temp",
    params: { celsius: { min: 5, max: 30, required: true },
      mode: { enum: ["heat", "off"] } } }];
  assert.equal(mcpAllowlistCheck("ha", "set_temp", { celsius: 21, mode: "heat" }, rules).allowed, true);
  assert.equal(mcpAllowlistCheck("ha", "set_temp", { celsius: 99 }, rules).allowed, false);
  assert.equal(mcpAllowlistCheck("ha", "unlock", {}, rules).allowed, false);
  assert.equal(mcpAllowlistCheck("ha", "set_temp", { celsius: 21, extra: 1 }, rules).allowed, false);
  assert.equal(normalizeMcpResponse("").kind, "empty");
  assert.equal(normalizeMcpResponse("request timeout").kind, "timeout");
  assert.equal(normalizeMcpResponse("rendben").ok, true);
  assert.equal(circuitBreakerDecision(3, 1000).open, true);
  assert.equal(circuitBreakerDecision(1, 1000).open, false);
});

test("idempotencia és újrapróbálási politika", () => {
  assert.equal(idempotencyKey(["a", 1]), idempotencyKey(["a", 1]));
  assert.notEqual(idempotencyKey(["a", 1]), idempotencyKey(["a", 2]));
  assert.equal(retryPolicy(0, "transient").delayMs, 1000);
  assert.equal(retryPolicy(2, "transient").delayMs, 4000);
  assert.equal(retryPolicy(0, "permanent").retry, false);
  assert.equal(retryPolicy(5, "transient").retry, false);
});

test("env séma, változásnapló, lefedettség, flaky, tesztadat", () => {
  const env = envSchemaCheck({ PORT: "abc" },
    [{ name: "PORT", required: true, pattern: "^\\d+$", hint: "szám kell" },
     { name: "TOKEN", required: true, hint: "kötelező" }]);
  assert.equal(env.ok, false);
  assert.equal(env.problems.length, 2);
  const cl = formatChangelog("0.9.28", "2026-12-28",
    [{ kind: "feat", text: "terv generátor" }, { kind: "fix", text: "napló javítás" }]);
  assert.match(cl, /## 0\.9\.28/);
  assert.match(cl, /Hibajavítások/);
  const cov = coverageSummary([
    { name: "vault", covered: 95, total: 100, threshold: 90 },
    { name: "ui", covered: 40, total: 100, threshold: 60 }]);
  assert.deepEqual(cov.failing, ["ui"]);
  assert.equal(cov.overallPct, 67.5);
  assert.equal(flakyTestDecision("t", 3, 10).quarantine, true);
  assert.equal(testDataScan("token=abc123 titok").clean, false);
  assert.equal(testDataScan("árvíztűrő tükörfúrógép").clean, true);
});

test("teljesítmény költségvetés Pi 2 GB küszöbökkel", () => {
  const ok = perfBudgetCheck({ ramUsedMb: 900, cpuPct: 30, cpuTempC: 55,
    diskFreeMb: 8000, diskGrowthMbPerDay: 10, activeAgents: 1 });
  assert.equal(ok.level, "rendben");
  assert.equal(ok.diskDaysLeft, 800);
  const bad = perfBudgetCheck({ ramUsedMb: 1900, cpuPct: 95, cpuTempC: 85,
    diskFreeMb: 500, diskGrowthMbPerDay: 100, activeAgents: 4,
    servicesMb: { ollama: 900 } });
  assert.equal(bad.level, "kritikus");
  assert.ok(bad.issues.length >= 4);
  assert.equal(contextWindowPlan(300, 40000).action, "vágás");
  assert.equal(contextWindowPlan(10, 1000).action, "rendben");
});

test("log összegzés hibacsoportosítással és titok-takarással", () => {
  const r = summarizeLogs([
    "2026-12-27T10:00:00 ERROR provider timeout 1234 ms",
    "2026-12-27T10:01:00 ERROR provider timeout 987 ms",
    "INFO indulás kész",
    "WARN token=supersecret123 figyelmeztetés",
  ]);
  assert.equal(r.total, 4);
  assert.equal(r.errors, 2);
  assert.equal(r.groups[0].count, 2);
  assert.ok(!r.text.includes("supersecret123"));
});

test("health pontszám, riasztás, konfig-napló, OTA előellenőrzés", () => {
  const h = healthScore({ providerOk: true, vaultOk: true, diskOk: false,
    backupOk: true, auditOk: true });
  assert.ok(h.score > 50 && h.score < 100);
  assert.deepEqual(h.failing, ["lemez"]);
  assert.equal(healthScore({}).grade, "nincs adat");
  assert.equal(alertDecision("hiba", false, 0).alert, false);
  assert.equal(alertDecision("kritikus", true, 9).alert, true);
  const diff = configChangeLog({ port: 3000, apiKey: "régi" },
    { port: 8080, apiKey: "új" });
  assert.ok(diff.some((l) => l.includes("port: 3000 → 8080")));
  assert.ok(!diff.join(" ").includes("régi"));
  assert.equal(otaPrecheck({ diskFreeMb: 5000, needMb: 500, ramFreeMb: 800,
    backupOk: true, fromVersion: "0.9.27", toVersion: "0.9.28" }).ok, true);
  assert.equal(otaPrecheck({ diskFreeMb: 100, needMb: 500, ramFreeMb: 800,
    backupOk: false, fromVersion: "0.9.27", toVersion: "0.9.28" }).ok, false);
});

test("kiadási ellenőrzőlista", () => {
  const r = releaseChecklist("0.9.28", { testsGreen: true });
  assert.equal(r.ready, false);
  assert.match(r.text, /1\/11/);
  const all = Object.fromEntries(
    ["testsGreen", "ciGreen", "restoreTested", "upgradeTested", "piTested",
     "telegramChecked", "webuiChecked", "routerReadChecked", "haReadChecked",
     "changelogReady", "backupDone"].map((k) => [k, true]));
  assert.equal(releaseChecklist("0.9.28", all).ready, true);
});

test("handleRound500d magyar parancsok", () => {
  assert.match(handleRound500d("költségkeret token 190000/200000 hívás 10/50"),
    /figyelmeztetés/);
  assert.match(handleRound500d("teljesítmény ellenőrzés ram 1900 cpu 95 hő 85 lemez 500 ügynök 4"),
    /kritikus/);
  assert.match(handleRound500d("kiadási checklist 0.9.28"), /Kiadási ellenőrzőlista — 0\.9\.28/);
  assert.match(handleRound500d("log összegzés ERROR timeout 1; ERROR timeout 2; INFO ok"),
    /3 sor, 2 csoport, 2 hiba/);
  assert.match(handleRound500d("feladatbontás: router optimalizálás"), /jóváhagyás kell/);
  assert.match(handleRound500d("modellválasztás nehéz kód refaktor"), /bedrock/);
  assert.match(handleRound500d("javaslatok 301-400 státusz"), /100 tétel/);
  assert.match(handleRound500d("skill kockázat shell és titok hozzáféréssel"),
    /Karantén/);
  assert.match(handleRound500d("önellenőrzés", { health: { providerOk: true, vaultOk: true } }),
    /100\/100/);
  assert.equal(handleRound500d("szia, hogy vagy?"), null);
  assert.equal(handleRound500d(""), null);
});
