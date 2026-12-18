import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import express from 'express';
import {
  buildInlineKeyboardFromConfig,
  createOrSendCalendarInviteGuarded,
  deleteTelegramQuickButton,
  detectLanguageHeuristic,
  dispatchNotificationWithRules,
  flushNotificationDigestQueue,
  generateMultilingualAutoReply,
  importCalendarInviteIcsGuarded,
  isWithinQuietHours,
  processVoiceTranscriptToTask,
  sendDailyEmailDigestNow,
  sendTelegramToTopic,
  updateDailyEmailDigestConfig,
  upsertChannelRoutingRule,
  upsertTelegramQuickButton,
  upsertTelegramTopicRoute,
} from '../server/channels/communicationHubSuite';
import { sendToChannelConnector } from '../server/channels/connectors';
import {
  announceOnSmartSpeaker,
  evaluateOpeningSensorState,
  evaluatePresenceAutomation,
  evaluateUtilityMeterAnomaly,
  generateVacationLightingPlan,
  getSmartPlugEnergyTotals,
  recordSmartPlugEnergyReading,
  runSmartHomeScene,
  runWeatherAwareIrrigation,
  summarizeOwnerCameraEventLocally,
  upsertClimateProfileAndLearn,
  upsertIrrigationZone,
  upsertPresenceRule,
  upsertSmartHomeScene,
} from '../server/integrations/smartHomeStudioSuite';
import {
  applyApprovedRouterBlock,
  deleteDeviceGroup,
  fetchRouterClientsAndBandwidth,
  inspectPrinterOrNasHealth,
  markDeviceWatched,
  recordDeviceLifecycleTransition,
  recordSnmpMetricReadOnly,
  requestRouterBlockApproval,
  runInternalServiceChecks,
  runLanPortAudit,
  runLanSpeedtestWithTrend,
  syncLifecycleWithInventory,
  triggerWolScheduleNow,
  upsertDeviceGroup,
  upsertInternalServiceTarget,
  upsertWolSchedule,
} from '../server/network/networkDiagnosticsSuite';
import { listFeatureFlags } from '../server/platform/pluginManager';
import { createApiRouter } from '../server/routes/api';
import { createBatch04Router } from '../server/routes/smarthomeNetworkCommsRouter';
import { closeWalDatabaseForTests } from '../server/state/sqliteWal';
import {
  createInitialState,
  getState,
  resetInMemoryStateForTests,
  setTelegramTokenSecret,
  updateState,
} from '../server/state/store';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b04-test-'));
const prevEnv = {
  NOVASWARM_DATA_DIR: process.env.NOVASWARM_DATA_DIR,
  NOVASWARM_AUDIT_JSONL_PATH: process.env.NOVASWARM_AUDIT_JSONL_PATH,
  NOVASWARM_LOGIN_LOCKS_PATH: process.env.NOVASWARM_LOGIN_LOCKS_PATH,
  NOVASWARM_LOCKDOWN_FILE: process.env.NOVASWARM_LOCKDOWN_FILE,
};

process.env.NOVASWARM_DATA_DIR = tmpRoot;
process.env.NOVASWARM_AUDIT_JSONL_PATH = path.join(tmpRoot, 'audit-chain.jsonl');
process.env.NOVASWARM_LOGIN_LOCKS_PATH = path.join(tmpRoot, '.login-locks.json');
process.env.NOVASWARM_LOCKDOWN_FILE = path.join(tmpRoot, 'LOCKDOWN');

beforeEach(() => {
  closeWalDatabaseForTests();
  for (const name of fs.readdirSync(tmpRoot)) {
    fs.rmSync(path.join(tmpRoot, name), { recursive: true, force: true });
  }
  resetInMemoryStateForTests(createInitialState());
});

