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

export function EcosystemViewSection7(props: { ctx: Record<string, any> }) {
  const {
    focusLabel,
    focusMins,
    habName,
    habTarget,
    intlLocale,
    onRefreshState,
    setFocusLabel,
    setFocusMins,
    setHabName,
    setHabTarget,
    state,
    tab,
    today,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'habits' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              {tx('Napi Szokások Követése')}
            </h2>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!habName.trim()) return;
                await fetch('/api/habits', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ name: habName, targetPerWeek: habTarget }),
                });
                setHabName('');
                await onRefreshState();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={habName}
                onChange={(e: any) => setHabName(e.target.value)}
                placeholder={tx('Szokás neve (pl. Olvasás)')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="number"
                min="1"
                max="7"
                value={habTarget}
                onChange={(e: any) => setHabTarget(Number(e.target.value))}
                className="w-16 px-2 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button type="submit" className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded">
                {tx('+ Felvétel')}
              </button>
            </form>
            <div className="space-y-2">
              {state.habits.map((h: any) => {
                const done = h.completedDates.includes(today);
                return (
                  <div
                    key={h.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded flex justify-between items-center text-xs"
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/habits/${h.id}/toggle`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({}),
                        });
                        await onRefreshState();
                      }}
                      className="flex items-center gap-2 text-start"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 ${done ? 'text-emerald-700' : 'text-slate-300'}`}
                      />
                      <span
                        className={
                          done ? 'line-through text-slate-500' : 'font-medium text-slate-900'
                        }
                      >
                        {h.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        ({tx('{0} nap · {1} perc', h.completedDates.length, h.totalMinutes)})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/habits/${h.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              {tx('Pomodoro & Fókusz Napló')}
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={focusLabel}
                onChange={(e: any) => setFocusLabel(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="number"
                min="5"
                max="180"
                value={focusMins}
                onChange={(e: any) => setFocusMins(Number(e.target.value))}
                className="w-20 px-2 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/focus', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ label: focusLabel, minutes: focusMins }),
                  });
                  await onRefreshState();
                }}
                className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded"
              >
                {tx('Rögzítés')}
              </button>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {state.focusSessions.map((f: any) => (
                <div
                  key={f.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded text-xs flex justify-between font-mono"
                >
                  <span>{f.label}</span>
                  <span>
                    {tx('{0} perc', f.minutes)} ·{' '}
                    {new Date(f.completedAt).toLocaleTimeString(intlLocale)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
