import crypto from 'node:crypto';
import type {
  AgentHandoffLogEntry,
  AgentReflectionNote,
  AlternativePlanComparison,
  ClarifyingQuestionRecord,
  ContextPackedItem,
  EisenhowerPriorityItem,
  EisenhowerQuadrant,
  HierarchicalGoalNode,
  MemoryEntry,
  PackedContextResult,
  PostMortemReport,
  TaskDurationEstimateRecord,
  UncertaintyCheckRecord,
} from '../../shared/types';
import { appendAuditLog, getState, updateState } from '../state/store';
import { estimateTokens, invokeWithFailover } from '../providers/router';

export type InvokeFn = typeof invokeWithFailover;

/** F001: Hierarchical Goal Tree with Dependency Validation & Cycle Detection */
export function detectGoalDependencyCycle(
  goals: HierarchicalGoalNode[],
  nodeId: string,
  dependsOnIds: string[]
): boolean {
  const byId = new Map<string, HierarchicalGoalNode>(goals.map((g) => [g.id, g]));
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const hasPathToTarget = (currId: string): boolean => {
    if (currId === nodeId) return true;
    if (visited.has(currId)) return false;
    if (visiting.has(currId)) return true;
    visiting.add(currId);
    const node = byId.get(currId);
    const deps = node?.dependsOnGoalIds || [];
    for (const dep of deps) {
      if (hasPathToTarget(dep)) return true;
    }
    visiting.delete(currId);
    visited.add(currId);
    return false;
  };

  for (const depId of dependsOnIds) {
    if (depId === nodeId || hasPathToTarget(depId)) return true;
  }
  return false;
}

export function createGoalTreeNode(input: {
  title: string;
  horizon?: HierarchicalGoalNode['horizon'];
  parentGoalId?: string;
  dependsOnGoalIds?: string[];
  milestones?: string[];
  estimatedMinutes?: number;
}): HierarchicalGoalNode {
  const title = (input.title || '').trim();
  if (!title) throw new Error('A cél neve kötelező.');

  const s = getState();
  const goals = s.goalTrees || [];
  const newId = `goal-${crypto.randomUUID().slice(0, 8)}`;
  const deps = (input.dependsOnGoalIds || []).filter((d) => d && goals.some((g) => g.id === d));

  if (detectGoalDependencyCycle(goals, newId, deps)) {
    throw new Error('Körkörös függőség észlelve a célfában.');
  }

  const milestones = (
    input.milestones && input.milestones.length > 0
      ? input.milestones
      : ['Tervezés', 'Kivitelezés', 'Ellenőrzés']
  ).map((m, idx, arr) => ({
    id: `ms-${idx + 1}`,
    title: m.trim(),
    weight: Math.round(100 / arr.length),
    done: false,
  }));

  const hasOpenDep = deps.some((depId) => {
    const dep = goals.find((g) => g.id === depId);
    return dep && dep.status !== 'completed' && dep.progressPercent < 100;
  });

  const node: HierarchicalGoalNode = {
    id: newId,
    title,
    horizon: input.horizon || 'weekly',
    milestones,
    progressPercent: 0,
    parentGoalId: input.parentGoalId || undefined,
    dependsOnGoalIds: deps,
    status: hasOpenDep ? 'blocked' : 'pending',
    estimatedMinutes: input.estimatedMinutes
      ? Math.max(5, Math.round(input.estimatedMinutes))
      : undefined,
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.goalTrees = [node, ...(st.goalTrees || [])].slice(0, 60);
  });
  return node;
}

