import { safeFetch } from '../../security/safeFetch';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import net from 'node:net';
import os from 'node:os';
import type {
  AutonomyRule,
  DeviceAdapterActionRecord,
  DeviceAdapterType,
  DeviceHabitEvent,
  LanDeviceInventoryItem,
  PendingDeviceCredentialPrompt,
  SmartHomeHabitProposal,
} from '../../../shared/types';
import { scanLanArpTable, sendWakeOnLanPacket } from '../../infra/networkAndCluster';
import { redactLeakedSecrets } from '../../security/egressAndCrypto';
import { KillSwitchActiveError } from '../../security/permissionGate';
import {
  evaluateUntrustedActionGuard,
  isSystemLockedDown,
  notifyExceptionToTelegram,
  recordAutonomyDecision,
  tagUntrustedContent,
} from '../../security/totalAutonomy';
import {
  appendAuditLog,
  getDeviceCredentialSecret,
  getState,
  setDeviceCredentialSecret,
  updateState,
} from '../../state/store';

const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'lan', caller: 'deviceDiscoveryAndAdapters' });

/** Strict RFC1918 + local LAN only enforcement (no public IPs/domains, no cloud metadata). */

function parseIpv4Octets(host: string): number[] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  const parts = host.split('.').map((p) => Number(p));
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return parts;
}

export function extractTargetHost(rawTarget: string): string {
  const trimmed = String(rawTarget || '').trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://')) {
      return new URL(trimmed).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    }
  } catch {
    // fall through to manual cleanup
  }
  const noPath = trimmed.split('/')[0];
  if (noPath.startsWith('[')) {
    const endIdx = noPath.indexOf(']');
    if (endIdx > 0) return noPath.slice(1, endIdx).toLowerCase();
  }
  return noPath.split(':')[0].toLowerCase();
}

export function isPrivateLanTarget(rawTarget: string): {
  allowed: boolean;
  host: string;
  reason?: string;
} {
  const host = extractTargetHost(rawTarget);
  if (!host) {
    return { allowed: false, host: '', reason: 'Üres hálózati célpont.' };
  }

  // Block cloud metadata hostnames and IPs explicitly
  if (
    host === 'metadata.google.internal' ||
    host === 'metadata.goog' ||
    host === 'metadata.azure.internal' ||
    host === '169.254.169.254' ||
    host === '100.100.100.200'
  ) {
    return { allowed: false, host, reason: `Tiltott felhő metadata célpont: ${host}` };
  }

  const octets = parseIpv4Octets(host);
  if (octets) {
    const [a, b] = octets;
    // Block link-local 169.254.0.0/16 & CGNAT 100.64.0.0/10 & unspecified 0.0.0.0
    if (a === 169 && b === 254) {
      return { allowed: false, host, reason: `Tiltott link-local/metadata IP: ${host}` };
    }
    if (a === 100 && b >= 64 && b <= 127) {
      return { allowed: false, host, reason: `Tiltott CGNAT/metadata IP: ${host}` };
    }
    if (a === 0) {
      return { allowed: false, host, reason: `Tiltott IP: ${host}` };
    }
    const isRfc1918 =
      a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a === 127;
    if (!isRfc1918) {
      return {
        allowed: false,
        host,
        reason: `Csak privát LAN (RFC1918: 10/8, 172.16/12, 192.168/16) célpont engedélyezett; publikus IP tiltva: ${host}`,
      };
    }
    return { allowed: true, host };
  }

  // IPv6 check: allow only loopback ::1, ULA fc00::/7, link-local fe80::/10
  if (host.includes(':')) {
    const cleanV6 = host.split('%')[0];
    if (
      cleanV6 === '::1' ||
      /^(fc|fd)[0-9a-f]{2}:/i.test(cleanV6) ||
      /^fe[89ab][0-9a-f]:/i.test(cleanV6)
    ) {
      return { allowed: true, host };
    }
    return {
      allowed: false,
      host,
      reason: `Publikus IPv6 cím tiltva LAN eszközvezérlésnél: ${host}`,
    };
  }

  // Hostname check: allow localhost, single-label mDNS/LAN names, or .local / .lan / .home / .internal
  if (
    host === 'localhost' ||
    !host.includes('.') ||
    host.endsWith('.local') ||
    host.endsWith('.lan') ||
    host.endsWith('.home') ||
    host.endsWith('.home.arpa') ||
    host.endsWith('.internal')
  ) {
    return { allowed: true, host };
  }

  return {
    allowed: false,
    host,
    reason: `Publikus domain név tiltva LAN felderítésben/vezérlésben: ${host}`,
  };
}

