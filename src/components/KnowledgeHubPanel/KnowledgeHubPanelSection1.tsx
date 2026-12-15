import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Download,
  FileText,
  GitCompare,
  Globe,
  HelpCircle,
  Network,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import type {
  DailyWeeklyNoteSummary,
  DocumentQaAnswer,
  GlossaryTermItem,
  MemoryBundleExport,
  MemoryConflictCandidate,
  MemoryExpirationReport,
  RichKnowledgeGraph,
  SavedWebPageRecord,
  VerifiedFactItem,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function KnowledgeHubPanelSection1(props: { ctx: Record<string, any> }) {
  const {
    busy,
    data,
    handleAskQa,
    handleDeleteWebPage,
    handleFileUpload,
    handleGenerateSummary,
    handleSaveWebPage,
    qaAnswer,
    qaQuestion,
    qaUseLlm,
    setQaQuestion,
    setQaUseLlm,
    setWebUrl,
    subSection,
    tx,
    webUrl,
  } = props.ctx;
  return (
    <>
      {subSection === 'docs_qa' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F011: Multi-format Document Loader */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-slate-600" />
                {tx('Dokumentum Betöltő (PDF, DOCX, MD, TXT — F011)')}
              </h4>
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-dashed border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {busy === 'doc_upload'
                    ? tx('Feldolgozás...')
                    : tx('Fájl Kiválasztása & Indexelése')}
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.md,.txt,.csv,.json,.html"
                  className="hidden"
                  onChange={(e: any) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {data.ragDocuments.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {tx('Még nincs feltöltött dokumentum.')}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                  {data.ragDocuments.map((d: any) => (
                    <div key={d.name} className="py-1.5 flex justify-between text-xs">
                      <span className="font-mono truncate">{d.name}</span>
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">
                        {Math.max(1, Math.round(d.sizeBytes / 1024))} KB
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* F012: Web Page Saver */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-slate-600" />
                {tx('Weboldal Mentő Kereshető Szövegként (F012)')}
              </h4>
              <form onSubmit={handleSaveWebPage} className="flex gap-2">
                <input
                  type="url"
                  value={webUrl}
                  onChange={(e: any) => setWebUrl(e.target.value)}
                  placeholder="https://..."
                  aria-label={tx('Mentendő webcím')}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                />
                <button
                  type="submit"
                  disabled={busy === 'web_save'}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
                >
                  {tx('Oldal Mentése')}
                </button>
              </form>
              {data.savedWebPages.length === 0 ? (
                <div className="text-xs text-slate-500">{tx('Még nincs elmentett weboldal.')}</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                  {data.savedWebPages.map((p: any) => (
                    <div key={p.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{p.title}</div>
                        <div className="text-slate-500 truncate font-mono">{p.url}</div>
                      </div>
                      <button
                        type="button"
                        aria-label={tx('Weboldal törlése: {0}', p.title)}
                        onClick={() => void handleDeleteWebPage(p.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* F015: Document Q&A */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <HelpCircle className="h-4 w-4 text-slate-600" />
                {tx('Kérdezz-Felelek Saját Dokumentumokból Forrásjelöléssel (F015)')}
              </h4>
              <form onSubmit={handleAskQa} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={qaQuestion}
                    onChange={(e: any) => setQaQuestion(e.target.value)}
                    placeholder={tx(
                      'Kérdezz a feltöltött dokumentumokról, weboldalakról vagy tényekről...'
                    )}
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-transparent"
                  />
                  <button
                    type="submit"
                    disabled={busy === 'qa'}
                    className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
                  >
                    {tx('Kérdezés')}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs cursor-pointer text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={qaUseLlm}
                    onChange={(e: any) => setQaUseLlm(e.target.checked)}
                  />
                  <span>{tx('AI összefoglaló engedélyezése (központi routeren keresztül)')}</span>
                </label>
              </form>

              {qaAnswer && (
                <div className="space-y-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                    {qaAnswer.answer}
                  </div>
                  {qaAnswer.citations.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                      {qaAnswer.citations.map((c: any) => (
                        <div key={c.index} className="text-slate-500">
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                            [{c.index}]
                          </span>{' '}
                          {c.title} — {c.snippet.slice(0, 120)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* F016: Periodic Summaries */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-slate-600" />
                  {tx('Automatikus Napi / Heti Jegyzet-összefoglaló (F016)')}
                </h4>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleGenerateSummary('daily')}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                  >
                    {tx('Napi Összefoglaló')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGenerateSummary('weekly')}
                    className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
                  >
                    {tx('Heti Összefoglaló')}
                  </button>
                </div>
              </div>
              {data.summaries.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {tx('Még nem készült időszakos jegyzet-összefoglaló.')}
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {data.summaries.slice(0, 4).map((s: any) => (
                    <div
                      key={s.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1"
                    >
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {s.headline}
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-slate-600 dark:text-slate-300">
                        {s.summaryMarkdown.slice(0, 320)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
