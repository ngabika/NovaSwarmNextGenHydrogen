import crypto from 'node:crypto';
import type {
  CaldavEventRecord,
  DnsFilterStats,
  ImmichAssetItem,
  IntegrationEndpointConfig,
  IntegrationKind,
  MediaServerSession,
  MonitoringMetricTarget,
  MqttTopicMessage,
  MqttTriggerBinding,
  PaperlessDocItem,
  WebdavFileItem,
  ZigbeeDeviceItem,
} from '../../shared/types';
import { maskPersonalDataForExport } from '../office/documentOfficeSuite';
import { evaluateOutboundAgentUrl } from '../security/defensiveSuite';
import { validateSafeOutboundUrlAsync } from '../security/egressAndCrypto';
import {
  appendAuditLog,
  createApprovalRequest,
  getNamedSecret,
  getState,
  hasNamedSecret,
  setNamedSecret,
  updateState,
} from '../state/store';

function getSecretKey(kind: IntegrationKind, id: string): string {
  return `integ_${kind}_${id}`;
}

export async function upsertIntegrationEndpoint(input: {
  id?: string;
  kind: IntegrationKind;
  name: string;
  baseUrl: string;
  username?: string;
  secret?: string;
  readOnlyDefault?: boolean;
  enabled?: boolean;
}): Promise<IntegrationEndpointConfig> {
  const name = (input.name || '').trim();
  const baseUrl = (input.baseUrl || '').trim().replace(/\/+$/, '');
  if (!name || !baseUrl) throw new Error('Integráció neve és alap URL címe kötelező.');

  const ssrf = await validateSafeOutboundUrlAsync(baseUrl);
  if (!ssrf.ok) {
    throw new Error(ssrf.reason || 'SSRF védelem blokkolta a megadott URL címet.');
  }

  const id = input.id || `int-${crypto.randomUUID().slice(0, 8)}`;
  const vaultSecretKey = getSecretKey(input.kind, id);
  if (input.secret && input.secret.trim()) {
    setNamedSecret(vaultSecretKey, input.secret.trim());
  }

  const ep: IntegrationEndpointConfig = {
    id,
    kind: input.kind,
    name,
    baseUrl,
    username: input.username?.trim() || undefined,
    vaultSecretKey,
    hasSecret: hasNamedSecret(vaultSecretKey),
    readOnlyDefault: input.readOnlyDefault !== false,
    enabled: input.enabled !== false,
    lastStatus: 'unconfigured',
    updatedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.integrationEndpoints = [
      ep,
      ...(st.integrationEndpoints || []).filter((x) => x.id !== id),
    ].slice(0, 40);
  });
  return ep;
}

function findEndpoint(
  kind: IntegrationKind,
  endpointId?: string
): IntegrationEndpointConfig | undefined {
  const list = getState().integrationEndpoints || [];
  if (endpointId) return list.find((e) => e.id === endpointId && e.kind === kind);
  return list.find((e) => e.kind === kind && e.enabled);
}

