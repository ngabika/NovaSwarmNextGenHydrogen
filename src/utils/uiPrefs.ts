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

export function getUiComplexityMode(
  storage: StorageLike | null = getDefaultStorage()
): UiComplexityMode {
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

export function getTodayQuickActionOrder(
  storage: StorageLike | null = getDefaultStorage()
): string[] {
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

// ============================================================================
// Batch 01 UX Helpers: Dashboard Card Order, Accessibility, Overrides & Tour
// ============================================================================

export type UiFontScale = 'normal' | 'large' | 'xl';

export interface AccessibilityPrefs {
  fontScale: UiFontScale;
  highContrast: boolean;
}

export const DEFAULT_OVERVIEW_CARDS = [
  'budget',
  'nightshift',
  'xp_search',
  'hardware',
  'kanban',
  'uptime',
  'briefing',
  'habits',
  'weather',
  'dream',
  'timecapsule',
  'customWidgets',
] as const;

const BATCH01_KEYS = {
  dashboardCardOrder: 'novaswarm_overview_card_order_v1',
  accessibility: 'novaswarm_accessibility_v1',
  phraseOverrides: 'novaswarm_phrase_overrides_v1',
  guidedTourDismissed: 'novaswarm_guided_tour_dismissed_v1',
} as const;

export function getDashboardCardOrder(storage: StorageLike | null = getDefaultStorage()): string[] {
  const defaults = [...DEFAULT_OVERVIEW_CARDS];
  const saved = readJsonArray(storage, BATCH01_KEYS.dashboardCardOrder);
  if (saved.length === 0) return defaults;
  const valid = new Set<string>(defaults);
  const merged = saved.filter((id) => valid.has(id));
  for (const id of defaults) {
    if (!merged.includes(id)) merged.push(id);
  }
  return merged;
}

export function saveDashboardCardOrder(
  order: string[],
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  writeJsonArray(storage, BATCH01_KEYS.dashboardCardOrder, order);
  return order;
}

export function moveDashboardCard(
  order: string[],
  cardId: string,
  direction: 'up' | 'down',
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  const idx = order.indexOf(cardId);
  if (idx === -1) return order;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= order.length) return order;
  const copy = [...order];
  [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
  return saveDashboardCardOrder(copy, storage);
}

export function getAccessibilityPrefs(
  storage: StorageLike | null = getDefaultStorage()
): AccessibilityPrefs {
  if (!storage) return { fontScale: 'normal', highContrast: false };
  try {
    const raw = storage.getItem(BATCH01_KEYS.accessibility);
    if (!raw) return { fontScale: 'normal', highContrast: false };
    const parsed = JSON.parse(raw) as Partial<AccessibilityPrefs>;
    const fontScale: UiFontScale =
      parsed.fontScale === 'large' || parsed.fontScale === 'xl' ? parsed.fontScale : 'normal';
    return {
      fontScale,
      highContrast: parsed.highContrast === true,
    };
  } catch {
    return { fontScale: 'normal', highContrast: false };
  }
}

export function setAccessibilityPrefs(
  prefs: AccessibilityPrefs,
  storage: StorageLike | null = getDefaultStorage()
): AccessibilityPrefs {
  if (storage) {
    try {
      storage.setItem(BATCH01_KEYS.accessibility, JSON.stringify(prefs));
    } catch {
      // ignore quota errors
    }
  }
  return prefs;
}

export function applyAccessibilityToDocument(prefs: AccessibilityPrefs): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.classList.remove('font-scale-large', 'font-scale-xl', 'high-contrast');
  if (prefs.fontScale === 'large') el.classList.add('font-scale-large');
  if (prefs.fontScale === 'xl') el.classList.add('font-scale-xl');
  if (prefs.highContrast) el.classList.add('high-contrast');
}

export type PhraseOverridesMap = Record<string, Record<string, string>>;

export function getCustomPhraseOverrides(
  storage: StorageLike | null = getDefaultStorage()
): PhraseOverridesMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(BATCH01_KEYS.phraseOverrides);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as PhraseOverridesMap;
  } catch {
    return {};
  }
}

export function setCustomPhraseOverride(
  lang: string,
  phraseKey: string,
  translationValue: string,
  storage: StorageLike | null = getDefaultStorage()
): PhraseOverridesMap {
  const current = getCustomPhraseOverrides(storage);
  const next: PhraseOverridesMap = { ...current };
  const langMap = { ...(next[lang] || {}) };
  if (translationValue.trim()) {
    langMap[phraseKey] = translationValue.trim();
  } else {
    delete langMap[phraseKey];
  }
  next[lang] = langMap;
  if (storage) {
    try {
      storage.setItem(BATCH01_KEYS.phraseOverrides, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function resetCustomPhraseOverrides(
  storage: StorageLike | null = getDefaultStorage()
): PhraseOverridesMap {
  if (storage) {
    try {
      storage.setItem(BATCH01_KEYS.phraseOverrides, JSON.stringify({}));
    } catch {
      // ignore quota errors
    }
  }
  return {};
}

export function isGuidedTourDismissed(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(BATCH01_KEYS.guidedTourDismissed) === '1';
  } catch {
    return false;
  }
}

export function setGuidedTourDismissed(
  dismissed: boolean,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (storage) {
    try {
      storage.setItem(BATCH01_KEYS.guidedTourDismissed, dismissed ? '1' : '0');
    } catch {
      // ignore quota errors
    }
  }
  return dismissed;
}
