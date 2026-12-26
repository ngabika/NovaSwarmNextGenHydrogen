import {
  generateWeeklyTimeCapsule,
  handleUserTurn,
  resolveTargetAgent,
  runNightShiftCycle,
} from '../../agents/engine';
import { resolvePairingRequest } from '../../channels/connectors';
import { applyApprovedRouterBlock } from '../../network/networkDiagnosticsSuite';
import {
  pingClusterNodes,
  scanLanArpTable,
  sendWakeOnLanPacket,
} from '../../infra/networkAndCluster';
import { searchMemories } from '../../memory/vectorStore';
import {
  addSharedListItem,
  fetchOpenMeteoWeather,
  getOrCreateDefaultSharedList,
  runAutonomousMission,
} from '../../power/universalSuite';
import {
  checkSudoNopasswd,
  getExecTimeoutForCommand,
  getPhoenixAutonomyStatus,
} from '../../security/autonomyProfile';
import {
  activateEmergencyLockdown,
  getTotalAutonomySummary,
  restoreSecuritySnapshot,
} from '../../security/totalAutonomy';
import { discoverLanDevicesSafe } from '../../network/deviceDiscoveryAndAdapters';
import { assertHostPermission, resolveApproval } from '../../security/permissionGate';
import {
  collectPiHardwareDeepStatus,
  checkSystemPackageUpdates,
  detectLanIntruders,
  generatePostMortemReport,
  runBashCopilot,
} from '../../infra/batch4PiHardwareAndNet';
import {
  checkExpiringDocuments,
  checkPriceWatchItem,
  getAutopilotSummary,
  runGlobalOmnisearch,
  runMultiAgentDebate,
  suggestRecipesFromPantry,
} from '../../power/workbenchStudioEngine';
import fs from 'node:fs';
import path from 'node:path';
import {
  appendAuditLog,
  getAgentTelegramTokenSecret,
  getState,
  getTelegramTokenSecret,
  updateState,
  verifyAuditLogChain,
} from '../../state/store';
import { collectHardwareMetrics, checkOtaUpdates } from '../../system/ops';
import {
  applyHardwareAdaptiveOptimization,
  runRamOomWatchdogTick,
} from '../../system/hardwareOptimizer';
import {
  buildProactiveBrief,
  captureCameraSnapshot,
  captureWebScreenshotOrDom,
  printDocumentViaCups,
  readOrWriteGpioPin,
  routeTelegramPhotoIntent,
  runEmailInboxTriage,
  runSelfHealingDaemonTick,
  speakHostSpeakerAnnouncement,
  synthesizeTelegramVoiceOgg,
} from '../../power/autonomySchedulerEngine';
import {
  createSmartReminder,
  dispatchSwarmMeshTask,
  evaluateAutonomyRules,
  executeQuickMacro,
  runDockerWatchtowerHeal,
  runForensicSystemSnapshot,
  runLanSentinelAndSpeedtest,
  trustLanMacAddress,
  parseTrustMacs,
} from '../../power/autonomyRulesEngine';
import {
  detectJournalAnomalies,
  fetchExchangeRates,
  OPERATING_MODE_META,
  parseHungarianNaturalAutomation,
  scanLanOpenPorts,
  setOperatingMode,
} from '../../power/knowledgeOpsEngine';
import {
  analyzeNumericSeries,
  convertUnitsAndTimezones,
  exportOmniExecutiveReportMarkdown,
  processMeetingNotes,
  runRedTeamCritique,
  sanitizeSensitiveText,
  searchOmniCapabilities,
  setActivePersona,
  setActiveUserContext,
  transformTextTone,
} from '../../power/ecosystemBlueprintsEngine';
import type { OperatingModeId } from '../../../shared/types';
import { addPersistentMemory } from '../../memory/vectorStore';
import { captureQuickItem, isFocusGuardCurrentlyActive } from '../../productivity/agendaSuite';
import { sendTelegramDocument, sendTelegramPhoto } from './part1';

/**
 * Processes an incoming Telegram command or message with 100% live-data parity
 * matching Web UI + supporting Per-Agent Dedicated Bot routing.
 */
