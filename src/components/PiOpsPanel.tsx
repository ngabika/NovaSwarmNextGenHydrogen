import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Cpu,
  Download,
  HardDrive,
  HeartPulse,
  Power,
  RefreshCw,
  ShieldCheck,
  Thermometer,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  AnonymizedDiagnosticBundle,
  DiskCleanReport,
  NutUpsConfig,
  NutUpsStatusReport,
  PiHealthHistoryPoint,
  PiPerformanceProfileConfig,
  PiPerformanceProfileMode,
  ScheduledRebootConfig,
  SecurityUpdatePlanResult,
  SelfTestRunReport,
  ServiceSelfHealReport,
  StorageWearReport,
  ThermalVoltagePrediction,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface PiOverviewResponse {
  storageWear: StorageWearReport;
  thermalVoltage: ThermalVoltagePrediction;
  maintenanceWindow: string;
  autoSecurityUpdatesEnabled: boolean;
  diskCleanPreview: DiskCleanReport;
  bootReboot: {
    selfTest: SelfTestRunReport | null;
    rebootConfig: ScheduledRebootConfig;
  };
  nutUps: NutUpsStatusReport;
  performanceProfile: PiPerformanceProfileConfig;
  healthHistory: {
    points: PiHealthHistoryPoint[];
    stats: {
      count: number;
      avgCpuPct: number;
      avgRamPct: number;
      maxDiskPct: number;
      maxTempC: number | null;
      undervoltageEvents: number;
    };
  };
}

interface Props {
  onRefreshState: () => Promise<void>;
}

