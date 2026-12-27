// NovaSwarm 0.9.34 E csomag: maradék gated böngésző/voice/kamera +
// skill/plugin/hook + Claude Code engedélyek. Determinisztikus,
// tesztelhető motorok, saját implementációban:
// - voice/kamera eszköz- és OS-engedély kapu (alapból KI),
// - böngésző jelszómezőnél megállás és átadás Gábornak,
// - skill/plugin/MCP allowlist és kockázatpontozás,
// - hook esemény-motor sandbox kapuval,
// - Claude Code permission-mód politika (bypass csak jóváhagyással,
//   állandó bypass tilos),
// - settings egyesítés precedenciával (managed > CLI > local >
//   project > user),
// - approval-kártya tartalom-hash kötéssel és lejárattal; a mag
//   Google küldéshez/törléshez is használható.
// Minden motor tiszta függvény: nincs hálózati hívás, nincs fájlírás,
// nincs véletlen; az időt a hívó adja át (nowMs), a döntést a hívó
// köti be. Jelszót/OTP-t ez a modul soha nem kér, nem tölt ki és
// nem tárol — érzékeny mezőnél megáll és átad.
import { createHash } from "node:crypto";

/* ------------------------------------------------------------ */
/* Közös segédek                                                 */
/* ------------------------------------------------------------ */

export function normalizeHu934e(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** Kulcs szerint rendezett, determinisztikus JSON (hash-alap). */
export function canonicalJson934e(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return "[" + value.map((v) => canonicalJson934e(v)).join(",") + "]";
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return "{" + entries
    .map(([k, v]) => JSON.stringify(k) + ":" + canonicalJson934e(v))
    .join(",") + "}";
}

export function contentHash934e(value: unknown): string {
  return createHash("sha256").update(canonicalJson934e(value)).digest("hex");
}

const SECRET_KEY_RE =
  /(password|passwd|jelszo|token|secret|api[_-]?key|otp|one[_-]?time|pin|cvv|card[_-]?number)/i;

/** Titkos kulcsok értéke nem kerülhet előnézetbe/naplóba. */
export function redactSecrets934e(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((v) => redactSecrets934e(v));
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY_RE.test(k) ? "***" : redactSecrets934e(v);
    }
    return out;
  }
  return value;
}

/* ------------------------------------------------------------ */
/* (1) Voice/kamera eszköz- és OS-engedély kapu (alapból KI)     */
/* ------------------------------------------------------------ */

export type MediaKind = "voice" | "camera";
export type OsPermission = "granted" | "denied" | "prompt" | "unknown";

export interface MediaGateConfig {
  voiceEnabled: boolean;
  cameraEnabled: boolean;
}

/** Alapból minden KI: bekapcsolás csak Gábor kifejezett lépésével. */
export const DEFAULT_MEDIA_GATE: Readonly<MediaGateConfig> = Object.freeze({
  voiceEnabled: false,
  cameraEnabled: false,
});

export interface MediaGateInput {
  kind: MediaKind;
  /** Beállítás szerint engedélyezve van-e (hiányában KI). */
  enabled?: boolean;
  /** Van-e fizikai eszköz (mikrofon/kamera). */
  devicePresent?: boolean;
  /** Operációs rendszer engedélye. */
  osPermission?: OsPermission;
  /** Erre a munkamenetre Gábor jóváhagyta-e. */
  sessionApproved?: boolean;
  /** Látható/hallható felvételjelzés aktív-e. */
  recordingIndicator?: boolean;
}

export type MediaGateStatus =
  | "off" | "no-device" | "os-denied" | "needs-os-permission"
  | "needs-session-approval" | "needs-indicator" | "allowed";

export interface MediaGateDecision {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  kind: MediaKind;
  status: MediaGateStatus;
  reasonHu: string;
  nextStepHu: string;
}

const MEDIA_NAME_HU: Record<MediaKind, string> = {
  voice: "Voice (mikrofon)",
  camera: "Kamera",
};

/**
 * A kapu sorrendje szándékos: előbb a beállítás (alapból KI), aztán
 * az eszköz, az OS-engedély, a munkamenet-jóváhagyás és végül a
 * felvételjelzés. Bármelyik hiányzik, a kapu zárva marad.
 */
export function mediaGateDecision(input: MediaGateInput): MediaGateDecision {
  const kind = input.kind;
  const name = MEDIA_NAME_HU[kind] ?? String(kind);
  const base = { ok: true, allowed: false, gated: true, kind };
  if (input.enabled !== true) {
    return { ...base, status: "off",
      reasonHu: name + " alapból KI van kapcsolva.",
      nextStepHu: "Gábor kapcsolja be a beállításokban, ha kell." };
  }
  if (input.devicePresent !== true) {
    return { ...base, status: "no-device",
      reasonHu: name + ": nem található eszköz.",
      nextStepHu: "Eszköz csatlakoztatása után újra ellenőrizhető." };
  }
  if (input.osPermission === "denied") {
    return { ...base, status: "os-denied",
      reasonHu: name + ": az operációs rendszer megtagadta az engedélyt.",
      nextStepHu: "Az OS beállításaiban Gábor adhatja meg az engedélyt." };
  }
  if (input.osPermission !== "granted") {
    return { ...base, status: "needs-os-permission",
      reasonHu: name + ": OS-engedély még nincs megadva.",
      nextStepHu: "Az OS engedélykérő ablakában Gábor dönt." };
  }
  if (input.sessionApproved !== true) {
    return { ...base, status: "needs-session-approval",
      reasonHu: name + ": erre a munkamenetre nincs jóváhagyás.",
      nextStepHu: "Approval-kártyán Gábor hagyja jóvá ezt a munkamenetet." };
  }
  if (input.recordingIndicator !== true) {
    return { ...base, status: "needs-indicator",
      reasonHu: name + ": felvételjelzés nélkül nem indulhat.",
      nextStepHu: "A látható jelzést be kell kapcsolni indítás előtt." };
  }
  return { ok: true, allowed: true, gated: false, kind, status: "allowed",
    reasonHu: name + " kapuja nyitva: engedélyezett, eszköz és " +
      "OS-engedély megvan, a munkamenet jóváhagyva, jelzés aktív.",
    nextStepHu: "Indítható; leállításkor a jóváhagyás érvényét veszti." };
}

