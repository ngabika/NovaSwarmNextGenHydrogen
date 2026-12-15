import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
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
import {
  AdapterExecutionContext,
  AdapterTransportOverrides,
  DeviceAdapter,
  defaultHttpCall,
  isPrivateLanTarget,
  loadAdapterCredentialsMap,
  probeTcpPort,
} from './part1';

function makeHttpBearerAdapter(
  type: DeviceAdapterType,
  label: string,
  requiredCredentials: string[],
  defaultPort: number,
  statusPath: string
): DeviceAdapter {
  const baseUrl = (dev: LanDeviceInventoryItem) => {
    const scheme =
      defaultPort === 443 || defaultPort === 8006 || defaultPort === 8443 ? 'https' : 'http';
    return `${scheme}://${dev.ip}:${defaultPort}`;
  };
  const headersFor = (creds: Record<string, string>): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (creds.token) h.Authorization = `Bearer ${creds.token}`;
    if (creds.apiKey) h['X-API-Key'] = creds.apiKey;
    return h;
  };
  return {
    type,
    label,
    requiredCredentials,
    async connect(ctx) {
      const httpFn = ctx.transport.httpCall || defaultHttpCall;
      const res = await httpFn(`${baseUrl(ctx.device)}${statusPath}`, {
        method: 'GET',
        headers: headersFor(ctx.credentials),
      });
      return { ok: res.ok, detail: `HTTP ${res.status}` };
    },
    async status(ctx) {
      const httpFn = ctx.transport.httpCall || defaultHttpCall;
      const res = await httpFn(`${baseUrl(ctx.device)}${statusPath}`, {
        method: 'GET',
        headers: headersFor(ctx.credentials),
      });
      return {
        ok: res.ok,
        status: res.ok ? 'online' : `http_${res.status}`,
        data: { response: res.data },
      };
    },
    async read(ctx) {
      const path = String(ctx.params.path || statusPath);
      const httpFn = ctx.transport.httpCall || defaultHttpCall;
      const res = await httpFn(`${baseUrl(ctx.device)}${path}`, {
        method: 'GET',
        headers: headersFor(ctx.credentials),
      });
      return { ok: res.ok, state: { path, status: res.status, data: res.data } };
    },
    async act(ctx) {
      const path = String(ctx.params.path || statusPath);
      const method = String(ctx.params.method || 'POST').toUpperCase();
      if (ctx.dryRun) {
        return {
          ok: true,
          result: `[DRY-RUN] ${label}: ${method} ${baseUrl(ctx.device)}${path} (${ctx.action})`,
          appliedState: { dryRun: true, action: ctx.action, params: ctx.params },
        };
      }
      const httpFn = ctx.transport.httpCall || defaultHttpCall;
      const res = await httpFn(`${baseUrl(ctx.device)}${path}`, {
        method,
        headers: headersFor(ctx.credentials),
        body: ctx.params.body ? JSON.stringify(ctx.params.body) : undefined,
      });
      return {
        ok: res.ok,
        result: `${label} válasz (HTTP ${res.status}): ${JSON.stringify(res.data).slice(0, 300)}`,
        appliedState: { action: ctx.action, path, body: ctx.params.body },
      };
    },
    async undo(ctx) {
      if (!ctx.priorState)
        return { ok: false, result: 'Nincs mentett korábbi állapot a visszavonáshoz.' };
      const undoPath = String(ctx.params.undoPath || ctx.priorState.path || statusPath);
      const httpFn = ctx.transport.httpCall || defaultHttpCall;
      const res = await httpFn(`${baseUrl(ctx.device)}${undoPath}`, {
        method: 'POST',
        headers: headersFor(ctx.credentials),
        body: JSON.stringify(ctx.priorState.data ?? ctx.priorState),
      });
      return {
        ok: res.ok,
        result: res.ok
          ? `${label} visszavonás sikeres (HTTP ${res.status}).`
          : `${label} visszavonás sikertelen (HTTP ${res.status}).`,
      };
    },
  };
}

