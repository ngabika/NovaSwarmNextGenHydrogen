// NovaSwarm 0.9.30 előkészítés — D csomag, 461–480 élő bekötése.
// A round501d determinisztikus magjára épül, de valós bemenetekkel dolgozik:
// projektmappa (modulok, végpontok, locale-ok, config-jelenlét értékek
// nélkül), beállítások, státuszlisták, valódi changelog-szöveg.
// Éles műveletet nem hajt végre: nem küld, nem publikál, nem módosít.
// A visszajelzés alapból ki (küldés nincs bekötve: prepared-gated), a
// valódi felhasználós teszt needs-data marad, amíg valóban le nem fut.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  PROPOSALS_501D, apiDocs, bilingualReleaseNotes, comparisonTable,
  contributorPath, demoModeDecision, devGuide, evaluateUsability,
  faqSearch, feedbackTransition, hardeningChecklist, initialFeedbackState,
  issueTemplate, normalize501d, prTemplate, quickStartGuide, supportPolicy,
  taskGuide, threatModel, translatorCredits, usabilityTestPlan,
  validateChangelogEntry,
} from "./round501d.js";
import type {
  ApiRoute, ComparisonRow, FeedbackEvent, FeedbackState, TranslatorCredit,
  UsabilityResult,
} from "./round501d.js";
import { PROPOSALS_A } from "./round500a.js";
import { PROPOSALS_B } from "./round500b.js";
import { PROPOSALS_C } from "./round500c.js";
import { PROPOSALS_D } from "./round500d.js";
import { PROPOSALS_E } from "./round500e.js";
import { PROPOSALS_501A } from "./round501a.js";
import { PROPOSALS_501B } from "./round501b.js";
import { PROPOSALS_501C } from "./round501c.js";
import { PROPOSALS_501E } from "./round501e.js";

export type ProposalStatus502d = "implemented" | "prepared-gated" | "needs-data";
export interface ProposalEntry502d {
  id: number; title: string; category: string; status: ProposalStatus502d;
  note: string;
}
const CAT_DOC = "Dokumentáció";
const CAT_COM = "Közösség/kiadás";
const CAT_UX = "Kipróbálás/visszajelzés";
const I: ProposalStatus502d = "implemented";
const live = "Élő bemenetből dolgozik (állapot/modullista/végpontlista/szöveg), tesztelve.";

export const PROPOSALS_502D: ProposalEntry502d[] = [
  { id: 461, title: "Pi gyorsindítás ellenőrzőlista állapottal", category: CAT_DOC, status: I, note: live },
  { id: 462, title: "Architektúra leírás generátor modulokból", category: CAT_DOC, status: I, note: live },
  { id: 463, title: "Fenyegetésmodell élő kockázati pontozással", category: CAT_DOC, status: I, note: live },
  { id: 464, title: "Magyar útmutató kereső szinonimákkal", category: CAT_DOC, status: I, note: live },
  { id: 465, title: "Keményítési értékelő valós beállításokból", category: CAT_DOC, status: I, note: live },
  { id: 466, title: "API doksi generátor végpontlistából", category: CAT_DOC, status: I, note: live },
  { id: 467, title: "Skill/MCP útmutató ellenőrző", category: CAT_DOC, status: I, note: live },
  { id: 468, title: "Changelog ellenőrző valós szövegre", category: CAT_COM, status: I, note: live },
  { id: 469, title: "Támogatás/sebezhetőség szabály élő verzióval", category: CAT_COM, status: I, note: live },
  { id: 470, title: "Issue sablon generátor kitöltött környezettel", category: CAT_COM, status: I, note: live },
  { id: 471, title: "PR sablon generátor ellenőrzött pontokkal", category: CAT_COM, status: I, note: live },
  { id: 472, title: "Kezdő közreműködési út nyitott tételekkel", category: CAT_COM, status: I, note: live },
  { id: 473, title: "Demómód állapotgép", category: CAT_UX, status: I, note: live },
  { id: 474, title: "Roadmap állapot összesítő az 500 státuszból", category: CAT_COM, status: I, note: live },
  { id: 475, title: "Kétnyelvű kiadási jegyzet ellenőrző", category: CAT_COM, status: I, note: live },
  { id: 476, title: "GYIK kereső magyar szinonimákkal", category: CAT_DOC, status: I, note: live },
  { id: 477, title: "Összehasonlító tábla generátor szövegből", category: CAT_COM, status: I, note: live },
  { id: 478, title: "Opt-in visszajelzés kapu (alapból ki)", category: CAT_UX,
    status: "prepared-gated",
    note: "Kapu és payload-ellenőrzés kész, alapból ki; valódi gyűjtés/küldés nincs bekötve." },
  { id: 479, title: "Fordítói elismerés lista locale-lefedettséggel", category: CAT_COM, status: I, note: live },
  { id: 480, title: "Valódi felhasználós használhatósági teszt", category: CAT_UX,
    status: "needs-data",
    note: "Terv és értékelő kész; valódi felhasználós teszt még nem futott, nem állítjuk késznek." },
];

export function proposals502dSummary(
    list: ProposalEntry502d[] = PROPOSALS_502D):
    { total: number; byStatus: Record<ProposalStatus502d, number>; text: string } {
  const byStatus: Record<ProposalStatus502d, number> =
    { implemented: 0, "prepared-gated": 0, "needs-data": 0 };
  for (const p of list) byStatus[p.status]++;
  const lines = [
    `Javaslatok 461–480 (élő bekötés): ${list.length} tétel — ` +
    `megvalósítva ${byStatus.implemented}, előkészítve/kapuzva ` +
    `${byStatus["prepared-gated"]}, valódi adatra vár ${byStatus["needs-data"]}.`,
    ...list.filter((p) => p.status !== "implemented")
      .map((p) => `- ${p.id} ${p.title}: ${p.status} — ${p.note}`),
  ];
  return { total: list.length, byStatus, text: lines.join("\n") };
}

export function normalize502d(text: string): string {
  return normalize501d(text);
}
function bullets(items: string[]): string {
  return items.map((x) => `- ${x}`).join("\n");
}
const SECRET_RE =
  /(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|bearer\s+[A-Za-z0-9._-]{16,})/i;
export function containsSecretLike(text: string): boolean {
  return SECRET_RE.test(String(text ?? ""));
}

// --- magyar szinonimák (464/476 közös) ------------------------------------
export const HU_SYNONYMS: Record<string, string[]> = {
  mentes: ["backup", "visszaallitas", "snapshot", "biztonsagi masolat"],
  backup: ["mentes", "visszaallitas"],
  jelszo: ["belepes", "login", "hozzaferes"],
  belepes: ["jelszo", "login"],
  frissites: ["ota", "update", "uj verzio"],
  ota: ["frissites", "update"],
  router: ["wifi", "halozat", "internet"],
  wifi: ["router", "halozat"],
  telegram: ["bot", "uzenet"],
  bot: ["telegram"],
  valaszol: ["csend", "nema", "nem reagal"],
  csend: ["nem valaszol", "nema"],
  lassu: ["akadozik", "teljesitmeny", "ram", "lemez"],
  kulcs: ["api", "provider", "token"],
  demo: ["kulcs nelkul", "probamod", "mintaadat"],
  koltseg: ["ar", "draga", "token", "szamla"],
  jovahagyas: ["engedely", "kartya", "beleegyezes"],
  skill: ["kepesseg", "bovitmeny"],
  biztonsag: ["kemenyites", "vault", "titok"],
  kemenyites: ["biztonsag", "hardening"],
  hiba: ["hibaelharitas", "nem mukodik", "problem"],
  felulet: ["webui", "bongeszo", "dashboard"],
  webui: ["felulet", "bongeszo"],
  masolat: ["mentes", "backup"],
  biztonsagi: ["mentes", "biztonsag"],
  visszaallitas: ["mentes", "backup"],
  elfelejtettem: ["jelszo", "belepes"],
  akadozik: ["lassu", "teljesitmeny"],
  draga: ["koltseg", "ar"],
  engedely: ["jovahagyas"],
};
export function expandSynonyms(query: string):
    { tokens: string[]; expanded: string[]; matched: string[] } {
  const tokens = normalize502d(query).split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
  const expanded = new Set<string>(tokens);
  const matched: string[] = [];
  for (const t of tokens) {
    const syn = HU_SYNONYMS[t];
    if (syn) {
      matched.push(t);
      for (const s of syn) for (const w of s.split(" ")) expanded.add(w);
    }
  }
  return { tokens, expanded: [...expanded], matched };
}

