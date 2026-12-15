import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AnonymizedDiagnosticBundle,
  DiskCleanReport,
  DiskCleanSuggestion,
  NutUpsConfig,
  NutUpsStatusReport,
  PiHealthHistoryPoint,
  PiPerformanceProfileConfig,
  PiPerformanceProfileMode,
  ScheduledRebootConfig,
  SecurityUpdatePlanResult,
  ServiceSelfHealReport,
  ServiceSelfHealStep,
  StorageWearDevice,
  StorageWearReport,
  ThermalVoltagePrediction,
} from '../../../shared/types';
import {
  createPreUpdateCheckpoint,
  runCoreSelfTests,
  runUnifiedDoctor,
  verifyUpdateHealthOrRollback,
} from '../../platform/reliabilityAndDiagnostics';
import { resolveServiceDependencyGraph } from '../../platform/serviceGraph';
import { maskSecretsInLogsAndText } from '../../security/defensiveSuite';
import { assertHostPermission } from '../../security/permissionGate';
import { notifyExceptionToTelegram } from '../../security/totalAutonomy';
import {
  appendAuditLog,
  createApprovalRequest,
  getState,
  getStatePaths,
  updateState,
} from '../../state/store';
import { collectPiHardwareDeepStatus } from '../batch4PiHardwareAndNet';
import {
  inspectStorageWear,
  parseNutUpscOutput,
  predictThermalAndUndervoltage,
  tryExec,
} from './part1';

export function pollNutUpsStatusAndHandlePowerLoss(opts?: {
  configPatch?: Partial<NutUpsConfig>;
  _mockUpscOutput?: string;
}): NutUpsStatusReport {
  if (opts?.configPatch) {
    updateState((s) => {
      const prev: NutUpsConfig = s.settings.nutUpsConfig || {
        enabled: false,
        upsName: 'ups',
        host: '127.0.0.1',
        port: 3493,
        lowBatteryPct: 20,
        shutdownDelaySec: 30,
      };
      s.settings.nutUpsConfig = {
        ...prev,
        ...opts.configPatch,
      };
    });
  }

  const cfg = getState().settings.nutUpsConfig || {
    enabled: false,
    upsName: 'ups',
    host: '127.0.0.1',
    port: 3493,
    lowBatteryPct: 20,
    shutdownDelaySec: 30,
  };

  if (!cfg.enabled && !opts?._mockUpscOutput) {
    return {
      checkedAt: new Date().toISOString(),
      enabled: false,
      reachable: false,
      statusText: 'Kikapcsolva',
      onBattery: false,
      batteryChargePct: null,
      runtimeSeconds: null,
      shutdownInitiated: false,
      message: 'A NUT UPS figyelés jelenleg ki van kapcsolva.',
    };
  }

  const upsTarget = `${cfg.upsName.replace(/[^a-zA-Z0-9._-]/g, '')}@${cfg.host.replace(/[^a-zA-Z0-9._:-]/g, '')}:${Number(cfg.port) || 3493}`;
  const raw = opts?._mockUpscOutput ?? tryExec('upsc', [upsTarget]);
  if (!raw) {
    return {
      checkedAt: new Date().toISOString(),
      enabled: cfg.enabled,
      reachable: false,
      statusText: 'Nem elérhető',
      onBattery: false,
      batteryChargePct: null,
      runtimeSeconds: null,
      shutdownInitiated: false,
      message: `NUT démon (${upsTarget}) nem elérhető vagy nincs upsc kliens telepítve.`,
    };
  }

  const parsed = parseNutUpscOutput(raw);
  let shutdownInitiated = false;
  let approvalId: string | undefined;
  let message = `UPS állapot: ${parsed.statusText}${parsed.batteryChargePct !== null ? ` · Akku: ${parsed.batteryChargePct}%` : ''}`;

  if (
    parsed.onBattery &&
    parsed.batteryChargePct !== null &&
    parsed.batteryChargePct <= cfg.lowBatteryPct
  ) {
    shutdownInitiated = true;
    void notifyExceptionToTelegram(
      `ÁRAMKIMARADÁS: UPS akkumulátor ${parsed.batteryChargePct}% (<= ${cfg.lowBatteryPct}%), biztonságos leállítás előkészítve!`,
      true
    );
    const ap = createApprovalRequest({
      type: 'destructive_shell',
      title: `UPS alacsony akku (${parsed.batteryChargePct}%) — Gazdagép leállítás`,
      commandOrTarget: `sudo /sbin/shutdown -h +0 "NUT UPS low battery"`,
      requestedBy: 'NUT UPS Figyelő',
      impactSummary: `Áramkimaradás miatt szabályozott leállítás (${cfg.shutdownDelaySec}s késleltetés).`,
    });
    approvalId = ap.id;
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'nut-ups',
      sourceAgentName: 'NUT UPS Védelem',
      message: `Áramkimaradás és alacsony töltöttség (${parsed.batteryChargePct}%). Graceful shutdown jóváhagyási/riasztási folyamat indítva (${ap.id}).`,
      verifiedExecution: true,
    });
    message = `KRITIKUS: Akkumulátoros üzem (${parsed.batteryChargePct}%), szabályozott leállítási kérelem és riasztás kiadva!`;
  }

  return {
    checkedAt: new Date().toISOString(),
    enabled: true,
    reachable: true,
    statusText: parsed.statusText,
    onBattery: parsed.onBattery,
    batteryChargePct: parsed.batteryChargePct,
    runtimeSeconds: parsed.runtimeSeconds,
    shutdownInitiated,
    approvalId,
    message,
  };
}

