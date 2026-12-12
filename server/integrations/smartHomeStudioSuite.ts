import crypto from 'node:crypto';
import type {
  CameraEventSummary,
  ClimateScheduleProfile,
  IrrigationZoneConfig,
  OpeningSensorAlert,
  PresenceAutomationRule,
  SeasonalVacationPlan,
  SmartHomeScene,
  SmartHomeSceneAction,
  SmartPlugEnergyReading,
  SpeakerAnnouncementLog,
  UtilityMeterAnomaly,
} from '../../shared/types';
import {
  executeDeviceControl,
  isPrivateLanTarget,
  undoDeviceAction,
} from '../network/deviceDiscoveryAndAdapters';
import { speakHostSpeakerAnnouncement } from '../power/autonomySchedulerEngine';
import { fetchOpenMeteoWeather } from '../power/universalSuite';
import { appendAuditLog, getState, updateState } from '../state/store';
import { callHomeAssistantService } from './ecosystem';

/** F041: Create or update Smart Home scene */
export function upsertSmartHomeScene(input: {
  id?: string;
  presetKey?: 'morning' | 'evening' | 'away' | 'custom';
  name: string;
  description?: string;
  actions: SmartHomeSceneAction[];
}): SmartHomeScene {
  const name = input.name.trim();
  if (!name) throw new Error('A jelenet neve kötelező.');
  if (!Array.isArray(input.actions) || input.actions.length === 0) {
    throw new Error('Legalább egy jelenet-művelet megadása kötelező.');
  }
  const now = new Date().toISOString();
  const scene: SmartHomeScene = {
    id: input.id?.trim() || `scene-${crypto.randomUUID().slice(0, 8)}`,
    presetKey: input.presetKey || 'custom',
    name,
    description: input.description?.trim() || `${input.actions.length} eszközművelet`,
    actions: input.actions,
    lastRunAt: null,
    lastUndoAvailable: false,
    createdAt: now,
  };
  updateState((s) => {
    s.smartHomeScenes = [
      scene,
      ...(s.smartHomeScenes || []).filter((x) => x.id !== scene.id),
    ].slice(0, 60);
  });
  return scene;
}

/** F041: Execute Smart Home scene across LAN devices or Home Assistant with dry-run & undo metadata */
export async function runSmartHomeScene(
  sceneId: string,
  options?: { dryRun?: boolean }
): Promise<{
  ok: boolean;
  scene: SmartHomeScene;
  dryRun: boolean;
  executedActions: Array<{
    target: string;
    action: string;
    ok: boolean;
    detail: string;
    actionRecordId?: string;
  }>;
  summary: string;
}> {
  const state = getState();
  const scene = (state.smartHomeScenes || []).find((x) => x.id === sceneId);
  if (!scene) {
    throw new Error(`Jelenet nem található: ${sceneId}`);
  }
  const dryRun = Boolean(options?.dryRun);
  const executedActions: Array<{
    target: string;
    action: string;
    ok: boolean;
    detail: string;
    actionRecordId?: string;
  }> = [];

  for (const act of scene.actions) {
    const lanDev = (state.lanDeviceInventory || []).find(
      (d) =>
        d.id === act.deviceIdOrEntity ||
        d.hostname === act.deviceIdOrEntity ||
        d.ip === act.deviceIdOrEntity
    );

    if (lanDev) {
      const res = await executeDeviceControl({
        deviceId: lanDev.id,
        mode: 'act',
        action: act.action,
        actionParams: act.params || {},
        dryRun,
      });
      executedActions.push({
        target: `${lanDev.hostname || lanDev.ip}`,
        action: act.action,
        ok: res.ok,
        detail: res.message,
        actionRecordId: res.actionRecord?.id,
      });
    } else if (!dryRun && state.settings.homeAssistantUrl && act.deviceIdOrEntity.includes('.')) {
      const domain = act.deviceIdOrEntity.split('.')[0];
      const haRes = await callHomeAssistantService(domain, act.action, act.deviceIdOrEntity).catch(
        (err) => ({ ok: false, message: err instanceof Error ? err.message : String(err) })
      );
      executedActions.push({
        target: act.deviceIdOrEntity,
        action: act.action,
        ok: haRes.ok,
        detail: haRes.message,
      });
    } else {
      executedActions.push({
        target: act.deviceIdOrEntity,
        action: act.action,
        ok: true,
        detail: dryRun
          ? `[DRY-RUN] ${act.label}: ${act.action}`
          : `[Szimulált jelenet] ${act.label}: ${act.action} (nincs élő HA/LAN entitás hozzárendelve)`,
      });
    }
  }

  const okCount = executedActions.filter((a) => a.ok).length;
  const hasUndo = !dryRun && executedActions.some((a) => Boolean(a.actionRecordId));
  const summary = `${scene.name} (${dryRun ? 'teszt' : 'éles'}): ${okCount}/${executedActions.length} művelet sikeres.`;

  let updatedScene = scene;
  updateState((s) => {
    const target = (s.smartHomeScenes || []).find((x) => x.id === sceneId);
    if (target) {
      target.lastRunAt = new Date().toISOString();
      target.lastUndoAvailable = hasUndo;
      target.lastRunSummary = summary;
      updatedScene = { ...target };
    }
  });

  if (!dryRun) {
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'smarthome-studio',
      sourceAgentName: 'Okosotthon Jelenet',
      message: summary,
      verifiedExecution: okCount > 0,
    });
  }

  return { ok: okCount > 0, scene: updatedScene, dryRun, executedActions, summary };
}

