import { appendAuditLog, getNamedSecret, getState } from '../state/store';
import { extensionNotInstalledAnswer, isExtensionEnabled } from '../core/extensions';

/** Ú13: Home Assistant REST + Pure-Node TCP MQTT Publish */
export interface HomeAssistantState {
  entity_id: string;
  state: string;
  attributes?: Record<string, unknown>;
}

function auditHomeAssistant(mode: string, ok: boolean, detail: string, entityId?: string): void {
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'smart_home',
    sourceAgentName: 'Home Assistant',
    message: `smart_home ${mode}: ${ok ? 'OK' : 'SIKERTELEN'}${entityId ? `, entitás: ${entityId}` : ''} — ${detail}`,
    verifiedExecution: true,
    metadata: { tool: 'smart_home', mode, ok, ...(entityId ? { entityId } : {}) },
  });
}

/**
 * HA base URL must be a private LAN target: the long-lived token is sent
 * as a Bearer header, so a public/arbitrary URL must never receive it
 * (P8, 0.7.4 audit). Returns the normalized base or an error message.
 */
export function validateHomeAssistantUrl(raw: string): { base: string } | { error: string } {
  let url: URL;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    return { error: 'Home Assistant URL érvénytelen.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { error: 'Home Assistant URL csak http/https lehet.' };
  }
  if (url.username || url.password) {
    return { error: 'Home Assistant URL nem tartalmazhat hitelesítő adatot.' };
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const metadata = [
    'metadata.google.internal',
    'metadata.goog',
    '169.254.169.254',
    '100.100.100.200',
  ];
  let allowed = false;
  if (metadata.includes(host)) {
    allowed = false;
  } else if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    allowed =
      a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  } else if (host.includes(':')) {
    const v6 = host.split('%')[0];
    allowed = v6 === '::1' || /^(fc|fd)[0-9a-f]{2}:/.test(v6) || /^fe[89ab][0-9a-f]:/.test(v6);
  } else {
    allowed =
      host === 'localhost' ||
      !host.includes('.') ||
      host.endsWith('.local') ||
      host.endsWith('.lan') ||
      host.endsWith('.home') ||
      host.endsWith('.home.arpa') ||
      host.endsWith('.internal');
  }
  if (!allowed) {
    return {
      error: `Home Assistant URL csak privát LAN cím lehet (a token nem megy publikus címre): ${host}`,
    };
  }
  const path = url.pathname.replace(/\/+$/, '');
  return { base: `${url.origin}${path === '/' ? '' : path}` };
}

const HA_ENTITY_ID_RE = /^[a-z][a-z0-9_]*\.[a-z0-9_]+$/;
/** Services that legitimately take no entity target. */
const HA_NO_ENTITY_SERVICES = new Set([
  'hassio.backup_full',
  'hassio.backup_partial',
  'hassio.host_reboot',
  'homeassistant.restart',
  'homeassistant.stop',
  'persistent_notification.create',
]);

/**
 * Executor-level guard (critical, 0.7.4): switching/targeting services
 * require exactly one named entity_id. Empty/all/list/area/device/label
 * targeting is refused here even if a caller (LLM tool, route, workflow)
 * asks for it, so "turn on all switches" can never reach Home Assistant
 * as an untargeted homeassistant.turn_on again.
 */
