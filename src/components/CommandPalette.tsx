import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Command, Search, Star, X } from 'lucide-react';
import type { Agent, KanbanCard, MemoryEntry, PromptTemplate } from '../../shared/types';
import {
  FEATURE_MANIFEST,
  searchFeatureManifest,
  type FeatureManifestEntry,
} from '../featureManifest';
import {
  getFavoriteFeatureIds,
  getRecentFeatureIds,
  pushRecentFeatureId,
  toggleFavoriteFeatureId,
} from '../utils/uiPrefs';
import { useLocale } from '../locales/translations';

export interface CommandPaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  canFavorite?: boolean;
  isHiddenModule?: boolean;
  onRun: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  agents: Agent[];
  templates: PromptTemplate[];
  memories?: MemoryEntry[];
  kanban?: KanbanCard[];
  hiddenModules?: string[];
  onNavigate: (tab: string, subTab?: string, innerTab?: string) => void;
  onApplyTemplate: (body: string) => void;
  onQuickAction: (actionId: string) => void;
}

function manifestItemToAction(
  entry: FeatureManifestEntry,
  hiddenSet: Set<string>,
  tx: (phrase: never, ...args: Array<string | number>) => string,
  runNav: (entry: FeatureManifestEntry) => void,
  groupOverride?: string
): CommandPaletteAction {
  const hidden = hiddenSet.has(entry.moduleId);
  return {
    id: entry.id,
    group: groupOverride || entry.newLocation,
    label: entry.name,
    hint: hidden ? `${entry.oldLocation} · ${tx('elrejtett' as never)}` : entry.oldLocation,
    canFavorite: true,
    isHiddenModule: hidden,
    onRun: () => runNav(entry),
  };
}

