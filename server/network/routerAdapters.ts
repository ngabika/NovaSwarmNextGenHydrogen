import { isPrivateLanTarget } from './deviceDiscoveryAndAdapters';
import { safeFetch } from '../security/safeFetch';

/**
 * Élő, csak olvasó router-adapterek (OpenWrt / UniFi / MikroTik).
 *
 * - Csak privát LAN (RFC1918) célpont engedélyezett, safeFetch 'lan' profillal.
 * - Hitelesítő adat nélkül őszintén `not_configured` állapotot ad vissza,
 *   nem szimulál sikert.
 * - Írási műveletet nem végez; a vezérlés külön, jóváhagyásos úton megy.
 */

export type RouterAdapterKind = 'openwrt' | 'unifi' | 'mikrotik';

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
  message: string;
}

type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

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
  return { base: cfg.baseUrl.replace(/\/+$/, '') };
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

export async function getRouterStatus(
  cfg: RouterAdapterConfig,
  fetchImpl: FetchImpl = defaultFetch
): Promise<RouterStatus> {
  try {
    if (cfg.kind === 'openwrt') return await openWrtStatus(cfg, fetchImpl);
    if (cfg.kind === 'unifi') return await unifiStatus(cfg, fetchImpl);
    return await mikrotikStatus(cfg, fetchImpl);
  } catch (err) {
    return {
      kind: cfg.kind,
      configured: true,
      reachable: false,
      message: `Router nem elérhető: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
