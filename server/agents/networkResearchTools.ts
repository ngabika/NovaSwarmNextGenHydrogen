import { type Agent } from '../../shared/types';
import { checkSslCertificate, executeSshProfileCommand } from '../infra/hostAdmin';
import { sendWakeOnLanPacket } from '../infra/networkAndCluster';
import { exploreDatabase } from '../infra/superAdmin';
import { createCalendarEventGuarded } from '../integrations/ecosystem';
import { formatForecastDays } from '../integrations/liveDataSuite';
import {
  executeApiStudioRequest,
  fetchOpenMeteoWeather,
  runDeepResearch,
} from '../power/universalSuite';
import { isForbiddenAgentControlPlaneUrl } from '../security/autonomyProfile';
import { evaluateOutboundAgentUrl } from '../security/defensiveSuite';
import { validateSafeOutboundUrl } from '../security/egressAndCrypto';
import { tagUntrustedContent } from '../security/totalAutonomy';
import { getState } from '../state/store';
import type { AgentToolContext, AgentToolResult } from './toolContext';

export async function handleNetworkResearchTool(
  ctx: AgentToolContext
): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'ssh_exec') {
    if (isSandboxed) throw new Error('Elszigetelt szálban az SSH flotta hívás tiltva.');
    const profileId = String(args.profileId || '').trim();
    const command = String(args.command || 'uptime').trim();
    const res = executeSshProfileCommand(profileId, command);
    return {
      step: {
        tool: 'ssh_exec',
        args: { profileId, command },
        ok: res.ok,
        sandboxed: false,
        outputPreview: res.output.slice(0, 180),
      },
      observation: res.output,
    };
  }

  /** Ú26: SSL Certificate Inspection */
  if (toolName === 'check_ssl') {
    const host = String(args.host || '').trim();
    const port = Number(args.port || 443);
    if (!host) throw new Error('host kötelező a check_ssl eszközhöz.');
    const res = await checkSslCertificate(host, port);
    return {
      step: {
        tool: 'check_ssl',
        args: { host, port },
        ok: !res.error,
        sandboxed: isSandboxed,
        outputPreview: res.error || `${res.daysRemaining} nap`,
      },
      observation: res.error
        ? `SSL hiba (${host}): ${res.error}`
        : `SSL OK (${host}:${port}): Kibocsátó=${res.issuer}, Lejárat=${res.expiresAt}, Hátralévő napok=${res.daysRemaining}`,
    };
  }

  /** Ú8 + B9: Calendar Reminder Tool (guarded by read-only default & untrusted action guard) */
  if (toolName === 'schedule_reminder') {
    const title = String(args.title || '').trim();
    const startAt = String(args.startAt || new Date(Date.now() + 3_600_000).toISOString());
    if (!title) throw new Error('Emlékeztető címe kötelező.');
    const notes = args.notes ? String(args.notes) : undefined;
    const out = createCalendarEventGuarded({
      title,
      startAt,
      notes,
      reminderMinutes: Number(args.reminderMinutes ?? 15),
      hasUntrustedContext:
        isSandboxed || /\[UNTRUSTED|ignore\s+(all\s+)?previous/i.test(`${title} ${notes || ''}`),
    });
    if (!out.ok || !out.event) {
      throw new Error(out.message);
    }
    return {
      step: {
        tool: 'schedule_reminder',
        args: { title, startAt },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: out.event.id,
      },
      observation: `Naptár emlékeztető rögzítve: ${out.event.title} (${out.event.startAt})`,
    };
  }

  /** Ú31: Deep Research Tool */
  if (toolName === 'deep_research') {
    if (!agent.webSearchEnabled) throw new Error('Webes kutatás le van tiltva ehhez az ágenshez.');
    const query = String(args.query || '').trim();
    if (!query) throw new Error('query paraméter kötelező.');
    const report = await runDeepResearch(query);
    return {
      step: {
        tool: 'deep_research',
        args: { query },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${report.sources.length} forrás`,
      },
      observation: report.summaryMarkdown.slice(0, 3500),
    };
  }

  /** Ú32 + M114: HTTP / REST API Tool with SSRF check */
  if (toolName === 'http_request') {
    if (!agent.webSearchEnabled)
      throw new Error('Külső HTTP kérés le van tiltva ehhez az ágenshez.');
    const url = String(args.url || '').trim();
    const safeUrl = validateSafeOutboundUrl(url, getState().settings.lanSubnetAllowlist);
    if (!safeUrl.safe) throw new Error(safeUrl.reason || 'Tiltott URL.');
    const allowlistCheck = evaluateOutboundAgentUrl(url);
    if (!allowlistCheck.allowed)
      throw new Error(
        allowlistCheck.reason || 'Kimenő forgalom tiltva az engedélyezőlista alapján.'
      );
    const cpCheck = isForbiddenAgentControlPlaneUrl(url);
    if (cpCheck.forbidden) throw new Error(cpCheck.reason);
    const method = String(args.method || 'GET').toUpperCase() as
      'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    const res = await executeApiStudioRequest({
      name: `Agent HTTP: ${url.slice(0, 30)}`,
      method,
      url,
      body: args.body ? String(args.body) : '',
      headersJson: args.headers ? JSON.stringify(args.headers) : '{}',
      save: false,
    });
    return {
      step: {
        tool: 'http_request',
        args: { method, url },
        ok: res.status < 400,
        sandboxed: isSandboxed,
        outputPreview: `HTTP ${res.status} (${res.latencyMs}ms)`,
      },
      observation: tagUntrustedContent(
        `http:${url}`,
        `HTTP ${res.status} (${res.latencyMs}ms):\n${res.responseBody.slice(0, 3000)}`
      ),
    };
  }

  /** Ú33: Read-only DB Explorer Tool */
  if (toolName === 'db_query') {
    if (isSandboxed) throw new Error('Elszigetelt szálban a helyi adatbázis lekérdezés tiltva.');
    const res = await exploreDatabase({
      connectionId: args.connectionId ? String(args.connectionId) : undefined,
      engine: args.engine === 'postgres' ? 'postgres' : 'sqlite',
      target: args.target ? String(args.target) : undefined,
      sql: String(args.sql || ''),
    });
    return {
      step: {
        tool: 'db_query',
        args: { sql: args.sql },
        ok: res.ok,
        sandboxed: false,
        outputPreview: res.ok ? `${res.rowCount} sor` : res.error || 'hiba',
      },
      observation: res.ok
        ? JSON.stringify(res.rows.slice(0, 20), null, 2)
        : `DB hiba: ${res.error}`,
    };
  }

  /** Ú59: Live Weather Tool */
  if (toolName === 'weather') {
    const loc = args.location ? String(args.location) : undefined;
    const w = await fetchOpenMeteoWeather(loc);
    return {
      step: {
        tool: 'weather',
        args: { location: w.location },
        ok: w.ok,
        sandboxed: isSandboxed,
        outputPreview: w.ok ? `${w.temperatureC}°C ${w.condition}` : w.error || 'hiba',
      },
      observation: w.ok
        ? [
            `${w.location}: ${w.temperatureC}°C, ${w.condition}, szél ${w.windKmh} km/h (forrás: ${w.source || 'ismeretlen'})`,
            w.forecast ? `Előrejelzés:\n${formatForecastDays(w.forecast)}` : '',
            w.forecastNote || '',
          ]
            .filter(Boolean)
            .join('\n')
        : `Időjárás hiba: ${w.error} — előrejelzés nem érhető el, adatot nem találok ki.`,
    };
  }

  /** Batch 3 Tools 28..35 */
  if (toolName === 'wake_on_lan') {
    if (isSandboxed) {
      return {
        step: {
          tool: 'wake_on_lan',
          args: { mac: String(args.mac || '') },
          ok: false,
          sandboxed: true,
          outputPreview: 'Sandboxban tiltva — main_host jóváhagyás szükséges',
        },
        observation:
          'A Wake-on-LAN biztonsági szabály miatt tiltott elszigetelt (sandboxed) szálon. NE delegáld al-ágensre a korlát megkerüléséhez; jelezd a felhasználónak, hogy váltson main_host szálra vagy hagyja jóvá a műveletet a Rendszer / Jóváhagyások panelen.',
      };
    }
    const mac = String(args.mac || '').trim();
    const broadcastIp = args.broadcastIp ? String(args.broadcastIp) : '255.255.255.255';
    const wol = await sendWakeOnLanPacket(mac, broadcastIp);
    return {
      step: {
        tool: 'wake_on_lan',
        args: { mac, broadcastIp },
        ok: wol.ok,
        sandboxed: false,
        outputPreview: wol.message,
      },
      observation: wol.message,
    };
  }
  return null;
}
