import crypto from 'node:crypto';
import type {
  AutonomyRule,
  ClusterNode,
  ForensicReportSnapshot,
  MacroStepKind,
  MeshDispatchRecord,
  NetworkSpeedRecord,
  QuickMacro,
  SmartReminder,
} from '../../../shared/types';
import {
  controlDockerContainer,
  listDockerContainers,
  scanLanDevices,
} from '../../infra/hostAdmin';
import {
  evaluateGuardrails,
  invokeMeshNodeViaRouter,
  invokeWithFailover,
  unloadOllamaModel,
} from '../../providers/router';
import { appendAuditLog, getState, updateState } from '../../state/store';
import { flushTelemetryRingBuffer, runRamOomWatchdogTick } from '../../system/hardwareOptimizer';
import { collectHardwareMetrics } from '../../system/ops';
import {
  buildProactiveBrief,
  readOrWriteGpioPin,
  runSelfHealingDaemonTick,
  speakHostSpeakerAnnouncement,
} from '../autonomySchedulerEngine';
import { execQuiet, notifyTelegramSafe } from './part1';

// ============================================================================
// 4. Docker Watchtower & Exited/Unhealthy Container Auto-Healer
// ============================================================================

export async function runDockerWatchtowerHeal(opts?: { autoRestartExited?: boolean }): Promise<{
  dockerAvailable: boolean;
  totalContainers: number;
  unhealthyOrExited: string[];
  restarted: string[];
  summary: string;
}> {
  const autoRestart = opts?.autoRestartExited ?? true;
  const listed = listDockerContainers();
  if (!listed.available) {
    return {
      dockerAvailable: false,
      totalContainers: 0,
      unhealthyOrExited: [],
      restarted: [],
      summary: listed.error || 'Docker démon nem elérhető ezen a gépen.',
    };
  }

  const bad = listed.containers.filter(
    (c) => c.state === 'exited' || c.state === 'dead' || /unhealthy/i.test(c.status)
  );
  const unhealthyOrExited = bad.map((c) => `${c.name} (${c.status})`);
  const restarted: string[] = [];

  if (autoRestart) {
    for (const c of bad) {
      const ctrl = controlDockerContainer(c.name || c.id, 'restart');
      if (ctrl.ok) {
        restarted.push(c.name || c.id);
      }
    }
  }

  const summary =
    bad.length === 0
      ? `Docker Watchtower: mind a(z) ${listed.containers.length} konténer egészséges.`
      : `Docker Watchtower: ${bad.length} hibás konténer (${restarted.length} újraindítva: ${restarted.join(', ') || 'nincs'}).`;

  if (restarted.length > 0) {
    await notifyTelegramSafe(`🐳 ${summary}`);
  }

  return {
    dockerAvailable: true,
    totalContainers: listed.containers.length,
    unhealthyOrExited,
    restarted,
    summary,
  };
}

// ============================================================================
// 5. Proactive LAN Sentinel & Live Speedtest Monitor
// ============================================================================


const MAC_RE = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i;

/** One entry per MAC (IPv4 preferred over IPv6), trusted MACs removed. */
export function dedupeUnknownLanMacs(
  devices: Array<{ ip: string; mac: string }>,
  knownMacs: string[]
): Array<{ ip: string; mac: string }> {
  const known = new Set(knownMacs.map((m) => m.toLowerCase()));
  const byMac = new Map<string, { ip: string; mac: string }>();
  for (const d of devices) {
    if (!MAC_RE.test(d.mac)) continue;
    const mac = d.mac.toLowerCase();
    if (known.has(mac)) continue;
    const prev = byMac.get(mac);
    if (!prev || (prev.ip.includes(':') && !d.ip.includes(':'))) byMac.set(mac, { ip: d.ip, mac });
  }
  return [...byMac.values()];
}

