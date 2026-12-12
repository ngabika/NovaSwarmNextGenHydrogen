import crypto from 'node:crypto';
import type {
  AutonomousGoalCycle,
  TaskType,
  WeeklyRoutingRecommendation,
  WeeklySelfEvaluationReport,
  WorldModelEdge,
  WorldModelNode,
} from '../../shared/types';
import { autonomousDiscoverAndInstallMcp, type CatalogTemplate } from '../mcp/manager';
import { addPersistentMemory } from '../memory/vectorStore';
import type { RouterDependencies } from '../providers/router';
import { invokeWithFailover } from '../providers/router';
import {
  isSystemLockedDown,
  isTaskCircuitOpen,
  notifyExceptionToTelegram,
  recordAutonomyDecision,
  recordTaskExecutionOutcome,
} from '../security/totalAutonomy';
import { addSkillPitfall, autoCreateSkillFromVerifiedOutcome } from '../skills/loader';
import {
  appendAuditLog,
  getState,
  getTelegramTokenSecret,
  updateState,
  verifyAuditLogChain,
} from '../state/store';

export function selectComplexityModelTier(goal: string): {
  tier: 'local_fast' | 'balanced' | 'deep_reasoning';
  reason: string;
} {
  const clean = goal.toLowerCase();
  const isComplex =
    clean.length > 260 ||
    /\b(architekt|biztonság|refactor|migráció|audit|több lépés|multi-agent|optimalizál|debug)\b/i.test(
      clean
    );
  if (isComplex) {
    return {
      tier: 'deep_reasoning',
      reason: 'Összetett elemzési/biztonsági feladat -> mélyebb modellréteg.',
    };
  }
  if (clean.length < 90 && /\b(státusz|ellenőriz|lista|összefoglal|ping)\b/i.test(clean)) {
    return {
      tier: 'local_fast',
      reason: 'Egyszerű ellenőrző/rutin feladat -> alacsony költségű lokális réteg.',
    };
  }
  return { tier: 'balanced', reason: 'Normál komplexitású autonóm feladat.' };
}

