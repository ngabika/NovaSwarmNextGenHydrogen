// 0.9.41: Growth hierarchia, cold-email terv, trading paper,
// sales+marketing 56/9/27, pixel iroda, MCP/skill kapuk.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v0941-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.writeFileSync(process.env.NOVASWARM_CONFIG, JSON.stringify({}), { mode: 0o600 });
const srv = await import("../dist/server/index.js");
const g = await import("../dist/server/system/growth.js");
const p2 = await import("../dist/server/skills/phase2.js");
const bm = await import("../dist/server/system/builtinMcp.js");
after(() => {
  srv.mcpStopAll();
  srv.server.close?.();
});

test("verzió 0.9.41", () => assert.equal(srv.VERSION, "0.9.41"));

test("hierarchia: CEO, főnökök, osztályvezetők, egyedi alügynökök", () => {
  const ids = g.GROWTH_AGENTS.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(g.GROWTH_AGENTS.filter((x) => x.level === "ceo").length, 1);
  assert.equal(g.GROWTH_AGENTS.filter((x) => x.level === "chief").length, 4);
  assert.equal(g.GROWTH_AGENTS.filter((x) => x.level === "head").length, 18);
  assert.equal(g.GROWTH_AGENTS.filter((x) => x.level === "agent").length, 93);
  assert.equal(g.GROWTH_AGENTS.length, 116);
  for (const a of g.GROWTH_AGENTS) {
    assert.ok(
      a.role &&
        a.responsibilities.length &&
        a.escalation &&
        a.approval &&
        a.kpis.length &&
        a.tools.length &&
        a.workflows.length,
      a.id,
    );
    if (a.managerId) assert.ok(ids.includes(a.managerId), a.id);
  }
  assert.equal(
    g.GROWTH_AGENTS.filter((x) => x.system === "sales" && x.level === "agent").length,
    56,
  );
  assert.equal(g.GROWTH_DEPARTMENTS.filter((d) => d.system === "sales").length, 9);
  assert.equal(g.SALES_MODULES.length, 27);
});

test("cold-email terv 10k/nap, compliance és kapu", () => {
  const p = g.coldEmailPlan({
    targetPerDay: 10000,
    perMailboxPerDay: 25,
    spf: true,
    dkim: true,
    dmarc: true,
    ptr: true,
  });
  assert.equal(p.mailboxes, 400);
  assert.equal(p.domains, 134);
  assert.equal(p.sending, "gated");
  assert.ok(p.blockers.includes("legalBasis"));
  assert.equal(p.warmupSchedule.at(-1).totalPerDay, 10000);
  const v = g.verifyEmailList({
    emails: ["a@ceg.hu", "a@ceg.hu", "info@ceg.hu", "x@mailinator.com", "rossz"],
  });
  assert.equal(v.valid, 1);
  assert.equal(v.total, 5);
});

test("trading quant/news/risk paper, valós trade kapuzott", () => {
  const r = g.tradingAnalysis({
    symbol: "TEST",
    prices: [100, 102, 104, 103, 106, 108, 110, 112],
    headlines: "profit growth upgrade",
    capital: 10000,
    riskPct: 1,
  });
  assert.equal(r.ok, true);
  assert.equal(r.mode, "paper-only");
  assert.equal(r.realTrading, "gated");
  assert.ok(r.paperOrder.quantity >= 0);
  const cfg = {};
  assert.equal(
    g.applyPaperTrade(cfg, { symbol: "TEST", side: "buy", quantity: 2, price: 100 }).ok,
    true,
  );
  assert.equal(
    g.applyPaperTrade(cfg, { symbol: "TEST", side: "sell", quantity: 1, price: 110 }).portfolio
      .cash,
    9910,
  );
  assert.equal(
    g.applyPaperTrade(cfg, { symbol: "TEST", side: "sell", quantity: 99, price: 110 }).ok,
    false,
  );
});

test("sales workflow, lead, pixel iroda eszkaláció", () => {
  const w = g.salesWorkflow({
    voiceDoc: true,
    offerDoc: true,
    rulesDoc: true,
    lead: { icpFit: true, budget: true, decisionMaker: true, timeline: true },
  });
  assert.equal(w.agents, 56);
  assert.equal(w.departments, 9);
  assert.equal(w.modules, 27);
  assert.equal(w.lead.score, 85);
  const office = g.pixelOffice({ "research-agent-1": "escalated" });
  assert.equal(office.floors.length, 18);
  assert.equal(office.escalations[0].escalateTo, "research-head");
});

test("MCP csoportok és growth eszközök elérhetők, kikapcsolhatók", async () => {
  for (const id of ["email-infrastruktura", "trading", "sales-marketing", "pixel-iroda"])
    assert.ok(
      bm.BUILTIN_MCP_GROUPS.some((x) => x.id === id),
      id,
    );
  const tools = g.growthTools(
    srv.cfg,
    () => {},
    () => {},
  );
  assert.deepEqual(
    tools.map((x) => x.name),
    [
      "growth_status",
      "cold_email_plan",
      "email_list_verify",
      "trading_analysis",
      "paper_trade",
      "sales_workflow",
      "lead_score",
      "pixel_office",
    ],
  );
  const out = JSON.parse(await tools[1].call({ targetPerDay: 10000 }));
  assert.equal(out.mailboxes, 400);
  assert.match(await srv.handleMessage("pixel iroda", "web"), /116 fős|összesen 116/);
});

test("growth skillek seed és futtatás", async () => {
  await p2.seedBuiltinSkills();
  assert.equal(p2.SKILL_TEMPLATES.length, 25);
  for (const [cmd, want] of [
    ["cold email kapacitás 10000 25", "400 mailbox"],
    ["lead pontszám icp büdzsé döntéshozó", "70/100"],
    ["pozícióméret 10000 1 100 2", "mennyiség 50"],
    ["funnel 1000 200 50 10", "teljes 1%"],
  ])
    assert.ok((await p2.runBuiltinSkillCommand(cmd))?.includes(want), cmd);
});