async function safeIntegrationRequest(
  endpoint: IntegrationEndpointConfig | undefined,
  suffix: string,
  init: {
    method?: string;
    body?: string;
    authStyle?: 'bearer' | 'basic' | 'token' | 'x-api-key';
    headers?: Record<string, string>;
  } = {},
  fetchImpl: typeof fetch = fetch
): Promise<{
  ok: boolean;
  offlineFallback: boolean;
  status: number;
  text: string;
  reason?: string;
}> {
  if (!endpoint) {
    return {
      ok: false,
      offlineFallback: true,
      status: 0,
      text: '',
      reason: 'Nincs még konfigurált végpont.',
    };
  }
  const targetUrl = `${endpoint.baseUrl}${suffix.startsWith('/') ? suffix : `/${suffix}`}`;
  const ssrf = await validateSafeOutboundUrlAsync(targetUrl);
  if (!ssrf.ok) {
    updateState((st) => {
      const target = (st.integrationEndpoints || []).find((e) => e.id === endpoint.id);
      if (target) {
        target.lastStatus = 'ssrf_blocked';
        target.lastNote = ssrf.reason;
        target.lastCheckedAt = new Date().toISOString();
      }
    });
    return { ok: false, offlineFallback: true, status: 403, text: '', reason: ssrf.reason };
  }

  const allow = evaluateOutboundAgentUrl(targetUrl);
  if (!allow.allowed) {
    return { ok: false, offlineFallback: true, status: 403, text: '', reason: allow.reason };
  }

  const secret = getNamedSecret(endpoint.vaultSecretKey);
  const headers: Record<string, string> = { ...(init.headers || {}) };
  if (secret) {
    if (init.authStyle === 'basic') {
      headers.Authorization = `Basic ${Buffer.from(`${endpoint.username || 'admin'}:${secret}`, 'utf8').toString('base64')}`;
    } else if (init.authStyle === 'token') {
      headers.Authorization = `Token ${secret}`;
    } else if (init.authStyle === 'x-api-key') {
      headers['x-api-key'] = secret;
    } else {
      headers.Authorization = `Bearer ${secret}`;
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    getState().settings.integrationsDefaultTimeoutMs || 4500
  );
  try {
    const res = await fetchImpl(targetUrl, {
      method: init.method || 'GET',
      headers,
      body: init.body,
      signal: controller.signal,
    });
    const text = await res.text();
    updateState((st) => {
      const target = (st.integrationEndpoints || []).find((e) => e.id === endpoint.id);
      if (target) {
        target.lastStatus = res.ok ? 'connected' : 'offline_fallback';
        target.lastCheckedAt = new Date().toISOString();
        target.lastNote = `HTTP ${res.status}`;
      }
    });
    return { ok: res.ok, offlineFallback: !res.ok, status: res.status, text };
  } catch (err) {
    updateState((st) => {
      const target = (st.integrationEndpoints || []).find((e) => e.id === endpoint.id);
      if (target) {
        target.lastStatus = 'offline_fallback';
        target.lastCheckedAt = new Date().toISOString();
        target.lastNote = err instanceof Error ? err.message : String(err);
      }
    });
    return {
      ok: false,
      offlineFallback: true,
      status: 0,
      text: '',
      reason: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// F221: Home Assistant mélyebb integráció (entitás szűrés + őrzött szervizhívás)
// ============================================================================
export async function listHomeAssistantEntities(
  input: { endpointId?: string; domainFilter?: string; search?: string } = {},
  fetchImpl: typeof fetch = fetch
): Promise<{
  offlineFallback: boolean;
  entities: Array<{ entity_id: string; state: string; friendly_name: string; domain: string }>;
}> {
  const ep = findEndpoint('home_assistant', input.endpointId);
  const res = await safeIntegrationRequest(ep, '/api/states', { authStyle: 'bearer' }, fetchImpl);
  let rawList: Array<{
    entity_id: string;
    state: string;
    attributes?: { friendly_name?: string };
  }> = [];

  if (res.ok && res.text) {
    try {
      const parsed = JSON.parse(res.text) as unknown;
      if (Array.isArray(parsed)) rawList = parsed;
    } catch {
      rawList = [];
    }
  } else {
    rawList = (getState().smartHomeDevices || [])
      .filter((d) => d.kind === 'home_assistant')
      .map((e) => ({
        entity_id: e.entityOrTopic,
        state: e.lastState || 'unknown',
        attributes: { friendly_name: e.name },
      }));
  }

  const dom = (input.domainFilter || '').trim().toLowerCase();
  const q = (input.search || '').trim().toLowerCase();
  const entities = rawList
    .filter((e) => typeof e.entity_id === 'string')
    .map((e) => ({
      entity_id: e.entity_id,
      state: String(e.state ?? 'unknown'),
      friendly_name: e.attributes?.friendly_name || e.entity_id,
      domain: e.entity_id.split('.')[0] || 'unknown',
    }))
    .filter(
      (e) =>
        (!dom || e.domain === dom) &&
        (!q || e.entity_id.toLowerCase().includes(q) || e.friendly_name.toLowerCase().includes(q))
    );

  return { offlineFallback: res.offlineFallback, entities };
}

export async function callHomeAssistantServiceGuarded(
  input: {
    endpointId?: string;
    domain: string;
    service: string;
    entityId: string;
    dryRun?: boolean;
  },
  fetchImpl: typeof fetch = fetch
): Promise<{ executed: boolean; dryRun: boolean; approvalRequired?: boolean; message: string }> {
  const domain = (input.domain || '').trim();
  const service = (input.service || '').trim();
  const entityId = (input.entityId || '').trim();
  if (!domain || !service || !entityId)
    throw new Error('HA domain, service és entityId megadása kötelező.');

  const dryRun = input.dryRun !== false;
  const state = getState();
  const ep = findEndpoint('home_assistant', input.endpointId);

  if (dryRun) {
    return {
      executed: false,
      dryRun: true,
      message: `Dry-run szimuláció: ${domain}.${service} -> ${entityId}`,
    };
  }

  if (state.settings.integrationsWriteEnabled !== true || ep?.readOnlyDefault) {
    const req = createApprovalRequest({
      type: 'systemd_control',
      title: `HA szervizhívás jóváhagyás: ${domain}.${service}`,
      commandOrTarget: `ha:${domain}.${service}:${entityId}`,
      requestedBy: 'integrations-hub',
      impactSummary: `Cél entitás: ${entityId}`,
    });
    return {
      executed: false,
      dryRun: false,
      approvalRequired: true,
      message: `Írási védelem aktív: jóváhagyási kérelem (${req.id}) létrejött.`,
    };
  }

  const res = await safeIntegrationRequest(
    ep,
    `/api/services/${encodeURIComponent(domain)}/${encodeURIComponent(service)}`,
    {
      method: 'POST',
      authStyle: 'bearer',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity_id: entityId }),
    },
    fetchImpl
  );
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'integrations-hub',
    sourceAgentName: 'Home Assistant',
    message: `HA szerviz (${domain}.${service} -> ${entityId}): ${res.ok ? 'SIKER' : 'OFFLINE/HIBA'}`,
  });
  return {
    executed: res.ok,
    dryRun: false,
    message: res.ok
      ? `Végrehajtva: ${domain}.${service} -> ${entityId}`
      : res.reason || 'Home Assistant nem elérhető.',
  };
}

