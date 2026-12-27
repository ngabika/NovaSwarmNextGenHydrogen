// NovaSwarm 0.9.30 (502b csomag): 424–440 partial tételek élő bekötése.
// A 501b tiszta magjára épül, de valós bemenetekre dolgozik: böngésző
// Web Speech pillanatkép, valós szövegek, valós HTML/CSS, mért érintési
// célpontok, valós színpárok és hibák. Őszinte kapuk: a hang böngésző- és
// eszközfüggő (szerveroldalon nincs mikrofon/hangszóró, élő hangteszt itt
// nem futott), a felületi bekötés és a nyilatkozat közzététele továbbra is
// külön lépés — ezeket a státuszok nem állítják késznek.

import {
  normalizeHu501b, HU_GLOSSARY,
  pseudolocalize, testPseudoLocalization,
  checkLogicalCss, convertToLogicalCss, rtlReadiness,
  auditKeyboard, auditAria, parseHtmlElements,
  wcagContrast, contrastRatio, parseColor,
  checkReducedMotionCss, reducedMotionCss,
  auditTouchTargets, touchTargetCss,
  formatHuError, classifyError, HU_ERROR_MESSAGES,
  auditStatusIndicators, statusIndicator, renderStatusBadge,
  generateAccessibilityStatement, formatTranscript,
  type FocusElement, type TouchTarget, type GlossaryEntry,
} from "./round501b.js";

const clampPct = (n: number): number =>
  Math.max(0, Math.min(100, Math.round(n * 10) / 10));
const escapeRe = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ------------------------------------------------------------------ */
/* 424/438: Web Speech API állapot-ellenőrző + fallback (böngészőfüggő)*/
/* ------------------------------------------------------------------ */

export interface SpeechVoiceInfo {
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
}

/** A böngészőben mért pillanatkép (webSpeechProbeScript() adja vissza). */
export interface SpeechEnvSnapshot {
  hasSpeechRecognition?: boolean;
  hasWebkitSpeechRecognition?: boolean;
  hasSpeechSynthesis?: boolean;
  voices?: SpeechVoiceInfo[];
  secureContext?: boolean; // https vagy localhost — mikrofonhoz kell
  microphonePermission?: "granted" | "denied" | "prompt" | "unknown";
  userAgentHint?: string;
}

export function selectHuVoice(
    voices: SpeechVoiceInfo[] = []): SpeechVoiceInfo | null {
  const norm = (v: SpeechVoiceInfo): string =>
    String(v.lang ?? "").toLowerCase().replace(/_/g, "-");
  return voices.find((v) => norm(v) === "hu-hu")
    ?? voices.find((v) => norm(v).startsWith("hu"))
    ?? voices.find((v) => /hungarian|magyar/i.test(v.name ?? ""))
    ?? null;
}

export interface WebSpeechStatus {
  browserDependent: true; // mindig: szerveren nem igazolható
  liveTested: false; // ebben a csomagban élő hangteszt nem futott
  stt: { available: boolean; via: "SpeechRecognition" |
    "webkitSpeechRecognition" | null; huLang: string;
    blockers: string[] };
  tts: { available: boolean; huVoice: SpeechVoiceInfo | null;
    voiceCount: number; blockers: string[] };
  verdict: string;
  fallback: string[];
}

export function checkWebSpeech(env: SpeechEnvSnapshot = {}): WebSpeechStatus {
  const via = env.hasSpeechRecognition ? "SpeechRecognition" as const
    : env.hasWebkitSpeechRecognition ? "webkitSpeechRecognition" as const
    : null;
  const sttBlockers: string[] = [];
  if (!via) sttBlockers.push(
    "a böngésző nem ad SpeechRecognition/webkitSpeechRecognition API-t");
  if (env.secureContext === false) sttBlockers.push(
    "nem biztonságos környezet (https/localhost kell a mikrofonhoz)");
  if (env.microphonePermission === "denied") sttBlockers.push(
    "a mikrofonengedély meg van tagadva");
  const voices = env.voices ?? [];
  const huVoice = selectHuVoice(voices);
  const ttsBlockers: string[] = [];
  if (!env.hasSpeechSynthesis)
    ttsBlockers.push("a böngésző nem ad speechSynthesis API-t");
  else if (!voices.length) ttsBlockers.push(
    "még nincs betöltött hanglista (voiceschanged eseményre kell várni)");
  else if (!huVoice) ttsBlockers.push(
    "nincs magyar hang a böngésző hanglistájában");
  const sttOk = via !== null && sttBlockers.length === 0;
  const ttsOk = Boolean(env.hasSpeechSynthesis) && huVoice !== null;
  const fallback: string[] = [];
  if (!sttOk) fallback.push(
    "átirat helyett szöveges bevitel / hangüzenet szöveges kísérője " +
    "(átiratot nem találunk ki)");
  if (!ttsOk) fallback.push(env.hasSpeechSynthesis && voices.length
    ? "felolvasás nem magyar hanggal csak figyelmeztetéssel, " +
      "alapértelmezésben inkább szöveges megjelenítés"
    : "felolvasás helyett szöveges megjelenítés");
  const verdict = sttOk && ttsOk
    ? "a pillanatkép alapján magyar STT+TTS indítható ebben a böngészőben " +
      "(böngészőfüggő, élő hangteszt még nem igazolta)"
    : `részleges: STT ${sttOk ? "indítható" : "nem indítható"}, ` +
      `magyar TTS ${ttsOk ? "van" : "nincs"} — böngészőfüggő állapot`;
  return { browserDependent: true, liveTested: false,
    stt: { available: sttOk, via, huLang: "hu-HU", blockers: sttBlockers },
    tts: { available: ttsOk, huVoice, voiceCount: voices.length,
      blockers: ttsBlockers },
    verdict, fallback };
}

