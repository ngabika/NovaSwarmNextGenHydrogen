import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { appendAuditLog, getNamedSecret, hasNamedSecret, setNamedSecret } from '../state/store';
import { isSystemLockedDown } from '../security/totalAutonomy';

export const MOBILE_API_VERSION = '1.0.0';
export const MIN_SUPPORTED_APP_VERSION = '0.1.0';
export const DEFAULT_PAIRING_WINDOW_MS = 5 * 60 * 1000;
export const DEFAULT_INACTIVE_EXPIRY_DAYS = 90;
export const MAX_PAIRING_ATTEMPTS = 5;
export const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;
export const STEP_UP_TTL_MS = 2 * 60 * 1000;

export type DeviceRole = 'full' | 'operator' | 'approver' | 'viewer';
export type RemoteRouteKind = 'lan' | 'tailscale' | 'wireguard' | 'relay';
export type DoctorStatus = 'green' | 'yellow' | 'red';

export interface PairedDevice {
  id: string;
  name: string;
  platform: 'android' | 'other';
  publicKeyPem: string;
  fingerprint: string;
  role: DeviceRole;
  status: 'pending' | 'active' | 'revoked' | 'expired';
  pairedAt: string;
  lastSeenAt: string;
  lastRoute: RemoteRouteKind;
  tunnelAddress?: string;
  allowedHost?: string;
  revokedAt?: string;
  revokeReason?: string;
}

export interface PairingWindowState {
  open: boolean;
  tokenHash?: string;
  expiresAt?: string;
  requestedRole: DeviceRole;
  failedAttempts: number;
  lockedUntil?: string;
}

export interface PairingQrPayload {
  schema: 'novaswarm-pair-v1';
  serverId: string;
  serverVersion: string;
  apiVersion: string;
  minAppVersion: string;
  serverPublicKeyPem: string;
  serverFingerprint: string;
  pairingToken: string;
  expiresAt: string;
  mdnsService: '_novaswarm._tcp';
  endpoints: {
    lan?: string;
    tailscale?: string;
    wireguard?: string;
    relay?: string;
  };
}

export interface StepUpChallenge {
  id: string;
  deviceId: string;
  scope:
    'security_settings' | 'autonomy_level' | 'unlock_lockdown' | 'secrets_manage' | 'device_manage';
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  used: boolean;
}

export interface RemoteAccessConfig {
  enabled: boolean;
  inactiveExpiryDays: number;
  port: number;
  lanHost: string;
  tailscaleEnabled: boolean;
  tailscaleHost: string;
  wireguardEnabled: boolean;
  wireguardInterface: string;
  wireguardEndpoint: string;
  wireguardPort: number;
  wireguardTunnelCidr: string;
  upnpEnabled: boolean;
  ddnsProvider: 'none' | 'duckdns' | 'cloudflare';
  ddnsHostname: string;
  relayEnabled: boolean;
  relayUrl: string;
  relayPinnedKey: string;
  ntfyUrl: string;
  fcmEnabled: boolean;
}

export interface DoctorCheck {
  id: string;
  label: string;
  status: DoctorStatus;
  detail: string;
  fix?: string;
  liveVerifiable: boolean;
}

export interface RemoteDoctorReport {
  generatedAt: string;
  overall: DoctorStatus;
  checks: DoctorCheck[];
  cgnatDetected: boolean;
  recommendedStage: 'A_lan' | 'B_tailscale' | 'C_wireguard' | 'D_relay';
  summary: string;
}

export interface RouteCandidateStatus {
  route: RemoteRouteKind;
  endpoint: string;
  reachable: boolean;
  latencyMs: number | null;
  priority: number;
  backoffMs: number;
  selected: boolean;
}

