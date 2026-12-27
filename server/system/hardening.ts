// Biztonsági keményítés: tiszta, mellékhatás-mentes döntésfüggvények.
// Bekötés (middleware/route) külön lépés; itt csak a logika és a konstansok.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/* ---------------- Setup-kód (egyszeri, 15 perc) ---------------- */

export const SETUP_CODE_TTL_MS = 15 * 60_000;
export const SETUP_CODE_MAX_ATTEMPTS = 5;

export interface SetupCodeState {
  /** SHA-256 hex a normalizált kódról; a nyílt kód sosem tárolódik. */
  hash: string;
  expiresAt: number;
  attempts: number;
  used: boolean;
}

export type SetupCodeReason =
  | "ok" | "no_code" | "expired" | "used" | "locked" | "mismatch";

const normalizeSetupCode = (code: string): string =>
  String(code ?? "").replace(/[\s-]/g, "").toUpperCase();

const hashSetupCode = (code: string): Buffer =>
  createHash("sha256").update(normalizeSetupCode(code), "utf8").digest();

/** Új kód: 80 bit entrópia, XXXX-XXXX-XXXX-XXXX hex formában. */
export function generateSetupCode(
  now: number = Date.now(),
  random: (size: number) => Buffer = randomBytes,
): { code: string; state: SetupCodeState } {
  const raw = random(10).toString("hex").toUpperCase();
  const code = raw.replace(/(.{4})(?=.)/g, "$1-");
  return {
    code,
    state: {
      hash: hashSetupCode(code).toString("hex"),
      expiresAt: now + SETUP_CODE_TTL_MS,
      attempts: 0,
      used: false,
    },
  };
}

export function isSetupCodeActive(
  state: SetupCodeState | null | undefined,
  now: number = Date.now(),
): boolean {
  return !!state && !state.used && state.attempts < SETUP_CODE_MAX_ATTEMPTS
    && now < state.expiresAt;
}

/**
 * Ellenőrzés időzítés-független összehasonlítással (mindkét oldal SHA-256,
 * így a hossz sem szivárog). Tiszta: az új állapotot adja vissza, a hívó
 * menti. Sikernél used=true (egyszeri); SETUP_CODE_MAX_ATTEMPTS tévesztés
 * után locked, akkor is, ha a kód egyébként jó lenne.
 */
export function verifySetupCode(
  state: SetupCodeState | null | undefined,
  candidate: string,
  now: number = Date.now(),
): { ok: boolean; reason: SetupCodeReason; state: SetupCodeState | null } {
  if (!state) return { ok: false, reason: "no_code", state: null };
  if (state.used) return { ok: false, reason: "used", state };
  if (now >= state.expiresAt) return { ok: false, reason: "expired", state };
  if (state.attempts >= SETUP_CODE_MAX_ATTEMPTS)
    return { ok: false, reason: "locked", state };
  const expected = Buffer.from(state.hash, "hex");
  const actual = hashSetupCode(candidate);
  const match = expected.length === actual.length
    && timingSafeEqual(expected, actual);
  if (match)
    return { ok: true, reason: "ok", state: { ...state, used: true } };
  return {
    ok: false,
    reason: "mismatch",
    state: { ...state, attempts: state.attempts + 1 },
  };
}

/* ---------------- Host allowlist (DNS-rebinding ellen) ---------------- */

export interface HostAllowlistOptions {
  /** APP_URL értéke; csak a hostname része számít. */
  appUrl?: string | null;
  /** NOVASWARM_ALLOWED_HOSTS: vesszővel elválasztott lista vagy tömb.
   *  Elem lehet pontos host, *.utótag, vagy IPv4 CIDR (pl. 100.64.0.0/10). */
  allowedHosts?: string | string[] | null;
}

