import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// 0.9.34 C csomag: providerek gated bekötés. A modul a szülő
// integrációs lépésében kerül be az index/tsconfig alá; addig a teszt
// maga fordítja le a saját fájlját, hogy önállóan is zöld legyen
// (v0933e minta).
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
{
  execFileSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"),
    "server/system/round934c.ts",
    "--outDir", "dist/server/system",
    "--rootDir", "server/system",
    "--module", "NodeNext", "--moduleResolution", "NodeNext",
    "--target", "ES2022", "--strict", "--skipLibCheck",
    "--types", "node",
  ], { cwd: root, stdio: "inherit" });
}
const {
  PROVIDERS_934C, provider934cById, PROVIDER_REGISTRY_CATEGORIES,
  PROVIDER_REGISTRY_TOTAL, registryCategory934c,
  LITELLM_GATEWAY_DECISION, evaluateLitellmGateway934c,
  providerStatus934c, isVaultKeyName934c, scrubProviderSecrets934c,
  evaluateSpendGuard934c, openRouterGate934c, SPEND_WARN_RATIO,
  evaluateRateLimit934c, countRateWindow934c,
  MODEL_ALIASES_934C, resolveModelAlias934c,
  FAILOVER_ORDER_934C, buildFailoverOrder934c,
  planProviderProbe934c, runProviderProbe934c,
  PROBE_MAX_TOKENS, round934cSummary, handleRound934c,
} = await import("../dist/server/system/round934c.js");

test("providerek: 6 gated tétel, MCP/skill forma, vault csak névvel", () => {
  assert.deepEqual(PROVIDERS_934C.map((p) => p.id),
    ["openrouter", "anthropic", "openai", "deepseek",
     "claude-code", "codex"]);
  for (const p of PROVIDERS_934C) {
    assert.equal(p.status, "prepared-gated");
    assert.ok(["mcp", "skill"].includes(p.kind));
    assert.ok(p.purposeHu.length > 10);
    assert.ok(p.gateHu.length > 10);
  }
  const apiKey = PROVIDERS_934C.filter((p) => p.authType === "api-key");
  assert.deepEqual(apiKey.map((p) => p.vaultKeyName),
    ["openrouterKey", "anthropicKey", "openaiKey", "deepseekKey"]);
  for (const p of apiKey) assert.ok(isVaultKeyName934c(p.vaultKeyName));
  // előfizetéses: nincs kulcsmező, nincs HTTP végpont
  for (const id of ["claude-code", "codex"]) {
    const p = provider934cById(id);
    assert.equal(p.authType, "subscription");
    assert.equal(p.vaultKeyName, null);
    assert.equal(p.baseUrl, null);
    assert.match(p.gateHu, /Tokent nem|tokent nem/);
  }
  assert.equal(provider934cById("openrouter").spendLimitRequired, true);
  assert.equal(provider934cById("ds").id, "deepseek");
  assert.equal(provider934cById("nincs-ilyen"), null);
});

test("205 regiszter: kategóriák összege 205, nem bekötés", () => {
  assert.equal(PROVIDER_REGISTRY_TOTAL, 205);
  assert.equal(
    PROVIDER_REGISTRY_CATEGORIES.reduce((a, c) => a + c.count, 0), 205);
  assert.deepEqual(PROVIDER_REGISTRY_CATEGORIES.map((c) => c.id),
    ["cloud", "gateway", "agent", "local", "audio", "image",
     "vector", "search"]);
  assert.equal(registryCategory934c("cloud").count, 139);
  assert.equal(registryCategory934c("gateway").count, 13);
  assert.match(registryCategory934c("gateway").noteHu, /nem javasolt/);
  assert.equal(registryCategory934c("nincs"), null);
});