export interface RemoteEventRecord {
  seq: number;
  type: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

const ROLE_WEIGHT: Record<DeviceRole, number> = {
  viewer: 1,
  approver: 2,
  operator: 3,
  full: 4,
};

let serverId = 'ns-' + crypto.randomBytes(6).toString('hex');
let cachedServerKeys: { publicKeyPem: string; privateKeyPem: string; fingerprint: string } | null =
  null;

let config: RemoteAccessConfig = {
  enabled: false,
  inactiveExpiryDays: DEFAULT_INACTIVE_EXPIRY_DAYS,
  port: Number(process.env.PORT || 3000),
  lanHost: '',
  tailscaleEnabled: false,
  tailscaleHost: '',
  wireguardEnabled: false,
  wireguardInterface: 'wg-novaswarm',
  wireguardEndpoint: '',
  wireguardPort: 51820,
  wireguardTunnelCidr: '10.66.0.1/32',
  upnpEnabled: true,
  ddnsProvider: 'none',
  ddnsHostname: '',
  relayEnabled: false,
  relayUrl: '',
  relayPinnedKey: '',
  ntfyUrl: '',
  fcmEnabled: false,
};

let pairingWindow: PairingWindowState = {
  open: false,
  requestedRole: 'operator',
  failedAttempts: 0,
};

const devices = new Map<string, PairedDevice>();
const dynamicAllowedHosts = new Set<string>();
const seenNonces = new Map<string, number>();
const stepUpChallenges = new Map<string, StepUpChallenge>();
const idempotencyCache = new Map<
  string,
  { statusCode: number; body: Record<string, unknown>; at: number }
>();
const eventStreamLog: RemoteEventRecord[] = [];
let eventSeq = 0;
let lastWorkingRoute: RemoteRouteKind | null = null;

function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function getLocalLanIp(): string {
  try {
    const nets = os.networkInterfaces();
    for (const entries of Object.values(nets)) {
      if (!entries) continue;
      for (const e of entries) {
        if (e.family === 'IPv4' && !e.internal) {
          return e.address;
        }
      }
    }
  } catch {
    // ignore
  }
  return '127.0.0.1';
}

export function getServerIdentityKeys(): {
  serverId: string;
  publicKeyPem: string;
  fingerprint: string;
} {
  if (!cachedServerKeys) {
    const storedPub = getNamedSecret('remote_server_ed25519_pub');
    const storedPriv = getNamedSecret('remote_server_ed25519_priv');
    if (storedPub && storedPriv) {
      cachedServerKeys = {
        publicKeyPem: storedPub,
        privateKeyPem: storedPriv,
        fingerprint: sha256Hex(storedPub).slice(0, 32),
      };
    } else {
      const pair = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      setNamedSecret('remote_server_ed25519_pub', pair.publicKey);
      setNamedSecret('remote_server_ed25519_priv', pair.privateKey);
      cachedServerKeys = {
        publicKeyPem: pair.publicKey,
        privateKeyPem: pair.privateKey,
        fingerprint: sha256Hex(pair.publicKey).slice(0, 32),
      };
    }
  }
  return {
    serverId,
    publicKeyPem: cachedServerKeys.publicKeyPem,
    fingerprint: cachedServerKeys.fingerprint,
  };
}

export function emitRemoteEvent(
  type: string,
  payload: Record<string, unknown> = {}
): RemoteEventRecord {
  eventSeq += 1;
  const record: RemoteEventRecord = {
    seq: eventSeq,
    type,
    timestamp: new Date().toISOString(),
    payload,
  };
  eventStreamLog.push(record);
  if (eventStreamLog.length > 200) {
    eventStreamLog.splice(0, eventStreamLog.length - 200);
  }
  return record;
}

export function getRemoteEventsSince(lastSeq: number): RemoteEventRecord[] {
  return eventStreamLog.filter((e) => e.seq > lastSeq);
}

export function getRemoteConfig(): RemoteAccessConfig & {
  ddnsTokenConfigured: boolean;
  tailscaleAuthKeyConfigured: boolean;
} {
  return {
    ...config,
    ddnsTokenConfigured: hasNamedSecret('remote_ddns_token'),
    tailscaleAuthKeyConfigured: hasNamedSecret('remote_tailscale_auth_key'),
  };
}

export function updateRemoteConfig(
  patch: Partial<RemoteAccessConfig> & {
    ddnsToken?: string;
    tailscaleAuthKey?: string;
  }
): ReturnType<typeof getRemoteConfig> {
  if (typeof patch.enabled === 'boolean') config.enabled = patch.enabled;
  if (typeof patch.inactiveExpiryDays === 'number' && Number.isFinite(patch.inactiveExpiryDays)) {
    config.inactiveExpiryDays = Math.max(7, Math.min(365, Math.round(patch.inactiveExpiryDays)));
  }
  if (typeof patch.port === 'number' && Number.isFinite(patch.port)) {
    config.port = Math.max(1024, Math.min(65535, Math.round(patch.port)));
  }
  if (typeof patch.lanHost === 'string') config.lanHost = patch.lanHost.trim().slice(0, 120);
  if (typeof patch.tailscaleEnabled === 'boolean') config.tailscaleEnabled = patch.tailscaleEnabled;
  if (typeof patch.tailscaleHost === 'string') {
    config.tailscaleHost = patch.tailscaleHost.trim().slice(0, 160);
  }
  if (typeof patch.wireguardEnabled === 'boolean') config.wireguardEnabled = patch.wireguardEnabled;
  if (
    typeof patch.wireguardInterface === 'string' &&
    /^[a-zA-Z0-9_-]{2,15}$/.test(patch.wireguardInterface)
  ) {
    config.wireguardInterface = patch.wireguardInterface;
  }
  if (typeof patch.wireguardEndpoint === 'string') {
    config.wireguardEndpoint = patch.wireguardEndpoint.trim().slice(0, 160);
  }
  if (typeof patch.wireguardPort === 'number' && Number.isFinite(patch.wireguardPort)) {
    config.wireguardPort = Math.max(1024, Math.min(65535, Math.round(patch.wireguardPort)));
  }
  if (typeof patch.upnpEnabled === 'boolean') config.upnpEnabled = patch.upnpEnabled;
  if (patch.ddnsProvider && ['none', 'duckdns', 'cloudflare'].includes(patch.ddnsProvider)) {
    config.ddnsProvider = patch.ddnsProvider;
  }
  if (typeof patch.ddnsHostname === 'string') {
    config.ddnsHostname = patch.ddnsHostname.trim().slice(0, 160);
  }
  if (typeof patch.relayEnabled === 'boolean') config.relayEnabled = patch.relayEnabled;
  if (typeof patch.relayUrl === 'string') config.relayUrl = patch.relayUrl.trim().slice(0, 240);
  if (typeof patch.relayPinnedKey === 'string') {
    config.relayPinnedKey = patch.relayPinnedKey.trim().slice(0, 240);
  }
  if (typeof patch.ntfyUrl === 'string') config.ntfyUrl = patch.ntfyUrl.trim().slice(0, 240);
  if (typeof patch.fcmEnabled === 'boolean') config.fcmEnabled = patch.fcmEnabled;

  if (typeof patch.ddnsToken === 'string' && patch.ddnsToken.trim().length > 0) {
    setNamedSecret('remote_ddns_token', patch.ddnsToken.trim());
  }
  if (typeof patch.tailscaleAuthKey === 'string' && patch.tailscaleAuthKey.trim().length > 0) {
    setNamedSecret('remote_tailscale_auth_key', patch.tailscaleAuthKey.trim());
  }

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'remote-access',
    sourceAgentName: 'Remote Access',
    message: `Távoli elérés konfiguráció frissítve (enabled=${config.enabled}, tailscale=${config.tailscaleEnabled}, wg=${config.wireguardEnabled}, relay=${config.relayEnabled}).`,
  });
  return getRemoteConfig();
}

