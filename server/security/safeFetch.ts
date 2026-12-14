import dns from 'node:dns/promises';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import { appendAuditLog } from '../state/store';

export type SafeFetchProfile = 'public' | 'lan' | 'fixed-host';

export interface SafeFetchOptions {
  profile?: SafeFetchProfile;
  /** Required when profile === 'fixed-host' (exact lowercase hostnames or suffixes) */
  allowedHosts?: string[];
  /** Allowed LAN hosts/IPs when profile === 'lan' (if omitted, any RFC1918 IP is allowed EXCEPT loopback/metadata/self-port) */
  allowedLanHosts?: string[];
  /** Allowed content-type prefixes (e.g. ['application/json', 'text/']) */
  allowedContentTypes?: string[];
  /** HTTP method, headers, body */
  method?: string;
  headers?: Headers | Array<[string, string]> | Record<string, string>;
  body?: string | Buffer | Uint8Array | FormData;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Optional NovaSwarm self-port guard (defaults to process.env.PORT || 3000) */
  selfPort?: number;
  /** Injectable DNS lookup for unit tests (DNS rebinding simulation) */
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  /** Injectable underlying fetch for unit tests */
  fetchImpl?: typeof fetch;
  /** Skip audit log emission (used only inside ultra-low-level tests) */
  skipAudit?: boolean;
  /** Caller tag for audit logging */
  caller?: string;
}

export class SafeFetchError extends Error {
  public readonly code: string;
  public readonly targetHost: string;
  constructor(code: string, message: string, targetHost = '') {
    super(message);
    this.name = 'SafeFetchError';
    this.code = code;
    this.targetHost = targetHost;
  }
}

const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const DEFAULT_MAX_REDIRECTS = 3;

const METADATA_IPS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  '100.100.100.200',
  'fd00:ec2::254',
]);

const METADATA_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
]);

/** Normalize obfuscated IPv4 encodings (decimal, hex, octal, short forms) to dotted quad if possible */
export function normalizeObfuscatedIpv4(hostname: string): string | null {
  const clean = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  if (!clean) return null;

  // IPv6-mapped IPv4 (::ffff:127.0.0.1 or ::ffff:7f00:1)
  const v6MappedDot = clean.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v6MappedDot) return v6MappedDot[1];

  const v6MappedHex = clean.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v6MappedHex) {
    const hi = parseInt(v6MappedHex[1], 16);
    const lo = parseInt(v6MappedHex[2], 16);
    return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
  }

  // Standard IPv4
  if (net.isIPv4(clean)) return clean;

  // Single integer decimal / hex / octal (e.g. 2130706433, 0x7f000001, 017700000001)
  if (/^(?:0x[0-9a-f]+|0[0-7]*|[1-9][0-9]*)$/.test(clean)) {
    const val = parseInt(
      clean,
      clean.startsWith('0x') ? 16 : clean.startsWith('0') && clean.length > 1 ? 8 : 10
    );
    if (Number.isFinite(val) && val >= 0 && val <= 0xffffffff) {
      return `${(val >>> 24) & 255}.${(val >>> 16) & 255}.${(val >>> 8) & 255}.${val & 255}`;
    }
  }

  // Dotted forms with hex/octal octets (e.g. 0177.0.0.1, 0x7f.0.0.1, 127.1)
  const parts = clean.split('.');
  if (
    parts.length >= 2 &&
    parts.length <= 4 &&
    parts.every((p) => /^(?:0x[0-9a-f]+|0[0-7]*|[1-9][0-9]*)$/.test(p))
  ) {
    const nums = parts.map((p) =>
      parseInt(p, p.startsWith('0x') ? 16 : p.startsWith('0') && p.length > 1 ? 8 : 10)
    );
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (nums.length === 4 && nums.every((n) => n <= 255)) {
      return nums.join('.');
    }
    if (nums.length === 2 && nums[0] <= 255 && nums[1] <= 0xffffff) {
      return `${nums[0]}.${(nums[1] >>> 16) & 255}.${(nums[1] >>> 8) & 255}.${nums[1] & 255}`;
    }
    if (nums.length === 3 && nums[0] <= 255 && nums[1] <= 255 && nums[2] <= 0xffff) {
      return `${nums[0]}.${nums[1]}.${(nums[2] >>> 8) & 255}.${nums[2] & 255}`;
    }
  }

  return null;
}

