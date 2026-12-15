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

export function EcosystemViewSection2(props: { ctx: Record<string, any> }) {
  const {
    onRefreshState,
    setWhName,
    setWhSecret,
    setWhSlug,
    setWhTpl,
    state,
    tab,
    tx,
    whName,
    whSecret,
    whSlug,
    whTpl,
  } = props.ctx;
  return (
    <>
      {tab === 'webhooks' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            {tx('Egyéni Bejövő Webhookok (/hooks/:slug)')}
          </h2>
          <form
            onSubmit={async (e: any) => {
              e.preventDefault();
              if (!whSlug.trim() || !whName.trim()) return;
              await fetch('/api/webhooks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  slug: whSlug,
                  name: whName,
                  secret: whSecret,
                  promptTemplate: whTpl,
                }),
              });
              setWhSlug('');
              setWhName('');
              setWhSecret('');
              await onRefreshState();
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              value={whSlug}
              onChange={(e: any) => setWhSlug(e.target.value)}
              placeholder={tx('slug (pl. github-push)')}
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <input
              type="text"
              value={whName}
              onChange={(e: any) => setWhName(e.target.value)}
              placeholder={tx('Webhook neve')}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
            <input
              type="password"
              value={whSecret}
              onChange={(e: any) => setWhSecret(e.target.value)}
              placeholder="x-webhook-secret (opc.)"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
            >
              {tx('+ Webhook felvétel')}
            </button>
            <input
              type="text"
              value={whTpl}
              onChange={(e: any) => setWhTpl(e.target.value)}
              className="sm:col-span-4 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded"
            />
          </form>

          <div className="space-y-2">
            {state.customWebhooks.map((h: any) => (
              <div
                key={h.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold">
                    {h.name} ·{' '}
                    <span className="font-mono">
                      {window.location.origin}/hooks/{h.slug}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {tx('Hívások:')} {h.hitCount} · {tx('Titkos kulcs:')}{' '}
                    {h.hasSecret ? tx('Beállítva') : tx('Nincs')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/webhooks/${h.id}`, { method: 'DELETE' });
                    await onRefreshState();
                  }}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