export function validateHomeAssistantServiceCall(
  domain: string,
  service: string,
  entityId: string,
  data?: Record<string, unknown>
): string | null {
  const d = String(domain || '')
    .trim()
    .toLowerCase();
  const svc = String(service || '')
    .trim()
    .toLowerCase();
  const entity = String(entityId || '')
    .trim()
    .toLowerCase();
  if (!/^[a-z][a-z0-9_]*$/.test(d) || !/^[a-z][a-z0-9_]*$/.test(svc)) {
    return 'Érvénytelen Home Assistant domain/service név.';
  }
  if (data) {
    for (const key of ['area_id', 'device_id', 'label_id', 'floor_id']) {
      if (data[key] !== undefined && data[key] !== null && data[key] !== '') {
        return `Tömeges Home Assistant célzás (${key}) nem engedélyezett; egyetlen megnevezett entity_id kell.`;
      }
    }
    if (data.entity_id !== undefined) {
      if (typeof data.entity_id !== 'string' || data.entity_id.trim().toLowerCase() !== entity) {
        return 'A data.entity_id csak ugyanaz az egyetlen megnevezett entitás lehet.';
      }
    }
  }
  if (HA_NO_ENTITY_SERVICES.has(`${d}.${svc}`)) {
    if (entity) return `A(z) ${d}.${svc} service nem vesz entitáscélt.`;
    return null;
  }
  if (!entity || entity === 'all' || entity === '*' || entity.includes(',')) {
    return 'Home Assistant kapcsolás csak egyetlen megnevezett entitásra engedélyezett (entity_id kötelező); tömeges/üres célzást nem hajtok végre.';
  }
  if (!HA_ENTITY_ID_RE.test(entity)) {
    return `Érvénytelen entity_id: ${entity}. Pontos formátum kell, pl. switch.konyha.`;
  }
  return null;
}

/**
 * Full entity list grouped by domain. Domain counts always cover the whole
 * set and sum to the total; only the detailed listing may be capped, and
 * then the truncation is stated honestly ("első X a(z) N entitásból").
 */
export function formatHomeAssistantStates(states: HomeAssistantState[], maxListed = 80): string {
  const total = states.length;
  const byDomain = new Map<string, HomeAssistantState[]>();
  for (const st of states) {
    const domain = String(st.entity_id || '').split('.')[0] || 'ismeretlen';
    const list = byDomain.get(domain) || [];
    list.push(st);
    byDomain.set(domain, list);
  }
  const domains = [...byDomain.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const lines: string[] = [`Home Assistant entitások: összesen ${total} entitás.`];
  lines.push(
    `Típusonként: ${domains.map(([d, list]) => `${d} ${list.length}`).join(', ')} (összesen ${total}).`
  );
  if (!byDomain.has('light') && !byDomain.has('switch')) {
    lines.push('A teljes listában nincs light/switch entitás.');
  }
  let listed = 0;
  for (const [domain, list] of domains) {
    if (listed >= maxListed) break;
    lines.push(`${domain} (${list.length}):`);
    for (const st of list) {
      if (listed >= maxListed) break;
      const friendly = String(st.attributes?.friendly_name || '').trim();
      lines.push(`- ${st.entity_id}: ${st.state}${friendly ? ` (${friendly})` : ''}`);
      listed += 1;
    }
  }
  if (listed < total) {
    lines.push(
      `Részletes lista vágva: az első ${listed} a(z) ${total} entitásból; a típusonkénti darabszám a teljes listára vonatkozik.`
    );
  }
  return lines.join('\n');
}

/**
 * Counts only, no entity list: a "hány szenzor/kapcsoló/lámpa van?"
 * question must not dump 80 entities with personal friendly names
 * (90-round test). sensor/switch/light are always named, even at 0.
 */
export function formatHomeAssistantCounts(states: HomeAssistantState[]): string {
  const byDomain = new Map<string, number>();
  for (const st of states) {
    const domain = String(st.entity_id || '').split('.')[0] || 'ismeretlen';
    byDomain.set(domain, (byDomain.get(domain) || 0) + 1);
  }
  const total = states.length;
  const named = ['sensor', 'switch', 'light'].map((d) => `${d} ${byDomain.get(d) || 0}`).join(', ');
  const rest = [...byDomain.entries()]
    .filter(([d]) => !['sensor', 'switch', 'light'].includes(d))
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([d, n]) => `${d} ${n}`)
    .join(', ');
  return `Home Assistant entitások darabszáma: összesen ${total} entitás (${named}${rest ? `; további típusok: ${rest}` : ''}). Csak darabszámot adtam, entitáslistát nem.`;
}

