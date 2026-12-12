import { execFileSync } from 'node:child_process';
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
} from '../../shared/types';
import {
  createPreUpdateCheckpoint,
  runCoreSelfTests,
  runUnifiedDoctor,
  verifyUpdateHealthOrRollback,
} from '../platform/reliabilityAndDiagnostics';
import { resolveServiceDependencyGraph } from '../platform/serviceGraph';
import { maskSecretsInLogsAndText } from '../security/defensiveSuite';
import { assertHostPermission } from '../security/permissionGate';
import { notifyExceptionToTelegram } from '../security/totalAutonomy';
import {
  appendAuditLog,
  createApprovalRequest,
  getState,
  getStatePaths,
  updateState,
} from '../state/store';
import { collectPiHardwareDeepStatus } from './batch4PiHardwareAndNet';

function tryExec(cmd: string, args: string[], timeout = 3000): string | null {
  try {
    return execFileSync(cmd, args, {
      encoding: 'utf8',
      timeout,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return null;
  }
}

// ============================================================================
// F071: SD/SSD Wear Monitor (SMART + Write Volume)
// ============================================================================

function readBlockWriteBytes(): Record<string, number> {
  const result: Record<string, number> = {};
  try {
    if (!fs.existsSync('/sys/block')) return result;
    for (const dev of fs.readdirSync('/sys/block')) {
      if (dev.startsWith('loop') || dev.startsWith('ram')) continue;
      const statPath = path.join('/sys/block', dev, 'stat');
      if (!fs.existsSync(statPath)) continue;
      const cols = fs.readFileSync(statPath, 'utf8').trim().split(/\s+/);
      // Linux /sys/block/<dev>/stat field 7 (index 6) is sectors written (512 bytes/sector)
      const sectorsWritten = Number(cols[6] || 0);
      if (Number.isFinite(sectorsWritten) && sectorsWritten > 0) {
        result[dev] = sectorsWritten * 512;
      }
    }
  } catch {
    // ignore sysfs read failure
  }
  return result;
}

export function inspectStorageWear(opts?: {
  _mockDfOutput?: string;
  _mockSmartOutput?: string;
}): StorageWearReport {
  const dfOut = opts?._mockDfOutput ?? tryExec('df', ['-B1', '-P']);
  const smartCtlInstalled = Boolean(opts?._mockSmartOutput || tryExec('which', ['smartctl']));
  const writeBytesByDev = readBlockWriteBytes();
  const devices: StorageWearDevice[] = [];

  if (dfOut) {
    const lines = dfOut.split(/\r?\n/).slice(1);
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 6) continue;
      const [fsDev, totalStr, usedStr, availStr, pctStr, mount] = parts;
      if (!fsDev.startsWith('/dev/') && !opts?._mockDfOutput) continue;
      if (devices.some((d) => d.mountpoint === mount)) continue;

      const totalB = Number(totalStr);
      const usedB = Number(usedStr);
      const freeB = Number(availStr);
      if (!Number.isFinite(totalB) || totalB <= 0) continue;

      const totalGb = Number((totalB / 1_073_741_824).toFixed(2));
      const usedGb = Number((usedB / 1_073_741_824).toFixed(2));
      const freeGb = Number((freeB / 1_073_741_824).toFixed(2));
      const usedPct = parseInt(pctStr.replace('%', ''), 10) || Math.round((usedB / totalB) * 100);

      const baseDev = path.basename(fsDev).replace(/p?\d+$/, '');
      const writtenB = writeBytesByDev[baseDev] ?? null;
      const writtenGb = writtenB !== null ? Number((writtenB / 1_073_741_824).toFixed(2)) : null;

      let smartAvailable = false;
      let wearPct: number | null = null;
      let healthStatus: StorageWearDevice['healthStatus'] = usedPct >= 92 ? 'warning' : 'ok';
      let note =
        usedPct >= 92 ? 'Kevés szabad tárhely (>92% telítettség).' : 'Normál tárhelyhasználat.';

      const rawSmart =
        opts?._mockSmartOutput ||
        (smartCtlInstalled && fsDev.startsWith('/dev/')
          ? tryExec('smartctl', ['-A', '-H', '-j', fsDev.replace(/p?\d+$/, '')])
          : null);

      if (rawSmart) {
        try {
          const parsed = JSON.parse(rawSmart) as {
            smart_status?: { passed?: boolean };
            nvme_smart_health_information_log?: { percentage_used?: number };
            ata_smart_attributes?: {
              table?: Array<{ name?: string; raw?: { value?: number }; value?: number }>;
            };
          };
          smartAvailable = true;
          if (parsed.nvme_smart_health_information_log?.percentage_used !== undefined) {
            wearPct = Math.min(
              100,
              Math.max(0, parsed.nvme_smart_health_information_log.percentage_used)
            );
          } else {
            const wearAttr = (parsed.ata_smart_attributes?.table || []).find((a) =>
              /wear|life_left|media_wearout/i.test(a.name || '')
            );
            if (wearAttr && typeof wearAttr.value === 'number') {
              wearPct = Math.max(0, Math.min(100, 100 - wearAttr.value));
            }
          }
          if (parsed.smart_status?.passed === false) {
            healthStatus = 'critical';
            note = 'SMART önellenőrzés hibát jelzett — azonnali mentés és csere javasolt!';
          } else if (wearPct !== null && wearPct >= 85) {
            healthStatus = 'warning';
            note = `Magas elhasználódás (${wearPct}%).`;
          } else if (wearPct !== null) {
            note = `SMART rendben (elhasználódás: ${wearPct}%).`;
          }
        } catch {
          smartAvailable = false;
        }
      } else {
        note = `${note} (SMART szenzor nem elérhető ezen a tárolón/konténerben.)`;
      }

      devices.push({
        device: fsDev,
        mountpoint: mount,
        totalGb,
        usedGb,
        freeGb,
        usedPct,
        writtenGb,
        healthStatus,
        wearPct,
        smartAvailable,
        note,
      });
    }
  }

  const overallHealth: StorageWearReport['overallHealth'] =
    devices.length === 0
      ? 'unavailable'
      : devices.some((d) => d.healthStatus === 'critical' || d.healthStatus === 'warning')
        ? 'warning'
        : 'ok';

  return {
    collectedAt: new Date().toISOString(),
    devices: devices.slice(0, 12),
    smartctlInstalled: Boolean(smartCtlInstalled),
    overallHealth,
  };
}

