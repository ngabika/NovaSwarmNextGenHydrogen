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
} from '../../../../shared/types';
import { useLocale } from '../../../locales/translations';
import { AutonomyModeSelector } from '../../AutonomyModeSelector';
import { CollapsibleSection } from '../../ui/SharedPrimitives';
import type { UiComplexityMode } from '../../../utils/uiPrefs';
import { AutonomyCenterViewSection1Section1Part1 } from './AutonomyCenterViewSection1Section1/AutonomyCenterViewSection1Section1Part1';
import { AutonomyCenterViewSection1Section1Part2 } from './AutonomyCenterViewSection1Section1/AutonomyCenterViewSection1Section1Part2';

const SecurityDefensePanel = lazy(() =>
  import('../../SecurityDefensePanel').then((m) => ({ default: m.SecurityDefensePanel }))
);

const NetworkDevicesStudioPanel = lazy(() =>
  import('../../NetworkDevicesStudioPanel').then((m) => ({ default: m.NetworkDevicesStudioPanel }))
);

const PrivacyCompliancePanel = lazy(() =>
  import('../../PrivacyCompliancePanel').then((m) => ({ default: m.PrivacyCompliancePanel }))
);

const AdvancedAutonomyPanel = lazy(() =>
  import('../../AdvancedAutonomyPanel').then((m) => ({ default: m.AdvancedAutonomyPanel }))
);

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

