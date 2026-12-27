// NovaSwarm 0.9.28 előkészítés — 500 javaslat, 4. csomag (301–400).
// AI ügynökök/skillek/MCP, fejlesztői élmény, tesztelés, Pi 2 GB
// teljesítmény, megfigyelhetőség/kiadás. Minden funkció determinisztikus
// és mellékhatás-mentes: döntést/tervet/jelentést ad, éles műveletet nem
// hajt végre (az jóváhagyáshoz és bekötéshez kötött, lásd PROPOSALS_D).

export type ProposalStatus = "implemented" | "prepared-gated" | "needs-data";
export interface ProposalEntry {
  id: number; title: string; category: string; status: ProposalStatus;
}

const CAT_A = "AI ügynökök/skillek/MCP";
const CAT_B = "Fejlesztői élmény";
const CAT_C = "Tesztelés";
const CAT_D = "Pi teljesítmény";
const CAT_E = "Megfigyelhetőség/kiadás";
const I: ProposalStatus = "implemented";
const G: ProposalStatus = "prepared-gated";
const N: ProposalStatus = "needs-data";

export const PROPOSALS_D: ProposalEntry[] = [
  { id: 301, title: "Ügynök-feladat szerződés séma", category: CAT_A, status: I },
  { id: 302, title: "Terv–végrehajtás–ellenőrzés állapotgép", category: CAT_A, status: I },
  { id: 303, title: "Eszközhívási költségkeret feladatonként", category: CAT_A, status: I },
  { id: 304, title: "Skill-jelölt karantén", category: CAT_A, status: I },
  { id: 305, title: "Skill verziózás és visszavonás", category: CAT_A, status: G },
  { id: 306, title: "Skill duplikátum-észlelés", category: CAT_A, status: I },
  { id: 307, title: "MCP szerver allowlist képességenként", category: CAT_A, status: I },
  { id: 308, title: "MCP válasz normalizálás", category: CAT_A, status: I },
  { id: 309, title: "MCP egészségpróba és circuit breaker", category: CAT_A, status: I },
  { id: 310, title: "Provider-képesség mátrix", category: CAT_A, status: I },
  { id: 311, title: "Failover ok-kódok", category: CAT_A, status: I },
  { id: 312, title: "Automatizálás száraz futtatása", category: CAT_A, status: G },
  { id: 313, title: "Automatizálás idempotencia-kulcs", category: CAT_A, status: I },
  { id: 314, title: "Emberi jóváhagyási pontok sablonjai", category: CAT_A, status: I },
  { id: 315, title: "Ügynök-memória forrásjelölése", category: CAT_A, status: G },
  { id: 316, title: "Ellentmondás-észlelés memóriában", category: CAT_A, status: G },
  { id: 317, title: "Dreaming javaslat-elfogadási napló", category: CAT_A, status: I },
  { id: 318, title: "Dreaming költség- és haszonjelentés", category: CAT_A, status: I },
  { id: 319, title: "Többügynökös vita csak magas kockázatra", category: CAT_A, status: I },
  { id: 320, title: "Feladat-újrapróbálási politika", category: CAT_A, status: I },
  { id: 321, title: "Egyparancsos helyi fejlesztői indítás", category: CAT_B, status: G },
  { id: 322, title: "Környezeti változók sémaellenőrzése", category: CAT_B, status: I },
  { id: 323, title: "API szerződés OpenAPI-ból", category: CAT_B, status: G },
  { id: 324, title: "Megosztott típuscsomag", category: CAT_B, status: G },
  { id: 325, title: "Egységes hibaválasz formátum", category: CAT_B, status: I },
  { id: 326, title: "Strukturált naplózás korrelációs azonosítóval", category: CAT_B, status: I },
  { id: 327, title: "ESLint és Prettier egységes szabálykészlet", category: CAT_B, status: G },
  { id: 328, title: "TypeScript strict fokozatos szigorítás", category: CAT_B, status: G },
  { id: 329, title: "Függőség-frissítési ütemterv", category: CAT_B, status: G },
  { id: 330, title: "Halott kód és használatlan export jelentés", category: CAT_B, status: N },
  { id: 331, title: "Modulhatárok dokumentálása", category: CAT_B, status: G },
  { id: 332, title: "Architektúra döntési napló (ADR)", category: CAT_B, status: I },
  { id: 333, title: "Fejlesztői seed adatok", category: CAT_B, status: G },
  { id: 334, title: "Mock provider fejlesztéshez", category: CAT_B, status: I },
  { id: 335, title: "Helyi MCP tesztkiszolgáló", category: CAT_B, status: G },
  { id: 336, title: "Változásnapló automatikus vázlat", category: CAT_B, status: I },
  { id: 337, title: "Kódellenőrzési ellenőrzőlista", category: CAT_B, status: I },
  { id: 338, title: "Feature flag rendszer", category: CAT_B, status: I },
  { id: 339, title: "Adatbázis-migrációs szabályok", category: CAT_B, status: G },
  { id: 340, title: "Hozzájárulási útmutató magyarul és angolul", category: CAT_B, status: G },
  { id: 341, title: "Tesztlefedettség küszöb modulonként", category: CAT_C, status: I },
  { id: 342, title: "Szerződéstesztek MCP eszközökre", category: CAT_C, status: G },
  { id: 343, title: "Provider válasz rögzített mintákkal", category: CAT_C, status: G },
  { id: 344, title: "Failover forgatókönyv-tesztek", category: CAT_C, status: G },
  { id: 345, title: "Sandbox szökési tesztek", category: CAT_C, status: N },
  { id: 346, title: "Jogosultság-mátrix tesztek", category: CAT_C, status: G },
  { id: 347, title: "Visszaállítási teszt minden kiadás előtt", category: CAT_C, status: N },
  { id: 348, title: "Frissítési út tesztelése előző verzióról", category: CAT_C, status: N },
  { id: 349, title: "Terhelési teszt Pi méretre szabva", category: CAT_C, status: N },
  { id: 350, title: "Hosszú futású stabilitási teszt", category: CAT_C, status: N },
  { id: 351, title: "Hibainjektálás", category: CAT_C, status: G },
  { id: 352, title: "Aranyfeladat készlet ügynököknek", category: CAT_C, status: G },
  { id: 353, title: "Prompt regressziós teszt", category: CAT_C, status: G },
  { id: 354, title: "Fordítási teljesség teszt", category: CAT_C, status: G },
  { id: 355, title: "Akadálymentességi ellenőrzés WebUI-ra", category: CAT_C, status: N },
  { id: 356, title: "Vizuális regressziós tesztek", category: CAT_C, status: N },
  { id: 357, title: "Flaky teszt karantén és javítási határidő", category: CAT_C, status: I },
  { id: 358, title: "Tesztadat anonimizálási szabály", category: CAT_C, status: I },
  { id: 359, title: "Kiadás előtti kézi ellenőrzőlista", category: CAT_C, status: I },
  { id: 360, title: "Hibajelentési sablon verzióval és naplóval", category: CAT_C, status: I },
  { id: 361, title: "Memóriakeret szolgáltatásonként", category: CAT_D, status: I },
  { id: 362, title: "Ollama igény szerinti indítás", category: CAT_D, status: G },
  { id: 363, title: "Kontextusablak adaptív méretezése", category: CAT_D, status: I },
  { id: 364, title: "Vektorindex méretkorlát és tömörítés", category: CAT_D, status: N },
  { id: 365, title: "Naplórotáció és méretkorlát", category: CAT_D, status: I },
  { id: 366, title: "SD-kártya írás csökkentése", category: CAT_D, status: G },
  { id: 367, title: "Gyorsítótár lejárati szabályokkal", category: CAT_D, status: I },
  { id: 368, title: "Statikus frontend tömörítése", category: CAT_D, status: G },
  { id: 369, title: "Kódfelosztás útvonalanként", category: CAT_D, status: G },
  { id: 370, title: "Háttérfeladatok ütemezése terhelés szerint", category: CAT_D, status: I },
  { id: 371, title: "CPU-hőmérséklet és throttling figyelés", category: CAT_D, status: I },
  { id: 372, title: "Watchdog újraindítási korláttal", category: CAT_D, status: I },
  { id: 373, title: "Graceful shutdown", category: CAT_D, status: G },
  { id: 374, title: "Áramkimaradás utáni önellenőrzés", category: CAT_D, status: I },
  { id: 375, title: "Lemezterület előrejelzés", category: CAT_D, status: I },
  { id: 376, title: "Kapcsolatpool és timeout finomhangolás", category: CAT_D, status: G },
  { id: 377, title: "Párhuzamossági korlát ügynökfutásokra", category: CAT_D, status: I },
  { id: 378, title: "Teljesítmény-alapvonal verziónként", category: CAT_D, status: N },
  { id: 379, title: "Könnyű üzemmód gyenge hardverre", category: CAT_D, status: I },
  { id: 380, title: "Hálózati újracsatlakozás visszalépéssel", category: CAT_D, status: I },
  { id: 381, title: "Állapotoldal valódi próbákkal", category: CAT_E, status: I },
  { id: 382, title: "Metrikák helyi tárolása", category: CAT_E, status: G },
  { id: 383, title: "Költségjelentés providerenként", category: CAT_E, status: I },
  { id: 384, title: "Riasztás csak cselekvést igénylő hibára", category: CAT_E, status: I },
  { id: 385, title: "Auditnapló keresőfelület", category: CAT_E, status: G },
  { id: 386, title: "Konfigurációváltozás naplózása", category: CAT_E, status: I },
  { id: 387, title: "Biztonsági mentés sikerjelentése", category: CAT_E, status: I },
  { id: 388, title: "Titkosított külső mentés beállítási varázsló", category: CAT_E, status: G },
  { id: 389, title: "OTA frissítés előellenőrzése", category: CAT_E, status: I },
  { id: 390, title: "OTA automatikus visszaállás hibánál", category: CAT_E, status: G },
  { id: 391, title: "Kiadási csomag aláírás-ellenőrzése", category: CAT_E, status: G },
  { id: 392, title: "Verzióinformáció minden felületen", category: CAT_E, status: G },
  { id: 393, title: "Diagnosztikai csomag egy kattintással", category: CAT_E, status: G },
  { id: 394, title: "Üzemeltetési kézikönyv", category: CAT_E, status: I },
  { id: 395, title: "Karbantartási mód", category: CAT_E, status: I },
  { id: 396, title: "Adatmegőrzési szabályok felületen", category: CAT_E, status: G },
  { id: 397, title: "Export és import szabványos formátumban", category: CAT_E, status: G },
  { id: 398, title: "Telepítő ellenőrző és javító módja", category: CAT_E, status: G },
  { id: 399, title: "Kiadási jelölt Pi-n való próbája", category: CAT_E, status: N },
  { id: 400, title: "Havi üzemeltetési összefoglaló", category: CAT_E, status: I },
];