export function mediaGateStatusHu(
  config: Partial<MediaGateConfig> = {},
): string {
  const voice = config.voiceEnabled === true ? "BE" : "KI (alapból)";
  const camera = config.cameraEnabled === true ? "BE" : "KI (alapból)";
  return [
    "Voice/kamera kapu:",
    "- Voice (mikrofon): " + voice,
    "- Kamera: " + camera,
    "Nyitáshoz mind kell: bekapcsolás, meglévő eszköz, OS-engedély, " +
      "munkamenet-jóváhagyás és aktív felvételjelzés. Bármelyik " +
      "hiányában a kapu zárva marad.",
  ].join("\n");
}

/* ------------------------------------------------------------ */
/* (2) Böngésző: jelszómezőnél megállás és átadás                 */
/* ------------------------------------------------------------ */

export interface BrowserField {
  type?: string;
  name?: string;
  autocomplete?: string;
  label?: string;
}

export type BrowserFieldClass =
  | "password" | "one-time-code" | "payment-card" | "normal";

export function classifyBrowserField(field: BrowserField): BrowserFieldClass {
  const type = normalizeHu934e(field.type ?? "");
  const name = normalizeHu934e(
    [field.name ?? "", field.label ?? ""].join(" "));
  const autocomplete = normalizeHu934e(field.autocomplete ?? "");
  if (type === "password" || autocomplete.includes("password") ||
      /(^| )(password|passwd|jelszo)( |$)/.test(name)) {
    return "password";
  }
  if (autocomplete.includes("one-time-code") ||
      /(^| )(otp|2fa|mfa|totp|verification code|ellenorzo kod)( |$)/.test(name)) {
    return "one-time-code";
  }
  if (autocomplete.startsWith("cc-") ||
      /(card number|kartya szam|cvv|cvc)/.test(name)) {
    return "payment-card";
  }
  return "normal";
}

export interface SensitiveFieldScan {
  hasPasswordField: boolean;
  hasOneTimeCode: boolean;
  hasPaymentCard: boolean;
  sensitiveIndexes: number[];
  classes: BrowserFieldClass[];
}

export function scanBrowserFields(fields: BrowserField[]): SensitiveFieldScan {
  const classes = (fields ?? []).map((f) => classifyBrowserField(f));
  return {
    hasPasswordField: classes.includes("password"),
    hasOneTimeCode: classes.includes("one-time-code"),
    hasPaymentCard: classes.includes("payment-card"),
    sensitiveIndexes: classes
      .map((c, i) => (c === "normal" ? -1 : i))
      .filter((i) => i >= 0),
    classes,
  };
}

export type BrowserAction = "read" | "navigate" | "fill" | "submit" | "click";

export interface BrowserStepInput {
  url?: string;
  fields?: BrowserField[];
  action?: BrowserAction;
}

export interface BrowserStepDecision {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  action: "proceed" | "stop-and-handoff";
  reasonHu: string;
  handoffHu: string | null;
  resumeConditionHu: string | null;
  scan: SensitiveFieldScan;
}

/**
 * Érzékeny mező (jelszó/OTP/kártya) kitöltése vagy beküldése előtt a
 * böngésző megáll és átad Gábornak. Olvasás/navigálás mehet, de a
 * mező értékét a rendszer nem kéri, nem tölti és nem tárolja.
 */
export function browserStepDecision(
  input: BrowserStepInput,
): BrowserStepDecision {
  const scan = scanBrowserFields(input.fields ?? []);
  const action = input.action ?? "read";
  const writes = action === "fill" || action === "submit";
  const sensitive = scan.sensitiveIndexes.length > 0;
  if (sensitive && writes) {
    const what = scan.hasPasswordField ? "jelszómező"
      : scan.hasOneTimeCode ? "egyszeri kód (OTP) mező"
      : "bankkártya-mező";
    return {
      ok: true, allowed: false, gated: true, action: "stop-and-handoff",
      reasonHu: "Az oldalon " + what + " van: kitöltés/beküldés előtt " +
        "megállunk. Jelszót, OTP-t és kártyaadatot a rendszer nem " +
        "kér, nem tölt ki és nem tárol.",
      handoffHu: "Átadás Gábornak: ő írja be az adatot a saját " +
        "böngészőjében, majd jelzi, hogy kész.",
      resumeConditionHu: "Folytatás csak Gábor jelzése után, az " +
        "érzékeny lépés utáni állapottól.",
      scan,
    };
  }
  return {
    ok: true, allowed: true, gated: false, action: "proceed",
    reasonHu: sensitive
      ? "Érzékeny mező van az oldalon, de a lépés csak olvasás/" +
        "navigálás — a mező értékéhez nem nyúlunk."
      : "Nincs érzékeny mező, a lépés mehet.",
    handoffHu: null, resumeConditionHu: null, scan,
  };
}

/** Űrlapértékek maszkolása naplózás/előnézet előtt. */
export function redactBrowserForm(
  fields: BrowserField[],
  values: string[],
): string[] {
  return (values ?? []).map((v, i) => {
    const cls = fields?.[i] ? classifyBrowserField(fields[i]) : "normal";
    return cls === "normal" ? String(v ?? "") : "***";
  });
}

/* ------------------------------------------------------------ */
/* (3) Skill/plugin/MCP allowlist és kockázatpontozás            */
/* ------------------------------------------------------------ */