export const DEVICE_ADAPTERS: Record<DeviceAdapterType, DeviceAdapter> = {
  ssh: {
    type: 'ssh',
    label: 'SSH Parancs Adapter',
    requiredCredentials: ['username'],
    async connect(ctx) {
      const sshFn = ctx.transport.sshExec;
      if (sshFn) {
        const res = await sshFn({
          host: ctx.device.ip,
          username: ctx.credentials.username,
          password: ctx.credentials.password,
          privateKeyPath: ctx.credentials.privateKeyPath,
          command: 'echo ok',
        });
        return { ok: res.ok, detail: res.output };
      }
      const out = execFileSync(
        'ssh',
        [
          '-o',
          'BatchMode=yes',
          '-o',
          'ConnectTimeout=4',
          '-o',
          'StrictHostKeyChecking=accept-new',
          `${ctx.credentials.username}@${ctx.device.ip}`,
          'echo ok',
        ],
        { encoding: 'utf8', timeout: 5000 }
      );
      return { ok: out.includes('ok'), detail: out.trim() };
    },
    async status(ctx) {
      const res = await this.connect(ctx);
      return {
        ok: res.ok,
        status: res.ok ? 'online' : 'unreachable',
        data: { detail: res.detail },
      };
    },
    async read(ctx) {
      const cmd = String(ctx.params.readCommand || 'uname -a && uptime');
      if (ctx.transport.sshExec) {
        const res = await ctx.transport.sshExec({
          host: ctx.device.ip,
          username: ctx.credentials.username,
          password: ctx.credentials.password,
          command: cmd,
        });
        return { ok: res.ok, state: { output: res.output, readCommand: cmd } };
      }
      const out = execFileSync(
        'ssh',
        [
          '-o',
          'BatchMode=yes',
          '-o',
          'ConnectTimeout=5',
          `${ctx.credentials.username}@${ctx.device.ip}`,
          cmd,
        ],
        { encoding: 'utf8', timeout: 6000 }
      );
      return { ok: true, state: { output: out.trim(), readCommand: cmd } };
    },
    async act(ctx) {
      const command = String(ctx.params.command || ctx.action || '').trim();
      if (!command) return { ok: false, result: 'Hiányzó SSH parancs.' };
      if (ctx.dryRun) {
        return {
          ok: true,
          result: `[DRY-RUN] SSH ${ctx.device.ip}: ${command}`,
          appliedState: { command },
        };
      }
      if (ctx.transport.sshExec) {
        const res = await ctx.transport.sshExec({
          host: ctx.device.ip,
          username: ctx.credentials.username,
          password: ctx.credentials.password,
          command,
        });
        return {
          ok: res.ok,
          result: res.output,
          appliedState: { command, undoCommand: ctx.params.undoCommand },
        };
      }
      const out = execFileSync(
        'ssh',
        [
          '-o',
          'BatchMode=yes',
          '-o',
          'ConnectTimeout=8',
          `${ctx.credentials.username}@${ctx.device.ip}`,
          command,
        ],
        { encoding: 'utf8', timeout: 10000 }
      );
      return { ok: true, result: out.trim() || 'SSH parancs lefutott.', appliedState: { command } };
    },
    async undo(ctx) {
      const undoCmd = String(ctx.params.undoCommand || ctx.priorState?.undoCommand || '').trim();
      if (!undoCmd) {
        return {
          ok: false,
          result:
            'SSH visszavonáshoz szükséges az undoCommand vagy korábbi állapot-helyreállító parancs.',
        };
      }
      if (ctx.transport.sshExec) {
        const res = await ctx.transport.sshExec({
          host: ctx.device.ip,
          username: ctx.credentials.username,
          password: ctx.credentials.password,
          command: undoCmd,
        });
        return { ok: res.ok, result: res.output };
      }
      const out = execFileSync(
        'ssh',
        [
          '-o',
          'BatchMode=yes',
          '-o',
          'ConnectTimeout=8',
          `${ctx.credentials.username}@${ctx.device.ip}`,
          undoCmd,
        ],
        { encoding: 'utf8', timeout: 10000 }
      );
      return { ok: true, result: out.trim() || 'SSH visszavonó parancs végrehajtva.' };
    },
  },
  http_rest: makeHttpBearerAdapter('http_rest', 'HTTP/REST Eszköz', [], 80, '/'),
  mqtt: {
    type: 'mqtt',
    label: 'MQTT Broker / Eszköz',
    requiredCredentials: [],
    async connect(ctx) {
      const ok = await probeTcpPort(ctx.device.ip, 1883, 500);
      return { ok, detail: ok ? 'MQTT port 1883 elérhető' : 'MQTT port 1883 nem elérhető' };
    },
    async status(ctx) {
      const res = await this.connect(ctx);
      return { ok: res.ok, status: res.ok ? 'online' : 'offline' };
    },
    async read(ctx) {
      return {
        ok: true,
        state: {
          topic: String(ctx.params.topic || 'cmnd/device/POWER'),
          knownState: ctx.device.status,
        },
      };
    },
    async act(ctx) {
      const topic = String(ctx.params.topic || 'cmnd/device/POWER');
      const payload = String(ctx.params.payload || ctx.action || 'TOGGLE');
      if (ctx.dryRun) {
        return { ok: true, result: `[DRY-RUN] MQTT ${ctx.device.ip}:1883 ${topic} => ${payload}` };
      }
      if (ctx.transport.mqttPublish) {
        const res = await ctx.transport.mqttPublish({
          host: ctx.device.ip,
          port: 1883,
          topic,
          payload,
          username: ctx.credentials.username,
          password: ctx.credentials.password,
        });
        return { ok: res.ok, result: res.message, appliedState: { topic, payload } };
      }
      execFileSync('mosquitto_pub', ['-h', ctx.device.ip, '-t', topic, '-m', payload], {
        timeout: 3000,
      });
      return {
        ok: true,
        result: `MQTT üzenet elküldve: ${topic} => ${payload}`,
        appliedState: { topic, payload },
      };
    },
    async undo(ctx) {
      const topic = String(ctx.priorState?.topic || ctx.params.topic || 'cmnd/device/POWER');
      const prevPayload = String(ctx.priorState?.knownState === 'ON' ? 'ON' : 'OFF');
      if (ctx.transport.mqttPublish) {
        const res = await ctx.transport.mqttPublish({
          host: ctx.device.ip,
          port: 1883,
          topic,
          payload: prevPayload,
        });
        return { ok: res.ok, result: `MQTT visszavonva: ${res.message}` };
      }
      return {
        ok: false,
        result: 'MQTT broker kliens (mosquitto_pub / transport) nem érhető el a visszavonáshoz.',
      };
    },
  },
  home_assistant: makeHttpBearerAdapter(
    'home_assistant',
    'Home Assistant',
    ['token'],
    8123,
    '/api/'
  ),
  snmp: {
    type: 'snmp',
    label: 'SNMP Olvasó Adapter (Read-Only)',
    requiredCredentials: ['community'],
    async connect(ctx) {
      if (ctx.transport.snmpRead) {
        const res = await ctx.transport.snmpRead({
          host: ctx.device.ip,
          community: ctx.credentials.community,
          oid: '1.3.6.1.2.1.1.1.0',
        });
        return { ok: res.ok, detail: res.value };
      }
      return { ok: true, detail: 'SNMP read-only konfigurálva' };
    },
    async status(ctx) {
      const res = await this.connect(ctx);
      return { ok: res.ok, status: res.ok ? 'online' : 'error', data: { sysDescr: res.detail } };
    },
    async read(ctx) {
      const oid = String(ctx.params.oid || '1.3.6.1.2.1.1.1.0');
      if (ctx.transport.snmpRead) {
        const res = await ctx.transport.snmpRead({
          host: ctx.device.ip,
          community: ctx.credentials.community,
          oid,
        });
        return { ok: res.ok, state: { oid, value: res.value } };
      }
      const out = execFileSync(
        'snmpget',
        ['-v2c', '-c', ctx.credentials.community, ctx.device.ip, oid],
        {
          encoding: 'utf8',
          timeout: 4000,
        }
      );
      return { ok: true, state: { oid, value: out.trim() } };
    },
    async act() {
      return {
        ok: false,
        result: 'Az SNMP adapter biztonsági okból szigorúan csak olvasási (read) módban működik.',
      };
    },
    async undo() {
      return { ok: false, result: 'Az SNMP adapter csak olvasási műveleteket támogat.' };
    },
  },
  openwrt_unifi: makeHttpBearerAdapter(
    'openwrt_unifi',
    'OpenWrt / UniFi Router',
    ['token'],
    443,
    '/api/status'
  ),
  proxmox: makeHttpBearerAdapter(
    'proxmox',
    'Proxmox VE API',
    ['token'],
    8006,
    '/api2/json/version'
  ),
  synology_nas: makeHttpBearerAdapter(
    'synology_nas',
    'Synology NAS DSM',
    ['token'],
    5000,
    '/webapi/query.cgi?api=SYNO.API.Info&version=1&method=query'
  ),
  shelly_tasmota: makeHttpBearerAdapter(
    'shelly_tasmota',
    'Shelly / Tasmota IoT',
    [],
    80,
    '/rpc/Shelly.GetStatus'
  ),
  philips_hue: makeHttpBearerAdapter(
    'philips_hue',
    'Philips Hue Bridge',
    ['apiKey'],
    80,
    '/api/config'
  ),
  ipp_printer: makeHttpBearerAdapter('ipp_printer', 'IPP Hálózati Nyomtató', [], 631, '/'),
  wol: {
    type: 'wol',
    label: 'Wake-on-LAN (Magic Packet)',
    requiredCredentials: [],
    async connect(ctx) {
      return {
        ok: /^[0-9a-f:]{17}$/i.test(ctx.device.mac),
        detail: `MAC: ${ctx.device.mac}`,
      };
    },
    async status(ctx) {
      return {
        ok: true,
        status: ctx.device.status,
        data: { mac: ctx.device.mac, ip: ctx.device.ip },
      };
    },
    async read(ctx) {
      return {
        ok: true,
        state: { mac: ctx.device.mac, ip: ctx.device.ip, power: ctx.device.status },
      };
    },
    async act(ctx) {
      if (ctx.dryRun) {
        return { ok: true, result: `[DRY-RUN] Wake-on-LAN Magic Packet -> ${ctx.device.mac}` };
      }
      const sendFn = ctx.transport.wolSend || sendWakeOnLanPacket;
      const res = await sendFn(ctx.device.mac, String(ctx.params.broadcastIp || '255.255.255.255'));
      return { ok: res.ok, result: res.message, appliedState: { wolSentTo: ctx.device.mac } };
    },
    async undo() {
      return {
        ok: false,
        result:
          'A Wake-on-LAN ébresztő csomag fizikailag nem vonható vissza UDP-n; leállításhoz használd az SSH/HTTP adaptert.',
      };
    },
  },
};