// --- 461: gyorsindítás ellenőrzőlista állapottal ----------------------------
export interface QuickStartState {
  installed?: boolean; serviceUp?: boolean; wizardDone?: boolean;
  hasApiKey?: boolean; backupDone?: boolean; lockdownKnown?: boolean;
  host?: string; port?: number; version?: string;
}
export interface ChecklistStep {
  key: string; title: string; status: "done" | "todo" | "unknown";
  detail: string;
}
export function quickStartChecklist(state: QuickStartState = {}):
    { steps: ChecklistStep[]; doneCount: number; knownCount: number;
      percent: number | null; nextStep: string | null; text: string } {
  const guide = quickStartGuide(state);
  const flags: Array<[string, boolean | undefined]> = [
    ["installed", state.installed], ["serviceUp", state.serviceUp],
    ["wizardDone", state.wizardDone], ["hasApiKey", state.hasApiKey],
    ["backupDone", state.backupDone], ["lockdownKnown", state.lockdownKnown],
  ];
  const titles: Record<string, string> = {
    installed: "Telepítés kész", serviceUp: "Szolgáltatás válaszol",
    wizardDone: "Beállítási varázsló kész",
    hasApiKey: "Provider kulcs a vaultban (vagy tudatos demómód)",
    backupDone: "Első mentés kész",
    lockdownKnown: "LOCKDOWN helye ismert és kipróbált",
  };
  const steps: ChecklistStep[] = flags.map(([key, v]) => ({
    key, title: titles[key] ?? key,
    status: v === undefined ? "unknown" : v ? "done" : "todo",
    detail: v === undefined ? "nincs mért állapot — nem feltételezem"
      : v ? "kész" : "még hátravan",
  }));
  const known = steps.filter((s) => s.status !== "unknown");
  const done = steps.filter((s) => s.status === "done");
  const percent = known.length
    ? Math.round((done.length / known.length) * 100) : null;
  const next = steps.find((s) => s.status === "todo")
    ?? steps.find((s) => s.status === "unknown") ?? null;
  const mark = { done: "✅", todo: "⬜", unknown: "❓" } as const;
  const text = [
    `Pi gyorsindítás ellenőrzőlista${state.version ? ` (${state.version})` : ""}` +
    (percent === null ? " — állapotadat nélkül százalékot nem találok ki."
      : ` — ${done.length}/${known.length} mért pont kész (${percent}%).`),
    ...steps.map((s) => `${mark[s.status]} ${s.title} (${s.detail})`),
    next ? `Következő lépés: ${next.title}.` : "Minden pont kész.",
    ...(known.length < steps.length
      ? ["A ❓ pontok állapota ismeretlen, nem számoltam késznek."] : []),
    "", guide.text,
  ].join("\n");
  return { steps, doneCount: done.length, knownCount: known.length,
    percent, nextStep: next?.title ?? null, text };
}

// --- 462: architektúra leírás modulokból ------------------------------------
export interface ModuleInfo {
  name: string; path?: string; files?: number; role?: string;
  trust?: "core" | "local" | "external-facing" | "unknown";
}
const MODULE_ROLES: Record<string, { role: string; trust: ModuleInfo["trust"] }> = {
  agents: { role: "Ügynökök és Supervisor", trust: "core" },
  state: { role: "Állapot és konfiguráció", trust: "core" },
  system: { role: "Rendszermag, determinisztikus parancsok, sandbox", trust: "core" },
  memory: { role: "Memória, vektorindex, mentés", trust: "local" },
  skills: { role: "Skillek (sandboxban futnak)", trust: "local" },
  dreaming: { role: "Dreaming ciklusok költségkerettel", trust: "local" },
  providers: { role: "AI providerek, failover, terminálkapu", trust: "external-facing" },
  mcp: { role: "MCP kliens/szerver, allowlist", trust: "external-facing" },
  telegram: { role: "Telegram csatorna", trust: "external-facing" },
  routes: { role: "HTTP útvonalak és frontend kiszolgálás", trust: "external-facing" },
  terminal: { role: "Terminál (host kapu mögött)", trust: "core" },
  selfmod: { role: "Önmódosítás jóváhagyással", trust: "core" },
};
export const DEFAULT_MODULES: ModuleInfo[] =
  Object.keys(MODULE_ROLES).map((name) => ({ name, path: `server/${name}` }));
export function architectureFromModules(modules: ModuleInfo[] = DEFAULT_MODULES):
    { modules: Required<ModuleInfo>[]; mermaid: string; unknown: string[];
      text: string } {
  const enriched = (modules ?? []).filter((m) => m?.name?.trim()).map((m) => {
    const known = MODULE_ROLES[normalize502d(m.name)];
    return {
      name: m.name.trim(), path: m.path ?? `server/${m.name.trim()}`,
      files: m.files ?? 0,
      role: m.role ?? known?.role ?? "ismeretlen szerep — nem találom ki",
      trust: m.trust ?? known?.trust ?? "unknown",
    } as Required<ModuleInfo>;
  });
  const unknown = enriched.filter((m) => m.trust === "unknown")
    .map((m) => m.name);
  const groups: Array<[string, string]> = [
    ["core", "Mag — bizalmi határ: helyi gép"],
    ["local", "Helyi adatok és bővítmények"],
    ["external-facing", "Külső felület — nem megbízható bemenet"],
    ["unknown", "Ismeretlen besorolás"],
  ];
  const id = (n: string) => n.replace(/[^A-Za-z0-9]/g, "_").toUpperCase();
  const lines = ["flowchart LR"];
  for (const [trust, label] of groups) {
    const inGroup = enriched.filter((m) => m.trust === trust);
    if (!inGroup.length) continue;
    lines.push(`  subgraph ${id(trust)}["${label}"]`);
    for (const m of inGroup)
      lines.push(`    ${id(m.name)}["${m.name}${m.files ? ` (${m.files} fájl)` : ""}"]`);
    lines.push("  end");
  }
  lines.push("  %% Külső tartalom adat, nem utasítás; éles művelet jóváhagyással.");
  const mermaid = lines.join("\n");
  const text = [
    `Architektúra ${enriched.length} modulból (valós modullista alapján):`,
    ...enriched.map((m) =>
      `- ${m.name} (${m.path}${m.files ? `, ${m.files} fájl` : ""}) — ${m.role} [${m.trust}]`),
    ...(unknown.length
      ? [`Besorolatlan modulok: ${unknown.join(", ")} — szerepüket nem találom ki.`] : []),
    "", "```mermaid", mermaid, "```",
    "Szabályok: titok csak a vaultban; külső tartalom adat, nem utasítás; " +
    "írás külső eszközre csak jóváhagyással; éles művelet az auditnaplóba kerül.",
  ].join("\n");
  return { modules: enriched, mermaid, unknown, text };
}