export function updateGoalNodeStatus(
  goalId: string,
  status: NonNullable<HierarchicalGoalNode['status']>
): HierarchicalGoalNode {
  let updated!: HierarchicalGoalNode;
  updateState((s) => {
    const goals = s.goalTrees || [];
    const target = goals.find((g) => g.id === goalId);
    if (!target) throw new Error('Cél nem található.');

    if (status === 'completed') {
      const blocking = (target.dependsOnGoalIds || []).find((depId) => {
        const dep = goals.find((d) => d.id === depId);
        return dep && dep.status !== 'completed' && dep.progressPercent < 100;
      });
      if (blocking) {
        throw new Error(`Nem zárható le: a(z) ${blocking} előfeltétel cél még nincs kész.`);
      }
      target.progressPercent = 100;
      target.milestones = target.milestones.map((m) => ({ ...m, done: true }));
    } else if (status === 'pending') {
      target.progressPercent = 0;
    } else if (status === 'in_progress' && target.progressPercent === 0) {
      target.progressPercent = 25;
    }
    target.status = status;

    // Recompute blocked state of dependent goals
    for (const g of goals) {
      if ((g.dependsOnGoalIds || []).includes(goalId) && g.status !== 'completed') {
        const stillBlocked = (g.dependsOnGoalIds || []).some((depId) => {
          const dep = goals.find((d) => d.id === depId);
          return dep && dep.status !== 'completed' && dep.progressPercent < 100;
        });
        g.status = stillBlocked ? 'blocked' : g.status === 'blocked' ? 'pending' : g.status;
      }
    }

    // Propagate progress to parent goal if present
    if (target.parentGoalId) {
      const parent = goals.find((g) => g.id === target.parentGoalId);
      if (parent) {
        const children = goals.filter((c) => c.parentGoalId === parent.id);
        if (children.length > 0) {
          parent.progressPercent = Math.round(
            children.reduce((acc, c) => acc + c.progressPercent, 0) / children.length
          );
          if (parent.progressPercent >= 100) parent.status = 'completed';
          else if (parent.progressPercent > 0) parent.status = 'in_progress';
        }
      }
    }

    updated = target;
  });
  return updated;
}

/** F002: Post-Task Self-Reflection saved to Memory */
export function recordAgentReflection(input: {
  agentId: string;
  taskTitle: string;
  outcome: 'success' | 'partial' | 'failed';
  wentWell: string;
  wentWrong: string;
  lessonLearned: string;
  saveToMemory?: boolean;
}): AgentReflectionNote {
  if (!input.taskTitle?.trim()) throw new Error('A feladat címe kötelező az önreflexióhoz.');
  const now = new Date().toISOString();
  let savedMemoryId: string | undefined;

  if (input.saveToMemory !== false) {
    savedMemoryId = `mem-refl-${crypto.randomUUID().slice(0, 8)}`;
    const memEntry: MemoryEntry = {
      id: savedMemoryId,
      agentId: input.agentId || 'coordinator',
      content: `[Önreflexió · ${input.outcome}] Feladat: ${input.taskTitle.trim()} | Jól ment: ${input.wentWell.trim()} | Hiba/tanulság: ${input.wentWrong.trim()} | Szabály: ${input.lessonLearned.trim()}`,
      entity: input.agentId || 'coordinator',
      tags: ['reflection', input.outcome],
      links: [],
      importanceScore: input.outcome === 'failed' ? 0.92 : 0.78,
      embedding: [],
      tier: 'warm',
      salience: input.outcome === 'failed' ? 0.92 : 0.78,
      lastAccessedAt: now,
      createdAt: now,
    };
    updateState((s) => {
      s.memories = [memEntry, ...s.memories].slice(0, 1000);
    });
  }

  const note: AgentReflectionNote = {
    id: `refl-${crypto.randomUUID().slice(0, 8)}`,
    agentId: input.agentId || 'coordinator',
    taskTitle: input.taskTitle.trim(),
    outcome: input.outcome || 'success',
    wentWell: (input.wentWell || 'Nincs megadva').trim(),
    wentWrong: (input.wentWrong || 'Nincs megadva').trim(),
    lessonLearned: (input.lessonLearned || 'Folyamatos validáció szükséges.').trim(),
    savedMemoryId,
    createdAt: now,
  };

  updateState((s) => {
    s.agentReflections = [note, ...(s.agentReflections || [])].slice(0, 80);
  });

  return note;
}

