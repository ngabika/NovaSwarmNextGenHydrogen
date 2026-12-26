import { createHash, randomInt } from 'node:crypto';
import { isPrivateLanTarget } from './deviceDiscoveryAndAdapters';
import { safeFetch } from '../security/safeFetch';

/**
 * Élő, csak olvasó router-adapterek (OpenWrt / UniFi / MikroTik / Sagemcom).
 *
 * - Csak privát LAN (RFC1918) célpont engedélyezett, safeFetch 'lan' profillal
 *   (SSRF-védelem: publikus IP/hostnév elutasítva, mielőtt kérés menne ki).
 * - Hitelesítő adat nélkül őszintén `not_configured` állapotot ad vissza,
 *   nem szimulál sikert. A jelszó csak a vaultból jöhet, és soha nem kerül
 *   válaszba, logba vagy hibaüzenetbe.
 * - Ez a modul csak olvas; az írás a routerControl modulban történik,
 *   autonóm módon a WebUI írási engedélyen belül, audit naplóval.
 * - `auto` típus: hitelesítés nélküli LAN fingerprint (HTTP fejléc/oldalcím)
 *   alapján ismeri fel a gyártót, majd a megfelelő adaptert hívja; ismeretlen
 *   eszköznél őszintén „nem támogatott" választ ad.
 */

export type RouterAdapterKind = 'openwrt' | 'unifi' | 'mikrotik' | 'sagemcom' | 'auto';
export type DetectedRouterKind = Exclude<RouterAdapterKind, 'auto'> | 'unknown';

export interface RouterWifiRadio {
  band?: string;
  channel?: number;
  bandwidthMhz?: number;
  autoChannel?: boolean;
  enabled?: boolean;
}

export interface RouterOptimizationInput {
  model?: string;
  firmware?: string;
  deviceCount?: number;
  wifiRadios?: RouterWifiRadio[];
  dhcpPoolSize?: number;
  portMappingCount?: number;
}

export interface RouterAdapterConfig {
  kind: RouterAdapterKind;
  /** Pl. http://192.168.1.1 vagy https://192.168.1.1:8443 */
  baseUrl?: string;
  username?: string;
  password?: string;
}

export interface RouterStatus {
  kind: RouterAdapterKind;
  configured: boolean;
  reachable: boolean;
  model?: string;
  firmware?: string;
  uptimeSeconds?: number;
  deviceCount?: number;
  /** `auto` módban a fingerprint által felismert gyártó. */
  detectedKind?: DetectedRouterKind;
  wifiRadios?: RouterWifiRadio[];
  dhcpPoolSize?: number;
  portMappingCount?: number;
  /** Csak javaslatok; végrehajtás nincs, az külön jóváhagyást igényel. */
  optimizationSuggestions?: string[];
  message: string;
}

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

const defaultFetch: FetchImpl = (url, init) =>
  safeFetch(url, { ...(init as RequestInit), profile: 'lan', caller: 'routerAdapters' } as never);

function notConfigured(kind: RouterAdapterKind, missing: string): RouterStatus {
  return {
    kind,
    configured: false,
    reachable: false,
    message: `Router-adapter nincs beállítva: hiányzik ${missing}. Add meg a LAN címet és a hitelesítő adatot a Beállításokban.`,
  };
}

function validateBase(cfg: RouterAdapterConfig): { base: string } | { error: RouterStatus } {
  if (!cfg.baseUrl) return { error: notConfigured(cfg.kind, 'a router LAN címe') };
  const check = isPrivateLanTarget(cfg.baseUrl);
  if (!check.allowed) {
    return {
      error: {
        kind: cfg.kind,
        configured: true,
        reachable: false,
        message: `Tiltott célpont: ${check.reason || check.host}`,
      },
    };
  }
  // Origin only: a pasted GUI path/query must not break the endpoint
  // join or smuggle credentials into request URLs (P7).
  try {
    return { base: new URL(cfg.baseUrl).origin };
  } catch {
    return { base: cfg.baseUrl.replace(/\/+$/, '') };
  }
}

