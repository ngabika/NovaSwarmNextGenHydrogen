import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Code2,
  Database,
  Download,
  FileAudio,
  FileSpreadsheet,
  FileText,
  Flame,
  GitCompare,
  Globe,
  GraduationCap,
  Languages,
  Play,
  Plus,
  Printer,
  Rocket,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  Agent,
  DynamicToolDef,
  FlashcardItem,
  NovaSwarmState,
  ProviderId,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';

export function WorkbenchViewSection4(props: { ctx: Record<string, any> }) {
  const {
    dueCards,
    fcBack,
    fcFront,
    fcTags,
    onRefreshState,
    repKind,
    repNotes,
    repOut,
    repTitle,
    setFcBack,
    setFcFront,
    setRepKind,
    setRepNotes,
    setRepOut,
    setRepTitle,
    setTrOut,
    setTrSourceLang,
    setTrTargetLang,
    setTrText,
    state,
    subTab,
    trOut,
    trSourceLang,
    trTargetLang,
    trText,
    tx,
  } = props.ctx;
  return (
    <>
      {subTab === 'lang_learn' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Languages className="h-4 w-4 text-slate-700" />
                {tx('Kétnyelvű Élő Tolmács & Fordító')}
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={trSourceLang}
                  onChange={(e: any) => setTrSourceLang(e.target.value)}
                  placeholder={tx('Forrásnyelv')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={trTargetLang}
                  onChange={(e: any) => setTrTargetLang(e.target.value)}
                  placeholder={tx('Célnyelv')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </div>
              <textarea
                rows={3}
                value={trText}
                onChange={(e: any) => setTrText(e.target.value)}
                placeholder={tx('Írj vagy illessz be szöveget fordításhoz...')}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                disabled={!trText.trim()}
                onClick={async () => {
                  const r = await fetch('/api/translate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      text: trText,
                      sourceLang: trSourceLang,
                      targetLang: trTargetLang,
                    }),
                  });
                  const d = (await r.json()) as { translated?: string; error?: string };
                  setTrOut(d.translated || d.error || '');
                }}
                className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Azonnali Fordítás')}
              </button>
              {trOut && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs whitespace-pre-wrap text-slate-900">
                  {trOut}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-slate-700" />
                  {tx('SM-2 Villámkártyák (')}
                  {dueCards.length} {tx('esedékes)')}
                </h2>
                <a
                  href="/api/flashcards/export"
                  download="novaswarm-flashcards.csv"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Download className="h-3 w-3" />
                  {tx('Anki CSV Export')}
                </a>
              </div>
              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!fcFront.trim() || !fcBack.trim()) return;
                  await fetch('/api/flashcards', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      front: fcFront.trim(),
                      back: fcBack.trim(),
                      tags: fcTags
                        .split(',')
                        .map((t: any) => t.trim())
                        .filter(Boolean),
                    }),
                  });
                  setFcFront('');
                  setFcBack('');
                  await onRefreshState();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  value={fcFront}
                  onChange={(e: any) => setFcFront(e.target.value)}
                  placeholder={tx('Kérdés / Fogalom')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={fcBack}
                  onChange={(e: any) => setFcBack(e.target.value)}
                  placeholder={tx('Válasz')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  {tx('+ Kártya')}
                </button>
              </form>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {(state.flashcards || []).map((c: any) => (
                  <div
                    key={c.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1.5"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-900">{c.front}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/flashcards/${c.id}`, { method: 'DELETE' });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="text-slate-700">{c.back}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        EF:{c.easeFactor.toFixed(2)} · {c.intervalDays} {tx('nap · Köv:')}{' '}
                        {c.nextReviewAt.slice(0, 10)}
                      </span>
                      <div className="flex gap-1">
                        {[0, 3, 4, 5].map((q: any) => (
                          <button
                            key={q}
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/flashcards/${c.id}/review`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ quality: q }),
                              });
                              await onRefreshState();
                            }}
                            className="px-2 py-0.5 text-[11px] font-mono border border-slate-300 bg-white rounded hover:bg-slate-100"
                          >
                            {q === 0
                              ? tx('Újra(0)')
                              : q === 3
                                ? tx('Nehéz(3)')
                                : q === 4
                                  ? tx('Jó(4)')
                                  : tx('Könnyű(5)')}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-slate-700" />
              {tx('Strukturált Munka-, Audit- és Nyomtatható Jelentés Generátor')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={repKind}
                onChange={(e: any) => setRepKind(e.target.value as typeof repKind)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="worklog">{tx('Munkanapló')}</option>
                <option value="audit">{tx('Biztonsági Audit')}</option>
                <option value="invoice">{tx('Teljesítés / Számla melléklet')}</option>
                <option value="meeting">{tx('Megbeszélés jegyzőkönyv')}</option>
              </select>
              <input
                type="text"
                value={repTitle}
                onChange={(e: any) => setRepTitle(e.target.value)}
                placeholder={tx('Dokumentum címe')}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/reports/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ kind: repKind, title: repTitle, customNotes: repNotes }),
                  });
                  const d = (await r.json()) as { html?: string; markdown?: string };
                  if (d.html && d.markdown) setRepOut({ html: d.html, markdown: d.markdown });
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
              >
                {tx('Jelentés Generálása')}
              </button>
            </div>
            <input
              type="text"
              value={repNotes}
              onChange={(e: any) => setRepNotes(e.target.value)}
              placeholder={tx('Egyéni megjegyzések a jelentéshez...')}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
            />
            {repOut && (
              <div className="space-y-2">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([repOut.html], { type: 'text/html' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${repKind}-report.html`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {tx('Nyomtatható HTML Letöltése')}
                  </button>
                </div>
                <iframe
                  title={tx('Jelentés előnézet')}
                  sandbox=""
                  srcDoc={repOut.html}
                  className="w-full h-72 border border-slate-200 rounded bg-white"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
