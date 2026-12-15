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

export function SwarmChatViewSection1(props: { ctx: Record<string, any> }) {
  const {
    abortRef,
    activeCard,
    activeLang,
    attachImageFile,
    attachments,
    audioInputRef,
    cardError,
    cardLoading,
    continuousVoice,
    copiedId,
    councilRunning,
    doctorMsg,
    fileInputRef,
    handleAudioUpload,
    handleCopyMessage,
    handleCouncil,
    handleCreateTemplate,
    handleCreateThread,
    handleForkFromMessage,
    handleGenerateImage,
    handlePaste,
    handleRedTeam,
    handleRegenerateLast,
    handleRewind,
    handleSendStream,
    handleVoiceDictate,
    imgBusy,
    input,
    intlLocale,
    lanDevices,
    listening,
    mediaNotice,
    morningData,
    newThreadFolder,
    newThreadIsolation,
    newThreadTitle,
    onNavigate,
    onRefreshState,
    openActionCard,
    preset,
    previewOpenIds,
    promptTemplates,
    quotaData,
    redTeamBusyId,
    regenerating,
    selectedThreadId,
    sending,
    setActiveCard,
    setAttachments,
    setContinuousVoice,
    setDoctorMsg,
    setInput,
    setNewThreadFolder,
    setNewThreadIsolation,
    setNewThreadTitle,
    setPreset,
    setPreviewOpenIds,
    setSelectedThreadId,
    setShowTplDrawer,
    setTargetAgentId,
    setTplBody,
    setTplCmd,
    setTplTitle,
    setViewMode,
    settings,
    showTplDrawer,
    slashSuggestions,
    streamingText,
    t,
    targetAgentId,
    threadMessages,
    threads,
    tplBody,
    tplCmd,
    tplTitle,
    tx,
    userAgents,
    viewMode,
  } = props.ctx;
  return (
    <>
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[640px]">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            {threads.map((t: any) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedThreadId(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedThreadId === t.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.folder} / {t.title} [{t.isolationMode === 'main_host' ? 'host' : 'sandbox'}]
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'summary' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t('summaryView')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('team')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'team' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t('teamRoom')}
            </button>
          </div>
        </div>

        <form
          onSubmit={handleCreateThread}
          className="px-4 py-2 border-b border-slate-100 flex flex-wrap items-center gap-2"
        >
          <FolderPlus className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={newThreadFolder}
            onChange={(e: any) => setNewThreadFolder(e.target.value)}
            placeholder={tx('Mappa')}
            aria-label={tx('Thread folder')}
            className="w-24 px-2 py-1 text-xs border border-slate-200 rounded"
          />
          <input
            type="text"
            value={newThreadTitle}
            onChange={(e: any) => setNewThreadTitle(e.target.value)}
            placeholder={tx('Új szál címe...')}
            aria-label={tx('New thread title')}
            className="flex-1 px-2 py-1 text-xs border border-slate-200 rounded"
          />
          <select
            value={newThreadIsolation}
            onChange={(e: any) => setNewThreadIsolation(e.target.value as SessionIsolationMode)}
            aria-label={tx('Session isolation mode')}
            className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
          >
            <option value="sandboxed">{tx('Sandboxed (Elszigetelt)')}</option>
            <option value="main_host">{tx('Main Host')}</option>
          </select>
          <button
            type="submit"
            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {tx('+ Szál')}
          </button>
        </form>

        <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[430px]">
          {threadMessages.length === 0 && !streamingText ? (
            <div className="text-sm text-slate-500 py-16 text-center">
              {tx(
                'Tiszta állapot — küldj egy üzenetet, futtass Konziliumot vagy írj /parancsot a sablonokhoz.'
              )}
            </div>
          ) : (
            threadMessages.map((m: any, msgIdx: any) => (
              <div
                key={m.id}
                className={`p-3.5 rounded-lg border ${
                  m.senderType === 'user'
                    ? 'bg-slate-900 text-white border-slate-900 ms-8'
                    : m.channel === 'swarm_internal'
                      ? 'bg-amber-50/60 border-amber-200 text-slate-800 me-8'
                      : 'bg-slate-50 border-slate-200 text-slate-900 me-8'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-80 mb-1.5">
                  <span className="font-semibold">
                    {m.senderName} · {m.channel}
                    {m.modelUsed ? ` · ${m.modelUsed}` : ''}
                    {(m.inputTokens || m.outputTokens || m.latencyMs) && (
                      <span className="font-mono font-normal ms-1.5 tabular-nums">
                        [{m.inputTokens ?? 0}↑/{m.outputTokens ?? 0}↓ tok
                        {m.latencyMs ? ` · ${m.latencyMs}ms` : ''}]
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums">
                      {new Date(m.timestamp).toLocaleTimeString(intlLocale)}
                    </span>
                    <button
                      type="button"
                      title={tx('Beszélgetés elágaztatása innen')}
                      onClick={() => void handleForkFromMessage(m.id)}
                      className="hover:opacity-100 opacity-70"
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title={tx('Visszapörgetés eddig az üzenetig (Time-Travel Rewind)')}
                      onClick={() => void handleRewind(m.id)}
                      className="hover:opacity-100 opacity-70"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    {m.senderType === 'agent' && (
                      <button
                        type="button"
                        disabled={redTeamBusyId === m.id}
                        title={tx('Kritikai ellenőrzés (Ördög Ügyvédje)')}
                        onClick={() => void handleRedTeam(m.id)}
                        className="hover:opacity-100 opacity-70 disabled:opacity-30"
                      >
                        <ShieldAlert
                          className={`h-3.5 w-3.5 ${redTeamBusyId === m.id ? 'animate-pulse' : ''}`}
                        />
                      </button>
                    )}
                    {m.senderType === 'agent' && msgIdx === threadMessages.length - 1 && (
                      <button
                        type="button"
                        disabled={regenerating}
                        title={tx('Utolsó válasz újragenerálása')}
                        onClick={() => void handleRegenerateLast()}
                        className="hover:opacity-100 opacity-70 disabled:opacity-30"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`}
                        />
                      </button>
                    )}
                    <button
                      type="button"
                      title={tx('Másolás vágólapra')}
                      onClick={() => void handleCopyMessage(m.id, m.content)}
                      className="hover:opacity-100 opacity-70"
                    >
                      {copiedId === m.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`${t('ttsSpeak')}: ${m.senderName}`}
                      onClick={() => speakBrowserTts(m.content, activeLang)}
                      className="hover:opacity-100 opacity-70"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-sm whitespace-pre-wrap leading-relaxed font-sans">
                  {m.content.split(/(```[\s\S]*?```)/g).map((part: any, pIdx: any) => {
                    if (part.startsWith('```') && part.endsWith('```')) {
                      const langMatch = part.match(/^```([^\n]*)\n?/);
                      const fenceLang = (langMatch?.[1] || '').trim().toLowerCase();
                      const code = part.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
                      const canPreview =
                        fenceLang === 'html' ||
                        fenceLang === 'svg' ||
                        code.trimStart().startsWith('<svg');
                      const previewKey = `${m.id}-${pIdx}`;
                      const isOpen = Boolean(previewOpenIds[previewKey]);
                      return (
                        <div key={pIdx} className="my-2 space-y-1.5">
                          {canPreview && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewOpenIds((prev: any) => ({
                                    ...prev,
                                    [previewKey]: !prev[previewKey],
                                  }))
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border border-slate-300 bg-white text-slate-700 rounded hover:bg-slate-100 whitespace-nowrap shrink-0"
                              >
                                <Eye className="h-3 w-3" />
                                {isOpen ? tx('Előnézet elrejtése') : tx('Élő Előnézet')}
                              </button>
                            </div>
                          )}
                          <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-md font-mono text-xs overflow-x-auto">
                            {code}
                          </pre>
                          {canPreview && isOpen && (
                            <iframe
                              sandbox=""
                              srcDoc={
                                fenceLang === 'svg' || code.trimStart().startsWith('<svg')
                                  ? `<!doctype html><html><body style="margin:8px;display:flex;justify-content:center">${code}</body></html>`
                                  : code
                              }
                              className="w-full h-56 bg-white border border-slate-300 rounded-md"
                              title={tx('Élő HTML/SVG előnézet')}
                            />
                          )}
                        </div>
                      );
                    }
                    return <React.Fragment key={pIdx}>{part}</React.Fragment>;
                  })}
                </div>
                {m.councilVotes && m.councilVotes.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-200">
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      {tx('Csapat Szavazási Összesítő')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono">
                      {m.councilVotes.map((v: any, vi: any) => (
                        <div key={vi} className="p-1.5 bg-white border border-slate-200 rounded">
                          <span className="font-semibold text-slate-900">{v.agentName}</span> ·{' '}
                          <span
                            className={
                              v.verdict === 'approve'
                                ? 'text-emerald-700'
                                : v.verdict === 'reject'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }
                          >
                            {v.verdict.toUpperCase()} ({v.confidence}%)
                          </span>
                          <div className="text-slate-600 font-sans truncate">{v.rationale}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {m.attachments && m.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.attachments.map((att: any, idx: any) =>
                      att.kind === 'image' ? (
                        <img
                          key={idx}
                          src={`data:${att.mimeType};base64,${att.dataBase64}`}
                          alt={att.name || tx('Melléklet {0}', idx + 1)}
                          className="max-h-40 rounded-md border border-slate-200 object-contain bg-white"
                        />
                      ) : null
                    )}
                  </div>
                )}
                {m.toolTrace && m.toolTrace.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-200/70 space-y-1 text-[11px] font-mono text-slate-600">
                    {m.toolTrace.map((t: any, idx: any) => (
                      <div key={idx}>
                        [{t.sandboxed ? 'SANDBOX' : 'HOST'}] {t.tool} ({t.ok ? 'OK' : 'ERR'}):{' '}
                        {t.outputPreview}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {streamingText && (
            <div className="p-3.5 rounded-lg border bg-slate-50 border-slate-300 text-slate-900 me-8 space-y-1">
              <div className="text-xs font-mono text-slate-500">
                {tx('Élő válasz streamelése (')}
                {preset})...
              </div>
              <div className="text-sm whitespace-pre-wrap leading-relaxed">{streamingText}</div>
            </div>
          )}
        </div>

        {/* Prompt Template Manager Drawer */}
        {showTplDrawer && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">
                {tx('Prompt Sablonok (/parancs)')}
              </span>
              <button
                type="button"
                onClick={() => setShowTplDrawer(false)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {promptTemplates.map((tpl: any) => (
                <div
                  key={tpl.id}
                  className="inline-flex items-center gap-1 border border-slate-300 bg-white rounded px-2 py-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setInput(tpl.body);
                      setShowTplDrawer(false);
                    }}
                    className="font-mono text-slate-800 hover:underline"
                  >
                    {tpl.command} · {tpl.title}
                  </button>
                  <button
                    type="button"
                    aria-label={tx('Delete template {0}', tpl.title)}
                    onClick={async () => {
                      await fetch(`/api/templates/${tpl.id}`, { method: 'DELETE' });
                      await onRefreshState();
                    }}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateTemplate} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={tplTitle}
                onChange={(e: any) => setTplTitle(e.target.value)}
                placeholder={tx('Sablon címe')}
                className="px-2 py-1 border border-slate-300 rounded bg-white"
              />
              <input
                type="text"
                value={tplCmd}
                onChange={(e: any) => setTplCmd(e.target.value)}
                placeholder={tx('/parancs')}
                className="px-2 py-1 font-mono border border-slate-300 rounded bg-white"
              />
              <input
                type="text"
                value={tplBody}
                onChange={(e: any) => setTplBody(e.target.value)}
                placeholder={tx('Sablon szövege...')}
                className="sm:col-span-2 px-2 py-1 border border-slate-300 rounded bg-white"
              />
              <button
                type="submit"
                className="sm:col-span-4 px-3 py-1 bg-slate-900 text-white rounded font-medium"
              >
                {tx('+ Sablon Mentése')}
              </button>
            </form>
          </div>
        )}

        {/* Inline Chat Action Cards Bar */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 me-1">
              {tx('Gyors kártyák:')}
            </span>
            <button
              type="button"
              onClick={() => void openActionCard('quota')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                activeCard === 'quota'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              {tx('Kulcsok és Kvóta')}
            </button>
            <button
              type="button"
              onClick={() => void openActionCard('smarthome')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                activeCard === 'smarthome'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              {tx('Okosotthon / LAN')}
            </button>
            <button
              type="button"
              onClick={() => void openActionCard('morning')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                activeCard === 'morning'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              {tx('Reggeli Állapot / Doktor')}
            </button>
          </div>

          {activeCard && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {activeCard === 'quota'
                    ? tx('AI Költségkeret és Kulcsok')
                    : activeCard === 'smarthome'
                      ? tx('LAN & Okosotthon Eszközök')
                      : tx('Reggeli Összefoglaló & Rendszer Doktor')}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveCard(null)}
                  aria-label={t('closeBtn')}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {cardLoading && <div className="text-slate-500">{tx('Betöltés...')}</div>}
              {cardError && <div className="text-red-600 font-mono">{cardError}</div>}

              {!cardLoading && activeCard === 'quota' && quotaData && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    <span>
                      {tx('Napi költés:')} ${quotaData.dailySpendUsd.toFixed(4)} / $
                      {quotaData.dailyLimitUsd.toFixed(2)}
                    </span>
                    <span>
                      {tx('Havi becslés:')} ${quotaData.projectedMonthlyUsd.toFixed(2)}
                    </span>
                    <span>
                      {tx('Aktív kulcsok:')}{' '}
                      {
                        Object.values(settings.providerKeys || {})
                          .flat()
                          .filter((k: any) => k.enabled).length
                      }
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('models')}
                        className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {tx('Szolgáltatók és költségek megnyitása')}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!cardLoading && activeCard === 'smarthome' && (
                <div className="space-y-1.5">
                  {lanDevices.length === 0 ? (
                    <div className="text-slate-500">{tx('Nincs még felderített LAN eszköz.')}</div>
                  ) : (
                    <div className="space-y-1 max-h-32 overflow-y-auto">
                      {lanDevices.slice(0, 5).map((dev: any) => (
                        <div
                          key={dev.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                        >
                          <span className="truncate font-mono">
                            {dev.name} ({dev.ip}) · {dev.protocol}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/network/devices/${dev.id}/control`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'ping' }),
                              });
                              await openActionCard('smarthome');
                            }}
                            className="px-2 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 shrink-0"
                          >
                            {tx('Ping')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('ecosystem', 'smarthome')}
                      className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {tx('Okosotthon & LAN megnyitása')}
                    </button>
                  )}
                </div>
              )}

              {!cardLoading && activeCard === 'morning' && (
                <div className="space-y-2">
                  {morningData ? (
                    <div className="text-slate-700 dark:text-slate-300">
                      <div className="font-mono text-[11px] text-slate-500 mb-0.5">
                        {tx(
                          '{0} befejezett · {1} függő döntés',
                          morningData.completedCount,
                          morningData.pendingDecisions
                        )}
                      </div>
                      <p className="line-clamp-3">{morningData.summary}</p>
                    </div>
                  ) : (
                    <div className="text-slate-500">
                      {tx('Még nem készült mai éjszakai reggeli jelentés.')}
                    </div>
                  )}
                  {doctorMsg && (
                    <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                      {doctorMsg}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setDoctorMsg(tx('Rendszer Doktor futtatása...'));
                        const r = await fetch('/api/system/doctor', { method: 'POST' });
                        const d = (await r.json()) as {
                          score?: number;
                          checks?: Array<{ ok: boolean }>;
                        };
                        const passed = (d.checks || []).filter((c: any) => c.ok).length;
                        const total = (d.checks || []).length;
                        setDoctorMsg(
                          r.ok
                            ? tx('Doktor kész: {0}/{1} ellenőrzés rendben', passed, total)
                            : tx('Doktor hiba')
                        );
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                    >
                      {tx('Rendszer Doktor Futtatása')}
                    </button>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('system', 'diagnostics')}
                        className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {tx('Diagnosztika megnyitása')}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSendStream}
          className="p-4 border-t border-slate-200 space-y-2 relative"
        >
          {slashSuggestions.length > 0 && (
            <div className="p-2 bg-white border border-slate-200 rounded-lg shadow-sm space-y-1 text-xs max-h-36 overflow-y-auto">
              {slashSuggestions.map((tpl: any) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setInput(tpl.body)}
                  className="w-full text-start px-2 py-1 rounded hover:bg-slate-100 flex justify-between"
                >
                  <span className="font-mono font-semibold text-slate-900">{tpl.command}</span>
                  <span className="text-slate-500 truncate ms-2">{tpl.title}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="chat-target-agent"
                className="text-xs text-slate-500 whitespace-nowrap"
              >
                {tx('Címzett:')}
              </label>
              <select
                id="chat-target-agent"
                value={targetAgentId}
                onChange={(e: any) => setTargetAgentId(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">{tx('Koordinátor (automatikus delegálás)')}</option>
                {userAgents.map((a: any) => (
                  <option key={a.id} value={a.id}>
                    @{a.name} ({a.role})
                  </option>
                ))}
              </select>

              <select
                aria-label={tx('Execution preset')}
                value={preset}
                onChange={(e: any) => setPreset(e.target.value as ExecutionPreset)}
                className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="fast">{tx('Gyors mód')}</option>
                <option value="deep">{tx('Mély kutatás')}</option>
                <option value="precise">{tx('Precíziós kód')}</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 text-xs text-slate-600 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={continuousVoice}
                  onChange={(e: any) => setContinuousVoice(e.target.checked)}
                />
                {tx('Folyamatos hangmód')}
              </label>
              <button
                type="button"
                onClick={() => setShowTplDrawer((v: any) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Slash className="h-3 w-3" />
                {tx('Sablonok (')}
                {promptTemplates.length})
              </button>
            </div>
          </div>

          {mediaNotice && (
            <div className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1">
              {mediaNotice}
            </div>
          )}

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {attachments.map((att: any, idx: any) => (
                <div
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-2 py-1 bg-slate-100 border border-slate-200 rounded-md text-xs"
                >
                  <img
                    src={`data:${att.mimeType};base64,${att.dataBase64}`}
                    alt={att.name || tx('Kép')}
                    className="h-6 w-6 rounded object-cover"
                  />
                  <span className="max-w-[120px] truncate text-slate-700">
                    {att.name || tx('Kép')}
                  </span>
                  <button
                    type="button"
                    aria-label={tx('Melléklet eltávolítása')}
                    onClick={() =>
                      setAttachments((prev: any) => prev.filter((_: any, i: any) => i !== idx))
                    }
                    className="text-slate-500 hover:text-red-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e: any) => {
                const file = e.target.files?.[0];
                if (file) attachImageFile(file);
                e.target.value = '';
              }}
            />
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e: any) => {
                const file = e.target.files?.[0];
                if (file) handleAudioUpload(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={tx('Kép csatolása (Vision)')}
              aria-label={tx('Kép csatolása')}
              className="p-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              title={tx('Hangfájl feltöltése és átírása (STT)')}
              aria-label={tx('Hangfájl feltöltése')}
              className="p-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50"
            >
              <FileAudio className="h-4 w-4" />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e: any) => setInput(e.target.value)}
              onPaste={handlePaste}
              placeholder={t('chatPlaceholder')}
              aria-label={tx('Chat message')}
              className="flex-1 min-w-[180px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <button
              type="button"
              onClick={() => void handleVoiceDictate()}
              title={tx('Hangfelvétel diktálása (STT)')}
              aria-label={tx('Hang diktálás')}
              className={`p-2 border rounded-lg ${
                listening
                  ? 'bg-red-600 text-white border-red-600'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={
                !input.trim() ||
                imgBusy ||
                getImageGenerationAvailability(settings) === 'missing_key'
              }
              onClick={() => void handleGenerateImage()}
              title={
                getImageGenerationAvailability(settings) === 'missing_key'
                  ? 'Képgenerálás nem elérhető: nincs Gemini kulcs beállítva a Szolgáltatók és költségek képernyőn.'
                  : tx('AI Képgenerálás a beírt leírásból (Artifaktba menti)')
              }
              aria-label={tx('AI Képgenerálás')}
              className="p-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Wand2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!input.trim() || councilRunning || sending}
              onClick={() => void handleCouncil()}
              title={tx('Többágenses Konzilium (párhuzamos vélemény + szintézis)')}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5" />
              {councilRunning ? tx('Konzilium...') : tx('Konzilium')}
            </button>
            {sending ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 whitespace-nowrap shrink-0"
              >
                <StopCircle className="h-4 w-4" />
                {tx('Leállítás')}
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() && attachments.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                {t('send')}
              </button>
            )}
          </div>
        </form>
      </div>
    </>
  );
}
