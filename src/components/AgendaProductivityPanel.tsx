import React, { useCallback, useEffect, useState } from 'react';
import {
  BellOff,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Flame,
  Lightbulb,
  Play,
  Plus,
  Sparkles,
  Square,
  Sun,
  Timer,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  GtdBucket,
  GtdRecurrence,
  GtdTaskItem,
  IdeaItem,
  MeetingBriefRecord,
  PomodoroTimerSession,
  WeeklyReviewSnapshot,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface AgendaOverview {
  gtdTasks: GtdTaskItem[];
  focusGuard: {
    active: boolean;
    until: string | null;
    allowUrgent: boolean;
  };
  pomodoroSessions: PomodoroTimerSession[];
  habitStats: {
    habits: Array<{
      id: string;
      name: string;
      streak: number;
      targetPerWeek: number;
      completedLast7Days: number;
      checkedToday: boolean;
    }>;
    totalActiveStreaks: number;
  };
  weeklyReviews: WeeklyReviewSnapshot[];
  deadlines: {
    overdue: Array<{
      id: string;
      source: string;
      title: string;
      dueAt: string;
      hoursRemaining: number;
    }>;
    critical24h: Array<{
      id: string;
      source: string;
      title: string;
      dueAt: string;
      hoursRemaining: number;
    }>;
    soon72h: Array<{
      id: string;
      source: string;
      title: string;
      dueAt: string;
      hoursRemaining: number;
    }>;
    onTrack: Array<{
      id: string;
      source: string;
      title: string;
      dueAt: string;
      hoursRemaining: number;
    }>;
    riskSummary: string;
  };
  meetingBriefs: MeetingBriefRecord[];
  ideasResurface: {
    dueForReview: IdeaItem[];
    allIdeas: IdeaItem[];
  };
}

interface MorningPack {
  dateIso: string;
  location: string;
  weatherSummary: string;
  todayEvents: Array<{ id: string; title: string; startAt: string }>;
  openTasks: Array<{ id: string; title: string; priority: string; bucket: string }>;
  dueBillsCount: number;
  newsHeadlines: Array<{ title: string; source: string; link: string }>;
  focusGuardActive: boolean;
}

type AgendaSection =
  'morning_weekly' | 'gtd_capture' | 'focus_pomodoro' | 'deadlines_meetings_ideas';

export const AgendaProductivityPanel: React.FC<{ onRefreshState: () => Promise<void> }> = ({
  onRefreshState,
}) => {
  const { tx, intlLocale } = useLocale();
  const [section, setSection] = useState<AgendaSection>('gtd_capture');
  const [data, setData] = useState<AgendaOverview | null>(null);
  const [morningPack, setMorningPack] = useState<MorningPack | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // F109 Quick Capture & F102 GTD
  const [captureText, setCaptureText] = useState('');
  const [gtdTitle, setGtdTitle] = useState('');
  const [gtdBucket, setGtdBucket] = useState<GtdBucket>('next_actions');
  const [gtdProject, setGtdProject] = useState('');
  const [gtdPriority, setGtdPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [gtdRecurrence, setGtdRecurrence] = useState<GtdRecurrence>('none');
  const [gtdDueDate, setGtdDueDate] = useState('');

  // F103 Focus Guard & F104 Pomodoro
  const [focusMins, setFocusMins] = useState(45);
  const [focusAllowUrgent, setFocusAllowUrgent] = useState(true);
  const [pomoTitle, setPomoTitle] = useState('Mély fókusz blokk');
  const [pomoProject, setPomoProject] = useState('');
  const [pomoMins, setPomoMins] = useState(25);

  // F106 Weekly review
  const [top3Text, setTop3Text] = useState(
    'Biztonsági audit\nARM64 telepítés\nPénzügyi keretek áttekintése'
  );

  // F108 Meeting prep
  const [mtgTitle, setMtgTitle] = useState('Heti projekt egyeztetés');
  const [mtgParticipants, setMtgParticipants] = useState('');
  const [mtgNotes, setMtgNotes] = useState(
    '- [ ] Szerver mentés ellenőrzése\n- [ ] Új API kulcs limit beállítása'
  );
  const [mtgPromote, setMtgPromote] = useState(true);

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch05/agenda/overview');
      if (r.ok) setData((await r.json()) as AgendaOverview);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const callPost = async <T,>(url: string, body: Record<string, unknown>): Promise<T | null> => {
    setStatusMsg(null);
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = (await r.json()) as T & { error?: string };
    if (!r.ok) {
      setStatusMsg(d.error || tx('Művelet sikertelen'));
      return null;
    }
    await loadOverview();
    await onRefreshState();
    return d;
  };

  const navItems: Array<{ id: AgendaSection; label: string; icon: React.ReactNode }> = [
    {
      id: 'gtd_capture',
      label: tx('GTD & Gyorsrögzítés'),
      icon: <ClipboardList className="h-3.5 w-3.5" />,
    },
    {
      id: 'morning_weekly',
      label: tx('Reggeli csomag & Heti'),
      icon: <Sun className="h-3.5 w-3.5" />,
    },
    {
      id: 'focus_pomodoro',
      label: tx('Fókusz & Pomodoro'),
      icon: <Timer className="h-3.5 w-3.5" />,
    },
    {
      id: 'deadlines_meetings_ideas',
      label: tx('Határidők, Találkozó & Ötletek'),
      icon: <CalendarClock className="h-3.5 w-3.5" />,
    },
  ];

  const openGtd = (data?.gtdTasks || []).filter((t) => t.status === 'open');
  const runningPomodoros = (data?.pomodoroSessions || []).filter((p) => p.status === 'running');

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {tx('Napirend, GTD és Produktivitás (F101–F110)')}
            </h3>
            <p className="text-xs text-slate-500">
              {tx(
                'Reggeli kezdőcsomag, ismétlődő GTD lista, csendes fókuszvédelem, Pomodoro, határidő-előrejelzés és ötlet-felidézés.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  section === item.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {statusMsg && (
          <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono">
            {statusMsg}
          </div>
        )}
      </div>

      {section === 'gtd_capture' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx(
                'F109: Gyorsrögzítés (támogatja a #projekt:név, #sürgős, #hetente, #ötlet címkéket)'
              )}
            </h4>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={captureText}
                onChange={(e) => setCaptureText(e.target.value)}
                placeholder={tx('Pl. SSL megújítás ellenőrzése #projekt:szerver #sürgős #hetente')}
                className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ message: string }>('/api/batch05/agenda/capture', {
                    text: captureText,
                    source: 'ui',
                  });
                  if (res) {
                    setStatusMsg(res.message);
                    setCaptureText('');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                {tx('Gyors rögzítés')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                {tx('F102: Új GTD feladat')}
              </h4>
              <input
                type="text"
                value={gtdTitle}
                onChange={(e) => setGtdTitle(e.target.value)}
                placeholder={tx('Feladat megnevezése')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={gtdBucket}
                  onChange={(e) => setGtdBucket(e.target.value as GtdBucket)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="inbox">Inbox</option>
                  <option value="next_actions">{tx('Következő lépés')}</option>
                  <option value="project">{tx('Projekt')}</option>
                  <option value="waiting_for">{tx('Várakozik')}</option>
                  <option value="someday">{tx('Egyszer talán')}</option>
                </select>
                <select
                  value={gtdPriority}
                  onChange={(e) => setGtdPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="low">{tx('Alacsony prioritás')}</option>
                  <option value="medium">{tx('Közepes prioritás')}</option>
                  <option value="high">{tx('Magas prioritás')}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={gtdRecurrence}
                  onChange={(e) => setGtdRecurrence(e.target.value as GtdRecurrence)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="none">{tx('Nem ismétlődik')}</option>
                  <option value="daily">{tx('Naponta')}</option>
                  <option value="weekly">{tx('Hetente')}</option>
                  <option value="monthly">{tx('Havonta')}</option>
                </select>
                <input
                  type="date"
                  value={gtdDueDate}
                  onChange={(e) => setGtdDueDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                value={gtdProject}
                onChange={(e) => setGtdProject(e.target.value)}
                placeholder={tx('Projekt címke (opcionális)')}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ task: GtdTaskItem }>('/api/batch05/agenda/gtd', {
                    title: gtdTitle,
                    bucket: gtdBucket,
                    project: gtdProject || undefined,
                    priority: gtdPriority,
                    recurrence: gtdRecurrence,
                    dueAt: gtdDueDate ? `${gtdDueDate}T12:00:00Z` : null,
                  });
                  if (res?.task) {
                    setGtdTitle('');
                    setStatusMsg(tx('GTD feladat létrehozva: {0}', res.task.title));
                  }
                }}
                className="w-full px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                {tx('Feladat felvétele')}
              </button>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  {tx('Nyitott GTD feladatok ({0})', openGtd.length)}
                </h4>
              </div>
              {openGtd.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center">
                  {tx('Nincs nyitott GTD feladat.')}
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {openGtd.map((t) => (
                    <div
                      key={t.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{t.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {t.bucket} · {t.priority}
                          {t.project ? ` · #${t.project}` : ''}
                          {t.recurrence !== 'none' ? ` · ↻ ${t.recurrence}` : ''}
                          {t.dueAt ? ` · ${t.dueAt.slice(0, 10)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await callPost<{ nextRecurring: GtdTaskItem | null }>(
                              `/api/batch05/agenda/gtd/${t.id}/complete`,
                              {}
                            );
                            if (res) {
                              setStatusMsg(
                                res.nextRecurring
                                  ? tx(
                                      'Elvégezve! Következő ismétlés ütemezve: {0}',
                                      res.nextRecurring.dueAt?.slice(0, 10) || ''
                                    )
                                  : tx('GTD feladat lezárva.')
                              );
                            }
                          }}
                          className="px-2 py-1 text-[11px] font-medium bg-emerald-600 text-white rounded"
                        >
                          {tx('Kész')}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/batch05/agenda/gtd/${t.id}`, { method: 'DELETE' });
                            await loadOverview();
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          aria-label={tx('Törlés')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'morning_weekly' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                {tx('F101: Reggeli kezdőcsomag')}
              </h4>
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ pack: MorningPack }>(
                    '/api/batch05/agenda/morning-pack',
                    {
                      skipNetwork: false,
                    }
                  );
                  if (res?.pack) setMorningPack(res.pack);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                {tx('Csomag összeállítása')}
              </button>
            </div>
            {morningPack ? (
              <div className="space-y-2 text-xs">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-semibold text-slate-900">
                    {morningPack.dateIso} — {morningPack.location}
                  </div>
                  <div className="text-slate-600 mt-0.5">{morningPack.weatherSummary}</div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-sm font-bold text-slate-900">
                      {morningPack.todayEvents.length}
                    </div>
                    <div className="text-[11px] text-slate-500">{tx('Mai esemény')}</div>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-sm font-bold text-slate-900">
                      {morningPack.openTasks.length}
                    </div>
                    <div className="text-[11px] text-slate-500">{tx('Nyitott teendő')}</div>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-sm font-bold text-amber-700">
                      {morningPack.dueBillsCount}
                    </div>
                    <div className="text-[11px] text-slate-500">{tx('Esedékes számla')}</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-4">
                {tx(
                  'Kattints a Csomag összeállítása gombra a mai időjárás, teendők, események és számlák összesítéséhez.'
                )}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <h5 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                {tx(
                  'F105: Szokáskövető szériák ({0} aktív)',
                  data?.habitStats?.totalActiveStreaks ?? 0
                )}
              </h5>
              {(data?.habitStats?.habits || []).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between text-xs p-2 bg-slate-50 rounded"
                >
                  <span>{h.name}</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {h.streak} {tx('nap')} · {h.completedLast7Days}/7
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F106: Heti áttekintés és Top-3 tervezés')}
            </h4>
            <textarea
              rows={3}
              value={top3Text}
              onChange={(e) => setTop3Text(e.target.value)}
              placeholder={tx('Következő hét Top-3 prioritása (soronként egy)')}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await callPost<{ review: WeeklyReviewSnapshot }>(
                  '/api/batch05/agenda/weekly-review',
                  {
                    top3Priorities: top3Text
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean),
                  }
                );
                if (res?.review) setStatusMsg(res.review.summaryText);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              {tx('Heti áttekintés mentése')}
            </button>
            <div className="space-y-2 pt-2">
              {(data?.weeklyReviews || []).slice(0, 3).map((wr) => (
                <div
                  key={wr.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1"
                >
                  <div className="font-semibold text-slate-900">{wr.summaryText}</div>
                  {wr.top3Priorities.length > 0 && (
                    <div className="text-[11px] text-slate-600">
                      Top 3: {wr.top3Priorities.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'focus_pomodoro' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <BellOff className="h-3.5 w-3.5" />
              {tx('F103: Fókusz-idő védelem (csendes ágens)')}
            </h4>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-slate-900">
                  {data?.focusGuard?.active
                    ? tx('Fókuszvédelem AKTÍV (ágensek némítva)')
                    : tx('Fókuszvédelem kikapcsolva')}
                </div>
                {data?.focusGuard?.until && (
                  <div className="text-[11px] text-slate-500">
                    {tx(
                      'Érvényes eddig: {0}',
                      new Date(data.focusGuard.until).toLocaleTimeString(intlLocale)
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={async () => {
                  const next = !data?.focusGuard?.active;
                  await callPost('/api/batch05/agenda/focus-guard', {
                    active: next,
                    durationMinutes: next ? focusMins : undefined,
                    allowUrgent: focusAllowUrgent,
                  });
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                  data?.focusGuard?.active ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
                }`}
              >
                {data?.focusGuard?.active ? tx('Kikapcsolás') : tx('Bekapcsolás')}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5">
                <span>{tx('Időtartam (perc):')}</span>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={focusMins}
                  onChange={(e) => setFocusMins(Number(e.target.value) || 45)}
                  className="w-20 px-2 py-1 border border-slate-300 rounded tabular-nums"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-600">
                <input
                  type="checkbox"
                  checked={focusAllowUrgent}
                  onChange={(e) => setFocusAllowUrgent(e.target.checked)}
                />
                {tx('Vészhelyzeti riasztások átengedése')}
              </label>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F104: Pomodoro és időkövetés')}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={pomoTitle}
                onChange={(e) => setPomoTitle(e.target.value)}
                placeholder={tx('Feladat')}
                className="sm:col-span-2 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min={5}
                max={120}
                value={pomoMins}
                onChange={(e) => setPomoMins(Number(e.target.value) || 25)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={pomoProject}
                onChange={(e) => setPomoProject(e.target.value)}
                placeholder={tx('Projekt címke (opcionális)')}
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await callPost<{ session: PomodoroTimerSession }>(
                    '/api/batch05/agenda/pomodoro/start',
                    {
                      taskTitle: pomoTitle,
                      project: pomoProject || undefined,
                      workMinutes: pomoMins,
                    }
                  );
                  if (res?.session)
                    setStatusMsg(
                      tx(
                        'Pomodoro elindítva: {0} ({1} perc)',
                        res.session.taskTitle,
                        res.session.workMinutes
                      )
                    );
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                {tx('Indítás')}
              </button>
            </div>
            <div className="space-y-2 pt-1">
              {runningPomodoros.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-emerald-900">
                      {p.taskTitle} ({p.workMinutes}p)
                    </div>
                    <div className="text-[11px] text-emerald-700">{tx('Fut...')}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(`/api/batch05/agenda/pomodoro/${p.id}/stop`, {
                          aborted: false,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-emerald-700 text-white rounded"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {tx('Befejezés')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(`/api/batch05/agenda/pomodoro/${p.id}/stop`, {
                          aborted: true,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-rose-300 text-rose-700 bg-white rounded"
                    >
                      <Square className="h-3 w-3" />
                      {tx('Megszakítás')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'deadlines_meetings_ideas' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {tx('F107: Határidő-figyelő & előrejelzés')}
            </h4>
            <div className="text-xs font-medium text-slate-800">
              {data?.deadlines?.riskSummary || tx('Nincs adat')}
            </div>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {[
                ...(data?.deadlines?.overdue || []),
                ...(data?.deadlines?.critical24h || []),
                ...(data?.deadlines?.soon72h || []),
              ].map((d) => (
                <div
                  key={d.id}
                  className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px]"
                >
                  <div className="font-semibold text-slate-900">{d.title}</div>
                  <div className="text-slate-500 font-mono tabular-nums">
                    {d.source} · {d.hoursRemaining < 0 ? tx('Késésben') : `${d.hoursRemaining}ó`}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {tx('F108: Megbeszélés-előkészítő')}
            </h4>
            <input
              type="text"
              value={mtgTitle}
              onChange={(e) => setMtgTitle(e.target.value)}
              placeholder={tx('Megbeszélés címe')}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={mtgParticipants}
              onChange={(e) => setMtgParticipants(e.target.value)}
              placeholder={tx('Résztvevők (vesszővel elválasztva)')}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              value={mtgNotes}
              onChange={(e) => setMtgNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={mtgPromote}
                onChange={(e) => setMtgPromote(e.target.checked)}
              />
              {tx('Akciópontok automatikus mentése GTD-be')}
            </label>
            <button
              type="button"
              onClick={async () => {
                const res = await callPost<{ brief: MeetingBriefRecord; createdGtdIds: string[] }>(
                  '/api/batch05/agenda/meeting/prep',
                  {
                    title: mtgTitle,
                    participants: mtgParticipants
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                    rawNotes: mtgNotes,
                    promoteActionItems: mtgPromote,
                  }
                );
                if (res?.brief) {
                  setStatusMsg(
                    tx(
                      'Dosszié kész ({0}), +{1} GTD feladat létrehozva.',
                      res.brief.title,
                      res.createdGtdIds.length
                    )
                  );
                }
              }}
              className="w-full px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              {tx('Dosszié & Teendők létrehozása')}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
              {tx(
                'F110: Ötlet-felidéző várólista ({0})',
                data?.ideasResurface?.dueForReview?.length ?? 0
              )}
            </h4>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {(data?.ideasResurface?.dueForReview || []).map((idea) => (
                <div
                  key={idea.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5"
                >
                  <div className="font-semibold text-slate-900">{idea.title}</div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(`/api/batch05/agenda/ideas/${idea.id}/resurface`, {
                          action: 'promote_gtd',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-900 text-white rounded"
                    >
                      <Sparkles className="h-3 w-3" />
                      {tx('GTD-be')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(`/api/batch05/agenda/ideas/${idea.id}/resurface`, {
                          action: 'snooze_7d',
                        })
                      }
                      className="px-2 py-1 text-[11px] border border-slate-300 bg-white rounded"
                    >
                      {tx('Szundi 7 nap')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void callPost(`/api/batch05/agenda/ideas/${idea.id}/resurface`, {
                          action: 'archive',
                        })
                      }
                      className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800"
                    >
                      {tx('Archiválás')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