// ============================================================================
// F222: MQTT téma-böngésző (+ / # wildcard matcher) és szabály-trigger
// ============================================================================
export function matchMqttTopicPattern(pattern: string, topic: string): boolean {
  const pParts = String(pattern ?? '').split('/');
  const tParts = String(topic ?? '').split('/');
  for (let i = 0; i < pParts.length; i++) {
    const p = pParts[i];
    if (p === '#') return i === pParts.length - 1;
    if (i >= tParts.length) return false;
    if (p !== '+' && p !== tParts[i]) return false;
  }
  return pParts.length === tParts.length;
}

export function ingestMqttTopicMessage(input: {
  topic: string;
  payload: string;
  qos?: 0 | 1 | 2;
  retained?: boolean;
}): { message: MqttTopicMessage; triggeredBindings: MqttTriggerBinding[] } {
  const topic = (input.topic || '').trim();
  if (!topic) throw new Error('MQTT téma megadása kötelező.');

  const msg: MqttTopicMessage = {
    id: `mqtt-${crypto.randomUUID().slice(0, 8)}`,
    topic,
    payload: String(input.payload ?? ''),
    qos: input.qos ?? 0,
    retained: Boolean(input.retained),
    untrustedExternal: true,
    receivedAt: new Date().toISOString(),
  };

  const triggeredBindings: MqttTriggerBinding[] = [];
  updateState((st) => {
    st.mqttMessages = [msg, ...(st.mqttMessages || [])].slice(0, 80);
    for (const b of st.mqttTriggerBindings || []) {
      if (!b.enabled) continue;
      if (matchMqttTopicPattern(b.topicPattern, topic)) {
        if (
          !b.payloadContains ||
          msg.payload.toLowerCase().includes(b.payloadContains.toLowerCase())
        ) {
          b.triggeredCount += 1;
          b.lastTriggeredAt = msg.receivedAt;
          triggeredBindings.push(b);
        }
      }
    }
  });

  if (triggeredBindings.length > 0) {
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'mqtt-trigger',
      sourceAgentName: 'MQTT Trigger',
      message: `MQTT trigger aktiválva (${topic}): ${triggeredBindings.map((b) => b.name).join(', ')}`,
    });
  }
  return { message: msg, triggeredBindings };
}

export function upsertMqttTriggerBinding(input: {
  id?: string;
  name: string;
  topicPattern: string;
  payloadContains?: string;
  targetRuleName: string;
}): MqttTriggerBinding {
  const name = (input.name || '').trim();
  const topicPattern = (input.topicPattern || '').trim();
  if (!name || !topicPattern) throw new Error('Trigger neve és MQTT téma-minta kötelező.');

  const binding: MqttTriggerBinding = {
    id: input.id || `mtrig-${crypto.randomUUID().slice(0, 8)}`,
    name,
    topicPattern,
    payloadContains: input.payloadContains?.trim() || undefined,
    targetRuleName: (input.targetRuleName || 'Automatikus szabály').trim(),
    enabled: true,
    triggeredCount: 0,
  };
  updateState((st) => {
    st.mqttTriggerBindings = [
      binding,
      ...(st.mqttTriggerBindings || []).filter((x) => x.id !== binding.id),
    ].slice(0, 30);
  });
  return binding;
}