async function openWrtStatus(
  cfg: RouterAdapterConfig,
  fetchImpl: FetchImpl
): Promise<RouterStatus> {
  const v = validateBase(cfg);
  if ('error' in v) return v.error;
  if (!cfg.username || !cfg.password) return notConfigured(cfg.kind, 'a felhasználónév/jelszó');
  const rpc = async (method: string, params: unknown[]) => {
    const res = await fetchImpl(`${v.base}/ubus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'call', params }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as { result?: unknown[] };
  };
  const login = await rpc('call', [
    '00000000000000000000000000000000',
    'session',
    'login',
    { username: cfg.username, password: cfg.password },
  ]);
  const session = (login.result?.[1] as { ubus_rpc_session?: string } | undefined)
    ?.ubus_rpc_session;
  if (!session) throw new Error('OpenWrt bejelentkezés sikertelen (ubus session).');
  const board = await rpc('call', [session, 'system', 'board', {}]);
  const info = (board.result?.[1] ?? {}) as { model?: string; release?: { version?: string } };
  const sysinfo = await rpc('call', [session, 'system', 'info', {}]);
  const uptime = (sysinfo.result?.[1] as { uptime?: number } | undefined)?.uptime;
  return {
    kind: cfg.kind,
    configured: true,
    reachable: true,
    model: info.model,
    firmware: info.release?.version,
    uptimeSeconds: typeof uptime === 'number' ? uptime : undefined,
    message: 'OpenWrt elérhető (ubus, csak olvasás).',
  };
}

async function unifiStatus(cfg: RouterAdapterConfig, fetchImpl: FetchImpl): Promise<RouterStatus> {
  const v = validateBase(cfg);
  if ('error' in v) return v.error;
  if (!cfg.username || !cfg.password) return notConfigured(cfg.kind, 'a felhasználónév/jelszó');
  const loginRes = await fetchImpl(`${v.base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: cfg.username, password: cfg.password }),
  });
  if (!loginRes.ok) throw new Error(`UniFi bejelentkezés sikertelen: HTTP ${loginRes.status}`);
  const cookie = loginRes.headers.get('set-cookie') || '';
  const devicesRes = await fetchImpl(`${v.base}/api/s/default/stat/device`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
  if (!devicesRes.ok) throw new Error(`UniFi eszközlista sikertelen: HTTP ${devicesRes.status}`);
  const body = (await devicesRes.json()) as {
    data?: Array<{ model?: string; version?: string; uptime?: number }>;
  };
  const devices = Array.isArray(body.data) ? body.data : [];
  return {
    kind: cfg.kind,
    configured: true,
    reachable: true,
    model: devices[0]?.model,
    firmware: devices[0]?.version,
    uptimeSeconds: devices[0]?.uptime,
    deviceCount: devices.length,
    message: 'UniFi kontroller elérhető (csak olvasás).',
  };
}

async function mikrotikStatus(
  cfg: RouterAdapterConfig,
  fetchImpl: FetchImpl
): Promise<RouterStatus> {
  const v = validateBase(cfg);
  if ('error' in v) return v.error;
  if (!cfg.username || !cfg.password) return notConfigured(cfg.kind, 'a felhasználónév/jelszó');
  const auth = Buffer.from(`${cfg.username}:${cfg.password}`).toString('base64');
  const res = await fetchImpl(`${v.base}/rest/system/resource`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!res.ok) throw new Error(`MikroTik REST sikertelen: HTTP ${res.status}`);
  const body = (await res.json()) as {
    'board-name'?: string;
    version?: string;
    uptime?: string;
  };
  return {
    kind: cfg.kind,
    configured: true,
    reachable: true,
    model: body['board-name'],
    firmware: body.version,
    message: `MikroTik elérhető (REST, csak olvasás)${body.uptime ? `, üzemidő: ${body.uptime}` : ''}.`,
  };
}

/**
 * Optimalizálási javaslatok — kizárólag javaslat, soha nem végrehajtás.
 * A módosítás tervezett útja: javaslat → tulajdonosi jóváhagyás a WebUI-ban
 * → audit naplóba írt, egyenként visszavonható lépés. Itt nincs írás.
 */
