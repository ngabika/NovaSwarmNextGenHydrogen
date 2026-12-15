import {
  type KanbanCard,
  type NightShiftChangeRecord,
  type NightShiftMorningReport,
  type NightShiftRun,
  type TimeCapsuleDigest,
} from '../../shared/types';
import { maskSensitiveIdentifiers } from '../memory/preferences';
import { type RouterDependencies } from '../providers/router';
import {
  createSecuritySnapshot,
  isSystemLockedDown,
  notifyExceptionToTelegram,
} from '../security/totalAutonomy';
import { appendAuditLog, getState, getTelegramTokenSecret, updateState } from '../state/store';
import { buildOrRefreshWorldModel, consolidateAndFlagStaleMemories } from './autonomyOrchestrator';
import crypto from 'node:crypto';
import { runAutonomousKanbanWorkerTick } from './agentThreadsKanban';

export async function runNightShiftCycle(
  routerDeps?: RouterDependencies,
  opts?: { telegramSender?: (text: string) => Promise<unknown> }
): Promise<NightShiftRun> {
  const startedAt = new Date().toISOString();
  const actionsTaken: string[] = [];
  const changes: NightShiftChangeRecord[] = [];
  const failedItems: string[] = [];
  const needsReview: string[] = [];
  let tasksCompleted = 0;

  if (isSystemLockedDown()) {
    return {
      id: `night-${crypto.randomUUID().slice(0, 6)}`,
      startedAt,
      completedAt: new Date().toISOString(),
      tasksCompleted: 0,
      reportSummary: 'Éjszakai Műszak kihagyva: Vészleállítás (LOCKDOWN) aktív.',
      actionsTaken: ['LOCKDOWN miatt leállítva'],
      changes: [],
      failedItems: [],
      needsReview: ['LOCKDOWN aktív'],
    };
  }

  const snap = createSecuritySnapshot(
    'Éjszakai Műszak előtti biztonsági pillanatkép',
    'night-shift'
  );
  const state = getState();
  const todoCount = state.kanban.filter((c) => !c.archived && c.status === 'todo').length;
  const maxBatch = Math.min(2, todoCount);

  for (let i = 0; i < maxBatch; i++) {
    const beforeDoneIds = new Set(getState().kanban.map((c) => c.id));
    const snapshotCards = new Map(
      getState()
        .kanban.filter((c) => c.status === 'todo')
        .map((c) => [c.id, JSON.stringify(c)])
    );
    const tick = await runAutonomousKanbanWorkerTick(routerDeps);
    if (tick.worked && tick.cardId) {
      tasksCompleted += 1;
      const doneCard = getState().kanban.find((c) => c.id === tick.cardId);
      const summary = `Kanban feladat teljesítve: ${doneCard?.title || tick.cardId}`;
      actionsTaken.push(summary);
      changes.push({
        id: `nchg-${crypto.randomUUID().slice(0, 6)}`,
        summary,
        targetType: 'kanban',
        targetId: tick.cardId,
        snapshotId: snap.id,
        previousStateJson: snapshotCards.get(tick.cardId),
        rolledBack: false,
      });
    } else {
      if (tick.cardId && beforeDoneIds.has(tick.cardId)) {
        const errLine = `Kanban sikertelen (${tick.cardId}): ${tick.reason || 'ismeretlen hiba'}`;
        failedItems.push(errLine);
        needsReview.push(errLine);
      }
      break;
    }
  }

  const memoriesBeforeMap = new Map(
    getState().memories.map((m) => [
      m.id,
      { tier: m.tier, supersededBy: m.supersededBy, tags: [...m.tags] },
    ])
  );
  const memHygiene = consolidateAndFlagStaleMemories();
  if (memHygiene.consolidatedCount > 0 || memHygiene.staleFlaggedCount > 0) {
    const changedMems = getState()
      .memories.filter((m) => {
        const prev = memoriesBeforeMap.get(m.id);
        return (
          prev &&
          (prev.tier !== m.tier ||
            prev.supersededBy !== m.supersededBy ||
            prev.tags.length !== m.tags.length)
        );
      })
      .map((m) => ({ id: m.id, prev: memoriesBeforeMap.get(m.id)! }));
    const summary = `Memória higiénia: ${memHygiene.consolidatedCount} duplikátum konszolidálva, ${memHygiene.staleFlaggedCount} elavult jelölve.`;
    actionsTaken.push(summary);
    changes.push({
      id: `nchg-${crypto.randomUUID().slice(0, 6)}`,
      summary,
      targetType: 'memory',
      targetId: 'memory-hygiene',
      snapshotId: snap.id,
      previousStateJson: JSON.stringify(changedMems),
      rolledBack: false,
    });
  }

  const wm = buildOrRefreshWorldModel();
  if (wm.anomalies.length > 0) {
    actionsTaken.push(
      `Világmodell anomáliák (${wm.anomalies.length} db): ${wm.anomalies.slice(0, 2).join('; ')}`
    );
    for (const anom of wm.anomalies.slice(0, 5)) {
      needsReview.push(anom);
    }
  }

  if (state.memories.length > 0) {
    actionsTaken.push(`${state.memories.length} memória elem átnézve az éjszakai ciklusban.`);
  }

  const reportSummary =
    tasksCompleted > 0
      ? `Éjszakai Műszak kész: ${tasksCompleted} Kanban feladat autonóm módon feldolgozva.`
      : `Éjszakai Műszak kész: nincs feldolgozandó várakozó Kanban kártya (${state.memories.length} memória aktív).`;

  const run: NightShiftRun = {
    id: `night-${crypto.randomUUID().slice(0, 6)}`,
    startedAt,
    completedAt: new Date().toISOString(),
    tasksCompleted,
    reportSummary,
    actionsTaken,
    snapshotIdBefore: snap.id,
    changes,
    failedItems,
    needsReview,
  };

  updateState((s) => {
    s.nightShiftRuns.unshift(run);
    if (s.nightShiftRuns.length > 30) s.nightShiftRuns = s.nightShiftRuns.slice(0, 30);
    s.settings.lastNightShiftAt = run.completedAt;
  });

  appendAuditLog({
    type: 'nightshift',
    sourceAgentId: 'night-shift',
    sourceAgentName: 'Éjszakai Műszak',
    message: `${reportSummary} (Snapshot: ${snap.id}, módosítások: ${changes.length})`,
    verifiedExecution: true,
  });

  if (
    getState().settings.morningNightReportEnabled !== false &&
    (changes.length > 0 || failedItems.length > 0 || needsReview.length > 0)
  ) {
    const tgBrief = [
      `🌅 [Mit csinált az éjjel]`,
      reportSummary,
      changes.length > 0
        ? `Változások (${changes.length}): ${changes
            .slice(0, 4)
            .map((c) => `• ${c.summary}`)
            .join('\n')}`
        : '',
      failedItems.length > 0 ? `Hibák: ${failedItems.join('; ')}` : '',
      needsReview.length > 0 ? `Ellenőrzésre vár: ${needsReview.slice(0, 3).join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (opts?.telegramSender) {
      await opts.telegramSender(tgBrief).catch(() => {});
    } else if (getTelegramTokenSecret()) {
      await notifyExceptionToTelegram(tgBrief, true).catch(() => {});
    }
  }

  return run;
}

/** B5: Build Morning Night-Shift Report ("Mit csinált az éjjel") */
export function buildNightShiftMorningReport(runId?: string): NightShiftMorningReport | null {
  const s = getState();
  if (s.settings.morningNightReportEnabled === false && !runId) {
    return null;
  }
  const run = runId ? s.nightShiftRuns.find((r) => r.id === runId) : s.nightShiftRuns[0];
  if (!run) return null;

  return {
    runId: run.id,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
    headline: run.reportSummary,
    completedCount: run.tasksCompleted,
    failedCount: run.failedItems?.length ?? 0,
    needsReviewCount: run.needsReview?.length ?? 0,
    changes: run.changes || [],
    failedItems: run.failedItems || [],
    needsReview: run.needsReview || [],
    snapshotIdBefore: run.snapshotIdBefore,
  };
}

/** Concise single-message Morning Brief (07:00 Telegram summary: calendar + Kanban deadlines) */
export function buildMorningBriefMessage(now: Date = new Date()): string {
  const s = getState();
  const tz = s.settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
  const dateLabel = new Intl.DateTimeFormat('hu-HU', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  }).format(now);

  const todayEvents = (s.calendarEvents || [])
    .filter((ev) => {
      if (!ev?.startAt) return false;
      const ms = Date.parse(ev.startAt);
      if (Number.isNaN(ms)) return false;
      const evDay = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms));
      return evDay === dayKey;
    })
    .slice(0, 5);

  const openTasks = (s.kanban || [])
    .filter((c) => c && c.status !== 'done')
    .sort((a, b) => {
      const rank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
      return (rank[a.priority || ''] ?? 4) - (rank[b.priority || ''] ?? 4);
    })
    .slice(0, 5);

  const eventLines =
    todayEvents.length > 0
      ? todayEvents.map(
          (ev) =>
            `• ${maskSensitiveIdentifiers(ev.title)} (${ev.startAt.slice(11, 16) || 'egész nap'})`
        )
      : ['• Nincs mai naptáresemény'];

  const taskLines =
    openTasks.length > 0
      ? openTasks.map((c) => `• [${c.priority}] ${maskSensitiveIdentifiers(c.title)} (${c.status})`)
      : ['• Nincs nyitott határidős feladat'];

  return [
    `🌅 Reggeli összefoglaló — ${dateLabel}`,
    '',
    'Naptár (ma):',
    ...eventLines,
    '',
    'Kanban prioritások / határidők:',
    ...taskLines,
  ].join('\n');
}

/** B5: 1-Click Rollback for a specific Night Shift change */
export function rollbackNightShiftChange(
  runId: string,
  changeId: string
): { ok: boolean; message: string; change?: NightShiftChangeRecord } {
  const state = getState();
  const run =
    state.nightShiftRuns.find((r) => r.id === runId) ||
    state.nightShiftRuns.find((r) => r.changes?.some((c) => c.id === changeId));
  if (!run) {
    return { ok: false, message: 'Éjszakai műszak futás nem található.' };
  }
  const change = (run.changes || []).find((c) => c.id === changeId);
  if (!change) {
    return { ok: false, message: `Módosítás nem található: ${changeId}` };
  }
  if (change.rolledBack) {
    return { ok: false, message: 'Ez a módosítás már vissza lett állítva.', change };
  }

  const now = new Date().toISOString();
  if (change.targetType === 'kanban' && change.previousStateJson) {
    const prevCard = JSON.parse(change.previousStateJson) as KanbanCard;
    updateState((s) => {
      const idx = s.kanban.findIndex((c) => c.id === change.targetId);
      if (idx >= 0) {
        s.kanban[idx] = { ...prevCard, updatedAt: now };
      } else {
        s.kanban.unshift({ ...prevCard, updatedAt: now });
      }
      const rRef = s.nightShiftRuns.find((r) => r.id === run.id);
      const cRef = rRef?.changes?.find((c) => c.id === changeId);
      if (cRef) {
        cRef.rolledBack = true;
        cRef.rolledBackAt = now;
      }
    });
  } else if (change.targetType === 'memory' && change.previousStateJson) {
    const prevMems = JSON.parse(change.previousStateJson) as Array<{
      id: string;
      prev: { tier?: 'hot' | 'warm' | 'cold' | 'shared'; supersededBy?: string; tags: string[] };
    }>;
    const byId = new Map(prevMems.map((x) => [x.id, x.prev]));
    updateState((s) => {
      for (const m of s.memories) {
        const orig = byId.get(m.id);
        if (orig) {
          m.tier = orig.tier;
          m.supersededBy = orig.supersededBy;
          m.tags = [...orig.tags];
        }
      }
      const rRef = s.nightShiftRuns.find((r) => r.id === run.id);
      const cRef = rRef?.changes?.find((c) => c.id === changeId);
      if (cRef) {
        cRef.rolledBack = true;
        cRef.rolledBackAt = now;
      }
    });
  } else {
    updateState((s) => {
      const rRef = s.nightShiftRuns.find((r) => r.id === run.id);
      const cRef = rRef?.changes?.find((c) => c.id === changeId);
      if (cRef) {
        cRef.rolledBack = true;
        cRef.rolledBackAt = now;
      }
    });
  }

  const updatedChange = getState()
    .nightShiftRuns.find((r) => r.id === run.id)
    ?.changes?.find((c) => c.id === changeId);

  appendAuditLog({
    type: 'nightshift',
    sourceAgentId: 'night-shift-rollback',
    sourceAgentName: 'Éjszakai Műszak Visszaállítás',
    message: `1-kattintásos visszaállítás végrehajtva: ${change.summary} (${change.targetType}:${change.targetId})`,
    verifiedExecution: true,
  });

  return {
    ok: true,
    message: `Visszaállítva: ${change.summary}`,
    change: updatedChange,
  };
}

/** Ú157: Time Capsule Weekly Digest */
export function generateWeeklyTimeCapsule(): TimeCapsuleDigest {
  const state = getState();
  const weekAgoMs = Date.now() - 7 * 24 * 3_600_000;
  const msgCount = state.messages.filter((m) => Date.parse(m.timestamp) >= weekAgoMs).length;
  const completedTasks = state.kanban.filter(
    (c) => c.status === 'done' && Date.parse(c.updatedAt) >= weekAgoMs
  ).length;
  const newMemories = state.memories.filter((m) => Date.parse(m.createdAt) >= weekAgoMs).length;

  const summaryMarkdown = [
    `# Heti Időkapszula (${new Date().toISOString().slice(0, 10)})`,
    `- Feldolgozott üzenetek (7 nap): **${msgCount}**`,
    `- Befejezett Kanban feladatok: **${completedTasks}**`,
    `- Újonnan rögzített memóriák: **${newMemories}**`,
    `- Éjszakai Műszak futások: **${state.nightShiftRuns.length}**`,
    `- Aktív költségkeret használat: **$${state.settings.dailySpendUsd.toFixed(4)} / $${state.settings.dailyCostLimitUsd.toFixed(2)}**`,
  ].join('\n');

  const capsule: TimeCapsuleDigest = {
    id: `cap-${crypto.randomUUID().slice(0, 6)}`,
    periodLabel: `7 napos összegzés (${new Date().toISOString().slice(0, 10)})`,
    completedTasks,
    newMemories,
    spendUsd: state.settings.dailySpendUsd,
    summaryMarkdown,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.timeCapsules.unshift(capsule);
    if (s.timeCapsules.length > 20) s.timeCapsules = s.timeCapsules.slice(0, 20);
  });

  return capsule;
}
