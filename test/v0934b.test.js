import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// 0.9.34 B csomag: connectors olvasás-only MCP. A modul a szülő
// integrációs lépésében kerül be az index/tsconfig alá; addig a teszt
// maga fordítja le a saját fájlját, hogy önállóan is zöld legyen.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
{
  execFileSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"),
    "server/system/round934b.ts",
    "--outDir", "dist/server/system",
    "--rootDir", "server/system",
    "--module", "NodeNext", "--moduleResolution", "NodeNext",
    "--target", "ES2022", "--strict", "--skipLibCheck",
    "--types", "node",
  ], { cwd: root, stdio: "inherit" });
}
const {
  READONLY_CONNECTORS_934B, connector934bById, endpoint934bById,
  classifyOperation934b, gateDecision934b, planPagination934b,
  planReadRequest934b, maskIban934b, maskToken934b, redact934b,
  redactText934b, rateLimitDecision934b, planRetry934b,
  decideProbe934b, isValidIban934b,
  planWiseTransferPreparation934b, READONLY_MCP_TOOLS_934B,
  createReadOnlyAdapter934b, round934bSummary, handleRound934b,
} = await import("../dist/server/system/round934b.js");

const VALID_IBAN = "DE89370400440532013000";

test("regiszter: 5 connector, alapból KI, csak olvasó végpontok", () => {
  assert.deepEqual(READONLY_CONNECTORS_934B.map((c) => c.id),
    ["minicrm", "unas", "billingo", "nav", "wise"]);
  for (const c of READONLY_CONNECTORS_934B) {
    assert.equal(c.status, "off");
    assert.equal(c.enabledByDefault, false);
    assert.match(c.vaultKeyName, /^vault:/);
    assert.ok(c.endpoints.length >= 4);
    assert.ok(c.forbiddenOpsHu.length >= 3);
    for (const e of c.endpoints) {
      assert.equal(e.mutating, false);
      assert.equal(e.requiresApproval, false);
      assert.ok(e.method === "GET" || e.queryOnly);
      assert.doesNotMatch(e.pathTemplate, /set|manage|create|delete/i);
    }
  }
  assert.equal(connector934bById("Wise").moneyMovement, true);
  assert.equal(connector934bById("nincs"), null);
  assert.equal(endpoint934bById("nav", "manageInvoice"), null);
  assert.ok(endpoint934bById("billingo", "documents_list"));
});

test("osztályozás: olvasás vs írás/számla/bevallás/pénzmozgás", () => {
  assert.equal(classifyOperation934b("számlák listázása"), "read");
  assert.equal(classifyOperation934b("egyenleg lekérdezése"), "read");
  assert.equal(classifyOperation934b("ügyfél létrehozása"), "write");
  assert.equal(classifyOperation934b("számla kiállítása"),
    "invoice_issue");
  assert.equal(classifyOperation934b("bevallás benyújtása"),
    "tax_filing");
  assert.equal(classifyOperation934b("utalj 5000 eurót"),
    "money_movement");
  assert.equal(classifyOperation934b(""), "unknown");
});

test("kapu: tiltott művelet jóváhagyással is elutasítva", () => {
  for (const [id, op] of [
    ["billingo", "számla kiállítása"],
    ["nav", "bevallás benyújtása"],
    ["wise", "átutalás végrehajtása, utalj"],
    ["minicrm", "ügyfél módosítása"],
    ["unas", "ár módosítása"],
  ]) {
    const d = gateDecision934b(id, { operation: op, enabled: true,
      vaultKeyPresent: true, approved: true });
    assert.equal(d.allowed, false, `${id} ${op}`);
    assert.equal(d.gated, true);
    assert.match(d.reasonHu, /jóváhagyási kapu/);
    assert.match(d.reasonHu, /minden esetben elutasítva/);
  }
});