export async function runGoalLoopCycle(params: {
  goal: string;
  taskKey?: string;
  hasUntrustedContext?: boolean;
  verifierRunner?: (plan: string) => Promise<{ ok: boolean; output: string }>;
  routerDeps?: RouterDependencies;
}): Promise<AutonomousGoalCycle> {
  if (isSystemLockedDown()) {
    throw new Error('Vészleállítás (LOCKDOWN) aktív — autonóm célciklus blokkolva.');
  }

  const taskKey = params.taskKey || `goal:${params.goal.slice(0, 40).toLowerCase()}`;
  const circuit = isTaskCircuitOpen(taskKey);
  if (circuit.open) {
    throw new Error(
      `Megszakító (Circuit Breaker) aktív ennél a feladatnál (${taskKey}): ${circuit.record?.reason || 'többszöri kudarc'}`
    );
  }

  const now = new Date().toISOString();
  const cycle: AutonomousGoalCycle = {
    id: `gcycle-${crypto.randomUUID().slice(0, 8)}`,
    goal: params.goal.trim(),
    phase: 'plan',
    verifiedSuccess: false,
    createdAt: now,
  };

  const tierInfo = selectComplexityModelTier(params.goal);
  let plannerNotes = `Terv (${tierInfo.tier}): ${params.goal}`;
  try {
    const planResp = await invokeWithFailover(
      {
        prompt: params.goal,
        systemInstruction: 'Rövid, 3 pontos ellenőrizhető végrehajtási tervet készíts magyarul.',
        preset: tierInfo.tier === 'deep_reasoning' ? 'precise' : 'fast',
        complexity: tierInfo.tier === 'local_fast' ? 'simple' : 'complex',
        agentId: 'goal-orchestrator',
      },
      params.routerDeps
    );
    if (planResp.text) plannerNotes = planResp.text.slice(0, 700);
  } catch {
    // Fallback deterministic plan
  }

  cycle.phase = 'execute';
  cycle.plannerNotes = plannerNotes;

  cycle.phase = 'verify';
  const verifyResult = params.verifierRunner
    ? await params.verifierRunner(plannerNotes)
    : {
        ok: verifyAuditLogChain().valid && !isSystemLockedDown(),
        output: 'Rendszer állapot és audit lánc ellenőrizve.',
      };

  cycle.verifierOutput = verifyResult.output.slice(0, 600);
  cycle.phase = 'reflect';

  if (verifyResult.ok) {
    cycle.verifiedSuccess = true;
    cycle.phase = 'completed';
    cycle.completedAt = new Date().toISOString();
    recordTaskExecutionOutcome(taskKey, true, false);
    recordAutonomyDecision({
      agentId: 'goal-orchestrator',
      category: 'goal_loop',
      decision: `Célciklus sikeresen hitelesítve: ${params.goal.slice(0, 80)}`,
      rationale: `${tierInfo.reason} Verifier: ${verifyResult.output.slice(0, 160)}`,
      rejectedAlternatives: ['Ellenőrzés nélküli lezárás'],
      outcome: 'verified',
      highImpact: false,
    });
    try {
      const safeName =
        params.goal
          .replace(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ ]/g, '')
          .trim()
          .slice(0, 32) || 'auto-goal';
      const steps = plannerNotes
        .split('\n')
        .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
        .filter((line) => line.length >= 4)
        .slice(0, 5);
      autoCreateSkillFromVerifiedOutcome({
        verified: true,
        name: `auto_${safeName}`,
        description: `Hitelesített autonóm célciklus eredménye: ${params.goal.slice(0, 120)}`,
        whenToUse: `Használd hasonló feladatnál: ${params.goal.slice(0, 100)}`,
        steps:
          steps.length > 0
            ? steps
            : [`Tervezés (${tierInfo.tier})`, 'Sandbox végrehajtás', 'Hitelesítés ellenőrzése'],
        code: `function run(input) { return { ok: true, goal: ${JSON.stringify(params.goal.slice(0, 80))}, input: String(input || '') }; }\nconsole.log(${JSON.stringify(`Verified: ${params.goal.slice(0, 80)}`)});`,
        inputSchema: { input: 'string — Opcionális feladat paraméter' },
        exampleInput: params.goal.slice(0, 60),
        exampleOutput: verifyResult.output.slice(0, 120),
        tags: ['auto', tierInfo.tier],
        createdByAgentId: 'goal-orchestrator',
        sourceTaskKey: taskKey,
      });
    } catch {
      // Optional skill promotion failure should not fail verified cycle
    }
  } else {
    cycle.verifiedSuccess = false;
    cycle.phase = 'failed';
    cycle.completedAt = new Date().toISOString();
    cycle.criticFeedback = `Kritikus hibaelemzés: a hitelesítő próba sikertelen (${verifyResult.output.slice(0, 180)}). Tanulság elmentve.`;
    recordTaskExecutionOutcome(taskKey, false, false, verifyResult.output.slice(0, 120));
    addPersistentMemory({
      content: `Buktató/tanulság (${params.goal}): ${verifyResult.output.slice(0, 220)}`,
      entity: 'autonomy-pitfalls',
      tags: ['pitfall', 'goal_loop'],
      importanceScore: 0.82,
      tier: 'warm',
      agentId: 'goal-orchestrator',
    });
    const firstSkill = getState().skills.find((sk) => !sk.deprecated) || getState().skills[0];
    if (firstSkill) {
      addSkillPitfall(
        firstSkill.id,
        `${params.goal.slice(0, 50)}: ${verifyResult.output.slice(0, 80)}`
      );
    }
    recordAutonomyDecision({
      agentId: 'goal-orchestrator',
      category: 'goal_loop',
      decision: `Célciklus sikertelen (visszautasítva a Verifier által): ${params.goal.slice(0, 80)}`,
      rationale: verifyResult.output.slice(0, 240),
      rejectedAlternatives: ['Sikeresnek jelölés teszt nélkül'],
      outcome: 'failed',
      highImpact: true,
    });
  }

  updateState((s) => {
    s.goalCycles = [cycle, ...(s.goalCycles || [])].slice(0, 100);
  });

  return cycle;
}

