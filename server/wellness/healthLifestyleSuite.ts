import crypto from 'node:crypto';
import type {
  AirQualityPollenSnapshot,
  FridgeInventoryItem,
  HealthMedicationLogEntry,
  HealthRecipeItem,
  HealthSleepStepRecord,
  HydrationMealEntry,
  MedicationReminder,
  WellnessMoodEntry,
  WorkoutLogItem,
} from '../../shared/types';
import { addSharedListItem } from '../power/universalSuite';
import { validateSafeOutboundUrlAsync } from '../security/egressAndCrypto';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../state/store';

export const HEALTH_NON_MEDICAL_NOTICE_HU =
  'Személyes életmód és jóléti nyilvántartás — minden adat kizárólag helyben marad. Ez a modul NEM orvosi tanácsadás, NEM diagnózis és NEM helyettesíti szakorvos véleményét.';

export const HEALTH_VAULT_DIET_SECRET_KEY = 'health_diet_profile_enc';

export interface EncryptedDietProfile {
  dietType:
    'mindenevő' | 'vegetáriánus' | 'vegán' | 'gluténmentes' | 'laktózmentes' | 'low_carb' | 'egyéb';
  allergies: string[];
  dislikedIngredients: string[];
  dailyCalorieTarget: number;
  dailyWaterTargetMl: number;
  notes?: string;
  updatedAt: string;
}

export function isHealthCloudAiAllowed(): boolean {
  return Boolean(getState().settings.healthCloudAiAllowed);
}

// ============================================================================
// F121: Gyógyszer- és vitamin-emlékeztető (csak emlékeztető + bevételi napló)
// ============================================================================

export function addHealthMedicationReminder(input: {
  name: string;
  dosage?: string;
  timeOfDay?: string;
}): MedicationReminder {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('A készítmény / vitamin megnevezése kötelező.');
  const item: MedicationReminder = {
    id: `med-${crypto.randomUUID().slice(0, 8)}`,
    name,
    dosage: String(input.dosage || '1 db').trim(),
    timeOfDay: String(input.timeOfDay || '08:00').trim(),
    takenDates: [],
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.medicationReminders = [item, ...(s.medicationReminders || [])].slice(0, 100);
  });
  return item;
}

export function logMedicationIntake(input: {
  reminderId: string;
  status?: 'taken' | 'skipped';
  dateStr?: string;
}): { reminder: MedicationReminder; log: HealthMedicationLogEntry } {
  const dateStr = input.dateStr?.trim() || new Date().toISOString().slice(0, 10);
  const status: 'taken' | 'skipped' = input.status === 'skipped' ? 'skipped' : 'taken';
  let reminder!: MedicationReminder;
  let log!: HealthMedicationLogEntry;

  updateState((s) => {
    const found = (s.medicationReminders || []).find((m) => m.id === input.reminderId);
    if (!found) throw new Error('Gyógyszer/vitamin emlékeztető nem található.');
    if (status === 'taken') {
      if (!found.takenDates.includes(dateStr)) found.takenDates = [...found.takenDates, dateStr];
    } else {
      found.takenDates = found.takenDates.filter((d) => d !== dateStr);
    }
    reminder = { ...found };
    log = {
      id: `medlog-${crypto.randomUUID().slice(0, 8)}`,
      reminderId: found.id,
      name: found.name,
      dosage: found.dosage,
      status,
      loggedAt: new Date().toISOString(),
    };
    s.healthMedicationLogs = [log, ...(s.healthMedicationLogs || [])].slice(0, 300);
  });

  return { reminder, log };
}

// ============================================================================
// F122: Alvás és lépésszám adatimport (helyi Apple Health / Google Fit CSV/JSON)
// ============================================================================