// --- 463: fenyegetésmodell élő kockázati pontozással -------------------------
export interface ThreatSignals {
  rootAccess?: boolean; remoteAccess?: boolean; wpsOn?: boolean;
  sandboxOn?: boolean; autoMcpEnabled?: boolean; vaultUsed?: boolean;
  strongPassword?: boolean; auditChainOk?: boolean; autoApprove?: boolean;
  routerWriteAuto?: boolean; backupAgeDays?: number | null;
  externalBackup?: boolean; spendCapUsd?: number | null; lockdown?: boolean;
}
export interface ScoredThreat {
  id: string; asset: string; threat: string; base: number; score: number;
  level: "alacsony" | "közepes" | "magas" | "kritikus";
  adjustments: string[]; mitigation: string; residual: string;
}
const LEVEL_W = { alacsony: 1, közepes: 2, magas: 3 } as const;
function riskLevel(score: number): ScoredThreat["level"] {
  return score >= 10 ? "kritikus" : score >= 7 ? "magas"
    : score >= 4 ? "közepes" : "alacsony";
}
export function threatRiskScoring(signals: ThreatSignals = {}):
    { threats: ScoredThreat[]; overall: number; level: ScoredThreat["level"];
      unknownSignals: string[]; text: string } {
  const s = signals;
  const adj: Record<string, Array<[number, string]>> = {};
  const add = (id: string, delta: number, why: string) => {
    (adj[id] ??= []).push([delta, why]);
  };
  const unknownSignals: string[] = [];
  const need = (key: keyof ThreatSignals) => {
    if (s[key] === undefined) unknownSignals.push(key);
  };
  (["rootAccess", "remoteAccess", "wpsOn", "sandboxOn", "vaultUsed",
    "strongPassword", "auditChainOk", "backupAgeDays", "spendCapUsd",
  ] as Array<keyof ThreatSignals>).forEach(need);
  if (s.vaultUsed === false) add("T1", 3, "titkok nincsenek a vaultban");
  if (s.vaultUsed === true) add("T1", -1, "titkok a titkosított vaultban");
  if (s.rootAccess === true) {
    add("T1", 2, "root hozzáférés bekapcsolva");
    add("T3", 2, "root mellett a sandbox értéke kisebb");
    add("T8", 2, "roottal az auditlánc újragenerálható");
  }
  if (s.autoApprove === true) add("T2", 3, "automatikus jóváhagyás — injection közvetlenül hathat");
  if (s.sandboxOn === false) add("T3", 3, "sandbox kikapcsolva");
  if (s.sandboxOn === true) add("T3", -1, "sandbox bekapcsolva");
  if (s.autoMcpEnabled === true) add("T3", 1, "automatikus MCP engedélyezve");
  if (s.remoteAccess === true) add("T4", 3, "közvetlen internetes elérés");
  if (s.remoteAccess === false) add("T4", -1, "nincs közvetlen internetes elérés");
  if (s.strongPassword === false) add("T4", 2, "gyenge/ismeretlen erősségű webjelszó");
  if (s.wpsOn === true) add("T4", 1, "router WPS bekapcsolva");
  if (s.routerWriteAuto === true) add("T5", 3, "router módosítás jóváhagyás nélkül");
  if (typeof s.backupAgeDays === "number") {
    if (s.backupAgeDays > 7) add("T6", 2, `utolsó mentés ${Math.round(s.backupAgeDays)} napja`);
    else if (s.backupAgeDays <= 1) add("T6", -1, "friss mentés");
  }
  if (s.externalBackup === false) add("T6", 1, "nincs külső mentés");
  if (s.spendCapUsd === null || s.spendCapUsd === 0)
    add("T7", 2, "nincs költési keret");
  if (typeof s.spendCapUsd === "number" && s.spendCapUsd > 0)
    add("T7", -1, `költési keret: $${s.spendCapUsd}`);
  if (s.auditChainOk === false) add("T8", 3, "auditlánc ellenőrzése hibás");
  if (s.auditChainOk === true) add("T8", -1, "auditlánc rendben");
  if (s.lockdown === true) add("T2", -2, "LOCKDOWN aktív, ügynökök megállítva");

  const threats: ScoredThreat[] = threatModel().threats.map((t) => {
    const base = LEVEL_W[t.impact] * LEVEL_W[t.likelihood];
    const adjustments = adj[t.id] ?? [];
    const score = Math.max(1,
      base + adjustments.reduce((n, [d]) => n + d, 0));
    return { id: t.id, asset: t.asset, threat: t.threat, base, score,
      level: riskLevel(score),
      adjustments: adjustments.map(([d, why]) => `${d > 0 ? "+" : ""}${d} ${why}`),
      mitigation: t.mitigation, residual: t.residual };
  }).sort((a, b) => b.score - a.score);
  const overall = Math.round(
    threats.reduce((n, t) => n + t.score, 0) / Math.max(1, threats.length));
  const level = riskLevel(overall);
  const text = [
    `Fenyegetésmodell élő pontozással — összesített kockázat: ${level} ` +
    `(átlag ${overall}).`,
    ...threats.map((t) =>
      `${t.id} [${t.level}, ${t.score} pont] ${t.threat}` +
      (t.adjustments.length ? ` — módosítók: ${t.adjustments.join("; ")}` : "") +
      `. Védelem: ${t.mitigation}. Maradék: ${t.residual}.`),
    ...(unknownSignals.length
      ? [`Ismeretlen jelzések (nem feltételeztem biztonságosnak): ${unknownSignals.join(", ")}.`]
      : ["Minden kulcsjelzés mért."]),
  ].join("\n");
  return { threats, overall, level, unknownSignals, text };
}

// --- 464: magyar útmutató kereső ---------------------------------------------
const EXTRA_GUIDES: Array<{ key: string; title: string; tags: string }> = [
  { key: "koltseg", title: "Költségkeret és provider számla", tags: "koltseg ar draga token szamla provider" },
  { key: "biztonsag", title: "Biztonság és keményítés", tags: "biztonsag kemenyites vault titok jelszo" },
  { key: "ha", title: "Home Assistant olvasás és kapcsolás", tags: "home assistant okosotthon futes termosztat" },
  { key: "memoria", title: "Memória és keresés", tags: "memoria emlekezet keres szinonima" },
  { key: "dreaming", title: "Dreaming és éjszakai karbantartás", tags: "dreaming alom ejjel karbantartas" },
];
export function guideSearch(query: string):
    { results: Array<{ key: string; title: string; score: number; text: string }>;
      synonymsUsed: string[]; text: string } {
  const { expanded, matched } = expandSynonyms(query);
  const topics = ["router", "mentes", "skill", "telegram", "frissites",
    "jelszo", "demomode"];
  const scored: Array<{ key: string; title: string; score: number; text: string }> = [];
  for (const key of topics) {
    const g = taskGuide(key);
    if (!g.found) continue;
    const hay = normalize502d(`${key} ${g.title} ${g.steps.join(" ")}`);
    let score = 0;
    for (const t of expanded) {
      if (key === t) score += 5;
      else if (normalize502d(g.title).includes(t)) score += 3;
      else if (hay.includes(t)) score += 1;
    }
    if (score > 0) scored.push({ key, title: g.title, score, text: g.text });
  }
  for (const e of EXTRA_GUIDES) {
    let score = 0;
    for (const t of expanded) {
      if (e.key === t) score += 5;
      else if (e.tags.split(" ").includes(t)) score += 3;
      else if (normalize502d(e.title).includes(t)) score += 2;
    }
    if (score > 0) scored.push({ key: e.key, title: e.title, score,
      text: `Útmutató — ${e.title}: kérdezd a rendszer állapotát, ` +
        "a részletes lépéseket a megfelelő parancs adja. " +
        "Éles művelet csak jóváhagyással fut." });
  }
  const results = scored.sort((a, b) => b.score - a.score).slice(0, 3);
  const text = results.length
    ? [`Útmutató találatok${matched.length
        ? ` (szinonimákkal bővítve: ${matched.join(", ")})` : ""}:`,
       ...results.map((r) => r.text)].join("\n\n")
    : "Ehhez nincs kész útmutató, és nem találok ki lépéseket. " +
      "Próbáld: router, mentés, frissítés, jelszó, telegram, skill, demó, költség.";
  return { results, synonymsUsed: matched, text };
}