/**
 * Named entity answer: only the requested entity_ids (found or honestly
 * missing), plus real backup sensors for a combined backup ask. Never
 * dumps the full list and never invents a state (v0.7.3).
 */
export function formatHomeAssistantEntityAnswer(
  states: HomeAssistantState[],
  entityIds: string[],
  includeBackup: boolean
): { ok: boolean; text: string } {
  const lines: string[] = [];
  let allFound = entityIds.length > 0;
  for (const entityId of entityIds) {
    const found = states.find((st) => st.entity_id.toLowerCase() === entityId);
    if (!found) {
      allFound = false;
      lines.push(
        `A(z) ${entityId} entitás nem található a Home Assistant ${states.length} entitása között; állapotot nem találok ki hozzá. Kérd az entitáslistát a pontos entity_id-ért.`
      );
      continue;
    }
    const friendly = String(found.attributes?.friendly_name || '').trim();
    const unit = String(found.attributes?.unit_of_measurement || '').trim();
    lines.push(
      `${found.entity_id}${friendly ? ` (${friendly})` : ''}: ${found.state}${unit ? ` ${unit}` : ''}`
    );
  }
  if (includeBackup) {
    const backupSensors = states.filter((st) =>
      /^sensor\.backup_/.test(st.entity_id.toLowerCase())
    );
    if (backupSensors.length === 0) {
      lines.push('Home Assistant mentés szenzor nem található, mentési állapotot nem találok ki.');
    } else {
      for (const st of backupSensors) {
        const friendly = String(st.attributes?.friendly_name || '').trim();
        lines.push(`Mentés: ${st.entity_id}${friendly ? ` (${friendly})` : ''}: ${st.state}`);
      }
    }
  }
  return { ok: allFound, text: lines.join('\n') };
}