// --- segédek -------------------------------------------------------------
export function fmtNum(n: number): string {
  const s = String(Math.round(Math.abs(n)));
  return (n < 0 ? "-" : "") + s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
}
const SECRET_RE =
  /(api[_-]?key|token|secret|password|jelszó|passwd|bearer)\s*[:=]\s*\S+|sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,}/gi;
export function redactSecrets(text: string): string {
  return String(text ?? "").replace(SECRET_RE, (m) => {
    const i = Math.max(m.indexOf(":"), m.indexOf("="));
    return i > 0 ? m.slice(0, i + 1) + " ***" : "***";
  });
}

// --- 301/302/314: feladat-szerződés, terv, állapotgép, jóváhagyás -------
export interface PlanStep {
  id: string; title: string; verify: string; needsApproval: boolean;
}
export interface TaskPlan {
  goal: string; inputs: string[]; expectedOutput: string;
  forbidden: string[]; steps: PlanStep[]; risk: "alacsony" | "közepes" | "magas";
}
const RISKY_RE =
  /(töröl|delete|router|újraindít|restart|fizet|küldj|send|push|telepít|install|frissít|update|jelszó|password)/i;
export function planTask(goal: string, inputs: string[] = []): TaskPlan {
  const g = String(goal ?? "").trim();
  const steps: PlanStep[] = [
    { id: "felmeres", title: "Jelenlegi állapot felmérése (csak olvasás)",
      verify: "Állapotjelentés a kiinduló értékekkel", needsApproval: false },
  ];
  if (/(kód|fejleszt|javít|bug|hiba|implement)/i.test(g))
    steps.push(
      { id: "valtoztatas", title: "Kódmódosítás a legkisebb érintett modulban",
        verify: "Diff áttekintve, titok nem került a kódba", needsApproval: false },
      { id: "teszt", title: "Tesztek és típusellenőrzés futtatása",
        verify: "tsc + node --test zöld, eredmény rögzítve", needsApproval: false });
  if (/(router|hálózat|wifi|wi-fi)/i.test(g))
    steps.push({ id: "router-terv", title: "Router-módosítási terv készítése (alkalmazás nélkül)",
      verify: "Terv visszaolvasással és rollback úttal", needsApproval: true });
  if (/(mentés|backup|visszaállít|restore)/i.test(g))
    steps.push({ id: "mentes-ellenorzes", title: "Mentés létezésének és visszaállíthatóságának ellenőrzése",
      verify: "Mentés ideje, mérete és próba-visszaállítás rögzítve", needsApproval: false });
  if (RISKY_RE.test(g))
    steps.push({ id: "jovahagyas", title: "Jóváhagyási kártya a visszafordíthatatlan lépés előtt",
      verify: "Határ, kockázat és visszavonási út a kártyán", needsApproval: true });
  steps.push(
    { id: "vegrehajtas", title: "Végrehajtás a jóváhagyott határokon belül",
      verify: "Minden lépés eredménye naplózva", needsApproval: RISKY_RE.test(g) },
    { id: "ellenorzes", title: "Eredmény ellenőrzése a felhasználó felületén",
      verify: "Valódi felületi próba, nem csak napló", needsApproval: false },
    { id: "jelentes", title: "Őszinte jelentés: kész / részben kész / elakadt",
      verify: "Számok, fájlok és teszt eredmények a jelentésben", needsApproval: false });
  return {
    goal: g, inputs,
    expectedOutput: "Ellenőrzött eredmény + rövid jelentés számokkal",
    forbidden: ["titok chatbe írása", "jóváhagyás nélküli visszafordíthatatlan lépés",
      "késznek mondani ellenőrzés nélkül"],
    steps,
    risk: RISKY_RE.test(g) ? "magas" : steps.length > 5 ? "közepes" : "alacsony",
  };
}
export type PlanState = "terv" | "jóváhagyásra-vár" | "végrehajtás" |
  "ellenőrzés" | "kész" | "elakadt";