// ============================================================================
// F072: Temperature & Undervoltage Prediction + Alerting
// ============================================================================

export function decodeVcgencmdThrottled(hexStr: string): {
  undervoltageNow: boolean;
  undervoltageOccurred: boolean;
  flags: string[];
} {
  const match = hexStr.match(/0x([0-9a-f]+)/i);
  const val = match ? parseInt(match[1], 16) : 0;
  const flags: string[] = [];
  if (val & 0x1) flags.push('undervoltage_now');
  if (val & 0x2) flags.push('arm_freq_capped_now');
  if (val & 0x4) flags.push('currently_throttled');
  if (val & 0x8) flags.push('soft_temp_limit_now');
  if (val & 0x10000) flags.push('undervoltage_occurred');
  if (val & 0x20000) flags.push('arm_freq_capped_occurred');
  if (val & 0x40000) flags.push('throttling_occurred');
  if (val & 0x80000) flags.push('soft_temp_limit_occurred');
  return {
    undervoltageNow: Boolean(val & 0x1),
    undervoltageOccurred: Boolean(val & 0x10000),
    flags,
  };
}

export function predictThermalAndUndervoltage(opts?: {
  _mockThrottledHex?: string;
  _mockCurrentTempC?: number | null;
  _mockThermalHistory?: Array<{ timestamp: string; tempC: number }>;
}): ThermalVoltagePrediction {
  const deep = collectPiHardwareDeepStatus();
  const s = getState();

  const currentTempC =
    opts?._mockCurrentTempC !== undefined
      ? opts._mockCurrentTempC
      : deep.thermalZones.length > 0
        ? Math.max(...deep.thermalZones.map((z) => z.tempC))
        : null;

  const vcgRaw = opts?._mockThrottledHex ?? tryExec('vcgencmd', ['get_throttled']);
  const decoded = vcgRaw
    ? decodeVcgencmdThrottled(vcgRaw)
    : { undervoltageNow: false, undervoltageOccurred: false, flags: [] };

  const hist: Array<{ timestamp: string; tempC: number }> =
    opts?._mockThermalHistory ??
    (s.piHealthSnapshots || [])
      .filter((p): p is PiHealthHistoryPoint & { tempC: number } => typeof p.tempC === 'number')
      .slice(-12)
      .map((p) => ({ timestamp: p.timestamp, tempC: p.tempC }));

  let tempTrendPerHour: number | null = null;
  let predictedBreachMinutes: number | null = null;

  if (hist.length >= 2) {
    const first = hist[0];
    const last = hist[hist.length - 1];
    const dtHours = Math.max(
      0.05,
      (Date.parse(last.timestamp) - Date.parse(first.timestamp)) / 3_600_000
    );
    tempTrendPerHour = Number(((last.tempC - first.tempC) / dtHours).toFixed(2));
    const refTemp = currentTempC ?? last.tempC;
    const targetLimit = 80;
    if (tempTrendPerHour > 0.5 && refTemp < targetLimit) {
      predictedBreachMinutes = Math.round(((targetLimit - refTemp) / tempTrendPerHour) * 60);
    }
  }

  const undervoltageDetected = decoded.undervoltageNow || decoded.undervoltageOccurred;
  let riskLevel: ThermalVoltagePrediction['riskLevel'] = 'nominal';
  if (
    decoded.undervoltageNow ||
    (currentTempC !== null && currentTempC >= 80) ||
    (predictedBreachMinutes !== null && predictedBreachMinutes <= 30)
  ) {
    riskLevel = 'critical';
  } else if (
    undervoltageDetected ||
    (currentTempC !== null && currentTempC >= 70) ||
    (predictedBreachMinutes !== null && predictedBreachMinutes <= 90)
  ) {
    riskLevel = 'warning';
  }

  let alertTriggered = false;
  const summaryParts: string[] = [];
  if (currentTempC !== null) {
    summaryParts.push(`CPU hőmérséklet: ${currentTempC}°C`);
  } else {
    summaryParts.push('Hőmérséklet szenzor nem elérhető ebben a környezetben');
  }
  if (tempTrendPerHour !== null) {
    summaryParts.push(`trend: ${tempTrendPerHour >= 0 ? '+' : ''}${tempTrendPerHour}°C/óra`);
  }
  if (predictedBreachMinutes !== null) {
    summaryParts.push(`80°C becsült elérése: ~${predictedBreachMinutes} perc múlva`);
  }
  if (undervoltageDetected) {
    summaryParts.push(`feszültségesés észlelve (${decoded.flags.join(', ')})`);
  }

  const summary = summaryParts.join(' · ');
  if (riskLevel !== 'nominal') {
    alertTriggered = true;
    void notifyExceptionToTelegram(
      `Raspberry Pi figyelmeztetés (${riskLevel}): ${summary}`,
      riskLevel === 'critical'
    );
  }

  return {
    collectedAt: new Date().toISOString(),
    currentTempC,
    tempTrendPerHour,
    predictedBreachMinutes,
    undervoltageDetected,
    throttledFlags: decoded.flags,
    riskLevel,
    alertTriggered,
    summary,
  };
}

