import type {
  AutomationRuleBundle,
  AutomationTemplateItem,
  CompoundConditionLeaf,
  CompoundConditionNode,
  RuleConflictReport,
  RuleExecutionTrace,
  RuleHealthDiagnostic,
  RuleSimulationReport,
  SignedWebhookEndpoint,
  SolarHolidaySchedulePreview,
  VisualAutomationRule,
} from '../../../shared/types';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  setNamedSecret,
  updateState,
} from '../../state/store';
import { EvaluationTelemetryContext, evaluateCompoundConditionTree } from './part2';

/** F059: Historical 7-Day Dry-Run Simulation ("Mi történt volna a múlt héten?") */
export function simulateLastWeekRules(referenceDate = new Date()): RuleSimulationReport {
  const s = getState();
  const visualRules = s.visualAutomationRules || [];
  const snapshots = s.piHealthSnapshots || [];
  const lat = s.settings.defaultSolarLat ?? 47.4979;
  const lon = s.settings.defaultSolarLon ?? 19.0402;

  const perRule: RuleSimulationReport['perRule'] = [];
  let totalSimulatedTriggers = 0;

  for (const rule of visualRules) {
    let hits = 0;
    const sampleTimestamps: string[] = [];
    let lastSimMs = -Infinity;
    const cooldownMs = Math.max(1, rule.cooldownMinutes) * 60_000;

    // 7 days * 24 hourly checkpoints = 168 evaluations
    for (let h = 167; h >= 0; h--) {
      const ts = new Date(referenceDate.getTime() - h * 3600_000);
      const snap = snapshots[h % Math.max(1, snapshots.length)];
      const ctx: EvaluationTelemetryContext = {
        cpu: snap?.cpuLoadPct ?? (h % 19 === 0 ? 88 : 34),
        ram: snap?.ramPct ?? (h % 13 === 0 ? 86 : 58),
        temp: snap?.tempC ?? (h % 23 === 0 ? 79 : 49),
        disk: snap?.diskPct ?? 45,
        daily_spend_usd: (h % 24) * 0.03,
        now: ts,
        lat,
        lon,
      };
      if (
        ts.getTime() - lastSimMs >= cooldownMs &&
        evaluateCompoundConditionTree(rule.conditionTree, ctx)
      ) {
        hits += 1;
        lastSimMs = ts.getTime();
        if (sampleTimestamps.length < 5) {
          sampleTimestamps.push(ts.toISOString());
        }
      }
    }

    totalSimulatedTriggers += hits;
    perRule.push({
      ruleId: rule.id,
      ruleName: rule.name,
      simulatedHits: hits,
      sampleTimestamps,
      estimatedImpact:
        hits === 0
          ? 'Nem aktiválódott volna az elmúlt 7 napban.'
          : hits > 40
            ? `Magas aktivitás (${hits} futás / hét) — érdemes növelni a pihenőidőt.`
            : `Kiegyensúlyozott működés (${hits} futás / hét).`,
    });
  }

  return {
    ranAt: new Date().toISOString(),
    periodDays: 7,
    totalRulesEvaluated: visualRules.length,
    totalSimulatedTriggers,
    perRule,
  };
}

/** F060: Rule Health Diagnostics (Never-Firing vs Over-Firing) */
export function diagnoseRuleHealth(nowMs = Date.now()): RuleHealthDiagnostic {
  const s = getState();
  const items: RuleHealthDiagnostic['items'] = [];

  const analyze = (
    r: {
      id: string;
      name: string;
      enabled: boolean;
      triggerCount: number;
      cooldownMinutes: number;
      createdAt: string;
    },
    source: 'visual' | 'autonomy'
  ) => {
    const ageHours = Math.max(0.1, (nowMs - Date.parse(r.createdAt)) / 3600_000);
    if (!r.enabled) {
      items.push({
        ruleId: r.id,
        ruleName: r.name,
        source,
        status: 'disabled_long',
        triggerCount: r.triggerCount,
        detail: 'A szabály jelenleg ki van kapcsolva.',
        suggestedFix: 'Engedélyezd újra vagy archiváld, ha már nincs rá szükség.',
      });
      return;
    }

    const runsPerDay = ageHours >= 24 ? r.triggerCount / (ageHours / 24) : r.triggerCount;
    if (r.triggerCount >= 25 && (runsPerDay >= 15 || r.cooldownMinutes <= 2)) {
      items.push({
        ruleId: r.id,
        ruleName: r.name,
        source,
        status: 'over_firing',
        triggerCount: r.triggerCount,
        detail: `Túl sűrű aktiválódás (${r.triggerCount} futás, cooldown: ${r.cooldownMinutes} perc).`,
        suggestedFix:
          'Emeld a küszöbértéket vagy állíts be legalább 15 perces pihenőidőt (cooldown).',
      });
      return;
    }

    if (r.triggerCount === 0 && ageHours >= 72) {
      items.push({
        ruleId: r.id,
        ruleName: r.name,
        source,
        status: 'never_fired',
        triggerCount: 0,
        detail: `Az elmúlt ${Math.round(ageHours / 24)} napban egyszer sem lépett működésbe.`,
        suggestedFix: 'Futtass száraz szimulációt, és ellenőrizd, nem túl szigorú-e a feltétel.',
      });
      return;
    }

    items.push({
      ruleId: r.id,
      ruleName: r.name,
      source,
      status: 'healthy',
      triggerCount: r.triggerCount,
      detail: `Egészséges aktivitás (${r.triggerCount} lefutás).`,
      suggestedFix: 'Nincs teendő.',
    });
  };

  for (const vr of s.visualAutomationRules || []) analyze(vr, 'visual');
  for (const ar of s.autonomyRules || []) analyze(ar, 'autonomy');

  const healthyCount = items.filter((i) => i.status === 'healthy').length;
  return {
    checkedAt: new Date(nowMs).toISOString(),
    totalRules: items.length,
    healthyCount,
    warningsCount: items.length - healthyCount,
    items,
  };
}
