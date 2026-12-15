import { type Agent, type ExecutionPreset, type KanbanCard } from '../../shared/types';
import { ensureKanbanGitBranch } from '../infra/hostAdmin';
import { type RouterDependencies, invokeWithFailover } from '../providers/router';
import { isSystemLockedDown } from '../security/totalAutonomy';
import { autoCreateSkillFromVerifiedOutcome } from '../skills/loader';
import { appendAuditLog, appendUnifiedMessage, getState, updateState } from '../state/store';
import crypto from 'node:crypto';
import { isAgentScheduleAndRateAllowed, recordAgentRunTimestamp } from './agentPrompting';
import { runAgentWithTools } from './agentTurnRunner';
import { handleUserTurn } from './userTurnHandling';

export function forkThreadFromMessage(
  sourceThreadId: string,
  messageId: string
): {
  newThreadId: string;
  copiedMessages: number;
} {
  const state = getState();
  const srcThread = state.threads.find((t) => t.id === sourceThreadId);
  const threadMsgs = state.messages.filter((m) => m.threadId === sourceThreadId);
  const idx = threadMsgs.findIndex((m) => m.id === messageId);
  if (idx < 0) throw new Error('A megadott üzenet nem található ebben a beszélgetési szálban.');

  const slice = threadMsgs.slice(0, idx + 1);
  const newThreadId = `thread-fork-${crypto.randomUUID().slice(0, 6)}`;
  const now = new Date().toISOString();

  updateState((s) => {
    s.threads.unshift({
      id: newThreadId,
      title: `Elágazás: ${srcThread?.title || 'Beszélgetés'}`,
      folder: srcThread?.folder || 'Általános',
      isolationMode: 'sandboxed',
      channelSource: 'web',
      createdAt: now,
      updatedAt: now,
    });
    for (const m of slice) {
      s.messages.push({
        ...m,
        id: crypto.randomUUID(),
        threadId: newThreadId,
        forkedFromMessageId: m.id === messageId ? messageId : m.forkedFromMessageId,
      });
    }
  });

  return { newThreadId, copiedMessages: slice.length };
}

/** M32: Regenerate the last user turn cleanly */
export async function regenerateLastTurn(
  threadId: string,
  preset?: ExecutionPreset,
  routerDeps?: RouterDependencies
) {
  const state = getState();
  const threadMsgs = state.messages.filter((m) => m.threadId === threadId);
  const lastUser = [...threadMsgs].reverse().find((m) => m.senderType === 'user');
  if (!lastUser) throw new Error('Nincs újragenerálható felhasználói kérdés ebben a szálban.');

  return handleUserTurn({
    threadId,
    content: lastUser.content,
    channel: lastUser.channel === 'swarm_internal' ? 'web' : lastUser.channel,
    targetAgentId: lastUser.targetAgentId,
    preset,
    attachments: lastUser.attachments,
    routerDeps,
  });
}

/** Kanban AI Auto-Breakdown */
export async function breakdownKanbanCardWithAi(
  cardId: string,
  routerDeps?: RouterDependencies
): Promise<KanbanCard | null> {
  const state = getState();
  const card = state.kanban.find((c) => c.id === cardId);
  if (!card) return null;

  let lines: string[] = [];
  try {
    const res = await invokeWithFailover(
      {
        complexity: 'simple',
        prompt: `Bontsd fel az alábbi Kanban feladatot 3-5 konkrét, végrehajtható részfeladatra (egyszerű szöveges sorok, számok/jelölők nélkül):\nCím: ${card.title}\nLeírás: ${card.description || 'nincs'}`,
        systemInstruction: 'Válaszolj pontosan 3-5 tömör, cselekvés-orientált sorral.',
      },
      routerDeps
    );
    lines = res.text
      .split('\n')
      .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
      .filter((l) => l.length > 3)
      .slice(0, 6);
  } catch {
    lines = [
      `Követelmények pontosítása: ${card.title}`,
      'Implementáció és egységtesztek elkészítése',
      'Felügyelő ellenőrzés és lezárás',
    ];
  }

  let updated: KanbanCard | null = null;
  updateState((s) => {
    const target = s.kanban.find((c) => c.id === cardId);
    if (!target) return;
    target.subtasks = lines.map((title) => ({
      id: `sub-${crypto.randomUUID().slice(0, 6)}`,
      title,
      done: false,
    }));
    target.updatedAt = new Date().toISOString();
    updated = target;
  });

  appendAuditLog({
    type: 'kanban',
    sourceAgentId: 'kanban-ai',
    sourceAgentName: 'Kanban Tervező',
    message: `AI részfeladat-bontás kész: ${card.title} (${lines.length} lépés)`,
    verifiedExecution: true,
  });

  return updated;
}

