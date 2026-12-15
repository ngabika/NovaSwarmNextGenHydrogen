import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  CheckSquare,
  Code2,
  Copy,
  Eye,
  FileAudio,
  FolderPlus,
  GitBranch,
  ImagePlus,
  Lightbulb,
  Mic,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Slash,
  Sparkles,
  Square,
  StopCircle,
  Trash2,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  Agent,
  ChatThread,
  ExecutionPreset,
  IdeaItem,
  IdeaStatus,
  KanbanCard,
  KanbanPriority,
  KanbanStatus,
  LanguageCode,
  MediaArtifact,
  MessageAttachment,
  PromptTemplate,
  SessionIsolationMode,
  Settings,
  UnifiedMessage,
} from '../../../shared/types';
import { speakBrowserTts, SUPPORTED_LANGUAGES, useLocale } from '../../locales/translations';
import { getImageGenerationAvailability } from '../settings/mediaAvailability';
import { SwarmChatViewSection1 } from '../SwarmChatView/SwarmChatViewSection1';
import { SwarmChatViewSection2 } from '../SwarmChatView/SwarmChatViewSection2';

export function SwarmChatViewPart1(props: { ctx: Record<string, any> }) {
  const {
    ageHours,
    assigneeName,
    blockingCards,
    card,
    isAged,
    handleAiBreakdown,
    handleArchiveCard,
    handleBindBranch,
    handleDeleteCard,
    handleMoveCard,
    handleToggleSubtask,
    handleToggleWorktree,
    t,
    tx,
  } = props.ctx;
  return (
    <>
      <div
        key={card.id}
        className={`p-3 border rounded-lg space-y-1.5 ${
          isAged ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900">{card.title}</div>
            <div className="text-[11px] font-mono text-slate-500">
              {card.priority || 'medium'} · {assigneeName}
              {card.sprintName ? ` · sprint:${card.sprintName}` : ''}
              {typeof card.estimatedMinutes === 'number'
                ? ` · ${tx('{0}/{1} perc', card.actualMinutes ?? 0, card.estimatedMinutes)}`
                : ''}
              {card.gitBranch ? ` · git:${card.gitBranch}` : ''}
              {card.worktreePath ? ` · wt:${card.worktreePath}` : ''}
              {isAged ? ` ${tx('· BEAKADVA ({0}h)', ageHours)}` : ''}
            </div>
            {blockingCards.length > 0 && (
              <div className="text-[11px] font-mono text-amber-800">
                {tx('Blokkolva:')} {blockingCards.map((b: any) => b.title).join(', ')}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              title={tx('Git Branch létrehozása / kötése ehhez a kártyához')}
              onClick={() => void handleBindBranch(card.id)}
              className="text-slate-500 hover:text-slate-900"
            >
              <GitBranch className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={
                card.worktreePath
                  ? tx('Külön munkamappa leválasztása')
                  : tx('Elkülönített Git munkamappa csatolása')
              }
              onClick={() => void handleToggleWorktree(card)}
              className={`px-1 py-0.5 text-[10px] font-mono border rounded ${
                card.worktreePath
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'text-slate-500 border-slate-300 hover:text-slate-900'
              }`}
            >
              WT
            </button>
            <button
              type="button"
              title={tx('AI részfeladat-bontás')}
              onClick={() => void handleAiBreakdown(card.id)}
              className="text-slate-500 hover:text-slate-900"
            >
              <Sparkles className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={card.archived ? tx('Visszaállítás') : tx('Archiválás')}
              onClick={() => void handleArchiveCard(card)}
              className="text-slate-400 hover:text-slate-700"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={tx('Delete card {0}', card.title)}
              onClick={() => void handleDeleteCard(card.id)}
              className="text-slate-400 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {card.description && <p className="text-xs text-slate-600">{card.description}</p>}
        {card.subtasks && card.subtasks.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-slate-200">
            {card.subtasks.map((sub: any) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => void handleToggleSubtask(card.id, sub.id)}
                className="flex items-center gap-1.5 text-[11px] text-start text-slate-700 hover:text-slate-900 w-full"
              >
                {sub.done ? (
                  <CheckSquare className="h-3 w-3 text-emerald-700 shrink-0" />
                ) : (
                  <Square className="h-3 w-3 text-slate-400 shrink-0" />
                )}
                <span className={sub.done ? 'line-through text-slate-400' : ''}>{sub.title}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 pt-1">
          {(['todo', 'in_progress', 'done'] as KanbanStatus[]).map((target: any) => (
            <button
              key={target}
              type="button"
              disabled={card.status === target}
              onClick={() => void handleMoveCard(card.id, target)}
              className={`px-2 py-0.5 text-[11px] rounded border whitespace-nowrap shrink-0 ${
                card.status === target
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {target === 'todo'
                ? t('todo')
                : target === 'in_progress'
                  ? t('inProgress')
                  : t('done')}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