/** Unknown MACs that have not been alerted about yet. */
export function selectNewLanAlerts(
  unknownMacs: Array<{ ip: string; mac: string }>,
  alertedMacs: string[]
): Array<{ ip: string; mac: string }> {
  const alerted = new Set(alertedMacs.map((m) => m.toLowerCase()));
  return unknownMacs.filter((u) => !alerted.has(u.mac.toLowerCase()));
}

/** Parse one or more MACs from a /trustmac argument (space/comma separated). */
export function parseTrustMacs(arg: string): string[] {
  return [...new Set(arg.toLowerCase().split(/[\s,;]+/).filter((m) => MAC_RE.test(m)))];
}

export async function runLanSentinelAndSpeedtest(
  opts?: { runSpeedtest?: boolean; notifyUnknown?: boolean },
  fetchImpl: typeof fetch = fetch
): Promise<{
  record: NetworkSpeedRecord;
  unknownMacs: Array<{ ip: string; mac: string }>;
}> {
  const scan = scanLanDevices();
  const s = getState();
  const validDevices = scan.devices.filter((d) => MAC_RE.test(d.mac));
  const unknownMacs = dedupeUnknownLanMacs(
    validDevices,
    (s.knownLanMacs || []).map((k) => k.mac)
  );

  let pingMs: number | null = null;
  let downloadMbps: number | null = null;

  if (opts?.runSpeedtest) {
    try {
      const t0 = Date.now();
      const pingRes = await fetchImpl('https://speed.cloudflare.com/__down?bytes=0', {
        signal: AbortSignal.timeout(5000),
      });
      if (pingRes.ok) {
        pingMs = Math.max(1, Date.now() - t0);
      }
      const dlStart = Date.now();
      const dlRes = await fetchImpl('https://speed.cloudflare.com/__down?bytes=250000', {
        signal: AbortSignal.timeout(8000),
      });
      if (dlRes.ok) {
        const buf = await dlRes.arrayBuffer();
        const elapsedSec = Math.max(0.05, (Date.now() - dlStart) / 1000);
        downloadMbps = Number(((buf.byteLength * 8) / 1_000_000 / elapsedSec).toFixed(2));
      }
    } catch {
      // offline or blocked WAN
    }
  }

  const note =
    unknownMacs.length > 0
      ? `Új ismeretlen LAN eszközök: ${unknownMacs.map((u) => `${u.ip} (${u.mac})`).join(', ')}`
      : `LAN rendben (${validDevices.length} eszköz ellenőrizve)`;

  const record: NetworkSpeedRecord = {
    id: `net-${crypto.randomUUID().slice(0, 8)}`,
    pingMs,
    downloadMbps,
    lanDeviceCount: validDevices.length,
    unknownMacCount: unknownMacs.length,
    checkedAt: new Date().toISOString(),
    note,
  };

  updateState((draft) => {
    draft.networkSpeeds = draft.networkSpeeds || [];
    draft.networkSpeeds.unshift(record);
    draft.networkSpeeds = draft.networkSpeeds.slice(0, 48);
  });

  const newAlerts = selectNewLanAlerts(unknownMacs, s.lanSentinelAlertedMacs || []);
  if (newAlerts.length > 0 && (opts?.notifyUnknown ?? s.settings.lanSentinelAutoAlert)) {
    await notifyTelegramSafe(
      `🛡️ LAN Őrszem Riasztás:\n${newAlerts.map((u) => `• ${u.ip} — ${u.mac}`).join('\n')}\nElfogadás (mind): /trustmac ${newAlerts.map((u) => u.mac).join(' ')}`
    );
    updateState((draft) => {
      const alerted = new Set((draft.lanSentinelAlertedMacs || []).map((m) => m.toLowerCase()));
      for (const u of newAlerts) alerted.add(u.mac.toLowerCase());
      draft.lanSentinelAlertedMacs = [...alerted];
    });
  }

  return { record, unknownMacs };
}

