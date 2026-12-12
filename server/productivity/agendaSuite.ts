import crypto from 'node:crypto';
import type {
  GtdBucket,
  GtdRecurrence,
  GtdTaskItem,
  IdeaItem,
  MeetingBriefRecord,
  PomodoroTimerSession,
  WeeklyReviewSnapshot,
} from '../../shared/types';
import { fetchOpenMeteoWeather } from '../power/universalSuite';
import { invokeWithFailover } from '../providers/router';
import { appendAuditLog, getState, updateState } from '../state/store';

function addDaysIso(baseIsoOrNow: string | null | undefined, days: number): string {
  const baseMs =
    baseIsoOrNow && Number.isFinite(Date.parse(baseIsoOrNow))
      ? Date.parse(baseIsoOrNow)
      : Date.now();
  return new Date(baseMs + days * 86_400_000).toISOString();
}

function addRecurrenceDate(
  dueAt: string | null | undefined,
  recurrence: GtdRecurrence
): string | null {
  if (recurrence === 'none') return null;
  const base = dueAt && Number.isFinite(Date.parse(dueAt)) ? new Date(dueAt) : new Date();
  if (recurrence === 'daily') base.setUTCDate(base.getUTCDate() + 1);
  else if (recurrence === 'weekly') base.setUTCDate(base.getUTCDate() + 7);
  else if (recurrence === 'monthly') base.setUTCMonth(base.getUTCMonth() + 1);
  return base.toISOString();
}

// ============================================================================
// F101: Reggeli kezdőcsomag (időjárás, naptár, teendők, hírek)
// ============================================================================

export async function buildMorningStarterPack(opts?: { skipNetwork?: boolean }): Promise<{
  dateIso: string;
  location: string;
  weatherSummary: string;
  todayEvents: Array<{ id: string; title: string; startAt: string }>;
  openTasks: Array<{ id: string; title: string; priority: string; bucket: string }>;
  dueBillsCount: number;
  newsHeadlines: Array<{ title: string; source: string; link: string }>;
  focusGuardActive: boolean;
}> {
  const s = getState();
  const today = new Date().toISOString().slice(0, 10);
  const location = s.settings.weatherLocation || 'Budapest';

  let weatherSummary = `${location}: Helyi napirend mód (élő időjárás lekérés mellőzve)`;
  if (!opts?.skipNetwork) {
    try {
      const w = await fetchOpenMeteoWeather(location);
      weatherSummary = w.ok
        ? `${w.location}: ${w.condition || 'Ismeretlen'}${w.temperatureC !== undefined ? `, ${w.temperatureC}°C` : ''}`
        : `${location}: ${w.error || 'Időjárás nem elérhető'}`;
    } catch {
      weatherSummary = `${location}: Időjárás jelenleg offline (${s.settings.defaultSolarLat ?? 47.5}, ${s.settings.defaultSolarLon ?? 19.0})`;
    }
  }

  const todayEvents = (s.calendarEvents || [])
    .filter((ev) => ev.startAt.startsWith(today))
    .map((ev) => ({ id: ev.id, title: ev.title, startAt: ev.startAt }));

  const openGtd = (s.gtdTasks || [])
    .filter((t) => t.status === 'open')
    .slice(0, 8)
    .map((t) => ({ id: t.id, title: t.title, priority: t.priority, bucket: t.bucket }));

  const openKanban = (s.kanban || [])
    .filter((k) => !k.archived && k.status !== 'done')
    .slice(0, 5)
    .map((k) => ({ id: k.id, title: k.title, priority: k.priority || 'medium', bucket: 'kanban' }));

  const dueBillsCount = (s.utilityBillReminders || []).filter(
    (b) => !b.paid && b.dueDate <= addDaysIso(null, 5).slice(0, 10)
  ).length;

  const newsHeadlines = (s.rssFeedItems || []).slice(0, 5).map((n) => ({
    title: n.title,
    source: n.feedId || 'RSS',
    link: n.link,
  }));

  return {
    dateIso: today,
    location,
    weatherSummary,
    todayEvents,
    openTasks: [...openGtd, ...openKanban].slice(0, 12),
    dueBillsCount,
    newsHeadlines,
    focusGuardActive: isFocusGuardCurrentlyActive(),
  };
}

// ============================================================================
// F102: Teendőlista (GTD), ismétlődők, projektek
// ============================================================================