// ============================================================================
// F078: Hardware-Aware Performance Profile (CPU Governor + ZRAM)
// ============================================================================

export function evaluateAndApplyPerformanceProfile(opts?: {
  mode?: PiPerformanceProfileMode;
  zramTargetMb?: number;
  apply?: boolean;
  _mockSysfs?: { governor: string; zramMb: number };
}): PiPerformanceProfileConfig {
  const s = getState();
  const ramTotalMb = Math.round(os.totalmem() / 1_048_576);
  const isLowRamPi = ramTotalMb <= 2200;
  const mode: PiPerformanceProfileMode = opts?.mode || s.settings.performanceProfileMode || 'auto';
  const recommendedGovernor = mode === 'auto' ? (isLowRamPi ? 'ondemand' : 'ondemand') : mode;
  const recommendedZramMb =
    opts?.zramTargetMb ?? s.settings.zramTargetMb ?? (isLowRamPi ? 768 : 512);

  let currentGovernor: string | null = opts?._mockSysfs?.governor ?? null;
  if (!currentGovernor) {
    try {
      const govPath = '/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor';
      if (fs.existsSync(govPath)) {
        currentGovernor = fs.readFileSync(govPath, 'utf8').trim();
      }
    } catch {
      currentGovernor = null;
    }
  }

  let currentZramMb = opts?._mockSysfs?.zramMb ?? 0;
  if (!opts?._mockSysfs) {
    try {
      const zramSizePath = '/sys/block/zram0/disksize';
      if (fs.existsSync(zramSizePath)) {
        currentZramMb = Math.round(
          Number(fs.readFileSync(zramSizePath, 'utf8').trim()) / 1_048_576
        );
      }
    } catch {
      currentZramMb = 0;
    }
  }

  let applied = false;
  let hardwareNote = currentGovernor
    ? `Észlelt CPU governor: ${currentGovernor}, RAM: ${ramTotalMb} MB.`
    : `Hardveres cpufreq/ZRAM sysfs nem írható ebben a környezetben (RAM: ${ramTotalMb} MB, javaslat mentve).`;

  updateState((draft) => {
    draft.settings.performanceProfileMode = mode;
    draft.settings.zramTargetMb = recommendedZramMb;
  });

  if (opts?.apply) {
    if (!opts._mockSysfs) {
      assertHostPermission(`performance_profile:${recommendedGovernor}`);
    }
    if (opts._mockSysfs) {
      opts._mockSysfs.governor = recommendedGovernor;
      opts._mockSysfs.zramMb = recommendedZramMb;
      currentGovernor = recommendedGovernor;
      currentZramMb = recommendedZramMb;
      applied = true;
      hardwareNote = `Teljesítményprofil alkalmazva (szimulált sysfs): governor=${recommendedGovernor}, ZRAM=${recommendedZramMb} MB.`;
    } else if (currentGovernor !== null) {
      const govPath = '/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor';
      try {
        fs.writeFileSync(govPath, recommendedGovernor, 'utf8');
        currentGovernor = recommendedGovernor;
        applied = true;
        hardwareNote = `CPU governor beállítva: ${recommendedGovernor}.`;
      } catch (err) {
        hardwareNote = `Sysfs írás nem sikerült (root/cpufreq jogosultság szükséges): ${err instanceof Error ? err.message : String(err)}`;
      }
    }
  }

  return {
    mode,
    recommendedGovernor,
    currentGovernor,
    ramTotalMb,
    recommendedZramMb,
    currentZramMb,
    applied,
    hardwareNote,
  };
}