const OUI_VENDOR_MAP: Record<string, string> = {
  'b8:27:eb': 'Raspberry Pi Foundation',
  'dc:a6:32': 'Raspberry Pi Trading',
  'e4:5f:01': 'Raspberry Pi Trading',
  '2c:cf:67': 'Raspberry Pi Trading',
  'd8:3a:dd': 'Raspberry Pi Trading',
  '3c:61:05': 'Shelly / Espressif IoT',
  'c8:c9:a3': 'Shelly / Allterco Robotics',
  'e8:db:84': 'Shelly / Espressif IoT',
  'a8:03:2a': 'Espressif / Tasmota IoT',
  '24:6f:28': 'Espressif IoT',
  '30:ae:a4': 'Espressif IoT',
  'ec:fa:bc': 'Espressif IoT',
  '00:11:32': 'Synology NAS',
  '00:17:88': 'Philips Hue (Signify)',
  'ec:b5:fa': 'Philips Hue (Signify)',
  '74:83:c2': 'Ubiquiti UniFi',
  'fc:ec:da': 'Ubiquiti UniFi',
  '18:e8:29': 'Ubiquiti UniFi',
  '50:c7:bf': 'TP-Link / OpenWrt',
  'b0:be:76': 'TP-Link / OpenWrt',
  '52:54:00': 'Proxmox / QEMU KVM',
  '00:50:56': 'VMware Host',
  '00:1b:a9': 'Brother Printer',
  '3c:d9:2b': 'HP Printer',
  '00:26:ab': 'Epson Printer',
  'a4:83:e7': 'Apple',
};

export function lookupOuiVendor(mac: string): string {
  const normalized = String(mac || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, ':');
  const prefix = normalized.slice(0, 8);
  return OUI_VENDOR_MAP[prefix] || 'Ismeretlen gyártó';
}

const SAFE_DISCOVERY_PORTS = [22, 80, 443, 445, 554, 631, 1883, 5000, 8006, 8123, 8443];

export async function probeTcpPort(ip: string, port: number, timeoutMs = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: ip, port, timeout: timeoutMs });
    let done = false;
    const finish = (res: boolean) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(res);
    };
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function probeHttpBannerDefault(ip: string, port: number): Promise<string | null> {
  const check = isPrivateLanTarget(ip);
  if (!check.allowed) return null;
  const proto = port === 443 || port === 8006 || port === 8443 ? 'https' : 'http';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    const res = await __sf(`${proto}://${ip}:${port}/`, {
      method: 'GET',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    const serverHdr = res.headers.get('server') || '';
    const text = (await res.text().catch(() => '')).slice(0, 400);
    const titleMatch = text.match(/<title>([^<]{1,80})<\/title>/i);
    const raw = [serverHdr, titleMatch?.[1] || '', text.slice(0, 120)].filter(Boolean).join(' · ');
    return raw ? redactLeakedSecrets(raw).redacted.slice(0, 220) : `HTTP ${res.status}`;
  } catch {
    return null;
  }
}

async function probeSsdpDefault(timeoutMs = 700): Promise<Array<{ ip: string; server: string }>> {
  return new Promise((resolve) => {
    const found: Array<{ ip: string; server: string }> = [];
    const socket = dgram.createSocket('udp4');
    const msg = Buffer.from(
      'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 1\r\nST: ssdp:all\r\n\r\n'
    );
    const timer = setTimeout(() => {
      try {
        socket.close();
      } catch {
        // ignore
      }
      resolve(found);
    }, timeoutMs);

    socket.on('error', () => {
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
        // ignore
      }
      resolve(found);
    });

    socket.on('message', (buf, rinfo) => {
      if (!isPrivateLanTarget(rinfo.address).allowed) return;
      const str = buf.toString('utf8');
      const serverLine = str.match(/^SERVER:\s*(.+)$/im)?.[1]?.trim() || 'UPnP/SSDP eszköz';
      if (!found.some((f) => f.ip === rinfo.address)) {
        found.push({ ip: rinfo.address, server: serverLine.slice(0, 120) });
      }
    });

    try {
      socket.bind(() => {
        socket.send(msg, 1900, '239.255.255.250', () => {});
      });
    } catch {
      clearTimeout(timer);
      resolve(found);
    }
  });
}