// ============================================================================
// F223: Zigbee2MQTT / Z-Wave átjáró integráció
// ============================================================================
export async function syncOrListZigbeeDevices(
  endpointId?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ offlineFallback: boolean; devices: ZigbeeDeviceItem[] }> {
  const ep = findEndpoint('zigbee2mqtt', endpointId);
  const res = await safeIntegrationRequest(ep, '/api/devices', { authStyle: 'bearer' }, fetchImpl);
  if (res.ok && res.text) {
    try {
      const parsed = JSON.parse(res.text) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed)) {
        const mapped: ZigbeeDeviceItem[] = parsed.slice(0, 60).map((d, idx) => ({
          id: String(d.ieee_address || `zb-${idx}`),
          ieeeAddress: String(d.ieee_address || `0x00158d000${idx}`),
          friendlyName: String(d.friendly_name || `Zigbee #${idx + 1}`),
          model: String(d.model_id || d.definition || 'Sensor'),
          lqi: Number(d.lqi ?? 180),
          batteryPct: Number.isFinite(Number(d.battery)) ? Number(d.battery) : undefined,
          firmwareVersion: d.software_build_id ? String(d.software_build_id) : undefined,
          available: d.disabled !== true,
          lastSeenAt: new Date().toISOString(),
        }));
        updateState((st) => {
          st.zigbeeDevices = mapped;
        });
        return { offlineFallback: false, devices: mapped };
      }
    } catch {
      // fall back to state
    }
  }
  return { offlineFallback: res.offlineFallback, devices: getState().zigbeeDevices || [] };
}

export async function requestZigbeePermitJoin(
  input: { endpointId?: string; seconds: number; dryRun?: boolean },
  fetchImpl: typeof fetch = fetch
): Promise<{ allowed: boolean; seconds: number; dryRun: boolean; message: string }> {
  const seconds = Math.round(Number(input.seconds));
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 254) {
    throw new Error(
      'Biztonsági időkorlát: a Zigbee permit_join kizárólag 1–254 másodperc között engedélyezett.'
    );
  }
  const dryRun = input.dryRun !== false;
  if (dryRun) {
    return {
      allowed: true,
      seconds,
      dryRun: true,
      message: `Dry-run: Zigbee párosítás ${seconds} mp időablakkal.`,
    };
  }
  if (getState().settings.integrationsWriteEnabled !== true) {
    return {
      allowed: false,
      seconds,
      dryRun: false,
      message:
        'Írási védelem aktív (integrationsWriteEnabled=false): engedélyezd a Beállításokban vagy használj dry-runt.',
    };
  }
  const ep = findEndpoint('zigbee2mqtt', input.endpointId);
  const res = await safeIntegrationRequest(
    ep,
    '/api/permit_join',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: true, time: seconds }),
    },
    fetchImpl
  );
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'zigbee-gateway',
    sourceAgentName: 'Zigbee2MQTT',
    message: `Zigbee permit_join (${seconds}s) elindítva.`,
  });
  return {
    allowed: true,
    seconds,
    dryRun: false,
    message: res.ok
      ? `Zigbee párosítás aktív ${seconds} másodpercig.`
      : `Lokálisan naplózva (átjáró offline: ${res.reason || 'n/a'}).`,
  };
}

// ============================================================================
// F224: Naptár ICS / CalDAV (OAuth nélkül — Basic Vault vagy .ics feed)
// ============================================================================
export function parseIcsEvents(icsText: string, sourceName = 'ICS'): CaldavEventRecord[] {
  const unfolded = String(icsText ?? '').replace(/\r?\n[ \t]/g, '');
  const events: CaldavEventRecord[] = [];
  const blockRe = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(unfolded)) !== null) {
    const block = m[1];
    const getProp = (key: string) => {
      const pm = block.match(new RegExp(`^${key}(?:;[^:]*)?:(.*)$`, 'im'));
      return pm ? pm[1].trim() : '';
    };
    const uid = getProp('UID') || `ics-${crypto.randomUUID().slice(0, 8)}`;
    const summary = getProp('SUMMARY') || 'Névtelen esemény';
    const startsAt = getProp('DTSTART') || new Date().toISOString();
    const endsAt = getProp('DTEND') || undefined;
    const location = getProp('LOCATION') || undefined;
    events.push({
      id: `cal-${crypto.randomUUID().slice(0, 8)}`,
      uid,
      summary,
      startsAt,
      endsAt,
      location,
      sourceName,
      untrustedExternal: true,
    });
  }
  return events;
}