export function planStateTransition(from: PlanState, event: string):
    { state: PlanState; ok: boolean; reason: string } {
  const table: Record<string, PlanState> = {
    "terv:terv-kesz": "jóváhagyásra-vár",
    "jóváhagyásra-vár:jovahagyva": "végrehajtás",
    "jóváhagyásra-vár:elutasitva": "elakadt",
    "végrehajtás:lepes-kesz": "ellenőrzés",
    "végrehajtás:hiba": "elakadt",
    "ellenőrzés:ellenorizve": "kész",
    "ellenőrzés:hiba": "végrehajtás",
    "elakadt:ujratervezes": "terv",
  };
  const next = table[`${from}:${event}`];
  return next
    ? { state: next, ok: true, reason: `${from} → ${next}` }
    : { state: from, ok: false,
        reason: `Érvénytelen átmenet: ${from} + ${event}; állapot változatlan.` };
}
export function approvalCardText(action: string, impact: string,
    rollback: string): string {
  return ["⚠️ Jóváhagyás kell", `Művelet: ${action}`, `Határ/hatás: ${impact}`,
    `Visszavonás: ${rollback}`, "Jóváhagyod? (igen / nem)"].join("\n");
}

// --- 303/318/383: költségkeret-őr és költségjelentés --------------------
export interface BudgetUsage { tokens: number; calls: number; seconds: number; costUsd?: number }
export interface BudgetLimits { tokens: number; calls: number; seconds: number; costUsd?: number }
export const DEFAULT_BUDGET: BudgetLimits =
  { tokens: 200000, calls: 50, seconds: 1800, costUsd: 1 };
export function budgetGuard(usage: BudgetUsage, limits: BudgetLimits = DEFAULT_BUDGET):
    { decision: "folytathat" | "figyelmeztetés" | "megállás";
      reasons: string[]; remaining: BudgetUsage; maxUsedPct: number } {
  const dims: Array<[string, number, number]> = [
    ["token", usage.tokens, limits.tokens],
    ["hívás", usage.calls, limits.calls],
    ["idő (mp)", usage.seconds, limits.seconds],
  ];
  if (limits.costUsd !== undefined)
    dims.push(["költség (USD)", usage.costUsd ?? 0, limits.costUsd]);
  const reasons: string[] = [];
  let worst = 0;
  for (const [name, used, limit] of dims) {
    const p = limit > 0 ? (used / limit) * 100 : 100;
    worst = Math.max(worst, p);
    if (p >= 100) reasons.push(`${name}: keret kimerült (${fmtNum(used)}/${fmtNum(limit)})`);
    else if (p >= 80) reasons.push(`${name}: ${Math.round(p)}% felhasználva (${fmtNum(used)}/${fmtNum(limit)})`);
  }
  const decision = worst >= 100 ? "megállás"
    : worst >= 80 ? "figyelmeztetés" : "folytathat";
  if (decision === "megállás")
    reasons.push("Őszinte megállás és részjelentés következik, nem csendes folytatás.");
  return { decision, reasons, maxUsedPct: Math.round(worst * 10) / 10,
    remaining: {
      tokens: Math.max(0, limits.tokens - usage.tokens),
      calls: Math.max(0, limits.calls - usage.calls),
      seconds: Math.max(0, limits.seconds - usage.seconds),
      costUsd: Math.max(0, (limits.costUsd ?? 0) - (usage.costUsd ?? 0)),
    } };
}
export interface CostEntry { provider: string; usd: number; calls?: number }
export function costReport(entries: CostEntry[], dailyLimitUsd = 1): string {
  const by = new Map<string, { usd: number; calls: number }>();
  for (const e of entries) {
    const cur = by.get(e.provider) ?? { usd: 0, calls: 0 };
    cur.usd += e.usd; cur.calls += e.calls ?? 0; by.set(e.provider, cur);
  }
  const total = [...by.values()].reduce((a, b) => a + b.usd, 0);
  const lines = ["Költségjelentés providerenként:"];
  for (const [p, v] of [...by.entries()].sort((a, b) => b[1].usd - a[1].usd))
    lines.push(`- ${p}: $${v.usd.toFixed(4)} (${v.calls} hívás, ${pct(v.usd, total)}%)`);
  lines.push(`Összesen: $${total.toFixed(4)} / napi keret $${dailyLimitUsd.toFixed(2)}` +
    ` (${pct(total, dailyLimitUsd)}%)` +
    (total > dailyLimitUsd ? " — KERET TÚLLÉPVE" : ""));
  return lines.join("\n");
}

// --- 310/311/319: modellválasztás, failover okok, második ügynök --------
export type ProviderId = "bedrock" | "gemini" | "ollama";
export function recommendModel(task: string, opts: { offline?: boolean;
    longContext?: boolean; budgetLeftUsd?: number } = {}):
    { provider: ProviderId; fallback: ProviderId[]; reason: string } {
  const t = String(task ?? "").toLowerCase();
  if (opts.offline)
    return { provider: "ollama", fallback: [],
      reason: "Offline mód: csak a helyi Ollama 1b Q4 érhető el; nehéz feladatot nem kap." };
  if ((opts.budgetLeftUsd ?? 1) <= 0)
    return { provider: "ollama", fallback: ["gemini", "bedrock"],
      reason: "Költségkeret kimerült: helyi modell, őszinte korláttal." };
  if (opts.longContext || /(hosszú dokumentum|összefoglal.*dokumentum|nagy fájl)/.test(t))
    return { provider: "gemini", fallback: ["bedrock", "ollama"],
      reason: "Hosszú kontextus: Gemini erőssége." };
  if (/(kód|fejleszt|refaktor|bug|teszt|architektúr|algoritmus)/.test(t))
    return { provider: "bedrock", fallback: ["gemini", "ollama"],
      reason: "Nehéz kódolás/elemzés: Bedrock; a kis helyi modell ezt nem kapja." };
  if (/(rövid válasz|egyszerű kérdés|fordít|köszön|osztályoz)/.test(t))
    return { provider: "ollama", fallback: ["gemini", "bedrock"],
      reason: "Egyszerű, rövid feladat: helyi modell elég, költség nélkül." };
  return { provider: "gemini", fallback: ["bedrock", "ollama"],
    reason: "Általános feladat: Gemini elsődleges, Bedrock tartalék." };
}
export const FAILOVER_REASONS: Record<string, string> = {
  limit: "rate limit / kvóta", timeout: "időtúllépés", empty: "üres válasz",
  auth: "hitelesítési hiba", network: "hálózati hiba", budget: "költségkeret",
  unknown: "ismeretlen hiba",
};
export function failoverLogLine(from: string, to: string, code: string): string {
  return `Failover: ${from} → ${to}; ok: ${code} (${FAILOVER_REASONS[code] ?? FAILOVER_REASONS.unknown})`;
}
export function shouldUseSecondAgent(risk: string, estCostUsd: number): boolean {
  return risk === "magas" || estCostUsd >= 0.5;
}