export type ExtensionKind = "skill" | "plugin" | "mcp";
export type ExtensionSource =
  | "builtin" | "official" | "community" | "local" | "unknown";
export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface ExtensionCandidate {
  id: string;
  name?: string;
  kind: ExtensionKind;
  source?: ExtensionSource;
  /** Kért jogosultságok: shell, network, filesystem-read,
   *  filesystem-write, secrets, browser, calendar, email, money... */
  permissions?: string[];
  signed?: boolean;
  versionPinned?: boolean;
  maintainerKnown?: boolean;
}

export interface ExtensionRisk {
  score: number; // 0..100, magasabb = kockázatosabb
  level: RiskLevel;
  factorsHu: string[];
}

const PERMISSION_RISK: Record<string, [number, string]> = {
  "shell": [30, "shell/terminál futtatás (+30)"],
  "secrets": [30, "titkokhoz/vault-hoz hozzáférés (+30)"],
  "money": [25, "pénzmozgás (+25)"],
  "network": [15, "hálózati hozzáférés (+15)"],
  "filesystem-write": [15, "fájlrendszer írása (+15)"],
  "browser": [10, "böngésző vezérlés (+10)"],
  "email": [10, "email hozzáférés (+10)"],
  "filesystem-read": [5, "fájlrendszer olvasása (+5)"],
  "calendar": [5, "naptár hozzáférés (+5)"],
};

export function riskLevelForScore(score: number): RiskLevel {
  if (score >= 70) return "critical";
  if (score >= 45) return "high";
  if (score >= 20) return "medium";
  return "low";
}

export function scoreExtensionRisk(
  candidate: ExtensionCandidate,
): ExtensionRisk {
  const factorsHu: string[] = [];
  let score = 0;
  const source = candidate.source ?? "unknown";
  const sourceRisk: Record<ExtensionSource, [number, string]> = {
    builtin: [0, "beépített forrás (+0)"],
    official: [5, "hivatalos forrás (+5)"],
    local: [10, "helyi, saját forrás (+10)"],
    community: [15, "közösségi forrás (+15)"],
    unknown: [25, "ismeretlen forrás (+25)"],
  };
  score += sourceRisk[source][0];
  factorsHu.push(sourceRisk[source][1]);
  for (const perm of candidate.permissions ?? []) {
    const entry = PERMISSION_RISK[normalizeHu934e(perm)];
    if (entry) {
      score += entry[0];
      factorsHu.push(entry[1]);
    } else {
      score += 10;
      factorsHu.push("ismeretlen jogosultság: " + perm + " (+10)");
    }
  }
  if (candidate.signed !== true && source !== "builtin") {
    score += 10;
    factorsHu.push("nincs aláírás (+10)");
  }
  if (candidate.versionPinned !== true && source !== "builtin") {
    score += 5;
    factorsHu.push("verzió nincs rögzítve (+5)");
  }
  if (candidate.maintainerKnown !== true && source !== "builtin") {
    score += 5;
    factorsHu.push("karbantartó nem ismert (+5)");
  }
  score = Math.min(100, score);
  return { score, level: riskLevelForScore(score), factorsHu };
}

export interface AllowlistEntry {
  id: string;
  kind?: ExtensionKind;
  /** Ennél magasabb kockázati ponttal az allowlist sem enged. */
  maxRisk?: number;
}

/** Alapból üres allowlist: ami nincs rajta, az nem fut. */
export const DEFAULT_EXTENSION_ALLOWLIST: readonly AllowlistEntry[] =
  Object.freeze([]);

export interface ExtensionGateOptions {
  approved?: boolean;
  sandboxPassed?: boolean;
  /** Alapértelmezett kockázati plafon allowlist-bejegyzés híján. */
  defaultMaxRisk?: number;
}

export interface ExtensionGateDecision {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  allowlisted: boolean;
  risk: ExtensionRisk;
  reasonHu: string;
  nextStepHu: string;
}

export function extensionGateDecision(
  candidate: ExtensionCandidate,
  allowlist: AllowlistEntry[] = [],
  options: ExtensionGateOptions = {},
): ExtensionGateDecision {
  const risk = scoreExtensionRisk(candidate);
  const entry = (allowlist ?? []).find((e) =>
    e.id === candidate.id && (e.kind === undefined || e.kind === candidate.kind));
  const base = { ok: true, allowed: false, gated: true,
    allowlisted: entry !== undefined, risk };
  if (!candidate.id || !candidate.kind) {
    return { ...base, ok: false, allowlisted: false,
      reasonHu: "Hiányzó azonosító vagy típus.",
      nextStepHu: "A jelölt adatait ki kell egészíteni." };
  }
  if (!entry) {
    return { ...base,
      reasonHu: "Nincs az allowlisten (" + candidate.kind + ": " +
        candidate.id + "), kockázat " + risk.score + "/100 (" +
        risk.level + "). Ami nincs az allowlisten, nem fut.",
      nextStepHu: "Gábor veheti fel az allowlistre a kockázat " +
        "ismeretében." };
  }
  const maxRisk = entry.maxRisk ?? options.defaultMaxRisk ?? 44;
  if (risk.score > maxRisk) {
    return { ...base,
      reasonHu: "Kockázat " + risk.score + "/100 (" + risk.level +
        ") a megengedett " + maxRisk + " fölött van; az allowlist " +
        "sem enged át.",
      nextStepHu: "Jogosultságok szűkítése vagy Gábor külön, " +
        "emelt plafonú allowlist-bejegyzése kell." };
  }
  const perms = (candidate.permissions ?? []).map(normalizeHu934e);
  const dangerous = perms.includes("shell") || perms.includes("secrets") ||
    perms.includes("money");
  if (dangerous && options.sandboxPassed !== true) {
    return { ...base,
      reasonHu: "Shell/titok/pénz jogosultság sandbox-teszt nélkül " +
        "nem futhat.",
      nextStepHu: "Sandboxban kell bizonyítania, utána újra kérhető." };
  }
  if ((dangerous || risk.level === "high") && options.approved !== true) {
    return { ...base,
      reasonHu: "Magas kockázatú jogosultsághoz jóváhagyás kell.",
      nextStepHu: "Approval-kártyán Gábor dönt." };
  }
  return { ok: true, allowed: true, gated: false, allowlisted: true, risk,
    reasonHu: "Allowlisten van, kockázat " + risk.score + "/100 (" +
      risk.level + ") a plafon (" + maxRisk + ") alatt.",
    nextStepHu: "Futtatható a megadott jogosultságokkal." };
}

