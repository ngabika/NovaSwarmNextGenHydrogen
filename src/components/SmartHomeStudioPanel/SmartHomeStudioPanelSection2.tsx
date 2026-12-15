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
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';

export function SmartHomeStudioPanelSection2(props: { ctx: Record<string, any> }) {
  const {
    camConf,
    camLabel,
    camName,
    camNote,
    data,
    intlLocale,
    load,
    onRefreshState,
    section,
    setCamConf,
    setCamLabel,
    setCamName,
    setStatusMsg,
    setTtsTarget,
    setTtsText,
    setVacEnd,
    setVacEntities,
    setVacStart,
    ttsTarget,
    ttsText,
    tx,
    vacEnd,
    vacEntities,
    vacStart,
  } = props.ctx;
  return (
    <>
      {section === 'vacation_tts_cam' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* F048 Vacation */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Sun className="h-4 w-4 text-slate-600" />
              {tx('Nyaralás világítási sablon')}
            </h3>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                await fetch('/api/batch04/smarthome/vacation', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    startHour: Number(vacStart),
                    endHour: Number(vacEnd),
                    entityOrDeviceIds: vacEntities
                      .split(',')
                      .map((s: any) => s.trim())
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
                onChange={(e: any) => setVacEntities(e.target.value)}
                placeholder="light.nappali, light.eloter"
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={vacStart}
                  onChange={(e: any) => setVacStart(Number(e.target.value))}
                  className="w-20 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
                />
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={vacEnd}
                  onChange={(e: any) => setVacEnd(Number(e.target.value))}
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
            {(data?.vacationPlans || []).slice(0, 2).map((vp: any) => (
              <div
                key={vp.id}
                className="p-2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono space-y-0.5"
              >
                <div className="font-sans font-semibold">{vp.name}</div>
                {vp.generatedSchedule.map((g: any, i: any) => (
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
              onSubmit={async (e: any) => {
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
                onChange={(e: any) => setTtsText(e.target.value)}
                placeholder={tx('Bejelentés szövege...')}
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ttsTarget}
                  onChange={(e: any) => setTtsTarget(e.target.value)}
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
              {(data?.speakerAnnouncements || []).slice(0, 4).map((a: any) => (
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
                onChange={async (e: any) => {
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
              onSubmit={async (e: any) => {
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
                onChange={(e: any) => setCamName(e.target.value)}
                className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <select
                value={camLabel}
                onChange={(e: any) =>
                  setCamLabel(e.target.value as CameraEventSummary['detectedLabel'])
                }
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
                onChange={(e: any) => setCamConf(Number(e.target.value))}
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
              {(data?.cameraEvents || []).slice(0, 4).map((ce: any) => (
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
    </>
  );
}