function probeMdnsDefault(): Array<{ ip: string; hostname: string; service: string }> {
  try {
    const out = execFileSync('avahi-browse', ['-at', '-p', '-r'], {
      encoding: 'utf8',
      timeout: 1800,
    });
    const list: Array<{ ip: string; hostname: string; service: string }> = [];
    for (const line of out.split('\n')) {
      if (!line.startsWith('=')) continue;
      const parts = line.split(';');
      const hostname = parts[6] || '';
      const ip = parts[7] || '';
      const service = parts[4] || parts[3] || '';
      if (ip && isPrivateLanTarget(ip).allowed) {
        list.push({ ip, hostname, service });
      }
    }
    return list;
  } catch {
    return [];
  }
}

export function inferDeviceTypeAndAdapter(params: {
  vendor: string;
  openPorts: number[];
  banner?: string;
  hostname?: string;
}): { inferredType: string; adapterType: DeviceAdapterType; services: string[] } {
  const text = `${params.vendor} ${params.banner || ''} ${params.hostname || ''}`.toLowerCase();
  const ports = new Set(params.openPorts);
  const services: string[] = [];
  if (ports.has(22)) services.push('ssh');
  if (ports.has(80)) services.push('http');
  if (ports.has(443) || ports.has(8443)) services.push('https');
  if (ports.has(445)) services.push('smb');
  if (ports.has(554)) services.push('rtsp');
  if (ports.has(631)) services.push('ipp');
  if (ports.has(1883)) services.push('mqtt');
  if (ports.has(5000)) services.push('dsm');
  if (ports.has(8006)) services.push('proxmox-api');
  if (ports.has(8123)) services.push('home-assistant');

  if (ports.has(8123) || text.includes('home assistant')) {
    return {
      inferredType: 'Okosotthon központ (Home Assistant)',
      adapterType: 'home_assistant',
      services,
    };
  }
  if (ports.has(8006) || text.includes('proxmox')) {
    return { inferredType: 'Proxmox VE hipervizor', adapterType: 'proxmox', services };
  }
  if (text.includes('synology') || text.includes('diskstation') || ports.has(5000)) {
    return { inferredType: 'Synology NAS', adapterType: 'synology_nas', services };
  }
  if (text.includes('shelly') || text.includes('tasmota') || text.includes('espressif')) {
    return {
      inferredType: 'Okosrelé / IoT kapcsoló (Shelly/Tasmota)',
      adapterType: 'shelly_tasmota',
      services,
    };
  }
  if (text.includes('philips') || text.includes('hue') || text.includes('signify')) {
    return { inferredType: 'Philips Hue Bridge / világítás', adapterType: 'philips_hue', services };
  }
  if (
    text.includes('openwrt') ||
    text.includes('luci') ||
    text.includes('unifi') ||
    text.includes('ubiquiti')
  ) {
    return {
      inferredType: 'Router / AP (OpenWrt / UniFi)',
      adapterType: 'openwrt_unifi',
      services,
    };
  }
  if (
    ports.has(631) ||
    text.includes('printer') ||
    text.includes('brother') ||
    text.includes('epson') ||
    text.includes('hp ')
  ) {
    return { inferredType: 'Hálózati nyomtató (IPP)', adapterType: 'ipp_printer', services };
  }
  if (ports.has(1883)) {
    return { inferredType: 'MQTT Broker / szenzor', adapterType: 'mqtt', services };
  }
  if (ports.has(22)) {
    return { inferredType: 'Linux / Raspberry Pi / SSH hoszt', adapterType: 'ssh', services };
  }
  if (ports.has(80) || ports.has(443) || ports.has(8443)) {
    return { inferredType: 'Hálózati HTTP/REST eszköz', adapterType: 'http_rest', services };
  }
  return { inferredType: 'Passzív LAN eszköz (WOL)', adapterType: 'wol', services };
}

export interface DiscoveryProbes {
  arpReader?: () => {
    ok: boolean;
    devices: Array<{ ip: string; mac: string; iface: string; state: string }>;
  };
  mdnsProbe?: () => Array<{ ip: string; hostname: string; service: string }>;
  ssdpProbe?: () => Promise<Array<{ ip: string; server: string }>>;
  tcpPortProbe?: (ip: string, port: number) => Promise<boolean>;
  httpBannerProbe?: (ip: string, port: number) => Promise<string | null>;
  telegramSender?: (text: string) => Promise<unknown>;
}