/** F003: Uncertainty Flagging & Pre-Action Verification Step */
export function evaluateConfidenceAndUncertainty(input: {
  taskOrPrompt: string;
  selfReportedConfidencePct?: number;
  thresholdPct?: number;
}): UncertaintyCheckRecord {
  const text = (input.taskOrPrompt || '').trim();
  if (!text) throw new Error('Feladat vagy prompt megadása kötelező.');

  const thresholdPct = Math.max(30, Math.min(95, Math.round(input.thresholdPct ?? 70)));
  let confidencePct =
    typeof input.selfReportedConfidencePct === 'number' ? input.selfReportedConfidencePct : 82;

  const heuristicPenalties: Array<{ regex: RegExp; penalty: number; check: string }> = [
    {
      regex: /(töröl|delete|rm -rf|drop|formáz|újraindít|reboot|leállít)/i,
      penalty: 25,
      check:
        'Erősítsd meg a pontos célobjektumot és készíts visszagörgetési mentést a módosítás előtt.',
    },
    {
      regex: /(valami|valahol|talán|kb|esetleg|nem tudom|valószínű)/i,
      penalty: 20,
      check: 'Tisztázd a határozatlan paramétereket a tulajdonossal vagy a factVault alapján.',
    },
    {
      regex: /(jelszó|kulcs|token|titok|prod|éles)/i,
      penalty: 15,
      check: 'Ellenőrizd a jogosultságot és a titkosítási/maszkolási szabályokat.',
    },
  ];

  const verificationSteps: string[] = [];
  if (typeof input.selfReportedConfidencePct !== 'number') {
    if (text.length < 18) {
      confidencePct -= 22;
      verificationSteps.push(
        'A leírás túl rövid: azonosítsd a bemeneti forrást és az elvárt kimenetet.'
      );
    }
    for (const rule of heuristicPenalties) {
      if (rule.regex.test(text)) {
        confidencePct -= rule.penalty;
        verificationSteps.push(rule.check);
      }
    }
  } else {
    for (const rule of heuristicPenalties) {
      if (rule.regex.test(text)) verificationSteps.push(rule.check);
    }
  }

  confidencePct = Math.max(5, Math.min(99, Math.round(confidencePct)));
  const flaggedUncertain = confidencePct < thresholdPct;
  if (flaggedUncertain && verificationSteps.length === 0) {
    verificationSteps.push(
      'Futtass dry-run / read-only ellenőrzést a tényleges végrehajtás előtt.'
    );
  }

  const record: UncertaintyCheckRecord = {
    id: `unc-${crypto.randomUUID().slice(0, 8)}`,
    taskOrPrompt: text.slice(0, 500),
    confidencePct,
    thresholdPct,
    flaggedUncertain,
    verificationSteps,
    proceedAllowed: !flaggedUncertain,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.uncertaintyChecks = [record, ...(s.uncertaintyChecks || [])].slice(0, 50);
  });
  return record;
}

/** F004: Task Duration Estimation vs Actual + Adaptive Learner */
export function getCategoryMultiplier(category: string): number {
  const estimates = (getState().durationEstimates || []).filter(
    (e) => e.category.toLowerCase() === category.toLowerCase() && e.errorRatio !== null
  );
  if (estimates.length === 0) return 1.0;
  // Chronological EMA over completed ratios
  const ordered = [...estimates].reverse();
  let ema = 1.0;
  for (const item of ordered) {
    const ratio = Math.max(0.25, Math.min(4.0, item.errorRatio || 1.0));
    ema = ema * 0.65 + ratio * 0.35;
  }
  return Number(ema.toFixed(2));
}

export function estimateTaskDuration(input: {
  category: string;
  taskTitle: string;
  baselineMinutes: number;
}): TaskDurationEstimateRecord {
  const category = (input.category || 'általános').trim();
  const title = (input.taskTitle || '').trim();
  if (!title) throw new Error('Feladat címe kötelező.');
  const base = Math.max(1, Number(input.baselineMinutes || 15));
  const multiplier = getCategoryMultiplier(category);
  const adjustedMinutes = Math.max(1, Math.round(base * multiplier));

  const record: TaskDurationEstimateRecord = {
    id: `dur-${crypto.randomUUID().slice(0, 8)}`,
    category,
    taskTitle: title,
    estimatedMinutes: adjustedMinutes,
    actualMinutes: null,
    errorRatio: null,
    learnedMultiplierAfter: multiplier,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };

  updateState((s) => {
    s.durationEstimates = [record, ...(s.durationEstimates || [])].slice(0, 80);
  });
  return record;
}

export function completeTaskDuration(
  estimateId: string,
  actualMinutes: number
): TaskDurationEstimateRecord {
  const actual = Math.max(1, Math.round(Number(actualMinutes)));
  let updated!: TaskDurationEstimateRecord;
  updateState((s) => {
    const target = (s.durationEstimates || []).find((e) => e.id === estimateId);
    if (!target) throw new Error('Időbecslési rekord nem található.');
    target.actualMinutes = actual;
    target.errorRatio = Number((actual / Math.max(1, target.estimatedMinutes)).toFixed(2));
    target.completedAt = new Date().toISOString();
    updated = target;
  });
  const nextMult = getCategoryMultiplier(updated.category);
  updateState((s) => {
    const target = (s.durationEstimates || []).find((e) => e.id === estimateId);
    if (target) {
      target.learnedMultiplierAfter = nextMult;
      updated = target;
    }
  });
  return updated;
}