// --- 304/306/307/308/309: skill/MCP kockázat és allowlist ---------------
export interface SkillDescriptor {
  name: string; description?: string; network?: boolean; shell?: boolean;
  fsWrite?: boolean; secrets?: boolean; autoTrigger?: boolean;
  tested?: boolean; approved?: boolean;
}
export function skillRiskScore(s: SkillDescriptor):
    { score: number; level: "alacsony" | "közepes" | "magas" | "kritikus";
      factors: string[]; quarantine: boolean; reason: string } {
  let score = 0; const factors: string[] = [];
  const add = (pts: number, label: string) => { score += pts; factors.push(`${label} +${pts}`); };
  if (s.shell) add(35, "shell hozzáférés");
  if (s.secrets) add(30, "titkokhoz fér hozzá");
  if (s.fsWrite) add(20, "fájlrendszer-írás");
  if (s.network) add(15, "hálózati hozzáférés");
  if (s.autoTrigger) add(15, "automatikus indítás");
  if (!s.tested) add(10, "teszteletlen");
  score = clamp(score, 0, 100);
  const level = score >= 70 ? "kritikus" : score >= 45 ? "magas"
    : score >= 20 ? "közepes" : "alacsony";
  const quarantine = !(s.tested && s.approved) || score >= 45;
  return { score, level, factors, quarantine,
    reason: quarantine
      ? "Karantén: csak javaslatként futhat próbafeladaton; élesítéshez sikeres teszt és jóváhagyás kell."
      : "Élesíthető: tesztelt, jóváhagyott, kockázat elfogadható." };
}
function tokenSet(text: string): Set<string> {
  return new Set(String(text ?? "").toLowerCase()
    .replace(/[^a-záéíóöőúüű0-9 ]/gi, " ").split(/\s+/).filter((w) => w.length > 2));
}
export function skillSimilarity(a: SkillDescriptor, b: SkillDescriptor): number {
  const ta = tokenSet(`${a.name} ${a.description ?? ""}`);
  const tb = tokenSet(`${b.name} ${b.description ?? ""}`);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter++;
  return Math.round((inter / (ta.size + tb.size - inter)) * 1000) / 1000;
}
export function findDuplicateSkill(candidate: SkillDescriptor,
    existing: SkillDescriptor[], threshold = 0.5):
    { duplicate: boolean; match: string | null; similarity: number } {
  let best = 0; let match: string | null = null;
  for (const e of existing) {
    const sim = skillSimilarity(candidate, e);
    if (sim > best) { best = sim; match = e.name; }
  }
  return { duplicate: best >= threshold, match: best >= threshold ? match : null,
    similarity: best };
}
export interface McpParamRule {
  min?: number; max?: number; enum?: string[]; pattern?: string; required?: boolean;
}
export interface McpAllowRule { server: string; tool: string; params?: Record<string, McpParamRule> }
export function mcpAllowlistCheck(server: string, tool: string,
    params: Record<string, unknown>, rules: McpAllowRule[]):
    { allowed: boolean; reasons: string[] } {
  const rule = rules.find((r) => r.server === server && r.tool === tool);
  if (!rule)
    return { allowed: false,
      reasons: [`Nincs allowlist szabály: ${server}/${tool} — alapértelmezetten tiltott.`] };
  const reasons: string[] = [];
  for (const [key, pr] of Object.entries(rule.params ?? {})) {
    const v = params[key];
    if (v === undefined) {
      if (pr.required) reasons.push(`Hiányzó kötelező paraméter: ${key}`);
      continue;
    }
    if (typeof v === "number") {
      if (pr.min !== undefined && v < pr.min) reasons.push(`${key}=${v} kisebb a minimumnál (${pr.min})`);
      if (pr.max !== undefined && v > pr.max) reasons.push(`${key}=${v} nagyobb a maximumnál (${pr.max})`);
    }
    if (pr.enum && !pr.enum.includes(String(v)))
      reasons.push(`${key}=${String(v)} nincs az engedélyezett értékek között (${pr.enum.join(", ")})`);
    if (pr.pattern && !new RegExp(pr.pattern).test(String(v)))
      reasons.push(`${key} nem felel meg a mintának: ${pr.pattern}`);
  }
  for (const key of Object.keys(params))
    if (!(key in (rule.params ?? {})))
      reasons.push(`Nem engedélyezett paraméter: ${key}`);
  return { allowed: reasons.length === 0,
    reasons: reasons.length ? reasons : [`${server}/${tool} engedélyezett a megadott paraméterekkel.`] };
}
export function normalizeMcpResponse(raw: unknown):
    { ok: boolean; kind: "ok" | "empty" | "timeout" | "error"; text: string } {
  if (raw === null || raw === undefined || raw === "")
    return { ok: false, kind: "empty",
      text: "Üres MCP válasz — eredményt nem találunk ki helyette." };
  const s = typeof raw === "string" ? raw : JSON.stringify(raw);
  if (/timeout|timed out|időtúllépés/i.test(s))
    return { ok: false, kind: "timeout", text: "MCP időtúllépés." };
  if (/"error"|hiba|failed/i.test(s) && s.length < 500)
    return { ok: false, kind: "error", text: `MCP hiba: ${redactSecrets(s).slice(0, 200)}` };
  return { ok: true, kind: "ok", text: s };
}
export function circuitBreakerDecision(consecutiveFailures: number,
    msSinceLastFailure: number, threshold = 3, cooldownMs = 60000):
    { open: boolean; reason: string } {
  if (consecutiveFailures >= threshold && msSinceLastFailure < cooldownMs)
    return { open: true,
      reason: `Circuit breaker nyitva: ${consecutiveFailures} egymás utáni hiba, ` +
        `újrapróbálás ${Math.ceil((cooldownMs - msSinceLastFailure) / 1000)} mp múlva.` };
  return { open: false, reason: "Circuit breaker zárva, hívás engedélyezett." };
}

// --- 313/320/380: idempotencia és újrapróbálás --------------------------
export function idempotencyKey(parts: Array<string | number>): string {
  let h = 0x811c9dc5;
  const s = parts.join("|");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `idem-${h.toString(16).padStart(8, "0")}`;
}
export function retryPolicy(attempt: number, kind: "transient" | "permanent",
    baseMs = 1000, maxAttempts = 5):
    { retry: boolean; delayMs: number; reason: string } {
  if (kind === "permanent")
    return { retry: false, delayMs: 0,
      reason: "Végleges hiba: azonnali őszinte jelentés, nincs újrapróbálás." };
  if (attempt >= maxAttempts)
    return { retry: false, delayMs: 0,
      reason: `Újrapróbálási limit elérve (${maxAttempts}); megállás részjelentéssel.` };
  const delayMs = Math.min(baseMs * 2 ** attempt, 60000);
  return { retry: true, delayMs,
    reason: `Átmeneti hiba: exponenciális várakozás ${delayMs} ms (${attempt + 1}/${maxAttempts}).` };
}