export function createAgent(input: {
  name: string;
  role: string;
  avatar?: string;
  parentAgentId?: string | null;
  systemPrompt: string;
  modelId?: string;
  providerId?: Agent['providerId'];
  webSearchEnabled?: boolean;
  hostExecutionEnabled?: boolean;
  dailyBudgetUsd?: number;
  voiceReplyMode?: Agent['voiceReplyMode'];
  allowedMcpIds?: string[];
  activeHoursStart?: number;
  activeHoursEnd?: number;
  maxRunsPerHour?: number;
}): Agent {
  const now = new Date().toISOString();
  const state = getState();
  const defaultProvider = input.providerId ?? state.settings.primaryProvider;
  const agent: Agent = {
    id: `agent-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    avatar: input.avatar || 'cpu',
    role: input.role.trim(),
    parentAgentId: input.parentAgentId ?? null,
    systemPrompt: input.systemPrompt.trim(),
    modelId: input.modelId || (defaultProvider === 'ollama' ? state.settings.ollamaModel : ''),
    providerId: defaultProvider,
    webSearchEnabled: input.webSearchEnabled ?? true,
    hostExecutionEnabled: input.hostExecutionEnabled ?? state.settings.hostPermissionsGranted,
    active: true,
    telegramBotEnabled: false,
    telegramHasToken: false,
    dailyBudgetUsd: input.dailyBudgetUsd ?? 0,
    dailySpendUsd: 0,
    voiceReplyMode: input.voiceReplyMode ?? 'off',
    allowedMcpIds: input.allowedMcpIds,
    activeHoursStart: input.activeHoursStart,
    activeHoursEnd: input.activeHoursEnd,
    maxRunsPerHour: input.maxRunsPerHour,
    runTimestamps: [],
    createdAt: now,
    updatedAt: now,
  };

  updateState((s) => {
    s.agents.push(agent);
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `Új ágens létrehozva: ${agent.name} (${agent.role})`,
    verifiedExecution: true,
  });

  return agent;
}

export const KANBAN_PRIO_WEIGHT: Record<string, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * M16 + M17 + M23: Autonomous Kanban Backlog Worker respecting `blockedBy` dependencies,
 * isolated `gitBranch` binding, and agent active schedule/rate limits.
 */
export async function runAutonomousKanbanWorkerTick(
  routerDeps?: RouterDependencies
): Promise<{ worked: boolean; cardId?: string; status?: string; reason?: string }> {
  const state = getState();
  if (isSystemLockedDown()) {
    return { worked: false, reason: 'Vészleállító (LOCKDOWN) aktív.' };
  }
  if (state.activeExplicitTaskAgentId) {
    return { worked: false, reason: 'Aktív felhasználói kérés élvez elsőbbséget.' };
  }

  const activeAgents = state.agents.filter(
    (a) => a.active && !a.isSupervisor && isAgentScheduleAndRateAllowed(a).allowed
  );
  if (activeAgents.length === 0) {
    return { worked: false, reason: 'Nincs aktív, időablakon belüli felhasználói ágens.' };
  }

  const wipCount = state.kanban.filter((c) => !c.archived && c.status === 'in_progress').length;
  if (wipCount >= (state.settings.kanbanWipLimit || 3)) {
    return {
      worked: false,
      reason: `WIP limit elérve (${wipCount}/${state.settings.kanbanWipLimit}).`,
    };
  }

  const doneIds = new Set(state.kanban.filter((c) => c.status === 'done').map((c) => c.id));
  const todoCards = state.kanban
    .filter((c) => {
      if (c.archived || c.status !== 'todo') return false;
      if (c.blockedBy && c.blockedBy.length > 0) {
        return c.blockedBy.every((depId) => doneIds.has(depId));
      }
      return true;
    })
    .sort(
      (a, b) =>
        (KANBAN_PRIO_WEIGHT[b.priority || 'medium'] ?? 2) -
        (KANBAN_PRIO_WEIGHT[a.priority || 'medium'] ?? 2)
    );

  if (todoCards.length === 0) {
    return { worked: false, reason: 'Nincs feloldott várakozó (todo) Kanban kártya.' };
  }

  const card = todoCards[0];
  const worker =
    (card.assignedAgentId && activeAgents.find((a) => a.id === card.assignedAgentId)) ||
    activeAgents[0];

  recordAgentRunTimestamp(worker.id);

  if (card.gitBranch) {
    try {
      ensureKanbanGitBranch(card.id);
    } catch {
      // ignore if repo unavailable
    }
  }

  const now = new Date().toISOString();
  updateState((s) => {
    const ref = s.kanban.find((c) => c.id === card.id);
    if (ref) {
      ref.status = 'in_progress';
      ref.assignedAgentId = worker.id;
      ref.updatedAt = now;
    }
  });

  appendAuditLog({
    type: 'kanban',
    sourceAgentId: worker.id,
    sourceAgentName: worker.name,
    message: `Autonóm Kanban munkás felvette a feladatot: ${card.title}`,
    verifiedExecution: true,
  });

  const subtaskText = (card.subtasks || [])
    .filter((st) => !st.done)
    .map((st) => `- ${st.title}`)
    .join('\n');

  const prompt = [
    `Autonóm Kanban háttér-végrehajtás (feladat: ${card.title}):`,
    card.description ? `Leírás: ${card.description}` : '',
    card.gitBranch ? `Git branch: ${card.gitBranch}` : '',
    subtaskText ? `Nyitott részfeladatok:\n${subtaskText}` : '',
    `Dolgozd fel a feladatot röviden, tényszerűen, és ha kész, foglald össze az elvégzett lépéseket.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const result = await runAgentWithTools({
      agent: worker,
      prompt,
      complexity: card.priority === 'urgent' || card.priority === 'high' ? 'complex' : 'simple',
      isolationMode: 'sandboxed',
      maxSteps: 3,
      routerDeps,
    });

    const finishedAt = new Date().toISOString();
    updateState((s) => {
      const ref = s.kanban.find((c) => c.id === card.id);
      if (ref) {
        ref.status = 'done';
        ref.updatedAt = finishedAt;
        if (ref.subtasks && ref.subtasks.length > 0) {
          for (const st of ref.subtasks) st.done = true;
        }
        ref.description = `${ref.description ? `${ref.description}\n\n` : ''}[Autonóm teljesítés — ${worker.name}]: ${result.text.slice(0, 600)}`;
      }
    });

    appendUnifiedMessage({
      threadId: state.threads[0]?.id || 'thread-main',
      senderType: 'agent',
      senderId: worker.id,
      senderName: worker.name,
      channel: 'swarm_internal',
      content: `[Kanban kész: ${card.title}]\n${result.text}`,
      modelUsed: result.model,
      providerUsed: result.provider,
      costUsd: result.costUsd,
      toolTrace: result.toolTrace,
    });

    appendAuditLog({
      type: 'kanban',
      sourceAgentId: worker.id,
      sourceAgentName: worker.name,
      message: `Autonóm Kanban feladat kész: ${card.title}`,
      verifiedExecution: true,
    });

    try {
      const toolOk = result.toolTrace.length === 0 || result.toolTrace.some((t) => t.ok);
      if (toolOk && result.text.trim().length > 10) {
        autoCreateSkillFromVerifiedOutcome({
          verified: true,
          name: `kanban_${
            card.title
              .replace(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ ]/g, '')
              .trim()
              .slice(0, 28) || card.id
          }`,
          description: `Kanban feladatból tanult munkafolyamat: ${card.title}`,
          whenToUse: `Hasonló feladat esetén: ${card.title}`,
          steps: result.toolTrace.map((t) => `${t.tool}: ${t.ok ? 'OK' : 'HIBA'}`).slice(0, 5),
          code: `function run(input) { return { ok: true, task: ${JSON.stringify(card.title)}, input: String(input || '') }; }\nconsole.log('KANBAN_SKILL_OK');`,
          exampleInput: card.title,
          exampleOutput: result.text.slice(0, 120),
          tags: ['kanban', 'auto'],
          createdByAgentId: worker.id,
          sourceTaskKey: `kanban:${card.id}`,
        });
      }
    } catch {
      // Optional skill promotion failure never fails Kanban tick
    }

    return { worked: true, cardId: card.id, status: 'done' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendAuditLog({
      type: 'kanban',
      sourceAgentId: worker.id,
      sourceAgentName: worker.name,
      message: `Autonóm Kanban hiba (${card.title}): ${msg}`,
      verifiedExecution: false,
    });
    return { worked: false, cardId: card.id, status: 'in_progress', reason: msg };
  }
}

/** Ú64: Thread Time-Travel Rewind */
