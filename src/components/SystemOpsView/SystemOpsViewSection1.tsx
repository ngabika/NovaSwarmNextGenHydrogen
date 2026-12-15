import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Activity,
  Box,
  Check,
  Clock,
  Cpu,
  Download,
  FileCode2,
  Flame,
  HardDrive,
  HeartPulse,
  History,
  KeyRound,
  Lock,
  Network,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
  ShieldCheck,
  Stethoscope,
  Terminal,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  ApprovalRequest,
  AuditLogEntry,
  BackupPoint,
  ClusterNode,
  CronTask,
  HardwareMetrics,
  LanguageCode,
  NovaSwarmState,
  OtaVersionStatus,
  PhoenixAutonomyStatus,
  SandboxCapabilities,
  Settings,
  SshHostProfile,
  SslWatchTarget,
  SudoCheckStatus,
  UptimeTarget,
} from '../../../shared/types';
import { useLocale } from '../../locales/translations';
import { InfoHint } from '../InfoHint';
import type { UiComplexityMode } from '../../utils/uiPrefs';

export function SystemOpsViewSection1(props: { ctx: Record<string, any> }) {
  const {
    backups,
    handleAddSsl,
    handleAddUptimeTarget,
    handleCreateBackup,
    handleOsUpgrade,
    handleResolveApproval,
    handleRestoreBackup,
    handleRunHeartbeat,
    handleRunUptimeChecks,
    hbResult,
    hbRunning,
    intlLocale,
    onRefreshState,
    pendingApprovals,
    phoenixAutonomy,
    phoenixSaving,
    setPhoenixSaving,
    setSslHost,
    setSslPort,
    setSudoChecking,
    setSudoLocal,
    setUpExpect,
    setUpName,
    setUpUrl,
    settings,
    sslHost,
    sslPort,
    sslTargets,
    subTab,
    sudoChecking,
    sudoLocal,
    t,
    tx,
    upChecking,
    upExpect,
    upName,
    upUrl,
    uptimeTargets,
  } = props.ctx;
  return (
    <>
      {subTab === 'ops' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-slate-700" />
                  {tx('Sudo (NOPASSWD) Jogosultság')}
                </h3>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                      sudoLocal?.hasNopasswd
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-red-50 border-red-300 text-red-800'
                    }`}
                  >
                    {sudoLocal
                      ? sudoLocal.hasNopasswd
                        ? tx('RENDBEN')
                        : tx('HIÁNYZIK')
                      : tx('Ellenőrzés...')}
                  </span>
                  <button
                    type="button"
                    disabled={sudoChecking}
                    onClick={async () => {
                      setSudoChecking(true);
                      try {
                        const r = await fetch('/api/system/sudo-check', { method: 'POST' });
                        if (r.ok) {
                          const data = (await r.json()) as { status?: SudoCheckStatus };
                          if (data.status) setSudoLocal(data.status);
                        }
                        await onRefreshState();
                      } finally {
                        setSudoChecking(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    {tx('Újraellenőrzés')}
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-700">
                {sudoLocal?.message ||
                  tx('Jelszó nélküli sudo (sudo -n true) állapot ellenőrzése...')}
              </p>
              {sudoLocal && !sudoLocal.hasNopasswd && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-800">
                    {tx('Manuális beállítás (a rendszer soha nem ír sudoers fájlt automatikusan):')}
                  </div>
                  <pre className="p-2 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
                    {`${sudoLocal.visudoCommand}\n${sudoLocal.sudoersLine}`}
                  </pre>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Flame className="h-4 w-4 text-slate-700" />
                  {tx('Phoenix Pillanatkép Őrszem')}
                </h3>
                <button
                  type="button"
                  disabled={phoenixSaving}
                  onClick={async () => {
                    setPhoenixSaving(true);
                    try {
                      await fetch('/api/v3/phoenix/snapshot', { method: 'POST' });
                      await onRefreshState();
                    } finally {
                      setPhoenixSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {phoenixSaving ? tx('Készítés...') : tx('Phoenix Pillanatkép Készítése')}
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  {tx('Legutóbbi pillanatkép:')}{' '}
                  <span className="font-mono font-semibold">
                    {phoenixAutonomy?.lastSnapshotAt
                      ? tx(
                          '{0} ({1} órája)',
                          new Date(phoenixAutonomy.lastSnapshotAt).toLocaleString(intlLocale),
                          phoenixAutonomy.ageHours ?? 0
                        )
                      : tx('Még nincs rögzített Phoenix mentés')}
                  </span>
                </div>
                {phoenixAutonomy?.staleWarning && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                    {phoenixAutonomy.warningMessage}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <HeartPulse className="h-4 w-4 text-slate-700" />
                  {tx('Autonóm Heartbeat')}
                </h3>
                <button
                  type="button"
                  disabled={hbRunning}
                  onClick={() => void handleRunHeartbeat()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {tx('Heartbeat Futtatása')}
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  {tx('Állapot:')}{' '}
                  <span className="font-mono font-semibold">
                    {settings.heartbeatEnabled
                      ? tx('Aktív ({0} perc)', settings.heartbeatIntervalMinutes)
                      : tx('Kikapcsolva')}
                  </span>
                </div>
                {settings.lastHeartbeatAt && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500">
                    {tx(
                      'Utolsó: {0}',
                      new Date(settings.lastHeartbeatAt).toLocaleString(intlLocale)
                    )}
                  </div>
                )}
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-mono text-slate-800">
                  {hbResult ||
                    settings.lastHeartbeatSummary ||
                    tx('Még nem futott heartbeat ciklus.')}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-slate-700" />
                  {tx('Two-Strikes Uptime & SSL Figyelő')}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/infra/ssl/check', { method: 'POST' });
                      await onRefreshState();
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    {tx('SSL Ellenőrzés')}
                  </button>
                  <button
                    type="button"
                    disabled={upChecking}
                    onClick={() => void handleRunUptimeChecks()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {tx('Uptime Fut')}
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleAddUptimeTarget}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  value={upName}
                  onChange={(e: any) => setUpName(e.target.value)}
                  placeholder={tx('Szolgáltatás neve')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="url"
                  value={upUrl}
                  onChange={(e: any) => setUpUrl(e.target.value)}
                  placeholder="http://localhost:3000/v1/models"
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={upExpect}
                  onChange={(e: any) => setUpExpect(e.target.value)}
                  placeholder={tx('Elvárt szöveg (opc.)')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tx('Uptime')}
                </button>
              </form>

              <form onSubmit={handleAddSsl} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={sslHost}
                  onChange={(e: any) => setSslHost(e.target.value)}
                  placeholder={tx('SSL Domain (pl. github.com)')}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <input
                  type="number"
                  value={sslPort}
                  onChange={(e: any) => setSslPort(Number(e.target.value))}
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {tx('+ SSL Figyelés')}
                </button>
              </form>

              <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
                {uptimeTargets.map((u: any) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div className="min-w-0">
                      <span
                        className={`font-mono font-bold uppercase me-2 ${u.status === 'up' ? 'text-emerald-700' : 'text-red-700'}`}
                      >
                        {u.status}
                      </span>
                      <span className="font-semibold text-slate-900">{u.name}</span>{' '}
                      <span className="font-mono text-slate-500">{u.url}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-slate-600">
                      <span>{u.lastLatencyMs !== null ? `${u.lastLatencyMs}ms` : '-'}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/uptime/${u.id}`, { method: 'DELETE' });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {sslTargets.map((s: any) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div className="font-mono">
                      <span className="font-semibold text-slate-900">
                        SSL {s.host}:{s.port}
                      </span>
                      {s.issuer ? ` · ${s.issuer}` : ''}
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
                      <span
                        className={
                          (s.daysRemaining ?? 99) < 14
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700'
                        }
                      >
                        {s.daysRemaining !== undefined && s.daysRemaining !== null
                          ? tx('{0} nap', s.daysRemaining)
                          : s.lastError || tx('Ellenőrzés...')}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/infra/ssl/${s.id}`, { method: 'DELETE' });
                          await onRefreshState();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Pending Destructive Approvals + Backups */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  {t('approvalsPending')} ({pendingApprovals.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void handleOsUpgrade()}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  {t('osUpgrade')}
                </button>
              </div>
              {pendingApprovals.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Nincs függőben lévő visszafordíthatatlan művelet.')}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingApprovals.map((app: any) => (
                    <div
                      key={app.id}
                      className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg space-y-2"
                    >
                      <div className="text-sm font-semibold text-slate-900">{app.title}</div>
                      <div className="text-xs font-mono text-slate-700">{app.commandOrTarget}</div>
                      {app.impactSummary && (
                        <div className="text-xs text-amber-900">{app.impactSummary}</div>
                      )}
                      {app.expiresAt && (
                        <div className="text-[11px] font-mono text-slate-500">
                          {tx(
                            'Lejárat: {0}',
                            new Date(app.expiresAt).toLocaleTimeString(intlLocale)
                          )}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleResolveApproval(app.id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-emerald-700 text-white rounded"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {t('approve')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResolveApproval(app.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-red-700 text-white rounded"
                        >
                          <X className="h-3.5 w-3.5" />
                          {t('reject')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                  <HardDrive className="h-4 w-4 text-slate-500" />
                  {tx('Biztonsági Mentések & Visszaállítás')}
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCreateBackup()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('createBackup')}
                </button>
              </div>
              <div className="space-y-2 max-h-[240px] overflow-y-auto">
                {backups.map((b: any) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-xs p-2.5 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div>
                      <div className="font-mono text-slate-800">{b.fileName}</div>
                      <div className="text-slate-500">
                        {b.destination === 'local_and_drive'
                          ? tx('Lokális + Google Drive')
                          : tx('Lokális')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRestoreBackup(b.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {tx('Visszaállítás')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