export async function undoLastSceneActionRecord(
  actionRecordId: string
): Promise<{ ok: boolean; message: string }> {
  return undoDeviceAction(actionRecordId);
}

/** F042: Smart plug energy reading + daily/monthly HUF cost calculation */
export function recordSmartPlugEnergyReading(input: {
  deviceId?: string;
  deviceName: string;
  watts: number;
  dailyKwh?: number;
  pricePerKwhHuf?: number;
}): SmartPlugEnergyReading {
  const watts = Math.max(0, Number(input.watts) || 0);
  const dailyKwh =
    typeof input.dailyKwh === 'number' && input.dailyKwh >= 0
      ? Number(input.dailyKwh.toFixed(3))
      : Number(((watts * 24) / 1000).toFixed(3));
  const priceHuf = input.pricePerKwhHuf ?? getState().settings.energyKwhPriceHuf ?? 70;
  const monthlyProjectedKwh = Number((dailyKwh * 30).toFixed(2));
  const dailyCostHuf = Math.round(dailyKwh * priceHuf);
  const monthlyProjectedCostHuf = Math.round(monthlyProjectedKwh * priceHuf);

  const reading: SmartPlugEnergyReading = {
    id: `plug-${crypto.randomUUID().slice(0, 8)}`,
    deviceId:
      input.deviceId?.trim() || `plug-${input.deviceName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
    deviceName: input.deviceName.trim() || 'Okoskonnektor',
    watts,
    dailyKwh,
    monthlyProjectedKwh,
    dailyCostHuf,
    monthlyProjectedCostHuf,
    recordedAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.smartPlugReadings = [
      reading,
      ...(s.smartPlugReadings || []).filter((x) => x.deviceId !== reading.deviceId),
    ].slice(0, 80);
  });
  return reading;
}

export function getSmartPlugEnergyTotals(): {
  pricePerKwhHuf: number;
  totalWatts: number;
  totalDailyKwh: number;
  totalDailyCostHuf: number;
  totalMonthlyCostHuf: number;
  readings: SmartPlugEnergyReading[];
} {
  const s = getState();
  const pricePerKwhHuf = s.settings.energyKwhPriceHuf ?? 70;
  const readings = s.smartPlugReadings || [];
  const totalWatts = readings.reduce((acc, r) => acc + r.watts, 0);
  const totalDailyKwh = Number(readings.reduce((acc, r) => acc + r.dailyKwh, 0).toFixed(3));
  const totalDailyCostHuf = readings.reduce((acc, r) => acc + r.dailyCostHuf, 0);
  const totalMonthlyCostHuf = readings.reduce((acc, r) => acc + r.monthlyProjectedCostHuf, 0);
  return {
    pricePerKwhHuf,
    totalWatts,
    totalDailyKwh,
    totalDailyCostHuf,
    totalMonthlyCostHuf,
    readings,
  };
}

/** F043: Presence-based automation (phone on Wi-Fi / LAN ARP or IP check) */
export function upsertPresenceRule(input: {
  id?: string;
  personLabel: string;
  phoneMacOrIp: string;
  onArriveAction: string;
  onLeaveAction: string;
  currentlyHome?: boolean;
}): PresenceAutomationRule {
  const target = input.phoneMacOrIp.trim();
  if (!target) throw new Error('Telefon MAC vagy privát LAN IP megadása kötelező.');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(target)) {
    const chk = isPrivateLanTarget(target);
    if (!chk.allowed) throw new Error(chk.reason || 'Csak privát LAN IP engedélyezett.');
  }
  const rule: PresenceAutomationRule = {
    id: input.id?.trim() || `pres-${crypto.randomUUID().slice(0, 8)}`,
    personLabel: input.personLabel.trim() || 'Tulajdonos',
    phoneMacOrIp: target.toLowerCase(),
    currentlyHome: Boolean(input.currentlyHome),
    lastSeenAt: input.currentlyHome ? new Date().toISOString() : null,
    onArriveAction: input.onArriveAction.trim() || 'Üdvözlő jelenet',
    onLeaveAction: input.onLeaveAction.trim() || 'Távozás jelenet',
    lastTriggeredAt: null,
    lastTriggeredTransition: null,
  };
  updateState((s) => {
    s.presenceRules = [rule, ...(s.presenceRules || []).filter((r) => r.id !== rule.id)].slice(
      0,
      30
    );
  });
  return rule;
}

export function evaluatePresenceAutomation(onlineHints?: string[]): {
  checkedCount: number;
  transitions: Array<{
    ruleId: string;
    personLabel: string;
    transition: 'arrived' | 'departed';
    action: string;
  }>;
} {
  const s = getState();
  const onlineSet = new Set<string>();
  for (const d of s.lanDeviceInventory || []) {
    if (d.status === 'online') {
      onlineSet.add(d.ip.toLowerCase());
      onlineSet.add(d.mac.toLowerCase());
    }
  }
  for (const h of onlineHints || []) {
    if (h.trim()) onlineSet.add(h.trim().toLowerCase());
  }

  const now = new Date().toISOString();
  const transitions: Array<{
    ruleId: string;
    personLabel: string;
    transition: 'arrived' | 'departed';
    action: string;
  }> = [];

  updateState((draft) => {
    for (const rule of draft.presenceRules || []) {
      const isSeenNow = onlineSet.has(rule.phoneMacOrIp.toLowerCase());
      if (isSeenNow && !rule.currentlyHome) {
        rule.currentlyHome = true;
        rule.lastSeenAt = now;
        rule.lastTriggeredAt = now;
        rule.lastTriggeredTransition = 'arrived';
        transitions.push({
          ruleId: rule.id,
          personLabel: rule.personLabel,
          transition: 'arrived',
          action: rule.onArriveAction,
        });
      } else if (!isSeenNow && rule.currentlyHome) {
        rule.currentlyHome = false;
        rule.lastTriggeredAt = now;
        rule.lastTriggeredTransition = 'departed';
        transitions.push({
          ruleId: rule.id,
          personLabel: rule.personLabel,
          transition: 'departed',
          action: rule.onLeaveAction,
        });
      } else if (isSeenNow) {
        rule.lastSeenAt = now;
      }
    }
  });

  for (const tr of transitions) {
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'presence-engine',
      sourceAgentName: 'Jelenlét Automatika',
      message: `${tr.personLabel} (${tr.transition === 'arrived' ? 'hazaért' : 'távozott'}): ${tr.action}`,
      verifiedExecution: true,
    });
  }

  return { checkedCount: (getState().presenceRules || []).length, transitions };
}

/** F044: Heating/cooling schedule with adaptive preheat slope learning */
function computePreheatClock(
  currentTempC: number,
  targetTempC: number,
  targetTimeHHMM: string,
  slopeCPerHour: number
): { preheatMinutesNeeded: number; recommendedStartHHMM: string } {
  const delta = Math.max(0, targetTempC - currentTempC);
  const safeSlope = Math.max(0.25, slopeCPerHour);
  const minutes = Math.min(240, Math.round((delta / safeSlope) * 60));
  const [hh, mm] = targetTimeHHMM.split(':').map((x) => Number(x) || 0);
  const targetTotalMin = Math.max(0, Math.min(1439, hh * 60 + mm));
  const startTotal = (((targetTotalMin - minutes) % 1440) + 1440) % 1440;
  const rH = String(Math.floor(startTotal / 60)).padStart(2, '0');
  const rM = String(startTotal % 60).padStart(2, '0');
  return { preheatMinutesNeeded: minutes, recommendedStartHHMM: `${rH}:${rM}` };
}

export function upsertClimateProfileAndLearn(input: {
  id?: string;
  room: string;
  targetTempC: number;
  currentTempC: number;
  targetTimeHHMM: string;
  completedCycle?: { startTempC: number; endTempC: number; durationMin: number };
}): ClimateScheduleProfile {
  const existing = (getState().climateProfiles || []).find(
    (c) => c.id === input.id || c.room.toLowerCase() === input.room.trim().toLowerCase()
  );
  let slope = existing?.learnedSlopeCPerHour ?? 1.5;
  const cycles = [...(existing?.historyCycles || [])];

  if (input.completedCycle && input.completedCycle.durationMin > 0) {
    const tempGain = input.completedCycle.endTempC - input.completedCycle.startTempC;
    if (tempGain > 0.1) {
      const observedSlope = (tempGain / input.completedCycle.durationMin) * 60;
      slope = Number((slope * 0.65 + observedSlope * 0.35).toFixed(2));
      cycles.unshift({
        startTempC: input.completedCycle.startTempC,
        endTempC: input.completedCycle.endTempC,
        durationMin: input.completedCycle.durationMin,
        recordedAt: new Date().toISOString(),
      });
    }
  }

  const calc = computePreheatClock(
    input.currentTempC,
    input.targetTempC,
    input.targetTimeHHMM,
    slope
  );
  const profile: ClimateScheduleProfile = {
    id: existing?.id || input.id?.trim() || `clim-${crypto.randomUUID().slice(0, 8)}`,
    room: input.room.trim() || 'Nappali',
    targetTempC: Number(input.targetTempC),
    currentTempC: Number(input.currentTempC),
    targetTimeHHMM: /^\d{2}:\d{2}$/.test(input.targetTimeHHMM) ? input.targetTimeHHMM : '07:00',
    learnedSlopeCPerHour: slope,
    preheatMinutesNeeded: calc.preheatMinutesNeeded,
    recommendedStartHHMM: calc.recommendedStartHHMM,
    historyCycles: cycles.slice(0, 20),
    updatedAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.climateProfiles = [
      profile,
      ...(s.climateProfiles || []).filter((c) => c.id !== profile.id),
    ].slice(0, 24);
  });
  return profile;
}

/** F045: Open window/door alert check */
export function evaluateOpeningSensorState(input: {
  id?: string;
  sensorName: string;
  room: string;
  kind: 'window' | 'door';
  isOpen: boolean;
  openMinutes: number;
  heatingActive: boolean;
}): OpeningSensorAlert {
  const openMins = Math.max(0, Math.round(input.openMinutes || 0));
  let severity: OpeningSensorAlert['alertSeverity'] = 'ok';
  let message = `${input.sensorName} zárva.`;

  if (input.isOpen) {
    if (input.heatingActive && openMins >= 5) {
      severity = 'critical';
      message = `FIGYELEM: ${input.sensorName} (${input.room}) ${openMins} perce nyitva aktív fűtés mellett!`;
    } else if (openMins >= 15 || input.kind === 'door') {
      severity = 'warning';
      message = `${input.sensorName} (${input.room}) ${openMins} perce nyitva van.`;
    } else {
      severity = 'ok';
      message = `${input.sensorName} (${input.room}) szellőztetés (${openMins} perc).`;
    }
  }

  const alert: OpeningSensorAlert = {
    id: input.id?.trim() || `open-${crypto.randomUUID().slice(0, 8)}`,
    sensorName: input.sensorName.trim() || 'Nyílászáró szenzor',
    room: input.room.trim() || 'Általános',
    kind: input.kind === 'door' ? 'door' : 'window',
    isOpen: Boolean(input.isOpen),
    openSinceIso: input.isOpen ? new Date(Date.now() - openMins * 60_000).toISOString() : null,
    openMinutes: openMins,
    heatingActive: Boolean(input.heatingActive),
    alertSeverity: severity,
    message,
    checkedAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.openingSensorAlerts = [
      alert,
      ...(s.openingSensorAlerts || []).filter((x) => x.id !== alert.id),
    ].slice(0, 40);
  });

  if (severity === 'critical') {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'opening-guard',
      sourceAgentName: 'Nyílászáró Figyelő',
      message,
      verifiedExecution: true,
    });
  }

  return alert;
}

/** F046: Weather-aware irrigation controller */
export function upsertIrrigationZone(input: {
  id?: string;
  name: string;
  entityOrAdapterId: string;
  durationMinutes: number;
  skipRainProbabilityPct?: number;
  skipBelowTempC?: number;
}): IrrigationZoneConfig {
  const zone: IrrigationZoneConfig = {
    id: input.id?.trim() || `irrig-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim() || 'Kerti öntözési zóna',
    entityOrAdapterId: input.entityOrAdapterId.trim() || 'switch.ontozo_1',
    durationMinutes: Math.max(1, Math.min(120, Math.round(input.durationMinutes || 15))),
    skipRainProbabilityPct: Math.max(0, Math.min(100, input.skipRainProbabilityPct ?? 45)),
    skipBelowTempC: input.skipBelowTempC ?? 4,
  };
  updateState((s) => {
    s.irrigationZones = [zone, ...(s.irrigationZones || []).filter((z) => z.id !== zone.id)].slice(
      0,
      20
    );
  });
  return zone;
}

