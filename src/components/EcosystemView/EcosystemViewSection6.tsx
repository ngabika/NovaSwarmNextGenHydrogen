import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Eye,
  GitBranch,
  Globe,
  HeartPulse,
  Home,
  ListChecks,
  Mail,
  Mic,
  Package,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Rss,
  Share2,
  Sliders,
  Timer,
  Trash2,
  Upload,
  Users,
  Wallet,
  Webhook,
  Workflow,
  Youtube,
} from 'lucide-react';
import type { NovaSwarmState, ScheduleAwareness, WorkflowStep } from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';

const SmartHomeStudioPanel = lazy(() =>
  import('../SmartHomeStudioPanel').then((m) => ({ default: m.SmartHomeStudioPanel }))
);

export function EcosystemViewSection6(props: { ctx: Record<string, any> }) {
  const {
    haStates,
    mqttMsg,
    mqttTopic,
    onRefreshState,
    setHaStates,
    setMqttMsg,
    setMqttTopic,
    setShEntity,
    setShKind,
    setShName,
    setSmartHomeSubMode,
    setStatusMsg,
    shEntity,
    shKind,
    shName,
    smartHomeSubMode,
    state,
    tab,
    tx,
  } = props.ctx;
  return (
    <>
      {tab === 'smarthome' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="smarthome-submode-studio"
                onClick={() => setSmartHomeSubMode('studio')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                  smartHomeSubMode === 'studio'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                {tx('Okosotthon Stúdió (Jelenetek, Energia, Klíma, Kamera)')}
              </button>
              <button
                type="button"
                data-testid="smarthome-submode-ha"
                onClick={() => setSmartHomeSubMode('ha')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                  smartHomeSubMode === 'ha'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                {tx('Home Assistant & MQTT Alapvezérlés')}
              </button>
            </div>
            <span className="text-[11px] text-slate-500">
              {tx('Szobákba rendezés és szokástanulás az Autonómia Központban érhető el.')}
            </span>
          </div>

          {smartHomeSubMode === 'studio' ? (
            <Suspense
              fallback={
                <div className="p-4 text-xs text-slate-500">
                  {tx('Okosotthon Stúdió betöltése...')}
                </div>
              }
            >
              <SmartHomeStudioPanel onRefreshState={onRefreshState} />
            </Suspense>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  {tx('Okosotthon (Home Assistant REST & MQTT)')}
                </h2>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/smarthome/ha/states');
                    const d = (await r.json()) as {
                      ok: boolean;
                      entities: Array<{ entity_id: string; state: string }>;
                      error?: string;
                    };
                    if (d.ok) setHaStates(d.entities);
                    else setStatusMsg(d.error || tx('HA nem érhető el'));
                  }}
                  className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded"
                >
                  {tx('HA Entitások Lekérése')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={mqttTopic}
                  onChange={(e: any) => setMqttTopic(e.target.value)}
                  placeholder="MQTT Topic"
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={mqttMsg}
                  onChange={(e: any) => setMqttMsg(e.target.value)}
                  placeholder={tx('MQTT Üzenet')}
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/smarthome/mqtt/publish', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ topic: mqttTopic, message: mqttMsg }),
                    });
                    const d = (await r.json()) as { message?: string };
                    setStatusMsg(d.message || tx('MQTT küldve'));
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded"
                >
                  {tx('MQTT Publikálás')}
                </button>
              </div>

              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!shName.trim() || !shEntity.trim()) return;
                  await fetch('/api/smarthome/devices', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: shName, kind: shKind, entityOrTopic: shEntity }),
                  });
                  setShName('');
                  setShEntity('');
                  await onRefreshState();
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  value={shName}
                  onChange={(e: any) => setShName(e.target.value)}
                  placeholder={tx('Eszköz neve')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <select
                  value={shKind}
                  onChange={(e: any) => setShKind(e.target.value as typeof shKind)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="home_assistant">Home Assistant</option>
                  <option value="mqtt">MQTT Topic</option>
                </select>
                <input
                  type="text"
                  value={shEntity}
                  onChange={(e: any) => setShEntity(e.target.value)}
                  placeholder={tx('light.nappali vagy topic')}
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded"
                >
                  {tx('+ Mentés')}
                </button>
              </form>

              {haStates.length > 0 && (
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {haStates.map((e: any) => (
                    <div
                      key={e.entity_id}
                      className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between text-xs font-mono"
                    >
                      <span>
                        {e.entity_id} = {e.state}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const domain = e.entity_id.split('.')[0];
                          await fetch('/api/smarthome/ha/call', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              domain,
                              service: 'toggle',
                              entityId: e.entity_id,
                            }),
                          });
                        }}
                        className="px-2 py-0.5 bg-white border border-slate-300 rounded"
                      >
                        {tx('Átkapcsolás')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
