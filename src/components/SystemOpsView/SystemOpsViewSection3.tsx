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

const InfraClusterLabPanel = lazy(() =>
  import('../InfraClusterLabPanel').then((m) => ({ default: m.InfraClusterLabPanel }))
);

export function SystemOpsViewSection3(props: { ctx: Record<string, any> }) {
  const {
    clusterNodes,
    composeStack,
    composeYaml,
    diskData,
    dockerData,
    dockerLogs,
    fwData,
    fwRule,
    hwSensors,
    infraMsg,
    lanData,
    linuxCron,
    loadInfra,
    netResult,
    netTarget,
    onRefreshState,
    proxyData,
    proxyDomain,
    proxyKind,
    proxyPort,
    proxyTplOut,
    rsyncTarget,
    setComposeStack,
    setComposeYaml,
    setDockerLogs,
    setFwRule,
    setInfraMsg,
    setNetResult,
    setNetTarget,
    setProxyDomain,
    setProxyKind,
    setProxyPort,
    setProxyTplOut,
    setRsyncTarget,
    setSshCmd,
    setSshHost,
    setSshName,
    setSshOut,
    setSshPort,
    setSshUser,
    setSystemdAnalysis,
    setSystemdDetails,
    setVaultPass,
    setVaultPath,
    setVaultResult,
    sshCmd,
    sshHost,
    sshName,
    sshOut,
    sshPort,
    sshProfiles,
    sshUser,
    state,
    subTab,
    systemdAnalysis,
    systemdData,
    systemdDetails,
    tx,
    vaultPass,
    vaultPath,
    vaultResult,
    vpnData,
  } = props.ctx;
  return (
    <>
      {subTab === 'infra' && (
        <div className="space-y-6">
          {infraMsg && (
            <div className="p-2.5 bg-slate-900 text-white rounded-lg text-xs font-mono">
              {infraMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Docker (Ú9) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Box className="h-4 w-4 text-slate-700" />
                  {tx('Docker Konténerek')}
                </h3>
                <button
                  type="button"
                  onClick={() => void loadInfra()}
                  className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
                >
                  {tx('Frissítés')}
                </button>
              </div>
              {!dockerData ? (
                <p className="text-xs text-slate-500">{tx('Betöltés...')}</p>
              ) : !dockerData.available ? (
                <p className="text-xs text-slate-500 font-mono">
                  {dockerData.error || tx('Docker CLI nem érhető el ezen a gépen.')}
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {dockerData.containers.map((c: any) => (
                    <div
                      key={c.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs flex flex-wrap justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {c.image} · {c.state} ({c.status})
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {(['start', 'stop', 'restart'] as const).map((act: any) => (
                          <button
                            key={act}
                            type="button"
                            onClick={async () => {
                              const r = await fetch(`/api/infra/docker/${c.id}/${act}`, {
                                method: 'POST',
                              });
                              const d = (await r.json()) as { message?: string; error?: string };
                              setInfraMsg(d.message || d.error || act);
                              await loadInfra();
                            }}
                            className="px-2 py-0.5 border border-slate-300 bg-white rounded capitalize"
                          >
                            {act}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(`/api/infra/docker/${c.id}/logs`);
                            const d = (await r.json()) as { logs?: string };
                            setDockerLogs(d.logs || tx('Nincs log.'));
                          }}
                          className="px-2 py-0.5 bg-slate-900 text-white rounded"
                        >
                          {tx('Log')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {dockerLogs && (
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                  {dockerLogs}
                </pre>
              )}
            </div>

            {/* Systemd & Journalctl AI Analyzer (Ú10) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Server className="h-4 w-4 text-slate-700" />
                {tx('Systemd Egységek & Journalctl AI Elemző')}
              </h3>
              {!systemdData ? (
                <p className="text-xs text-slate-500">{tx('Betöltés...')}</p>
              ) : !systemdData.available ? (
                <p className="text-xs text-slate-500 font-mono">
                  {systemdData.error || tx('Systemctl nem érhető el.')}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {systemdData.units.slice(0, 20).map((u: any) => (
                    <div
                      key={u.unit}
                      className="p-2 bg-slate-50 border border-slate-200 rounded text-xs flex justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900 truncate">
                          {u.unit} ({u.active}/{u.sub})
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{u.description}</div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(
                              `/api/infra/systemd/${encodeURIComponent(u.unit)}/details`
                            );
                            const d = await r.json();
                            setSystemdDetails(d);
                          }}
                          className="px-2 py-0.5 text-[11px] border border-slate-300 bg-white rounded hover:bg-slate-100"
                        >
                          {tx('Részletek')}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setSystemdAnalysis(tx('Elemzés ({0})...', u.unit));
                            const r = await fetch(
                              `/api/infra/systemd/${encodeURIComponent(u.unit)}/analyze`,
                              { method: 'POST' }
                            );
                            const d = (await r.json()) as { aiAnalysis?: string; logs?: string };
                            setSystemdAnalysis(d.aiAnalysis || d.logs || tx('Kész.'));
                          }}
                          className="px-2 py-0.5 text-[11px] bg-slate-900 text-white rounded"
                        >
                          {tx('AI Elemzés')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {systemdDetails && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1 font-mono">
                  <div className="font-semibold text-slate-900">
                    {systemdDetails.unit} · RAM:{' '}
                    {systemdDetails.memoryMb !== null ? `${systemdDetails.memoryMb} MB` : 'n/a'} ·{' '}
                    {tx('Újraindítások:')} {systemdDetails.restarts ?? 'n/a'}
                  </div>
                  {systemdDetails.dependencies.length > 0 && (
                    <div className="text-[11px] text-slate-600 max-h-24 overflow-y-auto">
                      {tx('Függőségek:')} {systemdDetails.dependencies.join(', ')}
                    </div>
                  )}
                </div>
              )}
              {systemdAnalysis && (
                <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs whitespace-pre-wrap max-h-40 overflow-y-auto">
                  {systemdAnalysis}
                </pre>
              )}
            </div>
          </div>

          {/* LAN, VPN, Disks & Rsync (Ú11, Ú12, Ú14) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Network className="h-4 w-4 text-slate-700" />
                {tx('Helyi Hálózat (LAN ARP/Szomszédok)')}
              </h3>
              <div className="text-[11px] font-mono text-slate-500">
                {tx('Forrás:')} {lanData?.method || '-'}
              </div>
              <div className="space-y-1 max-h-44 overflow-y-auto font-mono text-[11px]">
                {(lanData?.devices || []).map((d: any, i: any) => (
                  <div key={i} className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    {d.ip} · {d.mac} · {d.iface} {d.state ? `(${d.state})` : ''}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Wifi className="h-4 w-4 text-slate-700" />
                {tx('VPN Állapot (Tailscale & WireGuard)')}
              </h3>
              <div className="p-2 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] space-y-1">
                <div>
                  Tailscale:{' '}
                  {vpnData?.tailscale
                    ? vpnData.tailscale.installed
                      ? vpnData.tailscale.running
                        ? tx(
                            'Fut ({0}, {1} peer)',
                            vpnData.tailscale.ip || 'IP n/a',
                            vpnData.tailscale.peers
                          )
                        : tx('Telepítve (nem fut)')
                      : tx('Nincs telepítve')
                    : tx('Betöltés...')}
                </div>
                {vpnData?.tailscale?.rawError && (
                  <div className="text-slate-600">{vpnData.tailscale.rawError}</div>
                )}
              </div>
              <div className="p-2 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] space-y-1">
                <div>
                  WireGuard:{' '}
                  {vpnData?.wireguard
                    ? vpnData.wireguard.installed
                      ? vpnData.wireguard.active
                        ? tx('Aktív')
                        : tx('Telepítve (inaktív)')
                      : tx('Nincs telepítve')
                    : tx('Betöltés...')}
                </div>
                {vpnData?.wireguard?.output && (
                  <div className="text-slate-600 truncate">{vpnData.wireguard.output}</div>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <HardDrive className="h-4 w-4 text-slate-700" />
                {tx('Lemezek (df / SMART) & Rsync Mentés')}
              </h3>
              <div className="space-y-1 max-h-28 overflow-y-auto font-mono text-[11px]">
                {(diskData?.blockDevices || []).map((b: any, i: any) => (
                  <div
                    key={i}
                    className="flex justify-between gap-2 p-1 bg-slate-50 border border-slate-200 rounded"
                  >
                    <span className="truncate">
                      /dev/{b.name} {b.mountpoint ? `(${b.mountpoint})` : ''}
                    </span>
                    <span className="shrink-0">
                      {b.size} {b.smartHealth ? `· ${b.smartHealth}` : ''}
                    </span>
                  </div>
                ))}
                {diskData?.dfOutput && (
                  <pre className="p-1.5 bg-slate-50 border border-slate-200 rounded text-[10px] overflow-x-auto">
                    {diskData.dfOutput}
                  </pre>
                )}
              </div>
              <div className="flex gap-1.5 pt-2">
                <input
                  type="text"
                  value={rsyncTarget}
                  onChange={(e: any) => setRsyncTarget(e.target.value)}
                  placeholder="/mnt/nas/novaswarm-backup"
                  className="flex-1 px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/rsync', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ targetDir: rsyncTarget }),
                    });
                    const d = (await r.json()) as { output?: string; error?: string };
                    setInfraMsg(d.output || d.error || tx('Rsync lefutott.'));
                  }}
                  className="px-2.5 py-1 bg-slate-900 text-white rounded font-medium"
                >
                  Rsync
                </button>
              </div>
            </div>
          </div>

          {/* SSH Fleet (Ú15, M55 Bulk) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Terminal className="h-4 w-4 text-slate-700" />
                {tx('SSH Flotta Profilok & Párhuzamos Távoli Parancsfuttatás')}
              </h3>
              {sshProfiles.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/ssh/bulk', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ profileIds: [], command: sshCmd }),
                    });
                    const d = (await r.json()) as {
                      results?: Array<{
                        name: string;
                        host: string;
                        ok: boolean;
                        durationMs: number;
                        output: string;
                      }>;
                      error?: string;
                    };
                    if (d.results) {
                      setSshOut(
                        d.results
                          .map(
                            (res: any) =>
                              `=== ${res.name} (${res.host}) [${res.ok ? 'OK' : 'ERR'} ${res.durationMs}ms] ===\n${res.output}`
                          )
                          .join('\n\n')
                      );
                    } else {
                      setSshOut(d.error || tx('Hiba.'));
                    }
                    await onRefreshState();
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                >
                  {tx('Futtatás az Összesen ({0})', sshProfiles.length)}
                </button>
              )}
            </div>
            <form
              onSubmit={async (e: any) => {
                e.preventDefault();
                if (!sshName.trim() || !sshHost.trim()) return;
                await fetch('/api/infra/ssh', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: sshName,
                    host: sshHost,
                    port: sshPort,
                    username: sshUser,
                  }),
                });
                setSshName('');
                setSshHost('');
                await onRefreshState();
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2"
            >
              <input
                type="text"
                value={sshName}
                onChange={(e: any) => setSshName(e.target.value)}
                placeholder={tx('Profil neve (pl. NAS)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="text"
                value={sshHost}
                onChange={(e: any) => setSshHost(e.target.value)}
                placeholder="192.168.1.50"
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <input
                type="text"
                value={sshUser}
                onChange={(e: any) => setSshUser(e.target.value)}
                placeholder={tx('Felhasználó')}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <input
                type="number"
                value={sshPort}
                onChange={(e: any) => setSshPort(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded"
              >
                {tx('+ SSH Profil')}
              </button>
            </form>
            <div className="flex gap-2 items-center">
              <span className="text-xs text-slate-500">{tx('Távoli parancs:')}</span>
              <input
                type="text"
                value={sshCmd}
                onChange={(e: any) => setSshCmd(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {sshProfiles.map((p: any) => (
                <div
                  key={p.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded flex items-center justify-between text-xs"
                >
                  <div className="font-mono">
                    <span className="font-semibold text-slate-900">{p.name}</span> · {p.username}@
                    {p.host}:{p.port}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/infra/ssh/${p.id}/exec`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ command: sshCmd }),
                        });
                        const d = (await r.json()) as { output?: string; error?: string };
                        setSshOut(d.output || d.error || tx('Kész.'));
                        await onRefreshState();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-900 text-white rounded"
                    >
                      <Play className="h-3 w-3" /> {tx('Fut')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/infra/ssh/${p.id}`, { method: 'DELETE' });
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
            {sshOut && (
              <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                {sshOut}
              </pre>
            )}
          </div>

          {/* SuperAdmin Linux Suite: Firewall (Ú37), Hardware/GPIO (Ú38), Network Diag (Ú39), Cron/Timers (Ú40) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-slate-700" />
                {tx('Tűzfal (UFW/nft) & Nyitott Portok (`ss`)')}
              </h3>
              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  const r = await fetch('/api/infra/firewall/rule', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ rule: fwRule }),
                  });
                  const d = (await r.json()) as { command?: string; error?: string };
                  setInfraMsg(
                    d.command ? tx('Jóváhagyási sorba téve: {0}', d.command) : d.error || tx('Hiba')
                  );
                  await onRefreshState();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={fwRule}
                  onChange={(e: any) => setFwRule(e.target.value)}
                  placeholder="allow 3000/tcp"
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                >
                  {tx('UFW Szabály Javaslata')}
                </button>
              </form>
              {fwData && (
                <div className="space-y-2">
                  <div className="font-mono text-slate-600">
                    {tx('Aktív tűzfal:')} {fwData.firewallTool}
                  </div>
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono max-h-32 overflow-auto">
                    {fwData.firewallOutput}
                  </pre>
                  <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-32 overflow-auto">
                    {fwData.portsOutput}
                  </pre>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Cpu className="h-4 w-4 text-slate-700" />
                {tx('Hardver Szenzorok, Raspberry Pi GPIO & I2C')}
              </h3>
              {hwSensors ? (
                <div className="space-y-2 font-mono text-[11px]">
                  <div className="flex flex-wrap gap-2">
                    {hwSensors.thermalZones.map((tz: any, i: any) => (
                      <span
                        key={i}
                        className="px-2 py-1 bg-slate-50 border border-slate-200 rounded tabular-nums"
                      >
                        {tz.name}: {tz.tempC}°C
                      </span>
                    ))}
                  </div>
                  {hwSensors.piVcgencmd.available && (
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                      Pi vcgencmd: {hwSensors.piVcgencmd.temp} · {hwSensors.piVcgencmd.throttled}
                    </div>
                  )}
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] max-h-28 overflow-auto">
                    GPIO: {hwSensors.gpio.output}
                    {'\n'}I2C: {hwSensors.i2c.buses}
                  </pre>
                </div>
              ) : (
                <p className="text-slate-500">{tx('Szenzoradatok betöltése...')}</p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Network className="h-4 w-4 text-slate-700" />
                {tx('Hálózati Diagnosztika (DNS · Ping · Traceroute · Publikus IP)')}
              </h3>
              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  const r = await fetch('/api/infra/network', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ targetHost: netTarget }),
                  });
                  if (r.ok) setNetResult(await r.json());
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={netTarget}
                  onChange={(e: any) => setNetTarget(e.target.value)}
                  placeholder={tx('1.1.1.1 vagy github.com')}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded whitespace-nowrap shrink-0"
                >
                  {tx('Diagnosztika')}
                </button>
              </form>
              {netResult && (
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-44 overflow-auto whitespace-pre-wrap">
                  {`${tx('Cél:')} ${netResult.target} | ${tx('Publikus IP:')} ${netResult.publicIp || 'n/a'}\nDNS: ${netResult.dnsAddresses.join(', ')}\n\n${netResult.pingOutput}\n\n${netResult.tracerouteOutput}`}
                </pre>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-700" />
                {tx('Gazdagép Linux Crontab & Systemd Timerek')}
              </h3>
              {linuxCron ? (
                <div className="space-y-2">
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono max-h-24 overflow-auto">
                    {linuxCron.userCrontab}
                  </pre>
                  <pre className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono max-h-28 overflow-auto">
                    {linuxCron.systemdTimers}
                  </pre>
                </div>
              ) : (
                <p className="text-slate-500">{tx('Betöltés...')}</p>
              )}
            </div>
          </div>

          {/* File Vault (Ú41), Reverse Proxy (Ú42), Docker Compose (Ú57) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-slate-700" />
                {tx('AES-256-GCM Fájl Széf (`.nsenc`)')}
              </h3>
              <input
                type="text"
                value={vaultPath}
                onChange={(e: any) => setVaultPath(e.target.value)}
                placeholder={tx('Relatív fájlútvonal (pl. README.md)')}
                className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded"
              />
              <input
                type="password"
                value={vaultPass}
                onChange={(e: any) => setVaultPass(e.target.value)}
                placeholder={tx('Titkosítási jelszó (min. 4 kar.)')}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/vault/encrypt', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ relPath: vaultPath, passphrase: vaultPass }),
                    });
                    const d = (await r.json()) as {
                      outputPath?: string;
                      bytes?: number;
                      error?: string;
                    };
                    setVaultResult(
                      d.outputPath
                        ? tx('Titkosítva: {0} ({1} B)', d.outputPath, d.bytes ?? 0)
                        : d.error || tx('Hiba')
                    );
                  }}
                  className="flex-1 px-2.5 py-1.5 bg-slate-900 text-white rounded font-medium"
                >
                  {tx('Titkosítás')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/vault/decrypt', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ relEncPath: vaultPath, passphrase: vaultPass }),
                    });
                    const d = (await r.json()) as {
                      outputPath?: string;
                      bytes?: number;
                      error?: string;
                    };
                    setVaultResult(
                      d.outputPath
                        ? tx('Visszafejtve: {0} ({1} B)', d.outputPath, d.bytes ?? 0)
                        : d.error || tx('Hiba')
                    );
                  }}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-medium hover:bg-slate-50"
                >
                  {tx('Visszafejtés')}
                </button>
              </div>
              {vaultResult && (
                <div className="font-mono text-[11px] text-slate-700">{vaultResult}</div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Server className="h-4 w-4 text-slate-700" />
                {tx('Reverse Proxy (Nginx / Caddy)')}
              </h3>
              {proxyData && (
                <div className="font-mono text-[11px] text-slate-600">
                  Nginx: {proxyData.nginxAvailable ? tx('OK') : tx('nincs')} · Caddy:{' '}
                  {proxyData.caddyAvailable ? tx('OK') : tx('nincs')} · {tx('Oldalak:')}{' '}
                  {proxyData.sites.length}
                </div>
              )}
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={proxyKind}
                  onChange={(e: any) => setProxyKind(e.target.value as 'caddy' | 'nginx')}
                  className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="caddy">Caddy</option>
                  <option value="nginx">Nginx</option>
                </select>
                <input
                  type="text"
                  value={proxyDomain}
                  onChange={(e: any) => setProxyDomain(e.target.value)}
                  className="px-2 py-1.5 font-mono border border-slate-300 rounded"
                />
                <input
                  type="number"
                  value={proxyPort}
                  onChange={(e: any) => setProxyPort(Number(e.target.value))}
                  className="px-2 py-1.5 font-mono border border-slate-300 rounded"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/infra/proxy/template', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      kind: proxyKind,
                      domain: proxyDomain,
                      upstreamPort: proxyPort,
                    }),
                  });
                  const d = (await r.json()) as { template?: string };
                  setProxyTplOut(d.template || '');
                }}
                className="w-full px-3 py-1.5 bg-slate-900 text-white rounded font-medium"
              >
                {tx('Konfig Sablon Generálása')}
              </button>
              {proxyTplOut && (
                <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-32 overflow-auto">
                  {proxyTplOut}
                </pre>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <FileCode2 className="h-4 w-4 text-slate-700" />
                <span>{tx('Docker Compose Sablon Generátor')}</span>
                <InfoHint
                  label={tx('Docker Compose generátor')}
                  text={tx(
                    'Kész konfigurációs fájlokat állít elő népszerű otthoni szerver programok (pl. kereső, MQTT, adatbázis) gyors indításához.'
                  )}
                />
              </h3>
              <div className="flex gap-2">
                <select
                  value={composeStack}
                  onChange={(e: any) => setComposeStack(e.target.value as typeof composeStack)}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="searxng">{tx('SearXNG (Privát Kereső)')}</option>
                  <option value="mosquitto">{tx('Mosquitto (MQTT Broker)')}</option>
                  <option value="ntfy">{tx('ntfy (Push Értesítő)')}</option>
                  <option value="uptime_kuma">Uptime Kuma</option>
                  <option value="postgres">PostgreSQL 16</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/infra/docker/compose', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ stack: composeStack }),
                    });
                    const d = (await r.json()) as { yaml?: string };
                    setComposeYaml(d.yaml || '');
                  }}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium whitespace-nowrap shrink-0"
                >
                  {tx('YAML Készítése')}
                </button>
              </div>
              {composeYaml && (
                <pre className="p-2 bg-slate-900 text-slate-100 rounded text-[10px] font-mono max-h-36 overflow-auto">
                  {composeYaml}
                </pre>
              )}
            </div>
          </div>

          <Suspense
            fallback={
              <div className="p-4 text-xs text-slate-500">
                {tx('Cluster & Hálózati modul betöltése...')}
              </div>
            }
          >
            <InfraClusterLabPanel clusterNodes={clusterNodes} onRefreshState={onRefreshState} />
          </Suspense>
        </div>
      )}
    </>
  );
}