function collectLocalLanSubnets(): string[] {
  const ifaces = os.networkInterfaces();
  const prefixes = new Set<string>();
  for (const entries of Object.values(ifaces)) {
    for (const e of entries || []) {
      if (e.family === 'IPv4' && !e.internal && isPrivateLanTarget(e.address).allowed) {
        const parts = e.address.split('.');
        if (parts.length === 4) {
          prefixes.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
        }
      }
    }
  }
  return [...prefixes];
}

export async function discoverLanDevicesSafe(opts?: {
  targets?: string[];
  probes?: DiscoveryProbes;
}): Promise<{
  discoveredCount: number;
  newDevicesCount: number;
  devices: LanDeviceInventoryItem[];
  rejectedTargets: string[];
}> {
  if (isSystemLockedDown()) {
    throw new KillSwitchActiveError();
  }

  const rejectedTargets: string[] = [];
  const explicitTargets: string[] = [];
  for (const raw of opts?.targets || []) {
    const check = isPrivateLanTarget(raw);
    if (!check.allowed) {
      rejectedTargets.push(`${raw} (${check.reason})`);
    } else {
      explicitTargets.push(check.host);
    }
  }
  if (opts?.targets && opts.targets.length > 0 && explicitTargets.length === 0) {
    throw new Error(
      `LAN felderítés megtagadva: csak privát RFC1918 célpont engedélyezett (${rejectedTargets.join('; ')})`
    );
  }

  const arpRes = (opts?.probes?.arpReader || scanLanArpTable)();
  const mdnsList = (opts?.probes?.mdnsProbe || probeMdnsDefault)();
  const ssdpList = await (opts?.probes?.ssdpProbe || (() => probeSsdpDefault()))();

  const candidateMap = new Map<
    string,
    { ip: string; mac: string; hostname?: string; extraBanner?: string }
  >();
  for (const t of explicitTargets) {
    candidateMap.set(t, { ip: t, mac: '00:00:00:00:00:00' });
  }
  for (const d of arpRes.devices) {
    if (!isPrivateLanTarget(d.ip).allowed) continue;
    candidateMap.set(d.ip, { ip: d.ip, mac: d.mac || '00:00:00:00:00:00' });
  }
  for (const m of mdnsList) {
    if (!isPrivateLanTarget(m.ip).allowed) continue;
    const prev = candidateMap.get(m.ip) || { ip: m.ip, mac: '00:00:00:00:00:00' };
    prev.hostname = prev.hostname || m.hostname;
    prev.extraBanner = [prev.extraBanner, m.service].filter(Boolean).join(' · ');
    candidateMap.set(m.ip, prev);
  }
  for (const s of ssdpList) {
    if (!isPrivateLanTarget(s.ip).allowed) continue;
    const prev = candidateMap.get(s.ip) || { ip: s.ip, mac: '00:00:00:00:00:00' };
    prev.extraBanner = [prev.extraBanner, s.server].filter(Boolean).join(' · ');
    candidateMap.set(s.ip, prev);
  }

  // Optional bounded ping sweep only if ARP yielded nothing and no explicit targets given (bounded to 8 hosts)
  if (candidateMap.size === 0 && explicitTargets.length === 0) {
    const subnets = collectLocalLanSubnets().slice(0, 1);
    for (const prefix of subnets) {
      for (const lastOctet of [1, 2, 10, 20, 50, 100]) {
        const ip = `${prefix}.${lastOctet}`;
        try {
          execFileSync('ping', ['-c', '1', '-W', '1', ip], { stdio: 'ignore', timeout: 1200 });
          candidateMap.set(ip, { ip, mac: '00:00:00:00:00:00' });
        } catch {
          // unreachable
        }
      }
    }
  }

  const tcpProbe =
    opts?.probes?.tcpPortProbe || ((ip: string, port: number) => probeTcpPort(ip, port));
  const httpProbe = opts?.probes?.httpBannerProbe || probeHttpBannerDefault;

  const now = new Date().toISOString();
  const discovered: LanDeviceInventoryItem[] = [];
  const newDevices: LanDeviceInventoryItem[] = [];

  for (const entry of [...candidateMap.values()].slice(0, 32)) {
    const openPorts: number[] = [];
    for (const p of SAFE_DISCOVERY_PORTS) {
      const ok = await Promise.resolve(tcpProbe(entry.ip, p)).catch(() => false);
      if (ok) openPorts.push(p);
    }
    let httpBanner: string | undefined = entry.extraBanner;
    const webPort = [8123, 8006, 5000, 80, 443, 8443].find((p) => openPorts.includes(p));
    if (webPort) {
      const b = await Promise.resolve(httpProbe(entry.ip, webPort)).catch(() => null);
      if (b) httpBanner = [httpBanner, b].filter(Boolean).join(' · ');
    }

    const vendor = lookupOuiVendor(entry.mac);
    const inferred = inferDeviceTypeAndAdapter({
      vendor,
      openPorts,
      banner: httpBanner,
      hostname: entry.hostname,
    });
    const safeBanner = httpBanner ? tagUntrustedContent(`LAN:${entry.ip}`, httpBanner) : undefined;

    const existing = (getState().lanDeviceInventory || []).find(
      (d) =>
        d.ip === entry.ip ||
        (entry.mac !== '00:00:00:00:00:00' && d.mac.toLowerCase() === entry.mac.toLowerCase())
    );
    const hasVaultCred = existing ? Boolean(getDeviceCredentialSecret(existing.id)) : false;

    const item: LanDeviceInventoryItem = {
      id: existing?.id || `dev-${crypto.randomUUID().slice(0, 8)}`,
      ip: entry.ip,
      mac: entry.mac,
      hostname: entry.hostname || existing?.hostname,
      vendor: vendor !== 'Ismeretlen gyártó' ? vendor : existing?.vendor || vendor,
      inferredType: inferred.inferredType,
      adapterType: existing?.adapterType || inferred.adapterType,
      openPorts,
      services: inferred.services,
      bannerExcerpt: safeBanner ? safeBanner.slice(0, 260) : existing?.bannerExcerpt,
      hasCredentials: hasVaultCred,
      credentialFieldsMask: existing?.credentialFieldsMask || [],
      status: hasVaultCred || openPorts.length > 0 ? 'online' : 'unknown',
      lastSeenAt: now,
      discoveredAt: existing?.discoveredAt || now,
    };

    discovered.push(item);
    if (!existing) {
      newDevices.push(item);
    }
  }

  updateState((s) => {
    const current = [...(s.lanDeviceInventory || [])];
    for (const dev of discovered) {
      const idx = current.findIndex((x) => x.id === dev.id || x.ip === dev.ip);
      if (idx >= 0) current[idx] = dev;
      else current.unshift(dev);
    }
    s.lanDeviceInventory = current.slice(0, 200);
  });

  if (newDevices.length > 0) {
    const summaryList = newDevices
      .map((d) => `${d.ip} (${d.vendor} · ${d.adapterType})`)
      .join(', ');
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'lan-discovery',
      sourceAgentName: 'LAN Eszközfelderítő',
      message: `${newDevices.length} új LAN eszköz észlelve: ${summaryList}`,
      verifiedExecution: true,
    });
    await notifyExceptionToTelegram(
      `🛰️ [ÚJ LAN ESZKÖZ] ${newDevices.length} új eszköz a helyi hálózaton:\n${newDevices
        .map((d) => `• ${d.ip} (${d.mac}) — ${d.vendor} [${d.adapterType}]`)
        .join('\n')}`,
      true,
      opts?.probes?.telegramSender
    ).catch(() => {});
  }

  return {
    discoveredCount: discovered.length,
    newDevicesCount: newDevices.length,
    devices: getState().lanDeviceInventory || [],
    rejectedTargets,
  };
}

