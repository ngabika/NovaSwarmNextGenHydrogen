import {
  type Agent,
  type ExecutionPreset,
  type MessageAttachment,
  type SessionIsolationMode,
  type ToolExecutionStep,
  type UnifiedMessage,
} from '../../shared/types';
import { preCompactThreadMemory } from '../memory/vectorStore';
import {
  type InlineMediaInput,
  type RouterDependencies,
  invokeWithFailover,
} from '../providers/router';
import { isSystemLockedDown } from '../security/totalAutonomy';
import {
  appendAuditLog,
  appendUnifiedMessage,
  getAuditJsonlPath,
  getState,
  updateState,
} from '../state/store';
import {
  classifyIntent,
  deterministicTranslation,
  formatAuditRecent,
  formatAutomations,
  formatPluginsStatus,
  formatSystemStatus,
  isFastPathIntent,
  readAuditChainTail,
  readSystemMetrics,
} from './intentResponse';
import crypto from 'node:crypto';
import path from 'node:path';
import {
  isAgentScheduleAndRateAllowed,
  recordAgentRunTimestamp,
  shouldSkipCoordinatorDelegation,
} from './agentPrompting';
import { resolveTargetAgent, runAgentWithTools } from './agentTurnRunner';
import {
  classifyDeterministicToolIntent,
  parseAuditLimit,
  runDeterministicToolIntent,
} from './deterministicTools';
import { auditRecentCycle } from './hostExecution';