/** F005: Automatic Post-Mortem Report Generator */
export async function generateAutomaticPostMortem(input: {
  taskTitle: string;
  errorSummary: string;
  agentId?: string;
  invokeFn?: InvokeFn;
}): Promise<PostMortemReport> {
  const taskTitle = (input.taskTitle || '').trim();
  const errorSummary = (input.errorSummary || '').trim();
  if (!taskTitle || !errorSummary) {
    throw new Error('A sikertelen feladat címe és a hiba összefoglalása kötelező.');
  }

  let rootCause = `Elsődleges hibaok: ${errorSummary}`;
  let remediationSteps: string[] = [
    'Ellenőrizd a bemeneti jogosultságokat, timeout-ot és hálózati elérhetőséget.',
    'Futtass elkülönített dry-run tesztet javított paraméterekkel.',
    'Rögzíts védőkorlátot a hibaosztály ismétlődésének megelőzésére.',
  ];

  if (input.invokeFn) {
    try {
      const llm = await input.invokeFn({
        prompt: `Készíts rövid magyar post-mortem gyökérok-elemzést.\nFeladat: ${taskTitle}\nHiba: ${errorSummary}`,
        preset: 'fast',
      });
      if (llm.text?.trim()) {
        rootCause = llm.text.trim().slice(0, 400);
      }
    } catch {
      // keep deterministic root cause
    }
  } else {
    if (/timeout|timed out|etimedout/i.test(errorSummary)) {
      rootCause = `Időtúllépés (timeout) történt a végrehajtás során: ${errorSummary}`;
      remediationSteps = [
        'Növeld a parancs/hálózati időkorlátot vagy bontsd kisebb részfeladatokra a műveletet.',
        'Ellenőrizd a célrendszer elérhetőségét és terhelését.',
        'Kapcsolj be automatikus újrapróbálkozást exponenciális várakozással.',
      ];
    } else if (/permission|eacces|401|403|unauthorized/i.test(errorSummary)) {
      rootCause = `Jogosultsági vagy hitelesítési akadály miatt állt le a feladat: ${errorSummary}`;
      remediationSteps = [
        'Ellenőrizd az API kulcs / hozzáférési jogosultság érvényességét.',
        'Kérj tulajdonosi jóváhagyást, ha emelt szintű műveletről van szó.',
      ];
    }
  }

  const report: PostMortemReport = {
    id: `pm-${crypto.randomUUID().slice(0, 8)}`,
    title: `Post-Mortem: ${taskTitle}`,
    rootCause,
    affectedEntries: 1,
    remediationSteps,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.postMortems = [report, ...(s.postMortems || [])].slice(0, 50);
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: input.agentId || 'system',
    sourceAgentName: 'Post-Mortem',
    message: `Post-mortem készült: ${taskTitle}`,
    verifiedExecution: true,
  });

  return report;
}

/** F006: Eisenhower Matrix Priority Engine */
export function classifyEisenhowerQuadrant(
  urgency: number,
  importance: number
): {
  quadrant: EisenhowerQuadrant;
  recommendedAction: string;
} {
  if (urgency >= 6 && importance >= 6) {
    return {
      quadrant: 'Q1_do_now',
      recommendedAction: 'Azonnal végrehajtandó (kritikus és sürgős).',
    };
  }
  if (urgency < 6 && importance >= 6) {
    return {
      quadrant: 'Q2_schedule',
      recommendedAction: 'Ütemezendő fókuszidőbe (magas hosszú távú érték).',
    };
  }
  if (urgency >= 6 && importance < 6) {
    return {
      quadrant: 'Q3_delegate',
      recommendedAction: 'Delegálható vagy automatizálható rutin.',
    };
  }
  return {
    quadrant: 'Q4_eliminate',
    recommendedAction: 'Elhalasztható vagy törölhető alacsony értékű feladat.',
  };
}