export const PiOpsPanel: React.FC<Props> = ({ onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [data, setData] = useState<PiOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [selectedCleanIds, setSelectedCleanIds] = useState<string[]>([]);
  const [updatePlan, setUpdatePlan] = useState<SecurityUpdatePlanResult | null>(null);
  const [healReport, setHealReport] = useState<ServiceSelfHealReport | null>(null);
  const [diagBundle, setDiagBundle] = useState<AnonymizedDiagnosticBundle | null>(null);

  // Performance profile form
  const [perfMode, setPerfMode] = useState<PiPerformanceProfileMode>('auto');
  const [zramMb, setZramMb] = useState(512);

  // NUT UPS config
  const [upsForm, setUpsForm] = useState<NutUpsConfig>({
    enabled: false,
    upsName: 'ups',
    host: '127.0.0.1',
    port: 3493,
    lowBatteryPct: 20,
    shutdownDelaySec: 30,
  });

  // Scheduled reboot config
  const [rebootForm, setRebootForm] = useState<ScheduledRebootConfig>({
    enabled: false,
    cronOrTime: '04:15',
    dayOfWeek: 'sunday',
  });

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/batch02/pi/overview', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as PiOverviewResponse;
        setData(json);
        setPerfMode(json.performanceProfile.mode);
        setZramMb(json.performanceProfile.recommendedZramMb);
        if (json.bootReboot?.rebootConfig) {
          setRebootForm(json.bootReboot.rebootConfig);
        }
        setSelectedCleanIds(
          json.diskCleanPreview.suggestions.filter((s) => s.safeToClean).map((s) => s.id)
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSampleHealth = async () => {
    setBusy('sample');
    try {
      const res = await fetch('/api/batch02/pi/health-history/sample', { method: 'POST' });
      if (res.ok) {
        setMsg({ ok: true, text: tx('Állapot-pillanatkép rögzítve a 30 napos előzménybe.') });
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSecurityUpdates = async (dryRun: boolean) => {
    setBusy('sec_updates');
    try {
      const res = await fetch('/api/batch02/pi/security-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun }),
      });
      if (res.ok) {
        const out = (await res.json()) as SecurityUpdatePlanResult;
        setUpdatePlan(out);
        setMsg({ ok: !out.rolledBack, text: out.message });
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSelfHeal = async () => {
    setBusy('self_heal');
    try {
      const res = await fetch('/api/batch02/pi/services/self-heal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const out = (await res.json()) as ServiceSelfHealReport;
        setHealReport(out);
        setMsg({
          ok: out.failedIds.length === 0,
          text: tx(
            'Szolgáltatás öngyógyítás kész: {0} ellenőrizve, {1} helyreállítva.',
            out.checkedCount,
            out.healedIds.length
          ),
        });
        await loadOverview();
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDiskClean = async (applyCleanup: boolean) => {
    setBusy('disk_clean');
    try {
      const res = await fetch('/api/batch02/pi/disk-clean', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyCleanup, selectedIds: selectedCleanIds }),
      });
      if (res.ok) {
        const out = (await res.json()) as DiskCleanReport;
        setMsg({ ok: true, text: out.message });
        await loadOverview();
      }
    } finally {
      setBusy(null);
    }
  };

  const handlePerfProfile = async (apply: boolean) => {
    setBusy('perf');
    try {
      const res = await fetch('/api/batch02/pi/performance-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: perfMode, zramTargetMb: zramMb, apply }),
      });
      const out = (await res.json()) as PiPerformanceProfileConfig & { error?: string };
      if (!res.ok) {
        setMsg({ ok: false, text: out.error || tx('Teljesítményprofil hiba') });
      } else {
        setMsg({ ok: true, text: out.hardwareNote });
        await Promise.all([loadOverview(), onRefreshState()]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleBootSelfTest = async (triggerRebootNow = false) => {
    setBusy('boot');
    try {
      const res = await fetch('/api/batch02/pi/boot-reboot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runSelfTestNow: true,
          schedulePatch: rebootForm,
          triggerRebootNow,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      setMsg({
        ok: res.ok,
        text: json.message || json.error || tx('Boot és újraindítási beállítás mentve.'),
      });
      await Promise.all([loadOverview(), onRefreshState()]);
    } finally {
      setBusy(null);
    }
  };

  const handleNutUpsPoll = async () => {
    setBusy('ups');
    try {
      const res = await fetch('/api/batch02/pi/nut-ups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ configPatch: upsForm }),
      });
      if (res.ok) {
        const out = (await res.json()) as NutUpsStatusReport;
        setMsg({ ok: !out.shutdownInitiated, text: out.message });
        await loadOverview();
      }
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateDiagBundle = async (download = false) => {
    setBusy('diag_bundle');
    try {
      const res = await fetch('/api/batch02/pi/diagnostic-bundle', { cache: 'no-store' });
      if (res.ok) {
        const bundle = (await res.json()) as AnonymizedDiagnosticBundle;
        setDiagBundle(bundle);
        setMsg({
          ok: true,
          text: tx(
            'Anonimizált diagnosztikai csomag elkészült ({0} maszkolt mező).',
            bundle.redactedFieldsCount
          ),
        });
        if (download) {
          const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `novaswarm-diag-${bundle.bundleId}.json`;
          a.click();
          URL.revokeObjectURL(url);
        }
      }
    } finally {
      setBusy(null);
    }
  };

  const chartPaths = useMemo(() => {
    const points = (data?.healthHistory.points || []).slice(-30);
    if (points.length < 2) return null;
    const width = 620;
    const height = 140;
    const toPath = (vals: number[], maxVal = 100) =>
      vals
        .map((v, i) => {
          const x = Math.round((i * (width - 20)) / Math.max(1, vals.length - 1)) + 10;
          const y = Math.round(
            height - 15 - (Math.min(maxVal, Math.max(0, v)) / maxVal) * (height - 30)
          );
          return `${i === 0 ? 'M' : 'L'}${x},${y}`;
        })
        .join(' ');
    return {
      width,
      height,
      cpuPath: toPath(
        points.map((p) => p.cpuLoadPct),
        100
      ),
      ramPath: toPath(
        points.map((p) => p.ramPct),
        100
      ),
      tempPath: toPath(
        points.map((p) => p.tempC ?? 0),
        100
      ),
    };
  }, [data?.healthHistory.points]);

  if (loading || !data) {
    return (
      <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
        {tx('Pi Rendszerüzemeltetési modul betöltése...')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Cpu className="h-5 w-5 text-slate-700 dark:text-slate-300" />
              {tx('Raspberry Pi & Linux Rendszerüzemeltetés')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                'Tárhely-elhasználódás · Hőmérséklet-előrejelzés · Öngyógyítás · Tisztítás · UPS és 30 napos történet'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tx('Frissítés')}
            </button>
            <button
              type="button"
              onClick={() => void handleGenerateDiagBundle(true)}
              disabled={busy === 'diag_bundle'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {tx('Anonimizált Diagnosztika (.json)')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Tárhely Állapot (F071)')}
            </div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.storageWear.devices[0]?.usedPct ?? 0}% · {data.storageWear.overallHealth}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Hőmérséklet / Feszültség (F072)')}
            </div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.thermalVoltage.currentTempC !== null
                ? `${data.thermalVoltage.currentTempC}°C`
                : tx('N/A')}{' '}
              · {data.thermalVoltage.riskLevel}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Felszabadítható Hely (F075)')}
            </div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.diskCleanPreview.totalReclaimableMb} MB
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {tx('Teljesítmény & RAM (F078)')}
            </div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {data.performanceProfile.recommendedGovernor} · {data.performanceProfile.ramTotalMb}{' '}
              MB
            </div>
          </div>
        </div>

        {msg && (
          <div
            className={`text-xs px-3 py-2 rounded-lg border ${
              msg.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
            }`}
          >
            {msg.text}
          </div>
        )}
      </div>

      {/* 30-Day Health History Chart (F079) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <HeartPulse className="h-4 w-4 text-slate-600" />
              {tx('30 Napos Rendszer-egészségi Napló (F079)')}
            </h4>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {data.healthHistory.stats.count} {tx('minta')} · {tx('Átlag CPU:')}{' '}
              {data.healthHistory.stats.avgCpuPct}% · {tx('Átlag RAM:')}{' '}
              {data.healthHistory.stats.avgRamPct}% · {tx('Max Hőfok:')}{' '}
              {data.healthHistory.stats.maxTempC !== null
                ? `${data.healthHistory.stats.maxTempC}°C`
                : 'N/A'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy === 'sample'}
            onClick={() => void handleSampleHealth()}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {tx('Minta Rögzítése Most')}
          </button>
        </div>

        {chartPaths ? (
          <div className="space-y-2">
            <svg
              viewBox={`0 0 ${chartPaths.width} ${chartPaths.height}`}
              className="w-full h-36 bg-slate-50 dark:bg-slate-950/40 rounded-lg border border-slate-100 dark:border-slate-800"
            >
              <path d={chartPaths.cpuPath} fill="none" stroke="#0f172a" strokeWidth="2" />
              <path d={chartPaths.ramPath} fill="none" stroke="#2563eb" strokeWidth="2" />
              <path
                d={chartPaths.tempPath}
                fill="none"
                stroke="#d97706"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            </svg>
            <div className="flex flex-wrap gap-4 text-xs text-slate-500">
              <span>— CPU (%)</span>
              <span className="text-blue-600">— RAM (%)</span>
              <span className="text-amber-600">--- {tx('Hőmérséklet (°C)')}</span>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500 py-3">
            {tx(
              'Legalább 2 rögzített minta szükséges a grafikonhoz — kattints a „Minta Rögzítése Most” gombra.'
            )}
          </div>
        )}
      </div>

      {/* Grid: Storage Wear & Disk Space Cleaner + Thermal & Perf Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* F071 + F075 */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <HardDrive className="h-4 w-4 text-slate-600" />
            {tx('SD/SSD Elhasználódás (F071) & Lemezterület-tisztító (F075)')}
          </h4>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.storageWear.devices.map((dev) => (
              <div key={`${dev.mountpoint}-${dev.device}`} className="py-2 text-xs space-y-0.5">
                <div className="flex justify-between font-medium text-slate-900 dark:text-slate-100">
                  <span>
                    {dev.mountpoint} ({dev.device})
                  </span>
                  <span className="font-mono tabular-nums">
                    {dev.usedGb}/{dev.totalGb} GB ({dev.usedPct}%)
                  </span>
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  {dev.note}
                  {dev.writtenGb !== null ? ` · ${tx('Írt adat:')} ${dev.writtenGb} GB` : ''}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {tx('Tisztítható területek (Előnézet):')}
            </div>
            {data.diskCleanPreview.suggestions.map((sug) => (
              <label
                key={sug.id}
                className="flex items-start justify-between gap-2 text-xs cursor-pointer"
              >
                <span className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    disabled={!sug.safeToClean}
                    checked={selectedCleanIds.includes(sug.id)}
                    onChange={(e) => {
                      setSelectedCleanIds((prev) =>
                        e.target.checked ? [...prev, sug.id] : prev.filter((id) => id !== sug.id)
                      );
                    }}
                  />
                  <span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {sug.label}
                    </span>
                    <span className="block text-slate-500">{sug.detail}</span>
                  </span>
                </span>
                <span className="font-mono tabular-nums text-slate-600 shrink-0">
                  {sug.reclaimableMb} MB
                </span>
              </label>
            ))}
            <button
              type="button"
              disabled={busy === 'disk_clean'}
              onClick={() => void handleDiskClean(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tx('Kiválasztottak Tisztítása')}
            </button>
          </div>
        </div>

        {/* F072 + F078 */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Thermometer className="h-4 w-4 text-slate-600" />
            {tx('Hőmérséklet-előrejelzés (F072) & Teljesítményprofil (F078)')}
          </h4>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1">
            <div className="font-medium text-slate-900 dark:text-slate-100">
              {data.thermalVoltage.summary}
            </div>
            <div className="text-slate-500 font-mono">
              {tx('Feszültségesés:')}{' '}
              {data.thermalVoltage.undervoltageDetected ? tx('ÉSZLELVE') : tx('Nincs észlelve')}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx('CPU Governor Profil')}
                </label>
                <select
                  value={perfMode}
                  onChange={(e) => setPerfMode(e.target.value as PiPerformanceProfileMode)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                >
                  <option value="auto">auto</option>
                  <option value="ondemand">ondemand</option>
                  <option value="powersave">powersave</option>
                  <option value="performance">performance</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx('ZRAM célméret (MB)')}
                </label>
                <input
                  type="number"
                  min={128}
                  max={4096}
                  value={zramMb}
                  onChange={(e) => setZramMb(Number(e.target.value) || 512)}
                  className="w-full px-2.5 py-1.5 font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded bg-transparent"
                />
              </div>
            </div>
            <div className="text-slate-500">{data.performanceProfile.hardwareNote}</div>
            <button
              type="button"
              disabled={busy === 'perf'}
              onClick={() => void handlePerfProfile(false)}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
            >
              {tx('Profil Javaslat Mentése')}
            </button>
          </div>
        </div>
      </div>

      {/* Grid: Self-Heal + Security Updates + NUT UPS + Boot/Reboot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* F073 + F074 */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Wrench className="h-4 w-4 text-slate-600" />
            {tx('Öngyógyítás Függőségi Sorrendben (F074) & Frissítések (F073)')}
          </h4>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy === 'self_heal'}
              onClick={() => void handleSelfHeal()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg whitespace-nowrap"
            >
              <Activity className="h-3.5 w-3.5" />
              {tx('Szolgáltatások Öngyógyítása')}
            </button>
            <button
              type="button"
              disabled={busy === 'sec_updates'}
              onClick={() => void handleSecurityUpdates(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {tx('Biztonsági Frissítések (Dry-Run)')}
            </button>
          </div>

          {healReport && (
            <div className="text-xs space-y-1 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="font-mono">{healReport.startupOrder.join(' → ')}</div>
              {healReport.steps.map((st) => (
                <div key={st.id} className="text-slate-600 dark:text-slate-300">
                  {st.name}: {st.actionTaken}
                </div>
              ))}
            </div>
          )}

          {updatePlan && (
            <div className="text-xs space-y-1 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="font-medium">{updatePlan.message}</div>
              <div className="font-mono text-slate-500">
                {tx('Karbantartási ablak:')} {updatePlan.maintenanceWindow} ·{' '}
                {updatePlan.pendingUpdates.length} {tx('frissítés')}
              </div>
            </div>
          )}
        </div>

        {/* F076 + F077 + F080 Preview */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <BatteryCharging className="h-4 w-4 text-slate-600" />
            {tx('NUT UPS (F077) & Boot Önteszt / Ütemezett Újraindítás (F076)')}
          </h4>
          <div className="text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
            <div className="font-medium">{data.nutUps.message}</div>
            <div className="text-slate-500 font-mono">
              {tx('Boot önteszt:')}{' '}
              {data.bootReboot?.selfTest
                ? `${data.bootReboot.selfTest.passedCount}/${data.bootReboot.selfTest.totalCount} · ${new Date(data.bootReboot.selfTest.ranAt).toLocaleString(intlLocale)}`
                : tx('Még nem jött létre')}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <label className="col-span-2 flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={upsForm.enabled}
                onChange={(e) => setUpsForm({ ...upsForm, enabled: e.target.checked })}
              />
              <span>{tx('NUT UPS figyelés aktív')}</span>
            </label>
            <input
              type="text"
              value={upsForm.upsName}
              onChange={(e) => setUpsForm({ ...upsForm, upsName: e.target.value })}
              aria-label={tx('UPS neve')}
              placeholder="ups"
              className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-transparent font-mono"
            />
            <input
              type="number"
              value={upsForm.lowBatteryPct}
              onChange={(e) =>
                setUpsForm({ ...upsForm, lowBatteryPct: Number(e.target.value) || 20 })
              }
              aria-label={tx('Alacsony akku %')}
              className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-transparent font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rebootForm.enabled}
                onChange={(e) => setRebootForm({ ...rebootForm, enabled: e.target.checked })}
              />
              <span>{tx('Ütemezett újraindítás')}</span>
            </label>
            <input
              type="text"
              value={rebootForm.cronOrTime}
              onChange={(e) => setRebootForm({ ...rebootForm, cronOrTime: e.target.value })}
              aria-label={tx('Újraindítás időpont')}
              className="w-20 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-transparent font-mono"
            />
            <button
              type="button"
              onClick={() => void handleNutUpsPoll()}
              className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
            >
              {tx('UPS Lekérdezés & Mentés')}
            </button>
            <button
              type="button"
              onClick={() => void handleBootSelfTest(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg whitespace-nowrap"
            >
              <Power className="h-3.5 w-3.5" />
              {tx('Boot Önteszt & Mentés')}
            </button>
          </div>

          {diagBundle && (
            <div className="text-xs font-mono p-2.5 rounded bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300">
              {tx('Csomag ID:')} {diagBundle.bundleId} · {tx('Maszkolva:')}{' '}
              {diagBundle.redactedFieldsCount} · {diagBundle.summary.selfTestsPassed}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