export function saveDeviceCredentialsSafe(
  deviceId: string,
  credentials: Record<string, string>
): { ok: boolean; device?: LanDeviceInventoryItem; fieldsMask: string[] } {
  const cleanCreds: Record<string, string> = {};
  for (const [k, v] of Object.entries(credentials || {})) {
    const key = k.trim();
    const val = String(v ?? '').trim();
    if (key && val) {
      cleanCreds[key] = val;
    }
  }
  const fieldsMask = Object.keys(cleanCreds);
  if (fieldsMask.length === 0) {
    throw new Error(
      'Legalább egy nem üres hitelesítő mező (pl. token, password, username) megadása kötelező.'
    );
  }

  const dev = (getState().lanDeviceInventory || []).find((d) => d.id === deviceId);
  if (!dev) {
    throw new Error(`LAN eszköz nem található: ${deviceId}`);
  }

  setDeviceCredentialSecret(deviceId, {
    username: cleanCreds.username,
    password: cleanCreds.password,
    apiToken: cleanCreds.apiToken || cleanCreds.token || cleanCreds.apiKey || cleanCreds.community,
    sshPrivateKey: cleanCreds.sshPrivateKey || cleanCreds.privateKeyPath,
    extraNotes: JSON.stringify(cleanCreds),
  });

  const now = new Date().toISOString();
  let updated: LanDeviceInventoryItem | undefined;
  updateState((s) => {
    const target = (s.lanDeviceInventory || []).find((d) => d.id === deviceId);
    if (target) {
      target.hasCredentials = true;
      target.credentialFieldsMask = fieldsMask;
      if (target.status === 'needs_credentials') target.status = 'online';
      updated = { ...target };
    }
    for (const p of s.pendingDevicePrompts || []) {
      if (p.deviceId === deviceId && p.status === 'pending') {
        p.status = 'resolved';
        p.resolvedAt = now;
      }
    }
  });

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'device-vault',
    sourceAgentName: 'Eszköz Titkosított Széf',
    message: `Eszköz hitelesítő adatok elmentve a titkosított széfbe (${dev.ip} · mezők: ${fieldsMask.join(', ')}).`,
    verifiedExecution: true,
  });

  return { ok: true, device: updated, fieldsMask };
}