export function validateAllowlist(entries: AllowlistEntry[]): {
  ok: boolean;
  errorsHu: string[];
  warningsHu: string[];
} {
  const errorsHu: string[] = [];
  const warningsHu: string[] = [];
  const seen = new Set<string>();
  for (const e of entries ?? []) {
    if (!e.id) errorsHu.push("Üres azonosítójú allowlist-bejegyzés.");
    const key = (e.kind ?? "*") + ":" + e.id;
    if (seen.has(key)) errorsHu.push("Duplikált bejegyzés: " + key);
    seen.add(key);
    if (e.maxRisk !== undefined && (e.maxRisk < 0 || e.maxRisk > 100)) {
      errorsHu.push("Érvénytelen maxRisk (" + e.id + "): " + e.maxRisk);
    }
    if ((e.maxRisk ?? 0) >= 70) {
      warningsHu.push("Kritikus kockázati plafon: " + e.id +
        " (" + e.maxRisk + ") — csak tudatos döntéssel.");
    }
  }
  return { ok: errorsHu.length === 0, errorsHu, warningsHu };
}

/* ------------------------------------------------------------ */
/* (4) Hook esemény-motor sandbox kapuval                         */
/* ------------------------------------------------------------ */

export const HOOK_EVENTS = [
  "session-start", "user-prompt", "pre-tool", "post-tool",
  "notification", "pre-compact", "subagent-stop", "session-stop",
] as const;
export type HookEvent = (typeof HOOK_EVENTS)[number];

export interface HookDef {
  id: string;
  event: HookEvent;
  /** Eszköznév-minta pre/post-tool eseményhez (pl. "Bash", "Edit|Write", "*"). */
  matcher?: string;
  command?: string;
  timeoutMs?: number;
  enabled?: boolean;
  /** Sandboxban fut-e (parancs-hooknál kötelező). */
  sandbox?: boolean;
  network?: boolean;
  writesFiles?: boolean;
}

export const HOOK_TIMEOUT_DEFAULT_MS = 5000;
export const HOOK_TIMEOUT_MAX_MS = 30000;

export function hookMatches(hook: HookDef, event: HookEvent,
  toolName?: string): boolean {
  if (hook.event !== event) return false;
  if (!hook.matcher || hook.matcher === "*") return true;
  if (!toolName) return false;
  return hook.matcher.split("|").map((s) => s.trim()).includes(toolName);
}

export function matchHooks(hooks: HookDef[], event: HookEvent,
  toolName?: string): HookDef[] {
  return (hooks ?? []).filter((h) => hookMatches(h, event, toolName));
}

export interface HookPlanOptions {
  sandboxAvailable?: boolean;
  approved?: boolean;
}

export interface HookPlan {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  hookId: string;
  event: HookEvent;
  timeoutMs: number;
  reasonHu: string;
  /** A hooknak átadható, titkoktól megtisztított payload. */
  sanitizedPayload: unknown;
}

/**
 * Parancs-hook csak sandboxban futhat: ha a hook nem sandboxos vagy a
 * sandbox nem elérhető, a kapu zárva marad (fail-closed). Hálózatot
 * vagy fájlírást kérő hookhoz jóváhagyás is kell.
 */
export function planHookExecution(
  hook: HookDef,
  event: HookEvent,
  payload: unknown = {},
  options: HookPlanOptions = {},
  toolName?: string,
): HookPlan {
  const timeoutMs = clampInt(hook.timeoutMs ?? HOOK_TIMEOUT_DEFAULT_MS,
    100, HOOK_TIMEOUT_MAX_MS);
  const sanitizedPayload = redactSecrets934e(payload ?? {});
  const base = { ok: true, allowed: false, gated: true,
    hookId: hook.id, event, timeoutMs, sanitizedPayload };
  if (!(HOOK_EVENTS as readonly string[]).includes(hook.event)) {
    return { ...base, ok: false,
      reasonHu: "Ismeretlen hook esemény: " + String(hook.event) };
  }
  if (hook.enabled !== true) {
    return { ...base, reasonHu: "A hook ki van kapcsolva (alapból KI)." };
  }
  if (!hookMatches(hook, event, toolName)) {
    return { ...base, gated: false,
      reasonHu: "Az esemény/minta nem illeszkedik, a hook nem fut." };
  }
  if (!hook.command) {
    return { ...base, ok: false,
      reasonHu: "Parancs nélküli hook nem futtatható." };
  }
  if (hook.sandbox !== true) {
    return { ...base,
      reasonHu: "Parancs-hook csak sandboxban futhat; ez a hook " +
        "nincs sandboxra jelölve." };
  }
  if (options.sandboxAvailable !== true) {
    return { ...base,
      reasonHu: "A sandbox nem elérhető, a hook nem fut (fail-closed)." };
  }
  if ((hook.network === true || hook.writesFiles === true) &&
      options.approved !== true) {
    return { ...base,
      reasonHu: "Hálózatot/fájlírást kérő hookhoz jóváhagyás kell." };
  }
  return { ok: true, allowed: true, gated: false, hookId: hook.id,
    event, timeoutMs, sanitizedPayload,
    reasonHu: "Hook futhat sandboxban, időkorlát " + timeoutMs + " ms." };
}