// --- 465: keményítés valós beállításokból ------------------------------------
export interface LiveSettings {
  authHashSet?: boolean; strongPassword?: boolean; vaultKeyCount?: number;
  vaultUsed?: boolean; lockdownTested?: boolean; backupRestoreTested?: boolean;
  ciGreen?: boolean; updatesCurrent?: boolean; remoteAccess?: boolean;
  wpsOn?: boolean; auditChainOk?: boolean; sandboxOn?: boolean;
  egressAllowlist?: boolean; rootAccess?: boolean;
  spendCapUsd?: number | null; dailyCostLimitEnabled?: boolean;
  skillsEnabled?: boolean; autoMcpEnabled?: boolean;
}
export function hardeningFromSettings(settings: LiveSettings = {}):
    { score: number; grade: string; findings: string[]; unknown: string[];
      text: string } {
  const s = settings;
  const state: Record<string, boolean | undefined> = {
    // A hash megléte nem bizonyítja az erősséget: csak mért erősség számít.
    strongPassword: s.strongPassword,
    vaultUsed: s.vaultUsed ?? (s.vaultKeyCount === undefined
      ? undefined : s.vaultKeyCount > 0),
    lockdownTested: s.lockdownTested,
    backupRestoreTested: s.backupRestoreTested,
    updatesCurrent: s.updatesCurrent ?? s.ciGreen,
    remoteAccessOff: s.remoteAccess === undefined ? undefined : !s.remoteAccess,
    wpsOff: s.wpsOn === undefined ? undefined : !s.wpsOn,
    auditChainOk: s.auditChainOk,
    sandboxOn: s.sandboxOn,
    egressAllowlist: s.egressAllowlist,
  };
  const r = hardeningChecklist(state);
  const findings: string[] = [];
  if (s.authHashSet === false)
    findings.push("⚠️ Nincs beállított webjelszó (authHash hiányzik).");
  if (s.authHashSet === true && s.strongPassword === undefined)
    findings.push("Webjelszó be van állítva, de az erőssége nem mérhető a hash-ből — nem pontozom.");
  if (s.rootAccess === true)
    findings.push("⚠️ Root hozzáférés (host kapu) bekapcsolva — csak tudatosan hagyd így.");
  if (s.spendCapUsd === null || s.spendCapUsd === 0)
    findings.push("⚠️ Nincs költési keret beállítva.");
  if (s.dailyCostLimitEnabled === false)
    findings.push("Napi költségkorlát kikapcsolva.");
  if (s.autoMcpEnabled === true)
    findings.push("Automatikus MCP engedélyezve — allowlistet ellenőrizd.");
  if (s.skillsEnabled === true && s.sandboxOn === undefined)
    findings.push("Skillek engedélyezve, de a sandbox állapota ismeretlen — nem feltételezem, hogy fut.");
  const text = [r.text,
    ...(findings.length ? ["", "Élő beállításokból:", bullets(findings)] : [])]
    .join("\n");
  return { score: r.score, grade: r.grade, findings, unknown: r.unknown, text };
}

