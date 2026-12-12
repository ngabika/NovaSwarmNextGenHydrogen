import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  CloudSun,
  Fuel,
  Luggage,
  Moon,
  Plus,
  Route,
  Sparkles,
  Sunrise,
  Train,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  FuelPriceWatchRecord,
  LocalEventItem,
  TransitWatchItem,
  TravelRouteSuggestion,
  TravelWeatherAlert,
  TripCostSplitGroup,
  TripPackingChecklist,
  VehicleMaintenanceItem,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface TravelOverviewData {
  weatherAlerts: TravelWeatherAlert[];
  transitWatchItems: TransitWatchItem[];
  routeSuggestions: TravelRouteSuggestion[];
  holidays: {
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
  };
  fuelPrices: FuelPriceWatchRecord[];
  packingChecklists: TripPackingChecklist[];
  vehicleMaintenance: Array<
    VehicleMaintenanceItem & {
      daysRemaining: number | null;
      alertLevel: 'done' | 'overdue' | 'due_30d' | 'ok';
    }
  >;
  localEvents: LocalEventItem[];
  astronomy: {
    date: string;
    sunriseLocalHHMM: string;
    sunsetLocalHHMM: string;
    daylightHours: number;
    moonPhaseNameHu: string;
    moonIlluminationPct: number;
    moonAgeDays: number;
    upcomingAstronomyEvents: Array<{ date: string; name: string; kind: string }>;
  };
  tripSplitGroups: TripCostSplitGroup[];
}

type TravelSection =
  'weather_astro_holidays' | 'transit_route' | 'fuel_vehicle_packing' | 'events_splits';

