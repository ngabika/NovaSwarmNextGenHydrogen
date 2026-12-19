import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Eye,
  EyeOff,
  Flag,
  Lock,
  RotateCcw,
  Search,
  Sliders,
} from 'lucide-react';
import type { FeatureFlagConfig, FeatureFlagStage, ModuleResourceBudget } from '../../shared/types';
import { MODULE_DEFINITIONS, MAIN_MENUS } from '../featureManifest';
import { useLocale } from '../locales/translations';
import { ActionBar, SurfaceCard } from './ui/SharedPrimitives';

interface Props {
  hiddenModules: string[];
  onToggleModule: (moduleId: string, hidden: boolean) => void;
  onResetAll: () => void;
  onOpenModule: (viewId: string, subTab?: string) => void;
  onOpenSearch: () => void;
}

export const ModulesPage: React.FC<Props> = ({
  hiddenModules,
  onToggleModule,
  onResetAll,
  onOpenModule,
  onOpenSearch,
}) => {
  const { tx } = useLocale();
  const hiddenSet = new Set(hiddenModules);
  const visibleCount = MODULE_DEFINITIONS.length - hiddenSet.size;
  const menuNameMap = new Map(MAIN_MENUS.map((m) => [m.id, tx(m.labelHu as never)]));

  const [budgets, setBudgets] = useState<ModuleResourceBudget[]>([]);
  const [lowRamPiMode, setLowRamPiMode] = useState(false);
  const [ramTotalMb, setRamTotalMb] = useState<number | null>(null);
  const [loadedModules, setLoadedModules] = useState<string[]>([]);
  const [flags, setFlags] = useState<FeatureFlagConfig[]>([]);
  const [confirmHeavyId, setConfirmHeavyId] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/platform/status')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            budget?: {
              budgets?: ModuleResourceBudget[];
              lowRamPiMode?: boolean;
              ramTotalMb?: number;
            };
            lazy?: { loaded?: string[] };
          } | null
        ) => {
          if (d?.budget?.budgets) setBudgets(d.budget.budgets);
          if (typeof d?.budget?.lowRamPiMode === 'boolean') setLowRamPiMode(d.budget.lowRamPiMode);
          if (typeof d?.budget?.ramTotalMb === 'number') setRamTotalMb(d.budget.ramTotalMb);
          if (d?.lazy?.loaded) setLoadedModules(d.lazy.loaded);
        }
      )
      .catch(() => {});

    void fetch('/api/platform/flags')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { flags?: FeatureFlagConfig[] } | null) => {
        if (d?.flags) setFlags(d.flags);
      })
      .catch(() => {});
  }, []);

  const budgetMap = new Map(budgets.map((b) => [b.moduleId, b]));
  const loadedSet = new Set(loadedModules);

  const handleToggleClick = (moduleId: string, currentlyHidden: boolean, isHeavy: boolean) => {
    if (currentlyHidden && isHeavy && lowRamPiMode && confirmHeavyId !== moduleId) {
      setConfirmHeavyId(moduleId);
      return;
    }
    setConfirmHeavyId(null);
    onToggleModule(moduleId, !currentlyHidden);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <ActionBar
        title={tx('Funkciók és Modulok')}
        subtitle={tx(
          'Kapcsold ki a menüből azokat a modulokat, amelyeket ritkán használsz. Az elrejtett funkciók nem állnak le, és a gyorskeresőből (Ctrl+K) bármikor elérhetők.'
        )}
        actions={
          <>
            <button
              type="button"
              onClick={onOpenSearch}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              {tx('Kereső megnyitása')}
            </button>
            {hiddenSet.size > 0 && (
              <button
                type="button"
                onClick={onResetAll}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {tx('Összes modul megjelenítése')}
              </button>
            )}
          </>
        }
      />

      {lowRamPiMode && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 flex items-center gap-2">
          <Cpu className="h-4 w-4 shrink-0" />
          <span>
            {tx(
              'Alacsony RAM védőmód aktív ({0} MB): a nagy memóriaigényű modulok visszakapcsolása előtt megerősítést kérünk.',
              ramTotalMb ?? 2048
            )}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <SurfaceCard className="!p-3.5">
          <div className="text-slate-500 dark:text-slate-400">{tx('Összes modul')}</div>
          <div className="text-xl font-mono font-bold tabular-nums mt-0.5">
            {MODULE_DEFINITIONS.length}
          </div>
        </SurfaceCard>
        <SurfaceCard className="!p-3.5">
          <div className="text-slate-500 dark:text-slate-400">{tx('Látható a menüben')}</div>
          <div className="text-xl font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
            {visibleCount}
          </div>
        </SurfaceCard>
        <SurfaceCard className="!p-3.5">
          <div className="text-slate-500 dark:text-slate-400">{tx('Menüből elrejtve')}</div>
          <div className="text-xl font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
            {hiddenSet.size}
          </div>
        </SurfaceCard>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {MODULE_DEFINITIONS.map((mod) => {
          const isHidden = hiddenSet.has(mod.id);
          const budget = budgetMap.get(mod.id);
          const isLoaded = loadedSet.has(mod.id);
          return (
            <div
              key={mod.id}
              data-testid={`module-card-${mod.id}`}
              className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                isHidden
                  ? 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-85'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                      <Sliders className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span>{tx(mod.nameHu as never)}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {menuNameMap.get(mod.mainMenu) || mod.mainMenu}
                    </div>
                  </div>
                  {mod.locked ? (
                    <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      <Lock className="h-3 w-3" />
                      {tx('Alap modul')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-pressed={!isHidden}
                      data-testid={`module-toggle-${mod.id}`}
                      onClick={() => handleToggleClick(mod.id, isHidden, Boolean(budget?.heavy))}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg border shrink-0 whitespace-nowrap ${
                        isHidden
                          ? 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                          : 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                      }`}
                    >
                      {isHidden ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      {isHidden ? tx('Elrejtett') : tx('Látható')}
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tx(mod.descriptionHu as never)}
                </p>
                {budget && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      RAM {budget.ramMb} MB
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      CPU {budget.cpuPct}%
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      {tx('Lemez')} {budget.diskMb} MB
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      ${budget.estimatedCostUsd.toFixed(2)}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      {isLoaded ? tx('Betöltve') : tx('Lusta')}
                    </span>
                    {budget.heavy && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                        {tx('Nehéz modul')}
                      </span>
                    )}
                  </div>
                )}
                {confirmHeavyId === mod.id && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-[11px] flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {tx(
                        'Figyelem: magas RAM igény ({0} MB). Biztosan megjeleníted?',
                        budget?.ramMb ?? 150
                      )}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmHeavyId(null);
                          onToggleModule(mod.id, false);
                        }}
                        className="px-2 py-0.5 bg-amber-800 text-white rounded font-medium"
                      >
                        {tx('Bekapcsolás mégis')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmHeavyId(null)}
                        className="px-2 py-0.5 border border-amber-400 rounded"
                      >
                        {tx('Mégse')}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-[11px] text-slate-500">
                  {isHidden
                    ? tx('Elrejtve a menüből — keresőből elérhető')
                    : tx('Aktív a főmenüben')}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenModule(mod.viewId, mod.subTab)}
                  className="text-xs font-medium text-slate-700 dark:text-slate-200 hover:underline whitespace-nowrap"
                >
                  {tx('Megnyitás →')}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {flags.length > 0 && (
        <SurfaceCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Flag className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Feature Flagek & Fokozatos Bevezetés')}
            </h3>
            <button
              type="button"
              onClick={() => onOpenModule('system', 'platform')}
              className="text-xs font-mono text-slate-500 hover:underline"
            >
              {tx('Platform & Modul-áruház →')}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {flags.map((fl) => (
              <div
                key={fl.id}
                className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold truncate">{fl.id}</div>
                  {fl.description && (
                    <div className="text-[11px] text-slate-500 truncate">{fl.description}</div>
                  )}
                </div>
                <select
                  value={fl.stage}
                  aria-label={fl.id}
                  onChange={async (e) => {
                    const stage = e.target.value as FeatureFlagStage;
                    const res = await fetch(`/api/platform/flags/${encodeURIComponent(fl.id)}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        stage,
                        rolloutPct: stage === 'off' ? 0 : stage === 'beta' ? 50 : 100,
                      }),
                    });
                    if (res.ok) {
                      setFlags((prev) =>
                        prev.map((item) =>
                          item.id === fl.id
                            ? {
                                ...item,
                                stage,
                                rolloutPct: stage === 'off' ? 0 : stage === 'beta' ? 50 : 100,
                              }
                            : item
                        )
                      );
                    }
                  }}
                  className="px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 shrink-0"
                >
                  <option value="off">off</option>
                  <option value="beta">beta</option>
                  <option value="on">on</option>
                </select>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}
    </div>
  );
};