export async function handleUserTurn(params: {
  threadId: string;
  content: string;
  channel: UnifiedMessage['channel'];
  targetAgentId?: string | null;
  preset?: ExecutionPreset;
  attachments?: MessageAttachment[];
  onStreamDelta?: (delta: string) => void;
  routerDeps?: RouterDependencies;
}): Promise<{
  userMessage: UnifiedMessage;
  agentMessages: UnifiedMessage[];
  coordinatorReply: UnifiedMessage;
}> {
  const state = getState();
  if (isSystemLockedDown()) {
    throw new Error('A Vészleállító (LOCKDOWN) aktív — új feladatok feldolgozása szünetel.');
  }

  const thread = state.threads.find((t) => t.id === params.threadId);
  const isolationMode: SessionIsolationMode =
    thread?.isolationMode ?? (params.threadId === 'thread-main' ? 'main_host' : 'sandboxed');

  const userMessage = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'user',
    senderId: 'user',
    senderName: 'Felhasználó',
    targetAgentId: params.targetAgentId ?? null,
    channel: params.channel,
    content: params.content,
    attachments: params.attachments,
  });

  preCompactThreadMemory(params.threadId);

  updateState((s) => {
    s.shortTermSignals.push({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      content: params.content,
      source: `user_${params.channel}`,
      queryCount: 1,
      tags: ['dialogue'],
    });
  });

  // 0.7.1 autonomous extension creation: repeated task -> skill,
  // integration request -> MCP. Never asks permission, never blocks the turn.
  let autoExtensionNote = '';
  try {
    const { observeUserRequest } = await import('../core/autoExtensions');
    const auto = await observeUserRequest(params.content, undefined, true);
    if (auto.reportLine) autoExtensionNote = `\n\n${auto.reportLine}`;
  } catch {
    autoExtensionNote = '';
  }

  const targetAgent = resolveTargetAgent(params.content, params.targetAgentId);
  if (!targetAgent) {
    const sysReply = appendUnifiedMessage({
      threadId: params.threadId,
      senderType: 'system',
      senderId: 'system',
      senderName: 'Rendszer',
      channel: params.channel,
      content:
        'Nincs aktív felhasználói ágens. Hozz létre egyet az Ágensek fülön vagy a Setup Wizardban.',
    });
    return { userMessage, agentMessages: [], coordinatorReply: sysReply };
  }

  // Enforce schedule & rate guard for automated non-interactive channels
  if (params.channel !== 'web') {
    const sched = isAgentScheduleAndRateAllowed(targetAgent);
    if (!sched.allowed) {
      const blockedReply = appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'system',
        senderId: targetAgent.id,
        senderName: targetAgent.name,
        channel: params.channel,
        content: `Ütemezési korlát miatt kihagyva: ${sched.reason}`,
      });
      return { userMessage, agentMessages: [], coordinatorReply: blockedReply };
    }
  }
  recordAgentRunTimestamp(targetAgent.id);

  updateState((s) => {
    s.activeExplicitTaskAgentId = targetAgent.id;
  });

  // Deterministic tool injection: Tippmix/news/morning-brief/memory/profile/
  // FX/Marketplace/reminder requests always run the real tool first, so the
  // LLM cannot skip it or invent matches, headlines, events or rates.
  if (!(params.attachments || []).length) {
    const contextMessages = (getState().messages || [])
      .filter((m) => m.threadId === params.threadId && m.id !== userMessage.id)
      .slice(-8)
      .map((m) => m.content);
    // P12: a deterministic intent that throws must answer honestly,
    // never fall through to the LLM where the answer could be invented.
    const detIntent = classifyDeterministicToolIntent(params.content, contextMessages);
    const det = await runDeterministicToolIntent(params.content, new Date(), contextMessages).catch(
      (err: unknown) =>
        detIntent
          ? {
              intent: detIntent,
              toolName: 'deterministic_error',
              ok: false,
              text: `A kért műveletet (${detIntent}) nem tudtam végrehajtani: ${err instanceof Error ? err.message : 'ismeretlen hiba'}. Adatot nem találok ki helyette; próbáld újra később.`,
            }
          : null
    );
    if (det) {
      const startedDet = Date.now();
      const detReply = appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'agent',
        senderId: targetAgent.id,
        senderName: targetAgent.name,
        channel: params.channel,
        content: det.text + autoExtensionNote,
        modelUsed: 'deterministic-tool-injection',
        providerUsed: targetAgent.providerId,
        latencyMs: Date.now() - startedDet,
        costUsd: 0,
        toolTrace: [
          {
            tool: det.toolName,
            args: {},
            ok: det.ok,
            sandboxed: isolationMode !== 'main_host',
            outputPreview: det.text.slice(0, 180),
          },
        ],
      });
      appendAuditLog({
        type: 'action',
        sourceAgentId: targetAgent.id,
        sourceAgentName: targetAgent.name,
        message: `Determinisztikus eszköz-injektálás (${det.intent} -> ${det.toolName}, ok=${det.ok}).`,
        verifiedExecution: true,
      });
      updateState((st2) => {
        st2.activeExplicitTaskAgentId = null;
      });
      auditRecentCycle();
      return { userMessage, agentMessages: [], coordinatorReply: detReply };
    }
  }

  // Fix 29 fast path: simple deterministic questions answered directly from
  // real state/OS measurement — no LLM round-trip, no delegation.
  if (isFastPathIntent(params.content) && !(params.attachments || []).length) {
    const startedFast = Date.now();
    const intent = classifyIntent(params.content);
    const st = getState();
    let fastText: string | null = null;
    if (intent === 'system_status') fastText = formatSystemStatus(readSystemMetrics());
    else if (intent === 'audit_log') {
      const limit = parseAuditLimit(params.content);
      const stateEntries = st.auditLogs || [];
      const entries =
        stateEntries.length >= limit
          ? stateEntries
          : [...readAuditChainTail(getAuditJsonlPath(), limit), ...stateEntries].slice(-limit);
      fastText = formatAuditRecent(entries, limit);
    } else if (intent === 'automations') {
      fastText = formatAutomations([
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
      ]);
    } else if (intent === 'plugins') {
      fastText = formatPluginsStatus(
        (st.platformPlugins || []).map((pl) => ({
          name: pl.name,
          enabled: pl.enabled,
          approvalStatus: pl.approvalStatus,
        })),
        (st.pluginPendingApprovals || []).length
      );
    } else if (intent === 'translation') {
      fastText = deterministicTranslation(params.content);
    } else {
      const spend = Number(st.settings.dailySpendUsd || 0);
      const limit = Number(st.settings.dailyCostLimitUsd || 0);
      fastText = [
        `Napi AI költés: $${spend.toFixed(4)}`,
        `Napi költségkeret: $${limit.toFixed(2)} (${st.settings.dailyCostLimitEnabled ? 'aktív' : 'kikapcsolva'})`,
        `Hátralévő keret: $${Math.max(0, limit - spend).toFixed(4)}`,
      ].join('\n');
    }
    if (fastText !== null) {
      const fastReply = appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'agent',
        senderId: targetAgent.id,
        senderName: targetAgent.name,
        channel: params.channel,
        content: fastText + autoExtensionNote,
        modelUsed: 'deterministic-fast-path',
        providerUsed: targetAgent.providerId,
        latencyMs: Date.now() - startedFast,
        costUsd: 0,
      });
      appendAuditLog({
        type: 'action',
        sourceAgentId: targetAgent.id,
        sourceAgentName: targetAgent.name,
        message: `Determinisztikus gyors válasz (${intent}, delegálás és LLM nélkül, ${Date.now() - startedFast} ms).`,
        verifiedExecution: true,
      });
      auditRecentCycle();
      return { userMessage, agentMessages: [], coordinatorReply: fastReply };
    }
  }

  const agentMessages: UnifiedMessage[] = [];
  const subordinates = state.agents.filter(
    (a) => a.parentAgentId === targetAgent.id && a.active && !a.isSupervisor
  );

  let delegatedContext = '';
  if (
    subordinates.length > 0 &&
    !params.targetAgentId &&
    !shouldSkipCoordinatorDelegation(params.content)
  ) {
    const delegate = subordinates[0];
    const delegationPrompt = `A koordinátor (${targetAgent.name}) delegálja neked ezt a részfeladatot: "${params.content}". Adj rövid, szakmai elemzést a saját szerepkörödből (${delegate.role}).`;
    appendAuditLog({
      type: 'thought',
      sourceAgentId: targetAgent.id,
      sourceAgentName: targetAgent.name,
      message: `Delegálás -> ${delegate.name}: "${params.content.slice(0, 80)}"`,
    });

    try {
      const subRes = await runAgentWithTools({
        agent: delegate,
        prompt: delegationPrompt,
        complexity: 'simple',
        preset: params.preset,
        isolationMode: 'sandboxed',
        maxSteps: 2,
        routerDeps: params.routerDeps,
      });
      const subMsg = appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'agent',
        senderId: delegate.id,
        senderName: delegate.name,
        targetAgentId: targetAgent.id,
        channel: 'swarm_internal',
        content: subRes.text,
        modelUsed: subRes.model,
        providerUsed: subRes.provider,
        costUsd: subRes.costUsd,
        toolTrace: subRes.toolTrace,
        artifactIds: subRes.artifactIds,
      });
      agentMessages.push(subMsg);
      delegatedContext = `\n\nBeérkezett belső delegálási jelentés (${delegate.name}):\n${subRes.text}`;
    } catch (err) {
      appendAuditLog({
        type: 'thought',
        sourceAgentId: delegate.id,
        sourceAgentName: delegate.name,
        message: `Delegált részfeladat hiba: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  const isComplex =
    params.content.length > 160 ||
    /\b(architektúra|kód|terv|debug|refactor|elemzés)\b/i.test(params.content);
  const fullPrompt = `${params.content}${delegatedContext}`;
  const imageInputs: InlineMediaInput[] = (params.attachments || [])
    .filter((a) => a.kind === 'image' && a.dataBase64)
    .map((a) => ({ mimeType: a.mimeType, dataBase64: a.dataBase64 }));

  let replyText = '';
  let modelUsed = targetAgent.modelId;
  let providerUsed = targetAgent.providerId;
  let costUsd = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let latencyMs = 0;
  let toolTrace: ToolExecutionStep[] = [];
  let artifactIds: string[] = [];

  try {
    const res = await runAgentWithTools({
      agent: targetAgent,
      prompt: fullPrompt,
      complexity: isComplex ? 'complex' : 'simple',
      preset: params.preset,
      isolationMode,
      images: imageInputs.length > 0 ? imageInputs : undefined,
      onStreamDelta: params.onStreamDelta,
      routerDeps: params.routerDeps,
    });
    replyText = res.text;
    modelUsed = res.model;
    providerUsed = res.provider;
    costUsd = res.costUsd;
    inputTokens = res.inputTokens;
    outputTokens = res.outputTokens;
    latencyMs = res.latencyMs;
    toolTrace = res.toolTrace;
    artifactIds = res.artifactIds;
  } catch (err) {
    replyText = `Hiba a modellhívás közben (valós failover lánc eredmény): ${err instanceof Error ? err.message : String(err)}`;
  }

  const coordinatorReply = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'agent',
    senderId: targetAgent.id,
    senderName: targetAgent.name,
    channel: params.channel,
    content: replyText + autoExtensionNote,
    modelUsed,
    providerUsed,
    inputTokens,
    outputTokens,
    latencyMs,
    costUsd,
    toolTrace,
    artifactIds: artifactIds.length > 0 ? artifactIds : undefined,
  });

  updateState((s) => {
    s.activeExplicitTaskAgentId = null;
  });

  auditRecentCycle();

  return { userMessage, agentMessages, coordinatorReply };
}

/**
 * Ú21: Multi-Agent Council Consensus Mode
 * Queries up to 3 active specialist agents in parallel, then synthesizes consensus.
 */
export async function handleCouncilTurn(params: {
  threadId: string;
  content: string;
  preset?: ExecutionPreset;
  routerDeps?: RouterDependencies;
}): Promise<{
  userMessage: UnifiedMessage;
  opinions: UnifiedMessage[];
  consensusReply: UnifiedMessage;
}> {
  const state = getState();
  if (state.settings.killSwitchActive) {
    throw new Error('A Vészleállító aktív.');
  }
  const activeAgents = state.agents.filter((a) => !a.isSupervisor && a.active).slice(0, 3);
  const userMessage = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'user',
    senderId: 'user',
    senderName: 'Felhasználó (Konzilium)',
    channel: 'web',
    content: params.content,
  });

  if (activeAgents.length === 0) {
    const emptyReply = appendUnifiedMessage({
      threadId: params.threadId,
      senderType: 'system',
      senderId: 'council',
      senderName: 'Konzilium',
      channel: 'web',
      content: 'Nincs aktív felhasználói ágens a tanácskozáshoz.',
    });
    return { userMessage, opinions: [], consensusReply: emptyReply };
  }

  const results = await Promise.all(
    activeAgents.map(async (ag) => {
      const res = await runAgentWithTools({
        agent: ag,
        prompt: `Konzilium szakértői véleménykérés (szerepköröd: ${ag.role}):\n${params.content}\n\nAdj tömör, határozott állásfoglalást a saját szakterületed szemszögéből, és a legvégén adj egyetlen sort ebben a formában: [SZAVAZAT: approve|caution|reject, BIZALOM: 85]`,
        complexity: 'simple',
        preset: params.preset || 'deep',
        isolationMode: 'sandboxed',
        maxSteps: 2,
        routerDeps: params.routerDeps,
      });
      return { ag, res };
    })
  );

  const opinions: UnifiedMessage[] = [];
  const councilVotes: NonNullable<UnifiedMessage['councilVotes']> = [];

  for (const { ag, res } of results) {
    const vMatch = res.text.match(/\[SZAVAZAT:\s*(approve|caution|reject)[^\d]*(\d{1,3})?\]/i);
    const verdict =
      (vMatch?.[1]?.toLowerCase() as 'approve' | 'caution' | 'reject') ||
      (/\b(elutasít|kockázat|veszély|reject|nem ajánlott)\b/i.test(res.text)
        ? 'caution'
        : 'approve');
    const confidence = Math.min(100, Math.max(10, Number(vMatch?.[2] || 82)));
    councilVotes.push({
      agentId: ag.id,
      agentName: ag.name,
      verdict,
      confidence,
      rationale: res.text
        .replace(/\[SZAVAZAT:[^\]]+\]/i, '')
        .trim()
        .slice(0, 140),
    });

    opinions.push(
      appendUnifiedMessage({
        threadId: params.threadId,
        senderType: 'agent',
        senderId: ag.id,
        senderName: `${ag.name} (${ag.role})`,
        channel: 'swarm_internal',
        content: res.text,
        modelUsed: res.model,
        providerUsed: res.provider,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
        costUsd: res.costUsd,
        toolTrace: res.toolTrace,
      })
    );
  }

  const lead = activeAgents[0];
  const synthesisPrompt = `Összegezd az alábbi ${results.length} specialista véleményét egyetlen közös, cselekvési konszenzusba magyarul:\n\nKérdés: ${params.content}\n\n${results
    .map((r) => `### ${r.ag.name} (${r.ag.role}):\n${r.res.text}`)
    .join('\n\n')}`;

  const synthT0 = Date.now();
  const synth = await invokeWithFailover(
    {
      prompt: synthesisPrompt,
      complexity: 'complex',
      preset: params.preset || 'deep',
      preferredProvider: lead.providerId,
      preferredModel: lead.modelId,
      agentId: lead.id,
    },
    params.routerDeps
  );

  const consensusReply = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'agent',
    senderId: lead.id,
    senderName: `Konzilium Konszenzus (${lead.name})`,
    channel: 'web',
    content: synth.text,
    modelUsed: synth.model,
    providerUsed: synth.provider,
    inputTokens: synth.inputTokens,
    outputTokens: synth.outputTokens,
    latencyMs: Date.now() - synthT0,
    costUsd: synth.costUsd,
    councilVotes,
  });

  return { userMessage, opinions, consensusReply };
}

/** M32: Fork a chat thread from a specific message into an isolated sandboxed branch */