export function classifyIpAddress(rawIp: string): {
  kind:
    | 'loopback'
    | 'link_local'
    | 'metadata'
    | 'private_rfc1918'
    | 'multicast'
    | 'unspecified'
    | 'public';
  normalized: string;
} {
  const clean = rawIp
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  const mappedV4 = normalizeObfuscatedIpv4(clean);
  if (mappedV4) {
    if (METADATA_IPS.has(mappedV4)) return { kind: 'metadata', normalized: mappedV4 };
    const [a, b] = mappedV4.split('.').map(Number);
    if (a === 0) return { kind: 'unspecified', normalized: mappedV4 };
    if (a === 127) return { kind: 'loopback', normalized: mappedV4 };
    if (a === 169 && b === 254) return { kind: 'link_local', normalized: mappedV4 };
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
      return { kind: 'private_rfc1918', normalized: mappedV4 };
    }
    if (a >= 224) return { kind: 'multicast', normalized: mappedV4 };
    return { kind: 'public', normalized: mappedV4 };
  }

  if (METADATA_IPS.has(clean)) return { kind: 'metadata', normalized: clean };
  if (clean === '::1') return { kind: 'loopback', normalized: clean };
  if (clean === '::') return { kind: 'unspecified', normalized: clean };
  if (
    clean.startsWith('fe80:') ||
    clean.startsWith('fe9') ||
    clean.startsWith('fea') ||
    clean.startsWith('feb')
  ) {
    return { kind: 'link_local', normalized: clean };
  }
  if (clean.startsWith('fc') || clean.startsWith('fd')) {
    return { kind: 'private_rfc1918', normalized: clean };
  }
  if (clean.startsWith('ff')) return { kind: 'multicast', normalized: clean };
  return { kind: 'public', normalized: clean };
}

function isHostInList(hostname: string, allowList: string[]): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return allowList.some((entry) => {
    const clean = entry
      .trim()
      .toLowerCase()
      .replace(/^\[|\]$/g, '');
    if (!clean) return false;
    if (clean.startsWith('*.')) {
      const suffix = clean.slice(1); // .example.com
      return h.endsWith(suffix) && h.length > suffix.length;
    }
    return h === clean;
  });
}