export async function queryHomeAssistantStates(fetchImpl: typeof fetch = fetch): Promise<{
  ok: boolean;
  states: HomeAssistantState[];
  totalCount: number;
  error?: string;
}> {
  const s = getState().settings;
  if (!isExtensionEnabled(s, 'home-assistant')) {
    const error = extensionNotInstalledAnswer('home-assistant');
    auditHomeAssistant('ha_states', false, error);
    return { ok: false, states: [], totalCount: 0, error };
  }
  const token = getNamedSecret('home_assistant_token');
  if (!s.homeAssistantUrl?.trim() || !token) {
    auditHomeAssistant('ha_states', false, 'Home Assistant URL vagy token nincs megadva');
    return {
      ok: false,
      states: [],
      totalCount: 0,
      error: 'Home Assistant URL vagy Long-Lived Token nincs megadva.',
    };
  }
  const checked = validateHomeAssistantUrl(s.homeAssistantUrl);
  if ('error' in checked) {
    auditHomeAssistant('ha_states', false, checked.error);
    return { ok: false, states: [], totalCount: 0, error: checked.error };
  }
  try {
    const base = checked.base;
    const res = await fetchImpl(`${base}/api/states`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      auditHomeAssistant('ha_states', false, `HTTP ${res.status}`);
      return { ok: false, states: [], totalCount: 0, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as HomeAssistantState[];
    const states = Array.isArray(data) ? data : [];
    auditHomeAssistant('ha_states', true, `${states.length} entitás lekérdezve`);
    return { ok: true, states, totalCount: states.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    auditHomeAssistant('ha_states', false, message.slice(0, 160));
    return { ok: false, states: [], totalCount: 0, error: message };
  }
}

export function homeAssistantServiceTimeoutMs(domain: string, service: string): number {
  const key = `${domain.trim().toLowerCase()}.${service.trim().toLowerCase()}`;
  // Backup and restart calls legitimately run for minutes; a 5s timeout
  // aborted them and hid the real outcome (2026-12-16 HA backup test).
  if (
    key === 'hassio.backup_full' ||
    key === 'hassio.backup_partial' ||
    key === 'homeassistant.restart' ||
    key === 'hassio.host_reboot'
  ) {
    return 600_000;
  }
  return 15_000;
}

export function buildHomeAssistantServicePayload(
  entityId: string,
  data?: Record<string, unknown>
): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...(data || {}) };
  const cleanEntityId = String(entityId || '').trim();
  // Never send an empty entity_id: HA rejects it with HTTP 400 even for
  // services that take no entity at all (e.g. hassio.backup_full).
  if (cleanEntityId) payload.entity_id = cleanEntityId;
  return payload;
}

export async function callHomeAssistantService(
  domain: string,
  service: string,
  entityId: string,
  fetchImpl: typeof fetch = fetch,
  data?: Record<string, unknown>
): Promise<{ ok: boolean; message: string }> {
  const cleanDomain = String(domain || '')
    .trim()
    .toLowerCase();
  const cleanService = String(service || '')
    .trim()
    .toLowerCase();
  const cleanEntityId = String(entityId || '')
    .trim()
    .toLowerCase();
  // There is no backup.create service in Home Assistant; suggesting or
  // calling it only produces a confusing failure. Name the real service.
  if (cleanDomain === 'backup' && cleanService === 'create') {
    const message =
      'A backup.create service nem létezik a Home Assistantban; teljes mentéshez a hassio.backup_full, részlegeshez a hassio.backup_partial service való.';
    auditHomeAssistant('ha_service', false, message, cleanEntityId || undefined);
    return { ok: false, message };
  }
  const invalid = validateHomeAssistantServiceCall(cleanDomain, cleanService, cleanEntityId, data);
  if (invalid) {
    auditHomeAssistant('ha_service', false, invalid, cleanEntityId || undefined);
    return { ok: false, message: invalid };
  }
  const s = getState().settings;
  if (!isExtensionEnabled(s, 'home-assistant')) {
    const message = extensionNotInstalledAnswer('home-assistant');
    auditHomeAssistant('ha_service', false, message, cleanEntityId || undefined);
    return { ok: false, message };
  }
  const token = getNamedSecret('home_assistant_token');
  if (!s.homeAssistantUrl?.trim() || !token) {
    auditHomeAssistant(
      'ha_service',
      false,
      `${cleanDomain}.${cleanService}, nincs konfigurálva`,
      cleanEntityId || undefined
    );
    return { ok: false, message: 'Home Assistant nincs konfigurálva.' };
  }
  const checked = validateHomeAssistantUrl(s.homeAssistantUrl);
  if ('error' in checked) {
    auditHomeAssistant('ha_service', false, checked.error, cleanEntityId || undefined);
    return { ok: false, message: checked.error };
  }
  try {
    const base = checked.base;
    const res = await fetchImpl(
      `${base}/api/services/${encodeURIComponent(cleanDomain)}/${encodeURIComponent(cleanService)}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(buildHomeAssistantServicePayload(cleanEntityId, data)),
        signal: AbortSignal.timeout(homeAssistantServiceTimeoutMs(cleanDomain, cleanService)),
      }
    );
    auditHomeAssistant(
      'ha_service',
      res.ok,
      res.ok
        ? `${cleanDomain}.${cleanService} végrehajtva`
        : `${cleanDomain}.${cleanService} HTTP ${res.status}`,
      cleanEntityId || undefined
    );
    return {
      ok: res.ok,
      message: res.ok
        ? `Home Assistant ${cleanDomain}.${cleanService}${cleanEntityId ? ` -> ${cleanEntityId}` : ''} OK`
        : `HTTP ${res.status}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    auditHomeAssistant(
      'ha_service',
      false,
      `${cleanDomain}.${cleanService} ${message.slice(0, 120)}`,
      cleanEntityId || undefined
    );
    return { ok: false, message };
  }
}
