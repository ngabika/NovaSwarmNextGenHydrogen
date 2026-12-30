// NovaSwarm 0.9.41: Growth rendszerek MCP-ként (Gábor videói alapján).
// Cold-email infrastruktúra tervezés/compliance, TradingAgents paper desk,
// pixel-iroda hierarchia, egyfős sales+marketing csapat. Külső küldés és
// valós kereskedés NINCS ebben a modulban: kapuzott, jóváhagyás+hitelesítő
// adat kell hozzájuk, spam/valós pénzű trade sosem indul magától.
import type { DynamicRecord, NovaConfig } from "../state/index.js";

export interface GrowthAgent {
  id: string;
  name: string;
  system: string;
  department: string;
  role: string;
  level: "ceo" | "chief" | "head" | "agent";
  managerId: string | null;
  responsibilities: string[];
  escalation: string;
  approval: string;
  kpis: string[];
  tools: string[];
  workflows: string[];
}
export interface GrowthDepartment {
  id: string;
  system: string;
  name: string;
  headId: string;
  floor: number;
  modules: string[];
}

const deptDefs: Array<[string, string, string, string[]]> = [
  // sales-marketing: 9 osztály, 27 modul
  ["sales", "research", "Kutatás", ["piackutatás", "versenytárs", "icp"]],
  ["sales", "content", "Tartalom", ["blog", "social", "email-copy"]],
  ["sales", "creative", "Kreatív", ["grafika", "videó", "landing"]],
  ["sales", "distribution", "Terjesztés", ["ütemezés", "csatornák", "seo"]],
  ["sales", "lead-capture", "Lead gyűjtés", ["űrlap", "lead-magnet", "crm"]],
  ["sales", "qualification", "Minősítés", ["lead-score", "icp-fit", "routing"]],
  ["sales", "booking", "Időpont", ["naptár", "emlékeztető", "no-show"]],
  ["sales", "followup", "Utánkövetés", ["follow-up", "reaktiválás", "ajánlat"]],
  ["sales", "analytics", "Analitika", ["funnel", "attribúció", "kísérlet"]],
  // trading desk
  ["trading", "quant", "Quant", ["indikátor", "backtest"]],
  ["trading", "news", "Hírek", ["sentiment", "esemény"]],
  ["trading", "risk", "Kockázat", ["pozícióméret", "stop-loss", "drawdown"]],
  ["trading", "execution", "Paper végrehajtás", ["paper-order", "napló"]],
  // cold-email ops
  ["email", "infrastructure", "Infrastruktúra", ["domain", "mailbox", "ptr"]],
  ["email", "deliverability", "Kézbesíthetőség", ["spf-dkim-dmarc", "warmup", "inbox-placement"]],
  ["email", "data", "Adatminőség", ["lista-ellenőrzés", "suppression"]],
  ["email", "compliance", "Compliance", ["jogalap", "opt-out", "audit"]],
  ["email", "campaign", "Kampányterv", ["szekvencia", "válasz-osztályozás"]],
];
const salesCounts = [7, 7, 6, 6, 6, 6, 6, 6, 6]; // összesen 56 alügynök
const otherCounts: Record<string, number> = {
  quant: 5,
  news: 4,
  risk: 4,
  execution: 3,
  infrastructure: 5,
  deliverability: 5,
  data: 4,
  compliance: 3,
  campaign: 4,
};
const roleWords = [
  "specialista",
  "elemző",
  "operátor",
  "ellenőr",
  "optimalizáló",
  "koordinátor",
  "kutató",
];
const chiefs: Array<[string, string, string]> = [
  ["sales", "sales-chief", "Sales+Marketing igazgató"],
  ["trading", "trading-chief", "Trading Desk vezető"],
  ["email", "email-chief", "Cold-Email Ops vezető"],
  ["office", "office-chief", "Pixel Iroda operációs vezető"],
];

