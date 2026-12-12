import type { CostAndEnergyReport, ProviderId } from '../../shared/types';
import { getState } from '../state/store';
import { collectHardwareMetrics } from './ops';

/**
 * B8: Cost & Energy Monitor
 * Aggregates daily/weekly/monthly AI spend by key, model, and agent, plus real-time CPU load / TDP or smart-plug power estimate.
 */
export function computeCostAndEnergyReport(
  periodDays = 30,
  opts?: { nowMs?: number; cpuLoadPercentOverride?: number }
): CostAndEnergyReport {
  const s = getState();
  const nowMs = opts?.nowMs ?? Date.now();
  const oneDayMs = 86_400_000;
  const sevenDaysMs = 7 * oneDayMs;
  const periodMs = Math.max(1, periodDays) * oneDayMs;

  const logs = s.routedCallLogs || [];
  const agentsMap = new Map(s.agents.map((a) => [a.id, a.name]));

  const keyMap = new Map<
    string,
    { keyId: string; keyLabel: string; provider: ProviderId; spendUsd: number; calls: number }
  >();
  const modelMap = new Map<
    string,
    { modelId: string; provider: ProviderId; spendUsd: number; calls: number; latencySum: number }
  >();
  const agentMap = new Map<
    string,
    { agentId: string; agentName: string; spendUsd: number; calls: number }
  >();

  let dailySpendFromLogs = 0;
  let weeklySpendUsd = 0;
  let totalSpendFromLogs = 0;

  for (const log of logs) {
    const ts = Date.parse(log.timestamp);
    if (Number.isFinite(ts) && nowMs - ts > periodMs) continue;

    const cost = Number(log.costUsd || 0);
    totalSpendFromLogs += cost;
    if (Number.isFinite(ts)) {
      if (nowMs - ts <= oneDayMs) dailySpendFromLogs += cost;
      if (nowMs - ts <= sevenDaysMs) weeklySpendUsd += cost;
    }

    const kId = log.keyId || 'default';
    const kPrev = keyMap.get(kId) || {
      keyId: kId,
      keyLabel: log.keyLabel || kId,
      provider: log.provider,
      spendUsd: 0,
      calls: 0,
    };
    kPrev.spendUsd = Number((kPrev.spendUsd + cost).toFixed(6));
    kPrev.calls += 1;
    keyMap.set(kId, kPrev);

    const mKey = `${log.provider}:${log.modelId}`;
    const mPrev = modelMap.get(mKey) || {
      modelId: log.modelId,
      provider: log.provider,
      spendUsd: 0,
      calls: 0,
      latencySum: 0,
    };
    mPrev.spendUsd = Number((mPrev.spendUsd + cost).toFixed(6));
    mPrev.calls += 1;
    mPrev.latencySum += Number(log.latencyMs || 0);
    modelMap.set(mKey, mPrev);

    const aId = log.agentId || 'system';
    const aPrev = agentMap.get(aId) || {
      agentId: aId,
      agentName: agentsMap.get(aId) || (aId === 'system' ? 'Rendszer / Közvetlen' : aId),
      spendUsd: 0,
      calls: 0,
    };
    aPrev.spendUsd = Number((aPrev.spendUsd + cost).toFixed(6));
    aPrev.calls += 1;
    agentMap.set(aId, aPrev);
  }

  const providerTotals = Object.values(s.gatewayAnalytics?.spendByProvider || {}).reduce(
    (sum, v) => sum + (Number(v) || 0),
    0
  );
  const dailySpendUsd = Number(
    Math.max(s.settings.dailySpendUsd || 0, dailySpendFromLogs).toFixed(4)
  );
  const totalSpendUsd = Number(
    Math.max(totalSpendFromLogs, providerTotals, dailySpendUsd).toFixed(4)
  );
  const weeklyEffective = Number(Math.max(weeklySpendUsd, dailySpendUsd).toFixed(4));
  const monthlyProjectedSpendUsd = Number((dailySpendUsd * 30).toFixed(2));

  const dailyBudgetLimitUsd = Number(s.settings.dailyCostLimitUsd || 5);
  const ratio = dailyBudgetLimitUsd > 0 ? dailySpendUsd / dailyBudgetLimitUsd : 0;
  const budgetWarningActive = Boolean(s.settings.dailyCostLimitEnabled && ratio >= 0.8);
  const budgetWarningMessage = budgetWarningActive
    ? `Költség figyelmeztetés: a napi AI költés ($${dailySpendUsd.toFixed(4)}) elérte a limit ${Math.round(ratio * 100)}%-át ($${dailyBudgetLimitUsd.toFixed(2)}).`
    : undefined;

  // Energy estimation (CPU load + host TDP, or live smart-plug reading if recorded in device action history)
  const hw = collectHardwareMetrics();
  const cpuLoad = opts?.cpuLoadPercentOverride ?? hw.cpuLoadPercent;
  const hostTdpWatts = Math.max(2, Number(s.settings.hostTdpWatts || 15));
  const electricityPricePerKwh = Math.max(0, Number(s.settings.electricityPricePerKwh ?? 0.12));
  const currency = s.settings.electricityCurrency || 'USD';

  let sensorSource: 'estimated_cpu_tdp' | 'smart_plug_sensor' = 'estimated_cpu_tdp';
  let estimatedWatts = Number(
    (hostTdpWatts * (0.28 + 0.72 * (Math.min(100, Math.max(0, cpuLoad)) / 100))).toFixed(2)
  );

  const smartPlugDevice = (s.lanDeviceInventory || []).find(
    (d) => d.adapterType === 'shelly_tasmota' || d.adapterType === 'home_assistant'
  );
  if (smartPlugDevice) {
    const latestAct = (s.deviceActionHistory || []).find((a) => a.deviceId === smartPlugDevice.id);
    const wattMatch = latestAct?.resultSummary?.match(/(\d+(?:\.\d+)?)\s*(?:w|watt)/i);
    if (wattMatch) {
      const parsedW = Number(wattMatch[1]);
      if (Number.isFinite(parsedW) && parsedW > 0 && parsedW < 5000) {
        estimatedWatts = parsedW;
        sensorSource = 'smart_plug_sensor';
      }
    }
  }

  const dailyKwh = Number(((estimatedWatts * 24) / 1000).toFixed(3));
  const monthlyKwh = Number((dailyKwh * 30).toFixed(2));
  const monthlyEnergyCost = Number((monthlyKwh * electricityPricePerKwh).toFixed(2));

  const spendByKey = Array.from(keyMap.values()).sort(
    (a, b) => b.spendUsd - a.spendUsd || b.calls - a.calls
  );
  const spendByModel = Array.from(modelMap.values())
    .map((m) => ({
      modelId: m.modelId,
      provider: m.provider,
      spendUsd: m.spendUsd,
      calls: m.calls,
      avgLatencyMs: m.calls > 0 ? Math.round(m.latencySum / m.calls) : 0,
    }))
    .sort((a, b) => b.spendUsd - a.spendUsd || b.calls - a.calls);
  const spendByAgent = Array.from(agentMap.values()).sort(
    (a, b) => b.spendUsd - a.spendUsd || b.calls - a.calls
  );

  const optimizations: string[] = [];
  if (budgetWarningActive && budgetWarningMessage) {
    optimizations.push(budgetWarningMessage);
  }
  const expensiveModel = spendByModel.find((m) => m.provider !== 'ollama' && m.spendUsd > 0.05);
  if (expensiveModel) {
    optimizations.push(
      `Költségcsökkentési tipp: A(z) ${expensiveModel.modelId} eddig $${expensiveModel.spendUsd.toFixed(4)} kiadást generált — egyszerű feladatoknál használd az ingyenes helyi Ollama modellt vagy a 'fast' profilt.`
    );
  }
  if (!s.settings.responseCacheEnabled) {
    optimizations.push(
      'Kapcsold be az LRU válasz-gyorsítótárat (responseCacheEnabled) az ismétlődő LLM kérések megspórolásához.'
    );
  }
  if (estimatedWatts > hostTdpWatts * 0.85) {
    optimizations.push(
      `Magas energiafelvétel (${estimatedWatts} W, CPU ${cpuLoad}%): csökkentsd a háttér Ollama párhuzamosságot (numParallel=1) vagy rövidítsd a keepAlive időt.`
    );
  }
  if (optimizations.length === 0) {
    optimizations.push('A költség- és energiafelhasználás optimális tartományban van.');
  }

  return {
    generatedAt: new Date(nowMs).toISOString(),
    periodDays,
    totalSpendUsd,
    dailySpendUsd,
    weeklySpendUsd: weeklyEffective,
    monthlyProjectedSpendUsd,
    dailyBudgetLimitUsd,
    budgetWarningActive,
    budgetWarningMessage,
    spendByKey,
    spendByModel,
    spendByAgent,
    energy: {
      estimatedWatts,
      sensorSource,
      hostTdpWatts,
      electricityPricePerKwh,
      currency,
      dailyKwh,
      monthlyKwh,
      monthlyEnergyCost,
    },
    optimizations,
  };
}
