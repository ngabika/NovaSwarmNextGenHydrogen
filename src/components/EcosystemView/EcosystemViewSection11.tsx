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

export function EcosystemViewSection11(props: { ctx: Record<string, any> }) {
  const {
    listItemText,
    listName,
    loadSubSummary,
    onRefreshState,
    setListItemText,
    setListName,
    setSubAmount,
    setSubCategory,
    setSubCurrency,
    setSubCycle,
    setSubDueDate,
    setSubName,
    setSubNotes,
    setSubReminderDays,
    state,
    subAmount,
    subCategory,
    subCurrency,
    subCycle,
    subDueDate,
    subName,
    subNotes,
    subReminderDays,
    subSummary,
    tab,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'lists_subs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Ú51: Shared Lists synced with Telegram /lista */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-slate-700" />
                {tx('Megosztott Listák (Telegram /lista szinkron)')}
              </h2>
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/lists/default');
                  await onRefreshState();
                }}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {tx('Alaplista')}
              </button>
            </div>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!listItemText.trim()) return;
                await fetch('/api/lists/items', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    listIdOrName: listName.trim() || tx('Bevásárlólista'),
                    text: listItemText.trim(),
                    addedBy: 'Web',
                  }),
                });
                setListItemText('');
                await onRefreshState();
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={listName}
                onChange={(e: any) => setListName(e.target.value)}
                placeholder={tx('Lista neve')}
                className="w-36 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="text"
                value={listItemText}
                onChange={(e: any) => setListItemText(e.target.value)}
                placeholder={tx('Új tétel (pl. Tej 2L)...')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
              >
                {tx('+ Tétel')}
              </button>
            </form>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {state.sharedLists.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Adj hozzá egy tételt a megosztott lista létrehozásához.')}
                </p>
              ) : (
                state.sharedLists.map((lst: any) => (
                  <div key={lst.id} className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-800">
                      {lst.name} ({lst.items.length})
                    </div>
                    {lst.items.map((it: any) => (
                      <div
                        key={it.id}
                        className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/lists/${lst.id}/items/${it.id}/toggle`, {
                              method: 'POST',
                            });
                            await onRefreshState();
                          }}
                          className="flex items-center gap-2 text-start min-w-0"
                        >
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${it.done ? 'text-emerald-700' : 'text-slate-300'}`}
                          />
                          <span
                            className={
                              it.done
                                ? 'line-through text-slate-500 truncate'
                                : 'text-slate-900 truncate'
                            }
                          >
                            {it.text}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 shrink-0">
                            · {it.addedBy}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/lists/${lst.id}/items/${it.id}`, {
                              method: 'DELETE',
                            });
                            await onRefreshState();
                          }}
                          className="text-slate-400 hover:text-red-600 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Ú52: Subscriptions & Warranties Tracker */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-slate-700" />
                {tx('Előfizetések & Garanciák')}
              </h2>
              <button
                type="button"
                onClick={() => void loadSubSummary()}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {tx('Összesítő Frissítése')}
              </button>
            </div>
            {subSummary && (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-mono tabular-nums flex flex-wrap justify-between gap-2">
                <span>
                  {tx('Havi átlag:')}{' '}
                  {Object.entries(subSummary.monthlyByCurrency)
                    .map(([cur, val]) => `${val} ${cur}`)
                    .join(' · ') || '0'}
                </span>
                <span>{tx('Közelgő lejáratok: {0}', subSummary.upcomingRenewals.length)}</span>
              </div>
            )}
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!subName.trim()) return;
                await fetch('/api/subscriptions', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: subName.trim(),
                    category: subCategory.trim(),
                    amount: Number(subAmount || 0),
                    currency: subCurrency.trim() || 'HUF',
                    billingCycle: subCycle,
                    nextDueDate: subDueDate,
                    reminderDaysBefore: subReminderDays,
                    notes: subNotes.trim() || undefined,
                  }),
                });
                setSubName('');
                setSubAmount('');
                setSubNotes('');
                await onRefreshState();
                await loadSubSummary();
              }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs"
            >
              <input
                type="text"
                value={subName}
                onChange={(e: any) => setSubName(e.target.value)}
                placeholder={tx('Név (pl. Hetzner / Garancia)')}
                className="col-span-2 px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <input
                type="text"
                value={subCategory}
                onChange={(e: any) => setSubCategory(e.target.value)}
                placeholder={tx('Kategória')}
                className="px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <select
                value={subCycle}
                onChange={(e: any) => setSubCycle(e.target.value as typeof subCycle)}
                className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="monthly">{tx('Havi')}</option>
                <option value="yearly">{tx('Éves')}</option>
                <option value="once">{tx('Egyszeri / Garancia')}</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={subAmount}
                onChange={(e: any) => setSubAmount(e.target.value)}
                placeholder={tx('Összeg')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded"
              />
              <input
                type="text"
                value={subCurrency}
                onChange={(e: any) => setSubCurrency(e.target.value)}
                placeholder="HUF"
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded"
              />
              <input
                type="date"
                aria-label={tx('Következő esedékesség')}
                value={subDueDate}
                onChange={(e: any) => setSubDueDate(e.target.value)}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded"
              />
              <div className="flex items-center gap-1 px-2 py-1.5 border border-slate-300 rounded bg-white">
                <input
                  type="number"
                  min="0"
                  aria-label={tx('Értesítés ennyi nappal előtte')}
                  title={tx('Értesítés ennyi nappal lejárat előtt')}
                  value={subReminderDays}
                  onChange={(e: any) => setSubReminderDays(Number(e.target.value))}
                  className="w-10 font-mono outline-none"
                />
                <span className="text-[11px] text-slate-500 whitespace-nowrap">
                  {tx('nap előtte')}
                </span>
              </div>
              <input
                type="text"
                value={subNotes}
                onChange={(e: any) => setSubNotes(e.target.value)}
                placeholder={tx('Megjegyzés (opcionális)')}
                className="col-span-2 sm:col-span-3 px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
              >
                {tx('+ Mentés')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {state.subscriptions.map((sub: any) => (
                <div
                  key={sub.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {sub.name} · <span className="text-slate-600">{sub.category}</span>
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-500">
                      {sub.amount} {sub.currency} ({sub.billingCycle}) ·{' '}
                      {tx('Következő: {0}', sub.nextDueDate)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/subscriptions/${sub.id}`, { method: 'DELETE' });
                      await onRefreshState();
                      await loadSubSummary();
                    }}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