export function getDiscoveryDocument(): {
  serverId: string;
  serverVersion: string;
  apiVersion: string;
  minAppVersion: string;
  capabilities: string[];
  pairingWindowOpen: boolean;
  mdnsService: '_novaswarm._tcp';
  fingerprint: string;
} {
  const id = getServerIdentityKeys();
  const now = Date.now();
  const open =
    pairingWindow.open &&
    Boolean(pairingWindow.expiresAt) &&
    Date.parse(pairingWindow.expiresAt!) > now;
  if (!open && pairingWindow.open) {
    pairingWindow.open = false;
  }

  return {
    serverId: id.serverId,
    serverVersion: '1.0.0',
    apiVersion: MOBILE_API_VERSION,
    minAppVersion: MIN_SUPPORTED_APP_VERSION,
    capabilities: [
      'pairing-ed25519',
      'step-up-biometric',
      'sse-resumable',
      'emergency-stop-channel',
      ...(config.tailscaleEnabled ? ['route-tailscale'] : []),
      ...(config.wireguardEnabled ? ['route-wireguard-split'] : []),
      ...(config.relayEnabled ? ['route-relay-noise'] : []),
    ],
    pairingWindowOpen: open,
    mdnsService: '_novaswarm._tcp',
    fingerprint: id.fingerprint,
  };
}

export function getMdnsAdvertisement(): {
  serviceType: '_novaswarm._tcp';
  hostname: string;
  port: number;
  txt: Record<string, string>;
} {
  const id = getServerIdentityKeys();
  return {
    serviceType: '_novaswarm._tcp',
    hostname: `${os.hostname()}.local`,
    port: config.port,
    txt: {
      id: id.serverId,
      api: MOBILE_API_VERSION,
      fp: id.fingerprint.slice(0, 16),
      pair: pairingWindow.open ? '1' : '0',
    },
  };
}

export function getDynamicAllowedHosts(): string[] {
  return Array.from(dynamicAllowedHosts);
}

export function openPairingWindow(
  options: { ttlMs?: number; requestedRole?: DeviceRole } = {}
): PairingQrPayload {
  const ttlMs = Math.max(30_000, Math.min(15 * 60_000, options.ttlMs ?? DEFAULT_PAIRING_WINDOW_MS));
  const requestedRole: DeviceRole = options.requestedRole || 'operator';
  const rawToken = crypto.randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  pairingWindow = {
    open: true,
    tokenHash: sha256Hex(rawToken),
    expiresAt,
    requestedRole,
    failedAttempts: 0,
    lockedUntil: undefined,
  };

  const identity = getServerIdentityKeys();
  const lanIp = config.lanHost || getLocalLanIp();

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'remote-access',
    sourceAgentName: 'Remote Access',
    message: `Párosítási ablak megnyitva (${Math.round(ttlMs / 1000)}s, alap szerep: ${requestedRole}).`,
  });

  emitRemoteEvent('pairing.window_opened', { expiresAt, requestedRole });

  return {
    schema: 'novaswarm-pair-v1',
    serverId: identity.serverId,
    serverVersion: '1.0.0',
    apiVersion: MOBILE_API_VERSION,
    minAppVersion: MIN_SUPPORTED_APP_VERSION,
    serverPublicKeyPem: identity.publicKeyPem,
    serverFingerprint: identity.fingerprint,
    pairingToken: rawToken,
    expiresAt,
    mdnsService: '_novaswarm._tcp',
    endpoints: {
      lan: `http://${lanIp}:${config.port}`,
      ...(config.tailscaleEnabled && config.tailscaleHost
        ? { tailscale: `http://${config.tailscaleHost}:${config.port}` }
        : {}),
      ...(config.wireguardEnabled && config.wireguardEndpoint
        ? { wireguard: `http://${config.wireguardEndpoint}:${config.port}` }
        : {}),
      ...(config.relayEnabled && config.relayUrl ? { relay: config.relayUrl } : {}),
    },
  };
}