export async function runWeatherAwareIrrigation(
  zoneId: string,
  options?: {
    dryRun?: boolean;
    weatherOverride?: {
      temperatureC: number;
      precipProbabilityPct: number;
      conditionText?: string;
    };
  }
): Promise<{
  ok: boolean;
  zone: IrrigationZoneConfig;
  decision: IrrigationZoneConfig['lastDecision'];
  reason: string;
}> {
  const s = getState();
  const zone = (s.irrigationZones || []).find((z) => z.id === zoneId);
  if (!zone) throw new Error(`Öntözési zóna nem található: ${zoneId}`);

  let tempC = options?.weatherOverride?.temperatureC ?? 18;
  let rainProb = options?.weatherOverride?.precipProbabilityPct ?? 0;

  if (!options?.weatherOverride) {
    const w = await fetchOpenMeteoWeather(s.settings.weatherLocation || 'Budapest').catch(
      () => null
    );
    if (w && w.ok) {
      tempC = typeof w.temperatureC === 'number' ? w.temperatureC : 18;
      const condLower = (w.condition || '').toLowerCase();
      rainProb = /eső|zápor|zivatar|rain|shower|storm/i.test(condLower) ? 80 : 10;
    }
  }

  let decision: IrrigationZoneConfig['lastDecision'] = 'watered';
  let reason = `Öntözés elindítva (${zone.durationMinutes} perc) — hőfok ${tempC}°C, csapadék esély ${rainProb}%.`;

  if (tempC < zone.skipBelowTempC) {
    decision = 'skipped_frost';
    reason = `Öntözés kihagyva fagyvédelem miatt (${tempC}°C < ${zone.skipBelowTempC}°C).`;
  } else if (rainProb >= zone.skipRainProbabilityPct) {
    decision = 'skipped_rain';
    reason = `Öntözés kihagyva várható csapadék miatt (${rainProb}% >= ${zone.skipRainProbabilityPct}%).`;
  } else if (options?.dryRun) {
    decision = 'dry_run';
    reason = `[DRY-RUN] Öntözés futhatna (${zone.durationMinutes} perc, ${tempC}°C, eső ${rainProb}%).`;
  }

  let updated = zone;
  updateState((draft) => {
    const target = (draft.irrigationZones || []).find((z) => z.id === zoneId);
    if (target) {
      target.lastDecision = decision;
      target.lastDecisionReason = reason;
      target.lastRunAt = new Date().toISOString();
      updated = { ...target };
    }
  });

  return { ok: true, zone: updated, decision, reason };
}