export async function executeDeviceControl(params: {
  deviceId: string;
  mode: 'status' | 'read' | 'act';
  action?: string;
  actionParams?: Record<string, unknown>;
  dryRun?: boolean;
  hasUntrustedContext?: boolean;
  transportOverrides?: AdapterTransportOverrides;
}): Promise<{
  ok: boolean;
  needsCredentials?: boolean;
  prompt?: PendingDeviceCredentialPrompt;
  actionRecord?: DeviceAdapterActionRecord;
  data?: unknown;
  message: string;
}> {
  if (isSystemLockedDown()) {
    throw new KillSwitchActiveError();
  }

  const device = (getState().lanDeviceInventory || []).find((d) => d.id === params.deviceId);
  if (!device) {
    return { ok: false, message: `LAN eszköz nem található: ${params.deviceId}` };
  }

  const targetCheck = isPrivateLanTarget(device.ip);
  if (!targetCheck.allowed) {
    return { ok: false, message: targetCheck.reason || 'Tiltott nem-privát LAN célpont.' };
  }

  if (params.mode === 'act') {
    const guard = evaluateUntrustedActionGuard({
      hasUntrustedContext: Boolean(params.hasUntrustedContext),
      actionName: 'device_control',
      actionArgsText: JSON.stringify({
        deviceId: device.id,
        action: params.action,
        params: params.actionParams,
      }),
      sourcePromptOrContext: device.bannerExcerpt || '',
    });
    if (!guard.allowed) {
      return {
        ok: false,
        message: guard.reason || 'Kritikus Felülvizsgáló blokkolta a műveletet.',
      };
    }
  }

  const adapter = DEVICE_ADAPTERS[device.adapterType];
  if (!adapter) {
    return { ok: false, message: `Ismeretlen adapter típus: ${device.adapterType}` };
  }

  // Load credentials strictly from encrypted vault
  const creds = loadAdapterCredentialsMap(device.id);

  const missingFields = adapter.requiredCredentials.filter((f) => !creds[f]);
  if (missingFields.length > 0) {
    // NEVER guess passwords or try defaults: prompt owner on Telegram + UI
    const existingPrompt = (getState().pendingDevicePrompts || []).find(
      (p) => p.deviceId === device.id && p.status === 'pending'
    );
    const prompt: PendingDeviceCredentialPrompt = existingPrompt || {
      id: `dprompt-${crypto.randomUUID().slice(0, 8)}`,
      deviceId: device.id,
      ip: device.ip,
      vendor: device.vendor,
      adapterType: device.adapterType,
      requiredFields: missingFields,
      message: `A(z) ${device.ip} (${device.vendor} · ${adapter.label}) vezérléséhez hiányoznak a hitelesítő adatok: ${missingFields.join(', ')}. Kérlek add meg őket az Autonómia központban (soha nem próbálok alapértelmezett jelszót)!`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      const target = (s.lanDeviceInventory || []).find((d) => d.id === device.id);
      if (target) target.status = 'needs_credentials';
      if (!existingPrompt) {
        s.pendingDevicePrompts = [prompt, ...(s.pendingDevicePrompts || [])].slice(0, 100);
      }
    });
    await notifyExceptionToTelegram(
      `🔑 [ESZKÖZ HITELESÍTÉS SZÜKSÉGES]\n${prompt.message}`,
      true,
      params.transportOverrides?.telegramSender
    ).catch(() => {});

    return {
      ok: false,
      needsCredentials: true,
      prompt,
      message: prompt.message,
    };
  }

  const ctx: AdapterExecutionContext = {
    device,
    credentials: creds,
    action: params.action || params.mode,
    params: params.actionParams || {},
    dryRun: Boolean(params.dryRun),
    transport: params.transportOverrides || {},
  };

  if (params.mode === 'status') {
    const st = await adapter.status(ctx);
    const cleanStatus = redactLeakedSecrets(JSON.stringify(st)).redacted;
    return { ok: st.ok, data: st, message: cleanStatus };
  }

  if (params.mode === 'read') {
    const rd = await adapter.read(ctx);
    const cleanRead = redactLeakedSecrets(JSON.stringify(rd)).redacted;
    return { ok: rd.ok, data: rd.state, message: cleanRead };
  }

  // Capture priorState before mutating ('act')
  let priorState: Record<string, unknown> | null = null;
  try {
    const before = await adapter.read(ctx);
    if (before.ok) priorState = before.state;
  } catch {
    priorState = null;
  }

  const actRes = await adapter.act({ ...ctx, priorState });
  const safeResultSummary = redactLeakedSecrets(actRes.result).redacted.slice(0, 500);
  const safeParamsSummary = redactLeakedSecrets(
    JSON.stringify(params.actionParams || {})
  ).redacted.slice(0, 200);

  const actionRecord: DeviceAdapterActionRecord = {
    id: `devact-${crypto.randomUUID().slice(0, 8)}`,
    deviceId: device.id,
    adapterType: device.adapterType,
    action: params.action || 'act',
    paramsSummary: safeParamsSummary,
    priorState,
    resultSummary: safeResultSummary,
    ok: actRes.ok,
    dryRun: Boolean(params.dryRun),
    undone: false,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.deviceActionHistory = [actionRecord, ...(s.deviceActionHistory || [])].slice(0, 200);
  });

  if (!params.dryRun) {
    recordAutonomyDecision({
      agentId: 'device-control',
      category: 'device_control',
      decision: `${adapter.label} (${device.ip}): ${params.action || 'act'}`,
      rationale: `Privát LAN eszköz vezérlés (${device.adapterType}).`,
      rejectedAlternatives: ['Kézi beavatkozás nélkül hagyás'],
      outcome: actRes.ok ? 'applied' : 'failed',
      highImpact: true,
    });
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'device-control',
      sourceAgentName: adapter.label,
      message: `[${device.ip}] ${params.action || 'act'} -> ${actRes.ok ? 'OK' : 'HIBA'}: ${safeResultSummary.slice(0, 180)}`,
      verifiedExecution: actRes.ok,
    });
    if (actRes.ok && getState().settings.smartHomeHabitLearningEnabled !== false) {
      recordHabitAction(device.id, params.action || 'act');
    }
  }

  return {
    ok: actRes.ok,
    actionRecord,
    data: actRes.appliedState,
    message: safeResultSummary,
  };
}