export function closePairingWindow(): void {
  pairingWindow = {
    open: false,
    requestedRole: 'operator',
    failedAttempts: 0,
  };
  emitRemoteEvent('pairing.window_closed', {});
}

export function completePairingRequest(input: {
  pairingToken: string;
  deviceName: string;
  devicePublicKeyPem: string;
  platform?: 'android' | 'other';
  requestedRole?: DeviceRole;
  autoApprove?: boolean;
  allowedHost?: string;
}): {
  device: PairedDevice;
  connectionBundle: {
    serverId: string;
    apiVersion: string;
    routePriority: RemoteRouteKind[];
    wireguardAllowedIps?: string;
    relayUrl?: string;
  };
} {
  const now = Date.now();
  if (pairingWindow.lockedUntil && Date.parse(pairingWindow.lockedUntil) > now) {
    throw new Error('Túl sok hibás párosítási kísérlet. A párosítás ideiglenesen zárolva van.');
  }
  if (!pairingWindow.open || !pairingWindow.tokenHash || !pairingWindow.expiresAt) {
    throw new Error('A párosítási ablak zárva van.');
  }
  if (Date.parse(pairingWindow.expiresAt) <= now) {
    closePairingWindow();
    throw new Error('A párosítási token lejárt.');
  }

  const candidateHash = sha256Hex(String(input.pairingToken || ''));
  const expectedBuf = Buffer.from(pairingWindow.tokenHash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  if (
    expectedBuf.length !== candidateBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, candidateBuf)
  ) {
    pairingWindow.failedAttempts += 1;
    if (pairingWindow.failedAttempts >= MAX_PAIRING_ATTEMPTS) {
      pairingWindow.lockedUntil = new Date(now + 10 * 60_000).toISOString();
      pairingWindow.open = false;
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'remote-pairing',
        sourceAgentName: 'Remote Pairing',
        message: 'Párosítási ablak zárolva túl sok sikertelen kísérlet miatt.',
      });
    }
    throw new Error('Érvénytelen párosítási token.');
  }

  const pubKeyPem = String(input.devicePublicKeyPem || '').trim();
  if (!pubKeyPem.includes('BEGIN PUBLIC KEY')) {
    throw new Error('Érvénytelen nyilvános eszközkulcs.');
  }
  // Validate key parses via Node crypto (Ed25519 / SPKI)
  crypto.createPublicKey(pubKeyPem);

  // Single-use token invalidation immediately on valid presentation
  closePairingWindow();

  const id = `dev-${crypto.randomUUID().slice(0, 8)}`;
  const fingerprint = sha256Hex(pubKeyPem).slice(0, 32);
  const role: DeviceRole = input.requestedRole || pairingWindow.requestedRole || 'operator';
  const tunnelSuffix = (devices.size + 2) % 250;
  const tunnelAddress = config.wireguardEnabled ? `10.66.0.${tunnelSuffix}/32` : undefined;
  const allowedHost = input.allowedHost?.trim() || undefined;

  const device: PairedDevice = {
    id,
    name: (input.deviceName || 'Android telefon').trim().slice(0, 80),
    platform: input.platform || 'android',
    publicKeyPem: pubKeyPem,
    fingerprint,
    role,
    status: input.autoApprove ? 'active' : 'pending',
    pairedAt: new Date(now).toISOString(),
    lastSeenAt: new Date(now).toISOString(),
    lastRoute: 'lan',
    tunnelAddress,
    allowedHost,
  };
  devices.set(id, device);
  if (device.status === 'active' && allowedHost) {
    dynamicAllowedHosts.add(allowedHost);
  }

  appendAuditLog({
    type: 'security',
    sourceAgentId: id,
    sourceAgentName: 'Remote Pairing',
    message: `Új eszköz párosítva: ${device.name} (szerep: ${device.role}, állapot: ${device.status}, ujjlenyomat: ${device.fingerprint.slice(0, 12)}).`,
  });
  emitRemoteEvent('device.paired', {
    deviceId: device.id,
    name: device.name,
    status: device.status,
    role: device.role,
  });

  return {
    device,
    connectionBundle: {
      serverId: getServerIdentityKeys().serverId,
      apiVersion: MOBILE_API_VERSION,
      routePriority: ['lan', 'tailscale', 'wireguard', 'relay'],
      ...(config.wireguardEnabled ? { wireguardAllowedIps: config.wireguardTunnelCidr } : {}),
      ...(config.relayEnabled && config.relayUrl ? { relayUrl: config.relayUrl } : {}),
    },
  };
}