/** Böngészőben futtatandó mérőszkript: a pillanatképet adja vissza JSON-ként. */
export function webSpeechProbeScript(): string {
  return [
    "(() => {",
    "  const w = window;",
    "  const voices = w.speechSynthesis ? w.speechSynthesis.getVoices() : [];",
    "  return JSON.stringify({",
    "    hasSpeechRecognition: 'SpeechRecognition' in w,",
    "    hasWebkitSpeechRecognition: 'webkitSpeechRecognition' in w,",
    "    hasSpeechSynthesis: 'speechSynthesis' in w,",
    "    secureContext: w.isSecureContext === true,",
    "    voices: voices.map(v => ({ name: v.name, lang: v.lang,",
    "      default: v.default, localService: v.localService })),",
    "    userAgentHint: navigator.userAgent.slice(0, 120),",
    "  });",
    "})()",
  ].join("\n");
}

export function speechRecognitionConfig(opts: {
  continuous?: boolean; interimResults?: boolean; maxAlternatives?: number;
} = {}): { lang: "hu-HU"; continuous: boolean; interimResults: boolean;
  maxAlternatives: number } {
  return { lang: "hu-HU", continuous: opts.continuous ?? false,
    interimResults: opts.interimResults ?? true,
    maxAlternatives: Math.max(1, Math.min(5, opts.maxAlternatives ?? 3)) };
}