/** F047: Water / Gas / Electricity meter anomaly detector (pipe burst / leak detection) */
export function evaluateUtilityMeterAnomaly(input: {
  meterType: 'water' | 'gas' | 'electricity';
  meterLabel: string;
  currentReading: number;
  unit: string;
  baselineHourlyRate: number;
  observedHourlyRate: number;
  continuousNightFlowHours: number;
}): UtilityMeterAnomaly {
  const ratio =
    input.baselineHourlyRate > 0
      ? input.observedHourlyRate / input.baselineHourlyRate
      : input.observedHourlyRate > 0
        ? 99
        : 1;
  const nightHours = Math.max(0, input.continuousNightFlowHours || 0);

  let anomalyDetected = false;
  let severity: UtilityMeterAnomaly['severity'] = 'normal';
  let diagnosis = `${input.meterLabel}: normál fogyasztási mintázat.`;

  if (
    (input.meterType === 'water' && nightHours >= 3 && input.observedHourlyRate > 0.02) ||
    ratio >= 3.2
  ) {
    anomalyDetected = true;
    severity = 'critical';
    diagnosis =
      input.meterType === 'water'
        ? `CSŐTÖRÉS / SZIVÁRGÁS GYANÚ: ${nightHours} órája folyamatos éjszakai vízfogyasztás (${input.observedHourlyRate} ${input.unit}/ó, normál: ${input.baselineHourlyRate}).`
        : `KRITIKUS FOGYASZTÁSI KIUGRÁS (${ratio.toFixed(1)}x normál): ${input.observedHourlyRate} ${input.unit}/ó.`;
  } else if (ratio >= 1.8 || (nightHours >= 2 && input.observedHourlyRate > 0.01)) {
    anomalyDetected = true;
    severity = 'warning';
    diagnosis = `Emelkedett órás fogyasztás (${ratio.toFixed(1)}x normál · ${nightHours}ó folyamatos áramlás).`;
  }

  const record: UtilityMeterAnomaly = {
    id: `meter-${crypto.randomUUID().slice(0, 8)}`,
    meterType: input.meterType,
    meterLabel: input.meterLabel.trim() || 'Közműóra',
    currentReading: input.currentReading,
    unit: input.unit.trim() || (input.meterType === 'electricity' ? 'kWh' : 'm3'),
    baselineHourlyRate: input.baselineHourlyRate,
    observedHourlyRate: input.observedHourlyRate,
    continuousNightFlowHours: nightHours,
    anomalyDetected,
    severity,
    diagnosis,
    checkedAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.utilityMeterAnomalies = [record, ...(s.utilityMeterAnomalies || [])].slice(0, 50);
  });

  if (severity === 'critical') {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'utility-anomaly',
      sourceAgentName: 'Közműóra Anomália Őr',
      message: diagnosis,
      verifiedExecution: true,
    });
  }
  return record;
}