test("kapu: olvasás csak bekapcsolva és vault-kulccsal", () => {
  const off = gateDecision934b("minicrm",
    { operation: "ügyfelek listázása" });
  assert.equal(off.allowed, false);
  assert.match(off.reasonHu, /KI van kapcsolva/);
  const noKey = gateDecision934b("minicrm",
    { operation: "ügyfelek listázása", enabled: true });
  assert.equal(noKey.allowed, false);
  assert.match(noKey.reasonHu, /vault:minicrm\.api_key/);
  const ok = gateDecision934b("minicrm",
    { operation: "ügyfelek listázása", enabled: true,
      vaultKeyPresent: true });
  assert.equal(ok.allowed, true);
  assert.equal(gateDecision934b("ismeretlen",
    { operation: "olvasás", enabled: true,
      vaultKeyPresent: true }).ok, false);
});

test("kérés-terv: URL, lapozás, vault-hivatkozás titok nélkül", () => {
  const plan = planReadRequest934b("billingo", "documents_list",
    { type: "invoice" },
    { enabled: true, vaultKeyPresent: true, page: 2, pageSize: 50 });
  assert.equal(plan.ok, true);
  assert.equal(plan.request.method, "GET");
  assert.match(plan.request.url,
    /^https:\/\/api\.billingo\.hu\/v3\/documents\?/);
  assert.match(plan.request.url, /page=2/);
  assert.match(plan.request.url, /per_page=50/);
  assert.equal(plan.request.headers["X-API-KEY"],
    "[vault:billingo.api_key]");
  assert.equal(plan.request.vaultKeyRef, "vault:billingo.api_key");
  assert.equal(plan.request.mutating, false);
  assert.equal(plan.pagination.offset, 50);
});

test("kérés-terv: KI állapotban és ismeretlen végpontra nincs kérés", () => {
  const off = planReadRequest934b("wise", "balances_list",
    { profileId: "123" });
  assert.equal(off.allowed, false);
  assert.equal(off.request, null);
  const unknown = planReadRequest934b("wise", "transfer_create", {},
    { enabled: true, vaultKeyPresent: true });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.request, null);
  assert.match(unknown.reasonHu, /nem olvasó végpont/);
});

test("kérés-terv: útvonal-bejárás és titok-paraméter elutasítva", () => {
  const traversal = planReadRequest934b("minicrm", "contact_get",
    { contactId: "../etc/passwd" },
    { enabled: true, vaultKeyPresent: true });
  assert.equal(traversal.ok, false);
  assert.equal(traversal.request, null);
  const secret = planReadRequest934b("wise", "rates_get",
    { source: "EUR", token: "titkos-ertek" },
    { enabled: true, vaultKeyPresent: true });
  assert.equal(secret.ok, false);
  assert.match(secret.reasonHu, /vault kulcsnév/);
  assert.doesNotMatch(secret.reasonHu, /titkos-ertek/);
  const missing = planReadRequest934b("wise", "balances_list", {},
    { enabled: true, vaultKeyPresent: true });
  assert.equal(missing.ok, false);
  assert.match(missing.reasonHu, /profileId/);
});

test("NAV/Unas query-only POST nem írás, beküldés nincs a tervben", () => {
  const nav = planReadRequest934b("nav", "invoice_digest_query",
    { invoiceDirection: "OUTBOUND" },
    { enabled: true, vaultKeyPresent: true });
  assert.equal(nav.ok, true);
  assert.equal(nav.request.method, "POST");
  assert.equal(nav.request.mutating, false);
  assert.match(nav.reasonHu, /query-only/);
  for (const c of READONLY_CONNECTORS_934B) {
    for (const e of c.endpoints) {
      assert.doesNotMatch(e.id, /manage|set_|create|delete|submit/);
    }
  }
});

test("lapozás: korlátok, offset, total, cursor-validálás", () => {
  const p = planPagination934b("billingo",
    { page: 3, pageSize: 500, total: 230 });
  assert.equal(p.pageSize, 100);
  assert.equal(p.offset, 200);
  assert.equal(p.totalPages, 3);
  assert.equal(p.hasNext, false);
  assert.equal(p.prevPage, 2);
  assert.ok(p.warningsHu.length >= 1);
  const first = planPagination934b("wise",
    { page: 0, pageSize: 10, total: 25, style: "cursor",
      cursor: "abc123" });
  assert.equal(first.page, 1);
  assert.equal(first.hasNext, true);
  assert.equal(first.nextPage, 2);
  assert.equal(first.cursor, "abc123");
  const bad = planPagination934b("wise", { cursor: "rossz cursor<>" });
  assert.equal(bad.cursor, null);
  assert.ok(bad.warningsHu.length >= 1);
});