// ============================================================================
// F079: 30-Day System Health History Log + Summary Stats
// ============================================================================

export function recordHealthHistorySnapshot(
  overridePoint?: Partial<PiHealthHistoryPoint>
): PiHealthHistoryPoint {
  const deep = collectPiHardwareDeepStatus();
  const totalMem = os.totalmem() || 1;
  const freeMem = os.freemem();
  const ramPct = Math.max(0, Math.min(100, Math.round(((totalMem - freeMem) / totalMem) * 100)));
  const cores = Math.max(1, os.cpus().length);
  const cpuLoadPct = Math.max(0, Math.min(100, Math.round((deep.loadAvg1m / cores) * 100)));
  const wear = inspectStorageWear();
  const diskPct = wear.devices[0]?.usedPct ?? 0;
  const tempC = deep.thermalZones.length > 0 ? deep.thermalZones[0].tempC : null;

  const point: PiHealthHistoryPoint = {
    timestamp: overridePoint?.timestamp || new Date().toISOString(),
    cpuLoadPct: overridePoint?.cpuLoadPct ?? cpuLoadPct,
    ramPct: overridePoint?.ramPct ?? ramPct,
    diskPct: overridePoint?.diskPct ?? diskPct,
    tempC: overridePoint?.tempC !== undefined ? overridePoint.tempC : tempC,
    undervoltage: Boolean(overridePoint?.undervoltage),
  };

  const cutoffMs = Date.now() - 30 * 86_400_000;
  updateState((s) => {
    const next = [...(s.piHealthSnapshots || []), point]
      .filter((p) => {
        const ts = Date.parse(p.timestamp);
        return Number.isFinite(ts) && ts >= cutoffMs;
      })
      .slice(-720); // up to 30 days hourly
    s.piHealthSnapshots = next;
  });

  return point;
}

export function get30DayHealthHistory(): {
  points: PiHealthHistoryPoint[];
  stats: {
    count: number;
    avgCpuPct: number;
    avgRamPct: number;
    maxDiskPct: number;
    maxTempC: number | null;
    undervoltageEvents: number;
  };
} {
  const cutoffMs = Date.now() - 30 * 86_400_000;
  const points = (getState().piHealthSnapshots || []).filter((p) => {
    const ts = Date.parse(p.timestamp);
    return Number.isFinite(ts) && ts >= cutoffMs;
  });

  if (points.length === 0) {
    return {
      points: [],
      stats: {
        count: 0,
        avgCpuPct: 0,
        avgRamPct: 0,
        maxDiskPct: 0,
        maxTempC: null,
        undervoltageEvents: 0,
      },
    };
  }

  const avgCpuPct = Math.round(points.reduce((a, p) => a + p.cpuLoadPct, 0) / points.length);
  const avgRamPct = Math.round(points.reduce((a, p) => a + p.ramPct, 0) / points.length);
  const maxDiskPct = Math.max(...points.map((p) => p.diskPct));
  const temps = points.map((p) => p.tempC).filter((t): t is number => typeof t === 'number');
  const maxTempC = temps.length > 0 ? Math.max(...temps) : null;
  const undervoltageEvents = points.filter((p) => p.undervoltage).length;

  return {
    points,
    stats: {
      count: points.length,
      avgCpuPct,
      avgRamPct,
      maxDiskPct,
      maxTempC,
      undervoltageEvents,
    },
  };
}

// ============================================================================
// F080: One-Click Anonymized Diagnostic Bundle
// ============================================================================