export async function undoDeviceAction(
  actionId: string,
  transportOverrides?: AdapterTransportOverrides
): Promise<{ ok: boolean; message: string }> {
  if (isSystemLockedDown()) {
    throw new KillSwitchActiveError();
  }
  const state = getState();
  const record = (state.deviceActionHistory || []).find((a) => a.id === actionId);
  if (!record) {
    return { ok: false, message: `Eszközművelet nem található: ${actionId}` };
  }
  if (record.undone) {
    return { ok: false, message: 'Ez az eszközművelet már vissza lett vonva.' };
  }
  const device = (state.lanDeviceInventory || []).find((d) => d.id === record.deviceId);
  if (!device) {
    return { ok: false, message: `Kapcsolódó eszköz nem található: ${record.deviceId}` };
  }
  const adapter = DEVICE_ADAPTERS[device.adapterType];
  const creds = loadAdapterCredentialsMap(device.id);

  let parsedParams: Record<string, unknown> = {};
  try {
    parsedParams = JSON.parse(record.paramsSummary) as Record<string, unknown>;
  } catch {
    parsedParams = {};
  }

  const undoRes = await adapter.undo({
    device,
    credentials: creds,
    action: `undo:${record.action}`,
    params: parsedParams,
    dryRun: false,
    priorState: record.priorState,
    transport: transportOverrides || {},
  });

  const cleanMsg = redactLeakedSecrets(undoRes.result).redacted;
  if (undoRes.ok) {
    updateState((s) => {
      const target = (s.deviceActionHistory || []).find((a) => a.id === actionId);
      if (target) target.undone = true;
    });
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'device-control',
      sourceAgentName: `${adapter.label} Undo`,
      message: `Eszközművelet visszavonva (${device.ip} · ${record.action}): ${cleanMsg}`,
      verifiedExecution: true,
    });
  }
  return { ok: undoRes.ok, message: cleanMsg };
}