export function hostAllowlistFromEnv(
  env: Record<string, string | undefined> = process.env,
): HostAllowlistOptions {
  return {
    appUrl: env.APP_URL ?? null,
    allowedHosts: env.NOVASWARM_ALLOWED_HOSTS ?? null,
  };
}

/** Szigorú IPv4: 4 oktett, vezető nulla nélkül (oktális trükk ellen). */
function parseIpv4(host: string): number[] | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    octets.push(n);
  }
  return octets;
}

function isLoopbackOrPrivateIpv4(o: number[]): boolean {
  const [a, b] = o as [number, number, number, number];
  return a === 127 // loopback /8
    || a === 10 // RFC1918
    || (a === 172 && b >= 16 && b <= 31) // RFC1918
    || (a === 192 && b === 168); // RFC1918
}

/**
 * Host fejléc normalizálása: port és IPv6-zárójel le, kisbetű, záró pont le.
 * Érvénytelen/gyanús értékre (userinfo, perjel, szóköz, decimális/hex IP,
 * egycímkés név a localhost kivételével) null.
 */
export function normalizeHost(hostHeader: string | null | undefined): string | null {
  let host = String(hostHeader ?? "").trim().toLowerCase();
  if (!host || /[\s/@\\]/.test(host)) return null;
  if (host.startsWith("[")) {
    const end = host.indexOf("]");
    if (end < 0) return null;
    const rest = host.slice(end + 1);
    if (rest && !/^:\d{1,5}$/.test(rest)) return null;
    host = host.slice(1, end);
    // IPv6: csak hex, kettőspont és pont (mapped IPv4) engedett.
    if (!/^[0-9a-f:.]+$/.test(host) || !host.includes(":")) return null;
    return host;
  }
  const portMatch = host.match(/^(.*):(\d{1,5})$/);
  if (portMatch) host = portMatch[1] as string;
  else if (host.includes(":")) return null; // zárójel nélküli IPv6 fejlécben nem érvényes
  if (host.endsWith(".")) host = host.slice(0, -1);
  if (!host || host.startsWith(".") || host.includes("..")) return null;
  if (!/^[a-z0-9.-]+$/.test(host)) return null;
  if (parseIpv4(host)) return host;
  // Szám/hex alakú "IP" (2130706433, 0x7f000001, 127.1) nem név: elutasítva.
  if (/^[0-9.]+$/.test(host) || /^0x[0-9a-f]+$/.test(host)) return null;
  if (!host.includes(".") && host !== "localhost") return null;
  return host;
}

function isLoopbackOrPrivateIpv6(host: string): boolean {
  if (host === "::1") return true;
  const mapped = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) {
    const octets = parseIpv4(mapped[1] as string);
    return !!octets && isLoopbackOrPrivateIpv4(octets);
  }
  // Unique local fc00::/7 (az RFC1918 IPv6 megfelelője).
  const first = host.split(":")[0] ?? "";
  if (/^f[cd][0-9a-f]{0,2}$/.test(first) && host.includes(":")) return true;
  return false;
}

export function parseAllowedHosts(
  raw: string | string[] | null | undefined,
): string[] {
  const items = Array.isArray(raw) ? raw : String(raw ?? "").split(",");
  const out: string[] = [];
  for (const item of items) {
    let entry = item.trim().toLowerCase();
    if (!entry) continue;
    if (entry.includes("://")) {
      try { entry = new URL(entry).hostname.toLowerCase(); }
      catch { continue; }
    }
    if (entry.endsWith(".")) entry = entry.slice(0, -1);
    out.push(entry);
  }
  return out;
}

function matchesAllowedEntry(host: string, entry: string): boolean {
  if (entry.startsWith("*.")) {
    const suffix = entry.slice(1); // ".example.com"
    return host.length > suffix.length && host.endsWith(suffix);
  }
  const cidr = entry.match(/^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/);
  if (cidr) {
    const base = parseIpv4(cidr[1] as string);
    const target = parseIpv4(host);
    const bits = Number(cidr[2]);
    if (!base || !target || bits > 32) return false;
    const toInt = (o: number[]) =>
      ((o[0] as number) << 24 | (o[1] as number) << 16
        | (o[2] as number) << 8 | (o[3] as number)) >>> 0;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (toInt(base) & mask) === (toInt(target) & mask);
  }
  const normalizedEntry = normalizeHost(entry);
  return normalizedEntry !== null && normalizedEntry === host;
}

