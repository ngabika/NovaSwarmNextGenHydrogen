import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Brain,
  CheckCircle2,
  Clock,
  FileWarning,
  GitBranch,
  HelpCircle,
  Layers,
  ListOrdered,
  RefreshCw,
} from 'lucide-react';
import type {
  Agent,
  AgentHandoffLogEntry,
  AgentReflectionNote,
  AlternativePlanComparison,
  ClarifyingQuestionRecord,
  EisenhowerPriorityItem,
  HierarchicalGoalNode,
  PackedContextResult,
  PostMortemReport,
  TaskDurationEstimateRecord,
  UncertaintyCheckRecord,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  agents: Agent[];
  onRefreshState: () => Promise<void>;
}

export const AgentIntelligencePanel: React.FC<Props> = ({ agents, onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [subSection, setSubSection] = useState<
    'goals_eisenhower' | 'reflection_postmortem' | 'planning_context' | 'uncertainty_handoff'
  >('goals_eisenhower');

  const [goals, setGoals] = useState<HierarchicalGoalNode[]>([]);
  const [reflections, setReflections] = useState<AgentReflectionNote[]>([]);
  const [uncertaintyChecks, setUncertaintyChecks] = useState<UncertaintyCheckRecord[]>([]);
  const [durationEstimates, setDurationEstimates] = useState<TaskDurationEstimateRecord[]>([]);
  const [postMortems, setPostMortems] = useState<PostMortemReport[]>([]);
  const [eisenhowerItems, setEisenhowerItems] = useState<EisenhowerPriorityItem[]>([]);
  const [abPlanRuns, setAbPlanRuns] = useState<AlternativePlanComparison[]>([]);
  const [clarifyRuns, setClarifyRuns] = useState<ClarifyingQuestionRecord[]>([]);
  const [handoffLogs, setHandoffLogs] = useState<AgentHandoffLogEntry[]>([]);
  const [packedCtx, setPackedCtx] = useState<PackedContextResult | null>(null);

  // Forms
  const [goalTitle, setGoalTitle] = useState('');
  const [goalHorizon, setGoalHorizon] = useState<HierarchicalGoalNode['horizon']>('weekly');
  const [goalParentId, setGoalParentId] = useState('');
  const [goalDepId, setGoalDepId] = useState('');

  const [eisTitle, setEisTitle] = useState('');
  const [eisUrgency, setEisUrgency] = useState(7);
  const [eisImportance, setEisImportance] = useState(8);

  const [reflAgentId, setReflAgentId] = useState(agents[0]?.id || 'coordinator');
  const [reflTitle, setReflTitle] = useState('');
  const [reflOutcome, setReflOutcome] = useState<'success' | 'partial' | 'failed'>('success');
  const [reflWell, setReflWell] = useState('');
  const [reflWrong, setReflWrong] = useState('');
  const [reflLesson, setReflLesson] = useState('');

  const [pmTitle, setPmTitle] = useState('');
  const [pmError, setPmError] = useState('');

  const [durCategory, setDurCategory] = useState('fejlesztés');
  const [durTitle, setDurTitle] = useState('');
  const [durBaseline, setDurBaseline] = useState(20);
  const [actualMinutesMap, setActualMinutesMap] = useState<Record<string, number>>({});

  const [ctxQuery, setCtxQuery] = useState('');
  const [ctxBudget, setCtxBudget] = useState(500);

  const [planGoal, setPlanGoal] = useState('');
  const [planConstraints, setPlanConstraints] = useState('');

  const [uncPrompt, setUncPrompt] = useState('');
  const [uncThreshold, setUncThreshold] = useState(70);

  const [clarPrompt, setClarPrompt] = useState('');

  const [hoFrom, setHoFrom] = useState(agents[0]?.id || 'coordinator');
  const [hoTo, setHoTo] = useState(agents[1]?.id || agents[0]?.id || 'researcher');
  const [hoTitle, setHoTitle] = useState('');
  const [hoSummary, setHoSummary] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/batch03/agents/overview');
      if (res.ok) {
        const d = (await res.json()) as {
          goalTrees: HierarchicalGoalNode[];
          reflections: AgentReflectionNote[];
          uncertaintyChecks: UncertaintyCheckRecord[];
          durationEstimates: TaskDurationEstimateRecord[];
          postMortems: PostMortemReport[];
          eisenhowerItems: EisenhowerPriorityItem[];
          alternativePlanRuns: AlternativePlanComparison[];
          clarifyingQuestions: ClarifyingQuestionRecord[];
          handoffLogEntries: AgentHandoffLogEntry[];
        };
        setGoals(d.goalTrees || []);
        setReflections(d.reflections || []);
        setUncertaintyChecks(d.uncertaintyChecks || []);
        setDurationEstimates(d.durationEstimates || []);
        setPostMortems(d.postMortems || []);
        setEisenhowerItems(d.eisenhowerItems || []);
        setAbPlanRuns(d.alternativePlanRuns || []);
        setClarifyRuns(d.clarifyingQuestions || []);
        setHandoffLogs(d.handoffLogEntries || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const res = await fetch('/api/batch03/agents/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: goalTitle,
        horizon: goalHorizon,
        parentGoalId: goalParentId || undefined,
        dependsOnGoalIds: goalDepId ? [goalDepId] : [],
      }),
    });
    const d = (await res.json()) as { goal?: HierarchicalGoalNode; error?: string };
    if (res.ok && d.goal) {
      setGoalTitle('');
      setStatusMsg(tx('Célfa csomópont létrehozva: {0}', d.goal.title));
      await loadAll();
      await onRefreshState();
    } else if (d.error) {
      setStatusMsg(d.error);
    }
  };

  const handleGoalStatus = async (
    goalId: string,
    status: NonNullable<HierarchicalGoalNode['status']>
  ) => {
    const res = await fetch(`/api/batch03/agents/goals/${goalId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok && d.error) setStatusMsg(d.error);
    await loadAll();
    await onRefreshState();
  };

  const handleCreateEisenhower = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eisTitle.trim()) return;
    const res = await fetch('/api/batch03/agents/eisenhower', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: eisTitle, urgency: eisUrgency, importance: eisImportance }),
    });
    if (res.ok) {
      setEisTitle('');
      await loadAll();
    }
  };

  const handleSyncKanban = async () => {
    await fetch('/api/batch03/agents/eisenhower/sync-kanban', { method: 'POST' });
    setStatusMsg(tx('Kanban feladatok átvéve az Eisenhower mátrixba.'));
    await loadAll();
  };

  const handleSaveReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reflTitle.trim()) return;
    const res = await fetch('/api/batch03/agents/reflections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: reflAgentId,
        taskTitle: reflTitle,
        outcome: reflOutcome,
        wentWell: reflWell,
        wentWrong: reflWrong,
        lessonLearned: reflLesson,
        saveToMemory: true,
      }),
    });
    if (res.ok) {
      setReflTitle('');
      setReflWell('');
      setReflWrong('');
      setReflLesson('');
      setStatusMsg(tx('Önreflexió elmentve és rögzítve a memóriába.'));
      await loadAll();
      await onRefreshState();
    }
  };

  const handleGeneratePostMortem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmTitle.trim() || !pmError.trim()) return;
    const res = await fetch('/api/batch03/agents/post-mortem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskTitle: pmTitle, errorSummary: pmError }),
    });
    if (res.ok) {
      setPmTitle('');
      setPmError('');
      setStatusMsg(tx('Post-mortem jelentés elkészült.'));
      await loadAll();
      await onRefreshState();
    }
  };

  const handleEstimateDuration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!durTitle.trim()) return;
    const res = await fetch('/api/batch03/agents/duration-estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: durCategory,
        taskTitle: durTitle,
        baselineMinutes: durBaseline,
      }),
    });
    if (res.ok) {
      setDurTitle('');
      await loadAll();
    }
  };

  const handleCompleteDuration = async (id: string) => {
    const actual = actualMinutesMap[id] ?? 25;
    await fetch(`/api/batch03/agents/duration-estimate/${id}/complete`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actualMinutes: actual }),
    });
    setStatusMsg(tx('Valós idő rögzítve, a becslő szorzó tanult belőle.'));
    await loadAll();
  };

  const handlePackContext = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/batch03/agents/context-pack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: ctxQuery, tokenBudget: ctxBudget }),
    });
    const d = (await res.json()) as { packed?: PackedContextResult };
    if (d.packed) setPackedCtx(d.packed);
  };

  const handleAbPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planGoal.trim()) return;
    const res = await fetch('/api/batch03/agents/ab-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal: planGoal, constraints: planConstraints }),
    });
    if (res.ok) {
      setPlanGoal('');
      await loadAll();
    }
  };

  const handleUncertainty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uncPrompt.trim()) return;
    await fetch('/api/batch03/agents/uncertainty-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskOrPrompt: uncPrompt, thresholdPct: uncThreshold }),
    });
    setUncPrompt('');
    await loadAll();
  };

  const handleClarify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarPrompt.trim()) return;
    await fetch('/api/batch03/agents/clarify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: clarPrompt }),
    });
    setClarPrompt('');
    await loadAll();
  };

  const handleCreateHandoff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hoTitle.trim() || !hoSummary.trim()) return;
    const res = await fetch('/api/batch03/agents/handoffs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromAgentId: hoFrom,
        toAgentId: hoTo,
        taskTitle: hoTitle,
        summary: hoSummary,
      }),
    });
    if (res.ok) {
      setHoTitle('');
      setHoSummary('');
      await loadAll();
      await onRefreshState();
    }
  };

  return (
    <div className="space-y-6" data-testid="agent-intelligence-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {tx('Ágens-intelligencia, Tervezés és Önreflexió')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Célfák, Eisenhower prioritások, A/B terv verifikációval, kontextus-csomagoló és átadási napló.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'goals_eisenhower', label: tx('Célfa és Prioritás') },
              { id: 'reflection_postmortem', label: tx('Önreflexió és Post-Mortem') },
              { id: 'planning_context', label: tx('Időbecslő, Kontextus és A/B Terv') },
              { id: 'uncertainty_handoff', label: tx('Bizonytalanság és Átadás') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubSection(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                subSection === tab.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {tx('Frissítés')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono">
          {statusMsg}
        </div>
      )}

      {subSection === 'goals_eisenhower' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Célfa-nézet Függőségekkel')} ({goals.length})
              </h3>
            </div>
            <form onSubmit={handleCreateGoal} className="space-y-2">
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder={tx('Új hosszú távú cél vagy részcél címe')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={goalHorizon}
                  onChange={(e) =>
                    setGoalHorizon(e.target.value as HierarchicalGoalNode['horizon'])
                  }
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="weekly">{tx('Heti')}</option>
                  <option value="monthly">{tx('Havi')}</option>
                  <option value="quarterly">{tx('Negyedéves')}</option>
                  <option value="yearly">{tx('Éves')}</option>
                </select>
                <select
                  value={goalParentId}
                  onChange={(e) => setGoalParentId(e.target.value)}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="">{tx('Főcél (nincs szülő)')}</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
                <select
                  value={goalDepId}
                  onChange={(e) => setGoalDepId(e.target.value)}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="">{tx('Nincs előfeltétel')}</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {tx('Előfeltétel')}: {g.title}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Cél Hozzáadása')}
              </button>
            </form>
            <div className="space-y-2 max-h-80 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
              {goals.length === 0 ? (
                <p className="text-xs text-slate-500">{tx('Még nincs felvett célfa csomópont.')}</p>
              ) : (
                goals.map((g) => (
                  <div
                    key={g.id}
                    className="p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {g.title}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {g.status || 'pending'} · {g.progressPercent}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {g.horizon}{' '}
                      {g.dependsOnGoalIds && g.dependsOnGoalIds.length > 0
                        ? `· függ: ${g.dependsOnGoalIds.join(', ')}`
                        : ''}
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleGoalStatus(g.id, 'in_progress')}
                        className="px-2 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {tx('Folyamatban')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGoalStatus(g.id, 'completed')}
                        className="px-2 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {tx('Kész')}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListOrdered className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Eisenhower Prioritás-mátrix')} ({eisenhowerItems.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleSyncKanban()}
                className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Szinkron Kanbanból')}
              </button>
            </div>
            <form onSubmit={handleCreateEisenhower} className="space-y-2">
              <input
                type="text"
                value={eisTitle}
                onChange={(e) => setEisTitle(e.target.value)}
                placeholder={tx('Prioritizálandó feladat neve')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">
                    {tx('Sürgősség (1-10)')}: {eisUrgency}
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={eisUrgency}
                    onChange={(e) => setEisUrgency(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">
                    {tx('Fontosság (1-10)')}: {eisImportance}
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={eisImportance}
                    onChange={(e) => setEisImportance(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Besorolás Mátrixba')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-80 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
              {eisenhowerItems.map((it) => (
                <div
                  key={it.id}
                  className="p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
                >
                  <div className="flex justify-between gap-2 font-mono tabular-nums">
                    <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
                      {it.title}
                    </span>
                    <span className="text-slate-500">
                      {it.quadrant} · {it.priorityScore}p
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{it.recommendedAction}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subSection === 'reflection_postmortem' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Brain className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Feladat utáni Önreflexió (Memóriába mentve)')}
              </h3>
            </div>
            <form onSubmit={handleSaveReflection} className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={reflAgentId}
                  onChange={(e) => setReflAgentId(e.target.value)}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={reflOutcome}
                  onChange={(e) =>
                    setReflOutcome(e.target.value as 'success' | 'partial' | 'failed')
                  }
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="success">{tx('Sikeres')}</option>
                  <option value="partial">{tx('Részleges')}</option>
                  <option value="failed">{tx('Sikertelen')}</option>
                </select>
              </div>
              <input
                type="text"
                value={reflTitle}
                onChange={(e) => setReflTitle(e.target.value)}
                placeholder={tx('Feladat címe')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={reflWell}
                onChange={(e) => setReflWell(e.target.value)}
                placeholder={tx('Mi ment jól?')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={reflWrong}
                onChange={(e) => setReflWrong(e.target.value)}
                placeholder={tx('Mi ment rosszul / elakadás?')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={reflLesson}
                onChange={(e) => setReflLesson(e.target.value)}
                placeholder={tx('Tanulság a következő alkalomra')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Önreflexió Mentése')}
              </button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
              {reflections.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {r.taskTitle} · {r.outcome}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                    + {r.wentWell} | - {r.wentWrong}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {r.lessonLearned}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Automatikus Post-Mortem Jelentések')} ({postMortems.length})
              </h3>
            </div>
            <form onSubmit={handleGeneratePostMortem} className="space-y-2">
              <input
                type="text"
                value={pmTitle}
                onChange={(e) => setPmTitle(e.target.value)}
                placeholder={tx('Bukott feladat neve')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <textarea
                rows={2}
                value={pmError}
                onChange={(e) => setPmError(e.target.value)}
                placeholder={tx('Hibaüzenet vagy tünet (pl. ETIMEDOUT / 403 Unauthorized)...')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Post-Mortem Generálása')}
              </button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
              {postMortems.map((pm) => (
                <div
                  key={pm.id}
                  className="p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-1"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{pm.title}</div>
                  <div className="text-slate-600 dark:text-slate-300">{pm.rootCause}</div>
                  <ul className="list-disc pl-4 text-[11px] text-slate-500">
                    {pm.remediationSteps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subSection === 'planning_context' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Tanuló Feladat-időbecslő (Becsült vs Valós)')}
                </h3>
              </div>
              <form
                onSubmit={handleEstimateDuration}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  value={durCategory}
                  onChange={(e) => setDurCategory(e.target.value)}
                  placeholder={tx('Kategória')}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={durTitle}
                  onChange={(e) => setDurTitle(e.target.value)}
                  placeholder={tx('Feladat')}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  min={1}
                  value={durBaseline}
                  onChange={(e) => setDurBaseline(Number(e.target.value) || 15)}
                  className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Időbecslés Létrehozása')}
                </button>
              </form>
              <div className="space-y-2 max-h-56 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
                {durationEstimates.map((d) => (
                  <div
                    key={d.id}
                    className="p-2 border border-slate-200 dark:border-slate-800 rounded text-xs space-y-1 font-mono tabular-nums"
                  >
                    <div className="flex justify-between">
                      <span className="font-sans font-semibold">
                        {d.taskTitle} ({d.category})
                      </span>
                      <span>
                        {tx('Becsült')}: {d.estimatedMinutes}p · {d.learnedMultiplierAfter}x
                      </span>
                    </div>
                    {d.actualMinutes === null ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={actualMinutesMap[d.id] ?? d.estimatedMinutes}
                          onChange={(e) =>
                            setActualMinutesMap((m) => ({
                              ...m,
                              [d.id]: Number(e.target.value) || 1,
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCompleteDuration(d.id)}
                          className="px-2.5 py-1 text-[11px] font-sans border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          {tx('Valós idő rögzítése')}
                        </button>
                      </div>
                    ) : (
                      <div className="text-slate-500">
                        {tx('Valós')}: {d.actualMinutes}p · arány={d.errorRatio}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Tokenkeretes Kontextus-csomagoló')}
                </h3>
              </div>
              <form onSubmit={handlePackContext} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={ctxQuery}
                  onChange={(e) => setCtxQuery(e.target.value)}
                  placeholder={tx('Keresési téma / kontextus')}
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  min={50}
                  max={32000}
                  value={ctxBudget}
                  onChange={(e) => setCtxBudget(Number(e.target.value) || 500)}
                  className="w-24 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Csomagolás')}
                </button>
              </form>
              {packedCtx && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div className="font-mono tabular-nums text-slate-500">
                    {packedCtx.usedTokens}/{packedCtx.tokenBudget} token · {packedCtx.items.length}{' '}
                    {tx('kiválasztva')} · {packedCtx.droppedCount} {tx('kihagyva')}
                  </div>
                  <pre className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded text-[11px] max-h-44 overflow-auto whitespace-pre-wrap">
                    {packedCtx.compiledContext || tx('Nincs releváns találat a memóriában.')}
                  </pre>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Alternatív Megoldások (A/B Terv) Verifikációval')}
              </h3>
            </div>
            <form onSubmit={handleAbPlan} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={planGoal}
                onChange={(e) => setPlanGoal(e.target.value)}
                placeholder={tx('Megoldandó cél')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={planConstraints}
                onChange={(e) => setPlanConstraints(e.target.value)}
                placeholder={tx('Megkötések (opcionális)')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('A/B Terv Készítése')}
              </button>
            </form>
            {abPlanRuns.slice(0, 2).map((run) => (
              <div
                key={run.id}
                className="p-3 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-2"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {run.goal} — {tx('Ajánlott')}: {run.recommendedPlan}
                </div>
                <div className="text-slate-600 dark:text-slate-300">{run.comparisonSummary}</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded">
                    <div className="font-semibold">
                      A: {run.planA.strategyName} ({run.planA.confidencePct}%)
                    </div>
                    <ul className="list-disc pl-4 mt-1">
                      {run.planA.steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded">
                    <div className="font-semibold">
                      B: {run.planB.strategyName} ({run.planB.confidencePct}%)
                    </div>
                    <ul className="list-disc pl-4 mt-1">
                      {run.planB.steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subSection === 'uncertainty_handoff' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Bizonytalanság-jelzés és Előellenőrzés')}
                </h3>
              </div>
              <form onSubmit={handleUncertainty} className="space-y-2">
                <input
                  type="text"
                  value={uncPrompt}
                  onChange={(e) => setUncPrompt(e.target.value)}
                  placeholder={tx('Ellenőrizendő parancs vagy művelet')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">{tx('Küszöb (%)')}:</span>
                  <input
                    type="number"
                    min={30}
                    max={95}
                    value={uncThreshold}
                    onChange={(e) => setUncThreshold(Number(e.target.value) || 70)}
                    className="w-20 px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {tx('Magabiztosság Ellenőrzése')}
                  </button>
                </div>
              </form>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
                {uncertaintyChecks.map((u) => (
                  <div
                    key={u.id}
                    className="p-2 border border-slate-200 dark:border-slate-800 rounded text-xs"
                  >
                    <div className="font-mono tabular-nums">
                      {u.confidencePct}% (
                      {u.flaggedUncertain
                        ? tx('Bizonytalan — ellenőrzés szükséges')
                        : tx('Megbízható')}
                      )
                    </div>
                    <div className="text-slate-700 dark:text-slate-300 mt-0.5">
                      {u.taskOrPrompt}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('„Kérdezz, ha kell” Elemző')}
                </h3>
              </div>
              <form onSubmit={handleClarify} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={clarPrompt}
                  onChange={(e) => setClarPrompt(e.target.value)}
                  placeholder={tx('Pl. Töröld a régi mentéseket vagy időzítsd a riportot')}
                  className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Hiányok Vizsgálata')}
                </button>
              </form>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
                {clarifyRuns.map((c) => (
                  <div
                    key={c.id}
                    className="p-2 border border-slate-200 dark:border-slate-800 rounded text-xs"
                  >
                    <div className="font-semibold">
                      {c.needsClarification ? tx('Pontosítás kell') : tx('Egyértelmű kérés')}
                    </div>
                    {c.questions.map((q, idx) => (
                      <div key={idx} className="text-slate-600 dark:text-slate-300">
                        ? {q}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Ágensek Közti Átadások Naplója')} ({handoffLogs.length})
              </h3>
            </div>
            <form onSubmit={handleCreateHandoff} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={hoFrom}
                onChange={(e) => setHoFrom(e.target.value)}
                className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select
                value={hoTo}
                onChange={(e) => setHoTo(e.target.value)}
                className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={hoTitle}
                onChange={(e) => setHoTitle(e.target.value)}
                placeholder={tx('Átadott feladat')}
                className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={hoSummary}
                onChange={(e) => setHoSummary(e.target.value)}
                placeholder={tx('Átadási összefoglaló')}
                className="px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="sm:col-span-4 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('Átadás Rögzítése')}
              </button>
            </form>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
              {handoffLogs.map((h) => (
                <div
                  key={h.id}
                  className="p-2.5 border border-slate-200 dark:border-slate-800 rounded text-xs"
                >
                  <div className="flex justify-between font-mono text-[11px] text-slate-500">
                    <span>
                      {h.fromAgentName} {'->'} {h.toAgentName} · {h.status}
                    </span>
                    <span>{new Date(h.createdAt).toLocaleString(intlLocale)}</span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {h.taskTitle}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{h.summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
