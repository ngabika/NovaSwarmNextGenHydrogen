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

export function EcosystemViewSection5(props: { ctx: Record<string, any> }) {
  const {
    calRem,
    calStart,
    calTitle,
    icsText,
    intlLocale,
    onRefreshState,
    scheduleAwareness,
    setCalRem,
    setCalStart,
    setCalTitle,
    setIcsText,
    setStatusMsg,
    state,
    tab,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'calendar' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {tx('Naptár Események, Emlékeztetők & ICS Import')}
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded text-xs font-mono font-semibold border ${
                state.settings.emailCalendarWriteEnabled
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {state.settings.emailCalendarWriteEnabled
                ? tx('Írási mód engedélyezve')
                : tx('Csak olvasható mód (írás letiltva)')}
            </span>
          </div>
          {scheduleAwareness && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-1 ${
                scheduleAwareness.inMeeting
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                <span>{tx('Naptár tudatosság (Schedule Awareness)')}</span>
                <span className="font-mono text-[11px]">
                  {scheduleAwareness.inMeeting
                    ? tx('Jelenleg megbeszélésen vagy — csendes mód javasolt')
                    : tx('Szabad időablak')}
                </span>
              </div>
              <div className="text-slate-600">{scheduleAwareness.morningAgendaSummary}</div>
              {scheduleAwareness.upcomingEvent && (
                <div className="font-mono text-[11px] text-slate-700">
                  {tx('Közelgő:')} {scheduleAwareness.upcomingEvent.title} ·{' '}
                  {new Date(scheduleAwareness.upcomingEvent.startAt).toLocaleString(intlLocale)}
                </div>
              )}
            </div>
          )}
          <form
            onSubmit={async (e: any) => {
              e.preventDefault();
              if (!calTitle.trim() || !calStart.trim()) return;
              await fetch('/api/calendar/events', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title: calTitle,
                  startAt: calStart,
                  reminderMinutes: calRem,
                }),
              });
              setCalTitle('');
              await onRefreshState();
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              value={calTitle}
              onChange={(e: any) => setCalTitle(e.target.value)}
              placeholder={tx('Esemény címe')}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
            <input
              type="datetime-local"
              value={calStart}
              onChange={(e: any) => setCalStart(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <input
              type="number"
              min="0"
              value={calRem}
              onChange={(e: any) => setCalRem(Number(e.target.value))}
              placeholder={tx('Értesítés előtte (perc)')}
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
            >
              {tx('+ Esemény')}
            </button>
          </form>

          <div className="flex gap-2">
            <textarea
              rows={2}
              value={icsText}
              onChange={(e: any) => setIcsText(e.target.value)}
              placeholder={tx('VEVENT / .ics tartalom beillesztése importáláshoz...')}
              className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <button
              type="button"
              onClick={async () => {
                if (!icsText.trim()) return;
                const r = await fetch('/api/calendar/import-ics', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ icsText }),
                });
                const d = (await r.json()) as { imported: number };
                setStatusMsg(tx('{0} ICS esemény importálva.', d.imported));
                setIcsText('');
                await onRefreshState();
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded"
            >
              {tx('ICS Import')}
            </button>
          </div>

          <div className="space-y-2">
            {state.calendarEvents.map((ev: any) => (
              <div
                key={ev.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded flex justify-between items-center text-xs"
              >
                <div>
                  <span className="font-semibold">{ev.title}</span> ·{' '}
                  <span className="font-mono">
                    {new Date(ev.startAt).toLocaleString(intlLocale)}
                  </span>{' '}
                  · {tx('{0} p előtt', ev.reminderMinutes)}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/calendar/events/${ev.id}`, { method: 'DELETE' });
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