test("LiteLLM gateway Pi-n nem javasolt, külön hoszton is kapu", () => {
  assert.equal(LITELLM_GATEWAY_DECISION.recommendedOnPi, false);
  assert.match(LITELLM_GATEWAY_DECISION.decisionHu, /nem javasolt/);
  assert.ok(LITELLM_GATEWAY_DECISION.reasonsHu.length >= 3);
  assert.ok(LITELLM_GATEWAY_DECISION.reasonsHu
    .some((r) => r.includes("2 GB")));
  const pi = evaluateLitellmGateway934c({});
  assert.equal(pi.verdict, "not_recommended");
  const smallHost = evaluateLitellmGateway934c(
    { separateHost: true, hostRamGb: 2, needsVirtualKeys: true });
  assert.equal(smallHost.verdict, "not_recommended");
  const reconsider = evaluateLitellmGateway934c(
    { separateHost: true, hostRamGb: 8, needsVirtualKeys: true });
  assert.equal(reconsider.verdict, "reconsider_gated");
  const noNeed = evaluateLitellmGateway934c(
    { separateHost: true, hostRamGb: 8 });
  assert.equal(noNeed.verdict, "not_recommended");
});

test("állapot kulcs nélkül őszinte not_configured minden API providernél", () => {
  for (const id of ["openrouter", "anthropic", "openai", "deepseek"]) {
    const s = providerStatus934c(id, { vaultKeyNames: [] });
    assert.equal(s.state, "not_configured", id);
    assert.equal(s.gated, true);
    assert.match(s.noteHu, /not_configured/);
  }
  const unprobed = providerStatus934c("anthropic",
    { vaultKeyNames: ["anthropicKey"] });
  assert.equal(unprobed.state, "configured_unprobed");
  const ready = providerStatus934c("anthropic",
    { vaultKeyNames: ["anthropicKey"], probedOk: true });
  assert.equal(ready.state, "ready");
  assert.equal(ready.gated, false);
  // más provider kulcsa nem konfigurálja ezt
  assert.equal(providerStatus934c("openai",
    { vaultKeyNames: ["anthropicKey"] }).state, "not_configured");
  assert.equal(providerStatus934c("ismeretlen").state,
    "unknown_provider");
});

test("kulcsérték nem fogadható el vault névként, scrub működik", () => {
  assert.equal(isVaultKeyName934c("openrouterKey"), true);
  assert.equal(isVaultKeyName934c("TITKOS-ERTEK-123456"), false);
  assert.equal(isVaultKeyName934c(""), false);
  // értéknek látszó bemenet a vault nevek közt nem konfigurál
  const s = providerStatus934c("openrouter",
    { vaultKeyNames: ["TITKOS-ERTEK-123456"] });
  assert.equal(s.state, "not_configured");
  const scrubbed = scrubProviderSecrets934c(
    "hiba: Bearer abcdefgh12345678 vault:openrouterKey");
  assert.ok(!scrubbed.includes("abcdefgh12345678"));
  assert.ok(!scrubbed.includes("openrouterKey"));
  assert.match(scrubbed, /elrejtve/);
});

test("előfizetéses auth kapu: belépés és jóváhagyás is kell", () => {
  for (const id of ["claude-code", "codex"]) {
    assert.equal(providerStatus934c(id).state, "gated_subscription");
    assert.equal(providerStatus934c(id,
      { subscriptionLoggedIn: true }).state, "gated_subscription");
    assert.equal(providerStatus934c(id,
      { subscriptionApproved: true }).state, "gated_subscription");
    const ready = providerStatus934c(id,
      { subscriptionLoggedIn: true, subscriptionApproved: true });
    assert.equal(ready.state, "ready");
    assert.equal(ready.vaultKeyName, null);
  }
});