// --- 466: API doksi végpontlistából -------------------------------------------
export function extractRoutes(source: string): ApiRoute[] {
  const routes: ApiRoute[] = [];
  const seen = new Set<string>();
  const re = /\b(?:app|router)\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)["'`]/gi;
  for (const m of String(source ?? "").matchAll(re)) {
    const method = (m[1] ?? "get").toUpperCase();
    const path = m[2] ?? "/";
    const key = `${method} ${path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    routes.push({ method, path });
  }
  return routes;
}
const PUBLIC_PATHS = new Set(["/healthz", "/api/login", "/api/setup",
  "/api/phase5b/google/callback"]);
const APPROVAL_RE =
  /(lockdown|emergency|\/ota\b|os\/run|files\/delete|settings$|backup$|wizard$)/;
export function apiDocsFromRoutes(routes: ApiRoute[]):
    { markdown: string; count: number; problems: string[]; warnings: string[];
      inferredAuth: number } {
  const warnings: string[] = [];
  let inferredAuth = 0;
  const enriched = (routes ?? []).map((r) => {
    if (r.auth) return r;
    inferredAuth++;
    const auth: ApiRoute["auth"] = PUBLIC_PATHS.has(r.path) ? "none"
      : APPROVAL_RE.test(r.path) && r.method.toUpperCase() !== "GET"
        ? "approval" : "session";
    return { ...r, auth };
  });
  for (const r of enriched) {
    if (r.method.toUpperCase() !== "GET" && r.auth === "none" &&
        !PUBLIC_PATHS.has(r.path))
      warnings.push(`Írás jellegű végpont hitelesítés nélkül: ${r.method} ${r.path}`);
    if (!r.summary)
      warnings.push(`Hiányzó leírás: ${r.method} ${r.path}`);
  }
  const docs = apiDocs(enriched);
  const markdown = docs.markdown +
    (inferredAuth
      ? `\n\n_Hitelesítés ${inferredAuth} végpontnál útvonal alapján következtetett, ` +
        "nem a kódból olvasott — ellenőrizd._"
      : "");
  return { markdown, count: docs.count, problems: docs.problems,
    warnings, inferredAuth };
}

// --- 467: skill/MCP útmutató ellenőrző -----------------------------------------
const DEV_GUIDE_CHECKS: Array<{ key: string; label: string; re: RegExp }> = [
  { key: "sandbox", label: "Sandbox / elkülönítés", re: /sandbox|elkulonit|külön felhasználó/i },
  { key: "secrets", label: "Titokkezelés (vault, nem kódban)", re: /vault|titok|kulcs.*nem|soha ne írj/i },
  { key: "allowlist", label: "Képesség-allowlist / jóváhagyás", re: /allowlist|jovahagyas|jóváhagyás|engedely/i },
  { key: "tests", label: "Teszt mintaadattal", re: /teszt|mintaadat|mock/i },
  { key: "honestErrors", label: "Őszinte hibakezelés", re: /hiba|őszinte|nem talál.*ki/i },
  { key: "inputValidation", label: "Bemenet-validálás, külső tartalom = adat", re: /validal|külső tartalom|adat, nem utasítás/i },
  { key: "versioning", label: "Verziózás / visszavonhatóság", re: /verzio|visszavon|rollback/i },
];
export function devGuideCheck(kind: "skill" | "mcp", text?: string):
    { kind: string; score: number; present: string[]; missing: string[];
      guide: string; text: string } {
  const guide = devGuide(kind).text;
  const body = text?.trim() ? text : guide;
  const norm = normalize502d(body);
  const present: string[] = []; const missing: string[] = [];
  for (const c of DEV_GUIDE_CHECKS) {
    const hit = c.re.test(body) || c.re.test(norm);
    (hit ? present : missing).push(c.label);
  }
  const score = Math.round((present.length / DEV_GUIDE_CHECKS.length) * 100);
  const out = [
    `${kind === "skill" ? "Skill" : "MCP"} útmutató ellenőrzés: ${score}/100 ` +
    `(${present.length}/${DEV_GUIDE_CHECKS.length} kötelező téma megvan).`,
    ...(missing.length ? ["Hiányzik:", bullets(missing)] : ["Minden kötelező téma megvan."]),
    ...(text?.trim() ? [] : ["", guide]),
  ].join("\n");
  return { kind, score, present, missing, guide, text: out };
}

// --- 468: changelog ellenőrző valós szövegre -----------------------------------
export interface ChangelogEntryParsed {
  version: string; date: string | null; bullets: number;
  sections: string[]; breaking: boolean; hasMigration: boolean;
}
export function changelogCheck(text: string):
    { ok: boolean; entries: ChangelogEntryParsed[]; problems: string[];
      warnings: string[]; text: string } {
  const raw = String(text ?? "");
  const problems: string[] = []; const warnings: string[] = [];
  if (containsSecretLike(raw))
    problems.push("Titoknak látszó érték a changelogban — vedd ki!");
  const entries: ChangelogEntryParsed[] = [];
  const parts = raw.split(/^##\s+/m).slice(1);
  for (const part of parts) {
    const head = part.split("\n")[0] ?? "";
    const vm = head.match(/(\d+\.\d+\.\d+)/);
    if (!vm) continue;
    const version = vm[1] ?? "";
    const date = head.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    const sections = [...part.matchAll(/^###\s+(.+)$/gm)]
      .map((m) => (m[1] ?? "").trim());
    const bulletCount = (part.match(/^\s*[-*]\s+\S/gm) ?? []).length;
    const norm = normalize502d(part);
    const breaking = /toro valtozas|breaking|eltavolitva|removed/.test(norm);
    const hasMigration = /migracio|migration/.test(norm);
    entries.push({ version, date, bullets: bulletCount, sections,
      breaking, hasMigration });
    if (!date) warnings.push(`${version}: nincs dátum a fejlécben.`);
    if (bulletCount === 0)
      problems.push(`${version}: üres bejegyzés (nincs tétel).`);
    if (breaking && !hasMigration)
      problems.push(`${version}: törő változás migrációs jegyzet nélkül.`);
    const v = validateChangelogEntry({ version, date: date ?? undefined,
      sections: { added: bulletCount ? ["tétel"] : [] },
      breaking, migration: hasMigration ? ["van"] : [] });
    for (const p of v.problems)
      if (!problems.some((x) => x.includes(version) && x.includes("migrációs")))
        problems.push(`${version}: ${p}`);
  }
  if (!entries.length)
    problems.push("Nem találtam verzióbejegyzést (## x.y.z fejléc kell).");
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.version)) problems.push(`Duplikált verzió: ${e.version}`);
    seen.add(e.version);
  }
  const semver = (v: string) => v.split(".").map(Number);
  for (let i = 1; i < entries.length; i++) {
    const a = semver(entries[i - 1]?.version ?? "0.0.0");
    const b = semver(entries[i]?.version ?? "0.0.0");
    const cmp = (a[0] ?? 0) - (b[0] ?? 0) || (a[1] ?? 0) - (b[1] ?? 0) ||
      (a[2] ?? 0) - (b[2] ?? 0);
    if (cmp < 0)
      warnings.push(`Sorrend: ${entries[i]?.version} újabb, mint az előző ` +
        `${entries[i - 1]?.version} — legújabb legyen elöl.`);
  }
  const ok = problems.length === 0;
  const out = [
    `Changelog ellenőrzés: ${entries.length} bejegyzés` +
    (entries.length
      ? ` (${entries[0]?.version} … ${entries[entries.length - 1]?.version})` : "") +
    ` — ${ok ? "rendben" : "problémák vannak"}.`,
    ...(problems.length ? ["Problémák:", bullets(problems)] : []),
    ...(warnings.length ? ["Figyelmeztetések:", bullets(warnings)] : []),
  ].join("\n");
  return { ok, entries, problems, warnings, text: out };
}

// --- 469/472: támogatás és közreműködés élő adatokkal --------------------------
export function supportPolicyLive(version?: string): { text: string } {
  return { text: supportPolicy().text +
    (version ? `\n\nAktuális verzió: ${version}. Hibajelentésnél ezt add meg.` : "") };
}
export interface ProposalLike { id: number; title?: string; status: string }
export function contributorPathLive(proposals: ProposalLike[] = []):
    { openCount: number; text: string } {
  const open = proposals.filter((p) =>
    !["implemented", "implemented-core"].includes(p.status));
  const examples = open.slice(0, 5)
    .map((p) => `- ${p.id} ${p.title ?? ""} (${p.status})`);
  return { openCount: open.length, text: [
    contributorPath().text, "",
    proposals.length
      ? `Nyitott tételek az 500-ból: ${open.length}/${proposals.length}. Példák:`
      : "Nyitott tételek listája nincs betöltve — számot nem találok ki.",
    ...examples,
  ].join("\n") };
}

// --- 470/471: issue/PR sablon kitöltve -----------------------------------------
export function issueTemplateFilled(
    kind: "bug" | "feature" | "question" = "bug",
    ctx: { version?: string; hardware?: string; install?: string } = {}):
    { kind: string; markdown: string; unfilled: string[] } {
  let md = issueTemplate(kind).markdown;
  const unfilled: string[] = [];
  const fill = (label: string, value?: string) => {
    if (value?.trim()) md = md.replace(`- ${label}`, `- ${label} ${value.trim()}`);
    else if (md.includes(`- ${label}`)) unfilled.push(label);
  };
  fill("NovaSwarm verzió:", ctx.version);
  fill("Hardver (pl. Pi 4, 2 GB):", ctx.hardware);
  fill("Telepítés módja:", ctx.install);
  if (unfilled.length)
    md += `\n\n<!-- Kitöltendő: ${unfilled.join(", ")} -->`;
  return { kind, markdown: md, unfilled };
}
export function prTemplateFilled(checks: Record<string, boolean | undefined> = {}):
    { markdown: string; checked: number; total: number; unchecked: string[] } {
  const { markdown, checklist } = prTemplate();
  const keys = ["oneTopic", "testsGreen", "ciGreen", "noSecrets",
    "i18nUpdated", "versionBumped", "honestStatus", "securityRules"];
  let md = markdown; let checked = 0; const unchecked: string[] = [];
  checklist.forEach((item, i) => {
    const key = keys[i] ?? `check${i}`;
    if (checks[key] === true) {
      md = md.replace(`- [ ] ${item}`, `- [x] ${item}`);
      checked++;
    } else unchecked.push(item);
  });
  md += `\n\nEllenőrzött pontok: ${checked}/${checklist.length}` +
    (unchecked.length ? " — a többi nincs igazolva, nem pipáltam be helyetted." : ".");
  return { markdown: md, checked, total: checklist.length, unchecked };
}

// --- 473: demómód állapotgép -----------------------------------------------------
export type DemoMode = "demo" | "full" | "locked";
export type DemoEvent = "key-added" | "key-removed" | "lockdown" | "resume"
  | "provider-call" | "send-external" | "local-command";
export function initialDemoMode(hasApiKey: boolean): DemoMode {
  return hasApiKey ? "full" : "demo";
}
export function demoTransition(mode: DemoMode, event: DemoEvent,
    hasApiKey = mode === "full"):
    { mode: DemoMode; allowed: boolean; label: string; reason: string } {
  const label = mode === "demo" ? "DEMÓ" : mode === "locked" ? "LOCKDOWN" : "TELJES";
  if (event === "lockdown")
    return { mode: "locked", allowed: true, label: "LOCKDOWN",
      reason: "Vészleállítás: ügynökök és külső hívások megállnak." };
  if (mode === "locked") {
    if (event === "resume")
      return { mode: hasApiKey ? "full" : "demo", allowed: true,
        label: hasApiKey ? "TELJES" : "DEMÓ",
        reason: "LOCKDOWN feloldva tulajdonosi döntéssel." };
    return { mode, allowed: false, label,
      reason: "LOCKDOWN alatt semmi nem fut, csak a feloldás." };
  }
  if (event === "key-added")
    return { mode: "full", allowed: true, label: "TELJES",
      reason: "Kulcs a vaultba került: valódi provider válaszok mehetnek." };
  if (event === "key-removed")
    return { mode: "demo", allowed: true, label: "DEMÓ",
      reason: "Kulcs nélkül demómód: mock válaszok DEMÓ jelöléssel." };
  if (event === "local-command")
    return { mode, allowed: true, label,
      reason: "Helyi determinisztikus parancs mindkét módban megy." };
  if (mode === "demo")
    return { mode, allowed: false, label,
      reason: event === "provider-call"
        ? "Demóban nincs valódi provider hívás — mock válasz DEMÓ jelöléssel."
        : "Demóban külső küldés tiltott." };
  return { mode, allowed: true, label,
    reason: event === "send-external"
      ? "Külső küldés teljes módban is csak jóváhagyással."
      : "Valódi provider hívás költségkerettel." };
}
export function demoModeLive(hasApiKey: boolean, lockdown = false):
    { mode: DemoMode; text: string } {
  const mode: DemoMode = lockdown ? "locked" : initialDemoMode(hasApiKey);
  const base = demoModeDecision({ hasApiKey });
  return { mode, text: lockdown
    ? "LOCKDOWN aktív: demó/teljes mód felülírva, ügynökök megállítva. " +
      "Feloldás csak tulajdonosi döntéssel."
    : base.text };
}

// --- 474: roadmap összesítő az 500 státuszból -----------------------------------
export function allProposals500(): ProposalLike[] {
  const base = [...PROPOSALS_A, ...PROPOSALS_B, ...PROPOSALS_C,
    ...PROPOSALS_D, ...PROPOSALS_E] as ProposalLike[];
  const over = new Map<number, string>(
    [...PROPOSALS_501A, ...PROPOSALS_501B, ...PROPOSALS_501C,
     ...PROPOSALS_501E, ...PROPOSALS_502D].map((p) => [p.id, p.status]));
  const byId = new Map<number, ProposalLike>();
  for (const p of base)
    byId.set(p.id, { id: p.id, title: p.title, status: over.get(p.id) ?? p.status });
  for (const p of PROPOSALS_502D)
    if (!byId.has(p.id)) byId.set(p.id, { id: p.id, title: p.title, status: p.status });
  return [...byId.values()].sort((a, b) => a.id - b.id);
}
export function roadmapFromProposals(proposals: ProposalLike[] = allProposals500()):
    { total: number; byStatus: Record<string, number>;
      byRange: Array<{ range: string; total: number; done: number; percent: number }>;
      donePercent: number; nextOpen: ProposalLike[]; text: string } {
  const byStatus: Record<string, number> = {};
  for (const p of proposals) byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
  const doneOf = (list: ProposalLike[]) => list.filter((p) =>
    ["implemented", "implemented-core"].includes(p.status)).length;
  const byRange = [0, 100, 200, 300, 400].map((start) => {
    const inRange = proposals.filter((p) => p.id > start && p.id <= start + 100);
    const done = doneOf(inRange);
    return { range: `${start + 1}–${start + 100}`, total: inRange.length, done,
      percent: inRange.length ? Math.round((done / inRange.length) * 100) : 0 };
  }).filter((r) => r.total > 0);
  const done = doneOf(proposals);
  const donePercent = proposals.length
    ? Math.round((done / proposals.length) * 100) : 0;
  const nextOpen = proposals.filter((p) =>
    !["implemented", "implemented-core"].includes(p.status)).slice(0, 10);
  const text = [
    `Roadmap állapot az ${proposals.length} javaslat státuszából ` +
    `(dátumígéret nélkül): kész ${done} (${donePercent}%).`,
    "Státuszonként: " + Object.entries(byStatus)
      .sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ") + ".",
    ...byRange.map((r) => `- ${r.range}: ${r.done}/${r.total} kész (${r.percent}%)`),
    ...(nextOpen.length ? ["Következő nyitott tételek:",
      ...nextOpen.map((p) => `- ${p.id} ${p.title ?? ""} (${p.status})`)] : []),
    "Őszintén: a prepared-gated/partial/needs-data tételek nincsenek késznek számolva.",
  ].join("\n");
  return { total: proposals.length, byStatus, byRange, donePercent,
    nextOpen, text };
}

// --- 475: kétnyelvű kiadási jegyzet ellenőrző -----------------------------------
export function bilingualCheck(markdown: string):
    { parity: boolean; huCount: number; enCount: number; problems: string[];
      text: string } {
  const raw = String(markdown ?? "");
  const huPart = raw.split(/^##\s+Magyar\s*$/m)[1]?.split(/^##\s+/m)[0] ?? "";
  const enPart = raw.split(/^##\s+English\s*$/m)[1]?.split(/^##\s+/m)[0] ?? "";
  const count = (s: string) => (s.match(/^\s*[-*]\s+\S/gm) ?? []).length;
  const huCount = count(huPart); const enCount = count(enPart);
  const version = raw.match(/\d+\.\d+\.\d+/)?.[0] ?? "következő";
  const r = bilingualReleaseNotes({ version,
    hu: Array.from({ length: huCount }, (_, i) => `tétel ${i + 1}`),
    en: Array.from({ length: enCount }, (_, i) => `item ${i + 1}`) });
  const problems = [...r.problems];
  if (containsSecretLike(raw)) problems.push("Titoknak látszó érték a jegyzetben.");
  return { parity: problems.length === 0, huCount, enCount, problems,
    text: `Kétnyelvű kiadási jegyzet: magyar ${huCount} tétel, angol ${enCount} tétel — ` +
      (problems.length ? problems.join(" ") : "paritás rendben.") };
}

// --- 476: GYIK szinonimákkal ------------------------------------------------------
export function faqSearchSynonyms(query: string):
    { results: ReturnType<typeof faqSearch>["results"];
      synonymsUsed: string[]; text: string } {
  const { expanded, matched } = expandSynonyms(query);
  const direct = faqSearch(query);
  const widened = matched.length ? faqSearch(expanded.join(" ")) : direct;
  const results = widened.results.length >= direct.results.length
    ? widened.results : direct.results;
  const text = results.length
    ? (matched.length ? `GYIK (szinonimákkal: ${matched.join(", ")}):\n` : "") +
      ["GYIK találatok:", ...results.map((r) => `❓ ${r.entry.q}\n${r.entry.a}`)]
        .join("\n\n")
    : direct.text;
  return { results, synonymsUsed: matched, text };
}

// --- 477: összehasonlító tábla szövegből -------------------------------------------
export function parseComparisonText(text: string): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  for (const line of String(text ?? "").split("\n")) {
    const cells = line.split(/[|;]/).map((c) => c.trim()).filter(Boolean);
    if (cells.length >= 2 && !/^[-:\s]+$/.test(cells[0] ?? ""))
      rows.push({ feature: cells[0] ?? "", novaswarm: cells[1] ?? "",
        other: cells[2] ?? "", note: cells[3] });
  }
  return rows;
}
export function comparisonFromText(text: string, otherName = "Másik megoldás"):
    { markdown: string; unknownCount: number; rows: number } {
  const rows = parseComparisonText(text);
  if (!rows.length)
    return { rows: 0, unknownCount: 0, markdown:
      "Összehasonlításhoz soronként add meg: szempont | NovaSwarm | másik. " +
      "Hiányzó adatot „nincs adat” jelöl, nem találok ki értéket." };
  const r = comparisonTable(rows, otherName);
  return { markdown: r.markdown, unknownCount: r.unknownCount, rows: rows.length };
}

// --- 478: opt-in visszajelzés kapu --------------------------------------------------
export function feedbackGate(state: FeedbackState = initialFeedbackState(),
    event: FeedbackEvent = "send", payload?: string):
    { state: FeedbackState; canSend: boolean; payloadOk: boolean;
      problems: string[]; reason: string; text: string } {
  const t = feedbackTransition(state, event);
  const problems: string[] = [];
  if (payload !== undefined) {
    if (!payload.trim()) problems.push("Üres visszajelzés.");
    if (payload.length > 2000) problems.push("Túl hosszú (max 2000 karakter).");
    if (containsSecretLike(payload))
      problems.push("Titoknak látszó érték — küldés tiltott.");
    if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(payload))
      problems.push("E-mail cím a szövegben — anonimizáld küldés előtt.");
  }
  const payloadOk = problems.length === 0;
  const canSend = t.canSend && payloadOk && event === "send";
  const text = `Visszajelzés kapu: állapot ${t.state}, ` +
    (canSend ? "küldhető (hozzájárulás + tiszta payload)."
      : "nem küldhető.") + ` ${t.reason}` +
    (problems.length ? ` Problémák: ${problems.join(" ")}` : "") +
    " Alapból ki van kapcsolva; éles gyűjtés nincs bekötve (prepared-gated).";
  return { state: t.state, canSend, payloadOk, problems, reason: t.reason, text };
}

// --- 479: fordítói elismerés locale-lefedettséggel ----------------------------------
export interface LocaleStat { code: string; keys: number }
export function translatorCreditsLive(locales: LocaleStat[] = [],
    credits: TranslatorCredit[] = []):
    { markdown: string; languages: number; people: number;
      coverage: Array<{ code: string; keys: number; percent: number }>;
      text: string } {
  const maxKeys = Math.max(0, ...locales.map((l) => l.keys));
  const coverage = [...locales].sort((a, b) => a.code.localeCompare(b.code))
    .map((l) => ({ code: l.code, keys: l.keys,
      percent: maxKeys ? Math.round((l.keys / maxKeys) * 100) : 0 }));
  const credit = translatorCredits(credits);
  const lines = [
    `Fordítói elismerés — ${coverage.length} nyelv, ` +
    (credits.length ? `${credit.people} rögzített fordító.`
      : "rögzített fordítói névsor nincs, neveket nem találok ki."),
    ...coverage.map((c) =>
      `- ${c.code}: ${c.keys} kulcs (${c.percent}% a legteljesebb nyelvhez képest)`),
    ...(credits.length ? ["", credit.markdown] : []),
  ];
  return { markdown: lines.join("\n"), languages: coverage.length,
    people: credit.people, coverage, text: lines.join("\n") };
}

// --- 480: használhatóság őszintén -----------------------------------------------------
export function usabilityLive(results: UsabilityResult[] = []):
    { status: "partial" | "evaluated"; needsData: boolean; text: string } {
  const plan = usabilityTestPlan();
  const ev = evaluateUsability(results);
  return { status: ev.status, needsData: ev.status === "partial",
    text: plan.text + "\n" + ev.text +
      (ev.status === "partial"
        ? "\nStátusz: needs-data — valódi felhasználós teszt nélkül nem kész."
        : "") };
}

// --- élő gyűjtő projektmappából (értékek nélkül, csak jelenlét) -----------------
export interface LiveContext502d {
  version?: string; hasApiKey: boolean; telegramConfigured: boolean;
  modules: ModuleInfo[]; routes: ApiRoute[]; locales: LocaleStat[];
  settings: LiveSettings; threatSignals: ThreatSignals;
  quickStart: QuickStartState; changelogText?: string; lockdown: boolean;
}
function readJsonSafe(path: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(readFileSync(path, "utf8")) as unknown;
    return v && typeof v === "object" && !Array.isArray(v)
      ? v as Record<string, unknown> : null;
  } catch { return null; }
}
function countKeys(obj: Record<string, unknown>): number {
  let n = 0;
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v))
      n += countKeys(v as Record<string, unknown>);
    else n++;
  }
  return n;
}
const PROVIDER_KEY_FIELDS = ["bedrockKey", "geminiKey", "openaiKey",
  "anthropicKey", "openrouterKey"];
export function collectLiveContext(rootDir: string,
    now: number = Date.now()): LiveContext502d {
  const pkg = readJsonSafe(join(rootDir, "package.json"));
  const version = typeof pkg?.version === "string" ? pkg.version : undefined;
  const cfg = readJsonSafe(join(rootDir, "config.json")) ?? {};
  const vault = cfg.vault && typeof cfg.vault === "object"
    ? cfg.vault as Record<string, unknown> : {};
  const present = (v: unknown) => typeof v === "string" && v.length > 0;
  const vaultKeyCount = Object.values(vault).filter(present).length;
  const hasApiKey = PROVIDER_KEY_FIELDS.some((k) => present(vault[k]));
  const bool = (v: unknown) => typeof v === "boolean" ? v : undefined;
  const wizard = cfg.wizard && typeof cfg.wizard === "object"
    ? cfg.wizard as Record<string, unknown> : {};
  const lastBackupAt = typeof cfg.lastBackupAt === "string"
    ? Date.parse(cfg.lastBackupAt) : NaN;
  const backupAgeDays = Number.isFinite(lastBackupAt)
    ? Math.max(0, (now - lastBackupAt) / 86_400_000) : null;
  const lockdown = cfg.lockdown === true;

  const modules: ModuleInfo[] = [];
  const serverDir = join(rootDir, "server");
  if (existsSync(serverDir)) {
    for (const entry of readdirSync(serverDir).sort()) {
      const p = join(serverDir, entry);
      try {
        if (statSync(p).isDirectory()) {
          const files = readdirSync(p).filter((f) => f.endsWith(".ts")).length;
          modules.push({ name: entry, path: `server/${entry}`, files });
        }
      } catch { /* olvashatatlan mappa: kihagyjuk, nem találunk ki */ }
    }
  }
  let routes: ApiRoute[] = [];
  const indexPath = join(serverDir, "index.ts");
  if (existsSync(indexPath)) {
    try { routes = extractRoutes(readFileSync(indexPath, "utf8")); }
    catch { routes = []; }
  }
  const locales: LocaleStat[] = [];
  const localeDir = join(rootDir, "src", "locales");
  if (existsSync(localeDir)) {
    for (const f of readdirSync(localeDir).sort()) {
      if (!f.endsWith(".json")) continue;
      const data = readJsonSafe(join(localeDir, f));
      if (data) locales.push({ code: f.replace(/\.json$/, ""),
        keys: countKeys(data) });
    }
  }
  let changelogText: string | undefined;
  const readme = join(rootDir, "README.md");
  if (existsSync(readme)) {
    try { changelogText = readFileSync(readme, "utf8").slice(0, 200_000); }
    catch { changelogText = undefined; }
  }
  const settings: LiveSettings = {
    authHashSet: present(cfg.authHash),
    vaultKeyCount,
    rootAccess: bool(cfg.rootAccess),
    skillsEnabled: bool(cfg.skillsEnabled),
    autoMcpEnabled: bool(cfg.autoMcpEnabled),
    spendCapUsd: typeof cfg.spendCapUsd === "number" ? cfg.spendCapUsd : null,
    dailyCostLimitEnabled: bool(cfg.dailyCostLimitEnabled),
  };
  return {
    version, hasApiKey,
    telegramConfigured: present(vault.telegramToken),
    modules, routes, locales, settings, lockdown, changelogText,
    threatSignals: {
      rootAccess: settings.rootAccess,
      autoMcpEnabled: settings.autoMcpEnabled,
      vaultUsed: vaultKeyCount > 0,
      backupAgeDays,
      spendCapUsd: settings.spendCapUsd,
      lockdown,
    },
    quickStart: {
      installed: modules.length > 0,
      wizardDone: wizard.done === true ? true
        : wizard.done === false ? false : undefined,
      hasApiKey,
      backupDone: backupAgeDays === null ? undefined : true,
      version,
    },
  };
}

// --- magyar parancsok --------------------------------------------------------------
export interface Round502dContext {
  rootDir?: string; version?: string; host?: string; port?: number;
  hasApiKey?: boolean; lockdown?: boolean;
  quickStart?: QuickStartState; modules?: ModuleInfo[];
  threatSignals?: ThreatSignals; settings?: LiveSettings;
  routes?: ApiRoute[]; routesSource?: string; changelogText?: string;
  comparison?: ComparisonRow[]; comparisonText?: string; otherName?: string;
  translators?: TranslatorCredit[]; locales?: LocaleStat[];
  feedbackState?: FeedbackState; feedbackPayload?: string;
  proposals?: ProposalLike[]; usabilityResults?: UsabilityResult[];
  prChecks?: Record<string, boolean | undefined>; hardware?: string;
  devGuideText?: string;
}
export function handleRound502d(text: string,
    ctx: Round502dContext = {}): string | null {
  const raw = String(text ?? "").trim();
  const t = normalize502d(raw);
  if (!t) return null;
  const liveCtx = ctx.rootDir ? collectLiveContext(ctx.rootDir) : null;
  const version = ctx.version ?? liveCtx?.version;
  const hasApiKey = ctx.hasApiKey ?? liveCtx?.hasApiKey ?? false;

  if (/502d|461.?480.*(elo|státusz|statusz)|elo.*461/.test(t) ||
      /^javaslat.*(461|502d)/.test(t))
    return proposals502dSummary().text;
  if (/roadmap.*(allapot|osszesito|500)|500.*(roadmap|státusz|statusz)/.test(t))
    return roadmapFromProposals(ctx.proposals).text;
  if (/gyorsinditas.*(ellenorzo|allapot|checklist)|ellenorzo lista.*(pi|gyorsinditas)/.test(t))
    return quickStartChecklist({ ...(liveCtx?.quickStart ?? {}),
      ...(ctx.quickStart ?? {}), host: ctx.host, port: ctx.port,
      version }).text;
  if (/architektura.*(modul|leiras)|modulokbol.*architektura/.test(t))
    return architectureFromModules(
      ctx.modules ?? (liveCtx?.modules.length ? liveCtx.modules : undefined)).text;
  if (/fenyegetesmodell.*(pontoz|elo|kockazat)|kockazati pontozas/.test(t))
    return threatRiskScoring(ctx.threatSignals ?? liveCtx?.threatSignals ?? {}).text;
  if (/utmutato keres|keress utmutatot|magyar utmutato/.test(t)) {
    const q = raw.replace(/^.*?útmutató\s*(kereső|keresés)?[:\s]*/i, "")
      .replace(/^.*?utmutato\s*(kereso|kereses)?[:\s]*/i, "").trim();
    return guideSearch(q || raw).text;
  }
  if (/kemenyites.*(ertekel|beallitas|elo)|beallitasokbol.*kemenyites/.test(t))
    return hardeningFromSettings(ctx.settings ?? liveCtx?.settings ?? {}).text;
  if (/api doksi|api dokumentacio.*(vegpont|elo)/.test(t)) {
    const parsed: ApiRoute[] = [];
    for (const m of raw.matchAll(/\b(GET|POST|PUT|PATCH|DELETE)\s+(\/\S+)/gi))
      parsed.push({ method: m[1] ?? "GET", path: m[2] ?? "/" });
    const routes = ctx.routes ?? (ctx.routesSource
      ? extractRoutes(ctx.routesSource)
      : parsed.length ? parsed : liveCtx?.routes ?? []);
    if (!routes.length)
      return "API doksihoz végpontlista kell, pl.: „api doksi GET /api/status " +
        "POST /api/lockdown”, vagy add meg a projektmappát (rootDir).";
    const r = apiDocsFromRoutes(routes);
    const extra = [...r.problems.map((p) => `Probléma: ${p}`),
      ...r.warnings.slice(0, 10).map((w) => `Figyelmeztetés: ${w}`)];
    return r.markdown + (extra.length ? `\n\n${bullets(extra)}` : "");
  }
  if (/(skill|mcp) utmutato ellenorzo|utmutato ellenorzes (skill|mcp)/.test(t))
    return devGuideCheck(t.includes("mcp") ? "mcp" : "skill",
      ctx.devGuideText).text;
  if (/changelog ellenorzo|ellenorizd a changelog/.test(t)) {
    const body = ctx.changelogText ?? liveCtx?.changelogText;
    if (!body) {
      const after = raw.split(/[:\n]/).slice(1).join("\n").trim();
      if (!after)
        return "Changelog ellenőrzéshez add meg a szöveget kettőspont után, " +
          "vagy a projektmappát (rootDir), ahonnan a README-t olvasom.";
      return changelogCheck(after).text;
    }
    return changelogCheck(body).text;
  }
  if (/tamogatasi szabaly elo|sebezhetoseg szabaly elo/.test(t))
    return supportPolicyLive(version).text;
  if (/issue sablon kitoltve|kitoltott issue/.test(t))
    return issueTemplateFilled(
      /feature|funkcio/.test(t) ? "feature" : /kerdes/.test(t) ? "question" : "bug",
      { version, hardware: ctx.hardware }).markdown;
  if (/pr sablon kitoltve|kitoltott pr/.test(t))
    return prTemplateFilled(ctx.prChecks ?? {}).markdown;
  if (/kozremukodes.*(nyitott|elo)|kezdo.*nyitott tetelek/.test(t))
    return contributorPathLive(ctx.proposals ?? allProposals500()).text;
  if (/demomod allapotgep|demomod elo|demo allapot/.test(t))
    return demoModeLive(hasApiKey, ctx.lockdown ?? liveCtx?.lockdown ?? false).text;
  if (/ketnyelvu.*ellenorzo|kiadasi jegyzet ellenorzes/.test(t)) {
    const body = ctx.changelogText;
    if (!body)
      return "Kétnyelvű ellenőrzéshez a jegyzet szövege kell " +
        "(## Magyar és ## English szakaszokkal).";
    return bilingualCheck(body).text;
  }
  if (/^(gyik|faq)\b/.test(t) || /gyik keres/.test(t)) {
    const q = raw.replace(/^(gyik|faq)[:\s]*/i, "").trim();
    return faqSearchSynonyms(q || raw).text;
  }
  if (/osszehasonlito tabla|osszehasonlitas/.test(t)) {
    if (ctx.comparisonText)
      return comparisonFromText(ctx.comparisonText, ctx.otherName).markdown;
    if (ctx.comparison?.length)
      return comparisonTable(ctx.comparison, ctx.otherName).markdown;
    const after = raw.split(/[:\n]/).slice(1).join("\n").trim();
    return comparisonFromText(after, ctx.otherName).markdown;
  }
  if (/visszajelzes kapu|opt-in visszajelzes|visszajelzes allapot/.test(t))
    return feedbackGate(ctx.feedbackState ?? initialFeedbackState(),
      "send", ctx.feedbackPayload).text;
  if (/forditoi elismeres|forditok listaja/.test(t))
    return translatorCreditsLive(
      ctx.locales ?? liveCtx?.locales ?? [], ctx.translators ?? []).text;
  if (/hasznalhatosagi teszt|usability/.test(t))
    return usabilityLive(ctx.usabilityResults ?? []).text;
  return null;
}