export function buildRouterOptimizationSuggestions(input: RouterOptimizationInput): string[] {
  const out: string[] = [];
  for (const radio of input.wifiRadios ?? []) {
    const band = radio.band || 'Wi-Fi';
    if (radio.enabled === false) {
      out.push(
        `${band} rádió ki van kapcsolva; ha szükséged van rá, kapcsold be a router felületén.`
      );
      continue;
    }
    if (radio.autoChannel === false && radio.channel) {
      out.push(
        `${band}: fix csatorna (${radio.channel}). Zsúfolt környezetben az automatikus csatornaválasztás vagy 2,4 GHz-en az 1/6/11 csatorna kevesebb ütközést adhat.`
      );
    }
    if (/2[.,]4/.test(band) && (radio.bandwidthMhz ?? 0) > 20) {
      out.push(
        `${band}: ${radio.bandwidthMhz} MHz sávszélesség 2,4 GHz-en gyakran instabilabb; 20 MHz általában megbízhatóbb, a sebességet inkább 5 GHz-en érdemes keresni.`
      );
    }
    if (/5/.test(band) && radio.bandwidthMhz && radio.bandwidthMhz < 80) {
      out.push(
        `${band}: ${radio.bandwidthMhz} MHz sávszélesség; ha a kliensek támogatják, 80 MHz nagyobb sebességet adhat.`
      );
    }
  }
  if (input.dhcpPoolSize !== undefined && input.deviceCount !== undefined) {
    if (input.dhcpPoolSize > 0 && input.deviceCount > input.dhcpPoolSize * 0.8) {
      out.push(
        `DHCP-tartomány szűkös: ${input.deviceCount} eszköz ${input.dhcpPoolSize} címre; érdemes bővíteni a tartományt.`
      );
    }
  }
  if ((input.portMappingCount ?? 0) > 0) {
    out.push(
      `${input.portMappingCount} porttovábbítás (port forward) aktív; nézd át, mindegyikre szükség van-e, a felesleges nyitott port kockázat.`
    );
  }
  if (input.firmware) {
    out.push(
      `Firmware: ${input.firmware}. A legfrissebb verziót a szolgáltató (Telekom) adja ki; frissítést csak a router saját felületén, saját jóváhagyással indíts.`
    );
  }
  if (!out.length) {
    out.push('A kiolvasott adatok alapján nincs egyértelmű optimalizálási javaslat.');
  }
  out.push(
    'Ezek javaslatok: bekapcsolt WebUI írási engedéllyel a NovaSwarm autonóm módon alkalmazhatja őket (audit naplóval, visszaolvasással, hiba esetén visszaállítással); kikapcsolt engedéllyel csak olvas.'
  );
  return out;
}

const FINGERPRINT_PATTERNS: Array<{ kind: DetectedRouterKind; pattern: RegExp }> = [
  { kind: 'sagemcom', pattern: /sagemcom|f@st|fast ?\d{4}|telekom.*gateway|speedport/i },
  { kind: 'openwrt', pattern: /openwrt|luci/i },
  { kind: 'unifi', pattern: /unifi|ubiquiti/i },
  { kind: 'mikrotik', pattern: /mikrotik|routeros/i },
];

/**
 * Általános típusfelismerés bármely routerre: hitelesítés nélkül, csak LAN-on
 * lekéri a kezdőoldalt, és HTTP fejléc / oldalcím / törzs alapján gyártót
 * azonosít. Jelszót nem küld, beállítást nem módosít.
 */