export async function syncCaldavOrIcsFeed(
  input: { endpointId?: string; icsText?: string; sourceName?: string },
  fetchImpl: typeof fetch = fetch
): Promise<{ offlineFallback: boolean; events: CaldavEventRecord[] }> {
  if (input.icsText && input.icsText.trim()) {
    const parsed = parseIcsEvents(input.icsText, input.sourceName || 'Helyi ICS');
    updateState((st) => {
      st.caldavEvents = [...parsed, ...(st.caldavEvents || [])].slice(0, 80);
    });
    return { offlineFallback: false, events: parsed };
  }
  const ep = findEndpoint('caldav_ics', input.endpointId);
  const res = await safeIntegrationRequest(ep, '', { authStyle: 'basic' }, fetchImpl);
  if (res.ok && res.text.includes('BEGIN:VEVENT')) {
    const parsed = parseIcsEvents(res.text, ep?.name || 'CalDAV');
    updateState((st) => {
      st.caldavEvents = parsed.slice(0, 80);
    });
    return { offlineFallback: false, events: parsed };
  }
  return { offlineFallback: res.offlineFallback, events: getState().caldavEvents || [] };
}

// ============================================================================
// F225: Nextcloud / WebDAV fájlok (PROPFIND XML parser + path guard)
// ============================================================================
export function parseWebdavPropfindXml(xmlText: string): WebdavFileItem[] {
  const cleaned = String(xmlText ?? '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const items: WebdavFileItem[] = [];
  const respRe = /<(?:\w+:)?response\b[^>]*>([\s\S]*?)<\/(?:\w+:)?response>/gi;
  let m: RegExpExecArray | null;
  while ((m = respRe.exec(cleaned)) !== null) {
    const block = m[1];
    const href =
      block.match(/<(?:\w+:)?href\b[^>]*>([\s\S]*?)<\/(?:\w+:)?href>/i)?.[1]?.trim() || '';
    const displayName =
      block
        .match(/<(?:\w+:)?displayname\b[^>]*>([\s\S]*?)<\/(?:\w+:)?displayname>/i)?.[1]
        ?.trim() ||
      href.split('/').filter(Boolean).pop() ||
      '/';
    const sizeStr =
      block.match(/<(?:\w+:)?getcontentlength\b[^>]*>(\d+)<\/(?:\w+:)?getcontentlength>/i)?.[1] ||
      '0';
    const contentType =
      block
        .match(/<(?:\w+:)?getcontenttype\b[^>]*>([\s\S]*?)<\/(?:\w+:)?getcontenttype>/i)?.[1]
        ?.trim() || 'application/octet-stream';
    const lastModified =
      block
        .match(/<(?:\w+:)?getlastmodified\b[^>]*>([\s\S]*?)<\/(?:\w+:)?getlastmodified>/i)?.[1]
        ?.trim() || undefined;
    const isCollection = /<(?:\w+:)?collection\s*\/?>/i.test(block);
    if (href) {
      items.push({
        id: `wd-${crypto.randomUUID().slice(0, 8)}`,
        path: href,
        displayName,
        sizeBytes: Number(sizeStr) || 0,
        contentType: isCollection ? 'inode/directory' : contentType,
        isCollection,
        lastModified,
      });
    }
  }
  return items;
}

export async function listWebdavFiles(
  input: { endpointId?: string; remotePath?: string; sampleXml?: string } = {},
  fetchImpl: typeof fetch = fetch
): Promise<{ offlineFallback: boolean; files: WebdavFileItem[] }> {
  const remotePath = (input.remotePath || '/').trim();
  if (remotePath.includes('..')) {
    throw new Error('Biztonsági hiba: szülő könyvtárra ugrás (..) WebDAV útvonalban tiltott.');
  }
  if (input.sampleXml && input.sampleXml.trim()) {
    const files = parseWebdavPropfindXml(input.sampleXml);
    updateState((st) => {
      st.webdavFiles = files.slice(0, 80);
    });
    return { offlineFallback: false, files };
  }
  const ep = findEndpoint('webdav_nextcloud', input.endpointId);
  const res = await safeIntegrationRequest(
    ep,
    remotePath,
    { method: 'PROPFIND', authStyle: 'basic', headers: { Depth: '1' } },
    fetchImpl
  );
  if (res.ok && res.text) {
    const files = parseWebdavPropfindXml(res.text);
    updateState((st) => {
      st.webdavFiles = files.slice(0, 80);
    });
    return { offlineFallback: false, files };
  }
  return { offlineFallback: res.offlineFallback, files: getState().webdavFiles || [] };
}

// ============================================================================
// F226: Immich / Photoprism fotókereső (Vault x-api-key + offline cache)
// ============================================================================
export async function searchImmichAssets(
  input: { endpointId?: string; query?: string; albumName?: string } = {},
  fetchImpl: typeof fetch = fetch
): Promise<{ offlineFallback: boolean; assets: ImmichAssetItem[] }> {
  const ep = findEndpoint('immich', input.endpointId);
  const q = (input.query || '').trim();
  const res = await safeIntegrationRequest(
    ep,
    '/api/search/metadata',
    {
      method: 'POST',
      authStyle: 'x-api-key',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, originalFileName: q || undefined }),
    },
    fetchImpl
  );

  if (res.ok && res.text) {
    try {
      const parsed = JSON.parse(res.text) as {
        assets?: { items?: Array<Record<string, unknown>> };
      };
      const items = parsed.assets?.items || [];
      const mapped: ImmichAssetItem[] = items.slice(0, 50).map((it, idx) => ({
        id: String(it.id || `imm-${idx}`),
        fileName: String(it.originalFileName || `asset_${idx}.jpg`),
        albumName: input.albumName || 'Immich',
        smartTags: Array.isArray(it.tags) ? it.tags.map(String) : [],
        takenAt: String(it.fileCreatedAt || new Date().toISOString()),
        assetType: it.type === 'VIDEO' ? 'video' : 'image',
      }));
      updateState((st) => {
        st.immichAssets = mapped;
      });
      return { offlineFallback: false, assets: mapped };
    } catch {
      // fall through
    }
  }

  const cached = (getState().immichAssets || []).filter(
    (a) =>
      (!q ||
        a.fileName.toLowerCase().includes(q.toLowerCase()) ||
        a.smartTags.some((t) => t.toLowerCase().includes(q.toLowerCase()))) &&
      (!input.albumName || a.albumName.toLowerCase().includes(input.albumName.toLowerCase()))
  );
  return { offlineFallback: res.offlineFallback, assets: cached };
}

