import { collectDurablePreferences } from '../memory/preferences';
import { addPersistentMemory, searchMemories } from '../memory/vectorStore';
import { searchOfflineKnowledgePack } from '../rag/documents';
import { isForbiddenAgentControlPlaneUrl } from '../security/autonomyProfile';
import { evaluateOutboundAgentUrl } from '../security/defensiveSuite';
import { validateSafeOutboundUrl } from '../security/egressAndCrypto';
import { tagUntrustedContent } from '../security/totalAutonomy';
import { appendAuditLog, getState } from '../state/store';
import {
  cleanHtmlToMarkdown,
  performWebSearch,
  runHeadlessBrowserAction,
} from '../web/searchAndBrowser';
import { __sf } from './toolContext';
import type { AgentToolContext, AgentToolResult } from './toolContext';

export async function handleWebMemoryTool(ctx: AgentToolContext): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'web_fetch') {
    if (!agent.webSearchEnabled) throw new Error('Az ágens számára a webes lekérés le van tiltva.');
    const url = String(args.url || '').trim();
    const safeUrl = validateSafeOutboundUrl(url, getState().settings.lanSubnetAllowlist);
    if (!safeUrl.safe) throw new Error(safeUrl.reason || 'Tiltott vagy érvénytelen URL.');
    const allowlistCheck = evaluateOutboundAgentUrl(url);
    if (!allowlistCheck.allowed)
      throw new Error(
        allowlistCheck.reason || 'Kimenő forgalom tiltva az engedélyezőlista alapján.'
      );
    const cpCheck = isForbiddenAgentControlPlaneUrl(url);
    if (cpCheck.forbidden) throw new Error(cpCheck.reason);
    const res = await __sf(url, { signal: AbortSignal.timeout(8000) });
    const html = await res.text();
    const parsed = cleanHtmlToMarkdown(html, url);
    const linkSummary = parsed.links
      .slice(0, 6)
      .map((l) => `- [${l.text}](${l.url})`)
      .join('\n');
    const obs = `HTTP ${res.status} (${parsed.title || url}):\n${parsed.text.slice(0, 2600)}${linkSummary ? `\n\nFőbb linkek:\n${linkSummary}` : ''}`;
    appendAuditLog({
      type: 'action',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool web_fetch (${res.status}): ${url}`,
      verifiedExecution: true,
    });
    return {
      step: {
        tool: 'web_fetch',
        args: { url },
        ok: res.ok,
        sandboxed: isSandboxed,
        outputPreview: parsed.text.slice(0, 180),
      },
      observation: tagUntrustedContent(`web_fetch:${url}`, obs),
    };
  }

  /** Ú2: Live Web Search */
  if (toolName === 'web_search') {
    if (!agent.webSearchEnabled)
      throw new Error('Az ágens számára az internetes keresés le van tiltva.');
    const query = String(args.query || '').trim();
    if (!query) throw new Error('Keresőkifejezés (query) kötelező.');
    const searchRes = await performWebSearch(query, 6);
    const obs =
      searchRes.results.length > 0
        ? searchRes.results
            .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`)
            .join('\n')
        : searchRes.error || 'Nincs webes találat.';
    return {
      step: {
        tool: 'web_search',
        args: { query },
        ok: searchRes.results.length > 0,
        sandboxed: isSandboxed,
        outputPreview: `${searchRes.results.length} találat (${searchRes.provider})`,
      },
      observation: tagUntrustedContent(`web_search:${query}`, obs),
    };
  }

  /** Ú1: Headless Browser Action */
  if (toolName === 'browser_action') {
    if (!agent.webSearchEnabled)
      throw new Error('Webes böngészés le van tiltva ehhez az ágenshez.');
    const action = String(args.action || 'navigate_dom') as
      'navigate_dom' | 'screenshot' | 'extract_links';
    const url = String(args.url || '').trim();
    const cpCheck = isForbiddenAgentControlPlaneUrl(url);
    if (cpCheck.forbidden) throw new Error(cpCheck.reason);
    const bRes = await runHeadlessBrowserAction({ action, url });
    return {
      step: {
        tool: 'browser_action',
        args: { action, url },
        ok: bRes.ok,
        sandboxed: isSandboxed,
        outputPreview: bRes.ok ? bRes.title || action : (bRes.error || 'Hiba').slice(0, 180),
      },
      observation: bRes.ok
        ? `${bRes.title || url}\n${bRes.textPreview || (bRes.screenshotBase64 ? `Képernyőkép elkészült (${bRes.screenshotBase64.length} base64 char)` : 'OK')}`
        : `Böngésző hiba: ${bRes.error}`,
    };
  }

  if (toolName === 'memory_search') {
    const q = String(args.query || '');
    const hits = searchMemories(q, 5, { reinforce: true });
    // Durable preferences/profile are always available, not search-only:
    // surface them first so a saved format is never reported as missing.
    const st = getState();
    const durable = collectDurablePreferences(st.memories, st.settings.userProfile);
    const durableLines = durable.map((d) => `[PREFERENCIA | ${d.label}] ${d.content}`);
    const hitLines = hits
      .filter((h) => !durable.some((d) => d.content === h.content))
      .map((h) => `[${h.tier || 'warm'} | ${h.entity}] ${h.content}`);
    const out = [...durableLines, ...hitLines].join('\n') || 'Nincs találat.';
    return {
      step: {
        tool: 'memory_search',
        args: { query: q },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${hits.length} találat`,
      },
      observation: out,
    };
  }

  if (toolName === 'memory_save') {
    const entity = String(args.entity || agent.name);
    const content = String(args.content || '').trim();
    const tags = Array.isArray(args.tags) ? args.tags.map(String) : ['agent_memory'];
    if (!content) throw new Error('Memória tartalom hiányzik.');
    const saved = addPersistentMemory({
      entity,
      content,
      tags,
      tier: 'hot',
      importanceScore: 0.85,
      agentId: agent.id,
    });
    return {
      step: {
        tool: 'memory_save',
        args: { entity },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: saved.id,
      },
      observation: `Mentve (${saved.id}) az Obsidian vaultba (${saved.obsidianPath}). Azonnal kereshető: ${
        searchMemories(content.slice(0, 60), 5).some((h) => h.id === saved.id) ? 'igen' : 'nem'
      }.`,
    };
  }

  /** Ú27: Offline Knowledge Pack */
  if (toolName === 'offline_knowledge') {
    const q = String(args.query || '').trim();
    const res = searchOfflineKnowledgePack(q);
    const parts: string[] = [];
    if (res.memoryHits.length)
      parts.push(
        `Memóriák:\n${res.memoryHits.map((m) => `- ${m.entity}: ${m.content}`).join('\n')}`
      );
    if (res.localDocHits.length)
      parts.push(
        `Dokumentumok:\n${res.localDocHits.map((d) => `- ${d.file}: ${d.excerpt}`).join('\n')}`
      );
    if (res.manPageExcerpt) parts.push(`Man oldal:\n${res.manPageExcerpt.slice(0, 900)}`);
    return {
      step: {
        tool: 'offline_knowledge',
        args: { query: q },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${res.memoryHits.length} mem / ${res.localDocHits.length} dok`,
      },
      observation: parts.join('\n\n') || 'Nincs offline találat.',
    };
  }
  return null;
}
