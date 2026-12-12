import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Droplets,
  HeartPulse,
  Lock,
  Pill,
  Plus,
  RefreshCw,
  Refrigerator,
  ShoppingCart,
  Smile,
  Utensils,
  Wind,
} from 'lucide-react';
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
import { useLocale } from '../locales/translations';

interface HealthOverviewData {
  notice: string;
  cloudAiAllowed: boolean;
  medications: MedicationReminder[];
  medicationLogs: HealthMedicationLogEntry[];
  sleepSteps: HealthSleepStepRecord[];
  hydrationMeals: HydrationMealEntry[];
  todayHydration: {
    date: string;
    totalWaterMl: number;
    waterTargetMl: number;
    waterProgressPct: number;
    totalCaloriesKcal: number;
    calorieTargetKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  workouts: WorkoutLogItem[];
  weeklySummary: {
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
  };
  recipes: HealthRecipeItem[];
  fridgeAlerts: Array<
    FridgeInventoryItem & { alertLevel: 'expired' | 'soon_3d' | 'fresh'; daysRemaining: number }
  >;
  dietProfileConfigured: boolean;
  dietProfileSummary: {
    dietType: string;
    allergiesCount: number;
    dailyCalorieTarget: number;
    dailyWaterTargetMl: number;
    updatedAt: string;
  } | null;
  airQuality: AirQualityPollenSnapshot | null;
  moodEntries: WellnessMoodEntry[];
}

type HealthTab = 'routines_hydration' | 'sleep_workouts' | 'kitchen_diet' | 'air_mood';

export const HealthLifestylePanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<HealthTab>('routines_hydration');
  const [data, setData] = useState<HealthOverviewData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F121
  const [medName, setMedName] = useState('D3-vitamin 2000 NE');
  const [medDosage, setMedDosage] = useState('1 kapszula');
  const [medTime, setMedTime] = useState('08:00');

  // F122
  const [importSource, setImportSource] = useState<'apple_csv' | 'google_fit' | 'manual_import'>(
    'apple_csv'
  );
  const [importCsv, setImportCsv] = useState(
    'date,steps,sleepHours,quality\n2026-12-08,8450,7.4,86\n2026-12-09,9120,7.8,89'
  );

  // F123 & F124
  const [mealLabel, setMealLabel] = useState('Zabkása bogyós gyümölccsel');
  const [mealKcal, setMealKcal] = useState('420');
  const [workoutType, setWorkoutType] = useState<WorkoutLogItem['activityType']>('séta');
  const [workoutDuration, setWorkoutDuration] = useState('35');
  const [workoutDistance, setWorkoutDistance] = useState('3.2');

  // F126 & F127 & F128
  const [recipeTitle, setRecipeTitle] = useState('Cukkinis csirkemell saláta');
  const [recipeIngredients, setRecipeIngredients] = useState(
    'Csirkemell:300:g\nCukkini:1:db\nOlívaolaj:2:ek'
  );
  const [fridgeName, setFridgeName] = useState('Natúr joghurt');
  const [fridgeQty, setFridgeQty] = useState('2');
  const [fridgeUnit, setFridgeUnit] = useState('db');
  const [fridgeExpires, setFridgeExpires] = useState(() =>
    new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
  );
  const [dietType, setDietType] = useState('mindenevő');
  const [dietAllergies, setDietAllergies] = useState('');
  const [dietKcalTarget, setDietKcalTarget] = useState('2100');
  const [mealPlanOut, setMealPlanOut] = useState<
    Array<{ day: number; suggestion: string; matchedIngredients: string[] }>
  >([]);