export function importSleepAndStepsExport(input: {
  source?: HealthSleepStepRecord['source'];
  rawContent: string;
}): { importedCount: number; records: HealthSleepStepRecord[] } {
  const raw = String(input.rawContent || '').trim();
  if (!raw) throw new Error('Az importálandó CSV vagy JSON tartalom üres.');

  const records: HealthSleepStepRecord[] = [];
  const source: HealthSleepStepRecord['source'] = input.source || 'manual_import';

  if (raw.startsWith('[') || raw.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Érvénytelen JSON formátum az alvás/lépés importhoz.');
    }
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { records?: unknown[] }).records)
        ? (parsed as { records: unknown[] }).records
        : [parsed];

    for (const row of arr.slice(0, 365)) {
      const r = (row || {}) as Record<string, unknown>;
      const date = String(r.date || r.day || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const steps = Math.max(0, Math.round(Number(r.steps ?? r.stepCount ?? 0)));
      const sleepHours = Math.max(0, Math.min(24, Number(r.sleepHours ?? r.sleep ?? 0)));
      const sleepQualityPct = Math.max(
        0,
        Math.min(
          100,
          Math.round(Number(r.sleepQualityPct ?? r.quality ?? (sleepHours >= 7 ? 85 : 68)))
        )
      );
      const restingHrBpm =
        r.restingHrBpm !== undefined ? Math.round(Number(r.restingHrBpm)) : undefined;
      records.push({
        id: `slp-${crypto.randomUUID().slice(0, 8)}`,
        date,
        steps: Number.isFinite(steps) ? steps : 0,
        sleepHours: Number.isFinite(sleepHours) ? Number(sleepHours.toFixed(1)) : 0,
        sleepQualityPct,
        restingHrBpm: Number.isFinite(restingHrBpm) ? restingHrBpm : undefined,
        source,
        createdAt: new Date().toISOString(),
      });
    }
  } else {
    const lines = raw
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const delim = lines[0]?.includes(';') ? ';' : ',';
    const firstCols = lines[0]?.split(delim).map((c) => c.trim().toLowerCase()) || [];
    const hasHeader = firstCols.some((c) => /date|dátum|steps|lépés|sleep|alvás/.test(c));
    const idxDate = firstCols.findIndex((c) => /date|dátum/.test(c));
    const idxSteps = firstCols.findIndex((c) => /steps|lépés/.test(c));
    const idxSleep = firstCols.findIndex((c) => /sleep|alvás/.test(c));
    const idxQuality = firstCols.findIndex((c) => /quality|minőség/.test(c));
    const idxHr = firstCols.findIndex((c) => /hr|pulzus|bpm/.test(c));

    for (const line of (hasHeader ? lines.slice(1) : lines).slice(0, 365)) {
      const cols = line.split(delim).map((c) => c.trim());
      if (cols.length < 2) continue;
      const date = (cols[idxDate >= 0 ? idxDate : 0] || new Date().toISOString().slice(0, 10))
        .replace(/\./g, '-')
        .slice(0, 10);
      const steps = Math.max(0, Math.round(Number(cols[idxSteps >= 0 ? idxSteps : 1] || 0)));
      const sleepHours = Math.max(
        0,
        Math.min(24, Number((cols[idxSleep >= 0 ? idxSleep : 2] || '0').replace(',', '.')))
      );
      const sleepQualityPct = Math.max(
        0,
        Math.min(
          100,
          Math.round(Number(cols[idxQuality >= 0 ? idxQuality : 3] || (sleepHours >= 7 ? 84 : 66)))
        )
      );
      const hrVal = idxHr >= 0 && cols[idxHr] ? Math.round(Number(cols[idxHr])) : undefined;
      records.push({
        id: `slp-${crypto.randomUUID().slice(0, 8)}`,
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10),
        steps: Number.isFinite(steps) ? steps : 0,
        sleepHours: Number.isFinite(sleepHours) ? Number(sleepHours.toFixed(1)) : 0,
        sleepQualityPct,
        restingHrBpm: hrVal && Number.isFinite(hrVal) ? hrVal : undefined,
        source,
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (records.length === 0) throw new Error('Nem sikerült érvényes alvás/lépés sort kiolvasni.');

  updateState((s) => {
    const existingDates = new Set(records.map((r) => r.date));
    const kept = (s.healthSleepSteps || []).filter((r) => !existingDates.has(r.date));
    s.healthSleepSteps = [...records, ...kept].slice(0, 400);
  });

  return { importedCount: records.length, records };
}

// ============================================================================
// F123: Vízfogyasztás és étkezési napló
// ============================================================================

export function logHydrationOrMeal(input: {
  date?: string;
  kind: 'water' | 'meal';
  label?: string;
  waterMl?: number;
  caloriesKcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  notes?: string;
}): HydrationMealEntry {
  const kind: 'water' | 'meal' = input.kind === 'meal' ? 'meal' : 'water';
  const waterMl = Math.max(0, Math.round(Number(input.waterMl || (kind === 'water' ? 250 : 0))));
  const caloriesKcal =
    input.caloriesKcal !== undefined
      ? Math.max(0, Math.round(Number(input.caloriesKcal)))
      : undefined;
  if (kind === 'water' && waterMl <= 0) {
    throw new Error('Pozitív vízmennyiség (ml) megadása kötelező.');
  }
  const label = String(
    input.label || (kind === 'water' ? `Víz (${waterMl} ml)` : 'Étkezés')
  ).trim();
  const entry: HydrationMealEntry = {
    id: `hyd-${crypto.randomUUID().slice(0, 8)}`,
    date: input.date?.trim() || new Date().toISOString().slice(0, 10),
    kind,
    label,
    waterMl,
    caloriesKcal,
    proteinG:
      input.proteinG !== undefined ? Math.max(0, Math.round(Number(input.proteinG))) : undefined,
    carbsG: input.carbsG !== undefined ? Math.max(0, Math.round(Number(input.carbsG))) : undefined,
    fatG: input.fatG !== undefined ? Math.max(0, Math.round(Number(input.fatG))) : undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.hydrationMealLogs = [entry, ...(s.hydrationMealLogs || [])].slice(0, 600);
  });
  return entry;
}

export function getTodayHydrationSummary(dateStr = new Date().toISOString().slice(0, 10)): {
  date: string;
  totalWaterMl: number;
  waterTargetMl: number;
  waterProgressPct: number;
  totalCaloriesKcal: number;
  calorieTargetKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
} {
  const s = getState();
  const profile = getEncryptedDietProfile();
  const waterTargetMl = profile?.dailyWaterTargetMl || 2500;
  const calorieTargetKcal = profile?.dailyCalorieTarget || 2100;
  const dayItems = (s.hydrationMealLogs || []).filter((x) => x.date === dateStr);
  const totalWaterMl = dayItems.reduce((acc, x) => acc + (x.waterMl || 0), 0);
  const totalCaloriesKcal = dayItems.reduce((acc, x) => acc + (x.caloriesKcal || 0), 0);
  const proteinG = dayItems.reduce((acc, x) => acc + (x.proteinG || 0), 0);
  const carbsG = dayItems.reduce((acc, x) => acc + (x.carbsG || 0), 0);
  const fatG = dayItems.reduce((acc, x) => acc + (x.fatG || 0), 0);

  return {
    date: dateStr,
    totalWaterMl,
    waterTargetMl,
    waterProgressPct: Math.min(100, Math.round((totalWaterMl / Math.max(1, waterTargetMl)) * 100)),
    totalCaloriesKcal,
    calorieTargetKcal,
    proteinG,
    carbsG,
    fatG,
  };
}

// ============================================================================
// F124: Edzésnapló és fejlődéskövetés
// ============================================================================

export function logWorkoutSession(input: {
  date?: string;
  activityType: WorkoutLogItem['activityType'];
  durationMin: number;
  distanceKm?: number;
  caloriesBurned?: number;
  intensity?: WorkoutLogItem['intensity'];
  notes?: string;
}): WorkoutLogItem {
  const durationMin = Math.max(1, Math.round(Number(input.durationMin || 0)));
  const item: WorkoutLogItem = {
    id: `wrk-${crypto.randomUUID().slice(0, 8)}`,
    date: input.date?.trim() || new Date().toISOString().slice(0, 10),
    activityType: input.activityType || 'egyéb',
    durationMin,
    distanceKm:
      input.distanceKm !== undefined ? Number(Number(input.distanceKm).toFixed(2)) : undefined,
    caloriesBurned:
      input.caloriesBurned !== undefined
        ? Math.max(0, Math.round(Number(input.caloriesBurned)))
        : undefined,
    intensity: input.intensity || 'moderate',
    notes: input.notes?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.workoutLogs = [item, ...(s.workoutLogs || [])].slice(0, 400);
  });
  return item;
}

