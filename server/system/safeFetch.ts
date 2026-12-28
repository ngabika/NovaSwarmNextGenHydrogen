// NovaSwarm 0.9.38b — SSRF-védett fetch (önálló modul, bekötés külön lépés).
//
// Profilok:
//   "public" (alap): csak publikus cél érhető el. Privát / loopback /
//     link-local / CGNAT / mDNS (.local) / belső név (localhost, egytagú
//     hosztnév, .internal, .home.arpa, .lan) tiltva.
//   "lan" vagy allowPrivate:true: privát/loopback/link-local és belső nevek
//     engedélyezettek (Home Assistant, router) — de a felhő-metadata
//     címek/nevek (169.254.169.254, 169.254.170.2, 100.100.100.200,
//     fd00:ec2::254, metadata.google.internal, metadata.goog) és a
//     reserved/multicast/documentation tartományok MINDIG tiltottak.
//
// Egyéb szabályok: csak http/https; URL-be ágyazott hitelesítő adat tiltva;
// minden átirányítás (max 5) újraellenőrizve (séma + név + DNS + IP), relatív
// Location feloldva; cross-origin átirányításnál Authorization/Cookie törölve;
// össz-időkorlát (átirányításokkal és törzs-olvasással együtt) és méretkorlát
// streamelt számlálással (Content-Length csak előszűrés, nem bizalmi alap).
// DNS: minden feloldott címnek át kell mennie, egy tiltott cím is blokkol.
//
// Őszinte korlát: a DNS-ellenőrzés és a fetch saját feloldása között elméleti
// TOCTOU/rebinding ablak marad (IP-pinning nincs: TLS SNI/tanúsítvány miatt a
// hosztnév marad a kérésben). A resolver és a fetch injektálható teszthez.
import { lookup } from "node:dns/promises";

export type SafeFetchProfile = "public" | "lan";
export type IpClass =
  | "public" | "private" | "loopback" | "linkLocal"
  | "metadata" | "reserved" | "invalid";
export type SafeFetchErrorCode =
  | "invalid_url" | "blocked_scheme" | "blocked_credentials"
  | "blocked_host" | "blocked_ip" | "dns_failed" | "dns_no_records"
  | "too_many_redirects" | "timeout" | "aborted" | "too_large"
  | "invalid_option" | "fetch_failed";

/** Hosztnevet címekre old fel; minden visszaadott cím ellenőrzött lesz. */
export type DnsResolver = (hostname: string) => Promise<string[]>;
export type FetchImpl = (
  url: string,
  init: {
    method: string;
    headers: Headers;
    body?: string | Uint8Array;
    redirect: "manual";
    signal: AbortSignal;
  },
) => Promise<Response>;

export interface SafeFetchOptions {
  profile?: SafeFetchProfile;
  /** LAN-célok engedélyezése; alapból profile === "lan" esetén true. */
  allowPrivate?: boolean;
  method?: string;
  headers?: Headers | Record<string, string> | [string, string][];
  body?: string | Uint8Array;
  /** 0–5, alap 5. */
  maxRedirects?: number;
  /** Össz-időkorlát ms-ban, alap 10 000. */
  timeoutMs?: number;
  /** Törzs-méretkorlát bájtban, alap 1 MiB. */
  maxBytes?: number;
  resolver?: DnsResolver;
  fetchImpl?: FetchImpl;
  signal?: AbortSignal;
}

export interface ValidatedTarget {
  url: URL;
  hostname: string;
  /** Ellenőrzött címek (IP-literálnál maga a cím). */
  addresses: string[];
  allowPrivate: boolean;
}

export interface SafeFetchResult {
  url: string;
  status: number;
  statusText: string;
  ok: boolean;
  headers: Record<string, string>;
  body: Uint8Array;
  text(): string;
  redirectCount: number;
  /** Az utolsó hop ellenőrzött címei (audit). */
  addresses: string[];
}

export class SafeFetchError extends Error {
  readonly code: SafeFetchErrorCode;
  constructor(code: SafeFetchErrorCode, message: string) {
    super(message);
    this.name = "SafeFetchError";
    this.code = code;
  }
}