  // F129 & F130
  const [airCity, setAirCity] = useState('Budapest');
  const [moodScore, setMoodScore] = useState(4);
  const [energyScore, setEnergyScore] = useState(4);
  const [moodTags, setMoodTags] = useState('fókusz, séta');
  const [moodNote, setMoodNote] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch06/health/overview');
      if (r.ok) setData((await r.json()) as HealthOverviewData);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const callPost = async (url: string, body: unknown, okText: string) => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = (await r.json()) as { error?: string };
    if (!r.ok) {
      setStatusMsg(d.error || tx('Művelet sikertelen'));
      return null;
    }
    setStatusMsg(okText);
    await loadOverview();
    await onRefreshState();
    return d;
  };

  const todayH = data?.todayHydration;
  const weekly = data?.weeklySummary;

  return (
    <div className="space-y-5" data-testid="health-lifestyle-panel">
      {/* Mandatory Non-Medical & Local-First Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              {tx('Helyi-első Életmód és Jóléti Stúdió (NEM orvosi tanácsadás)')}
            </div>
            <div className="text-amber-800 mt-0.5">
              {tx(
                'Minden jóléti adat helyben marad; az allergia- és étrend-profil AES-256-GCM titkosított vaultba kerül. Ez a felület NEM ad orvosi diagnózist.'
              )}
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 shrink-0">
          <Lock className="h-3.5 w-3.5" />
          {data?.cloudAiAllowed
            ? tx('Felhős AI engedélyezve')
            : tx('Csak helyi adatok (Felhő tiltva)')}
        </span>
      </div>

      {/* KPI Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Mai vízfogyasztás')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {todayH?.totalWaterMl ?? 0} / {todayH?.waterTargetMl ?? 2500} ml
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {todayH?.waterProgressPct ?? 0}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Heti alvásátlag')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {weekly?.avgSleepHours ?? 0} {tx('óra')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {weekly?.avgSteps ?? 0} {tx('lépés/nap')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Heti edzések')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {weekly?.workoutSessionsCount ?? 0} {tx('alkalom')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {weekly?.totalWorkoutMinutes ?? 0} {tx('perc')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Kamra / Lejárat figyelő')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {(data?.fridgeAlerts || []).filter((f) => f.alertLevel !== 'fresh').length}{' '}
            {tx('figyelmeztetés')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {(data?.fridgeAlerts || []).length} {tx('összes tétel')}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
        {(
          [
            {
              id: 'routines_hydration',
              label: tx('Vitaminok & Hidratáció'),
              icon: <Droplets className="h-3.5 w-3.5" />,
            },
            {
              id: 'sleep_workouts',
              label: tx('Alvás, Edzés & Heti Riport'),
              icon: <Activity className="h-3.5 w-3.5" />,
            },
            {
              id: 'kitchen_diet',
              label: tx('Receptek, Hűtő & Étrend'),
              icon: <Refrigerator className="h-3.5 w-3.5" />,
            },
            {
              id: 'air_mood',
              label: tx('Levegő, Pollen & Hangulat'),
              icon: <Wind className="h-3.5 w-3.5" />,
            },
          ] as Array<{ id: HealthTab; label: string; icon: React.ReactNode }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              section === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {section === 'routines_hydration' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F121 Medications */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Pill className="h-4 w-4 text-slate-700" />
              {tx('Vitamin- és gyógyszer-emlékeztető')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder={tx('Készítmény neve')}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={medDosage}
                onChange={(e) => setMedDosage(e.target.value)}
                placeholder={tx('Adag')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={medTime}
                onChange={(e) => setMedTime(e.target.value)}
                placeholder="08:00"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/health/medications',
                  { name: medName, dosage: medDosage, timeOfDay: medTime },
                  tx('Emlékeztető rögzítve.')
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              {tx('Emlékeztető hozzáadása')}
            </button>
            <div className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
              {(data?.medications || []).map((m) => (
                <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">
                      {m.name} · {m.dosage}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {m.timeOfDay} · {tx('Bevéve')}: {m.takenDates.length}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(
                          '/api/batch06/health/medications/log',
                          { reminderId: m.id, status: 'taken' },
                          tx('Bevétel naplózva.')
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium border border-emerald-300 text-emerald-800 rounded-lg hover:bg-emerald-50"
                    >
                      {tx('Bevettem')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(
                          '/api/batch06/health/medications/log',
                          { reminderId: m.id, status: 'skipped' },
                          tx('Kihagyás naplózva.')
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
                    >
                      {tx('Kihagyva')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* F123 Hydration & Meals */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Droplets className="h-4 w-4 text-sky-600" />
              {tx('Vízfogyasztás és étkezési napló')}
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/health/hydration-meal',
                    { kind: 'water', waterMl: 250 },
                    tx('+250 ml víz rögzítve.')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800"
              >
                +250 ml {tx('Víz')}
              </button>
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/health/hydration-meal',
                    { kind: 'water', waterMl: 500 },
                    tx('+500 ml víz rögzítve.')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium border border-sky-300 text-sky-800 rounded-lg hover:bg-sky-50"
              >
                +500 ml {tx('Víz')}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
              <input
                type="text"
                value={mealLabel}
                onChange={(e) => setMealLabel(e.target.value)}
                placeholder={tx('Étkezés megnevezése')}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                value={mealKcal}
                onChange={(e) => setMealKcal(e.target.value)}
                placeholder="kcal"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/health/hydration-meal',
                  { kind: 'meal', label: mealLabel, caloriesKcal: Number(mealKcal) },
                  tx('Étkezés naplózva.')
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              <Utensils className="h-3.5 w-3.5" />
              {tx('Étkezés mentése')}
            </button>
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 text-xs">
              {(data?.hydrationMeals || []).slice(0, 8).map((h) => (
                <div key={h.id} className="py-1.5 flex items-center justify-between">
                  <span className="text-slate-800">{h.label}</span>
                  <span className="text-slate-500 tabular-nums">
                    {h.date} · {h.waterMl > 0 ? `${h.waterMl} ml` : `${h.caloriesKcal ?? 0} kcal`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'sleep_workouts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F122 Sleep & Steps CSV/JSON import */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <HeartPulse className="h-4 w-4 text-slate-700" />
              {tx('Alvás és lépésszám helyi CSV/JSON import')}
            </h3>
            <select
              value={importSource}
              onChange={(e) =>
                setImportSource(e.target.value as 'apple_csv' | 'google_fit' | 'manual_import')
              }
              aria-label={tx('Export forrás')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="apple_csv">Apple Health CSV</option>
              <option value="google_fit">Google Fit CSV / JSON</option>
              <option value="manual_import">{tx('Kézi CSV/JSON')}</option>
            </select>
            <textarea
              rows={4}
              value={importCsv}
              onChange={(e) => setImportCsv(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/health/sleep-steps/import',
                  { source: importSource, rawContent: importCsv },
                  tx('Alvás és lépés adatok sikeresen importálva.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Adatok importálása')}
            </button>
            <div className="divide-y divide-slate-100 text-xs max-h-40 overflow-y-auto">
              {(data?.sleepSteps || []).slice(0, 6).map((s) => (
                <div key={s.id} className="py-1.5 flex items-center justify-between">
                  <span className="font-mono text-slate-700">{s.date}</span>
                  <span className="tabular-nums text-slate-800">
                    {s.sleepHours} óra ({s.sleepQualityPct}%) · {s.steps} {tx('lépés')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* F124 Workouts + F125 Weekly Summary */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="h-4 w-4 text-slate-700" />
              {tx('Edzésnapló és heti leíró összegzés')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={workoutType}
                onChange={(e) => setWorkoutType(e.target.value as WorkoutLogItem['activityType'])}
                aria-label={tx('Mozgásforma')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="séta">{tx('Séta')}</option>
                <option value="futás">{tx('Futás')}</option>
                <option value="kerékpár">{tx('Kerékpár')}</option>
                <option value="erősítés">{tx('Erősítés')}</option>
                <option value="jóga">{tx('Jóga')}</option>
                <option value="úszás">{tx('Úszás')}</option>
              </select>
              <input
                type="number"
                value={workoutDuration}
                onChange={(e) => setWorkoutDuration(e.target.value)}
                placeholder={tx('Perc')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                step="0.1"
                value={workoutDistance}
                onChange={(e) => setWorkoutDistance(e.target.value)}
                placeholder="km"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/health/workouts',
                  {
                    activityType: workoutType,
                    durationMin: Number(workoutDuration),
                    distanceKm: Number(workoutDistance),
                  },
                  tx('Edzés rögzítve.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Edzés mentése')}
            </button>
            {weekly?.summaryMarkdown && (
              <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] whitespace-pre-wrap text-slate-800">
                {weekly.summaryMarkdown}
              </pre>
            )}
          </div>
        </div>
      )}

      {section === 'kitchen_diet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F126 Recipes & Shopping List + F127 Fridge */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Utensils className="h-4 w-4 text-slate-700" />
              {tx('Receptgyűjtő és hűtő/kamra lejáratfigyelő')}
            </h3>
            <input
              type="text"
              value={recipeTitle}
              onChange={(e) => setRecipeTitle(e.target.value)}
              placeholder={tx('Recept címe')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={2}
              value={recipeIngredients}
              onChange={(e) => setRecipeIngredients(e.target.value)}
              placeholder="Név:Mennyiség:Egység"
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                const ingredients = recipeIngredients
                  .split('\n')
                  .map((l) => l.split(':').map((x) => x.trim()))
                  .filter((p) => p[0])
                  .map((p) => ({ name: p[0], qty: p[1] || '1', unit: p[2] || 'db' }));
                void callPost(
                  '/api/batch06/health/recipes',
                  { title: recipeTitle, ingredients },
                  tx('Recept mentve.')
                );
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Recept hozzáadása')}
            </button>
            <div className="divide-y divide-slate-100 text-xs">
              {(data?.recipes || []).slice(0, 5).map((rec) => (
                <div key={rec.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{rec.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {rec.ingredients.map((i) => i.name).join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void callPost(
                        `/api/batch06/health/recipes/${rec.id}/shopping-list`,
                        {},
                        tx('Hiányzó alapanyagok áttéve a bevásárlólistára.')
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-slate-300 rounded-lg hover:bg-slate-50 shrink-0"
                  >
                    <ShoppingCart className="h-3 w-3" />
                    {tx('Hiányzók listára')}
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                {tx('Hűtő / Kamra lejárat rögzítése')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={fridgeName}
                  onChange={(e) => setFridgeName(e.target.value)}
                  placeholder={tx('Alapanyag')}
                  className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={`${fridgeQty} ${fridgeUnit}`}
                  onChange={(e) => {
                    const parts = e.target.value.split(' ');
                    setFridgeQty(parts[0] || '1');
                    setFridgeUnit(parts.slice(1).join(' ') || 'db');
                  }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="date"
                  value={fridgeExpires}
                  onChange={(e) => setFridgeExpires(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/health/fridge',
                    {
                      name: fridgeName,
                      qty: fridgeQty,
                      unit: fridgeUnit,
                      expiresAt: fridgeExpires,
                    },
                    tx('Hűtő/kamra tétel mentve.')
                  )
                }
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {tx('Készlet hozzáadása')}
              </button>
              <div className="space-y-1 text-xs">
                {(data?.fridgeAlerts || []).slice(0, 6).map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between p-1.5 rounded bg-slate-50"
                  >
                    <span>
                      {f.name} ({f.qty} {f.unit})
                    </span>
                    <span
                      className={`font-mono text-[11px] ${f.alertLevel === 'expired' ? 'text-red-700 font-semibold' : f.alertLevel === 'soon_3d' ? 'text-amber-700 font-semibold' : 'text-emerald-700'}`}
                    >
                      {f.expiresAt} ({f.daysRemaining} d)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* F128 Vault Encrypted Diet Profile & Meal Plan */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-700" />
              {tx('Titkosított étrend- és allergia-profil (Vault)')}
            </h3>
            <p className="text-xs text-slate-600">
              {tx(
                'Az allergének kizárólag a titkosított vaultba kerülnek (sosem sima state JSON-ba). A menütervező kizárja őket és előnyben részesíti a lejáró készleteket.'
              )}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={dietType}
                onChange={(e) => setDietType(e.target.value)}
                aria-label={tx('Étrend típusa')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="mindenevő">{tx('Mindenevő')}</option>
                <option value="vegetáriánus">{tx('Vegetáriánus')}</option>
                <option value="vegán">{tx('Vegán')}</option>
                <option value="gluténmentes">{tx('Gluténmentes')}</option>
                <option value="laktózmentes">{tx('Laktózmentes')}</option>
                <option value="low_carb">Low Carb</option>
              </select>
              <input
                type="number"
                value={dietKcalTarget}
                onChange={(e) => setDietKcalTarget(e.target.value)}
                placeholder="kcal / nap"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={dietAllergies}
              onChange={(e) => setDietAllergies(e.target.value)}
              placeholder={tx('Kizárandó allergének vesszővel (pl. mogyoró, tej)')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const allergies = dietAllergies
                    .split(',')
                    .map((a) => a.trim())
                    .filter(Boolean);
                  const res = await callPost(
                    '/api/batch06/health/diet-profile',
                    { dietType, allergies, dailyCalorieTarget: Number(dietKcalTarget) },
                    tx('Allergia- és étrend-profil titkosítva mentve.')
                  );
                  if (res) setDietAllergies('');
                }}
                className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
              >
                {tx('Profil titkosított mentése')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/batch06/health/meal-plan', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ days: 3 }),
                  });
                  if (r.ok) {
                    const d = (await r.json()) as {
                      plan: Array<{
                        day: number;
                        suggestion: string;
                        matchedIngredients: string[];
                      }>;
                    };
                    setMealPlanOut(d.plan || []);
                    setStatusMsg(tx('3 napos helyi étrend-javaslat elkészült.'));
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {tx('3 napos menü generálása')}
              </button>
            </div>
            {data?.dietProfileSummary && (
              <div className="text-[11px] text-slate-600">
                {tx('Aktív vault profil')}:{' '}
                <span className="font-semibold">{data.dietProfileSummary.dietType}</span> ·{' '}
                {data.dietProfileSummary.allergiesCount} {tx('allergén kizárva')} ·{' '}
                {data.dietProfileSummary.dailyCalorieTarget} kcal
              </div>
            )}
            {mealPlanOut.length > 0 && (
              <div className="space-y-1.5 text-xs border-t border-slate-100 pt-2">
                {mealPlanOut.map((p) => (
                  <div key={p.day} className="p-2 rounded bg-slate-50">
                    <span className="font-semibold">
                      {p.day}. {tx('nap')}:
                    </span>{' '}
                    {p.suggestion}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'air_mood' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* F129 Air quality & pollen */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Wind className="h-4 w-4 text-slate-700" />
              {tx('Levegőminőség és pollen figyelő (Open-Meteo)')}
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={airCity}
                onChange={(e) => setAirCity(e.target.value)}
                placeholder={tx('Város (pl. Budapest)')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() =>
                  void callPost(
                    '/api/batch06/health/air-quality',
                    { location: airCity },
                    tx('Levegő- és pollenadatok frissítve.')
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {tx('Lekérdezés')}
              </button>
            </div>
            {data?.airQuality && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>
                    {data.airQuality.location} (EU AQI: {data.airQuality.aqiEu})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {new Date(data.airQuality.fetchedAt).toLocaleString(intlLocale)}
                  </span>
                </div>
                <div className="text-slate-700">{data.airQuality.warningHu}</div>
                <div className="text-[11px] text-slate-600 tabular-nums">
                  PM2.5: {data.airQuality.pm25} · PM10: {data.airQuality.pm10} · {tx('Parlagfű')}:{' '}
                  {data.airQuality.ragweedPollen} · {tx('Pázsitfű')}: {data.airQuality.grassPollen}
                </div>
              </div>
            )}
          </div>

          {/* F130 Local-only Mood & Energy journal */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Smile className="h-4 w-4 text-slate-700" />
              {tx('Szigorúan lokális hangulat- és energianapló')}
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-slate-600">{tx('Hangulat (1–5)')}</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={moodScore}
                  onChange={(e) => setMoodScore(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">{tx('Energia (1–5)')}</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={energyScore}
                  onChange={(e) => setEnergyScore(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </label>
            </div>
            <input
              type="text"
              value={moodTags}
              onChange={(e) => setMoodTags(e.target.value)}
              placeholder={tx('Címkék (pl. fókusz, séta)')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={moodNote}
              onChange={(e) => setMoodNote(e.target.value)}
              placeholder={tx('Rövid privát jegyzet...')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() =>
                void callPost(
                  '/api/batch06/health/mood',
                  {
                    moodScore,
                    energyScore,
                    tags: moodTags
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                    note: moodNote,
                  },
                  tx('Hangulatbejegyzés mentve kizárólag helyben.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {tx('Naplóbejegyzés mentése')}
            </button>
            <div className="divide-y divide-slate-100 text-xs max-h-36 overflow-y-auto">
              {(data?.moodEntries || []).slice(0, 5).map((m) => (
                <div key={m.id} className="py-1.5 flex items-center justify-between">
                  <span className="text-slate-800">
                    {m.date} · {m.tags.join(', ')}
                  </span>
                  <span className="tabular-nums font-medium text-slate-700">
                    {m.moodScore}/5 · {m.energyScore}/5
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