// ============================================================================
// F125: Heti jóléti összefoglaló (szigorúan leíró statisztika, NEM diagnózis)
// ============================================================================

export function generateWeeklyWellnessSummary(): {
  periodStart: string;
  periodEnd: string;
  avgSleepHours: number;
  avgSteps: number;
  avgDailyWaterMl: number;
  workoutSessionsCount: number;
  totalWorkoutMinutes: number;
  medicationTakenLogsCount: number;
  avgMoodScore: number | null;
  avgEnergyScore: number | null;
  summaryMarkdown: string;
  nonDiagnostic: true;
  nonMedicalNotice: string;
} {
  const s = getState();
  const now = new Date();
  const cutoffMs = now.getTime() - 7 * 86_400_000;
  const periodStart = new Date(cutoffMs).toISOString().slice(0, 10);
  const periodEnd = now.toISOString().slice(0, 10);

  const inWeek = (d: string) => d >= periodStart && d <= periodEnd;
  const sleepRows = (s.healthSleepSteps || []).filter((x) => inWeek(x.date));
  const avgSleepHours = sleepRows.length
    ? Number((sleepRows.reduce((a, b) => a + b.sleepHours, 0) / sleepRows.length).toFixed(1))
    : 0;
  const avgSteps = sleepRows.length
    ? Math.round(sleepRows.reduce((a, b) => a + b.steps, 0) / sleepRows.length)
    : 0;

  const waterByDay = new Map<string, number>();
  for (const h of (s.hydrationMealLogs || []).filter((x) => inWeek(x.date))) {
    waterByDay.set(h.date, (waterByDay.get(h.date) || 0) + (h.waterMl || 0));
  }
  const avgDailyWaterMl = waterByDay.size
    ? Math.round(Array.from(waterByDay.values()).reduce((a, b) => a + b, 0) / waterByDay.size)
    : 0;

  const workouts = (s.workoutLogs || []).filter((w) => inWeek(w.date));
  const workoutSessionsCount = workouts.length;
  const totalWorkoutMinutes = workouts.reduce((a, b) => a + b.durationMin, 0);

  const medicationTakenLogsCount = (s.healthMedicationLogs || []).filter(
    (l) => l.status === 'taken' && l.loggedAt.slice(0, 10) >= periodStart
  ).length;

  const moods = (s.wellnessMoodEntries || []).filter((m) => inWeek(m.date));
  const avgMoodScore = moods.length
    ? Number((moods.reduce((a, b) => a + b.moodScore, 0) / moods.length).toFixed(1))
    : null;
  const avgEnergyScore = moods.length
    ? Number((moods.reduce((a, b) => a + b.energyScore, 0) / moods.length).toFixed(1))
    : null;

  const summaryMarkdown = [
    `# Heti Jóléti Összefoglaló (${periodStart} – ${periodEnd})`,
    '',
    `> **Fontos:** ${HEALTH_NON_MEDICAL_NOTICE_HU}`,
    '',
    `- Átlagos alvás: **${avgSleepHours} óra/éj** (${sleepRows.length} nap adata alapján)`,
    `- Napi átlag lépésszám: **${avgSteps} lépés**`,
    `- Napi átlagos vízfogyasztás: **${avgDailyWaterMl} ml**`,
    `- Edzések száma: **${workoutSessionsCount} alkalom** (**${totalWorkoutMinutes} perc** összesen)`,
    `- Naplózott vitamin/emlékeztető bevételek: **${medicationTakenLogsCount} alkalom**`,
    avgMoodScore !== null
      ? `- Hangulat / Energia átlag: **${avgMoodScore}/5** · **${avgEnergyScore}/5**`
      : '- Hangulatnapló: nincs heti bejegyzés',
  ].join('\n');

  return {
    periodStart,
    periodEnd,
    avgSleepHours,
    avgSteps,
    avgDailyWaterMl,
    workoutSessionsCount,
    totalWorkoutMinutes,
    medicationTakenLogsCount,
    avgMoodScore,
    avgEnergyScore,
    summaryMarkdown,
    nonDiagnostic: true,
    nonMedicalNotice: HEALTH_NON_MEDICAL_NOTICE_HU,
  };
}