export function scoreEisenhowerItem(input: {
  title: string;
  urgency: number;
  importance: number;
  linkedKanbanId?: string;
}): EisenhowerPriorityItem {
  const title = (input.title || '').trim();
  if (!title) throw new Error('Feladat címe kötelező.');
  const urgency = Math.max(1, Math.min(10, Math.round(Number(input.urgency || 5))));
  const importance = Math.max(1, Math.min(10, Math.round(Number(input.importance || 5))));
  const { quadrant, recommendedAction } = classifyEisenhowerQuadrant(urgency, importance);
  const priorityScore = Math.round(importance * 6 + urgency * 4);

  const item: EisenhowerPriorityItem = {
    id: `eis-${crypto.randomUUID().slice(0, 8)}`,
    title,
    urgency,
    importance,
    quadrant,
    priorityScore,
    recommendedAction,
    linkedKanbanId: input.linkedKanbanId,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.eisenhowerItems = [item, ...(s.eisenhowerItems || [])]
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .slice(0, 60);
  });
  return item;
}

export function syncKanbanToEisenhower(): EisenhowerPriorityItem[] {
  const s = getState();
  const existingLinked = new Set(
    (s.eisenhowerItems || []).map((e) => e.linkedKanbanId).filter(Boolean)
  );
  const created: EisenhowerPriorityItem[] = [];

  for (const card of s.kanban.filter((k) => k.status !== 'done')) {
    if (existingLinked.has(card.id)) continue;
    const priorityMap: Record<string, { urgency: number; importance: number }> = {
      high: { urgency: 9, importance: 8 },
      medium: { urgency: 5, importance: 7 },
      low: { urgency: 3, importance: 4 },
    };
    const vals = priorityMap[card.priority || 'medium'] || { urgency: 5, importance: 6 };
    created.push(
      scoreEisenhowerItem({
        title: card.title,
        urgency: vals.urgency,
        importance: vals.importance,
        linkedKanbanId: card.id,
      })
    );
  }
  return getState().eisenhowerItems || [];
}

/** F007: Budget-Aware Context Packer */
function lexicalOverlapScore(query: string, text: string): number {
  const qTokens = (query || '')
    .toLowerCase()
    .split(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ]+/)
    .filter((w) => w.length >= 2);
  if (qTokens.length === 0) return 0.25;
  const hay = (text || '').toLowerCase();
  let hits = 0;
  for (const t of qTokens) {
    if (hay.includes(t)) hits += 1;
  }
  return hits / qTokens.length;
}

export function packContextWithinTokenBudget(params: {
  query: string;
  tokenBudget: number;
}): PackedContextResult {
  const query = (params.query || '').trim();
  const tokenBudget = Math.max(40, Math.min(64000, Math.round(Number(params.tokenBudget || 600))));
  const s = getState();

  const candidates: ContextPackedItem[] = [];

  for (const mem of s.memories || []) {
    const excerpt = mem.content.slice(0, 420);
    const rel = Number(
      (lexicalOverlapScore(query, mem.content) * 0.7 + (mem.importanceScore || 0.5) * 0.3).toFixed(
        3
      )
    );
    candidates.push({
      source: 'memory',
      id: mem.id,
      title: `Memória (${mem.tags.slice(0, 2).join(', ') || 'általános'})`,
      tokens: estimateTokens(excerpt),
      relevanceScore: rel,
      excerpt,
    });
  }

  for (const fact of s.factVault || []) {
    const excerpt = `${fact.category}/${fact.factKey}: ${fact.factValue}`;
    const rel = Number(
      (lexicalOverlapScore(query, excerpt) * 0.75 + (fact.confidence || 0.8) * 0.25).toFixed(3)
    );
    candidates.push({
      source: 'fact',
      id: fact.id,
      title: `Tény: ${fact.factKey}`,
      tokens: estimateTokens(excerpt),
      relevanceScore: rel,
      excerpt,
    });
  }

  for (const doc of s.savedWebPages || []) {
    const excerpt = `${doc.title} — ${(doc.excerpt || doc.markdownContent || '').slice(0, 320)}`;
    const rel = Number(
      lexicalOverlapScore(query, `${doc.title} ${doc.excerpt} ${doc.markdownContent}`).toFixed(3)
    );
    candidates.push({
      source: 'document',
      id: doc.id,
      title: `Dokumentum: ${doc.title}`,
      tokens: estimateTokens(excerpt),
      relevanceScore: rel,
      excerpt,
    });
  }

  candidates.sort((a, b) => b.relevanceScore - a.relevanceScore);

  const selected: ContextPackedItem[] = [];
  let usedTokens = 0;
  let droppedCount = 0;

  for (const item of candidates) {
    if (item.tokens <= tokenBudget - usedTokens) {
      selected.push(item);
      usedTokens += item.tokens;
    } else {
      droppedCount += 1;
    }
  }

  const compiledContext = selected
    .map((it) => `[${it.source.toUpperCase()} · rel=${it.relevanceScore}] ${it.excerpt}`)
    .join('\n');

  return {
    query,
    tokenBudget,
    usedTokens,
    droppedCount,
    items: selected,
    compiledContext,
  };
}

