import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  DollarSign,
  Home,
  KeyRound,
  Lock,
  Network,
  OctagonAlert,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Unlock,
  Zap,
} from 'lucide-react';
import type {
  AutonomousGoalCycle,
  AutonomyDecisionRecord,
  AutonomyRule,
  CircuitBreakerTaskRecord,
  CostAndEnergyReport,
  DeviceAdapterActionRecord,
  LanDeviceInventoryItem,
  PendingDeviceCredentialPrompt,
  SecuritySnapshot,
  Settings,
  SmartHomeHabitProposal,
  WeeklySelfEvaluationReport,
  WorldModelEdge,
  WorldModelNode,
} from '../../../../../shared/types';
import { useLocale } from '../../../../locales/translations';
import { AutonomyModeSelector } from '../../../AutonomyModeSelector';
import { CollapsibleSection } from '../../../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../../../utils/uiPrefs';

const ADAPTER_LABELS: Record<string, string> = {
  ssh: 'SSH',
  http_rest: 'HTTP/REST',
  mqtt: 'MQTT',
  home_assistant: 'Home Assistant',
  snmp: 'SNMP',
  openwrt_unifi: 'OpenWrt / UniFi',
  proxmox: 'Proxmox VE',
  synology_nas: 'Synology NAS',
  shelly_tasmota: 'Shelly / Tasmota',
  philips_hue: 'Philips Hue',
  ipp_printer: 'IPP',
  wol: 'Wake-on-LAN',
};

function isSecretFieldName(field: string): boolean {
  return /(pass|secret|token|key|community|pin)/i.test(field);
}

