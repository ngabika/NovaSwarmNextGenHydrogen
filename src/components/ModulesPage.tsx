import React from 'react';
import { Eye, EyeOff, Lock, RotateCcw, Search, Sliders } from 'lucide-react';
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

  const menuNameMap = new Map(MAIN_MENUS.map((m) => [m.id, m.labelHu]));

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
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                      <Sliders className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span>{mod.nameHu}</span>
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
                      onClick={() => onToggleModule(mod.id, !isHidden)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg border shrink-0 whitespace-nowrap ${
                        isHidden
                          ? 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                          : 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                      }`}
                    >
                      {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {isHidden ? tx('Elrejtett') : tx('Látható')}
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {mod.descriptionHu}
                </p>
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
    </div>
  );
};
