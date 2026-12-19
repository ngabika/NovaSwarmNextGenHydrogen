import { appendAuditLog, getNamedSecret, getState } from '../state/store';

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
  try {
    const base = s.homeAssistantUrl.trim().replace(/\/+$/, '');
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
  const cleanDomain = String(domain || '').trim();
  const cleanService = String(service || '').trim();
  const cleanEntityId = String(entityId || '').trim();
  // There is no backup.create service in Home Assistant; suggesting or
  // calling it only produces a confusing failure. Name the real service.
  if (cleanDomain === 'backup' && cleanService === 'create') {
    const message =
      'A backup.create service nem létezik a Home Assistantban; teljes mentéshez a hassio.backup_full, részlegeshez a hassio.backup_partial service való.';
    auditHomeAssistant('ha_service', false, message, cleanEntityId || undefined);
    return { ok: false, message };
  }
  const s = getState().settings;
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
  try {
    const base = s.homeAssistantUrl.trim().replace(/\/+$/, '');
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
