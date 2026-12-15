import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Globe,
  KeyRound,
  Monitor,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Agent,
  ChannelConnector,
  ChannelConnectorType,
  LanguageCode,
  McpAuthType,
  McpPendingInstall,
  McpServer,
  McpTransport,
  PairingRequest,
  Settings,
  Skill,
} from '../../../shared/types';
import { googleScopeShortName } from '../../../shared/googleScopes';
import { useLocale } from '../../locales/translations';
import { CollapsibleSection } from '../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../utils/uiPrefs';

export function McpSkillsViewSection2(props: { ctx: Record<string, any> }) {
  const {
    browserBusy,
    browserInfo,
    browserOut,
    browserUrl,
    chAgentId,
    chName,
    chSecret,
    chStatusMsg,
    chType,
    chWebhook,
    channelConnectors,
    handleBrowserAction,
    handleCreateChannel,
    handleDeleteChannel,
    handlePollChannelsNow,
    handleResolvePairing,
    handleSaveChannelPolling,
    handleTestChannel,
    handleWebSearch,
    pairingRequests,
    pendingPairings,
    pollForm,
    setBrowserUrl,
    setChAgentId,
    setChName,
    setChSecret,
    setChType,
    setChWebhook,
    setPollForm,
    setWebQuery,
    t,
    tx,
    uiComplexityMode,
    webQuery,
    webResults,
    webSearchProvider,
    workerAgents,
  } = props.ctx;
  return (
    <>
      <CollapsibleSection
        title={tx('Webkereső, Headless Böngésző & Csatorna-csatlakozók')}
        subtitle={tx(
          'Élő webes keresés, böngésző vizsgáló, Discord/Slack/Webhook csatornák és párosítás'
        )}
        badgeText={tx('Haladó')}
        defaultOpen={uiComplexityMode === 'advanced'}
        forceOpen={uiComplexityMode === 'advanced' ? true : undefined}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Globe className="h-4 w-4 text-slate-700" />
                {t('webSearchTitle')}
              </h3>
              <form onSubmit={handleWebSearch} className="flex gap-2">
                <input
                  type="text"
                  value={webQuery}
                  onChange={(e: any) => setWebQuery(e.target.value)}
                  placeholder={tx('Webes keresőkifejezés tesztelése...')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                >
                  <Search className="h-3.5 w-3.5" />
                  {tx('Keresés')}
                </button>
              </form>
              {webSearchProvider && (
                <div className="text-[11px] font-mono text-slate-500">
                  {tx('Motor:')} {webSearchProvider} · {webResults.length} {tx('találat')}
                </div>
              )}
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {webResults.map((r: any, i: any) => (
                  <div
                    key={i}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-0.5"
                  >
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-slate-900 hover:underline"
                    >
                      {r.title}
                    </a>
                    <div className="font-mono text-[11px] text-slate-500 truncate">{r.url}</div>
                    <p className="text-slate-600">{r.snippet}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Monitor className="h-4 w-4 text-slate-700" />
                  {t('headlessBrowserTitle')}
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {browserInfo
                    ? browserInfo.available
                      ? `Chromium: ${browserInfo.binary}`
                      : tx('Chromium nem telepített')
                    : '...'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={browserUrl}
                  onChange={(e: any) => setBrowserUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={browserBusy}
                  onClick={() => void handleBrowserAction('inspect')}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {tx('DOM Olvasás')}
                </button>
                <button
                  type="button"
                  disabled={browserBusy}
                  onClick={() => void handleBrowserAction('screenshot')}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Képernyőkép')}
                </button>
              </div>
              {browserOut && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-2 max-h-56 overflow-y-auto">
                  {browserOut.error && (
                    <div className="text-red-700 font-mono">{browserOut.error}</div>
                  )}
                  {browserOut.title && (
                    <div className="font-semibold text-slate-900">{browserOut.title}</div>
                  )}
                  {browserOut.screenshotBase64 && (
                    <img
                      src={`data:image/png;base64,${browserOut.screenshotBase64}`}
                      alt={tx('Headless böngésző képernyőkép')}
                      className="max-h-36 rounded border border-slate-200"
                    />
                  )}
                  {(browserOut.textPreview || browserOut.text) && (
                    <pre className="font-mono text-[11px] text-slate-700 whitespace-pre-wrap">
                      {(browserOut.textPreview || browserOut.text || '').slice(0, 800)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom: Multi-Channel Connectors (with Bidirectional Polling M18) & Pairing Queue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Radio className="h-4 w-4 text-slate-600" />
                  {t('channelConnectorsTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => void handlePollChannelsNow()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 bg-white rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3 w-3" />
                  {tx('Csatornák Poll Most')}
                </button>
              </div>

              <form
                onSubmit={handleCreateChannel}
                className="grid grid-cols-1 sm:grid-cols-5 gap-2"
              >
                <select
                  value={chType}
                  onChange={(e: any) => setChType(e.target.value as ChannelConnectorType)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white uppercase font-mono"
                >
                  <option value="discord">Discord</option>
                  <option value="slack">Slack</option>
                  <option value="matrix">Matrix</option>
                  <option value="webhook">Webhook</option>
                </select>
                <input
                  type="text"
                  value={chName}
                  onChange={(e: any) => setChName(e.target.value)}
                  placeholder={tx('Csatorna neve')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="url"
                  value={chWebhook}
                  onChange={(e: any) => setChWebhook(e.target.value)}
                  placeholder={tx('Kimenő Webhook URL')}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tx('Hozzáadás')}
                </button>
                <input
                  type="password"
                  value={chSecret}
                  onChange={(e: any) => setChSecret(e.target.value)}
                  placeholder={tx('Bearer / Signing Secret (opcionális)')}
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <select
                  value={chAgentId}
                  onChange={(e: any) => setChAgentId(e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="">{tx('Alapértelmezett ágens (koordinátor)')}</option>
                  {workerAgents.map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </form>

              {chStatusMsg && <div className="text-xs font-mono text-slate-700">{chStatusMsg}</div>}

              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {channelConnectors.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx('Nincs beállított Discord, Slack, Matrix vagy Webhook csatlakozó.')}
                  </p>
                ) : (
                  channelConnectors.map((c: any) => {
                    const draft = pollForm[c.id] || {
                      channelId: c.channelId || '',
                      botToken: '',
                      enabled: Boolean(c.pollingEnabled),
                    };
                    return (
                      <div
                        key={c.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono uppercase font-semibold text-slate-700">
                              [{c.type}]
                            </span>{' '}
                            <span className="font-semibold text-slate-900">{c.name}</span>
                            {c.pollingEnabled && (
                              <span className="ms-2 font-mono text-emerald-700">
                                {tx('· Polling BE')}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleTestChannel(c.id)}
                              className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                            >
                              {tx('Teszt küldés')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteChannel(c.id)}
                              aria-label={tx('Csatlakozó törlése: {0}', c.name)}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">
                          {tx('Bejövő endpoint:')}{' '}
                          <span className="text-slate-700">/api/channels/inbound/{c.id}</span>
                        </div>
                        {(c.type === 'discord' || c.type === 'slack' || c.type === 'matrix') && (
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5 pt-1 border-t border-slate-200">
                            <input
                              type="text"
                              value={draft.channelId}
                              onChange={(e: any) =>
                                setPollForm((prev: any) => ({
                                  ...prev,
                                  [c.id]: { ...draft, channelId: e.target.value },
                                }))
                              }
                              placeholder={tx('Csatorna ID')}
                              className="px-2 py-1 text-[11px] font-mono border border-slate-300 rounded bg-white"
                            />
                            <input
                              type="password"
                              value={draft.botToken}
                              onChange={(e: any) =>
                                setPollForm((prev: any) => ({
                                  ...prev,
                                  [c.id]: { ...draft, botToken: e.target.value },
                                }))
                              }
                              placeholder={
                                c.botTokenConfigured ? tx('Új Bot Token...') : 'Bot Token'
                              }
                              className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                            />
                            <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer px-1">
                              <input
                                type="checkbox"
                                checked={draft.enabled}
                                onChange={(e: any) =>
                                  setPollForm((prev: any) => ({
                                    ...prev,
                                    [c.id]: { ...draft, enabled: e.target.checked },
                                  }))
                                }
                              />
                              {tx('2-irányú Poll')}
                            </label>
                            <button
                              type="button"
                              onClick={() => void handleSaveChannelPolling(c)}
                              className="px-2 py-1 text-[11px] font-medium bg-slate-800 text-white rounded"
                            >
                              {tx('Poll Mentés')}
                            </button>
                          </div>
                        )}
                        {c.lastError && (
                          <div className="text-[11px] text-red-700 font-mono">{c.lastError}</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-slate-600" />
                  {t('pairingQueueTitle')} ({pendingPairings.length} {tx('függő)')}
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  /pairing approve {tx('KÓD')}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {tx(
                  'Ismeretlen külső feladók (Telegram / Discord / Slack / Webhook) 6 jegyű párosítási kódot kapnak, amíg jóvá nem hagyod őket.'
                )}
              </p>

              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {pairingRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {tx('Még nincs párosítási kérelem.')}
                  </p>
                ) : (
                  pairingRequests.map((p: any) => (
                    <div
                      key={p.id}
                      className={`p-3 border rounded-lg text-xs flex items-center justify-between gap-2 ${
                        p.status === 'pending'
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          [{p.channel.toUpperCase()}] {p.senderLabel}
                        </div>
                        <div className="font-mono text-[11px] text-slate-600">
                          {tx('Kód:')} <span className="font-bold">{p.code}</span>{' '}
                          {tx('· Állapot:')} {p.status}
                        </div>
                      </div>
                      {p.status === 'pending' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleResolvePairing(p.id, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded"
                          >
                            <Check className="h-3 w-3" />
                            {tx('Jóváhagyás')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResolvePairing(p.id, 'rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-red-700 text-white rounded"
                          >
                            <X className="h-3 w-3" />
                            {tx('Tiltás')}
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </CollapsibleSection>
    </>
  );
}