export async function detectRouterKind(
  baseUrl: string,
  fetchImpl: FetchImpl = defaultFetch
): Promise<{ kind: DetectedRouterKind; reachable: boolean; evidence: string }> {
  const check = isPrivateLanTarget(baseUrl);
  if (!check.allowed) {
    return {
      kind: 'unknown',
      reachable: false,
      evidence: `Tiltott célpont: ${check.reason || check.host}`,
    };
  }
  let base = baseUrl.replace(/\/+$/, '');
  try {
    base = new URL(baseUrl).origin;
  } catch {
    /* keep trimmed base */
  }
  try {
    const res = await fetchImpl(`${base}/`, { method: 'GET' });
    const headers = [
      res.headers.get('server') || '',
      res.headers.get('www-authenticate') || '',
      res.headers.get('x-powered-by') || '',
    ].join(' ');
    const body = (await res.text()).slice(0, 20000);
    const title = body.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '';
    const haystack = `${headers} ${title} ${body}`;
    for (const { kind, pattern } of FINGERPRINT_PATTERNS) {
      if (pattern.test(haystack)) {
        return {
          kind,
          reachable: true,
          evidence: `Felismerve: ${kind}${title ? ` (oldalcím: ${title.trim().slice(0, 80)})` : ''}.`,
        };
      }
    }
    return {
      kind: 'unknown',
      reachable: true,
      evidence: `Az eszköz válaszol LAN-on, de a gyártó nem ismerhető fel${title ? ` (oldalcím: ${title.trim().slice(0, 80)})` : ''}; nem támogatott modell lehet.`,
    };
  } catch (err) {
    return {
      kind: 'unknown',
      reachable: false,
      evidence: `Nem elérhető: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Telekom Sagemcom F@st (pl. F@st 5670) csak olvasó adapter az XMO JSON API-n
 * (`POST /cgi/json-req`, form mező `req=<json>`).
 *
 * Hitelesítés: SHA512 (a Magyar Telekom F@st 5670 módszere; felhasználó
 * jellemzően `admin`). Egyetlen bejelentkezési kísérlet történik: a firmware
 * két sikertelen próbálkozás után kb. egy percre zárol, ezért nincs
 * módszer-próbálgatás. A jelszó maga nem utazik: csak hash-alapú auth-key.
 * Olvasott xpath-ok: Device/DeviceInfo, Device/Hosts/Hosts,
 * Device/WiFi/Radios, Device/DHCPv4/Server/Pools, Device/NAT/PortMappings.
 * Írás (setValue/reboot) szándékosan nincs. A munkamenetet a végén
 * kijelentkeztetjük (az F@st 5670 egyidejűleg egy munkamenetet enged).
 */
const SAGEMCOM_ENDPOINT = '/cgi/json-req';

function sha512Hex(value: string): string {
  return createHash('sha512').update(value, 'utf8').digest('hex');
}

interface SagemcomReply {
  reply?: {
    error?: { code?: number; description?: string };
    auth?: { token?: string };
    actions?: Array<{ callbacks?: Array<{ parameters?: Record<string, unknown> }> }>;
  };
}

/**
 * A valós F@st 5670 (GUI 2.1, magyar_f5670 profil, gui-api.js) válasza
 * néha HTML/XML `<body>`-ba csomagolt JSON; a GUI maga is így bontja ki
 * (`$(y).find("body").text()` → JSON.parse). Ugyanezt tesszük, entitás-
 * feloldással, különben a helyes válasz is „nem JSON" hibának látszik.
 */
export function parseSagemcomReplyText(text: string): SagemcomReply {
  const raw = String(text ?? '');
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('üres válasz (0 bájt)');
  const decodeEntities = (value: string): string =>
    value
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  const candidates: string[] = [trimmed];
  // Real F@st replies can append trailing data after a complete JSON
  // object (62 KB body observed 2026-12-19); extract the first balanced
  // object, respecting strings/escapes, as an extra candidate.
  const firstBrace = trimmed.indexOf('{');
  if (firstBrace >= 0) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = firstBrace; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          candidates.push(trimmed.slice(firstBrace, i + 1));
          break;
        }
      }
    }
  }
  const cdata = trimmed.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)?.[1];
  if (cdata) candidates.push(cdata.trim());
  const body = trimmed.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  if (body) candidates.push(body.trim());
  // JSONP wrapper: callback({...}); / callback({...})
  const jsonp = trimmed.match(/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\s*\(([\s\S]*)\)\s*;?$/);
  if (jsonp) candidates.push(jsonp[1].trim());
  let lastError: unknown = null;
  for (const candidate of candidates) {
    for (const variant of [candidate, decodeEntities(candidate)]) {
      try {
        return JSON.parse(variant) as SagemcomReply;
      } catch (err) {
        lastError = err;
      }
      // CDATA/body may themselves wrap a JSONP payload.
      const inner = variant.match(/^[A-Za-z_$][\w$]*\s*\(([\s\S]*)\)\s*;?$/);
      if (inner) {
        try {
          return JSON.parse(inner[1].trim()) as SagemcomReply;
        } catch (err) {
          lastError = err;
        }
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('nem JSON válasz');
}

/**
 * Short, secret-masked diagnostic prefix of a non-JSON router reply:
 * body length + first bytes with token/password/auth-key values and
 * long hex strings masked, so a login page is distinguishable from an
 * empty/JSONP reply without leaking credentials into logs (P7).
 */
export function sagemcomReplyDiagnostic(text: string): string {
  const raw = String(text ?? '');
  const masked = raw
    .replace(
      /((?:token|password|passwd|auth-key|authKey|nonce|session-id)["'\s:=]+)["'][^"']*["']/gi,
      '$1"[maszkolva]"'
    )
    .replace(/\b[0-9a-fA-F]{32,}\b/g, '[hex maszkolva]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  return `törzshossz ${raw.length} bájt, eleje: ${masked || '(üres)'}`;
}

export function sagemcomActionValue(reply: SagemcomReply, index: number): unknown {
  return reply.reply?.actions?.[index]?.callbacks?.[0]?.parameters?.value;
}

/**
 * XMO error classification from the real F@st 5670 (verified 2026-12-21):
 * success is code 16777239 / description XMO_NO_ERR (some replies use
 * XMO_REQUEST_NO_ERR); a leftover GUI session answers logIn with code
 * 16777226 / XMO_MAX_SESSION_COUNT_ERR plus a JWT token but no session.
 * Treating either as a generic failure misblames the password and can
 * trigger lockout-causing retries.
 */
export const SAGEMCOM_XMO_NO_ERR = 16777239;
export const SAGEMCOM_XMO_MAX_SESSION = 16777226;

export function isSagemcomSuccess(reply: SagemcomReply): boolean {
  const err = reply.reply?.error;
  if (!err) return true;
  if (err.code === SAGEMCOM_XMO_NO_ERR) return true;
  const desc = String(err.description || '');
  return desc === 'XMO_NO_ERR' || desc === 'XMO_REQUEST_NO_ERR' || desc === 'Ok';
}

export function isSagemcomMaxSession(reply: SagemcomReply): boolean {
  const err = reply.reply?.error;
  return err?.code === SAGEMCOM_XMO_MAX_SESSION || err?.description === 'XMO_MAX_SESSION_COUNT_ERR';
}

export interface SagemcomSessionOptions {
  /** Wait before the single max-session login retry (default: session timeout). */
  maxSessionWaitMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** XMO lista lehet tömb vagy {Radio: [...]} / {Hosts: [...]} alakú. */
function asList(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) return value.map(asRecord);
  const rec = asRecord(value);
  for (const v of Object.values(rec)) {
    if (Array.isArray(v)) return v.map(asRecord);
  }
  return Object.keys(rec).length ? [rec] : [];
}

function pickString(rec: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return undefined;
}

function pickNumber(rec: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  }
  return undefined;
}

function pickBool(rec: Record<string, unknown>, keys: string[]): boolean | undefined {
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') {
      if (/^(true|1|yes|on|up)$/i.test(v.trim())) return true;
      if (/^(false|0|no|off|down)$/i.test(v.trim())) return false;
    }
  }
  return undefined;
}

export interface SagemcomSession {
  send: (actions: unknown[], priority: boolean) => Promise<SagemcomReply>;
  logout: () => Promise<void>;
}

/**
 * Bejelentkezett Sagemcom XMO munkamenet (olvasáshoz és jóváhagyott íráshoz).
 * A hívó felel a logoutért. Jelszó csak hash formában utazik.
 */
export async function openSagemcomSession(
  cfg: RouterAdapterConfig,
  fetchImpl: FetchImpl = defaultFetch,
  options: SagemcomSessionOptions = {}
): Promise<SagemcomSession> {
  const v = validateBase(cfg);
  if ('error' in v) throw new Error(v.error.message);
  if (!cfg.username || !cfg.password)
    throw new Error(notConfigured(cfg.kind, 'a felhasználónév/jelszó').message);
  const username = cfg.username;
  const passwordHash = sha512Hex(cfg.password);
  // A valós GUI 2.1 (F@st 5670, gui-api.js) pontos folyamata: session-id
  // kezdetben "0" szöveg, a logIn session-options "jwt-auth":"true"-t kér,
  // a válasz reply.auth.token értékét pedig a következő kéréseknél
  // auth-key-ként küldi vissza (nem a hash-alapú kulcsot).
  let sessionId: string | number = '0';
  let serverNonce = '';
  let authToken = '';
  let requestId = -1;

  const send = async (
    actions: unknown[],
    priority: boolean,
    adoptAuthToken = true
  ): Promise<SagemcomReply> => {
    requestId += 1;
    const cnonce = randomInt(0, 4294967295);
    const credentialHash = sha512Hex(`${username}:${serverNonce}:${passwordHash}`);
    const authKey =
      authToken || sha512Hex(`${credentialHash}:${requestId}:${cnonce}:JSON:${SAGEMCOM_ENDPOINT}`);
    const payload = {
      request: {
        id: requestId,
        'session-id': sessionId,
        priority,
        actions,
        cnonce,
        'auth-key': authKey,
      },
    };
    const res = await fetchImpl(`${v.base}${SAGEMCOM_ENDPOINT}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: `${v.base}/2.1/gui/login/`,
      },
      body: `req=${encodeURIComponent(JSON.stringify(payload))}`,
    });
    if (res.status === 404) {
      throw new Error(
        'A /cgi/json-req végpont nem található: nem támogatott modell/firmware lehet (újabb Sagemcom firmware csak REST API-t ad).'
      );
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    let reply: SagemcomReply;
    try {
      reply = parseSagemcomReplyText(text);
    } catch {
      const contentType = res.headers.get('content-type') || 'ismeretlen';
      throw new Error(
        `A router válasza nem JSON (HTTP ${res.status}, ${contentType}; ${sagemcomReplyDiagnostic(text)}; bejelentkező oldal lehet): nem támogatott modell/firmware vagy rossz LAN-cím.`
      );
    }
    const token = reply.reply?.auth?.token;
    // A failed/max-session logIn also carries a JWT; adopting it would
    // poison the retry's auth-key, so logIn adopts only after success.
    if (adoptAuthToken && typeof token === 'string' && token) authToken = token;
    return reply;
  };

  const attemptLogin = async () => {
    const login = await send(
      [
        {
          id: 0,
          method: 'logIn',
          parameters: {
            user: username,
            // A GUI 2.1 szövegként küldi ("true"), nem boolean-ként.
            persistent: 'true',
            'session-options': {
              nss: [{ name: 'gtw', uri: 'http://sagemcom.com/gateway-data' }],
              'context-flags': { 'get-content-name': true, 'local-time': true },
              'capability-depth': 2,
              'capability-flags': {
                name: true,
                'default-value': false,
                restriction: true,
                description: false,
              },
              'time-format': 'ISO_8601',
              'jwt-auth': 'true',
            },
          },
        },
      ],
      true,
      false
    );
    if (isSagemcomMaxSession(login)) return { maxSession: true as const };
    const loginParams = login.reply?.actions?.[0]?.callbacks?.[0]?.parameters;
    const newSessionId = loginParams?.id;
    const newNonce = loginParams?.nonce;
    if (
      !isSagemcomSuccess(login) ||
      (typeof newSessionId !== 'number' && typeof newSessionId !== 'string') ||
      !newSessionId ||
      newSessionId === '0' ||
      typeof newNonce !== 'string' ||
      !newNonce
    ) {
      const desc = login.reply?.error?.description;
      throw new Error(
        `Sagemcom bejelentkezés sikertelen${desc ? ` (${desc})` : ''}: ellenőrizd a felhasználónevet/jelszót a vaultban (Telekomnál jellemzően admin). Ismételt sikertelen próbálkozás zárolhat, ezért nem próbálkozom újra automatikusan.`
      );
    }
    const token = login.reply?.auth?.token;
    if (typeof token === 'string' && token) authToken = token;
    return { maxSession: false as const, sessionId: newSessionId, nonce: newNonce };
  };
  let attempt = await attemptLogin();
  if (attempt.maxSession) {
    // One leftover session blocks logIn for the ~5 minute session
    // timeout. Wait it out once and retry exactly once; never hammer.
    const waitMs = options.maxSessionWaitMs ?? 300_000;
    const sleep =
      options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    if (waitMs > 0) await sleep(waitMs);
    sessionId = '0';
    serverNonce = '';
    authToken = '';
    attempt = await attemptLogin();
    if (attempt.maxSession) {
      throw new Error(
        'Sagemcom bejelentkezés sikertelen (XMO_MAX_SESSION_COUNT_ERR): egy másik munkamenet még aktív a routeren. Jelentkezz ki a router felületéről mindenhol, várj kb. 5 percet, és próbáld újra. A jelszót nem próbálgatom tovább, hogy ne zároljon.'
      );
    }
  }
  const newSessionId = attempt.sessionId;
  const newNonce = attempt.nonce;
  sessionId = newSessionId;
  serverNonce = newNonce;
  return {
    send,
    logout: async () => {
      try {
        await send([{ id: 0, method: 'logOut' }], false);
      } catch {
        // Kijelentkezési hiba nem írja felül az eredményt.
      }
    },
  };
}