// ============================================================================
// B10: Smart Home Room Map & Habit Pattern Learning
// ============================================================================

export function inferRoomForDevice(dev: LanDeviceInventoryItem): string {
  const hay =
    `${dev.hostname || ''} ${dev.vendor || ''} ${dev.adapterType} ${dev.bannerExcerpt || ''}`.toLowerCase();
  if (/tv|hue|living|nappali|chromecast|sonos|bravia|speaker/.test(hay)) return 'Nappali';
  if (/nas|synology|proxmox|unifi|openwrt|router|printer|ipp|server|pi|switch|ssh/.test(hay))
    return 'Dolgozószoba / Szerver';
  if (/shelly|tasmota|konyha|kitchen|plug|coffee/.test(hay)) return 'Konyha';
  if (/bedroom|halo|háló|night/.test(hay)) return 'Hálószoba';
  return 'Általános';
}

export function assignDeviceToRoom(deviceId: string, room: string): LanDeviceInventoryItem | null {
  const cleanRoom = room.trim() || 'Általános';
  let updated: LanDeviceInventoryItem | null = null;
  updateState((s) => {
    const dev = (s.lanDeviceInventory || []).find((d) => d.id === deviceId);
    if (!dev) return;
    dev.room = cleanRoom;
    updated = { ...dev };
  });
  if (updated) {
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'smart-home-map',
      sourceAgentName: 'Okosotthon Térkép',
      message: `Eszköz szobához rendelve (${(updated as LanDeviceInventoryItem).ip} -> ${cleanRoom})`,
      verifiedExecution: true,
    });
  }
  return updated;
}

