import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CloudRain,
  DoorOpen,
  Flame,
  Gauge,
  Home,
  Lock,
  Play,
  PlugZap,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  CameraEventSummary,
  ClimateScheduleProfile,
  IrrigationZoneConfig,
  OpeningSensorAlert,
  PresenceAutomationRule,
  SeasonalVacationPlan,
  SmartHomeScene,
  SmartPlugEnergyReading,
  SpeakerAnnouncementLog,
  UtilityMeterAnomaly,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface SmartHomeOverview {
  scenes: SmartHomeScene[];
  energy: {
    pricePerKwhHuf: number;
    totalWatts: number;
    totalDailyKwh: number;
    totalDailyCostHuf: number;
    totalMonthlyCostHuf: number;
    readings: SmartPlugEnergyReading[];
  };
  presenceRules: PresenceAutomationRule[];
  climateProfiles: ClimateScheduleProfile[];
  openingAlerts: OpeningSensorAlert[];
  irrigationZones: IrrigationZoneConfig[];
  utilityAnomalies: UtilityMeterAnomaly[];
  vacationPlans: SeasonalVacationPlan[];
  speakerAnnouncements: SpeakerAnnouncementLog[];
  cameraEvents: CameraEventSummary[];
  cameraCloudUploadAllowed: boolean;
  energyKwhPriceHuf: number;
}

type StudioSection = 'scenes' | 'energy' | 'climate' | 'irrigation_meters' | 'vacation_tts_cam';