export interface HookResultInterpretation {
  decision: "allow" | "block" | "warn";
  reasonHu: string;
}

/** Kilépési kód: 0 = enged, 2 = blokkol, egyéb = figyelmeztetés.
 *  JSON kimenetben a decision:"block" szintén blokkol. */
export function interpretHookResult(result: {
  exitCode: number;
  stdoutJson?: { decision?: string; reason?: string } | null;
  stderr?: string;
}): HookResultInterpretation {
  if (result.stdoutJson?.decision === "block") {
    return { decision: "block",
      reasonHu: "A hook blokkol: " +
        (result.stdoutJson.reason ?? "indok nélkül") };
  }
  if (result.exitCode === 2) {
    return { decision: "block",
      reasonHu: "A hook blokkol (kilépési kód 2)" +
        (result.stderr ? ": " + result.stderr.slice(0, 200) : ".") };
  }
  if (result.exitCode === 0) {
    return { decision: "allow", reasonHu: "A hook engedte a lépést." };
  }
  return { decision: "warn",
    reasonHu: "A hook hibával lépett ki (" + result.exitCode +
      "), a lépés figyelmeztetéssel mehet tovább." };
}

/* ------------------------------------------------------------ */
/* (5) Claude Code permission-mód politika                        */
/* ------------------------------------------------------------ */

export const PERMISSION_MODES = [
  "default", "plan", "acceptEdits", "dontAsk", "bypassPermissions",
] as const;
export type PermissionMode = (typeof PERMISSION_MODES)[number];

export type PermissionScope = "session" | "project" | "user" | "permanent";

export const BYPASS_MAX_MINUTES = 60;

export interface PermissionModeOptions {
  approved?: boolean;
  scope?: PermissionScope;
  durationMinutes?: number;
  runningAsRoot?: boolean;
}

export interface PermissionModeDecision {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  mode: PermissionMode;
  effectiveMinutes: number | null;
  reasonHu: string;
  warningsHu: string[];
}

/**
 * Bypass csak jóváhagyással, csak munkamenetre, időkorláttal;
 * állandó (project/user/permanent) bypass tilos. Rootként bypass
 * egyáltalán nem engedett. A dontAsk szintén emelt mód.
 */
export function permissionModeDecision(
  mode: PermissionMode,
  options: PermissionModeOptions = {},
): PermissionModeDecision {
  const warningsHu: string[] = [];
  const base = { ok: true, allowed: false, gated: true, mode,
    effectiveMinutes: null as number | null, warningsHu };
  if (!(PERMISSION_MODES as readonly string[]).includes(mode)) {
    return { ...base, ok: false,
      reasonHu: "Ismeretlen permission mód: " + String(mode) };
  }
  if (mode === "default" || mode === "plan") {
    return { ...base, allowed: true, gated: false,
      reasonHu: mode === "plan"
        ? "Plan mód: csak olvasás és tervezés, mindig engedett."
        : "Default mód: minden érzékeny lépés engedélyt kér." };
  }
  if (mode === "acceptEdits") {
    if (options.scope === "permanent") {
      warningsHu.push("Állandó acceptEdits helyett munkamenet-szintű " +
        "használat javasolt.");
    }
    return { ...base, allowed: true, gated: false,
      reasonHu: "acceptEdits: fájlszerkesztés kérdezés nélkül, " +
        "parancsok továbbra is engedélyhez kötöttek." };
  }
  // dontAsk és bypassPermissions: emelt módok.
  const label = mode === "bypassPermissions" ? "Bypass" : "dontAsk";
  if (mode === "bypassPermissions" && options.runningAsRoot === true) {
    return { ...base,
      reasonHu: "Bypass rootként tilos." };
  }
  const scope = options.scope ?? "session";
  if (scope !== "session") {
    return { ...base,
      reasonHu: "Állandó " + label + " tilos (" + scope +
        " hatókör): csak munkamenetre adható." };
  }
  if (options.approved !== true) {
    return { ...base,
      reasonHu: label + " csak Gábor jóváhagyásával kapcsolható be." };
  }
  const requested = options.durationMinutes ?? BYPASS_MAX_MINUTES;
  const effectiveMinutes = clampInt(requested, 1, BYPASS_MAX_MINUTES);
  if (requested > BYPASS_MAX_MINUTES) {
    warningsHu.push("Az időkorlát " + BYPASS_MAX_MINUTES +
      " percre vágva (kért: " + requested + ").");
  }
  warningsHu.push(label + " alatt nincs engedélykérés; lejáratkor " +
    "automatikusan default módra áll vissza.");
  return { ...base, allowed: true, gated: false, effectiveMinutes,
    reasonHu: label + " jóváhagyva erre a munkamenetre, " +
      effectiveMinutes + " percre." };
}

export function recommendPermissionMode(task: {
  readOnly?: boolean;
  editsFiles?: boolean;
  runsCommands?: boolean;
}): { mode: PermissionMode; reasonHu: string } {
  if (task.readOnly) {
    return { mode: "plan",
      reasonHu: "Csak olvasó feladatra a plan mód a legbiztonságosabb." };
  }
  if (task.editsFiles && !task.runsCommands) {
    return { mode: "acceptEdits",
      reasonHu: "Szerkesztés parancs nélkül: acceptEdits elég." };
  }
  return { mode: "default",
    reasonHu: "Parancsot is futtató feladatra default mód javasolt; " +
      "bypass csak külön jóváhagyással, munkamenetre." };
}