function buildRegistry() {
  const agents: GrowthAgent[] = [
    {
      id: "ceo-nova",
      name: "Nova CEO",
      system: "novaswarm",
      department: "vezetés",
      role: "Főnök / CEO",
      level: "ceo",
      managerId: null,
      responsibilities: ["prioritás", "költségkapu", "végső eszkaláció"],
      escalation: "Gábor döntése",
      approval: "külső küldés/trade csak Gábor jóváhagyásával",
      kpis: ["cél teljesülés", "költség/eredmény"],
      tools: ["growth_status"],
      workflows: ["heti cél", "eszkaláció"],
    },
  ];
  for (const [system, id, name] of chiefs)
    agents.push({
      id,
      name,
      system,
      department: "vezetés",
      role: "Rendszerfőnök",
      level: "chief",
      managerId: "ceo-nova",
      responsibilities: ["osztályvezetők irányítása", "kockázat", "jelentés CEO-nak"],
      escalation: "ceo-nova",
      approval: "kapuzott művelet CEO+Gábor jóváhagyással",
      kpis: ["osztály KPI", "hibaarány"],
      tools: ["growth_status", "pixel_office"],
      workflows: ["napi standup", "eszkaláció"],
    });
  const departments: GrowthDepartment[] = [];
  let floor = 1;
  deptDefs.forEach(([system, dept, name, modules], di) => {
    const headId = `${dept}-head`;
    departments.push({ id: dept, system, name, headId, floor: floor++, modules });
    agents.push({
      id: headId,
      name: `${name} osztályvezető`,
      system,
      department: dept,
      role: "Osztályvezető",
      level: "head",
      managerId:
        system === "sales" ? "sales-chief" : system === "trading" ? "trading-chief" : "email-chief",
      responsibilities: [`${name} munkafolyamat`, "alügynökök ellenőrzése", "KPI jelentés"],
      escalation:
        system === "sales" ? "sales-chief" : system === "trading" ? "trading-chief" : "email-chief",
      approval: "külső hatás előtt vezetői jóváhagyás",
      kpis: modules.map((m) => `${m} minőség`),
      tools:
        system === "sales"
          ? ["sales_workflow", "lead_score"]
          : system === "trading"
            ? ["trading_analysis", "paper_trade"]
            : ["cold_email_plan", "email_list_verify"],
      workflows: modules,
    });
    const count = system === "sales" ? salesCounts[di]! : otherCounts[dept]!;
    for (let i = 0; i < count; i++) {
      const module = modules[i % modules.length]!;
      agents.push({
        id: `${dept}-agent-${i + 1}`,
        name: `${name} ${roleWords[i % roleWords.length]} ${i + 1}`,
        system,
        department: dept,
        role: `${module} alügynök`,
        level: "agent",
        managerId: headId,
        responsibilities: [
          `${module} feladat végrehajtása`,
          "eredmény naplózása",
          "bizonytalanság eszkalálása",
        ],
        escalation: headId,
        approval: "csak tervezés/elemzés; külső hatás kapuzott",
        kpis: [`${module} pontosság`, "határidő", "hibaarány"],
        tools:
          system === "sales"
            ? ["sales_workflow"]
            : system === "trading"
              ? ["trading_analysis"]
              : ["cold_email_plan"],
        workflows: [module, "ellenőrzés", "jelentés"],
      });
    }
  });
  return { agents, departments };
}
const registry = buildRegistry();
export const GROWTH_AGENTS = registry.agents;
export const GROWTH_DEPARTMENTS = registry.departments;
export const SALES_MODULES = GROWTH_DEPARTMENTS.filter((d) => d.system === "sales").flatMap(
  (d) => d.modules,
);

