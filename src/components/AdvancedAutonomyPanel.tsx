import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Coins,
  Cpu,
  FlaskConical,
  Lightbulb,
  ListChecks,
  Play,
  RefreshCw,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type {
  ActionPlanPreview,
  AutonomyExperimentRun,
  CostEfficiencyAdvice,
  DailyLessonLearned,
  HabitRuleSuggestion,
  ResourceScheduleDecision,
  RiskPostActionAlert,
  SelfHealingRuleProposal,
  Settings,
  TaskCheckpointRecord,
  WeeklySelfEvaluationReport,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  settings?: Settings;
  onRefreshState: () => Promise<void>;
}

interface OverviewPayload {
  habitRuleSuggestions: HabitRuleSuggestion[];
  selfHealingProposals: SelfHealingRuleProposal[];
  autonomyExperiments: AutonomyExperimentRun[];
  actionPlanPreviews: ActionPlanPreview[];
  riskPostActionAlerts: RiskPostActionAlert[];
  dailyLessonsLearned: DailyLessonLearned[];
  taskCheckpoints: TaskCheckpointRecord[];
  resourceScheduleDecisions: ResourceScheduleDecision[];
  costEfficiencyAdvices: CostEfficiencyAdvice[];
  weeklyEvaluations: WeeklySelfEvaluationReport[];
}