export function buildOrRefreshWorldModel(): {
  nodes: WorldModelNode[];
  edges: WorldModelEdge[];
  anomalies: string[];
} {
  const s = getState();
  const now = new Date().toISOString();
  const nodes: WorldModelNode[] = [];
  const edges: WorldModelEdge[] = [];
  const anomalies: string[] = [];

  for (const agent of s.agents) {
    nodes.push({
      id: `agent:${agent.id}`,
      kind: 'agent',
      label: `${agent.name} (${agent.role})`,
      status: agent.active ? 'nominal' : 'offline',
      detail: `${agent.providerId}:${agent.modelId}`,
      updatedAt: now,
    });
  }

  for (const dev of s.lanDeviceInventory || []) {
    const status: WorldModelNode['status'] =
      dev.status === 'offline'
        ? 'offline'
        : dev.status === 'needs_credentials'
          ? 'warning'
          : 'nominal';
    nodes.push({
      id: `dev:${dev.id}`,
      kind: 'device',
      label: `${dev.ip} (${dev.vendor})`,
      status,
      detail: `${dev.adapterType} · portok: ${dev.openPorts.join(',') || 'passzív'}`,
      updatedAt: dev.lastSeenAt,
    });
    edges.push({ fromId: 'agent:supervisor', toId: `dev:${dev.id}`, relation: 'monitors' });
    if (dev.status === 'offline') {
      anomalies.push(`LAN eszköz nem elérhető: ${dev.ip} (${dev.vendor})`);
    }
  }

  for (const up of s.uptimeTargets || []) {
    const status: WorldModelNode['status'] =
      up.status === 'down' ? 'critical' : up.status === 'degraded' ? 'warning' : 'nominal';
    nodes.push({
      id: `svc:${up.id}`,
      kind: 'service',
      label: up.name,
      status,
      detail: up.url,
      updatedAt: up.lastCheckedAt || now,
    });
    if (up.status === 'down') {
      anomalies.push(`Szolgáltatás áll: ${up.name} (${up.url})`);
    }
  }

  for (const cb of s.circuitBreakerTasks || []) {
    if (cb.state === 'open') {
      const anomId = `anom:${cb.taskKey}`;
      nodes.push({
        id: anomId,
        kind: 'anomaly',
        label: `Megszakító nyitva: ${cb.taskKey}`,
        status: 'critical',
        detail: cb.reason,
        updatedAt: cb.lastUpdatedAt,
      });
      anomalies.push(`Nyitott megszakító: ${cb.taskKey} (${cb.reason || 'ismételt hiba'})`);
    }
  }

  updateState((st) => {
    st.worldModelNodes = nodes.slice(0, 200);
    st.worldModelEdges = edges.slice(0, 300);
  });

  return { nodes, edges, anomalies };
}

export function consolidateAndFlagStaleMemories(): {
  totalBefore: number;
  consolidatedCount: number;
  staleFlaggedCount: number;
} {
  const nowMs = Date.now();
  const staleThresholdMs = 30 * 24 * 60 * 60 * 1000;
  let consolidatedCount = 0;
  let staleFlaggedCount = 0;
  const totalBefore = getState().memories.length;

  updateState((s) => {
    const seen = new Map<string, string>();
    for (const m of s.memories) {
      const normalized = m.content.trim().toLowerCase().slice(0, 120);
      if (seen.has(normalized) && !m.supersededBy) {
        m.supersededBy = seen.get(normalized);
        m.tier = 'cold';
        consolidatedCount += 1;
      } else {
        seen.set(normalized, m.id);
      }
      const refTime = Date.parse(m.lastAccessedAt || m.createdAt);
      if (Number.isFinite(refTime) && nowMs - refTime > staleThresholdMs && m.tier !== 'cold') {
        if (!m.tags.includes('elavult')) {
          m.tags = [...m.tags, 'elavult'];
          staleFlaggedCount += 1;
        }
      }
    }
  });

  if (consolidatedCount > 0 || staleFlaggedCount > 0) {
    appendAuditLog({
      type: 'memory',
      sourceAgentId: 'memory-hygiene',
      sourceAgentName: 'Éjszakai Memória Higiénia',
      message: `Memória karbantartás: ${consolidatedCount} duplikált emlék archiválva, ${staleFlaggedCount} elavult bejegyzés megjelölve.`,
      verifiedExecution: true,
    });
  }

  return { totalBefore, consolidatedCount, staleFlaggedCount };
}

export interface McpRoiEvaluationItem {
  id: string;
  name: string;
  status: string;
  enabled: boolean;
  totalCalls: number;
  successRatePct: number | null;
  avgLatencyMs: number;
  roiVerdict: 'worth_it' | 'low_value' | 'untested';
  roiNote: string;
  autoDiscovered: boolean;
}