/** Hosszú felolvasandó szöveg mondatonkénti darabolása (Chrome-leállás ellen). */
export function planUtterances(text: string, env: SpeechEnvSnapshot = {},
    opts: { maxChars?: number; rate?: number } = {}): {
  utterances: { text: string; lang: string; voiceName: string | null;
    rate: number }[];
  huVoice: boolean; warning?: string;
} {
  const maxChars = Math.max(40, opts.maxChars ?? 180);
  const rate = Math.max(0.5, Math.min(2, opts.rate ?? 1));
  const status = checkWebSpeech(env);
  const voice = status.tts.huVoice;
  const sentences = String(text ?? "").replace(/\s+/g, " ").trim()
    .split(/(?<=[.!?…])\s+/).filter(Boolean);
  const chunks: string[] = [];
  for (const s of sentences) {
    if (s.length <= maxChars) { chunks.push(s); continue; }
    let rest = s;
    while (rest.length > maxChars) {
      const cut = Math.max(rest.lastIndexOf(" ", maxChars), 1);
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
  }
  return {
    utterances: chunks.map((t) => ({ text: t, lang: "hu-HU",
      voiceName: voice?.name ?? null, rate })),
    huVoice: voice !== null,
    warning: voice ? undefined
      : "nincs magyar hang ebben a böngészőben: a felolvasás kiejtése " +
        "nem lesz magyar (böngészőfüggő)",
  };
}

/** Élő STT-eredmény (alternatívákkal) őszinte értékelése. */
export function evaluateLiveTranscript(input: {
  alternatives?: { transcript: string; confidence?: number }[];
  error?: string; // pl. "not-allowed", "no-speech", "network"
}): { hasText: boolean; text: string; confidence: number | null;
  state: "done" | "failed" | "unavailable"; reason: string } {
  if (input.error) {
    const map: Record<string, string> = {
      "not-allowed": "mikrofonengedély megtagadva",
      "service-not-allowed": "a böngésző nem engedi a beszédfelismerést",
      "no-speech": "nem hallatszott beszéd",
      "audio-capture": "nincs elérhető mikrofon",
      network: "hálózati hiba a felismerő szolgáltatás felé",
      "language-not-supported": "a magyar nyelv nem támogatott ebben a böngészőben",
      aborted: "a felismerés megszakadt",
    };
    return { hasText: false, text: "", confidence: null,
      state: input.error === "language-not-supported" ||
        input.error === "service-not-allowed" ? "unavailable" : "failed",
      reason: map[input.error] ?? `felismerési hiba: ${input.error}` };
  }
  const alts = (input.alternatives ?? [])
    .filter((a) => String(a.transcript ?? "").trim())
    .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
  const best = alts[0];
  if (!best) return { hasText: false, text: "", confidence: null,
    state: "failed", reason: "üres átirat érkezett, szöveget nem találok ki" };
  const confidence = best.confidence ?? null;
  const formatted = formatTranscript({ text: best.transcript,
    confidence: confidence ?? undefined, engine: "Web Speech (böngésző)",
    language: "hu-HU" });
  return { hasText: true, text: best.transcript.trim(), confidence,
    state: "done",
    reason: formatted.warning ?? "átirat megérkezett (böngészőfüggő motor)" };
}

/* ------------------------------------------------------------------ */
/* 425: szójegyzék élő ellenőrző + javító valós szövegekre             */
/* ------------------------------------------------------------------ */

// Magyar toldalékok, amelyekkel a kerülendő alak valós szövegben előfordul
// (dashboardot, dashboardba, usernek...). A toldalék a javításban megmarad;
// tetszőleges szórész (backups) továbbra sem találat.
const HU_SUFFIXES = ["okkal", "ekkel", "ökkel", "okhoz", "ekhez", "ökhöz",
  "okban", "ekben", "ökben", "okból", "ekből", "ökből", "okról", "ekről",
  "ökről", "okra", "ekre", "ökre", "okba", "ekbe", "ökbe", "oknak", "eknek",
  "öknek", "oknál", "eknél", "öknél", "októl", "ektől", "öktől", "okig",
  "ekig", "ökig", "okkal", "ot", "et", "öt", "at", "ast", "est", "ba", "be",
  "ban", "ben", "ból", "ből", "ról", "ről", "ra", "re", "hoz", "hez", "höz",
  "nak", "nek", "nál", "nél", "tól", "től", "ig", "val", "vel", "ként",
  "ja", "je", "ját", "jét", "unk", "ünk", "tok", "tek", "tök", "juk", "jük",
  "ok", "ek", "ök", "k", "t", "m", "d", "jaim"];
const SUFFIX_RE = [...new Set(HU_SUFFIXES)]
  .sort((a, b) => b.length - a.length).join("|");

export function fixTerminology(text: string,
    glossary: GlossaryEntry[] = HU_GLOSSARY): {
  text: string; replacements: { found: string; preferred: string;
    count: number }[];
} {
  let out = String(text ?? "");
  const replacements: { found: string; preferred: string; count: number }[] = [];
  for (const e of glossary) {
    for (const avoid of e.avoid) {
      const re = new RegExp(
        `(?<![\\p{L}\\p{N}])(${escapeRe(avoid)})(${SUFFIX_RE})?(?![\\p{L}\\p{N}])`,
        "giu");
      let count = 0;
      out = out.replace(re, (m, _base: string, suffix?: string) => {
        count++;
        const pref = /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(m)
          ? e.preferred.charAt(0).toUpperCase() + e.preferred.slice(1)
          : e.preferred;
        return pref + (suffix ?? "");
      });
      if (count) replacements.push({ found: avoid,
        preferred: e.preferred, count });
    }
  }
  return { text: out, replacements };
}

export function auditTextsTerminology(
    texts: { id: string; text: string }[],
    glossary: GlossaryEntry[] = HU_GLOSSARY): {
  ok: boolean; totalFindings: number; cleanTexts: number;
  scorePct: number;
  perText: { id: string; ok: boolean; total: number;
    findings: { found: string; preferred: string; count: number }[];
    fixed: string }[];
} {
  const perText = texts.map((t) => {
    const fixed = fixTerminology(t.text, glossary);
    const total = fixed.replacements.reduce((sum, r) => sum + r.count, 0);
    return { id: t.id, ok: total === 0, total,
      findings: fixed.replacements, fixed: fixed.text };
  });
  const totalFindings = perText.reduce((s, t) => s + t.total, 0);
  const cleanTexts = perText.filter((t) => t.ok).length;
  return { ok: totalFindings === 0, totalFindings, cleanTexts,
    scorePct: perText.length ? clampPct((cleanTexts / perText.length) * 100) : 100,
    perText };
}

/* ------------------------------------------------------------------ */
/* 426: pszeudolokalizáció élő csomagra, kulcsonkénti limittel         */
/* ------------------------------------------------------------------ */

export function pseudolocalizeLiveBundle(
    bundle: Record<string, string>,
    opts: { limits?: Record<string, number>; defaultLimit?: number } = {}): {
  ok: boolean; pseudo: Record<string, string>;
  entries: { key: string; source: string; pseudo: string;
    expansionRatio: number; limit: number | null; issues: string[] }[];
  overflowKeys: string[];
} {
  const base = testPseudoLocalization(bundle);
  const entries = base.entries.map((e) => {
    const limit = opts.limits?.[e.key] ?? opts.defaultLimit ?? null;
    const issues = [...e.issues];
    if (limit !== null && e.pseudo.length > limit &&
        !issues.some((i) => i.includes("túlcsordulás")))
      issues.push(`túlcsordulás-kockázat: ${e.pseudo.length} > ${limit} karakter`);
    return { ...e, limit, issues };
  });
  return { ok: entries.every((e) => e.issues.length === 0),
    pseudo: Object.fromEntries(entries.map((e) => [e.key, e.pseudo])),
    entries,
    overflowKeys: entries
      .filter((e) => e.issues.some((i) => i.includes("túlcsordulás")))
      .map((e) => e.key) };
}

export { pseudolocalize };

/* ------------------------------------------------------------------ */
/* 427: RTL élő ellenőrző valós CSS+HTML-re, átalakítási diffel        */
/* ------------------------------------------------------------------ */

export function auditCssRtlLive(css: string, html = ""): {
  ok: boolean; scorePct: number; findings: number;
  convertedCss: string; remainingAfterConvert: number;
  issues: string[]; verdict: string;
} {
  const check = checkLogicalCss(css);
  const convertedCss = convertToLogicalCss(css);
  const remaining = checkLogicalCss(convertedCss).findings.length;
  const readiness = rtlReadiness(css, html);
  return { ok: readiness.ready, scorePct: readiness.scorePct,
    findings: check.findings.length, convertedCss,
    remainingAfterConvert: remaining, issues: readiness.issues,
    verdict: readiness.ready
      ? "RTL-kész: nincs fizikai tulajdonság, dir/lang rendben"
      : `${readiness.issues.length} RTL-probléma; az átalakító után ` +
        `${remaining} fizikai tulajdonság maradna (kézi ellenőrzés kell)` };
}

/* ------------------------------------------------------------------ */
/* 428/429: billentyűzet + ARIA audit valós HTML-re                    */
/* ------------------------------------------------------------------ */

export function htmlToFocusElements(html: string): FocusElement[] {
  const els = parseHtmlElements(html);
  const labelFor = new Map(els
    .filter((e) => e.tag === "label" && e.attrs.for)
    .map((e) => [e.attrs.for ?? "", e.innerText]));
  const textById = new Map(els.filter((e) => e.attrs.id)
    .map((e) => [e.attrs.id ?? "", e.innerText]));
  return els.map((el, i) => ({
    id: el.attrs.id || `${el.tag}-${i + 1}`,
    tag: el.tag,
    tabindex: el.attrs.tabindex !== undefined
      ? Number(el.attrs.tabindex) : undefined,
    href: el.attrs.href,
    type: el.attrs.type,
    role: el.attrs.role,
    label: el.attrs["aria-label"] || el.innerText ||
      (el.attrs.id ? labelFor.get(el.attrs.id) ?? "" : "") ||
      (el.attrs["aria-labelledby"] ?? "").split(/\s+/)
        .map((id) => textById.get(id) ?? "").join(" ").trim() ||
      el.attrs.title || el.attrs.alt || "",
    disabled: el.attrs.disabled !== undefined,
    hidden: el.attrs.hidden !== undefined ||
      el.attrs["aria-hidden"] === "true" ||
      /display\s*:\s*none/i.test(el.attrs.style ?? ""),
    clickable: el.attrs.onclick !== undefined,
    // Inline onkeydown/onkeyup jelenléte jelzi a billentyűkezelőt; a
    // delegált (addEventListener) kezelő HTML-ből nem látszik — ezt az
    // audit őszintén nem tudja igazolni.
    keyboardHandler: el.attrs.onkeydown !== undefined ||
      el.attrs.onkeyup !== undefined || el.attrs.onkeypress !== undefined,
    contenteditable: el.attrs.contenteditable !== undefined &&
      el.attrs.contenteditable !== "false",
  }));
}

export function auditHtmlAccessibility(html: string): {
  ok: boolean; scorePct: number; elements: number;
  focusOrder: string[];
  keyboard: ReturnType<typeof auditKeyboard>;
  aria: ReturnType<typeof auditAria>;
  issues: string[]; note: string;
} {
  const keyboard = auditKeyboard(htmlToFocusElements(html));
  const aria = auditAria(html);
  const issues = [
    ...keyboard.issues.map((i) =>
      `[billentyűzet/${i.severity}] ${i.id}: ${i.message}`),
    ...aria.issues.map((i) =>
      `[aria/${i.severity}] <${i.tag}> ${i.message}`),
  ];
  return { ok: keyboard.ok && aria.ok,
    scorePct: clampPct((keyboard.scorePct + aria.scorePct) / 2),
    elements: aria.elements, focusOrder: keyboard.focusOrder,
    keyboard, aria, issues,
    note: "statikus HTML-audit: a JS-sel delegált billentyűkezelők és a " +
      "valódi fókuszláthatóság csak élő böngészőben igazolható" };
}

/* ------------------------------------------------------------------ */
/* 430: WCAG kontraszt valós színpárokra + javítási javaslat           */
/* ------------------------------------------------------------------ */

export interface ColorPair { id: string; fg: string; bg: string;
  largeText?: boolean }

const toHex = (r: number, g: number, b: number): string => "#" +
  [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v)))
    .toString(16).padStart(2, "0")).join("");

