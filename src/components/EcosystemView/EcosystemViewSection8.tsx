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

export function EcosystemViewSection8(props: { ctx: Record<string, any> }) {
  const {
    csvText,
    expAmount,
    expCurrency,
    expMerchant,
    intlLocale,
    onRefreshState,
    setCsvText,
    setExpAmount,
    setExpCurrency,
    setExpMerchant,
    setStatusMsg,
    state,
    tab,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'expenses' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            {tx('Személyes Kiadáskövető & CSV Banki Import')}
          </h2>
          <form
            onSubmit={async (e: any) => {
              e.preventDefault();
              if (!expMerchant.trim() || !expAmount) return;
              await fetch('/api/expenses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  merchant: expMerchant,
                  amount: Number(expAmount),
                  currency: expCurrency,
                }),
              });
              setExpMerchant('');
              setExpAmount('');
              await onRefreshState();
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={expMerchant}
              onChange={(e: any) => setExpMerchant(e.target.value)}
              placeholder={tx('Partner / Bolt (pl. SPAR)')}
              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
            />
            <input
              type="number"
              step="0.01"
              value={expAmount}
              onChange={(e: any) => setExpAmount(e.target.value)}
              placeholder={tx('Összeg')}
              className="w-28 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <input
              type="text"
              value={expCurrency}
              onChange={(e: any) => setExpCurrency(e.target.value)}
              className="w-20 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded inline-flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" />
              {tx('Rögzítés')}
            </button>
          </form>

          <div className="flex gap-2">
            <textarea
              rows={2}
              value={csvText}
              onChange={(e: any) => setCsvText(e.target.value)}
              placeholder={tx('CSV sorok (dátum;partner;összeg)...')}
              className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
            />
            <button
              type="button"
              onClick={async () => {
                if (!csvText.trim()) return;
                const r = await fetch('/api/expenses/import-csv', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ csvText, defaultCurrency: expCurrency }),
                });
                const d = (await r.json()) as { imported: number };
                setStatusMsg(tx('{0} kiadási tétel importálva és kategorizálva.', d.imported));
                setCsvText('');
                await onRefreshState();
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded"
            >
              {tx('CSV Import')}
            </button>
          </div>

          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-start text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5">{tx('Dátum')}</th>
                  <th className="py-1.5">{tx('Partner')}</th>
                  <th className="py-1.5">{tx('Kategória')}</th>
                  <th className="py-1.5 text-end">{tx('Összeg')}</th>
                  <th className="py-1.5 text-end"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.expenses.map((ex: any) => (
                  <tr key={ex.id}>
                    <td className="py-1.5 font-mono text-slate-600">{ex.date}</td>
                    <td className="py-1.5 font-medium">{ex.merchant}</td>
                    <td className="py-1.5 text-slate-600">{ex.category}</td>
                    <td className="py-1.5 text-end font-mono tabular-nums">
                      {ex.amount.toLocaleString(intlLocale)} {ex.currency}
                    </td>
                    <td className="py-1.5 text-end">
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/expenses/${ex.id}`, { method: 'DELETE' });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
