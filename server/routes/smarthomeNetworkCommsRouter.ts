import express from 'express';
import {
  buildInlineKeyboardFromConfig,
  createOrSendCalendarInviteGuarded,
  deleteTelegramQuickButton,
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
} from '../channels/communicationHubSuite';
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
  undoLastSceneActionRecord,
  upsertClimateProfileAndLearn,
  upsertIrrigationZone,
  upsertPresenceRule,
  upsertSmartHomeScene,
} from '../integrations/smartHomeStudioSuite';
import {
  deleteDeviceGroup,
  fetchRouterClientsAndBandwidth,
  inspectPrinterOrNasHealth,
  markDeviceWatched,
  recordSnmpMetricReadOnly,
  requestRouterBlockApproval,
  runInternalServiceChecks,
  runLanPortAudit,
  runLanSpeedtestWithTrend,
  triggerWolScheduleNow,
  upsertDeviceGroup,
  upsertInternalServiceTarget,
  upsertWolSchedule,
} from '../network/networkDiagnosticsSuite';
import { recordAnonymizedError } from '../platform/reliabilityAndDiagnostics';
import { appendAuditLog, getNamedSecret, getState } from '../state/store';
import { extensionNotInstalledAnswer, isExtensionEnabled } from '../core/extensions';
import { getRouterStatus, type RouterAdapterKind } from '../network/routerAdapters';
import {
  applyRouterChange,
  proposeRouterChange,
  type RouterAuditEntry,
  type RouterChangePlan,
  type RouterChangeRequest,
} from '../network/routerControl';
import { notifyApprovalToTelegram } from '../telegram/bot';