export const SmartHomeStudioPanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<StudioSection>('scenes');
  const [data, setData] = useState<SmartHomeOverview | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lastUndoId, setLastUndoId] = useState<string | null>(null);

  // F041 Custom Scene
  const [sceneName, setSceneName] = useState('');
  const [sceneEntity, setSceneEntity] = useState('light.nappali');
  const [sceneAction, setSceneAction] = useState('turn_on');

  // F042 Plug Energy
  const [plugName, setPlugName] = useState('Munkaállomás konnektor');
  const [plugWatts, setPlugWatts] = useState(85);
  const [kwhPrice, setKwhPrice] = useState(70);

  // F043 Presence
  const [presPerson, setPresPerson] = useState('Tulajdonos');
  const [presTarget, setPresTarget] = useState('192.168.1.42');
  const [presArrive, setPresArrive] = useState('Üdvözlő világítás');
  const [presLeave, setPresLeave] = useState('Takarékos mód');

  // F044 Climate
  const [climRoom, setClimRoom] = useState('Nappali');
  const [climCurr, setClimCurr] = useState(19.0);
  const [climTarget, setClimTarget] = useState(22.0);
  const [climTime, setClimTime] = useState('07:00');
  const [cycleEndTemp, setCycleEndTemp] = useState(21.5);
  const [cycleDuration, setCycleDuration] = useState(60);

  // F045 Opening sensor
  const [openName, setOpenName] = useState('Nappali teraszablak');
  const [openRoom, setOpenRoom] = useState('Nappali');
  const [openKind, setOpenKind] = useState<'window' | 'door'>('window');
  const [openIsOpen, setOpenIsOpen] = useState(true);
  const [openMins, setOpenMins] = useState(12);
  const [openHeating, setOpenHeating] = useState(true);

  // F046 Irrigation
  const [irrigName, setIrrigName] = useState('Hátsó kert gyep');
  const [irrigEntity, setIrrigEntity] = useState('switch.ontozo_1');
  const [irrigDur, setIrrigDur] = useState(15);
  const [irrigRainPct, setIrrigRainPct] = useState(40);

  // F047 Meter anomaly
  const [meterType, setMeterType] = useState<'water' | 'gas' | 'electricity'>('water');
  const [meterLabel, setMeterLabel] = useState('Fő vízóra');
  const [meterBaseline, setMeterBaseline] = useState(0.05);
  const [meterObserved, setMeterObserved] = useState(0.42);
  const [meterNightHrs, setMeterNightHrs] = useState(4);

  // F048 Vacation
  const [vacEntities, setVacEntities] = useState('light.nappali, light.eloter, light.emelet');
  const [vacStart, setVacStart] = useState(18);
  const [vacEnd, setVacEnd] = useState(23);

  // F049 Speaker
  const [ttsText, setTtsText] = useState('Figyelem: az esti ablakzárás javasolt.');
  const [ttsTarget, setTtsTarget] = useState('host_speaker');

  // F050 Camera Event
  const [camName, setCamName] = useState('Bejárati kamera');
  const [camLabel, setCamLabel] = useState<CameraEventSummary['detectedLabel']>('person');
  const [camConf, setCamConf] = useState(92);
  const [camNote, setCamNote] = useState('Kapubejáró');

  const load = useCallback(async () => {
    const res = await fetch('/api/batch04/smarthome/overview', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as SmartHomeOverview;
      setData(json);
      setKwhPrice(json.energyKwhPriceHuf || 70);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sections: Array<{ id: StudioSection; label: string; icon: React.ReactNode }> = [
    { id: 'scenes', label: tx('Jelenetek & Jelenlét'), icon: <Home className="h-3.5 w-3.5" /> },
    {
      id: 'energy',
      label: tx('Konnektor Energia & Költség'),
      icon: <PlugZap className="h-3.5 w-3.5" />,
    },
    { id: 'climate', label: tx('Klíma & Nyílászárók'), icon: <Flame className="h-3.5 w-3.5" /> },
    {
      id: 'irrigation_meters',
      label: tx('Öntözés & Közműóra'),
      icon: <CloudRain className="h-3.5 w-3.5" />,
    },
    {
      id: 'vacation_tts_cam',
      label: tx('Nyaralás, TTS & Kamera'),
      icon: <Camera className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {tx('Okosotthon Stúdió')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Jelenetek, energiafogyasztás, jelenlét, tanuló klíma, öntözés, közműfigyelő és helyi kamera összefoglaló.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSection(s.id);
                setStatusMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors ${
                section === s.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200">
          {statusMsg}
        </div>
      )}

      {section === 'scenes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                {tx('Jelenetek (Reggel / Este / Távozás / Egyedi)')}
              </h3>
              {lastUndoId && (
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/batch04/smarthome/scenes/undo', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ actionRecordId: lastUndoId }),
                    });
                    const d = (await r.json()) as { message?: string };
                    setStatusMsg(d.message || tx('Visszavonás elküldve.'));
                    setLastUndoId(null);
                    await Promise.all([load(), onRefreshState()]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-amber-300 bg-amber-50 text-amber-900 rounded"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {tx('Visszavonás')}
                </button>
              )}
            </div>

            <div className="space-y-2">
              {(data?.scenes || []).map((sc) => (
                <div
                  key={sc.id}
                  className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {sc.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {sc.description}
                      {sc.lastRunSummary ? ` · ${sc.lastRunSummary}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(
                          `/api/batch04/smarthome/scenes/${encodeURIComponent(sc.id)}/run`,
                          {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ dryRun: true }),
                          }
                        );
                        const d = (await r.json()) as { summary?: string };
                        setStatusMsg(d.summary || tx('Dry-run lefutott.'));
                        await load();
                      }}
                      className="px-2.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-900"
                    >
                      Dry-Run
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(
                          `/api/batch04/smarthome/scenes/${encodeURIComponent(sc.id)}/run`,
                          {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ dryRun: false }),
                          }
                        );
                        const d = (await r.json()) as {
                          summary?: string;
                          executedActions?: Array<{ actionRecordId?: string }>;
                        };
                        const undoTarget =
                          d.executedActions?.find((a) => a.actionRecordId)?.actionRecordId || null;
                        setLastUndoId(undoTarget);
                        setStatusMsg(d.summary || tx('Jelenet lefuttatva.'));
                        await Promise.all([load(), onRefreshState()]);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 text-white rounded"
                    >
                      <Play className="h-3 w-3" />
                      {tx('Indítás')}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!sceneName.trim()) return;
                await fetch('/api/batch04/smarthome/scenes', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: sceneName,
                    actions: [
                      { label: sceneName, deviceIdOrEntity: sceneEntity, action: sceneAction },
                    ],
                  }),
                });
                setSceneName('');
                setStatusMsg(tx('Új jelenet elmentve.'));
                await load();
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                value={sceneName}
                onChange={(e) => setSceneName(e.target.value)}
                placeholder={tx('Egyedi jelenet neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={sceneEntity}
                onChange={(e) => setSceneEntity(e.target.value)}
                placeholder="light.nappali"
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <select
                value={sceneAction}
                onChange={(e) => setSceneAction(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              >
                <option value="turn_on">{tx('Bekapcsolás')}</option>
                <option value="turn_off">{tx('Kikapcsolás')}</option>
                <option value="eco_mode">{tx('Takarékos mód')}</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded"
              >
                {tx('+ Jelenet mentése')}
              </button>
            </form>
          </div>

          {/* F043 Presence */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Users className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                {tx('Jelenlét-alapú automatika (Wifi / LAN)')}
              </h3>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/batch04/smarthome/presence/evaluate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({}),
                  });
                  const d = (await r.json()) as {
                    checkedCount: number;
                    transitions: Array<{ personLabel: string; transition: string }>;
                  };
                  setStatusMsg(
                    tx(
                      'Jelenlét ellenőrizve ({0} szabály, {1} változás).',
                      d.checkedCount,
                      d.transitions.length
                    )
                  );
                  await load();
                }}
                className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800"
              >
                {tx('Kiértékelés most')}
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await fetch('/api/batch04/smarthome/presence', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    personLabel: presPerson,
                    phoneMacOrIp: presTarget,
                    onArriveAction: presArrive,
                    onLeaveAction: presLeave,
                  }),
                });
                const d = (await r.json()) as { error?: string };
                if (!r.ok) setStatusMsg(d.error || 'Hiba');
                else setStatusMsg(tx('Jelenlét-szabály rögzítve.'));
                await load();
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            >
              <input
                type="text"
                value={presPerson}
                onChange={(e) => setPresPerson(e.target.value)}
                placeholder={tx('Személy neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={presTarget}
                onChange={(e) => setPresTarget(e.target.value)}
                placeholder={tx('Telefon LAN IP vagy MAC')}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={presArrive}
                onChange={(e) => setPresArrive(e.target.value)}
                placeholder={tx('Hazaérkezés művelet')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={presLeave}
                  onChange={(e) => setPresLeave(e.target.value)}
                  placeholder={tx('Távozás művelet')}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded shrink-0"
                >
                  {tx('Mentés')}
                </button>
              </div>
            </form>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {(data?.presenceRules || []).map((pr) => (
                <div
                  key={pr.id}
                  className="p-2.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex justify-between items-center"
                >
                  <div>
                    <span className="font-semibold">{pr.personLabel}</span>{' '}
                    <span className="font-mono text-[11px] text-slate-500">
                      ({pr.phoneMacOrIp})
                    </span>
                    <div className="text-[11px] text-slate-500">
                      → {pr.onArriveAction} / {pr.onLeaveAction}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-semibold ${pr.currentlyHome ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}
                  >
                    {pr.currentlyHome ? tx('ITTHON') : tx('TÁVOL')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'energy' && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-slate-500">{tx('Összteljesítmény')}</div>
              <div className="text-lg font-mono font-bold tabular-nums">
                {data?.energy.totalWatts ?? 0} W
              </div>
            </div>
            <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-slate-500">{tx('Napi fogyasztás')}</div>
              <div className="text-lg font-mono font-bold tabular-nums">
                {data?.energy.totalDailyKwh ?? 0} kWh
              </div>
            </div>
            <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-slate-500">{tx('Napi becsült költség')}</div>
              <div className="text-lg font-mono font-bold tabular-nums">
                {data?.energy.totalDailyCostHuf ?? 0} Ft
              </div>
            </div>
            <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-slate-500">{tx('Havi előrejelzés')}</div>
              <div className="text-lg font-mono font-bold tabular-nums">
                {data?.energy.totalMonthlyCostHuf ?? 0} Ft
              </div>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await fetch('/api/settings', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ energyKwhPriceHuf: Number(kwhPrice) || 70 }),
              });
              await fetch('/api/batch04/smarthome/energy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  deviceName: plugName,
                  watts: Number(plugWatts) || 0,
                  pricePerKwhHuf: Number(kwhPrice) || 70,
                }),
              });
              setStatusMsg(tx('Okoskonnektor fogyasztás rögzítve.'));
              await load();
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              value={plugName}
              onChange={(e) => setPlugName(e.target.value)}
              placeholder={tx('Konnektor neve')}
              className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
            />
            <input
              type="number"
              min="0"
              value={plugWatts}
              onChange={(e) => setPlugWatts(Number(e.target.value))}
              placeholder="Watt"
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
            />
            <input
              type="number"
              min="1"
              value={kwhPrice}
              onChange={(e) => setKwhPrice(Number(e.target.value))}
              placeholder="HUF/kWh"
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded"
            >
              {tx('+ Mérés rögzítése')}
            </button>
          </form>

          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {(data?.energy.readings || []).map((r) => (
              <div
                key={r.id}
                className="p-2.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex justify-between"
              >
                <span className="font-semibold">{r.deviceName}</span>
                <span className="font-mono tabular-nums">
                  {r.watts} W · {r.dailyKwh} kWh/nap · {r.dailyCostHuf} Ft/nap (
                  {r.monthlyProjectedCostHuf} Ft/hó)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'climate' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-slate-600" />
              {tx('Tanuló előmelegítésű klíma-időprogram')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/climate', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    room: climRoom,
                    currentTempC: Number(climCurr),
                    targetTempC: Number(climTarget),
                    targetTimeHHMM: climTime,
                    completedCycle: {
                      startTempC: Number(climCurr),
                      endTempC: Number(cycleEndTemp),
                      durationMin: Number(cycleDuration),
                    },
                  }),
                });
                setStatusMsg(tx('Klíma profil frissítve és felfűtési meredekség tanulva.'));
                await load();
              }}
              className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs"
            >
              <input
                type="text"
                value={climRoom}
                onChange={(e) => setClimRoom(e.target.value)}
                placeholder={tx('Helyiség')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                step="0.5"
                value={climCurr}
                onChange={(e) => setClimCurr(Number(e.target.value))}
                placeholder={tx('Jelenlegi °C')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                step="0.5"
                value={climTarget}
                onChange={(e) => setClimTarget(Number(e.target.value))}
                placeholder={tx('Cél °C')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={climTime}
                onChange={(e) => setClimTime(e.target.value)}
                placeholder="07:00"
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                step="0.5"
                value={cycleEndTemp}
                onChange={(e) => setCycleEndTemp(Number(e.target.value))}
                placeholder={tx('Mért végfok (°C)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                min="5"
                value={cycleDuration}
                onChange={(e) => setCycleDuration(Number(e.target.value))}
                placeholder={tx('Felfűtés (perc)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <button
                type="submit"
                className="col-span-2 sm:col-span-3 px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Előmelegítés számítása & Tanulás')}
              </button>
            </form>
            <div className="space-y-1.5">
              {(data?.climateProfiles || []).map((cp) => (
                <div
                  key={cp.id}
                  className="p-2.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <div className="font-semibold">
                    {cp.room}: {cp.currentTempC}°C → {cp.targetTempC}°C ({cp.targetTimeHHMM}-re)
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    {tx('Tanult meredekség')}: {cp.learnedSlopeCPerHour}°C/ó ·{' '}
                    {tx('Ajánlott indulás')}: {cp.recommendedStartHHMM} ({cp.preheatMinutesNeeded}{' '}
                    p)
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <DoorOpen className="h-4 w-4 text-slate-600" />
              {tx('Ablak / ajtó nyitva figyelmeztetés')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/openings/check', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    sensorName: openName,
                    room: openRoom,
                    kind: openKind,
                    isOpen: openIsOpen,
                    openMinutes: Number(openMins),
                    heatingActive: openHeating,
                  }),
                });
                setStatusMsg(tx('Nyílászáró állapot kiértékelve.'));
                await load();
              }}
              className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs"
            >
              <input
                type="text"
                value={openName}
                onChange={(e) => setOpenName(e.target.value)}
                placeholder={tx('Szenzor')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={openRoom}
                onChange={(e) => setOpenRoom(e.target.value)}
                placeholder={tx('Helyiség')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <select
                value={openKind}
                onChange={(e) => setOpenKind(e.target.value as 'window' | 'door')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              >
                <option value="window">{tx('Ablak')}</option>
                <option value="door">{tx('Ajtó')}</option>
              </select>
              <input
                type="number"
                min="0"
                value={openMins}
                onChange={(e) => setOpenMins(Number(e.target.value))}
                placeholder={tx('Nyitva (perc)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <label className="inline-flex items-center gap-1.5 px-2">
                <input
                  type="checkbox"
                  checked={openIsOpen}
                  onChange={(e) => setOpenIsOpen(e.target.checked)}
                />
                <span>{tx('Nyitva')}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 px-2">
                <input
                  type="checkbox"
                  checked={openHeating}
                  onChange={(e) => setOpenHeating(e.target.checked)}
                />
                <span>{tx('Fűtés aktív')}</span>
              </label>
              <button
                type="submit"
                className="col-span-2 sm:col-span-3 px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Szenzor kiértékelése')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {(data?.openingAlerts || []).map((al) => (
                <div
                  key={al.id}
                  className={`p-2 rounded border text-xs ${al.alertSeverity === 'critical' ? 'bg-red-50 border-red-200 text-red-900' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}
                >
                  {al.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'irrigation_meters' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <CloudRain className="h-4 w-4 text-slate-600" />
              {tx('Időjárás-alapú öntözés')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/irrigation', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: irrigName,
                    entityOrAdapterId: irrigEntity,
                    durationMinutes: Number(irrigDur),
                    skipRainProbabilityPct: Number(irrigRainPct),
                  }),
                });
                setStatusMsg(tx('Öntözési zóna mentve.'));
                await load();
              }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                value={irrigName}
                onChange={(e) => setIrrigName(e.target.value)}
                placeholder={tx('Zóna neve')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={irrigEntity}
                onChange={(e) => setIrrigEntity(e.target.value)}
                placeholder="switch.ontozo_1"
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                min="1"
                value={irrigDur}
                onChange={(e) => setIrrigDur(Number(e.target.value))}
                placeholder={tx('Időtartam (perc)')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={irrigRainPct}
                  onChange={(e) => setIrrigRainPct(Number(e.target.value))}
                  placeholder={tx('Eső küszöb %')}
                  className="w-24 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="flex-1 px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
                >
                  {tx('+ Zóna')}
                </button>
              </div>
            </form>
            <div className="space-y-1.5">
              {(data?.irrigationZones || []).map((z) => (
                <div
                  key={z.id}
                  className="p-2.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex justify-between items-center gap-2"
                >
                  <div>
                    <div className="font-semibold">
                      {z.name} ({z.durationMinutes} p)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {z.lastDecisionReason || tx('Még nem futott')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(
                        `/api/batch04/smarthome/irrigation/${encodeURIComponent(z.id)}/run`,
                        {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ dryRun: true }),
                        }
                      );
                      const d = (await r.json()) as { reason?: string };
                      setStatusMsg(d.reason || tx('Öntözés ellenőrizve.'));
                      await load();
                    }}
                    className="px-2.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-900 shrink-0"
                  >
                    {tx('Dry-Run ellenőrzés')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Gauge className="h-4 w-4 text-slate-600" />
              {tx('Víz / Gáz / Villanyóra anomália-észlelő')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/meters/check', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    meterType,
                    meterLabel,
                    currentReading: 120.5,
                    unit: meterType === 'electricity' ? 'kWh' : 'm3',
                    baselineHourlyRate: Number(meterBaseline),
                    observedHourlyRate: Number(meterObserved),
                    continuousNightFlowHours: Number(meterNightHrs),
                  }),
                });
                setStatusMsg(tx('Közműóra mérés kiértékelve.'));
                await load();
              }}
              className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs"
            >
              <select
                value={meterType}
                onChange={(e) => setMeterType(e.target.value as typeof meterType)}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              >
                <option value="water">{tx('Vízóra')}</option>
                <option value="gas">{tx('Gázóra')}</option>
                <option value="electricity">{tx('Villanyóra')}</option>
              </select>
              <input
                type="text"
                value={meterLabel}
                onChange={(e) => setMeterLabel(e.target.value)}
                placeholder={tx('Mérőóra neve')}
                className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                step="0.01"
                value={meterBaseline}
                onChange={(e) => setMeterBaseline(Number(e.target.value))}
                placeholder={tx('Normál/óra')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                step="0.01"
                value={meterObserved}
                onChange={(e) => setMeterObserved(Number(e.target.value))}
                placeholder={tx('Mért/óra')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                min="0"
                value={meterNightHrs}
                onChange={(e) => setMeterNightHrs(Number(e.target.value))}
                placeholder={tx('Éjszakai órák')}
                className="px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <button
                type="submit"
                className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Anomália teszt')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {(data?.utilityAnomalies || []).map((an) => (
                <div
                  key={an.id}
                  className={`p-2 rounded border text-xs ${an.severity === 'critical' ? 'bg-red-50 border-red-200 text-red-900' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}
                >
                  {an.diagnosis}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'vacation_tts_cam' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* F048 Vacation */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Sun className="h-4 w-4 text-slate-600" />
              {tx('Nyaralás világítási sablon')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/vacation', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    startHour: Number(vacStart),
                    endHour: Number(vacEnd),
                    entityOrDeviceIds: vacEntities
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  }),
                });
                setStatusMsg(tx('Véletlenszerű nyaralási világítási terv legenerálva.'));
                await load();
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={vacEntities}
                onChange={(e) => setVacEntities(e.target.value)}
                placeholder="light.nappali, light.eloter"
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={vacStart}
                  onChange={(e) => setVacStart(Number(e.target.value))}
                  className="w-20 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                />
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={vacEnd}
                  onChange={(e) => setVacEnd(Number(e.target.value))}
                  className="w-20 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="flex-1 px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
                >
                  {tx('Terv generálása')}
                </button>
              </div>
            </form>
            {(data?.vacationPlans || []).slice(0, 2).map((vp) => (
              <div
                key={vp.id}
                className="p-2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono space-y-0.5"
              >
                <div className="font-sans font-semibold">{vp.name}</div>
                {vp.generatedSchedule.map((g, i) => (
                  <div key={i}>
                    {g.entityOrDeviceId}: {g.onHHMM}–{g.offHHMM} (
                    {g.jitterMin >= 0 ? `+${g.jitterMin}` : g.jitterMin}p)
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* F049 Smart Speaker TTS */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Volume2 className="h-4 w-4 text-slate-600" />
              {tx('Okoshangszóró bejelentés (TTS)')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/announce', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ text: ttsText, speakerTarget: ttsTarget, dryRun: true }),
                });
                setStatusMsg(tx('Hangos bejelentés naplózva (Dry-Run).'));
                await load();
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={ttsText}
                onChange={(e) => setTtsText(e.target.value)}
                placeholder={tx('Bejelentés szövege...')}
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ttsTarget}
                  onChange={(e) => setTtsTarget(e.target.value)}
                  placeholder="host_speaker / media_player.nappali"
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
                >
                  {tx('Bejelentés')}
                </button>
              </div>
            </form>
            <div className="space-y-1 max-h-36 overflow-y-auto text-[11px]">
              {(data?.speakerAnnouncements || []).slice(0, 4).map((a) => (
                <div
                  key={a.id}
                  className="p-2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {a.detail}
                </div>
              ))}
            </div>
          </div>

          {/* F050 Local Camera Event Summary */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-slate-600" />
                {tx('Helyi kamera esemény-összefoglaló')}
              </h3>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${data?.cameraCloudUploadAllowed ? 'text-amber-700' : 'text-emerald-700 dark:text-emerald-400'}`}
              >
                {data?.cameraCloudUploadAllowed ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                {data?.cameraCloudUploadAllowed ? tx('Felhő opció BE') : tx('Csak helyi')}
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(data?.cameraCloudUploadAllowed)}
                onChange={async (e) => {
                  await fetch('/api/settings', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ cameraCloudUploadAllowed: e.target.checked }),
                  });
                  await Promise.all([load(), onRefreshState()]);
                }}
              />
              <span>{tx('Felhőbe küldés engedélyezése (alapból tiltva)')}</span>
            </label>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/camera-events', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    cameraId: 'cam-front',
                    cameraName: camName,
                    detectedLabel: camLabel,
                    confidencePct: Number(camConf),
                    motionRegionNote: camNote,
                    requestCloudSummary: true,
                  }),
                });
                setStatusMsg(tx('Kamera esemény összegzése kész.'));
                await load();
              }}
              className="grid grid-cols-2 gap-1.5 text-xs"
            >
              <input
                type="text"
                value={camName}
                onChange={(e) => setCamName(e.target.value)}
                className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <select
                value={camLabel}
                onChange={(e) => setCamLabel(e.target.value as CameraEventSummary['detectedLabel'])}
                className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              >
                <option value="person">{tx('Személy')}</option>
                <option value="vehicle">{tx('Jármű')}</option>
                <option value="package">{tx('Csomag')}</option>
                <option value="animal">{tx('Állat')}</option>
                <option value="motion">{tx('Mozgás')}</option>
              </select>
              <input
                type="number"
                min="0"
                max="100"
                value={camConf}
                onChange={(e) => setCamConf(Number(e.target.value))}
                className="px-2 py-1 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <button
                type="submit"
                className="px-2 py-1 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Esemény rögzítése')}
              </button>
            </form>
            <div className="space-y-1 max-h-36 overflow-y-auto text-[11px]">
              {(data?.cameraEvents || []).slice(0, 4).map((ce) => (
                <div
                  key={ce.id}
                  className="p-2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <div>{ce.summaryText}</div>
                  <div className="text-slate-400 font-mono">
                    {new Date(ce.capturedAt).toLocaleString(intlLocale)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