export function trustLanMacAddress(
  mac: string,
  label?: string
): { ok: boolean; mac: string; message: string } {
  const cleanMac = (mac || '').trim().toLowerCase();
  if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(cleanMac)) {
    throw new Error('Érvénytelen MAC-cím formátum (pl. aa:bb:cc:dd:ee:ff).');
  }
  const devices = scanLanDevices().devices;
  const found = devices.find((d) => d.mac.toLowerCase() === cleanMac);
  const now = new Date().toISOString();

  updateState((s) => {
    const rest = (s.knownLanMacs || []).filter((k) => k.mac.toLowerCase() !== cleanMac);
    rest.unshift({
      mac: cleanMac,
      label: label?.trim() || `Megbízható eszköz (${cleanMac.slice(-5)})`,
      ip: found?.ip || '0.0.0.0',
      firstSeenAt: now,
      lastSeenAt: now,
    });
    s.knownLanMacs = rest;
    s.lanSentinelAlertedMacs = (s.lanSentinelAlertedMacs || []).filter(
      (m) => m.toLowerCase() !== cleanMac
    );
  });

  return {
    ok: true,
    mac: cleanMac,
    message: `MAC cím (${cleanMac}) felvéve a megbízható LAN listára.`,
  };
}

// ============================================================================
// 6. Live Host Forensic Root-Cause Doctor ("/korkep")
// ============================================================================