export function AutonomyCenterViewSection1Section1Part2(props: { ctx: Record<string, any> }) {
  const {
    busyAction,
    deviceActionName,
    deviceActionParams,
    deviceControlLog,
    habitProposals,
    handleDeviceControl,
    handleDiscover,
    handleSavePromptCreds,
    handleUndoDeviceAction,
    loadAll,
    networkData,
    onRefreshState,
    promptCredInputs,
    roomDrafts,
    scanTargetsInput,
    setDeviceActionName,
    setDeviceActionParams,
    setPromptCredInputs,
    setRoomDrafts,
    setScanTargetsInput,
    statusData,
    t,
    tx,
  } = props.ctx;
  return (
    <>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Network className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {t('autonomyLanDiscoveryTitle')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t('autonomyLanDiscoveryDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={scanTargetsInput}
              onChange={(e: any) => setScanTargetsInput(e.target.value)}
              placeholder={tx('Opc. cél IP-k (pl. 192.168.1.1, 192.168.1.50)')}
              className="w-full sm:w-80 px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/network/devices/suggest-rooms', { method: 'POST' });
                await Promise.all([loadAll(), onRefreshState()]);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Home className="h-3.5 w-3.5" />
              {tx('Szobák javaslása')}
            </button>
            <button
              type="button"
              disabled={busyAction === 'discover' || statusData.lockdownActive}
              onClick={() => void handleDiscover()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${busyAction === 'discover' ? 'animate-spin' : ''}`}
              />
              {busyAction === 'discover' ? t('autonomyLanScanning') : t('autonomyLanScanBtn')}
            </button>
          </div>
        </div>

        {/* Missing Device Credentials Prompts */}
        {networkData.pendingPrompts.length > 0 && (
          <div className="space-y-2.5">
            {networkData.pendingPrompts.map((prompt: any) => {
              const fields = promptCredInputs[prompt.id] || {};
              return (
                <div
                  key={prompt.id}
                  className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4 shrink-0" />
                      {prompt.message} ({prompt.ip} ·{' '}
                      {ADAPTER_LABELS[prompt.adapterType] || prompt.adapterType})
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(
                          `/api/network/prompts/${encodeURIComponent(prompt.id)}/dismiss`,
                          { method: 'POST' }
                        );
                        await loadAll();
                      }}
                      className="text-[11px] text-amber-800 dark:text-amber-300 hover:underline"
                    >
                      {tx('Mellőzés')}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {prompt.requiredFields.map((field: any) => (
                      <input
                        key={field}
                        type={isSecretFieldName(field) ? 'password' : 'text'}
                        value={fields[field] || ''}
                        onChange={(e: any) =>
                          setPromptCredInputs((prev: any) => ({
                            ...prev,
                            [prompt.id]: {
                              ...(prev[prompt.id] || {}),
                              [field]: e.target.value,
                            },
                          }))
                        }
                        placeholder={field}
                        className="px-2.5 py-1.5 text-xs font-mono border border-amber-300 dark:border-amber-700 rounded bg-white dark:bg-slate-900"
                      />
                    ))}
                    <button
                      type="button"
                      disabled={busyAction === `cred-${prompt.id}`}
                      onClick={() => void handleSavePromptCreds(prompt)}
                      className="px-3 py-1.5 text-xs font-semibold bg-amber-800 text-white rounded hover:bg-amber-900 whitespace-nowrap shrink-0"
                    >
                      {tx('Mentés Széfbe')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {deviceControlLog && (
          <pre className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono whitespace-pre-wrap">
            {deviceControlLog}
          </pre>
        )}

        {/* Inventory Grid */}
        {networkData.devices.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
            {tx(
              'Még nincs felderített helyi eszköz. Indíts LAN felderítést, vagy adj meg belső IP-címet.'
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {Object.entries(
              (networkData.devices as any[]).reduce<Record<string, LanDeviceInventoryItem[]>>(
                (acc: any, dev: any) => {
                  const roomKey = dev.room || dev.suggestedRoom || '__unassigned__';
                  if (!acc[roomKey]) acc[roomKey] = [];
                  acc[roomKey].push(dev);
                  return acc;
                },
                {}
              )
            ).map(([roomKey, roomDevs]) => (
              <div key={roomKey} className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Home className="h-3.5 w-3.5" />
                  <span>
                    {roomKey === '__unassigned__' ? tx('Nincs szobához rendelve') : roomKey}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    ({(roomDevs as any[]).length})
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(roomDevs as any[]).map((dev: any) => (
                    <div
                      key={dev.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {dev.hostname || dev.ip} · <span className="font-mono">{dev.ip}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                            {dev.vendor} ({dev.mac}) ·{' '}
                            {ADAPTER_LABELS[dev.adapterType] || dev.adapterType}
                          </div>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-semibold shrink-0 ${
                            dev.status === 'online'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : dev.status === 'needs_credentials'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-500'
                          }`}
                        >
                          {dev.status === 'online'
                            ? 'ONLINE'
                            : dev.status === 'needs_credentials'
                              ? tx('HITELESÍTÉS KELL')
                              : dev.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={roomDrafts[dev.id] ?? dev.room ?? dev.suggestedRoom ?? ''}
                          onChange={(e: any) =>
                            setRoomDrafts((p: any) => ({ ...p, [dev.id]: e.target.value }))
                          }
                          placeholder={tx('Szoba (pl. Nappali)')}
                          className="flex-1 px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const rName = (
                              roomDrafts[dev.id] ??
                              dev.room ??
                              dev.suggestedRoom ??
                              ''
                            ).trim();
                            if (!rName) return;
                            await fetch(`/api/network/devices/${encodeURIComponent(dev.id)}/room`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ room: rName }),
                            });
                            await Promise.all([loadAll(), onRefreshState()]);
                          }}
                          className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 hover:bg-slate-100"
                        >
                          {tx('Mentés')}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <input
                          type="text"
                          value={deviceActionName[dev.id] || ''}
                          onChange={(e: any) =>
                            setDeviceActionName((p: any) => ({ ...p, [dev.id]: e.target.value }))
                          }
                          placeholder={tx('Művelet (pl. toggle, status)')}
                          className="w-32 px-2 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          value={deviceActionParams[dev.id] || ''}
                          onChange={(e: any) =>
                            setDeviceActionParams((p: any) => ({ ...p, [dev.id]: e.target.value }))
                          }
                          placeholder={tx('Params JSON (opc.)')}
                          className="flex-1 min-w-28 px-2 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeviceControl(dev, 'status')}
                          className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          {tx('Állapot')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeviceControl(dev, 'read')}
                          className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          {tx('Olvasás')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeviceControl(dev, 'act', true)}
                          className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          Dry-Run
                        </button>
                        <button
                          type="button"
                          disabled={statusData.lockdownActive}
                          onClick={() => void handleDeviceControl(dev, 'act', false)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {tx('Végrehajtás')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent Device Action History with 1-Click Undo */}
        {networkData.actionHistory.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {tx('Legutóbbi Eszközműveletek & Visszavonás')}
            </div>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {networkData.actionHistory.slice(0, 12).map((act: any) => (
                <div
                  key={act.id}
                  className="p-2 rounded border border-slate-200 dark:border-slate-800 text-[11px] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold">{act.adapterType}</span> ·{' '}
                    <span className="font-mono">{act.action}</span> {act.dryRun ? '(dry-run) ' : ''}
                    —{' '}
                    <span className="text-slate-600 dark:text-slate-400">{act.resultSummary}</span>
                  </div>
                  {!act.dryRun && !act.undone && act.ok && act.priorState && (
                    <button
                      type="button"
                      disabled={busyAction === `undo-${act.id}`}
                      onClick={() => void handleUndoDeviceAction(act.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Undo2 className="h-3 w-3" />
                      {tx('Visszavonás')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        {/* B10: Smart Home Habit Learning Proposals */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-slate-600" />
              {tx('Okosotthon Szokástanulás')}
            </div>
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/network/habits/detect', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({}),
                });
                await Promise.all([loadAll(), onRefreshState()]);
              }}
              className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {tx('Szokások elemzése')}
            </button>
          </div>
          {habitProposals.length === 0 ? (
            <div className="text-xs text-slate-500">
              {tx(
                'Még nincs automatizmus-javaslat. Gyakori eszközműveletek után futtasd az elemzést.'
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {habitProposals.map((hp: any) => (
                <div
                  key={hp.id}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {hp.title}{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({hp.confidencePct}% · {hp.occurrenceCount}x)
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      {hp.description}
                    </div>
                  </div>
                  {hp.status === 'pending' ? (
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/network/habits/${encodeURIComponent(hp.id)}/resolve`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ decision: 'accepted' }),
                          });
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded"
                      >
                        {tx('Automatizmus létrehozása')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/network/habits/${encodeURIComponent(hp.id)}/resolve`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ decision: 'dismissed' }),
                          });
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="px-2.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded"
                      >
                        {tx('Elvetés')}
                      </button>
                    </div>
                  ) : (
                    <span className="font-mono text-[11px] text-slate-500">
                      {hp.status === 'accepted' ? tx('Létrehozva') : tx('Elutasítva')}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