/** Előtérszín sötétítése/világosítása a célkontrasztig (ha elérhető). */
export function suggestContrastFix(fg: string, bg: string,
    targetRatio = 4.5): { color: string; ratio: number; reached: boolean } {
  const base = parseColor(fg);
  if (!base || !parseColor(bg))
    throw new Error(`ismeretlen szín: ${!base ? fg : bg}`);
  const current = contrastRatio(fg, bg);
  if (current >= targetRatio)
    return { color: toHex(base.r, base.g, base.b), ratio: current,
      reached: true };
  let best: { color: string; ratio: number } | null = null;
  for (const end of [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }]) {
    for (let step = 1; step <= 40; step++) {
      const t = step / 40;
      const c = toHex(base.r + (end.r - base.r) * t,
        base.g + (end.g - base.g) * t, base.b + (end.b - base.b) * t);
      const ratio = contrastRatio(c, bg);
      if (!best || ratio > best.ratio) best = { color: c, ratio };
      if (ratio >= targetRatio) return { color: c, ratio, reached: true };
    }
  }
  return { color: best!.color, ratio: best!.ratio, reached: false };
}

export function auditColorPairs(pairs: ColorPair[]): {
  ok: boolean; passRatePct: number;
  results: { id: string; fg: string; bg: string; ratio: number | null;
    required: number; pass: boolean; verdict: string;
    fix?: { color: string; ratio: number; reached: boolean } }[];
} {
  const results = pairs.map((p) => {
    const required = p.largeText ? 3 : 4.5;
    try {
      const w = wcagContrast(p.fg, p.bg);
      const pass = w.ratio >= required;
      return { id: p.id, fg: p.fg, bg: p.bg, ratio: w.ratio, required,
        pass, verdict: w.verdict,
        fix: pass ? undefined : suggestContrastFix(p.fg, p.bg, required) };
    } catch (e) {
      return { id: p.id, fg: p.fg, bg: p.bg, ratio: null, required,
        pass: false, verdict: (e as Error).message };
    }
  });
  const passed = results.filter((r) => r.pass).length;
  return { ok: results.every((r) => r.pass),
    passRatePct: results.length ? clampPct((passed / results.length) * 100) : 100,
    results };
}

/* ------------------------------------------------------------------ */
/* 431/432: csökkentett mozgás + érintési célpont valós bemenetre      */
/* ------------------------------------------------------------------ */