export async function processTelegramInput(
  rawText: string,
  forcedAgentId?: string | null,
  replyQuote?: string
): Promise<string> {
  // Batch 7 Short Command Aliases (/s -> /statusz, /k -> /korkep, /m -> /makro, /e -> /emlekezteto)
  const aliased = rawText
    .trim()
    .replace(/^\/s\b/i, '/statusz')
    .replace(/^\/k\b/i, '/korkep')
    .replace(/^\/m(?=\s|$)/i, '/makro')
    .replace(/^\/e(?=\s|$)/i, '/emlekezteto');
  const text = aliased.trim();
  const state = getState();

  if (text === '/stop' || text === '/veszleallito') {
    const res = await activateEmergencyLockdown('telegram', 'Telegram /stop parancs');
    return `🛑 VÉSZLEÁLLÍTÁS (LOCKDOWN) AKTIVÁLVA.\nMegállított host folyamatok: ${res.terminatedProcesses}\nTotális autonómia kikapcsolva. Feloldás kizárólag a tulajdonos hitelesített jelszavával lehetséges.`;
  }

  appendAuditLog({
    type: 'telegram',
    sourceAgentId: forcedAgentId || 'telegram-gateway',
    sourceAgentName: forcedAgentId
      ? state.agents.find((a) => a.id === forcedAgentId)?.name || 'Telegram Bot'
      : 'Telegram Gateway',
    message: `Bejövő Telegram üzenet: ${text.slice(0, 120)}`,
    verifiedExecution: true,
  });

  if (text === '/visszaallit' || text.startsWith('/visszaallit ')) {
    const stepsArg = text.replace(/^\/visszaallit\s*/i, '').trim();
    const steps = stepsArg ? Math.max(1, Number(stepsArg) || 1) : 1;
    const restored = restoreSecuritySnapshot(steps, 'telegram');
    return restored.ok ? `♻️ ${restored.message}` : `⚠️ ${restored.message}`;
  }

  if (text === '/autonomia') {
    const summary = getTotalAutonomySummary();
    return [
      `🔐 Totális Autonómia Állapot:`,
      `- Mód: ${summary.totalAutonomyEnabled ? 'AKTÍV (🔴)' : 'Kikapcsolva'}`,
      `- Vészleállítás (LOCKDOWN): ${summary.lockdownActive ? `AKTÍV (${summary.lockdownReason || 'zárolva'})` : 'Ki'}`,
      `- Append-only Audit: ${summary.guarantees.appendOnlyAudit.chainValid ? 'ÉP ✅' : 'SÉRÜLT ⚠️'} (${summary.guarantees.appendOnlyAudit.entriesCount} sor)`,
      `- Biztonsági pillanatképek: ${summary.guarantees.securityRestore.snapshotsCount} db (Watchdog: ${summary.guarantees.securityRestore.autoWatchdogRollback ? 'BE' : 'KI'})`,
      `- Felhő költés: $${summary.cloudBudget.spendUsd.toFixed(4)} / $${summary.cloudBudget.limitUsd.toFixed(2)} (Ollama átállás: ${summary.cloudBudget.fallbackToOllama ? 'BE' : 'KI'})`,
    ].join('\n');
  }

  if (text === '/eszkozok' || text === '/eszközök' || text.startsWith('/eszkozok ')) {
    const arg = text
      .replace(/^\/eszkoz[oö]k\s*/i, '')
      .trim()
      .toLowerCase();
    if (arg === 'scan') {
      const res = await discoverLanDevicesSafe();
      return `🛰️ LAN felderítés kész: ${res.discoveredCount} eszköz (${res.newDevicesCount} új).\n${res.devices
        .slice(0, 12)
        .map((d) => `• ${d.ip} — ${d.vendor} [${d.adapterType}] (${d.status})`)
        .join('\n')}`;
    }
    const devs = state.lanDeviceInventory || [];
    const pending = (state.pendingDevicePrompts || []).filter((p) => p.status === 'pending');
    if (devs.length === 0) {
      return 'Még nincs felderített LAN eszköz. Futtasd: /eszkozok scan';
    }
    return [
      `📡 LAN Eszközleltár (${devs.length} db):`,
      ...devs
        .slice(0, 15)
        .map(
          (d) =>
            `• ${d.ip} [${d.adapterType}] ${d.vendor} — ${d.status} (jelszó: ${d.hasCredentials ? 'mentve' : 'nincs'})`
        ),
      ...(pending.length > 0
        ? [
            '',
            `🔑 Hiányzó hitelesítések (${pending.length}): ${pending.map((p) => p.ip).join(', ')}`,
          ]
        : []),
    ].join('\n');
  }

  if (text === '/statusz' || text === '/status') {
    const hw = collectHardwareMetrics();
    const activeAgents = state.agents.filter((a) => a.active && !a.isSupervisor).length;
    const sudoStat = checkSudoNopasswd();
    const phoenixStat = getPhoenixAutonomyStatus();
    return [
      `NovaSwarm Állapot:`,
      `- Aktív ágensek: ${activeAgents} (+1 Felügyelő: ${state.supervisor.status})`,
      `- Totális autonómia: ${state.settings.totalAutonomyEnabled ? 'AKTÍV (🔴)' : 'Ki'} | Profil: ${state.settings.fullAutonomyProfileEnabled ? 'AKTÍV' : 'Ki'}`,
      `- Jogosultságok: host=${state.settings.hostPermissionsGranted ? 'IGEN' : 'Nem'} | autonóm=${state.settings.fullAutonomousMode ? 'IGEN' : 'Nem'} | veszélyes_exec=${state.settings.dangerousExecAutoApprove ? 'IGEN' : 'Nem'}`,
      `- Exec időkorlát: ${state.settings.execTimeoutSeconds ?? 12}s (hosszú: ${state.settings.longExecTimeoutSeconds ?? 600}s)`,
      `- Sudo NOPASSWD (${sudoStat.username}): ${sudoStat.hasNopasswd ? 'Rendben' : 'HIÁNYZIK (/sudo)'}`,
      `- Vészleállítás (LOCKDOWN): ${state.settings.lockdownActive || state.settings.killSwitchActive ? 'AKTÍV' : 'Ki'}`,
      `- CPU: ${hw.cpuLoadPercent}% (${hw.cpuCores} mag) | RAM: ${hw.ramUsedMb}/${hw.ramTotalMb} MB (${hw.ramPercent}%)`,
      `- Hőmérséklet: ${hw.temperatureCelsius !== null ? `${hw.temperatureCelsius}°C` : 'N/A'} | Akku: ${hw.batteryPercent !== null ? `${hw.batteryPercent}%` : 'AC/N/A'}`,
      `- Napi költés: $${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}`,
      `- Heartbeat: ${state.settings.lastHeartbeatSummary || 'még nem futott'}`,
      ...(phoenixStat.warningMessage ? [`⚠️ ${phoenixStat.warningMessage}`] : []),
    ].join('\n');
  }

  if (text === '/sudo') {
    const sudoStat = checkSudoNopasswd();
    return [
      `Sudo (NOPASSWD) diagnosztika (${sudoStat.username}):`,
      `• Állapot: ${sudoStat.hasNopasswd ? 'RENDBEN (jelszó nélküli sudo működik)' : 'HIÁNYZIK / jelszót kér'}`,
      `• Részlet: ${sudoStat.message}`,
      ...(!sudoStat.hasNopasswd
        ? ['', 'Manuális beállítás:', `${sudoStat.visudoCommand}\n${sudoStat.sudoersLine}`]
        : []),
    ].join('\n');
  }

  if (text === '/kanban') {
    const visible = state.kanban.filter((c) => !c.archived);
    if (visible.length === 0) {
      return 'A Kanban tábla jelenleg üres.';
    }
    const lines = visible
      .slice(0, 15)
      .map((c) => `[${c.status.toUpperCase()} · ${c.priority || 'medium'}] ${c.title}`);
    return `Kanban kártyák (${visible.length} db):\n${lines.join('\n')}`;
  }

  if (text === '/memoria' || text === '/memory') {
    if (state.memories.length === 0) {
      return 'Még nincs rögzített tartós memória.';
    }
    const lines = state.memories
      .slice(0, 8)
      .map(
        (m) => `• [${(m.tier || 'warm').toUpperCase()} | ${m.entity}] ${m.content.slice(0, 100)}`
      );
    return `Legutóbbi tartós memóriák (${state.memories.length} db összesen):\n${lines.join('\n')}`;
  }

  if (text === '/kulcsok' || text === '/keys') {
    const providers = ['gemini', 'openrouter', 'openai', 'anthropic'] as const;
    const nowMs = Date.now();
    const lines: string[] = ['🔑 API Kulcs-Pool & Mátrix Állapot:'];
    for (const p of providers) {
      const keys = state.settings.providerKeys[p] || [];
      if (keys.length === 0) {
        lines.push(`• ${p}: nincs kulcs`);
        continue;
      }
      const activeCnt = keys.filter(
        (k) =>
          k.enabled &&
          !(k.cooldownUntil && Date.parse(k.cooldownUntil) > nowMs) &&
          !(k.dailyExhaustedUntil && Date.parse(k.dailyExhaustedUntil) > nowMs)
      ).length;
      const details = keys
        .slice(0, 6)
        .map((k) => {
          const st = !k.enabled
            ? 'LETILTVA'
            : k.dailyExhaustedUntil && Date.parse(k.dailyExhaustedUntil) > nowMs
              ? 'NAPI LIMIT'
              : k.cooldownUntil && Date.parse(k.cooldownUntil) > nowMs
                ? 'COOLDOWN'
                : 'OK';
          return `${k.label}(${k.maskedKey}${k.projectId ? `, proj:${k.projectId}` : ''}) [${st}]`;
        })
        .join(', ');
      lines.push(`• ${p} (${activeCnt}/${keys.length} aktív): ${details}`);
    }
    const { analyzeGeminiProjectSharing } = await import('../../providers/smartRouting');
    const gemProj = analyzeGeminiProjectSharing(state.settings.providerKeys.gemini || []);
    if (gemProj.warningHu) lines.push(`⚠️ ${gemProj.warningHu}`);
    const matCount = (state.keyModelMatrix || []).length;
    const queuedCount = (state.queuedLlmRequests || []).length;
    const recentDegraded = (state.routedCallLogs || [])[0]?.degradedMode;
    lines.push(
      `📊 Mátrix bejegyzések: ${matCount} | Várólista: ${queuedCount} kérés | Helyi Ollama: ${state.settings.ollamaModel}${recentDegraded ? ' [DEGRADED TARTALÉK AKTÍV]' : ''}`
    );
    return lines.join('\n');
  }

  if (text === '/modell' || text === '/models') {
    const p = state.settings.primaryProvider;
    const s = state.settings.secondaryProvider;
    const quotaP = state.quotas[p];
    return [
      `Modell & Router Prioritás:`,
      `- Elsődleges: ${p} (kulcsok: ${state.settings.providerKeys[p].length})`,
      `- Másodlagos: ${s} (kulcsok: ${state.settings.providerKeys[s].length})`,
      `- Helyi Ollama: ${state.settings.ollamaModel} (${state.settings.ollamaUrl})`,
      `- AI Gateway kérések: ${state.gatewayAnalytics.totalProxyRequests} (Cache hit: ${state.gatewayAnalytics.cacheHits})`,
      `- Kvóta (${p}): ${quotaP.remainingRequests ?? 'N/A'} (${quotaP.isEstimated ? 'becsült érték' : 'valós fejléc'})`,
    ].join('\n');
  }

  if (text === '/naplo' || text === '/logs') {
    const recent = state.auditLogs
      .slice(-8)
      .map((l) => `[${l.type}] ${l.sourceAgentName}: ${l.message}`);
    return recent.length > 0 ? recent.join('\n') : 'Az audit napló még üres.';
  }

  if (text.startsWith('/approve ') || text.startsWith('/elutasit ')) {
    const [cmd, idPrefix] = text.split(/\s+/);
    const match = state.approvals.find(
      (a) => a.status === 'pending' && a.id.startsWith(idPrefix || '')
    );
    if (!match) return `Nem található függőben lévő jóváhagyás ezzel az azonosítóval: ${idPrefix}`;
    const decision = cmd === '/approve' ? 'approved' : 'rejected';
    const resolved = resolveApproval(match.id, decision, 'telegram');
    if (resolved?.type === 'router_block' && resolved.status === 'approved') {
      applyApprovedRouterBlock(resolved);
    }
    return `Jóváhagyás (${match.title}) státusza frissítve: ${decision}.`;
  }

  if (text.startsWith('/pairing ')) {
    const [, action, code] = text.split(/\s+/);
    const decision = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : null;
    if (!decision || !code) return 'Használat: /pairing approve <KÓD> vagy /pairing reject <KÓD>';
    const resolved = resolvePairingRequest(code, decision);
    return resolved
      ? `Csatorna párosítás (${resolved.channel}/${resolved.code}) frissítve: ${decision}.`
      : `Nem található függőben lévő párosítási kód: ${code}`;
  }

  if (text === '/update') {
    const ota = await checkOtaUpdates();
    return `OTA Verzió: helyi=${ota.currentVersion}, távoli=${ota.latestVersion ?? 'ismeretlen'}, frissítés elérhető=${ota.updateAvailable ? 'IGEN' : 'NEM'}`;
  }

  /** Ú51: Bidirectional Shared List command (/lista & /lista <tétel>) */
  if (text === '/lista' || text.startsWith('/lista ')) {
    const item = text.replace(/^\/lista\s*/i, '').trim();
    if (!item) {
      const list = getOrCreateDefaultSharedList();
      if (list.items.length === 0)
        return `A közös lista (${list.name}) jelenleg üres. Írd be: /lista tej`;
      return `${list.name}:\n${list.items
        .slice(0, 20)
        .map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`)
        .join('\n')}`;
    }
    const list = addSharedListItem('Bevásárlólista', item, 'Telegram');
    return `Hozzáadva a közös listához (${list.name}): "${item}" (${list.items.length} tétel)`;
  }

  /** Ú59: Live Weather via /idojaras */
  if (text === '/idojaras' || text.startsWith('/idojaras ')) {
    const loc = text.replace(/^\/idojaras\s*/i, '').trim() || undefined;
    const w = await fetchOpenMeteoWeather(loc);
    if (!w.ok) return `Időjárás lekérdezés hiba: ${w.error}`;
    const forecastLines = (w.forecast || [])
      .map((f) =>
        f.available
          ? `${f.label} (${f.date}): ${f.minC ?? '?'}–${f.maxC ?? '?'}°C${f.condition ? `, ${f.condition}` : ''}`
          : `${f.label} (${f.date}): előrejelzés nem érhető el`
      )
      .join('\n');
    return `Időjárás (${w.location}): ${w.temperatureC}°C · ${w.condition} · Szél: ${w.windKmh} km/h${forecastLines ? `\n${forecastLines}` : ''}`;
  }

  /** B1: Autonomous Mission via /mission <goal> */
  if (text.startsWith('/mission ')) {
    const goal = text.replace(/^\/mission\s+/i, '').trim();
    const mission = await runAutonomousMission(goal, forcedAgentId);
    return `Autonóm küldetés (${mission.status}): ${mission.goal}\n${mission.steps.map((s) => `- [${s.status}] ${s.title}`).join('\n')}`;
  }

  /** Batch 3 Telegram Commands */
  if (text === '/nightshift' || text === '/ejszaka') {
    const run = await runNightShiftCycle();
    return `${run.reportSummary}\n${run.actionsTaken.join('\n')}`;
  }

  if (text.startsWith('/wol')) {
    const arg = text.replace(/^\/wol\s*/i, '').trim();
    const dev = arg
      ? state.wolDevices.find(
          (d) =>
            d.name.toLowerCase() === arg.toLowerCase() || d.mac.toLowerCase() === arg.toLowerCase()
        )
      : state.wolDevices[0];
    const mac = dev?.mac || arg;
    if (!mac) return 'Használat: /wol <MAC-cím vagy eszköz név>';
    const res = await sendWakeOnLanPacket(mac, dev?.broadcastIp || '255.255.255.255');
    return res.message;
  }

  if (text === '/crm') {
    if (state.crmContacts.length === 0) return 'A CRM névjegyzék még üres.';
    return `Személyes CRM (${state.crmContacts.length} db):\n${state.crmContacts
      .slice(0, 12)
      .map((c) => `• ${c.name} (${c.relation})${c.email ? ` — ${c.email}` : ''}`)
      .join('\n')}`;
  }

  if (text === '/kapszula' || text === '/capsule') {
    const cap = generateWeeklyTimeCapsule();
    return cap.summaryMarkdown;
  }

  if (text === '/lan') {
    const arp = scanLanArpTable();
    if (arp.devices.length === 0)
      return `LAN ARP vizsgálat (${arp.source}): nincs rögzített szomszédos eszköz.`;
    return `LAN Eszközök (${arp.source}):\n${arp.devices
      .slice(0, 15)
      .map((d) => `• ${d.ip} [${d.mac}] (${d.iface}, ${d.state})`)
      .join('\n')}`;
  }

  if (text === '/audit') {
    const chain = verifyAuditLogChain();
    return `Audit Hash Lánc: ${chain.valid ? 'ÉP (Érvényes)' : 'SÉRÜLT'}\nEllenőrzött bejegyzések: ${chain.checkedEntries}${chain.brokenIds.length > 0 ? `\nEltérés ID: ${chain.brokenIds.join(', ')}` : ''}`;
  }

  if (text === '/cluster') {
    const nodes = await pingClusterNodes();
    if (nodes.length === 0) return 'Nincs konfigurált fürt csomópont.';
    return `Fürt állapot:\n${nodes.map((n) => `• ${n.name} (${n.role}): ${n.status} ${n.latencyMs ?? '-'}ms`).join('\n')}`;
  }

  if (text === '/openapi') {
    return 'OpenAPI 3.1 séma elérhető helyi hálózaton: GET /api/openapi.json';
  }

  /** Batch 4 Telegram Commands (M191, M194, Ú161, Ú194, Ú209, Ú210, Ú212, Ú226, Ú237, Ú251, Ú252, Ú253, Ú260) */
  if (text === '/help' || text === '/parancsok' || text === '/start') {
    return [
      'NovaSwarm Parancsok:',
      '/statusz · /autonomia · /kulcsok · /visszaallit [n] · /eszkozok [scan]',
      '/autopilot · /top · /df · /hwopt',
      '/mission <cél> · /nightshift · /kapszula · /brief',
      '/kanban · /otlet <cél> · /lista [tétel]',
      '/search <kifejezés> · /vita <téma> · /inbox · /heal',
      '/screenshot <url> · /cam · /gpio read|set <pin> [0|1]',
      '/print <szöveg> · /getfile <útvonal> · /hang <szöveg>',
      '/bash <magyar kérés> · /hiba · /frissites',
      '/lan · /behatolo · /lanmap · /varlog · /wol <MAC>',
      '/arfolyam · /mod <mód> · /ha <magyar szabály/idő>',
      '/omni [szűrő] · /persona [név] · /kontextus [név]',
      '/redteam <ötlet> · /szamol <számok|érték unit->unit>',
      '/atalakit <szöveg> · /anonimizal <szöveg> · /teendok <jegyzet> · /v8riport',
      '/okmany · /arfigyelo · /recept · /xp · /stop',
    ].join('\n');
  }

  if (text === '/top' || text === '/df') {
    const deep = collectPiHardwareDeepStatus();
    const disks = deep.blockDevices
      .slice(0, 6)
      .map((b) => `• ${b.name}: ${b.size}${b.mountpoint ? ` (${b.mountpoint})` : ''}`)
      .join('\n');
    const temps = deep.thermalZones
      .slice(0, 4)
      .map((t) => `${t.name}=${t.tempC}°C`)
      .join(', ');
    return [
      `Rendszer Telemetria (${deep.hostname} · ${deep.arch}):`,
      `• Load 1m: ${deep.loadAvg1m} (küszöb: ${deep.cpuThreshold})${deep.loadThrottleActive ? ' [THROTTLED]' : ''}`,
      `• Szabad RAM: ${deep.memAvailableMb} MB | ZRAM: ${deep.zramPresent ? 'AKTÍV' : 'Nincs'} | Swap szabad: ${deep.swapFreeMb}/${deep.swapTotalMb} MB`,
      `• Hőfokok: ${temps || 'N/A'} | Uptime: ${deep.uptimeHours} óra`,
      `• GPIO chipek: ${deep.gpioChips.length} | I2C buszok: ${deep.i2cBuses.length}`,
      disks ? `Lemezek:\n${disks}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (text.startsWith('/search ')) {
    const q = text.replace(/^\/search\s+/i, '').trim();
    const res = runGlobalOmnisearch(q, 10);
    if (res.hits.length === 0) return `Omnisearch (${q}): nincs találat.`;
    return `Omnisearch "${q}" (${res.totalHits} találat):\n${res.hits.map((h) => `• [${h.source}] ${h.title}: ${h.snippet}`).join('\n')}`;
  }

  if (text === '/hiba' || text === '/postmortem') {
    const pm = generatePostMortemReport();
    return `${pm.title}\nOk: ${pm.rootCause}\nÉrintett naplók: ${pm.affectedEntries}\nJavaslat:\n${pm.remediationSteps.map((s) => `- ${s}`).join('\n')}`;
  }

  if (text.startsWith('/vita ')) {
    const topic = text.replace(/^\/vita\s+/i, '').trim();
    const run = await runMultiAgentDebate(topic);
    return `Vita (${run.topic}) — Győztes: ${run.winnerSide.toUpperCase()}\n\n${run.judgeVerdict}`;
  }

  if (text === '/xp') {
    const xp = state.userXp;
    return `RPG Profil:\n• Szint: ${xp.level} | XP: ${xp.xp}\n• Széria: ${xp.streakDays} nap\n• Jelvények: ${xp.badges.join(', ')}`;
  }

  if (text === '/okmany') {
    const exp = checkExpiringDocuments(45);
    if (exp.length === 0) return 'Nincs 45 napon belül lejáró garancia vagy okmány a széfben.';
    return `Közelgő lejáratok:\n${exp.map((d) => `• ${d.title} (${d.category}): ${d.daysLeft} nap (${d.expiresAt})`).join('\n')}`;
  }

  if (text === '/arfigyelo') {
    if (state.priceWatches.length === 0) return 'Nincs aktív webshop árfigyelő.';
    for (const pw of state.priceWatches.slice(0, 5)) {
      await checkPriceWatchItem(pw.id);
    }
    const fresh = getState().priceWatches;
    return `Árfigyelők (${fresh.length} db):\n${fresh
      .slice(0, 8)
      .map(
        (p) =>
          `• ${p.name}: ${p.lastPrice ?? '?'} ${p.currency} (cél: ${p.targetPrice} ${p.currency})`
      )
      .join('\n')}`;
  }

  if (text === '/recept') {
    const recs = suggestRecipesFromPantry().slice(0, 4);
    return `Receptek a kamra készletből:\n${recs.map((r) => `• ${r.name} (${r.matchPercent}% egyezés · ${r.calories} kcal · ${r.minutes} perc)${r.missingIngredients.length ? ` — Hiányzik: ${r.missingIngredients.join(', ')}` : ''}`).join('\n')}`;
  }

  if (text === '/behatolo') {
    const res = detectLanIntruders(false);
    return res.unknownDevices.length === 0
      ? `LAN Behatolás-szűrő OK: ${res.totalSeen} eszköz látott, 0 ismeretlen MAC.`
      : `FIGYELEM! ${res.unknownDevices.length} ismeretlen MAC a LAN-on:\n${res.unknownDevices.map((d) => `• ${d.ip} [${d.mac}] (${d.iface})`).join('\n')}`;
  }

  if (text === '/frissites') {
    const up = checkSystemPackageUpdates();
    return `Csomagfrissítések:\n• APT frissíthető csomagok: ${up.aptAvailable ? up.aptUpgradableCount : 'N/A'}\n${up.aptPackages.slice(0, 8).join('\n') || ''}\n• NPM: ${up.npmOutdatedSummary.slice(0, 300)}`;
  }

  if (text === '/autopilot') {
    const ap = getAutopilotSummary();
    return [
      `Autopilot 24/7 Főagy:`,
      `• Teljes Autonómia: ${ap.fullAutonomousMode ? 'AKTÍV' : 'Ki'} | Nulla Alap Biztonság: ${ap.zeroDefaultSecurity ? 'IGEN' : 'Egyéni'}`,
      `• Aktív ágensek: ${ap.activeAgents} | Nyitott Kanban: ${ap.openKanban} | Memóriák: ${ap.memoriesCount}`,
      `• Éjszakai Műszak kész feladatok: ${ap.completedNightTasks} | XP Szint: ${ap.xpLevel}`,
      `Következő tervek:\n${ap.nextAutonomousPlans.map((p) => `- ${p}`).join('\n')}`,
    ].join('\n');
  }

  if (text.startsWith('/bash ')) {
    const intent = text.replace(/^\/bash\s+/i, '').trim();
    const res = await runBashCopilot(intent, true);
    return `Bash Copilot:\n$ ${res.command}\n(${res.explanation})\n\n${res.output || '(üres kimenet)'}`;
  }

  /** Batch 5 Commands: Hardware Adaptive, Second Self, Browser, Physical & File Transfer */
  if (text === '/hwopt') {
    const out = applyHardwareAdaptiveOptimization(true);
    const wd = await runRamOomWatchdogTick();
    const { timeoutSec: aptTimeoutSec } = getExecTimeoutForCommand(
      'apt-get update',
      state.settings
    );
    return [
      out.profile.tierLabel,
      ...out.profile.appliedNotes,
      `RAM Őrszem: ${wd.ramPercent}% (küszöb ${wd.thresholdPercent}%)`,
      `Teljes autonómia profil: ${state.settings.fullAutonomyProfileEnabled ? 'AKTÍV' : 'Ki'} | Exec timeout: ${state.settings.execTimeoutSeconds ?? 12}s (hosszú: ${aptTimeoutSec}s)`,
    ].join('\n');
  }

  if (text === '/brief') {
    const hour = new Date().getHours();
    const b = await buildProactiveBrief(hour >= 17 ? 'evening' : 'morning');
    return b.text;
  }

  if (text === '/inbox') {
    const t = runEmailInboxTriage();
    return `Email Triage (${t.scannedEmails} levél): +${t.packagesAdded} csomag · +${t.expensesAdded} kiadás · Sürgős: ${t.urgentAlerts.length}${t.urgentAlerts.length ? `\n${t.urgentAlerts.join('\n')}` : ''}`;
  }

  if (text === '/heal') {
    const h = await runSelfHealingDaemonTick();
    const wd = await runRamOomWatchdogTick();
    return `Öngyógyító Démon:\n• Javítások: ${h.healedActions.join(' | ') || 'nincs'}\n• Hibás systemd unit: ${h.failedServices.join(', ') || '0'}\n• RAM Őrszem: ${wd.ramPercent}% (${wd.triggered ? 'BEAVATKOZOTT' : 'rendben'})`;
  }

  if (text.startsWith('/screenshot ')) {
    const url = text.replace(/^\/screenshot\s+/i, '').trim();
    const cap = await captureWebScreenshotOrDom(url);
    if (!cap.ok) return `Screenshot hiba: ${cap.error}`;
    if (cap.screenshotBase64) {
      await sendTelegramPhoto(
        Buffer.from(cap.screenshotBase64, 'base64'),
        `Web Képernyőkép: ${cap.url}`
      );
      return `Képernyőkép elküldve: ${cap.url}`;
    }
    return `Oldal előnézet (${cap.title || cap.url}):\n${(cap.textPreview || '').slice(0, 1200)}`;
  }

  if (text === '/cam') {
    const snap = captureCameraSnapshot();
    if (snap.ok && snap.imageBase64) {
      await sendTelegramPhoto(Buffer.from(snap.imageBase64, 'base64'), `Kamera (${snap.toolUsed})`);
      return `Kamera pillanatkép elküldve (${snap.toolUsed}).`;
    }
    return `Kamera nem elérhető: ${snap.error}`;
  }

  if (text.startsWith('/gpio ')) {
    const parts = text.trim().split(/\s+/);
    const op = parts[1];
    const pin = Number(parts[2]);
    if (!Number.isInteger(pin) || pin < 0 || pin > 53) {
      return 'Érvénytelen GPIO lábszám (engedélyezett tartomány: 0..53).';
    }
    if (op === 'read') {
      const r = readOrWriteGpioPin('read', pin);
      return r.message;
    }
    if (op === 'set' && (parts[3] === '0' || parts[3] === '1')) {
      const val = parts[3] === '1' ? 1 : 0;
      const r = readOrWriteGpioPin('set', pin, val);
      return r.message;
    }
    return 'Használat: /gpio read <pin> vagy /gpio set <pin> <0|1>';
  }

  if (text.startsWith('/print ')) {
    const content = text.replace(/^\/print\s+/i, '').trim();
    if (!content) return 'Nyomtatandó szöveg megadása kötelező.';
    const pr = printDocumentViaCups({ textContent: content.slice(0, 8000) });
    return pr.message;
  }

  if (text.startsWith('/hang ')) {
    const phrase = text.replace(/^\/hang\s+/i, '').trim();
    const sp = speakHostSpeakerAnnouncement(phrase);
    return sp.detail;
  }

  if (text.startsWith('/getfile ')) {
    assertHostPermission('telegram:getfile');
    const rel = text.replace(/^\/getfile\s+/i, '').trim();
    const cwd = fs.realpathSync(process.cwd());
    const candidate = path.resolve(cwd, rel);
    if (!fs.existsSync(candidate)) {
      return `Fájl nem található: ${rel}`;
    }
    const resolved = fs.realpathSync(candidate);
    const prefix = cwd.endsWith(path.sep) ? cwd : `${cwd}${path.sep}`;
    const base = path.basename(resolved);
    const blockedSecret =
      base === '.env' ||
      base.startsWith('.env.') ||
      base.startsWith('.secrets') ||
      base.startsWith('.state.json') ||
      base.startsWith('novaswarm.sqlite') ||
      base.endsWith('.pem') ||
      base.endsWith('.key') ||
      base === 'id_rsa' ||
      base === 'id_ed25519' ||
      resolved.startsWith(path.join(cwd, 'backups') + path.sep);
    if (!resolved.startsWith(prefix) || blockedSecret || fs.statSync(resolved).isDirectory()) {
      return `Hozzáférés megtagadva (védett titokfájl, szimlink vagy munkakönyvtáron kívüli útvonal): ${rel}`;
    }
    const buf = fs.readFileSync(resolved);
    if (buf.length > 15 * 1024 * 1024)
      return 'A fájl meghaladja a 15 MB Telegram küldési korlátot.';
    const sent = await sendTelegramDocument(buf, path.basename(resolved), `Fájl: ${rel}`);
    return sent.sent ? `Fájl elküldve Telegramon: ${rel}` : `Küldés sikertelen: ${sent.reason}`;
  }

  if (text.startsWith('/emlekezteto ') || text.startsWith('/remind ')) {
    const rest = text.replace(/^\/(emlekezteto|remind)\s+/i, '').trim();
    const firstSpace = rest.search(/\s+/);
    if (firstSpace < 1) {
      return 'Használat: /emlekezteto 15m Üzenet szövege (vagy /emlekezteto 08:30 Standup)';
    }
    const timeExpr = rest.slice(0, firstSpace).trim();
    const message = rest.slice(firstSpace).trim();
    try {
      const rem = createSmartReminder({ timeExpr, message, channel: 'both' });
      return `⏰ Emlékeztető rögzítve (${new Date(rem.triggerAt).toLocaleString('hu-HU')}): "${rem.message}"`;
    } catch (err) {
      return `Emlékeztető hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text === '/makro' || text.startsWith('/makro ')) {
    const slug = text.replace(/^\/makro\s*/i, '').trim();
    if (!slug) {
      const list = (state.quickMacros || [])
        .map((m) => `• /makro ${m.slug} — ${m.name}`)
        .join('\n');
      return `Elérhető 1-kattintásos makrók:\n${list || '(nincs)'}`;
    }
    try {
      const out = await executeQuickMacro(slug);
      return `⚡ Makró kész (${out.macro.name}):\n${out.summary}`;
    } catch (err) {
      return `Makró hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text === '/korkep') {
    const rep = runForensicSystemSnapshot();
    return `🩺 Rendszer Kórkép:\n${rep.diagnosisSummary}\n• Top RAM: ${rep.topMemoryProcesses.slice(0, 3).join(' | ') || 'n/a'}\n• Javaslat: ${rep.recommendations.join(' | ')}`;
  }

  if (text === '/dockerfix') {
    const d = await runDockerWatchtowerHeal({ autoRestartExited: true });
    return `🐳 ${d.summary}`;
  }

  if (text === '/sebesseg') {
    const n = await runLanSentinelAndSpeedtest({ runSpeedtest: true, notifyUnknown: false });
    return `🌐 LAN & Sebességmérés:\n• Ping: ${n.record.pingMs ?? 'n/a'} ms | Letöltés: ${n.record.downloadMbps ?? 'n/a'} Mbps\n• LAN eszközök: ${n.record.lanDeviceCount} db (ismeretlen MAC: ${n.record.unknownMacCount})`;
  }

  if (text.startsWith('/trustmac ')) {
    const macs = parseTrustMacs(text.replace(/^\/trustmac\s+/i, ''));
    try {
      if (macs.length === 0) throw new Error('Érvénytelen MAC-cím formátum (pl. aa:bb:cc:dd:ee:ff).');
      const outs = macs.map((mac) => trustLanMacAddress(mac));
      return `✅ ${outs.map((o) => o.message).join('\n✅ ')}`;
    } catch (err) {
      return `MAC hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text.startsWith('/mesh ')) {
    const prompt = text.replace(/^\/mesh\s+/i, '').trim();
    const rec = await dispatchSwarmMeshTask({ prompt });
    return `🕸️ Mesh válasz (${rec.nodeName} · ${rec.latencyMs}ms · ${rec.status}):\n${rec.responsePreview}`;
  }

  if (text === '/szabaly') {
    const ev = await evaluateAutonomyRules();
    const activeCount = (state.autonomyRules || []).filter((r) => r.enabled).length;
    return `⚙️ Szabálymotor (${activeCount} aktív szabály): ${ev.triggered.length} aktiválódott most.${ev.triggered.length ? `\n${ev.triggered.map((t) => `• ${t.ruleName}: ${t.actionResult}`).join('\n')}` : ''}`;
  }

  /** Batch 7 Telegram Commands: /arfolyam, /mod, /lanmap, /varlog, /ha & Quick Callbacks */
  if (text === '/arfolyam') {
    const r = await fetchExchangeRates();
    return `💱 Élő Árfolyam (${r.snapshot.date} · ${r.snapshot.source}):\n• 1 EUR = ${r.eurToHuf} HUF\n• 1 USD = ${r.usdToHuf} HUF\n• EUR/GBP: ${r.snapshot.rates.GBP ?? '-'} · EUR/CHF: ${r.snapshot.rates.CHF ?? '-'}${r.alertTriggered ? '\n⚠️ Elérte a HUF riasztási küszöböt!' : ''}`;
  }

  if (text === '/mod' || text.startsWith('/mod ')) {
    const arg = text
      .replace(/^\/mod\s*/i, '')
      .trim()
      .toLowerCase() as OperatingModeId;
    if (!arg) {
      const cur = state.settings.operatingMode || 'normal';
      return `Aktív üzemmód: ${cur} (${OPERATING_MODE_META[cur]?.label})\nElérhető: normal, focus, travel, emergency, chill\nHasználat: /mod focus`;
    }
    if (!OPERATING_MODE_META[arg]) {
      return 'Ismeretlen üzemmód. Használd: /mod normal | focus | travel | emergency | chill';
    }
    const res = setOperatingMode(arg);
    return `🎛️ Üzemmód váltva: ${res.meta.label}\n${res.meta.description} (Heartbeat: ${res.meta.heartbeatMinutes} perc)`;
  }

  if (text === '/lanmap' || text.startsWith('/lanmap ')) {
    const host = text.replace(/^\/lanmap\s*/i, '').trim() || '127.0.0.1';
    try {
      const scan = await scanLanOpenPorts(host);
      if (scan.openPorts.length === 0)
        return `🔍 Portvizsgálat (${scan.host}): nincs nyitott vizsgált szolgáltatás.`;
      return `🔍 Nyitott portok (${scan.host}):\n${scan.openPorts.map((p) => `• ${p.port} (${p.service}) — ${p.latencyMs}ms`).join('\n')}`;
    } catch (err) {
      return `Portvizsgálat hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text === '/varlog') {
    const diag = detectJournalAnomalies(120);
    return `📜 Rendszernapló elemzés (${diag.source}, ${diag.linesInspected} sor):\n• OOM: ${diag.counts.oom} | Error: ${diag.counts.error} | Failed: ${diag.counts.failed} | Thermal/Kernel: ${diag.counts.kernelOrThermal}${diag.samples.length ? `\nMinták:\n${diag.samples.slice(0, 4).join('\n')}` : '\nTiszta napló.'}`;
  }

  if (text.startsWith('/ha ')) {
    const expr = text.replace(/^\/ha\s+/i, '').trim();
    try {
      const out = parseHungarianNaturalAutomation(expr);
      return `🤖 ${out.summary}`;
    } catch (err) {
      return `Természetes automatizálás hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  /** Batch 8 Omni-Agent & Singularity Engine Telegram Commands (Ú551–Ú560) */
  if (text === '/omni' || text.startsWith('/omni ')) {
    const q = text.replace(/^\/omni\s*/i, '').trim();
    const res = searchOmniCapabilities(q);
    return [
      `🧠 Omni-Ágens Képesség Katalógus (${res.totalCount} összesen, találat: ${res.items.length}):`,
      ...res.items.slice(0, 10).map((c) => `• [${c.code}] ${c.title} (${c.category})`),
    ].join('\n');
  }

  if (text === '/persona' || text.startsWith('/persona ')) {
    const arg = text.replace(/^\/persona\s*/i, '').trim();
    const personas = state.agentPersonas || [];
    if (!arg) {
      const cur = personas.find((p) => p.id === state.settings.activePersonaId);
      return `Aktív Persona: ${cur ? `${cur.name} (${cur.roleTitle})` : 'Alapértelmezett'}\nElérhető: ${personas.map((p) => p.name).join(', ')}`;
    }
    try {
      const p = setActivePersona(arg);
      return `🎭 Aktív persona váltva: ${p.name} (${p.roleTitle}) — ${p.tone}`;
    } catch (err) {
      return `Persona hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text === '/kontextus' || text.startsWith('/kontextus ')) {
    const arg = text.replace(/^\/kontextus\s*/i, '').trim();
    const contexts = state.userContextProfiles || [];
    if (!arg) {
      const cur = contexts.find((c) => c.id === state.settings.activeUserContextId);
      return `Aktív Kontextus: ${cur ? `${cur.name} (${cur.focusArea})` : 'Általános'}\nElérhető: ${contexts.map((c) => c.name).join(', ')}`;
    }
    try {
      const c = setActiveUserContext(arg);
      return `🧭 Kontextus profil váltva: ${c.name} — ${c.rules}`;
    } catch (err) {
      return `Kontextus hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text === '/matrix' || text.startsWith('/matrix ')) {
    const topic = text.replace(/^\/matrix\s*/i, '').trim() || 'Architektúra / Megoldás választás';
    return `📊 Döntési Mátrix indításához nyisd meg a Web UI-ban a Rendszer -> Omni-Ágens Stúdió (B8) -> Kognitív Tervező fület, vagy add meg a szempontokat chatben a(z) "${topic}" témához.`;
  }

  if (text.startsWith('/redteam ')) {
    const proposal = text.replace(/^\/redteam\s+/i, '').trim();
    try {
      const rt = runRedTeamCritique(proposal);
      return `🛡️ Red-Team Vakfolt Kritika (Kockázat: ${rt.riskScore}/100):\n• Vakfoltok:\n${rt.blindSpots.map((b) => `  - ${b}`).join('\n')}\n• Javaslatok:\n${rt.recommendations.map((r) => `  - ${r}`).join('\n')}`;
    } catch (err) {
      return `Red-Team hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text.startsWith('/szamol ')) {
    const expr = text.replace(/^\/szamol\s+/i, '').trim();
    const convMatch = expr.match(
      /^(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z/]+)\s*(?:->|to|ba|be)\s*([a-zA-Z/]+)$/i
    );
    try {
      if (convMatch) {
        const val = Number(convMatch[1].replace(',', '.'));
        const out = convertUnitsAndTimezones(val, convMatch[2], convMatch[3]);
        return `🧮 Átváltás: ${out.formatted}\nVilágóra: ${out.worldClocks
          .slice(0, 3)
          .map((w) => `${w.city} ${w.time}`)
          .join(' · ')}`;
      }
      const st = analyzeNumericSeries(expr);
      return `📈 Statisztika (n=${st.count}): Átlag=${st.mean} · Medián=${st.median} · Szórás=${st.stdDev} · Min/Max=${st.min}/${st.max} · P95=${st.p95} · Anomáliák=${st.anomalies.length}`;
    } catch (err) {
      return `Számítási hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text.startsWith('/atalakit ')) {
    const body = text.replace(/^\/atalakit\s+/i, '').trim();
    try {
      const res = transformTextTone(body, 'bullet_executive');
      return `✍️ Vezetői (BLUF) átalakítás:\n${res.transformed}`;
    } catch (err) {
      return `Átalakítási hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text.startsWith('/anonimizal ')) {
    const body = text.replace(/^\/anonimizal\s+/i, '').trim();
    const res = sanitizeSensitiveText(body);
    return `🔒 Anonimizálva (${res.redactionsCount} maszkolás · ${res.categoriesFound.join(', ') || 'tiszta'}):\n${res.sanitized}`;
  }

  if (text.startsWith('/teendok ')) {
    const notes = text.replace(/^\/teendok\s+/i, '').trim();
    try {
      const mtg = processMeetingNotes('Telegram Jegyzet', notes);
      return `📝 ${mtg.summary}\n${mtg.actionItems.map((a) => `• ${a.text}${a.owner ? ` (@${a.owner})` : ''}`).join('\n')}`;
    } catch (err) {
      return `Teendő kinyerés hiba: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (text === '/v8riport') {
    const rep = exportOmniExecutiveReportMarkdown();
    return rep.markdown;
  }

  /** Batch 05 Quick Capture (/rogzit, /capture, /todo, /otlet — preserving /inbox for email triage) */
  if (
    text.startsWith('/rogzit ') ||
    text.startsWith('/capture ') ||
    text.startsWith('/todo ') ||
    text.startsWith('/otlet ')
  ) {
    const isIdeaCmd = text.startsWith('/otlet ');
    const isTodoCmd = text.startsWith('/todo ');
    const body = text.replace(/^\/(rogzit|capture|todo|otlet)\s+/i, '').trim();
    if (!body) {
      return 'Használat: /rogzit Szöveg (#projekt:név #sürgős) vagy /otlet Új ötlet';
    }
    const res = captureQuickItem({
      text: body,
      source: 'telegram',
      kindOverride: isIdeaCmd ? 'idea' : isTodoCmd ? 'gtd' : 'auto',
    });
    return `📥 ${res.message}`;
  }

  if (text === '/tts_last') {
    const lastReply = [...state.messages].reverse().find((m) => m.senderType === 'agent');
    if (!lastReply) return 'Nincs felolvasható korábbi válasz.';
    const sp = speakHostSpeakerAnnouncement(lastReply.content.slice(0, 320));
    return `🔊 Hangszóró: ${sp.detail}`;
  }

  if (text === '/pin_last') {
    const lastReply = [...state.messages].reverse().find((m) => m.senderType === 'agent');
    if (!lastReply) return 'Nincs rögzíthető korábbi válasz.';
    addPersistentMemory({
      content: lastReply.content.slice(0, 600),
      entity: 'Telegram Gyorsrögzítés',
      tags: ['telegram', 'pinned'],
      links: ['Telegram'],
      importanceScore: 0.9,
      tier: 'hot',
    });
    return '📌 Az utolsó válasz elmentve a tartós memóriába.';
  }

  if (text.startsWith('/keres ') || text.startsWith('/ask ')) {
    const query = text.replace(/^\/(keres|ask)\s+/i, '').trim();
    const memMatches = searchMemories(query, 4, { reinforce: true });
    const turn = await handleUserTurn({
      threadId: state.threads[0]?.id || 'thread-main',
      content: `${query}${memMatches.length ? `\n(Memória találatok: ${memMatches.map((m) => m.content).join(' | ')})` : ''}`,
      channel: 'telegram',
      targetAgentId: forcedAgentId,
    });
    return `[${turn.coordinatorReply.senderName}]: ${turn.coordinatorReply.content}`;
  }

  const addressedAgent = forcedAgentId
    ? (state.agents.find((a) => a.id === forcedAgentId) ?? null)
    : resolveTargetAgent(text);
  const fullContent = replyQuote
    ? `[Válasz erre az előzményre: "${replyQuote.slice(0, 260)}"]\n${text}`
    : text;
  const turn = await handleUserTurn({
    threadId: state.threads[0]?.id || 'thread-main',
    content: fullContent,
    channel: 'telegram',
    targetAgentId: addressedAgent?.id ?? null,
  });

  return `[${turn.coordinatorReply.senderName}]: ${turn.coordinatorReply.content}`;
}
