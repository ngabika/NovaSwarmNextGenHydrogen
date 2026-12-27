// NovaSwarm 0.9.29 (501b csomag): 424–440 planned/partial tételek élő magja
// (434/435 már implemented, ezért nincsenek itt). Magyar hang/i18n és
// akadálymentesség tiszta függvényekkel: nincs I/O, nincs hálózat, a tároló
// és az élő motor mindig bemenet. Őszinte kapuk: élő hangmotor, UI-bekötés
// vagy közzététel nélkül semmi nem állítja magáról, hogy élőben igazolt.

/** Ékezetfüggetlen normalizálás parancs- és szövegillesztéshez. */
export function normalizeHu501b(s: string): string {
  return String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

const clampPct = (n: number): number =>
  Math.max(0, Math.min(100, Math.round(n * 10) / 10));

/* ------------------------------------------------------------------ */
/* 424: magyar hangfelismerés/felolvasás teszt-terv + eredményértékelő */
/* ------------------------------------------------------------------ */

export interface HuVoiceCase {
  id: string;
  kind: "stt" | "tts";
  text: string; // kimondandó (stt) vagy felolvasandó (tts) magyar szöveg
  mustContain?: string[]; // átiratban elvárt kulcsszavak/részletek
  note: string;
}

export const HU_VOICE_TEST_PLAN: HuVoiceCase[] = [
  { id: "stt-udvozles", kind: "stt", text: "Szia, kapcsold fel a villanyt a nappaliban!",
    mustContain: ["villanyt", "nappaliban"], note: "alap parancs, tárgyrag" },
  { id: "stt-ekezet", kind: "stt", text: "Őszi űrhajó érkezik ősszel.",
    mustContain: ["ő", "ű"], note: "ő/ű hosszú ékezetek felismerése" },
  { id: "stt-szam", kind: "stt", text: "Állítsd a fűtést huszonegy és fél fokra!",
    mustContain: ["huszonegy", "fokra"], note: "számnév és tizedes kifejezés" },
  { id: "stt-datum", kind: "stt", text: "Emlékeztess holnap reggel hét órakor!",
    mustContain: ["holnap", "hét órakor"], note: "időpont-kifejezés" },
  { id: "stt-nev", kind: "stt", text: "Üzenj Gábornak, hogy késni fogok.",
    mustContain: ["gábornak"], note: "tulajdonnév ragozva" },
  { id: "tts-udvozles", kind: "tts", text: "Jó reggelt! Ma huszonkét fok várható.",
    note: "felolvasás érthetősége, számnév kiejtése" },
  { id: "tts-ekezet", kind: "tts", text: "Az őszinte űrlap kitöltése kötelező.",
    note: "ő/ű kiejtés felolvasásban" },
  { id: "tts-osszeg", kind: "tts", text: "A számla összege tizenkétezer-ötszáz forint.",
    note: "pénzösszeg felolvasása" },
];

export interface HuVoiceResult {
  caseId: string;
  transcript?: string; // stt: felismert szöveg
  ok?: boolean; // tts: emberi/motoros megfelelés jelzése
  latencyMs?: number;
  error?: string;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 },
    (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
}

/** 0..1 hasonlóság ékezet-/írásjel-függetlenül (1 = azonos). */
export function textSimilarity(a: string, b: string): number {
  const x = normalizeHu501b(a).replace(/[^a-z0-9 ]/g, "");
  const y = normalizeHu501b(b).replace(/[^a-z0-9 ]/g, "");
  if (!x && !y) return 1;
  if (!x || !y) return 0;
  return Math.round((1 - levenshtein(x, y) / Math.max(x.length, y.length)) * 1000) / 1000;
}

export function evaluateHuVoiceResults(
  results: HuVoiceResult[],
  opts: { liveEngine?: boolean; plan?: HuVoiceCase[]; minSimilarity?: number } = {},
): {
  total: number; passed: number; failed: number; missing: string[];
  passRatePct: number; live: boolean; gate: string; verdict: string;
  cases: { id: string; kind: string; status: "pass" | "fail" | "missing";
    similarity: number | null; issues: string[] }[];
} {
  const plan = opts.plan ?? HU_VOICE_TEST_PLAN;
  const minSim = opts.minSimilarity ?? 0.8;
  const byId = new Map(results.map((r) => [r.caseId, r]));
  const cases = plan.map((c) => {
    const r = byId.get(c.id);
    if (!r) return { id: c.id, kind: c.kind, status: "missing" as const,
      similarity: null, issues: ["nincs eredmény ehhez az esethez"] };
    const issues: string[] = [];
    let similarity: number | null = null;
    let pass = false;
    if (r.error) issues.push(`motorhiba: ${r.error}`);
    else if (c.kind === "stt") {
      const tr = String(r.transcript ?? "");
      similarity = textSimilarity(tr, c.text);
      const missingKw = (c.mustContain ?? []).filter((k) =>
        !normalizeHu501b(tr).includes(normalizeHu501b(k)));
      if (missingKw.length) issues.push(`hiányzó kulcsszó: ${missingKw.join(", ")}`);
      if (similarity < minSim)
        issues.push(`hasonlóság ${similarity} < ${minSim}`);
      pass = missingKw.length === 0 && similarity >= minSim;
    } else {
      pass = r.ok === true;
      if (!pass) issues.push("felolvasás nem felelt meg (ok != true)");
    }
    if ((r.latencyMs ?? 0) > 3000)
      issues.push(`lassú válasz: ${r.latencyMs} ms (>3000)`);
    return { id: c.id, kind: c.kind,
      status: pass ? "pass" as const : "fail" as const, similarity, issues };
  });
  const passed = cases.filter((c) => c.status === "pass").length;
  const missing = cases.filter((c) => c.status === "missing").map((c) => c.id);
  const failed = cases.length - passed - missing.length;
  const live = opts.liveEngine === true;
  const gate = live ? "élő motor eredménye" :
    "élő hang kapu: nincs élő motorjelzés, ez csak terv/szimulált eredmény";
  const verdict = !live
    ? "nem élő: élő magyar hangmotorral újra kell futtatni az igazoláshoz"
    : missing.length ? `hiányos: ${missing.length} eset eredmény nélkül`
    : failed ? `élőben nem felelt meg: ${failed} eset bukott`
    : "élőben minden eset megfelelt";
  return { total: cases.length, passed, failed, missing,
    passRatePct: cases.length ? clampPct((passed / cases.length) * 100) : 0,
    live, gate, verdict, cases };
}

/* ------------------------------------------------------------------ */
/* 425: magyar terminológiai szójegyzék + ellenőrző                    */
/* ------------------------------------------------------------------ */

export interface GlossaryEntry {
  preferred: string; // ajánlott magyar kifejezés
  avoid: string[]; // kerülendő alakok (anglicizmus, következetlenség)
  note?: string;
}

export const HU_GLOSSARY: GlossaryEntry[] = [
  { preferred: "irányítópult", avoid: ["dashboard"] },
  { preferred: "beállítások", avoid: ["settings"] },
  { preferred: "bejelentkezés", avoid: ["login", "beloginolás"] },
  { preferred: "kijelentkezés", avoid: ["logout", "kiloginolás"] },
  { preferred: "biztonsági mentés", avoid: ["backup"] },
  { preferred: "frissítés", avoid: ["update", "updatelés"] },
  { preferred: "letöltés", avoid: ["download", "downloadolás"] },
  { preferred: "feltöltés", avoid: ["upload", "uploadolás"] },
  { preferred: "felhasználó", avoid: ["user"] },
  { preferred: "jelszó", avoid: ["password"] },
  { preferred: "fájl", avoid: ["file"] },
  { preferred: "mappa", avoid: ["folder"] },
  { preferred: "keresés", avoid: ["search"] },
  { preferred: "kattints", avoid: ["klikkelj", "clickelj"] },
  { preferred: "csevegés", avoid: ["chatelés"] },
  { preferred: "hibaüzenet", avoid: ["error message", "errormessage"] },
  { preferred: "értesítés", avoid: ["notification"] },
  { preferred: "ütemezés", avoid: ["scheduling", "schedule"] },
];

const escapeRe = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function validateGlossary(glossary: GlossaryEntry[] = HU_GLOSSARY): {
  ok: boolean; issues: string[];
} {
  const issues: string[] = [];
  const seen = new Set<string>();
  for (const e of glossary) {
    const pref = normalizeHu501b(e.preferred);
    if (!pref) issues.push("üres ajánlott kifejezés");
    if (seen.has(pref)) issues.push(`duplikált ajánlott kifejezés: ${e.preferred}`);
    seen.add(pref);
    for (const a of e.avoid) {
      if (!normalizeHu501b(a)) issues.push(`üres kerülendő alak: ${e.preferred}`);
      if (normalizeHu501b(a) === pref)
        issues.push(`kerülő alak azonos az ajánlottal: ${e.preferred}`);
    }
  }
  return { ok: issues.length === 0, issues };
}

export function checkTerminology(text: string,
    glossary: GlossaryEntry[] = HU_GLOSSARY): {
  ok: boolean; total: number;
  findings: { found: string; preferred: string; count: number }[];
} {
  const src = String(text ?? "");
  const findings: { found: string; preferred: string; count: number }[] = [];
  for (const e of glossary) {
    for (const avoid of e.avoid) {
      const re = new RegExp(
        `(?<![\\p{L}\\p{N}])${escapeRe(avoid)}(?![\\p{L}\\p{N}])`, "giu");
      const count = [...src.matchAll(re)].length;
      if (count > 0) findings.push({ found: avoid, preferred: e.preferred, count });
    }
  }
  const total = findings.reduce((s, f) => s + f.count, 0);
  return { ok: total === 0, total, findings };
}

/* ------------------------------------------------------------------ */
/* 426: pszeudolokalizáció generátor + teszt                           */
/* ------------------------------------------------------------------ */

const ACCENT_MAP: Record<string, string> = {
  a: "á", e: "é", i: "í", o: "ó", u: "ú", A: "Á", E: "É", I: "Í",
  O: "Ó", U: "Ú", c: "ç", n: "ñ", s: "š", z: "ž",
};
const PLACEHOLDER_RE = /\{\{?\w+\}?\}|%\d*\$?[sdif]|<[^>]+>/g;

/**
 * Pszeudolokalizált szöveg: ékezetesítés + ~35% bővítés + [!! … !!] keret.
 * A helyőrzők ({name}, %s, <b>) változatlanok maradnak.
 */
export function pseudolocalize(text: string,
    opts: { expandPct?: number; frame?: boolean } = {}): string {
  const src = String(text ?? "");
  if (!src.trim()) return src;
  const expandPct = opts.expandPct ?? 35;
  const parts = src.split(PLACEHOLDER_RE);
  const holders = src.match(PLACEHOLDER_RE) ?? [];
  let out = "";
  parts.forEach((part, i) => {
    out += [...part].map((ch) => ACCENT_MAP[ch] ?? ch).join("");
    if (i < holders.length) out += holders[i];
  });
  const pad = "~".repeat(Math.ceil(src.length * (expandPct / 100)));
  const body = pad ? `${out} ${pad}` : out;
  return opts.frame === false ? body : `[!! ${body} !!]`;
}

export function pseudolocalizeBundle(
    bundle: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(bundle).map(([k, v]) => [k, pseudolocalize(v)]));
}

