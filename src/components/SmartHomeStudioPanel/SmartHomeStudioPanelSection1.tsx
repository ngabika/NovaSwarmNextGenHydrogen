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

export function SmartHomeStudioPanelSection1(props: { ctx: Record<string, any> }) {
  const {
    data,
    lastUndoId,
    load,
    onRefreshState,
    presArrive,
    presLeave,
    presPerson,
    presTarget,
    sceneAction,
    sceneEntity,
    sceneName,
    section,
    setLastUndoId,
    setPresArrive,
    setPresLeave,
    setPresPerson,
    setPresTarget,
    setSceneAction,
    setSceneEntity,
    setSceneName,
    setStatusMsg,
    tx,
  } = props.ctx;
  return (
    <>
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
              {(data?.scenes || []).map((sc: any) => (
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
                          d.executedActions?.find((a: any) => a.actionRecordId)?.actionRecordId ||
                          null;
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
              onSubmit={async (e: any) => {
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
                onChange={(e: any) => setSceneName(e.target.value)}
                placeholder={tx('Egyedi jelenet neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={sceneEntity}
                onChange={(e: any) => setSceneEntity(e.target.value)}
                placeholder="light.nappali"
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <select
                value={sceneAction}
                onChange={(e: any) => setSceneAction(e.target.value)}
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
              onSubmit={async (e: any) => {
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
                onChange={(e: any) => setPresPerson(e.target.value)}
                placeholder={tx('Személy neve')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={presTarget}
                onChange={(e: any) => setPresTarget(e.target.value)}
                placeholder={tx('Telefon LAN IP vagy MAC')}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={presArrive}
                onChange={(e: any) => setPresArrive(e.target.value)}
                placeholder={tx('Hazaérkezés művelet')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={presLeave}
                  onChange={(e: any) => setPresLeave(e.target.value)}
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
              {(data?.presenceRules || []).map((pr: any) => (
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
    </>
  );
}
