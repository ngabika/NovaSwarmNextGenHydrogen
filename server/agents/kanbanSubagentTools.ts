import { type Agent, type KanbanCard } from '../../shared/types';
import { createAndValidateSkill } from '../skills/loader';
import { appendAuditLog, getState, updateState } from '../state/store';
import crypto from 'node:crypto';
import type { AgentToolContext, AgentToolResult } from './toolContext';
import { normalizeKanbanStatus, renderKanbanBoard } from './toolInstructionParsing';

export async function handleKanbanSubagentTool(
  ctx: AgentToolContext
): Promise<AgentToolResult | null> {
  const { agent, toolName, args, isolationMode, hasUntrustedContext, isSandboxed } = ctx;
  if (toolName === 'kanban_create') {
    const title = String(args.title || '').trim();
    if (!title) throw new Error('Kanban cím hiányzik.');
    const now = new Date().toISOString();
    const requestedStatus = args.status !== undefined ? normalizeKanbanStatus(args.status) : 'todo';
    if (!requestedStatus) {
      throw new Error(
        `Érvénytelen Kanban státusz: "${String(args.status)}". Használható: todo|in_progress|done.`
      );
    }
    const card: KanbanCard = {
      id: `card-${crypto.randomUUID().slice(0, 8)}`,
      title,
      description: String(args.description || ''),
      status: requestedStatus,
      assignedAgentId: agent.id,
      priority: (args.priority as KanbanCard['priority']) || 'medium',
      subtasks: [],
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.kanban.unshift(card);
    });
    appendAuditLog({
      type: 'kanban',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool kanban_create: ${card.title}`,
      verifiedExecution: true,
    });
    return {
      step: {
        tool: 'kanban_create',
        args: { title, cardId: card.id, status: card.status },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: card.id,
      },
      observation: `Kanban kártya létrehozva — cardId: ${card.id} | cím: ${card.title} | státusz: ${card.status} (visszaigazolva: ${
        getState().kanban.find((c) => c.id === card.id)?.status || 'ismeretlen'
      })`,
    };
  }

  if (toolName === 'kanban_list') {
    // Mindig friss állapotból, oszloponként: mozgatás után azonnal az
    // aktuális oszlopban kell szerepelnie a kártyának.
    const statusFilter =
      typeof args.status === 'string' && args.status.trim()
        ? normalizeKanbanStatus(args.status)
        : null;
    if (typeof args.status === 'string' && args.status.trim() && !statusFilter) {
      throw new Error(
        `Érvénytelen Kanban státusz szűrő: "${args.status}". Használható: todo|in_progress|done.`
      );
    }
    const allCards = getState().kanban;
    const cards = allCards.filter((c) => !statusFilter || c.status === statusFilter);
    const rendered =
      allCards.length > 0
        ? renderKanbanBoard(statusFilter ? cards : allCards)
        : 'Nincs Kanban kártya.';
    return {
      step: {
        tool: 'kanban_list',
        args: statusFilter ? { status: statusFilter } : {},
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${cards.length} kártya`,
      },
      observation: rendered,
    };
  }

  if (toolName === 'kanban_move') {
    const rawRef = String(args.cardId || args.id || args.title || '').trim();
    const status = normalizeKanbanStatus(args.status) || 'in_progress';
    if (args.status !== undefined && !normalizeKanbanStatus(args.status)) {
      throw new Error(
        `Érvénytelen Kanban státusz: "${String(args.status)}". Használható: todo|in_progress|done.`
      );
    }
    let matchedId = '';
    let matchedTitle = '';
    updateState((s) => {
      let c = s.kanban.find((x) => x.id === rawRef);
      if (!c && rawRef) {
        const needle = rawRef.toLowerCase();
        c = s.kanban.find((x) => x.title.toLowerCase().includes(needle));
      }
      if (c) {
        c.status = status;
        c.updatedAt = new Date().toISOString();
        matchedId = c.id;
        matchedTitle = c.title;
      }
    });
    if (!matchedId) {
      const available = getState()
        .kanban.slice(0, 15)
        .map((c) => `${c.id} (${c.title})`)
        .join(', ');
      throw new Error(
        `Kártya nem található: "${rawRef}". Elérhető cardId-k: ${available || 'nincs kártya'}.`
      );
    }
    appendAuditLog({
      type: 'kanban',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool kanban_move: ${matchedId} -> ${status}`,
      verifiedExecution: true,
    });
    return {
      step: {
        tool: 'kanban_move',
        args: { cardId: matchedId, status },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: `${matchedId} -> ${status}`,
      },
      observation: `Kanban kártya mozgatva: ${matchedId} (${matchedTitle}) -> ${status} (lista visszaigazolás: ${
        getState().kanban.find((c) => c.id === matchedId)?.status || 'ismeretlen'
      })`,
    };
  }

  if (toolName === 'spawn_subagent') {
    const name = String(args.name || '').trim();
    const role = String(args.role || 'Specialista').trim();
    const systemPrompt = String(args.systemPrompt || 'Specialista al-ágens.').trim();
    if (!name) throw new Error('Al-ágens név hiányzik.');
    const now = new Date().toISOString();
    const state = getState();
    const child: Agent = {
      id: `agent-${crypto.randomUUID().slice(0, 8)}`,
      name,
      avatar: 'cpu',
      role,
      parentAgentId: agent.id,
      systemPrompt,
      modelId: agent.modelId,
      providerId: agent.providerId,
      webSearchEnabled: agent.webSearchEnabled,
      hostExecutionEnabled: !isSandboxed && state.settings.hostPermissionsGranted,
      active: true,
      dailySpendUsd: 0,
      voiceReplyMode: 'off',
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.agents.push(child);
    });
    appendAuditLog({
      type: 'system',
      sourceAgentId: agent.id,
      sourceAgentName: agent.name,
      message: `Tool spawn_subagent: ${child.name} (${child.role})`,
      verifiedExecution: true,
    });
    return {
      step: {
        tool: 'spawn_subagent',
        args: { name, role },
        ok: true,
        sandboxed: isSandboxed,
        outputPreview: child.id,
      },
      observation: `Új al-ágens létrehozva: ${child.name} (${child.id})`,
    };
  }

  if (toolName === 'create_skill') {
    const name = String(args.name || '').trim();
    const description = String(args.description || '');
    const code = String(args.code || '').trim();
    if (!name || !code) throw new Error('Skill név és kód kötelező.');
    const sk = createAndValidateSkill({ name, description, code, createdByAgentId: agent.id });
    return {
      step: {
        tool: 'create_skill',
        args: { name },
        ok: sk.status === 'verified',
        sandboxed: true,
        outputPreview: sk.status,
      },
      observation: `Skill státusz: ${sk.status}\n${sk.sandboxReport}`,
    };
  }

  /** M19: Per-agent MCP permission matrix enforcement */
  return null;
}