/**
 * Engedélyezett: loopback, RFC1918, *.local, APP_URL hostname,
 * NOVASWARM_ALLOWED_HOSTS elemei. Minden más (publikus név/IP) tiltott.
 */
export function isHostAllowed(
  hostHeader: string | null | undefined,
  options: HostAllowlistOptions = {},
): boolean {
  const host = normalizeHost(hostHeader);
  if (!host) return false;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  const octets = parseIpv4(host);
  if (octets) {
    if (isLoopbackOrPrivateIpv4(octets)) return true;
  } else if (host.includes(":")) {
    if (isLoopbackOrPrivateIpv6(host)) return true;
  } else if (host.endsWith(".local")) {
    return true;
  }
  if (options.appUrl) {
    try {
      const appHost = normalizeHost(new URL(options.appUrl).hostname);
      if (appHost && appHost === host) return true;
    } catch { /* érvénytelen APP_URL: figyelmen kívül hagyva */ }
  }
  return parseAllowedHosts(options.allowedHosts)
    .some((entry) => matchesAllowedEntry(host, entry));
}

/* ---------------- Origin ellenőrzés (CSRF) ---------------- */

export const STATE_CHANGING_METHODS = ["POST", "PUT", "PATCH", "DELETE"] as const;

export function isStateChangingMethod(method: string | null | undefined): boolean {
  return (STATE_CHANGING_METHODS as readonly string[])
    .includes(String(method ?? "").toUpperCase());
}

export type OriginReason =
  | "ok" | "safe_method" | "missing_origin" | "bad_origin"
  | "origin_mismatch" | "host_not_allowed";

export interface OriginCheckInput extends HostAllowlistOptions {
  method: string;
  origin?: string | null;
  referer?: string | null;
  host?: string | null;
  /** true: Origin/Referer nélküli állapotváltó kérés is tiltott.
   *  Alap false, mert böngésző POST-nál mindig küld Origin-t; a hiány
   *  nem-böngésző klienst jelez (curl, MCP), amit a Host-szabály véd. */
  requireOrigin?: boolean;
}

function originMatchesHost(url: URL, hostHeader: string | null | undefined): boolean {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const originHost = normalizeHost(url.hostname);
  const requestHost = normalizeHost(hostHeader);
  if (!originHost || !requestHost || originHost !== requestHost) return false;
  // Port: ha a Host fejlécben van, az Origin portjának (alapértelmezett
  // porttal kiegészítve) egyeznie kell.
  const hostPort = String(hostHeader ?? "").match(/:(\d{1,5})$/)?.[1];
  if (hostPort) {
    const originPort = url.port
      || (url.protocol === "https:" ? "443" : "80");
    if (originPort !== hostPort) return false;
  }
  return true;
}

export function checkOrigin(input: OriginCheckInput): { ok: boolean; reason: OriginReason } {
  if (!isStateChangingMethod(input.method))
    return { ok: true, reason: "safe_method" };
  if (!isHostAllowed(input.host, input))
    return { ok: false, reason: "host_not_allowed" };
  const candidate = input.origin ?? input.referer ?? null;
  if (!candidate)
    return input.requireOrigin
      ? { ok: false, reason: "missing_origin" }
      : { ok: true, reason: "missing_origin" };
  if (candidate === "null") return { ok: false, reason: "bad_origin" };
  let url: URL;
  try { url = new URL(candidate); }
  catch { return { ok: false, reason: "bad_origin" }; }
  if (!isHostAllowed(url.hostname, input))
    return { ok: false, reason: "host_not_allowed" };
  if (!originMatchesHost(url, input.host))
    return { ok: false, reason: "origin_mismatch" };
  return { ok: true, reason: "ok" };
}

