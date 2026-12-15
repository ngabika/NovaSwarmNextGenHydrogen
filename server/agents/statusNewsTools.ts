import {
  fetchNewsHeadlines,
  fetchUpcomingMatches,
  formatNewsHeadlines,
  formatTippmixTicket,
  normalizeNewsCategory,
} from '../integrations/liveDataSuite';
import { tagUntrustedContent } from '../security/totalAutonomy';
import { getAuditJsonlPath, getState } from '../state/store';
import { performWebSearch } from '../web/searchAndBrowser';
import {
  fetchGithubCiStatus,
  isValidRepoSlug,
  normalizeRepoSlug,
  resolveConfiguredCiRepo,
} from './budgetCiStatus';
import {
  formatAuditRecent,
  formatAutomations,
  formatPluginsStatus,
  formatSystemStatus,
  readAuditChainTail,
  readSystemMetrics,
} from './intentResponse';
import { __sf } from './toolContext';
import type { AgentToolContext, AgentToolResult } from './toolContext';

export async function handleStatusNewsTool(ctx: AgentToolContext): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'github_ci_status') {
    // The repository comes from the single configured source
    // (settings.otaRepoSlug). A repo passed by the agent is never queried:
    // guessed slugs (NovaSwarm/core, NovaSwarm/NovaSwarm) caused 404s.
    const requestedRepo = normalizeRepoSlug(typeof args.repo === 'string' ? args.repo : '');
    if (requestedRepo && !isValidRepoSlug(requestedRepo)) {
      return {
        step: {
          tool: 'github_ci_status',
          args: { repo: requestedRepo },
          ok: false,
          sandboxed: isSandboxed,
          outputPreview: 'Érvénytelen repó név',
        },
        observation: `Érvénytelen GitHub repository formátum: "${requestedRepo}". Repót nem kell megadni: az eszköz mindig a konfigurált repót (otaRepoSlug) kérdezi.`,
      };
    }
    const resolved = resolveConfiguredCiRepo(getState().settings);
    if (!resolved.ok) {
      return {
        step: {
          tool: 'github_ci_status',
          args: {},
          ok: false,
          sandboxed: isSandboxed,
          outputPreview: 'Nincs érvényes konfigurált repó',
        },
        observation: resolved.observation,
      };
    }
    const limit = Math.min(10, Math.max(1, Number(args.limit || 5)));
    const result = await fetchGithubCiStatus({
      repo: resolved.repo,
      limit,
      token: process.env.GITHUB_TOKEN,
      fetchImpl: __sf as unknown as typeof fetch,
    });
    const ignoredNote =
      requestedRepo && requestedRepo !== resolved.repo
        ? `\n(Megjegyzés: a kért "${requestedRepo}" repót nem kérdeztem le; mindig a konfigurált repó az irányadó.)`
        : '';
    return {
      step: {
        tool: 'github_ci_status',
        args: { repo: resolved.repo, limit },
        ok: result.ok,
        sandboxed: isSandboxed,
        outputPreview: result.preview,
      },
      observation: `${result.observation}${ignoredNote}`,
    };
  }

  if (toolName === 'system_status') {
    const summary = formatSystemStatus(readSystemMetrics());
    return {
      step: {
        tool: 'system_status',
        args: {},
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: summary.split('\n')[1] || 'mért',
      },
      observation: summary,
    };
  }

  if (toolName === 'audit_log_recent') {
    const limit = Math.min(30, Math.max(1, Number(args.limit || 10)));
    const stateEntries = getState().auditLogs || [];
    // Fix 27: state may be pruned while audit-chain.jsonl holds the real
    // history — never report "empty" when the chain file has entries.
    const entries =
      stateEntries.length >= limit
        ? stateEntries
        : [...readAuditChainTail(getAuditJsonlPath(), limit), ...stateEntries].slice(-limit);
    const summary = formatAuditRecent(entries, limit);
    return {
      step: {
        tool: 'audit_log_recent',
        args: { limit },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${Math.min(entries.length, limit)} bejegyzés`,
      },
      observation: summary,
    };
  }

  if (toolName === 'automations_list') {
    const st = getState();
    const items = [
      ...(st.cronTasks || []).map((c) => ({
        name: c.name,
        schedule: c.cronExpression,
        enabled: c.enabled,
        source: 'NovaSwarm cron',
      })),
      ...(st.workflows || [])
        .filter((w) => w.triggerType === 'cron')
        .map((w) => ({
          name: w.name,
          schedule: w.triggerConfig,
          enabled: w.enabled,
          source: 'NovaSwarm workflow',
        })),
      ...(st.visualAutomationRules || []).map((r) => ({
        name: r.name,
        schedule: r.triggerKind,
        enabled: r.enabled,
        source: 'NovaSwarm automatizmus-szabály',
      })),
      ...(st.settings.morningBriefTime
        ? [
            {
              name: 'Reggeli összefoglaló',
              schedule: st.settings.morningBriefTime,
              enabled: st.settings.morningNightReportEnabled !== false,
              source: 'NovaSwarm beállítás',
            },
          ]
        : []),
    ];
    const summary = formatAutomations(items);
    return {
      step: {
        tool: 'automations_list',
        args: {},
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${items.length} automatizmus`,
      },
      observation: summary,
    };
  }

  if (toolName === 'plugins_status') {
    const st = getState();
    const summary = formatPluginsStatus(
      (st.platformPlugins || []).map((pl) => ({
        name: pl.name,
        enabled: pl.enabled,
        approvalStatus: pl.approvalStatus,
      })),
      (st.pluginPendingApprovals || []).length
    );
    return {
      step: {
        tool: 'plugins_status',
        args: {},
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: summary.split(':')[1]?.trim().slice(0, 80) || 'plugin állapot',
      },
      observation: summary,
    };
  }

  if (toolName === 'news_headlines') {
    if (!agent.webSearchEnabled)
      throw new Error('Az ágens számára az internetes keresés le van tiltva.');
    const category = normalizeNewsCategory(args.category || args.query);
    const result = await fetchNewsHeadlines(category);
    if (result.ok) {
      return {
        step: {
          tool: 'news_headlines',
          args: { category },
          ok: true,
          sandboxed: isSandboxed,
          outputPreview: `${result.headlines.length} hír (${category})`,
        },
        observation: tagUntrustedContent(
          `news:${category}`,
          `Friss hírek (${category}, RSS-forrásból):\n${formatNewsHeadlines(result)}`
        ),
      };
    }
    // RSS hiba/timeout: web_search tartalék, részleges eredménnyel is.
    const queryByCategory: Record<string, string> = {
      altalanos: 'friss hírek Magyarország ma',
      technologia: 'friss technológia hírek ma',
      gazdasag: 'friss gazdaság hírek Magyarország ma',
      sport: 'friss sport hírek ma',
    };
    const searchRes = await performWebSearch(queryByCategory[category], 6);
    const obs =
      searchRes.results.length > 0
        ? `Hír RSS nem érhető el (${result.error}); web_search részleges eredmény (${searchRes.provider}):\n${searchRes.results
            .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`)
            .join('\n')}`
        : `Hírek nem érhetők el: ${result.error}; web_search sem adott találatot (${searchRes.error || 'nincs találat'}). Hírt nem találok ki.`;
    return {
      step: {
        tool: 'news_headlines',
        args: { category },
        ok: searchRes.results.length > 0,
        sandboxed: isSandboxed,
        outputPreview: `${searchRes.results.length} webes találat (RSS hiba után)`,
      },
      observation: tagUntrustedContent(`news:${category}`, obs),
    };
  }

  if (toolName === 'tippmix_ticket') {
    if (!agent.webSearchEnabled)
      throw new Error('Az ágens számára az internetes keresés le van tiltva.');
    const stakeFt = typeof args.stakeFt === 'number' && args.stakeFt > 0 ? args.stakeFt : 500;
    const minEvents =
      typeof args.minEvents === 'number' && args.minEvents > 0
        ? Math.min(20, Math.floor(args.minEvents))
        : 10;
    const result = await fetchUpcomingMatches();
    if (!result.ok) {
      return {
        step: {
          tool: 'tippmix_ticket',
          args: { stakeFt, minEvents },
          ok: false,
          sandboxed: isSandboxed,
          outputPreview: 'nincs valós meccsadat',
        },
        observation: `Tippmix szelvény nem készíthető: ${result.error}. Kitalált párosítást nem adok meg; próbáld újra később.`,
      };
    }
    const ticket = formatTippmixTicket(result.matches, {
      stakeFt,
      minEvents,
      partialError: result.partialError,
    });
    return {
      step: {
        tool: 'tippmix_ticket',
        args: { stakeFt, minEvents },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${Math.min(result.matches.length, Math.max(minEvents, 12))} esemény valós meccsekből`,
      },
      observation: tagUntrustedContent('tippmix:matches', ticket),
    };
  }
  return null;
}
