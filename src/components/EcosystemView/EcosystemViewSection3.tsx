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

export function EcosystemViewSection3(props: { ctx: Record<string, any> }) {
  const {
    briefing,
    onRefreshState,
    rssName,
    rssUrl,
    setBriefing,
    setRssName,
    setRssUrl,
    state,
    tab,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'rss' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {tx('RSS / Atom Hírfigyelő & Napi Briefing')}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/rss/refresh', { method: 'POST' });
                  await onRefreshState();
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {tx('Frissítés')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/rss/briefing');
                  const d = (await r.json()) as { briefing: string };
                  setBriefing(d.briefing);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('AI Briefing Generálása')}
              </button>
            </div>
          </div>

          <form
            onSubmit={async (e: any) => {
              e.preventDefault();
              if (!rssName.trim() || !rssUrl.trim()) return;
              await fetch('/api/rss/feeds', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: rssName, url: rssUrl }),
              });
              setRssName('');
              setRssUrl('');
              await onRefreshState();
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={rssName}
              onChange={(e: any) => setRssName(e.target.value)}
              placeholder={tx('Feed neve')}
              className="w-44 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
            <input
              type="url"
              value={rssUrl}
              onChange={(e: any) => setRssUrl(e.target.value)}
              placeholder="https://.../feed.xml"
              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
            <button type="submit" className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded">
              {tx('+ Feed')}
            </button>
          </form>

          {briefing && (
            <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs whitespace-pre-wrap font-sans">
              {briefing}
            </pre>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {state.rssFeedItems.map((it: any) => (
              <div
                key={it.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs"
              >
                <div className="font-semibold text-slate-900">{it.title}</div>
                <div className="text-[11px] font-mono text-slate-500">
                  {it.feedName} · {it.publishedAt.slice(0, 16)}
                </div>
                {it.summary && <p className="text-slate-600 mt-1">{it.summary}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