export function loadAdapterCredentialsMap(deviceId: string): Record<string, string> {
  const payload = getDeviceCredentialSecret(deviceId);
  if (!payload) return {};
  const map: Record<string, string> = {};
  if (payload.extraNotes) {
    try {
      const parsed = JSON.parse(payload.extraNotes) as Record<string, string>;
      Object.assign(map, parsed);
    } catch {
      // ignore plain string extraNotes
    }
  }
  if (payload.username) map.username = payload.username;
  if (payload.password) map.password = payload.password;
  if (payload.sshPrivateKey) {
    map.sshPrivateKey = payload.sshPrivateKey;
    map.privateKeyPath = map.privateKeyPath || payload.sshPrivateKey;
  }
  if (payload.apiToken) {
    map.apiToken = payload.apiToken;
    map.token = map.token || payload.apiToken;
    map.apiKey = map.apiKey || payload.apiToken;
    map.community = map.community || payload.apiToken;
  }
  return map;
}

export interface AdapterTransportOverrides {
  httpCall?: (
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string }
  ) => Promise<{ ok: boolean; status: number; data: unknown }>;
  sshExec?: (opts: {
    host: string;
    username: string;
    password?: string;
    privateKeyPath?: string;
    command: string;
  }) => Promise<{ ok: boolean; output: string }>;
  mqttPublish?: (opts: {
    host: string;
    port: number;
    topic: string;
    payload: string;
    username?: string;
    password?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  wolSend?: (mac: string, broadcastIp?: string) => Promise<{ ok: boolean; message: string }>;
  snmpRead?: (opts: {
    host: string;
    community: string;
    oid: string;
  }) => Promise<{ ok: boolean; value: string }>;
  telegramSender?: (text: string) => Promise<unknown>;
}

export interface AdapterExecutionContext {
  device: LanDeviceInventoryItem;
  credentials: Record<string, string>;
  action: string;
  params: Record<string, unknown>;
  dryRun: boolean;
  priorState?: Record<string, unknown> | null;
  transport: AdapterTransportOverrides;
}

export interface DeviceAdapter {
  type: DeviceAdapterType;
  label: string;
  requiredCredentials: string[];
  connect: (ctx: AdapterExecutionContext) => Promise<{ ok: boolean; detail: string }>;
  status: (
    ctx: AdapterExecutionContext
  ) => Promise<{ ok: boolean; status: string; data?: Record<string, unknown> }>;
  read: (ctx: AdapterExecutionContext) => Promise<{ ok: boolean; state: Record<string, unknown> }>;
  act: (
    ctx: AdapterExecutionContext
  ) => Promise<{ ok: boolean; result: string; appliedState?: Record<string, unknown> }>;
  undo: (ctx: AdapterExecutionContext) => Promise<{ ok: boolean; result: string }>;
}

export async function defaultHttpCall(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string }
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const check = isPrivateLanTarget(url);
  if (!check.allowed) {
    throw new Error(check.reason || 'Tiltott hálózati célpont.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await __sf(url, {
      method: init.method || 'GET',
      headers: init.headers,
      body: init.body,
      signal: controller.signal,
    });
    const text = await res.text().catch(() => '');
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {
      // plain text response
    }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}