/* ---------------- Biztonsági fejlécek ---------------- */

export interface SecurityHeaderOptions {
  /** Csak HTTPS válaszra szabad HSTS-t küldeni (LAN HTTP-t törné). */
  https?: boolean;
  /** Legacy inline <script> felülethez: script-src 'unsafe-inline'.
   *  Alapból szigorú; bekötéskor a régi UI-t külön kell kezelni. */
  legacyInlineScript?: boolean;
  /** API válaszokra: Cache-Control: no-store. */
  noStore?: boolean;
}

export function securityHeaders(
  options: SecurityHeaderOptions = {},
): Record<string, string> {
  const scriptSrc = options.legacyInlineScript
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self'";
  const headers: Record<string, string> = {
    "Content-Security-Policy": [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' ws: wss:",
      "media-src 'self' blob:",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Permitted-Cross-Domain-Policies": "none",
    "Permissions-Policy":
      "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
  };
  if (options.https)
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  if (options.noStore) headers["Cache-Control"] = "no-store";
  return headers;
}

/* ---------------- /healthz minimalizálás ---------------- */

export interface HealthzInput {
  authenticated?: boolean;
  ready?: boolean;
  version?: string;
  uptimeSec?: number;
  lockdown?: boolean;
}

/**
 * Döntés: auth nélkül csak { ok } megy ki — verzió, port, uptime, memória
 * és lockdown állapot nem szivárog publikus felületen. Részlet csak
 * hitelesített kérésre. Nem kész állapot 503, de a test akkor is minimális.
 */
export function healthzPayload(input: HealthzInput = {}):
  { status: number; body: Record<string, unknown> } {
  const ok = input.ready !== false;
  const body: Record<string, unknown> = { ok };
  if (input.authenticated) {
    if (input.version !== undefined) body.version = input.version;
    if (input.uptimeSec !== undefined)
      body.uptimeSec = Math.max(0, Math.floor(input.uptimeSec));
    if (input.lockdown !== undefined) body.lockdown = !!input.lockdown;
  }
  return { status: ok ? 200 : 503, body };
}

/* ---------------- Belépés-fékezés (korlát + lejárat) ---------------- */

export interface LoginThrottleOptions {
  maxFails?: number;
  windowMs?: number;
  lockMs?: number;
  maxLockMs?: number;
  /** A tároló méretkorlátja; telítve fail-closed (lásd lent). */
  maxEntries?: number;
}

export interface LoginThrottleEntry {
  fails: number;
  locks: number;
  firstAt: number;
  lastAt: number;
  lockedUntil: number;
}

export type LoginThrottleStore = Map<string, LoginThrottleEntry>;

const THROTTLE_DEFAULTS = {
  maxFails: 5,
  windowMs: 15 * 60_000,
  lockMs: 5 * 60_000,
  maxLockMs: 60 * 60_000,
  maxEntries: 1000,
};

export function createLoginThrottleStore(): LoginThrottleStore {
  return new Map();
}

function throttleKey(key: string | null | undefined): string {
  // Üres kulcs közös vödörbe kerül, nem megkerülhető.
  const normalized = String(key ?? "").trim().toLowerCase()
    .replace(/^::ffff:/, "");
  return normalized || "unknown";
}

function isEntryExpired(
  entry: LoginThrottleEntry, now: number, windowMs: number,
): boolean {
  return now >= entry.lockedUntil && now - entry.lastAt > windowMs;
}

/** Lejárt bejegyzések törlése; a töröltek számát adja vissza. */
export function pruneLoginThrottle(
  store: LoginThrottleStore,
  now: number = Date.now(),
  options: LoginThrottleOptions = {},
): number {
  const { windowMs } = { ...THROTTLE_DEFAULTS, ...options };
  let removed = 0;
  for (const [key, entry] of store) {
    if (isEntryExpired(entry, now, windowMs)) {
      store.delete(key);
      removed++;
    }
  }
  return removed;
}

function storeFullOfActive(
  store: LoginThrottleStore, now: number, opts: typeof THROTTLE_DEFAULTS,
): boolean {
  pruneLoginThrottle(store, now, opts);
  return store.size >= opts.maxEntries;
}

/**
 * Belépési kísérlet előtt: zárolt-e a kulcs. Ismeretlen kulcs akkor is
 * tiltott, ha a tároló aktív bejegyzésekkel tele van (fail-closed:
 * különben IP-rotációval korlátlan tippelés nyílna; egyfelhasználós
 * LAN-alkalmazásnál 1000 aktív bejegyzés támadást jelez).
 */
export function loginThrottleCheck(
  store: LoginThrottleStore,
  key: string | null | undefined,
  now: number = Date.now(),
  options: LoginThrottleOptions = {},
): { allowed: boolean; retryAfterMs: number; fails: number } {
  const opts = { ...THROTTLE_DEFAULTS, ...options };
  const entry = store.get(throttleKey(key));
  if (entry && !isEntryExpired(entry, now, opts.windowMs)) {
    if (now < entry.lockedUntil)
      return { allowed: false, retryAfterMs: entry.lockedUntil - now, fails: entry.fails };
    return { allowed: true, retryAfterMs: 0, fails: entry.fails };
  }
  if (entry) store.delete(throttleKey(key));
  if (storeFullOfActive(store, now, opts))
    return { allowed: false, retryAfterMs: opts.lockMs, fails: 0 };
  return { allowed: true, retryAfterMs: 0, fails: 0 };
}

/**
 * Sikertelen belépés rögzítése. maxFails elérésekor zárolás, minden
 * újabb zárolás duplázódik maxLockMs-ig. Ablakon kívüli régi hibák
 * elévülnek (a számláló újraindul).
 */
export function loginThrottleFail(
  store: LoginThrottleStore,
  key: string | null | undefined,
  now: number = Date.now(),
  options: LoginThrottleOptions = {},
): { locked: boolean; retryAfterMs: number; fails: number } {
  const opts = { ...THROTTLE_DEFAULTS, ...options };
  const normalizedKey = throttleKey(key);
  let entry = store.get(normalizedKey);
  if (entry && isEntryExpired(entry, now, opts.windowMs)) {
    store.delete(normalizedKey);
    entry = undefined;
  }
  if (!entry) {
    if (storeFullOfActive(store, now, opts))
      return { locked: true, retryAfterMs: opts.lockMs, fails: 0 };
    entry = { fails: 0, locks: 0, firstAt: now, lastAt: now, lockedUntil: 0 };
    store.set(normalizedKey, entry);
  }
  if (now < entry.lockedUntil)
    return { locked: true, retryAfterMs: entry.lockedUntil - now, fails: entry.fails };
  if (now - entry.firstAt > opts.windowMs) {
    entry.fails = 0;
    entry.firstAt = now;
  }
  entry.fails++;
  entry.lastAt = now;
  if (entry.fails >= opts.maxFails) {
    const lockMs = Math.min(opts.lockMs * 2 ** entry.locks, opts.maxLockMs);
    entry.locks++;
    entry.fails = 0;
    entry.firstAt = now;
    entry.lockedUntil = now + lockMs;
    return { locked: true, retryAfterMs: lockMs, fails: 0 };
  }
  return { locked: false, retryAfterMs: 0, fails: entry.fails };
}

/** Sikeres belépés: a kulcs előzménye törlődik. */
export function loginThrottleSuccess(
  store: LoginThrottleStore,
  key: string | null | undefined,
): void {
  store.delete(throttleKey(key));
}