export function testPseudoLocalization(bundle: Record<string, string>,
    opts: { maxLength?: number } = {}): {
  ok: boolean; total: number;
  entries: { key: string; source: string; pseudo: string;
    expansionRatio: number; issues: string[] }[];
} {
  const entries = Object.entries(bundle).map(([key, source]) => {
    const pseudo = pseudolocalize(source);
    const issues: string[] = [];
    const srcHolders = source.match(PLACEHOLDER_RE) ?? [];
    const pseudoHolders = pseudo.match(PLACEHOLDER_RE) ?? [];
    if (srcHolders.join("|") !== pseudoHolders.join("|"))
      issues.push("helyőrző sérült a pszeudolokalizációban");
    if (source.trim() && pseudo === source)
      issues.push("pszeudó szöveg azonos a forrással (nem fordítható?)");
    if (opts.maxLength && pseudo.length > opts.maxLength)
      issues.push(`túlcsordulás-kockázat: ${pseudo.length} > ${opts.maxLength} karakter`);
    const expansionRatio = source.length
      ? Math.round((pseudo.length / source.length) * 100) / 100 : 1;
    if (source.length >= 10 && expansionRatio < 1.2)
      issues.push(`kevés bővítés (${expansionRatio}×), hosszú fordítás kilóghat`);
    return { key, source, pseudo, expansionRatio, issues };
  });
  return { ok: entries.every((e) => e.issues.length === 0),
    total: entries.length, entries };
}

/* ------------------------------------------------------------------ */
/* 427: RTL logikai CSS ellenőrző / átalakító                          */
/* ------------------------------------------------------------------ */

const PHYSICAL_PROPS: Record<string, string> = {
  "border-top-left-radius": "border-start-start-radius",
  "border-top-right-radius": "border-start-end-radius",
  "border-bottom-left-radius": "border-end-start-radius",
  "border-bottom-right-radius": "border-end-end-radius",
  "margin-left": "margin-inline-start",
  "margin-right": "margin-inline-end",
  "padding-left": "padding-inline-start",
  "padding-right": "padding-inline-end",
  "border-left-width": "border-inline-start-width",
  "border-right-width": "border-inline-end-width",
  "border-left-style": "border-inline-start-style",
  "border-right-style": "border-inline-end-style",
  "border-left-color": "border-inline-start-color",
  "border-right-color": "border-inline-end-color",
  "border-left": "border-inline-start",
  "border-right": "border-inline-end",
  "left": "inset-inline-start",
  "right": "inset-inline-end",
};
const PHYSICAL_VALUES: Record<string, Record<string, string>> = {
  "text-align": { left: "start", right: "end" },
  "float": { left: "inline-start", right: "inline-end" },
  "clear": { left: "inline-start", right: "inline-end" },
};

export function checkLogicalCss(css: string): {
  ok: boolean; scorePct: number;
  findings: { property: string; suggestion: string; line: number }[];
} {
  const findings: { property: string; suggestion: string; line: number }[] = [];
  String(css ?? "").split("\n").forEach((line, idx) => {
    for (const [prop, suggestion] of Object.entries(PHYSICAL_PROPS)) {
      if (new RegExp(`(?<![-\\w])${escapeRe(prop)}\\s*:`, "i").test(line))
        findings.push({ property: prop, suggestion, line: idx + 1 });
    }
    for (const [prop, values] of Object.entries(PHYSICAL_VALUES)) {
      for (const [value, suggestion] of Object.entries(values)) {
        if (new RegExp(`${prop}\\s*:\\s*${value}\\b`, "i").test(line))
          findings.push({ property: `${prop}: ${value}`,
            suggestion: `${prop}: ${suggestion}`, line: idx + 1 });
      }
    }
    if (/direction\s*:\s*(ltr|rtl)\b/i.test(line))
      findings.push({ property: "direction (rögzített)",
        suggestion: "dir attribútum / logikai tulajdonságok", line: idx + 1 });
  });
  return { ok: findings.length === 0,
    scorePct: clampPct(100 - findings.length * 10), findings };
}

/** Fizikai CSS-tulajdonságokat logikaira cserél (RTL-biztos). */
export function convertToLogicalCss(css: string): string {
  let out = String(css ?? "");
  const props = Object.entries(PHYSICAL_PROPS)
    .sort((a, b) => b[0].length - a[0].length);
  for (const [prop, suggestion] of props) {
    out = out.replace(
      new RegExp(`(?<![-\\w])${escapeRe(prop)}(\\s*:)`, "gi"),
      `${suggestion}$1`);
  }
  for (const [prop, values] of Object.entries(PHYSICAL_VALUES)) {
    for (const [value, suggestion] of Object.entries(values)) {
      out = out.replace(
        new RegExp(`(${prop}\\s*:\\s*)${value}\\b`, "gi"), `$1${suggestion}`);
    }
  }
  return out;
}