export const TravelLocalPanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<TravelSection>('weather_astro_holidays');
  const [data, setData] = useState<TravelOverviewData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F151
  const [weatherCity, setWeatherCity] = useState('Budapest');

  // F152 & F153
  const [trOperator, setTrOperator] = useState<TransitWatchItem['operator']>('MAV');
  const [trLine, setTrLine] = useState('IC 652');
  const [trRoute, setTrRoute] = useState('Budapest-Nyugati → Debrecen');
  const [trTime, setTrTime] = useState('08:23');
  const [trDelay, setTrDelay] = useState('0');
  const [trUrl, setTrUrl] = useState('');

  const [rtOrigin, setRtOrigin] = useState('Budapest');
  const [rtDest, setRtDest] = useState('Győr');
  const [rtMode, setRtMode] = useState<TravelRouteSuggestion['mode']>('rail');
  const [rtBuffer, setRtBuffer] = useState('15');

  // F155, F156, F157
  const [fuel95, setFuel95] = useState('598');
  const [fuelDiesel, setFuelDiesel] = useState('609');
  const [fuelStation, setFuelStation] = useState('Budapest XI.');

  const [packTitle, setPackTitle] = useState('Balatoni hétvége');
  const [packDest, setPackDest] = useState('Balatonfüred');
  const [packTemplate, setPackTemplate] = useState<'városnézés' | 'üzleti' | 'túra'>('városnézés');
  const [packCustomItem, setPackCustomItem] = useState<Record<string, string>>({});

  const [vehName, setVehName] = useState('Családi autó');
  const [vehTask, setVehTask] = useState('Műszaki vizsga');
  const [vehDueDate, setVehDueDate] = useState(() =>
    new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10)
  );
  const [vehDueKm, setVehDueKm] = useState('120000');

  // F158 & F160
  const [evTitle, setEvTitle] = useState('Duna-parti közösségi piac');
  const [evCity, setEvCity] = useState('Budapest');
  const [evVenue, setEvVenue] = useState('Fővám tér');
  const [evRssUrl, setEvRssUrl] = useState('');

  const [spTitle, setSpTitle] = useState('Őszi kirándulás');
  const [spParticipants, setSpParticipants] = useState('Anna, Béla, Csaba');
  const [spCurrency, setSpCurrency] = useState<'HUF' | 'EUR'>('HUF');
  const [spSelectedId, setSpSelectedId] = useState<string>('');
  const [spPayer, setSpPayer] = useState('Anna');
  const [spAmount, setSpAmount] = useState('12000');
  const [spDesc, setSpDesc] = useState('Szállás előleg');
  const [settlementView, setSettlementView] = useState<{
    groupId: string;
    currency: string;
    totalSpent: number;
    transfers: Array<{ from: string; to: string; amount: number }>;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch07/travel/overview');
      if (r.ok) {
        const json = (await r.json()) as TravelOverviewData;
        setData(json);
        if (!spSelectedId && json.tripSplitGroups.length > 0) {
          setSpSelectedId(json.tripSplitGroups[0].id);
        }
      }
    } catch {
      // ignore offline
    }
  }, [spSelectedId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const postJson = async (url: string, body: unknown, okText: string) => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await r.json()) as { error?: string };
    if (!r.ok) {
      setStatusMsg(json.error || tx('Művelet sikertelen'));
      return null;
    }
    setStatusMsg(okText);
    await loadOverview();
    await onRefreshState();
    return json;
  };

  const patchJson = async (url: string, body: unknown, okText: string) => {
    const r = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await r.json()) as { error?: string };
    if (!r.ok) {
      setStatusMsg(json.error || tx('Művelet sikertelen'));
      return null;
    }
    setStatusMsg(okText);
    await loadOverview();
    await onRefreshState();
    return json;
  };

  const latestWeather = data?.weatherAlerts?.[0] || null;
  const astro = data?.astronomy;
  const holidays = data?.holidays;
  const activeSplitGroup =
    data?.tripSplitGroups.find((g) => g.id === spSelectedId) || data?.tripSplitGroups[0] || null;

  return (
    <div className="space-y-5" data-testid="travel-local-panel">
      {/* KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Aktív város időjárása')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {latestWeather
              ? `${latestWeather.city}: ${latestWeather.currentTempC}°C`
              : tx('Nincs lekérdezve')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {latestWeather ? latestWeather.conditionSummary : tx('Nyisd meg az előrejelzést')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Napkelte / Napnyugta')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {astro ? `${astro.sunriseLocalHHMM} · ${astro.sunsetLocalHHMM}` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {astro ? `${astro.moonPhaseNameHu} (${astro.moonIlluminationPct}%)` : ''}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Magyar naptár állapot')}</div>
          <div className="text-lg font-semibold text-slate-900 mt-0.5">
            {holidays?.todayIsHoliday
              ? holidays.todayHolidayName || tx('Ünnepnap')
              : holidays?.todayIsWorkday
                ? tx('Munkanap')
                : tx('Hétvége / pihenőnap')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {tx('Hosszú hétvégék:')} {holidays?.longWeekends.length ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">{tx('Figyelt járatok & autó')}</div>
          <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {data?.transitWatchItems.length ?? 0} / {data?.vehicleMaintenance.length ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {data?.fuelPrices?.[0]
              ? `95: ${data.fuelPrices[0].fuel95Huf} Ft`
              : tx('Üzemanyagár várakozik')}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
        {(
          [
            {
              id: 'weather_astro_holidays',
              label: tx('Időjárás, Nap/Hold & Ünnepek'),
              icon: <CloudSun className="h-3.5 w-3.5" />,
            },
            {
              id: 'transit_route',
              label: tx('MÁV/BKK & Útvonal'),
              icon: <Train className="h-3.5 w-3.5" />,
            },
            {
              id: 'fuel_vehicle_packing',
              label: tx('Üzemanyag, Autó & Csomaglista'),
              icon: <Car className="h-3.5 w-3.5" />,
            },
            {
              id: 'events_splits',
              label: tx('Helyi Események & Költségosztó'),
              icon: <Users className="h-3.5 w-3.5" />,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              section === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {/* SECTION 1: Weather, Solar/Lunar, Holidays */}
      {section === 'weather_astro_holidays' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <CloudSun className="h-4 w-4 text-slate-700" />
                {tx('HU Időjárás-előrejelzés & Riasztások')}
              </h3>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/weather',
                  { city: weatherCity },
                  tx('Időjárás-előrejelzés frissítve.')
                );
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={weatherCity}
                onChange={(e) => setWeatherCity(e.target.value)}
                aria-label={tx('Város neve')}
                placeholder={tx('Város (pl. Budapest, Győr, Debrecen)')}
                className="flex-1 min-w-40 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Előrejelzés lekérése')}
              </button>
            </form>

            {latestWeather ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  {latestWeather.alerts.map((al, idx) => (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                        al.severity === 'red' || al.severity === 'orange'
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : al.severity === 'yellow'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">{al.title}:</span> {al.message}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {latestWeather.forecast7d.slice(0, 4).map((day) => (
                    <div
                      key={day.date}
                      className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <div className="font-mono text-[11px] text-slate-500">
                        {day.date.slice(5)}
                      </div>
                      <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                        {day.minC}° / {day.maxC}°C
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{day.summary}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {tx('Kérj le egy magyar várost a 7 napos előrejelzéshez.')}
              </p>
            )}
          </div>

          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Sunrise className="h-4 w-4 text-slate-700" />
                {tx('Napkelte, Holdfázis & Csillagászat')}
              </h3>
              {astro && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500">{tx('Napkelte / Napnyugta')}</div>
                      <div className="font-semibold tabular-nums mt-0.5">
                        {astro.sunriseLocalHHMM} – {astro.sunsetLocalHHMM}
                      </div>
                    </div>
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500">{tx('Nappal hossza')}</div>
                      <div className="font-semibold tabular-nums mt-0.5">
                        {astro.daylightHours} ó
                      </div>
                    </div>
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5">
                      <Moon className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                      <div>
                        <div className="font-semibold">{astro.moonPhaseNameHu}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {astro.moonIlluminationPct}%
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {astro.upcomingAstronomyEvents.map((ev) => (
                      <div
                        key={`${ev.date}-${ev.name}`}
                        className="flex justify-between gap-2 p-2 bg-slate-50 rounded border border-slate-200"
                      >
                        <span className="font-medium text-slate-800">{ev.name}</span>
                        <span className="font-mono text-slate-500 shrink-0">{ev.date}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-slate-700" />
                {tx('Magyar Ünnepnapok & Hosszú Hétvégék')}
              </h3>
              {holidays && (
                <div className="space-y-2 text-xs max-h-52 overflow-y-auto">
                  {holidays.longWeekends.map((lw) => (
                    <div
                      key={`${lw.startDate}-${lw.holidayName}`}
                      className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg flex justify-between gap-2"
                    >
                      <span className="font-medium text-emerald-950">{lw.holidayName}</span>
                      <span className="font-mono text-emerald-800 shrink-0">
                        {lw.startDate} → {lw.endDate} ({lw.daysCount} d)
                      </span>
                    </div>
                  ))}
                  {holidays.holidays.map((h) => (
                    <div
                      key={h.date}
                      className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2"
                    >
                      <span>{h.name}</span>
                      <span className="font-mono text-slate-500 shrink-0">
                        {h.date} ({h.weekdayHu})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Transit & Route */}
      {section === 'transit_route' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Train className="h-4 w-4 text-slate-700" />
              {tx('MÁV / BKK / Volán Késés-figyelő')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/transit',
                  {
                    operator: trOperator,
                    lineOrTrain: trLine,
                    routeLabel: trRoute,
                    scheduledTime: trTime,
                    expectedDelayMin: Number(trDelay) || 0,
                    sourceUrl: trUrl || undefined,
                  },
                  tx('Járatfigyelés mentve.')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <select
                value={trOperator}
                onChange={(e) => setTrOperator(e.target.value as TransitWatchItem['operator'])}
                aria-label={tx('Közlekedési szolgáltató')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="MAV">MÁV</option>
                <option value="BKK">BKK</option>
                <option value="VOLAN">Volánbusz</option>
                <option value="OTHER">{tx('Egyéb')}</option>
              </select>
              <input
                type="text"
                value={trLine}
                onChange={(e) => setTrLine(e.target.value)}
                aria-label={tx('Járatszám')}
                placeholder={tx('Járat / vonat (pl. IC 652)')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={trRoute}
                onChange={(e) => setTrRoute(e.target.value)}
                aria-label={tx('Útvonal')}
                placeholder={tx('Útvonal megnevezése')}
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={trTime}
                onChange={(e) => setTrTime(e.target.value)}
                aria-label={tx('Menetrendi indulás')}
                placeholder="08:23"
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min="0"
                value={trDelay}
                onChange={(e) => setTrDelay(e.target.value)}
                aria-label={tx('Becsült késés (perc)')}
                placeholder={tx('Késés (perc)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                value={trUrl}
                onChange={(e) => setTrUrl(e.target.value)}
                aria-label={tx('Nyilvános menetrendi URL')}
                placeholder={tx('Opcionális nyilvános JSON/web URL (SSRF-védett)')}
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Járat figyelése')}
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(data?.transitWatchItems || []).length === 0 ? (
                <p className="text-xs text-slate-500">{tx('Nincs felvett járatfigyelő.')}</p>
              ) : (
                data!.transitWatchItems.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        [{t.operator}] {t.lineOrTrain} · {t.routeLabel}
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        {t.scheduledTime} · +{t.expectedDelayMin} min · {t.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={tx('Járat törlése: {0}', t.lineOrTrain)}
                      onClick={async () => {
                        await fetch(`/api/batch07/travel/transit/${t.id}`, { method: 'DELETE' });
                        await loadOverview();
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Route className="h-4 w-4 text-slate-700" />
              {tx('Útvonaltervező & Indulási Idő Javaslat')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/routes',
                  {
                    origin: rtOrigin,
                    destination: rtDest,
                    mode: rtMode,
                    extraBufferMin: Number(rtBuffer) || 10,
                  },
                  tx('Indulási javaslat kiszámítva.')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={rtOrigin}
                onChange={(e) => setRtOrigin(e.target.value)}
                aria-label={tx('Kiindulópont')}
                placeholder={tx('Kiindulópont (pl. Budapest)')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={rtDest}
                onChange={(e) => setRtDest(e.target.value)}
                aria-label={tx('Célállomás')}
                placeholder={tx('Célállomás (pl. Győr)')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <select
                value={rtMode}
                onChange={(e) => setRtMode(e.target.value as TravelRouteSuggestion['mode'])}
                aria-label={tx('Utazási mód')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="car">{tx('Autó')}</option>
                <option value="rail">{tx('Vonat')}</option>
                <option value="transit">{tx('Tömegközlekedés')}</option>
                <option value="bike">{tx('Kerékpár')}</option>
              </select>
              <input
                type="number"
                min="0"
                value={rtBuffer}
                onChange={(e) => setRtBuffer(e.target.value)}
                aria-label={tx('Tartalék idő (perc)')}
                placeholder={tx('Tartalék (perc)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('Indulási terv számítása')}
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(data?.routeSuggestions || []).map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                >
                  <div className="font-semibold text-slate-900">
                    {r.origin} → {r.destination} ({r.distanceKm} km · {r.totalMinutes} min)
                  </div>
                  <div className="text-slate-600 mt-1">{r.summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Fuel, Vehicle, Packing */}
      {section === 'fuel_vehicle_packing' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Fuel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Fuel className="h-4 w-4 text-slate-700" />
              {tx('Üzemanyagár-figyelő')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/fuel',
                  {
                    fuel95Huf: Number(fuel95),
                    dieselHuf: Number(fuelDiesel),
                    stationLabel: fuelStation,
                  },
                  tx('Üzemanyagár rögzítve.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={fuel95}
                  onChange={(e) => setFuel95(e.target.value)}
                  aria-label={tx('95-ös benzin ára (Ft)')}
                  placeholder="95 (Ft)"
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  value={fuelDiesel}
                  onChange={(e) => setFuelDiesel(e.target.value)}
                  aria-label={tx('Gázolaj ára (Ft)')}
                  placeholder={tx('Gázolaj (Ft)')}
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                value={fuelStation}
                onChange={(e) => setFuelStation(e.target.value)}
                aria-label={tx('Töltőállomás / régió')}
                placeholder={tx('Állomás vagy város')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('Ár rögzítése')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.fuelPrices || []).map((f) => (
                <div
                  key={f.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold tabular-nums">
                      95: {f.fuel95Huf} Ft · D: {f.dieselHuf} Ft
                    </div>
                    <div className="text-[11px] text-slate-500">{f.stationLabel}</div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-600">
                    {f.trendDelta95Huf >= 0 ? `+${f.trendDelta95Huf}` : f.trendDelta95Huf} Ft
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Vehicle */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Car className="h-4 w-4 text-slate-700" />
              {tx('Autós karbantartás & Műszaki')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/vehicles',
                  {
                    vehicleOrAsset: vehName,
                    task: vehTask,
                    dueAtDate: vehDueDate,
                    dueAtKm: Number(vehDueKm) || undefined,
                  },
                  tx('Jármű-emlékeztető mentve.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={vehName}
                onChange={(e) => setVehName(e.target.value)}
                aria-label={tx('Jármű megnevezése')}
                placeholder={tx('Jármű')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={vehTask}
                onChange={(e) => setVehTask(e.target.value)}
                aria-label={tx('Karbantartási feladat')}
                placeholder={tx('Műszaki vizsga / olajcsere / biztosítás')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={vehDueDate}
                  onChange={(e) => setVehDueDate(e.target.value)}
                  aria-label={tx('Esedékesség dátuma')}
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  value={vehDueKm}
                  onChange={(e) => setVehDueKm(e.target.value)}
                  aria-label={tx('Km óra állás')}
                  placeholder="km"
                  className="px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Emlékeztető')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.vehicleMaintenance || []).map((v) => (
                <div
                  key={v.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
                >
                  <div>
                    <div
                      className={`font-semibold ${v.done ? 'line-through text-slate-400' : 'text-slate-900'}`}
                    >
                      {v.vehicleOrAsset}: {v.task}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {v.dueAtDate || ''} {v.dueAtKm ? `· ${v.dueAtKm} km` : ''} · {v.alertLevel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void patchJson(
                        `/api/batch07/travel/vehicles/${v.id}/toggle`,
                        {},
                        tx('Állapot frissítve.')
                      )
                    }
                    className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white hover:bg-slate-100"
                  >
                    {v.done ? tx('Visszavon') : tx('Kész')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Packing */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Luggage className="h-4 w-4 text-slate-700" />
              {tx('Utazási Csomaglisták & Check-in')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/packing',
                  {
                    tripTitle: packTitle,
                    destination: packDest,
                    template: packTemplate,
                    departureDate: new Date().toISOString().slice(0, 10),
                  },
                  tx('Csomaglista létrehozva.')
                );
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={packTitle}
                onChange={(e) => setPackTitle(e.target.value)}
                aria-label={tx('Utazás címe')}
                placeholder={tx('Utazás címe')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={packDest}
                  onChange={(e) => setPackDest(e.target.value)}
                  aria-label={tx('Úticél')}
                  placeholder={tx('Úticél')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <select
                  value={packTemplate}
                  onChange={(e) => setPackTemplate(e.target.value as typeof packTemplate)}
                  aria-label={tx('Csomaglista sablon')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="városnézés">{tx('Városnézés')}</option>
                  <option value="üzleti">{tx('Üzleti út')}</option>
                  <option value="túra">{tx('Túra')}</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Csomaglista sablonból')}
              </button>
            </form>
            <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
              {(data?.packingChecklists || []).map((list) => (
                <div
                  key={list.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {list.tripTitle} ({list.destination})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void patchJson(
                          `/api/batch07/travel/packing/${list.id}`,
                          { toggleCheckIn: true },
                          tx('Check-in állapot frissítve.')
                        )
                      }
                      className={`px-2 py-0.5 rounded text-[11px] border ${
                        list.checkInDone
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {list.checkInDone ? tx('Check-in kész') : tx('Check-in vár')}
                    </button>
                  </div>
                  {list.items.map((it) => (
                    <label key={it.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={it.packed}
                        onChange={() =>
                          void patchJson(
                            `/api/batch07/travel/packing/${list.id}`,
                            { itemId: it.id },
                            tx('Csomagtétel frissítve.')
                          )
                        }
                      />
                      <span
                        className={it.packed ? 'line-through text-slate-400' : 'text-slate-700'}
                      >
                        {it.label}
                      </span>
                    </label>
                  ))}
                  <div className="flex gap-1 pt-1">
                    <input
                      type="text"
                      value={packCustomItem[list.id] || ''}
                      onChange={(e) =>
                        setPackCustomItem((prev) => ({ ...prev, [list.id]: e.target.value }))
                      }
                      placeholder={tx('Egyéni tétel...')}
                      className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = (packCustomItem[list.id] || '').trim();
                        if (!txt) return;
                        void patchJson(
                          `/api/batch07/travel/packing/${list.id}`,
                          { newItemLabel: txt },
                          tx('Egyéni tétel hozzáadva.')
                        );
                        setPackCustomItem((prev) => ({ ...prev, [list.id]: '' }));
                      }}
                      className="px-2 py-1 text-[11px] bg-slate-900 text-white rounded"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Local Events & Cost Splitter */}
      {section === 'events_splits' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-700" />
              {tx('Helyi Események & Naptár-hozzáadás')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postJson(
                  '/api/batch07/travel/events',
                  evRssUrl.trim()
                    ? { rssOrJsonUrl: evRssUrl.trim(), city: evCity }
                    : { title: evTitle, city: evCity, venue: evVenue },
                  tx('Helyi esemény mentve.')
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                aria-label={tx('Esemény neve')}
                placeholder={tx('Esemény címe')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={evCity}
                onChange={(e) => setEvCity(e.target.value)}
                aria-label={tx('Város')}
                placeholder={tx('Város')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={evVenue}
                onChange={(e) => setEvVenue(e.target.value)}
                aria-label={tx('Helyszín')}
                placeholder={tx('Helyszín')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                value={evRssUrl}
                onChange={(e) => setEvRssUrl(e.target.value)}
                aria-label={tx('Nyilvános RSS URL')}
                placeholder={tx('Vagy nyilvános RSS feed URL')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
              >
                {tx('+ Esemény felvétele / importja')}
              </button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
              {(data?.localEvents || []).map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{ev.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {ev.city} · {ev.venue} · {ev.startsAt}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={ev.addedToCalendar}
                    onClick={() =>
                      void postJson(
                        `/api/batch07/travel/events/${ev.id}/calendar`,
                        {},
                        tx('Naptárba téve.')
                      )
                    }
                    className={`px-2.5 py-1 rounded text-[11px] font-medium shrink-0 ${
                      ev.addedToCalendar
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-900 text-white'
                    }`}
                  >
                    {ev.addedToCalendar ? tx('Naptárban') : tx('+ Naptárba')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" />
              {tx('Úti Költség-osztó & Elszámolás')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const participants = spParticipants
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                const res = (await postJson(
                  '/api/batch07/travel/splits',
                  { title: spTitle, currency: spCurrency, participants },
                  tx('Úti költség-csoport létrehozva.')
                )) as { group?: TripCostSplitGroup } | null;
                if (res?.group) setSpSelectedId(res.group.id);
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
            >
              <input
                type="text"
                value={spTitle}
                onChange={(e) => setSpTitle(e.target.value)}
                aria-label={tx('Költségcsoport neve')}
                placeholder={tx('Utazás / csoport')}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={spParticipants}
                onChange={(e) => setSpParticipants(e.target.value)}
                aria-label={tx('Résztvevők vesszővel')}
                placeholder="Anna, Béla, Csaba"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
              <div className="flex gap-1">
                <select
                  value={spCurrency}
                  onChange={(e) => setSpCurrency(e.target.value as 'HUF' | 'EUR')}
                  aria-label={tx('Pénznem')}
                  className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="HUF">HUF</option>
                  <option value="EUR">EUR</option>
                </select>
                <button
                  type="submit"
                  className="flex-1 px-2.5 py-1.5 bg-slate-900 text-white font-medium rounded-lg"
                >
                  {tx('+ Csoport')}
                </button>
              </div>
            </form>

            {activeSplitGroup && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={activeSplitGroup.id}
                    onChange={(e) => {
                      setSpSelectedId(e.target.value);
                      setSettlementView(null);
                    }}
                    aria-label={tx('Aktív költségcsoport')}
                    className="px-2 py-1 border border-slate-300 rounded bg-white font-semibold"
                  >
                    {(data?.tripSplitGroups || []).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title} ({g.currency})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(
                        `/api/batch07/travel/splits/${activeSplitGroup.id}/settlement`
                      );
                      if (r.ok) setSettlementView(await r.json());
                    }}
                    className="px-2.5 py-1 bg-white border border-slate-300 rounded font-medium hover:bg-slate-100"
                  >
                    {tx('Elszámolás számítása')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
                  <input
                    type="text"
                    value={spPayer}
                    onChange={(e) => setSpPayer(e.target.value)}
                    placeholder={tx('Fizető')}
                    className="px-2 py-1 border border-slate-300 rounded"
                  />
                  <input
                    type="number"
                    value={spAmount}
                    onChange={(e) => setSpAmount(e.target.value)}
                    placeholder={tx('Összeg')}
                    className="px-2 py-1 font-mono border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={spDesc}
                    onChange={(e) => setSpDesc(e.target.value)}
                    placeholder={tx('Tétel leírás')}
                    className="px-2 py-1 border border-slate-300 rounded"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const d = (await postJson(
                        `/api/batch07/travel/splits/${activeSplitGroup.id}/expenses`,
                        { payer: spPayer, amount: Number(spAmount), description: spDesc },
                        tx('Közös költség rögzítve.')
                      )) as { settlement?: typeof settlementView } | null;
                      if (d?.settlement) setSettlementView(d.settlement);
                    }}
                    className="px-2 py-1 bg-slate-900 text-white rounded font-medium"
                  >
                    {tx('+ Tétel')}
                  </button>
                </div>

                {settlementView && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded space-y-1">
                    <div className="font-semibold tabular-nums">
                      {tx('Összköltés:')} {settlementView.totalSpent.toLocaleString(intlLocale)}{' '}
                      {settlementView.currency}
                    </div>
                    {settlementView.transfers.length === 0 ? (
                      <div className="text-slate-500">{tx('Nincs kiegyenlítendő tartozás.')}</div>
                    ) : (
                      settlementView.transfers.map((trf, i) => (
                        <div key={i} className="font-mono text-[11px] text-slate-700">
                          {trf.from} → {trf.to}: {trf.amount.toLocaleString(intlLocale)}{' '}
                          {settlementView.currency}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