// --- 322/325/332/334/337/338: fejlesztői élmény -------------------------
export interface EnvRule { name: string; required?: boolean; pattern?: string; hint: string }
export function envSchemaCheck(env: Record<string, string | undefined>,
    rules: EnvRule[]): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  for (const r of rules) {
    const v = env[r.name];
    if (r.required && !v) problems.push(`${r.name} hiányzik — ${r.hint}`);
    else if (v && r.pattern && !new RegExp(r.pattern).test(v))
      problems.push(`${r.name} formátuma hibás — ${r.hint}`);
  }
  return { ok: problems.length === 0, problems };
}
export function apiError(code: string, message: string, traceId: string):
    { error: { code: string; message: string; traceId: string } } {
  return { error: { code, message: redactSecrets(message), traceId } };
}
export function adrTemplate(title: string, date: string): string {
  return [`# ADR: ${title}`, `Dátum: ${date}`, "Állapot: javasolt", "",
    "## Kontextus", "(miért kell dönteni)", "", "## Döntés", "(mit választottunk)",
    "", "## Következmények", "(előnyök, hátrányok, rollback)"].join("\n");
}
export function mockProviderReply(prompt: string): string {
  return `[MOCK — nem valódi modell] Determinisztikus álválasz erre: ` +
    `"${String(prompt ?? "").slice(0, 80)}" (kulcs: ${idempotencyKey([prompt])})`;
}
export function codeReviewChecklist(): string[] {
  return ["Biztonság: titok nem került kódba/naplóba",
    "Teszt: új viselkedésre teszt, teljes csomag zöld",
    "Rollback: visszaállítási út leírva",
    "Dokumentáció: változásnapló és érintett leírás frissítve",
    "Verzió: verziószám emelve, ha kiadás készül"];
}
export function featureFlagDecision(flag: { enabled: boolean; createdDaysAgo: number },
    staleDays = 90): { enabled: boolean; warning: string | null } {
  return { enabled: flag.enabled,
    warning: flag.createdDaysAgo > staleDays
      ? `Elavult feature flag (${flag.createdDaysAgo} napos): törlés vagy véglegesítés javasolt.`
      : null };
}

// --- 336/341/357/358/360: változásnapló, lefedettség, tesztminőség -----
export interface ChangelogEntry { kind: "feat" | "fix" | "security" | "docs" | "other"; text: string }
export function formatChangelog(version: string, date: string,
    entries: ChangelogEntry[]): string {
  const heads: Record<ChangelogEntry["kind"], string> = {
    feat: "Új funkciók", fix: "Hibajavítások", security: "Biztonság",
    docs: "Dokumentáció", other: "Egyéb",
  };
  const lines = [`## ${version} — ${date}`, ""];
  for (const kind of Object.keys(heads) as Array<ChangelogEntry["kind"]>) {
    const items = entries.filter((e) => e.kind === kind);
    if (!items.length) continue;
    lines.push(`### ${heads[kind]}`);
    for (const e of items) lines.push(`- ${e.text}`);
    lines.push("");
  }
  lines.push("_(Vázlat: kézi szerkesztés nélkül nem jelenik meg.)_");
  return lines.join("\n");
}
export interface CoverageModule { name: string; covered: number; total: number; threshold: number }
export function coverageSummary(modules: CoverageModule[]):
    { overallPct: number; failing: string[]; lines: string[] } {
  const covered = modules.reduce((a, m) => a + m.covered, 0);
  const total = modules.reduce((a, m) => a + m.total, 0);
  const failing: string[] = []; const lines: string[] = [];
  for (const m of modules) {
    const p = pct(m.covered, m.total);
    const ok = p >= m.threshold;
    if (!ok) failing.push(m.name);
    lines.push(`${ok ? "✅" : "❌"} ${m.name}: ${p}% (küszöb ${m.threshold}%)`);
  }
  return { overallPct: pct(covered, total), failing, lines };
}
export function flakyTestDecision(name: string, fails: number, runs: number,
    quarantineDays = 7): { quarantine: boolean; reason: string } {
  const rate = runs > 0 ? fails / runs : 0;
  return rate >= 0.1 && runs >= 10
    ? { quarantine: true,
        reason: `${name}: ${fails}/${runs} bizonytalan futás — karantén ${quarantineDays} napos javítási határidővel, nem tűnik el csendben.` }
    : { quarantine: false, reason: `${name}: hibaarány elfogadható (${fails}/${runs}).` };
}
export function testDataScan(text: string): { clean: boolean; findings: string[] } {
  const findings: string[] = [];
  if (SECRET_RE.test(text)) findings.push("titoknak látszó érték");
  SECRET_RE.lastIndex = 0;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) findings.push("e-mail cím");
  if (/\+36[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{4}/.test(text)) findings.push("telefonszám");
  return { clean: findings.length === 0, findings };
}
export function bugReportTemplate(version: string, summary: string,
    logExcerpt: string): string {
  return [`## Hibajelentés (NovaSwarm ${version})`, `Összefoglaló: ${summary}`,
    "Lépések a reprodukáláshoz:", "1. ", "Várt viselkedés:", "Tényleges viselkedés:",
    "Naplórészlet (titkok kitakarva):", "```", redactSecrets(logExcerpt), "```"].join("\n");
}

// --- 317: javaslat-nyilvántartó összesítő -------------------------------
export function proposalsSummary(list: ProposalEntry[] = PROPOSALS_D):
    { total: number; byStatus: Record<ProposalStatus, number>;
      byCategory: Record<string, Record<ProposalStatus, number>>; text: string } {
  const byStatus: Record<ProposalStatus, number> =
    { implemented: 0, "prepared-gated": 0, "needs-data": 0 };
  const byCategory: Record<string, Record<ProposalStatus, number>> = {};
  for (const p of list) {
    byStatus[p.status]++;
    const cat = byCategory[p.category] ??
      { implemented: 0, "prepared-gated": 0, "needs-data": 0 };
    cat[p.status]++; byCategory[p.category] = cat;
  }
  const lines = [`Javaslatok ${list[0]?.id ?? "?"}–${list[list.length - 1]?.id ?? "?"}: ` +
    `${list.length} tétel — megvalósítva ${byStatus.implemented}, ` +
    `előkészítve/jóváhagyáshoz kötve ${byStatus["prepared-gated"]}, ` +
    `adatra vár ${byStatus["needs-data"]}.`];
  for (const [cat, c] of Object.entries(byCategory))
    lines.push(`- ${cat}: ${c.implemented} kész / ${c["prepared-gated"]} gated / ${c["needs-data"]} adatra vár`);
  return { total: list.length, byStatus, byCategory, text: lines.join("\n") };
}