const num = (v: unknown, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round2 = (n: number) => Math.round(n * 100) / 100;

export function coldEmailPlan(a: DynamicRecord = {}) {
  const targetPerDay = clamp(Math.round(num(a.targetPerDay, 10000)), 1, 100000);
  const perMailbox = clamp(Math.round(num(a.perMailboxPerDay, 25)), 1, 50);
  const mailboxesPerDomain = clamp(Math.round(num(a.mailboxesPerDomain, 3)), 1, 10);
  const mailboxes = Math.ceil(targetPerDay / perMailbox);
  const domains = Math.ceil(mailboxes / mailboxesPerDomain);
  const checks = {
    spf: !!a.spf,
    dkim: !!a.dkim,
    dmarc: !!a.dmarc,
    ptr: !!a.ptr,
    warmup: !!a.warmup,
    listVerified: !!a.listVerified,
    legalBasis: !!a.legalBasis,
    optOut: !!a.optOut,
    suppression: !!a.suppression,
    physicalAddress: !!a.physicalAddress,
  };
  const passed = Object.values(checks).filter(Boolean).length;
  const readiness = Math.round((passed / Object.keys(checks).length) * 100);
  const warmupSchedule = [5, 10, 15, 20, 25].map((cap, i) => ({
    week: i + 1,
    perMailboxPerDay: Math.min(cap, perMailbox),
    totalPerDay: Math.min(cap, perMailbox) * mailboxes,
  }));
  return {
    ok: true,
    mode: "plan-only",
    sending: "gated",
    targetPerDay,
    perMailboxPerDay: perMailbox,
    mailboxes,
    domains,
    mailboxesPerDomain,
    warmupSchedule,
    checks,
    readinessPercent: readiness,
    inboxPlacementChecks: [
      "seed inbox teszt",
      "spam complaint <0.1%",
      "bounce <2%",
      "reply rate követés",
      "blacklist ellenőrzés",
    ],
    blockers: Object.entries(checks)
      .filter(([, v]) => !v)
      .map(([k]) => k),
    gate:
      "Küldés csak jogalap, opt-out, suppression, hitelesített infrastruktúra " +
      "és Gábor kifejezett jóváhagyása után; spam küldése tilos.",
  };
}

const disposable = [
  "mailinator.com",
  "tempmail.com",
  "10minutemail.com",
  "guerrillamail.com",
  "yopmail.com",
];
const roleLocal = ["info", "admin", "sales", "support", "noreply", "no-reply"];
export function verifyEmailList(a: DynamicRecord = {}) {
  const raw: string[] = Array.isArray(a.emails)
    ? a.emails.map(String)
    : String(a.emails || "")
        .split(/[\s,;]+/)
        .filter(Boolean);
  const seen = new Set<string>();
  const rows = raw.slice(0, 10000).map((e) => {
    const email = e.trim().toLowerCase();
    const syntax = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
    const [local = "", domain = ""] = email.split("@");
    const duplicate = seen.has(email);
    seen.add(email);
    const flags = [
      ...(!syntax ? ["syntax"] : []),
      ...(duplicate ? ["duplicate"] : []),
      ...(disposable.includes(domain) ? ["disposable"] : []),
      ...(roleLocal.includes(local) ? ["role"] : []),
    ];
    return { email, syntax, flags, risk: flags.length ? "high" : "low" };
  });
  const valid = rows.filter((r) => r.syntax && !r.flags.length).length;
  return {
    ok: true,
    total: rows.length,
    valid,
    invalidOrRisky: rows.length - valid,
    qualityPercent: rows.length ? Math.round((valid / rows.length) * 100) : 0,
    rows: rows.slice(0, 100),
    note: "Helyi szintaxis/kockázat ellenőrzés; DNS/MX és kézbesíthetőség külön kapuzott ellenőrzés.",
  };
}

export function tradingAnalysis(a: DynamicRecord = {}) {
  const prices = (Array.isArray(a.prices) ? a.prices : [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(-500);
  const capital = clamp(num(a.capital, 10000), 0, 1e9);
  const riskPct = clamp(num(a.riskPct, 1), 0.1, 5);
  if (prices.length < 5) return { ok: false, error: "legalább 5 árpont kell paper elemzéshez" };
  const sma = (n: number) => {
    const s = prices.slice(-n);
    return s.reduce((x, y) => x + y, 0) / s.length;
  };
  const last = prices[prices.length - 1]!;
  const momentum = (last / prices[0]! - 1) * 100;
  const returns = prices.slice(1).map((p, i) => Math.log(p / prices[i]!));
  const mean = returns.reduce((x, y) => x + y, 0) / returns.length;
  const volatility =
    Math.sqrt(returns.reduce((x, y) => x + (y - mean) ** 2, 0) / returns.length) * 100;
  const gains = returns.filter((r) => r > 0).reduce((x, y) => x + y, 0);
  const losses = Math.abs(returns.filter((r) => r < 0).reduce((x, y) => x + y, 0));
  const rsi = losses === 0 ? 100 : 100 - 100 / (1 + gains / losses);
  const headlines = String(a.headlines || "").toLowerCase();
  const pos = ["growth", "profit", "beat", "upgrade", "record", "növekedés"].filter((w) =>
    headlines.includes(w),
  ).length;
  const neg = ["loss", "downgrade", "lawsuit", "miss", "warning", "veszteség"].filter((w) =>
    headlines.includes(w),
  ).length;
  const quantVote =
    sma(5) > sma(20) && momentum > 0 ? "buy" : sma(5) < sma(20) && momentum < 0 ? "sell" : "hold";
  const newsVote = pos > neg ? "buy" : neg > pos ? "sell" : "hold";
  const riskVote = volatility > 5 || rsi > 80 || rsi < 20 ? "hold" : "allow";
  const votes = [quantVote, newsVote].filter((v) => v !== "hold");
  const decision =
    riskVote === "hold"
      ? "hold"
      : votes.length && votes.every((v) => v === votes[0])
        ? votes[0]
        : "hold";
  const stopDistancePct = clamp(volatility * 2, 1, 10);
  const riskAmount = (capital * riskPct) / 100;
  const quantity =
    decision === "hold"
      ? 0
      : Math.floor((riskAmount / ((last * stopDistancePct) / 100)) * 10000) / 10000;
  return {
    ok: true,
    mode: "paper-only",
    realTrading: "gated",
    symbol: String(a.symbol || "PAPER").slice(0, 20),
    lastPrice: last,
    sma5: round2(sma(5)),
    sma20: round2(sma(20)),
    momentumPercent: round2(momentum),
    volatilityPercent: round2(volatility),
    rsi: round2(rsi),
    agents: { quant: quantVote, news: newsVote, risk: riskVote },
    decision,
    paperOrder: {
      side: decision,
      quantity,
      stopLoss: round2(last * (1 - stopDistancePct / 100)),
      takeProfit: round2(last * (1 + (stopDistancePct * 2) / 100)),
      riskAmount: round2(riskAmount),
    },
    gate: "Valós kereskedés csak külön jóváhagyással és vaultban tárolt bróker hitelesítéssel.",
  };
}

export function applyPaperTrade(cfg: NovaConfig, a: DynamicRecord = {}) {
  const g = ((cfg as DynamicRecord).growth ||= {}) as DynamicRecord;
  const p = (g.paperPortfolio ||= { cash: 10000, positions: {}, trades: [] });
  const symbol = String(a.symbol || "PAPER").slice(0, 20);
  const side = String(a.side || "hold"),
    qty = clamp(num(a.quantity), 0, 1e6);
  const price = clamp(num(a.price), 0, 1e9);
  if (!["buy", "sell"].includes(side) || !qty || !price)
    return { ok: false, error: "paper trade: side buy/sell, quantity és price kell" };
  const cost = qty * price;
  if (side === "buy" && cost > p.cash)
    return { ok: false, error: "nincs elég paper cash", portfolio: p };
  const held = num(p.positions[symbol]);
  if (side === "sell" && qty > held)
    return { ok: false, error: "nincs elég paper pozíció", portfolio: p };
  p.cash = round2(p.cash + (side === "sell" ? cost : -cost));
  p.positions[symbol] = round2(held + (side === "buy" ? qty : -qty));
  const trade = { at: new Date().toISOString(), symbol, side, quantity: qty, price };
  p.trades = [...(p.trades || []), trade].slice(-200);
  return { ok: true, mode: "paper-only", trade, portfolio: p };
}

export function leadScore(a: DynamicRecord = {}) {
  let score = 0;
  const reasons: string[] = [];
  const add = (cond: boolean, points: number, label: string) => {
    if (cond) {
      score += points;
      reasons.push(`+${points} ${label}`);
    }
  };
  add(!!a.icpFit, 30, "ICP fit");
  add(!!a.budget, 20, "büdzsé");
  add(!!a.decisionMaker, 20, "döntéshozó");
  add(!!a.timeline, 15, "időzítés");
  add(!!a.engaged, 15, "elköteleződés");
  return {
    score,
    grade: score >= 75 ? "hot" : score >= 45 ? "warm" : "cold",
    reasons,
    nextStep: score >= 75 ? "booking" : score >= 45 ? "qualification call" : "nurture follow-up",
  };
}

export function salesWorkflow(a: DynamicRecord = {}) {
  const docs = { voice: !!a.voiceDoc, offer: !!a.offerDoc, rules: !!a.rulesDoc };
  const costLimit = clamp(num(a.costLimitUsd, 10), 0, 10000);
  const stages = GROWTH_DEPARTMENTS.filter((d) => d.system === "sales").map((d, i) => ({
    order: i + 1,
    department: d.id,
    head: d.headId,
    modules: d.modules,
    agents: GROWTH_AGENTS.filter((x) => x.department === d.id && x.level === "agent").map(
      (x) => x.id,
    ),
    approvalRequired: ["distribution", "lead-capture", "booking"].includes(d.id),
  }));
  return {
    ok: true,
    objective: String(a.objective || "sales+marketing loop").slice(0, 200),
    agents: GROWTH_AGENTS.filter((x) => x.system === "sales" && x.level === "agent").length,
    departments: 9,
    modules: SALES_MODULES.length,
    stages,
    knowledgeDocs: docs,
    missingDocs: Object.entries(docs)
      .filter(([, v]) => !v)
      .map(([k]) => k),
    humanApproval: ["külső publikálás", "lead kapcsolatfelvétel", "időpont véglegesítés"],
    costLimitUsd: costLimit,
    loop: "research→content→creative→distribution→lead capture→qualification→booking→follow-up→analytics→research",
    lead: a.lead ? leadScore(a.lead) : undefined,
  };
}

export function pixelOffice(status: DynamicRecord = {}) {
  const floors = GROWTH_DEPARTMENTS.map((d) => ({
    floor: d.floor,
    department: d.id,
    name: d.name,
    system: d.system,
    head: GROWTH_AGENTS.find((x) => x.id === d.headId),
    agents: GROWTH_AGENTS.filter((x) => x.department === d.id && x.level === "agent").map(
      (x, i) => ({
        ...x,
        x: i % 8,
        y: Math.floor(i / 8),
        status: String(status[x.id] || "idle"),
        color:
          status[x.id] === "working"
            ? "green"
            : status[x.id] === "blocked"
              ? "red"
              : status[x.id] === "escalated"
                ? "amber"
                : "blue",
      }),
    ),
  }));
  return {
    ceo: GROWTH_AGENTS[0],
    chiefs: GROWTH_AGENTS.filter((x) => x.level === "chief"),
    floors,
    escalations: GROWTH_AGENTS.filter(
      (x) => status[x.id] === "escalated" || status[x.id] === "blocked",
    ).map((x) => ({ agent: x.id, escalateTo: x.escalation })),
  };
}

export function growthStatus(cfg: NovaConfig) {
  const g = ((cfg as DynamicRecord).growth || {}) as DynamicRecord;
  return {
    ok: true,
    version: "0.9.41",
    hierarchy: {
      ceo: 1,
      chiefs: 4,
      heads: GROWTH_AGENTS.filter((x) => x.level === "head").length,
      agents: GROWTH_AGENTS.filter((x) => x.level === "agent").length,
      total: GROWTH_AGENTS.length,
    },
    sales: { agents: 56, departments: 9, modules: SALES_MODULES.length },
    trading: { mode: "paper-only", realTrading: "gated", portfolio: g.paperPortfolio || null },
    email: { mode: "plan-only", sending: "gated" },
    office: { floors: GROWTH_DEPARTMENTS.length },
    gated: ["cold email küldés", "valós kereskedés", "külső publikálás", "lead kapcsolatfelvétel"],
  };
}

export function growthTools(
  cfg: NovaConfig,
  audit?: (e: string, d?: string) => unknown,
  saveCfg?: () => void,
) {
  const wrap = (name: string, fn: (a: DynamicRecord) => unknown) => async (a: DynamicRecord) => {
    const r = fn(a || {});
    audit?.("growth." + name, "MCP eszköz");
    saveCfg?.();
    return JSON.stringify(r, null, 2);
  };
  const schema = (props: DynamicRecord = {}) => ({ type: "object", properties: props });
  return [
    {
      name: "growth_status",
      description: "Growth hierarchia és kapuzott állapot",
      inputSchema: schema(),
      call: wrap("status", () => growthStatus(cfg)),
    },
    {
      name: "cold_email_plan",
      description:
        "Cold-email infrastruktúra terv: mailbox/domain/warmup/DNS/compliance, küldés nélkül",
      inputSchema: schema({ targetPerDay: { type: "number" } }),
      call: wrap("cold_email_plan", coldEmailPlan),
    },
    {
      name: "email_list_verify",
      description: "Email lista helyi minőségellenőrzése küldés nélkül",
      inputSchema: schema({ emails: { type: "array", items: { type: "string" } } }),
      call: wrap("email_list_verify", verifyEmailList),
    },
    {
      name: "trading_analysis",
      description: "TradingAgents quant/news/risk paper elemzés, valós trade nélkül",
      inputSchema: schema({ prices: { type: "array", items: { type: "number" } } }),
      call: wrap("trading_analysis", tradingAnalysis),
    },
    {
      name: "paper_trade",
      description: "Paper portfólió vétel/eladás szimuláció",
      inputSchema: schema({
        symbol: { type: "string" },
        side: { type: "string" },
        quantity: { type: "number" },
        price: { type: "number" },
      }),
      call: wrap("paper_trade", (a) => applyPaperTrade(cfg, a)),
    },
    {
      name: "sales_workflow",
      description: "56 ügynökös sales+marketing workflow 9 osztály/27 modul",
      inputSchema: schema({ objective: { type: "string" } }),
      call: wrap("sales_workflow", salesWorkflow),
    },
    {
      name: "lead_score",
      description: "Lead minősítés pontszám és következő lépés",
      inputSchema: schema({ icpFit: { type: "boolean" } }),
      call: wrap("lead_score", leadScore),
    },
    {
      name: "pixel_office",
      description: "Pixel iroda hierarchia, emeletek, státusz és eszkaláció",
      inputSchema: schema({ status: { type: "object" } }),
      call: wrap("pixel_office", (a) => pixelOffice(a.status || {})),
    },
  ];
}

export function growthDeterministic(text: string, cfg: NovaConfig) {
  const t = text.toLowerCase();
  if (/pixel iroda|ügynök hierarchia|sales csapat|marketing csapat/.test(t)) {
    const s = growthStatus(cfg);
    return (
      `Growth hierarchia: CEO + ${s.hierarchy.chiefs} rendszerfőnök + ` +
      `${s.hierarchy.heads} osztályvezető + ${s.hierarchy.agents} alügynök ` +
      `(összesen ${s.hierarchy.total}). Sales+marketing: 56 alügynök, ` +
      `9 osztály, 27 modul. Pixel iroda: ${s.office.floors} emelet. ` +
      `Kapuzott: ${s.gated.join(", ")}.`
    );
  }
  if (/cold.?email|email infrastruktúra/.test(t)) {
    const n = Number(t.match(/\d[\d\s]*/)?.[0].replace(/\s/g, "")) || 10000;
    const p = coldEmailPlan({ targetPerDay: n });
    return (
      `Cold-email terv ${p.targetPerDay}/nap: ${p.mailboxes} mailbox, ` +
      `${p.domains} domain, ${p.perMailboxPerDay}/mailbox/nap. ` +
      `Warmup ${p.warmupSchedule.length} hét. Küldés kapuzott: jogalap, ` +
      `SPF/DKIM/DMARC/PTR, listaellenőrzés, opt-out és jóváhagyás kell.`
    );
  }
  if (/trading|paper trade|kereskedési elemzés/.test(t))
    return (
      "Trading desk paper módban él: quant/news/risk ügynökök, " +
      "pozícióméret, stop-loss és paper portfólió. Valós kereskedés kapuzott."
    );
  return null;
}
