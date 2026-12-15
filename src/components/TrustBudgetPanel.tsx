import React, { useEffect, useState } from 'react';
import { ShieldCheck, Wallet } from 'lucide-react';
import { useLocale } from '../locales/translations';

interface TrustItem {
  id: string;
  timestamp: string;
  actor: string;
  category: string;
  what: string;
  why: string;
  costUsd: number;
  reversible: boolean;
  rollbackHint?: string;
}

interface BudgetStatus {
  provider: string;
  dailySpendUsd: number;
  monthlySpendUsd: number;
  dailyLimitUsd: number;
  monthlyLimitUsd: number;
  dailyRatio: number;
  level: 'ok' | 'warning' | 'exceeded';
  allowed: boolean;
  message: string;
}

/**
 * Trust view + per-provider budget panel.
 * Shows what the agent did, why, what it cost and whether it is reversible,
 * straight from the append-only audit log (/api/trust/timeline), plus the
 * per-provider spend against its budget (/api/providers/budgets).
 */
export const TrustBudgetPanel: React.FC = () => {
  const { tx, intlLocale } = useLocale();
  const [items, setItems] = useState<TrustItem[]>([]);
  const [budgets, setBudgets] = useState<BudgetStatus[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [trustRes, budgetRes] = await Promise.all([
          fetch('/api/trust/timeline?limit=30'),
          fetch('/api/providers/budgets'),
        ]);
        const trust = (await trustRes.json()) as { items?: TrustItem[] };
        const budget = (await budgetRes.json()) as { budgets?: BudgetStatus[] };
        if (!alive) return;
        setItems(Array.isArray(trust.items) ? trust.items : []);
        setBudgets(Array.isArray(budget.budgets) ? budget.budgets : []);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
          <ShieldCheck className="h-5 w-5" />
          {tx('Bizalmi idővonal')}
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          {tx('Mit csinált az ügynök, miért, mennyibe került, visszavonható-e.')}
        </p>
        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
        <ul className="mt-4 space-y-3 max-h-96 overflow-y-auto">
          {items.length === 0 && (
            <li className="text-sm text-slate-500">{tx('Még nincs rögzített művelet.')}</li>
          )}
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-slate-100 dark:border-slate-800 p-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>{new Date(item.timestamp).toLocaleString(intlLocale)}</span>
                <span className="font-medium">{item.actor}</span>
                <span>{item.category}</span>
                {item.costUsd > 0 && <span>${item.costUsd.toFixed(4)}</span>}
                <span
                  className={
                    item.reversible ? 'text-emerald-600 font-medium' : 'text-slate-400 font-medium'
                  }
                >
                  {item.reversible ? tx('Visszavonható') : tx('Nem visszavonható')}
                </span>
              </div>
              <p className="text-sm mt-1 text-slate-800 dark:text-slate-100">{item.what}</p>
              <p className="text-xs text-slate-500 mt-0.5">{item.why}</p>
              {item.rollbackHint && (
                <p className="text-xs text-slate-400 mt-0.5">{item.rollbackHint}</p>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
          <Wallet className="h-5 w-5" />
          {tx('Szolgáltatónkénti költségkeret')}
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          {tx('Napi és havi költés szolgáltatónként, 80%-nál figyelmeztetés.')}
        </p>
        <ul className="mt-4 space-y-3">
          {budgets.length === 0 && (
            <li className="text-sm text-slate-500">{tx('Nincs beállított költségkeret.')}</li>
          )}
          {budgets.map((b) => (
            <li
              key={b.provider}
              className="rounded-xl border border-slate-100 dark:border-slate-800 p-3"
            >
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium capitalize">{b.provider}</span>
                <span
                  className={
                    b.level === 'exceeded'
                      ? 'text-red-600 font-semibold'
                      : b.level === 'warning'
                        ? 'text-amber-600 font-semibold'
                        : 'text-emerald-600 font-semibold'
                  }
                >
                  ${b.dailySpendUsd.toFixed(2)}
                  {b.dailyLimitUsd > 0 ? ` / $${b.dailyLimitUsd.toFixed(2)}` : ''}
                </span>
              </div>
              {b.dailyLimitUsd > 0 && (
                <div className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={
                      b.level === 'exceeded'
                        ? 'h-full bg-red-500'
                        : b.level === 'warning'
                          ? 'h-full bg-amber-500'
                          : 'h-full bg-emerald-500'
                    }
                    style={{ width: `${Math.min(100, Math.round(b.dailyRatio * 100))}%` }}
                  />
                </div>
              )}
              <p className="text-xs text-slate-500 mt-1">
                {tx('Havi költés')}: ${b.monthlySpendUsd.toFixed(2)}
                {b.monthlyLimitUsd > 0 ? ` / $${b.monthlyLimitUsd.toFixed(2)}` : ''} · {b.message}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
