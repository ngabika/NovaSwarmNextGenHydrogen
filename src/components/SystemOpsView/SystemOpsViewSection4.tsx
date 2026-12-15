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

export function SystemOpsViewSection4(props: { ctx: Record<string, any> }) {
  const {
    auditLogs,
    cronExpr,
    cronName,
    cronPrompt,
    cronTasks,
    diagData,
    docs,
    doctorData,
    envMsg,
    envVars,
    handleAddCron,
    handleTelegramCmd,
    hardeningData,
    intlLocale,
    loadDiagAndEnv,
    onRefreshState,
    pwInput,
    pwResult,
    setCronExpr,
    setCronName,
    setCronPrompt,
    setDoctorData,
    setEnvMsg,
    setEnvVars,
    setPwInput,
    setPwResult,
    setTgCmd,
    subTab,
    tgCmd,
    tgReply,
    tx,
  } = props.ctx;
  return (
    <>
      {subTab === 'diagnostics' && (
        <div className="space-y-6">
          {/* M54 Security Hardening, B3 Swarm Auto-Doctor, Ú53 Password HIBP */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-slate-700" />
                  {tx('Biztonsági Keményítési Pontszám')}
                </h3>
                {hardeningData && (
                  <span className="font-mono font-bold tabular-nums text-slate-900">
                    {hardeningData.score}% ({hardeningData.grade})
                  </span>
                )}
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {(hardeningData?.checks || []).map((c: any) => (
                  <div key={c.id} className="p-2 bg-slate-50 border border-slate-200 rounded">
                    <div className="flex justify-between gap-2 font-medium">
                      <span className={c.ok ? 'text-emerald-800' : 'text-amber-800'}>
                        [{c.ok ? tx('OK') : tx('HIÁNY')}] {c.label}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {c.ok ? c.points : 0}/{c.points}p
                      </span>
                    </div>
                    {!c.ok && <div className="text-[11px] text-slate-500 mt-0.5">{c.hint}</div>}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <HeartPulse className="h-4 w-4 text-slate-700" />
                  <span>{tx('Rendszer Gyorsjavító & Öngyógyítás')}</span>
                  <InfoHint
                    label={tx('Rendszer gyorsjavító')}
                    text={tx(
                      'Egy kattintással ellenőrzi az adatbázist, a kulcsok állapotát és elhárítja a kisebb elakadásokat.'
                    )}
                  />
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/system/doctor', { method: 'POST' });
                    if (r.ok) {
                      setDoctorData(await r.json());
                      await onRefreshState();
                    }
                  }}
                  className="px-3 py-1 bg-slate-900 text-white rounded font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Doktor Futtatása')}
                </button>
              </div>
              {doctorData ? (
                <div className="space-y-2">
                  <div className="font-mono text-slate-600">{doctorData.uptimeSummary}</div>
                  {doctorData.healedActions.map((a: any, i: any) => (
                    <div
                      key={i}
                      className="p-2 bg-emerald-50 border border-emerald-200 rounded text-emerald-900"
                    >
                      {a}
                    </div>
                  ))}
                  {doctorData.warnings.map((w: any, i: any) => (
                    <div
                      key={i}
                      className="p-2 bg-amber-50 border border-amber-200 rounded text-amber-900"
                    >
                      {w}
                    </div>
                  ))}
                  {doctorData.healedActions.length === 0 && doctorData.warnings.length === 0 && (
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded text-slate-700">
                      {tx('Minden alrendszer egészséges.')}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-500">
                  {tx(
                    'Indítsd el a Raj Auto-Doktort az API kulcs cooldown-ok, memória salience és uptime célok azonnali javításához.'
                  )}
                </p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-slate-700" />
                {tx('Jelszó Entrópia & HIBP k-Anonymity Ellenőrző')}
              </h3>
              <p className="text-[11px] text-slate-500">
                {tx(
                  'Csak a SHA-1 hash első 5 karaktere hagyja el a gépet; nyílt szövegű jelszó soha nem kerül továbbításra.'
                )}
              </p>
              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!pwInput) return;
                  const r = await fetch('/api/security/password-check', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password: pwInput }),
                  });
                  if (r.ok) setPwResult(await r.json());
                }}
                className="flex gap-2"
              >
                <input
                  type="password"
                  value={pwInput}
                  onChange={(e: any) => setPwInput(e.target.value)}
                  placeholder={tx('Tesztelendő jelszó...')}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium whitespace-nowrap shrink-0"
                >
                  {tx('Ellenőrzés')}
                </button>
              </form>
              {pwResult && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1 font-mono text-[11px] tabular-nums">
                  <div>
                    {tx('Hossz:')} {pwResult.length} {tx('kar.')} · {tx('Entrópia:')}{' '}
                    {pwResult.entropyBits} bit ({pwResult.strengthLabel})
                  </div>
                  <div
                    className={
                      pwResult.breached
                        ? 'text-red-700 font-semibold'
                        : 'text-emerald-800 font-semibold'
                    }
                  >
                    {pwResult.hibpChecked
                      ? pwResult.breached
                        ? tx('VESZÉLY: {0} adatszivárgásban szerepelt!', pwResult.breachCount)
                        : tx('Nem szerepel az ismert adatszivárgásokban (HIBP OK).')
                      : tx('HIBP offline ({0})', pwResult.hibpError || tx('nincs hálózat'))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* M25 Diagnostics */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 text-slate-700" />
                  {tx('Gazdagép Öndiagnosztika')}
                </h3>
                <button
                  type="button"
                  onClick={() => void loadDiagAndEnv()}
                  className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                >
                  {tx('Újraellenőrzés')}
                </button>
              </div>
              {diagData ? (
                <div className="space-y-1.5 text-xs">
                  <div className="font-mono text-slate-500">
                    {tx('Ellenőrizve:')}{' '}
                    {new Date(diagData.checkedAt).toLocaleTimeString(intlLocale)}
                  </div>
                  {(diagData.checks || []).map((chk: any, idx: any) => (
                    <div
                      key={idx}
                      className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2 font-mono"
                    >
                      <span
                        className={
                          chk.ok ? 'text-emerald-800 font-semibold' : 'text-amber-800 font-semibold'
                        }
                      >
                        [{chk.ok ? tx('OK') : 'WARN'}] {chk.name}
                      </span>
                      <span className="text-slate-600 truncate">{chk.detail}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">{tx('Ellenőrzés futtatása...')}</p>
              )}
            </div>

            {/* M26 Safe .env Config Editor */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  {tx('Biztonságos .env Konfig (Titkok maszkázva)')}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/system/env', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ vars: envVars }),
                    });
                    if (r.ok) setEnvMsg(tx('.env változók mentve.'));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  <Save className="h-3.5 w-3.5" />
                  {tx('.env Mentése')}
                </button>
              </div>
              {envMsg && <div className="text-xs font-mono text-emerald-700">{envMsg}</div>}
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {Object.entries(envVars).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-5 gap-2 items-center text-xs">
                    <span className="col-span-2 font-mono font-semibold text-slate-700 truncate">
                      {k}
                    </span>
                    <input
                      type="text"
                      value={v as any}
                      onChange={(e: any) =>
                        setEnvVars((prev: any) => ({ ...prev, [k]: e.target.value }))
                      }
                      className="col-span-3 px-2 py-1 font-mono border border-slate-300 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Cron, Telegram, Self Docs & Audit Export */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-600" />
                {tx('Cron Időzített Ágens Feladatok')}
              </h3>
              <form onSubmit={handleAddCron} className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cronName}
                    onChange={(e: any) => setCronName(e.target.value)}
                    placeholder={tx('Feladat neve')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={cronExpr}
                    onChange={(e: any) => setCronExpr(e.target.value)}
                    placeholder="0 8 * * *"
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                </div>
                <input
                  type="text"
                  value={cronPrompt}
                  onChange={(e: any) => setCronPrompt(e.target.value)}
                  placeholder={tx('Ágens prompt...')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                >
                  {tx('Cron Feladat Mentése')}
                </button>
              </form>
              <div className="space-y-1.5">
                {cronTasks.map((c: any) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between text-xs p-2 bg-slate-50 border border-slate-200 rounded"
                  >
                    <div>
                      <span className="font-semibold">{c.name}</span> ·{' '}
                      <span className="font-mono">{c.cronExpression}</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/cron/${c.id}`, { method: 'DELETE' });
                        await onRefreshState();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  {tx('Telegram Parancs Paritás')}
                </div>
                <form onSubmit={handleTelegramCmd} className="flex gap-2">
                  <input
                    type="text"
                    value={tgCmd}
                    onChange={(e: any) => setTgCmd(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
                  >
                    {tx('Futtatás')}
                  </button>
                </form>
                {tgReply && (
                  <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono whitespace-pre-wrap">
                    {tgReply}
                  </pre>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <h3 className="text-base font-semibold text-slate-900">
                  {tx('Beépített Önismereti Dokumentáció')}
                </h3>
                <pre className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-sans max-h-40 overflow-y-auto">
                  {docs}
                </pre>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    {tx('Audit Napló ({0})', auditLogs.length)}
                  </h3>
                  <div className="flex gap-2">
                    <a
                      href="/api/audit/export?format=csv"
                      download="novaswarm-audit.csv"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                    >
                      <Download className="h-3 w-3" />
                      {tx('CSV Export')}
                    </a>
                    <a
                      href="/api/audit/export?format=json"
                      download="novaswarm-audit.json"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                    >
                      <Download className="h-3 w-3" />
                      {tx('JSON Export')}
                    </a>
                  </div>
                </div>
                <div className="max-h-[240px] overflow-y-auto space-y-1.5">
                  {auditLogs
                    .slice(-30)
                    .reverse()
                    .map((log: any) => (
                      <div
                        key={log.id}
                        className="text-xs p-2 bg-slate-50 border border-slate-200 rounded flex justify-between gap-3"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-700">
                            [{log.type}]
                          </span>{' '}
                          <span className="font-medium text-slate-900">{log.sourceAgentName}:</span>{' '}
                          <span className="text-slate-700">{log.message}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {new Date(log.timestamp).toLocaleTimeString(intlLocale)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