export function runForensicSystemSnapshot(): ForensicReportSnapshot {
  const hw = collectHardwareMetrics();

  const psRaw = execQuiet('ps', ['-eo', 'pid,comm,%mem,%cpu', '--sort=-%mem'], 3000);
  const topMemoryProcesses = psRaw
    .split('\n')
    .slice(1, 7)
    .map((l) => l.trim())
    .filter(Boolean);

  const failedRaw = execQuiet('systemctl', ['--failed', '--no-legend', '--plain'], 3000);
  const failedUnits = failedRaw
    .split('\n')
    .map((l) => l.trim().split(/\s+/)[0])
    .filter(Boolean);

  const journalRaw = execQuiet('journalctl', ['-k', '-n', '60', '--no-pager'], 3000);
  const oomKernelHits = journalRaw
    .split('\n')
    .filter((l) => /oom|killed process|out of memory|throttl|under-voltage/i.test(l))
    .slice(0, 6);

  const dfInodeRaw = execQuiet('df', ['-iP', '/'], 3000);
  const inodeUsageLines = dfInodeRaw
    .split('\n')
    .slice(1, 3)
    .map((l) => l.trim())
    .filter(Boolean);

  const recommendations: string[] = [];
  if (hw.ramPercent >= 82) {
    recommendations.push(
      'Magas RAM-használat: futtasd a RAM/OOM Őrszem vagy Éjszakai Takarítás makrót.'
    );
  }
  if (failedUnits.length > 0) {
    recommendations.push(`Hibás systemd egységek javítása: ${failedUnits.join(', ')}`);
  }
  if (oomKernelHits.length > 0) {
    recommendations.push(
      'Kernel OOM / tápfeszültség figyelmeztetés észlelve — ellenőrizd a swap méretet és a tápegységet.'
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      'A gazdagép stabil állapotban van, kritikus rendellenesség nem található.'
    );
  }

  const snapshot: ForensicReportSnapshot = {
    id: `forensic-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    topMemoryProcesses,
    failedUnits,
    oomKernelHits,
    inodeUsageLines,
    diagnosisSummary: `CPU ${hw.cpuLoadPercent}% · RAM ${hw.ramPercent}% (${hw.ramUsedMb}/${hw.ramTotalMb} MB) · Lemez ${hw.diskPercent}% · Hibás unit: ${failedUnits.length} · Kernel OOM/feszültség találat: ${oomKernelHits.length}`,
    recommendations,
  };

  updateState((s) => {
    s.lastForensicReport = snapshot;
  });

  return snapshot;
}

// ============================================================================
// 7. 1-Tap Composite Quick Macros ("/makro <slug>")
// ============================================================================

export function createQuickMacro(input: {
  slug: string;
  name: string;
  description: string;
  steps: MacroStepKind[];
}): QuickMacro {
  const slug = (input.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  if (!slug || !input.name.trim() || !Array.isArray(input.steps) || input.steps.length === 0) {
    throw new Error('Érvényes slug, név és legalább egy lépés kötelező.');
  }
  const macro: QuickMacro = {
    id: `macro-${crypto.randomUUID().slice(0, 8)}`,
    slug,
    name: input.name.trim(),
    description: input.description.trim() || 'Egyéni automatizált makró',
    steps: input.steps,
    runCount: 0,
  };

  updateState((s) => {
    s.quickMacros = (s.quickMacros || []).filter((m) => m.slug !== slug);
    s.quickMacros.unshift(macro);
  });

  return macro;
}

export async function executeQuickMacro(idOrSlug: string): Promise<{
  macro: QuickMacro;
  stepOutputs: string[];
  summary: string;
}> {
  const s = getState();
  const target = (s.quickMacros || []).find(
    (m) => m.id === idOrSlug || m.slug.toLowerCase() === idOrSlug.trim().toLowerCase()
  );
  if (!target) {
    throw new Error(`Ismeretlen makró: ${idOrSlug}`);
  }

  const stepOutputs: string[] = [];
  for (const step of target.steps) {
    switch (step) {
      case 'ram_watchdog': {
        const res = await runRamOomWatchdogTick();
        stepOutputs.push(
          `[RAM Őrszem] RAM ${res.ramPercent}% (${res.actionsTaken.join(', ') || 'rendben'})`
        );
        break;
      }
      case 'sd_flush': {
        const res = flushTelemetryRingBuffer();
        stepOutputs.push(`[SD Puffer] ${res.flushedSamples} minta kiírva`);
        break;
      }
      case 'ollama_unload': {
        const res = await unloadOllamaModel();
        stepOutputs.push(`[Ollama] ${res.message}`);
        break;
      }
      case 'docker_heal': {
        const res = await runDockerWatchtowerHeal({ autoRestartExited: true });
        stepOutputs.push(`[Docker] ${res.summary}`);
        break;
      }
      case 'lan_sentinel': {
        const res = await runLanSentinelAndSpeedtest({ runSpeedtest: false, notifyUnknown: false });
        stepOutputs.push(`[LAN] ${res.record.note}`);
        break;
      }
      case 'forensic_snapshot': {
        const res = runForensicSystemSnapshot();
        stepOutputs.push(`[Kórkép] ${res.diagnosisSummary}`);
        break;
      }
      case 'morning_brief': {
        const res = await buildProactiveBrief('morning');
        stepOutputs.push(`[Brief] ${res.title} elkészült`);
        break;
      }
      case 'self_heal': {
        const res = await runSelfHealingDaemonTick();
        stepOutputs.push(
          `[Öngyógyítás] ${res.healedActions.length} beavatkozás, ${res.failedServices.length} hibás service`
        );
        break;
      }
    }
  }

  const summary = stepOutputs.join('\n');
  const now = new Date().toISOString();
  let updatedMacro = target;
  updateState((draft) => {
    draft.quickMacros = (draft.quickMacros || []).map((m) => {
      if (m.id === target.id) {
        updatedMacro = {
          ...m,
          runCount: m.runCount + 1,
          lastRunAt: now,
          lastSummary: summary.slice(0, 400),
        };
        return updatedMacro;
      }
      return m;
    });
  });

  appendAuditLog({
    type: 'workflow',
    sourceAgentId: 'quick-macro',
    sourceAgentName: `Makró: ${target.name}`,
    message: `Makró lefutott (${target.steps.length} lépés)`,
    verifiedExecution: true,
  });

  return { macro: updatedMacro, stepOutputs, summary };
}