after(() => {
  closeWalDatabaseForTests();
  resetInMemoryStateForTests();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

// ============================================================================
// E) SMART HOME STUDIO SUITE (F041–F050)
// ============================================================================

test('F041: Preset & custom scenes run with dry-run vs real execution isolation', async () => {
  const initial = getState();
  assert.ok((initial.smartHomeScenes || []).some((s) => s.presetKey === 'morning'));
  assert.ok((initial.smartHomeScenes || []).some((s) => s.presetKey === 'evening'));
  assert.ok((initial.smartHomeScenes || []).some((s) => s.presetKey === 'away'));

  const custom = upsertSmartHomeScene({
    name: 'Mozi est',
    actions: [{ deviceIdOrEntity: 'light.nappali_tv', label: 'Nappali lámpa', action: 'turn_off' }],
  });

  const dryRes = await runSmartHomeScene(custom.id, { dryRun: true });
  assert.equal(dryRes.ok, true);
  assert.equal(dryRes.dryRun, true);
  assert.equal(dryRes.scene.lastUndoAvailable, false);
  assert.ok(dryRes.executedActions[0].detail.includes('DRY-RUN'));

  const liveRes = await runSmartHomeScene(custom.id, { dryRun: false });
  assert.equal(liveRes.ok, true);
  assert.equal(liveRes.dryRun, false);
});

test('F042: Smart plug energy reading computes kWh and daily/monthly HUF cost totals', () => {
  const r1 = recordSmartPlugEnergyReading({
    deviceName: 'Kávéfőző',
    watts: 1000,
    dailyKwh: 2.0,
    pricePerKwhHuf: 75,
  });
  assert.equal(r1.dailyCostHuf, 150);
  assert.equal(r1.monthlyProjectedKwh, 60);
  assert.equal(r1.monthlyProjectedCostHuf, 4500);

  recordSmartPlugEnergyReading({
    deviceName: 'NAS Szerver',
    watts: 100,
    pricePerKwhHuf: 75,
  });
  const totals = getSmartPlugEnergyTotals();
  assert.equal(totals.totalWatts, 1100);
  assert.ok(totals.totalDailyKwh > 2.0);
  assert.ok(totals.totalDailyCostHuf >= 150);
});

test('F043: Presence automation tracks arrival/departure transitions and rejects public IP', () => {
  assert.throws(
    () =>
      upsertPresenceRule({
        personLabel: 'Külső IP',
        phoneMacOrIp: '8.8.8.8',
        onArriveAction: 'x',
        onLeaveAction: 'y',
      }),
    /privát LAN/i
  );

  const rule = upsertPresenceRule({
    personLabel: 'Béla',
    phoneMacOrIp: '192.168.1.44',
    onArriveAction: 'Reggeli jelenet',
    onLeaveAction: 'Távozás jelenet',
    currentlyHome: false,
  });

  const arrival = evaluatePresenceAutomation(['192.168.1.44']);
  assert.equal(arrival.checkedCount, 1);
  assert.equal(arrival.transitions.length, 1);
  assert.equal(arrival.transitions[0].transition, 'arrived');
  assert.equal(getState().presenceRules?.find((r) => r.id === rule.id)?.currentlyHome, true);

  const depart = evaluatePresenceAutomation([]);
  assert.equal(depart.transitions.length, 1);
  assert.equal(depart.transitions[0].transition, 'departed');
  assert.equal(getState().presenceRules?.find((r) => r.id === rule.id)?.currentlyHome, false);
});

test('F044 & F045: Climate profile learns heating slope via EMA and opening sensor alerts critical during active heating', () => {
  const before = upsertClimateProfileAndLearn({
    room: 'Nappali',
    currentTempC: 19,
    targetTempC: 22,
    targetTimeHHMM: '07:00',
  });
  const learned = upsertClimateProfileAndLearn({
    id: before.id,
    room: 'Nappali',
    currentTempC: 19,
    targetTempC: 22,
    targetTimeHHMM: '07:00',
    completedCycle: { startTempC: 18, endTempC: 21, durationMin: 60 },
  });
  assert.ok(learned.learnedSlopeCPerHour > 1.5);
  assert.equal(learned.historyCycles.length, 1);
  assert.match(learned.recommendedStartHHMM, /^\d{2}:\d{2}$/);

  const critAlert = evaluateOpeningSensorState({
    sensorName: 'Erkélyajtó',
    room: 'Nappali',
    kind: 'window',
    isOpen: true,
    openMinutes: 8,
    heatingActive: true,
  });
  assert.equal(critAlert.alertSeverity, 'critical');

  const closedAlert = evaluateOpeningSensorState({
    sensorName: 'Erkélyajtó',
    room: 'Nappali',
    kind: 'window',
    isOpen: false,
    openMinutes: 0,
    heatingActive: true,
  });
  assert.equal(closedAlert.alertSeverity, 'ok');
});

test('F046 & F047: Weather-aware irrigation skips on frost/rain and water meter detects continuous night leak', async () => {
  const zone = upsertIrrigationZone({
    name: 'Előkert',
    entityOrAdapterId: 'switch.elokert',
    durationMinutes: 20,
    skipRainProbabilityPct: 50,
    skipBelowTempC: 5,
  });

  const frost = await runWeatherAwareIrrigation(zone.id, {
    weatherOverride: { temperatureC: 2, precipProbabilityPct: 5 },
  });
  assert.equal(frost.decision, 'skipped_frost');

  const rain = await runWeatherAwareIrrigation(zone.id, {
    weatherOverride: { temperatureC: 18, precipProbabilityPct: 75 },
  });
  assert.equal(rain.decision, 'skipped_rain');

  const dry = await runWeatherAwareIrrigation(zone.id, {
    dryRun: true,
    weatherOverride: { temperatureC: 20, precipProbabilityPct: 10 },
  });
  assert.equal(dry.decision, 'dry_run');

  const leak = evaluateUtilityMeterAnomaly({
    meterType: 'water',
    meterLabel: 'Fő vízóra',
    currentReading: 412.5,
    unit: 'm3',
    baselineHourlyRate: 0.01,
    observedHourlyRate: 0.15,
    continuousNightFlowHours: 4,
  });
  assert.equal(leak.anomalyDetected, true);
  assert.equal(leak.severity, 'critical');
  assert.match(leak.diagnosis, /CSŐTÖRÉS|SZIVÁRGÁS/i);
});

test('F048, F049 & F050: Vacation lighting plan, dry-run TTS announcement, and strict local-only camera default', async () => {
  const vac = generateVacationLightingPlan({
    name: 'Nyári szabadság',
    startHour: 19,
    endHour: 23,
    entityOrDeviceIds: ['light.elo', 'light.nappali'],
  });
  assert.equal(vac.generatedSchedule.length, 2);
  for (const slot of vac.generatedSchedule) {
    assert.match(slot.onHHMM, /^\d{2}:\d{2}$/);
    assert.match(slot.offHHMM, /^\d{2}:\d{2}$/);
  }

  const tts = await announceOnSmartSpeaker({ text: 'A kapu nyitva maradt.', dryRun: true });
  assert.equal(tts.ok, true);
  assert.equal(tts.channel, 'dry_run');

  // Even when caller asks requestCloudSummary: true, local-only invariant holds when cameraCloudUploadAllowed is false
  assert.equal(getState().settings.cameraCloudUploadAllowed, false);
  const camLocal = summarizeOwnerCameraEventLocally({
    cameraId: 'cam-front',
    cameraName: 'Bejárati kamera',
    detectedLabel: 'person',
    confidencePct: 92,
    requestCloudSummary: true,
  });
  assert.equal(camLocal.localOnly, true);
  assert.equal(camLocal.cloudUploadBlocked, true);
  assert.equal(camLocal.allowCloudSummary, false);

  updateState((s) => {
    s.settings.cameraCloudUploadAllowed = true;
  });
  const camOptIn = summarizeOwnerCameraEventLocally({
    cameraId: 'cam-front',
    cameraName: 'Bejárati kamera',
    detectedLabel: 'package',
    confidencePct: 88,
    requestCloudSummary: true,
  });
  assert.equal(camOptIn.cloudUploadBlocked, false);
  assert.equal(camOptIn.allowCloudSummary, true);
});

// ============================================================================
// D) NETWORK & DEVICES DIAGNOSTICS SUITE (F031–F040)
// ============================================================================

test('F031 & F032: Lifecycle tracking + watch + approval-gated router block (NEVER direct block)', () => {
  syncLifecycleWithInventory([
    {
      id: 'dev-unk-1',
      ip: '192.168.1.99',
      mac: 'aa:bb:cc:dd:ee:99',
      hostname: 'unknown-guest',
      vendor: 'Unknown',
      inferredType: 'unknown',
      adapterType: 'http_rest',
      openPorts: [],
      services: [],
      hasCredentials: false,
      status: 'online',
      discoveredAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    },
  ]);
  assert.ok(
    (getState().deviceLifecycleEvents || []).some(
      (e) => e.deviceId === 'dev-unk-1' && e.transition === 'appeared'
    )
  );

  const watched = markDeviceWatched({
    deviceId: 'dev-unk-1',
    ip: '192.168.1.99',
    mac: 'aa:bb:cc:dd:ee:99',
    label: 'Gyanús telefon',
  });
  assert.equal(watched.watchStatus, 'under_watch');

  const reqRes = requestRouterBlockApproval({
    deviceId: 'dev-unk-1',
    reason: 'Ismeretlen eszköz a hálózaton',
  });
  assert.equal(reqRes.approval.type, 'router_block');
  assert.equal(reqRes.approval.status, 'pending');
  assert.equal(reqRes.watchEntry.watchStatus, 'block_pending_approval');

  //Simulate approval
  reqRes.approval.status = 'approved';
  const applied = applyApprovedRouterBlock(reqRes.approval);
  assert.ok(applied);
  assert.equal(applied?.watchStatus, 'blocked_via_router');
  assert.ok((getState().deviceLifecycleEvents || []).some((e) => e.transition === 'blocked'));
});

test('F033, F034 & F035: Speedtest trends, internal DNS/TCP service monitor, and OpenWrt/UniFi/MikroTik router adapters', async () => {
  await runLanSpeedtestWithTrend(async () => ({
    pingMs: 12,
    downloadMbps: 100,
    uploadMbps: 25,
    source: 'simulated_local',
  }));
  const spdDown = await runLanSpeedtestWithTrend(async () => ({
    pingMs: 24,
    downloadMbps: 60,
    uploadMbps: 15,
    source: 'simulated_local',
  }));
  assert.equal(spdDown.trendDirection, 'down');

  const svc = upsertInternalServiceTarget({
    name: 'Belső DNS',
    host: '192.168.1.1',
    port: 53,
    checkKind: 'dns',
  });
  const checked = await runInternalServiceChecks(async (target) => ({
    ok: target.id === svc.id ? false : true,
    latencyMs: 12,
    error: 'Timeout',
  }));
  assert.equal(checked[0].status, 'down');
  assert.equal(checked[0].consecutiveFailures, 1);

  assert.throws(
    () => upsertInternalServiceTarget({ name: 'Public', host: '1.1.1.1', checkKind: 'dns' }),
    /RFC1918|privát/i
  );

  const snap = await fetchRouterClientsAndBandwidth(
    { routerKind: 'openwrt', routerName: 'Otthoni OpenWrt', routerIp: '192.168.1.1' },
    async () => [
      {
        hostname: 'laptop',
        ip: '192.168.1.50',
        mac: 'aa:11:22:33:44:55',
        rxMbps: 14.5,
        txMbps: 2.5,
      },
    ]
  );
  assert.equal(snap.routerKind, 'openwrt');
  assert.equal(snap.clientsCount, 1);
  assert.equal(snap.totalRxMbps, 14.5);
});

test('F036 & F037: WoL scheduling & strict RFC1918 passive LAN port audit', async () => {
  const wol = upsertWolSchedule({
    name: 'Munkaállomás',
    mac: 'AA:BB:CC:11:22:33',
    cronOrTimeHHMM: '07:45',
  });
  const woken = await triggerWolScheduleNow(wol.id, async (mac, broadcastIp) => ({
    ok: true,
    mac,
    broadcastIp: broadcastIp || '255.255.255.255',
    message: `Magic packet sent to ${mac}`,
  }));
  assert.equal(woken.ok, true);
  assert.equal(woken.schedule.machineState, 'awake');

  await assert.rejects(() => runLanPortAudit({ targetHost: '8.8.8.8' }), /RFC1918|privát/i);

  const audit = await runLanPortAudit(
    { targetHost: '192.168.1.10', ports: [22, 23, 80, 443] },
    async (_host, port) => port === 22 || port === 23
  );
  assert.equal(audit.readOnlyAudit, true);
  assert.equal(audit.openPorts.length, 2);
  assert.ok(audit.openPorts.some((p) => p.port === 23 && /Telnet/i.test(p.service)));
});

test('F038, F039 & F040: Device groups, read-only SNMP enforcement (rejects write mode), and Printer/NAS health alerts', () => {
  const grp = upsertDeviceGroup({
    name: 'Szerverek',
    tags: ['rack', 'critical'],
    deviceIds: ['dev-1', 'dev-2'],
  });
  assert.equal(getState().deviceGroups?.length, 1);

  assert.throws(
    () =>
      recordSnmpMetricReadOnly({
        deviceId: 'dev-1',
        host: '192.168.1.20',
        cpuPct: 45,
        rxKbps: 1200,
        txKbps: 400,
        mode: 'write',
      }),
    /csak olvasás|read-only/i
  );

  const sample = recordSnmpMetricReadOnly({
    deviceId: 'dev-1',
    host: '192.168.1.20',
    cpuPct: 42,
    tempC: 48.5,
    rxKbps: 2048,
    txKbps: 512,
    mode: 'read',
  });
  assert.equal(sample.readOnlyVerified, true);

  const printer = inspectPrinterOrNasHealth({
    deviceKind: 'printer',
    deviceName: 'Brother HL-L2350DW',
    host: '192.168.1.80',
    tonerOrInkPct: 8,
    pageCounter: 4210,
  });
  assert.equal(printer.status, 'critical');
  assert.ok(printer.alerts.some((a) => a.includes('8%')));

  const nas = inspectPrinterOrNasHealth({
    deviceKind: 'nas',
    deviceName: 'Synology DS920+',
    host: '192.168.1.90',
    smartHealthOk: false,
    volumes: [{ name: 'volume1', usedPct: 95, freeGb: 120 }],
  });
  assert.equal(nas.status, 'critical');
  assert.equal(nas.alerts.length, 2);

  assert.equal(deleteDeviceGroup(grp.id), true);
});

// ============================================================================
// J) COMMUNICATION & NOTIFICATION HUB SUITE (F091–F100)
// ============================================================================

test('F091, F092 & F094: Telegram topic routing, inline quick buttons, and Matrix outbound connector', async () => {
  setTelegramTokenSecret('123456:fake-test-token');
  updateState((s) => {
    s.settings.telegramEnabled = true;
    s.settings.telegramChatId = '-100123456';
  });

  const route = upsertTelegramTopicRoute({
    topicName: 'Riasztások Fórum',
    category: 'alerts',
    messageThreadId: 42,
  });

  let capturedPayload: Record<string, unknown> = {};
  const tgSend = await sendTelegramToTopic(
    { routeId: route.id, text: 'Teszt riasztás a topicba' },
    (async (_url: unknown, init?: RequestInit) => {
      capturedPayload = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch
  );
  assert.equal(tgSend.sent, true);
  assert.equal(tgSend.messageThreadId, 42);
  assert.equal(capturedPayload.message_thread_id, 42);

  const btn = upsertTelegramQuickButton({
    label: 'Hálózati Audit',
    callbackCommand: '/port_audit',
    row: 0,
  });
  const kb = buildInlineKeyboardFromConfig();
  assert.ok(kb.flat().some((b) => b.callback_data === '/port_audit'));
  assert.equal(deleteTelegramQuickButton(btn.id), true);

  // Matrix connector dispatch test
  updateState((s) => {
    s.channelConnectors.push({
      id: 'mx-1',
      type: 'matrix',
      name: 'Matrix Home Room',
      enabled: true,
      webhookUrl: 'https://93.184.216.34',
      channelId: '!room123:matrix.local',
      botTokenConfigured: true,
      hasSecret: false,
      defaultAgentId: null,
      lastEventAt: null,
    });
  });

  const origFetch = globalThis.fetch;
  let calledMatrixUrl = '';
  globalThis.fetch = (async (url: unknown) => {
    calledMatrixUrl = String(url);
    return new Response(JSON.stringify({ event_id: '$ev1' }), { status: 200 });
  }) as typeof fetch;
  try {
    const mxRes = await sendToChannelConnector('mx-1', 'Matrix üzenet teszt');
    assert.equal(mxRes.sent, true);
    assert.ok(calledMatrixUrl.includes('/_matrix/client/v3/rooms/'));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('F093, F095, F096 & F100: SMTP daily digest read-only gate, quiet hours vs emergency breakthrough, and digest flush', async () => {
  updateState((s) => {
    s.settings.emailCalendarWriteEnabled = false;
  });
  updateDailyEmailDigestConfig({
    enabled: true,
    recipientEmail: 'op@local.lan',
    sendTimeHHMM: '08:00',
  });
  const emailRes = await sendDailyEmailDigestNow();
  assert.equal(emailRes.ok, false);
  assert.equal(emailRes.blockedReadOnly, true);
  assert.match(emailRes.previewText, /Mai költés/);

  // Enable quiet hours across 23:00-07:00
  updateState((s) => {
    s.settings.quietHoursEnabled = true;
    s.settings.quietHoursStart = '23:00';
    s.settings.quietHoursEnd = '07:00';
  });
  const nightTime = new Date(2026, 0, 10, 2, 15, 0); // 02:15
  assert.equal(isWithinQuietHours(nightTime), true);

  upsertChannelRoutingRule({
    name: 'Figyelmeztetések Telegramra',
    minSeverity: 'warning',
    channels: ['telegram'],
    bypassQuietHoursOnEmergency: true,
  });

  const held = await dispatchNotificationWithRules({
    title: 'Normál éjszakai infó',
    body: 'Kisebb esemény',
    severity: 'warning',
    nowDate: nightTime,
  });
  assert.equal(held.quietHoursActive, true);
  assert.equal(held.emergencyBreakthrough, false);
  assert.ok(held.heldForDigestCount >= 1);

  const emer = await dispatchNotificationWithRules({
    title: 'Vízkár vészhelyzet',
    body: 'Csőtörés gyanú!',
    severity: 'emergency',
    nowDate: nightTime,
    forceChannels: ['telegram'],
  });
  assert.equal(emer.emergencyBreakthrough, true);
  assert.equal(emer.heldForDigestCount, 0);

  const flushed = await flushNotificationDigestQueue();
  assert.ok(flushed.flushedCount >= 1);
});

test('F097, F098 & F099: Voice transcript to Kanban task, HU/EN/DE auto-reply, and opt-in .ics calendar invite gate', async () => {
  const vtask = await processVoiceTranscriptToTask({
    transcript: 'Kérlek rendeld meg az új szűrőt a nappali klímához.',
  });
  assert.equal(vtask.detectedLanguage, 'hu');
  assert.ok(vtask.createdKanbanId);
  assert.ok(getState().kanban.some((c) => c.id === vtask.createdKanbanId));

  assert.equal(detectLanguageHeuristic('Hallo, bitte prüfe das System heute!'), 'de');
  const enReply = await generateMultilingualAutoReply({
    incomingText: 'Hello, please check system status',
    allowAiRouter: false,
  });
  assert.equal(enReply.detectedLanguage, 'en');
  assert.match(enReply.replyText, /System nominal/i);

  // F099: Calendar invite switch is OFF by default
  assert.equal(getState().settings.calendarInviteEnabled, false);
  const blockedSend = await createOrSendCalendarInviteGuarded({
    title: 'Családi megbeszélés',
    startAt: '2026-06-01T10:00:00.000Z',
  });
  assert.equal(blockedSend.ok, false);
  assert.equal(blockedSend.blockedBySwitch, true);

  const blockedImp = importCalendarInviteIcsGuarded(
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Test\nEND:VEVENT\nEND:VCALENDAR'
  );
  assert.equal(blockedImp.ok, false);
  assert.equal(blockedImp.blockedBySwitch, true);

  // Turn dedicated switch ON -> creation and import succeed
  updateState((s) => {
    s.settings.calendarInviteEnabled = true;
  });
  const okSend = await createOrSendCalendarInviteGuarded({
    title: 'Karbantartási ablak',
    startAt: '2026-06-01T10:00:00.000Z',
    location: 'Ház',
  });
  assert.equal(okSend.ok, true);
  assert.ok(okSend.record.icsPayload.includes('BEGIN:VEVENT'));

  const okImp = importCalendarInviteIcsGuarded(okSend.record.icsPayload);
  assert.equal(okImp.ok, true);
  assert.equal(okImp.importedCount, 1);
});

test('Batch 04 Feature Flags, HTTP API endpoints, and agent x-novaswarm-tool tamper guard', async () => {
  const flags = listFeatureFlags();
  assert.ok(flags.some((f) => f.id === 'smarthome.studio'));
  assert.ok(flags.some((f) => f.id === 'smarthome.localCameraEvents'));
  assert.ok(flags.some((f) => f.id === 'network.diagnosticsSuite'));
  assert.ok(flags.some((f) => f.id === 'comms.notificationHub'));

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter(() => {})
  );
  app.use(
    '/api/batch04',
    createBatch04Router(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Agent tool requests MUST NOT flip cameraCloudUploadAllowed or calendarInviteEnabled
    const tamperRes = await fetch(`${base}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({
        cameraCloudUploadAllowed: true,
        calendarInviteEnabled: true,
      }),
    });
    // Agent tamper attempt is a visible 403, never a silent 200 (90-round audit).
    assert.equal(tamperRes.status, 403);
    assert.equal(getState().settings.cameraCloudUploadAllowed, false);
    assert.equal(getState().settings.calendarInviteEnabled, false);

    // 2. Smart Home overview
    const shRes = await fetch(`${base}/api/batch04/smarthome/overview`);
    assert.equal(shRes.status, 200);
    const shJson = (await shRes.json()) as { scenes: unknown[]; cameraCloudUploadAllowed: boolean };
    assert.ok(shJson.scenes.length >= 3);
    assert.equal(shJson.cameraCloudUploadAllowed, false);

    // 3. Network port audit rejects public IP over HTTP
    const badAudit = await fetch(`${base}/api/batch04/network/port-audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetHost: '8.8.8.8' }),
    });
    assert.equal(badAudit.status, 400);

    // 4. SNMP write mode rejected over HTTP
    const badSnmp = await fetch(`${base}/api/batch04/network/snmp/sample`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: 'sw-1',
        host: '192.168.1.2',
        cpuPct: 20,
        rxKbps: 100,
        txKbps: 50,
        mode: 'write',
      }),
    });
    assert.equal(badSnmp.status, 400);

    // 5. Comms overview works
    const cmRes = await fetch(`${base}/api/batch04/comms/overview`);
    assert.equal(cmRes.status, 200);
    const cmJson = (await cmRes.json()) as {
      calendarInviteEnabled: boolean;
      quickButtons: unknown[];
    };
    assert.equal(cmJson.calendarInviteEnabled, false);
    assert.ok(cmJson.quickButtons.length >= 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