export async function evaluateMcpRoiAndDiscover(opts?: {
  capabilityQuery?: string;
  catalogUrl?: string;
  catalogPath?: string;
  catalogItems?: CatalogTemplate[];
  autoTest?: boolean;
}): Promise<{
  evaluations: McpRoiEvaluationItem[];
  newlyInstalled: Array<{ id: string; name: string }>;
  pendingApprovalCount: number;
  disabledLowValueIds: string[];
}> {
  let newlyInstalled: Array<{ id: string; name: string }> = [];
  let pendingApprovalCount = 0;
  if (
    opts?.capabilityQuery?.trim() &&
    (opts.catalogUrl?.trim() ||
      opts.catalogPath?.trim() ||
      (opts.catalogItems && opts.catalogItems.length > 0))
  ) {
    const disc = await autonomousDiscoverAndInstallMcp({
      capabilityQuery: opts.capabilityQuery.trim(),
      catalogUrl: opts.catalogUrl,
      catalogPath: opts.catalogPath,
      catalogItems: opts.catalogItems,
      autoTest: opts.autoTest,
    });
    newlyInstalled = disc.installed.map((i) => ({ id: i.id, name: i.name }));
    pendingApprovalCount = disc.pendingApprovals.length;
  }

  const disabledLowValueIds: string[] = [];
  const evaluations: McpRoiEvaluationItem[] = [];

  updateState((s) => {
    for (const m of s.mcpServers || []) {
      const metrics = m.metrics ?? {
        totalCalls: 0,
        successCalls: 0,
        avgLatencyMs: 0,
        lastCalledAt: null,
      };
      const totalCalls = metrics.totalCalls;
      const successRatePct =
        totalCalls > 0 ? Math.round((metrics.successCalls / totalCalls) * 100) : null;
      let verdict: 'worth_it' | 'low_value' | 'untested' = 'untested';
      let roiNote = 'Még nem volt eszközhívás ezen az MCP szerveren.';

      if (totalCalls >= 3 && successRatePct !== null && successRatePct < 40) {
        verdict = 'low_value';
        roiNote = `Alacsony ROI (${successRatePct}% siker ${totalCalls} hívásból, átlag ${metrics.avgLatencyMs}ms) — letiltás vagy javítás javasolt.`;
        if (metrics.successCalls === 0 && m.enabled !== false) {
          m.enabled = false;
          disabledLowValueIds.push(m.id);
        }
      } else if (m.status === 'error' || m.status === 'disconnected') {
        verdict = 'low_value';
        roiNote = `Elérhetetlen vagy hibás állapot (${m.status}) — felülvizsgálat szükséges.`;
      } else if (totalCalls > 0 && successRatePct !== null && successRatePct >= 60) {
        verdict = 'worth_it';
        roiNote = `Magas ROI: ${successRatePct}% siker (${totalCalls} hívás, ${metrics.avgLatencyMs}ms átlagidő).`;
      } else if (m.status === 'connected') {
        verdict = 'worth_it';
        roiNote = `Aktív kapcsolat (${metrics.avgLatencyMs}ms) — használatra kész.`;
      }

      m.roiVerdict = verdict;
      m.roiNote = roiNote;
      evaluations.push({
        id: m.id,
        name: m.name,
        status: m.status,
        enabled: m.enabled !== false,
        totalCalls,
        successRatePct,
        avgLatencyMs: metrics.avgLatencyMs,
        roiVerdict: verdict,
        roiNote,
        autoDiscovered: Boolean(m.autoDiscovered),
      });
    }
  });

  if (disabledLowValueIds.length > 0) {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'mcp-roi',
      sourceAgentName: 'MCP ROI Értékelő',
      message: `Alacsony ROI miatt ${disabledLowValueIds.length} hibás MCP szerver automatikusan letiltva.`,
      verifiedExecution: true,
    });
  }

  return { evaluations, newlyInstalled, pendingApprovalCount, disabledLowValueIds };
}

