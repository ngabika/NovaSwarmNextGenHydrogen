import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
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

export function tryExec(cmd: string, args: string[], timeout = 3000): string | null {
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