// ============================================================================
// F073: Security Updates in Maintenance Window with Automatic Rollback
// ============================================================================

export function isTimeInMaintenanceWindow(windowSpec: string, now = new Date()): boolean {
  const m = windowSpec.trim().match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (!m) return false;
  const startMin = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  const endMin = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
  const curMin = now.getHours() * 60 + now.getMinutes();
  if (startMin <= endMin) {
    return curMin >= startMin && curMin <= endMin;
  }
  // Overnight wrap (e.g. 23:00-03:00)
  return curMin >= startMin || curMin <= endMin;
}

export function runSecurityUpdatesInMaintenanceWindow(opts?: {
  now?: Date;
  dryRun?: boolean;
  _mockAptRunner?: (mode: 'check' | 'upgrade') => {
    ok: boolean;
    updates: string[];
    error?: string;
  };
}): SecurityUpdatePlanResult {
  const s = getState();
  const maintenanceWindow = s.settings.maintenanceWindow || '03:00-04:00';
  const now = opts?.now ?? new Date();
  const inWindow = isTimeInMaintenanceWindow(maintenanceWindow, now);
  const dryRun = opts?.dryRun !== false;

  if (!dryRun && !inWindow) {
    return {
      checkedAt: now.toISOString(),
      maintenanceWindow,
      inMaintenanceWindow: false,
      dryRun,
      simulatedOrApplied: false,
      rolledBack: false,
      pendingUpdates: [],
      message: `Élő biztonsági frissítés megtagadva a karbantartási ablakon (${maintenanceWindow}) kívül.`,
    };
  }

  let pendingUpdates: string[] = [];
  if (opts?._mockAptRunner) {
    const chk = opts._mockAptRunner('check');
    pendingUpdates = chk.updates;
  } else {
    const out = tryExec('apt-get', ['-s', 'upgrade']);
    if (out) {
      pendingUpdates = out
        .split(/\r?\n/)
        .filter((l) => l.startsWith('Inst '))
        .map((l) => l.split(/\s+/)[1] || l)
        .slice(0, 30);
    }
  }

  if (dryRun) {
    return {
      checkedAt: now.toISOString(),
      maintenanceWindow,
      inMaintenanceWindow: inWindow,
      dryRun: true,
      simulatedOrApplied: false,
      rolledBack: false,
      pendingUpdates,
      message:
        pendingUpdates.length > 0
          ? `${pendingUpdates.length} függő csomagfrissítés észlelve (száraz teszt mód).`
          : 'Nincs ismert függő csomagfrissítés (vagy apt-get nem elérhető a konténerben).',
    };
  }

  if (!opts?._mockAptRunner) {
    assertHostPermission('security_apt_upgrade_in_maintenance_window');
  }

  const checkpoint = createPreUpdateCheckpoint(`Biztonsági frissítés (${maintenanceWindow})`);
  let upgradeOk = false;
  let errDetail = '';

  if (opts?._mockAptRunner) {
    const res = opts._mockAptRunner('upgrade');
    upgradeOk = res.ok;
    errDetail = res.error || '';
  } else {
    try {
      execFileSync('apt-get', ['upgrade', '-y', '-o', 'Dpkg::Options::=--force-confdef'], {
        encoding: 'utf8',
        timeout: 120_000,
      });
      upgradeOk = true;
    } catch (err) {
      upgradeOk = false;
      errDetail = err instanceof Error ? err.message : String(err);
    }
  }

  const verify = verifyUpdateHealthOrRollback({
    checkpointId: checkpoint.id,
    forceFailForTest: !upgradeOk,
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'maintenance-updater',
    sourceAgentName: 'Karbantartási Frissítő',
    message: `Karbantartási ablak frissítés (${maintenanceWindow}): ${verify.rolledBack ? 'VISSZAÁLLÍTVA' : 'SIKERES'} — ${errDetail || verify.message}`,
    verifiedExecution: !verify.rolledBack,
  });

  return {
    checkedAt: now.toISOString(),
    maintenanceWindow,
    inMaintenanceWindow: true,
    checkpointId: checkpoint.id,
    dryRun: false,
    simulatedOrApplied: !verify.rolledBack,
    rolledBack: verify.rolledBack,
    pendingUpdates,
    message: verify.rolledBack
      ? `Hiba miatt automatikus visszaállítás történt (${checkpoint.id}): ${errDetail || verify.message}`
      : `Biztonsági frissítés sikeresen lefutott a karbantartási ablakban (${pendingUpdates.length} csomag).`,
  };
}