// ============================================================================
// F126: Receptgyűjtő és bevásárlólista-összekötő
// ============================================================================

export function addHealthRecipe(input: {
  title: string;
  prepTimeMin?: number;
  servings?: number;
  tags?: string[];
  ingredients: Array<{ name: string; qty?: string; unit?: string }>;
  steps?: string[];
}): HealthRecipeItem {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('A recept címe kötelező.');
  const ingredients = (input.ingredients || [])
    .map((ing) => ({
      name: String(ing.name || '').trim(),
      qty: String(ing.qty || '1').trim(),
      unit: String(ing.unit || 'db').trim(),
    }))
    .filter((ing) => ing.name.length > 0);
  if (ingredients.length === 0) throw new Error('Legalább egy összetevő megadása kötelező.');

  const recipe: HealthRecipeItem = {
    id: `rec-${crypto.randomUUID().slice(0, 8)}`,
    title,
    prepTimeMin: Math.max(1, Math.round(Number(input.prepTimeMin || 25))),
    servings: Math.max(1, Math.round(Number(input.servings || 2))),
    tags: (input.tags || []).map((t) => t.trim()).filter(Boolean),
    ingredients,
    steps: (input.steps || []).map((st) => st.trim()).filter(Boolean),
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.healthRecipes = [recipe, ...(s.healthRecipes || [])].slice(0, 200);
  });
  return recipe;
}