export function auditMotionAndTargets(input: {
  css?: string; html?: string; targets?: TouchTarget[];
  minPx?: number;
} = {}): {
  ok: boolean; scorePct: number; issues: string[];
  motion: ReturnType<typeof checkReducedMotionCss> | null;
  touch: ReturnType<typeof auditTouchTargets> | null;
  patchCss: string;
} {
  const issues: string[] = [];
  const motion = input.css !== undefined
    ? checkReducedMotionCss(input.css) : null;
  if (motion) issues.push(...motion.issues.map((i) => `[mozgás] ${i}`));
  if (input.html && /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/i
      .test(input.html))
    issues.push("[nagyítás] a viewport meta tiltja a nagyítást (WCAG-hiba)");
  if (input.html && !/<meta[^>]+name\s*=\s*["']viewport["']/i.test(input.html))
    issues.push("[nagyítás] hiányzik a viewport meta (mobil megjelenítés)");
  const touch = input.targets?.length
    ? auditTouchTargets(input.targets, { minPx: input.minPx }) : null;
  if (touch) for (const r of touch.results)
    if (!r.pass) issues.push(`[érintés] ${r.id}: ${r.issues.join("; ")}`);
  const patchCss = [
    ...(motion && !motion.ok ? [reducedMotionCss()] : []),
    ...(touch && !touch.ok ? [touchTargetCss(input.minPx ?? 44)] : []),
  ].join("\n");
  const parts = [motion ? (motion.ok ? 100 : 50) : null,
    touch?.passRatePct ?? null].filter((v): v is number => v !== null);
  return { ok: issues.length === 0,
    scorePct: parts.length
      ? clampPct(parts.reduce((a, b) => a + b, 0) / parts.length) : 100,
    issues, motion, touch, patchCss };
}

/* ------------------------------------------------------------------ */
/* 433: közérthető hibaüzenet-fordító élő használatra                  */
/* ------------------------------------------------------------------ */

const LIVE_ERROR_PATTERNS: { re: RegExp; code: string; hu: string }[] = [
  { re: /notallowederror|permission denied|engedely megtagadva/i,
    code: "forbidden", hu: "engedély megtagadva (mikrofon/kamera/helyzet)" },
  { re: /aborterror|aborted|megszakitva/i, code: "unknown",
    hu: "a műveletet megszakították" },
  { re: /quotaexceeded|storage.*full|tarhely.*betelt/i, code: "server",
    hu: "betelt a tárhely" },
  { re: /econnrefused|econnreset|enotfound|etimedout|fetch failed/i,
    code: "network", hu: "hálózati kapcsolat hiba" },
  { re: /syntaxerror|unexpected token|json/i, code: "server",
    hu: "hibás válasz érkezett a szervertől" },
  { re: /401|unauthorized|token expired|lejart.*munkamenet/i,
    code: "unauthorized", hu: "lejárt munkamenet" },
];

export function translateErrorLive(input: unknown): {
  code: string; title: string; message: string; action: string;
  retryable: boolean; text: string; matchedBy: string;
} {
  let raw = "";
  let status: number | null = null;
  if (typeof input === "number") status = input;
  else if (input instanceof Error) raw = `${input.name}: ${input.message}`;
  else if (input && typeof input === "object") {
    const o = input as Record<string, unknown>;
    if (typeof o.status === "number") status = o.status;
    raw = [o.code, o.name, o.message, o.error]
      .filter((v) => typeof v === "string").join(" ");
  } else raw = String(input ?? "");
  const norm = normalizeHu501b(raw);
  const live = LIVE_ERROR_PATTERNS.find((p) =>
    p.re.test(raw) || p.re.test(norm));
  const code = status !== null ? classifyError(status)
    : live?.code ?? classifyError(raw);
  const info = formatHuError(code);
  return { code, title: info.title, message: info.message,
    action: info.action, retryable: info.retryable, text: info.text,
    matchedBy: status !== null ? `HTTP ${status}`
      : live ? live.hu
      : HU_ERROR_MESSAGES[code] && code !== "unknown"
        ? "hibaüzenet-táblázat" : "ismeretlen → általános üzenet" };
}

export { HU_ERROR_MESSAGES };

/* ------------------------------------------------------------------ */
/* 439: nem-csak-szín jelölés ellenőrző valós HTML-re                  */
/* ------------------------------------------------------------------ */

export function auditHtmlStatusIndicators(html: string): {
  ok: boolean; checked: number;
  issues: { severity: "error" | "warning"; message: string }[];
  fixedBadges: string[];
} {
  const els = parseHtmlElements(html);
  const issues: { severity: "error" | "warning"; message: string }[] = [];
  const fixedBadges: string[] = [];
  let checked = 0;
  const statusWords = /(ok|rendben|siker|hiba|error|warning|figyelmeztetes|offline|pending|folyamatban)/i;
  for (const el of els) {
    const cls = el.attrs.class ?? "";
    const style = el.attrs.style ?? "";
    const looksStatus = statusWords.test(cls) ||
      /status|badge|dot|indicator|jelzes/i.test(cls);
    if (!looksStatus) continue;
    checked++;
    const hasText = Boolean(el.innerText.trim());
    const hasLabel = Boolean(el.attrs["aria-label"]?.trim() ||
      el.attrs.title?.trim());
    const hasIcon = /[✅⚠️⛔ℹ️⏳🔌✓✗!]/u.test(el.innerText);
    const colorOnly = /color|background/i.test(style) || looksStatus;
    if (colorOnly && !hasText && !hasLabel) {
      issues.push({ severity: "error",
        message: `<${el.tag} class="${cls}"> állapot csak színnel jelölve ` +
          "(nincs szöveg/aria-label)" });
      const kind = statusWords.exec(cls)?.[1] ?? "info";
      fixedBadges.push(renderStatusBadge(kind));
    } else if (hasText && !hasIcon && !hasLabel) {
      issues.push({ severity: "warning",
        message: `<${el.tag} class="${cls}"> szöveg van, de ikon/aria-label ` +
          "hiányzik a gyors felismeréshez" });
    }
  }
  // Strukturált bemenetre a 501b audit is élőben használható.
  return { ok: !issues.some((i) => i.severity === "error"),
    checked, issues, fixedBadges };
}

export { auditStatusIndicators, statusIndicator, renderStatusBadge };

/* ------------------------------------------------------------------ */
/* 440: nyilatkozat valós auditállapotból                              */
/* ------------------------------------------------------------------ */

export interface LiveAuditInput {
  appName?: string; version?: string; date?: string; contact?: string;
  html?: string; css?: string; colorPairs?: ColorPair[];
  targets?: TouchTarget[]; speechEnv?: SpeechEnvSnapshot;
  texts?: { id: string; text: string }[];
}

export function generateStatementFromAudits(input: LiveAuditInput = {}): {
  markdown: string; complete: boolean; missing: string[];
  conformance: "full" | "partial" | "none";
  limitations: string[]; measures: string[]; auditScorePct: number;
} {
  const limitations: string[] = [];
  const measures: string[] = [];
  const scores: number[] = [];
  if (input.html) {
    const a = auditHtmlAccessibility(input.html);
    scores.push(a.scorePct);
    measures.push(`billentyűzet/ARIA audit valós HTML-en (${a.scorePct}%, ` +
      `${a.elements} elem)`);
    for (const i of a.issues.filter((x) => x.includes("/error]")))
      limitations.push(i);
    const s = auditHtmlStatusIndicators(input.html);
    measures.push("nem-csak-szín állapotjelölés ellenőrzése");
    for (const i of s.issues.filter((x) => x.severity === "error"))
      limitations.push(`[színjelölés] ${i.message}`);
  }
  if (input.css !== undefined) {
    const rtl = auditCssRtlLive(input.css, input.html ?? "");
    scores.push(rtl.scorePct);
    measures.push(`RTL logikai CSS ellenőrzés (${rtl.scorePct}%)`);
    limitations.push(...rtl.issues.map((i) => `[rtl] ${i}`));
    const m = auditMotionAndTargets({ css: input.css, html: input.html,
      targets: input.targets });
    scores.push(m.scorePct);
    measures.push("csökkentett mozgás / nagyítás / érintési célpont ellenőrzés");
    limitations.push(...m.issues);
  } else if (input.targets?.length) {
    const m = auditMotionAndTargets({ targets: input.targets });
    scores.push(m.scorePct);
    measures.push("érintési célpontok (min. 44px) ellenőrzése");
    limitations.push(...m.issues);
  }
  if (input.colorPairs?.length) {
    const c = auditColorPairs(input.colorPairs);
    scores.push(c.passRatePct);
    measures.push(`WCAG kontraszt valós színpárokon (${c.passRatePct}% AA)`);
    for (const r of c.results.filter((x) => !x.pass))
      limitations.push(`[kontraszt] ${r.id}: ${r.fg}/${r.bg} ` +
        `${r.ratio ?? "?"}:1 < ${r.required}:1`);
  }
  if (input.speechEnv) {
    const sp = checkWebSpeech(input.speechEnv);
    measures.push("magyar hang (Web Speech) állapot-ellenőrzése");
    limitations.push(
      "a magyar hangfelismerés/felolvasás böngészőfüggő " +
      `(${sp.verdict}); élő hangteszt nem történt`);
  }
  if (input.texts?.length) {
    const t = auditTextsTerminology(input.texts);
    scores.push(t.scorePct);
    measures.push(`magyar terminológiai szójegyzék valós szövegeken ` +
      `(${t.scorePct}% tiszta)`);
    if (!t.ok) limitations.push(
      `[szójegyzék] ${t.totalFindings} kerülendő kifejezés a szövegekben`);
  }
  if (!measures.length) limitations.push(
    "valós auditbemenet (HTML/CSS/színpár) nélkül készült vázlat");
  const auditScorePct = scores.length
    ? clampPct(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  // Őszinte kapu: teljes megfelelést csak hibátlan valós audit + kapcsolat
  // és dátum mellett állítunk; külső audit híján ez önértékelés.
  const conformance = limitations.length === 0 && measures.length > 0
    ? "full" as const : "partial" as const;
  const stmt = generateAccessibilityStatement({
    appName: input.appName, version: input.version, date: input.date,
    contact: input.contact, conformance,
    knownLimitations: limitations,
    measures: measures.length ? measures : undefined,
    evaluationMethod: "Önértékelés valós bemeneteken futó automatikus " +
      `ellenőrzőkkel (összesített pontszám: ${auditScorePct}%); ` +
      "külső akadálymentességi audit és élő képernyőolvasó-teszt " +
      "még nem történt.",
  });
  return { ...stmt, limitations, measures, auditScorePct };
}

/* ------------------------------------------------------------------ */
/* Javaslatlista 424–440 őszinte státuszokkal                          */
/* ------------------------------------------------------------------ */

export type Proposal502bStatus = "implemented" | "partial" | "planned";
export interface Proposal502b {
  id: number; title: string; status: Proposal502bStatus; note: string;
}

export const PROPOSALS_502B: Proposal502b[] = [
  { id: 424, title: "Magyar hangfelismerés és felolvasás tesztelése",
    status: "partial",
    note: "Web Speech állapot-ellenőrző + mérőszkript + fallback kész; " +
      "böngészőfüggő, élő mikrofonos teszt nem futott" },
  { id: 425, title: "Magyar terminológiai szójegyzék",
    status: "implemented",
    note: "élő ellenőrző + javító valós szövegekre kész; CI/UI bekötés külön lépés" },
  { id: 426, title: "Pszeudolokalizációs teszt", status: "implemented",
    note: "generátor élő csomagra kulcsonkénti limittel, túlcsordulás-jelzéssel" },
  { id: 427, title: "RTL-előkészítés logikai CSS-sel", status: "partial",
    note: "élő CSS+HTML ellenőrző átalakítási diffel kész; felületi CSS átállítása nincs" },
  { id: 428, title: "Teljes billentyűzetes kezelhetőség", status: "partial",
    note: "valós HTML-ből fókuszsorrend-audit kész; élő böngészős fókuszteszt nincs" },
  { id: 429, title: "Képernyőolvasó-barát chat", status: "partial",
    note: "ARIA-audit valós HTML-re kész; chatfelület javítása/élő olvasóteszt nincs" },
  { id: 430, title: "WCAG AA kontraszt automatikus ellenőrzése",
    status: "implemented",
    note: "valós színpárok AA-ellenőrzése javítási javaslattal kész" },
  { id: 431, title: "Csökkentett mozgás és nagyítható felület",
    status: "partial",
    note: "valós CSS/HTML ellenőrző + javító CSS kész; felületbe kötés nincs" },
  { id: 432, title: "Mobil érintési célpontok", status: "partial",
    note: "mért célpontok 44px auditja + javító CSS kész; élő felület mérése nincs" },
  { id: 433, title: "Közérthető magyar hibaüzenetek",
    status: "implemented",
    note: "élő hibafordító (HTTP/Error/objektum) táblázattal kész; minden hibahely bekötése külön lépés" },
  { id: 436, title: "Közösségi fordítási folyamat", status: "partial",
    note: "nem e csomag tárgya; 501b állapotgép él, közösségi felület nincs" },
  { id: 437, title: "Nyelvválasztás megjegyzése felhasználónként",
    status: "partial",
    note: "nem e csomag tárgya; 501b logika él, valódi tároló bekötése nincs" },
  { id: 438, title: "Hangüzenetek átirata", status: "partial",
    note: "Web Speech átirat-értékelő hibakódokkal + fallback kész; " +
      "böngészőfüggő, szerveroldali motor nincs" },
  { id: 439, title: "Nem csak színnel jelölt állapotok", status: "partial",
    note: "valós HTML színjelölés-audit + javított jelvény kész; minden felületi állapot átállítása nincs" },
  { id: 440, title: "Akadálymentességi nyilatkozat", status: "partial",
    note: "valós auditállapotból generál korlátokkal; kitöltött kapcsolattal közzététel nincs" },
];

export function proposals502bSummary(): Record<Proposal502bStatus, number> {
  const out: Record<Proposal502bStatus, number> =
    { implemented: 0, partial: 0, planned: 0 };
  for (const p of PROPOSALS_502B) out[p.status]++;
  return out;
}

/* ------------------------------------------------------------------ */
/* Magyar parancsok                                                    */
/* ------------------------------------------------------------------ */

export interface Round502bContext extends LiveAuditInput {
  bundle?: Record<string, string>;
  bundleLimits?: Record<string, number>;
  statusItems?: { id: string; status: string; color?: string;
    icon?: string; label?: string }[];
  errorInput?: unknown;
  transcriptAlternatives?: { transcript: string; confidence?: number }[];
  transcriptError?: string;
}

const dropWords = (raw: string, n: number): string =>
  raw.split(/\s+/).slice(n).join(" ").trim();

export function handleRound502b(text: string,
    ctx: Round502bContext = {}): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const norm = normalizeHu501b(raw);

  if (/^(502b|424-440 elo|akadalymentesseg elo)( lista| allapot)?$/.test(norm)) {
    const s = proposals502bSummary();
    return [`424–440 élő bekötés: ${s.implemented} megvalósítva, ` +
      `${s.partial} részben, ${s.planned} tervezett ` +
      `(összesen ${PROPOSALS_502B.length}).`,
      ...PROPOSALS_502B.map((p) =>
        `- ${p.id} ${p.title}: ${p.status} — ${p.note}`),
    ].join("\n");
  }

  if (/^(hang allapot|webspeech|web speech)( ellenorzes)?$/.test(norm)) {
    if (!ctx.speechEnv) return [
      "🎙️ Web Speech állapothoz böngészős pillanatkép kell (böngészőfüggő).",
      "Futtasd a böngésző konzoljában, és add vissza az eredményt:",
      webSpeechProbeScript(),
    ].join("\n");
    const r = checkWebSpeech(ctx.speechEnv);
    return [`🎙️ ${r.verdict}.`,
      `STT: ${r.stt.available ? `✅ ${r.stt.via}, ${r.stt.huLang}` : "⛔"}` +
        (r.stt.blockers.length ? ` — ${r.stt.blockers.join("; ")}` : ""),
      `TTS magyar hang: ${r.tts.available
        ? `✅ ${r.tts.huVoice?.name} (${r.tts.huVoice?.lang})` : "⛔"}` +
        (r.tts.blockers.length ? ` — ${r.tts.blockers.join("; ")}` : ""),
      ...r.fallback.map((f) => `Fallback: ${f}.`),
    ].join("\n");
  }

  if (/^felolvasas terv\b/.test(norm)) {
    const payload = dropWords(raw, 2);
    if (!payload) return "Add meg a szöveget: „felolvasás terv Jó reggelt!”.";
    const r = planUtterances(payload, ctx.speechEnv ?? {});
    return [`Felolvasási terv: ${r.utterances.length} rész, ` +
      `magyar hang: ${r.huVoice ? "✅" : "⛔ (böngészőfüggő)"}.`,
      ...r.utterances.map((u, i) => `- ${i + 1}. [${u.lang}] ${u.text}`),
      ...(r.warning ? [`⚠️ ${r.warning}.`] : []),
    ].join("\n");
  }

  if (/^atirat ertekeles\b/.test(norm)) {
    const payload = dropWords(raw, 2);
    const r = evaluateLiveTranscript({
      alternatives: ctx.transcriptAlternatives ??
        (payload ? [{ transcript: payload }] : []),
      error: ctx.transcriptError });
    return r.hasText
      ? `📝 Átirat: ${r.text} (${r.reason}).`
      : `🔌 Átirat nem készült: ${r.reason}.`;
  }

  if (/^(szojegyzek elo|terminologia elo) ellenorzes\b/.test(norm)) {
    const payload = dropWords(raw, 3);
    const texts = ctx.texts ?? (payload ? [{ id: "szöveg", text: payload }] : []);
    if (!texts.length)
      return "Add meg a szöveget: „szójegyzék élő ellenőrzés Nyisd meg a dashboardot”.";
    const r = auditTextsTerminology(texts);
    if (r.ok) return `✅ Szójegyzék: ${texts.length} szöveg tiszta (${r.scorePct}%).`;
    return [`Szójegyzék: ${r.totalFindings} találat, ${r.scorePct}% tiszta.`,
      ...r.perText.filter((t) => !t.ok).map((t) =>
        `- ${t.id}: ${t.findings.map((f) =>
          `„${f.found}” → „${f.preferred}” (${f.count}×)`).join(", ")}` +
        `\n  Javítva: ${t.fixed}`),
    ].join("\n");
  }

  if (/^pszeudo csomag\b/.test(norm)) {
    let bundle = ctx.bundle;
    if (!bundle) {
      const payload = dropWords(raw, 2);
      bundle = {};
      for (const part of payload.split(";")) {
        const eq = part.indexOf("=");
        if (eq > 0) bundle[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
      }
    }
    if (!Object.keys(bundle).length)
      return "Formátum: „pszeudo csomag save=Mentés; hi=Szia {name}”.";
    const r = pseudolocalizeLiveBundle(bundle, { limits: ctx.bundleLimits });
    return [`Pszeudolokalizáció: ${r.entries.length} kulcs, ` +
      (r.ok ? "✅ nincs probléma." :
        `⚠️ túlcsordulás: ${r.overflowKeys.join(", ") || "egyéb"}.`),
      ...r.entries.map((e) => `- ${e.key}: ${e.pseudo}`),
    ].join("\n");
  }

  if (/^rtl elo ellenorzes\b/.test(norm)) {
    const css = ctx.css ?? dropWords(raw, 3);
    if (!css) return "Add meg a CSS-t: „rtl élő ellenőrzés .x{margin-left:8px}”.";
    const r = auditCssRtlLive(css, ctx.html ?? "");
    return [`RTL élő ellenőrzés: ${r.scorePct}% — ${r.verdict}.`,
      ...r.issues.map((i) => `- ⚠️ ${i}`),
      ...(r.findings ? [`Átalakítva:\n${r.convertedCss}`] : []),
    ].join("\n");
  }

  if (/^(html audit|billentyuzet aria audit)\b/.test(norm)) {
    const html = ctx.html ?? dropWords(raw, norm.startsWith("html") ? 2 : 3);
    if (!html) return "Add meg a HTML-t: „html audit <button></button>”.";
    const r = auditHtmlAccessibility(html);
    return [`HTML audit: ${r.scorePct}% (${r.elements} elem), ` +
      `fókuszsorrend: ${r.focusOrder.join(" → ") || "(nincs)"}.`,
      ...(r.issues.length ? r.issues.map((i) => `- ${i}`)
        : ["✅ Nincs találat."]),
      `Megjegyzés: ${r.note}.`,
    ].join("\n");
  }

  if (/^kontraszt parok\b/.test(norm)) {
    let pairs = ctx.colorPairs;
    if (!pairs?.length) {
      const colors = raw.match(/#[0-9a-fA-F]{3,8}/g) ?? [];
      pairs = [];
      for (let i = 0; i + 1 < colors.length; i += 2)
        pairs.push({ id: `pár-${pairs.length + 1}`,
          fg: colors[i]!, bg: colors[i + 1]! });
    }
    if (!pairs.length)
      return "Add meg a párokat: „kontraszt párok #000000 #ffffff #777777 #ffffff”.";
    const r = auditColorPairs(pairs);
    return [`Kontraszt párok: ${r.passRatePct}% felel meg AA-nak.`,
      ...r.results.map((x) => x.pass
        ? `- ✅ ${x.id}: ${x.fg}/${x.bg} ${x.ratio}:1 (kell ${x.required}:1)`
        : `- ⛔ ${x.id}: ${x.fg}/${x.bg} ${x.ratio ?? "?"}:1 ` +
          `(kell ${x.required}:1)` +
          (x.fix ? ` — javaslat: ${x.fix.color} (${x.fix.ratio}:1)` : "")),
    ].join("\n");
  }

  if (/^(mozgas erintes|csokkentett mozgas elo) ellenorzes\b/.test(norm)) {
    const targets = ctx.targets ?? [...raw.matchAll(/(\d+)\s*[x×]\s*(\d+)/g)]
      .map((m, i) => ({ id: `célpont-${i + 1}`,
        width: Number(m[1]), height: Number(m[2]) }));
    const r = auditMotionAndTargets({ css: ctx.css, html: ctx.html,
      targets: targets.length ? targets : undefined });
    if (ctx.css === undefined && !ctx.html && !targets.length)
      return "Adj CSS-t/HTML-t ctx-ben, vagy méreteket: " +
        "„mozgás érintés ellenőrzés 44x44 30x48”.";
    return [`Mozgás/érintés ellenőrzés: ${r.scorePct}%.`,
      ...(r.issues.length ? r.issues.map((i) => `- ⚠️ ${i}`)
        : ["✅ Nincs találat."]),
      ...(r.patchCss ? [`Javító CSS:\n${r.patchCss}`] : []),
    ].join("\n");
  }

  if (/^hiba forditas\b/.test(norm)) {
    const arg = dropWords(raw, 2);
    const input = ctx.errorInput ?? (/^\d{3}$/.test(arg) ? Number(arg) : arg);
    if (input === "" || input === undefined)
      return "Add meg: „hiba fordítás 404” vagy „hiba fordítás ECONNREFUSED”.";
    const r = translateErrorLive(input);
    return `${r.text}\n(Kód: ${r.code}, újrapróbálható: ` +
      `${r.retryable ? "igen" : "nem"}, felismerés: ${r.matchedBy}.)`;
  }

  if (/^szinjeloles ellenorzes\b/.test(norm)) {
    if (ctx.statusItems?.length) {
      const r = auditStatusIndicators(ctx.statusItems);
      return r.issues.length
        ? ["Színjelölés ellenőrzés:",
            ...r.issues.map((i) =>
              `- ${i.severity === "error" ? "⛔" : "⚠️"} ${i.id}: ${i.message}`),
          ].join("\n")
        : "✅ Színjelölés: minden állapot ikonnal és szöveggel jelölt.";
    }
    const html = ctx.html ?? dropWords(raw, 2);
    if (!html) return "Add meg a HTML-t: „színjelölés ellenőrzés <span class=\\\"status-ok\\\"></span>”.";
    const r = auditHtmlStatusIndicators(html);
    return [`Színjelölés ellenőrzés: ${r.checked} állapot-elem.`,
      ...(r.issues.length
        ? r.issues.map((i) =>
            `- ${i.severity === "error" ? "⛔" : "⚠️"} ${i.message}`)
        : ["✅ Nincs csak-szín jelölés."]),
      ...r.fixedBadges.map((b) => `Javított jelvény: ${b}`),
    ].join("\n");
  }

  if (/^nyilatkozat valos allapotbol\b/.test(norm)) {
    const r = generateStatementFromAudits(ctx);
    return r.markdown +
      `\n\nAuditpontszám: ${r.auditScorePct}%, megfelelés: ${r.conformance}.` +
      (r.complete ? "" :
        `\n⚠️ Hiányos nyilatkozat, kitöltendő: ${r.missing.join(", ")}. ` +
        "Közzétéve nincs.");
  }

  return null;
}