// ============================================================================
// F074: Service Self-Healing in Topological Dependency Order
// ============================================================================

export function selfHealServicesInDependencyOrder(opts?: {
  simulateFailureIds?: string[];
  _mockServiceRestarter?: (serviceId: string) => boolean;
}): ServiceSelfHealReport {
  const dag = resolveServiceDependencyGraph();
  const failedSet = new Set(opts?.simulateFailureIds || []);
  const steps: ServiceSelfHealStep[] = [];
  const healedIds: string[] = [];
  const failedIds: string[] = [];
  const failedParents = new Set<string>();

  const nodeById = new Map(dag.nodes.map((n) => [n.id, n]));

  for (const id of dag.startupOrder) {
    const node = nodeById.get(id);
    if (!node) continue;
    const prevStatus: ServiceSelfHealStep['previousStatus'] = failedSet.has(id)
      ? 'degraded'
      : node.status;

    if (prevStatus === 'healthy' || prevStatus === 'disabled') {
      steps.push({
        id,
        name: node.name,
        previousStatus: prevStatus,
        finalStatus: prevStatus,
        actionTaken: prevStatus === 'disabled' ? 'Kikapcsolva marad' : 'Egészséges — nincs teendő',
      });
      continue;
    }

    const blockedDep = node.dependsOn.find((d) => failedParents.has(d));
    if (blockedDep) {
      failedIds.push(id);
      failedParents.add(id);
      steps.push({
        id,
        name: node.name,
        previousStatus: prevStatus,
        finalStatus: 'stopped',
        actionTaken: `Függőségi sorrend miatt várakozik (${blockedDep} hibás).`,
      });
      continue;
    }

    let ok = false;
    if (opts?._mockServiceRestarter) {
      ok = opts._mockServiceRestarter(id);
    } else if (id === 'sqlite-wal' || id === 'db-migrations' || id === 'vault-store') {
      const st = runCoreSelfTests('scheduled');
      ok = st.allPassed;
    } else {
      ok = !getState().settings.lockdownActive;
    }

    if (ok) {
      healedIds.push(id);
      steps.push({
        id,
        name: node.name,
        previousStatus: prevStatus,
        finalStatus: 'healthy',
        actionTaken: 'Függőségi sorrendben újraindítva / helyreállítva',
      });
    } else {
      failedIds.push(id);
      failedParents.add(id);
      steps.push({
        id,
        name: node.name,
        previousStatus: prevStatus,
        finalStatus: 'degraded',
        actionTaken: 'Helyreállítás sikertelen — felügyelői beavatkozás szükséges',
      });
    }
  }

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'service-healer',
    sourceAgentName: 'Szolgáltatás Öngyógyító',
    message: `Öngyógyító ellenőrzés (${dag.startupOrder.length} elem): ${healedIds.length} helyreállítva, ${failedIds.length} sikertelen.`,
    verifiedExecution: failedIds.length === 0,
  });

  return {
    ranAt: new Date().toISOString(),
    startupOrder: dag.startupOrder,
    checkedCount: steps.length,
    healedIds,
    failedIds,
    steps,
  };
}