export function pushMissingIngredientsToShoppingList(
  recipeId: string,
  listName = 'Bevásárlólista'
): {
  recipeTitle: string;
  addedItems: string[];
  alreadyInFridge: string[];
} {
  const s = getState();
  const recipe = (s.healthRecipes || []).find((r) => r.id === recipeId);
  if (!recipe) throw new Error('Recept nem található.');

  const fridgeNames = (s.fridgeInventory || []).map((f) => f.name.toLowerCase().trim());
  const addedItems: string[] = [];
  const alreadyInFridge: string[] = [];

  for (const ing of recipe.ingredients) {
    const lower = ing.name.toLowerCase().trim();
    const inFridge = fridgeNames.some((fn) => fn.includes(lower) || lower.includes(fn));
    if (inFridge) {
      alreadyInFridge.push(ing.name);
    } else {
      const label = `${ing.name} (${ing.qty} ${ing.unit}) — ${recipe.title}`;
      addSharedListItem(listName, label, 'Receptgyűjtő');
      addedItems.push(label);
    }
  }

  return { recipeTitle: recipe.title, addedItems, alreadyInFridge };
}

// ============================================================================
// F127: Hűtő / kamra lejáratfigyelő
// ============================================================================

export function upsertFridgeItem(input: {
  id?: string;
  name: string;
  qty?: string;
  unit?: string;
  category?: FridgeInventoryItem['category'];
  expiresAt: string;
  opened?: boolean;
}): FridgeInventoryItem {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Alapanyag neve kötelező.');
  const expiresAt = String(input.expiresAt || '')
    .trim()
    .slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
    throw new Error('Érvényes lejárati dátum (ÉÉÉÉ-HH-NN) kötelező.');
  }

  let saved!: FridgeInventoryItem;
  updateState((s) => {
    s.fridgeInventory = s.fridgeInventory || [];
    const idx = input.id ? s.fridgeInventory.findIndex((i) => i.id === input.id) : -1;
    const prev = idx >= 0 ? s.fridgeInventory[idx] : undefined;
    saved = {
      id: prev?.id || input.id || `frg-${crypto.randomUUID().slice(0, 8)}`,
      name,
      qty: String(input.qty || prev?.qty || '1').trim(),
      unit: String(input.unit || prev?.unit || 'db').trim(),
      category: input.category || prev?.category || 'egyéb',
      expiresAt,
      opened: input.opened ?? prev?.opened ?? false,
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) s.fridgeInventory[idx] = saved;
    else s.fridgeInventory.unshift(saved);
  });
  return saved;
}

