// NovaSwarm 0.9.28 (5. csomag): 401–500 javaslatok determinisztikus magja.
// Biztonság/adatvédelem, magyar nyelv/i18n, üzemeltetés/backup/OTA,
// dokumentáció/közösség, tesztelés/minőség. Csak tiszta függvények:
// nincs I/O, nincs hálózat, az idő mindig bemenet (now), így tesztelhető.
// Őszinte korlát: ami UI-t, élő szolgáltatást vagy hardvert igényel
// (passkey, vault-rotáció, Pi-terhelésteszt stb.), az "planned" státuszú.
import { createHash, createHmac } from "node:crypto";

/* ------------------------------------------------------------------ */
/* 407/411: titokszivárgás-szkenner és redakció (értéket sosem ad ki) */
/* ------------------------------------------------------------------ */

export interface SecretFinding {
  kind: string; // pl. "aws-access-key"
  label: string; // magyar megnevezés
  count: number;
  lines: number[]; // 1-alapú sorszámok, érték nélkül
}

const SECRET_PATTERNS: { kind: string; label: string; re: RegExp }[] = [
  { kind: "private-key", label: "privát kulcs blokk",
    re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g },
  { kind: "aws-access-key", label: "AWS access key",
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: "github-token", label: "GitHub token",
    re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{22,}\b/g },
  { kind: "anthropic-key", label: "Anthropic API-kulcs",
    re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g },
  { kind: "openai-key", label: "OpenAI API-kulcs",
    re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g },
  { kind: "google-api-key", label: "Google API-kulcs",
    re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: "slack-token", label: "Slack token",
    re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { kind: "telegram-bot-token", label: "Telegram bot token",
    re: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/g },
  { kind: "jwt", label: "JWT token",
    re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { kind: "bearer-token", label: "Authorization Bearer token",
    re: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi },
  { kind: "url-credential", label: "URL-be ágyazott jelszó",
    re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]{4,}@/gi },
  { kind: "password-assignment", label: "jelszó hozzárendelés",
    re: /\b(?:password|passwd|pwd|jelsz[óo])\s*[:=]\s*["']?[^\s"']{4,}/gi },
  { kind: "api-key-assignment", label: "API-kulcs hozzárendelés",
    re: /\b(?:api[_-]?key|secret|token|access[_-]?key)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{12,}/gi },
];

// Nyilvánvalóan minta/teszt értékek nem riasztanak (allowlist, 407).
const PLACEHOLDER = /(?:example|minta|placeholder|xxxx|your[-_ ]|changeme|dummy|fake|teszt)/i;

export function scanSecrets(text: string): {
  clean: boolean; total: number; findings: SecretFinding[];
} {
  const lines = String(text ?? "").split("\n");
  const findings: SecretFinding[] = [];
  for (const p of SECRET_PATTERNS) {
    const hitLines: number[] = [];
    let count = 0;
    lines.forEach((line, idx) => {
      p.re.lastIndex = 0;
      for (const m of line.matchAll(p.re)) {
        if (PLACEHOLDER.test(m[0])) continue;
        count++;
        if (!hitLines.includes(idx + 1)) hitLines.push(idx + 1);
      }
    });
    if (count > 0) findings.push({ kind: p.kind, label: p.label, count, lines: hitLines });
  }
  const total = findings.reduce((s, f) => s + f.count, 0);
  return { clean: total === 0, total, findings };
}

/** 411: naplóredakció — a találatokat maszkolja, sortörést is semlegesít. */
export function redactSecrets(text: string): string {
  let out = String(text ?? "");
  for (const p of SECRET_PATTERNS) {
    p.re.lastIndex = 0;
    out = out.replace(p.re, (m) =>
      PLACEHOLDER.test(m) ? m : `[REDAKTÁLVA:${p.kind}]`);
  }
  return out;
}

/* -------------------------------------------------------- */
/* Jelszóerősség-becslő (értéket nem ad vissza, csak pont)  */
/* -------------------------------------------------------- */

const COMMON_PASSWORDS = new Set([
  "123456", "12345678", "123456789", "password", "jelszo", "jelszó",
  "qwerty", "abc123", "111111", "iloveyou", "admin", "letmein",
  "novaswarm", "budapest", "magyar", "titok", "12345", "123123",
]);

export function passwordStrength(pw: string): {
  score: 0 | 1 | 2 | 3 | 4; label: string; bits: number; issues: string[];
} {
  const s = String(pw ?? "");
  const issues: string[] = [];
  let pool = 0;
  if (/[a-záéíóöőúüű]/.test(s)) pool += 35;
  if (/[A-ZÁÉÍÓÖŐÚÜŰ]/.test(s)) pool += 35;
  if (/\d/.test(s)) pool += 10;
  if (/[^A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű0-9]/.test(s)) pool += 33;
  let bits = pool > 0 ? Math.round(s.length * Math.log2(pool)) : 0;
  if (s.length < 8) issues.push("legalább 8 karakter ajánlott");
  if (s.length < 12) issues.push("12+ karakter erősebb");
  if (!/[A-ZÁÉÍÓÖŐÚÜŰ]/.test(s)) issues.push("nincs nagybetű");
  if (!/\d/.test(s)) issues.push("nincs számjegy");
  if (!/[^A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű0-9]/.test(s)) issues.push("nincs különleges jel");
  if (/(.)\1\1/.test(s)) { issues.push("ismétlődő karakterek"); bits -= 10; }
  if (/(?:012|123|234|345|456|567|678|789|abc|qwerty|asdf)/i.test(s)) {
    issues.push("sorozat/mintázat a jelszóban"); bits -= 12;
  }
  if (COMMON_PASSWORDS.has(s.toLowerCase())) {
    issues.push("gyakori jelszó, azonnal cserélendő"); bits = Math.min(bits, 8);
  }
  bits = Math.max(0, bits);
  const score = (bits >= 90 ? 4 : bits >= 65 ? 3 : bits >= 45 ? 2
    : bits >= 28 ? 1 : 0) as 0 | 1 | 2 | 3 | 4;
  const label = ["nagyon gyenge", "gyenge", "közepes", "erős", "nagyon erős"][score] ?? "gyenge";
  return { score, label, bits, issues };
}

/* ------------------------------------------------------------- */
/* 401/403/404/405/413/418: munkamenet, TOTP, fékezés, fejlécek, */
/* egress-engedélylista, jóváhagyás-hash                          */
/* ------------------------------------------------------------- */

export function sessionStatus(input: {
  issuedAt: number; lastSeenAt: number; now: number;
  idleMinutes?: number; absoluteHours?: number;
}): { valid: boolean; reason: string } {
  const idleMs = (input.idleMinutes ?? 30) * 60_000;
  const absMs = (input.absoluteHours ?? 12) * 3_600_000;
  if (input.now - input.issuedAt > absMs)
    return { valid: false, reason: "abszolút lejárat (új bejelentkezés kell)" };
  if (input.now - input.lastSeenAt > idleMs)
    return { valid: false, reason: "tétlenségi lejárat" };
  return { valid: true, reason: "érvényes" };
}

/** 404: fokozatos várakozás sikertelen belépések után (mp), kizárás nélkül. */
export function loginBackoffSeconds(failures: number): number {
  const f = Math.max(0, Math.floor(failures));
  if (f < 3) return 0;
  return Math.min(900, 5 * 2 ** (f - 3));
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}

/** 403: RFC 6238 TOTP kód (SHA-1, 30 mp, 6 számjegy) base32 titokból. */
export function totpCode(secretBase32: string, nowMs: number, digits = 6): string {
  const counter = Math.floor(nowMs / 30_000);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", base32Decode(secretBase32)).update(buf).digest();
  const offset = (mac[mac.length - 1] ?? 0) & 0x0f;
  const code = (((mac[offset] ?? 0) & 0x7f) << 24) |
    ((mac[offset + 1] ?? 0) << 16) | ((mac[offset + 2] ?? 0) << 8) |
    (mac[offset + 3] ?? 0);
  return String(code % 10 ** digits).padStart(digits, "0");
}

export function securityHeaders(nonce: string): Record<string, string> {
  return {
    "Content-Security-Policy":
      `default-src 'self'; script-src 'self' 'nonce-${nonce}'; ` +
      "object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
}

/** 413: kimenő engedélylista; LAN/csak helyi cím külön jóváhagyás nélkül tiltott. */
export function egressAllowed(url: string, allowlist: string[],
    allowLan = false): { allowed: boolean; reason: string } {
  let u: URL;
  try { u = new URL(url); } catch { return { allowed: false, reason: "érvénytelen URL" }; }
  if (u.protocol !== "https:" && u.protocol !== "http:")
    return { allowed: false, reason: `tiltott protokoll: ${u.protocol}` };
  const host = u.hostname.toLowerCase();
  const isLan = host === "localhost" || host.endsWith(".local") ||
    /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host) ||
    host === "::1";
  if (isLan && !allowLan)
    return { allowed: false, reason: "LAN-cím külön jóváhagyás nélkül tiltott" };
  const ok = allowlist.some((d) => {
    const dom = d.toLowerCase().replace(/^\*\./, "");
    return host === dom || host.endsWith(`.${dom}`);
  });
  return ok ? { allowed: true, reason: "engedélylistán van" }
    : { allowed: false, reason: "nincs az engedélylistán (alapból tiltott)" };
}

/** 418: jóváhagyás tartalomhoz kötése — művelet+nonce hash-e. */
export function approvalDigest(action: string, nonce: string): string {
  return createHash("sha256").update(`${nonce}\n${action}`).digest("hex");
}

/* --------------------------------------------------- */
/* 417/420: jogosultság- és audit-összesítő             */
/* --------------------------------------------------- */

export interface Grant {
  agent?: string; scope: string; expiresAt?: number | null;
}

export function summarizePermissions(grants: Grant[], now: number): {
  total: number; active: number; expired: number; wildcard: number;
  expiringSoon: number; byScope: Record<string, number>; warnings: string[];
} {
  const byScope: Record<string, number> = {};
  let active = 0, expired = 0, wildcard = 0, expiringSoon = 0;
  const warnings: string[] = [];
  for (const g of grants) {
    byScope[g.scope] = (byScope[g.scope] ?? 0) + 1;
    if (g.scope === "*" || g.scope.endsWith(":*")) wildcard++;
    if (g.expiresAt == null) {
      active++;
      warnings.push(`lejárat nélküli jogosultság: ${g.agent ?? "?"} / ${g.scope}`);
    } else if (g.expiresAt <= now) expired++;
    else {
      active++;
      if (g.expiresAt - now < 24 * 3_600_000) expiringSoon++;
    }
  }
  if (wildcard > 0) warnings.push(`${wildcard} wildcard jogosultság — szűkítendő`);
  if (expired > 0) warnings.push(`${expired} lejárt jogosultság törlendő`);
  return { total: grants.length, active, expired, wildcard, expiringSoon, byScope, warnings };
}

export interface AuditEvent {
  ts: number; actor: string; action: string; seq?: number;
}

export function summarizeAudit(events: AuditEvent[]): {
  total: number; byAction: Record<string, number>;
  byActor: Record<string, number>; approvals: number; denials: number;
  sequenceGaps: number[]; lastTs: number | null;
} {
  const byAction: Record<string, number> = {};
  const byActor: Record<string, number> = {};
  let approvals = 0, denials = 0;
  for (const e of events) {
    byAction[e.action] = (byAction[e.action] ?? 0) + 1;
    byActor[e.actor] = (byActor[e.actor] ?? 0) + 1;
    if (/approv|jóváhagy/i.test(e.action)) approvals++;
    if (/deni|elutasít|reject/i.test(e.action)) denials++;
  }
  const seqs = events.map((e) => e.seq).filter((s): s is number => typeof s === "number")
    .sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < seqs.length; i++) {
    const prev = seqs[i - 1] ?? 0, cur = seqs[i] ?? 0;
    for (let s = prev + 1; s < cur; s++) gaps.push(s);
  }
  return {
    total: events.length, byAction, byActor, approvals, denials,
    sequenceGaps: gaps,
    lastTs: events.length ? Math.max(...events.map((e) => e.ts)) : null,
  };
}

/* ------------------------------------------------------------- */
/* 422/423/434/435: magyar normalizálás, formázás, rendezés      */
/* ------------------------------------------------------------- */

/** Ékezet- és kisbetű-független normalizálás (ő/ű → o/u). */
export function normalizeHu(text: string): string {
  return String(text ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

/** 423: ékezetfüggetlen keresés egyszerű szótő-prefix egyezéssel. */
export function huSearchMatch(haystack: string, needle: string): boolean {
  const hayTokens = normalizeHu(haystack).split(/[^a-z0-9]+/).filter(Boolean);
  const needleTokens = normalizeHu(needle).split(/[^a-z0-9]+/).filter(Boolean);
  if (needleTokens.length === 0) return false;
  return needleTokens.every((nt) =>
    hayTokens.some((ht) => ht === nt || (nt.length >= 4 && ht.startsWith(nt))));
}

export function formatHuNumber(n: number, fractionDigits = 0): string {
  return new Intl.NumberFormat("hu-HU", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(n);
}

export function formatHuMoney(ft: number): string {
  return `${formatHuNumber(Math.round(ft))} Ft`;
}

export function formatHuDate(ts: number, timeZone = "Europe/Budapest"): string {
  return new Intl.DateTimeFormat("hu-HU", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(ts));
}

/** 434: relatív idő magyarul („2 órája”, „3 nap múlva”). */
export function relativeHuTime(ts: number, now: number): string {
  const diffSec = Math.round((ts - now) / 1000);
  const abs = Math.abs(diffSec);
  const future = diffSec > 0;
  const units: [number, string, string][] = [
    [31_536_000, "év", "éve"], [2_592_000, "hónap", "hónapja"],
    [604_800, "hét", "hete"], [86_400, "nap", "napja"],
    [3_600, "óra", "órája"], [60, "perc", "perce"],
  ];
  if (abs < 45) return "éppen most";
  for (const [sec, name, past] of units) {
    if (abs >= sec) {
      const v = Math.round(abs / sec);
      return future ? `${v} ${name} múlva` : `${v} ${past}`;
    }
  }
  return future ? `${abs} másodperc múlva` : `${abs} másodperce`;
}

/** 435: magyar collation szerinti rendezés. */
export function sortHu(values: string[]): string[] {
  return [...values].sort(new Intl.Collator("hu").compare);
}

/** 425: terminológiai szójegyzék + következetlenség-jelzés. */
export const HU_GLOSSARY: Record<string, string> = {
  vault: "titoktár (vault)", sandbox: "homokozó (sandbox)",
  skill: "készség (skill)", approval: "jóváhagyás", backup: "biztonsági mentés",
  rollback: "visszaállítás", lockdown: "vészleállítás (LOCKDOWN)",
};
export function glossaryIssues(text: string): string[] {
  const issues: string[] = [];
  const lower = ` ${normalizeHu(text)} `;
  for (const bad of ["széf", "homokdoboz", "skillt", "approválás", "bekáp"]) {
    if (lower.includes(` ${normalizeHu(bad)}`)) issues.push(`nem egységes kifejezés: ${bad}`);
  }
  return issues;
}

/** 426: pszeudolokalizáció — hosszabb, ékezetes szöveg túlcsordulás-teszthez. */
export function pseudoLocalize(text: string): string {
  const map: Record<string, string> = {
    a: "á", e: "é", i: "í", o: "ő", u: "ű", A: "Á", E: "É", O: "Ő", U: "Ű",
  };
  const body = String(text ?? "").replace(/[aeiouAEOU]/g, (c) => map[c] ?? c);
  return `[!! ${body} ${"~".repeat(Math.ceil(body.length * 0.4))} !!]`;
}

/** 433: közérthető magyar hibaüzenet hibakóddal, stack trace nélkül. */
export function huError(code: string, what: string, nextStep: string,
    notHappened = ""): string {
  return [`Hiba (${code}): ${what}`,
    notHappened ? `Nem történt meg: ${notHappened}` : "",
    `Következő lépés: ${nextStep}`].filter(Boolean).join("\n");
}

/** 439: állapot nem csak színnel — ikon + szöveg. */
export function statusLabel(state: "ok" | "warn" | "error" | "unknown"): string {
  return { ok: "✅ rendben", warn: "⚠️ figyelmeztetés",
    error: "⛔ hiba", unknown: "❓ ismeretlen" }[state];
}

/* ------------------------------------------- */
/* 421: i18n kulcslefedettség bemeneti csomagokra */
/* ------------------------------------------- */

export function i18nCoverage(
  bundles: Record<string, Record<string, string>>,
  referenceLang?: string,
): {
  reference: string; totalKeys: number;
  languages: Record<string, {
    present: number; missing: string[]; extra: string[];
    empty: string[]; placeholderMismatch: string[]; coveragePct: number;
  }>;
} {
  const langs = Object.keys(bundles);
  const reference = referenceLang && bundles[referenceLang]
    ? referenceLang : (langs.includes("en") ? "en" : langs[0] ?? "en");
  const ref = bundles[reference] ?? {};
  const refKeys = Object.keys(ref);
  const placeholders = (s: string) =>
    [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "").sort().join(",");
  const languages: Record<string, {
    present: number; missing: string[]; extra: string[];
    empty: string[]; placeholderMismatch: string[]; coveragePct: number;
  }> = {};
  for (const lang of langs) {
    const bundle = bundles[lang] ?? {};
    const missing = refKeys.filter((k) => !(k in bundle));
    const extra = Object.keys(bundle).filter((k) => !(k in ref));
    const empty = refKeys.filter((k) => k in bundle && String(bundle[k]).trim() === "");
    const placeholderMismatch = refKeys.filter((k) =>
      k in bundle && lang !== reference &&
      placeholders(String(bundle[k])) !== placeholders(String(ref[k])));
    const present = refKeys.length - missing.length - empty.length;
    languages[lang] = {
      present, missing, extra, empty, placeholderMismatch,
      coveragePct: refKeys.length === 0 ? 100
        : Math.round((present / refKeys.length) * 1000) / 10,
    };
  }
  return { reference, totalKeys: refKeys.length, languages };
}

/* -------------------------------------------------- */
/* 447/448: backup frissesség és retenció ellenőrző    */
/* -------------------------------------------------- */

export interface BackupEntry {
  createdAt: number; sizeBytes: number; verified?: boolean;
}

export function checkBackup(backups: BackupEntry[], opts: {
  now: number; maxAgeHours?: number;
  keepDaily?: number; keepWeekly?: number; keepMonthly?: number;
}): {
  count: number; freshestAgeHours: number | null; stale: boolean;
  totalBytes: number; unverified: number;
  keep: number[]; deleteCandidates: number[]; warnings: string[];
} {
  const sorted = [...backups].sort((a, b) => b.createdAt - a.createdAt);
  const maxAge = opts.maxAgeHours ?? 26;
  const freshest = sorted[0];
  const freshestAgeHours = freshest
    ? Math.round(((opts.now - freshest.createdAt) / 3_600_000) * 10) / 10 : null;
  const stale = freshestAgeHours === null || freshestAgeHours > maxAge;
  const warnings: string[] = [];
  if (!freshest) warnings.push("nincs biztonsági mentés");
  else if (stale) warnings.push(
    `a legfrissebb mentés ${freshestAgeHours} órás (határ: ${maxAge} óra)`);
  const unverified = sorted.filter((b) => !b.verified).length;
  if (unverified > 0) warnings.push(
    `${unverified} mentés visszaállíthatósága nincs ellenőrizve`);

  // Retenció: napi/heti/havi vödrönként a legfrissebb marad (447).
  const keepSet = new Set<number>();
  const bucket = (ts: number, kind: string) => {
    const d = new Date(ts);
    if (kind === "d") return `d${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
    if (kind === "m") return `m${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    const week = Math.floor(ts / (7 * 86_400_000));
    return `w${week}`;
  };
  const applyRetention = (kind: string, keepCount: number) => {
    const seen = new Set<string>();
    for (const b of sorted) {
      const key = bucket(b.createdAt, kind);
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size <= keepCount) keepSet.add(b.createdAt);
    }
  };
  applyRetention("d", opts.keepDaily ?? 7);
  applyRetention("w", opts.keepWeekly ?? 4);
  applyRetention("m", opts.keepMonthly ?? 6);
  if (freshest) keepSet.add(freshest.createdAt);
  const keep = sorted.filter((b) => keepSet.has(b.createdAt)).map((b) => b.createdAt);
  const deleteCandidates = sorted.filter((b) => !keepSet.has(b.createdAt))
    .map((b) => b.createdAt);
  return {
    count: sorted.length, freshestAgeHours, stale,
    totalBytes: sorted.reduce((s, b) => s + b.sizeBytes, 0),
    unverified, keep, deleteCandidates, warnings,
  };
}

/* ---------------------------------------------------- */
/* 445/446/457: verzió-összehasonlítás és OTA kapu       */
/* ---------------------------------------------------- */

function parseVersion(v: string): { nums: number[]; pre: string } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(v).trim());
  if (!m) return null;
  return { nums: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? "" };
}

/** -1 / 0 / 1; érvénytelen verziónál null. Prerelease < kiadás. */
export function compareVersions(a: string, b: string): number | null {
  const pa = parseVersion(a), pb = parseVersion(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i++) {
    const d = (pa.nums[i] ?? 0) - (pb.nums[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  if (pa.pre === pb.pre) return 0;
  if (pa.pre === "") return 1;
  if (pb.pre === "") return -1;
  return pa.pre < pb.pre ? -1 : 1;
}

export function otaGate(input: {
  current: string; target: string;
  freeDiskMb?: number; requiredMb?: number;
  backupAgeHours?: number | null; maxBackupAgeHours?: number;
  channel?: "stable" | "beta"; inMaintenanceWindow?: boolean;
  signedManifest?: boolean;
}): { decision: "mehet" | "tiltott" | "nincs-frissítés"; reasons: string[] } {
  const reasons: string[] = [];
  const cmp = compareVersions(input.target, input.current);
  if (cmp === null) return { decision: "tiltott", reasons: ["érvénytelen verziószám"] };
  if (cmp <= 0) return {
    decision: "nincs-frissítés",
    reasons: [`a célverzió (${input.target}) nem újabb a jelenleginél (${input.current})`],
  };
  const targetPre = parseVersion(input.target)?.pre !== "";
  if (targetPre && (input.channel ?? "stable") === "stable")
    reasons.push("prerelease verzió stable csatornán nem települ");
  if (input.signedManifest === false)
    reasons.push("nincs aláírt OTA-manifeszt");
  if (input.freeDiskMb !== undefined && input.requiredMb !== undefined &&
      input.freeDiskMb < input.requiredMb * 2)
    reasons.push(
      `kevés szabad hely: ${input.freeDiskMb} MB (rollbackhez ${input.requiredMb * 2} MB kell)`);
  const maxBackup = input.maxBackupAgeHours ?? 26;
  if (input.backupAgeHours === null || input.backupAgeHours === undefined)
    reasons.push("nincs ismert friss biztonsági mentés frissítés előtt");
  else if (input.backupAgeHours > maxBackup)
    reasons.push(`a mentés ${input.backupAgeHours} órás (határ: ${maxBackup} óra)`);
  if (input.inMaintenanceWindow === false)
    reasons.push("karbantartási ablakon kívül van");
  return reasons.length
    ? { decision: "tiltott", reasons }
    : { decision: "mehet", reasons: [`${input.current} → ${input.target} minden kapun átment`] };
}

/* --------------------------------------------------- */
/* 441/443/451/455: telepítő-check, előfeltétel, health */
/* --------------------------------------------------- */

export function installerCheckJson(checks: { name: string; ok: boolean; hint?: string }[]):
  { json: string; exitCode: number } {
  const failed = checks.filter((c) => !c.ok);
  return {
    json: JSON.stringify({ ok: failed.length === 0, checks }, null, 2),
    exitCode: failed.length === 0 ? 0 : 1,
  };
}

export function preflight(input: {
  freeDiskMb: number; ramMb: number; nodeMajor: number; portFree: boolean;
}): { ok: boolean; problems: string[]; suggestions: string[] } {
  const problems: string[] = [], suggestions: string[] = [];
  if (input.freeDiskMb < 1024) problems.push(`kevés szabad hely: ${input.freeDiskMb} MB`);
  if (input.ramMb < 1024) problems.push(`kevés RAM: ${input.ramMb} MB`);
  else if (input.ramMb <= 2048) suggestions.push("2 GB RAM: swap és memóriakorlát ajánlott");
  if (input.nodeMajor < 22) problems.push(`Node ${input.nodeMajor} túl régi (22+ kell)`);
  if (!input.portFree) problems.push("a port foglalt");
  return { ok: problems.length === 0, problems, suggestions };
}

export function healthz(input: { version: string; uptimeSec: number; ready: boolean }):
  { status: "ok" | "degraded"; version: string; uptimeSec: number; ready: boolean } {
  return {
    status: input.ready ? "ok" : "degraded",
    version: input.version, uptimeSec: Math.floor(input.uptimeSec), ready: input.ready,
  };
}

/** 455: időszinkron-eltérés jelzése (mp). */
export function clockSkew(localMs: number, referenceMs: number):
  { skewSec: number; warning: boolean } {
  const skewSec = Math.round((localMs - referenceMs) / 1000);
  return { skewSec, warning: Math.abs(skewSec) > 60 };
}

/* --------------------------------------------------- */
/* 461–480: dokumentáció teljesség ellenőrző            */
/* --------------------------------------------------- */

export const REQUIRED_DOCS = [
  "README.md", "SECURITY.md", "CHANGELOG.md", "CONTRIBUTING.md",
  "docs/quickstart.md", "docs/architecture.md", "docs/threat-model.md",
  "docs/user-guide.md", "docs/hardening.md", "docs/faq.md",
] as const;

export function checkDocs(docs: Record<string, string>,
    required: readonly string[] = REQUIRED_DOCS): {
  present: string[]; missing: string[]; tooShort: string[];
  scorePct: number; secretHits: number;
} {
  const present: string[] = [], missing: string[] = [], tooShort: string[] = [];
  let secretHits = 0;
  for (const name of required) {
    const content = docs[name];
    if (content === undefined) { missing.push(name); continue; }
    if (content.trim().length < 200) tooShort.push(name);
    else present.push(name);
    secretHits += scanSecrets(content).total;
  }
  return {
    present, missing, tooShort, secretHits,
    scorePct: required.length === 0 ? 100
      : Math.round((present.length / required.length) * 1000) / 10,
  };
}

/* ------------------------------------------------------------- */
/* 482/496/498/500: minőségkapu, licenc, flaky-karantén, korlátok */
/* ------------------------------------------------------------- */

export interface QualityInput {
  testsPassed: number; testsFailed: number; testsSkipped?: number;
  lintErrors?: number; ciStatus?: "success" | "failure" | "pending" | "unknown";
  coveragePct?: number; coverageThresholdPct?: number;
  secretHits?: number;
}

export function qualityGate(q: QualityInput): {
  verdict: "mehet" | "tiltott"; blockers: string[]; warnings: string[];
  passRatePct: number;
} {
  const blockers: string[] = [], warnings: string[] = [];
  const total = q.testsPassed + q.testsFailed;
  if (total === 0) blockers.push("nincs lefutott teszt");
  if (q.testsFailed > 0) blockers.push(`${q.testsFailed} bukott teszt`);
  if ((q.lintErrors ?? 0) > 0) blockers.push(`${q.lintErrors} lint hiba`);
  if (q.ciStatus === "failure") blockers.push("CI sikertelen");
  if (q.ciStatus === "pending") warnings.push("CI még fut");
  if (q.ciStatus === "unknown" || q.ciStatus === undefined)
    warnings.push("CI állapot ismeretlen");
  const threshold = q.coverageThresholdPct ?? 80;
  if (q.coveragePct !== undefined && q.coveragePct < threshold)
    blockers.push(`lefedettség ${q.coveragePct}% < ${threshold}% küszöb`);
  if ((q.secretHits ?? 0) > 0) blockers.push(`${q.secretHits} titoktalálat a kódban`);
  if ((q.testsSkipped ?? 0) > 0)
    warnings.push(`${q.testsSkipped} kihagyott teszt (ismert korlátként jelölendő)`);
  return {
    verdict: blockers.length ? "tiltott" : "mehet",
    blockers, warnings,
    passRatePct: total === 0 ? 0 : Math.round((q.testsPassed / total) * 1000) / 10,
  };
}

/** 500: ismert korlátok őszinte összesítője kihagyott/bukott tesztekből. */
export function knownLimitations(input: {
  skippedTests?: string[]; failedTests?: string[]; mocks?: string[];
}): string {
  const lines = ["Ismert korlátok:"];
  for (const t of input.failedTests ?? []) lines.push(`- ⛔ bukott teszt: ${t}`);
  for (const t of input.skippedTests ?? []) lines.push(`- ⏭️ kihagyott teszt: ${t}`);
  for (const m of input.mocks ?? []) lines.push(`- 🎭 jelölt mock: ${m}`);
  if (lines.length === 1) lines.push("- nincs rögzített korlát");
  return lines.join("\n");
}

const MIT_COMPATIBLE = new Set([
  "MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "0BSD",
  "Unlicense", "CC0-1.0",
]);

export function licenseCheck(deps: { name: string; license: string }[]): {
  ok: boolean; incompatible: { name: string; license: string }[];
  unknown: string[];
} {
  const incompatible = deps.filter((d) =>
    d.license && d.license !== "UNKNOWN" && !MIT_COMPATIBLE.has(d.license));
  const unknown = deps.filter((d) => !d.license || d.license === "UNKNOWN")
    .map((d) => d.name);
  return { ok: incompatible.length === 0 && unknown.length === 0, incompatible, unknown };
}

/** 498: flaky teszt karantén csak felelőssel és lejárattal érvényes. */
export function quarantineCheck(entry: {
  test: string; owner?: string; expiresAt?: number | null;
}, now: number): { valid: boolean; problems: string[] } {
  const problems: string[] = [];
  if (!entry.owner) problems.push("nincs felelős");
  if (entry.expiresAt == null) problems.push("nincs lejárati dátum");
  else if (entry.expiresAt <= now) problems.push("a karantén lejárt");
  return { valid: problems.length === 0, problems };
}

/* --------------------------------------------------- */
/* Javaslatlista 401–500 státusszal                     */
/* --------------------------------------------------- */

export type ProposalStatus = "implemented" | "partial" | "planned";
export interface ProposalE { id: number; title: string; status: ProposalStatus }

export const PROPOSALS_E: ProposalE[] = [
  { id: 401, title: "Munkamenet-lejárat és tokenrotáció", status: "partial" },
  { id: 402, title: "Passkey/WebAuthn opcionális belépés", status: "planned" },
  { id: 403, title: "TOTP kétlépcsős azonosítás", status: "partial" },
  { id: 404, title: "Belépési próbálkozások fékezése", status: "partial" },
  { id: 405, title: "Szigorú böngészőbiztonsági fejlécek", status: "partial" },
  { id: 406, title: "CSRF-védelem minden állapotváltoztatásra", status: "planned" },
  { id: 407, title: "Titokszkenner CI-ban és commit előtt", status: "implemented" },
  { id: 408, title: "Vaultkulcs-rotáció", status: "planned" },
  { id: 409, title: "Vault automatikus zárolása", status: "planned" },
  { id: 410, title: "Aláírt audit-ellenőrzőpontok", status: "planned" },
  { id: 411, title: "Naplóredakciós tesztek", status: "implemented" },
  { id: 412, title: "Sandbox keményítése", status: "planned" },
  { id: 413, title: "Kimenő hálózati engedélylista skillenként", status: "partial" },
  { id: 414, title: "Feltöltött fájlok karanténja", status: "planned" },
  { id: 415, title: "SBOM és függőségsebezhetőség-jelentés", status: "planned" },
  { id: 416, title: "Promptinjekciós tesztkorpusz", status: "planned" },
  { id: 417, title: "Legkisebb jogosultság ügynökönként", status: "partial" },
  { id: 418, title: "Jóváhagyás tartalomhoz kötése", status: "partial" },
  { id: 419, title: "Külön jelszavas titkosított backup", status: "planned" },
  { id: 420, title: "Adatleltár, megőrzés és törlés", status: "partial" },
  { id: 421, title: "Fordítási teljesség CI-ellenőrzése", status: "implemented" },
  { id: 422, title: "Helyi dátum-, szám- és pénznemformázás", status: "implemented" },
  { id: 423, title: "Ékezetfüggetlen magyar keresés", status: "implemented" },
  { id: 424, title: "Magyar hangfelismerés és felolvasás tesztelése", status: "planned" },
  { id: 425, title: "Magyar terminológiai szójegyzék", status: "partial" },
  { id: 426, title: "Pszeudolokalizációs teszt", status: "partial" },
  { id: 427, title: "RTL-előkészítés logikai CSS-sel", status: "planned" },
  { id: 428, title: "Teljes billentyűzetes kezelhetőség", status: "planned" },
  { id: 429, title: "Képernyőolvasó-barát chat", status: "planned" },
  { id: 430, title: "WCAG AA kontraszt automatikus ellenőrzése", status: "planned" },
  { id: 431, title: "Csökkentett mozgás és nagyítható felület", status: "planned" },
  { id: 432, title: "Mobil érintési célpontok", status: "planned" },
  { id: 433, title: "Közérthető magyar hibaüzenetek", status: "partial" },
  { id: 434, title: "Relatív és abszolút idő együtt", status: "implemented" },
  { id: 435, title: "Magyar rendezés és névkeresés", status: "implemented" },
  { id: 436, title: "Közösségi fordítási folyamat", status: "planned" },
  { id: 437, title: "Nyelvválasztás megjegyzése felhasználónként", status: "planned" },
  { id: 438, title: "Hangüzenetek átirata", status: "planned" },
  { id: 439, title: "Nem csak színnel jelölt állapotok", status: "partial" },
  { id: 440, title: "Akadálymentességi nyilatkozat", status: "planned" },
  { id: 441, title: "Telepítő --check gépi kimenete", status: "partial" },
  { id: 442, title: "Telepítési dry-run terv", status: "planned" },
  { id: 443, title: "Előfeltétel-ellenőrzés bővítése", status: "partial" },
  { id: 444, title: "Megszakadt telepítés folytatása", status: "planned" },
  { id: 445, title: "Aláírt OTA-manifeszt", status: "partial" },
  { id: 446, title: "OTA egészségellenőrzéses visszaállással", status: "partial" },
  { id: 447, title: "Backup-megőrzési szabály és helyelőrejelzés", status: "implemented" },
  { id: 448, title: "Automatikus visszaállítási próba", status: "partial" },
  { id: 449, title: "Opcionális külső backupcél", status: "planned" },
  { id: 450, title: "Verziózott konfiguráció export/import", status: "planned" },
  { id: 451, title: "Egészség- és készenléti végpont", status: "partial" },
  { id: 452, title: "Naplórotáció és lemezbetelés-védelem", status: "planned" },
  { id: 453, title: "Systemd erőforráskorlátok", status: "planned" },
  { id: 454, title: "Adatbázis-karbantartás ütemezése", status: "planned" },
  { id: 455, title: "Időszinkron-ellenőrzés", status: "partial" },
  { id: 456, title: "SD-kártya kopásának csökkentése", status: "planned" },
  { id: 457, title: "Frissítési csatornák és karbantartási ablak", status: "partial" },
  { id: 458, title: "Eltávolító adatválasztással", status: "planned" },
  { id: 459, title: "Redaktált diagnosztikai csomag", status: "partial" },
  { id: 460, title: "Katasztrófa-helyreállítási forgatókönyv", status: "planned" },
  { id: 461, title: "Ötperces gyorsindítás Pi-re", status: "planned" },
  { id: 462, title: "Architektúra- és bizalmihatár-diagram", status: "planned" },
  { id: 463, title: "Őszinte fenyegetésmodell", status: "planned" },
  { id: 464, title: "Feladat alapú magyar felhasználói útmutató", status: "planned" },
  { id: 465, title: "Keményítési ellenőrzőlista", status: "planned" },
  { id: 466, title: "Generált API-dokumentáció", status: "planned" },
  { id: 467, title: "Skill- és MCP-fejlesztői útmutató", status: "planned" },
  { id: 468, title: "Strukturált changelog migrációs jegyzetekkel", status: "partial" },
  { id: 469, title: "Támogatási és sebezhetőség-bejelentési szabály", status: "planned" },
  { id: 470, title: "Issue-sablonok diagnosztikai mezőkkel", status: "planned" },
  { id: 471, title: "PR-sablon ellenőrzőlistával", status: "planned" },
  { id: 472, title: "Kezdőbarát közreműködési út", status: "planned" },
  { id: 473, title: "Kulcs nélküli demómód", status: "planned" },
  { id: 474, title: "Nyilvános roadmap dátumígéret nélkül", status: "planned" },
  { id: 475, title: "Kétnyelvű kiadási jegyzet", status: "planned" },
  { id: 476, title: "Hibaelhárítási GYIK", status: "planned" },
  { id: 477, title: "Őszinte összehasonlító oldal", status: "planned" },
  { id: 478, title: "Opt-in felhasználói visszajelzés", status: "planned" },
  { id: 479, title: "Fordítói elismerés és nyelvi karbantartók", status: "planned" },
  { id: 480, title: "Használhatósági teszt valódi felhasználókkal", status: "planned" },
  { id: 481, title: "CI-mátrix ARM64-re", status: "planned" },
  { id: 482, title: "Kritikus modulok lefedettségi küszöbe", status: "partial" },
  { id: 483, title: "Audit hash-lánc tulajdonságalapú tesztje", status: "planned" },
  { id: 484, title: "Parser-fuzzing", status: "planned" },
  { id: 485, title: "E2E tesztek mock szolgáltatókkal", status: "planned" },
  { id: 486, title: "Szolgáltatói szerződéstesztek rögzített válaszokkal", status: "planned" },
  { id: 487, title: "Telegram mock integrációs teszt", status: "planned" },
  { id: 488, title: "Migrációs tesztek régi adatbázisokkal", status: "planned" },
  { id: 489, title: "Áramszünet-szimuláció OTA és backup közben", status: "planned" },
  { id: 490, title: "Terhelésteszt Pi 2 GB-on", status: "planned" },
  { id: 491, title: "72 órás tartóssági teszt", status: "planned" },
  { id: 492, title: "Biztonsági regressziós csomag", status: "partial" },
  { id: 493, title: "Akadálymentességi regresszió", status: "planned" },
  { id: 494, title: "11 nyelv felületi pillanatképe", status: "planned" },
  { id: 495, title: "Vizuális regresszió kulcsképernyőkre", status: "planned" },
  { id: 496, title: "Licenc- és függőségellenőrzés", status: "partial" },
  { id: 497, title: "Reprodukálható build és ellenőrzőösszeg", status: "planned" },
  { id: 498, title: "Flaky tesztek karanténszabálya", status: "partial" },
  { id: 499, title: "Tiszta telepítési kiadási próba", status: "planned" },
  { id: 500, title: "Ismert korlátok automatikus oldala", status: "implemented" },
];

export function proposalsESummary(): Record<ProposalStatus, number> {
  const out: Record<ProposalStatus, number> =
    { implemented: 0, partial: 0, planned: 0 };
  for (const p of PROPOSALS_E) out[p.status]++;
  return out;
}

/* --------------------------------------------------- */
/* Magyar parancsok                                     */
/* --------------------------------------------------- */

export interface Round500eContext {
  now?: number;
  backups?: BackupEntry[];
  quality?: QualityInput;
  i18n?: Record<string, Record<string, string>>;
  docs?: Record<string, string>;
  grants?: Grant[];
  audit?: AuditEvent[];
  currentVersion?: string;
  freeDiskMb?: number;
  requiredMb?: number;
  backupAgeHours?: number | null;
}

export function handleRound500e(text: string,
    ctx: Round500eContext = {}): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const norm = normalizeHu(raw);
  const now = ctx.now ?? Date.now();

  // „titok ellenőrzés <szöveg>” — a payload az eredeti szöveg marad.
  const secretCmd = /^(?:titok(?:sziv[aá]rg[aá]s)?[ -]?(?:ellen[őo]rz[ée]s|szkenner|szkennel[ée]s)|redakt[aá]l[aá]s)\s*:?\s*/i
    .exec(raw);
  if (secretCmd) {
    const payload = raw.slice(secretCmd[0].length);
    if (!payload) return "Add meg az ellenőrizendő szöveget is: „titok ellenőrzés <szöveg>”.";
    const r = scanSecrets(payload);
    if (r.clean) return "✅ Titokszkenner: nem találtam kulcsmintát a szövegben.";
    return ["⛔ Titokszkenner találatok (értéket nem mutatok):",
      ...r.findings.map((f) =>
        `- ${f.label}: ${f.count} db (sor: ${f.lines.join(", ")})`),
      "Redaktált változat:", redactSecrets(payload)].join("\n");
  }

  if (/^jelszo ?erosseg\b/.test(norm) || /^jelszoerosseg\b/.test(norm)) {
    const pw = raw.replace(/^\S+(?:\s+erősség)?\s*:?\s*/i, "");
    if (!pw) return "Írd utána a vizsgálandó jelszót (valódi jelszót chatbe ne küldj, csak mintát).";
    const s = passwordStrength(pw);
    return `Jelszóerősség: ${s.label} (${s.score}/4, ~${s.bits} bit)` +
      (s.issues.length ? `\nHiányosságok: ${s.issues.join("; ")}` : "");
  }

  if (/^backup (ellenorzes|allapot)\b/.test(norm) ||
      /^mentes (ellenorzes|allapot)\b/.test(norm)) {
    if (!ctx.backups?.length)
      return "Backup ellenőrzés: nincs ismert mentésadat (ctx.backups üres).";
    const r = checkBackup(ctx.backups, { now });
    return [`Backup ellenőrzés: ${r.count} mentés, összesen ` +
      `${formatHuNumber(Math.round(r.totalBytes / 1_048_576))} MB.`,
      `Legfrissebb: ${r.freshestAgeHours} órás ${r.stale ? "⛔ elavult" : "✅ friss"}.`,
      `Megtartandó: ${r.keep.length}, törölhető jelölt: ${r.deleteCandidates.length}.`,
      ...r.warnings.map((w) => `⚠️ ${w}`)].join("\n");
  }

  if (/^minosegkapu\b/.test(norm)) {
    if (!ctx.quality)
      return "Minőségkapu: nincs teszt/CI bemenet (ctx.quality üres).";
    const g = qualityGate(ctx.quality);
    return [`Minőségkapu: ${g.verdict === "mehet" ? "✅ mehet" : "⛔ tiltott"} ` +
      `(tesztarány ${formatHuNumber(g.passRatePct, 1)}%).`,
      ...g.blockers.map((b) => `- ⛔ ${b}`),
      ...g.warnings.map((w) => `- ⚠️ ${w}`)].join("\n");
  }

  const otaCmd = /^frissites ellenorzes\s+(\S+)(?:\s+(\S+))?/.exec(norm);
  if (otaCmd) {
    const current = otaCmd[2] ? otaCmd[1] ?? "" : ctx.currentVersion ?? "";
    const target = otaCmd[2] ?? otaCmd[1] ?? "";
    if (!current) return "Add meg a jelenlegi verziót is: „frissítés ellenőrzés 0.9.27 0.9.28”.";
    const g = otaGate({
      current, target,
      freeDiskMb: ctx.freeDiskMb, requiredMb: ctx.requiredMb,
      backupAgeHours: ctx.backupAgeHours,
    });
    return [`OTA kapu (${current} → ${target}): ${g.decision}`,
      ...g.reasons.map((r) => `- ${r}`)].join("\n");
  }

  if (/^(i18n|forditas) ellenorzes\b/.test(norm)) {
    if (!ctx.i18n) return "i18n ellenőrzés: nincs nyelvi csomag bemenet (ctx.i18n üres).";
    const r = i18nCoverage(ctx.i18n);
    return [`i18n lefedettség (referencia: ${r.reference}, ${r.totalKeys} kulcs):`,
      ...Object.entries(r.languages).map(([lang, l]) =>
        `- ${lang}: ${formatHuNumber(l.coveragePct, 1)}%` +
        (l.missing.length ? `, hiányzó: ${l.missing.join(", ")}` : "") +
        (l.placeholderMismatch.length
          ? `, helyőrző-eltérés: ${l.placeholderMismatch.join(", ")}` : ""))].join("\n");
  }

  if (/^dokumentacio ellenorzes\b/.test(norm)) {
    if (!ctx.docs) return "Dokumentáció ellenőrzés: nincs dokumentumbemenet (ctx.docs üres).";
    const r = checkDocs(ctx.docs);
    return [`Dokumentáció: ${formatHuNumber(r.scorePct, 1)}% kész.`,
      r.missing.length ? `Hiányzik: ${r.missing.join(", ")}` : "Minden kötelező dokumentum megvan.",
      ...(r.tooShort.length ? [`Túl rövid: ${r.tooShort.join(", ")}`] : []),
      ...(r.secretHits ? [`⛔ ${r.secretHits} titoktalálat a dokumentációban`] : [])].join("\n");
  }

  if (/^jogosultsag osszesito\b/.test(norm)) {
    if (!ctx.grants) return "Jogosultság összesítő: nincs bemenet (ctx.grants üres).";
    const r = summarizePermissions(ctx.grants, now);
    return [`Jogosultságok: ${r.active} aktív, ${r.expired} lejárt, ` +
      `${r.wildcard} wildcard, ${r.expiringSoon} hamarosan lejáró.`,
      ...r.warnings.map((w) => `⚠️ ${w}`)].join("\n");
  }

  if (/^audit osszesito\b/.test(norm)) {
    if (!ctx.audit) return "Audit összesítő: nincs bemenet (ctx.audit üres).";
    const r = summarizeAudit(ctx.audit);
    return `Audit: ${r.total} esemény, ${r.approvals} jóváhagyás, ` +
      `${r.denials} elutasítás` +
      (r.sequenceGaps.length
        ? `, ⛔ hiányzó sorszámok: ${r.sequenceGaps.join(", ")}` : ", sorszámhézag nincs") + ".";
  }

  const moneyCmd = /^(?:penz|osszeg) formazas\s+(-?[\d\s.,]+)$/.exec(norm);
  if (moneyCmd) {
    const n = Number((moneyCmd[1] ?? "").replace(/\s/g, "").replace(",", "."));
    if (Number.isFinite(n)) return formatHuMoney(n);
  }
  const numCmd = /^szam formazas\s+(-?[\d\s.,]+)$/.exec(norm);
  if (numCmd) {
    const n = Number((numCmd[1] ?? "").replace(/\s/g, "").replace(",", "."));
    if (Number.isFinite(n)) return formatHuNumber(n, Number.isInteger(n) ? 0 : 2);
  }

  if (/^(javaslatok|500e)( lista| allapot)?$/.test(norm)) {
    const s = proposalsESummary();
    return `401–500 javaslatok: ${s.implemented} megvalósítva, ` +
      `${s.partial} részben, ${s.planned} tervezett (összesen ${PROPOSALS_E.length}).`;
  }

  return null;
}