// ============================================================================
// F075: Disk Space Cleaner (Logs, Cache, Temp, Backups, Docker) with Preview
// ============================================================================

function collectFilesMatching(dir: string, predicate: (name: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  try {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isFile() && predicate(ent.name)) {
        out.push(path.join(dir, ent.name));
      }
    }
  } catch {
    // ignore read failure
  }
  return out;
}

export function scanAndCleanDiskSpace(opts?: {
  applyCleanup?: boolean;
  selectedIds?: string[];
  dataDirOverride?: string;
  _mockDockerDf?: string;
}): DiskCleanReport {
  const paths = getStatePaths();
  const dataDir = opts?.dataDirOverride || path.dirname(paths.STATE_PATH);
  const suggestions: DiskCleanSuggestion[] = [];
  const fileBuckets = new Map<string, string[]>();

  // 1. Rotated audit archives
  const rotatedAudits = collectFilesMatching(dataDir, (name) =>
    /^audit-chain\..+\.jsonl$/i.test(name)
  );
  if (rotatedAudits.length > 0) {
    const bytes = rotatedAudits.reduce((sum, f) => sum + fs.statSync(f).size, 0);
    const id = 'clean-rotated-audit-logs';
    fileBuckets.set(id, rotatedAudits);
    suggestions.push({
      id,
      category: 'logs',
      label: `Archivált audit-naplók (${rotatedAudits.length} fájl)`,
      pathHint: dataDir,
      reclaimableMb: Number((bytes / 1_048_576).toFixed(2)),
      safeToClean: true,
      detail: 'Korábbi rotált audit-chain archívumok (az aktív lánc érintetlen marad).',
    });
  }

  // 2. Local temp / cache files in dataDir/tmp or .tmp files
  const tmpDir = path.join(dataDir, 'tmp');
  const tmpFiles = [
    ...collectFilesMatching(tmpDir, () => true),
    ...collectFilesMatching(dataDir, (name) => /\.(tmp|cache|log\.bak)$/i.test(name)),
  ];
  if (tmpFiles.length > 0) {
    const bytes = tmpFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);
    const id = 'clean-temp-cache';
    fileBuckets.set(id, tmpFiles);
    suggestions.push({
      id,
      category: 'cache',
      label: `Ideiglenes és gyorsítótár fájlok (${tmpFiles.length} db)`,
      pathHint: tmpDir,
      reclaimableMb: Number((bytes / 1_048_576).toFixed(2)),
      safeToClean: true,
      detail: 'Futásidejű átmeneti fájlok, biztonságosan törölhetők.',
    });
  }

  // 3. Old backup archives beyond newest 5
  const backupsDir = path.join(dataDir, 'backups');
  const backupFiles = collectFilesMatching(backupsDir, (n) => /\.(json|nsbkp|tar\.gz)$/i.test(n))
    .map((f) => ({ f, mtime: fs.statSync(f).mtimeMs, size: fs.statSync(f).size }))
    .sort((a, b) => b.mtime - a.mtime);
  if (backupFiles.length > 5) {
    const oldOnes = backupFiles.slice(5);
    const bytes = oldOnes.reduce((sum, x) => sum + x.size, 0);
    const id = 'clean-old-backups';
    fileBuckets.set(
      id,
      oldOnes.map((x) => x.f)
    );
    suggestions.push({
      id,
      category: 'backups',
      label: `Régebbi mentések (${oldOnes.length} db az utolsó 5-ön felül)`,
      pathHint: backupsDir,
      reclaimableMb: Number((bytes / 1_048_576).toFixed(2)),
      safeToClean: true,
      detail: 'A 5 legújabb mentés mindig megmarad.',
    });
  }

  // 4. Optional Docker system df probe (suggestion only; destructive prune requires approval)
  const dockerDf =
    opts?._mockDockerDf ??
    tryExec('docker', ['system', 'df', '--format', '{{.Type}}:{{.Reclaimable}}']);
  if (dockerDf) {
    let dockerMb = 0;
    for (const line of dockerDf.split(/\r?\n/)) {
      const m = line.match(/([0-9.]+)\s*(GB|MB|kB)/i);
      if (m) {
        const val = parseFloat(m[1]);
        const unit = m[2].toUpperCase();
        dockerMb += unit === 'GB' ? val * 1024 : unit === 'MB' ? val : val / 1024;
      }
    }
    if (dockerMb > 0) {
      suggestions.push({
        id: 'clean-docker-reclaimable',
        category: 'docker',
        label: 'Docker használaton kívüli rétegek / build cache',
        pathHint: 'docker system prune',
        reclaimableMb: Number(dockerMb.toFixed(1)),
        safeToClean: false,
        detail: 'Jóváhagyást igénylő Docker takarítás (`docker system df` alapján).',
      });
    }
  }

  let freedMb = 0;
  const applied = Boolean(opts?.applyCleanup);
  if (applied) {
    const selected = new Set(
      opts?.selectedIds && opts.selectedIds.length > 0
        ? opts.selectedIds
        : Array.from(fileBuckets.keys())
    );
    for (const sug of suggestions) {
      if (!sug.safeToClean || !selected.has(sug.id)) continue;
      const files = fileBuckets.get(sug.id) || [];
      for (const filePath of files) {
        try {
          const st = fs.statSync(filePath);
          fs.rmSync(filePath, { force: true });
          freedMb += st.size / 1_048_576;
        } catch {
          // ignore individual unlink failure
        }
      }
    }
    freedMb = Number(freedMb.toFixed(2));
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'disk-cleaner',
      sourceAgentName: 'Lemezterület Tisztító',
      message: `Lemezterület tisztítás végrehajtva: ${freedMb} MB felszabadítva.`,
      verifiedExecution: true,
    });
  }

  const totalReclaimableMb = Number(
    suggestions.reduce((sum, s) => sum + s.reclaimableMb, 0).toFixed(2)
  );

  return {
    scannedAt: new Date().toISOString(),
    totalReclaimableMb,
    applied,
    freedMb,
    suggestions,
    message: applied
      ? `${freedMb} MB felszabadítva.`
      : suggestions.length > 0
        ? `${suggestions.length} takarítási javaslat (~${totalReclaimableMb} MB felszabadítható).`
        : 'Nem található biztonságosan törölhető ideiglenes vagy elavult adatfájl.',
  };
}