export function createBatch04Router(broadcastEvent: (type: string, payload?: unknown) => void) {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown, tag = 'batch04') => {
    const msg = err instanceof Error ? err.message : String(err);
    recordAnonymizedError(msg, 'batch04_api', tag);
    res.status(400).json({ error: msg });
  };

  // ==================== E) SMART HOME (F041–F050) ====================
  router.get('/smarthome/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        scenes: s.smartHomeScenes || [],
        energy: getSmartPlugEnergyTotals(),
        presenceRules: s.presenceRules || [],
        climateProfiles: s.climateProfiles || [],
        openingAlerts: s.openingSensorAlerts || [],
        irrigationZones: s.irrigationZones || [],
        utilityAnomalies: s.utilityMeterAnomalies || [],
        vacationPlans: s.seasonalVacationPlans || [],
        speakerAnnouncements: s.speakerAnnouncements || [],
        cameraEvents: s.cameraEventSummaries || [],
        cameraCloudUploadAllowed: Boolean(s.settings.cameraCloudUploadAllowed),
        energyKwhPriceHuf: s.settings.energyKwhPriceHuf ?? 70,
      });
    } catch (err) {
      handleErr(res, err, 'smarthome:overview');
    }
  });

  router.post('/smarthome/scenes', (req, res) => {
    try {
      const scene = upsertSmartHomeScene(req.body || {});
      broadcastEvent('state:updated');
      res.json({ scene });
    } catch (err) {
      handleErr(res, err, 'smarthome:scenes');
    }
  });

  router.post('/smarthome/scenes/undo', async (req, res) => {
    try {
      const { actionRecordId } = (req.body || {}) as { actionRecordId?: string };
      if (!actionRecordId) return res.status(400).json({ error: 'actionRecordId kötelező.' });
      const result = await undoLastSceneActionRecord(actionRecordId);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'smarthome:scenes:undo');
    }
  });

  router.post('/smarthome/scenes/:id/run', async (req, res) => {
    try {
      const dryRun = Boolean((req.body || {}).dryRun);
      const result = await runSmartHomeScene(req.params.id, { dryRun });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'smarthome:scenes:run');
    }
  });

  router.post('/smarthome/energy', (req, res) => {
    try {
      const reading = recordSmartPlugEnergyReading(req.body || {});
      broadcastEvent('state:updated');
      res.json({ reading, totals: getSmartPlugEnergyTotals() });
    } catch (err) {
      handleErr(res, err, 'smarthome:energy');
    }
  });

  router.post('/smarthome/presence', (req, res) => {
    try {
      const rule = upsertPresenceRule(req.body || {});
      broadcastEvent('state:updated');
      res.json({ rule });
    } catch (err) {
      handleErr(res, err, 'smarthome:presence');
    }
  });

  router.post('/smarthome/presence/evaluate', (req, res) => {
    try {
      const onlineHints = Array.isArray((req.body || {}).onlineHints)
        ? (req.body.onlineHints as string[])
        : undefined;
      const result = evaluatePresenceAutomation(onlineHints);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'smarthome:presence:evaluate');
    }
  });

  router.post('/smarthome/climate', (req, res) => {
    try {
      const profile = upsertClimateProfileAndLearn(req.body || {});
      broadcastEvent('state:updated');
      res.json({ profile });
    } catch (err) {
      handleErr(res, err, 'smarthome:climate');
    }
  });

  router.post('/smarthome/openings/check', (req, res) => {
    try {
      const alert = evaluateOpeningSensorState(req.body || {});
      broadcastEvent('state:updated');
      res.json({ alert });
    } catch (err) {
      handleErr(res, err, 'smarthome:openings');
    }
  });

  router.post('/smarthome/irrigation', (req, res) => {
    try {
      const zone = upsertIrrigationZone(req.body || {});
      broadcastEvent('state:updated');
      res.json({ zone });
    } catch (err) {
      handleErr(res, err, 'smarthome:irrigation');
    }
  });

  router.post('/smarthome/irrigation/:id/run', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        dryRun?: boolean;
        weatherOverride?: {
          temperatureC: number;
          precipProbabilityPct: number;
          conditionText?: string;
        };
      };
      const result = await runWeatherAwareIrrigation(req.params.id, body);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'smarthome:irrigation:run');
    }
  });

  router.post('/smarthome/meters/check', (req, res) => {
    try {
      const anomaly = evaluateUtilityMeterAnomaly(req.body || {});
      broadcastEvent('state:updated');
      res.json({ anomaly });
    } catch (err) {
      handleErr(res, err, 'smarthome:meters');
    }
  });

  router.post('/smarthome/vacation', (req, res) => {
    try {
      const plan = generateVacationLightingPlan(req.body || {});
      broadcastEvent('state:updated');
      res.json({ plan });
    } catch (err) {
      handleErr(res, err, 'smarthome:vacation');
    }
  });

  router.post('/smarthome/announce', async (req, res) => {
    try {
      const entry = await announceOnSmartSpeaker(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'smarthome:announce');
    }
  });

  router.post('/smarthome/camera-events', (req, res) => {
    try {
      const summary = summarizeOwnerCameraEventLocally(req.body || {});
      broadcastEvent('state:updated');
      res.json({ summary });
    } catch (err) {
      handleErr(res, err, 'smarthome:camera-events');
    }
  });

  // ==================== D) NETWORK & DEVICES (F031–F040) ====================
  router.get('/network/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        inventory: s.lanDeviceInventory || [],
        lifecycleEvents: s.deviceLifecycleEvents || [],
        watchedDevices: s.watchedLanDevices || [],
        speedtests: s.scheduledSpeedtests || [],
        serviceChecks: s.internalServiceChecks || [],
        routerSnapshots: s.routerSnapshots || [],
        wolSchedules: s.wolSchedules || [],
        portAudits: s.lanPortAuditReports || [],
        deviceGroups: s.deviceGroups || [],
        snmpSamples: s.snmpMetricSamples || [],
        printerNasReports: s.printerNasReports || [],
        pendingApprovals: s.approvals.filter(
          (a) => a.status === 'pending' && a.type === 'router_block'
        ),
      });
    } catch (err) {
      handleErr(res, err, 'network:overview');
    }
  });

  router.post('/network/watch', (req, res) => {
    try {
      const entry = markDeviceWatched(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'network:watch');
    }
  });

  router.post('/network/block-request', (req, res) => {
    try {
      const result = requestRouterBlockApproval(req.body || {});
      void notifyApprovalToTelegram(result.approval);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'network:block-request');
    }
  });

  router.post('/network/speedtest', async (_req, res) => {
    try {
      const record = await runLanSpeedtestWithTrend();
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'network:speedtest');
    }
  });

  router.post('/network/services', (req, res) => {
    try {
      const target = upsertInternalServiceTarget(req.body || {});
      broadcastEvent('state:updated');
      res.json({ target });
    } catch (err) {
      handleErr(res, err, 'network:services');
    }
  });

  router.post('/network/services/run', async (_req, res) => {
    try {
      const results = await runInternalServiceChecks();
      broadcastEvent('state:updated');
      res.json({ results });
    } catch (err) {
      handleErr(res, err, 'network:services:run');
    }
  });

  router.post('/network/router/poll', async (req, res) => {
    try {
      const snapshot = await fetchRouterClientsAndBandwidth(req.body || {});
      broadcastEvent('state:updated');
      res.json({ snapshot });
    } catch (err) {
      handleErr(res, err, 'network:router:poll');
    }
  });

  router.post('/network/wol-schedule', (req, res) => {
    try {
      const schedule = upsertWolSchedule(req.body || {});
      broadcastEvent('state:updated');
      res.json({ schedule });
    } catch (err) {
      handleErr(res, err, 'network:wol-schedule');
    }
  });

  router.post('/network/wol-schedule/:id/trigger', async (req, res) => {
    try {
      const result = await triggerWolScheduleNow(req.params.id);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'network:wol-schedule:trigger');
    }
  });

  router.post('/network/port-audit', async (req, res) => {
    try {
      const report = await runLanPortAudit(req.body || {});
      broadcastEvent('state:updated');
      res.json({ report });
    } catch (err) {
      handleErr(res, err, 'network:port-audit');
    }
  });

  router.post('/network/groups', (req, res) => {
    try {
      const group = upsertDeviceGroup(req.body || {});
      broadcastEvent('state:updated');
      res.json({ group });
    } catch (err) {
      handleErr(res, err, 'network:groups');
    }
  });

  router.delete('/network/groups/:id', (req, res) => {
    try {
      const removed = deleteDeviceGroup(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Eszközcsoport nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'network:groups:delete');
    }
  });

  router.post('/network/snmp/sample', (req, res) => {
    try {
      const sample = recordSnmpMetricReadOnly(req.body || {});
      broadcastEvent('state:updated');
      res.json({ sample });
    } catch (err) {
      handleErr(res, err, 'network:snmp:sample');
    }
  });

  router.post('/network/printer-nas', (req, res) => {
    try {
      const report = inspectPrinterOrNasHealth(req.body || {});
      broadcastEvent('state:updated');
      res.json({ report });
    } catch (err) {
      handleErr(res, err, 'network:printer-nas');
    }
  });

  // ==================== J) COMMUNICATION HUB (F091–F100) ====================
  router.get('/comms/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        topicRoutes: s.telegramTopicRoutes || [],
        quickButtons: s.telegramQuickButtons || [],
        inlineKeyboardPreview: buildInlineKeyboardFromConfig(),
        dailyEmailDigestConfig: s.dailyEmailDigestConfig,
        notificationQueue: s.notificationQueue || [],
        pendingDigestCount: (s.notificationQueue || []).filter((n) => !n.dispatched).length,
        voiceToTaskRecords: s.voiceToTaskRecords || [],
        calendarInvites: s.calendarInvites || [],
        channelRoutingRules: s.channelRoutingRules || [],
        channelConnectors: s.channelConnectors || [],
        quietHours: {
          enabled: Boolean(s.settings.quietHoursEnabled),
          startHHMM: s.settings.quietHoursStart || '23:00',
          endHHMM: s.settings.quietHoursEnd || '07:00',
          activeNow: isWithinQuietHours(),
        },
        multilingualAutoReplyEnabled: Boolean(s.settings.multilingualAutoReplyEnabled),
        calendarInviteEnabled: Boolean(s.settings.calendarInviteEnabled),
      });
    } catch (err) {
      handleErr(res, err, 'comms:overview');
    }
  });

  router.post('/comms/topics', (req, res) => {
    try {
      const route = upsertTelegramTopicRoute(req.body || {});
      broadcastEvent('state:updated');
      res.json({ route });
    } catch (err) {
      handleErr(res, err, 'comms:topics');
    }
  });

  router.post('/comms/topics/send', async (req, res) => {
    try {
      const result = await sendTelegramToTopic(req.body || {});
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'comms:topics:send');
    }
  });

  router.post('/comms/quick-buttons', (req, res) => {
    try {
      const button = upsertTelegramQuickButton(req.body || {});
      broadcastEvent('state:updated');
      res.json({ button, inlineKeyboardPreview: buildInlineKeyboardFromConfig() });
    } catch (err) {
      handleErr(res, err, 'comms:quick-buttons');
    }
  });

  router.delete('/comms/quick-buttons/:id', (req, res) => {
    try {
      const removed = deleteTelegramQuickButton(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Gyorsgomb nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true, inlineKeyboardPreview: buildInlineKeyboardFromConfig() });
    } catch (err) {
      handleErr(res, err, 'comms:quick-buttons:delete');
    }
  });

  router.post('/comms/email-digest/config', (req, res) => {
    try {
      const config = updateDailyEmailDigestConfig(req.body || {});
      broadcastEvent('state:updated');
      res.json({ config });
    } catch (err) {
      handleErr(res, err, 'comms:email-digest:config');
    }
  });

  router.post('/comms/email-digest/send', async (req, res) => {
    try {
      const recipientOverride =
        typeof (req.body || {}).recipientEmail === 'string' ? req.body.recipientEmail : undefined;
      const result = await sendDailyEmailDigestNow(recipientOverride);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'comms:email-digest:send');
    }
  });

  router.post('/comms/dispatch', async (req, res) => {
    try {
      const result = await dispatchNotificationWithRules(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'comms:dispatch');
    }
  });

  router.post('/comms/digest/flush', async (_req, res) => {
    try {
      const result = await flushNotificationDigestQueue();
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'comms:digest:flush');
    }
  });

  router.post('/comms/voice-to-task', async (req, res) => {
    try {
      const record = await processVoiceTranscriptToTask(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'comms:voice-to-task');
    }
  });

  router.post('/comms/multilingual-reply', async (req, res) => {
    try {
      const result = await generateMultilingualAutoReply(req.body || {});
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'comms:multilingual-reply');
    }
  });

  router.post('/comms/calendar-invites', async (req, res) => {
    try {
      const result = await createOrSendCalendarInviteGuarded(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'comms:calendar-invites');
    }
  });

  router.post('/comms/calendar-invites/import', (req, res) => {
    try {
      const icsText = String((req.body || {}).icsText || '');
      const result = importCalendarInviteIcsGuarded(icsText);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'comms:calendar-invites:import');
    }
  });

  router.post('/comms/routing-rules', (req, res) => {
    try {
      const rule = upsertChannelRoutingRule(req.body || {});
      broadcastEvent('state:updated');
      res.json({ rule });
    } catch (err) {
      handleErr(res, err, 'comms:routing-rules');
    }
  });

  // ==================== Router-adapter (LAN, olvasás + jóváhagyásos írás) ====================
  const routerConfigFromSettings = () => {
    const s = getState().settings;
    return {
      kind: (String(s.routerAdapterKind || 'auto') || 'auto') as RouterAdapterKind,
      baseUrl: String(s.routerBaseUrl || ''),
      username: String(s.routerUsername || ''),
      password: getNamedSecret('router_adapter_password') || undefined,
    };
  };
  const routerAudit = (entry: RouterAuditEntry) => {
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'user',
      sourceAgentName: 'Router-adapter',
      message: `[router:${entry.action}:${entry.phase}] ${entry.message}`,
      verifiedExecution: entry.phase === 'applied' || entry.phase === 'verified',
    });
  };

  router.get('/router/status', async (_req, res) => {
    if (!isExtensionEnabled(getState().settings, 'router'))
      return res.status(404).json({
        error: extensionNotInstalledAnswer('router'),
        extension: 'router',
        installed: false,
      });
    try {
      const status = await getRouterStatus(routerConfigFromSettings());
      res.json({ status, writeEnabled: Boolean(getState().settings.routerWriteEnabled) });
    } catch (err) {
      handleErr(res, err, 'router:status');
    }
  });

  router.post('/router/change/propose', async (req, res) => {
    if (!isExtensionEnabled(getState().settings, 'router'))
      return res.status(404).json({
        error: extensionNotInstalledAnswer('router'),
        extension: 'router',
        installed: false,
      });
    try {
      const body = (req.body || {}) as RouterChangeRequest & { wifiPasswordFromVault?: boolean };
      const request: RouterChangeRequest = { ...body };
      if (request.action === 'wifi_password') {
        // Új Wi-Fi jelszó csak vaultból jöhet, kérés törzséből nem.
        request.value = getNamedSecret('router_wifi_password') || '';
      }
      const plan = await proposeRouterChange(
        routerConfigFromSettings(),
        request,
        undefined,
        routerAudit
      );
      res.json({ plan });
    } catch (err) {
      handleErr(res, err, 'router:change:propose');
    }
  });

  router.post('/router/change/apply', async (req, res) => {
    if (!isExtensionEnabled(getState().settings, 'router'))
      return res.status(404).json({
        error: extensionNotInstalledAnswer('router'),
        extension: 'router',
        installed: false,
      });
    try {
      const body = (req.body || {}) as { plan?: RouterChangePlan };
      if (!body.plan || typeof body.plan !== 'object') {
        res.status(400).json({ error: 'Hiányzó módosítási terv (plan).' });
        return;
      }
      const result = await applyRouterChange(routerConfigFromSettings(), body.plan, {
        // NovaSwarm autonóm: a WebUI írási engedély Gábor felületi döntése,
        // működés közben nincs engedélykérés/prompt.
        writeEnabled: Boolean(getState().settings.routerWriteEnabled),
        secretValue: getNamedSecret('router_wifi_password') || undefined,
        audit: routerAudit,
      });
      res.json({ result });
    } catch (err) {
      handleErr(res, err, 'router:change:apply');
    }
  });

  return router;
}