// --- 361/363/365/367/370–372/375/377/379: Pi teljesítmény ---------------
export interface PerfMetrics {
  ramUsedMb: number; ramTotalMb?: number; cpuPct: number; cpuTempC?: number;
  diskFreeMb: number; diskGrowthMbPerDay?: number; activeAgents: number;
  servicesMb?: Record<string, number>;
}
export const PI_SERVICE_CAPS_MB: Record<string, number> = {
  backend: 700, frontend: 200, ollama: 600, rendszer: 300,
};
export function perfBudgetCheck(m: PerfMetrics):
    { ok: boolean; level: "rendben" | "figyelmeztetés" | "kritikus";
      issues: string[]; diskDaysLeft: number | null } {
  const total = m.ramTotalMb ?? 2048;
  const issues: string[] = [];
  const state: { level: "rendben" | "figyelmeztetés" | "kritikus" } =
    { level: "rendben" };
  const raise = (l: "figyelmeztetés" | "kritikus", msg: string) => {
    issues.push(msg);
    if (l === "kritikus" || state.level === "rendben") state.level = l;
  };
  const ramPct = pct(m.ramUsedMb, total);
  if (ramPct >= 90) raise("kritikus", `RAM ${ramPct}% (${fmtNum(m.ramUsedMb)}/${fmtNum(total)} MB) — OOM kockázat Pi 2 GB-on.`);
  else if (ramPct >= 75) raise("figyelmeztetés", `RAM ${ramPct}% (${fmtNum(m.ramUsedMb)}/${fmtNum(total)} MB).`);
  for (const [svc, mb] of Object.entries(m.servicesMb ?? {})) {
    const cap = PI_SERVICE_CAPS_MB[svc];
    if (cap !== undefined && mb > cap)
      raise("figyelmeztetés", `${svc} túllépi a keretét: ${fmtNum(mb)} MB > ${cap} MB.`);
  }
  if (m.cpuPct >= 90) raise("kritikus", `CPU ${m.cpuPct}% — háttérmunka szüneteltetése javasolt.`);
  else if (m.cpuPct >= 70) raise("figyelmeztetés", `CPU ${m.cpuPct}%.`);
  if (m.cpuTempC !== undefined && m.cpuTempC >= 80)
    raise("kritikus", `CPU hőmérséklet ${m.cpuTempC} °C — throttling várható, háttérmunka szünetel.`);
  else if (m.cpuTempC !== undefined && m.cpuTempC >= 70)
    raise("figyelmeztetés", `CPU hőmérséklet ${m.cpuTempC} °C.`);
  if (m.activeAgents > 2)
    raise("figyelmeztetés", `${m.activeAgents} párhuzamos ügynökfutás — Pi 2 GB-on legfeljebb 2 javasolt, a többi sorban álljon.`);
  const diskDaysLeft = m.diskGrowthMbPerDay && m.diskGrowthMbPerDay > 0
    ? Math.floor(m.diskFreeMb / m.diskGrowthMbPerDay) : null;
  if (diskDaysLeft !== null && diskDaysLeft < 14)
    raise("kritikus", `Lemez előrejelzés: ~${diskDaysLeft} nap múlva betelik (${fmtNum(m.diskFreeMb)} MB szabad).`);
  else if (diskDaysLeft !== null && diskDaysLeft < 45)
    raise("figyelmeztetés", `Lemez előrejelzés: ~${diskDaysLeft} nap múlva betelik.`);
  if (!issues.length) issues.push(`Minden kereten belül: RAM ${ramPct}%, CPU ${m.cpuPct}%.`);
  return { ok: state.level !== "kritikus", level: state.level, issues, diskDaysLeft };
}
export function contextWindowPlan(messageCount: number, estTokens: number,
    maxTokens = 32000): { action: "rendben" | "összefoglalás" | "vágás"; reason: string } {
  if (estTokens > maxTokens)
    return { action: "vágás",
      reason: `Becsült ${fmtNum(estTokens)} token > ${fmtNum(maxTokens)}: legrégebbi üzenetek vágása összefoglalóval.` };
  if (estTokens > maxTokens * 0.75 || messageCount > 200)
    return { action: "összefoglalás",
      reason: `Kontextus nő (${fmtNum(estTokens)} token, ${messageCount} üzenet): összefoglalás javasolt.` };
  return { action: "rendben", reason: `Kontextus kereten belül (${fmtNum(estTokens)} token).` };
}
export function logRotationPlan(logMb: number, capMb = 200, keepFiles = 5):
    { rotate: boolean; reason: string } {
  return logMb > capMb
    ? { rotate: true,
        reason: `Napló ${fmtNum(logMb)} MB > ${capMb} MB keret: rotáció, ${keepFiles} fájl megtartása (auditnapló sértetlensége külön védett).` }
    : { rotate: false, reason: `Napló ${fmtNum(logMb)} MB a ${capMb} MB kereten belül.` };
}
export function cacheDecision(ageSeconds: number, ttlSeconds: number,
    sensitive: boolean): { use: boolean; stale: boolean; reason: string } {
  if (sensitive)
    return { use: false, stale: false, reason: "Érzékeny adat nem gyorsítótárazható." };
  if (ageSeconds <= ttlSeconds)
    return { use: true, stale: false, reason: `Gyorsítótár friss (${ageSeconds} mp / TTL ${ttlSeconds} mp).` };
  return { use: false, stale: true,
    reason: `Gyorsítótár elavult (${ageSeconds} mp > TTL ${ttlSeconds} mp): friss lekérés, elavultság jelölve.` };
}
export function backgroundScheduleDecision(cpuPct: number, agentRunning: boolean):
    { run: boolean; reason: string } {
  if (agentRunning && cpuPct >= 50)
    return { run: false, reason: "Nehéz ügynökfeladat fut: dreaming/indexelés halasztva." };
  if (cpuPct >= 80)
    return { run: false, reason: `CPU ${cpuPct}%: háttérmunka halasztva.` };
  return { run: true, reason: "Terhelés alacsony: háttérmunka futhat." };
}
export function watchdogDecision(restartsLastHour: number, maxRestarts = 3):
    { restart: boolean; reason: string } {
  return restartsLastHour >= maxRestarts
    ? { restart: false,
        reason: `Watchdog limit: ${restartsLastHour} újraindítás az elmúlt órában — hibahurok, nem indítunk újra vég nélkül, jelentés kell.` }
    : { restart: true, reason: `Újraindítás engedélyezett (${restartsLastHour}/${maxRestarts} az elmúlt órában).` };
}
export function lightModePlan(enabled: boolean):
    { disabledFeatures: string[]; text: string } {
  const disabledFeatures = enabled
    ? ["dreaming", "vektorindexelés", "Ollama előtöltés", "vizuális effektek"] : [];
  return { disabledFeatures,
    text: enabled
      ? `Könnyű üzemmód be: kikapcsolva — ${disabledFeatures.join(", ")}. Őszintén: ezek nem futnak.`
      : "Könnyű üzemmód ki: minden funkció elérhető." };
}