export function suggestRoomsForDevices(): {
  updatedCount: number;
  devices: LanDeviceInventoryItem[];
} {
  let updatedCount = 0;
  updateState((s) => {
    for (const dev of s.lanDeviceInventory || []) {
      if (!dev.room?.trim()) {
        dev.room = inferRoomForDevice(dev);
        updatedCount += 1;
      }
    }
  });
  return { updatedCount, devices: getState().lanDeviceInventory || [] };
}

export function recordHabitAction(
  deviceId: string,
  action: string,
  timestampIso?: string
): DeviceHabitEvent | null {
  const state = getState();
  if (state.settings.smartHomeHabitLearningEnabled === false) return null;
  const dev = (state.lanDeviceInventory || []).find((d) => d.id === deviceId);
  if (!dev) return null;

  const tsDate = timestampIso ? new Date(timestampIso) : new Date();
  const validTs = Number.isFinite(tsDate.getTime()) ? tsDate : new Date();
  const evt: DeviceHabitEvent = {
    id: `habevt-${crypto.randomUUID().slice(0, 8)}`,
    deviceId: dev.id,
    deviceName: dev.hostname || dev.ip,
    room: dev.room || inferRoomForDevice(dev),
    action: action.trim() || 'toggle',
    hourOfDay: validTs.getHours(),
    dayOfWeek: validTs.getDay(),
    timestamp: validTs.toISOString(),
  };

  updateState((s) => {
    s.deviceHabitEvents = [evt, ...(s.deviceHabitEvents || [])].slice(0, 500);
  });
  return evt;
}
