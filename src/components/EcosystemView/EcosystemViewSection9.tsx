import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Eye,
  GitBranch,
  Globe,
  HeartPulse,
  Home,
  ListChecks,
  Mail,
  Mic,
  Package,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Rss,
  Share2,
  Sliders,
  Timer,
  Trash2,
  Upload,
  Users,
  Wallet,
  Webhook,
  Workflow,
  Youtube,
} from 'lucide-react';
import type { NovaSwarmState, ScheduleAwareness, WorkflowStep } from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';

export function EcosystemViewSection9(props: { ctx: Record<string, any> }) {
  const {
    audioBusy,
    audioResult,
    audioSaveVault,
    audioTitle,
    intlLocale,
    onRefreshState,
    setAudioBusy,
    setAudioResult,
    setAudioSaveVault,
    setAudioTitle,
    setStatusMsg,
    setWpName,
    setWpUrl,
    setYtBusy,
    setYtCreateCards,
    setYtResult,
    setYtUrl,
    state,
    tab,
    tx,
    wpName,
    wpUrl,
    ytBusy,
    ytCreateCards,
    ytResult,
    ytUrl,
  } = props.ctx;
  return (
    <>
      {tab === 'watchdog_media' && (
        <div className="space-y-6">
          {/* Ú36: Web Page Change Watchdog */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Eye className="h-4 w-4 text-slate-700" />
                {tx('Weboldal Változás-figyelő (Watchdog)')}
              </h2>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/watchdog/check', { method: 'POST' });
                  const d = (await r.json()) as { pages?: unknown[] };
                  setStatusMsg(
                    tx('Oldalellenőrzés lefutott ({0} figyelt URL).', d.pages?.length ?? 0)
                  );
                  await onRefreshState();
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {tx('Mind Ellenőrzése')}
              </button>
            </div>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!wpName.trim() || !wpUrl.trim()) return;
                await fetch('/api/watchdog/pages', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ name: wpName.trim(), url: wpUrl.trim() }),
                });
                setWpName('');
                setWpUrl('');
                await onRefreshState();
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={wpName}
                onChange={(e: any) => setWpName(e.target.value)}
                placeholder={tx('Oldal neve (pl. Árlista)')}
                className="w-48 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="url"
                value={wpUrl}
                onChange={(e: any) => setWpUrl(e.target.value)}
                placeholder="https://example.com/status"
                className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
              >
                {tx('+ Figyelés')}
              </button>
            </form>
            <div className="space-y-2">
              {state.watchedPages.length === 0 ? (
                <p className="text-xs text-slate-500">{tx('Nincs még figyelt weboldal.')}</p>
              ) : (
                state.watchedPages.map((p: any) => (
                  <div
                    key={p.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">
                        {p.name} · <span className="font-mono text-slate-500">{p.url}</span>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-600">
                        {tx('Változások: {0}', p.changeCount)} · {tx('Utolsó ellenőrzés:')}{' '}
                        {p.lastCheckedAt
                          ? new Date(p.lastCheckedAt).toLocaleString(intlLocale)
                          : '-'}
                        {p.lastError ? ` · ${tx('Hiba: {0}', p.lastError)}` : ''}
                      </div>
                      {p.lastExcerpt && (
                        <div className="text-slate-600 mt-1 truncate max-w-2xl">
                          {p.lastExcerpt}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/watchdog/pages/${p.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Ú43: Podcast / Audio Chapterizer */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Mic className="h-4 w-4 text-slate-700" />
                {tx('Podcast & Hanganyag Fejezet-elemző')}
              </h3>
              <input
                type="text"
                value={audioTitle}
                onChange={(e: any) => setAudioTitle(e.target.value)}
                placeholder={tx('Hanganyag címe')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={audioSaveVault}
                  onChange={(e: any) => setAudioSaveVault(e.target.checked)}
                />
                {tx('Mentés a napi Obsidian jegyzetbe is')}
              </label>
              <input
                type="file"
                accept="audio/*"
                disabled={audioBusy}
                onChange={(e: any) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setAudioBusy(true);
                  const reader = new FileReader();
                  reader.onload = async () => {
                    try {
                      const raw = String(reader.result || '');
                      const base64 = raw.includes(',') ? raw.split(',')[1] : raw;
                      const r = await fetch('/api/media/chapters', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          mimeType: file.type || 'audio/mpeg',
                          dataBase64: base64,
                          title: audioTitle || file.name,
                          saveToVault: audioSaveVault,
                        }),
                      });
                      const d = await r.json();
                      if (r.ok) {
                        setAudioResult(d);
                        await onRefreshState();
                      } else {
                        setStatusMsg(d.error || tx('Hangfeldolgozási hiba.'));
                      }
                    } finally {
                      setAudioBusy(false);
                    }
                  };
                  reader.readAsDataURL(file);
                }}
                className="block w-full text-xs text-slate-600 file:me-3 file:py-1.5 file:px-3 file:rounded file:border file:border-slate-300 file:text-xs file:bg-slate-50"
              />
              {audioBusy && (
                <div className="text-xs font-mono text-slate-500">
                  {tx('Hanganyag átírása és fejezetezése...')}
                </div>
              )}
              {audioResult && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                  <div className="font-mono text-slate-600">
                    {tx('Motor: {0}', audioResult.engine)}
                    {audioResult.obsidianPath ? ` · Vault: ${audioResult.obsidianPath}` : ''}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-slate-800 max-h-44 overflow-y-auto">
                    {audioResult.summaryMarkdown}
                  </pre>
                </div>
              )}
            </div>

            {/* Ú44: YouTube Video Analyzer + SM-2 Flashcard Generator */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Youtube className="h-4 w-4 text-slate-700" />
                {tx('YouTube Videó Elemző & SM-2 Kártya Készítő')}
              </h3>
              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!ytUrl.trim()) return;
                  setYtBusy(true);
                  try {
                    const r = await fetch('/api/media/youtube', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ url: ytUrl.trim(), createCards: ytCreateCards }),
                    });
                    const d = await r.json();
                    if (r.ok) {
                      setYtResult({
                        title: d.title,
                        summaryMarkdown: d.summaryMarkdown,
                        createdCardsCount: Array.isArray(d.createdCards)
                          ? d.createdCards.length
                          : 0,
                      });
                      await onRefreshState();
                    } else {
                      setStatusMsg(d.error || tx('YouTube elemzési hiba.'));
                    }
                  } finally {
                    setYtBusy(false);
                  }
                }}
                className="space-y-2"
              >
                <input
                  type="url"
                  value={ytUrl}
                  onChange={(e: any) => setYtUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={ytCreateCards}
                      onChange={(e: any) => setYtCreateCards(e.target.checked)}
                    />
                    {tx('SM-2 tanulókártyák automatikus létrehozása')}
                  </label>
                  <button
                    type="submit"
                    disabled={ytBusy}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {ytBusy ? tx('Elemzés...') : tx('Videó Elemzése')}
                  </button>
                </div>
              </form>
              {ytResult && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">{ytResult.title}</div>
                  <div className="font-mono text-[11px] text-slate-600">
                    {tx('Létrehozott tanulókártyák: {0}', ytResult.createdCardsCount)}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-slate-800 max-h-44 overflow-y-auto">
                    {ytResult.summaryMarkdown}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
