import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Eye,
  Gauge,
  HardDrive,
  History,
  Network,
  Power,
  Router,
  ShieldAlert,
  ShieldCheck,
  Tags,
} from 'lucide-react';
import type {
  DeviceGroupRecord,
  DeviceLifecycleEvent,
  InternalServiceCheckTarget,
  LanDeviceInventoryItem,
  LanPortAuditRecord,
  LanSpeedtestTrendRecord,
  PrinterNasHealthReport,
  RouterAdapterSnapshot,
  SnmpMetricSample,
  WakeOnLanSchedule,
  WatchedDeviceEntry,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface NetworkOverview {
  inventory: LanDeviceInventoryItem[];
  lifecycleEvents: DeviceLifecycleEvent[];
  watchedDevices: WatchedDeviceEntry[];
  speedtests: LanSpeedtestTrendRecord[];
  serviceChecks: InternalServiceCheckTarget[];
  routerSnapshots: RouterAdapterSnapshot[];
  wolSchedules: WakeOnLanSchedule[];
  portAudits: LanPortAuditRecord[];
  deviceGroups: DeviceGroupRecord[];
  snmpSamples: SnmpMetricSample[];
  printerNasReports: PrinterNasHealthReport[];
}

type NetSection = 'lifecycle_watch' | 'speed_services' | 'router_wol_audit' | 'groups_snmp_nas';

export const NetworkDevicesStudioPanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<NetSection>('lifecycle_watch');
  const [data, setData] = useState<NetworkOverview | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F032 Watch & Block
  const [watchIp, setWatchIp] = useState('192.168.1.99');
  const [watchMac, setWatchMac] = useState('AA:BB:CC:11:22:33');
  const [watchLabel, setWatchLabel] = useState('Ismeretlen vendég eszköz');

  // F034 Internal service target
  const [svcName, setSvcName] = useState('Helyi Router DNS');
  const [svcHost, setSvcHost] = useState('127.0.0.1');
  const [svcPort, setSvcPort] = useState(3000);
  const [svcKind, setSvcKind] = useState<'dns' | 'tcp_ping' | 'http_local'>('tcp_ping');

  // F035 Router Adapter
  const [routerKind, setRouterKind] = useState<'openwrt' | 'unifi' | 'mikrotik'>('openwrt');
  const [routerName, setRouterName] = useState('Fő Router');
  const [routerIp, setRouterIp] = useState('192.168.1.1');

  // F036 WoL Schedule
  const [wolName, setWolName] = useState('Munkaállomás');
  const [wolMac, setWolMac] = useState('AA:BB:CC:DD:EE:FF');
  const [wolTime, setWolTime] = useState('08:00');

  // F037 Port Audit
  const [auditHost, setAuditHost] = useState('127.0.0.1');

  // F038 Device Group
  const [grpName, setGrpName] = useState('Okosotthon Szenzorok');
  const [grpTags, setGrpTags] = useState('iot, wlan, szenzor');

  // F039 SNMP Read-only
  const [snmpHost, setSnmpHost] = useState('192.168.1.1');
  const [snmpCpu, setSnmpCpu] = useState(24);
  const [snmpTemp, setSnmpTemp] = useState(49);

  // F040 Printer / NAS
  const [pnasKind, setPnasKind] = useState<'printer' | 'nas'>('nas');
  const [pnasName, setPnasName] = useState('Synology DS220+');
  const [pnasHost, setPnasHost] = useState('192.168.1.50');
  const [pnasToner, setPnasToner] = useState(18);
  const [pnasUsedPct, setPnasUsedPct] = useState(78);

  const load = useCallback(async () => {
    const r = await fetch('/api/batch04/network/overview', { cache: 'no-store' });
    if (r.ok) {
      setData((await r.json()) as NetworkOverview);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const tabs: Array<{ id: NetSection; label: string; icon: React.ReactNode }> = [
    {
      id: 'lifecycle_watch',
      label: tx('Élettörténet & Őrszem'),
      icon: <History className="h-3.5 w-3.5" />,
    },
    {
      id: 'speed_services',
      label: tx('Sebességtrend & Belső DNS/Ping'),
      icon: <Activity className="h-3.5 w-3.5" />,
    },
    {
      id: 'router_wol_audit',
      label: tx('Router Adapter, WoL & Port Audit'),
      icon: <Router className="h-3.5 w-3.5" />,
    },
    {
      id: 'groups_snmp_nas',
      label: tx('Csoportok, SNMP & Nyomtató/NAS'),
      icon: <HardDrive className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Network className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            {tx('Hálózat és Eszközök Diagnosztikai Stúdió')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Szigorúan RFC1918 LAN hatókör. Router-tiltás kizárólag jóváhagyással; SNMP kizárólag csak olvasás.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => {
                setSection(tb.id);
                setStatusMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                section === tb.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {tb.icon}
              {tb.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
          {statusMsg}
        </div>
      )}

      {section === 'lifecycle_watch' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Eye className="h-4 w-4 text-slate-600" />
              {tx('Új eszköz megfigyelés & Jóváhagyáshoz kötött router-tiltás')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await fetch('/api/batch04/network/watch', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    deviceId: `dev-${watchIp}`,
                    ip: watchIp,
                    mac: watchMac,
                    label: watchLabel,
                    watchStatus: 'under_watch',
                  }),
                });
                const d = (await r.json()) as { error?: string };
                setStatusMsg(r.ok ? tx('Eszköz megfigyelés alá helyezve.') : d.error || 'Hiba');
                await load();
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
            >
              <input
                type="text"
                value={watchIp}
                onChange={(e) => setWatchIp(e.target.value)}
                placeholder="192.168.1.99"
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                value={watchMac}
                onChange={(e) => setWatchMac(e.target.value)}
                placeholder="MAC"
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                value={watchLabel}
                onChange={(e) => setWatchLabel(e.target.value)}
                placeholder={tx('Címke')}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <button
                type="submit"
                className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('+ Megfigyelés')}
              </button>
            </form>

            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {(data?.watchedDevices || []).map((w) => (
                <div
                  key={w.id}
                  className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">
                      {w.label} · <span className="font-mono">{w.ip}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {w.mac} · {w.watchStatus}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={
                      w.watchStatus === 'blocked_via_router' ||
                      w.watchStatus === 'block_pending_approval'
                    }
                    onClick={async () => {
                      const r = await fetch('/api/batch04/network/block-request', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          deviceId: w.deviceId,
                          reason: 'Ismeretlen eszköz tiltási javaslat',
                        }),
                      });
                      const d = (await r.json()) as { approval?: { id: string }; error?: string };
                      setStatusMsg(
                        r.ok
                          ? tx(
                              'Router-tiltási kérelem (#{0}) várakozik emberi jóváhagyásra.',
                              d.approval?.id.slice(0, 8) || ''
                            )
                          : d.error || 'Hiba'
                      );
                      await Promise.all([load(), onRefreshState()]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-red-300 text-red-700 rounded bg-red-50 disabled:opacity-50"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {tx('Router tiltás kérése')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <History className="h-4 w-4 text-slate-600" />
              {tx('Eszköz-élettörténet (megjelent / online / offline)')}
            </h3>
            <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
              {(data?.lifecycleEvents || []).length === 0 ? (
                <div className="text-slate-500">
                  {tx('Még nincs rögzített élettörténeti esemény.')}
                </div>
              ) : (
                (data?.lifecycleEvents || []).map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-semibold uppercase text-[11px]">
                        [{ev.transition}]
                      </span>{' '}
                      {ev.detail}
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      {new Date(ev.timestamp).toLocaleTimeString(intlLocale)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'speed_services' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Gauge className="h-4 w-4 text-slate-600" />
                {tx('Ütemezett sebességmérés & trend')}
              </h3>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/batch04/network/speedtest', { method: 'POST' });
                  const d = (await r.json()) as { record?: LanSpeedtestTrendRecord };
                  setStatusMsg(
                    d.record
                      ? `${d.record.downloadMbps} Mbps ↓ / ${d.record.uploadMbps} Mbps ↑ (${d.record.pingMs} ms)`
                      : tx('Sebességmérés kész.')
                  );
                  await load();
                }}
                className="px-3 py-1 text-xs font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Mérés most')}
              </button>
            </div>
            <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs font-mono tabular-nums">
              {(data?.speedtests || []).map((sp) => (
                <div
                  key={sp.id}
                  className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex justify-between"
                >
                  <span>
                    {sp.downloadMbps}↓ / {sp.uploadMbps}↑ Mbps · {sp.pingMs} ms
                  </span>
                  <span className="text-slate-500">
                    {sp.trendDirection.toUpperCase()} ({sp.source})
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-slate-600" />
                {tx('Belső DNS / TCP-ping szolgáltatásfigyelő')}
              </h3>
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/batch04/network/services/run', { method: 'POST' });
                  setStatusMsg(tx('Belső szolgáltatások leellenőrizve.'));
                  await load();
                }}
                className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-900"
              >
                {tx('Összes ellenőrzése')}
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await fetch('/api/batch04/network/services', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: svcName,
                    host: svcHost,
                    port: Number(svcPort),
                    checkKind: svcKind,
                  }),
                });
                const d = (await r.json()) as { error?: string };
                setStatusMsg(
                  r.ok ? tx('Figyelt belső szolgáltatás hozzáadva.') : d.error || 'Hiba'
                );
                await load();
              }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs"
            >
              <input
                type="text"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                placeholder={tx('Név')}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                value={svcHost}
                onChange={(e) => setSvcHost(e.target.value)}
                placeholder="192.168.1.1"
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="number"
                min="1"
                max="65535"
                value={svcPort}
                onChange={(e) => setSvcPort(Number(e.target.value))}
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <select
                value={svcKind}
                onChange={(e) => setSvcKind(e.target.value as typeof svcKind)}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <option value="tcp_ping">TCP Ping</option>
                <option value="dns">DNS</option>
              </select>
              <button
                type="submit"
                className="col-span-2 sm:col-span-4 px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('+ Belső cél hozzáadása')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
              {(data?.serviceChecks || []).map((sc) => (
                <div
                  key={sc.id}
                  className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex justify-between"
                >
                  <span>
                    {sc.name} ({sc.host}:{sc.port || 80})
                  </span>
                  <span
                    className={`font-mono font-semibold ${sc.status === 'up' ? 'text-emerald-700 dark:text-emerald-400' : sc.status === 'down' ? 'text-red-700' : 'text-slate-500'}`}
                  >
                    {sc.status.toUpperCase()} {sc.latencyMs !== null ? `${sc.latencyMs} ms` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'router_wol_audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* F035 Router Adapter */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Router className="h-4 w-4 text-slate-600" />
              {tx('OpenWrt / UniFi / MikroTik adapter')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await fetch('/api/batch04/network/router/poll', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ routerKind, routerName, routerIp }),
                });
                const d = (await r.json()) as { snapshot?: RouterAdapterSnapshot; error?: string };
                setStatusMsg(r.ok && d.snapshot ? d.snapshot.sourceNote : d.error || 'Hiba');
                await load();
              }}
              className="space-y-2 text-xs"
            >
              <select
                value={routerKind}
                onChange={(e) => setRouterKind(e.target.value as typeof routerKind)}
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <option value="openwrt">OpenWrt</option>
                <option value="unifi">UniFi</option>
                <option value="mikrotik">MikroTik</option>
              </select>
              <input
                type="text"
                value={routerName}
                onChange={(e) => setRouterName(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={routerIp}
                  onChange={(e) => setRouterIp(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
                >
                  {tx('Lekérdezés')}
                </button>
              </div>
            </form>
            {(data?.routerSnapshots || []).slice(0, 3).map((rs) => (
              <div
                key={rs.id}
                className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
              >
                <div className="font-semibold">
                  {rs.routerName} ({rs.routerIp}) · {rs.clientsCount} kliens
                </div>
                <div className="text-slate-500">{rs.sourceNote}</div>
              </div>
            ))}
          </div>

          {/* F036 WoL */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Power className="h-4 w-4 text-slate-600" />
              {tx('Wake-on-LAN ütemezés & alvó státusz')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await fetch('/api/batch04/network/wol-schedule', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ name: wolName, mac: wolMac, cronOrTimeHHMM: wolTime }),
                });
                const d = (await r.json()) as { error?: string };
                setStatusMsg(r.ok ? tx('WoL ütemezés mentve.') : d.error || 'Hiba');
                await load();
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={wolName}
                onChange={(e) => setWolName(e.target.value)}
                placeholder={tx('Gép neve')}
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={wolMac}
                  onChange={(e) => setWolMac(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                />
                <input
                  type="text"
                  value={wolTime}
                  onChange={(e) => setWolTime(e.target.value)}
                  className="w-20 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                />
              </div>
              <button
                type="submit"
                className="w-full px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('+ Ütemezés mentése')}
              </button>
            </form>
            {(data?.wolSchedules || []).map((w) => (
              <div
                key={w.id}
                className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs flex justify-between items-center"
              >
                <div>
                  <div className="font-semibold">
                    {w.name} ({w.cronOrTimeHHMM})
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {w.mac} · {w.machineState}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch(
                      `/api/batch04/network/wol-schedule/${encodeURIComponent(w.id)}/trigger`,
                      { method: 'POST' }
                    );
                    const d = (await r.json()) as { message?: string };
                    setStatusMsg(d.message || tx('Magic packet elküldve.'));
                    await load();
                  }}
                  className="px-2 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800"
                >
                  {tx('Ébresztés')}
                </button>
              </div>
            ))}
          </div>

          {/* F037 Passzív Port Audit */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-slate-600" />
              {tx('Passzív LAN port-audit (RFC1918)')}
            </h3>
            <div className="flex gap-1.5 text-xs">
              <input
                type="text"
                value={auditHost}
                onChange={(e) => setAuditHost(e.target.value)}
                placeholder="127.0.0.1 / 192.168.1.1"
                className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/batch04/network/port-audit', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ targetHost: auditHost }),
                  });
                  const d = (await r.json()) as { report?: LanPortAuditRecord; error?: string };
                  setStatusMsg(r.ok && d.report ? d.report.summary : d.error || 'Hiba');
                  await load();
                }}
                className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Auditálás')}
              </button>
            </div>
            {(data?.portAudits || []).slice(0, 3).map((pa) => (
              <div
                key={pa.id}
                className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1"
              >
                <div className="font-semibold">{pa.summary}</div>
                <div className="font-mono text-slate-600 dark:text-slate-400">
                  {pa.openPorts.length > 0
                    ? pa.openPorts.map((o) => `${o.port}(${o.service})`).join(', ')
                    : tx('Nincs nyitott port a vizsgált listán')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'groups_snmp_nas' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* F038 Device Groups */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Tags className="h-4 w-4 text-slate-600" />
              {tx('Eszköz-csoportok és címkék')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/network/groups', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: grpName,
                    tags: grpTags
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                    deviceIds: (data?.inventory || []).slice(0, 2).map((d) => d.id),
                  }),
                });
                setStatusMsg(tx('Eszközcsoport mentve.'));
                await load();
              }}
              className="space-y-2 text-xs"
            >
              <input
                type="text"
                value={grpName}
                onChange={(e) => setGrpName(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={grpTags}
                  onChange={(e) => setGrpTags(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
                >
                  {tx('+ Csoport')}
                </button>
              </div>
            </form>
            {(data?.deviceGroups || []).map((g) => (
              <div
                key={g.id}
                className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs flex justify-between"
              >
                <div>
                  <div className="font-semibold">{g.name}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {g.tags.join(', ')} ({g.deviceIds.length})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/batch04/network/groups/${encodeURIComponent(g.id)}`, {
                      method: 'DELETE',
                    });
                    await load();
                  }}
                  className="text-[11px] text-red-600"
                >
                  {tx('Törlés')}
                </button>
              </div>
            ))}
          </div>

          {/* F039 SNMP Read-only */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Cpu className="h-4 w-4 text-slate-600" />
              {tx('SNMP figyelő (csak olvasás)')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await fetch('/api/batch04/network/snmp/sample', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    deviceId: `snmp-${snmpHost}`,
                    host: snmpHost,
                    cpuPct: Number(snmpCpu),
                    tempC: Number(snmpTemp),
                    rxKbps: 1200,
                    txKbps: 420,
                    mode: 'read',
                  }),
                });
                const d = (await r.json()) as { error?: string };
                setStatusMsg(r.ok ? tx('Csak-olvasás SNMP minta rögzítve.') : d.error || 'Hiba');
                await load();
              }}
              className="grid grid-cols-2 gap-1.5 text-xs"
            >
              <input
                type="text"
                value={snmpHost}
                onChange={(e) => setSnmpHost(e.target.value)}
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="number"
                min="0"
                max="100"
                value={snmpCpu}
                onChange={(e) => setSnmpCpu(Number(e.target.value))}
                placeholder="CPU %"
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="number"
                value={snmpTemp}
                onChange={(e) => setSnmpTemp(Number(e.target.value))}
                placeholder="Temp °C"
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <button
                type="submit"
                className="px-2 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Minta rögzítés')}
              </button>
            </form>
            {(data?.snmpSamples || []).slice(0, 4).map((sm) => (
              <div
                key={sm.id}
                className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono"
              >
                {sm.host} · CPU {sm.cpuPct}% · {sm.tempC ?? '-'}°C · RX {sm.rxKbps} / TX {sm.txKbps}{' '}
                kbps [RO]
              </div>
            ))}
          </div>

          {/* F040 Printer & NAS */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <HardDrive className="h-4 w-4 text-slate-600" />
              {tx('Nyomtató toner & NAS SMART figyelő')}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/batch04/network/printer-nas', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    deviceKind: pnasKind,
                    deviceName: pnasName,
                    host: pnasHost,
                    tonerOrInkPct: pnasKind === 'printer' ? Number(pnasToner) : undefined,
                    smartHealthOk: true,
                    volumes:
                      pnasKind === 'nas'
                        ? [{ name: 'volume1', usedPct: Number(pnasUsedPct), freeGb: 450 }]
                        : [],
                  }),
                });
                setStatusMsg(tx('Nyomtató / NAS állapot ellenőrizve.'));
                await load();
              }}
              className="grid grid-cols-2 gap-1.5 text-xs"
            >
              <select
                value={pnasKind}
                onChange={(e) => setPnasKind(e.target.value as 'printer' | 'nas')}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <option value="nas">NAS</option>
                <option value="printer">{tx('Nyomtató')}</option>
              </select>
              <input
                type="text"
                value={pnasName}
                onChange={(e) => setPnasName(e.target.value)}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                value={pnasHost}
                onChange={(e) => setPnasHost(e.target.value)}
                className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              {pnasKind === 'printer' ? (
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={pnasToner}
                  onChange={(e) => setPnasToner(Number(e.target.value))}
                  placeholder="Toner %"
                  className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                />
              ) : (
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={pnasUsedPct}
                  onChange={(e) => setPnasUsedPct(Number(e.target.value))}
                  placeholder="Kötet %"
                  className="px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                />
              )}
              <button
                type="submit"
                className="col-span-2 px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
              >
                {tx('Állapot ellenőrzése')}
              </button>
            </form>
            {(data?.printerNasReports || []).map((rep) => (
              <div
                key={rep.id}
                className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
              >
                <div className="font-semibold">
                  {rep.deviceName} ({rep.host}) · [{rep.status.toUpperCase()}]
                </div>
                {rep.alerts.length > 0 ? (
                  <div className="text-amber-700">{rep.alerts.join(' · ')}</div>
                ) : (
                  <div className="text-emerald-700">{tx('Minden érték normál tartományban')}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