async function sagemcomStatus(
  cfg: RouterAdapterConfig,
  fetchImpl: FetchImpl,
  options: SagemcomSessionOptions = {}
): Promise<RouterStatus> {
  const v = validateBase(cfg);
  if ('error' in v) return v.error;
  if (!cfg.username || !cfg.password) return notConfigured(cfg.kind, 'a felhasználónév/jelszó');
  const session = await openSagemcomSession(cfg, fetchImpl, options);
  const send = session.send;
  try {
    const xpaths = [
      'Device/DeviceInfo',
      'Device/Hosts/Hosts',
      'Device/WiFi/Radios',
      'Device/DHCPv4/Server/Pools',
      'Device/NAT/PortMappings',
    ];
    const reply = await send(
      xpaths.map((xpath, id) => ({ id, method: 'getValue', xpath, options: {} })),
      false
    );
    if (!isSagemcomSuccess(reply)) {
      const errorDesc = reply.reply?.error?.description || String(reply.reply?.error?.code ?? '');
      throw new Error(`Sagemcom XMO hiba: ${errorDesc}`);
    }
    const infoRaw = asRecord(sagemcomActionValue(reply, 0));
    const info = asRecord(infoRaw.DeviceInfo ?? infoRaw.device_info ?? infoRaw);
    const hosts = asList(sagemcomActionValue(reply, 1));
    const radios = asList(sagemcomActionValue(reply, 2)).map((r): RouterWifiRadio => {
      const bandwidth = pickString(r, ['OperatingChannelBandwidth', 'ChannelBandwidth']);
      return {
        band: pickString(r, ['OperatingFrequencyBand', 'FrequencyBand', 'Name']),
        channel: pickNumber(r, ['Channel', 'CurrentChannel']),
        bandwidthMhz: bandwidth ? Number(bandwidth.replace(/[^0-9]/g, '')) || undefined : undefined,
        autoChannel: pickBool(r, ['AutoChannelEnable', 'AutoChannel']),
        enabled:
          pickBool(r, ['Enable', 'Enabled']) ??
          (pickString(r, ['Status']) ? /up/i.test(String(r.Status)) : undefined),
      };
    });
    const pools = asList(sagemcomActionValue(reply, 3));
    const pool = pools[0] ?? {};
    const minAddr = pickString(pool, ['MinAddress']);
    const maxAddr = pickString(pool, ['MaxAddress']);
    const lastOctet = (ip?: string) => {
      const n = Number(
        String(ip || '')
          .split('.')
          .pop()
      );
      return Number.isFinite(n) ? n : undefined;
    };
    const minLast = lastOctet(minAddr);
    const maxLast = lastOctet(maxAddr);
    const dhcpPoolSize =
      minLast !== undefined && maxLast !== undefined && maxLast >= minLast
        ? maxLast - minLast + 1
        : undefined;
    const portMappings = asList(sagemcomActionValue(reply, 4)).filter(
      (p) => pickBool(p, ['Enable', 'Enabled']) !== false
    );
    const model = pickString(info, ['ModelName', 'ModelNumber', 'ProductClass', 'model_name']);
    const firmware = pickString(info, ['SoftwareVersion', 'software_version']);
    const uptimeSeconds = pickNumber(info, ['UpTime', 'Uptime', 'up_time']);
    const deviceCount = hosts.length || undefined;
    return {
      kind: cfg.kind,
      configured: true,
      reachable: true,
      model: model ? `Sagemcom ${model}` : 'Sagemcom F@st',
      firmware,
      uptimeSeconds,
      deviceCount,
      wifiRadios: radios.length ? radios : undefined,
      dhcpPoolSize,
      portMappingCount: portMappings.length,
      optimizationSuggestions: buildRouterOptimizationSuggestions({
        model,
        firmware,
        deviceCount,
        wifiRadios: radios,
        dhcpPoolSize,
        portMappingCount: portMappings.length,
      }),
      message: 'Telekom Sagemcom elérhető (XMO JSON API, csak olvasás).',
    };
  } finally {
    // Egy munkamenetes firmware (F@st 5670): mindig kijelentkezünk.
    await session.logout();
  }
}