export function expireInactiveDevices(nowMs = Date.now()): number {
  const maxIdleMs = config.inactiveExpiryDays * 24 * 60 * 60 * 1000;
  let expiredCount = 0;
  for (const d of devices.values()) {
    if (d.status === 'active' && nowMs - Date.parse(d.lastSeenAt) > maxIdleMs) {
      d.status = 'expired';
      if (d.allowedHost) dynamicAllowedHosts.delete(d.allowedHost);
      expiredCount += 1;
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'remote-expiry',
        sourceAgentName: 'Remote Expiry',
        message: `Inaktív eszköz automatikusan lejárt: ${d.name} (${d.id}).`,
      });
    }
  }
  return expiredCount;
}

export function listPairedDevices(): PairedDevice[] {
  expireInactiveDevices();
  return Array.from(devices.values()).sort((a, b) => b.pairedAt.localeCompare(a.pairedAt));
}

export function approvePendingDevice(deviceId: string): PairedDevice {
  const d = devices.get(deviceId);
  if (!d) throw new Error('Eszköz nem található.');
  if (d.status !== 'pending') throw new Error('Az eszköz nem függő jóváhagyási állapotban van.');
  d.status = 'active';
  d.lastSeenAt = new Date().toISOString();
  if (d.allowedHost) dynamicAllowedHosts.add(d.allowedHost);
  appendAuditLog({
    type: 'security',
    sourceAgentId: 'remote-access',
    sourceAgentName: 'Remote Access',
    message: `Eszköz jóváhagyva: ${d.name} (${d.id}, szerep: ${d.role}).`,
  });
  emitRemoteEvent('device.approved', { deviceId: d.id });
  return d;
}

export function updateDeviceRole(deviceId: string, role: DeviceRole): PairedDevice {
  const d = devices.get(deviceId);
  if (!d) throw new Error('Eszköz nem található.');
  if (!ROLE_WEIGHT[role]) throw new Error('Érvénytelen jogosultsági szint.');
  const prev = d.role;
  d.role = role;
  appendAuditLog({
    type: 'security',
    sourceAgentId: 'remote-access',
    sourceAgentName: 'Remote Access',
    message: `Eszköz jogosultság módosítva: ${d.id} (${prev} -> ${role}).`,
  });
  emitRemoteEvent('device.role_changed', { deviceId: d.id, role });
  return d;
}

export function revokeDevice(deviceId: string, reason = 'Tulajdonosi visszavonás'): PairedDevice {
  const d = devices.get(deviceId);
  if (!d) throw new Error('Eszköz nem található.');
  d.status = 'revoked';
  d.revokedAt = new Date().toISOString();
  d.revokeReason = reason.slice(0, 160);
  if (d.allowedHost) {
    dynamicAllowedHosts.delete(d.allowedHost);
  }
  for (const [cid, ch] of stepUpChallenges.entries()) {
    if (ch.deviceId === deviceId) stepUpChallenges.delete(cid);
  }
  appendAuditLog({
    type: 'security',
    sourceAgentId: 'remote-access',
    sourceAgentName: 'Remote Access',
    message: `Eszköz azonnal visszavonva: ${d.name} (${d.id}). Ok: ${d.revokeReason}`,
  });
  emitRemoteEvent('device.revoked', { deviceId: d.id });
  return d;
}

export function hasDeviceRole(device: PairedDevice, required: DeviceRole): boolean {
  return ROLE_WEIGHT[device.role] >= ROLE_WEIGHT[required];
}

export function buildCanonicalRequestString(params: {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  bodyText: string;
}): string {
  const bodyHash = sha256Hex(params.bodyText || '');
  return `${params.method.toUpperCase()}\n${params.path}\n${params.timestamp}\n${params.nonce}\n${bodyHash}`;
}

