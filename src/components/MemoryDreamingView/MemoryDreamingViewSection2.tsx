import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  GitFork,
  Layers,
  Moon,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DreamJournalEntry,
  DreamSkillDraft,
  LanguageCode,
  MemoryEntry,
  MemoryTier,
  ReflexionSuggestion,
  Settings,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function MemoryDreamingViewSection2(props: { ctx: Record<string, any> }) {
  const {
    handleCreateDailyNote,
    handleDeleteWiki,
    handleLoadBacklinks,
    handleSaveWiki,
    handleWikiSearch,
    setWikiBacklinks,
    setWikiDraftContent,
    setWikiDraftPath,
    setWikiHits,
    setWikiQuery,
    setWikiSelectedPath,
    subTab,
    tx,
    vaultNotes,
    wikiBacklinks,
    wikiDraftContent,
    wikiDraftPath,
    wikiHits,
    wikiMsg,
    wikiQuery,
    wikiSelectedPath,
  } = props.ctx;
  return (
    <>
      {subTab === 'wiki' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">{tx('Markdown Jegyzetek')}</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCreateDailyNote()}
                  className="px-2.5 py-1 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {tx('Mai Napi Jegyzet')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWikiSelectedPath('');
                    setWikiDraftPath(`jegyzet-${new Date().toISOString().slice(0, 10)}.md`);
                    setWikiDraftContent(`${tx('# Új Wiki Jegyzet')}\n\n`);
                    setWikiBacklinks([]);
                  }}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                >
                  {tx('+ Új fájl')}
                </button>
              </div>
            </div>

            <form onSubmit={handleWikiSearch} className="flex gap-1.5">
              <input
                type="text"
                value={wikiQuery}
                onChange={(e: any) => setWikiQuery(e.target.value)}
                placeholder={tx('Keresés a jegyzetekben...')}
                className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded"
              />
              <button type="submit" className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded">
                {tx('Keresés')}
              </button>
            </form>

            {wikiHits.length > 0 && (
              <div className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1 max-h-36 overflow-y-auto text-[11px]">
                <div className="font-semibold text-slate-700 flex justify-between">
                  <span>
                    {tx('Keresési találatok (')}
                    {wikiHits.length})
                  </span>
                  <button type="button" onClick={() => setWikiHits([])} className="text-slate-400">
                    ×
                  </button>
                </div>
                {wikiHits.map((h: any, i: any) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const found = vaultNotes.find((vn: any) => vn.path === h.path);
                      if (found) {
                        setWikiSelectedPath(found.path);
                        setWikiDraftPath(found.path);
                        setWikiDraftContent(found.content);
                        void handleLoadBacklinks(found.path);
                      }
                    }}
                    className="w-full text-start p-1 hover:bg-white rounded"
                  >
                    <div className="font-mono font-semibold text-slate-900">
                      {h.path}:{h.line}
                    </div>
                    <div className="text-slate-600 truncate">{h.excerpt}</div>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
              {vaultNotes.map((n: any) => (
                <div key={n.path} className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setWikiSelectedPath(n.path);
                      setWikiDraftPath(n.path);
                      setWikiDraftContent(n.content);
                      void handleLoadBacklinks(n.path);
                    }}
                    className={`flex-1 text-start px-2.5 py-1.5 rounded font-mono truncate ${
                      wikiSelectedPath === n.path
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    {n.path}
                  </button>
                  <button
                    type="button"
                    aria-label={tx('Delete wiki {0}', n.path)}
                    onClick={() => void handleDeleteWiki(n.path)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {wikiSelectedPath && (
              <div className="pt-2 border-t border-slate-100 text-xs">
                <div className="font-semibold text-slate-700 mb-1">
                  {tx('Hivatkozó Jegyzetek (Backlinks:')} {wikiBacklinks.length})
                </div>
                {wikiBacklinks.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    {tx('Nincs bejövő [[wikilink]] erre a jegyzetre.')}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {wikiBacklinks.map((bl: any) => (
                      <button
                        key={bl}
                        type="button"
                        onClick={() => {
                          const found = vaultNotes.find((vn: any) => vn.path === bl);
                          if (found) {
                            setWikiSelectedPath(found.path);
                            setWikiDraftPath(found.path);
                            setWikiDraftContent(found.content);
                            void handleLoadBacklinks(found.path);
                          }
                        }}
                        className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 border border-slate-200 rounded hover:bg-slate-200"
                      >
                        {bl}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveWiki}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={wikiDraftPath}
                onChange={(e: any) => setWikiDraftPath(e.target.value)}
                placeholder={tx('fájlnév.md (a memory-vault/ alá)')}
                className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                <Save className="h-3.5 w-3.5" />
                {tx('Mentés Vaultba')}
              </button>
            </div>
            {wikiMsg && <div className="text-xs font-mono text-emerald-700">{wikiMsg}</div>}
            <textarea
              rows={15}
              value={wikiDraftContent}
              onChange={(e: any) => setWikiDraftContent(e.target.value)}
              className="w-full p-3 text-xs font-mono border border-slate-300 rounded-lg"
              placeholder={tx('# Markdown tartalom...')}
            />
          </form>
        </div>
      )}
    </>
  );
}