/** Tartós settings-ben szereplő bypass/dontAsk hiba. */
export function validatePersistentPermissionSettings(settings: {
  permissions?: { defaultMode?: string };
} | null | undefined): { ok: boolean; errorsHu: string[] } {
  const errorsHu: string[] = [];
  const mode = settings?.permissions?.defaultMode;
  if (mode === "bypassPermissions" || mode === "dontAsk") {
    errorsHu.push("Állandó " + mode + " tilos a settings-ben; csak " +
      "jóváhagyott munkamenetre adható.");
  } else if (mode !== undefined &&
      !(PERMISSION_MODES as readonly string[]).includes(mode)) {
    errorsHu.push("Ismeretlen defaultMode: " + mode);
  }
  return { ok: errorsHu.length === 0, errorsHu };
}

/* ------------------------------------------------------------ */
/* (6) Settings egyesítés precedenciával                          */
/* ------------------------------------------------------------ */

/** Legmagasabb precedencia elöl (Claude Code sorrend). */
export const SETTINGS_PRECEDENCE = [
  "managed", "cli", "local", "project", "user",
] as const;
export type SettingsLayer = (typeof SETTINGS_PRECEDENCE)[number];

export type SettingsObject = Record<string, unknown>;

export interface MergedSettings {
  settings: SettingsObject;
  /** Pontozott útvonal -> melyik réteg adta a nyertes értéket. */
  provenance: Record<string, SettingsLayer>;
  warningsHu: string[];
}