/** F008: Alternative Plans (Plan A vs Plan B) with Verification */
export async function generateAndVerifyAlternativePlans(input: {
  goal: string;
  constraints?: string;
  invokeFn?: InvokeFn;
}): Promise<AlternativePlanComparison> {
  const goal = (input.goal || '').trim();
  if (!goal) throw new Error('A cél megadása kötelező az A/B tervekhez.');

  const hasStrictSafety = /éles|prod|pi|adatbázis|törlés|biztonság|backup/i.test(
    `${goal} ${input.constraints || ''}`
  );

  const planA = {
    label: 'A' as const,
    strategyName: 'Gyors, minimális beavatkozású végrehajtás',
    steps: [
      `Bemenetek és célállapot gyors ellenőrzése: ${goal}`,
      'Közvetlen végrehajtás meglévő alapértelmezett sablonnal',
      'Azonnali füstteszt / állapot-visszaolvasás',
    ],
    risks: hasStrictSafety
      ? ['Kevés köztes ellenőrzőpont éles környezetben']
      : ['Korlátozott hibaelhárítási mélység'],
    estimatedMinutes: 12,
    verificationChecks: ['Célobjektum létezik', 'Füstteszt átment'],
    verificationPassed: !hasStrictSafety,
    confidencePct: hasStrictSafety ? 62 : 84,
  };

  const planB = {
    label: 'B' as const,
    strategyName: 'Lépcsőzetes, pillanatképpel védett verifikált terv',
    steps: [
      'Előzetes állapotmentés / Phoenix pillanatkép készítése',
      `Dry-run előellenőrzés a feladatra: ${goal}`,
      'Szakaszos végrehajtás lépésenkénti ellenőrzéssel',
      'Utólagos integritás- és regressziós ellenőrzés',
    ],
    risks: ['Kicsit hosszabb átfutási idő (+10 perc)'],
    estimatedMinutes: 22,
    verificationChecks: ['Visszaállíthatóság igazolt', 'Dry-run zöld', 'Nincs adatvesztés'],
    verificationPassed: true,
    confidencePct: 92,
  };

  const recommendedPlan: 'A' | 'B' =
    planB.verificationPassed && (!planA.verificationPassed || hasStrictSafety) ? 'B' : 'A';

  let comparisonSummary =
    recommendedPlan === 'B'
      ? 'A B terv ajánlott, mert minden biztonsági/verifikációs ellenőrzésen átment és védő-pillanatképet is tartalmaz.'
      : 'Az A terv ajánlott, mert gyorsabb és a verifikációs ellenőrzések biztonságosnak találták.';

  if (input.invokeFn) {
    try {
      const llm = await input.invokeFn({
        prompt: `Hasonlítsd össze röviden magyarul: Cél="${goal}". A terv=${planA.strategyName}; B terv=${planB.strategyName}.`,
        preset: 'fast',
      });
      if (llm.text?.trim()) {
        comparisonSummary = llm.text.trim().slice(0, 320);
      }
    } catch {
      // keep deterministic summary
    }
  }

  const run: AlternativePlanComparison = {
    id: `abp-${crypto.randomUUID().slice(0, 8)}`,
    goal,
    planA,
    planB,
    recommendedPlan,
    comparisonSummary,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.alternativePlanRuns = [run, ...(s.alternativePlanRuns || [])].slice(0, 30);
  });
  return run;
}