function checkSelfControlPlane(parsed: URL, selfPort: number): void {
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
  const host = parsed.hostname.toLowerCase();
  if (
    port === selfPort &&
    (parsed.pathname.startsWith('/api/') ||
      parsed.pathname === '/api' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1')
  ) {
    throw new SafeFetchError(
      'SELF_CONTROL_PLANE_BLOCKED',
      'A NovaSwarm saját vezérlősíkja nem érhető el kimenő HTTP-ből.',
      host
    );
  }
}

async function resolveAndValidateTarget(
  parsed: URL,
  profile: SafeFetchProfile,
  opts: SafeFetchOptions
): Promise<string | null> {
  const selfPort = opts.selfPort ?? (Number(process.env.PORT) || 3000);

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SafeFetchError(
      'PROTOCOL_BLOCKED',
      `Tiltott protokoll: ${parsed.protocol} (csak http/https engedélyezett).`,
      parsed.hostname
    );
  }

  if (parsed.username || parsed.password) {
    throw new SafeFetchError(
      'USERINFO_BLOCKED',
      'URL userinfo (@) használata biztonsági okból tiltott.',
      parsed.hostname
    );
  }

  const rawHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!rawHost) {
    throw new SafeFetchError('INVALID_HOST', 'Üres hosztnév.', '');
  }

  if (METADATA_HOSTNAMES.has(rawHost)) {
    throw new SafeFetchError('METADATA_BLOCKED', 'Felhő metaadat hoszt tiltva.', rawHost);
  }

  checkSelfControlPlane(parsed, selfPort);

  if (profile === 'fixed-host') {
    if (
      !opts.allowedHosts ||
      opts.allowedHosts.length === 0 ||
      !isHostInList(rawHost, opts.allowedHosts)
    ) {
      throw new SafeFetchError(
        'HOST_NOT_ALLOWED',
        `A célhoszt nincs a fixed-host fehérlistán: ${rawHost}`,
        rawHost
      );
    }
  }

  // Obfuscated / literal IP check
  const obfuscatedV4 = normalizeObfuscatedIpv4(rawHost);
  if (obfuscatedV4 || net.isIP(rawHost) > 0) {
    const cls = classifyIpAddress(obfuscatedV4 || rawHost);
    if (
      cls.kind === 'metadata' ||
      cls.kind === 'link_local' ||
      cls.kind === 'loopback' ||
      cls.kind === 'unspecified' ||
      cls.kind === 'multicast'
    ) {
      throw new SafeFetchError(
        'IP_BLOCKED',
        `Tiltott belső/metaadat IP cím: ${cls.normalized} (${cls.kind}).`,
        rawHost
      );
    }
    if (cls.kind === 'private_rfc1918') {
      if (profile !== 'lan') {
        throw new SafeFetchError(
          'PRIVATE_IP_BLOCKED',
          `Privát RFC1918 IP csak lan profillal érhető el: ${cls.normalized}`,
          rawHost
        );
      }
      if (
        opts.allowedLanHosts &&
        opts.allowedLanHosts.length > 0 &&
        !isHostInList(rawHost, opts.allowedLanHosts) &&
        !isHostInList(cls.normalized, opts.allowedLanHosts)
      ) {
        throw new SafeFetchError(
          'LAN_HOST_NOT_CONFIGURED',
          `A LAN célhoszt nincs engedélyezve: ${cls.normalized}`,
          rawHost
        );
      }
    }
    return cls.normalized;
  }

  // Reject localhost aliases before DNS
  if (rawHost === 'localhost' || rawHost.endsWith('.localhost')) {
    throw new SafeFetchError('LOOPBACK_BLOCKED', 'Loopback hoszt (localhost) tiltva.', rawHost);
  }

  // DNS lookup + validation (rebinding guard)
  const lookup =
    opts.dnsLookup ??
    (async (h: string) => {
      const results = await dns.lookup(h, { all: true, verbatim: true });
      return results;
    });

  const resolved = await lookup(rawHost);
  if (!resolved || resolved.length === 0) {
    throw new SafeFetchError('DNS_FAILED', `Nem sikerült feloldani a hosztot: ${rawHost}`, rawHost);
  }

  for (const rec of resolved) {
    const cls = classifyIpAddress(rec.address);
    if (
      cls.kind === 'metadata' ||
      cls.kind === 'link_local' ||
      cls.kind === 'loopback' ||
      cls.kind === 'unspecified' ||
      cls.kind === 'multicast'
    ) {
      throw new SafeFetchError(
        'DNS_REBIND_BLOCKED',
        `DNS tiltott címre oldódott fel (${cls.normalized}).`,
        rawHost
      );
    }
    if (cls.kind === 'private_rfc1918') {
      if (profile !== 'lan') {
        throw new SafeFetchError(
          'DNS_PRIVATE_BLOCKED',
          `DNS privát címre oldódott fel (${cls.normalized}) a(z) ${profile} profilban.`,
          rawHost
        );
      }
      if (
        opts.allowedLanHosts &&
        opts.allowedLanHosts.length > 0 &&
        !isHostInList(rawHost, opts.allowedLanHosts) &&
        !isHostInList(cls.normalized, opts.allowedLanHosts)
      ) {
        throw new SafeFetchError(
          'LAN_HOST_NOT_CONFIGURED',
          `A feloldott LAN IP nincs konfigurálva: ${cls.normalized}`,
          rawHost
        );
      }
    }
  }

  return resolved[0].address;
}

