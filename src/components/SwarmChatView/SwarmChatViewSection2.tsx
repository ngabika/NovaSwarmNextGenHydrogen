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

export function SwarmChatViewSection2(props: { ctx: Record<string, any> }) {
  const {
    agents,
    artifacts,
    expandedIdeaId,
    filteredIdeas,
    handleAddCard,
    handleAddIdea,
    handleAddIdeaComment,
    handleIdeaStatus,
    handlePromoteIdea,
    handleRunKanbanWorker,
    ideaComment,
    ideaDesc,
    ideaEffort,
    ideaFilter,
    ideaImpact,
    ideaTitle,
    ideas,
    inProgressCount,
    input,
    kanban,
    newCardBlockedBy,
    newCardDesc,
    newCardEstMins,
    newCardPriority,
    newCardSprint,
    newCardTitle,
    onRefreshState,
    renderKanbanCard,
    rightTab,
    selectedArtifact,
    setExpandedIdeaId,
    setIdeaComment,
    setIdeaDesc,
    setIdeaEffort,
    setIdeaFilter,
    setIdeaImpact,
    setIdeaTitle,
    setNewCardBlockedBy,
    setNewCardDesc,
    setNewCardEstMins,
    setNewCardPriority,
    setNewCardSprint,
    setNewCardTitle,
    setRightTab,
    setSelectedArtifactId,
    setShowArchived,
    setSwimlane,
    settings,
    showArchived,
    swimlane,
    t,
    tx,
    visibleKanban,
    workerMsg,
    workerRunning,
  } = props.ctx;
  return (
    <>
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setRightTab('kanban')}
              className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                rightTab === 'kanban' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t('kanbanTitle')} ({visibleKanban.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab('ideas')}
              className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                rightTab === 'ideas' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              {tx('Ötletláda (')}
              {ideas.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab('artifacts')}
              className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                rightTab === 'artifacts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              {tx('Artifaktok (')}
              {artifacts.length})
            </button>
          </div>

          {rightTab === 'kanban' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`font-mono tabular-nums ${
                  inProgressCount > settings.kanbanWipLimit
                    ? 'text-red-700 font-semibold'
                    : 'text-slate-500'
                }`}
              >
                WIP {inProgressCount}/{settings.kanbanWipLimit}
              </span>
              <select
                value={swimlane}
                onChange={(e: any) =>
                  setSwimlane(e.target.value as 'none' | 'priority' | 'assignee')
                }
                aria-label={tx('Kanban swimlane')}
                className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white"
              >
                <option value="none">{tx('Normál nézet')}</option>
                <option value="priority">{tx('Swimlane: Prioritás')}</option>
                <option value="assignee">{tx('Swimlane: Felelős')}</option>
              </select>
              <button
                type="button"
                onClick={() => setShowArchived((v: any) => !v)}
                className={`px-2 py-1 text-[11px] border rounded ${
                  showArchived
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                {tx('Archív')}
              </button>
              <button
                type="button"
                disabled={workerRunning}
                onClick={() => void handleRunKanbanWorker()}
                title={tx('Autonóm Kanban Backlog Munkás azonnali futtatása')}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-slate-900 text-white rounded hover:bg-slate-800 disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                {tx('Munkás Fut')}
              </button>
            </div>
          )}
        </div>

        {workerMsg && rightTab === 'kanban' && (
          <div className="mt-2 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono text-slate-700">
            {workerMsg}
          </div>
        )}

        {rightTab === 'kanban' ? (
          <>
            <form onSubmit={handleAddCard} className="py-3 border-b border-slate-100 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCardTitle}
                  onChange={(e: any) => setNewCardTitle(e.target.value)}
                  placeholder={tx('Feladat címe...')}
                  aria-label={tx('Kanban card title')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
                <select
                  value={newCardPriority}
                  onChange={(e: any) => setNewCardPriority(e.target.value as KanbanPriority)}
                  aria-label={tx('Kanban priority')}
                  className="px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                  <option value="urgent">urgent</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('addCard')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newCardDesc}
                  onChange={(e: any) => setNewCardDesc(e.target.value)}
                  placeholder={tx('Részletek (opcionális)...')}
                  aria-label={tx('Kanban card description')}
                  className="px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
                <select
                  value={newCardBlockedBy}
                  onChange={(e: any) => setNewCardBlockedBy(e.target.value)}
                  aria-label={tx('Előfeltétel (blocked by)')}
                  className="px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                >
                  <option value="">{tx('Nincs blokkoló előfeltétel')}</option>
                  {kanban
                    .filter((c: any) => !c.archived && c.status !== 'done')
                    .map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {tx('Előfeltétel:')} {c.title}
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  value={newCardSprint}
                  onChange={(e: any) => setNewCardSprint(e.target.value)}
                  placeholder={tx('Sprint neve (opc.)')}
                  className="px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
                <input
                  type="number"
                  min="0"
                  value={newCardEstMins}
                  onChange={(e: any) => setNewCardEstMins(e.target.value)}
                  placeholder={tx('Becsült idő (perc, opc.)')}
                  className="px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                />
              </div>
            </form>

            <div className="flex-1 overflow-y-auto pt-4 space-y-4 max-h-[460px]">
              {visibleKanban.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-12">{t('kanbanEmpty')}</p>
              ) : swimlane === 'none' ? (
                (['todo', 'in_progress', 'done'] as KanbanStatus[]).map((statusKey: any) => {
                  const items = visibleKanban.filter((c: any) => c.status === statusKey);
                  const label =
                    statusKey === 'todo'
                      ? t('todo')
                      : statusKey === 'in_progress'
                        ? t('inProgress')
                        : t('done');
                  return (
                    <div key={statusKey} className="space-y-2">
                      <div className="text-xs font-semibold text-slate-600 flex justify-between">
                        <span>{label}</span>
                        <span className="font-mono tabular-nums">{items.length}</span>
                      </div>
                      {items.map(renderKanbanCard)}
                    </div>
                  );
                })
              ) : swimlane === 'priority' ? (
                (['urgent', 'high', 'medium', 'low'] as KanbanPriority[]).map((prio: any) => {
                  const items = visibleKanban.filter((c: any) => (c.priority || 'medium') === prio);
                  if (items.length === 0) return null;
                  return (
                    <div key={prio} className="space-y-2">
                      <div className="text-xs font-semibold uppercase text-slate-600 flex justify-between">
                        <span>
                          {tx('Prioritás:')} {prio}
                        </span>
                        <span className="font-mono tabular-nums">{items.length}</span>
                      </div>
                      {items.map(renderKanbanCard)}
                    </div>
                  );
                })
              ) : (
                Array.from(
                  new Set(visibleKanban.map((c: any) => c.assignedAgentId || 'unassigned'))
                ).map((aid: any) => {
                  const items = visibleKanban.filter(
                    (c: any) => (c.assignedAgentId || 'unassigned') === aid
                  );
                  const agName = agents.find((a: any) => a.id === aid)?.name || tx('Nincs felelős');
                  return (
                    <div key={aid} className="space-y-2">
                      <div className="text-xs font-semibold text-slate-600 flex justify-between">
                        <span>
                          {tx('Felelős:')} {agName}
                        </span>
                        <span className="font-mono tabular-nums">{items.length}</span>
                      </div>
                      {items.map(renderKanbanCard)}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : rightTab === 'ideas' ? (
          <div className="flex-1 flex flex-col pt-3 space-y-3">
            <form onSubmit={handleAddIdea} className="space-y-2 pb-3 border-b border-slate-100">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ideaTitle}
                  onChange={(e: any) => setIdeaTitle(e.target.value)}
                  placeholder={tx('Új ötlet címe...')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md"
                >
                  {tx('+ Ötlet')}
                </button>
              </div>
              <input
                type="text"
                value={ideaDesc}
                onChange={(e: any) => setIdeaDesc(e.target.value)}
                placeholder={tx('Ötlet leírása...')}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
              />
              <div className="flex items-center gap-4 text-[11px] text-slate-600">
                <label className="flex items-center gap-1.5">
                  {tx('Impact (1-5):')}
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={ideaImpact}
                    onChange={(e: any) => setIdeaImpact(Number(e.target.value))}
                    className="w-12 px-1.5 py-0.5 border border-slate-300 rounded font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  {tx('Effort (1-5):')}
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={ideaEffort}
                    onChange={(e: any) => setIdeaEffort(Number(e.target.value))}
                    className="w-12 px-1.5 py-0.5 border border-slate-300 rounded font-mono"
                  />
                </label>
                <span className="font-mono font-semibold text-slate-900">
                  Score: {ideaImpact - ideaEffort}
                </span>
              </div>
            </form>

            <div className="flex gap-2 text-xs">
              {(['active', 'kanban', 'rejected'] as const).map((f: any) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setIdeaFilter(f)}
                  className={`px-2.5 py-1 rounded border ${
                    ideaFilter === f
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  {f === 'active'
                    ? tx('Aktív')
                    : f === 'kanban'
                      ? tx('Kanbanon')
                      : tx('Elutasítva')}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[380px]">
              {filteredIdeas.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  {tx('Nincs ötlet ebben a nézetben.')}
                </p>
              ) : (
                filteredIdeas.map((idea: any) => (
                  <div
                    key={idea.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIdeaId(expandedIdeaId === idea.id ? null : idea.id)
                        }
                        className="text-start"
                      >
                        <div className="text-sm font-semibold text-slate-900">{idea.title}</div>
                        <div className="text-[11px] font-mono text-slate-600">
                          I{idea.impact}·E{idea.effort} (Score: {idea.score}) · {idea.status} ·{' '}
                          {tx('{0} hsz', idea.comments.length)}
                        </div>
                      </button>
                      {idea.status !== 'kanban' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePromoteIdea(idea.id, true)}
                            className="px-2 py-1 text-[11px] font-medium bg-slate-900 text-white rounded"
                          >
                            {tx('Kanban + AI')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleIdeaStatus(idea.id, 'rejected')}
                            className="px-2 py-1 text-[11px] border border-slate-300 rounded text-slate-600"
                          >
                            {tx('Elutasít')}
                          </button>
                        </div>
                      )}
                    </div>
                    {expandedIdeaId === idea.id && (
                      <div className="pt-2 border-t border-slate-200 space-y-2 text-xs">
                        {idea.description && <p className="text-slate-700">{idea.description}</p>}
                        <div className="space-y-1">
                          {idea.comments.map((c: any) => (
                            <div
                              key={c.id}
                              className="p-1.5 bg-white border border-slate-200 rounded text-[11px]"
                            >
                              <span className="font-semibold">{c.author}:</span> {c.text}
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={ideaComment}
                            onChange={(e: any) => setIdeaComment(e.target.value)}
                            placeholder={tx('Megjegyzés...')}
                            className="flex-1 px-2 py-1 border border-slate-300 rounded text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAddIdeaComment(idea.id)}
                            className="px-2.5 py-1 bg-slate-800 text-white rounded text-xs"
                          >
                            {tx('Küldés')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col pt-3 space-y-3">
            {artifacts.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-500">
                {tx(
                  'Még nincs generált kép, SVG grafikon vagy interaktív HTML artifakt. Használd a varázspálcát a chatben vagy az SVG Generátort a Hubon.'
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {artifacts.map((art: any) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => setSelectedArtifactId(art.id)}
                      className={`px-2.5 py-1 text-xs rounded border whitespace-nowrap shrink-0 ${
                        selectedArtifact?.id === art.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {art.kind} · {art.title}
                    </button>
                  ))}
                </div>
                {selectedArtifact && (
                  <div className="flex-1 border border-slate-200 rounded-lg p-3 bg-slate-50 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{selectedArtifact.title}</span>
                      <button
                        type="button"
                        aria-label={tx('Delete artifact {0}', selectedArtifact.title)}
                        onClick={async () => {
                          await fetch(`/api/artifacts/${selectedArtifact.id}`, {
                            method: 'DELETE',
                          });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {selectedArtifact.kind === 'image' ? (
                      <img
                        src={selectedArtifact.urlOrContent}
                        alt={selectedArtifact.title}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-[380px] object-contain bg-white border border-slate-200 rounded"
                      />
                    ) : selectedArtifact.kind === 'chart_svg' ? (
                      <div className="bg-white border border-slate-200 rounded p-2 overflow-auto">
                        <img
                          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(selectedArtifact.urlOrContent)}`}
                          alt={selectedArtifact.title}
                          className="w-full h-auto"
                        />
                      </div>
                    ) : (
                      <iframe
                        title={selectedArtifact.title}
                        sandbox=""
                        srcDoc={selectedArtifact.urlOrContent}
                        className="w-full h-[380px] bg-white border border-slate-200 rounded"
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