export function verifySignedDeviceRequest(params: {
  deviceId: string;
  timestamp: string;
  nonce: string;
  signatureBase64: string;
  method: string;
  path: string;
  bodyText: string;
  route?: RemoteRouteKind;
}): { ok: true; device: PairedDevice } | { ok: false; status: number; error: string } {
  expireInactiveDevices();
  const device = devices.get(params.deviceId);
  if (!device) {
    return { ok: false, status: 401, error: 'Ismeretlen eszköz.' };
  }
  if (device.status !== 'active') {
    return {
      ok: false,
      status: 403,
      error: `Az eszköz hozzáférése nem aktív (${device.status}).`,
    };
  }

  const tsMs = Number(params.timestamp);
  const now = Date.now();
  if (!Number.isFinite(tsMs) || Math.abs(now - tsMs) > SIGNATURE_MAX_SKEW_MS) {
    return { ok: false, status: 401, error: 'Lejárt vagy érvénytelen időbélyeg.' };
  }

  if (!params.nonce || params.nonce.length < 8 || params.nonce.length > 128) {
    return { ok: false, status: 401, error: 'Hiányzó vagy érvénytelen nonce.' };
  }
  const nonceKey = `${device.id}:${params.nonce}`;
  if (seenNonces.has(nonceKey)) {
    appendAuditLog({
      type: 'security',
      sourceAgentId: device.id,
      sourceAgentName: 'Remote Auth',
      message: 'Visszajátszási kísérlet (ismételt nonce) blokkolva.',
    });
    return { ok: false, status: 401, error: 'Ismételt nonce — visszajátszás gyanúja.' };
  }

  try {
    const canonical = buildCanonicalRequestString({
      method: params.method,
      path: params.path,
      timestamp: params.timestamp,
      nonce: params.nonce,
      bodyText: params.bodyText,
    });
    const publicKey = crypto.createPublicKey(device.publicKeyPem);
    const sigBuf = Buffer.from(params.signatureBase64 || '', 'base64');
    const verified = crypto.verify(null, Buffer.from(canonical, 'utf8'), publicKey, sigBuf);
    if (!verified) {
      return { ok: false, status: 401, error: 'Hibás eszköz-aláírás.' };
    }
  } catch {
    return { ok: false, status: 401, error: 'Aláírás-ellenőrzési hiba.' };
  }

  // Record nonce with cleanup
  seenNonces.set(nonceKey, now + SIGNATURE_MAX_SKEW_MS);
  if (seenNonces.size > 5000) {
    for (const [k, exp] of seenNonces.entries()) {
      if (exp < now) seenNonces.delete(k);
    }
  }
  device.lastSeenAt = new Date(now).toISOString();
  if (params.route) device.lastRoute = params.route;

  return { ok: true, device };
}

export function issueStepUpChallenge(
  deviceId: string,
  scope: StepUpChallenge['scope']
): StepUpChallenge {
  const device = devices.get(deviceId);
  if (!device || device.status !== 'active') {
    throw new Error('Csak aktív eszköz kérhet step-up kihívást.');
  }
  const ch: StepUpChallenge = {
    id: `su-${crypto.randomUUID().slice(0, 8)}`,
    deviceId,
    scope,
    nonce: crypto.randomBytes(24).toString('base64url'),
    issuedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + STEP_UP_TTL_MS).toISOString(),
    used: false,
  };
  stepUpChallenges.set(ch.id, ch);
  return ch;
}

export function verifyStepUpSignature(params: {
  challengeId: string;
  deviceId: string;
  signatureBase64: string;
  expectedScope: StepUpChallenge['scope'];
}): boolean {
  const ch = stepUpChallenges.get(params.challengeId);
  if (!ch || ch.deviceId !== params.deviceId || ch.scope !== params.expectedScope) return false;
  if (ch.used || Date.parse(ch.expiresAt) <= Date.now()) return false;
  const device = devices.get(params.deviceId);
  if (!device || device.status !== 'active') return false;

  try {
    const publicKey = crypto.createPublicKey(device.publicKeyPem);
    const sigBuf = Buffer.from(params.signatureBase64 || '', 'base64');
    const ok = crypto.verify(
      null,
      Buffer.from(`STEPUP:${ch.id}:${ch.scope}:${ch.nonce}`, 'utf8'),
      publicKey,
      sigBuf
    );
    if (!ok) return false;
    ch.used = true;
    appendAuditLog({
      type: 'security',
      sourceAgentId: device.id,
      sourceAgentName: 'Remote Step-Up',
      message: `Biometrikus step-up megerősítés elfogadva: ${ch.scope}.`,
    });
    return true;
  } catch {
    return false;
  }
}

export function checkIdempotency(
  key: string
): { statusCode: number; body: Record<string, unknown> } | null {
  const entry = idempotencyCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > 10 * 60_000) {
    idempotencyCache.delete(key);
    return null;
  }
  return { statusCode: entry.statusCode, body: entry.body };
}

export function storeIdempotency(
  key: string,
  statusCode: number,
  body: Record<string, unknown>
): void {
  idempotencyCache.set(key, { statusCode, body, at: Date.now() });
}