export const CommandPalette: React.FC<Props> = ({
  open,
  onClose,
  agents,
  templates,
  memories = [],
  kanban = [],
  hiddenModules = [],
  onNavigate,
  onApplyTemplate,
  onQuickAction,
}) => {
  const { t, tx } = useLocale();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteFeatureIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentFeatureIds());

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setFavoriteIds(getFavoriteFeatureIds());
      setRecentIds(getRecentFeatureIds());
    }
  }, [open]);

  const items = useMemo<CommandPaletteAction[]>(() => {
    const quickGroup = t('cmdGroupQuick');
    const hiddenSet = new Set(hiddenModules);

    const runManifestNav = (entry: FeatureManifestEntry) => {
      setRecentIds(pushRecentFeatureId(entry.id));
      onNavigate(entry.targetView, entry.targetSubTab, entry.targetInnerTab);
    };

    const q = query.trim().toLowerCase();
    const manifestById = new Map(FEATURE_MANIFEST.map((e) => [e.id, e]));

    const list: CommandPaletteAction[] = [];

    if (!q) {
      for (const favId of favoriteIds) {
        const entry = manifestById.get(favId);
        if (entry) {
          list.push(
            manifestItemToAction(entry, hiddenSet, tx as never, runManifestNav, tx('Kedvencek'))
          );
        }
      }
      for (const recId of recentIds) {
        if (favoriteIds.includes(recId)) continue;
        const entry = manifestById.get(recId);
        if (entry) {
          list.push(
            manifestItemToAction(
              entry,
              hiddenSet,
              tx as never,
              runManifestNav,
              tx('Legutóbb használt')
            )
          );
        }
      }
    }

    const matchedFeatures = q ? searchFeatureManifest(q) : FEATURE_MANIFEST;
    for (const entry of matchedFeatures) {
      list.push(manifestItemToAction(entry, hiddenSet, tx as never, runManifestNav));
    }

    const quickActions: CommandPaletteAction[] = [
      {
        id: 'act-dream',
        group: quickGroup,
        label: t('cmdActDream'),
        onRun: () => onQuickAction('run_dream'),
      },
      {
        id: 'act-audit',
        group: quickGroup,
        label: t('cmdActAudit'),
        onRun: () => onQuickAction('run_audit'),
      },
      {
        id: 'act-doctor',
        group: quickGroup,
        label: t('cmdActDoctor'),
        onRun: () => onQuickAction('run_doctor'),
      },
      {
        id: 'act-ota',
        group: quickGroup,
        label: t('cmdActOta'),
        onRun: () => onQuickAction('check_ota'),
      },
      {
        id: 'act-backup',
        group: quickGroup,
        label: t('cmdActBackup'),
        onRun: () => onQuickAction('create_backup'),
      },
      {
        id: 'act-warm',
        group: quickGroup,
        label: t('cmdActWarm'),
        onRun: () => onQuickAction('warm_ollama'),
      },
      {
        id: 'act-unload',
        group: quickGroup,
        label: t('cmdActUnload'),
        onRun: () => onQuickAction('unload_ollama'),
      },
    ];

    for (const act of quickActions) {
      if (!q || act.label.toLowerCase().includes(q) || act.group.toLowerCase().includes(q)) {
        list.push(act);
      }
    }

    for (const ag of agents) {
      if (ag.isSupervisor) continue;
      const item: CommandPaletteAction = {
        id: `ag-${ag.id}`,
        group: t('cmdGroupAgent'),
        label: `@${ag.name} — ${ag.role}`,
        hint: ag.providerId,
        onRun: () => {
          onNavigate('swarm');
          onApplyTemplate(`@${ag.name} `);
        },
      };
      if (
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.hint || '').toLowerCase().includes(q)
      ) {
        list.push(item);
      }
    }

    for (const tpl of templates) {
      const item: CommandPaletteAction = {
        id: `tpl-${tpl.id}`,
        group: t('cmdGroupTemplate'),
        label: `${tpl.command} — ${tpl.title}`,
        hint: tpl.category,
        onRun: () => {
          onNavigate('swarm');
          onApplyTemplate(tpl.body);
        },
      };
      if (
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.hint || '').toLowerCase().includes(q)
      ) {
        list.push(item);
      }
    }

    for (const card of kanban.filter((c) => !c.archived).slice(0, 15)) {
      const item: CommandPaletteAction = {
        id: `kb-${card.id}`,
        group: t('cmdGroupKanban'),
        label: card.title,
        hint: card.status,
        onRun: () => onNavigate('swarm', 'kanban'),
      };
      if (!q || item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)) {
        list.push(item);
      }
    }

    for (const mem of memories.slice(-15)) {
      const item: CommandPaletteAction = {
        id: `mem-${mem.id}`,
        group: t('cmdGroupMemory'),
        label: `${mem.entity}: ${mem.content.slice(0, 64)}`,
        hint: mem.tier ?? 'warm',
        onRun: () => onNavigate('memory', 'memory'),
      };
      if (!q || item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)) {
        list.push(item);
      }
    }

    return list.slice(0, 80);
  }, [
    query,
    favoriteIds,
    recentIds,
    hiddenModules,
    agents,
    templates,
    memories,
    kanban,
    onNavigate,
    onApplyTemplate,
    onQuickAction,
    t,
    tx,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].onRun();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center pt-16 px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('cmdPaletteAria')}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2.5">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('cmdPlaceholder')}
            className="flex-1 text-sm text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              {t('cmdNoMatch')} &ldquo;{query}&rdquo;
            </div>
          ) : (
            items.map((item, idx) => {
              const isFav = favoriteIds.includes(item.id);
              const selected = idx === selectedIndex;
              return (
                <div
                  key={`${item.group}-${item.id}`}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                    selected
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      item.onRun();
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-start flex flex-col gap-0.5 py-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="font-semibold text-[13px] truncate">{item.label}</span>
                      {item.hint && (
                        <span
                          className={`font-mono text-[10px] shrink-0 truncate max-w-[45%] ${
                            item.isHiddenModule
                              ? 'px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                              : selected
                                ? 'text-slate-300 dark:text-slate-600'
                                : 'text-slate-400'
                          }`}
                        >
                          {item.hint}
                        </span>
                      )}
                    </div>
                    <div
                      className={`font-mono text-[11px] truncate ${
                        selected
                          ? 'text-slate-300 dark:text-slate-600'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.group === tx('Legutóbb használt') && (
                        <Clock className="inline h-3 w-3 me-1 -mt-0.5" />
                      )}
                      {item.group}
                    </div>
                  </button>
                  {item.canFavorite && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFavoriteIds(toggleFavoriteFeatureId(item.id));
                      }}
                      aria-label={
                        isFav ? tx('Eltávolítás a kedvencekből') : tx('Hozzáadás a kedvencekhez')
                      }
                      title={
                        isFav ? tx('Eltávolítás a kedvencekből') : tx('Hozzáadás a kedvencekhez')
                      }
                      className={`p-1 rounded shrink-0 ${
                        isFav
                          ? 'text-amber-500'
                          : selected
                            ? 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
                            : 'text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" /> Ctrl+K / Cmd+K
          </span>
          <span>{t('cmdFooterKeys')}</span>
        </div>
      </div>
    </div>
  );
};