// --- 326/381/384/386/387/389/394/395/400: megfigyelhetőség, kiadás ------
export interface LogGroup { signature: string; count: number; severity: string; sample: string }
export function summarizeLogs(lines: string[]):
    { total: number; groups: LogGroup[]; errors: number; text: string } {
  const groups = new Map<string, LogGroup>();
  let errors = 0;
  for (const raw of lines) {
    const line = String(raw ?? "").trim();
    if (!line) continue;
    const severity = /(error|hiba|fatal|kritikus)/i.test(line) ? "error"
      : /(warn|figyelmeztet)/i.test(line) ? "warn" : "info";
    if (severity === "error") errors++;
    const signature = redactSecrets(line)
      .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/g, "<idő>")
      .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "<uuid>")
      .replace(/\b\d+(\.\d+)?\b/g, "<szám>")
      .slice(0, 120);
    const g = groups.get(signature) ??
      { signature, count: 0, severity, sample: redactSecrets(line).slice(0, 160) };
    g.count++; groups.set(signature, g);
  }
  const sorted = [...groups.values()].sort((a, b) => b.count - a.count);
  const total = sorted.reduce((a, g) => a + g.count, 0);
  const out = [`Log összegzés: ${total} sor, ${sorted.length} csoport, ${errors} hiba.`];
  for (const g of sorted.slice(0, 10))
    out.push(`- [${g.severity}] ${g.count}× ${g.signature}`);
  return { total, groups: sorted, errors, text: out.join("\n") };
}
export interface HealthInputs {
  providerOk?: boolean; mcpOk?: boolean; vaultOk?: boolean; diskOk?: boolean;
  backupOk?: boolean; auditOk?: boolean; telegramOk?: boolean; webuiOk?: boolean;
}
export function healthScore(h: HealthInputs):
    { score: number; grade: string; failing: string[]; unknown: string[]; text: string } {
  const probes: Array<[string, boolean | undefined, number]> = [
    ["provider", h.providerOk, 20], ["MCP", h.mcpOk, 10], ["vault", h.vaultOk, 20],
    ["lemez", h.diskOk, 15], ["mentés", h.backupOk, 15], ["auditlánc", h.auditOk, 10],
    ["Telegram", h.telegramOk, 5], ["WebUI", h.webuiOk, 5],
  ];
  let earned = 0; let possible = 0;
  const failing: string[] = []; const unknown: string[] = [];
  for (const [name, ok, weight] of probes) {
    if (ok === undefined) { unknown.push(name); continue; }
    possible += weight;
    if (ok) earned += weight; else failing.push(name);
  }
  const score = possible > 0 ? Math.round((earned / possible) * 100) : 0;
  const grade = possible === 0 ? "nincs adat"
    : score >= 90 ? "kiváló" : score >= 70 ? "jó" : score >= 50 ? "közepes" : "kritikus";
  const text = possible === 0
    ? "Önellenőrzés: nincs próbaadat — pontszám nem számolható őszintén."
    : `Önellenőrzés: ${score}/100 (${grade}).` +
      (failing.length ? ` Hibás: ${failing.join(", ")}.` : " Minden mért próba rendben.") +
      (unknown.length ? ` Nem mért: ${unknown.join(", ")}.` : "");
  return { score, grade, failing, unknown, text };
}
export function alertDecision(severity: string, actionable: boolean,
    repeatsLastHour: number): { alert: boolean; reason: string } {
  if (!actionable)
    return { alert: false, reason: "Nem igényel cselekvést: csak napló, nincs riasztás-zaj." };
  if (repeatsLastHour >= 3 && severity !== "kritikus")
    return { alert: false, reason: "Ismétlődő jelzés elnyomva (óránként legfeljebb 3, kritikus kivétel)." };
  return { alert: true, reason: "Cselekvést igénylő hiba: Telegram riasztás." };
}
export function configChangeLog(before: Record<string, unknown>,
    after: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of [...keys].sort()) {
    if (JSON.stringify(before[k]) === JSON.stringify(after[k])) continue;
    const show = (v: unknown) =>
      /key|token|secret|password|jelszó/i.test(k) ? "***" : JSON.stringify(v);
    lines.push(`${k}: ${show(before[k])} → ${show(after[k])}`);
  }
  return lines;
}
export function backupReport(lastBackupIso: string | null, sizeMb: number,
    restoreTested: boolean, nowIso: string): string {
  if (!lastBackupIso) return "Biztonsági mentés: nincs rögzített mentés — ez kockázat.";
  const ageH = Math.round(
    (Date.parse(nowIso) - Date.parse(lastBackupIso)) / 3600000);
  return `Utolsó mentés: ${lastBackupIso} (${ageH} órája), ${fmtNum(sizeMb)} MB, ` +
    (restoreTested ? "visszaállítás próbálva ✅" : "visszaállítás NEM próbálva ⚠️");
}
export function otaPrecheck(input: { diskFreeMb: number; needMb: number;
    ramFreeMb: number; backupOk: boolean; fromVersion: string; toVersion: string }):
    { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (input.diskFreeMb < input.needMb * 2)
    problems.push(`Kevés lemez: ${fmtNum(input.diskFreeMb)} MB szabad, legalább ${fmtNum(input.needMb * 2)} MB kell (letöltés + kibontás).`);
  if (input.ramFreeMb < 256)
    problems.push(`Kevés szabad RAM: ${fmtNum(input.ramFreeMb)} MB (< 256 MB).`);
  if (!input.backupOk) problems.push("Nincs ellenőrzött mentés frissítés előtt.");
  if (input.fromVersion === input.toVersion)
    problems.push("A célverzió megegyezik a jelenlegivel.");
  return { ok: problems.length === 0, problems };
}
export interface ReleaseState {
  testsGreen?: boolean; ciGreen?: boolean; restoreTested?: boolean;
  upgradeTested?: boolean; piTested?: boolean; telegramChecked?: boolean;
  webuiChecked?: boolean; routerReadChecked?: boolean; haReadChecked?: boolean;
  changelogReady?: boolean; backupDone?: boolean;
}
export function releaseChecklist(version: string, s: ReleaseState = {}):
    { ready: boolean; items: Array<{ label: string; done: boolean }>; text: string } {
  const items = [
    { label: "Teljes tesztcsomag zöld helyben", done: !!s.testsGreen },
    { label: "GitHub CI zöld", done: !!s.ciGreen },
    { label: "Snapshot visszaállítás próbálva", done: !!s.restoreTested },
    { label: "Frissítési út előző verzióról próbálva", done: !!s.upgradeTested },
    { label: "Kiadási jelölt valódi 2 GB-os Pi-n próbálva", done: !!s.piTested },
    { label: "Telegram valódi felületen ellenőrizve", done: !!s.telegramChecked },
    { label: "WebUI valódi felületen ellenőrizve", done: !!s.webuiChecked },
    { label: "Router olvasás ellenőrizve (módosítás nélkül)", done: !!s.routerReadChecked },
    { label: "Home Assistant olvasás ellenőrizve", done: !!s.haReadChecked },
    { label: "Változásnapló kézzel átnézve", done: !!s.changelogReady },
    { label: "Mentés készült kiadás előtt", done: !!s.backupDone },
  ];
  const ready = items.every((i) => i.done);
  const doneCount = items.filter((i) => i.done).length;
  const text = [`Kiadási ellenőrzőlista — ${version} (${doneCount}/${items.length}):`,
    ...items.map((i) => `${i.done ? "✅" : "⬜"} ${i.label}`),
    ready ? "Kiadásra kész." : "Még nem kiadható: a jelöletlen pontok hiányoznak."].join("\n");
  return { ready, items, text };
}
export function runbookText(): string {
  return ["Üzemeltetési kézikönyv (vázlat):",
    "- Nem válaszol: állapotoldal → provider/MCP/vault próba → napló összegzés.",
    "- Újraindítás: graceful shutdown, állapot mentése, induláskori önellenőrzés.",
    "- Rollback: snapshot visszaállítás, verzió ellenőrzése minden felületen.",
    "- LOCKDOWN feloldás: csak tulajdonosi jóváhagyással, auditnaplóba rögzítve.",
    "- Lemez betelik: naplórotáció, régi mentések törlése jóváhagyással."].join("\n");
}
export function maintenanceMode(active: boolean): string {
  return active
    ? "Karbantartási mód: az ügynökfeladatok szünetelnek, frissítés folyik. Szólok, ha kész."
    : "Karbantartási mód vége: feladatok újra futhatnak.";
}
export function monthlyOpsSummary(input: { uptimePct: number; costUsd: number;
    errors: number; dreamingAccepted: number; dreamingRejected: number }): string {
  return ["Havi üzemeltetési összefoglaló:",
    `- Rendelkezésre állás: ${input.uptimePct}%`,
    `- Költség: $${input.costUsd.toFixed(2)}`,
    `- Hibák: ${input.errors}`,
    `- Dreaming javaslatok: ${input.dreamingAccepted} elfogadva, ${input.dreamingRejected} elvetve`].join("\n");
}