test("költségkeret-őr: kereten belül, 80% figyelmeztetés, maradék", () => {
  const ok = evaluateSpendGuard934c(
    { spentUsd: 1, limitUsd: 10, estimatedUsd: 0.5 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.state, "ok");
  assert.equal(ok.remainingUsd, 8.5);
  const warn = evaluateSpendGuard934c(
    { spentUsd: 7.9, limitUsd: 10, estimatedUsd: 0.2 });
  assert.equal(warn.allowed, true);
  assert.equal(warn.warn, true);
  assert.equal(warn.state, "warn");
  assert.equal(SPEND_WARN_RATIO, 0.8);
});

test("költés túllépés blokkol, limit nélkül fizetős hívás blokkolt", () => {
  const over = evaluateSpendGuard934c(
    { spentUsd: 9.9, limitUsd: 10, estimatedUsd: 0.2 });
  assert.equal(over.allowed, false);
  assert.equal(over.blocked, true);
  assert.equal(over.state, "blocked_over_limit");
  assert.match(over.noteHu, /blokkol/);
  const atLimit = evaluateSpendGuard934c(
    { spentUsd: 10, limitUsd: 10, estimatedUsd: 0 });
  assert.equal(atLimit.allowed, true); // 0 becsült költség a határon
  const noLimit = evaluateSpendGuard934c({ spentUsd: 0, estimatedUsd: 0.1 });
  assert.equal(noLimit.allowed, false);
  assert.equal(noLimit.state, "blocked_no_limit");
  const zeroLimit = evaluateSpendGuard934c(
    { spentUsd: 0, limitUsd: 0, estimatedUsd: 0.1 });
  assert.equal(zeroLimit.state, "blocked_no_limit");
  const invalid = evaluateSpendGuard934c(
    { spentUsd: Number.NaN, limitUsd: 10 });
  assert.equal(invalid.allowed, false);
  assert.equal(invalid.state, "invalid_input");
});

test("OpenRouter kapu: kulcs + limit együtt, :free kivétel", () => {
  const noKey = openRouterGate934c(
    { vaultKeyNames: [], spentUsd: 0, limitUsd: 5 });
  assert.equal(noKey.allowed, false);
  assert.equal(noKey.state, "not_configured");
  const noLimit = openRouterGate934c(
    { vaultKeyNames: ["openrouterKey"], spentUsd: 0, estimatedUsd: 0.1 });
  assert.equal(noLimit.allowed, false);
  assert.equal(noLimit.state, "blocked_no_limit");
  const over = openRouterGate934c({ vaultKeyNames: ["openrouterKey"],
    spentUsd: 4.99, limitUsd: 5, estimatedUsd: 0.1 });
  assert.equal(over.state, "blocked_over_limit");
  const ok = openRouterGate934c({ vaultKeyNames: ["openrouterKey"],
    spentUsd: 1, limitUsd: 5, estimatedUsd: 0.1 });
  assert.equal(ok.allowed, true);
  const free = openRouterGate934c({ vaultKeyNames: ["openrouterKey"],
    spentUsd: 0, estimatedUsd: 0, modelId: "valami/model:free" });
  assert.equal(free.allowed, true);
  assert.equal(free.warn, true);
});

test("RPM/TPM őr: korlát, blokkolás, beállítatlan korlát őszinte", () => {
  const ok = evaluateRateLimit934c({ rpmLimit: 60, tpmLimit: 100000,
    requestsLastMinute: 10, tokensLastMinute: 1000,
    estimatedTokens: 500 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.remainingRequests, 50);
  assert.equal(ok.remainingTokens, 99000);
  const rpm = evaluateRateLimit934c({ rpmLimit: 60,
    requestsLastMinute: 60, tokensLastMinute: 0 });
  assert.equal(rpm.allowed, false);
  assert.equal(rpm.state, "blocked_rpm");
  const tpm = evaluateRateLimit934c({ tpmLimit: 1000,
    requestsLastMinute: 1, tokensLastMinute: 900,
    estimatedTokens: 200 });
  assert.equal(tpm.allowed, false);
  assert.equal(tpm.state, "blocked_tpm");
  const none = evaluateRateLimit934c(
    { requestsLastMinute: 999, tokensLastMinute: 999999 });
  assert.equal(none.state, "no_limits_set");
  assert.match(none.noteHu, /nem találunk ki/);
  assert.equal(evaluateRateLimit934c(
    { requestsLastMinute: -1, tokensLastMinute: 0 }).allowed, false);
});

test("rate ablak számlálás csúszó 60 másodperccel", () => {
  const now = 1_000_000;
  const events = [
    { atMs: now - 61_000, tokens: 100 }, // kívül
    { atMs: now - 60_000, tokens: 100 }, // határ: kívül
    { atMs: now - 59_000, tokens: 200 },
    { atMs: now, tokens: 300 },
    { atMs: now + 5_000, tokens: 400 }, // jövő: kívül
  ];
  assert.deepEqual(countRateWindow934c(events, now),
    { requests: 2, tokens: 500 });
  assert.deepEqual(countRateWindow934c([], now),
    { requests: 0, tokens: 0 });
});

test("modellalias: probe-lista nélkül nem talál ki modellt", () => {
  assert.ok(MODEL_ALIASES_934C.length >= 6);
  const noList = resolveModelAlias934c("olcso");
  assert.equal(noList.providerId, "deepseek");
  assert.equal(noList.modelId, null);
  assert.equal(noList.state, "needs_probe_list");
  const resolved = resolveModelAlias934c("claude", {
    availableModels: { anthropic: ["mas-modell", "claude-sonnet-x"] },
  });
  assert.equal(resolved.state, "resolved");
  assert.equal(resolved.modelId, "claude-sonnet-x");
  const missing = resolveModelAlias934c("gpt", {
    availableModels: { openai: ["embedding-x"] },
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.state, "model_not_in_list");
  const sub = resolveModelAlias934c("kodolas");
  assert.equal(sub.providerId, "claude-code");
  assert.match(sub.noteHu, /auth kapu/);
  assert.equal(resolveModelAlias934c("ismeretlen-alias").state,
    "unknown_alias");
});

test("modellalias: egyéni lánc és kör észlelése", () => {
  const chained = resolveModelAlias934c("alap", {
    customAliases: { alap: "olcso" },
    availableModels: { deepseek: ["deepseek-chat"] },
  });
  assert.equal(chained.state, "resolved");
  assert.equal(chained.modelId, "deepseek-chat");
  assert.deepEqual(chained.chain, ["alap", "olcso"]);
  const cycle = resolveModelAlias934c("a", {
    customAliases: { a: "b", b: "a" },
  });
  assert.equal(cycle.ok, false);
  assert.equal(cycle.state, "alias_cycle");
});

test("failover sorrend chat/kódolás sablon", () => {
  assert.deepEqual(FAILOVER_ORDER_934C.chat,
    ["deepseek", "openrouter", "anthropic", "openai"]);
  assert.deepEqual(FAILOVER_ORDER_934C.coding,
    ["claude-code", "codex", "anthropic", "openai",
     "deepseek", "openrouter"]);
  // chatbe előfizetéses CLI sosem kerül
  assert.ok(!FAILOVER_ORDER_934C.chat.includes("claude-code"));
  assert.ok(!FAILOVER_ORDER_934C.chat.includes("codex"));
});

test("failover: not_configured/kapu/keret/rate/health kihagyás indokkal", () => {
  const none = buildFailoverOrder934c("chat", {});
  assert.deepEqual(none.order, []);
  assert.equal(none.skipped.length, 4);
  assert.ok(none.skipped.every((s) => /not_configured/.test(s.reasonHu)));
  assert.match(none.noteHu, /őszinte hiba/);
  const mixed = buildFailoverOrder934c("chat", {
    deepseek: { configured: true, overBudget: true },
    openrouter: { configured: true, rateLimited: true },
    anthropic: { configured: true, healthy: false },
    openai: { configured: true },
  });
  assert.deepEqual(mixed.order, ["openai"]);
  assert.match(mixed.skipped[0].reasonHu, /költségkeret/);
  assert.match(mixed.skipped[1].reasonHu, /RPM\/TPM/);
  assert.match(mixed.skipped[2].reasonHu, /healthcheck/);
  const coding = buildFailoverOrder934c("coding", {
    "claude-code": { subscriptionLoggedIn: true,
      subscriptionApproved: true },
    codex: { subscriptionLoggedIn: true },
    anthropic: { configured: true },
  });
  assert.deepEqual(coding.order, ["claude-code", "anthropic"]);
  assert.match(coding.skipped[0].reasonHu, /auth kapu/);
});

test("probe terv: költségellenőrzés, modell-lista, 1 rövid válasz", () => {
  const plan = planProviderProbe934c("openrouter");
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.steps.map((s) => s.step),
    ["budget_check", "model_list", "short_reply"]);
  assert.equal(plan.steps[1].url,
    "https://openrouter.ai/api/v1/models");
  assert.equal(plan.steps[2].url,
    "https://openrouter.ai/api/v1/chat/completions");
  assert.match(plan.steps[2].descriptionHu, /1 rövid válasz/);
  assert.match(plan.steps[1].descriptionHu, /vault:openrouterKey/);
  assert.equal(planProviderProbe934c("deepseek").steps[1].url,
    "https://api.deepseek.com/models");
  assert.equal(planProviderProbe934c("anthropic").steps[2].url,
    "https://api.anthropic.com/v1/messages");
  const sub = planProviderProbe934c("codex");
  assert.deepEqual(sub.steps.map((s) => s.step), ["subscription_auth"]);
  assert.equal(planProviderProbe934c("nincs").ok, false);
  assert.ok(PROBE_MAX_TOKENS <= 16);
});

function mockFetch(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const route = routes.find((r) => url.endsWith(r.suffix));
    if (!route) throw new Error("nincs mock útvonal: " + url);
    if (route.throw) throw new Error(route.throw);
    return { ok: route.status >= 200 && route.status < 300,
      status: route.status, json: async () => route.body };
  };
  return { calls, fetchImpl };
}

test("probe futtatás: modell-lista + rövid válasz, kulcs csak vault név", async () => {
  const { calls, fetchImpl } = mockFetch([
    { suffix: "/models", status: 200, body: { data: [
      { id: "nagy-modell" }, { id: "kicsi-mini" }] } },
    { suffix: "/chat/completions", status: 200, body: { choices: [
      { message: { content: "ok" } }] } },
  ]);
  const r = await runProviderProbe934c("openrouter", {
    fetchImpl, vaultKeyNames: ["openrouterKey"],
    spentUsd: 0, limitUsd: 5, estimatedUsd: 0.001,
  });
  assert.equal(r.ok, true);
  assert.equal(r.state, "ok");
  assert.equal(r.modelCount, 2);
  assert.equal(r.modelId, "kicsi-mini"); // olcsó minta preferált
  assert.equal(r.replyPreview, "ok");
  assert.deepEqual(r.stepsDone,
    ["budget_check", "model_list", "short_reply"]);
  assert.equal(calls.length, 2);
  // fejlécben csak vault hivatkozás, kulcsérték sehol
  assert.equal(calls[0].init.headers.authorization,
    "Bearer vault:openrouterKey");
  assert.equal(calls[0].init.headers["x-novaswarm-vault-key"],
    "openrouterKey");
  const body = JSON.parse(calls[1].init.body);
  assert.equal(body.max_tokens, PROBE_MAX_TOKENS);
  assert.equal(body.messages.length, 1);
});

test("probe Anthropic alak: x-api-key vault hivatkozás, content válasz", async () => {
  const { calls, fetchImpl } = mockFetch([
    { suffix: "/v1/models", status: 200,
      body: { data: [{ id: "claude-haiku-x" }] } },
    { suffix: "/v1/messages", status: 200,
      body: { content: [{ type: "text", text: "ok" }] } },
  ]);
  const r = await runProviderProbe934c("anthropic", {
    fetchImpl, vaultKeyNames: ["anthropicKey"],
  });
  assert.equal(r.ok, true);
  assert.equal(r.replyPreview, "ok");
  assert.equal(calls[0].init.headers["x-api-key"],
    "vault:anthropicKey");
  assert.equal(calls[0].init.headers["anthropic-version"],
    "2023-06-01");
  assert.equal(calls[0].init.headers.authorization, undefined);
});

test("probe kapuk: kulcs/limit/előfizetés esetén nincs hálózati hívás", async () => {
  const { calls, fetchImpl } = mockFetch([]);
  const noKey = await runProviderProbe934c("deepseek",
    { fetchImpl, vaultKeyNames: [] });
  assert.equal(noKey.state, "not_configured");
  const noLimit = await runProviderProbe934c("openrouter",
    { fetchImpl, vaultKeyNames: ["openrouterKey"], spentUsd: 0 });
  assert.equal(noLimit.state, "blocked_budget");
  const over = await runProviderProbe934c("openrouter", {
    fetchImpl, vaultKeyNames: ["openrouterKey"],
    spentUsd: 5, limitUsd: 5, estimatedUsd: 0.1 });
  assert.equal(over.state, "blocked_budget");
  const sub = await runProviderProbe934c("claude-code", { fetchImpl });
  assert.equal(sub.state, "gated_subscription");
  const unknown = await runProviderProbe934c("nincs", { fetchImpl });
  assert.equal(unknown.state, "unknown_provider");
  assert.equal(calls.length, 0);
});

test("probe hibák: HTTP hiba, üres lista, üres válasz, hálózat", async () => {
  const httpFail = mockFetch([
    { suffix: "/models", status: 401, body: {} }]);
  const r1 = await runProviderProbe934c("openai", {
    fetchImpl: httpFail.fetchImpl, vaultKeyNames: ["openaiKey"] });
  assert.equal(r1.state, "probe_failed");
  assert.match(r1.noteHu, /HTTP 401/);
  assert.equal(httpFail.calls.length, 1); // rövid válasz nem indul

  const empty = mockFetch([
    { suffix: "/models", status: 200, body: { data: [] } }]);
  const r2 = await runProviderProbe934c("openai", {
    fetchImpl: empty.fetchImpl, vaultKeyNames: ["openaiKey"] });
  assert.equal(r2.state, "models_empty");
  assert.equal(empty.calls.length, 1);

  const emptyReply = mockFetch([
    { suffix: "/models", status: 200, body: { data: [{ id: "gpt-x" }] } },
    { suffix: "/chat/completions", status: 200,
      body: { choices: [{ message: { content: "  " } }] } },
  ]);
  const r3 = await runProviderProbe934c("openai", {
    fetchImpl: emptyReply.fetchImpl, vaultKeyNames: ["openaiKey"] });
  assert.equal(r3.state, "probe_failed");
  assert.equal(r3.modelCount, 1);

  const netFail = mockFetch([
    { suffix: "/models", status: 200, throw: "ECONNREFUSED" }]);
  const r4 = await runProviderProbe934c("deepseek", {
    fetchImpl: netFail.fetchImpl, vaultKeyNames: ["deepseekKey"] });
  assert.equal(r4.state, "probe_failed");
  assert.ok(!r4.noteHu.includes("deepseekKey")); // scrub a kimeneten
});

test("summary és handleRound934c magyar parancsok, különben null", () => {
  const s = round934cSummary();
  assert.equal(s.providers, 6);
  assert.equal(s.apiKeyProviders, 4);
  assert.equal(s.subscriptionGated, 2);
  assert.equal(s.registryTotal, 205);
  assert.equal(s.registryCategories, 8);
  assert.equal(s.litellmGatewayOnPi, "not_recommended");
  assert.match(s.noteHu, /not_configured/);

  const status = handleRound934c("providerek státusz");
  assert.match(status, /OpenRouter/);
  assert.match(status, /DeepSeek/);
  assert.match(status, /Claude Code/);
  assert.match(status, /not_configured/);
  assert.match(status, /205 provider/);
  assert.match(status, /LiteLLM gateway a Raspberry Pi-n nem javasolt/);
  assert.match(handleRound934c("Providerek Statusz"), /Codex/);

  const gate = handleRound934c("openrouter kapu");
  assert.match(gate, /openrouterKey/);
  assert.match(gate, /költési limittel/);
  assert.match(gate, /blokkol/);
  assert.match(gate, /not_configured/);

  const order = handleRound934c("provider sorrend");
  assert.match(order, /Chat: DeepSeek -> OpenRouter -> Anthropic -> OpenAI/);
  assert.match(order, /Kódolás: Claude Code/);
  assert.match(order, /RPM\/TPM/);

  assert.equal(handleRound934c("szia, mi újság?"), null);
  assert.equal(handleRound934c(""), null);
  assert.equal(handleRound934c("időjárás holnap"), null);
  assert.equal(handleRound934c("providerek"), null);
});
