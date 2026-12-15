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

interface DiffRow {
  type: 'same' | 'added' | 'removed' | 'changed';
  leftLineNo: number | null;
  rightLineNo: number | null;
  leftText: string;
  rightText: string;
}

export function WorkbenchViewSection3(props: { ctx: Record<string, any> }) {
  const {
    diffAi,
    diffLeft,
    diffRight,
    diffRows,
    diffSummary,
    prReviewText,
    prUrl,
    rawCodeDiff,
    reviewBusy,
    setDiffAi,
    setDiffLeft,
    setDiffRight,
    setDiffRows,
    setDiffSummary,
    setPrReviewText,
    setPrUrl,
    setRawCodeDiff,
    setReviewBusy,
    subTab,
    tx,
  } = props.ctx;
  return (
    <>
      {subTab === 'diff_review' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <GitCompare className="h-4 w-4 text-slate-700" />
                {tx('Kétoldali Szöveg & Kód Összehasonlító (LCS Diff)')}
              </h2>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={diffAi}
                    onChange={(e: any) => setDiffAi(e.target.checked)}
                  />
                  {tx('AI Összegzés kérése')}
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/diff/compare', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        leftText: diffLeft,
                        rightText: diffRight,
                        withAiSummary: diffAi,
                      }),
                    });
                    const d = (await r.json()) as { rows?: DiffRow[]; aiSummary?: string };
                    setDiffRows(d.rows || []);
                    setDiffSummary(d.aiSummary || null);
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
                >
                  {tx('Összehasonlítás')}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <textarea
                rows={5}
                value={diffLeft}
                onChange={(e: any) => setDiffLeft(e.target.value)}
                aria-label={tx('Régi szöveg')}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <textarea
                rows={5}
                value={diffRight}
                onChange={(e: any) => setDiffRight(e.target.value)}
                aria-label={tx('Új szöveg')}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            {diffSummary && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs whitespace-pre-wrap text-slate-800">
                {diffSummary}
              </div>
            )}
            {diffRows.length > 0 && (
              <div className="border border-slate-200 rounded overflow-x-auto max-h-64 text-[11px] font-mono">
                {diffRows.map((row: any, idx: any) => (
                  <div
                    key={idx}
                    className={`grid grid-cols-2 divide-x divide-slate-200 px-2 py-0.5 ${
                      row.type === 'added'
                        ? 'bg-emerald-50'
                        : row.type === 'removed'
                          ? 'bg-red-50'
                          : row.type === 'changed'
                            ? 'bg-amber-50'
                            : ''
                    }`}
                  >
                    <div className="pe-2 truncate">
                      <span className="text-slate-400 me-2 tabular-nums">
                        {row.leftLineNo ?? ' '}
                      </span>
                      {row.leftText}
                    </div>
                    <div className="ps-2 truncate">
                      <span className="text-slate-400 me-2 tabular-nums">
                        {row.rightLineNo ?? ' '}
                      </span>
                      {row.rightText}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Code2 className="h-4 w-4 text-slate-700" />
              {tx('Git Diff / GitHub PR Automatikus Kód-Auditor')}
            </h3>
            <div className="flex flex-wrap gap-2">
              <input
                type="url"
                value={prUrl}
                onChange={(e: any) => setPrUrl(e.target.value)}
                placeholder={tx(
                  'GitHub PR URL (pl. https://github.com/owner/repo/pull/12) vagy hagyd üresen lokális git diffhez'
                )}
                className="flex-1 min-w-[260px] px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                disabled={reviewBusy}
                onClick={async () => {
                  setReviewBusy(true);
                  try {
                    const r = await fetch('/api/code/review', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        prUrl: prUrl.trim() || undefined,
                        rawDiff: rawCodeDiff.trim() || undefined,
                      }),
                    });
                    const d = (await r.json()) as { review?: string; error?: string };
                    setPrReviewText(d.review || d.error || tx('Nincs eredmény.'));
                  } finally {
                    setReviewBusy(false);
                  }
                }}
                className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                {reviewBusy ? tx('Elemzés...') : tx('Kód-Audit Indítása')}
              </button>
            </div>
            <textarea
              rows={3}
              value={rawCodeDiff}
              onChange={(e: any) => setRawCodeDiff(e.target.value)}
              placeholder={tx('Opcionális: közvetlen git diff beillesztése...')}
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
            />
            {prReviewText && (
              <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs whitespace-pre-wrap font-sans max-h-64 overflow-y-auto">
                {prReviewText}
              </pre>
            )}
          </div>
        </div>
      )}
    </>
  );
}