export const SAFE_FETCH_MAX_REDIRECTS = 5;
export const SAFE_FETCH_DEFAULTS = Object.freeze({
  timeoutMs: 10_000,
  maxBytes: 1_048_576,
  maxRedirects: SAFE_FETCH_MAX_REDIRECTS,
});

// ---------- IP-osztályozás ----------

function parseIpv4(input: string): number[] | null {
  const parts = input.split(".");
  if (parts.length !== 4) return null;
  const bytes: number[] = [];
  for (const part of parts) {
    // Vezető nulla tiltva: más parser oktálisan értelmezhetné.
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    bytes.push(n);
  }
  return bytes;
}

function parseIpv6(input: string): number[] | null {
  const s = input.toLowerCase();
  if (!s || s.includes("%")) return null; // zone-id nem engedélyezett
  let head = s;
  let tailGroups: number[] = [];
  if (s.includes(".")) {
    const cut = s.lastIndexOf(":");
    if (cut < 0) return null;
    const v4 = parseIpv4(s.slice(cut + 1));
    if (!v4) return null;
    head = s.slice(0, cut);
    tailGroups = [((v4[0] ?? 0) << 8) | (v4[1] ?? 0), ((v4[2] ?? 0) << 8) | (v4[3] ?? 0)];
  }
  const halves = head.split("::");
  if (halves.length > 2) return null;
  const parseSide = (side: string): number[] | null => {
    if (side === "") return [];
    const groups: number[] = [];
    for (const g of side.split(":")) {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      groups.push(parseInt(g, 16));
    }
    return groups;
  };
  const left = parseSide(halves[0] ?? "");
  const right = halves.length === 2 ? parseSide(halves[1] ?? "") : [];
  if (!left || !right) return null;
  const known = left.length + right.length + tailGroups.length;
  let groups: number[];
  if (halves.length === 2) {
    if (known >= 8) return null;
    groups = [...left, ...Array(8 - known).fill(0), ...right, ...tailGroups];
  } else {
    if (known !== 8) return null;
    groups = [...left, ...tailGroups];
  }
  const bytes: number[] = [];
  for (const g of groups) bytes.push(g >> 8, g & 0xff);
  return bytes;
}

const METADATA_V4 = new Set(["169.254.169.254", "169.254.170.2", "100.100.100.200"]);

function classifyIpv4Bytes(b: number[]): IpClass {
  const [a = 0, c = 0, d = 0] = b;
  if (METADATA_V4.has(b.join("."))) return "metadata";
  if (a === 127) return "loopback";
  if (a === 10 || (a === 172 && c >= 16 && c <= 31) || (a === 192 && c === 168)) return "private";
  if (a === 100 && c >= 64 && c <= 127) return "private"; // CGNAT 100.64/10
  if (a === 169 && c === 254) return "linkLocal";
  if (a === 0 || a >= 224) return "reserved"; // "this host", multicast, 240/4, broadcast
  if (a === 192 && c === 0 && (d === 0 || d === 2)) return "reserved"; // 192.0.0/24, TEST-NET-1
  if (a === 192 && c === 88 && d === 99) return "reserved"; // 6to4 relay (elavult)
  if (a === 198 && (c === 18 || c === 19)) return "reserved"; // benchmarking
  if (a === 198 && c === 51 && d === 100) return "reserved"; // TEST-NET-2
  if (a === 203 && c === 0 && d === 113) return "reserved"; // TEST-NET-3
  return "public";
}

