import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Smartphone,
  Shield,
  QrCode,
  RefreshCw,
  Trash2,
  Wifi,
  Lock,
  Radio,
} from 'lucide-react';
import { useLocale } from '../locales/translations';

interface DoctorCheck {
  id: string;
  label: string;
  status: 'green' | 'yellow' | 'red';
  detail: string;
  fix?: string;
  liveVerifiable: boolean;
}

interface PairedDevice {
  id: string;
  name: string;
  platform: 'android' | 'other';
  fingerprint: string;
  role: 'full' | 'operator' | 'approver' | 'viewer';
  status: 'pending' | 'active' | 'revoked' | 'expired';
  pairedAt: string;
  lastSeenAt: string;
  lastRoute: 'lan' | 'tailscale' | 'wireguard' | 'relay';
  tunnelAddress?: string;
}

interface RouteCandidate {
  route: 'lan' | 'tailscale' | 'wireguard' | 'relay';
  endpoint: string;
  reachable: boolean;
  latencyMs: number | null;
  priority: number;
  selected: boolean;
}

interface RemoteStatus {
  config: {
    enabled: boolean;
    inactiveExpiryDays: number;
    port: number;
    tailscaleEnabled: boolean;
    tailscaleHost: string;
    wireguardEnabled: boolean;
    wireguardInterface: string;
    wireguardEndpoint: string;
    wireguardPort: number;
    ddnsProvider: 'none' | 'duckdns' | 'cloudflare';
    ddnsHostname: string;
    ddnsTokenConfigured: boolean;
    relayEnabled: boolean;
    relayUrl: string;
    ntfyUrl: string;
  };
  discovery: {
    serverId: string;
    apiVersion: string;
    fingerprint: string;
    pairingWindowOpen: boolean;
  };
  devices: PairedDevice[];
  ladder: {
    selectedRoute: string | null;
    candidates: RouteCandidate[];
  };
  doctor: {
    overall: 'green' | 'yellow' | 'red';
    summary: string;
    cgnatDetected: boolean;
    recommendedStage: string;
    checks: DoctorCheck[];
  };
}

interface QrPayload {
  serverId: string;
  serverFingerprint: string;
  pairingToken: string;
  expiresAt: string;
  endpoints: Record<string, string>;
}

const ROLE_LABELS: Record<PairedDevice['role'], string> = {
  full: 'Teljes jogú',
  operator: 'Operátor',
  approver: 'Jóváhagyó',
  viewer: 'Megfigyelő',
};

const ROUTE_LABELS: Record<string, string> = {
  lan: 'LAN (közvetlen)',
  tailscale: 'Tailscale VPN',
  wireguard: 'WireGuard split-tunnel',
  relay: 'E2E titkosított relé',
};