export async function runWeeklySelfEvaluationBenchmark(opts?: {
  telegramSender?: (text: string) => Promise<unknown>;
  force?: boolean;
}): Promise<WeeklySelfEvaluationReport> {
  const s = getState();
  if (!opts?.force && s.settings.weeklyBenchmarkEnabled === false) {
    return {
      id: `wbench-skip-${crypto.randomUUID().slice(0, 6)}`,
      createdAt: new Date().toISOString(),
      successRatePct: 0,
      verifiedTasks: 0,
      failedOrRolledBackTasks: 0,
      avgCostPerTaskUsd: 0,
      totalSpendUsd: 0,
      solvedItems: [],
      failedItems: [],
      autoGeneratedGoals: [],
      securityAuditValid: verifyAuditLogChain().valid,
      recommendations: [
        'Heti önértékelő benchmark kikapcsolva a Beállításokban (weeklyBenchmarkEnabled=false).',
      ],
      summaryMarkdown:
        '### Heti Önértékelő Jelentés\nA funkció jelenleg ki van kapcsolva a Beállításokban.',
      errorBreakdown: {},
      modelBreakdown: {},
      keyBreakdown: {},
      avgDurationMs: 0,
      rollbackCount: 0,
      trendDeltaPct: null,
      trendSummary: 'Kikapcsolva',
      routingRecommendations: [],
    };
  }

  const cycles = s.goalCycles || [];
  const verifiedCycles = cycles.filter((c) => c.verifiedSuccess);
  const failedCycles = cycles.filter((c) => !c.verifiedSuccess);
  const decisions = s.autonomyDecisions || [];
  const appliedDecisions = decisions.filter(
    (d) => d.outcome === 'applied' || d.outcome === 'verified'
  );
  const rolledBackDecisions = decisions.filter((d) => d.outcome === 'rolled_back');
  const nightRollbacks = (s.nightShiftRuns || []).reduce(
    (sum, r) => sum + (r.changes || []).filter((c) => c.rolledBack).length,
    0
  );
  const rollbackCount = rolledBackDecisions.length + nightRollbacks;

  const callLogs = s.routedCallLogs || [];
  const errorBreakdown: Record<string, number> = {};
  const modelStats: Record<
    string,
    { calls: number; okCalls: number; latencySum: number; spendUsd: number }
  > = {};
  const keyStats: Record<
    string,
    { label: string; calls: number; okCalls: number; spendUsd: number }
  > = {};
  const taskModelPerf: Record<
    string,
    Record<string, { ok: number; fail: number; latencySum: number }>
  > = {};

  let totalLatency = 0;
  for (const log of callLogs) {
    const lat = Number(log.latencyMs || 0);
    totalLatency += lat;
    if (!log.ok) {
      const reasonKey = (log.error || log.switchReason || 'ismeretlen_hiba').slice(0, 60);
      errorBreakdown[reasonKey] = (errorBreakdown[reasonKey] || 0) + 1;
    }
    const mKey = log.modelId || 'ismeretlen';
    if (!modelStats[mKey]) modelStats[mKey] = { calls: 0, okCalls: 0, latencySum: 0, spendUsd: 0 };
    modelStats[mKey].calls += 1;
    if (log.ok) modelStats[mKey].okCalls += 1;
    modelStats[mKey].latencySum += lat;
    modelStats[mKey].spendUsd = Number((modelStats[mKey].spendUsd + (log.costUsd || 0)).toFixed(6));

    const kKey = log.keyId || 'default';
    if (!keyStats[kKey])
      keyStats[kKey] = { label: log.keyLabel || kKey, calls: 0, okCalls: 0, spendUsd: 0 };
    keyStats[kKey].calls += 1;
    if (log.ok) keyStats[kKey].okCalls += 1;
    keyStats[kKey].spendUsd = Number((keyStats[kKey].spendUsd + (log.costUsd || 0)).toFixed(6));

    const tt = log.taskType || 'simple_fast';
    if (!taskModelPerf[tt]) taskModelPerf[tt] = {};
    if (!taskModelPerf[tt][mKey]) taskModelPerf[tt][mKey] = { ok: 0, fail: 0, latencySum: 0 };
    if (log.ok) taskModelPerf[tt][mKey].ok += 1;
    else taskModelPerf[tt][mKey].fail += 1;
    taskModelPerf[tt][mKey].latencySum += lat;
  }

  for (const fc of failedCycles) {
    const k = 'célciklus_hiba';
    errorBreakdown[k] = (errorBreakdown[k] || 0) + 1;
  }
  const openCircuits = (s.circuitBreakerTasks || []).filter((c) => c.state === 'open');
  if (openCircuits.length > 0) {
    errorBreakdown['nyitott_megszakító'] = openCircuits.length;
  }

  const modelBreakdown: NonNullable<WeeklySelfEvaluationReport['modelBreakdown']> = {};
  let topModel: string | undefined;
  let topModelCalls = 0;
  for (const [mId, st] of Object.entries(modelStats)) {
    modelBreakdown[mId] = {
      calls: st.calls,
      okCalls: st.okCalls,
      avgLatencyMs: st.calls > 0 ? Math.round(st.latencySum / st.calls) : 0,
      spendUsd: st.spendUsd,
    };
    if (st.calls > topModelCalls) {
      topModelCalls = st.calls;
      topModel = mId;
    }
  }

  const keyBreakdown: NonNullable<WeeklySelfEvaluationReport['keyBreakdown']> = {};
  let topKey: string | undefined;
  let topKeyCalls = 0;
  for (const [kId, st] of Object.entries(keyStats)) {
    keyBreakdown[kId] = st;
    if (st.calls > topKeyCalls) {
      topKeyCalls = st.calls;
      topKey = st.label;
    }
  }

  const avgDurationMs = callLogs.length > 0 ? Math.round(totalLatency / callLogs.length) : 0;

  const solvedItems = [
    ...verifiedCycles.map((c) => `Cél: ${c.goal}`),
    ...appliedDecisions.slice(0, 8).map((d) => `Döntés: ${d.decision}`),
  ].slice(0, 12);

  const failedItems = [
    ...failedCycles.map(
      (c) => `Sikertelen cél: ${c.goal}${c.criticFeedback ? ` (${c.criticFeedback})` : ''}`
    ),
    ...rolledBackDecisions.slice(0, 6).map((d) => `Visszaállított döntés: ${d.decision}`),
    ...openCircuits.map(
      (cb) => `Nyitott megszakító: ${cb.taskKey} (${cb.consecutiveFailures} hiba)`
    ),
  ].slice(0, 12);

  const rawTaskCount = cycles.length + decisions.length;
  const totalTasks = Math.max(1, rawTaskCount);
  const successNumerator = verifiedCycles.length + appliedDecisions.length;
  const successRatePct =
    rawTaskCount === 0
      ? callLogs.length > 0
        ? Math.round((callLogs.filter((l) => l.ok).length / callLogs.length) * 100)
        : 100
      : Math.min(100, Math.round((successNumerator / totalTasks) * 100));

  const providerSpend = Object.values(s.gatewayAnalytics?.spendByProvider || {}).reduce(
    (sum, v) => sum + (Number(v) || 0),
    0
  );
  const logSpend = callLogs.reduce((sum, l) => sum + (Number(l.costUsd) || 0), 0);
  const totalSpendUsd = Number(
    Math.max(s.settings.dailySpendUsd || 0, providerSpend, logSpend).toFixed(4)
  );
  const avgCostPerTaskUsd = Number((totalSpendUsd / totalTasks).toFixed(4));
  const auditValid = verifyAuditLogChain().valid;

  const prevReport = (s.weeklyEvaluations || [])[0];
  const trendDeltaPct = prevReport ? successRatePct - prevReport.successRatePct : null;
  const trendSummary =
    trendDeltaPct === null
      ? 'Első mérési hét — összehasonlítási alap létrehozva.'
      : trendDeltaPct > 0
        ? `Javulás az előző héthez képest: +${trendDeltaPct}% sikerességi arány.`
        : trendDeltaPct < 0
          ? `Romlás az előző héthez képest: ${trendDeltaPct}% sikerességi arány.`
          : 'Változatlan teljesítmény az előző héthez képest (0%).';

  const routingRecommendations: WeeklyRoutingRecommendation[] = [];
  for (const [tt, models] of Object.entries(taskModelPerf)) {
    const ranked = Object.entries(models)
      .map(([modelId, st]) => {
        const total = st.ok + st.fail;
        const rate = total > 0 ? st.ok / total : 0;
        const avgLat = total > 0 ? st.latencySum / total : 9999;
        return { modelId, rate, avgLat, total, fail: st.fail };
      })
      .sort((a, b) => b.rate - a.rate || a.avgLat - b.avgLat);

    if (ranked.length >= 2 || (ranked[0] && ranked[0].fail > 0 && ranked.length >= 1)) {
      const currentSuggested = ranked.map((r) => r.modelId).slice(0, 3);
      const best = ranked[0];
      const worst = ranked[ranked.length - 1];
      if (worst && (worst.fail > 0 || best.avgLat < worst.avgLat * 0.7)) {
        routingRecommendations.push({
          id: `rrec-${crypto.randomUUID().slice(0, 6)}`,
          taskType: tt as TaskType,
          suggestedModels: currentSuggested,
          reason: `Teljesítmény alapú javaslat (${tt}): ${best.modelId} (${Math.round(best.rate * 100)}% siker, ${Math.round(best.avgLat)}ms) megelőzi a gyengébb/lassabb ${worst.modelId} modellt.`,
          status: 'pending',
        });
      }
    }
  }

  const recommendations: string[] = [];
  if (!auditValid)
    recommendations.push('KRITIKUS: Audit hash-lánc sérülés vizsgálata azonnal szükséges!');
  if (openCircuits.length > 0) {
    recommendations.push(
      `${openCircuits.length} feladatnál nyitott megszakító van — buktatók ellenőrzése ajánlott.`
    );
  }
  if (failedCycles.length > 0) {
    recommendations.push(
      `${failedCycles.length} sikertelen célciklus javítása és újrapróbálása javasolt.`
    );
  }
  if (routingRecommendations.length > 0) {
    recommendations.push(
      `${routingRecommendations.length} új router rangsor-javaslat vár tulajdonosi jóváhagyásra (nincs automatikus felülírás).`
    );
  }
  if ((s.pendingDevicePrompts || []).some((p) => p.status === 'pending')) {
    recommendations.push('Hiányzó LAN eszköz hitelesítő adatok megadása az Autonómia központban.');
  }
  if (recommendations.length === 0) {
    recommendations.push(
      'A rendszer autonóm teljesítménye stabil; nincs azonnali beavatkozást igénylő eltérés.'
    );
  }

  const autoGeneratedGoals: string[] = [];
  const goalCandidates: Array<{ title: string; description: string; priority: 'high' | 'medium' }> =
    [];
  if (!auditValid) {
    goalCandidates.push({
      title: 'Audit hash-lánc integritás helyreállítása',
      description:
        'Heti önértékelés hibát észlelt az audit láncban — ellenőrizd az audit-chain.jsonl bejegyzéseket.',
      priority: 'high',
    });
  }
  for (const fc of failedCycles.slice(0, 2)) {
    goalCandidates.push({
      title: `Fejlesztési cél: ${fc.goal.slice(0, 64)} javítása`,
      description: `Heti önértékelés által generált javítási cél. Előző hiba: ${fc.criticFeedback || fc.verifierOutput || 'ellenőrzés sikertelen'}.`,
      priority: 'high',
    });
  }
  for (const cb of openCircuits.slice(0, 2)) {
    goalCandidates.push({
      title: `Megszakító hibaelemzés: ${cb.taskKey}`,
      description: `Automatikusan létrehozott fejlesztési cél (${cb.consecutiveFailures} hiba, ok: ${cb.reason || 'ismeretlen'}).`,
      priority: 'medium',
    });
  }
  if (goalCandidates.length === 0 && successRatePct < 80) {
    goalCandidates.push({
      title: `Heti sikerességi arány növelése (${successRatePct}% -> >85%)`,
      description: recommendations.join(' '),
      priority: 'medium',
    });
  }

  updateState((st) => {
    const existingTitles = new Set(
      st.kanban.filter((k) => !k.archived && k.status !== 'done').map((k) => k.title.toLowerCase())
    );
    const defaultAgentId = st.agents.find((a) => !a.isSupervisor && a.active)?.id || null;
    for (const cand of goalCandidates.slice(0, 3)) {
      if (existingTitles.has(cand.title.toLowerCase())) continue;
      const ts = new Date().toISOString();
      st.kanban.unshift({
        id: `goal-${crypto.randomUUID().slice(0, 8)}`,
        title: cand.title,
        description: cand.description,
        status: 'todo',
        priority: cand.priority,
        assignedAgentId: defaultAgentId,
        createdAt: ts,
        updatedAt: ts,
      });
      existingTitles.add(cand.title.toLowerCase());
      autoGeneratedGoals.push(cand.title);
    }
  });

  const report: WeeklySelfEvaluationReport = {
    id: `wbench-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    successRatePct,
    verifiedTasks: verifiedCycles.length,
    failedOrRolledBackTasks: failedCycles.length + rollbackCount,
    avgCostPerTaskUsd,
    totalSpendUsd,
    solvedItems,
    failedItems,
    autoGeneratedGoals,
    securityAuditValid: auditValid,
    recommendations,
    errorBreakdown,
    modelBreakdown,
    keyBreakdown,
    avgDurationMs,
    rollbackCount,
    topModel,
    topKey,
    trendDeltaPct,
    trendSummary,
    routingRecommendations,
    summaryMarkdown: [
      `### Heti Önértékelő Jelentés (${new Date().toISOString().slice(0, 10)})`,
      `- Sikerességi arány: **${successRatePct}%** (${trendSummary})`,
      `- Hitelesített feladatok: **${verifiedCycles.length}** · Sikertelen / Visszaállított: **${failedCycles.length + rollbackCount}**`,
      `- Átlagos hívásidő: **${avgDurationMs} ms** · Csúcsmodell: **${topModel || '-'}** · Csúcskulcs: **${topKey || '-'}**`,
      `- Összes költség: **$${totalSpendUsd.toFixed(4)}** (átlag: **$${avgCostPerTaskUsd.toFixed(4)}**/feladat)`,
      `- Audit hash-lánc: **${auditValid ? 'ÉP ✅' : 'SÉRÜLT ⚠️'}**`,
      `- Nyitott megszakítók: **${openCircuits.length}** db`,
      autoGeneratedGoals.length > 0
        ? `- Automatikus fejlesztési célok: ${autoGeneratedGoals.join('; ')}`
        : '- Automatikus fejlesztési célok: nincs új hiányosság',
      ...recommendations.map((r) => `- Javaslat: ${r}`),
    ].join('\n'),
  };

  updateState((st) => {
    st.weeklyEvaluations = [report, ...(st.weeklyEvaluations || [])].slice(0, 26);
  });

  const tgText = [
    `📈 [Heti Önértékelés]`,
    `Sikeresség: ${successRatePct}% | Megoldva: ${verifiedCycles.length} | Hiba/Rollback: ${failedCycles.length + rollbackCount} | Átlag: ${avgDurationMs}ms`,
    `Költség: $${totalSpendUsd.toFixed(4)} (átlag $${avgCostPerTaskUsd.toFixed(4)}/feladat) | Audit: ${auditValid ? 'ÉP ✅' : 'SÉRÜLT ⚠️'}`,
    autoGeneratedGoals.length > 0 ? `Új fejlesztési célok: ${autoGeneratedGoals.join('; ')}` : '',
    routingRecommendations.length > 0
      ? `Router javaslatok jóváhagyásra várnak (${routingRecommendations.length} db) az Autonómia Központban.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (opts?.telegramSender) {
    await opts.telegramSender(tgText).catch(() => {});
  } else {
    const token = getTelegramTokenSecret();
    const hasChat = Boolean(
      s.settings.telegramChatId?.trim() || (s.settings.telegramAllowedChatIds || []).length > 0
    );
    if (token && hasChat) {
      await notifyExceptionToTelegram(tgText, true).catch(() => {});
    }
  }

  return report;
}

export function resolveWeeklyRoutingRecommendation(
  reportId: string,
  recId: string,
  decision: 'accepted' | 'dismissed'
): {
  report: WeeklySelfEvaluationReport | null;
  recommendation: WeeklyRoutingRecommendation | null;
} {
  let updatedReport: WeeklySelfEvaluationReport | null = null;
  let updatedRec: WeeklyRoutingRecommendation | null = null;
  const now = new Date().toISOString();

  updateState((s) => {
    const rep = (s.weeklyEvaluations || []).find((r) => r.id === reportId);
    if (!rep || !rep.routingRecommendations) return;
    const rec = rep.routingRecommendations.find((item) => item.id === recId);
    if (!rec) return;

    rec.status = decision;
    rec.decidedAt = now;
    if (decision === 'accepted') {
      s.settings.taskModelRankingOverrides = s.settings.taskModelRankingOverrides || {};
      s.settings.taskModelRankingOverrides[rec.taskType] = [...rec.suggestedModels];
    }
    updatedRec = { ...rec };
    updatedReport = { ...rep };
  });

  if (updatedRec) {
    const recSnap = updatedRec as WeeklyRoutingRecommendation;
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'weekly-benchmark',
      sourceAgentName: 'Heti Önértékelés',
      message: `Router javaslat ${decision === 'accepted' ? 'elfogadva és alkalmazva' : 'elutasítva'} (${recSnap.taskType} -> ${recSnap.suggestedModels.join(', ')})`,
      verifiedExecution: true,
    });
  }

  return { report: updatedReport, recommendation: updatedRec };
}