export const AdvancedAutonomyPanel: React.FC<Props> = ({ settings, onRefreshState }) => {
  const { tx } = useLocale();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // F253 Experiment AB
  const [expName, setExpName] = useState('Prompt összehasonlítás');
  const [expPrompt, setExpPrompt] = useState('');
  const [expVarA, setExpVarA] = useState('Tömör gyors prompt');
  const [expVarB, setExpVarB] = useState('Lépésenkénti ellenőrzött prompt');

  // F254 Action plan preview
  const [planTitle, setPlanTitle] = useState('');
  const [planStepsText, setPlanStepsText] = useState('');

  // F255 Risk test
  const [riskActionText, setRiskActionText] = useState('');
  const [riskLevel, setRiskLevel] = useState<'medium' | 'high' | 'critical'>('high');

  // F257 Task Checkpoint
  const [cpName, setCpName] = useState('');
  const [cpStepsText, setCpStepsText] = useState('1. Adatgyűjtés\n2. Feldolgozás\n3. Ellenőrzés');

  // F258 Resource schedule
  const [jobName, setJobName] = useState('RAG Index Újraépítés');
  const [jobRamMb, setJobRamMb] = useState(512);

  const loadData = useCallback(async () => {
    const res = await fetch('/api/batch09/overview', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as OverviewPayload;
      setData(json);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const runPost = async (key: string, url: string, body?: unknown, successMsg?: string) => {
    setBusy(key);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setBanner({ ok: false, text: json.error || `HTTP ${res.status}` });
        return null;
      }
      if (successMsg) setBanner({ ok: true, text: successMsg });
      await Promise.all([loadData(), onRefreshState()]);
      return json;
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Haladó Autonómia, Öngyógyítás & Tanulási Központ')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Szokás-alapú szabályok, önjavítás, A/B kísérletek, terv-előnézet, kockázati figyelmeztető, napi tanulságok, checkpointok és költség-autopilóta'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy === 'risk-toggle'}
            onClick={async () => {
              setBusy('risk-toggle');
              try {
                await fetch('/api/settings', {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    riskBasedPostAlertInFullMode: !(settings?.riskBasedPostAlertInFullMode ?? true),
                  }),
                });
                await Promise.all([loadData(), onRefreshState()]);
              } finally {
                setBusy(null);
              }
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
              (settings?.riskBasedPostAlertInFullMode ?? true)
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
            }`}
          >
            {tx('Teljes mód utólagos figyelmeztetés (F255)')}:{' '}
            {(settings?.riskBasedPostAlertInFullMode ?? true) ? tx('AKTÍV') : tx('Ki')}
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tx('Frissítés')}
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            banner.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* F251 Habit-to-rule & F252 Self-healing rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Szokás-alapú Szabályjavaslatok (F251)')}
            </h3>
            <button
              type="button"
              disabled={busy === 'hab-scan'}
              onClick={() =>
                void runPost(
                  'hab-scan',
                  '/api/batch09/autonomy/habit-suggestions/analyze',
                  undefined,
                  tx('Ismétlődő műveletek elemzése kész.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Szokások Elemzése')}
            </button>
          </div>
          <div className="space-y-2 max-h-52 overflow-y-auto">
            {(data?.habitRuleSuggestions || []).map((sug) => (
              <div
                key={sug.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {sug.patternTitle}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {sug.proposedAction} · {sug.confidencePct}% · {sug.status}
                  </div>
                </div>
                {sug.status === 'pending' && (
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void runPost(
                          `hab-acc-${sug.id}`,
                          `/api/batch09/autonomy/habit-suggestions/${sug.id}/resolve`,
                          { decision: 'accepted' },
                          tx('Szabály létrehozva.')
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded"
                    >
                      {tx('Elfogad')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runPost(
                          `hab-dis-${sug.id}`,
                          `/api/batch09/autonomy/habit-suggestions/${sug.id}/resolve`,
                          { decision: 'dismissed' }
                        )
                      }
                      className="px-2.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded"
                    >
                      {tx('Elutasít')}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {(data?.habitRuleSuggestions || []).length === 0 && (
              <div className="text-xs text-slate-500">
                {tx(
                  'Még nincs automatizmus-javaslat. Gyakori eszközműveletek után futtasd az elemzést.'
                )}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Öngyógyító Szabályok (F252)')}
            </h3>
            <button
              type="button"
              disabled={busy === 'heal-scan'}
              onClick={() =>
                void runPost(
                  'heal-scan',
                  '/api/batch09/autonomy/self-heal/scan',
                  undefined,
                  tx('Szabály-hibák ellenőrzése kész.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Hibás Szabályok Keresése')}
            </button>
          </div>
          <div className="space-y-2 max-h-52 overflow-y-auto">
            {(data?.selfHealingProposals || []).map((p) => (
              <div
                key={p.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {p.ruleName}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {p.detectedIssue}
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    {p.proposedFixSummary} ({p.status})
                  </div>
                </div>
                {p.status === 'open' && (
                  <button
                    type="button"
                    onClick={() =>
                      void runPost(
                        `heal-app-${p.id}`,
                        `/api/batch09/autonomy/self-heal/${p.id}/resolve`,
                        { decision: 'applied' },
                        tx('Szabályjavítás alkalmazva.')
                      )
                    }
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 text-white rounded shrink-0"
                  >
                    {tx('Javítás Alkalmazása')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F253 Experiment AB & F254 Action Plan Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Kísérleti Mód — A/B Összehasonlítás (F253)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={expName}
              onChange={(e) => setExpName(e.target.value)}
              placeholder={tx('Kísérlet neve')}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={expPrompt}
              onChange={(e) => setExpPrompt(e.target.value)}
              placeholder={tx('Teszt feladat szövege...')}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={expVarA}
              onChange={(e) => setExpVarA(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={expVarB}
              onChange={(e) => setExpVarB(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'exp-ab' || !expPrompt.trim()}
              onClick={async () => {
                const res = await runPost(
                  'exp-ab',
                  '/api/batch09/autonomy/experiments',
                  {
                    name: expName,
                    taskPrompt: expPrompt,
                    variantAModelOrPrompt: expVarA,
                    variantBModelOrPrompt: expVarB,
                  },
                  tx('A/B kísérlet kiértékelve.')
                );
                if (res) setExpPrompt('');
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('A/B Mérés Futtatása')}
            </button>
          </div>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {(data?.autonomyExperiments || []).slice(0, 4).map((e) => (
              <div
                key={e.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs"
              >
                <div className="flex justify-between font-semibold">
                  <span>{e.name}</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    {tx('Győztes')}: {e.winner}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">{e.rationale}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Akcióterv Előnézet Nagy Művelet Előtt (F254)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder={tx('Művelet neve (pl. SQLite Index Újraépítés)')}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'plan-prev' || !planTitle.trim()}
              onClick={async () => {
                const res = await runPost(
                  'plan-prev',
                  '/api/batch09/autonomy/action-plans',
                  {
                    operationTitle: planTitle,
                    stepsText: planStepsText
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean),
                  },
                  tx('Műveleti terv előnézet elkészült.')
                );
                if (res) {
                  setPlanTitle('');
                  setPlanStepsText('');
                }
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Terv Előnézet')}
            </button>
          </div>
          <textarea
            rows={2}
            value={planStepsText}
            onChange={(e) => setPlanStepsText(e.target.value)}
            placeholder={tx(
              'Lépések soronként (üresen automatikusan generál biztonságos 3 lépést)'
            )}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
          />
          <div className="space-y-2 max-h-36 overflow-y-auto">
            {(data?.actionPlanPreviews || []).slice(0, 3).map((pl) => (
              <div
                key={pl.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{pl.operationTitle}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {pl.steps.length} {tx('lépés')} · {pl.overallRisk} · ~{pl.estimatedDurationSec}s
                    · ${pl.estimatedCostUsd}
                  </div>
                </div>
                {!pl.approvedToExecute ? (
                  <button
                    type="button"
                    onClick={() =>
                      void runPost(
                        `app-pl-${pl.id}`,
                        `/api/batch09/autonomy/action-plans/${pl.id}/approve`
                      )
                    }
                    className="px-2.5 py-1 text-[11px] bg-emerald-700 text-white rounded"
                  >
                    {tx('Jóváhagy')}
                  </button>
                ) : (
                  <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    {tx('JÓVÁHAGYVA')}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F255 Risk-based Mode & F256 Mit tanultál? Daily Digest */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Kockázati Alapú Műveleti Kapu (F255)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={riskActionText}
              onChange={(e) => setRiskActionText(e.target.value)}
              placeholder={tx('Kockázatos művelet leírása...')}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <select
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value as 'medium' | 'high' | 'critical')}
              className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            >
              <option value="medium">{tx('Közepes')}</option>
              <option value="high">{tx('Magas')}</option>
              <option value="critical">{tx('Kritikus')}</option>
            </select>
            <button
              type="button"
              disabled={busy === 'risk-eval' || !riskActionText.trim()}
              onClick={async () => {
                const res = await runPost(
                  'risk-eval',
                  '/api/batch09/autonomy/risk-evaluate',
                  { actionSummary: riskActionText, riskLevel },
                  tx('Kockázati kiértékelés rögzítve.')
                );
                if (res) setRiskActionText('');
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tx('Kiértékelés')}
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {(data?.riskPostActionAlerts || []).slice(0, 5).map((al) => (
              <div
                key={al.id}
                className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex justify-between items-center gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold">{al.actionSummary}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {al.autonomyModeAtExecution} · {al.executionDecision}
                  </div>
                </div>
                {!al.acknowledged && (
                  <button
                    type="button"
                    onClick={() =>
                      void runPost(`ack-${al.id}`, `/api/batch09/autonomy/risk-alerts/${al.id}/ack`)
                    }
                    className="px-2 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {tx('Nyugtáz')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('„Mit tanultál?” Napi Összefoglaló (F256)')}
            </h3>
            <button
              type="button"
              disabled={busy === 'lessons'}
              onClick={() =>
                void runPost(
                  'lessons',
                  '/api/batch09/autonomy/daily-lessons',
                  undefined,
                  tx('Napi tanulság-összefoglaló elkészült.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Napi Tanulságok Generálása')}
            </button>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {(data?.dailyLessonsLearned || []).slice(0, 3).map((d) => (
              <div
                key={d.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100">{d.headline}</div>
                {d.lessons.map((l, i) => (
                  <div key={i} className="text-[11px] text-slate-600 dark:text-slate-300">
                    • {l}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F257 Checkpoints, F258 Resource Scheduling & F259 Cost Autopilot */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Activity className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Hosszú Feladat Checkpointok (F257)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={cpName}
              onChange={(e) => setCpName(e.target.value)}
              placeholder={tx('Hosszú feladat neve')}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'new-cp'}
              onClick={async () => {
                const res = await runPost(
                  'new-cp',
                  '/api/batch09/autonomy/checkpoints',
                  {
                    taskName: cpName,
                    steps: cpStepsText
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                  tx('Checkpoint elmentve.')
                );
                if (res) setCpName('');
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Mentés')}
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {(data?.taskCheckpoints || []).slice(0, 4).map((cp) => (
              <div
                key={cp.id}
                className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex justify-between items-center gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{cp.taskName}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {cp.currentStepIndex}/{cp.totalSteps} · {cp.status}
                  </div>
                </div>
                {cp.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() =>
                      void runPost(
                        `res-${cp.id}`,
                        `/api/batch09/autonomy/checkpoints/${cp.id}/resume`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-900 text-white rounded shrink-0"
                  >
                    <Play className="h-3 w-3" />
                    {tx('Folytat')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Erőforrás-tudatos Ütemező (F258)')}
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={jobName}
              onChange={(e) => setJobName(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <input
              type="number"
              min="64"
              step="64"
              value={jobRamMb}
              onChange={(e) => setJobRamMb(Number(e.target.value))}
              className="w-24 px-2 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={busy === 'rsched'}
              onClick={() =>
                void runPost(
                  'rsched',
                  '/api/batch09/autonomy/resource-schedule',
                  { jobName, estimatedRamMb: jobRamMb },
                  tx('Erőforrás-kapu kiértékelve.')
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Kapu Próba')}
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {(data?.resourceScheduleDecisions || []).slice(0, 4).map((d) => (
              <div
                key={d.id}
                className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs"
              >
                <div className="flex justify-between font-semibold">
                  <span>{d.jobName}</span>
                  <span
                    className={
                      d.decision === 'run_now'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }
                  >
                    {d.decision === 'run_now' ? tx('INDÍTHATÓ') : tx('ELHALASZTVA')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">{d.reason}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Coins className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              {tx('Költséghatékonysági Autopilóta (F259)')}
            </h3>
            <button
              type="button"
              disabled={busy === 'cost-ana'}
              onClick={() =>
                void runPost(
                  'cost-ana',
                  '/api/batch09/autonomy/cost-efficiency/analyze',
                  undefined,
                  tx('Költségoptimalizálási elemzés elkészült.')
                )
              }
              className="px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx('Elemzés')}
            </button>
          </div>
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {(data?.costEfficiencyAdvices || []).map((adv) => (
              <div
                key={adv.id}
                className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1"
              >
                <div className="flex justify-between font-semibold">
                  <span>
                    {adv.currentModel} → {adv.recommendedModel}
                  </span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    -${adv.estimatedDailySavingsUsd}/nap
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">{adv.rationale}</div>
                {adv.status === 'open' && (
                  <button
                    type="button"
                    onClick={() =>
                      void runPost(
                        `cost-app-${adv.id}`,
                        `/api/batch09/autonomy/cost-efficiency/${adv.id}/resolve`,
                        { decision: 'applied' },
                        tx('Eco routing alkalmazva.')
                      )
                    }
                    className="px-2 py-0.5 text-[11px] bg-emerald-700 text-white rounded"
                  >
                    {tx('Eco Prioritás Alkalmazása')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* F260 Weekly Self-Evaluation Multi-Week Trend */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Award className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            {tx('Heti Önértékelő Trend & Benchmark (F260)')}
          </h3>
          <button
            type="button"
            disabled={busy === 'w-trend'}
            onClick={() =>
              void runPost(
                'w-trend',
                '/api/batch09/autonomy/weekly-trend',
                { force: true },
                tx('Heti önértékelő benchmark frissítve.')
              )
            }
            className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {tx('Heti Benchmark Futtatása')}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {(data?.weeklyEvaluations || []).slice(0, 4).map((rep) => (
            <div
              key={rep.id}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1 font-mono tabular-nums"
            >
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {rep.createdAt.slice(0, 10)}
              </div>
              <div>
                {tx('Siker')}: {rep.successRatePct}% · {rep.verifiedTasks} OK
              </div>
              <div className="text-[11px] text-slate-500">
                ${rep.avgCostPerTaskUsd.toFixed(4)}/{tx('feladat')} · {rep.avgDurationMs ?? 0}ms
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