// ============================================================================
// F227: Paperless-ngx integráció (OCR keresés + automatikus PII maszkolás)
// ============================================================================
export async function searchPaperlessDocuments(
  input: {
    endpointId?: string;
    query?: string;
    sampleDocs?: Array<{ title: string; correspondent: string; tags: string[]; content: string }>;
  } = {},
  fetchImpl: typeof fetch = fetch
): Promise<{ offlineFallback: boolean; documents: PaperlessDocItem[] }> {
  const q = (input.query || '').trim();
  if (input.sampleDocs && input.sampleDocs.length > 0) {
    const mapped: PaperlessDocItem[] = input.sampleDocs.map((d) => ({
      id: `pl-${crypto.randomUUID().slice(0, 8)}`,
      title: d.title,
      correspondent: d.correspondent || 'Ismeretlen',
      tags: d.tags || [],
      createdDate: new Date().toISOString().slice(0, 10),
      ocrExcerpt: d.content.slice(0, 280),
      piiRedactedExcerpt: maskPersonalDataForExport(d.content.slice(0, 280)).maskedText,
      untrustedExternal: true,
    }));
    updateState((st) => {
      st.paperlessDocs = [...mapped, ...(st.paperlessDocs || [])].slice(0, 60);
    });
    return { offlineFallback: false, documents: mapped };
  }

  const ep = findEndpoint('paperless_ngx', input.endpointId);
  const res = await safeIntegrationRequest(
    ep,
    `/api/documents/?query=${encodeURIComponent(q)}`,
    { authStyle: 'token' },
    fetchImpl
  );
  if (res.ok && res.text) {
    try {
      const parsed = JSON.parse(res.text) as { results?: Array<Record<string, unknown>> };
      const mapped: PaperlessDocItem[] = (parsed.results || []).slice(0, 40).map((d, idx) => {
        const excerpt = String(d.content || '').slice(0, 280);
        return {
          id: String(d.id || `pl-${idx}`),
          title: String(d.title || `Dokumentum #${idx + 1}`),
          correspondent: String(d.correspondent_name || d.correspondent || 'Partner'),
          tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
          createdDate: String(d.created_date || new Date().toISOString().slice(0, 10)),
          ocrExcerpt: excerpt,
          piiRedactedExcerpt: maskPersonalDataForExport(excerpt).maskedText,
          untrustedExternal: true,
        };
      });
      updateState((st) => {
        st.paperlessDocs = mapped;
      });
      return { offlineFallback: false, documents: mapped };
    } catch {
      // fall through
    }
  }

  const cached = (getState().paperlessDocs || []).filter(
    (d) =>
      !q ||
      d.title.toLowerCase().includes(q.toLowerCase()) ||
      d.correspondent.toLowerCase().includes(q.toLowerCase()) ||
      d.ocrExcerpt.toLowerCase().includes(q.toLowerCase())
  );
  return { offlineFallback: res.offlineFallback, documents: cached };
}