test("redaktálás: IBAN, számlaszám, token, Bearer maszkolva", () => {
  assert.equal(maskIban934b(VALID_IBAN), "DE89 **** **** 3000");
  assert.match(maskToken934b("abcdefgh12345678"), /maszkolt/);
  const out = redact934b({
    iban: VALID_IBAN,
    apiKey: "szuper-titkos-kulcs-123",
    nested: { authorization: "Bearer abcdefgh12345678",
      note: `Utalás ide: ${VALID_IBAN}, számla 11773016-11111018-00000000` },
    amount: 5000,
  });
  const text = JSON.stringify(out);
  assert.doesNotMatch(text, /370400440532013000/);
  assert.doesNotMatch(text, /szuper-titkos/);
  assert.doesNotMatch(text, /abcdefgh12345678/);
  assert.doesNotMatch(text, /11773016-11111018/);
  assert.match(text, /DE89 \*\*\*\* \*\*\*\* 3000/);
  assert.equal(out.amount, 5000);
  assert.match(redactText934b("token=abc123456789"),
    /token=\[maszkolt\]/);
});

test("rate-limit: ablak, burst-köz, maradék", () => {
  const now = 1_000_000;
  const ok = rateLimitDecision934b("wise", [now - 5000], now);
  assert.equal(ok.allowed, true);
  assert.ok(ok.remaining > 0);
  const burst = rateLimitDecision934b("wise",
    [now - 300, now - 200, now - 100], now);
  assert.equal(burst.allowed, false);
  assert.ok(burst.retryAfterMs > 0);
  const full = rateLimitDecision934b("nav",
    Array.from({ length: 20 }, (_, i) => now - 50_000 + i * 2000),
    now);
  assert.equal(full.allowed, false);
  assert.equal(full.remaining, 0);
  assert.match(full.reasonHu, /Rate-limit/);
  const old = rateLimitDecision934b("nav",
    Array.from({ length: 20 }, () => now - 120_000), now);
  assert.equal(old.allowed, true);
});

test("újrapróbálás: csak olvasásra, 429/5xx, plafon", () => {
  assert.equal(planRetry934b({ status: 429, attempt: 0,
    retryAfterSeconds: 45 }).delayMs, 45_000);
  assert.equal(planRetry934b({ status: 503, attempt: 1 }).delayMs,
    2000);
  assert.equal(planRetry934b({ status: 503, attempt: 2 })
    .shouldRetry, false);
  assert.equal(planRetry934b({ status: 404, attempt: 0 })
    .shouldRetry, false);
  const mutating = planRetry934b({ status: 503, attempt: 0,
    mutating: true });
  assert.equal(mutating.shouldRetry, false);
  assert.match(mutating.reasonHu, /soha/);
});

test("probe-döntés: KI, kulcs nélkül, backoff, rendben", () => {
  const now = 10_000_000;
  assert.equal(decideProbe934b("wise", { nowMs: now }).shouldProbe,
    false);
  const noKey = decideProbe934b("wise",
    { nowMs: now, enabled: true });
  assert.equal(noKey.shouldProbe, false);
  assert.equal(noKey.gated, true);
  const ok = decideProbe934b("wise",
    { nowMs: now, enabled: true, vaultKeyPresent: true });
  assert.equal(ok.shouldProbe, true);
  const tooSoon = decideProbe934b("wise",
    { nowMs: now, enabled: true, vaultKeyPresent: true,
      lastProbeAtMs: now - 60_000 });
  assert.equal(tooSoon.shouldProbe, false);
  assert.ok(tooSoon.nextProbeAfterMs > now);
  const backoff = decideProbe934b("wise",
    { nowMs: now, enabled: true, vaultKeyPresent: true,
      lastProbeAtMs: now - 20 * 60_000, consecutiveFailures: 6 });
  assert.equal(backoff.shouldProbe, false);
  assert.ok(backoff.backoffMs >= 30 * 60_000);
});

