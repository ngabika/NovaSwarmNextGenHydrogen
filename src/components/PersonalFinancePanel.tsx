import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Coins,
  FileSpreadsheet,
  Lock,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type {
  CurrencyWatchAlert,
  FinanceEntry,
  ReceiptOcrRecord,
  SavingsGoalItem,
  TaxReceiptChecklistItem,
  UtilityBillReminder,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface FinanceOverview {
  notice: string;
  cloudAiAllowed: boolean;
  entries: FinanceEntry[];
  bills: UtilityBillReminder[];
  budgets: Array<{
    id: string;
    category: string;
    monthYYYYMM: string;
    monthlyLimitHuf: number;
    spentHuf: number;
    remainingHuf: number;
    usedPct: number;
    status: 'ok' | 'warning' | 'exceeded';
  }>;
  subscriptionsDetected: Array<{
    merchant: string;
    occurrences: number;
    averageHuf: number;
    cadence: string;
    estimatedAnnualHuf: number;
  }>;
  currencyRates: { base: 'HUF'; rates: Record<string, number>; fetchedAt: string } | null;
  rateAlerts: CurrencyWatchAlert[];
  savingsGoals: SavingsGoalItem[];
  analytics: {
    totalIncomeHuf: number;
    totalExpenseHuf: number;
    netSavingsHuf: number;
    savingsRatePct: number;
    monthlySeries: Array<{ month: string; incomeHuf: number; expenseHuf: number; netHuf: number }>;
    categoryBreakdown: Array<{ category: string; amountHuf: number; sharePct: number }>;
    nonAdvisoryNotice: string;
  };
  taxItems: TaxReceiptChecklistItem[];
  receipts: ReceiptOcrRecord[];
  priceHikes: Array<{
    merchant: string;
    previousAmountHuf: number;
    latestAmountHuf: number;
    deltaHuf: number;
    increasePct: number;
    severity: 'high' | 'medium';
  }>;
}

type FinSection = 'ledger_chart' | 'bills_budgets_hikes' | 'rates_savings' | 'tax_ocr';

export const PersonalFinancePanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<FinSection>('ledger_chart');
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F111 Entry & CSV
  const [entryKind, setEntryKind] = useState<'expense' | 'income'>('expense');
  const [entryMerchant, setEntryMerchant] = useState('');
  const [entryAmount, setEntryAmount] = useState('12500');
  const [entryCategory, setEntryCategory] = useState('');
  const [csvContent, setCsvContent] = useState(
    'Dátum;Partner;Összeg\n2026-12-01;SPAR Szupermarket;-8400\n2026-12-01;Havi Fizetés;420000'
  );

  // F112 Bills & F113 Budgets
  const [billTitle, setBillTitle] = useState('Villanyszámla');
  const [billProvider, setBillProvider] = useState('MVM Next');
  const [billAmount, setBillAmount] = useState('14500');
  const [billDue, setBillDue] = useState(new Date().toISOString().slice(0, 10));
  const [budgetCat, setBudgetCat] = useState('Élelmiszer');
  const [budgetLimit, setBudgetLimit] = useState('120000');

  // F115 Rates & F116 Savings
  const [alertCur, setAlertCur] = useState<'EUR' | 'USD' | 'CHF' | 'GBP'>('EUR');
  const [alertTarget, setAlertTarget] = useState('395');
  const [alertDir, setAlertDir] = useState<'below' | 'above'>('below');
  const [goalTitle, setGoalTitle] = useState('Vésztartalék');
  const [goalTarget, setGoalTarget] = useState('1000000');
  const [goalCurrent, setGoalCurrent] = useState('250000');

  // F118 Tax & F119 OCR
  const [taxYear, setTaxYear] = useState(new Date().getFullYear());
  const [taxTitle, setTaxTitle] = useState('Egészségpénztári igazolás');
  const [taxCat, setTaxCat] = useState<TaxReceiptChecklistItem['category']>('Egészségpénztár');
  const [taxAmount, setTaxAmount] = useState('45000');
  const [taxPackOut, setTaxPackOut] = useState<string | null>(null);
  const [ocrLabel, setOcrLabel] = useState('Aldi blokk');
  const [ocrText, setOcrText] = useState(
    'ALDI MAGYARORSZÁG\n2026-12-02\nKenyér 890 Ft\nTej 540 Ft\nÖSSZESEN: 4850 Ft\nÁFA: 1030 Ft'
  );
  const [ocrCreateExp, setOcrCreateExp] = useState(true);

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch05/finance/overview');
      if (r.ok) setData((await r.json()) as FinanceOverview);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const callPost = async <T,>(url: string, body: Record<string, unknown>): Promise<T | null> => {
    setStatusMsg(null);
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = (await r.json()) as T & { error?: string };
    if (!r.ok) {
      setStatusMsg(d.error || tx('Művelet sikertelen'));
      return null;
    }
    await loadOverview();
    await onRefreshState();
    return d;
  };

  const navItems: Array<{ id: FinSection; label: string; icon: React.ReactNode }> = [
    {
      id: 'ledger_chart',
      label: tx('Kiadások, CSV & Grafikon'),
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
    {
      id: 'bills_budgets_hikes',
      label: tx('Rezsi, Keretek & Áremelés'),
      icon: <TrendingUp className="h-3.5 w-3.5" />,
    },
    {
      id: 'rates_savings',
      label: tx('Árfolyam & Célok'),
      icon: <PiggyBank className="h-3.5 w-3.5" />,
    },
    {
      id: 'tax_ocr',
      label: tx('Adóév & Helyi Blokk-OCR'),
      icon: <Receipt className="h-3.5 w-3.5" />,
    },
  ];

  const series = data?.analytics?.monthlySeries || [];
  const maxBar = Math.max(1, ...series.flatMap((m) => [m.incomeHuf, m.expenseHuf]));

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
        <div className="flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              {tx('Személyes pénzügyi nyilvántartás — NEM pénzügyi vagy adótanácsadás')}
            </div>
            <div className="text-[11px] text-amber-900">
              {tx(
                'Minden bevétel, kiadás, számla és blokk kizárólag ezen a helyi gépen marad; felhő AI feldolgozás alapértelmezés szerint letiltva.'
              )}
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-amber-300 font-mono text-[11px] shrink-0">
          <Lock className="h-3 w-3 text-emerald-700" />
          {data?.cloudAiAllowed ? tx('Felhő AI: Engedélyezett') : tx('Helyi mód (Felhő AI Tiltva)')}
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            {tx('Személyes Pénzügy Stúdió (F111–F120)')}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  section === item.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {statusMsg && (
          <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono">
            {statusMsg}
          </div>
        )}
      </div>

      {section === 'ledger_chart' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] text-slate-500">{tx('Összes bevétel')}</div>
              <div className="text-base font-bold text-emerald-700">
                {(data?.analytics?.totalIncomeHuf ?? 0).toLocaleString(intlLocale)} Ft
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] text-slate-500">{tx('Összes kiadás')}</div>
              <div className="text-base font-bold text-rose-700">
                {(data?.analytics?.totalExpenseHuf ?? 0).toLocaleString(intlLocale)} Ft
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] text-slate-500">{tx('Nettó egyenleg')}</div>
              <div className="text-base font-bold text-slate-900">
                {(data?.analytics?.netSavingsHuf ?? 0).toLocaleString(intlLocale)} Ft
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] text-slate-500">{tx('Megtakarítási ráta')}</div>
              <div className="text-base font-bold text-slate-900">
                {data?.analytics?.savingsRatePct ?? 0}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                {tx('F111: Kézi rögzítés & helyi CSV import')}
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  value={entryKind}
                  onChange={(e) => setEntryKind(e.target.value as 'expense' | 'income')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="expense">{tx('Kiadás')}</option>
                  <option value="income">{tx('Bevétel')}</option>
                </select>
                <input
                  type="text"
                  value={entryMerchant}
                  onChange={(e) => setEntryMerchant(e.target.value)}
                  placeholder={tx('Partner / Bolt')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(e.target.value)}
                  placeholder={tx('Összeg Ft')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
                />
                <input
                  type="text"
                  value={entryCategory}
                  onChange={(e) => setEntryCategory(e.target.value)}
                  placeholder={tx('Kategória')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ entry: FinanceEntry }>(
                    '/api/batch05/finance/entries',
                    {
                      kind: entryKind,
                      merchantOrSource: entryMerchant || tx('Kézi tétel'),
                      amountHuf: Number(entryAmount),
                      category: entryCategory || undefined,
                    }
                  );
                  if (res?.entry) {
                    setEntryMerchant('');
                    setStatusMsg(
                      tx(
                        'Tétel mentve: {0} ({1} Ft)',
                        res.entry.merchantOrSource,
                        res.entry.amountHuf
                      )
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                <Plus className="h-3.5 w-3.5" />
                {tx('Tétel rögzítése')}
              </button>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <textarea
                  rows={3}
                  value={csvContent}
                  onChange={(e) => setCsvContent(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await callPost<{ importedCount: number }>(
                      '/api/batch05/finance/csv-import',
                      {
                        csvContent,
                      }
                    );
                    if (res)
                      setStatusMsg(tx('Helyi CSV importálva: {0} tétel.', res.importedCount));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {tx('CSV importálása helyben')}
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                {tx('F117: Bevétel-kiadás 6 havi SVG grafikon')}
              </h4>
              <svg
                viewBox="0 0 420 150"
                className="w-full h-36 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {series.map((m, idx) => {
                  const baseX = 16 + idx * 66;
                  const incH = Math.round((m.incomeHuf / maxBar) * 100);
                  const expH = Math.round((m.expenseHuf / maxBar) * 100);
                  return (
                    <g key={m.month}>
                      <rect
                        x={baseX}
                        y={120 - incH}
                        width={20}
                        height={incH}
                        rx={2}
                        fill="#059669"
                      />
                      <rect
                        x={baseX + 24}
                        y={120 - expH}
                        width={20}
                        height={expH}
                        rx={2}
                        fill="#e11d48"
                      />
                      <text x={baseX + 22} y={138} fontSize="9" textAnchor="middle" fill="#475569">
                        {m.month.slice(2)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="space-y-1">
                {(data?.analytics?.categoryBreakdown || []).slice(0, 5).map((c) => (
                  <div
                    key={c.category}
                    className="flex items-center justify-between text-xs tabular-nums"
                  >
                    <span className="text-slate-700">{c.category}</span>
                    <span className="font-mono text-slate-900">
                      {c.amountHuf.toLocaleString(intlLocale)} Ft ({c.sharePct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'bills_budgets_hikes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F112: Rezsi & számla-emlékeztetők')}
            </h4>
            <input
              type="text"
              value={billTitle}
              onChange={(e) => setBillTitle(e.target.value)}
              placeholder={tx('Számla neve')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={billProvider}
                onChange={(e) => setBillProvider(e.target.value)}
                placeholder={tx('Szolgáltató')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="date"
                value={billDue}
                onChange={(e) => setBillDue(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  void callPost('/api/batch05/finance/bills', {
                    title: billTitle,
                    provider: billProvider,
                    category: 'Áram',
                    amountHuf: Number(billAmount),
                    dueDate: billDue,
                  })
                }
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Mentés')}
              </button>
            </div>
            <div className="space-y-1.5 pt-1">
              {(data?.bills || [])
                .filter((b) => !b.paid)
                .map((b) => (
                  <div
                    key={b.id}
                    className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{b.title}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {b.amountHuf.toLocaleString(intlLocale)} Ft · {b.dueDate}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void callPost(`/api/batch05/finance/bills/${b.id}/paid`, {})}
                      className="px-2 py-1 text-[11px] bg-emerald-600 text-white rounded"
                    >
                      {tx('Befizetve')}
                    </button>
                  </div>
                ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F113: Havi kategória keretek')}
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={budgetCat}
                onChange={(e) => setBudgetCat(e.target.value)}
                placeholder={tx('Kategória')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost('/api/batch05/finance/budgets', {
                  category: budgetCat,
                  monthlyLimitHuf: Number(budgetLimit),
                })
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              {tx('Keret beállítása')}
            </button>
            <div className="space-y-2 pt-1">
              {(data?.budgets || []).map((b) => (
                <div key={b.id} className="space-y-1 text-xs">
                  <div className="flex justify-between tabular-nums">
                    <span className="font-medium text-slate-800">{b.category}</span>
                    <span
                      className={
                        b.status === 'exceeded' ? 'text-rose-700 font-semibold' : 'text-slate-600'
                      }
                    >
                      {b.spentHuf.toLocaleString(intlLocale)} /{' '}
                      {b.monthlyLimitHuf.toLocaleString(intlLocale)} Ft ({b.usedPct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${b.status === 'exceeded' ? 'bg-rose-600' : b.status === 'warning' ? 'bg-amber-500' : 'bg-emerald-600'}`}
                      style={{ width: `${Math.min(100, b.usedPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F114 & F120: Észlelt előfizetések & áremelések')}
            </h4>
            <div className="space-y-1.5">
              {(data?.priceHikes || []).length === 0 ? (
                <div className="text-xs text-slate-500">
                  {tx('Nincs detektált visszatérő áremelkedés.')}
                </div>
              ) : (
                (data?.priceHikes || []).map((h, idx) => (
                  <div key={idx} className="p-2 bg-rose-50 border border-rose-200 rounded text-xs">
                    <div className="font-semibold text-rose-900">
                      {h.merchant} (+{h.increasePct}%)
                    </div>
                    <div className="text-[11px] text-rose-700 tabular-nums">
                      {h.previousAmountHuf.toLocaleString(intlLocale)} Ft →{' '}
                      {h.latestAmountHuf.toLocaleString(intlLocale)} Ft
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <div className="text-[11px] font-semibold text-slate-600">
                {tx('Ismétlődő díjak a naplóból')}
              </div>
              {(data?.subscriptionsDetected || []).slice(0, 5).map((s, idx) => (
                <div key={idx} className="flex justify-between text-xs tabular-nums text-slate-700">
                  <span>
                    {s.merchant} ({s.cadence})
                  </span>
                  <span>{s.averageHuf.toLocaleString(intlLocale)} Ft</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'rates_savings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5" />
                {tx('F115: Devizaárfolyamok & küszöbfigyelő')}
              </h4>
              <button
                type="button"
                onClick={() => void callPost('/api/batch05/finance/rates/refresh', {})}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                <RefreshCw className="h-3 w-3" />
                {tx('Frissítés')}
              </button>
            </div>
            {data?.currencyRates?.rates && (
              <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                {(['EUR', 'USD', 'CHF', 'GBP'] as const).map((cur) => (
                  <div
                    key={cur}
                    className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  >
                    <div className="font-bold text-slate-900">{cur}</div>
                    <div className="font-mono text-slate-700">
                      {data.currencyRates?.rates?.[cur] ?? '-'} Ft
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <select
                value={alertCur}
                onChange={(e) => setAlertCur(e.target.value as 'EUR' | 'USD' | 'CHF' | 'GBP')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="EUR">EUR/HUF</option>
                <option value="USD">USD/HUF</option>
                <option value="CHF">CHF/HUF</option>
                <option value="GBP">GBP/HUF</option>
              </select>
              <select
                value={alertDir}
                onChange={(e) => setAlertDir(e.target.value as 'below' | 'above')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="below">{tx('Alatt')}</option>
                <option value="above">{tx('Felett')}</option>
              </select>
              <input
                type="number"
                value={alertTarget}
                onChange={(e) => setAlertTarget(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost('/api/batch05/finance/rate-alerts', {
                  baseCurrency: alertCur,
                  direction: alertDir,
                  targetHuf: Number(alertTarget),
                })
              }
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              {tx('Árfolyam riasztás hozzáadása')}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F116: Megtakarítási célok')}
            </h4>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder={tx('Cél neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(e.target.value)}
                placeholder={tx('Jelenlegi Ft')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
              <input
                type="number"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder={tx('Cél Ft')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost('/api/batch05/finance/savings', {
                  title: goalTitle,
                  currentAmount: Number(goalCurrent),
                  targetAmount: Number(goalTarget),
                })
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              {tx('Cél mentése')}
            </button>
            <div className="space-y-2 pt-1">
              {(data?.savingsGoals || []).map((g) => {
                const pct = Math.min(
                  100,
                  Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100)
                );
                return (
                  <div
                    key={g.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5"
                  >
                    <div className="flex justify-between items-center tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {g.title} ({pct}%)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void callPost(`/api/batch05/finance/savings/${g.id}/contribute`, {
                            amountHuf: 10000,
                          })
                        }
                        className="px-2 py-0.5 text-[11px] bg-emerald-600 text-white rounded"
                      >
                        +10 000 Ft
                      </button>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {section === 'tax_ocr' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F118: Adóév-segéd bizonylat-gyűjtő')}
            </h4>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={taxYear}
                onChange={(e) => setTaxYear(Number(e.target.value) || new Date().getFullYear())}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
              <input
                type="text"
                value={taxTitle}
                onChange={(e) => setTaxTitle(e.target.value)}
                placeholder={tx('Bizonylat neve')}
                className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={taxCat}
                onChange={(e) => setTaxCat(e.target.value as TaxReceiptChecklistItem['category'])}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="Egészségpénztár">{tx('Egészség/önsegélyező')}</option>
                <option value="Nyugdíjpénztár">{tx('Nyugdíjpénztár')}</option>
                <option value="SZJA kedvezmény">{tx('Adomány')}</option>
                <option value="Vállalkozási költség">{tx('Vállalkozói költség')}</option>
                <option value="Egyéb bizonylat">{tx('Egyéb bizonylat')}</option>
              </select>
              <input
                type="number"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void callPost('/api/batch05/finance/tax-items', {
                    taxYear,
                    title: taxTitle,
                    category: taxCat,
                    amountHuf: Number(taxAmount),
                    hasDocument: true,
                  })
                }
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Bizonylat mentése')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch(`/api/batch05/finance/tax-pack/${taxYear}`);
                  if (r.ok) {
                    const d = (await r.json()) as { markdownReport: string };
                    setTaxPackOut(d.markdownReport);
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {tx('Éves csomag exportálása')}
              </button>
            </div>
            {taxPackOut && (
              <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono whitespace-pre-wrap max-h-48 overflow-y-auto">
                {taxPackOut}
              </pre>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                {tx('F119: Helyi blokk-OCR (felhőbe sosem küldi)')}
              </h4>
              <span className="px-2 py-0.5 text-[10px] font-mono bg-emerald-100 text-emerald-800 rounded">
                localOnly: true
              </span>
            </div>
            <input
              type="text"
              value={ocrLabel}
              onChange={(e) => setOcrLabel(e.target.value)}
              placeholder={tx('Blokk címke')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={4}
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={ocrCreateExp}
                  onChange={(e) => setOcrCreateExp(e.target.checked)}
                />
                {tx('Kiadási tétel létrehozása automatikusan')}
              </label>
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ record: ReceiptOcrRecord }>(
                    '/api/batch05/finance/receipt-ocr',
                    {
                      label: ocrLabel,
                      rawText: ocrText,
                      createExpenseEntry: ocrCreateExp,
                    }
                  );
                  if (res?.record) {
                    setStatusMsg(
                      tx(
                        'Helyi OCR kész: {0} — {1} Ft ({2})',
                        res.record.merchant,
                        res.record.totalHuf,
                        res.record.engine
                      )
                    );
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Blokk feldolgozása helyben')}
              </button>
            </div>
            <div className="space-y-1.5 pt-1">
              {(data?.receipts || []).slice(0, 3).map((rec) => (
                <div
                  key={rec.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px] flex justify-between tabular-nums"
                >
                  <span>
                    {rec.merchant} ({rec.date})
                  </span>
                  <span className="font-semibold text-slate-900">
                    {rec.totalHuf.toLocaleString(intlLocale)} Ft
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