export function rtlReadiness(css: string, html = ""): {
  ready: boolean; scorePct: number; issues: string[];
} {
  const check = checkLogicalCss(css);
  const issues = check.findings.map(
    (f) => `${f.property} → ${f.suggestion} (${f.line}. sor)`);
  if (html && !/\bdir\s*=\s*["'](rtl|auto)["']/i.test(html))
    issues.push("hiányzik a dir=\"rtl\"/\"auto\" a HTML-ből");
  if (html && !/\blang\s*=/i.test(html))
    issues.push("hiányzik a lang attribútum a HTML-ből");
  return { ready: issues.length === 0,
    scorePct: clampPct(100 - issues.length * 10), issues };
}

/* ------------------------------------------------------------------ */
/* 428: billentyűzetes kezelhetőség audit (bemenetből)                 */
/* ------------------------------------------------------------------ */

export interface FocusElement {
  id: string;
  tag: string;
  tabindex?: number | null;
  href?: string;
  type?: string;
  role?: string;
  label?: string;
  disabled?: boolean;
  hidden?: boolean;
  clickable?: boolean; // kattintáskezelője van
  keyboardHandler?: boolean; // Enter/Space kezelője van
  contenteditable?: boolean;
}

const NATURALLY_FOCUSABLE = new Set(
  ["button", "input", "select", "textarea", "summary"]);

export function isFocusable(el: FocusElement): boolean {
  if (el.disabled || el.hidden) return false;
  if (el.tag === "input" && (el.type ?? "").toLowerCase() === "hidden")
    return false;
  if (el.tabindex !== undefined && el.tabindex !== null)
    return el.tabindex >= 0;
  if (el.tag === "a") return Boolean(el.href);
  if (el.contenteditable) return true;
  return NATURALLY_FOCUSABLE.has(el.tag.toLowerCase());
}

export function auditKeyboard(elements: FocusElement[]): {
  ok: boolean; scorePct: number; focusOrder: string[];
  issues: { id: string; severity: "error" | "warning"; code: string;
    message: string }[];
} {
  const issues: { id: string; severity: "error" | "warning";
    code: string; message: string }[] = [];
  elements.forEach((el) => {
    const tag = el.tag.toLowerCase();
    const interactive = el.clickable || NATURALLY_FOCUSABLE.has(tag) ||
      (tag === "a" && Boolean(el.href)) || Boolean(el.role);
    if ((el.tabindex ?? 0) > 0)
      issues.push({ id: el.id, severity: "warning", code: "positive-tabindex",
        message: `pozitív tabindex (${el.tabindex}) felborítja a természetes sorrendet` });
    if (el.hidden && (el.tabindex ?? -1) >= 0)
      issues.push({ id: el.id, severity: "warning", code: "hidden-focusable",
        message: "rejtett elem fókuszálhatónak jelölve" });
    if (el.clickable && !isFocusable(el) && !el.disabled)
      issues.push({ id: el.id, severity: "error", code: "click-only",
        message: "csak kattintással érhető el, billentyűzettel nem fókuszálható" });
    if (el.clickable && !NATURALLY_FOCUSABLE.has(tag) && tag !== "a" &&
        !el.keyboardHandler && !el.disabled)
      issues.push({ id: el.id, severity: "error", code: "no-key-handler",
        message: "nem natív vezérlő Enter/Space kezelő nélkül" });
    if (el.role === "button" && !isFocusable(el) && !el.disabled)
      issues.push({ id: el.id, severity: "error", code: "role-not-focusable",
        message: "role=\"button\" fókuszálhatóság nélkül" });
    if (interactive && isFocusable(el) && !String(el.label ?? "").trim())
      issues.push({ id: el.id, severity: "warning", code: "no-label",
        message: "fókuszálható elem felirat/címke nélkül" });
    if (tag === "a" && !el.href && el.clickable)
      issues.push({ id: el.id, severity: "warning", code: "a-without-href",
        message: "href nélküli <a> kattintáskezelővel; <button> való ide" });
  });
  const focusable = elements
    .map((el, index) => ({ el, index }))
    .filter(({ el }) => isFocusable(el));
  const positive = focusable.filter(({ el }) => (el.tabindex ?? 0) > 0)
    .sort((a, b) => (a.el.tabindex ?? 0) - (b.el.tabindex ?? 0) ||
      a.index - b.index);
  const natural = focusable.filter(({ el }) => (el.tabindex ?? 0) <= 0);
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;
  return { ok: errors === 0,
    scorePct: clampPct(100 - errors * 20 - warnings * 5),
    focusOrder: [...positive, ...natural].map(({ el }) => el.id), issues };
}

/* ------------------------------------------------------------------ */
/* 429: képernyőolvasó / ARIA ellenőrző HTML stringből                 */
/* ------------------------------------------------------------------ */

export interface HtmlElement {
  tag: string;
  attrs: Record<string, string>;
  index: number;
  innerText: string;
}

export function parseHtmlElements(html: string): HtmlElement[] {
  const src = String(html ?? "");
  const out: HtmlElement[] = [];
  const tagRe = /<([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>/g;
  let m: RegExpExecArray | null;
  let index = 0;
  while ((m = tagRe.exec(src)) !== null) {
    const tag = (m[1] ?? "").toLowerCase();
    const attrs: Record<string, string> = {};
    const attrRe = /([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let a: RegExpExecArray | null;
    while ((a = attrRe.exec(m[2] ?? "")) !== null) {
      if (a[1]) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? "";
    }
    let innerText = "";
    if (m[3] !== "/") {
      const close = src.toLowerCase().indexOf(`</${tag}>`, tagRe.lastIndex);
      if (close >= 0)
        innerText = src.slice(tagRe.lastIndex, close)
          .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    }
    out.push({ tag, attrs, index: index++, innerText });
  }
  return out;
}

const KNOWN_ROLES = new Set(["button", "link", "navigation", "main", "banner",
  "contentinfo", "complementary", "region", "dialog", "alertdialog", "alert",
  "status", "log", "tab", "tablist", "tabpanel", "menu", "menuitem", "list",
  "listitem", "heading", "img", "presentation", "none", "form", "search",
  "checkbox", "radio", "switch", "textbox", "combobox", "option", "slider",
  "progressbar", "tooltip", "toolbar", "tree", "grid", "table", "row", "cell"]);
const KNOWN_ARIA = new Set(["aria-label", "aria-labelledby", "aria-describedby",
  "aria-hidden", "aria-live", "aria-atomic", "aria-expanded", "aria-controls",
  "aria-current", "aria-disabled", "aria-checked", "aria-selected",
  "aria-pressed", "aria-haspopup", "aria-modal", "aria-required",
  "aria-invalid", "aria-errormessage", "aria-placeholder", "aria-valuenow",
  "aria-valuemin", "aria-valuemax", "aria-orientation", "aria-sort"]);

export function auditAria(html: string): {
  ok: boolean; scorePct: number; elements: number;
  issues: { severity: "error" | "warning"; code: string; tag: string;
    message: string }[];
} {
  const els = parseHtmlElements(html);
  const issues: { severity: "error" | "warning"; code: string; tag: string;
    message: string }[] = [];
  const add = (severity: "error" | "warning", code: string, tag: string,
    message: string): void => { issues.push({ severity, code, tag, message }); };
  const ids = new Map<string, number>();
  for (const el of els)
    if (el.attrs.id) ids.set(el.attrs.id, (ids.get(el.attrs.id) ?? 0) + 1);
  for (const [id, n] of ids)
    if (n > 1) add("error", "duplicate-id", "*",
      `duplikált id: "${id}" (${n}×), az aria hivatkozások bizonytalanok`);
  const labelFor = new Set(els.filter((e) => e.tag === "label" && e.attrs.for)
    .map((e) => e.attrs.for ?? ""));
  const accessibleName = (el: HtmlElement): string =>
    (el.attrs["aria-label"] ?? el.innerText ?? "").trim() ||
    (el.attrs["aria-labelledby"] ? "labelledby" : "") ||
    (el.attrs.title ?? "").trim();
  let lastHeading = 0;
  let h1Count = 0;
  for (const el of els) {
    const at = el.attrs;
    if (el.tag === "html" && !at.lang)
      add("warning", "no-lang", el.tag, "hiányzik a lang attribútum");
    if (el.tag === "img" && at.alt === undefined)
      add("error", "img-no-alt", el.tag, "kép alt szöveg nélkül");
    if ((el.tag === "button" || (el.tag === "a" && at.href !== undefined)) &&
        !accessibleName(el))
      add("error", "no-accessible-name", el.tag,
        `<${el.tag}> hozzáférhető név nélkül (szöveg/aria-label)`);
    if (el.tag === "a" && at.href !== undefined &&
        /^(kattints ide|ide|link|tovább)$/i.test(el.innerText))
      add("warning", "vague-link-text", el.tag,
        `homályos linkszöveg: "${el.innerText}"`);
    if (["input", "select", "textarea"].includes(el.tag)) {
      const type = (at.type ?? "text").toLowerCase();
      if (!["hidden", "submit", "button", "reset", "image"].includes(type)) {
        const labelled = Boolean(at["aria-label"] || at["aria-labelledby"] ||
          (at.id && labelFor.has(at.id)));
        if (!labelled)
          add("error", "input-no-label", el.tag,
            at.placeholder
              ? "beviteli mező csak placeholderrel, címke nélkül"
              : "beviteli mező címke nélkül (label/aria-label)");
      }
    }
    if (at.role && !KNOWN_ROLES.has(at.role.toLowerCase()))
      add("error", "unknown-role", el.tag, `ismeretlen role: "${at.role}"`);
    for (const name of Object.keys(at)) {
      if (name.startsWith("aria-") && !KNOWN_ARIA.has(name))
        add("warning", "unknown-aria", el.tag,
          `ismeretlen/gépelt aria attribútum: ${name}`);
    }
    for (const ref of ["aria-labelledby", "aria-describedby"]) {
      for (const id of (at[ref] ?? "").split(/\s+/).filter(Boolean))
        if (!ids.has(id))
          add("error", "broken-aria-ref", el.tag,
            `${ref} nem létező id-re mutat: "${id}"`);
    }
    const tabindex = at.tabindex !== undefined ? Number(at.tabindex) : null;
    if (tabindex !== null && tabindex > 0)
      add("warning", "positive-tabindex", el.tag,
        `pozitív tabindex (${tabindex})`);
    if (at["aria-hidden"] === "true" &&
        (tabindex !== null && tabindex >= 0 || el.tag === "button" ||
         (el.tag === "a" && at.href !== undefined)))
      add("error", "aria-hidden-focusable", el.tag,
        "aria-hidden elem fókuszálható marad");
    if (at.onclick !== undefined && !["button", "a", "input"].includes(el.tag) &&
        !at.role)
      add("error", "click-no-role", el.tag,
        `kattintható <${el.tag}> role és billentyűzetes kezelés nélkül`);
    const heading = /^h([1-6])$/.exec(el.tag);
    if (heading) {
      const level = Number(heading[1]);
      if (level === 1) h1Count++;
      if (lastHeading && level > lastHeading + 1)
        add("warning", "heading-skip", el.tag,
          `címsorszint ugrik: h${lastHeading} → h${level}`);
      if (!el.innerText)
        add("warning", "empty-heading", el.tag, "üres címsor");
      lastHeading = level;
    }
  }
  if (h1Count > 1)
    add("warning", "multiple-h1", "h1", `${h1Count} db h1 címsor`);
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;
  return { ok: errors === 0,
    scorePct: clampPct(100 - errors * 15 - warnings * 5),
    elements: els.length, issues };
}

/* ------------------------------------------------------------------ */
/* 430: WCAG kontraszt számító AA/AAA                                  */
/* ------------------------------------------------------------------ */

export interface Rgb { r: number; g: number; b: number }

const NAMED_COLORS: Record<string, Rgb> = {
  black: { r: 0, g: 0, b: 0 }, white: { r: 255, g: 255, b: 255 },
  red: { r: 255, g: 0, b: 0 }, green: { r: 0, g: 128, b: 0 },
  blue: { r: 0, g: 0, b: 255 }, gray: { r: 128, g: 128, b: 128 },
  grey: { r: 128, g: 128, b: 128 }, yellow: { r: 255, g: 255, b: 0 },
};

export function parseColor(input: string): Rgb | null {
  const s = String(input ?? "").trim().toLowerCase();
  if (NAMED_COLORS[s]) return { ...NAMED_COLORS[s] };
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (hex) {
    let h = hex[1] ?? "";
    if (h.length === 3) h = [...h].map((c) => c + c).join("");
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16) };
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(s);
  if (rgb) {
    const [r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    if ([r, g, b].every((v) => v >= 0 && v <= 255)) return { r, g, b };
  }
  return null;
}

export function relativeLuminance(c: Rgb): number {
  const f = (v: number): number => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}

export function contrastRatio(fg: string, bg: string): number {
  const a = parseColor(fg);
  const b = parseColor(bg);
  if (!a || !b)
    throw new Error(`ismeretlen szín: ${!a ? fg : bg} (#rgb, #rrggbb vagy rgb() kell)`);
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)]
    .sort((x, y) => y - x);
  return Math.round(((l1! + 0.05) / (l2! + 0.05)) * 100) / 100;
}

export function wcagContrast(fg: string, bg: string): {
  ratio: number; aaNormal: boolean; aaLarge: boolean;
  aaaNormal: boolean; aaaLarge: boolean; verdict: string;
} {
  const ratio = contrastRatio(fg, bg);
  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3;
  const aaaNormal = ratio >= 7;
  const aaaLarge = ratio >= 4.5;
  const verdict = aaaNormal ? "AAA normál szövegre is megfelel"
    : aaNormal ? "AA normál szövegre megfelel (AAA-hoz kevés)"
    : aaLarge ? "csak nagy szövegre felel meg AA szinten"
    : "nem felel meg: túl alacsony kontraszt";
  return { ratio, aaNormal, aaLarge, aaaNormal, aaaLarge, verdict };
}

/* ------------------------------------------------------------------ */
/* 431: csökkentett mozgás / nagyítás CSS generátor                    */
/* ------------------------------------------------------------------ */

export function reducedMotionCss(opts: {
  zoomPct?: number; selector?: string;
} = {}): string {
  const zoom = Math.max(100, Math.min(200, Math.round(opts.zoomPct ?? 150)));
  const sel = opts.selector ?? ":root";
  return [
    "/* 431: csökkentett mozgás + nagyítható felület (generált) */",
    "@media (prefers-reduced-motion: reduce) {",
    "  *, *::before, *::after {",
    "    animation-duration: 0.01ms !important;",
    "    animation-iteration-count: 1 !important;",
    "    transition-duration: 0.01ms !important;",
    "    scroll-behavior: auto !important;",
    "  }",
    "}",
    `${sel} { font-size: ${zoom}%; }`,
    ":focus-visible { outline: 3px solid currentColor; outline-offset: 2px; }",
  ].join("\n");
}

export function checkReducedMotionCss(css: string): {
  ok: boolean; hasMediaQuery: boolean; disablesAnimation: boolean;
  disablesTransition: boolean; issues: string[];
} {
  const src = String(css ?? "");
  const hasMediaQuery = /@media[^{]*prefers-reduced-motion\s*:\s*reduce/i
    .test(src);
  const disablesAnimation = /animation(-duration)?\s*:\s*(none|0|0\.01ms)/i
    .test(src);
  const disablesTransition = /transition(-duration)?\s*:\s*(none|0|0\.01ms)/i
    .test(src);
  const issues: string[] = [];
  if (!hasMediaQuery) issues.push("hiányzik a prefers-reduced-motion média-lekérdezés");
  if (!disablesAnimation) issues.push("animáció nincs kikapcsolva/lelassítva");
  if (!disablesTransition) issues.push("átmenet (transition) nincs kikapcsolva/lelassítva");
  if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/i.test(src))
    issues.push("nagyítás tiltva (user-scalable/maximum-scale) — WCAG-hiba");
  return { ok: issues.length === 0, hasMediaQuery, disablesAnimation,
    disablesTransition, issues };
}

/* ------------------------------------------------------------------ */
/* 432: érintési célpont ellenőrző (44px)                              */
/* ------------------------------------------------------------------ */

export interface TouchTarget {
  id: string;
  width: number;
  height: number;
  spacing?: number; // távolság a szomszédos célponttól (px)
}

export function auditTouchTargets(targets: TouchTarget[],
    opts: { minPx?: number; minSpacingPx?: number } = {}): {
  ok: boolean; minPx: number; passRatePct: number;
  results: { id: string; width: number; height: number; pass: boolean;
    issues: string[] }[];
} {
  const minPx = opts.minPx ?? 44;
  const minSpacing = opts.minSpacingPx ?? 8;
  const results = targets.map((t) => {
    const issues: string[] = [];
    if (t.width < minPx)
      issues.push(`szélesség ${t.width}px < ${minPx}px (hiány: ${minPx - t.width}px)`);
    if (t.height < minPx)
      issues.push(`magasság ${t.height}px < ${minPx}px (hiány: ${minPx - t.height}px)`);
    if (t.spacing !== undefined && t.spacing < minSpacing)
      issues.push(`túl közel a szomszédhoz: ${t.spacing}px < ${minSpacing}px`);
    return { id: t.id, width: t.width, height: t.height,
      pass: issues.length === 0, issues };
  });
  const passed = results.filter((r) => r.pass).length;
  return { ok: results.every((r) => r.pass), minPx,
    passRatePct: results.length ? clampPct((passed / results.length) * 100) : 100,
    results };
}

export function touchTargetCss(minPx = 44): string {
  const min = Math.max(24, Math.round(minPx));
  return [
    "/* 432: érintési célpont minimum (generált) */",
    "button, a, input, select, textarea, [role=\"button\"] {",
    `  min-width: ${min}px;`,
    `  min-height: ${min}px;`,
    "}",
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* 433: közérthető magyar hibaüzenet térkép + formázó                  */
/* ------------------------------------------------------------------ */

export interface HuErrorInfo {
  code: string;
  title: string;
  message: string;
  action: string;
  retryable: boolean;
}

export const HU_ERROR_MESSAGES: Record<string, HuErrorInfo> = {
  network: { code: "network", title: "Nincs kapcsolat",
    message: "Nem sikerült elérni a szervert. Lehet, hogy megszakadt az internetkapcsolat.",
    action: "Ellenőrizd a kapcsolatot, majd próbáld újra.", retryable: true },
  timeout: { code: "timeout", title: "Túl lassú válasz",
    message: "A szerver nem válaszolt időben.",
    action: "Várj egy kicsit, és próbáld újra.", retryable: true },
  unauthorized: { code: "unauthorized", title: "Bejelentkezés szükséges",
    message: "A munkamenet lejárt, vagy még nem jelentkeztél be.",
    action: "Jelentkezz be újra, utána folytathatod.", retryable: false },
  forbidden: { code: "forbidden", title: "Nincs jogosultság",
    message: "Ehhez a művelethez nincs jogosultságod.",
    action: "Ha szerinted tévedés, szólj a rendszergazdának.", retryable: false },
  not_found: { code: "not_found", title: "Nem található",
    message: "A keresett oldal vagy adat nem létezik (lehet, hogy törölték).",
    action: "Ellenőrizd a címet, vagy lépj vissza a főoldalra.", retryable: false },
  validation: { code: "validation", title: "Hiányos vagy hibás adat",
    message: "Valamelyik mező hiányzik, vagy nem megfelelő formátumú.",
    action: "Nézd át a pirossal jelölt mezőket, és javítsd őket.", retryable: false },
  rate_limit: { code: "rate_limit", title: "Túl sok próbálkozás",
    message: "Rövid idő alatt túl sok kérés érkezett, ezért átmenetileg korlátoztunk.",
    action: "Várj néhány percet, mielőtt újra próbálod.", retryable: true },
  server: { code: "server", title: "Szerverhiba",
    message: "Nálunk történt hiba, nem nálad. A művelet nem fejeződött be.",
    action: "Próbáld újra később; ha marad, jelezd nekünk.", retryable: true },
  offline: { code: "offline", title: "Offline vagy",
    message: "Jelenleg nincs internetkapcsolat, ezért ez a művelet nem végezhető el.",
    action: "Csatlakozz újra, a mentett adatok megmaradnak.", retryable: true },
  file_too_large: { code: "file_too_large", title: "Túl nagy fájl",
    message: "A feltölteni kívánt fájl nagyobb a megengedett méretnél.",
    action: "Válassz kisebb fájlt, vagy tömörítsd össze.", retryable: false },
  invalid_password: { code: "invalid_password", title: "Hibás jelszó",
    message: "A megadott jelszó nem egyezik a fiókhoz tartozóval.",
    action: "Próbáld újra, vagy kérj jelszó-visszaállítást.", retryable: true },
  unknown: { code: "unknown", title: "Váratlan hiba",
    message: "Ismeretlen hiba történt, a művelet nem fejeződött be.",
    action: "Próbáld újra; ha ismétlődik, jelezd a hibát.", retryable: true },
};

export function classifyError(input: string | number): string {
  if (typeof input === "number") {
    if (input === 401) return "unauthorized";
    if (input === 403) return "forbidden";
    if (input === 404) return "not_found";
    if (input === 408 || input === 504) return "timeout";
    if (input === 413) return "file_too_large";
    if (input === 422 || input === 400) return "validation";
    if (input === 429) return "rate_limit";
    if (input >= 500) return "server";
    return "unknown";
  }
  const s = normalizeHu501b(String(input ?? ""));
  if (HU_ERROR_MESSAGES[s]) return s;
  if (/timeout|timed out|etimedout|ido tullepes/.test(s)) return "timeout";
  if (/offline|nincs internet/.test(s)) return "offline";
  if (/network|econnrefused|enotfound|fetch failed|halozat/.test(s))
    return "network";
  if (/unauthorized|401|bejelentkezes szukseges/.test(s)) return "unauthorized";
  if (/forbidden|403|jogosultsag/.test(s)) return "forbidden";
  if (/not found|404|nem talalhato/.test(s)) return "not_found";
  if (/rate limit|429|too many/.test(s)) return "rate_limit";
  if (/too large|413|tul nagy/.test(s)) return "file_too_large";
  if (/password|jelszo/.test(s)) return "invalid_password";
  if (/validation|invalid|ervenytelen/.test(s)) return "validation";
  if (/500|502|503|server error|szerverhiba/.test(s)) return "server";
  return "unknown";
}

function sanitizeDetail(detail: string): string {
  return String(detail ?? "").split("\n")[0]!
    .replace(/\b(password|jelszó|token|secret)\s*[:=]\s*\S+/gi, "$1=[rejtve]")
    .slice(0, 160).trim();
}

export function formatHuError(input: string | number,
    opts: { detail?: string } = {}): HuErrorInfo & { text: string } {
  const code = typeof input === "string" && HU_ERROR_MESSAGES[input]
    ? input : classifyError(input);
  const info = HU_ERROR_MESSAGES[code] ?? HU_ERROR_MESSAGES.unknown!;
  const detail = opts.detail ? sanitizeDetail(opts.detail) : "";
  const text = `⚠️ ${info.title}: ${info.message} ${info.action}` +
    (detail ? ` (Részlet: ${detail})` : "");
  return { ...info, text };
}

/* ------------------------------------------------------------------ */
/* 436: közösségi fordítási folyamat állapotgép                         */
/* ------------------------------------------------------------------ */

export type TranslationState = "draft" | "in_review" | "changes_requested" |
  "approved" | "merged" | "rejected";
export type TranslationEvent = "submit" | "approve" | "request_changes" |
  "resubmit" | "merge" | "reject" | "reopen";
export type TranslationRole = "author" | "translator" | "reviewer" | "maintainer";

const TRANSLATION_FLOW: Record<TranslationState,
  Partial<Record<TranslationEvent, TranslationState>>> = {
  draft: { submit: "in_review" },
  in_review: { approve: "approved", request_changes: "changes_requested",
    reject: "rejected" },
  changes_requested: { resubmit: "in_review", reject: "rejected" },
  approved: { merge: "merged", request_changes: "changes_requested" },
  merged: {},
  rejected: { reopen: "draft" },
};

export const TRANSLATION_STATE_HU: Record<TranslationState, string> = {
  draft: "piszkozat", in_review: "ellenőrzés alatt",
  changes_requested: "javítás kérve", approved: "jóváhagyva",
  merged: "beolvasztva", rejected: "elutasítva",
};

export function transitionTranslation(input: {
  state: TranslationState; event: TranslationEvent;
  role?: TranslationRole; isAuthor?: boolean;
}): { ok: boolean; state: TranslationState; reason: string;
  allowedEvents: TranslationEvent[] } {
  const { state, event } = input;
  const role = input.role ?? "translator";
  const allowedEvents = Object.keys(
    TRANSLATION_FLOW[state] ?? {}) as TranslationEvent[];
  const deny = (reason: string) =>
    ({ ok: false, state, reason, allowedEvents });
  const next = TRANSLATION_FLOW[state]?.[event];
  if (!next)
    return deny(`„${event}” nem végezhető el „${TRANSLATION_STATE_HU[state]}” állapotban`);
  if ((event === "approve" || event === "request_changes" ||
       event === "reject") && role !== "reviewer" && role !== "maintainer")
    return deny("ehhez ellenőr (reviewer) vagy karbantartó szerep kell");
  if (event === "approve" && input.isAuthor)
    return deny("a szerző nem hagyhatja jóvá a saját fordítását");
  if (event === "merge" && role !== "maintainer")
    return deny("beolvasztani csak karbantartó (maintainer) tud");
  if ((event === "submit" || event === "resubmit" || event === "reopen") &&
      role === "reviewer")
    return deny("ellenőr nem küldhet be fordítást szerző helyett");
  return { ok: true, state: next,
    reason: `${TRANSLATION_STATE_HU[state]} → ${TRANSLATION_STATE_HU[next]}`,
    allowedEvents: Object.keys(TRANSLATION_FLOW[next]) as TranslationEvent[] };
}

export function translationProgress(states: TranslationState[]): {
  total: number; counts: Record<TranslationState, number>;
  mergedPct: number; awaitingReview: number;
} {
  const counts: Record<TranslationState, number> = { draft: 0, in_review: 0,
    changes_requested: 0, approved: 0, merged: 0, rejected: 0 };
  for (const s of states) if (s in counts) counts[s]++;
  return { total: states.length, counts,
    mergedPct: states.length ? clampPct((counts.merged / states.length) * 100) : 0,
    awaitingReview: counts.in_review };
}

/* ------------------------------------------------------------------ */
/* 437: nyelvválasztás megjegyzése (tároló bemenet)                    */
/* ------------------------------------------------------------------ */

export const SUPPORTED_LANGS_501B = ["hu", "en", "de", "es", "fr", "it",
  "pt", "ru", "zh", "ja", "ar"] as const;

const LANG_NAMES: Record<string, string> = {
  magyar: "hu", hungarian: "hu", english: "en", angol: "en",
  deutsch: "de", nemet: "de", espanol: "es", francais: "fr",
  italiano: "it", portugues: "pt", arab: "ar",
};

/** "hu-HU" / "EN_us" / "magyar" → "hu"/"en", ismeretlen → null. */
export function normalizeLang(input: unknown,
    supported: readonly string[] = SUPPORTED_LANGS_501B): string | null {
  if (typeof input !== "string") return null;
  const raw = normalizeHu501b(input).replace(/_/g, "-");
  const base = raw.split("-")[0] ?? "";
  if (supported.includes(base)) return base;
  const named = LANG_NAMES[raw.replace(/-/g, " ")] ?? LANG_NAMES[base];
  return named && supported.includes(named) ? named : null;
}

export function resolveLanguagePreference(input: {
  explicit?: string | null; // most választotta a felhasználó
  stored?: string | null; // korábban eltárolt választás
  browserLanguages?: string[]; // böngésző nyelvsorrendje
  supported?: readonly string[];
  defaultLang?: string;
} = {}): { lang: string;
  source: "explicit" | "stored" | "browser" | "default";
  persist: boolean; cleanupStored: boolean; reason: string } {
  const supported = input.supported ?? SUPPORTED_LANGS_501B;
  const fallback = normalizeLang(input.defaultLang ?? "hu", supported) ?? "hu";
  const explicit = normalizeLang(input.explicit, supported);
  if (explicit)
    return { lang: explicit, source: "explicit", persist: true,
      cleanupStored: false, reason: "felhasználó most választotta, eltárolandó" };
  const stored = normalizeLang(input.stored, supported);
  if (stored)
    return { lang: stored, source: "stored", persist: false,
      cleanupStored: false, reason: "korábban eltárolt választás" };
  const cleanupStored = Boolean(input.stored);
  for (const candidate of input.browserLanguages ?? []) {
    const lang = normalizeLang(candidate, supported);
    if (lang)
      return { lang, source: "browser", persist: false, cleanupStored,
        reason: "böngésző nyelve (nem tároljuk el választásként)" };
  }
  return { lang: fallback, source: "default", persist: false, cleanupStored,
    reason: "alapértelmezett nyelv" };
}

export interface LangStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export function loadLanguagePreference(storage: LangStorage, userId: string,
    opts: { browserLanguages?: string[] } = {}): ReturnType<
      typeof resolveLanguagePreference> & { error?: string } {
  let stored: string | null = null;
  let error: string | undefined;
  try { stored = storage.get(`lang:${userId}`); }
  catch (e) { error = `tároló olvasási hiba: ${String(e)}`; }
  return { ...resolveLanguagePreference(
    { stored, browserLanguages: opts.browserLanguages }), error };
}

export function saveLanguagePreference(storage: LangStorage, userId: string,
    lang: string): { ok: boolean; lang: string | null; error?: string } {
  const normalized = normalizeLang(lang);
  if (!normalized)
    return { ok: false, lang: null,
      error: `nem támogatott nyelv: ${lang} (támogatott: ${SUPPORTED_LANGS_501B.join(", ")})` };
  try {
    storage.set(`lang:${userId}`, normalized);
    return { ok: true, lang: normalized };
  } catch (e) {
    return { ok: false, lang: normalized,
      error: `tároló írási hiba, a választás nem maradt meg: ${String(e)}` };
  }
}

/* ------------------------------------------------------------------ */
/* 438: hangüzenet átirat állapot / őszinte kapu                       */
/* ------------------------------------------------------------------ */

export type TranscriptState = "received" | "queued" | "transcribing" |
  "done" | "failed" | "unavailable";
export type TranscriptEvent = "queue" | "start" | "complete" | "fail" |
  "retry" | "mark_unavailable";

const TRANSCRIPT_FLOW: Record<TranscriptState,
  Partial<Record<TranscriptEvent, TranscriptState>>> = {
  received: { queue: "queued", mark_unavailable: "unavailable" },
  queued: { start: "transcribing", mark_unavailable: "unavailable" },
  transcribing: { complete: "done", fail: "failed" },
  done: {},
  failed: { retry: "queued" },
  unavailable: { retry: "queued" },
};

export function transitionTranscript(state: TranscriptState,
    event: TranscriptEvent): { ok: boolean; state: TranscriptState;
      reason: string } {
  const next = TRANSCRIPT_FLOW[state]?.[event];
  if (!next)
    return { ok: false, state,
      reason: `„${event}” nem végezhető el „${state}” állapotban` };
  return { ok: true, state: next, reason: `${state} → ${next}` };
}

export function evaluateTranscriptGate(input: {
  engineAvailable: boolean;
  language?: string;
  supportedLanguages?: string[];
  durationSec?: number;
  sizeBytes?: number;
  maxDurationSec?: number;
  maxSizeBytes?: number;
}): { canTranscribe: boolean; state: TranscriptState; reason: string } {
  if (!input.engineAvailable)
    return { canTranscribe: false, state: "unavailable",
      reason: "nincs elérhető beszédfelismerő motor: átirat nem készült, szöveget nem találok ki" };
  const lang = normalizeLang(input.language ?? "hu",
    input.supportedLanguages ?? SUPPORTED_LANGS_501B);
  if (!lang)
    return { canTranscribe: false, state: "unavailable",
      reason: `a motor nem támogatja ezt a nyelvet: ${input.language}` };
  if ((input.durationSec ?? 0) > (input.maxDurationSec ?? 600))
    return { canTranscribe: false, state: "failed",
      reason: `túl hosszú hangüzenet (${input.durationSec} mp > ${input.maxDurationSec ?? 600} mp)` };
  if ((input.sizeBytes ?? 0) > (input.maxSizeBytes ?? 25 * 1024 * 1024))
    return { canTranscribe: false, state: "failed",
      reason: "túl nagy hangfájl az átíráshoz" };
  return { canTranscribe: true, state: "queued",
    reason: `átírható (${lang}), sorba állítható` };
}

export function formatTranscript(input: {
  text?: string | null; confidence?: number; engine?: string;
  language?: string;
}): { hasText: boolean; text: string; warning?: string } {
  const text = String(input.text ?? "").trim();
  if (!text)
    return { hasText: false,
      text: "📝 Átirat nem készült (nincs felismert szöveg)." };
  const warning = input.confidence !== undefined && input.confidence < 0.6
    ? `alacsony megbízhatóság (${Math.round(input.confidence * 100)}%), ellenőrizd a hangot is`
    : undefined;
  const meta = [input.engine, input.language].filter(Boolean).join(", ");
  return { hasText: true, warning,
    text: `📝 Átirat${meta ? ` (${meta})` : ""}: ${text}` +
      (warning ? `\n⚠️ ${warning}.` : "") };
}

/* ------------------------------------------------------------------ */
/* 439: nem csak színnel jelölt állapotok (ikon + szöveg)               */
/* ------------------------------------------------------------------ */

export type StatusKind = "ok" | "warning" | "error" | "info" | "pending" |
  "offline";

export const STATUS_INDICATORS: Record<StatusKind, {
  icon: string; label: string; shape: string; colorHint: string;
}> = {
  ok: { icon: "✅", label: "Rendben", shape: "pipa", colorHint: "zöld" },
  warning: { icon: "⚠️", label: "Figyelmeztetés", shape: "háromszög",
    colorHint: "sárga" },
  error: { icon: "⛔", label: "Hiba", shape: "nyolcszög", colorHint: "piros" },
  info: { icon: "ℹ️", label: "Információ", shape: "kör", colorHint: "kék" },
  pending: { icon: "⏳", label: "Folyamatban", shape: "homokóra",
    colorHint: "szürke" },
  offline: { icon: "🔌", label: "Offline", shape: "dugó", colorHint: "szürke" },
};

const STATUS_ALIASES: Record<string, StatusKind> = {
  ok: "ok", rendben: "ok", kesz: "ok", siker: "ok", success: "ok",
  warning: "warning", figyelmeztetes: "warning", warn: "warning",
  error: "error", hiba: "error", fail: "error", failed: "error",
  info: "info", informacio: "info",
  pending: "pending", folyamatban: "pending", varakozas: "pending",
  offline: "offline", nincs_kapcsolat: "offline",
};

export function statusIndicator(status: string): {
  kind: StatusKind; icon: string; label: string; shape: string;
  colorHint: string; text: string;
} {
  const kind = STATUS_ALIASES[normalizeHu501b(status).replace(/ /g, "_")] ??
    "info";
  const ind = STATUS_INDICATORS[kind];
  return { kind, ...ind, text: `${ind.icon} ${ind.label}` };
}

const escapeHtml = (s: string): string => s.replace(/&/g, "&amp;")
  .replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderStatusBadge(status: string, detail = ""): string {
  const ind = statusIndicator(status);
  const label = detail ? `${ind.label}: ${detail}` : ind.label;
  return `<span class="ns-status ns-status-${ind.kind}" role="status" ` +
    `aria-label="${escapeHtml(label)}">` +
    `<span aria-hidden="true">${ind.icon}</span> ${escapeHtml(label)}</span>`;
}

export function auditStatusIndicators(items: {
  id: string; status: string; color?: string; icon?: string;
  label?: string;
}[]): { ok: boolean;
  issues: { id: string; severity: "error" | "warning"; message: string }[] } {
  const issues: { id: string; severity: "error" | "warning";
    message: string }[] = [];
  for (const item of items) {
    const hasIcon = Boolean(item.icon?.trim());
    const hasLabel = Boolean(item.label?.trim());
    if (!hasIcon && !hasLabel)
      issues.push({ id: item.id, severity: "error",
        message: "állapot csak színnel jelölve (ikon és szöveg is hiányzik)" });
    else if (!hasIcon)
      issues.push({ id: item.id, severity: "warning",
        message: "állapothoz ikon hiányzik (szöveg megvan)" });
    else if (!hasLabel)
      issues.push({ id: item.id, severity: "warning",
        message: "állapothoz szöveges címke hiányzik (ikon megvan)" });
  }
  return { ok: !issues.some((i) => i.severity === "error"), issues };
}

/* ------------------------------------------------------------------ */
/* 440: akadálymentességi nyilatkozat generátor                        */
/* ------------------------------------------------------------------ */

export function generateAccessibilityStatement(opts: {
  appName?: string;
  version?: string;
  date?: string; // ISO dátum, bemenet (nem mai nap kitalálva)
  contact?: string;
  conformance?: "full" | "partial" | "none";
  knownLimitations?: string[];
  measures?: string[];
  feedbackResponseDays?: number;
  evaluationMethod?: string;
} = {}): { markdown: string; complete: boolean; missing: string[];
  conformance: "full" | "partial" | "none" } {
  const missing: string[] = [];
  if (!opts.date) missing.push("dátum");
  if (!opts.contact) missing.push("kapcsolattartó elérhetőség");
  const limitations = opts.knownLimitations ?? [];
  let conformance = opts.conformance ?? "partial";
  // Őszinte kapu: ismert korlát mellett nem állítunk teljes megfelelést.
  if (conformance === "full" && limitations.length > 0) conformance = "partial";
  const app = opts.appName ?? "NovaSwarm";
  const conformanceText = conformance === "full"
    ? "teljes mértékben megfelel a WCAG 2.2 AA követelményeknek"
    : conformance === "partial"
      ? "részben felel meg a WCAG 2.2 AA követelményeknek (az alábbi korlátok miatt)"
      : "még nem felel meg a WCAG 2.2 AA követelményeknek";
  const measures = opts.measures ?? [
    "billentyűzetes kezelhetőség ellenőrzése",
    "WCAG kontraszt-ellenőrzés (AA/AAA)",
    "képernyőolvasó-barát címkék (ARIA) ellenőrzése",
    "csökkentett mozgás és nagyítható felület támogatása",
    "legalább 44×44 px érintési célpontok",
    "állapotok ikonnal és szöveggel, nem csak színnel jelölve",
  ];
  const lines = [
    `# Akadálymentességi nyilatkozat — ${app}` +
      (opts.version ? ` ${opts.version}` : ""),
    "",
    `Utolsó frissítés: ${opts.date ?? "[kitöltendő: dátum]"}`,
    "",
    "## Elkötelezettség",
    `A ${app} fejlesztői elkötelezettek amellett, hogy a felület mindenki ` +
      "számára használható legyen, beleértve a képernyőolvasót, " +
      "billentyűzetet vagy nagyítást használókat is.",
    "",
    "## Megfelelőségi állapot",
    `A felület ${conformanceText}.`,
    "",
    "## Alkalmazott intézkedések",
    ...measures.map((m) => `- ${m}`),
    "",
    "## Ismert korlátok",
    ...(limitations.length
      ? limitations.map((l) => `- ${l}`)
      : ["- Jelenleg nincs ismert korlát rögzítve; ez nem jelenti azt, " +
          "hogy minden felület külső auditon esett át."]),
    "",
    "## Visszajelzés",
    opts.contact
      ? `Akadálymentességi problémát itt jelezhetsz: ${opts.contact}. ` +
        `Igyekszünk ${opts.feedbackResponseDays ?? 15} munkanapon belül válaszolni.`
      : "[kitöltendő: kapcsolattartó elérhetőség az akadálymentességi " +
        "visszajelzésekhez]",
    "",
    "## Az értékelés módja",
    opts.evaluationMethod ??
      "Önértékelés automatikus ellenőrzőkkel (kontraszt, ARIA, fókuszsorrend, " +
      "érintési célpontok); külső akadálymentességi audit még nem történt.",
  ];
  return { markdown: lines.join("\n"), complete: missing.length === 0,
    missing, conformance };
}

/* ------------------------------------------------------------------ */
/* Javaslatlista 424–440 (434/435 nélkül) őszinte státuszokkal         */
/* ------------------------------------------------------------------ */

export type Proposal501bStatus = "implemented" | "partial" | "planned";
export interface Proposal501b {
  id: number; title: string; status: Proposal501bStatus; note: string;
}

export const PROPOSALS_501B: Proposal501b[] = [
  { id: 424, title: "Magyar hangfelismerés és felolvasás tesztelése",
    status: "partial",
    note: "teszt-terv + eredményértékelő kész; élő hangmotor-futás kapu" },
  { id: 425, title: "Magyar terminológiai szójegyzék", status: "partial",
    note: "szójegyzék + ellenőrző kész; felületi/CI bekötés nincs" },
  { id: 426, title: "Pszeudolokalizációs teszt", status: "implemented",
    note: "generátor + csomagteszt kész (helyőrző- és túlcsordulás-ellenőrzés)" },
  { id: 427, title: "RTL-előkészítés logikai CSS-sel", status: "partial",
    note: "ellenőrző + átalakító kész; a felület CSS-ének átállítása nincs" },
  { id: 428, title: "Teljes billentyűzetes kezelhetőség", status: "partial",
    note: "fókuszsorrend-audit bemenetből kész; élő felületi audit nincs" },
  { id: 429, title: "Képernyőolvasó-barát chat", status: "partial",
    note: "ARIA-ellenőrző HTML-ből kész; chatfelület javítása nincs" },
  { id: 430, title: "WCAG AA kontraszt automatikus ellenőrzése",
    status: "implemented",
    note: "kontrasztszámító AA/AAA küszöbökkel kész" },
  { id: 431, title: "Csökkentett mozgás és nagyítható felület",
    status: "partial",
    note: "CSS-generátor + ellenőrző kész; felületbe kötés nincs" },
  { id: 432, title: "Mobil érintési célpontok", status: "partial",
    note: "44px ellenőrző + CSS kész; élő felület mérése nincs" },
  { id: 433, title: "Közérthető magyar hibaüzenetek", status: "partial",
    note: "üzenettérkép + formázó kész; minden hibahely bekötése nincs" },
  { id: 436, title: "Közösségi fordítási folyamat", status: "partial",
    note: "állapotgép szerepkapukkal kész; közösségi felület nincs" },
  { id: 437, title: "Nyelvválasztás megjegyzése felhasználónként",
    status: "partial",
    note: "megjegyzés-logika tároló bemenettel kész; valódi tároló bekötése nincs" },
  { id: 438, title: "Hangüzenetek átirata", status: "partial",
    note: "állapotgép + őszinte kapu kész; beszédfelismerő motor nincs bekötve" },
  { id: 439, title: "Nem csak színnel jelölt állapotok", status: "partial",
    note: "ikon+szöveg jelölés és audit kész; minden felületi állapot átállítása nincs" },
  { id: 440, title: "Akadálymentességi nyilatkozat", status: "partial",
    note: "generátor kész; kitöltött kapcsolattal való közzététel nincs" },
];

export function proposals501bSummary(): Record<Proposal501bStatus, number> {
  const out: Record<Proposal501bStatus, number> =
    { implemented: 0, partial: 0, planned: 0 };
  for (const p of PROPOSALS_501B) out[p.status]++;
  return out;
}

/* ------------------------------------------------------------------ */
/* Magyar parancsok                                                    */
/* ------------------------------------------------------------------ */

export interface Round501bContext {
  elements?: FocusElement[];
  touchTargets?: TouchTarget[];
  langStorage?: LangStorage;
  userId?: string;
  browserLanguages?: string[];
  storedLang?: string | null;
  voiceEngineAvailable?: boolean;
  appName?: string;
  version?: string;
  contact?: string;
  date?: string;
  knownLimitations?: string[];
}

const dropWords = (raw: string, n: number): string =>
  raw.split(/\s+/).slice(n).join(" ").trim();

export function handleRound501b(text: string,
    ctx: Round501bContext = {}): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const norm = normalizeHu501b(raw);

  if (/^(501b|424-440|akadalymentesseg allapot)( lista| allapot)?$/.test(norm)) {
    const s = proposals501bSummary();
    return [`424–440 tételek: ${s.implemented} megvalósítva, ${s.partial} ` +
      `részben, ${s.planned} tervezett (összesen ${PROPOSALS_501B.length}).`,
      ...PROPOSALS_501B.map((p) => `- ${p.id} ${p.title}: ${p.status} — ${p.note}`),
    ].join("\n");
  }

  if (/^kontraszt\b/.test(norm)) {
    const colors = raw.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|\b(?:black|white|red|green|blue|gray|grey|yellow)\b/g) ?? [];
    if (colors.length < 2)
      return "Add meg a két színt: „kontraszt #000000 #ffffff”.";
    try {
      const r = wcagContrast(colors[0]!, colors[1]!);
      return [`Kontraszt ${colors[0]} / ${colors[1]}: ${r.ratio}:1 — ${r.verdict}.`,
        `AA normál: ${r.aaNormal ? "✅" : "⛔"}, AA nagy: ${r.aaLarge ? "✅" : "⛔"}, ` +
        `AAA normál: ${r.aaaNormal ? "✅" : "⛔"}, AAA nagy: ${r.aaaLarge ? "✅" : "⛔"}.`,
      ].join("\n");
    } catch (e) { return `⚠️ ${(e as Error).message}`; }
  }

  if (/^pszeudolokalizacio\b/.test(norm)) {
    const payload = dropWords(raw, 1);
    if (!payload) return "Add meg a szöveget: „pszeudolokalizáció Mentés {name}”.";
    return `Pszeudolokalizáció: ${pseudolocalize(payload)}`;
  }

  if (/^(aria|kepernyoolvaso) ellenorzes\b/.test(norm)) {
    const payload = dropWords(raw, 2);
    if (!payload) return "Add meg a HTML-t: „aria ellenőrzés <button></button>”.";
    const r = auditAria(payload);
    if (!r.issues.length)
      return `✅ ARIA ellenőrzés: nincs találat (${r.elements} elem, ${r.scorePct}%).`;
    return [`ARIA ellenőrzés: ${r.scorePct}% (${r.elements} elem)`,
      ...r.issues.map((i) =>
        `- ${i.severity === "error" ? "⛔" : "⚠️"} <${i.tag}> ${i.message}`),
    ].join("\n");
  }

  if (/^akadalymentessegi nyilatkozat\b/.test(norm)) {
    const r = generateAccessibilityStatement({
      appName: ctx.appName, version: ctx.version, date: ctx.date,
      contact: ctx.contact, knownLimitations: ctx.knownLimitations });
    return r.markdown + (r.complete ? "" :
      `\n\n⚠️ Hiányos nyilatkozat, kitöltendő: ${r.missing.join(", ")}.`);
  }

  if (/^(magyar hang|hang) teszt( terv)?$/.test(norm)) {
    return ["🎙️ Magyar hang teszt-terv (élő motorral futtatandó):",
      ...HU_VOICE_TEST_PLAN.map((c) =>
        `- [${c.id}] ${c.kind.toUpperCase()}: „${c.text}” (${c.note})`),
      "Élő hang kapu: eredmény csak élő motorjelzéssel igazolt.",
    ].join("\n");
  }

  if (/^(szojegyzek|terminologia) ellenorzes\b/.test(norm)) {
    const payload = dropWords(raw, 2);
    if (!payload)
      return "Add meg a szöveget: „szójegyzék ellenőrzés Nyisd meg a dashboardot”.";
    const r = checkTerminology(payload);
    if (r.ok) return "✅ Szójegyzék: nincs kerülendő kifejezés.";
    return ["Szójegyzék találatok:",
      ...r.findings.map((f) =>
        `- „${f.found}” helyett: „${f.preferred}” (${f.count}×)`)].join("\n");
  }

  if (/^(rtl|logikai css) (ellenorzes|atalakitas)\b/.test(norm)) {
    const payload = dropWords(raw, 2) || dropWords(raw, 3);
    const css = norm.startsWith("logikai") ? dropWords(raw, 3) : payload;
    if (!css) return "Add meg a CSS-t: „rtl ellenőrzés .x{margin-left:8px}”.";
    if (norm.includes("atalakitas"))
      return `Logikai CSS:\n${convertToLogicalCss(css)}`;
    const r = checkLogicalCss(css);
    if (r.ok) return `✅ RTL: nincs fizikai CSS-tulajdonság (${r.scorePct}%).`;
    return [`RTL ellenőrzés: ${r.scorePct}%`,
      ...r.findings.map((f) => `- ${f.property} → ${f.suggestion} (${f.line}. sor)`),
    ].join("\n");
  }

  if (/^billentyuzet(es)? audit\b/.test(norm)) {
    let elements = ctx.elements;
    if (!elements?.length) {
      const tokens = dropWords(raw, 2).split(/\s+/).filter(Boolean);
      elements = tokens.map((tok, i) => {
        const [tag, tab] = tok.split(":");
        return { id: `${tag}-${i + 1}`, tag: tag ?? "div",
          tabindex: tab !== undefined ? Number(tab) : undefined,
          href: tag === "a" ? "#" : undefined, label: tag };
      });
    }
    if (!elements.length)
      return "Add meg az elemeket: „billentyűzet audit button div:2 a input” " +
        "(tag vagy tag:tabindex), vagy adj ctx.elements bemenetet.";
    const r = auditKeyboard(elements);
    return [`Billentyűzet audit: ${r.scorePct}% — fókuszsorrend: ` +
      (r.focusOrder.join(" → ") || "(nincs fókuszálható elem)"),
      ...r.issues.map((i) =>
        `- ${i.severity === "error" ? "⛔" : "⚠️"} ${i.id}: ${i.message}`),
    ].join("\n");
  }

  if (/^(csokkentett mozgas|nagyitas) css\b/.test(norm)) {
    const zoom = Number(/(\d{2,3})/.exec(norm)?.[1] ?? 150);
    return reducedMotionCss({ zoomPct: zoom });
  }

  if (/^erintesi celpont\b/.test(norm)) {
    let targets = ctx.touchTargets;
    if (!targets?.length) {
      targets = [...raw.matchAll(/(\d+)\s*[x×]\s*(\d+)/g)].map((m, i) => ({
        id: `célpont-${i + 1}`, width: Number(m[1]), height: Number(m[2]) }));
    }
    if (!targets.length)
      return "Add meg a méreteket: „érintési célpont 44x44 30x48”.";
    const r = auditTouchTargets(targets);
    return [`Érintési célpontok (min. ${r.minPx}px): ${r.passRatePct}% megfelel.`,
      ...r.results.map((t) => t.pass
        ? `- ✅ ${t.id}: ${t.width}×${t.height}px`
        : `- ⛔ ${t.id}: ${t.width}×${t.height}px — ${t.issues.join("; ")}`),
    ].join("\n");
  }

  if (/^hibauzenet\b/.test(norm)) {
    const arg = dropWords(raw, 1);
    if (!arg) return "Add meg a kódot: „hibaüzenet 404” vagy „hibaüzenet network”.";
    const numeric = /^\d{3}$/.test(arg) ? Number(arg) : arg;
    return formatHuError(numeric).text;
  }

  if (/^forditasi folyamat\b/.test(norm)) {
    const [state, event, role] = dropWords(raw, 2).split(/\s+/);
    if (!state || !event)
      return "Formátum: „fordítási folyamat in_review approve reviewer”. " +
        `Állapotok: ${Object.keys(TRANSLATION_STATE_HU).join(", ")}.`;
    const r = transitionTranslation({
      state: state as TranslationState, event: event as TranslationEvent,
      role: (role as TranslationRole | undefined) ?? "translator" });
    return `${r.ok ? "✅" : "⛔"} Fordítási folyamat: ${r.reason}` +
      (r.allowedEvents.length
        ? ` (lehetséges: ${r.allowedEvents.join(", ")})` : "");
  }

  if (/^nyelvvalasztas\b/.test(norm)) {
    const arg = dropWords(raw, 1);
    if (arg && ctx.langStorage && ctx.userId) {
      const saved = saveLanguagePreference(ctx.langStorage, ctx.userId, arg);
      return saved.ok
        ? `✅ Nyelvválasztás eltárolva: ${saved.lang}.`
        : `⛔ ${saved.error}`;
    }
    const r = ctx.langStorage && ctx.userId && !arg
      ? loadLanguagePreference(ctx.langStorage, ctx.userId,
          { browserLanguages: ctx.browserLanguages })
      : resolveLanguagePreference({ explicit: arg || null,
          stored: ctx.storedLang, browserLanguages: ctx.browserLanguages });
    return `Nyelv: ${r.lang} (forrás: ${r.source} — ${r.reason})` +
      (r.persist && !ctx.langStorage
        ? " Tároló bemenet nélkül ez most nem maradt meg." : "");
  }

  if (/^hanguzenet atirat\b/.test(norm)) {
    const gate = evaluateTranscriptGate(
      { engineAvailable: ctx.voiceEngineAvailable === true });
    return gate.canTranscribe
      ? "⏳ Hangüzenet átirat: motor elérhető, sorba állítható."
      : `🔌 Hangüzenet átirat: ${gate.reason}.`;
  }

  if (/^allapotjeloles\b/.test(norm)) {
    const arg = dropWords(raw, 1) || "ok";
    const ind = statusIndicator(arg);
    return `Állapotjelölés (nem csak szín): ${ind.text} ` +
      `(alak: ${ind.shape}, szín-hint: ${ind.colorHint})`;
  }

  return null;
}