function anonymizeStringDeep(text: string): { clean: string; redactions: number } {
  const masked = maskSecretsInLogsAndText(text);
  let clean = masked.masked;
  let redactions = masked.foundCount;

  // Mask emails
  clean = clean.replace(/[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, (_m, dom: string) => {
    redactions += 1;
    return `***@${dom}`;
  });
  // Mask private LAN IPs while keeping subnet shape
  clean = clean.replace(
    /\b(192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.(\d{1,3})\.(\d{1,3})\b/g,
    (_m, p1: string) => {
      redactions += 1;
      return `${p1}.X.X`;
    }
  );
  // Mask home user path
  clean = clean.replace(/\/(home|Users)\/[a-zA-Z0-9._-]+/g, (_m, root: string) => {
    redactions += 1;
    return `/${root}/<USER>`;
  });

  return { clean, redactions };
}

function anonymizeValueRecursive(val: unknown): { value: unknown; redactions: number } {
  if (typeof val === 'string') {
    const r = anonymizeStringDeep(val);
    return { value: r.clean, redactions: r.redactions };
  }
  if (Array.isArray(val)) {
    let total = 0;
    const arr = val.map((item) => {
      const r = anonymizeValueRecursive(item);
      total += r.redactions;
      return r.value;
    });
    return { value: arr, redactions: total };
  }
  if (val && typeof val === 'object') {
    let total = 0;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      if (/password|secret|token|apikey|keyhash/i.test(k)) {
        out[k] = '***REDACTED***';
        total += 1;
      } else {
        const r = anonymizeValueRecursive(v);
        total += r.redactions;
        out[k] = r.value;
      }
    }
    return { value: out, redactions: total };
  }
  return { value: val, redactions: 0 };
}

export async function buildAnonymizedDiagnosticBundle(): Promise<AnonymizedDiagnosticBundle> {
  const s = getState();
  const doctor = await runUnifiedDoctor();
  const dag = resolveServiceDependencyGraph();
  const storage = inspectStorageWear();
  const thermal = predictThermalAndUndervoltage();

  let appVersion = '1.0.0';
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
    ) as { version?: string };
    if (pkg.version) appVersion = pkg.version;
  } catch {
    // ignore
  }

  const rawPayload = {
    schemaVersion: s.settings.schemaVersion,
    os: {
      platform: os.platform(),
      arch: os.arch(),
      release: os.release(),
      totalMemMb: Math.round(os.totalmem() / 1_048_576),
    },
    settingsFlags: {
      language: s.settings.language,
      webAuthEnabled: s.settings.webAuthEnabled,
      guardrailsEnabled: s.settings.guardrailsEnabled,
      ollamaOnlyMode: s.settings.ollamaOnlyMode,
      lowRamPiMode: doctor.lowRamPiMode,
      outboundToolAllowlistEnabled: Boolean(s.settings.outboundToolAllowlistEnabled),
      performanceProfileMode: s.settings.performanceProfileMode || 'auto',
    },
    doctor: {
      overallOk: doctor.overallOk,
      checks: doctor.legacyDoctorChecks,
      recommendations: doctor.recommendations,
    },
    selfTest: doctor.selfTest,
    serviceGraph: {
      hasCycle: dag.hasCycle,
      startupOrder: dag.startupOrder,
      totalEstimatedRamMb: dag.totalEstimatedRamMb,
    },
    storageSummary: storage.devices.map((d) => ({
      mount: d.mountpoint,
      usedPct: d.usedPct,
      health: d.healthStatus,
      wearPct: d.wearPct,
    })),
    thermalSummary: thermal.summary,
    recentCrashes: (s.anonymizedCrashReports || []).slice(0, 15),
  };

  const anonymized = anonymizeValueRecursive(rawPayload);

  return {
    generatedAt: new Date().toISOString(),
    bundleId: `diag-${crypto.randomUUID().slice(0, 8)}`,
    appVersion,
    platform: `${os.platform()}/${os.arch()}`,
    redactedFieldsCount: anonymized.redactions,
    summary: {
      doctorOk: doctor.overallOk,
      serviceGraphCycle: dag.hasCycle,
      crashReportsCount: (s.anonymizedCrashReports || []).length,
      selfTestsPassed: `${doctor.selfTest.passedCount}/${doctor.selfTest.totalCount}`,
    },
    payload: anonymized.value as Record<string, unknown>,
  };
}