async function autoStatus(cfg: RouterAdapterConfig, fetchImpl: FetchImpl): Promise<RouterStatus> {
  const v = validateBase(cfg);
  if ('error' in v) return v.error;
  const detected = await detectRouterKind(v.base, fetchImpl);
  if (!detected.reachable || detected.kind === 'unknown') {
    return {
      kind: 'auto',
      configured: true,
      reachable: detected.reachable,
      detectedKind: detected.kind,
      message: `Általános router-felismerés: ${detected.evidence} Routerállapotot nem találok ki.`,
    };
  }
  if (!cfg.username || !cfg.password) {
    return {
      ...notConfigured('auto', 'a felhasználónév/jelszó'),
      detectedKind: detected.kind,
      reachable: true,
      message: `${detected.evidence} A beolvasáshoz add meg a felhasználónevet és a jelszót a WebUI-ban (jelszó csak a vaultba kerül).`,
    };
  }
  const inner = await getRouterStatus({ ...cfg, kind: detected.kind }, fetchImpl);
  return { ...inner, kind: 'auto', detectedKind: detected.kind };
}

function sanitizeMessage(message: string, password?: string): string {
  if (!password) return message;
  return message.split(password).join('[jelszó elrejtve]');
}

export async function getRouterStatus(
  cfg: RouterAdapterConfig,
  fetchImpl: FetchImpl = defaultFetch,
  sagemcomOptions: SagemcomSessionOptions = {}
): Promise<RouterStatus> {
  try {
    if (cfg.kind === 'openwrt') return await openWrtStatus(cfg, fetchImpl);
    if (cfg.kind === 'unifi') return await unifiStatus(cfg, fetchImpl);
    if (cfg.kind === 'mikrotik') return await mikrotikStatus(cfg, fetchImpl);
    if (cfg.kind === 'sagemcom') return await sagemcomStatus(cfg, fetchImpl, sagemcomOptions);
    return await autoStatus(cfg, fetchImpl);
  } catch (err) {
    return {
      kind: cfg.kind,
      configured: true,
      reachable: false,
      message: sanitizeMessage(
        `Router nem elérhető: ${err instanceof Error ? err.message : String(err)}`,
        cfg.password
      ),
    };
  }
}
