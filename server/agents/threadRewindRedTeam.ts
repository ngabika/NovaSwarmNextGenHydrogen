import { type Agent, type UnifiedMessage } from '../../shared/types';
import { type RouterDependencies, invokeWithFailover } from '../providers/router';
import { appendAuditLog, appendUnifiedMessage, getState, updateState } from '../state/store';

export function rewindThreadToMessage(
  threadId: string,
  messageId: string
): {
  ok: boolean;
  removedCount: number;
  remainingCount: number;
} {
  const state = getState();
  const threadMsgs = state.messages.filter((m) => m.threadId === threadId);
  const idx = threadMsgs.findIndex((m) => m.id === messageId);
  if (idx < 0) return { ok: false, removedCount: 0, remainingCount: threadMsgs.length };

  const removeIds = new Set(threadMsgs.slice(idx + 1).map((m) => m.id));
  updateState((s) => {
    s.messages = s.messages.filter((m) => !removeIds.has(m.id));
  });
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'thread-rewind',
    sourceAgentName: 'Idővonal Visszapörgető',
    message: `Szál (${threadId}) visszapörgetve a(z) ${messageId} üzenetig (${removeIds.size} későbbi üzenet eltávolítva).`,
    verifiedExecution: true,
  });
  return { ok: true, removedCount: removeIds.size, remainingCount: idx + 1 };
}

/** Ú63: Dual-Agent Red-Team Adversarial Critic */
export async function runRedTeamCritique(params: {
  threadId: string;
  targetMessageId: string;
  routerDeps?: RouterDependencies;
}): Promise<{ critiqueMessage: UnifiedMessage }> {
  const state = getState();
  const target = state.messages.find((m) => m.id === params.targetMessageId);
  if (!target) throw new Error('A vizsgálandó üzenet nem található.');

  const critic = state.agents.find((a) => a.isSupervisor) ||
    state.agents.find((a) => a.active) || {
      id: 'red-team-critic',
      name: 'Red-Team Kritikus',
      role: 'Adverzariális Kritikus',
      modelId: '',
      providerId: state.settings.primaryProvider,
    };

  let critiqueText = '';
  let modelUsed = critic.modelId;
  let providerUsed = critic.providerId;
  let costUsd = 0;

  try {
    const res = await invokeWithFailover(
      {
        prompt: `Vizsgáld meg kritikusan (Red-Team mód) az alábbi választ hibák, logikai rések, teljesíthetetlen állítások vagy biztonsági/stabilitási hiányosságok után kutatva:\n\n"${target.content.slice(0, 2500)}"\n\nAdj tömör, tényszerű ellenőrző listát magyarul.`,
        systemInstruction:
          'Te egy szigorú Red-Team technikai auditor vagy. Ne dicsérj, csak a konkrét kockázatokat és javításokat sorold fel.',
        complexity: 'complex',
        preferredProvider: critic.providerId,
        preferredModel: critic.modelId,
        agentId: critic.id,
        bypassCache: true,
      },
      params.routerDeps
    );
    critiqueText = res.text;
    modelUsed = res.model;
    providerUsed = res.provider;
    costUsd = res.costUsd;
  } catch (err) {
    critiqueText = `Red-Team lokális heurisztikus ellenőrzés (LLM nem elérhető — ${err instanceof Error ? err.message : String(err)}):\n• Válasz hossza: ${target.content.length} karakter\n• Eszközlépések száma: ${target.toolTrace?.length || 0}\n• Ajánlás: Futtass valós tesztet vagy eszköz-ellenőrzést az állítások igazolására.`;
  }

  const critiqueMessage = appendUnifiedMessage({
    threadId: params.threadId,
    senderType: 'agent',
    senderId: 'red-team-critic',
    senderName: 'Red-Team Kritikus',
    channel: 'swarm_internal',
    content: `[Red-Team Kritika -> ${target.senderName}]\n${critiqueText}`,
    modelUsed,
    providerUsed,
    costUsd,
  });

  appendAuditLog({
    type: 'supervisor',
    sourceAgentId: 'red-team-critic',
    sourceAgentName: 'Red-Team Kritikus',
    message: `Red-Team elemzés elkészült a(z) ${target.senderName} válaszáról.`,
    verifiedExecution: true,
  });

  return { critiqueMessage };
}

/** Ú61 + B5: Autonomous Night Shift Worker Cycle with pre-change snapshot, per-change rollback records, and Morning Report */