function isPlainObject(v: unknown): v is SettingsObject {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function mergeInto(
  target: SettingsObject,
  source: SettingsObject,
  layer: SettingsLayer,
  prefix: string,
  provenance: Record<string, SettingsLayer>,
): void {
  for (const [key, value] of Object.entries(source)) {
    const path = prefix ? prefix + "." + key : key;
    const existing = target[key];
    if (isPlainObject(value) && isPlainObject(existing)) {
      mergeInto(existing, value, layer, path, provenance);
    } else if (Array.isArray(value) && Array.isArray(existing)) {
      // Tömbök (pl. permissions.allow/deny) egyesülnek, duplikátum
      // nélkül: alacsonyabb réteg nem tud deny-t elvenni.
      const merged = [...existing];
      for (const item of value) {
        if (!merged.some((m) =>
          canonicalJson934e(m) === canonicalJson934e(item))) {
          merged.push(item);
        }
      }
      target[key] = merged;
      provenance[path] = layer;
    } else if (existing === undefined) {
      target[key] = isPlainObject(value)
        ? JSON.parse(JSON.stringify(value)) as SettingsObject
        : Array.isArray(value) ? [...value] : value;
      if (isPlainObject(value)) {
        const walk = (obj: SettingsObject, p: string) => {
          for (const [k, v] of Object.entries(obj)) {
            const pp = p + "." + k;
            if (isPlainObject(v)) walk(v, pp);
            else provenance[pp] = layer;
          }
        };
        walk(value, path);
      } else {
        provenance[path] = layer;
      }
    }
    // Ha már van érték magasabb precedenciájú rétegtől, az nyer.
  }
}

/**
 * Rétegek egyesítése precedenciával. Biztonsági felülírás: tartós
 * rétegből (managed/local/project/user) érkező bypass/dontAsk
 * defaultMode nem léphet életbe — defaultra áll vissza, figyelmeztetéssel.
 * CLI rétegből is csak jóváhagyással.
 */
export function mergeSettings(
  layers: Partial<Record<SettingsLayer, SettingsObject>>,
  options: { bypassApproved?: boolean } = {},
): MergedSettings {
  const settings: SettingsObject = {};
  const provenance: Record<string, SettingsLayer> = {};
  const warningsHu: string[] = [];
  for (const layer of SETTINGS_PRECEDENCE) {
    const source = layers?.[layer];
    if (isPlainObject(source)) {
      mergeInto(settings, source, layer, "", provenance);
    }
  }
  const permissions = settings.permissions;
  if (isPlainObject(permissions)) {
    const mode = permissions.defaultMode;
    if (mode === "bypassPermissions" || mode === "dontAsk") {
      const from = provenance["permissions.defaultMode"];
      if (from !== "cli" || options.bypassApproved !== true) {
        permissions.defaultMode = "default";
        warningsHu.push("Állandó/jóváhagyás nélküli " + String(mode) +
          " (" + String(from) + " réteg) visszaállítva default módra: " +
          "bypass csak jóváhagyással, munkamenetre adható.");
      }
    }
  }
  return { settings, provenance, warningsHu };
}

export function explainSettingProvenance(
  merged: MergedSettings,
  path: string,
): string {
  const layer = merged.provenance[path];
  return layer
    ? path + " értéke a(z) " + layer + " rétegből jön."
    : path + " nincs beállítva egyik rétegben sem.";
}

/* ------------------------------------------------------------ */
/* (7) Approval-kártya: tartalom-hash kötés és lejárat            */
/* ------------------------------------------------------------ */

export type ApprovalKind =
  | "generic" | "google-send" | "google-delete" | "permission"
  | "extension" | "media" | "hook";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired";

export const APPROVAL_TTL_DEFAULT_MINUTES = 10;
export const APPROVAL_TTL_MAX_MINUTES = 60;

export interface ApprovalCard {
  id: string;
  kind: ApprovalKind;
  action: string;
  titleHu: string;
  /** A jóváhagyandó tartalom hash-e: bármilyen módosítás érvénytelenít. */
  contentHash: string;
  createdAtMs: number;
  expiresAtMs: number;
  ttlMinutes: number;
  status: ApprovalStatus;
  requestedBy: string;
  /** Titkoktól megtisztított, rövid előnézet a kártyára. */
  previewHu: string;
}

export interface ApprovalCardInput {
  kind?: ApprovalKind;
  action: string;
  titleHu?: string;
  /** A pontos tartalom, amire a jóváhagyás vonatkozik. */
  payload: unknown;
  nowMs: number;
  ttlMinutes?: number;
  requestedBy?: string;
}

function previewOf(payload: unknown): string {
  const text = canonicalJson934e(redactSecrets934e(payload));
  return text.length > 240 ? text.slice(0, 237) + "..." : text;
}

export function createApprovalCard(input: ApprovalCardInput): ApprovalCard {
  const ttlMinutes = clampInt(
    input.ttlMinutes ?? APPROVAL_TTL_DEFAULT_MINUTES,
    1, APPROVAL_TTL_MAX_MINUTES);
  const contentHash = contentHash934e({
    kind: input.kind ?? "generic",
    action: input.action,
    payload: input.payload,
  });
  const id = "apr-" + createHash("sha256")
    .update(contentHash + ":" + String(input.nowMs))
    .digest("hex").slice(0, 12);
  return {
    id,
    kind: input.kind ?? "generic",
    action: input.action,
    titleHu: input.titleHu ?? input.action,
    contentHash,
    createdAtMs: input.nowMs,
    expiresAtMs: input.nowMs + ttlMinutes * 60000,
    ttlMinutes,
    status: "pending",
    requestedBy: input.requestedBy ?? "novaswarm",
    previewHu: previewOf(input.payload),
  };
}

export type ApprovalVerifyStatus =
  | "valid" | "expired" | "hash-mismatch" | "already-decided";

export interface ApprovalVerification {
  valid: boolean;
  status: ApprovalVerifyStatus;
  reasonHu: string;
}

/**
 * A kártya csak akkor érvényes, ha még nem döntöttek róla, nem járt
 * le, és a jelenlegi tartalom hash-e egyezik a kártyán lévővel —
 * módosított címzett/tárgy/törzs esetén új kártya kell.
 */
export function verifyApprovalCard(
  card: ApprovalCard,
  currentPayload: unknown,
  nowMs: number,
): ApprovalVerification {
  if (card.status !== "pending") {
    return { valid: false, status: "already-decided",
      reasonHu: "A kártyáról már döntöttek (" + card.status + ")." };
  }
  if (nowMs > card.expiresAtMs) {
    return { valid: false, status: "expired",
      reasonHu: "A kártya lejárt (" + card.ttlMinutes +
        " perc), új jóváhagyás kell." };
  }
  const currentHash = contentHash934e({
    kind: card.kind, action: card.action, payload: currentPayload,
  });
  if (currentHash !== card.contentHash) {
    return { valid: false, status: "hash-mismatch",
      reasonHu: "A tartalom megváltozott a kártya kiállítása óta " +
        "(hash nem egyezik), új kártya kell." };
  }
  return { valid: true, status: "valid",
    reasonHu: "A kártya érvényes: tartalom változatlan, nem járt le." };
}

export interface ApprovalDecisionResult {
  ok: boolean;
  card: ApprovalCard;
  reasonHu: string;
}

/** Döntés rögzítése; az eredeti kártya nem módosul (új példány). */
export function decideApprovalCard(
  card: ApprovalCard,
  decision: "approve" | "reject",
  currentPayload: unknown,
  nowMs: number,
): ApprovalDecisionResult {
  if (decision === "reject") {
    if (card.status !== "pending") {
      return { ok: false, card,
        reasonHu: "Már eldöntött kártya nem utasítható el újra." };
    }
    return { ok: true, card: { ...card, status: "rejected" },
      reasonHu: "Elutasítva; a művelet nem hajtódik végre." };
  }
  const verification = verifyApprovalCard(card, currentPayload, nowMs);
  if (!verification.valid) {
    const status: ApprovalStatus =
      verification.status === "expired" ? "expired" : card.status;
    return { ok: false, card: { ...card, status },
      reasonHu: "Nem hagyható jóvá: " + verification.reasonHu };
  }
  return { ok: true, card: { ...card, status: "approved" },
    reasonHu: "Jóváhagyva; a művelet pontosan ezzel a tartalommal " +
      "hajtható végre." };
}

/** Végrehajtás előtti utolsó ellenőrzés jóváhagyott kártyára. */
export function isApprovalUsableFor(
  card: ApprovalCard,
  currentPayload: unknown,
  nowMs: number,
): boolean {
  if (card.status !== "approved") return false;
  if (nowMs > card.expiresAtMs) return false;
  return contentHash934e({
    kind: card.kind, action: card.action, payload: currentPayload,
  }) === card.contentHash;
}

/** Google küldés (Gmail/naptár-meghívó stb.) approval-kártyája. */
export function createGoogleSendApproval(input: {
  service: "gmail" | "calendar" | "drive-share";
  to: string[];
  subject?: string;
  body?: string;
  nowMs: number;
  ttlMinutes?: number;
}): ApprovalCard {
  const payload = {
    service: input.service,
    to: [...input.to].sort(),
    subject: input.subject ?? "",
    body: input.body ?? "",
  };
  return createApprovalCard({
    kind: "google-send",
    action: "google-send:" + input.service,
    titleHu: "Google küldés (" + input.service + ") címzett: " +
      payload.to.join(", ") +
      (payload.subject ? " — " + payload.subject : ""),
    payload,
    nowMs: input.nowMs,
    ttlMinutes: input.ttlMinutes,
  });
}

/** Google törlés approval-kártyája: pontos erőforráshoz kötve. */
export function createGoogleDeleteApproval(input: {
  service: "gmail" | "calendar" | "drive" | "tasks";
  resourceId: string;
  resourceTitle?: string;
  nowMs: number;
  ttlMinutes?: number;
}): ApprovalCard {
  const payload = {
    service: input.service,
    resourceId: input.resourceId,
    resourceTitle: input.resourceTitle ?? "",
  };
  return createApprovalCard({
    kind: "google-delete",
    action: "google-delete:" + input.service,
    titleHu: "Google törlés (" + input.service + "): " +
      (payload.resourceTitle || payload.resourceId),
    payload,
    nowMs: input.nowMs,
    ttlMinutes: input.ttlMinutes,
  });
}

/* ------------------------------------------------------------ */
/* Összefoglaló és magyar parancsok                               */
/* ------------------------------------------------------------ */

export function round934eSummary(): {
  mediaKinds: number;
  mediaDefaultOff: boolean;
  extensionKinds: number;
  defaultAllowlistSize: number;
  hookEvents: number;
  permissionModes: number;
  bypassMaxMinutes: number;
  settingsLayers: number;
  approvalTtlDefaultMinutes: number;
  noteHu: string;
} {
  return {
    mediaKinds: 2,
    mediaDefaultOff: !DEFAULT_MEDIA_GATE.voiceEnabled &&
      !DEFAULT_MEDIA_GATE.cameraEnabled,
    extensionKinds: 3,
    defaultAllowlistSize: DEFAULT_EXTENSION_ALLOWLIST.length,
    hookEvents: HOOK_EVENTS.length,
    permissionModes: PERMISSION_MODES.length,
    bypassMaxMinutes: BYPASS_MAX_MINUTES,
    settingsLayers: SETTINGS_PRECEDENCE.length,
    approvalTtlDefaultMinutes: APPROVAL_TTL_DEFAULT_MINUTES,
    noteHu: "Voice/kamera alapból KI, jelszómezőnél megállás és " +
      "átadás, skill/plugin/MCP csak allowlistről kockázatplafonnal, " +
      "hook csak sandboxban, bypass csak jóváhagyással munkamenetre " +
      "(állandó bypass tilos), approval-kártya hash-kötéssel és " +
      "lejárattal (Google küldés/törlés magja is).",
  };
}

export function handleRound934e(text: string): string | null {
  const t = normalizeHu934e(text);
  if (!t) return null;
  if (t.includes("voice kapu") || t.includes("kamera kapu") ||
      t.includes("mikrofon kapu")) {
    return mediaGateStatusHu();
  }
  if (t.includes("plugin allowlist") || t.includes("skill allowlist") ||
      t.includes("mcp allowlist") || t.includes("allowlist")) {
    return [
      "Skill/plugin/MCP allowlist:",
      "- Alapból üres: ami nincs az allowlisten, nem fut.",
      "- Kockázatpontozás 0-100: shell/titok +30, pénz +25, " +
        "hálózat/fájlírás +15, ismeretlen forrás +25, aláírás " +
        "hiánya +10 stb.",
      "- Szintek: low <20, medium 20-44, high 45-69, critical 70+.",
      "- Alapplafon 44 pont; fölötte az allowlist sem enged át.",
      "- Shell/titok/pénz jogosultsághoz sandbox-teszt és " +
        "jóváhagyás is kell.",
    ].join("\n");
  }
  if (t.includes("approval kartya") || t.includes("jovahagyas kartya") ||
      t.includes("approval-kartya")) {
    return [
      "Approval-kártya:",
      "- A kártya a pontos tartalom hash-éhez kötött: módosított " +
        "címzett/tárgy/törzs esetén érvénytelen, új kártya kell.",
      "- Lejárat alapból " + APPROVAL_TTL_DEFAULT_MINUTES +
        " perc (max " + APPROVAL_TTL_MAX_MINUTES + ").",
      "- Ugyanez a mag használható Google küldéshez és törléshez: " +
        "a kártya címzettet/tárgyat, illetve a törlendő erőforrás " +
        "azonosítóját rögzíti.",
      "- Elutasított vagy lejárt kártyával a művelet nem hajtódik végre.",
    ].join("\n");
  }
  if (t.includes("permission mod") || t.includes("engedely mod") ||
      t.includes("bypass")) {
    return [
      "Claude Code permission módok: " + PERMISSION_MODES.join(", ") + ".",
      "- plan: csak olvasás/tervezés. default: érzékeny lépés engedélyt kér.",
      "- acceptEdits: szerkesztés kérdezés nélkül, parancs engedélyhez kötött.",
      "- bypassPermissions és dontAsk: csak Gábor jóváhagyásával, " +
        "csak munkamenetre, max " + BYPASS_MAX_MINUTES + " percre.",
      "- Állandó bypass tilos: project/user settings-ben nem " +
        "szerepelhet, rootként egyáltalán nem kapcsolható.",
      "- Settings precedencia: " + SETTINGS_PRECEDENCE.join(" > ") + ".",
    ].join("\n");
  }
  if (t.includes("bongeszo jelszo") || t.includes("jelszomezo")) {
    return "Böngésző jelszómezőnél megáll és átad Gábornak: jelszót, " +
      "OTP-t és kártyaadatot a rendszer nem kér, nem tölt ki és nem " +
      "tárol. Folytatás csak Gábor jelzése után.";
  }
  if (t.includes("hook motor") || t.includes("hook esemeny")) {
    return "Hook esemény-motor: események " + HOOK_EVENTS.join(", ") +
      ". Parancs-hook csak sandboxban futhat (fail-closed), " +
      "időkorlát alapból " + HOOK_TIMEOUT_DEFAULT_MS + " ms, max " +
      HOOK_TIMEOUT_MAX_MS + " ms; hálózat/fájlírás jóváhagyáshoz kötött.";
  }
  if (t.includes("settings egyesites") || t.includes("settings precedencia")) {
    return "Settings egyesítés precedenciával: " +
      SETTINGS_PRECEDENCE.join(" > ") +
      ". Skalárnál a magasabb réteg nyer, tömbök (allow/deny) " +
      "egyesülnek; tartós rétegből érkező bypass defaultra áll vissza.";
  }
  return null;
}