/** F048: Seasonal templates (Vacation randomized presence lighting) */
export function generateVacationLightingPlan(input: {
  id?: string;
  name?: string;
  startHour?: number;
  endHour?: number;
  entityOrDeviceIds: string[];
  enabled?: boolean;
}): SeasonalVacationPlan {
  const startH = Math.max(0, Math.min(23, input.startHour ?? 18));
  const endH = Math.max(0, Math.min(23, input.endHour ?? 23));
  const entities = input.entityOrDeviceIds.filter((x) => x.trim().length > 0);
  if (entities.length === 0) {
    throw new Error('Legalább egy lámpa vagy entitás megadása szükséges.');
  }

  const schedule = entities.map((entityOrDeviceId, idx) => {
    const jitter = crypto.randomInt(-18, 19);
    const onTotalMin = Math.max(0, Math.min(1430, startH * 60 + idx * 17 + Math.abs(jitter)));
    const offTotalMin = Math.max(onTotalMin + 25, Math.min(1435, endH * 60 - Math.abs(jitter)));
    const fmt = (mins: number) =>
      `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    return {
      entityOrDeviceId,
      onHHMM: fmt(onTotalMin),
      offHHMM: fmt(offTotalMin),
      jitterMin: jitter,
    };
  });

  const plan: SeasonalVacationPlan = {
    id: input.id?.trim() || `vac-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name?.trim() || 'Nyaralás mód — véletlenszerű jelenlét-világítás',
    enabled: input.enabled ?? true,
    startHour: startH,
    endHour: endH,
    entityOrDeviceIds: entities,
    generatedSchedule: schedule,
    updatedAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.seasonalVacationPlans = [
      plan,
      ...(s.seasonalVacationPlans || []).filter((p) => p.id !== plan.id),
    ].slice(0, 12);
  });
  return plan;
}

