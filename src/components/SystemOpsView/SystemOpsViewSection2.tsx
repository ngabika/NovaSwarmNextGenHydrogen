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

export function SystemOpsViewSection2(props: { ctx: Record<string, any> }) {
  const {
    diffPath,
    diffReplace,
    diffSearch,
    gitHistory,
    handleApplyOta,
    handleCheckOta,
    handleDestructiveProof,
    handleFetchOtaDiff,
    handleInspectCommit,
    handleRollbackCommit,
    handleSelfMod,
    onRefreshState,
    ota,
    otaApplyMsg,
    otaCommits,
    otaDiff,
    proofResult,
    sandboxBackend,
    sandboxCapabilities,
    selectedDiff,
    selfModContent,
    selfModMsg,
    selfModPath,
    setDiffPath,
    setDiffReplace,
    setDiffSearch,
    setOtaApplyMsg,
    setSelfModContent,
    setSelfModMsg,
    setSelfModPath,
    subTab,
    t,
    tx,
  } = props.ctx;
  return (
    <>
      {subTab === 'selfmod' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-slate-700" />
                {tx('Önfejlesztés, Sandbox Bizonyíték, Git Diff & 1-Kattintásos Rollback')}
              </h3>
              <div className="text-[11px] font-mono text-slate-600 mt-1 space-y-0.5">
                <div>
                  {tx('Supervisor dry-run mód:')}{' '}
                  <span className="font-semibold text-slate-900">
                    {sandboxCapabilities?.supervisorBackend ||
                      sandboxBackend ||
                      'isolated_tmpfs_subprocess'}
                  </span>
                </div>
                <div>
                  {tx('Szigorú JS Sandbox')} (<code>sandbox_js</code>):{' '}
                  <span
                    className={`font-semibold ${
                      sandboxCapabilities?.jsSandboxAvailable ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {sandboxCapabilities
                      ? sandboxCapabilities.jsSandboxAvailable
                        ? tx('{0} (aktív)', sandboxCapabilities.jsSandboxBackend || '')
                        : tx('nem elérhető — letiltva (Docker vagy bwrap szükséges)')
                      : tx('ellenőrzés...')}
                  </span>
                  {' · '}
                  Node <code>--permission</code>:{' '}
                  <span
                    className={`font-semibold ${
                      sandboxCapabilities?.nodePermissionSupported
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {sandboxCapabilities
                      ? sandboxCapabilities.nodePermissionSupported
                        ? tx(
                            '{0} (Node {1})',
                            sandboxCapabilities.nodePermissionFlag || '',
                            sandboxCapabilities.nodeVersion || ''
                          )
                        : tx('nem támogatott (Node {0})', sandboxCapabilities.nodeVersion || '')
                      : '—'}
                  </span>
                </div>
                {sandboxCapabilities?.warning && (
                  <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1 font-sans">
                    {sandboxCapabilities.warning}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleDestructiveProof()}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {tx('Sandbox Destruktív Teszt')}
              </button>
              <button
                type="button"
                onClick={() => void handleCheckOta()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('checkOta')}
              </button>
            </div>
          </div>

          {proofResult && (
            <div className="p-2.5 bg-slate-900 text-slate-100 rounded text-xs font-mono">
              {proofResult}
            </div>
          )}

          {ota && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
              <div className="font-mono">
                {tx('Helyi:')} {ota.currentVersion} {ota.localCommit ? `(${ota.localCommit})` : ''}{' '}
                · {tx('Távoli')} ({ota.source}): {ota.latestVersion ?? 'N/A'} ·{' '}
                {tx('Lemaradás: {0} commit', ota.commitsBehind ?? 0)} ·{' '}
                <span
                  className={
                    ota.updateAvailable ? 'font-bold text-amber-800' : 'font-bold text-emerald-700'
                  }
                >
                  {ota.updateAvailable ? tx('FRISSÍTÉS ELÉRHETŐ') : tx('Naprakész')}
                </span>
                {' · '}
                <span
                  className={
                    ota.signatureVerificationActive
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-amber-700'
                  }
                >
                  {ota.signatureVerificationActive
                    ? tx('GPG-ellenőrzés aktív')
                    : tx('Aláíratlan csatorna')}
                </span>
              </div>
              {ota.signatureWarning && (
                <div className="p-2 rounded border border-amber-300 bg-amber-50 text-amber-900 text-[11px]">
                  {ota.signatureWarning}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleFetchOtaDiff()}
                  className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 bg-white rounded hover:bg-slate-100"
                >
                  {tx('Git Diff Előnézet')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleApplyOta()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                >
                  <Download className="h-3 w-3" />
                  {tx('Frissítés Alkalmazása (GitHub OTA)')}
                </button>
              </div>
              {otaApplyMsg && (
                <div className="font-mono text-[11px] text-slate-800">{otaApplyMsg}</div>
              )}
              {otaDiff && (
                <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                  {otaDiff}
                </pre>
              )}
            </div>
          )}

          {otaCommits.length > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
              <div className="font-semibold text-slate-800">
                {tx('Frissítési Verzió-előzmények & Visszaállás')}
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {otaCommits.map((c: any) => (
                  <div
                    key={c.hash}
                    className="flex items-center justify-between gap-2 font-mono text-[11px] bg-white border border-slate-200 px-2.5 py-1.5 rounded"
                  >
                    <span className="truncate">
                      {c.shortHash} · {c.date.slice(0, 10)} · {c.message}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/system/ota/rollback', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ hash: c.hash }),
                        });
                        const d = (await r.json()) as { message?: string; error?: string };
                        setOtaApplyMsg(d.message || d.error || tx('Visszaállítva.'));
                        await onRefreshState();
                      }}
                      className="px-2 py-0.5 bg-slate-900 text-white rounded shrink-0 whitespace-nowrap"
                    >
                      {tx('Visszaállás')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <form onSubmit={handleSelfMod} className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                {tx('Védett Teljes Fájl Önmódosítás (Tiltott zóna & Git-Rollback védelemmel)')}
              </div>
              <input
                type="text"
                value={selfModPath}
                onChange={(e: any) => setSelfModPath(e.target.value)}
                placeholder={tx('Relatív fájlútvonal (pl. .env tiltva lesz)')}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <textarea
                rows={3}
                value={selfModContent}
                onChange={(e: any) => setSelfModContent(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-white rounded"
              >
                {tx('Módosítás Alkalmazása (Commit + Verify)')}
              </button>
            </form>

            {/* M33 Scoped Search-and-Replace Patch */}
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!diffPath.trim() || !diffSearch) return;
                const r = await fetch('/api/selfmod/apply-diff', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    targetPath: diffPath.trim(),
                    search: diffSearch,
                    replace: diffReplace,
                    commitMessage: `patch(selfmod): ${diffPath.trim()}`,
                  }),
                });
                const d = (await r.json()) as { message?: string; error?: string };
                setSelfModMsg(d.message || d.error || tx('Patch alkalmazva.'));
                await onRefreshState();
              }}
              className="space-y-2"
            >
              <div className="text-xs font-semibold text-slate-700">
                {tx('Célzott Diff Patch Önmódosítás (Search & Replace)')}
              </div>
              <input
                type="text"
                value={diffPath}
                onChange={(e: any) => setDiffPath(e.target.value)}
                placeholder={tx('Célfájl (pl. src/locales/translations.ts)')}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <div className="grid grid-cols-2 gap-2">
                <textarea
                  rows={3}
                  value={diffSearch}
                  onChange={(e: any) => setDiffSearch(e.target.value)}
                  placeholder={tx('Keresendő pontos blokk...')}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
                <textarea
                  rows={3}
                  value={diffReplace}
                  onChange={(e: any) => setDiffReplace(e.target.value)}
                  placeholder={tx('Új kódblokk...')}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white rounded hover:bg-slate-50"
              >
                {tx('Scoped Patch Alkalmazása')}
              </button>
            </form>
          </div>
          {selfModMsg && <div className="text-xs font-mono text-slate-700">{selfModMsg}</div>}

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <History className="h-3.5 w-3.5" />
              {tx('Git Előzmények (Diff & Rollback)')}
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1.5">
              {gitHistory.map((c: any) => (
                <div
                  key={c.hash}
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono p-2 bg-slate-50 border border-slate-200 rounded"
                >
                  <span className="truncate text-slate-700">
                    {c.hash.slice(0, 7)} · {c.message}
                  </span>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleInspectCommit(c.hash)}
                      className="px-2 py-0.5 border border-slate-300 bg-white rounded hover:bg-slate-100"
                    >
                      Diff
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRollbackCommit(c.hash)}
                      className="px-2 py-0.5 bg-red-700 text-white rounded hover:bg-red-800"
                    >
                      Rollback
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {selectedDiff && (
              <pre className="p-3 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-56 overflow-auto whitespace-pre-wrap">
                {selectedDiff}
              </pre>
            )}
          </div>
        </div>
      )}
    </>
  );
}