export function AutonomyCenterViewSection1Section1(props: { ctx: Record<string, any> }) {
  const {
    bannerMsg,
    busyAction,
    categoryLabels,
    costEnergy,
    decCategory,
    decHighImpact,
    decQuery,
    decisionsToRender,
    deviceActionName,
    deviceActionParams,
    deviceControlLog,
    editRuleForm,
    editingRuleId,
    goalInput,
    habitProposals,
    handleDeviceControl,
    handleDiscover,
    handleGoalCycle,
    handleRestoreSnapshot,
    handleSavePromptCreds,
    handleUndoDeviceAction,
    handleUnlock,
    handleWatchdog,
    intlLocale,
    latestBench,
    loadAll,
    networkData,
    nlPreviewText,
    nlRuleText,
    onNavigate,
    onOpenAdvancedSettings,
    onRefreshState,
    panelTab,
    promptCredInputs,
    roomDrafts,
    rulesList,
    scanTargetsInput,
    setBusyAction,
    setDecCategory,
    setDecHighImpact,
    setDecQuery,
    setDeviceActionName,
    setDeviceActionParams,
    setEditRuleForm,
    setEditingRuleId,
    setGoalInput,
    setNlPreviewText,
    setNlRuleText,
    setPromptCredInputs,
    setRoomDrafts,
    setScanTargetsInput,
    setUnlockPw,
    settings,
    statusData,
    t,
    tx,
    uiComplexityMode,
    unlockPw,
  } = props.ctx;
  return (
    <>
      {panelTab === 'defense' ? (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">{tx('Védelmi központ betöltése...')}</div>
          }
        >
          <SecurityDefensePanel onNavigate={onNavigate} onRefreshState={onRefreshState} />
        </Suspense>
      ) : panelTab === 'network_studio' ? (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Hálózati diagnosztika betöltése...')}
            </div>
          }
        >
          <NetworkDevicesStudioPanel onRefreshState={onRefreshState} />
        </Suspense>
      ) : panelTab === 'privacy_compliance' ? (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Adatvédelmi és megfelelési panel betöltése...')}
            </div>
          }
        >
          <PrivacyCompliancePanel settings={settings} onRefreshState={onRefreshState} />
        </Suspense>
      ) : panelTab === 'advanced_autonomy' ? (
        <Suspense
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tx('Haladó autonómia és tanulás panel betöltése...')}
            </div>
          }
        >
          <AdvancedAutonomyPanel settings={settings} onRefreshState={onRefreshState} />
        </Suspense>
      ) : (
        <>
          {/* Unlock form when LOCKDOWN is active */}
          {statusData.lockdownActive && (
            <form
              onSubmit={handleUnlock}
              className="bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-0.5 text-xs text-red-900 dark:text-red-200">
                <div className="font-bold flex items-center gap-1.5">
                  <Lock className="h-4 w-4 shrink-0" />
                  {t('autonomyUnderLockdown')} — {statusData.lockdownReason || 'LOCKDOWN'}
                </div>
                <div className="font-mono text-[11px] opacity-90">
                  Lockfile: {statusData.lockdownFilePath} ·{' '}
                  {statusData.lockdownFilePresent ? 'ON' : tx('memória-zár')}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={unlockPw}
                  onChange={(e: any) => setUnlockPw(e.target.value)}
                  placeholder={t('autonomyUnlockPlaceholder')}
                  className="px-3 py-1.5 text-xs border border-red-300 dark:border-red-700 rounded-lg bg-white dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'unlock'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  {busyAction === 'unlock' ? t('autonomyUnlocking') : t('autonomyUnlockBtn')}
                </button>
              </div>
            </form>
          )}

          {bannerMsg && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                bannerMsg.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
              }`}
            >
              {bannerMsg.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{bannerMsg.text}</span>
            </div>
          )}

          {settings && (
            <AutonomyModeSelector
              settings={settings}
              onRefreshState={onRefreshState}
              onOpenAdvancedSettings={onOpenAdvancedSettings}
            />
          )}

          {/* 3 Inviolable Guarantees Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {t('autonomyGuarantee1Title')}
                </span>
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {t('autonomyGuarantee1Entries', statusData.guarantees.appendOnlyAudit.entriesCount)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {tx('Hash-lánc:')}{' '}
                {statusData.guarantees.appendOnlyAudit.chainValid
                  ? t('autonomyGuarantee1Valid')
                  : t('autonomyGuarantee1Broken')}{' '}
                · Telegram anchor:{' '}
                {statusData.guarantees.appendOnlyAudit.lastAnchorDate || tx('ütemezve')}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {t('autonomyGuarantee2Title')}
                </span>
                <Lock className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              </div>
              <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
                {statusData.lockdownActive
                  ? t('autonomyGuarantee2Locked')
                  : t('autonomyGuarantee2Ready')}
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate">
                Telegram /stop · CLI lockdown · Web UI · Lockfile
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {t('autonomyGuarantee3Title')}
                </span>
                <button
                  type="button"
                  disabled={busyAction === 'watchdog'}
                  onClick={() => void handleWatchdog()}
                  className="px-2 py-0.5 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {busyAction === 'watchdog' ? '...' : t('autonomyGuarantee3WatchdogBtn')}
                </button>
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {t(
                  'autonomyGuarantee3Snapshots',
                  statusData.guarantees.securityRestore.snapshotsCount
                )}
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                {tx('Watchdog automata rollback')}:{' '}
                {statusData.guarantees.securityRestore.autoWatchdogRollback ? 'ON' : 'OFF'} ·{' '}
                {statusData.exceptionQueueCount}
              </div>
            </div>
          </div>

          {/* Cloud Failover Budget + Circuit Breaker + Autonomous Goal Loop */}
          <AutonomyCenterViewSection1Section1Part1
            ctx={{
              busyAction,
              goalInput,
              handleGoalCycle,
              latestBench,
              loadAll,
              onRefreshState,
              setBusyAction,
              setGoalInput,
              statusData,
              t,
              tx,
            }}
          />

          {/* LAN Discovery & 12-Adapter Device Control */}
          <AutonomyCenterViewSection1Section1Part2
            ctx={{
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
            }}
          />

          <CollapsibleSection
            title={tx(
              'Részletes diagnosztika: Pillanatképek, Világmodell, Döntési napló és Költségmonitor'
            )}
            subtitle={tx(
              '{0} pillanatkép · {1} világmodell csomópont · {2} döntési rekord',
              statusData.snapshots.length,
              statusData.worldModelNodes.length,
              decisionsToRender.length
            )}
            badgeText={uiComplexityMode === 'simple' ? tx('Haladó') : undefined}
            defaultOpen={uiComplexityMode === 'advanced'}
            forceOpen={uiComplexityMode === 'advanced' ? true : undefined}
          >
            <div className="space-y-6">
              {/* Security Snapshots & World Model */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <RotateCcw className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                    {t('autonomySnapshotsTitle')} ({statusData.snapshots.length})
                  </h3>
                  {statusData.snapshots.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      {tx('Még nincs mentett biztonsági pillanatkép.')}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {statusData.snapshots.map((snap: any, idx: any) => (
                        <div
                          key={snap.id}
                          className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">{snap.reason}</div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              #{idx + 1} · {snap.actor} ·{' '}
                              {new Date(snap.createdAt).toLocaleString(intlLocale)}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction === `restore-${idx + 1}`}
                            onClick={() => void handleRestoreSnapshot(idx + 1)}
                            className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            {tx('Visszaállítás')} ({idx + 1})
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Activity className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                      {t('autonomyWorldModelTitle')} ({statusData.worldModelNodes.length})
                    </h3>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/total-autonomy/world-model/refresh', { method: 'POST' });
                        await loadAll();
                      }}
                      className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      {t('autonomyRefresh')}
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {statusData.worldModelNodes.slice(0, 25).map((node: any) => (
                      <div
                        key={node.id}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-slate-500">
                            [{node.kind}]
                          </span>{' '}
                          <span className="font-medium">{node.label}</span>
                          {node.detail && (
                            <div className="text-[11px] text-slate-500 truncate">{node.detail}</div>
                          )}
                        </div>
                        <span
                          className={`font-mono text-[11px] font-semibold shrink-0 ${
                            node.status === 'critical'
                              ? 'text-red-700 dark:text-red-400'
                              : node.status === 'warning'
                                ? 'text-amber-700 dark:text-amber-400'
                                : node.status === 'offline'
                                  ? 'text-slate-500'
                                  : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {node.status.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Searchable Autonomy Decision Log */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Search className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                    {t('autonomyDecisionLogTitle')} ({decisionsToRender.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={decQuery}
                      onChange={(e: any) => setDecQuery(e.target.value)}
                      placeholder={tx('Keresés döntésben, indoklásban...')}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                    />
                    <select
                      value={decCategory}
                      onChange={(e: any) => setDecCategory(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                    >
                      {Object.entries(categoryLabels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v as any}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={decHighImpact}
                        onChange={(e: any) => setDecHighImpact(e.target.checked)}
                      />
                      <span>{tx('Csak nagy hatású')}</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {decisionsToRender.length === 0 ? (
                    <div className="text-xs text-slate-500 py-2">
                      {tx('Nincs a szűrőnek megfelelő döntési bejegyzés.')}
                    </div>
                  ) : (
                    decisionsToRender.map((dec: any) => (
                      <div
                        key={dec.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            <span className="font-mono text-[11px] text-slate-500 me-1.5">
                              [{dec.category}]
                            </span>
                            {dec.decision}
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-slate-500">
                            {dec.outcome.toUpperCase()} ·{' '}
                            {new Date(dec.createdAt).toLocaleString(intlLocale)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">
                          {tx('Indoklás:')} {dec.rationale}
                          {dec.rejectedAlternatives.length > 0 && (
                            <span> · [{dec.rejectedAlternatives.join(', ')}]</span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </CollapsibleSection>

          {/* B6: Rule-Based Automations ("Ha ... akkor") + NL Parser & Dry-Run */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Autonóm Szabálymotor („ha ... akkor”)')} ({rulesList.length})
              </h3>
              <button
                type="button"
                disabled={statusData.lockdownActive}
                onClick={async () => {
                  await fetch('/api/v6/rules/evaluate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ manualTrigger: false }),
                  });
                  await Promise.all([loadAll(), onRefreshState()]);
                }}
                className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {tx('Kiértékelés Most')}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={nlRuleText}
                onChange={(e: any) => setNlRuleText(e.target.value)}
                placeholder={tx('Írd le magyarul (pl. Ha a RAM 85% fölé megy akkor takarítás)...')}
                className="flex-1 min-w-[220px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={!nlRuleText.trim()}
                onClick={async () => {
                  const r = await fetch('/api/v6/rules/parse-nl', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: nlRuleText.trim(), save: false }),
                  });
                  const d = (await r.json()) as {
                    parsed?: {
                      name: string;
                      triggerKind: string;
                      thresholdValue: number;
                      actionKind: string;
                    };
                  };
                  if (d.parsed) {
                    setNlPreviewText(
                      `${d.parsed.name} (${d.parsed.triggerKind} >= ${d.parsed.thresholdValue} → ${d.parsed.actionKind})`
                    );
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                {tx('Csak Értelmezés')}
              </button>
              <button
                type="button"
                disabled={!nlRuleText.trim()}
                onClick={async () => {
                  const r = await fetch('/api/v6/rules/parse-nl', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: nlRuleText.trim(), save: true }),
                  });
                  if (r.ok) {
                    setNlRuleText('');
                    setNlPreviewText(null);
                    await Promise.all([loadAll(), onRefreshState()]);
                  }
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg disabled:opacity-50"
              >
                {tx('Szabály Értelmezése és Mentése')}
              </button>
            </div>

            {nlPreviewText && (
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono">
                {nlPreviewText}
              </div>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {rulesList.map((r: any) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                        {r.triggerKind} ({r.thresholdValue}) → {r.actionKind} [
                        {r.actionTarget || '-'}] · {tx('Max/óra:')} {r.maxRunsPerHour ?? 6}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v6/rules/${encodeURIComponent(r.id)}/dry-run`, {
                            method: 'POST',
                          });
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                      >
                        Dry-Run
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingRuleId === r.id) {
                            setEditingRuleId(null);
                          } else {
                            setEditingRuleId(r.id);
                            setEditRuleForm({
                              name: r.name,
                              thresholdValue: r.thresholdValue,
                              actionTarget: r.actionTarget,
                              maxRunsPerHour: r.maxRunsPerHour ?? 6,
                            });
                          }
                        }}
                        className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                      >
                        {tx('Szerkesztés')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v6/rules/${encodeURIComponent(r.id)}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ enabled: !r.enabled }),
                          });
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className={`px-2 py-1 text-[11px] rounded border font-semibold ${
                          r.enabled
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-300'
                        }`}
                      >
                        {r.enabled ? tx('Aktív') : tx('Szünet')}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Szabály törlése: {0}', r.name)}
                        onClick={async () => {
                          await fetch(`/api/v6/rules/${encodeURIComponent(r.id)}`, {
                            method: 'DELETE',
                          });
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {r.lastDryRunResult && (
                    <div className="text-[11px] font-mono text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1">
                      {tx('Utolsó Dry-Run:')} {r.lastDryRunResult.summary}
                    </div>
                  )}
                  {editingRuleId === r.id && (
                    <div className="p-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={editRuleForm.name}
                        onChange={(e: any) =>
                          setEditRuleForm({ ...editRuleForm, name: e.target.value })
                        }
                        className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <input
                        type="number"
                        value={editRuleForm.thresholdValue}
                        onChange={(e: any) =>
                          setEditRuleForm({
                            ...editRuleForm,
                            thresholdValue: Number(e.target.value),
                          })
                        }
                        className="px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <input
                        type="text"
                        value={editRuleForm.actionTarget}
                        onChange={(e: any) =>
                          setEditRuleForm({ ...editRuleForm, actionTarget: e.target.value })
                        }
                        className="px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v6/rules/${encodeURIComponent(r.id)}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(editRuleForm),
                          });
                          setEditingRuleId(null);
                          await Promise.all([loadAll(), onRefreshState()]);
                        }}
                        className="px-2.5 py-1 text-xs font-semibold bg-slate-900 text-white rounded"
                      >
                        {tx('Szabály mentése')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* B8: Cost & Energy Monitor */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <DollarSign className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              {tx('Költség & Energia Monitor')}
            </h3>
            {settings?.costEnergyMonitorEnabled === false ? (
              <div className="text-xs text-slate-500">
                {tx('A Költség & Energia Monitor ki van kapcsolva a Beállításokban.')}
              </div>
            ) : costEnergy ? (
              <div className="space-y-4 text-xs">
                {costEnergy.budgetWarningActive && costEnergy.budgetWarningMessage && (
                  <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-medium">
                    {costEnergy.budgetWarningMessage}
                  </div>
                )}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500">{tx('Napi AI költés')}</div>
                    <div className="text-base font-mono font-bold tabular-nums">
                      ${costEnergy.dailySpendUsd.toFixed(4)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500">{tx('Heti AI költés')}</div>
                    <div className="text-base font-mono font-bold tabular-nums">
                      ${costEnergy.weeklySpendUsd.toFixed(4)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500">{tx('Havi becsült költés')}</div>
                    <div className="text-base font-mono font-bold tabular-nums">
                      ${costEnergy.monthlyProjectedSpendUsd.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500">{tx('Becsült teljesítmény')}</div>
                    <div className="text-base font-mono font-bold tabular-nums">
                      {costEnergy.energy.estimatedWatts.toFixed(1)} W
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {costEnergy.energy.dailyKwh.toFixed(2)} kWh ·{' '}
                      {costEnergy.energy.monthlyEnergyCost.toFixed(0)} {costEnergy.energy.currency}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      {tx('Modell szerinti költség')}
                    </div>
                    {costEnergy.spendByModel.slice(0, 6).map((m: any) => {
                      const maxSpend = Math.max(
                        0.0001,
                        ...costEnergy.spendByModel.map((x: any) => x.spendUsd)
                      );
                      const pct = Math.max(
                        4,
                        Math.min(100, Math.round((m.spendUsd / maxSpend) * 100))
                      );
                      return (
                        <div key={m.modelId} className="space-y-0.5 font-mono text-[11px]">
                          <div className="flex justify-between">
                            <span className="truncate">{m.modelId}</span>
                            <span>
                              ${m.spendUsd.toFixed(4)} ({m.calls}x)
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 100 4"
                            className="w-full h-1.5 rounded bg-slate-200 dark:bg-slate-700"
                          >
                            <rect
                              x="0"
                              y="0"
                              width={pct}
                              height="4"
                              rx="2"
                              className="fill-slate-900 dark:fill-slate-200"
                            />
                          </svg>
                        </div>
                      );
                    })}
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      {tx('Kulcs szerinti költség')}
                    </div>
                    {costEnergy.spendByKey.slice(0, 6).map((k: any) => {
                      const maxSpend = Math.max(
                        0.0001,
                        ...costEnergy.spendByKey.map((x: any) => x.spendUsd)
                      );
                      const pct = Math.max(
                        4,
                        Math.min(100, Math.round((k.spendUsd / maxSpend) * 100))
                      );
                      return (
                        <div key={k.keyId} className="space-y-0.5 font-mono text-[11px]">
                          <div className="flex justify-between">
                            <span className="truncate">{k.keyLabel}</span>
                            <span>
                              ${k.spendUsd.toFixed(4)} ({k.calls}x)
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 100 4"
                            className="w-full h-1.5 rounded bg-slate-200 dark:bg-slate-700"
                          >
                            <rect
                              x="0"
                              y="0"
                              width={pct}
                              height="4"
                              rx="2"
                              className="fill-emerald-700 dark:fill-emerald-400"
                            />
                          </svg>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {costEnergy.optimizations.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {tx('Optimalizálási javaslatok:')}
                    </div>
                    {costEnergy.optimizations.map((opt: any, idx: any) => (
                      <div key={idx} className="text-[11px] text-slate-600 dark:text-slate-300">
                        • {opt}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </>
      )}
    </>
  );
}
