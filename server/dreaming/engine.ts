import crypto from 'node:crypto';
import type {
  DreamJournalEntry,
  DreamSkillDraft,
  HardwareMetrics,
  MemoryEntry,
  ReflexionSuggestion,
  ShortTermSignal,
} from '../../shared/types';
import { addPersistentMemory, runSalienceDecayAndTiering } from '../memory/vectorStore';
import { invokeWithFailover, type RouterDependencies } from '../providers/router';
import { createAndValidateSkill } from '../skills/loader';
import { appendAuditLog, getState, updateState } from '../state/store';
import { runDreamCreation } from './creator';
import {
  buildDreamCandidates,
  isDreamingDue,
  nextDreamingRun,
  type DreamCandidate,
  type DreamExcerpt,
} from './gates';
import { buildDreamMorningPackage } from './morningPackage';
import { restoreSelfImproveSnapshot, runDreamSelfImprove } from './selfImprove';

export type { DreamCandidate } from './gates';
export { isDreamingDue, nextDreamingRun } from './gates';

export function runLightDreamPhase(
  signals: ShortTermSignal[],
  recentChatExcerpts: Array<string | DreamExcerpt>
): DreamCandidate[] {
  return buildDreamCandidates(signals, recentChatExcerpts);
}

export function runDeepDreamPhase(
  candidates: DreamCandidate[],
  threshold = 0.48,
  vaultBaseDir?: string
): MemoryEntry[] {
  const promoted: MemoryEntry[] = [];
  const state = getState();
  const existingContents = new Set(
    (state.memories || [])
      .filter((m) => m && typeof m.content === 'string')
      .map((m) => m.content.toLowerCase().trim())
  );

  const liveRefs = new Set<string>([
    ...(state.shortTermSignals || []).flatMap((s) => [`signal:${s.id}`, s.sourceRef || '']),
    ...(state.messages || []).map((m) => `message:${m.id}`),
  ]);
  for (const c of candidates || []) {
    if (!c || typeof c !== 'object' || typeof c.content !== 'string') continue;
    // Only Deep writes durable memory, and only when every gate passed and
    // a live source reference still exists (journal/external never source).
    if (!c.eligible || c.score < threshold) continue;
    if (!c.sourceRefs?.some((r) => liveRefs.has(r))) continue;
    if (existingContents.has(c.content.toLowerCase().trim())) continue;

    try {
      const safeTags = Array.isArray(c.tags)
        ? c.tags.filter((t): t is string => typeof t === 'string')
        : [];
      const entry = addPersistentMemory({
        content: c.content,
        entity:
          c.source === 'conversation_excerpt' ? 'Beszélgetés Konszolidáció' : c.source || 'dream',
        tags: Array.from(new Set([...safeTags, 'dream'])),
        links: ['Álmodási Ciklus', ...(c.sourceRefs || [])],
        importanceScore: c.score,
        tier: c.score >= 0.72 ? 'hot' : 'warm',
        vaultBaseDir,
      });
      promoted.push(entry);
      existingContents.add(c.content.toLowerCase().trim());
    } catch (err) {
      appendAuditLog({
        type: 'memory',
        sourceAgentId: 'dreaming-engine',
        sourceAgentName: 'Álmodó Motor',
        message: `Hibás memória jelölt kihagyva a deep dream fázisban: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return promoted;
}

export interface DreamCycleOptions {
  hardware?: HardwareMetrics;
  routerDeps?: RouterDependencies;
  vaultBaseDir?: string;
  forceRun?: boolean;
}

export interface DreamCycleOutcome {
  executed: boolean;
  skippedReason?: string;
  journalEntry?: DreamJournalEntry;
  lightCount: number;
  deepPromotedCount: number;
  decayStats?: { decayed: number; cooledToCold: number; warmedToWarm: number };
}

/** M13: Promote a DreamSkillDraft directly into verified Skills Factory */
export function promoteDreamSkillDraft(draftId: string) {
  const state = getState();
  const draft = state.dreamSkillDrafts.find((d) => d.id === draftId);
  if (!draft) throw new Error('Álom skill tervezet nem található.');
  const sk = createAndValidateSkill({
    name: draft.name,
    description: draft.description,
    code: draft.suggestedCode,
    testCode: draft.testCode,
    createdByAgentId: 'dreaming-engine',
  });
  updateState((s) => {
    const ref = s.dreamSkillDrafts.find((d) => d.id === draftId);
    if (ref) {
      ref.promotedSkillId = sk.id;
      ref.testPassed = sk.testPassed;
      ref.testReport = sk.testReport;
    }
  });
  return sk;
}

/** Ú22: Apply a Reflexion prompt optimization suggestion to an agent */
export function applyReflexionSuggestion(suggestionId: string) {
  const state = getState();
  const sug = state.reflexionSuggestions.find((r) => r.id === suggestionId);
  if (!sug) throw new Error('Reflexion javaslat nem található.');
  updateState((s) => {
    const ag = s.agents.find((a) => a.id === sug.agentId);
    if (ag) {
      ag.systemPrompt = sug.proposedPrompt;
      ag.updatedAt = new Date().toISOString();
    }
    const ref = s.reflexionSuggestions.find((r) => r.id === suggestionId);
    if (ref) ref.applied = true;
  });
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'reflexion-engine',
    sourceAgentName: 'Önjavító Reflexion',
    message: `Ágens (${sug.agentName}) system prompt frissítve a Reflexion elemzés alapján.`,
    verifiedExecution: true,
  });
  return getState().agents.find((a) => a.id === sug.agentId);
}

export function getDreamingStatus() {
  const s = getState();
  const due = isDreamingDue(s.settings);
  return {
    enabled: s.settings.dreamingEnabled !== false,
    scheduleTime: s.settings.dreamingScheduleTime || '03:00',
    timezone: s.settings.dreamingTimezone || 'Europe/Budapest',
    costLimitUsd: s.settings.dreamingCostLimitUsd ?? 0.5,
    tokenLimit: s.settings.dreamingTokenLimit ?? 4000,
    lastRunAt: s.settings.lastDreamingAt || s.dreamJournal[0]?.timestamp || null,
    nextRunAt: due.nextRunAt,
    due: due.due,
    lastCandidateCount: s.settings.dreamingLastCandidateCount ?? 0,
    lastPromotedCount: s.settings.dreamingLastPromotedCount ?? 0,
    pendingSignals: (s.shortTermSignals || []).length,
  };
}

/** Preview only: what Deep would promote and why. Writes nothing. */
export function previewDreamPromotion() {
  const s = getState();
  const candidates = buildDreamCandidates(s.shortTermSignals || [], userExcerpts(s));
  return {
    candidates,
    wouldPromote: candidates.filter((c) => c.eligible),
    rejected: candidates.filter((c) => !c.eligible),
  };
}

function userExcerpts(s: ReturnType<typeof getState>): DreamExcerpt[] {
  return (s.messages || [])
    .filter(
      (m) =>
        m.senderType === 'user' && typeof m.content === 'string' && m.content.trim().length > 12
    )
    .slice(-16)
    .map((m) => ({
      content: m.content.slice(0, 280),
      sourceRef: `message:${m.id}`,
      createdAt: m.timestamp,
      origin: 'user' as const,
    }));
}

/** Restore a dreaming cycle: remove its promoted memories, restore signals. */
export function restoreDreamingCycle(restorePointId: string) {
  const point = (getState().dreamRestorePoints || []).find((r) => r.id === restorePointId);
  if (!point) throw new Error('Álmodás visszaállítási pont nem található.');
  if (point.restoredAt) throw new Error('Ez a visszaállítási pont már fel lett használva.');
  restoreSelfImproveSnapshot(point.selfImproveSnapshot);
  updateState((s) => {
    s.memories = s.memories.filter((m) => !point.promotedMemoryIds.includes(m.id));
    s.shortTermSignals = point.signalSnapshot;
    const ref = (s.dreamRestorePoints || []).find((r) => r.id === restorePointId);
    if (ref) ref.restoredAt = new Date().toISOString();
  });
  appendAuditLog({
    type: 'memory',
    sourceAgentId: 'dreaming-engine',
    sourceAgentName: 'Álmodó Motor',
    message: `Álmodás visszaállítva (${point.promotedMemoryIds.length} tartós emlék eltávolítva).`,
    verifiedExecution: true,
  });
  return point;
}

let dreamingRunInFlight = false;

/** Run lock (P9): overlapping scheduler/manual cycles never run twice. */
export async function runDreamingCycle(opts: DreamCycleOptions = {}): Promise<DreamCycleOutcome> {
  if (dreamingRunInFlight) {
    return {
      executed: false,
      skippedReason: 'Álmodás már fut (futás-zár)',
      lightCount: 0,
      deepPromotedCount: 0,
    };
  }
  dreamingRunInFlight = true;
  try {
    return await runDreamingCycleInner(opts);
  } finally {
    dreamingRunInFlight = false;
  }
}

async function runDreamingCycleInner(opts: DreamCycleOptions = {}): Promise<DreamCycleOutcome> {
  const state = getState();

  if (!opts.forceRun && state.settings.dreamingEnabled === false) {
    return {
      executed: false,
      skippedReason: 'Álmodás kikapcsolva',
      lightCount: 0,
      deepPromotedCount: 0,
    };
  }
  if (state.settings.killSwitchActive) {
    return {
      executed: false,
      skippedReason: 'Kill switch aktív',
      lightCount: 0,
      deepPromotedCount: 0,
    };
  }

  if (!opts.forceRun && opts.hardware) {
    if (
      opts.hardware.temperatureCelsius !== null &&
      opts.hardware.temperatureCelsius >= state.settings.thermalThrottleCelsius
    ) {
      return {
        executed: false,
        skippedReason: `Termikus védelem (${opts.hardware.temperatureCelsius}°C >= ${state.settings.thermalThrottleCelsius}°C)`,
        lightCount: 0,
        deepPromotedCount: 0,
      };
    }
    if (
      opts.hardware.batteryPercent !== null &&
      opts.hardware.isCharging === false &&
      opts.hardware.batteryPercent <= state.settings.batteryThrottlePercent
    ) {
      return {
        executed: false,
        skippedReason: `Akkumulátor-kímélő mód (${opts.hardware.batteryPercent}% <= ${state.settings.batteryThrottlePercent}%)`,
        lightCount: 0,
        deepPromotedCount: 0,
      };
    }
  }

  if (
    state.settings.dailyCostLimitEnabled &&
    state.settings.dailySpendUsd >= state.settings.dailyCostLimitUsd
  ) {
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'dreaming-engine',
      sourceAgentName: 'Álmodó Motor',
      message: `Álmodási ciklus leállítva: napi globális költséglimit elérve ($${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}).`,
    });
    return {
      executed: false,
      skippedReason: 'Napi globális költséglimit elérve',
      lightCount: 0,
      deepPromotedCount: 0,
    };
  }

  // 1. Light Phase (fault-tolerant)
  let lightCandidates: DreamCandidate[] = [];
  let promoted: MemoryEntry[] = [];
  let decayStats = { decayed: 0, cooledToCold: 0, warmedToWarm: 0 };
  let restorePointId: string | undefined;
  try {
    lightCandidates = runLightDreamPhase(state.shortTermSignals || [], userExcerpts(state));

    // Restore point before any durable write (audit hash chain covers it).
    restorePointId = crypto.randomUUID();
    const snapshot = [...(state.shortTermSignals || [])];
    // 2. Deep Phase: only Deep writes, only gate-passing live-sourced items.
    promoted = runDeepDreamPhase(lightCandidates, 0.55, opts.vaultBaseDir);
    updateState((s) => {
      s.dreamRestorePoints = [
        {
          id: restorePointId!,
          createdAt: new Date().toISOString(),
          promotedMemoryIds: promoted.map((m) => m.id),
          signalSnapshot: snapshot,
        },
        ...(s.dreamRestorePoints || []),
      ].slice(0, 10);
    });

    // Decay & Tiering
    decayStats = runSalienceDecayAndTiering();
  } catch (dreamErr) {
    appendAuditLog({
      type: 'memory',
      sourceAgentId: 'dreaming-engine',
      sourceAgentName: 'Álmodó Motor',
      message: `Álmodási ciklus részleges hiba (a szerver fut tovább): ${dreamErr instanceof Error ? dreamErr.message : String(dreamErr)}`,
    });
  }
  const contradictionsResolved = promoted.filter((m) => Boolean(m.supersedesId)).length;

  const promotedContents = new Set(promoted.map((m) => m.content.toLowerCase().trim()));
  updateState((s) => {
    s.shortTermSignals = (s.shortTermSignals || []).filter(
      (sig) =>
        !promotedContents.has(sig.content.toLowerCase().trim()) &&
        Date.now() - Date.parse(sig.createdAt) < 14 * 86_400_000
    );
  });

  // 3. REM Phase + M13 Skill Draft + Ú22 Reflexion
  const themes = Array.from(new Set(lightCandidates.flatMap((c) => c.tags))).slice(0, 5);
  const openTodo = state.kanban.filter((c) => c.status === 'todo' && !c.archived).slice(0, 3);
  let narrative = `REM szintézis: ${lightCandidates.length} jelöltelem átnézve, ${promoted.length} tartós emlék rögzítve (${contradictionsResolved} ellentmondás feloldva, ${decayStats.decayed} decay).`;
  let costUsd = 0;
  let usedLocalOllama = false;
  let skillDraftsCreated = 0;
  const creation = runDreamCreation();
  skillDraftsCreated = creation.skillsCreated.length;
  // 0.7.1: nightly self-improvement (measure, propose, safe optimizations).
  const selfImprove = runDreamSelfImprove();
  if (restorePointId) {
    updateState((s) => {
      const point = (s.dreamRestorePoints || []).find((r) => r.id === restorePointId);
      if (point) point.selfImproveSnapshot = selfImprove.snapshot;
    });
  }

  // Ú22: Reflexion prompt check for agents with supervisor discrepancies or tool failures
  const recentFailures = state.auditLogs
    .slice(-30)
    .filter((l) => l.type === 'supervisor' || /\bHIBA\b/i.test(l.message));
  const targetUserAgent = state.agents.find((a) => !a.isSupervisor && a.active);
  if (recentFailures.length > 0 && targetUserAgent) {
    const alreadyPending = getState().reflexionSuggestions.some(
      (r) => !r.applied && r.agentId === targetUserAgent.id
    );
    if (!alreadyPending) {
      const sug: ReflexionSuggestion = {
        id: `refl-${crypto.randomUUID().slice(0, 6)}`,
        agentId: targetUserAgent.id,
        agentName: targetUserAgent.name,
        reason: `${recentFailures.length} naplózott hiba vagy felügyelői eltérés észlelve az utolsó ciklusban.`,
        currentPromptSnippet: targetUserAgent.systemPrompt.slice(0, 140),
        proposedPrompt: `${targetUserAgent.systemPrompt}\n\n[Reflexion Önkorrekciós Szabály]: Mindig használj valós eszközt (<tool_call> vagy tool) fájlműveletekhez és rendszerparancsokhoz, ellenőrizd a visszatérési értéket, és ha hiányzik egy bináris vagy kulcs, jelezd pontosan.`,
        createdAt: new Date().toISOString(),
      };
      updateState((s) => {
        s.reflexionSuggestions.unshift(sug);
        s.reflexionSuggestions = s.reflexionSuggestions.slice(0, 15);
      });
    }
  }

  const dreamingCap = state.settings.dreamingCostLimitUsd ?? 0.5;
  const tokenCap = state.settings.dreamingTokenLimit ?? 4000;
  const dailyRemaining = state.settings.dailyCostLimitEnabled
    ? state.settings.dailyCostLimitUsd - state.settings.dailySpendUsd
    : Number.POSITIVE_INFINITY;
  if (lightCandidates.length > 0 && dreamingCap > 0 && tokenCap > 0 && dailyRemaining > 0) {
    try {
      const llmRes = await invokeWithFailover(
        {
          complexity: 'simple',
          // Per-run caps actually reach the provider call (P9): output
          // tokens are capped at the provider, cost cap is checked on
          // the result and audited if exceeded.
          maxOutputTokens: Math.max(64, Math.min(tokenCap, 1024)),
          maxCostUsd: Math.min(dreamingCap, dailyRemaining),
          prompt: `Készíts egy rövid, 2-3 mondatos, ember számára olvasható álomnapló-összefoglalót az alábbi napi emlékekből, témákból (${themes.join(', ') || 'általános'}) és nyitott Kanban feladatokból (${openTodo.map((c) => c.title).join(', ') || 'nincs'}):\n${lightCandidates
            .slice(0, 6)
            .map((c) => `- ${c.content}`)
            .join('\n')}`,
          systemInstruction:
            'Rövid, tényszerű álomnapló-összefoglalót írsz magyarul az emberi felhasználó számára.',
        },
        opts.routerDeps
      );
      if (llmRes.text.trim()) {
        narrative = llmRes.text.trim();
      }
      costUsd = llmRes.costUsd;
      if (costUsd > Math.min(dreamingCap, dailyRemaining)) {
        appendAuditLog({
          type: 'system',
          sourceAgentId: 'dreaming-engine',
          sourceAgentName: 'Álmodó Motor',
          message: `Álmodás LLM költség ($${costUsd.toFixed(4)}) meghaladta a futásonkénti plafont ($${Math.min(dreamingCap, dailyRemaining).toFixed(4)}); determinisztikus összefoglalót tartottam meg.`,
        });
        narrative = `REM szintézis: ${lightCandidates.length} jelöltelem átnézve, ${promoted.length} tartós emlék rögzítve.`;
      }
      usedLocalOllama = llmRes.provider === 'ollama';
    } catch {
      // Deterministic summary kept when no LLM provider configured
    }
  }

  const morningPackage = buildDreamMorningPackage(getState());
  const morningDigest = [
    morningPackage.text,
    ...creation.reportLines,
    ...selfImprove.reportLines,
    `Mit tanultam éjjel (${new Date().toLocaleDateString('hu-HU')}):`,
    promoted.length > 0
      ? `• ${promoted.length} új tartós emlék elmentve (${promoted
          .slice(0, 3)
          .map((p) => p.entity)
          .join(', ')})`
      : '• Nem keletkezett új tartós emlék ebben a ciklusban',
    contradictionsResolved > 0
      ? `• ${contradictionsResolved} elavult információ felülírva frissebb ténnyel`
      : null,
    null,
    themes.length > 0 ? `• Fő témák: ${themes.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const journalEntry: DreamJournalEntry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    phaseSummary: {
      lightCandidates: lightCandidates.length,
      deepPromoted: promoted.length,
      remThemes: themes,
      contradictionsResolved,
      skillDraftsCreated,
      rejectedCandidates: lightCandidates.filter((c) => !c.eligible).length,
      restorePointId,
    },
    morningPackage: morningPackage.text,
    narrative,
    morningDigest,
    costUsd,
    usedLocalOllama,
  };

  updateState((s) => {
    s.dreamJournal.unshift(journalEntry);
    s.settings.lastDreamingAt = journalEntry.timestamp;
    s.settings.dreamingLastCandidateCount = lightCandidates.length;
    s.settings.dreamingLastPromotedCount = promoted.length;
  });

  appendAuditLog({
    type: 'memory',
    sourceAgentId: 'dreaming-engine',
    sourceAgentName: 'Álmodó Motor',
    message: `Álmodás kész (Light: ${lightCandidates.length}, Deep: ${promoted.length}, Ellentmondás: ${contradictionsResolved}, Skill draft: ${skillDraftsCreated})`,
    verifiedExecution: true,
  });

  return {
    executed: true,
    journalEntry,
    lightCount: lightCandidates.length,
    deepPromotedCount: promoted.length,
    decayStats,
  };
}
