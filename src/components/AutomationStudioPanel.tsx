import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookTemplate,
  Download,
  HeartPulse,
  History,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AutomationRuleBundle,
  AutomationTemplateItem,
  CompoundConditionNode,
  RuleConflictReport,
  RuleExecutionTrace,
  RuleHealthDiagnostic,
  RuleSimulationReport,
  SignedWebhookEndpoint,
  SolarHolidaySchedulePreview,
  VisualAutomationRule,
} from '../../shared/types';
import { useLocale } from '../locales/translations';

interface Props {
  onRefreshState: () => Promise<void>;
}

export const AutomationStudioPanel: React.FC<Props> = ({ onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [section, setSection] = useState<
    'templates_editor' | 'trace_sim_health' | 'solar_webhook_bundle'
  >('templates_editor');

  const [templates, setTemplates] = useState<AutomationTemplateItem[]>([]);
  const [tplSearch, setTplSearch] = useState('');
  const [visualRules, setVisualRules] = useState<VisualAutomationRule[]>([]);
  const [traces, setTraces] = useState<RuleExecutionTrace[]>([]);
  const [conflicts, setConflicts] = useState<RuleConflictReport | null>(null);
  const [health, setHealth] = useState<RuleHealthDiagnostic | null>(null);
  const [solarPreview, setSolarPreview] = useState<SolarHolidaySchedulePreview | null>(null);
  const [signedWebhooks, setSignedWebhooks] = useState<SignedWebhookEndpoint[]>([]);
  const [simReport, setSimReport] = useState<RuleSimulationReport | null>(null);

  // Visual compound rule editor (F052 + F057)
  const [ruleName, setRuleName] = useState('');
  const [ruleOp, setRuleOp] = useState<'AND' | 'OR' | 'NOT'>('AND');
  const [metricField, setMetricField] = useState<'ram' | 'cpu' | 'temp' | 'disk'>('ram');
  const [metricValue, setMetricValue] = useState(82);
  const [winStart, setWinStart] = useState('07:00');
  const [winEnd, setWinEnd] = useState('22:00');
  const [requireHoliday, setRequireHoliday] = useState<'ignore' | 'only_holiday' | 'only_workday'>(
    'ignore'
  );
  const [actionKind, setActionKind] =
    useState<VisualAutomationRule['actionKind']>('telegram_notify');
  const [actionTarget, setActionTarget] = useState('Magas terhelés riasztás');

  // Signed webhook creator & tester (F056)
  const [swhSlug, setSwhSlug] = useState('');
  const [swhName, setSwhName] = useState('');
  const [swhSecret, setSwhSecret] = useState('');
  const [testPayload, setTestPayload] = useState('{"event":"deploy","ok":true}');

  // Bundle import
  const [bundleJson, setBundleJson] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/batch03/automations/overview');
      if (res.ok) {
        const d = (await res.json()) as {
          templates: AutomationTemplateItem[];
          visualRules: VisualAutomationRule[];
          executionTraces: RuleExecutionTrace[];
          conflicts: RuleConflictReport;
          health: RuleHealthDiagnostic;
          solarPreview: SolarHolidaySchedulePreview;
          signedWebhooks: SignedWebhookEndpoint[];
        };
        setTemplates(d.templates || []);
        setVisualRules(d.visualRules || []);
        setTraces(d.executionTraces || []);
        setConflicts(d.conflicts || null);
        setHealth(d.health || null);
        setSolarPreview(d.solarPreview || null);
        setSignedWebhooks(d.signedWebhooks || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q)
    );
  }, [templates, tplSearch]);

  const handleInstallTemplate = async (id: string) => {
    const res = await fetch(`/api/batch03/automations/templates/${id}/install`, { method: 'POST' });
    const d = (await res.json()) as { rule?: VisualAutomationRule; error?: string };
    setStatusMsg(
      d.rule ? tx('Sablon telepítve: {0}', d.rule.name) : d.error || tx('Telepítési hiba.')
    );
    await loadAll();
    await onRefreshState();
  };

  const handleCreateVisualRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    const children: CompoundConditionNode[] = [
      {
        id: 'leaf-metric',
        type: 'leaf',
        leaf: { kind: 'metric', field: metricField, op: '>=', value: metricValue },
      },
      {
        id: 'leaf-win',
        type: 'leaf',
        leaf: { kind: 'time_window', startHHMM: winStart, endHHMM: winEnd },
      },
    ];
    if (requireHoliday !== 'ignore') {
      children.push({
        id: 'leaf-hol',
        type: 'leaf',
        leaf: { kind: 'holiday', country: 'HU', mustBeHoliday: requireHoliday === 'only_holiday' },
      });
    }
    const conditionTree: CompoundConditionNode = {
      id: 'root-grp',
      type: 'group',
      operator: ruleOp,
      children,
    };

    const res = await fetch('/api/batch03/automations/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: ruleName,
        triggerKind: `${metricField}_above`,
        thresholdValue: metricValue,
        conditionTree,
        actionKind,
        actionTarget,
      }),
    });
    if (res.ok) {
      setRuleName('');
      setStatusMsg(tx('Összetett vizuális szabály létrehozva.'));
      await loadAll();
      await onRefreshState();
    }
  };

  const handleDryRunTrace = async (ruleId: string) => {
    const res = await fetch(`/api/batch03/automations/rules/${ruleId}/trace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun: true }),
    });
    const d = (await res.json()) as { trace?: RuleExecutionTrace };
    if (d.trace) {
      setStatusMsg(tx('Szabály-teszt lefutott: {0}', d.trace.actionResult));
      await loadAll();
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    await fetch(`/api/batch03/automations/rules/${ruleId}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleSimulateWeek = async () => {
    const res = await fetch('/api/batch03/automations/simulate-week', { method: 'POST' });
    const d = (await res.json()) as { report?: RuleSimulationReport };
    if (d.report) {
      setSimReport(d.report);
      setStatusMsg(
        tx('7 napos szimuláció kész: {0} várható aktiválódás.', d.report.totalSimulatedTriggers)
      );
    }
  };

  const handleCreateSignedWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!swhSlug.trim()) return;
    const res = await fetch('/api/batch03/automations/webhooks/signed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: swhSlug,
        name: swhName || swhSlug,
        secret: swhSecret || undefined,
      }),
    });
    const d = (await res.json()) as { webhook?: SignedWebhookEndpoint; error?: string };
    if (res.ok && d.webhook) {
      setSwhSlug('');
      setSwhName('');
      setStatusMsg(tx('Aláírt HMAC-SHA256 webhook létrehozva: /hooks/signed/{0}', d.webhook.slug));
      await loadAll();
      await onRefreshState();
    } else if (d.error) {
      setStatusMsg(d.error);
    }
  };

  const handleTestSignedWebhook = async (slug: string) => {
    if (!swhSecret.trim()) {
      setStatusMsg(tx('Add meg a teszt titkos kulcsot a HMAC aláírás próbahíváshoz.'));
      return;
    }
    const signRes = await fetch(`/api/batch03/automations/webhooks/signed/${slug}/sign-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: swhSecret, payload: testPayload }),
    });
    const sigData = (await signRes.json()) as {
      signatureHeader?: string;
      timestampHeader?: string;
    };
    if (!sigData.signatureHeader) return;

    const trigRes = await fetch(`/api/batch03/automations/webhooks/signed/${slug}/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-NovaSwarm-Signature': sigData.signatureHeader,
        'X-NovaSwarm-Timestamp': sigData.timestampHeader || '',
      },
      body: testPayload,
    });
    const trigOut = (await trigRes.json()) as { ok?: boolean; error?: string };
    setStatusMsg(
      trigOut.ok
        ? tx('Aláírt webhook teszt sikeres!')
        : trigOut.error || tx('Webhook aláírás elutasítva.')
    );
    await loadAll();
  };

  const handleExportBundle = async () => {
    const res = await fetch('/api/batch03/automations/bundle/export');
    const d = (await res.json()) as { bundle?: AutomationRuleBundle };
    if (d.bundle) {
      setBundleJson(JSON.stringify(d.bundle, null, 2));
      setStatusMsg(tx('Szabálycsomag exportálva (titkok nélkül).'));
    }
  };

  const handleImportBundle = async () => {
    try {
      const parsed = JSON.parse(bundleJson) as AutomationRuleBundle;
      const res = await fetch('/api/batch03/automations/bundle/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bundle: parsed }),
      });
      const d = (await res.json()) as {
        importedVisual?: number;
        importedAutonomy?: number;
        skippedDuplicates?: number;
        error?: string;
      };
      if (res.ok) {
        setStatusMsg(
          tx(
            'Importálva: {0} vizuális, {1} autonómia szabály ({2} duplikátum kihagyva).',
            d.importedVisual ?? 0,
            d.importedAutonomy ?? 0,
            d.skippedDuplicates ?? 0
          )
        );
        await loadAll();
      } else {
        setStatusMsg(d.error || tx('Import hiba.'));
      }
    } catch {
      setStatusMsg(tx('Érvénytelen JSON csomag.'));
    }
  };

  return (
    <div className="space-y-6" data-testid="automation-studio-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {tx('Automatizmus-stúdió és Szimulátor')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              '50 magyar szabály-sablon, AND/OR/NOT feltétel-fa, napkelte/ünnepnap időzítő, aláírt webhook és 7 napos visszajátszás.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'templates_editor', label: tx('Sablonok és Szerkesztő') },
              { id: 'trace_sim_health', label: tx('Ütközés, Szimuláció és Egészség') },
              { id: 'solar_webhook_bundle', label: tx('Napállás, Webhook és Csomag') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                section === item.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.label}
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

      {section === 'templates_editor' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Vizuális Szabályszerkesztő (AND / OR / NOT + Időablak)')}
            </h3>
            <form
              onSubmit={handleCreateVisualRule}
              className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
            >
              <input
                type="text"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                placeholder={tx('Szabály neve')}
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <select
                value={ruleOp}
                onChange={(e) => setRuleOp(e.target.value as 'AND' | 'OR' | 'NOT')}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="AND">AND (Mind)</option>
                <option value="OR">OR (Bármely)</option>
                <option value="NOT">NOT (Negált)</option>
              </select>
              <select
                value={metricField}
                onChange={(e) => setMetricField(e.target.value as typeof metricField)}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="ram">RAM (%)</option>
                <option value="cpu">CPU (%)</option>
                <option value="temp">Hőfok (°C)</option>
                <option value="disk">Lemez (%)</option>
              </select>
              <input
                type="number"
                value={metricValue}
                onChange={(e) => setMetricValue(Number(e.target.value) || 80)}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 tabular-nums"
              />
              <select
                value={requireHoliday}
                onChange={(e) => setRequireHoliday(e.target.value as typeof requireHoliday)}
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="ignore">{tx('Minden napon')}</option>
                <option value="only_holiday">{tx('Csak HU ünnepnapon')}</option>
                <option value="only_workday">{tx('Csak nem-ünnepnapon')}</option>
              </select>
              <input
                type="text"
                value={winStart}
                onChange={(e) => setWinStart(e.target.value)}
                placeholder="07:00"
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
              <input
                type="text"
                value={winEnd}
                onChange={(e) => setWinEnd(e.target.value)}
                placeholder="22:00"
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
              <select
                value={actionKind}
                onChange={(e) =>
                  setActionKind(e.target.value as VisualAutomationRule['actionKind'])
                }
                className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="telegram_notify">Telegram</option>
                <option value="ram_cleanup">RAM tisztítás</option>
                <option value="run_agent_prompt">Ágens prompt</option>
                <option value="gpio_set">GPIO vezérlés</option>
                <option value="log_only">Csak napló</option>
              </select>
              <input
                type="text"
                value={actionTarget}
                onChange={(e) => setActionTarget(e.target.value)}
                placeholder={tx('Cél / üzenet')}
                className="sm:col-span-2 px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                {tx('Mentés')}
              </button>
            </form>

            {visualRules.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {visualRules.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {r.category} · {r.actionKind} {'->'} {r.actionTarget} · {tx('futások')}:{' '}
                        {r.triggerCount}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDryRunTrace(r.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3 w-3" />
                        {tx('Száraz Teszt')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteRule(r.id)}
                        className="p-1 text-red-700 hover:bg-red-50 rounded"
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

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookTemplate className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Szabály-sablontár')} ({filteredTemplates.length}/{templates.length})
                </h3>
              </div>
              <input
                type="text"
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder={tx('Keresés a 50 sablon között...')}
                className="w-64 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-3 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {tpl.code} · {tpl.category}
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {tpl.name}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 mt-1">{tpl.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleInstallTemplate(tpl.id)}
                    className="self-start px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {tx('Telepítés')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'trace_sim_health' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Szabály-ütközés Észlelő')}
                </h3>
              </div>
              {!conflicts || !conflicts.hasConflicts ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {tx(
                    'Nincs ütközés ({0} szabály ellenőrizve).',
                    conflicts?.totalRulesChecked ?? 0
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {conflicts.conflicts.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 rounded text-xs"
                    >
                      <div className="font-semibold">
                        {c.ruleAName} {'<->'} {c.ruleBName}
                      </div>
                      <div className="mt-0.5">{c.reason}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {c.recommendation}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Szabály-egészség Diagnosztika')}
                </h3>
              </div>
              {health && (
                <div className="space-y-2 text-xs">
                  <div className="font-mono tabular-nums text-slate-500">
                    {health.healthyCount}/{health.totalRules} {tx('egészséges')} ·{' '}
                    {health.warningsCount} {tx('figyelmeztetés')}
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {health.items.map((it) => (
                      <div
                        key={it.ruleId}
                        className="p-2 border border-slate-200 dark:border-slate-800 rounded"
                      >
                        <div className="font-semibold">
                          {it.ruleName} · {it.status}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">{it.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Szimulációs Mód: „Mi történt volna a múlt héten?”')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleSimulateWeek()}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {tx('7 Napos Visszajátszás Indítása')}
              </button>
            </div>
            {simReport && (
              <div className="space-y-2 text-xs">
                <div className="font-mono tabular-nums text-slate-500">
                  {simReport.totalRulesEvaluated} {tx('szabály')} ·{' '}
                  {simReport.totalSimulatedTriggers} {tx('szimulált indítás az elmúlt 7 napban')}
                </div>
                {simReport.perRule.map((r) => (
                  <div
                    key={r.ruleId}
                    className="p-2 border border-slate-200 dark:border-slate-800 rounded flex flex-wrap justify-between gap-2 font-mono tabular-nums"
                  >
                    <span className="font-sans font-medium">{r.ruleName}</span>
                    <span>
                      {r.simulatedHits}x · {r.estimatedImpact}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Szabály-futási Előzmények és Lépésenkénti Hibakereső')}
              </h3>
            </div>
            {traces.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx(
                  'Futtass egy Száraz Tesztet bármely szabályon a lépésenkénti kiértékelési fa megtekintéséhez.'
                )}
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {traces.slice(0, 8).map((tr) => (
                  <div
                    key={tr.id}
                    className="p-2.5 border border-slate-200 dark:border-slate-800 rounded text-xs space-y-1"
                  >
                    <div className="flex justify-between font-mono text-[11px] text-slate-500">
                      <span>
                        {tr.ruleName} · {tr.matched ? tx('EGYEZIK') : tx('NEM TELJESÜLT')}
                      </span>
                      <span>{new Date(tr.executedAt).toLocaleString(intlLocale)}</span>
                    </div>
                    <div className="space-y-0.5 font-mono text-[11px]">
                      {tr.steps.map((st) => (
                        <div key={st.nodeId}>
                          [{st.result ? 'IGAZ' : 'HAMIS'}] {st.label} ({st.detail})
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'solar_webhook_bundle' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Sun className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Napkelte/Napnyugta és Magyar Ünnepnapok')}
                </h3>
              </div>
              {solarPreview && (
                <div className="space-y-2 text-xs">
                  <div className="font-mono tabular-nums">
                    {tx('Napkelte')}: {solarPreview.sunriseLocalHHMM} · {tx('Napnyugta')}:{' '}
                    {solarPreview.sunsetLocalHHMM} ·{' '}
                    {solarPreview.isDaylightNow ? tx('Nappal') : tx('Éjszaka')}
                  </div>
                  <div className="font-medium">
                    {solarPreview.isHungarianHoliday
                      ? tx('Ma magyar munkaszüneti nap van: {0}', solarPreview.holidayName || '')
                      : tx('Ma nem magyar állami ünnepnap van.')}
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-[11px] font-mono text-slate-500">
                      {tx('Közelgő magyar ünnepnapok')}:
                    </div>
                    {solarPreview.upcomingHolidays.map((h) => (
                      <div key={h.date} className="font-mono tabular-nums text-[11px]">
                        {h.date} — {h.name}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Aláírt HMAC-SHA256 Webhookok')} ({signedWebhooks.length})
                </h3>
              </div>
              <form onSubmit={handleCreateSignedWebhook} className="space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={swhSlug}
                    onChange={(e) => setSwhSlug(e.target.value)}
                    placeholder="ci-build"
                    className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={swhName}
                    onChange={(e) => setSwhName(e.target.value)}
                    placeholder={tx('Webhook neve')}
                    className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
                <input
                  type="password"
                  value={swhSecret}
                  onChange={(e) => setSwhSecret(e.target.value)}
                  placeholder={tx('Aláíró titkos kulcs (titkosítva tárolva)')}
                  className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx('Aláírt Webhook Létrehozása')}
                </button>
              </form>
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <input
                  type="text"
                  value={testPayload}
                  onChange={(e) => setTestPayload(e.target.value)}
                  aria-label={tx('Teszt JSON payload')}
                  className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                {signedWebhooks.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-2 p-2 border border-slate-200 dark:border-slate-800 rounded"
                  >
                    <div className="font-mono text-[11px] tabular-nums">
                      /hooks/signed/{w.slug} · {w.hitCount}x · {w.lastSignatureStatus || 'új'}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleTestSignedWebhook(w.slug)}
                      className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      {tx('HMAC Teszt')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Szabálycsomagok Export / Import (Titkok Nélkül)')}
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleExportBundle()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {tx('Exportálás JSON-be')}
              </button>
              <button
                type="button"
                onClick={() => void handleImportBundle()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                {tx('Importálás JSON-ből')}
              </button>
            </div>
            <textarea
              rows={5}
              value={bundleJson}
              onChange={(e) => setBundleJson(e.target.value)}
              placeholder={tx('Illeszd be az exportált szabálycsomag JSON tartalmát...')}
              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
};