// --- magyar parancsok ----------------------------------------------------
export interface Round500dContext {
  budgetUsage?: BudgetUsage; budgetLimits?: BudgetLimits;
  perf?: PerfMetrics; health?: HealthInputs; costs?: CostEntry[];
  version?: string; release?: ReleaseState;
}
function parsePair(text: string, label: RegExp): [number, number] | null {
  const m = text.match(label);
  if (!m || m[1] === undefined || m[2] === undefined) return null;
  return [Number(m[1]), Number(m[2])];
}
export function handleRound500d(text: string,
    ctx: Round500dContext = {}): string | null {
  const raw = String(text ?? "").trim();
  const t = raw.toLowerCase();
  if (!t) return null;

  if (/javaslat.*(301|státusz|status)|301.?400/.test(t))
    return proposalsSummary().text;

  if (/költségkeret|budget/.test(t)) {
    const tok = parsePair(t, /token\D{0,12}(\d+)\s*\/\s*(\d+)/);
    const call = parsePair(t, /hívás\D{0,12}(\d+)\s*\/\s*(\d+)/);
    const usage = ctx.budgetUsage ?? {
      tokens: tok?.[0] ?? 0, calls: call?.[0] ?? 0, seconds: 0 };
    const limits = ctx.budgetLimits ?? { ...DEFAULT_BUDGET,
      tokens: tok?.[1] ?? DEFAULT_BUDGET.tokens,
      calls: call?.[1] ?? DEFAULT_BUDGET.calls };
    const r = budgetGuard(usage, limits);
    return [`Költségkeret-őr: ${r.decision} (legnagyobb kihasználtság ${r.maxUsedPct}%).`,
      ...r.reasons.map((x) => `- ${x}`),
      `Maradék: ${fmtNum(r.remaining.tokens)} token, ${r.remaining.calls} hívás, ` +
        `${fmtNum(r.remaining.seconds)} mp.`].join("\n");
  }
  if (/költségjelentés/.test(t))
    return ctx.costs?.length ? costReport(ctx.costs)
      : "Költségjelentéshez providerenkénti költési adat kell; most nincs rögzített adat.";
  if (/teljesítmény ellenőrzés|teljesitmeny ellenorzes|pi teljesítmény/.test(t)) {
    const num = (re: RegExp) => { const m = t.match(re); return m?.[1] ? Number(m[1]) : undefined; };
    const perf = ctx.perf ?? {
      ramUsedMb: num(/ram\D{0,8}(\d+)/) ?? 0,
      cpuPct: num(/cpu\D{0,8}(\d+)/) ?? 0,
      cpuTempC: num(/(?:hő|temp)\D{0,8}(\d+)/),
      diskFreeMb: num(/lemez\D{0,8}(\d+)/) ?? 0,
      activeAgents: num(/ügynök\D{0,8}(\d+)/) ?? 0,
    };
    if (!ctx.perf && perf.ramUsedMb === 0 && perf.cpuPct === 0)
      return "Teljesítmény ellenőrzéshez mért adat kell, pl.: „teljesítmény ellenőrzés ram 1500 cpu 80 hő 72 lemez 8000 ügynök 3”.";
    const r = perfBudgetCheck(perf);
    return [`Teljesítmény (Pi 2 GB): ${r.level}.`,
      ...r.issues.map((x) => `- ${x}`)].join("\n");
  }
  if (/kiadási (checklist|ellenőrzőlista)|release checklist/.test(t)) {
    const version = ctx.version ?? raw.match(/\d+\.\d+\.\d+/)?.[0] ?? "következő verzió";
    return releaseChecklist(version, ctx.release ?? {}).text;
  }
  if (/log összegzés|napló összegzés/.test(t)) {
    const rest = raw.replace(/^.*?(log|napló) összegzés[:\s]*/i, "");
    const lines = rest.split(/\n|;/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length)
      return "Log összegzéshez illeszd be a naplósorokat a parancs után (soronként vagy ;-vel elválasztva).";
    return summarizeLogs(lines).text;
  }
  if (/önellenőrzés|health pontszám|állapot pontszám/.test(t))
    return ctx.health ? healthScore(ctx.health).text
      : "Önellenőrzéshez próbaadat kell (provider/MCP/vault/lemez/mentés/audit); most nincs rögzített próba, pontszámot nem találok ki.";
  if (/feladatbontás|készíts tervet|terv készítés/.test(t)) {
    const goal = raw.replace(/^.*?(feladatbontás|készíts tervet|terv készítés)[:\s]*/i, "").trim();
    if (!goal) return "Feladatbontáshoz add meg a célt, pl.: „feladatbontás: router optimalizálás”.";
    const p = planTask(goal);
    return [`Terv — cél: ${p.goal} (kockázat: ${p.risk})`,
      `Elvárt kimenet: ${p.expectedOutput}`,
      `Tiltott: ${p.forbidden.join("; ")}`,
      ...p.steps.map((s, i) =>
        `${i + 1}. ${s.title}${s.needsApproval ? " [jóváhagyás kell]" : ""} — ellenőrzés: ${s.verify}`)].join("\n");
  }
  if (/modellválasztás|melyik modell/.test(t)) {
    const task = raw.replace(/^.*?(modellválasztás|melyik modell)[:\s]*/i, "").trim();
    const r = recommendModel(task || raw);
    return `Modellválasztás: ${r.provider} (tartalék: ${r.fallback.join(", ") || "nincs"}). ${r.reason}`;
  }
  if (/skill kockázat/.test(t)) {
    const s: SkillDescriptor = { name: "parancsból",
      shell: /shell|terminál/.test(t), network: /hálózat|internet/.test(t),
      fsWrite: /fájl.*ír|írás/.test(t), secrets: /titok|jelszó|kulcs/.test(t),
      autoTrigger: /automatikus|auto/.test(t), tested: /tesztelt/.test(t),
      approved: /jóváhagyott/.test(t) };
    const r = skillRiskScore(s);
    return `Skill kockázat: ${r.score}/100 (${r.level}). ${r.factors.join(", ") || "nincs kockázati tényező"}. ${r.reason}`;
  }
  if (/változásnapló/.test(t)) {
    const rest = raw.replace(/^.*?változásnapló[:\s]*/i, "");
    const version = raw.match(/\d+\.\d+\.\d+/)?.[0] ?? ctx.version ?? "0.0.0";
    const items = rest.split(/;/).map((s) => s.trim()).filter(Boolean)
      .filter((s) => !/^\d+\.\d+\.\d+$/.test(s));
    if (!items.length)
      return "Változásnaplóhoz add meg a tételeket ;-vel elválasztva, pl.: „változásnapló 0.9.28: új terv generátor; hibajavítás a naplózásban”.";
    const entries: ChangelogEntry[] = items.map((text) => ({
      kind: /biztonság|security/i.test(text) ? "security"
        : /hiba|javít|fix/i.test(text) ? "fix"
        : /dokument|leírás/i.test(text) ? "docs" : "feat", text }));
    return formatChangelog(version, "dátum nélkül", entries);
  }
  if (/üzemeltetési kézikönyv|runbook/.test(t)) return runbookText();
  if (/kódellenőrzési lista|review checklist/.test(t))
    return ["Kódellenőrzési ellenőrzőlista:",
      ...codeReviewChecklist().map((x) => `- ${x}`)].join("\n");
  return null;
}