export function removeFridgeItem(id: string): boolean {
  let removed = false;
  updateState((s) => {
    const before = (s.fridgeInventory || []).length;
    s.fridgeInventory = (s.fridgeInventory || []).filter((x) => x.id !== id);
    removed = s.fridgeInventory.length !== before;
  });
  return removed;
}

export function listFridgeAlerts(
  referenceDate = new Date().toISOString().slice(0, 10)
): Array<
  FridgeInventoryItem & { alertLevel: 'expired' | 'soon_3d' | 'fresh'; daysRemaining: number }
> {
  const refMs = Date.parse(`${referenceDate}T00:00:00Z`);
  return (getState().fridgeInventory || [])
    .map((item) => {
      const expMs = Date.parse(`${item.expiresAt}T00:00:00Z`);
      const daysRemaining =
        Number.isFinite(expMs) && Number.isFinite(refMs)
          ? Math.round((expMs - refMs) / 86_400_000)
          : 999;
      const alertLevel: 'expired' | 'soon_3d' | 'fresh' =
        daysRemaining < 0 ? 'expired' : daysRemaining <= 3 ? 'soon_3d' : 'fresh';
      return { ...item, alertLevel, daysRemaining };
    })
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

// ============================================================================
// F128: Titkosított étrend- és allergia-profil + heti menütervező (.secrets.vault.json)
// ============================================================================

export function saveEncryptedDietProfile(input: {
  dietType?: EncryptedDietProfile['dietType'];
  allergies?: string[];
  dislikedIngredients?: string[];
  dailyCalorieTarget?: number;
  dailyWaterTargetMl?: number;
  notes?: string;
}): EncryptedDietProfile {
  const profile: EncryptedDietProfile = {
    dietType: input.dietType || 'mindenevő',
    allergies: (input.allergies || []).map((a) => a.trim()).filter(Boolean),
    dislikedIngredients: (input.dislikedIngredients || []).map((a) => a.trim()).filter(Boolean),
    dailyCalorieTarget: Math.max(
      900,
      Math.min(6000, Math.round(Number(input.dailyCalorieTarget || 2100)))
    ),
    dailyWaterTargetMl: Math.max(
      800,
      Math.min(6000, Math.round(Number(input.dailyWaterTargetMl || 2500)))
    ),
    notes: input.notes?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };

  setNamedSecret(HEALTH_VAULT_DIET_SECRET_KEY, JSON.stringify(profile));
  updateState((s) => {
    s.settings.healthDietProfileConfigured = true;
  });

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'health-vault',
    sourceAgentName: 'Titkosított Étrend-tár',
    message: `Étrend- és allergia-profil titkosítva mentve a vaultba (${profile.dietType}, ${profile.allergies.length} kizárt allergén).`,
    verifiedExecution: true,
  });
  return profile;
}

export function getEncryptedDietProfile(): EncryptedDietProfile | null {
  const raw = getNamedSecret(HEALTH_VAULT_DIET_SECRET_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as EncryptedDietProfile;
  } catch {
    return null;
  }
}