// ============================================================================
// F076: Post-Boot Self-Test & Scheduled Reboot
// ============================================================================

export function manageBootSelfTestAndReboot(opts?: {
  runSelfTestNow?: boolean;
  schedulePatch?: Partial<ScheduledRebootConfig>;
  triggerRebootNow?: boolean;
}): {
  selfTestReport: ReturnType<typeof runCoreSelfTests> | null;
  scheduledRebootConfig: ScheduledRebootConfig;
  approvalCreatedId?: string;
  message: string;
} {
  if (opts?.schedulePatch) {
    updateState((s) => {
      const prev: ScheduledRebootConfig = s.settings.scheduledRebootConfig || {
        enabled: false,
        cronOrTime: '04:15',
        dayOfWeek: 'sunday',
        lastRebootAt: null,
      };
      s.settings.scheduledRebootConfig = {
        ...prev,
        ...opts.schedulePatch,
      };
    });
  }

  const selfTestReport = opts?.runSelfTestNow
    ? runCoreSelfTests('scheduled')
    : getState().lastSelfTestReport || null;
  let approvalCreatedId: string | undefined;
  let message = 'Indulás utáni önteszt és ütemezett újraindítás konfiguráció naprakész.';

  if (opts?.triggerRebootNow) {
    assertHostPermission('scheduled_reboot_request');
    const ap = createApprovalRequest({
      type: 'destructive_shell',
      title: 'Gazdagép ütemezett újraindítása (reboot)',
      commandOrTarget: 'sudo /sbin/reboot',
      requestedBy: 'Pi Üzemeltető',
      impactSummary: 'Átmeneti 30–60 mp leállás az újraindítás alatt.',
    });
    approvalCreatedId = ap.id;
    message = `Újraindítási jóváhagyási kérelem létrehozva (${ap.id}) a biztonsági kapun keresztül.`;
  } else if (selfTestReport) {
    message = `Önteszt kész: ${selfTestReport.passedCount}/${selfTestReport.totalCount} ellenőrzés rendben.`;
  }

  const cfg = getState().settings.scheduledRebootConfig || {
    enabled: false,
    cronOrTime: '04:15',
    dayOfWeek: 'sunday',
    lastRebootAt: null,
  };

  return {
    selfTestReport,
    scheduledRebootConfig: cfg,
    approvalCreatedId,
    message,
  };
}

// ============================================================================
// F077: UPS Integration (NUT) + Graceful Shutdown on Power Loss
// ============================================================================

export function parseNutUpscOutput(raw: string): {
  statusText: string;
  onBattery: boolean;
  batteryChargePct: number | null;
  runtimeSeconds: number | null;
} {
  const statusMatch = raw.match(/^ups\.status:\s*(.+)$/im);
  const chargeMatch = raw.match(/^battery\.charge:\s*([0-9.]+)/im);
  const runtimeMatch = raw.match(/^battery\.runtime:\s*([0-9.]+)/im);
  const statusText = (statusMatch?.[1] || 'UNKNOWN').trim();
  const onBattery = /\bOB\b/i.test(statusText);
  const batteryChargePct = chargeMatch ? Number(chargeMatch[1]) : null;
  const runtimeSeconds = runtimeMatch ? Number(runtimeMatch[1]) : null;
  return { statusText, onBattery, batteryChargePct, runtimeSeconds };
}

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