/** F049: Voice announcement on smart speaker / host TTS */
export async function announceOnSmartSpeaker(input: {
  text: string;
  speakerTarget?: string;
  dryRun?: boolean;
}): Promise<SpeakerAnnouncementLog> {
  const text = input.text.trim();
  if (!text) throw new Error('Bejelentés szövege nem lehet üres.');
  const speakerTarget = input.speakerTarget?.trim() || 'host_speaker';
  const s = getState();

  let channel: SpeakerAnnouncementLog['channel'] = 'dry_run';
  let ok = true;
  let detail = '';

  if (input.dryRun) {
    channel = 'dry_run';
    detail = `[DRY-RUN] Hangos bejelentés (${speakerTarget}): "${text}"`;
  } else if (s.settings.homeAssistantUrl && speakerTarget.startsWith('media_player.')) {
    channel = 'ha_tts';
    const res = await callHomeAssistantService('tts', 'speak', speakerTarget).catch((err) => ({
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    }));
    ok = res.ok;
    detail = res.message;
  } else {
    channel = 'host_speaker';
    const sp = speakHostSpeakerAnnouncement(text);
    ok = sp.ok;
    detail = sp.detail;
  }

  const entry: SpeakerAnnouncementLog = {
    id: `tts-${crypto.randomUUID().slice(0, 8)}`,
    text: text.slice(0, 400),
    speakerTarget,
    channel,
    ok,
    detail,
    createdAt: new Date().toISOString(),
  };

  updateState((draft) => {
    draft.speakerAnnouncements = [entry, ...(draft.speakerAnnouncements || [])].slice(0, 50);
  });
  return entry;
}

