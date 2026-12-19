import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Layers,
  Pin,
  PinOff,
  Search,
  Settings,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { useLocale } from '../locales/translations';
import {
  FEATURE_MANIFEST,
  MAIN_MENUS,
  type FeatureManifestEntry,
  type MainMenuId,
} from '../featureManifest';

export interface AppDrawerProps {
  open: boolean;
  pinned: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  activeMainMenu: MainMenuId;
  activeView: string;
  activeSubTab?: string;
  favoriteIds: string[];
  recentIds: string[];
  pendingApprovalsCount: number;
  passwordConfigured: boolean;
  lockdownActive: boolean;
  onNavigateEntry: (entry: FeatureManifestEntry) => void;
  onOpenModules: () => void;
  onOpenSettings: () => void;
  onEmergencyStop: () => void;
}

const EXPANDED_KEY = 'novaswarm.drawer.expandedMenus.v1';

export const AppDrawer: React.FC<AppDrawerProps> = ({
  open,
  pinned,
  onClose,
  onTogglePin,
  activeMainMenu,
  activeView,
  activeSubTab,
  favoriteIds,
  recentIds,
  pendingApprovalsCount,
  passwordConfigured,
  lockdownActive,
  onNavigateEntry,
  onOpenModules,
  onOpenSettings,
  onEmergencyStop,
}) => {
  const { tx } = useLocale();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(EXPANDED_KEY) : null;
      if (raw) return JSON.parse(raw) as Record<string, boolean>;
    } catch {
      // ignore
    }
    // Minden csoport alapból nyitva: fiók megnyitása (1) + bejegyzés (2) kattintás.
    return Object.fromEntries(MAIN_MENUS.map((m) => [m.id, true]));
  });

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(EXPANDED_KEY, JSON.stringify(expanded));
      }
    } catch {
      // ignore
    }
  }, [expanded]);

  useEffect(() => {
    if (!open || pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, pinned, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const grouped = useMemo(() => {
    return MAIN_MENUS.map((menu) => {
      const items = FEATURE_MANIFEST.filter((e) => e.mainMenu === menu.id).filter((e) => {
        if (!normalizedQuery) return true;
        return (
          e.name.toLowerCase().includes(normalizedQuery) ||
          e.description.toLowerCase().includes(normalizedQuery) ||
          e.keywords.some((k) => k.toLowerCase().includes(normalizedQuery))
        );
      });
      return { menu, items };
    }).filter((g) => g.items.length > 0 || !normalizedQuery);
  }, [normalizedQuery]);

  const favorites = useMemo(
    () =>
      favoriteIds
        .map((id) => FEATURE_MANIFEST.find((e) => e.id === id))
        .filter(Boolean) as FeatureManifestEntry[],
    [favoriteIds]
  );

  const recents = useMemo(
    () =>
      recentIds
        .map((id) => FEATURE_MANIFEST.find((e) => e.id === id))
        .filter(Boolean) as FeatureManifestEntry[],
    [recentIds]
  );

  const toggleMenu = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!open && !pinned) return null;

  return (
    <>
      {open && !pinned && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        data-testid="app-drawer"
        role="navigation"
        aria-label="Fő navigációs menü"
        className={`fixed inset-y-0 left-0 z-50 w-[85vw] max-w-[320px] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col shadow-xl transition-transform ${
          pinned ? 'lg:static lg:shadow-none lg:w-72' : ''
        }`}
      >
        {/* Header */}
        <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${lockdownActive ? 'bg-rose-500' : 'bg-emerald-500'}`}
              title={lockdownActive ? 'Vészleállítás aktív' : 'Rendszer rendben'}
            />
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">NovaSwarm</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onTogglePin}
              aria-label={pinned ? 'Menü feloldása' : 'Menü rögzítése'}
              className="hidden lg:inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Menü bezárása"
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              data-testid="drawer-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Funkció keresése…"
              aria-label="Funkció keresése a menüben"
              className="w-full min-h-[40px] pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Scrollable tree */}
        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {!normalizedQuery && favorites.length > 0 && (
            <div className="px-1">
              <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Star className="h-3 w-3 text-amber-500" /> Kedvencek
              </div>
              {favorites.slice(0, 5).map((entry) => (
                <button
                  key={`fav-${entry.id}`}
                  type="button"
                  onClick={() => onNavigateEntry(entry)}
                  className="w-full text-left px-2.5 py-2 min-h-[38px] rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 truncate"
                >
                  {entry.name}
                </button>
              ))}
            </div>
          )}

          {!normalizedQuery && recents.length > 0 && (
            <div className="px-1">
              <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Clock className="h-3 w-3" /> Legutóbb használtak
              </div>
              {recents.slice(0, 4).map((entry) => (
                <button
                  key={`rec-${entry.id}`}
                  type="button"
                  onClick={() => onNavigateEntry(entry)}
                  className="w-full text-left px-2.5 py-2 min-h-[38px] rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 truncate"
                >
                  {entry.name}
                </button>
              ))}
            </div>
          )}

          {/* Complete Manifest Tree */}
          {grouped.map(({ menu, items }) => {
            const isOpen = Boolean(normalizedQuery || expanded[menu.id]);
            return (
              <div key={menu.id} className="space-y-0.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  data-testid={`drawer-group-${menu.id}`}
                  onClick={() => toggleMenu(menu.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 min-h-[42px] rounded-lg text-xs font-semibold ${
                    activeMainMenu === menu.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{tx(menu.labelHu as never)}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] opacity-70">{items.length}</span>
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div className="pl-3 space-y-0.5">
                    {items.map((entry) => {
                      const isActive =
                        activeView === entry.targetView &&
                        (!entry.targetSubTab || activeSubTab === entry.targetSubTab);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          data-testid={`drawer-item-${entry.id}`}
                          onClick={() => {
                            onNavigateEntry(entry);
                            if (!pinned) onClose();
                          }}
                          className={`w-full text-left px-2.5 py-1.5 min-h-[36px] rounded-md text-xs truncate ${
                            isActive
                              ? 'bg-sky-50 text-sky-900 font-semibold dark:bg-sky-950/60 dark:text-sky-200'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {entry.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50/70 dark:bg-slate-900">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onOpenModules();
                if (!pinned) onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
            >
              <Layers className="h-3.5 w-3.5" /> Funkciók
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                if (!pinned) onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5" /> Beállítások
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span>{passwordConfigured ? 'Jelszó: beállítva' : 'Jelszó: nincs (LAN)'}</span>
            {pendingApprovalsCount > 0 && (
              <span className="font-semibold text-amber-700">
                {pendingApprovalsCount} jóváhagyás
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onEmergencyStop}
            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
          >
            <ShieldAlert className="h-4 w-4" /> Vészleállítás
          </button>
        </div>
      </aside>
    </>
  );
};