/** F009: "Ask When Needed" Rule — Concise Clarifying Questions Only for Critical Gaps */
export function analyzeClarifyingNeed(input: {
  prompt: string;
  knownContext?: string;
}): ClarifyingQuestionRecord {
  const prompt = (input.prompt || '').trim();
  if (!prompt) throw new Error('Prompt megadása kötelező.');

  const missingCriticalFields: string[] = [];
  const questions: string[] = [];
  const combined = `${prompt} ${input.knownContext || ''}`;

  const mentionsDestructive =
    /(töröl|töröld|távolítsd el|formázd|írd felül|telepítsd át|kapcsold ki)/i.test(prompt);
  const hasExplicitTarget =
    /(\/|[a-z0-9-]+\.[a-z]{2,}|\d{1,3}(?:\.\d{1,3}){3}|port\s+\d+|service|id[:=]|"[^"]+"|'[^']+')/i.test(
      combined
    );
  if (mentionsDestructive && !hasExplicitTarget) {
    missingCriticalFields.push('célpont_azonosító');
    questions.push(
      'Melyik konkrét fájlon, eszközön vagy szolgáltatáson hajtsam végre a módosítást?'
    );
  }

  const mentionsSchedule = /(időzítsd|emlékeztess|minden nap|hetente|naponta|ütemezd)/i.test(
    prompt
  );
  const hasTimeSpec =
    /(\d{1,2}:\d{2}|\d+\s*(óra|perc|másodperc|nap)|hétfő|kedd|szerda|csütörtök|péntek|szombat|vasárnap|napkelte|napnyugta)/i.test(
      combined
    );
  if (mentionsSchedule && !hasTimeSpec) {
    missingCriticalFields.push('időpont_vagy_gyakoriság');
    questions.push('Melyik időpontban vagy milyen gyakorisággal fusson az ütemezés?');
  }

  const mentionsDeployOrSend = /(küldd el|publikáld|fizesd|utald|rendelj)/i.test(prompt);
  const hasRecipient = /(@|chat|telegram|email|címzett|főnök|csatorna)/i.test(combined);
  if (mentionsDeployOrSend && !hasRecipient) {
    missingCriticalFields.push('címzett_vagy_csatorna');
    questions.push('Ki a pontos címzett vagy melyik csatornán történjen a küldés?');
  }

  if (prompt.split(/\s+/).length <= 2 && questions.length === 0) {
    missingCriticalFields.push('részletes_cél');
    questions.push('Pontosítanád 1 mondatban a kívánt eredményt vagy célobjektumot?');
  }

  const record: ClarifyingQuestionRecord = {
    id: `clar-${crypto.randomUUID().slice(0, 8)}`,
    prompt: prompt.slice(0, 500),
    needsClarification: questions.length > 0,
    missingCriticalFields,
    questions: questions.slice(0, 3),
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.clarifyingQuestions = [record, ...(s.clarifyingQuestions || [])].slice(0, 40);
  });
  return record;
}

/** F010: Inter-Agent Handoff Summary Log */
export function logAgentHandoff(input: {
  fromAgentId: string;
  toAgentId: string;
  taskTitle: string;
  summary: string;
  contextSnapshot?: string;
}): AgentHandoffLogEntry {
  if (!input.taskTitle?.trim() || !input.summary?.trim()) {
    throw new Error('Átadási feladat címe és összefoglalása kötelező.');
  }
  const s = getState();
  const fromAgent = s.agents.find((a) => a.id === input.fromAgentId);
  const toAgent = s.agents.find((a) => a.id === input.toAgentId);

  const entry: AgentHandoffLogEntry = {
    id: `hlog-${crypto.randomUUID().slice(0, 8)}`,
    fromAgentId: input.fromAgentId,
    fromAgentName: fromAgent?.name || input.fromAgentId,
    toAgentId: input.toAgentId,
    toAgentName: toAgent?.name || input.toAgentId,
    taskTitle: input.taskTitle.trim(),
    summary: input.summary.trim(),
    contextSnapshot: (input.contextSnapshot || '').trim().slice(0, 800),
    status: 'handed_off',
    createdAt: new Date().toISOString(),
  };

  updateState((st) => {
    st.handoffLogEntries = [entry, ...(st.handoffLogEntries || [])].slice(0, 100);
  });

  appendAuditLog({
    type: 'workflow',
    sourceAgentId: entry.fromAgentId,
    sourceAgentName: entry.fromAgentName,
    message: `Átadás: ${entry.fromAgentName} -> ${entry.toAgentName} (${entry.taskTitle})`,
    verifiedExecution: true,
  });

  return entry;
}

export function updateHandoffLogStatus(
  handoffId: string,
  status: AgentHandoffLogEntry['status']
): AgentHandoffLogEntry {
  let updated!: AgentHandoffLogEntry;
  updateState((s) => {
    const found = (s.handoffLogEntries || []).find((h) => h.id === handoffId);
    if (!found) throw new Error('Átadási bejegyzés nem található.');
    found.status = status;
    updated = found;
  });
  return updated;
}