export function generateDietMealPlan(days = 3): {
  days: number;
  excludedAllergensCount: number;
  usedCloudAi: false;
  expiringPriorityItems: string[];
  plan: Array<{
    day: number;
    suggestion: string;
    matchedIngredients: string[];
    source: 'recipe_match' | 'fridge_priority' | 'fallback';
  }>;
  nonMedicalNotice: string;
} {
  const s = getState();
  const profile = getEncryptedDietProfile();
  const excludedTerms = [
    ...(profile?.allergies || []),
    ...(profile?.dislikedIngredients || []),
  ].map((t) => t.toLowerCase());

  const alerts = listFridgeAlerts().filter((a) => a.alertLevel !== 'expired');
  const expiringPriorityItems = alerts
    .filter((a) => a.alertLevel === 'soon_3d')
    .filter((a) => !excludedTerms.some((ex) => a.name.toLowerCase().includes(ex)))
    .map((a) => a.name);

  const safeRecipes = (s.healthRecipes || []).filter((rec) => {
    const ingBlob = `${rec.title} ${rec.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
    return !excludedTerms.some((ex) => ingBlob.includes(ex));
  });

  const targetDays = Math.max(1, Math.min(7, Math.round(days)));
  const plan: Array<{
    day: number;
    suggestion: string;
    matchedIngredients: string[];
    source: 'recipe_match' | 'fridge_priority' | 'fallback';
  }> = [];

  for (let d = 1; d <= targetDays; d += 1) {
    const pickedRecipe = safeRecipes[(d - 1) % Math.max(1, safeRecipes.length)];
    if (pickedRecipe) {
      const matched = pickedRecipe.ingredients
        .map((i) => i.name)
        .filter((n) => alerts.some((a) => a.name.toLowerCase().includes(n.toLowerCase())));
      plan.push({
        day: d,
        suggestion: `${pickedRecipe.title} (${pickedRecipe.prepTimeMin} perc)`,
        matchedIngredients: matched,
        source: matched.length > 0 ? 'fridge_priority' : 'recipe_match',
      });
    } else if (alerts.length > 0) {
      const safeFridge = alerts
        .filter((a) => !excludedTerms.some((ex) => a.name.toLowerCase().includes(ex)))
        .slice(0, 3)
        .map((a) => a.name);
      plan.push({
        day: d,
        suggestion:
          safeFridge.length > 0
            ? `Hűtő-fókuszú tál: ${safeFridge.join(' + ')}`
            : `Kiegyensúlyozott ${profile?.dietType || 'helyi'} menü (~${profile?.dailyCalorieTarget || 2100} kcal)`,
        matchedIngredients: safeFridge,
        source: safeFridge.length > 0 ? 'fridge_priority' : 'fallback',
      });
    } else {
      plan.push({
        day: d,
        suggestion: `Kiegyensúlyozott ${profile?.dietType || 'helyi'} napi menü (~${profile?.dailyCalorieTarget || 2100} kcal)`,
        matchedIngredients: [],
        source: 'fallback',
      });
    }
  }

  return {
    days: targetDays,
    excludedAllergensCount: excludedTerms.length,
    usedCloudAi: false,
    expiringPriorityItems,
    plan,
    nonMedicalNotice: HEALTH_NON_MEDICAL_NOTICE_HU,
  };
}

// ============================================================================
// F129: Levegőminőség és pollen figyelő (Open-Meteo Air Quality HU + offline tartalék)
// ============================================================================

export async function fetchHungarianAirQualityAndPollen(opts?: {
  location?: string;
  lat?: number;
  lon?: number;
  customApiUrl?: string;
  fetchFn?: typeof fetch;
  forceOfflineFallback?: boolean;
}): Promise<{
  snapshot: AirQualityPollenSnapshot;
  networkSource: 'live_open_meteo' | 'offline_cache';
}> {
  const location = opts?.location?.trim() || 'Budapest';
  const lat = typeof opts?.lat === 'number' && Number.isFinite(opts.lat) ? opts.lat : 47.4979;
  const lon = typeof opts?.lon === 'number' && Number.isFinite(opts.lon) ? opts.lon : 19.0402;
  const cached = (getState().airQualitySnapshots || [])[0];

  const targetUrl =
    opts?.customApiUrl?.trim() ||
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=pm10,pm2_5,european_aqi,birch_pollen,grass_pollen,ragweed_pollen,mugwort_pollen&timezone=Europe%2FBudapest`;

  const ssrf = await validateSafeOutboundUrlAsync(targetUrl);
  if (!ssrf.ok) {
    throw new Error(ssrf.reason || 'Tiltott levegőminőség API célcím (SSRF védelem).');
  }

  let snapshot: AirQualityPollenSnapshot | null = null;
  let networkSource: 'live_open_meteo' | 'offline_cache' = 'offline_cache';

  if (!opts?.forceOfflineFallback) {
    try {
      const res = await (opts?.fetchFn || fetch)(targetUrl, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = (await res.json()) as {
          hourly?: {
            pm10?: Array<number | null>;
            pm2_5?: Array<number | null>;
            european_aqi?: Array<number | null>;
            birch_pollen?: Array<number | null>;
            grass_pollen?: Array<number | null>;
            ragweed_pollen?: Array<number | null>;
            mugwort_pollen?: Array<number | null>;
          };
        };
        const firstNum = (arr?: Array<number | null>) => {
          const v = (arr || []).find((x) => typeof x === 'number' && Number.isFinite(x));
          return typeof v === 'number' ? Number(v.toFixed(1)) : 0;
        };
        const aqiEu = Math.round(firstNum(data.hourly?.european_aqi));
        const pm25 = firstNum(data.hourly?.pm2_5);
        const pm10 = firstNum(data.hourly?.pm10);
        const birchPollen = firstNum(data.hourly?.birch_pollen);
        const grassPollen = firstNum(data.hourly?.grass_pollen);
        const ragweedPollen = firstNum(data.hourly?.ragweed_pollen);
        const mugwortPollen = firstNum(data.hourly?.mugwort_pollen);
        const maxPollen = Math.max(birchPollen, grassPollen, ragweedPollen, mugwortPollen);
        const level: AirQualityPollenSnapshot['level'] =
          aqiEu >= 60 || maxPollen >= 50
            ? 'poor'
            : aqiEu >= 30 || maxPollen >= 15
              ? 'moderate'
              : 'good';
        const warningHu =
          level === 'poor'
            ? 'Magasabb pollen- vagy szállópor-terhelés — szellőztetés hajnalban/eső után javasolt.'
            : level === 'moderate'
              ? 'Mérsékelt levegő- és pollenterhelés.'
              : 'Jó levegőminőség és alacsony pollenértékek.';
        snapshot = {
          id: `air-${crypto.randomUUID().slice(0, 8)}`,
          location,
          aqiEu,
          pm25,
          pm10,
          birchPollen,
          grassPollen,
          ragweedPollen,
          mugwortPollen,
          level,
          warningHu,
          source: 'open-meteo.com',
          fetchedAt: new Date().toISOString(),
        };
        networkSource = 'live_open_meteo';
      }
    } catch {
      networkSource = 'offline_cache';
    }
  }

  if (!snapshot) {
    snapshot = cached
      ? {
          ...cached,
          id: `air-${crypto.randomUUID().slice(0, 8)}`,
          fetchedAt: new Date().toISOString(),
          source: 'offline_cache',
        }
      : {
          id: `air-${crypto.randomUUID().slice(0, 8)}`,
          location,
          aqiEu: 22,
          pm25: 8.4,
          pm10: 14.2,
          birchPollen: 4,
          grassPollen: 6,
          ragweedPollen: 2,
          mugwortPollen: 1,
          level: 'good',
          warningHu: 'Offline alapértelmezett becslés (nincs friss élő adat).',
          source: 'offline_cache',
          fetchedAt: new Date().toISOString(),
        };
  }

  updateState((s) => {
    s.airQualitySnapshots = [snapshot!, ...(s.airQualitySnapshots || [])].slice(0, 30);
  });

  return { snapshot, networkSource };
}

// ============================================================================
// F130: Opcionális szigorúan lokális hangulat- és energianapló
// ============================================================================

export function logWellnessMoodEntry(input: {
  date?: string;
  moodScore: number;
  energyScore: number;
  tags?: string[];
  note?: string;
}): WellnessMoodEntry {
  const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n))) as 1 | 2 | 3 | 4 | 5;
  const entry: WellnessMoodEntry = {
    id: `mood-${crypto.randomUUID().slice(0, 8)}`,
    date: input.date?.trim() || new Date().toISOString().slice(0, 10),
    moodScore: clamp(Number(input.moodScore || 3)),
    energyScore: clamp(Number(input.energyScore || 3)),
    tags: (input.tags || [])
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8),
    note: input.note?.trim() || undefined,
    nonDiagnostic: true,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.wellnessMoodEntries = [entry, ...(s.wellnessMoodEntries || [])].slice(0, 365);
  });
  return entry;
}
