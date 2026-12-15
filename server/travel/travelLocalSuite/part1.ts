import crypto from 'node:crypto';
import type {
  FuelPriceWatchRecord,
  LocalEventItem,
  TransitWatchItem,
  TravelRouteSuggestion,
  TravelWeatherAlert,
  TravelWeatherAlertItem,
  TravelWeatherForecastDay,
  TripCostSplitGroup,
  TripPackingChecklist,
  VehicleMaintenanceItem,
} from '../../../shared/types';
import {
  computeSolarTimes,
  getHungarianPublicHoliday,
} from '../../automation/automationStudioSuite';
import { validateSafeOutboundUrlAsync } from '../../security/egressAndCrypto';
import { getState, updateState } from '../../state/store';

const HU_CITY_COORDS: Record<string, { lat: number; lon: number; label: string }> = {
  budapest: { lat: 47.4979, lon: 19.0402, label: 'Budapest' },
  debrecen: { lat: 47.5316, lon: 21.6273, label: 'Debrecen' },
  szeged: { lat: 46.253, lon: 20.1414, label: 'Szeged' },
  miskolc: { lat: 48.1035, lon: 20.7784, label: 'Miskolc' },
  pecs: { lat: 46.0727, lon: 18.2323, label: 'Pécs' },
  gyor: { lat: 47.6875, lon: 17.6504, label: 'Győr' },
  nyiregyhaza: { lat: 47.9554, lon: 21.7167, label: 'Nyíregyháza' },
  kecskemet: { lat: 46.9062, lon: 19.6913, label: 'Kecskemét' },
  szekesfehervar: { lat: 47.186, lon: 18.4221, label: 'Székesfehérvár' },
  szombathely: { lat: 47.2307, lon: 16.6218, label: 'Szombathely' },
  eger: { lat: 47.9025, lon: 20.3772, label: 'Eger' },
  veszprem: { lat: 47.0933, lon: 17.9115, label: 'Veszprém' },
  balatonfured: { lat: 46.9599, lon: 17.8851, label: 'Balatonfüred' },
};

function normalizeCityKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function evaluateWeatherAlerts(
  currentTempC: number,
  forecast: TravelWeatherForecastDay[]
): TravelWeatherAlertItem[] {
  const alerts: TravelWeatherAlertItem[] = [];
  const nextDays = forecast.slice(0, 3);
  const maxWind = Math.max(0, ...nextDays.map((d) => d.windKmh));
  const maxPrecip = Math.max(0, ...nextDays.map((d) => d.precipProbPct));
  const maxTemp = Math.max(currentTempC, ...nextDays.map((d) => d.maxC));
  const minTemp = Math.min(currentTempC, ...nextDays.map((d) => d.minC));

  if (maxWind >= 75) {
    alerts.push({
      severity: 'red',
      title: 'Viharos szélriasztás',
      message: `Akár ${maxWind} km/h széllökés várható.`,
    });
  } else if (maxWind >= 55) {
    alerts.push({
      severity: 'yellow',
      title: 'Erős szél figyelmeztetés',
      message: `Széllökések ${maxWind} km/h körül.`,
    });
  }
  if (maxPrecip >= 75) {
    alerts.push({
      severity: 'yellow',
      title: 'Jelentős csapadék esély',
      message: `Akár ${maxPrecip}% esővalószínűség az elkövetkező 3 napban.`,
    });
  }
  if (maxTemp >= 34) {
    alerts.push({
      severity: 'orange',
      title: 'Hőségriadó figyelés',
      message: `Nappali csúcshőmérséklet ${maxTemp}°C fölött.`,
    });
  }
  if (minTemp <= -5) {
    alerts.push({
      severity: 'yellow',
      title: 'Fagy- és jegesedés-figyelés',
      message: `Éjszakai lehűlés ${minTemp}°C-ig — számolj hosszabb indulási idővel.`,
    });
  }
  if (alerts.length === 0) {
    alerts.push({
      severity: 'info',
      title: 'Nyugodt időjárási kilátás',
      message: 'Nem látható kritikus időjárási riasztás.',
    });
  }
  return alerts;
}