function classifyIpv6Bytes(b: number[]): IpClass {
  const g = (i: number) => ((b[i * 2] ?? 0) << 8) | (b[i * 2 + 1] ?? 0);
  const isZero = (from: number, to: number) => b.slice(from, to).every((x) => x === 0);
  // fd00:ec2::254 — EC2 metadata IPv6-on.
  if (g(0) === 0xfd00 && g(1) === 0x0ec2 && isZero(4, 14) && g(7) === 0x0254) return "metadata";
  // IPv4-mapped ::ffff:a.b.c.d és elavult IPv4-compatible ::a.b.c.d:
  // a beágyazott IPv4 osztálya dönt (pl. ::ffff:7f00:1 = 127.0.0.1).
  if (isZero(0, 10) && b[10] === 0xff && b[11] === 0xff) return classifyIpv4Bytes(b.slice(12));
  if (isZero(0, 12)) {
    if (isZero(12, 16)) return "reserved"; // ::
    if (isZero(12, 15) && b[15] === 1) return "loopback"; // ::1
    return classifyIpv4Bytes(b.slice(12));
  }
  // NAT64 64:ff9b::/96: a beágyazott IPv4 dönt.
  if (g(0) === 0x0064 && g(1) === 0xff9b && isZero(4, 12)) return classifyIpv4Bytes(b.slice(12));
  if ((g(0) & 0xfe00) === 0xfc00) return "private"; // fc00::/7 unique-local
  if ((g(0) & 0xffc0) === 0xfe80) return "linkLocal"; // fe80::/10
  if ((g(0) & 0xe000) !== 0x2000) return "reserved"; // nem globális unicast (multicast stb.)
  // Globális tartományon belüli speciális blokkok:
  if (g(0) === 0x2001 && g(1) === 0x0db8) return "reserved"; // dokumentáció
  if (g(0) === 0x2001 && g(1) === 0x0000) return "reserved"; // Teredo (beágyazott cím)
  if (g(0) === 0x2001 && g(1) === 0x0002) return "reserved"; // benchmarking
  if (g(0) === 0x2001 && (g(1) & 0xfff0) === 0x0020) return "reserved"; // ORCHIDv2
  if (g(0) === 0x2002) return "reserved"; // 6to4 (beágyazott cím)
  if (g(0) === 0x3fff && (g(1) & 0xf000) === 0) return "reserved"; // dokumentáció 3fff::/20
  if (g(0) === 0x5f00) return "reserved"; // SRv6 SID
  return "public";
}

export function classifyIp(address: string): IpClass {
  const s = address.trim().replace(/^\[|\]$/g, "");
  const v4 = parseIpv4(s);
  if (v4) return classifyIpv4Bytes(v4);
  if (s.includes(":")) {
    const v6 = parseIpv6(s);
    if (v6) return classifyIpv6Bytes(v6);
  }
  return "invalid";
}

/** Metadata/reserved/invalid mindig tiltott; privát jellegű csak allowPrivate nélkül. */
export function isIpBlocked(address: string, allowPrivate = false): boolean {
  const cls = classifyIp(address);
  if (cls === "public") return false;
  if (allowPrivate && (cls === "private" || cls === "loopback" || cls === "linkLocal")) return false;
  return true;
}

// ---------- URL / hosztnév ellenőrzés ----------

const METADATA_HOSTS = new Set([
  "metadata", "metadata.google.internal", "metadata.goog",
]);
const PRIVATE_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".lan"];

function isPrivateHostname(hostname: string): boolean {
  if (hostname === "localhost") return true;
  if (!hostname.includes(".")) return true; // egytagú név = belső/search-domain
  return PRIVATE_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

const defaultResolver: DnsResolver = async (hostname) => {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => r.address);
};

function resolveAllowPrivate(options: SafeFetchOptions): boolean {
  return options.allowPrivate ?? options.profile === "lan";
}

/**
 * Egy cél-URL teljes ellenőrzése kérés küldése nélkül: séma, hitelesítő adat,
 * hosztnév-jelleg, IP-literál vagy DNS-feloldás minden címe.
 */