test("Wise előkészítés: validált terv, végrehajtás és kérés nélkül", () => {
  assert.equal(isValidIban934b(VALID_IBAN), true);
  assert.equal(isValidIban934b("DE00370400440532013000"), false);
  const prep = planWiseTransferPreparation934b({
    amount: 250, currency: "eur", recipientName: "Teszt Elek",
    recipientIban: VALID_IBAN, reference: "Számla 2026/1",
  });
  assert.equal(prep.ok, true);
  assert.equal(prep.executable, false);
  assert.equal(prep.requiresApproval, true);
  assert.equal(prep.request, null);
  assert.equal(prep.plan.recipientIbanMasked, "DE89 **** **** 3000");
  assert.match(prep.summaryHu, /ELŐKÉSZÍTÉS \(nem végrehajtás\)/);
  assert.doesNotMatch(JSON.stringify(prep), /370400440532013000/);
});

test("Wise előkészítés: hibás összeg/pénznem/IBAN elutasítva", () => {
  const bad = planWiseTransferPreparation934b({
    amount: -5, currency: "XYZ", recipientIban: "nem-iban",
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.plan, null);
  assert.equal(bad.request, null);
  assert.ok(bad.errorsHu.length >= 3);
});

test("MCP eszközök: readOnlyHint, Wise prepare nem végrehajtható", () => {
  const summary = round934bSummary();
  assert.equal(READONLY_MCP_TOOLS_934B.length, summary.mcpTools);
  assert.equal(summary.readEndpoints + 1, summary.mcpTools);
  for (const tool of READONLY_MCP_TOOLS_934B) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.equal(tool.inputSchema.additionalProperties, false);
  }
  const prep = READONLY_MCP_TOOLS_934B
    .find((t) => t.name === "wise_transfer_prepare");
  assert.equal(prep.executable, false);
  assert.ok(READONLY_MCP_TOOLS_934B
    .some((t) => t.name === "minicrm_read_contacts_list"));
});

test("adapter: alapból KI, fetch-hívás sincs", async () => {
  let calls = 0;
  const adapter = createReadOnlyAdapter934b({
    fetchFn: async () => { calls += 1; return { status: 200 }; },
  });
  const result = await adapter.executeRead("wise", "profiles_list");
  assert.equal(result.ok, false);
  assert.equal(result.gated, true);
  assert.equal(calls, 0);
  const probe = await adapter.probe("wise");
  assert.equal(probe.probe.shouldProbe, false);
  assert.equal(calls, 0);
  assert.ok(adapter.status().every((s) => !s.enabled));
});

test("adapter: olvasás injektált fetch-csel, válasz redaktálva", async () => {
  const seen = [];
  const adapter = createReadOnlyAdapter934b({
    enabledConnectors: ["billingo"],
    vaultKeysPresent: ["vault:billingo.api_key"],
    now: () => 5_000_000,
    fetchFn: async (req) => {
      seen.push(req);
      return {
        status: 200,
        json: async () => ({
          total: 41,
          data: [{ id: 1, iban: VALID_IBAN,
            apiKey: "titkos-kulcs-999" }],
        }),
      };
    },
  });
  const result = await adapter.executeRead("billingo",
    "documents_list", {}, { page: 2, pageSize: 20 });
  assert.equal(result.ok, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].method, "GET");
  assert.equal(seen[0].headers["X-API-KEY"],
    "[vault:billingo.api_key]");
  assert.equal(seen[0].vaultKeyRef, "vault:billingo.api_key");
  assert.equal(result.items.length, 1);
  assert.equal(result.pagination.total, 41);
  assert.equal(result.pagination.totalPages, 3);
  assert.equal(result.pagination.hasNext, true);
  const text = JSON.stringify(result.data);
  assert.doesNotMatch(text, /370400440532013000|titkos-kulcs/);
  assert.equal(adapter.status()
    .find((s) => s.id === "billingo").callsInWindow, 1);
});