function wmoCodeToHu(code: number): string {
  if (code === 0) return 'Derült';
  if (code <= 3) return 'Változóan felhős';
  if (code <= 48) return 'Ködös / párás';
  if (code <= 67) return 'Esős';
  if (code <= 77) return 'Havazás';
  if (code <= 82) return 'Záporok';
  return 'Zivataros';
}

// ============================================================================
// F151: HU időjárás-előrejelzés és riasztások
// ============================================================================
export async function fetchHuWeatherForecast(
  input: { city?: string; lat?: number; lon?: number },
  fetchImpl: typeof fetch = fetch
): Promise<TravelWeatherAlert> {
  const s = getState();
  const cityRaw = (
    input.city ||
    s.settings.defaultTravelOriginCity ||
    s.settings.weatherLocation ||
    'Budapest'
  ).trim();
  const matched = HU_CITY_COORDS[normalizeCityKey(cityRaw)];
  const lat = Number.isFinite(input.lat)
    ? Number(input.lat)
    : (matched?.lat ?? s.settings.defaultSolarLat ?? 47.4979);
  const lon = Number.isFinite(input.lon)
    ? Number(input.lon)
    : (matched?.lon ?? s.settings.defaultSolarLon ?? 19.0402);
  const cityLabel = matched?.label || cityRaw || 'Budapest';

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=Europe%2FBudapest&forecast_days=7`;

  const safe = await validateSafeOutboundUrlAsync(url);
  if (!safe.safe) {
    throw new Error(safe.reason || 'SSRF védelem blokkolta a lekérdezést.');
  }

  let currentTempC = 14;
  let conditionSummary = 'Változóan felhős';
  let forecast7d: TravelWeatherForecastDay[] = [];
  let source: 'open-meteo' | 'offline-cache' = 'offline-cache';

  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        wind_speed_10m_max?: number[];
        weather_code?: number[];
      };
    };
    currentTempC = Number(json.current?.temperature_2m ?? 14);
    conditionSummary = wmoCodeToHu(Number(json.current?.weather_code ?? 2));
    const dates = json.daily?.time || [];
    forecast7d = dates.map((d, i) => ({
      date: d,
      minC: Number(json.daily?.temperature_2m_min?.[i] ?? 8),
      maxC: Number(json.daily?.temperature_2m_max?.[i] ?? 16),
      precipProbPct: Number(json.daily?.precipitation_probability_max?.[i] ?? 15),
      windKmh: Number(json.daily?.wind_speed_10m_max?.[i] ?? 18),
      summary: wmoCodeToHu(Number(json.daily?.weather_code?.[i] ?? 2)),
    }));
    if (forecast7d.length > 0) source = 'open-meteo';
  } catch {
    // Offline fallback deterministic 7-day preview when external API unavailable
    const now = new Date();
    forecast7d = Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(now.getTime() + i * 86_400_000);
      return {
        date: dt.toISOString().slice(0, 10),
        minC: 6 + (i % 3),
        maxC: 15 + (i % 4),
        precipProbPct: i === 2 ? 45 : 15,
        windKmh: 16 + (i % 5) * 3,
        summary: 'Helyi gyorsítótár (offline becslés)',
      };
    });
  }

  const record: TravelWeatherAlert = {
    id: `wth-${crypto.randomUUID().slice(0, 8)}`,
    city: cityLabel,
    lat,
    lon,
    conditionSummary,
    currentTempC: Number(currentTempC.toFixed(1)),
    forecast7d,
    alerts: evaluateWeatherAlerts(currentTempC, forecast7d),
    source,
    fetchedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.travelWeatherAlerts = [
      record,
      ...(st.travelWeatherAlerts || []).filter(
        (w) => w.city.toLowerCase() !== cityLabel.toLowerCase()
      ),
    ].slice(0, 12);
  });

  return record;
}

// ============================================================================
// F152: Menetrend (MÁV / BKK / Volán nyilvános adat) és késés-figyelő
// ============================================================================
export async function addOrRefreshTransitWatch(
  input: {
    id?: string;
    operator: TransitWatchItem['operator'];
    lineOrTrain: string;
    routeLabel: string;
    scheduledTime: string;
    expectedDelayMin?: number;
    status?: TransitWatchItem['status'];
    sourceUrl?: string;
    note?: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<TransitWatchItem> {
  const lineOrTrain = (input.lineOrTrain || '').trim();
  const routeLabel = (input.routeLabel || '').trim();
  if (!lineOrTrain || !routeLabel) {
    throw new Error('A járat / vonatszám és az útvonal megnevezése kötelező.');
  }

  let expectedDelayMin = Math.max(0, Number(input.expectedDelayMin ?? 0));
  let status: TransitWatchItem['status'] =
    input.status || (expectedDelayMin > 0 ? 'delayed' : 'on_time');
  let note = input.note?.trim() || undefined;

  if (input.sourceUrl?.trim()) {
    const cleanUrl = input.sourceUrl.trim();
    const safe = await validateSafeOutboundUrlAsync(cleanUrl);
    if (!safe.safe) {
      throw new Error(safe.reason || 'SSRF védelem blokkolta a menetrendi forrás URL-t.');
    }
    try {
      const res = await fetchImpl(cleanUrl, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      try {
        const parsed = JSON.parse(text) as {
          delayMinutes?: number;
          expectedDelayMin?: number;
          canceled?: boolean;
          status?: string;
        };
        if (
          typeof parsed.delayMinutes === 'number' ||
          typeof parsed.expectedDelayMin === 'number'
        ) {
          expectedDelayMin = Math.max(
            0,
            Math.round(parsed.delayMinutes ?? parsed.expectedDelayMin ?? 0)
          );
          status = parsed.canceled ? 'canceled' : expectedDelayMin >= 3 ? 'delayed' : 'on_time';
        }
      } catch {
        const delayMatch = text.match(/(?:késés|delay)[^0-9]{0,12}(\d{1,3})\s*(?:perc|min)/i);
        if (delayMatch) {
          expectedDelayMin = Number(delayMatch[1]);
          status = expectedDelayMin >= 3 ? 'delayed' : 'on_time';
        }
      }
      note = note || 'Nyilvános menetrendi forrásból frissítve.';
    } catch (err) {
      status = 'offline_fallback';
      note = `Nyilvános forrás nem elérhető (${err instanceof Error ? err.message : String(err)}) — kézi / gyorsítótáras érték aktív.`;
    }
  }

  const item: TransitWatchItem = {
    id: input.id || `trn-${crypto.randomUUID().slice(0, 8)}`,
    operator: input.operator || 'MAV',
    lineOrTrain,
    routeLabel,
    scheduledTime: (input.scheduledTime || '08:00').trim(),
    expectedDelayMin,
    status,
    sourceUrl: input.sourceUrl?.trim() || undefined,
    note,
    updatedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.transitWatchItems = [
      item,
      ...(st.transitWatchItems || []).filter((x) => x.id !== item.id),
    ].slice(0, 30);
  });

  return item;
}

export function deleteTransitWatch(id: string): void {
  updateState((st) => {
    st.transitWatchItems = (st.transitWatchItems || []).filter((x) => x.id !== id);
  });
}

// ============================================================================
// F153: Útvonaltervező és indulási idő javaslat
// ============================================================================
export function planRouteWithDeparture(input: {
  origin: string;
  destination: string;
  mode: TravelRouteSuggestion['mode'];
  targetArrivalAt?: string;
  distanceKm?: number;
  extraBufferMin?: number;
}): TravelRouteSuggestion {
  const origin = (input.origin || '').trim();
  const destination = (input.destination || '').trim();
  if (!origin || !destination) {
    throw new Error('Kiindulópont és célállomás megadása kötelező.');
  }

  const c1 = HU_CITY_COORDS[normalizeCityKey(origin)];
  const c2 = HU_CITY_COORDS[normalizeCityKey(destination)];
  const estimatedRoadKm =
    c1 && c2 ? Math.max(5, Math.round(haversineKm(c1.lat, c1.lon, c2.lat, c2.lon) * 1.24)) : 45;
  const distanceKm = Math.max(1, Number(input.distanceKm) || estimatedRoadKm);

  const avgSpeedKmh: Record<TravelRouteSuggestion['mode'], number> = {
    car: distanceKm > 60 ? 82 : 42,
    rail: 74,
    transit: 26,
    bike: 18,
  };
  const baseMinutes = Math.max(8, Math.round((distanceKm / avgSpeedKmh[input.mode]) * 60));

  const s = getState();
  const maxTransitDelay =
    input.mode === 'rail' || input.mode === 'transit'
      ? Math.max(0, ...(s.transitWatchItems || []).map((t) => t.expectedDelayMin))
      : 0;
  const weatherDelay = (s.travelWeatherAlerts || [])[0]?.alerts.some(
    (a) => a.severity === 'yellow' || a.severity === 'orange' || a.severity === 'red'
  )
    ? 10
    : 0;
  const bufferMinutes = Math.max(
    5,
    Number(input.extraBufferMin ?? 10) + maxTransitDelay + weatherDelay
  );
  const totalMinutes = baseMinutes + bufferMinutes;

  const targetMs = input.targetArrivalAt
    ? Date.parse(input.targetArrivalAt)
    : Date.now() + (totalMinutes + 30) * 60_000;
  const validTargetMs = Number.isFinite(targetMs)
    ? targetMs
    : Date.now() + (totalMinutes + 30) * 60_000;
  const targetArrivalAt = new Date(validTargetMs).toISOString();
  const recommendedDepartureAt = new Date(validTargetMs - totalMinutes * 60_000).toISOString();

  const suggestion: TravelRouteSuggestion = {
    id: `rte-${crypto.randomUUID().slice(0, 8)}`,
    origin,
    destination,
    mode: input.mode,
    distanceKm,
    baseMinutes,
    bufferMinutes,
    totalMinutes,
    targetArrivalAt,
    recommendedDepartureAt,
    summary: `${origin} → ${destination} (${distanceKm} km, ${input.mode}): kb. ${baseMinutes} perc + ${bufferMinutes} perc tartalék (késés/időjárás). Javasolt indulás: ${recommendedDepartureAt.slice(11, 16)}.`,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.travelRouteSuggestions = [suggestion, ...(st.travelRouteSuggestions || [])].slice(0, 20);
  });

  return suggestion;
}

// ============================================================================
// F154: Ünnepnap- és munkaszüneti nap-tudatos tervezés (Magyarország)
// ============================================================================
export function getHuHolidayAwareCalendar(
  yearInput?: number,
  referenceIsoDate?: string
): {
  year: number;
  todayIsHoliday: boolean;
  todayHolidayName: string | null;
  todayIsWorkday: boolean;
  holidays: Array<{ date: string; name: string; weekdayHu: string; isWeekend: boolean }>;
  longWeekends: Array<{
    startDate: string;
    endDate: string;
    daysCount: number;
    holidayName: string;
  }>;
} {
  const refDate = referenceIsoDate
    ? new Date(`${referenceIsoDate.slice(0, 10)}T12:00:00Z`)
    : new Date();
  const year = yearInput || refDate.getUTCFullYear();
  const weekdaysHu = ['Vasárnap', 'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat'];

  const todayCheck = getHungarianPublicHoliday(refDate);
  const dowToday = refDate.getUTCDay();
  const todayIsWorkday = !todayCheck.isHoliday && dowToday !== 0 && dowToday !== 6;

  const holidays: Array<{ date: string; name: string; weekdayHu: string; isWeekend: boolean }> = [];
  const offDays = new Set<string>();
  const holidayReason = new Map<string, string>();

  const cur = new Date(Date.UTC(year, 0, 1, 12, 0, 0));
  while (cur.getUTCFullYear() === year) {
    const iso = cur.toISOString().slice(0, 10);
    const dow = cur.getUTCDay();
    const h = getHungarianPublicHoliday(cur);
    if (h.isHoliday && h.name) {
      holidays.push({
        date: iso,
        name: h.name,
        weekdayHu: weekdaysHu[dow],
        isWeekend: dow === 0 || dow === 6,
      });
      offDays.add(iso);
      holidayReason.set(iso, h.name);
    } else if (dow === 0 || dow === 6) {
      offDays.add(iso);
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  // Detect 3+ consecutive off-days anchored by a public holiday
  const longWeekends: Array<{
    startDate: string;
    endDate: string;
    daysCount: number;
    holidayName: string;
  }> = [];
  const cursor = new Date(Date.UTC(year, 0, 1, 12, 0, 0));
  while (cursor.getUTCFullYear() === year) {
    const iso = cursor.toISOString().slice(0, 10);
    if (!offDays.has(iso)) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      continue;
    }
    const startIso = iso;
    let count = 0;
    let endIso = iso;
    let foundHoliday: string | null = null;
    while (cursor.getUTCFullYear() === year && offDays.has(cursor.toISOString().slice(0, 10))) {
      const cIso = cursor.toISOString().slice(0, 10);
      endIso = cIso;
      count += 1;
      if (!foundHoliday && holidayReason.has(cIso)) {
        foundHoliday = holidayReason.get(cIso) || null;
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    if (count >= 3 && foundHoliday) {
      longWeekends.push({
        startDate: startIso,
        endDate: endIso,
        daysCount: count,
        holidayName: foundHoliday,
      });
    }
  }

  return {
    year,
    todayIsHoliday: todayCheck.isHoliday,
    todayHolidayName: todayCheck.name,
    todayIsWorkday,
    holidays,
    longWeekends,
  };
}

// ============================================================================
// F155: Üzemanyagár-figyelő (HU átlagárak / SSRF-védett forrás + lokális előzmény)
// ============================================================================
export async function recordOrFetchFuelPrices(
  input: {
    fuel95Huf?: number;
    dieselHuf?: number;
    fuel100Huf?: number;
    stationLabel?: string;
    publicSourceUrl?: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<FuelPriceWatchRecord> {
  const prev = (getState().fuelPriceWatches || [])[0];
  let fuel95 = Number(input.fuel95Huf || 0);
  let diesel = Number(input.dieselHuf || 0);
  let fuel100 = input.fuel100Huf ? Number(input.fuel100Huf) : undefined;
  let source = 'Helyi rögzítés';

  if (input.publicSourceUrl?.trim()) {
    const safe = await validateSafeOutboundUrlAsync(input.publicSourceUrl.trim());
    if (!safe.safe) {
      throw new Error(safe.reason || 'SSRF védelem blokkolta az üzemanyagár URL-t.');
    }
    try {
      const res = await fetchImpl(input.publicSourceUrl.trim(), {
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const text = await res.text();
        const m95 = text.match(/(?:95[^0-9]{0,20}|benzin[^0-9]{0,20})(\d{3})/i);
        const mD = text.match(/(?:gázolaj|diesel|dízel)[^0-9]{0,20}(\d{3})/i);
        if (m95) fuel95 = Number(m95[1]);
        if (mD) diesel = Number(mD[1]);
        source = 'Nyilvános forrás';
      }
    } catch {
      source = 'Nyilvános forrás (offline fallback)';
    }
  }

  if (fuel95 <= 0) fuel95 = prev?.fuel95Huf || 598;
  if (diesel <= 0) diesel = prev?.dieselHuf || 609;
  const trendDelta95Huf = prev ? Number((fuel95 - prev.fuel95Huf).toFixed(1)) : 0;

  const rec: FuelPriceWatchRecord = {
    id: `fuelp-${crypto.randomUUID().slice(0, 8)}`,
    fuel95Huf: Math.round(fuel95),
    dieselHuf: Math.round(diesel),
    fuel100Huf: fuel100 ? Math.round(fuel100) : undefined,
    stationLabel: (input.stationLabel || 'Magyarországi átlagár').trim(),
    source,
    trendDelta95Huf,
    recordedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.fuelPriceWatches = [rec, ...(st.fuelPriceWatches || [])].slice(0, 60);
  });

  return rec;
}

// ============================================================================
// F156: Utazási csomaglista és bejelentkezés-emlékeztető
// ============================================================================
const PACKING_TEMPLATES: Record<string, Array<{ label: string; category: string }>> = {
  városnézés: [
    { label: 'Személyi igazolvány / útlevél & lakcímkártya', category: 'Okmányok' },
    { label: 'Töltő + powerbank', category: 'Elektronika' },
    { label: 'Kényelmes cipő & esőkabát', category: 'Ruházat' },
    { label: 'Gyógyszerek / sebtapasz', category: 'Egészség' },
  ],
  üzleti: [
    { label: 'Laptop + töltő + HDMI/USB-C adapter', category: 'Munka' },
    { label: 'Okmányok & céges kártya', category: 'Okmányok' },
    { label: 'Ing / blézer', category: 'Ruházat' },
  ],
  túra: [
    { label: 'Kulacs (min. 1.5 L) & energiaszelet', category: 'Ellátmány' },
    { label: 'Fejlámpa & elsősegély csomag', category: 'Biztonság' },
    { label: 'Réteges túraruházat & túracipő', category: 'Ruházat' },
  ],
};

export function createPackingChecklist(input: {
  tripTitle: string;
  destination: string;
  departureDate: string;
  checkInAt?: string;
  template?: 'városnézés' | 'üzleti' | 'túra';
  customItems?: string[];
}): TripPackingChecklist {
  const tripTitle = (input.tripTitle || '').trim();
  if (!tripTitle) throw new Error('Utazás megnevezése kötelező.');

  const tplItems =
    PACKING_TEMPLATES[input.template || 'városnézés'] || PACKING_TEMPLATES.városnézés;
  const custom = (input.customItems || [])
    .map((x) => x.trim())
    .filter(Boolean)
    .map((label) => ({ label, category: 'Egyéni' }));

  const list: TripPackingChecklist = {
    id: `pack-${crypto.randomUUID().slice(0, 8)}`,
    tripTitle,
    destination: (input.destination || 'Magyarország').trim(),
    departureDate: input.departureDate || new Date().toISOString().slice(0, 10),
    checkInAt: input.checkInAt?.trim() || undefined,
    checkInDone: false,
    items: [...tplItems, ...custom].map((it) => ({
      id: `pi-${crypto.randomUUID().slice(0, 6)}`,
      label: it.label,
      category: it.category,
      packed: false,
    })),
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.tripPackingChecklists = [list, ...(st.tripPackingChecklists || [])].slice(0, 25);
  });
  return list;
}

export function togglePackingChecklistItem(
  listId: string,
  opts: { itemId?: string; toggleCheckIn?: boolean; newItemLabel?: string }
): TripPackingChecklist | null {
  let updated: TripPackingChecklist | null = null;
  updateState((st) => {
    const list = (st.tripPackingChecklists || []).find((l) => l.id === listId);
    if (!list) return;
    if (opts.toggleCheckIn) list.checkInDone = !list.checkInDone;
    if (opts.itemId) {
      const it = list.items.find((i) => i.id === opts.itemId);
      if (it) it.packed = !it.packed;
    }
    if (opts.newItemLabel?.trim()) {
      list.items.push({
        id: `pi-${crypto.randomUUID().slice(0, 6)}`,
        label: opts.newItemLabel.trim(),
        category: 'Egyéni',
        packed: false,
      });
    }
    updated = list;
  });
  return updated;
}

// ============================================================================
// F157: Autós karbantartás emlékeztetők (műszaki vizsga, biztosítás, olajcsere)
// ============================================================================
export function addVehicleReminder(input: {
  vehicleOrAsset: string;
  task: string;
  dueAtDate?: string;
  dueAtKm?: number;
  notes?: string;
}): VehicleMaintenanceItem {
  const vehicleOrAsset = (input.vehicleOrAsset || '').trim();
  const task = (input.task || '').trim();
  if (!vehicleOrAsset || !task) {
    throw new Error('Jármű és karbantartási feladat megadása kötelező.');
  }
  const item: VehicleMaintenanceItem = {
    id: `veh-${crypto.randomUUID().slice(0, 8)}`,
    vehicleOrAsset,
    task,
    dueAtDate: input.dueAtDate?.trim() || undefined,
    dueAtKm: input.dueAtKm ? Number(input.dueAtKm) : undefined,
    done: false,
    notes: input.notes?.trim() || undefined,
  };
  updateState((st) => {
    st.vehicleMaintenance = [item, ...(st.vehicleMaintenance || [])];
  });
  return item;
}

export function toggleVehicleReminderDone(id: string): VehicleMaintenanceItem | null {
  let updated: VehicleMaintenanceItem | null = null;
  updateState((st) => {
    const item = (st.vehicleMaintenance || []).find((v) => v.id === id);
    if (item) {
      item.done = !item.done;
      updated = item;
    }
  });
  return updated;
}

export function listVehicleMaintenanceWithAlerts(nowMs = Date.now()): Array<
  VehicleMaintenanceItem & {
    daysRemaining: number | null;
    alertLevel: 'done' | 'overdue' | 'due_30d' | 'ok';
  }
> {
  return (getState().vehicleMaintenance || []).map((v) => {
    if (v.done) return { ...v, daysRemaining: null, alertLevel: 'done' };
    if (!v.dueAtDate) return { ...v, daysRemaining: null, alertLevel: 'ok' };
    const ms = Date.parse(v.dueAtDate);
    if (!Number.isFinite(ms)) return { ...v, daysRemaining: null, alertLevel: 'ok' };
    const daysRemaining = Math.ceil((ms - nowMs) / 86_400_000);
    const alertLevel: 'overdue' | 'due_30d' | 'ok' =
      daysRemaining < 0 ? 'overdue' : daysRemaining <= 30 ? 'due_30d' : 'ok';
    return { ...v, daysRemaining, alertLevel };
  });
}

// ============================================================================
// F158: Helyi események (nyilvános források / RSS + naptár)
// ============================================================================
export async function fetchOrAddLocalEvents(
  input: {
    rssOrJsonUrl?: string;
    title?: string;
    city?: string;
    startsAt?: string;
    venue?: string;
    category?: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<LocalEventItem[]> {
  const added: LocalEventItem[] = [];
  if (input.rssOrJsonUrl?.trim()) {
    const cleanUrl = input.rssOrJsonUrl.trim();
    const safe = await validateSafeOutboundUrlAsync(cleanUrl);
    if (!safe.safe) {
      throw new Error(safe.reason || 'SSRF védelem blokkolta a helyi esemény feed URL-t.');
    }
    const res = await fetchImpl(cleanUrl, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Esemény feed HTTP ${res.status}`);
    const text = await res.text();
    const itemMatches = [...text.matchAll(/<(?:item|entry)>([\s\S]*?)<\/(?:item|entry)>/gi)].slice(
      0,
      8
    );
    for (const m of itemMatches) {
      const block = m[1];
      const titleMatch = block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const dateMatch = block.match(
        /<(?:pubDate|published|updated)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated)>/i
      );
      const title = (titleMatch?.[1] || '').replace(/<[^>]+>/g, '').trim();
      if (!title) continue;
      added.push({
        id: `ev-${crypto.randomUUID().slice(0, 8)}`,
        title,
        city: (input.city || 'Budapest').trim(),
        startsAt: dateMatch?.[1]?.trim() || new Date().toISOString().slice(0, 16),
        venue: 'Nyilvános RSS esemény',
        category: input.category || 'Kultúra / Közösség',
        sourceUrl: cleanUrl,
        isPublicSource: true,
        addedToCalendar: false,
        createdAt: new Date().toISOString(),
      });
    }
  } else if (input.title?.trim()) {
    added.push({
      id: `ev-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title.trim(),
      city: (input.city || 'Budapest').trim(),
      startsAt: input.startsAt?.trim() || new Date().toISOString().slice(0, 16),
      venue: (input.venue || 'Helyi helyszín').trim(),
      category: (input.category || 'Program').trim(),
      isPublicSource: false,
      addedToCalendar: false,
      createdAt: new Date().toISOString(),
    });
  } else {
    throw new Error('Adj meg eseménycímet vagy nyilvános RSS URL-t.');
  }

  updateState((st) => {
    st.localEventItems = [...added, ...(st.localEventItems || [])].slice(0, 50);
  });
  return added;
}

export function addLocalEventToCalendar(eventId: string): { added: boolean; eventTitle?: string } {
  let result: { added: boolean; eventTitle?: string } = { added: false };
  updateState((st) => {
    const ev = (st.localEventItems || []).find((e) => e.id === eventId);
    if (!ev) return;
    ev.addedToCalendar = true;
    const parsed = Date.parse(ev.startsAt);
    const startIso = Number.isFinite(parsed)
      ? new Date(parsed).toISOString()
      : new Date().toISOString();
    st.calendarEvents.unshift({
      id: `cal-${crypto.randomUUID().slice(0, 8)}`,
      title: `${ev.title} (${ev.city})`,
      startAt: startIso,
      location: ev.venue,
      reminderMinutes: 60,
      createdAt: new Date().toISOString(),
    });
    result = { added: true, eventTitle: ev.title };
  });
  return result;
}