// ============================================================================
// F228: Plex / Jellyfin médiaszerver vezérlés
// ============================================================================
export async function listMediaServerSessions(
  endpointId?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ offlineFallback: boolean; sessions: MediaServerSession[] }> {
  const ep = findEndpoint('media_server', endpointId);
  const res = await safeIntegrationRequest(ep, '/Sessions', { authStyle: 'bearer' }, fetchImpl);
  if (res.ok && res.text) {
    try {
      const parsed = JSON.parse(res.text) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed)) {
        const mapped: MediaServerSession[] = parsed.slice(0, 20).map((s, idx) => ({
          id: String(s.Id || `ms-${idx}`),
          serverKind: ep?.name.toLowerCase().includes('plex') ? 'plex' : 'jellyfin',
          libraryName: String(
            (s.NowPlayingItem as Record<string, unknown> | undefined)?.Type || 'Média'
          ),
          itemTitle: String(
            (s.NowPlayingItem as Record<string, unknown> | undefined)?.Name || 'Lejátszás'
          ),
          userName: String(s.UserName || 'Felhasználó'),
          state: 'playing',
          progressPct: 0,
          updatedAt: new Date().toISOString(),
        }));
        updateState((st) => {
          st.mediaServerSessions = mapped;
        });
        return { offlineFallback: false, sessions: mapped };
      }
    } catch {
      // fallback
    }
  }
  return { offlineFallback: res.offlineFallback, sessions: getState().mediaServerSessions || [] };
}

export async function triggerMediaLibraryScan(
  input: { endpointId?: string; libraryName?: string; dryRun?: boolean },
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; dryRun: boolean; message: string }> {
  const dryRun = input.dryRun !== false;
  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      message: `Dry-run: "${input.libraryName || 'Összes'}" médiakönyvtár frissítés szimulálva.`,
    };
  }
  const ep = findEndpoint('media_server', input.endpointId);
  const res = await safeIntegrationRequest(
    ep,
    '/Library/Refresh',
    { method: 'POST', authStyle: 'bearer' },
    fetchImpl
  );
  return {
    ok: res.ok,
    dryRun: false,
    message: res.ok
      ? 'Médiakönyvtár szkennelés elindítva.'
      : `Szerver offline vagy nem konfigurált (${res.reason || 'n/a'}).`,
  };
}

// ============================================================================
// F229: Pi-hole / AdGuard Home DNS szűrés statisztika és vezérlés
// ============================================================================
export async function fetchDnsFilterStats(
  endpointId?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ offlineFallback: boolean; stats: DnsFilterStats }> {
  const ep = findEndpoint('dns_filter', endpointId);
  const res = await safeIntegrationRequest(ep, '/control/stats', { authStyle: 'basic' }, fetchImpl);
  if (res.ok && res.text) {
    try {
      const parsed = JSON.parse(res.text) as Record<string, unknown>;
      const total = Number(parsed.num_dns_queries ?? parsed.dns_queries_today ?? 0);
      const blocked = Number(parsed.num_blocked_filtering ?? parsed.ads_blocked_today ?? 0);
      const pct = total > 0 ? Number(((blocked / total) * 100).toFixed(2)) : 0;
      const stats: DnsFilterStats = {
        provider:
          ep?.name.toLowerCase().includes('pi-hole') || ep?.name.toLowerCase().includes('pihole')
            ? 'pihole'
            : 'adguard',
        totalQueries24h: total,
        blockedQueries24h: blocked,
        blockedPct: pct,
        protectionEnabled: true,
        pausedUntil: null,
        topBlockedDomains: [],
        updatedAt: new Date().toISOString(),
      };
      updateState((st) => {
        st.dnsFilterStats = stats;
      });
      return { offlineFallback: false, stats };
    } catch {
      // fall through
    }
  }
  return {
    offlineFallback: res.offlineFallback,
    stats: getState().dnsFilterStats || {
      provider: 'adguard',
      totalQueries24h: 0,
      blockedQueries24h: 0,
      blockedPct: 0,
      protectionEnabled: true,
      topBlockedDomains: [],
      updatedAt: new Date().toISOString(),
    },
  };
}