test("adapter: 401 kapuzott, 429 retry-terv, hálózati hiba redaktálva",
  async () => {
    const mk = (fetchFn) => createReadOnlyAdapter934b({
      enabledConnectors: ["wise"],
      vaultKeysPresent: ["vault:wise.api_credential"],
      now: () => 6_000_000, fetchFn,
    });
    const auth = await mk(async () => ({ status: 401 }))
      .executeRead("wise", "profiles_list");
    assert.equal(auth.ok, false);
    assert.equal(auth.gated, true);
    assert.match(auth.reasonHu, /vault:wise\.api_credential/);
    const limited = await mk(async () => ({
      status: 429, headers: { "retry-after": "30" },
    })).executeRead("wise", "profiles_list");
    assert.equal(limited.status, 429);
    assert.equal(limited.retry.delayMs, 30_000);
    const net = await mk(async () => {
      throw new Error(`kapcsolat megszakadt, IBAN ${VALID_IBAN}`);
    }).executeRead("wise", "profiles_list");
    assert.equal(net.ok, false);
    assert.doesNotMatch(net.reasonHu, /370400440532013000/);
  });

test("adapter: író végpont nem létezik, probe olvasással megy", async () => {
  let calls = 0;
  const adapter = createReadOnlyAdapter934b({
    enabledConnectors: ["minicrm"],
    vaultKeysPresent: ["vault:minicrm.api_key"],
    now: () => 7_000_000,
    fetchFn: async () => {
      calls += 1;
      return { status: 200, json: async () => ({ data: [] }) };
    },
  });
  const write = await adapter.executeRead("minicrm", "contact_create");
  assert.equal(write.ok, false);
  assert.equal(calls, 0);
  const probe = await adapter.probe("minicrm");
  assert.equal(probe.probe.shouldProbe, true);
  assert.equal(probe.ok, true);
  assert.equal(calls, 1);
});

test("summary és handleRound934b magyar parancsok, különben null", () => {
  const s = round934bSummary();
  assert.equal(s.version, "0.9.34");
  assert.equal(s.package, "B");
  assert.equal(s.connectors, 5);
  assert.equal(s.enabledByDefault, 0);
  assert.equal(s.writeOperations, 0);
  assert.equal(s.moneyMovementExecutable, false);
  assert.match(s.noteHu, /alapból KI/);

  assert.match(handleRound934b("connectors státusz"), /MiniCRM/);
  assert.match(handleRound934b("connectors státusz"), /KI/);
  assert.match(handleRound934b("minicrm olvasás"), /contacts_list/);
  assert.match(handleRound934b("unas olvasás"), /getOrder/);
  assert.match(handleRound934b("billingo olvasás"),
    /documents_list/);
  assert.match(handleRound934b("nav olvasás"), /queryInvoiceDigest/);
  assert.match(handleRound934b("wise kapu"), /jóváhagyási kapu/);
  assert.match(handleRound934b("wise kapu"), /előkészítés-terv/);
  assert.match(handleRound934b("connectors probe"), /backoff/);
  assert.match(handleRound934b("connectors rate limit"), /Wise/);
  assert.match(handleRound934b("connectors redaktálás"), /IBAN/);
  assert.match(handleRound934b("wise átutalás előkészítés"),
    /végrehajtás nélkül/);
  // Tiltott kérések elutasítása kapura hivatkozva:
  assert.match(handleRound934b("billingo számla kiállítása"),
    /elutasítva/);
  assert.match(handleRound934b("nav bevallás benyújtása"),
    /elutasítva/);
  assert.match(handleRound934b("wise utalj 5000 eurót"),
    /elutasítva/);
  assert.equal(handleRound934b("szia, mi újság?"), null);
  assert.equal(handleRound934b("időjárás holnap"), null);
  assert.equal(handleRound934b(""), null);
});
