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

export function EcosystemViewSection10(props: { ctx: Record<string, any> }) {
  const {
    jrCompleted,
    jrDate,
    jrEnergy,
    jrGoals,
    jrMood,
    jrNotes,
    onRefreshState,
    setJrCompleted,
    setJrDate,
    setJrEnergy,
    setJrGoals,
    setJrMood,
    setJrNotes,
    setStatusMsg,
    state,
    tab,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'journal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-slate-700" />
              {tx('Második Agy — Napi Napló (Obsidian Szinkronnal)')}
            </h2>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                const goals = jrGoals
                  .split(/\n|,/)
                  .map((x: any) => x.trim())
                  .filter(Boolean);
                const r = await fetch('/api/journal', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    date: jrDate,
                    mood: jrMood,
                    energy: jrEnergy,
                    topGoals: goals,
                    completedNotes: jrCompleted,
                    gratitudeOrNotes: jrNotes,
                  }),
                });
                if (r.ok) {
                  setJrCompleted('');
                  setJrNotes('');
                  setStatusMsg(tx('Napi napló mentve az Obsidian Vaultba.'));
                  await onRefreshState();
                }
              }}
              className="space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-600">{tx('Dátum')}</span>
                  <input
                    type="date"
                    value={jrDate}
                    onChange={(e: any) => setJrDate(e.target.value)}
                    className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">{tx('Hangulat (1–5)')}</span>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={jrMood}
                    onChange={(e: any) => setJrMood(Number(e.target.value))}
                    className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">{tx('Energia (1–5)')}</span>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={jrEnergy}
                    onChange={(e: any) => setJrEnergy(Number(e.target.value))}
                    className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                  />
                </label>
              </div>
              <input
                type="text"
                value={jrGoals}
                onChange={(e: any) => setJrGoals(e.target.value)}
                placeholder={tx('Mai fő célok (vesszővel elválasztva)...')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <textarea
                rows={2}
                value={jrCompleted}
                onChange={(e: any) => setJrCompleted(e.target.value)}
                placeholder={tx('Elvégzett feladatok és sikerek...')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <textarea
                rows={2}
                value={jrNotes}
                onChange={(e: any) => setJrNotes(e.target.value)}
                placeholder={tx('Gondolatok, tanulságok, hála...')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Naplóbejegyzés Mentése')}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">
              {tx('Korábbi Naplóbejegyzések ({0})', state.dailyJournals.length)}
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {state.dailyJournals.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Még nincs rögzített naplóbejegyzés.')}
                </p>
              ) : (
                state.dailyJournals.map((j: any) => (
                  <div
                    key={j.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1"
                  >
                    <div className="flex flex-wrap justify-between gap-2 font-mono">
                      <span className="font-semibold text-slate-900">{j.date}</span>
                      <span className="tabular-nums text-slate-600">
                        {tx('Hangulat: {0}/5 · Energia: {1}/5', j.mood, j.energy)}
                      </span>
                    </div>
                    {j.topGoals.length > 0 && (
                      <div className="text-slate-800">
                        {tx('Célok:')} {j.topGoals.join(' · ')}
                      </div>
                    )}
                    {j.completedNotes && <div className="text-slate-700">{j.completedNotes}</div>}
                    {j.gratitudeOrNotes && (
                      <div className="text-slate-600">{j.gratitudeOrNotes}</div>
                    )}
                    {j.obsidianPath && (
                      <div className="font-mono text-[11px] text-slate-500">
                        Obsidian: {j.obsidianPath}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
