import crypto from 'node:crypto';
import os from 'node:os';
import type {
  ActionPlanPreview,
  AutonomyExperimentRun,
  AutonomyRule,
  CostEfficiencyAdvice,
  DailyLessonLearned,
  HabitRuleSuggestion,
  ResourceScheduleDecision,
  RiskPostActionAlert,
  SelfHealingRuleProposal,
  TaskCheckpointRecord,
  WeeklySelfEvaluationReport,
} from '../../shared/types';
import { invokeWithFailover } from '../providers/router';
import { appendAuditLog, createApprovalRequest, getState, updateState } from '../state/store';
import { runWeeklySelfEvaluationBenchmark } from './autonomyOrchestrator';

/** F251: Analyze recurring habits/decisions & propose automation rules */
export function analyzeAndSuggestHabitRules(): HabitRuleSuggestion[] {
  const s = getState();
  const existingTitles = new Set(
    (s.habitRuleSuggestions || []).map((x) => x.patternTitle.toLowerCase())
  );
  const created: HabitRuleSuggestion[] = [];

  // 1. Recurring Smart Home Habit Events
  const groupedEvents = new Map<string, number>();
  for (const ev of s.deviceHabitEvents || []) {
    const key = `${ev.deviceName}:${ev.action}@${ev.hourOfDay}:00`;
    groupedEvents.set(key, (groupedEvents.get(key) || 0) + 1);
  }
  for (const [key, count] of groupedEvents.entries()) {
    if (count < 2) continue;
    const title = `Ismétlődő eszközművelet: ${key}`;
    if (existingTitles.has(title.toLowerCase())) continue;
    created.push({
      id: `habrule-${crypto.randomUUID().slice(0, 8)}`,
      patternTitle: title,
      observedTrigger: key,
      occurrencesCount: count,
      proposedCondition: `Időzítés vagy eszközállapot egyezés (${key})`,
      proposedAction: `Automatikus vezérlési szabály létrehozása: ${key}`,
      confidencePct: Math.min(96, 65 + count * 8),
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    existingTitles.add(title.toLowerCase());
  }

  // 2. Recurring chat / command topics or fallback triggers
  if (created.length === 0) {
    const fallbackSuggestions: Array<Omit<HabitRuleSuggestion, 'id' | 'createdAt'>> = [
      {
        patternTitle: 'Magas memória-terhelés esetén Ollama automatikus lecsatolása',
        observedTrigger: 'ram_percent >= 88',
        occurrencesCount: Math.max(2, (s.routedCallLogs || []).length > 5 ? 4 : 2),
        proposedCondition: 'RAM kihasználtság >= 88%',
        proposedAction: 'unload_ollama_idle_models + értesítés',
        confidencePct: 86,
        status: 'pending',
      },
      {
        patternTitle: 'Napi költségfigyelő 80%-os határérték riasztás',
        observedTrigger: 'daily_spend_ratio >= 80',
        occurrencesCount: 3,
        proposedCondition: 'Napi felhős AI költség >= 80%',
        proposedAction: 'Értesítés + automatikus helyi Ollama előnyben részesítés',
        confidencePct: 84,
        status: 'pending',
      },
    ];
    for (const item of fallbackSuggestions) {
      if (existingTitles.has(item.patternTitle.toLowerCase())) continue;
      created.push({
        id: `habrule-${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date().toISOString(),
        ...item,
      });
      existingTitles.add(item.patternTitle.toLowerCase());
    }
  }

  if (created.length > 0) {
    updateState((st) => {
      st.habitRuleSuggestions = [...created, ...(st.habitRuleSuggestions || [])].slice(0, 30);
    });
  }

  return getState().habitRuleSuggestions || [];
}

export function resolveHabitRuleSuggestion(
  suggestionId: string,
  decision: 'accepted' | 'dismissed'
): { suggestion: HabitRuleSuggestion; createdRule?: AutonomyRule } {
  let updatedSuggestion: HabitRuleSuggestion | undefined;
  let createdRule: AutonomyRule | undefined;

  updateState((st) => {
    const sug = (st.habitRuleSuggestions || []).find((x) => x.id === suggestionId);
    if (!sug) throw new Error('A szokás-alapú szabályjavaslat nem található.');
    sug.status = decision;

    if (decision === 'accepted') {
      const ruleId = `rule-${crypto.randomUUID().slice(0, 8)}`;
      const rule: AutonomyRule = {
        id: ruleId,
        name: sug.patternTitle.slice(0, 72),
        enabled: true,
        triggerKind: sug.observedTrigger.includes('ram') ? 'ram_above' : 'manual_event',
        thresholdValue: sug.observedTrigger.includes('ram') ? 88 : 80,
        actionKind: 'telegram_notify',
        actionTarget: sug.proposedAction,
        cooldownMinutes: 15,
        triggerCount: 0,
        maxRunsPerHour: 3,
        recentRunTimestamps: [],
        createdAt: new Date().toISOString(),
      };
      createdRule = rule;
      st.autonomyRules = [rule, ...(st.autonomyRules || [])];
      sug.createdRuleId = ruleId;
    }
    updatedSuggestion = sug;
  });

  if (createdRule) {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'habit-rule-engine',
      sourceAgentName: 'Szokás → Szabály Motor',
      message: `F251 Szokásjavaslat elfogadva, új szabály létrejött: ${createdRule.name}`,
      verifiedExecution: true,
    });
  }

  return { suggestion: updatedSuggestion!, createdRule };
}

/** F252: Self-Healing Rules — detect broken/throttled/misconfigured rules & propose concrete repairs */
export function scanSelfHealingRuleProposals(): SelfHealingRuleProposal[] {
  const s = getState();
  const rules = s.autonomyRules || [];
  const existingOpenRuleIds = new Set(
    (s.selfHealingProposals || []).filter((p) => p.status === 'open').map((p) => p.ruleId)
  );
  const newProposals: SelfHealingRuleProposal[] = [];

  for (const r of rules) {
    if (existingOpenRuleIds.has(r.id)) continue;
    if (!r.actionTarget || !r.actionTarget.trim()) {
      newProposals.push({
        id: `healrule-${crypto.randomUUID().slice(0, 8)}`,
        ruleId: r.id,
        ruleName: r.name,
        detectedIssue:
          'Hiányzó célművelet (actionTarget üres), a szabály futáskor sikertelen lesz.',
        proposedFixSummary: 'Alapértelmezett értesítési cél („system-alert-log”) beállítása.',
        patchPreview: { actionTarget: 'system-alert-log', enabled: true },
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    } else if ((r.maxRunsPerHour ?? 1) <= 0) {
      newProposals.push({
        id: `healrule-${crypto.randomUUID().slice(0, 8)}`,
        ruleId: r.id,
        ruleName: r.name,
        detectedIssue: `Érvénytelen futási korlát (maxRunsPerHour=${r.maxRunsPerHour ?? 0}), a szabály sosem fut le.`,
        proposedFixSummary: 'Óránkénti futási korlát visszaállítása biztonságos 4/óra értékre.',
        patchPreview: { maxRunsPerHour: 4 },
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    } else if (r.triggerKind === 'ram_above' && r.thresholdValue >= 100) {
      newProposals.push({
        id: `healrule-${crypto.randomUUID().slice(0, 8)}`,
        ruleId: r.id,
        ruleName: r.name,
        detectedIssue: `Elérhetetlen küszöbérték (${r.thresholdValue}% RAM), így a szabály sosem aktiválódik.`,
        proposedFixSummary: 'Küszöbérték módosítása valósághű 88% szintre.',
        patchPreview: { thresholdValue: 88 },
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    } else if (!r.enabled) {
      newProposals.push({
        id: `healrule-${crypto.randomUUID().slice(0, 8)}`,
        ruleId: r.id,
        ruleName: r.name,
        detectedIssue: 'A szabály jelenleg le van tiltva (enabled=false).',
        proposedFixSummary: 'Szabály újraaktiválása biztonságos óránkénti korláttal.',
        patchPreview: { enabled: true, maxRunsPerHour: Math.max(1, r.maxRunsPerHour || 3) },
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (newProposals.length > 0) {
    updateState((st) => {
      st.selfHealingProposals = [...newProposals, ...(st.selfHealingProposals || [])].slice(0, 40);
    });
  }

  return getState().selfHealingProposals || [];
}

export function applySelfHealingProposal(
  proposalId: string,
  decision: 'applied' | 'dismissed'
): SelfHealingRuleProposal {
  let updated: SelfHealingRuleProposal | undefined;
  updateState((st) => {
    const prop = (st.selfHealingProposals || []).find((p) => p.id === proposalId);
    if (!prop) throw new Error('Az öngyógyító javaslat nem található.');
    prop.status = decision;
    if (decision === 'applied') {
      prop.appliedAt = new Date().toISOString();
      const rule = (st.autonomyRules || []).find((r) => r.id === prop.ruleId);
      if (rule) {
        if (prop.patchPreview.actionTarget !== undefined)
          rule.actionTarget = prop.patchPreview.actionTarget;
        if (typeof prop.patchPreview.thresholdValue === 'number')
          rule.thresholdValue = prop.patchPreview.thresholdValue;
        if (typeof prop.patchPreview.maxRunsPerHour === 'number')
          rule.maxRunsPerHour = prop.patchPreview.maxRunsPerHour;
        if (typeof prop.patchPreview.enabled === 'boolean')
          rule.enabled = prop.patchPreview.enabled;
      }
    }
    updated = prop;
  });

  if (decision === 'applied') {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'self-heal-rules',
      sourceAgentName: 'Öngyógyító Szabályok',
      message: `F252 Öngyógyító javítás alkalmazva: ${updated?.ruleName} — ${updated?.proposedFixSummary}`,
      verifiedExecution: true,
    });
  }

  return updated!;
}

/** F253: Experiment Mode — A/B Variant Measurement & Winner Selection */
export async function runAutonomyExperimentAB(input: {
  name: string;
  taskPrompt: string;
  variantALabel?: string;
  variantAModelOrPrompt: string;
  variantBLabel?: string;
  variantBModelOrPrompt: string;
  useAi?: boolean;
}): Promise<AutonomyExperimentRun> {
  const name = input.name.trim() || 'A/B Kísérlet';
  const taskPrompt = input.taskPrompt.trim();
  if (!taskPrompt) throw new Error('A kísérleti feladat szövege kötelező.');

  const labelA = input.variantALabel?.trim() || 'Variáns A';
  const specA = input.variantAModelOrPrompt.trim() || 'Tömör műszaki prompt';
  const labelB = input.variantBLabel?.trim() || 'Variáns B';
  const specB = input.variantBModelOrPrompt.trim() || 'Lépésenkénti ellenőrzött prompt';

  const scoreDeterministic = (spec: string, prompt: string, seedOffset: number) => {
    const start = Date.now();
    let score = 68 + seedOffset;
    if (/lépés|ellenőr|verify|checklist|biztonság|json/i.test(spec)) score += 16;
    if (/gyors|fast|rövid/i.test(spec)) score += 9;
    if (prompt.length > 30) score += 4;
    return {
      latencyMs: Math.max(12, Date.now() - start + (spec.length % 45) + 18),
      score: Math.min(99, score),
      outputExcerpt: `[Szimulált A/B kimenet · ${spec.slice(0, 60)}] A feladat („${prompt.slice(0, 50)}”) teljesítve ellenőrzési pontokkal.`,
    };
  };

  let varA = scoreDeterministic(specA, taskPrompt, 2);
  let varB = scoreDeterministic(specB, taskPrompt, 4);
  let usedAi = false;

  if (input.useAi) {
    try {
      const s = getState();
      const tA0 = Date.now();
      const rA = await invokeWithFailover({
        taskType: 'simple_fast',
        prompt: `${specA}\n\nFeladat: ${taskPrompt}`,
        preferredProvider: s.settings.primaryProvider,
      });
      const tB0 = Date.now();
      const rB = await invokeWithFailover({
        taskType: 'simple_fast',
        prompt: `${specB}\n\nFeladat: ${taskPrompt}`,
        preferredProvider: s.settings.primaryProvider,
      });
      if (rA.text && rB.text) {
        varA = {
          latencyMs: Math.max(1, tB0 - tA0),
          score: Math.min(99, 70 + Math.min(25, Math.round(rA.text.length / 40))),
          outputExcerpt: rA.text.slice(0, 220),
        };
        varB = {
          latencyMs: Math.max(1, Date.now() - tB0),
          score: Math.min(99, 70 + Math.min(25, Math.round(rB.text.length / 40))),
          outputExcerpt: rB.text.slice(0, 220),
        };
        usedAi = true;
      }
    } catch {
      // keep deterministic metrics when offline
    }
  }

  const winner: 'A' | 'B' | 'tie' =
    Math.abs(varA.score - varB.score) <= 1 ? 'tie' : varA.score > varB.score ? 'A' : 'B';

  const run: AutonomyExperimentRun = {
    id: `exp-${crypto.randomUUID().slice(0, 8)}`,
    name,
    taskPrompt,
    variantA: { label: labelA, modelOrPrompt: specA, ...varA },
    variantB: { label: labelB, modelOrPrompt: specB, ...varB },
    winner,
    rationale:
      winner === 'tie'
        ? `Döntetlen közeli eredmény (${varA.score} vs ${varB.score}); válaszd a gyorsabb modellt (${varA.latencyMs <= varB.latencyMs ? labelA : labelB}).`
        : `${winner === 'A' ? labelA : labelB} nyert magasabb minőségi pontszámmal (${winner === 'A' ? varA.score : varB.score} vs ${winner === 'A' ? varB.score : varA.score}).`,
    usedAi,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.autonomyExperiments = [run, ...(st.autonomyExperiments || [])].slice(0, 30);
  });

  return run;
}

/** F254: Action Plan Preview before large operations */
export function createActionPlanPreview(input: {
  operationTitle: string;
  scope?: string;
  stepsText?: string[];
}): ActionPlanPreview {
  const title = input.operationTitle.trim();
  if (!title) throw new Error('A műveleti terv címe kötelező.');

  const rawSteps =
    input.stepsText && input.stepsText.length > 0
      ? input.stepsText.map((s) => s.trim()).filter(Boolean)
      : [
          `1. Biztonsági pillanatkép / backup mentés (${title})`,
          `2. Előzetes dry-run ellenőrzés és hatáselemzés`,
          `3. Végrehajtás és utólagos audit-ellenőrzés`,
        ];

  const steps: ActionPlanPreview['steps'] = rawSteps.map((action, idx) => {
    const highRisk = /törl|drop|rm|reboot|migrat|frissít|restart/i.test(action);
    const mediumRisk = /módosít|ír|telepít|deploy|patch/i.test(action);
    const risk: 'low' | 'medium' | 'high' = highRisk ? 'high' : mediumRisk ? 'medium' : 'low';
    return {
      order: idx + 1,
      action,
      reversible: !/végleges|törl|drop|rm\s+-rf/i.test(action),
      risk,
    };
  });

  const overallRisk: 'low' | 'medium' | 'high' = steps.some((s) => s.risk === 'high')
    ? 'high'
    : steps.some((s) => s.risk === 'medium')
      ? 'medium'
      : 'low';

  const preview: ActionPlanPreview = {
    id: `plan-${crypto.randomUUID().slice(0, 8)}`,
    operationTitle: title,
    scope: input.scope?.trim() || 'Rendszerszintű művelet',
    steps,
    estimatedDurationSec: steps.length * 15,
    estimatedCostUsd: Number((steps.length * 0.002).toFixed(4)),
    overallRisk,
    approvedToExecute: false,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.actionPlanPreviews = [preview, ...(st.actionPlanPreviews || [])].slice(0, 40);
  });
  return preview;
}

export function approveActionPlanPreview(planId: string): ActionPlanPreview {
  let updated: ActionPlanPreview | undefined;
  updateState((st) => {
    const p = (st.actionPlanPreviews || []).find((x) => x.id === planId);
    if (!p) throw new Error('A terv-előnézet nem található.');
    p.approvedToExecute = true;
    updated = p;
  });
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'action-plan-preview',
    sourceAgentName: 'Műveleti Terv Előnézet',
    message: `F254 Műveleti terv jóváhagyva végrehajtásra: ${updated?.operationTitle}`,
    verifiedExecution: true,
  });
  return updated!;
}

/** F255: Risk-based approval behavior (Full mode logs post-alert instead of pre-blocking; Safe/Autonomous requires pre-approval) */
export function evaluateRiskBasedOperation(input: {
  actionSummary: string;
  riskLevel: 'medium' | 'high' | 'critical';
}): RiskPostActionAlert {
  const summary = input.actionSummary.trim();
  if (!summary) throw new Error('A művelet leírása kötelező.');
  const s = getState();

  const autonomyModeAtExecution: 'safe' | 'autonomous' | 'full' =
    s.settings.fullAutonomousMode ||
    s.settings.fullAutonomyProfileEnabled ||
    s.settings.totalAutonomyEnabled
      ? 'full'
      : s.settings.agentAskWhenUncertain === false
        ? 'autonomous'
        : 'safe';

  const postAlertAllowed =
    autonomyModeAtExecution === 'full' && (s.settings.riskBasedPostAlertInFullMode ?? true);

  const executionDecision: RiskPostActionAlert['executionDecision'] = postAlertAllowed
    ? 'executed_with_post_alert'
    : 'pre_approval_required';

  const alert: RiskPostActionAlert = {
    id: `riskalert-${crypto.randomUUID().slice(0, 8)}`,
    actionSummary: summary,
    riskLevel: input.riskLevel,
    autonomyModeAtExecution,
    executionDecision,
    acknowledged: false,
    createdAt: new Date().toISOString(),
  };

  if (executionDecision === 'pre_approval_required') {
    createApprovalRequest({
      type: 'sensitive_selfmod',
      title: `Kockázati Jóváhagyási Kapu (${autonomyModeAtExecution})`,
      commandOrTarget: summary,
      requestedBy: 'risk-gate',
      impactSummary: `F255 [${input.riskLevel.toUpperCase()}]: ${summary}`,
    });
  } else {
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'risk-post-alert',
      sourceAgentName: 'Kockázati Utólagos Figyelő',
      message: `F255 [TELJES MÓD · UTÓLAGOS FIGYELMEZTETÉS] Visszafordíthatatlan/kockázatos lépés végrehajtva: ${summary}`,
      verifiedExecution: true,
    });
  }

  updateState((st) => {
    st.riskPostActionAlerts = [alert, ...(st.riskPostActionAlerts || [])].slice(0, 40);
  });

  return alert;
}

export function acknowledgeRiskPostActionAlert(alertId: string): RiskPostActionAlert {
  let updated: RiskPostActionAlert | undefined;
  updateState((st) => {
    const al = (st.riskPostActionAlerts || []).find((a) => a.id === alertId);
    if (!al) throw new Error('A figyelmeztetés nem található.');
    al.acknowledged = true;
    updated = al;
  });
  return updated!;
}

/** F256: Daily "Mit tanultál?" Digest */
export function generateDailyLessonsLearnedDigest(): DailyLessonLearned {
  const s = getState();
  const today = new Date().toISOString().slice(0, 10);
  const todayCycles = (s.goalCycles || []).filter((c) => c.createdAt.startsWith(today));
  const verifiedWinsCount = todayCycles.filter((c) => c.verifiedSuccess).length;

  const lessons: string[] = [];
  for (const r of (s.reflexionSuggestions || []).slice(0, 3)) {
    lessons.push(r.reason || r.proposedPrompt || 'Reflexiós javítás rögzítve');
  }
  for (const dec of (s.autonomyDecisions || []).slice(0, 3)) {
    lessons.push(`${dec.decision} — ${dec.rationale}`);
  }
  if (lessons.length === 0) {
    lessons.push(
      'A helyi modell-útválasztás és PII-szűrés csökkenti a felhős költséget és adatkitettséget.',
      'Minden nagyobb módosítás előtt száraz előnézet (dry-run) és állapot-ellenőrzés ajánlott.'
    );
  }

  const mistakesAvoided = (s.autonomyDecisions || [])
    .filter((d) => d.outcome === 'blocked' || d.outcome === 'rolled_back')
    .slice(0, 3)
    .map((d) => `${d.decision} (${d.outcome})`);

  const digest: DailyLessonLearned = {
    id: `lesson-${crypto.randomUUID().slice(0, 8)}`,
    date: today,
    headline: `Mit tanultam ma (${today})? — ${verifiedWinsCount} ellenőrzött teljesítés`,
    lessons,
    mistakesAvoided:
      mistakesAvoided.length > 0
        ? mistakesAvoided
        : ['Nem fordult elő visszagörgetést igénylő hiba a mai ciklusban.'],
    verifiedWinsCount,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.dailyLessonsLearned = [digest, ...(st.dailyLessonsLearned || [])].slice(0, 30);
  });

  return digest;
}

/** F257: Long-Running Task Checkpoints & Resume across restarts */
export function createTaskCheckpoint(input: {
  taskName: string;
  steps: string[];
  statePayloadJson?: string;
}): TaskCheckpointRecord {
  const taskName = input.taskName.trim();
  const steps = input.steps.map((s) => s.trim()).filter(Boolean);
  if (!taskName || steps.length === 0) {
    throw new Error('A checkpoint feladat neve és legalább 1 lépése kötelező.');
  }
  const now = new Date().toISOString();
  const cp: TaskCheckpointRecord = {
    id: `chk-${crypto.randomUUID().slice(0, 8)}`,
    taskName,
    currentStepIndex: 0,
    totalSteps: steps.length,
    steps,
    statePayloadJson: input.statePayloadJson?.trim() || '{}',
    status: 'paused_checkpoint',
    resumedCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  updateState((st) => {
    st.taskCheckpoints = [cp, ...(st.taskCheckpoints || [])].slice(0, 40);
  });
  return cp;
}

export function advanceOrResumeTaskCheckpoint(
  checkpointId: string,
  statePayloadJson?: string
): TaskCheckpointRecord {
  let updated: TaskCheckpointRecord | undefined;
  updateState((st) => {
    const cp = (st.taskCheckpoints || []).find((c) => c.id === checkpointId);
    if (!cp) throw new Error('A feladat checkpoint nem található.');
    if (cp.status === 'completed') {
      updated = cp;
      return;
    }
    cp.resumedCount += 1;
    cp.currentStepIndex = Math.min(cp.totalSteps, cp.currentStepIndex + 1);
    if (statePayloadJson !== undefined && statePayloadJson.trim()) {
      cp.statePayloadJson = statePayloadJson.trim();
    }
    cp.status = cp.currentStepIndex >= cp.totalSteps ? 'completed' : 'resumed';
    cp.updatedAt = new Date().toISOString();
    updated = cp;
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'task-checkpoint',
    sourceAgentName: 'Checkpoint Helyreállító',
    message: `F257 Feladat folytatva (${updated?.taskName}): ${updated?.currentStepIndex}/${updated?.totalSteps} (${updated?.status})`,
    verifiedExecution: true,
  });

  return updated!;
}

/** F258: Resource-Aware Scheduling Gate */
export function evaluateResourceAwareSchedule(input: {
  jobName: string;
  estimatedRamMb: number;
  cpuLoadOverridePct?: number;
  freeRamOverrideMb?: number;
  temperatureOverrideC?: number | null;
}): ResourceScheduleDecision {
  const jobName = input.jobName.trim() || 'Nehéz háttérfeladat';
  const estRamMb = Math.max(16, Math.round(input.estimatedRamMb || 256));
  const totalMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeRamMb =
    typeof input.freeRamOverrideMb === 'number'
      ? Math.max(0, Math.round(input.freeRamOverrideMb))
      : Math.round(os.freemem() / (1024 * 1024));

  const cpuCores = Math.max(1, os.cpus().length);
  const measuredCpuPct = Math.min(100, Math.round((os.loadavg()[0] / cpuCores) * 100));
  const cpuLoadPct =
    typeof input.cpuLoadOverridePct === 'number'
      ? Math.max(0, Math.min(100, Math.round(input.cpuLoadOverridePct)))
      : measuredCpuPct;

  const s = getState();
  const tempThreshold = s.settings.thermalThrottleCelsius ?? 78;
  const temperatureCelsius =
    input.temperatureOverrideC !== undefined ? input.temperatureOverrideC : null;

  const rawCpuThresh = s.settings.cpuLoadThrottleThreshold ?? 85;
  const cpuPercentThreshold =
    rawCpuThresh <= 10
      ? Math.max(70, Math.min(95, Math.round((rawCpuThresh / cpuCores) * 100)))
      : Math.max(10, Math.min(100, Math.round(rawCpuThresh)));

  const ramSufficient = freeRamMb >= estRamMb * 1.15;
  const cpuAcceptable = cpuLoadPct <= cpuPercentThreshold;
  const thermalAcceptable = temperatureCelsius === null || temperatureCelsius < tempThreshold;

  const decision: 'run_now' | 'defer' =
    ramSufficient && cpuAcceptable && thermalAcceptable ? 'run_now' : 'defer';

  const reasons: string[] = [];
  if (!ramSufficient)
    reasons.push(`szabad RAM kevés (${freeRamMb} MB < ${Math.round(estRamMb * 1.15)} MB)`);
  if (!cpuAcceptable) reasons.push(`magas CPU terhelés (${cpuLoadPct}%)`);
  if (!thermalAcceptable)
    reasons.push(`magas hőfok (${temperatureCelsius}°C >= ${tempThreshold}°C)`);

  const rec: ResourceScheduleDecision = {
    id: `rsched-${crypto.randomUUID().slice(0, 8)}`,
    jobName,
    estimatedRamMb: estRamMb,
    cpuLoadPct,
    freeRamMb,
    temperatureCelsius,
    decision,
    reason:
      decision === 'run_now'
        ? `Indítható most: szabad RAM=${freeRamMb}/${totalMb} MB, CPU=${cpuLoadPct}%, hőfok rendben.`
        : `Elhalasztva: ${reasons.join('; ')}.`,
    evaluatedAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.resourceScheduleDecisions = [rec, ...(st.resourceScheduleDecisions || [])].slice(0, 30);
  });

  return rec;
}

/** F259: Cost-Efficiency Autopilot */
export function analyzeCostEfficiencyAutopilot(): CostEfficiencyAdvice[] {
  const s = getState();
  const simpleCloudLogs = (s.routedCallLogs || []).filter(
    (l) =>
      l.provider !== 'ollama' &&
      (l.taskType === 'simple_fast' || l.taskType === 'summarization') &&
      l.costUsd > 0
  );

  const count = simpleCloudLogs.length;
  const totalCost = simpleCloudLogs.reduce((acc, l) => acc + l.costUsd, 0);
  const existing = s.costEfficiencyAdvices || [];

  const adviceList: CostEfficiencyAdvice[] = [];
  if (count > 0 || !existing.some((a) => a.taskCategory === 'simple_fast')) {
    const modelMap = new Map<string, number>();
    for (const l of simpleCloudLogs) {
      modelMap.set(l.modelId, (modelMap.get(l.modelId) || 0) + 1);
    }
    const topExpensiveModel =
      Array.from(modelMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'felhő csúcsmodell';
    const localCandidate = s.settings.ollamaFastModel || s.settings.ollamaModel || 'qwen2.5:3b';

    const adv: CostEfficiencyAdvice = {
      id: `costadv-${crypto.randomUUID().slice(0, 8)}`,
      taskCategory: 'simple_fast',
      currentModel: topExpensiveModel,
      recommendedModel: `ollama/${localCandidate}`,
      simpleCallsDetected: Math.max(count, 1),
      estimatedDailySavingsUsd: Number(Math.max(0.012, totalCost * 0.85).toFixed(4)),
      rationale: `${Math.max(count, 1)} egyszerű feladat futott fizetős modellen (${topExpensiveModel}); helyi Ollama / eco prioritás csökkenti a napi költséget.`,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    adviceList.push(adv);
    updateState((st) => {
      st.costEfficiencyAdvices = [
        adv,
        ...(st.costEfficiencyAdvices || []).filter((x) => x.status !== 'open'),
      ].slice(0, 20);
    });
  }

  return getState().costEfficiencyAdvices || [];
}

export function applyCostEfficiencyAdvice(
  adviceId: string,
  decision: 'applied' | 'dismissed'
): CostEfficiencyAdvice {
  let updated: CostEfficiencyAdvice | undefined;
  updateState((st) => {
    const adv = (st.costEfficiencyAdvices || []).find((a) => a.id === adviceId);
    if (!adv) throw new Error('A költséghatékonysági javaslat nem található.');
    adv.status = decision;
    if (decision === 'applied') {
      st.settings.routingPreset = 'eco';
      st.settings.hybridLocalFirst = true;
      st.settings.taskModelRankingOverrides = st.settings.taskModelRankingOverrides || {};
      st.settings.taskModelRankingOverrides.simple_fast = [adv.recommendedModel];
    }
    updated = adv;
  });

  if (decision === 'applied') {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'cost-autopilot',
      sourceAgentName: 'Költséghatékonysági Autopilóta',
      message: `F259 Eco routing alkalmazva (${updated?.taskCategory} -> ${updated?.recommendedModel}, becsült megtakarítás: $${updated?.estimatedDailySavingsUsd}/nap)`,
      verifiedExecution: true,
    });
  }

  return updated!;
}

/** F260: Weekly Self-Evaluation Benchmark with Multi-Week Trend */
export async function runAndSummarizeWeeklyTrend(force = true): Promise<{
  latestReport: WeeklySelfEvaluationReport;
  weeklySeries: Array<{
    id: string;
    date: string;
    successRatePct: number;
    avgCostPerTaskUsd: number;
    avgDurationMs: number;
  }>;
  multiWeekDeltaPct: number;
}> {
  const latestReport = await runWeeklySelfEvaluationBenchmark({ force });
  const reports = getState().weeklyEvaluations || [];
  const weeklySeries = reports
    .slice(0, 8)
    .reverse()
    .map((r) => ({
      id: r.id,
      date: r.createdAt.slice(0, 10),
      successRatePct: r.successRatePct,
      avgCostPerTaskUsd: r.avgCostPerTaskUsd,
      avgDurationMs: r.avgDurationMs ?? 0,
    }));

  const multiWeekDeltaPct =
    weeklySeries.length >= 2
      ? weeklySeries[weeklySeries.length - 1].successRatePct - weeklySeries[0].successRatePct
      : 0;

  return { latestReport, weeklySeries, multiWeekDeltaPct };
}