export async function pauseDnsFilterBlocking(
  input: { endpointId?: string; minutes: number; dryRun?: boolean },
  fetchImpl: typeof fetch = fetch
): Promise<{ stats: DnsFilterStats; message: string }> {
  const minutes = Math.max(1, Math.min(60, Math.round(Number(input.minutes || 5))));
  const pausedUntil = new Date(Date.now() + minutes * 60_000).toISOString();
  const dryRun = input.dryRun !== false;
  if (dryRun) {
    const current = (await fetchDnsFilterStats(input.endpointId, fetchImpl)).stats;
    return { stats: current, message: `Dry-run: DNS szűrés szüneteltetése ${minutes} percre.` };
  }

  const ep = findEndpoint('dns_filter', input.endpointId);
  await safeIntegrationRequest(
    ep,
    '/control/dns_config',
    {
      method: 'POST',
      authStyle: 'basic',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protection_enabled: false }),
    },
    fetchImpl
  );
  let nextStats = getState().dnsFilterStats!;
  updateState((st) => {
    st.dnsFilterStats = {
      ...(st.dnsFilterStats || {
        provider: 'adguard',
        totalQueries24h: 0,
        blockedQueries24h: 0,
        blockedPct: 0,
        topBlockedDomains: [],
      }),
      protectionEnabled: false,
      pausedUntil,
      updatedAt: new Date().toISOString(),
    };
    nextStats = st.dnsFilterStats;
  });
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'dns-filter',
    sourceAgentName: 'Pi-hole / AdGuard',
    message: `DNS szűrés szüneteltetve ${minutes} percre (${pausedUntil}-ig).`,
  });
  return { stats: nextStats, message: `DNS szűrés szüneteltetve ${minutes} percre.` };
}

// ============================================================================
// F230: Uptime Kuma / Grafana / Prometheus metrika- és riasztás-csatlakozó
// ============================================================================
export function parsePrometheusExposition(
  metricsText: string,
  limit = 40
): Array<{ name: string; labels: string; value: number }> {
  const out: Array<{ name: string; labels: string; value: number }> = [];
  for (const rawLine of String(metricsText ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(
      /^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|NaN|Inf|-Inf)/
    );
    if (!m) continue;
    const val = Number(m[3]);
    if (!Number.isFinite(val)) continue;
    out.push({ name: m[1], labels: m[2] || '', value: val });
    if (out.length >= limit) break;
  }
  return out;
}

export async function scrapeMonitoringTarget(
  input: {
    endpointId?: string;
    kind: MonitoringMetricTarget['kind'];
    name: string;
    endpointUrl: string;
    sampleMetricsText?: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<MonitoringMetricTarget> {
  const endpointUrl = (input.endpointUrl || '').trim();
  if (!endpointUrl) throw new Error('Monitoring végpont URL kötelező.');
  const ssrf = await validateSafeOutboundUrlAsync(endpointUrl);
  if (!ssrf.ok) throw new Error(ssrf.reason || 'SSRF védelem blokkolta a monitoring végpontot.');

  let parsedMetrics: Array<{ name: string; labels: string; value: number }> = [];
  let status: MonitoringMetricTarget['status'] = 'offline_fallback';

  if (input.sampleMetricsText && input.sampleMetricsText.trim()) {
    parsedMetrics = parsePrometheusExposition(input.sampleMetricsText);
    status = parsedMetrics.some((m) => m.name === 'up' && m.value === 0) ? 'degraded' : 'up';
  } else {
    const ep = findEndpoint('prometheus_monitoring', input.endpointId);
    const controller = new AbortController();
    const t = setTimeout(
      () => controller.abort(),
      getState().settings.integrationsDefaultTimeoutMs || 4500
    );
    try {
      const secret = ep ? getNamedSecret(ep.vaultSecretKey) : '';
      const res = await fetchImpl(endpointUrl, {
        headers: secret ? { Authorization: `Bearer ${secret}` } : undefined,
        signal: controller.signal,
      });
      const text = await res.text();
      if (res.ok) {
        if (input.kind === 'prometheus') {
          parsedMetrics = parsePrometheusExposition(text);
          status = parsedMetrics.some((m) => m.name === 'up' && m.value === 0) ? 'degraded' : 'up';
        } else {
          status = 'up';
          parsedMetrics = [{ name: `${input.kind}_http_ok`, labels: '', value: 1 }];
        }
      }
    } catch {
      status = 'offline_fallback';
    } finally {
      clearTimeout(t);
    }
  }

  const activeAlerts = parsedMetrics.filter(
    (m) => (m.name === 'up' && m.value === 0) || (/alert|error|down/i.test(m.name) && m.value > 0)
  ).length;

  const target: MonitoringMetricTarget = {
    id: `mon-${crypto.randomUUID().slice(0, 8)}`,
    kind: input.kind,
    name: (input.name || input.kind).trim(),
    endpointUrl,
    status,
    activeAlerts,
    parsedMetrics,
    lastScrapedAt: new Date().toISOString(),
  };
  updateState((st) => {
    st.monitoringTargets = [
      target,
      ...(st.monitoringTargets || []).filter((x) => x.endpointUrl !== target.endpointUrl),
    ].slice(0, 25);
  });
  return target;
}