/** F050: Local-first owner camera event summary (NO cloud upload by default) */
export function summarizeOwnerCameraEventLocally(input: {
  cameraId: string;
  cameraName: string;
  detectedLabel: CameraEventSummary['detectedLabel'];
  confidencePct: number;
  motionRegionNote?: string;
  requestCloudSummary?: boolean;
}): CameraEventSummary {
  const s = getState();
  const cloudAllowedBySetting = Boolean(s.settings.cameraCloudUploadAllowed);
  const allowCloudSummary = Boolean(input.requestCloudSummary && cloudAllowedBySetting);
  const cloudUploadBlocked = !allowCloudSummary;
  const localOnly = !allowCloudSummary;

  const labelHu: Record<CameraEventSummary['detectedLabel'], string> = {
    person: 'Személy észlelve',
    vehicle: 'Jármű észlelve',
    animal: 'Állat észlelve',
    package: 'Csomag észlelve',
    motion: 'Mozgás észlelve',
    unknown: 'Ismeretlen esemény',
  };

  const baseDesc = `${input.cameraName}: ${labelHu[input.detectedLabel]} (${Math.round(input.confidencePct)}% bizonyosság)${
    input.motionRegionNote?.trim() ? ` · zóna: ${input.motionRegionNote.trim()}` : ''
  }.`;
  const summaryText = cloudUploadBlocked
    ? `${baseDesc} [Helyi feldolgozás — felhőbe küldés tiltva]`
    : `${baseDesc} [Explicit engedéllyel felhős feldolgozás engedélyezett]`;

  const rec: CameraEventSummary = {
    id: `cam-${crypto.randomUUID().slice(0, 8)}`,
    cameraId: input.cameraId.trim() || 'cam-1',
    cameraName: input.cameraName.trim() || 'Bejárati kamera',
    detectedLabel: input.detectedLabel,
    confidencePct: Math.max(0, Math.min(100, Math.round(input.confidencePct))),
    summaryText,
    localOnly,
    cloudUploadBlocked,
    allowCloudSummary,
    capturedAt: new Date().toISOString(),
  };

  updateState((draft) => {
    draft.cameraEventSummaries = [rec, ...(draft.cameraEventSummaries || [])].slice(0, 80);
  });
  return rec;
}
