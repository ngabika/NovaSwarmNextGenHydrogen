import {
  type Agent,
  type ExecutionPreset,
  type KanbanCard,
  type KanbanPriority,
  type KanbanStatus,
  type MessageAttachment,
  type PromptTemplate,
  type SessionIsolationMode,
} from '../../shared/types';
import {
  breakdownKanbanCardWithAi,
  createAgent,
  forkThreadFromMessage,
  handleCouncilTurn,
  handleUserTurn,
  regenerateLastTurn,
  runAutonomousKanbanWorkerTick,
} from '../agents/engine';
import { ensureKanbanGitBranch } from '../infra/hostAdmin';
import { ensureKanbanWorktree, removeKanbanWorktree } from '../infra/superAdmin';
import { generateImageArtifactWithGemini, transcribeAudioBuffer } from '../providers/router';
import { appendAuditLog, getState, setAgentTelegramTokenSecret, updateState } from '../state/store';
import { speakOnHostSpeaker } from '../system/ops';
import { handleApiError } from './routeError';
import express from 'express';
import crypto from 'node:crypto';

export function registerChatAgentKanbanRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Unified Chat & Threads (with isolationMode, SSE streaming, Council Mode, Templates & Media)
  router.post('/threads', (req, res) => {
    const { title, folder, isolationMode } = req.body as {
      title?: string;
      folder?: string;
      isolationMode?: SessionIsolationMode;
    };
    const now = new Date().toISOString();
    const thread = {
      id: `thread-${crypto.randomUUID().slice(0, 8)}`,
      title: (title || 'Új beszélgetés').trim(),
      folder: (folder || 'Általános').trim(),
      isolationMode: isolationMode || 'sandboxed',
      channelSource: 'web' as const,
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.threads.unshift(thread);
    });
    broadcastEvent('state:updated');
    res.json({ thread });
  });

  router.post('/chat/send', async (req, res) => {
    try {
      const { threadId, content, targetAgentId, attachments, preset } = req.body as {
        threadId?: string;
        content: string;
        targetAgentId?: string | null;
        attachments?: MessageAttachment[];
        preset?: ExecutionPreset;
      };
      if (!content?.trim() && (!attachments || attachments.length === 0)) {
        return res.status(400).json({ error: 'Üres üzenet nem küldhető.' });
      }
      const state = getState();
      const targetThread = threadId || state.threads[0]?.id || 'thread-main';
      const result = await handleUserTurn({
        threadId: targetThread,
        content: (content || '').trim() || 'Elemezd a mellékletet.',
        channel: 'web',
        targetAgentId,
        preset: preset || state.settings.defaultPreset,
        attachments,
      });

      if (state.settings.ttsHostSpeakerEnabled) {
        speakOnHostSpeaker(result.coordinatorReply.content);
      }

      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/chat/stream', async (req, res) => {
    const { threadId, content, targetAgentId, attachments, preset } = req.body as {
      threadId?: string;
      content: string;
      targetAgentId?: string | null;
      attachments?: MessageAttachment[];
      preset?: ExecutionPreset;
    };
    if (!content?.trim() && (!attachments || attachments.length === 0)) {
      return res.status(400).json({ error: 'Üres üzenet nem küldhető.' });
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    const sendSse = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };
    try {
      const state = getState();
      const targetThread = threadId || state.threads[0]?.id || 'thread-main';
      const result = await handleUserTurn({
        threadId: targetThread,
        content: (content || '').trim() || 'Elemezd a mellékletet.',
        channel: 'web',
        targetAgentId,
        preset: preset || state.settings.defaultPreset,
        attachments,
        onStreamDelta: (delta) => sendSse('delta', { delta }),
      });
      if (state.settings.ttsHostSpeakerEnabled) {
        speakOnHostSpeaker(result.coordinatorReply.content);
      }
      broadcastEvent('state:updated');
      sendSse('done', result);
    } catch (err) {
      sendSse('error', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  router.post('/chat/council', async (req, res) => {
    try {
      const { threadId, content, preset } = req.body as {
        threadId?: string;
        content: string;
        preset?: ExecutionPreset;
      };
      if (!content?.trim())
        return res.status(400).json({ error: 'Kérdés kötelező a konziliumhoz.' });
      const state = getState();
      const result = await handleCouncilTurn({
        threadId: threadId || state.threads[0]?.id || 'thread-main',
        content: content.trim(),
        preset: preset || state.settings.defaultPreset,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/chat/fork', (req, res) => {
    try {
      const { threadId, messageId } = req.body as { threadId: string; messageId: string };
      if (!threadId || !messageId)
        return res.status(400).json({ error: 'Szál és üzenet ID kötelező.' });
      const out = forkThreadFromMessage(threadId, messageId);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/chat/regenerate', async (req, res) => {
    try {
      const { threadId, preset } = req.body as { threadId?: string; preset?: ExecutionPreset };
      const state = getState();
      const out = await regenerateLastTurn(
        threadId || state.threads[0]?.id || 'thread-main',
        preset || state.settings.defaultPreset
      );
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // M10: Prompt Templates
  router.get('/templates', (_req, res) => {
    res.json({ templates: getState().promptTemplates });
  });

  router.post('/templates', (req, res) => {
    const { title, command, body, category } = req.body as Partial<PromptTemplate>;
    if (!title?.trim() || !command?.trim() || !body?.trim()) {
      return res.status(400).json({ error: 'Cím, /parancs és sablon szöveg kötelező.' });
    }
    const cleanCmd = command.trim().startsWith('/')
      ? command.trim().toLowerCase()
      : `/${command.trim().toLowerCase()}`;
    const tpl: PromptTemplate = {
      id: `tpl-${crypto.randomUUID().slice(0, 6)}`,
      title: title.trim(),
      command: cleanCmd,
      body: body.trim(),
      category: (category || 'Egyéni').trim(),
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.promptTemplates.unshift(tpl);
    });
    broadcastEvent('state:updated');
    res.json({ template: tpl });
  });

  router.delete('/templates/:id', (req, res) => {
    updateState((s) => {
      s.promptTemplates = s.promptTemplates.filter((t) => t.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú4, Ú5, Ú20: Media Generation, Audio Transcription & Artifacts
  router.get('/artifacts', (_req, res) => {
    res.json({ artifacts: getState().artifacts });
  });

  router.post('/artifacts', (req, res) => {
    const { kind, title, mimeType, urlOrContent } = req.body as {
      kind: 'html_app' | 'chart_svg' | 'image';
      title: string;
      mimeType?: string;
      urlOrContent: string;
    };
    if (!title?.trim() || !urlOrContent?.trim()) {
      return res.status(400).json({ error: 'Cím és tartalom kötelező.' });
    }
    const art = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`,
      kind: kind || 'html_app',
      title: title.trim(),
      mimeType: mimeType || 'text/html',
      urlOrContent,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.artifacts.unshift(art);
      s.artifacts = s.artifacts.slice(0, 50);
    });
    broadcastEvent('state:updated');
    res.json({ artifact: art });
  });

  router.delete('/artifacts/:id', (req, res) => {
    updateState((s) => {
      s.artifacts = s.artifacts.filter((a) => a.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/media/generate-image', async (req, res) => {
    try {
      const { prompt } = req.body as { prompt: string };
      if (!prompt?.trim()) return res.status(400).json({ error: 'Képleírás (prompt) kötelező.' });
      const artifact = await generateImageArtifactWithGemini({ prompt: prompt.trim() });
      broadcastEvent('state:updated');
      res.json({ artifact });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/media/transcribe', async (req, res) => {
    try {
      const { mimeType, dataBase64, languageHint } = req.body as {
        mimeType?: string;
        dataBase64: string;
        languageHint?: string;
      };
      if (!dataBase64?.trim())
        return res.status(400).json({ error: 'Hanganyag (base64) kötelező.' });
      const result = await transcribeAudioBuffer({
        mimeType: mimeType || 'audio/webm',
        dataBase64,
      });
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Agents & Hierarchy + Per-Agent Telegram Bot & Budget
  router.post('/agents', (req, res) => {
    try {
      const body = req.body as Partial<Agent>;
      if (!body.name?.trim()) {
        return res.status(400).json({ error: 'Az ágens neve kötelező.' });
      }
      const agent = createAgent({
        name: body.name,
        role: body.role || 'Specialista',
        avatar: body.avatar,
        parentAgentId: body.parentAgentId ?? null,
        systemPrompt: body.systemPrompt || 'Autonóm AI specialista ágens.',
        modelId: body.modelId,
        providerId: body.providerId,
        webSearchEnabled: body.webSearchEnabled,
        hostExecutionEnabled: body.hostExecutionEnabled,
        dailyBudgetUsd: body.dailyBudgetUsd,
        voiceReplyMode: body.voiceReplyMode,
      });
      broadcastEvent('state:updated');
      res.json({ agent });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/agents/:id', (req, res) => {
    const patch = req.body as Partial<Agent> & { agentTelegramToken?: string };
    let updated: Agent | null = null;
    updateState((s) => {
      const target = s.agents.find((a) => a.id === req.params.id);
      if (!target) return;
      if (typeof patch.name === 'string') target.name = patch.name.trim();
      if (typeof patch.role === 'string') target.role = patch.role.trim();
      if (patch.parentAgentId !== undefined && !target.isSupervisor) {
        target.parentAgentId = patch.parentAgentId;
      }
      if (typeof patch.systemPrompt === 'string') target.systemPrompt = patch.systemPrompt;
      if (typeof patch.modelId === 'string') target.modelId = patch.modelId;
      if (patch.providerId) target.providerId = patch.providerId;
      if (typeof patch.webSearchEnabled === 'boolean')
        target.webSearchEnabled = patch.webSearchEnabled;
      if (typeof patch.hostExecutionEnabled === 'boolean') {
        target.hostExecutionEnabled = patch.hostExecutionEnabled;
      }
      if (typeof patch.active === 'boolean' && !target.isSupervisor) target.active = patch.active;
      if (typeof patch.telegramBotEnabled === 'boolean')
        target.telegramBotEnabled = patch.telegramBotEnabled;
      if (typeof patch.telegramBotUsername === 'string')
        target.telegramBotUsername = patch.telegramBotUsername.trim();
      if (typeof patch.dailyBudgetUsd === 'number')
        target.dailyBudgetUsd = Math.max(0, patch.dailyBudgetUsd);
      if (patch.voiceReplyMode) target.voiceReplyMode = patch.voiceReplyMode;
      if (Array.isArray(patch.allowedMcpIds)) target.allowedMcpIds = patch.allowedMcpIds;
      if (Array.isArray(patch.modelChain)) target.modelChain = patch.modelChain;
      if (typeof patch.activeHoursStart === 'number') {
        target.activeHoursStart = Math.max(0, Math.min(23, Math.round(patch.activeHoursStart)));
      }
      if (typeof patch.activeHoursEnd === 'number') {
        target.activeHoursEnd = Math.max(0, Math.min(23, Math.round(patch.activeHoursEnd)));
      }
      if (typeof patch.maxRunsPerHour === 'number') {
        target.maxRunsPerHour = Math.max(0, Math.round(patch.maxRunsPerHour));
      }
      if (typeof patch.agentTelegramToken === 'string' && patch.agentTelegramToken.trim()) {
        setAgentTelegramTokenSecret(target.id, patch.agentTelegramToken.trim());
        target.telegramHasToken = true;
        target.telegramBotEnabled = true;
      }
      target.updatedAt = new Date().toISOString();
      updated = target;
    });
    if (!updated) return res.status(404).json({ error: 'Ágens nem található.' });
    broadcastEvent('state:updated');
    res.json({ agent: updated });
  });

  router.delete('/agents/:id', (req, res) => {
    const state = getState();
    const target = state.agents.find((a) => a.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Ágens nem található.' });
    if (target.isSupervisor) {
      return res.status(403).json({ error: 'Az állandó Felügyelő Auditor ágens nem törölhető.' });
    }
    setAgentTelegramTokenSecret(target.id, '');
    updateState((s) => {
      s.agents = s.agents.filter((a) => a.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Rich Kanban (Priority, Subtasks, AI Auto-Breakdown, Dependencies M16, Git Branch M17)
  router.post('/kanban', (req, res) => {
    const {
      title,
      description,
      status,
      assignedAgentId,
      priority,
      project,
      blockedBy,
      gitBranch,
      sprintName,
      estimatedMinutes,
    } = req.body as Partial<KanbanCard>;
    if (!title?.trim()) return res.status(400).json({ error: 'Kártya címe kötelező.' });
    const now = new Date().toISOString();
    const card: KanbanCard = {
      id: `card-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      description: (description || '').trim(),
      status: status || 'todo',
      assignedAgentId: assignedAgentId ?? null,
      priority: (priority as KanbanPriority) || 'medium',
      subtasks: [],
      archived: false,
      project: project?.trim() || undefined,
      blockedBy: Array.isArray(blockedBy) ? blockedBy : [],
      gitBranch: gitBranch?.trim() || undefined,
      sprintName: sprintName?.trim() || undefined,
      estimatedMinutes:
        typeof estimatedMinutes === 'number' && Number.isFinite(estimatedMinutes)
          ? estimatedMinutes
          : undefined,
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.kanban.unshift(card);
    });
    appendAuditLog({
      type: 'kanban',
      sourceAgentId: assignedAgentId || 'user',
      sourceAgentName: 'Kanban',
      message: `Új kártya: ${card.title} [${card.status}/${card.priority}]`,
    });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.patch('/kanban/:id', (req, res) => {
    const {
      status,
      title,
      description,
      assignedAgentId,
      priority,
      archived,
      blockedBy,
      gitBranch,
      sprintName,
      estimatedMinutes,
      actualMinutes,
    } = req.body as {
      status?: KanbanStatus;
      title?: string;
      description?: string;
      assignedAgentId?: string | null;
      priority?: KanbanPriority;
      archived?: boolean;
      blockedBy?: string[];
      gitBranch?: string;
      sprintName?: string;
      estimatedMinutes?: number;
      actualMinutes?: number;
    };
    let card: KanbanCard | null = null;
    updateState((s) => {
      const target = s.kanban.find((c) => c.id === req.params.id);
      if (!target) return;
      if (status) target.status = status;
      if (typeof title === 'string') target.title = title;
      if (typeof description === 'string') target.description = description;
      if (assignedAgentId !== undefined) target.assignedAgentId = assignedAgentId;
      if (priority) target.priority = priority;
      if (typeof archived === 'boolean') target.archived = archived;
      if (Array.isArray(blockedBy)) target.blockedBy = blockedBy;
      if (typeof gitBranch === 'string') target.gitBranch = gitBranch.trim() || undefined;
      if (typeof sprintName === 'string') target.sprintName = sprintName.trim() || undefined;
      if (typeof estimatedMinutes === 'number')
        target.estimatedMinutes = Math.max(0, estimatedMinutes);
      if (typeof actualMinutes === 'number') target.actualMinutes = Math.max(0, actualMinutes);
      target.updatedAt = new Date().toISOString();
      card = target;
    });
    if (!card) return res.status(404).json({ error: 'Kanban kártya nem található.' });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.post('/kanban/:id/branch', (req, res) => {
    const outcome = ensureKanbanGitBranch(req.params.id);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/kanban/:id/worktree', (req, res) => {
    try {
      const outcome = ensureKanbanWorktree(req.params.id);
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/kanban/:id/worktree', (req, res) => {
    const outcome = removeKanbanWorktree(req.params.id);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/kanban/:id/breakdown', async (req, res) => {
    const card = await breakdownKanbanCardWithAi(req.params.id);
    if (!card) return res.status(404).json({ error: 'Kanban kártya nem található.' });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.post('/kanban/:id/subtasks/:subId/toggle', (req, res) => {
    let updated: KanbanCard | null = null;
    updateState((s) => {
      const card = s.kanban.find((c) => c.id === req.params.id);
      const sub = card?.subtasks?.find((x) => x.id === req.params.subId);
      if (card && sub) {
        sub.done = !sub.done;
        card.updatedAt = new Date().toISOString();
        updated = card;
      }
    });
    if (!updated) return res.status(404).json({ error: 'Részfeladat nem található.' });
    broadcastEvent('state:updated');
    res.json({ card: updated });
  });

  router.delete('/kanban/:id', (req, res) => {
    updateState((s) => {
      s.kanban = s.kanban.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/kanban/worker/run', async (_req, res) => {
    try {
      const outcome = await runAutonomousKanbanWorkerTick();
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });
}
