import {
  discoverLanDevicesSafe,
  executeDeviceControl,
} from '../network/deviceDiscoveryAndAdapters';
import { applyAgentSettingsAdmin } from '../security/totalAutonomy';
import { appendAuditLog, getState, getTelegramTokenSecret, updateState } from '../state/store';
import { formatBudgetStatus } from './budgetCiStatus';
import type { AgentToolContext, AgentToolResult } from './toolContext';

export async function handleSettingsDeviceTool(
  ctx: AgentToolContext
): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'settings_admin') {
    if (isSandboxed) throw new Error('Elszigetelt szálban a settings_admin eszköz tiltva.');
    const patch = (args.patch && typeof args.patch === 'object' ? args.patch : {}) as Record<
      string,
      unknown
    >;
    const reason = String(args.reason || 'Autonóm konfigurációs igazítás');
    const rejected = Array.isArray(args.rejectedAlternatives)
      ? args.rejectedAlternatives.map(String)
      : undefined;
    const res = await applyAgentSettingsAdmin({
      agentId: agent.id,
      agentName: agent.name,
      patch,
      reason,
      rejectedAlternatives: rejected,
      hasUntrustedContext,
    });
    return {
      step: {
        tool: 'settings_admin',
        args: { changedKeys: res.changedKeys },
        ok: res.ok,
        sandboxed: false,
        outputPreview: res.message.slice(0, 180),
      },
      observation: res.message,
    };
  }

  if (toolName === 'lan_discover') {
    if (isSandboxed) {
      return {
        step: {
          tool: 'lan_discover',
          args: { targets: Array.isArray(args.targets) ? args.targets.map(String) : undefined },
          ok: false,
          sandboxed: true,
          outputPreview: 'Sandboxban tiltva — main_host jóváhagyás szükséges',
        },
        observation:
          'A LAN eszközfelderítés biztonsági szabály miatt tiltott elszigetelt (sandboxed) szálon. NE delegáld al-ágensre a korlát megkerüléséhez; jelezd a felhasználónak, hogy váltson main_host szálra vagy hagyja jóvá a műveletet a Rendszer / Jóváhagyások panelen.',
      };
    }
    const targets = Array.isArray(args.targets) ? args.targets.map(String) : undefined;
    const res = await discoverLanDevicesSafe({ targets });
    const summary = res.devices
      .slice(0, 20)
      .map(
        (d) =>
          `- [${d.id}] ${d.ip} (${d.mac}) · ${d.vendor} · ${d.adapterType} · portok: ${d.openPorts.join(',') || '-'}`
      )
      .join('\n');
    return {
      step: {
        tool: 'lan_discover',
        args: { targets },
        ok: true,
        sandboxed: false,
        outputPreview: `${res.discoveredCount} eszköz (${res.newDevicesCount} új)`,
      },
      observation: `LAN felderítés kész: ${res.discoveredCount} eszköz (${res.newDevicesCount} új).\n${summary}`,
    };
  }

  if (toolName === 'device_control') {
    if (isSandboxed) throw new Error('Elszigetelt szálban a LAN eszközvezérlés tiltva.');
    const deviceId = String(args.deviceId || '').trim();
    const mode = (args.mode === 'read' || args.mode === 'act' ? args.mode : 'status') as
      'status' | 'read' | 'act';
    const action = args.action ? String(args.action) : undefined;
    const actionParams =
      args.params && typeof args.params === 'object'
        ? (args.params as Record<string, unknown>)
        : {};
    const res = await executeDeviceControl({
      deviceId,
      mode,
      action,
      actionParams,
      dryRun: Boolean(args.dryRun),
      hasUntrustedContext,
    });
    return {
      step: {
        tool: 'device_control',
        args: { deviceId, mode, action },
        ok: res.ok,
        sandboxed: false,
        outputPreview: res.message.slice(0, 180),
      },
      observation: res.message,
    };
  }

  if (toolName === 'decision_log') {
    const q = String(args.query || '')
      .trim()
      .toLowerCase();
    const limit = Math.min(30, Math.max(1, Number(args.limit || 10)));
    const matches = (getState().autonomyDecisions || [])
      .filter(
        (d) => !q || d.decision.toLowerCase().includes(q) || d.rationale.toLowerCase().includes(q)
      )
      .slice(0, limit);
    const rendered = matches
      .map(
        (d) => `[${d.createdAt}] (${d.category}/${d.outcome}) ${d.decision} — Ok: ${d.rationale}`
      )
      .join('\n');
    return {
      step: {
        tool: 'decision_log',
        args: { query: q, limit },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${matches.length} döntés`,
      },
      observation: rendered || 'Nincs találat az autonóm döntési naplóban.',
    };
  }

  if (toolName === 'budget_status') {
    // Always the current settings values, read fresh on every call — never
    // a session-start snapshot and never an invented euro conversion.
    const st = getState();
    const spend = Number(st.settings.dailySpendUsd || 0);
    const limit = Number(st.settings.dailyCostLimitUsd || 0);
    const pct = limit > 0 ? Math.round((spend / limit) * 100) : 0;
    return {
      step: {
        tool: 'budget_status',
        args: {},
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `$${spend.toFixed(4)} / $${limit.toFixed(2)} (${pct}%)`,
      },
      observation: formatBudgetStatus(st.settings),
    };
  }

  if (toolName === 'morning_brief_status') {
    const action = String(args.action || 'status').trim();
    const requestedTime = args.time ? String(args.time).trim() : '';
    if (action === 'set_time' && requestedTime) {
      if (!/^\d{2}:\d{2}$/.test(requestedTime)) {
        return {
          step: {
            tool: 'morning_brief_status',
            args: { action, time: requestedTime },
            ok: false,
            sandboxed: isSandboxed,
            outputPreview: 'Érvénytelen HH:MM formátum',
          },
          observation: `Érvénytelen időpont: "${requestedTime}". HH:MM formátumot használj (pl. 07:00).`,
        };
      }
      updateState((s) => {
        s.settings.morningBriefTime = requestedTime;
        s.settings.morningNightReportEnabled = true;
      });
      appendAuditLog({
        type: 'action',
        sourceAgentId: agent.id,
        sourceAgentName: agent.name,
        message: `Reggeli összefoglaló időpontja frissítve: ${requestedTime}`,
        verifiedExecution: true,
      });
    }
    const st = getState();
    const enabled = st.settings.morningNightReportEnabled !== false;
    const briefTime = st.settings.morningBriefTime || '07:00';
    const hasToken = Boolean(getTelegramTokenSecret());
    const hasChatId = Boolean(
      String(st.settings.telegramChatId || '').trim() ||
      (st.settings.telegramAllowedChatIds || []).length > 0
    );
    const ready = enabled && hasToken && hasChatId;
    const summary = [
      `Reggeli összefoglaló: ${enabled ? 'AKTÍV' : 'KIKAPCSOLVA'}`,
      `Ütemezett időpont: ${briefTime} (${st.settings.timezone || 'Europe/Budapest'})`,
      `Telegram bot token: ${hasToken ? 'beállítva (titkosított kulcstárban)' : 'hiányzik'}`,
      `Telegram chat ID: ${hasChatId ? 'beállítva' : 'hiányzik'}`,
      ready
        ? 'Állapot: KÉSZ és éles — NE kérj bot tokent vagy chat ID-t a felhasználótól!'
        : 'Állapot: hiányzó Telegram beállítás vagy kikapcsolt összefoglaló.',
    ].join('\n');
    return {
      step: {
        tool: 'morning_brief_status',
        args: { action, time: requestedTime || briefTime },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${enabled ? 'aktív' : 'ki'} ${briefTime} (TG: ${hasToken && hasChatId ? 'kész' : 'hiányos'})`,
      },
      observation: summary,
    };
  }
  return null;
}