export async function validateSafeUrl(
  input: string | URL,
  options: SafeFetchOptions = {},
): Promise<ValidatedTarget> {
  let url: URL;
  try {
    url = input instanceof URL ? new URL(input.href) : new URL(input);
  } catch {
    throw new SafeFetchError("invalid_url", `Érvénytelen URL: ${String(input).slice(0, 200)}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SafeFetchError("blocked_scheme", `Tiltott séma: ${url.protocol} (csak http/https)`);
  }
  if (url.username || url.password) {
    throw new SafeFetchError("blocked_credentials", "URL-be ágyazott hitelesítő adat tiltva");
  }
  const allowPrivate = resolveAllowPrivate(options);
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!hostname) throw new SafeFetchError("blocked_host", "Üres hosztnév");
  if (METADATA_HOSTS.has(hostname)) {
    throw new SafeFetchError("blocked_host", `Metadata hosztnév tiltva: ${hostname}`);
  }
  // IP-literál (a URL-parser az egész/hex/oktál IPv4 alakokat normalizálja).
  if (hostname.includes(":") || /^[0-9.]+$/.test(hostname)) {
    if (isIpBlocked(hostname, allowPrivate)) {
      throw new SafeFetchError(
        "blocked_ip",
        `Tiltott IP-cím (${classifyIp(hostname)}): ${hostname}`,
      );
    }
    return { url, hostname, addresses: [hostname], allowPrivate };
  }
  if (!allowPrivate && isPrivateHostname(hostname)) {
    throw new SafeFetchError("blocked_host", `Belső hosztnév publikus profilban tiltva: ${hostname}`);
  }
  const resolver = options.resolver ?? defaultResolver;
  let addresses: string[];
  try {
    addresses = await resolver(hostname);
  } catch (err) {
    throw new SafeFetchError(
      "dns_failed",
      `DNS-feloldás sikertelen (${hostname}): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new SafeFetchError("dns_no_records", `DNS nem adott címet: ${hostname}`);
  }
  for (const address of addresses) {
    if (isIpBlocked(address, allowPrivate)) {
      throw new SafeFetchError(
        "blocked_ip",
        `A hosztnév tiltott címre oldódik (${classifyIp(address)}): ${hostname} -> ${address}`,
      );
    }
  }
  return { url, hostname, addresses: [...addresses], allowPrivate };
}

// ---------- Fetch átirányítás-, idő- és méretkorláttal ----------

function validateOptions(options: SafeFetchOptions): {
  method: string; maxRedirects: number; timeoutMs: number; maxBytes: number;
} {
  const method = (options.method ?? "GET").toUpperCase();
  const maxRedirects = options.maxRedirects ?? SAFE_FETCH_DEFAULTS.maxRedirects;
  const timeoutMs = options.timeoutMs ?? SAFE_FETCH_DEFAULTS.timeoutMs;
  const maxBytes = options.maxBytes ?? SAFE_FETCH_DEFAULTS.maxBytes;
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > SAFE_FETCH_MAX_REDIRECTS) {
    throw new SafeFetchError("invalid_option", `maxRedirects 0–${SAFE_FETCH_MAX_REDIRECTS} lehet`);
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new SafeFetchError("invalid_option", "timeoutMs pozitív szám kell legyen");
  }
  if (!Number.isInteger(maxBytes) || maxBytes <= 0) {
    throw new SafeFetchError("invalid_option", "maxBytes pozitív egész kell legyen");
  }
  if ((method === "GET" || method === "HEAD") && options.body !== undefined) {
    throw new SafeFetchError("invalid_option", `${method} kérésnek nem lehet törzse`);
  }
  return { method, maxRedirects, timeoutMs, maxBytes };
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function safeFetch(
  input: string | URL,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const { maxRedirects, timeoutMs, maxBytes } = validateOptions(options);
  let method = (options.method ?? "GET").toUpperCase();
  let body = options.body;
  const headers = new Headers(options.headers);
  headers.delete("host");
  headers.delete("content-length");
  const fetchImpl: FetchImpl =
    options.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit));

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const onCallerAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener("abort", onCallerAbort, { once: true });
  const deadline = Date.now() + timeoutMs;

  const abortError = (): SafeFetchError =>
    timedOut
      ? new SafeFetchError("timeout", `Időkorlát túllépve (${timeoutMs} ms)`)
      : new SafeFetchError("aborted", "A hívó megszakította a kérést");
  // Akkor is lejár, ha az injektált fetch figyelmen kívül hagyja a signalt.
  const withDeadline = async <T>(promise: Promise<T>): Promise<T> => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) { timedOut = true; controller.abort(); throw abortError(); }
    let raceTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          raceTimer = setTimeout(() => {
            timedOut = true; controller.abort(); reject(abortError());
          }, remaining);
        }),
      ]);
    } finally {
      clearTimeout(raceTimer);
    }
  };

  try {
    let current: string | URL = input;
    for (let hop = 0; ; hop++) {
      if (controller.signal.aborted) throw abortError();
      const target = await withDeadline(validateSafeUrl(current, options));
      let response: Response;
      try {
        response = await withDeadline(fetchImpl(target.url.href, {
          method, headers: new Headers(headers), body,
          redirect: "manual", signal: controller.signal,
        }));
      } catch (err) {
        if (err instanceof SafeFetchError) throw err;
        if (controller.signal.aborted) throw abortError();
        throw new SafeFetchError(
          "fetch_failed",
          `Kérés sikertelen (${target.hostname}): ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      const location = response.headers.get("location");
      if (REDIRECT_STATUSES.has(response.status) && location) {
        await response.body?.cancel().catch(() => {});
        if (hop >= maxRedirects) {
          throw new SafeFetchError(
            "too_many_redirects",
            `Túl sok átirányítás (max ${maxRedirects})`,
          );
        }
        let next: URL;
        try {
          next = new URL(location, target.url);
        } catch {
          throw new SafeFetchError("invalid_url", `Érvénytelen átirányítási cél: ${location.slice(0, 200)}`);
        }
        if (next.origin !== target.url.origin) {
          headers.delete("authorization");
          headers.delete("cookie");
        }
        if (response.status === 303 && method !== "HEAD") { method = "GET"; body = undefined; }
        else if ((response.status === 301 || response.status === 302) && method === "POST") {
          method = "GET"; body = undefined;
        }
        if (body === undefined) headers.delete("content-type");
        current = next; // következő körben teljes újraellenőrzés
        continue;
      }

      const declared = Number(response.headers.get("content-length"));
      if (method !== "HEAD" && Number.isFinite(declared) && declared > maxBytes) {
        await response.body?.cancel().catch(() => {});
        throw new SafeFetchError("too_large", `Válasz túl nagy (Content-Length ${declared} > ${maxBytes})`);
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      if (response.body && method !== "HEAD") {
        const reader = response.body.getReader();
        try {
          for (;;) {
            const { done, value } = await withDeadline(reader.read());
            if (done) break;
            if (!value) continue;
            total += value.byteLength;
            if (total > maxBytes) {
              await reader.cancel().catch(() => {});
              throw new SafeFetchError("too_large", `Válasz túl nagy (> ${maxBytes} bájt)`);
            }
            chunks.push(value);
          }
        } catch (err) {
          if (err instanceof SafeFetchError) throw err;
          if (controller.signal.aborted) throw abortError();
          throw new SafeFetchError(
            "fetch_failed",
            `Válasz olvasása sikertelen: ${err instanceof Error ? err.message : String(err)}`,
          );
        } finally {
          reader.releaseLock();
        }
      }
      const bodyBytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { bodyBytes.set(chunk, offset); offset += chunk.byteLength; }
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => { responseHeaders[key] = value; });
      return {
        url: target.url.href,
        status: response.status,
        statusText: response.statusText,
        ok: response.status >= 200 && response.status < 300,
        headers: responseHeaders,
        body: bodyBytes,
        text: () => new TextDecoder().decode(bodyBytes),
        redirectCount: hop,
        addresses: target.addresses,
      };
    }
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onCallerAbort);
  }
}

/** 0.9.38: Response-szerű adapter élő hívóknak (árfigyelés, ICS,
 *  Tippmix, katalógus). Public profil, méret/időkorlát, redirect
 *  újraellenőrzés. DNS TOCTOU korlát a fejlécben dokumentálva. */
export async function safeFetchResponse(url: string,
    opts: SafeFetchOptions = {}) {
  const r = await safeFetch(url, { profile: "public",
    timeoutMs: 15000, maxBytes: 2_000_000, ...opts });
  const text = new TextDecoder().decode(r.body);
  return { ok: r.ok, status: r.status, url: r.url,
    headers: { get: (n: string) => r.headers[n.toLowerCase()] ?? null },
    text: async () => text,
    json: async () => JSON.parse(text) };
}