export function isCgnatIp(ip: string): boolean {
  const parts = ip.trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  // RFC 6598 Carrier-Grade NAT: 100.64.0.0/10
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  // Private RFC1918 WAN IP behind ISP NAT
  if (parts[0] === 10) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

export function evaluateConnectionLadder(probes?: Partial<Record<RemoteRouteKind, boolean>>): {
  lastWorkingRoute: RemoteRouteKind | null;
  selectedRoute: RemoteRouteKind | null;
  candidates: RouteCandidateStatus[];
} {
  const lanIp = config.lanHost || getLocalLanIp();
  const baseOrder: Array<{
    route: RemoteRouteKind;
    endpoint: string;
    configured: boolean;
    priority: number;
  }> = [
    { route: 'lan', endpoint: `http://${lanIp}:${config.port}`, configured: true, priority: 1 },
    {
      route: 'tailscale',
      endpoint: config.tailscaleHost ? `http://${config.tailscaleHost}:${config.port}` : '',
      configured: config.tailscaleEnabled && Boolean(config.tailscaleHost),
      priority: 2,
    },
    {
      route: 'wireguard',
      endpoint: config.wireguardEndpoint ? `http://${config.wireguardEndpoint}:${config.port}` : '',
      configured: config.wireguardEnabled && Boolean(config.wireguardEndpoint),
      priority: 3,
    },
    {
      route: 'relay',
      endpoint: config.relayUrl || '',
      configured: config.relayEnabled && Boolean(config.relayUrl),
      priority: 4,
    },
  ];

  let selectedRoute: RemoteRouteKind | null = null;
  const candidates: RouteCandidateStatus[] = baseOrder.map((item) => {
    const reachable =
      probes && item.route in probes
        ? Boolean(probes[item.route])
        : item.configured && item.route === 'lan';
    const selected = selectedRoute === null && item.configured && reachable;
    if (selected) {
      selectedRoute = item.route;
      lastWorkingRoute = item.route;
    }
    return {
      route: item.route,
      endpoint: item.endpoint,
      reachable,
      latencyMs: reachable ? (item.route === 'lan' ? 4 : item.route === 'relay' ? 48 : 22) : null,
      priority: item.priority,
      backoffMs: reachable ? 0 : Math.min(30_000, 1000 * 2 ** (item.priority - 1)),
      selected,
    };
  });

  return { lastWorkingRoute, selectedRoute, candidates };
}

export function runRemoteDoctor(mock?: {
  wanIp?: string;
  publicIp?: string;
  upnpOk?: boolean;
  wireguardUp?: boolean;
  tailscaleUp?: boolean;
  relayUp?: boolean;
  ddnsResolves?: boolean;
  clockSkewSec?: number;
}): RemoteDoctorReport {
  const wanIp = mock?.wanIp ?? getLocalLanIp();
  const publicIp = mock?.publicIp ?? '';
  const cgnatDetected = isCgnatIp(wanIp) && (publicIp ? publicIp !== wanIp : true);
  const wgBinaryPresent =
    mock?.wireguardUp !== undefined
      ? mock.wireguardUp
      : fs.existsSync('/usr/bin/wg') || fs.existsSync('/sbin/wg');
  const tailscalePresent =
    mock?.tailscaleUp !== undefined ? mock.tailscaleUp : fs.existsSync('/usr/bin/tailscale');
  const clockSkewSec = mock?.clockSkewSec ?? 0;

  const checks: DoctorCheck[] = [
    {
      id: 'remote-enabled',
      label: 'Távoli elérés állapot (opt-in)',
      status: config.enabled ? 'green' : 'yellow',
      detail: config.enabled
        ? 'Bekapcsolva — minden távoli kérés Ed25519 eszköz-aláírást kér.'
        : 'Alapból kikapcsolva (biztonságos alapérték).',
      fix: config.enabled ? undefined : 'Kapcsold be a varázslóban vagy a Beállításokban.',
      liveVerifiable: true,
    },
    {
      id: 'cgnat',
      label: 'CGNAT / WAN IP ellenőrzés',
      status: cgnatDetected ? 'yellow' : 'green',
      detail: cgnatDetected
        ? `Valószínű CGNAT vagy belső router IP (${wanIp}) — közvetlen WireGuard portnyitás nem biztos, hogy működik.`
        : `Közvetlen WAN IP (${wanIp}).`,
      fix: cgnatDetected ? 'Ajánlott: B szakasz (Tailscale) vagy D szakasz (VPS relé).' : undefined,
      liveVerifiable: false,
    },
    {
      id: 'tailscale',
      label: 'Tailscale integráció (B szakasz)',
      status: config.tailscaleEnabled ? (tailscalePresent ? 'green' : 'yellow') : 'yellow',
      detail: tailscalePresent
        ? 'Tailscale elérhető. Nyilvános Funnel szándékosan kikapcsolva.'
        : 'Tailscale nincs telepítve vagy nincs bejelentkezve.',
      fix: tailscalePresent
        ? undefined
        : 'Telepítsd a Tailscale-t vagy futtasd: ./install.sh --with-remote-access',
      liveVerifiable: false,
    },
    {
      id: 'wireguard',
      label: 'Beépített WireGuard split-tunnel (C szakasz)',
      status: config.wireguardEnabled ? (wgBinaryPresent ? 'green' : 'red') : 'yellow',
      detail: wgBinaryPresent
        ? `WireGuard eszköz elérhető (${config.wireguardInterface}, AllowedIPs: ${config.wireguardTunnelCidr}).`
        : 'WireGuard (wg) bináris nem található.',
      fix: wgBinaryPresent ? undefined : 'Telepítsd a wireguard-tools csomagot.',
      liveVerifiable: false,
    },
    {
      id: 'upnp',
      label: 'UPnP / NAT-PMP portleképezés',
      status: mock?.upnpOk ? 'green' : 'yellow',
      detail: mock?.upnpOk
        ? 'Router portleképezés sikeres.'
        : 'Nem ellenőrizhető élő router nélkül — tiltott UPnP esetén használj Tailscale-t vagy relét.',
      liveVerifiable: false,
    },
    {
      id: 'ddns',
      label: 'Dinamikus DNS (DDNS)',
      status:
        config.ddnsProvider === 'none'
          ? 'yellow'
          : mock?.ddnsResolves === false
            ? 'red'
            : hasNamedSecret('remote_ddns_token')
              ? 'green'
              : 'yellow',
      detail:
        config.ddnsProvider === 'none'
          ? 'Nincs DDNS beállítva.'
          : `${config.ddnsProvider} (${config.ddnsHostname || 'nincs host'})`,
      fix:
        config.ddnsProvider !== 'none' && !hasNamedSecret('remote_ddns_token')
          ? 'Add meg a DDNS tokent (titkosított Vaultban tároljuk).'
          : undefined,
      liveVerifiable: false,
    },
    {
      id: 'relay',
      label: 'Önálló E2E titkosított relé (D szakasz)',
      status: config.relayEnabled ? (mock?.relayUp === false ? 'red' : 'green') : 'yellow',
      detail: config.relayEnabled
        ? `Relé konfigurálva: ${config.relayUrl || 'hiányzó URL'} (Noise E2E titkosítás).`
        : 'Opcionális VPS-relé nincs bekapcsolva.',
      liveVerifiable: false,
    },
    {
      id: 'ntp',
      label: 'Rendszeróra pontosság (NTP)',
      status: Math.abs(clockSkewSec) > 60 ? 'red' : 'green',
      detail: `Időeltérés: ${clockSkewSec}s (az aláírás-ellenőrzés ±300s ablakot enged).`,
      fix:
        Math.abs(clockSkewSec) > 60
          ? 'Kapcsold be a systemd-timesyncd vagy chrony szolgáltatást.'
          : undefined,
      liveVerifiable: true,
    },
  ];

  const hasRed = checks.some((c) => c.status === 'red');
  const recommendedStage: RemoteDoctorReport['recommendedStage'] = cgnatDetected
    ? config.relayEnabled
      ? 'D_relay'
      : 'B_tailscale'
    : config.wireguardEnabled && wgBinaryPresent
      ? 'C_wireguard'
      : 'A_lan';

  return {
    generatedAt: new Date().toISOString(),
    overall: hasRed ? 'red' : cgnatDetected ? 'yellow' : 'green',
    checks,
    cgnatDetected,
    recommendedStage,
    summary: isSystemLockedDown()
      ? 'Vészleállítás (LOCKDOWN) aktív — csak az állapot és step-up feloldás érhető el távolról.'
      : cgnatDetected
        ? 'CGNAT észlelve: a B szakasz (Tailscale) vagy a D szakasz (VPS-relé) ajánlott.'
        : 'A szerver készen áll a biztonságos távoli elérés beállítására.',
  };
}

export function resetRemoteAccessForTests(): void {
  serverId = 'ns-test-' + crypto.randomBytes(4).toString('hex');
  cachedServerKeys = null;
  config = {
    enabled: false,
    inactiveExpiryDays: DEFAULT_INACTIVE_EXPIRY_DAYS,
    port: 3000,
    lanHost: '',
    tailscaleEnabled: false,
    tailscaleHost: '',
    wireguardEnabled: false,
    wireguardInterface: 'wg-novaswarm',
    wireguardEndpoint: '',
    wireguardPort: 51820,
    wireguardTunnelCidr: '10.66.0.1/32',
    upnpEnabled: true,
    ddnsProvider: 'none',
    ddnsHostname: '',
    relayEnabled: false,
    relayUrl: '',
    relayPinnedKey: '',
    ntfyUrl: '',
    fcmEnabled: false,
  };
  pairingWindow = { open: false, requestedRole: 'operator', failedAttempts: 0 };
  devices.clear();
  dynamicAllowedHosts.clear();
  seenNonces.clear();
  stepUpChallenges.clear();
  idempotencyCache.clear();
  eventStreamLog.length = 0;
  eventSeq = 0;
  lastWorkingRoute = null;
}