export const RemoteAccessPanel: React.FC = () => {
  const { intlLocale } = useLocale();
  const [status, setStatus] = useState<RemoteStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [advanced, setAdvanced] = useState(false);
  const [qrPayload, setQrPayload] = useState<QrPayload | null>(null);
  const [defaultRole, setDefaultRole] = useState<PairedDevice['role']>('operator');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/remote/status');
      if (!res.ok) throw new Error('Nem sikerült betölteni a távoli elérés állapotát.');
      const data = (await res.json()) as RemoteStatus;
      setStatus(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hálózati hiba.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const updateConfig = async (patch: Record<string, unknown>) => {
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/remote/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Beállítás mentése sikertelen.');
      setInfoMsg('Beállítás frissítve.');
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hiba.');
    }
  };

  const openPairing = async () => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/remote/pairing/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestedRole: defaultRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Párosítás megnyitása sikertelen.');
      setQrPayload(data.qrPayload);
      setInfoMsg('Párosítási ablak megnyitva (5 perc, egyszer használatos token).');
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hiba.');
    }
  };

  const closePairing = async () => {
    await fetch('/api/remote/pairing/close', { method: 'POST' });
    setQrPayload(null);
    setInfoMsg('Párosítási ablak lezárva.');
    await loadStatus();
  };

  const approveDevice = async (id: string) => {
    await fetch(`/api/remote/devices/${id}/approve`, { method: 'POST' });
    await loadStatus();
  };

  const changeRole = async (id: string, role: PairedDevice['role']) => {
    await fetch(`/api/remote/devices/${id}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    await loadStatus();
  };

  const revoke = async (id: string) => {
    await fetch(`/api/remote/devices/${id}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Tulajdonosi visszavonás a webes felületről' }),
    });
    await loadStatus();
  };

  const StatusIcon: React.FC<{ s: 'green' | 'yellow' | 'red' }> = ({ s }) => {
    if (s === 'green') return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
    if (s === 'yellow') return <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />;
    return <XCircle className="h-4 w-4 text-rose-600 shrink-0" />;
  };

  if (loading && !status) {
    return (
      <div className="p-6 text-sm text-slate-500 flex items-center gap-2">
        <RefreshCw className="h-4 w-4 animate-spin" />
        Távoli elérés állapotának betöltése...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Távoli elérés és telefonok</h2>
            <p className="text-xs text-slate-500">
              Biztonságos, eszközkulcs-alapú Android elérés (nincs nyilvános HTTP-port; a LAN jelszó
              nélküli mód sosem terjed ki a távoli kapcsolatra).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAdvanced((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {advanced ? 'Egyszerű nézet' : 'Haladó nézet'}
          </button>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Frissítés
          </button>
          {status && (
            <button
              type="button"
              onClick={() => void updateConfig({ enabled: !status.config.enabled })}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg text-white ${
                status.config.enabled
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-slate-700 hover:bg-slate-800'
              }`}
            >
              {status.config.enabled ? 'Bekapcsolva' : 'Bekapcsolás'}
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {infoMsg}
        </div>
      )}

      {status && (
        <>
          {/* Connection Ladder & Pairing */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Wifi className="h-4 w-4 text-indigo-600" />
                Elérhetőségi lépcső (útvonal-sorrend)
              </div>
              <div className="space-y-2">
                {status.ladder.candidates.map((c) => (
                  <div
                    key={c.route}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                      c.selected
                        ? 'border-emerald-300 bg-emerald-50/70'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-slate-800">
                        {c.priority}. {ROUTE_LABELS[c.route] || c.route}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {c.endpoint || 'Nincs konfigurálva'}
                      </div>
                    </div>
                    <span
                      className={`font-medium ${
                        c.selected
                          ? 'text-emerald-700'
                          : c.reachable
                            ? 'text-slate-600'
                            : 'text-slate-400'
                      }`}
                    >
                      {c.selected ? 'Aktív' : c.reachable ? 'Elérhető' : 'Inaktív'}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Valódi telefon, router/UPnP, CGNAT és VPS-relé ellenőrzése éles környezetben
                szükséges.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <QrCode className="h-4 w-4 text-indigo-600" />
                  Új Android telefon párosítása
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  FP: {status.discovery.fingerprint.slice(0, 12)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={defaultRole}
                  onChange={(e) => setDefaultRole(e.target.value as PairedDevice['role'])}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="operator">Operátor</option>
                  <option value="approver">Jóváhagyó</option>
                  <option value="viewer">Megfigyelő</option>
                  <option value="full">Teljes jogú</option>
                </select>
                <button
                  type="button"
                  onClick={() => void openPairing()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  Párosítási ablak nyitása (5 perc)
                </button>
                {status.discovery.pairingWindowOpen && (
                  <button
                    type="button"
                    onClick={() => void closePairing()}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Ablak zárása
                  </button>
                )}
              </div>

              {qrPayload ? (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-2 text-xs">
                  <div className="font-semibold text-indigo-900">
                    Egyszer használatos párosítási csomag (QR-adatok)
                  </div>
                  <div className="font-mono text-[11px] break-all bg-white border border-indigo-100 rounded p-2 text-slate-700">
                    {JSON.stringify(qrPayload)}
                  </div>
                  <div className="text-[11px] text-indigo-700">
                    Lejárat: {new Date(qrPayload.expiresAt).toLocaleString(intlLocale)}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                  Kattints a gombra egy 5 perces, egyszer használatos párosítási token
                  létrehozásához.
                </div>
              )}
            </div>
          </div>

          {/* Paired Devices */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Shield className="h-4 w-4 text-indigo-600" />
              Párosított eszközök ({status.devices.length})
            </div>
            {status.devices.length === 0 ? (
              <p className="text-xs text-slate-500">Még nincs párosított telefon.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 pr-3">Eszköz</th>
                      <th className="py-2 pr-3">Jogosultság</th>
                      <th className="py-2 pr-3">Állapot</th>
                      <th className="py-2 pr-3">Utolsó útvonal</th>
                      <th className="py-2 pr-3">Utoljára látva</th>
                      <th className="py-2 text-right">Műveletek</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {status.devices.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-slate-800">{d.name}</div>
                          <div className="font-mono text-[10px] text-slate-400">
                            {d.fingerprint.slice(0, 14)}
                          </div>
                        </td>
                        <td className="py-2 pr-3">
                          <select
                            value={d.role}
                            disabled={d.status === 'revoked'}
                            onChange={(e) =>
                              void changeRole(d.id, e.target.value as PairedDevice['role'])
                            }
                            className="rounded border border-slate-300 px-1.5 py-1 text-[11px] bg-white"
                          >
                            {Object.entries(ROLE_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-3 font-medium">
                          {d.status === 'active'
                            ? 'Aktív'
                            : d.status === 'pending'
                              ? 'Jóváhagyásra vár'
                              : d.status === 'revoked'
                                ? 'Visszavonva'
                                : 'Lejárt'}
                        </td>
                        <td className="py-2 pr-3 text-slate-600">
                          {ROUTE_LABELS[d.lastRoute] || d.lastRoute}
                        </td>
                        <td className="py-2 pr-3 text-slate-500">
                          {new Date(d.lastSeenAt).toLocaleString(intlLocale)}
                        </td>
                        <td className="py-2 text-right space-x-2">
                          {d.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void approveDevice(d.id)}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] hover:bg-emerald-700"
                            >
                              Jóváhagy
                            </button>
                          )}
                          {d.status !== 'revoked' && (
                            <button
                              type="button"
                              onClick={() => void revoke(d.id)}
                              className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] hover:bg-rose-100 inline-flex items-center gap-1"
                            >
                              <Trash2 className="h-3 w-3" />
                              Visszavonás
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Remote Doctor Diagnostics */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Radio className="h-4 w-4 text-indigo-600" />
                Diagnosztika (`novaswarm remote doctor`)
              </div>
              <span className="text-xs text-slate-600">{status.doctor.summary}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {status.doctor.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <StatusIcon s={chk.status} />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800">{chk.label}</div>
                    <div className="text-slate-600 text-[11px] mt-0.5">{chk.detail}</div>
                    {chk.fix && (
                      <div className="text-indigo-700 text-[11px] mt-0.5">Javaslat: {chk.fix}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Advanced Stage Settings */}
          {advanced && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Lock className="h-4 w-4 text-indigo-600" />
                Haladó hálózati beállítások (Tailscale, WireGuard, DDNS, Relé)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">
                    Tailscale MagicDNS / 100.x host
                  </span>
                  <input
                    defaultValue={status.config.tailscaleHost}
                    onBlur={(e) =>
                      void updateConfig({
                        tailscaleHost: e.target.value,
                        tailscaleEnabled: Boolean(e.target.value.trim()),
                      })
                    }
                    placeholder="novaswarm.tailnet.ts.net"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">WireGuard végpont</span>
                  <input
                    defaultValue={status.config.wireguardEndpoint}
                    onBlur={(e) =>
                      void updateConfig({
                        wireguardEndpoint: e.target.value,
                        wireguardEnabled: Boolean(e.target.value.trim()),
                      })
                    }
                    placeholder="otthon.duckdns.org:51820"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">Önálló relé URL (E2E Noise)</span>
                  <input
                    defaultValue={status.config.relayUrl}
                    onBlur={(e) =>
                      void updateConfig({
                        relayUrl: e.target.value,
                        relayEnabled: Boolean(e.target.value.trim()),
                      })
                    }
                    placeholder="wss://relay.example.com"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
