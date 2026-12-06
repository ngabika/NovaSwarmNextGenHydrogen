import { MODULE_DEFINITIONS, resolveLegacyRoute } from '../featureManifest';

export type UiComplexityMode = 'simple' | 'advanced';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEYS = {
  complexity: 'novaswarm_ui_complexity_v1',
  hiddenModules: 'novaswarm_hidden_modules_v1',
  favorites: 'novaswarm_favorite_features_v1',
  recents: 'novaswarm_recent_features_v1',
  quickActionsOrder: 'novaswarm_today_actions_order_v1',
  migratedV2: 'novaswarm_ui_migrated_v2',
  legacyActiveTab: 'novaswarm_active_tab',
  legacyFavorites: 'novaswarm_favorites',
  legacyRecents: 'novaswarm_recent_tabs',
} as const;

export const DEFAULT_TODAY_QUICK_ACTIONS = [
  'new_mission',
  'open_chat',
  'run_doctor',
  'run_dream',
  'open_models',
  'open_autonomy',
];

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore SSR / restricted iframe storage errors
  }
  return null;
}

function readJsonArray(storage: StorageLike | null, key: string): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeJsonArray(storage: StorageLike | null, key: string, values: string[]): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(values));
  } catch {
    // ignore quota errors
  }
}

export function getUiComplexityMode(storage: StorageLike | null = getDefaultStorage()): UiComplexityMode {
  if (!storage) return 'simple';
  try {
    return storage.getItem(KEYS.complexity) === 'advanced' ? 'advanced' : 'simple';
  } catch {
    return 'simple';
  }
}

export function setUiComplexityMode(
  mode: UiComplexityMode,
  storage: StorageLike | null = getDefaultStorage()
): UiComplexityMode {
  if (storage) {
    try {
      storage.setItem(KEYS.complexity, mode);
    } catch {
      // ignore
    }
  }
  return mode;
}

export function getHiddenModules(storage: StorageLike | null = getDefaultStorage()): string[] {
  const locked = new Set(MODULE_DEFINITIONS.filter((m) => m.locked).map((m) => m.id));
  return readJsonArray(storage, KEYS.hiddenModules).filter((id) => !locked.has(id));
}

export function setModuleHidden(
  moduleId: string,
  hidden: boolean,
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
  if (def?.locked) return getHiddenModules(storage);
  const current = new Set(getHiddenModules(storage));
  if (hidden) current.add(moduleId);
  else current.delete(moduleId);
  const next = Array.from(current);
  writeJsonArray(storage, KEYS.hiddenModules, next);
  return next;
}

export function resetHiddenModules(storage: StorageLike | null = getDefaultStorage()): string[] {
  writeJsonArray(storage, KEYS.hiddenModules, []);
  return [];
}

export function getFavoriteFeatureIds(storage: StorageLike | null = getDefaultStorage()): string[] {
  return readJsonArray(storage, KEYS.favorites);
}

export function toggleFavoriteFeatureId(
  featureId: string,
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  const current = getFavoriteFeatureIds(storage);
  const next = current.includes(featureId)
    ? current.filter((x) => x !== featureId)
    : [featureId, ...current].slice(0, 20);
  writeJsonArray(storage, KEYS.favorites, next);
  return next;
}

export function getRecentFeatureIds(storage: StorageLike | null = getDefaultStorage()): string[] {
  return readJsonArray(storage, KEYS.recents);
}

export function pushRecentFeatureId(
  featureId: string,
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  const current = getRecentFeatureIds(storage).filter((x) => x !== featureId);
  const next = [featureId, ...current].slice(0, 10);
  writeJsonArray(storage, KEYS.recents, next);
  return next;
}

export function getTodayQuickActionOrder(storage: StorageLike | null = getDefaultStorage()): string[] {
  const saved = readJsonArray(storage, KEYS.quickActionsOrder);
  if (saved.length === 0) return [...DEFAULT_TODAY_QUICK_ACTIONS];
  const validSet = new Set(DEFAULT_TODAY_QUICK_ACTIONS);
  const cleaned = saved.filter((id) => validSet.has(id));
  for (const d of DEFAULT_TODAY_QUICK_ACTIONS) {
    if (!cleaned.includes(d)) cleaned.push(d);
  }
  return cleaned;
}

export function saveTodayQuickActionOrder(
  order: string[],
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  writeJsonArray(storage, KEYS.quickActionsOrder, order);
  return order;
}

export function moveTodayQuickAction(
  order: string[],
  actionId: string,
  direction: 'up' | 'down',
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  const idx = order.indexOf(actionId);
  if (idx === -1) return order;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= order.length) return order;
  const copy = [...order];
  [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
  saveTodayQuickActionOrder(copy, storage);
  return copy;
}

export function migrateLegacyUiPreferences(storage: StorageLike | null = getDefaultStorage()): {
  migrated: boolean;
  initialRoute: ReturnType<typeof resolveLegacyRoute>;
} {
  if (!storage) return { migrated: false, initialRoute: null };
  let initialRoute: ReturnType<typeof resolveLegacyRoute> = null;
  try {
    const legacyTab = storage.getItem(KEYS.legacyActiveTab);
    if (legacyTab) {
      initialRoute = resolveLegacyRoute(legacyTab);
    }

    if (storage.getItem(KEYS.migratedV2) === '1') {
      return { migrated: false, initialRoute };
    }

    const legacyFavs = readJsonArray(storage, KEYS.legacyFavorites);
    if (legacyFavs.length > 0 && getFavoriteFeatureIds(storage).length === 0) {
      const mapped = legacyFavs
        .map((f) => resolveLegacyRoute(f))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .map((r) => (r.targetSubTab ? `${r.targetView}:${r.targetSubTab}` : r.targetView));
      if (mapped.length > 0) writeJsonArray(storage, KEYS.favorites, mapped);
    }

    const legacyRecs = readJsonArray(storage, KEYS.legacyRecents);
    if (legacyRecs.length > 0 && getRecentFeatureIds(storage).length === 0) {
      const mapped = legacyRecs
        .map((f) => resolveLegacyRoute(f))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .map((r) => (r.targetSubTab ? `${r.targetView}:${r.targetSubTab}` : r.targetView));
      if (mapped.length > 0) writeJsonArray(storage, KEYS.recents, mapped);
    }

    storage.setItem(KEYS.migratedV2, '1');
    return { migrated: true, initialRoute };
  } catch {
    return { migrated: false, initialRoute: null };
  }
}