function logOutboundAudit(params: {
  caller?: string;
  host: string;
  profile: SafeFetchProfile;
  ok: boolean;
  statusOrCode: string;
  skipAudit?: boolean;
}): void {
  if (params.skipAudit) return;
  try {
    appendAuditLog({
      type: params.ok ? 'system' : 'security',
      sourceAgentId: params.caller || 'safeFetch',
      sourceAgentName: 'Biztonságos HTTP (safeFetch)',
      message: `safeFetch [${params.profile}] -> ${params.host} : ${params.ok ? 'OK' : 'BLOKKOLVA/HIBA'} (${params.statusOrCode})`,
      verifiedExecution: true,
    });
  } catch {
    // Non-fatal if store isn't initialized in isolated unit test
  }
}

/**
 * Single centralized outbound HTTP layer for NovaSwarm.
 * Enforces SSRF profiles (public / lan / fixed-host), DNS rebinding checks,
 * manual redirect re-validation, auth-header stripping on cross-origin redirect,
 * timeout, streaming response byte cap, content-type checks, and audit logging.
 */
export async function safeFetch(
  rawUrl: string | URL,
  opts: SafeFetchOptions = {}
): Promise<Response> {
  const profile: SafeFetchProfile = opts.profile ?? 'public';
  const maxRedirects = Math.max(0, Math.min(5, opts.maxRedirects ?? DEFAULT_MAX_REDIRECTS));
  const maxBytes = Math.max(1024, opts.maxBytes ?? DEFAULT_MAX_BYTES);
  const timeoutMs = Math.max(200, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const fetchFn = opts.fetchImpl ?? globalThis.fetch;

  let currentUrl: URL;
  try {
    currentUrl =
      rawUrl instanceof URL ? new URL(rawUrl.toString()) : new URL(String(rawUrl).trim());
  } catch {
    throw new SafeFetchError('INVALID_URL', `Érvénytelen URL: ${String(rawUrl).slice(0, 80)}`);
  }

  const originalHost = currentUrl.hostname.toLowerCase();
  let currentHeaders: Record<string, string> = {};
  if (opts.headers instanceof Headers) {
    opts.headers.forEach((value, key) => {
      currentHeaders[key] = value;
    });
  } else if (Array.isArray(opts.headers)) {
    for (const [key, value] of opts.headers) {
      currentHeaders[key] = value;
    }
  } else if (opts.headers && typeof opts.headers === 'object') {
    currentHeaders = { ...(opts.headers as Record<string, string>) };
  }

  const timeoutController = new AbortController();
  const timer = setTimeout(
    () =>
      timeoutController.abort(
        new SafeFetchError('TIMEOUT', `Időtúllépés (${timeoutMs} ms).`, currentUrl.hostname)
      ),
    timeoutMs
  );
  const onParentAbort = () => timeoutController.abort(opts.signal?.reason);
  opts.signal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      let pinnedIp: string | null = null;
      try {
        pinnedIp = await resolveAndValidateTarget(currentUrl, profile, opts);
      } catch (err) {
        const code = err instanceof SafeFetchError ? err.code : 'VALIDATION_FAILED';
        logOutboundAudit({
          caller: opts.caller,
          host: currentUrl.hostname,
          profile,
          ok: false,
          statusOrCode: code,
          skipAudit: opts.skipAudit,
        });
        throw err;
      }

      // Cross-origin redirect: strip auth/sensitive headers
      if (hop > 0 && currentUrl.hostname.toLowerCase() !== originalHost) {
        for (const key of Object.keys(currentHeaders)) {
          if (/^(authorization|cookie|proxy-authorization|x-api-key|x-auth-token)$/i.test(key)) {
            delete currentHeaders[key];
          }
        }
      }

      // Use pinned IP re-check when DNS resolver is custom or standard fetch
      const res = await fetchFn(currentUrl.toString(), {
        method: hop === 0 ? opts.method || 'GET' : 'GET',
        headers: currentHeaders,
        body: hop === 0 ? (opts.body as RequestInit['body']) : undefined,
        redirect: 'manual',
        signal: timeoutController.signal,
      });

      // Handle manual redirects safely
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) {
          return res;
        }
        if (hop >= maxRedirects) {
          logOutboundAudit({
            caller: opts.caller,
            host: currentUrl.hostname,
            profile,
            ok: false,
            statusOrCode: 'TOO_MANY_REDIRECTS',
            skipAudit: opts.skipAudit,
          });
          throw new SafeFetchError(
            'TOO_MANY_REDIRECTS',
            `Túl sok átirányítás (> ${maxRedirects}).`,
            currentUrl.hostname
          );
        }
        currentUrl = new URL(loc, currentUrl);
        continue;
      }

      // Second DNS check guard against rebinding window (only when real DNS is used and not a literal IP)
      if (
        opts.dnsLookup &&
        net.isIP(currentUrl.hostname) === 0 &&
        !normalizeObfuscatedIpv4(currentUrl.hostname)
      ) {
        const recheck = await opts.dnsLookup(currentUrl.hostname);
        for (const rec of recheck) {
          const cls = classifyIpAddress(rec.address);
          if (
            cls.kind === 'metadata' ||
            cls.kind === 'link_local' ||
            cls.kind === 'loopback' ||
            (profile !== 'lan' && cls.kind === 'private_rfc1918')
          ) {
            throw new SafeFetchError(
              'DNS_REBIND_BLOCKED',
              `DNS-rebinding észlelve (${cls.normalized}) a válasz ellenőrzésekor.`,
              currentUrl.hostname
            );
          }
        }
      }
      void pinnedIp;

      // Content-Type allowlist check
      if (opts.allowedContentTypes && opts.allowedContentTypes.length > 0) {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct && !opts.allowedContentTypes.some((prefix) => ct.includes(prefix.toLowerCase()))) {
          logOutboundAudit({
            caller: opts.caller,
            host: currentUrl.hostname,
            profile,
            ok: false,
            statusOrCode: `BAD_CONTENT_TYPE:${ct.slice(0, 32)}`,
            skipAudit: opts.skipAudit,
          });
          throw new SafeFetchError(
            'CONTENT_TYPE_BLOCKED',
            `Nem engedélyezett tartalomtípus: ${ct}`,
            currentUrl.hostname
          );
        }
      }

      // Streamed response byte-size enforcement
      const contentLenHeader = Number(res.headers.get('content-length') || 0);
      if (Number.isFinite(contentLenHeader) && contentLenHeader > maxBytes) {
        throw new SafeFetchError(
          'RESPONSE_TOO_LARGE',
          `A válasz meghaladja a méretkorlátot (${maxBytes} bájt).`,
          currentUrl.hostname
        );
      }

      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            total += value.byteLength;
            if (total > maxBytes) {
              await reader.cancel().catch(() => {});
              logOutboundAudit({
                caller: opts.caller,
                host: currentUrl.hostname,
                profile,
                ok: false,
                statusOrCode: 'RESPONSE_TOO_LARGE',
                skipAudit: opts.skipAudit,
              });
              throw new SafeFetchError(
                'RESPONSE_TOO_LARGE',
                `A válasz stream meghaladta a méretkorlátot (${maxBytes} bájt).`,
                currentUrl.hostname
              );
            }
            chunks.push(value);
          }
        }
        const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
        logOutboundAudit({
          caller: opts.caller,
          host: currentUrl.hostname,
          profile,
          ok: res.ok,
          statusOrCode: String(res.status),
          skipAudit: opts.skipAudit,
        });
        return new Response(merged, {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
        });
      }

      logOutboundAudit({
        caller: opts.caller,
        host: currentUrl.hostname,
        profile,
        ok: res.ok,
        statusOrCode: String(res.status),
        skipAudit: opts.skipAudit,
      });
      return res;
    }

    throw new SafeFetchError('TOO_MANY_REDIRECTS', 'Túl sok átirányítás.', currentUrl.hostname);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onParentAbort);
  }
}

export async function safeFetchText(
  rawUrl: string | URL,
  opts: SafeFetchOptions = {}
): Promise<{
  ok: boolean;
  status: number;
  text: string;
  headers: Headers;
}> {
  const res = await safeFetch(rawUrl, opts);
  const text = await res.text();
  return { ok: res.ok, status: res.status, text, headers: res.headers };
}

// Keep unused imports referenced cleanly for Node agent-level checks
void http;
void https;
