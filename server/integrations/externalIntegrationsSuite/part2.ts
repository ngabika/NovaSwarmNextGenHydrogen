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
} from '../../../shared/types';
import { validateSafeOutboundUrlAsync } from '../../security/egressAndCrypto';
import {
  appendAuditLog,
  createApprovalRequest,
  getNamedSecret,
  getState,
  hasNamedSecret,
  setNamedSecret,
  updateState,
} from '../../state/store';
import { findEndpoint, safeIntegrationRequest } from './part1';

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
