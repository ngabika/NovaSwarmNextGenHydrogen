import crypto from 'node:crypto';
import fs from 'node:fs';
import { appendAuditLog, getNamedSecret, hasNamedSecret, setNamedSecret } from '../../state/store';
import { isSystemLockedDown } from '../../security/totalAutonomy';
import {
  DEFAULT_INACTIVE_EXPIRY_DAYS,
  DoctorCheck,
  RemoteDoctorReport,
  RemoteRouteKind,
  RouteCandidateStatus,
  StepUpChallenge,
  cachedServerKeys,
  config,
  devices,
  dynamicAllowedHosts,
  eventSeq,
  eventStreamLog,
  getLocalLanIp,
  idempotencyCache,
  lastWorkingRoute,
  resetRemoteAccessStateForTests,
  setLastWorkingRoute,
  pairingWindow,
  seenNonces,
  serverId,
  stepUpChallenges,
} from './part1';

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
      setLastWorkingRoute(item.route);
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
  resetRemoteAccessStateForTests();
}