export function upsertGtdTask(input: {
  id?: string;
  title: string;
  notes?: string;
  bucket?: GtdBucket;
  project?: string;
  priority?: 'low' | 'medium' | 'high';
  dueAt?: string | null;
  recurrence?: GtdRecurrence;
  source?: GtdTaskItem['source'];
}): GtdTaskItem {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('A feladat címe kötelező.');
  const now = new Date().toISOString();
  let saved!: GtdTaskItem;

  updateState((s) => {
    s.gtdTasks = s.gtdTasks || [];
    const idx = input.id ? s.gtdTasks.findIndex((t) => t.id === input.id) : -1;
    const prev = idx >= 0 ? s.gtdTasks[idx] : undefined;
    saved = {
      id: prev?.id || input.id || crypto.randomUUID(),
      title,
      notes: input.notes !== undefined ? input.notes : prev?.notes,
      bucket: input.bucket || prev?.bucket || (input.project ? 'project' : 'next_actions'),
      project: input.project !== undefined ? input.project.trim() || undefined : prev?.project,
      priority: input.priority || prev?.priority || 'medium',
      dueAt: input.dueAt !== undefined ? input.dueAt : (prev?.dueAt ?? null),
      recurrence: input.recurrence || prev?.recurrence || 'none',
      status: prev?.status || 'open',
      source: input.source || prev?.source || 'ui',
      completedAt: prev?.completedAt ?? null,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    if (idx >= 0) s.gtdTasks[idx] = saved;
    else s.gtdTasks.unshift(saved);
  });

  return saved;
}

export function completeGtdTaskWithRecurrence(taskId: string): {
  completed: GtdTaskItem;
  nextRecurring: GtdTaskItem | null;
} {
  let completed!: GtdTaskItem;
  let nextRecurring: GtdTaskItem | null = null;
  const now = new Date().toISOString();

  updateState((s) => {
    s.gtdTasks = s.gtdTasks || [];
    const item = s.gtdTasks.find((t) => t.id === taskId);
    if (!item) throw new Error('GTD feladat nem található.');
    item.status = 'done';
    item.completedAt = now;
    item.updatedAt = now;
    completed = { ...item };

    if (item.recurrence && item.recurrence !== 'none') {
      const nextDue = addRecurrenceDate(item.dueAt, item.recurrence);
      nextRecurring = {
        ...item,
        id: crypto.randomUUID(),
        status: 'open',
        dueAt: nextDue,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      s.gtdTasks.unshift(nextRecurring);
    }
  });

  return { completed, nextRecurring };
}

export function deleteGtdTask(taskId: string): boolean {
  let removed = false;
  updateState((s) => {
    const before = (s.gtdTasks || []).length;
    s.gtdTasks = (s.gtdTasks || []).filter((t) => t.id !== taskId);
    removed = s.gtdTasks.length < before;
  });
  return removed;
}

// ============================================================================
// F103: Fókusz-idő védelem (csendes ágens)
// ============================================================================

export function isFocusGuardCurrentlyActive(): boolean {
  const s = getState();
  if (!s.settings.focusGuardActive) return false;
  if (!s.settings.focusGuardUntil) return true;
  const untilMs = Date.parse(s.settings.focusGuardUntil);
  return Number.isFinite(untilMs) ? untilMs > Date.now() : true;
}

export function setFocusGuardState(input: {
  active: boolean;
  durationMinutes?: number;
  allowUrgent?: boolean;
}): {
  active: boolean;
  until: string | null;
  allowUrgent: boolean;
} {
  const until =
    input.active && input.durationMinutes && input.durationMinutes > 0
      ? new Date(Date.now() + Math.min(720, input.durationMinutes) * 60_000).toISOString()
      : null;

  updateState((s) => {
    s.settings.focusGuardActive = Boolean(input.active);
    s.settings.focusGuardUntil = input.active ? until : null;
    if (typeof input.allowUrgent === 'boolean') {
      s.settings.focusGuardAllowUrgent = input.allowUrgent;
    }
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'focus-guard',
    sourceAgentName: 'Fókuszvédelem',
    message: input.active
      ? `Fókusz-idő védelem BEKAPCSOLVA${until ? ` (${input.durationMinutes} perc)` : ''}. Nem sürgős ágens üzenetek némítva.`
      : 'Fókusz-idő védelem KIKAPCSOLVA.',
  });

  return {
    active: Boolean(input.active),
    until: input.active ? until : null,
    allowUrgent: getState().settings.focusGuardAllowUrgent !== false,
  };
}

export function shouldSuppressAgentChatter(
  severity: 'info' | 'warning' | 'critical' | 'emergency'
): boolean {
  if (!isFocusGuardCurrentlyActive()) return false;
  const allowUrgent = getState().settings.focusGuardAllowUrgent !== false;
  if (allowUrgent && (severity === 'emergency' || severity === 'critical')) {
    return false;
  }
  return true;
}

// ============================================================================
// F104: Pomodoro és időkövetés
// ============================================================================

export function startPomodoroTimer(input: {
  taskTitle: string;
  project?: string;
  workMinutes?: number;
}): PomodoroTimerSession {
  const taskTitle = String(input.taskTitle || 'Fókusz munka').trim();
  const workMinutes = Math.max(5, Math.min(180, Math.round(input.workMinutes ?? 25)));
  const session: PomodoroTimerSession = {
    id: crypto.randomUUID(),
    taskTitle,
    project: input.project?.trim() || undefined,
    workMinutes,
    elapsedMinutes: 0,
    status: 'running',
    startedAt: new Date().toISOString(),
    endedAt: null,
  };
  updateState((s) => {
    s.pomodoroSessions = [session, ...(s.pomodoroSessions || [])].slice(0, 60);
  });
  return session;
}

export function finishPomodoroTimer(
  sessionId: string,
  opts?: { aborted?: boolean; elapsedMinutesOverride?: number }
): PomodoroTimerSession {
  const now = new Date().toISOString();
  let updated!: PomodoroTimerSession;
  updateState((s) => {
    const sess = (s.pomodoroSessions || []).find((p) => p.id === sessionId);
    if (!sess) throw new Error('Pomodoro munkamenet nem található.');
    const computedMin =
      opts?.elapsedMinutesOverride !== undefined
        ? Math.max(1, Math.round(opts.elapsedMinutesOverride))
        : Math.max(1, Math.round((Date.now() - Date.parse(sess.startedAt)) / 60_000));
    sess.elapsedMinutes = opts?.aborted ? computedMin : Math.max(computedMin, sess.workMinutes);
    sess.status = opts?.aborted ? 'aborted' : 'completed';
    sess.endedAt = now;
    updated = { ...sess };

    if (!opts?.aborted) {
      s.focusSessions.unshift({
        id: crypto.randomUUID(),
        label: sess.project ? `${sess.taskTitle} [${sess.project}]` : sess.taskTitle,
        minutes: sess.elapsedMinutes,
        startedAt: sess.startedAt,
        completedAt: now,
      });
    }
  });
  return updated;
}

// ============================================================================
// F105: Szokáskövető (streak)
// ============================================================================

export function computeHabitStreakStats(): {
  habits: Array<{
    id: string;
    name: string;
    streak: number;
    targetPerWeek: number;
    completedLast7Days: number;
    checkedToday: boolean;
  }>;
  totalActiveStreaks: number;
} {
  const s = getState();
  const today = new Date().toISOString().slice(0, 10);
  const last7Dates = new Set(
    Array.from({ length: 7 }, (_, i) =>
      new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)
    )
  );

  const habits = (s.habits || []).map((h) => {
    const dates = Array.from(new Set(h.completedDates || []))
      .sort()
      .reverse();
    let streak = 0;
    let cursor = new Date();
    if (!dates.includes(today)) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    while (dates.includes(cursor.toISOString().slice(0, 10))) {
      streak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    const completedLast7Days = dates.filter((d) => last7Dates.has(d)).length;
    return {
      id: h.id,
      name: h.name,
      streak,
      targetPerWeek: h.targetPerWeek || 5,
      completedLast7Days,
      checkedToday: dates.includes(today),
    };
  });

  return {
    habits,
    totalActiveStreaks: habits.filter((h) => h.streak > 0).length,
  };
}

// ============================================================================
// F106: Heti áttekintés és tervezés
// ============================================================================

export function generateWeeklyReviewAndPlan(top3Priorities?: string[]): WeeklyReviewSnapshot {
  const s = getState();
  const weekAgoMs = Date.now() - 7 * 86_400_000;
  const next7Iso = addDaysIso(null, 7);

  const doneGtd = (s.gtdTasks || []).filter(
    (t) => t.status === 'done' && t.completedAt && Date.parse(t.completedAt) >= weekAgoMs
  ).length;
  const doneKanban = (s.kanban || []).filter(
    (k) => k.status === 'done' && Date.parse(k.updatedAt) >= weekAgoMs
  ).length;
  const completedTasks = doneGtd + doneKanban;

  const totalFocusMinutes = (s.focusSessions || [])
    .filter((f) => Date.parse(f.startedAt) >= weekAgoMs)
    .reduce((acc, f) => acc + (f.minutes || 0), 0);

  const streakInfo = computeHabitStreakStats();
  const upcomingEventsCount = (s.calendarEvents || []).filter(
    (ev) => ev.startAt >= new Date().toISOString() && ev.startAt <= next7Iso
  ).length;

  const cleanPriorities = (top3Priorities || [])
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3);

  const weekStart = new Date(weekAgoMs).toISOString().slice(0, 10);
  const snapshot: WeeklyReviewSnapshot = {
    id: crypto.randomUUID(),
    weekStartIso: weekStart,
    completedTasks,
    totalFocusMinutes,
    activeHabitStreaks: streakInfo.totalActiveStreaks,
    upcomingEventsCount,
    top3Priorities: cleanPriorities,
    summaryText: `Heti áttekintés (${weekStart} óta): ${completedTasks} elvégzett feladat, ${totalFocusMinutes} perc fókuszidő, ${streakInfo.totalActiveStreaks} aktív szokás-széria, ${upcomingEventsCount} következő 7 napos esemény.`,
    createdAt: new Date().toISOString(),
  };

  updateState((draft) => {
    draft.weeklyReviews = [snapshot, ...(draft.weeklyReviews || [])].slice(0, 20);
  });

  return snapshot;
}

// ============================================================================
// F107: Határidő-figyelő és előrejelzés
// ============================================================================

export interface DeadlineForecastEntry {
  id: string;
  source: 'gtd' | 'calendar' | 'bill' | 'subscription';
  title: string;
  dueAt: string;
  hoursRemaining: number;
  urgency: 'overdue' | 'critical_24h' | 'soon_72h' | 'on_track';
}

export function getDeadlineForecast(): {
  overdue: DeadlineForecastEntry[];
  critical24h: DeadlineForecastEntry[];
  soon72h: DeadlineForecastEntry[];
  onTrack: DeadlineForecastEntry[];
  riskSummary: string;
} {
  const s = getState();
  const nowMs = Date.now();
  const items: DeadlineForecastEntry[] = [];

  const pushItem = (
    id: string,
    source: DeadlineForecastEntry['source'],
    title: string,
    dueIso: string
  ) => {
    const dueMs = Date.parse(dueIso);
    if (!Number.isFinite(dueMs)) return;
    const hoursRemaining = Math.round((dueMs - nowMs) / 3_600_000);
    const urgency: DeadlineForecastEntry['urgency'] =
      hoursRemaining < 0
        ? 'overdue'
        : hoursRemaining <= 24
          ? 'critical_24h'
          : hoursRemaining <= 72
            ? 'soon_72h'
            : 'on_track';
    items.push({ id, source, title, dueAt: dueIso, hoursRemaining, urgency });
  };

  for (const t of s.gtdTasks || []) {
    if (t.status === 'open' && t.dueAt) pushItem(t.id, 'gtd', t.title, t.dueAt);
  }
  for (const c of s.calendarEvents || []) {
    if (Date.parse(c.startAt) >= nowMs - 86_400_000) pushItem(c.id, 'calendar', c.title, c.startAt);
  }
  for (const b of s.utilityBillReminders || []) {
    if (!b.paid)
      pushItem(b.id, 'bill', `Számla: ${b.title} (${b.amountHuf} Ft)`, `${b.dueDate}T18:00:00Z`);
  }
  for (const sub of s.subscriptions || []) {
    pushItem(sub.id, 'subscription', `Előfizetés: ${sub.name}`, `${sub.nextDueDate}T12:00:00Z`);
  }

  items.sort((a, b) => a.hoursRemaining - b.hoursRemaining);

  const overdue = items.filter((i) => i.urgency === 'overdue');
  const critical24h = items.filter((i) => i.urgency === 'critical_24h');
  const soon72h = items.filter((i) => i.urgency === 'soon_72h');
  const onTrack = items.filter((i) => i.urgency === 'on_track');

  return {
    overdue,
    critical24h,
    soon72h,
    onTrack,
    riskSummary: `Késésben: ${overdue.length} · Kritikus (<24ó): ${critical24h.length} · Közelgő (<72ó): ${soon72h.length}`,
  };
}

// ============================================================================
// F108: Megbeszélés-előkészítő és jegyzet-összefoglaló
// ============================================================================

export async function prepareMeetingDossierAndSummary(input: {
  title: string;
  participants?: string[];
  rawNotes?: string;
  promoteActionItems?: boolean;
  useAi?: boolean;
  invokeAi?: (prompt: string) => Promise<string>;
}): Promise<{
  brief: MeetingBriefRecord;
  createdGtdIds: string[];
}> {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('Megbeszélés címe kötelező.');
  const s = getState();
  const participants = (input.participants || []).map((p) => p.trim()).filter(Boolean);
  const rawNotes = String(input.rawNotes || '').trim();

  // Context lookup from CRM + Memories
  const matchedContacts = (s.crmContacts || [])
    .filter((c) => participants.some((p) => c.name.toLowerCase().includes(p.toLowerCase())))
    .map((c) => `${c.name} (${c.relation})${c.notes ? `: ${c.notes}` : ''}`);

  const topicWords = title
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  const relatedMemories = (s.memories || [])
    .filter((m) => topicWords.some((w) => m.content.toLowerCase().includes(w)))
    .slice(0, 4)
    .map((m) => m.content.slice(0, 120));

  const actionItems: string[] = [];
  for (const line of rawNotes.split('\n')) {
    const clean = line.trim();
    if (/^(?:- \[ \]|TODO:|TEENDŐ:|AKCIÓ:|\*\s)/i.test(clean)) {
      actionItems.push(clean.replace(/^(?:- \[ \]|TODO:|TEENDŐ:|AKCIÓ:|\*)\s*/i, '').trim());
    }
  }

  let summary = rawNotes
    ? `Összefoglaló (${title}): ${matchedContacts.length > 0 ? `[${matchedContacts.join(' | ')}] ` : ''}${rawNotes.split('\n').slice(0, 4).join(' ').slice(0, 280)}`
    : `Előkészítő dosszié (${title}): ${matchedContacts.length} CRM partner (${matchedContacts.join(' | ') || 'nincs'}), ${relatedMemories.length} kapcsolódó memória.`;

  if (input.useAi && rawNotes) {
    const prompt = `Foglald össze 3-5 pontban a megbeszélés lényegét magyarul, és sorold fel a konkrét teendőket:\nCím: ${title}\nJegyzetek:\n${rawNotes.slice(0, 4000)}`;
    try {
      const aiText = input.invokeAi
        ? await input.invokeAi(prompt)
        : (
            await invokeWithFailover({
              taskType: 'summarization',
              systemInstruction: 'Megbeszélés-összefoglaló asszisztens vagy. Magyarul válaszolj.',
              prompt,
              preset: 'precise',
            })
          ).text;
      if (aiText?.trim()) summary = aiText.trim();
    } catch {
      // keep deterministic summary
    }
  }

  const structuredActionItems: MeetingBriefRecord['actionItems'] =
    actionItems.length > 0
      ? actionItems.map((text) => ({
          id: crypto.randomUUID(),
          text,
          owner: participants[0] || undefined,
          exportedToKanban: Boolean(input.promoteActionItems),
        }))
      : [
          {
            id: crypto.randomUUID(),
            text: 'Következő lépések rögzítése',
            exportedToKanban: false,
          },
        ];

  const brief: MeetingBriefRecord = {
    id: crypto.randomUUID(),
    title,
    summary,
    actionItems: structuredActionItems,
    openQuestions:
      matchedContacts.length > 0
        ? [`Résztvevői előzmények: ${matchedContacts.join(' | ')}`, ...relatedMemories]
        : relatedMemories,
    createdAt: new Date().toISOString(),
  };

  updateState((draft) => {
    draft.meetingBriefs = [brief, ...(draft.meetingBriefs || [])].slice(0, 30);
  });

  const createdGtdIds: string[] = [];
  if (input.promoteActionItems && actionItems.length > 0) {
    for (const act of actionItems) {
      const task = upsertGtdTask({
        title: act,
        bucket: 'next_actions',
        project: title,
        source: 'meeting',
      });
      createdGtdIds.push(task.id);
    }
  }

  return { brief, createdGtdIds };
}

// ============================================================================
// F109: Gyors rögzítés Telegramból és a felületről
// ============================================================================

export function captureQuickItem(input: {
  text: string;
  source: 'ui' | 'telegram';
  kindOverride?: 'auto' | 'gtd' | 'idea';
}): {
  kind: 'gtd' | 'idea';
  gtdTask?: GtdTaskItem;
  idea?: IdeaItem;
  message: string;
} {
  let raw = String(input.text || '').trim();
  if (!raw) throw new Error('Rögzítendő szöveg megadása kötelező.');

  const wantsIdea =
    input.kindOverride === 'idea' ||
    /^(?:!otlet|!ötlet|#ötlet|#otlet|ötlet:)/i.test(raw) ||
    /#ötlet\b|#otlet\b/i.test(raw);

  raw = raw.replace(/^(?:!otlet|!ötlet|!todo|#ötlet|#otlet|ötlet:|todo:)\s*/i, '').trim();

  if (wantsIdea) {
    const now = new Date().toISOString();
    const idea: IdeaItem = {
      id: crypto.randomUUID(),
      title: raw.slice(0, 90),
      description: raw,
      tags: ['gyorsrögzítés', input.source],
      status: 'inbox',
      impact: 3,
      effort: 2,
      score: 1,
      comments: [],
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.ideas.unshift(idea);
    });
    return {
      kind: 'idea',
      idea,
      message: `Ötlet elmentve — Ötlet rögzítve az Ötletládába (${input.source}): ${idea.title}`,
    };
  }

  const projectMatch = raw.match(/(?:#projekt:|@)([a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ_-]+)/i);
  const project = projectMatch ? projectMatch[1] : undefined;
  const priority: 'low' | 'medium' | 'high' = /#sürgős|!high|#fontos/i.test(raw)
    ? 'high'
    : 'medium';
  const recurrence: GtdRecurrence = /#naponta/i.test(raw)
    ? 'daily'
    : /#hetente/i.test(raw)
      ? 'weekly'
      : /#havonta/i.test(raw)
        ? 'monthly'
        : 'none';

  const cleanTitle = raw
    .replace(/(?:#projekt:|@)[a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ_-]+/gi, '')
    .replace(/#(?:sürgős|fontos|naponta|hetente|havonta)|!high/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const task = upsertGtdTask({
    title: cleanTitle || raw,
    bucket: project ? 'project' : 'inbox',
    project,
    priority,
    recurrence,
    source: input.source,
  });

  return {
    kind: 'gtd',
    gtdTask: task,
    message: `GTD feladat rögzítve (${input.source}): ${task.title}${project ? ` [Projekt: ${project}]` : ''}`,
  };
}

// ============================================================================
// F110: Ötlet-doboz és későbbi felidézés (resurfacing)
// ============================================================================

export function getIdeasForResurfacing(): {
  dueForReview: IdeaItem[];
  allIdeas: IdeaItem[];
} {
  const s = getState();
  const today = new Date().toISOString().slice(0, 10);
  const sevenDaysAgoMs = Date.now() - 7 * 86_400_000;

  const dueForReview = (s.ideas || []).filter((idea) => {
    if (idea.status === 'archived' || idea.status === 'promoted' || idea.status === 'rejected')
      return false;
    const resurfaceTag = (idea.tags || []).find((t) => t.startsWith('resurface:'));
    if (resurfaceTag) {
      const targetDate = resurfaceTag.replace('resurface:', '');
      return targetDate <= today;
    }
    return Date.parse(idea.createdAt) <= sevenDaysAgoMs || idea.status === 'inbox';
  });

  return {
    dueForReview: dueForReview.slice(0, 12),
    allIdeas: s.ideas || [],
  };
}

export function resurfaceIdeaAction(
  ideaId: string,
  action: 'promote_gtd' | 'snooze_7d' | 'archive'
): { idea: IdeaItem; promotedTask?: GtdTaskItem } {
  let updatedIdea!: IdeaItem;
  let promotedTask: GtdTaskItem | undefined;

  updateState((s) => {
    const idea = s.ideas.find((i) => i.id === ideaId);
    if (!idea) throw new Error('Ötlet nem található.');
    if (action === 'archive') {
      idea.status = 'archived';
    } else if (action === 'snooze_7d') {
      const nextDate = addDaysIso(null, 7).slice(0, 10);
      idea.tags = [
        ...(idea.tags || []).filter((t) => !t.startsWith('resurface:')),
        `resurface:${nextDate}`,
      ];
    } else if (action === 'promote_gtd') {
      idea.status = 'promoted';
    }
    idea.updatedAt = new Date().toISOString();
    updatedIdea = { ...idea };
  });

  if (action === 'promote_gtd') {
    promotedTask = upsertGtdTask({
      title: updatedIdea.title,
      notes: updatedIdea.description,
      bucket: 'next_actions',
      source: 'idea',
    });
  }

  return { idea: updatedIdea, promotedTask };
}
