import type { NovaSwarmState } from '../../shared/types';
import { runSkillSelfTest } from '../skills/loader';
import { appendAuditLog, getState, updateState } from '../state/store';

/**
 * NovaSwarm 0.7.1 dreaming self-improvement.
 *
 * While the dreaming extension is enabled, the nightly cycle also asks:
 * how could NovaSwarm be better or faster? It measures real state only
 * (reply latency, audit failures, memory duplicates, skill success/failure,
 * spend vs cap, local deterministic-path timing), writes proposals, and
 * applies only safe, reversible optimizations:
 *  - enable the response cache when replies are slow and it is off;
 *  - re-test verified skills with recorded failures in the strict sandbox
 *    and deprecate one whose self-test now fails (fail-closed).
 * Every applied change is snapshotted into the cycle restore point and
 * audited; restoring the cycle reverts it. No dangerous operation, no
 * external publication, no router change, no permission prompt, no model
 * call (zero cost against the dreaming/daily caps).
 */
export interface SelfImproveSnapshot {
  responseCacheEnabled?: boolean;
  skillStates?: Array<{ id: string; status: string; deprecated?: boolean; testPassed?: boolean }>;
}

export interface SelfImproveResult {
  measurements: {
    avgLatencyMs: number | null;
    latencySamples: number;
    auditFailures: number;
    auditChecked: number;
    memoryCount: number;
    duplicateMemories: number;
    skillsVerified: number;
    skillsWithFailures: number;
    dailySpendUsd: number;
    dailyCostLimitUsd: number;
    coreStatusMs: number;
  };
  proposals: string[];
  applied: string[];
  snapshot: SelfImproveSnapshot;
  reportLines: string[];
}

function measureCoreStatusMs(state: NovaSwarmState): number {
  const started = performance.now();
  // Local deterministic work only: extension + memory counting, no I/O.
  let acc = 0;
  for (const m of state.memories || []) acc += (m?.content || '').length;
  for (const s of state.skills || []) acc += (s?.name || '').length;
  void acc;
  return Math.round((performance.now() - started) * 100) / 100;
}

export function measureSelfImprove(state: NovaSwarmState): SelfImproveResult['measurements'] {
  const latencies = (state.messages || [])
    .map((m) => m?.latencyMs)
    .filter((v): v is number => typeof v === 'number' && v > 0)
    .slice(-50);
  const audit = (state.auditLogs || []).slice(-100);
  const contents = new Map<string, number>();
  for (const m of state.memories || []) {
    const key = (m?.content || '').toLowerCase().trim();
    if (key) contents.set(key, (contents.get(key) || 0) + 1);
  }
  const duplicateMemories = [...contents.values()].reduce((n, c) => n + Math.max(0, c - 1), 0);
  return {
    avgLatencyMs: latencies.length
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : null,
    latencySamples: latencies.length,
    auditFailures: audit.filter((l) => /\bHIBA\b|hiba|error|failed/i.test(l?.message || '')).length,
    auditChecked: audit.length,
    memoryCount: (state.memories || []).length,
    duplicateMemories,
    skillsVerified: (state.skills || []).filter((s) => s?.status === 'verified').length,
    skillsWithFailures: (state.skills || []).filter(
      (s) => s?.status === 'verified' && (s.failureCount ?? 0) > 0
    ).length,
    dailySpendUsd: Number(state.settings.dailySpendUsd || 0),
    dailyCostLimitUsd: Number(state.settings.dailyCostLimitUsd || 0),
    coreStatusMs: measureCoreStatusMs(state),
  };
}

/**
 * One self-improvement pass. Caller (dreaming cycle) is already gated by
 * the dreaming extension, kill switch and cost caps; this re-checks the
 * kill switch and never throws.
 */
export function runDreamSelfImprove(): SelfImproveResult {
  const state = getState();
  const measurements = measureSelfImprove(state);
  const proposals: string[] = [];
  const applied: string[] = [];
  const snapshot: SelfImproveSnapshot = { skillStates: [] };

  if (state.settings.killSwitchActive || state.settings.lockdownActive) {
    return {
      measurements,
      proposals,
      applied,
      snapshot,
      reportLines: ['• Önfejlesztés: vészleállítás aktív, nem futott.'],
    };
  }

  // Speed: slow replies + cache off -> safe reversible optimization.
  if (
    measurements.avgLatencyMs !== null &&
    measurements.avgLatencyMs >= 3000 &&
    state.settings.responseCacheEnabled === false
  ) {
    snapshot.responseCacheEnabled = false;
    updateState((s) => {
      s.settings.responseCacheEnabled = true;
    });
    applied.push(
      `válasz-cache bekapcsolva (átlagos válaszidő ${measurements.avgLatencyMs} ms, ${measurements.latencySamples} minta)`
    );
  } else if (measurements.avgLatencyMs !== null && measurements.avgLatencyMs >= 3000) {
    proposals.push(
      `válaszidő magas (${measurements.avgLatencyMs} ms átlag), cache már be van kapcsolva; olcsóbb/gyorsabb modell vagy rövidebb eszközlánc javasolt`
    );
  }

  // Quality: re-test verified skills with failures in the strict sandbox.
  const failing = (getState().skills || [])
    .filter((s) => s?.status === 'verified' && !s.deprecated && (s.failureCount ?? 0) > 0)
    .slice(0, 3);
  for (const skill of failing) {
    snapshot.skillStates!.push({
      id: skill.id,
      status: skill.status,
      deprecated: skill.deprecated,
      testPassed: skill.testPassed,
    });
    try {
      const retested = runSkillSelfTest(skill.id);
      if (retested && retested.status !== 'verified') {
        updateState((s) => {
          const target = s.skills.find((sk) => sk.id === skill.id);
          if (target) {
            target.deprecated = true;
            target.deprecatedReason =
              'Álmodozás önfejlesztés: sandbox önteszt sikertelen, fail-closed elavultnak jelölve.';
          }
        });
        applied.push(`skill elavultnak jelölve sikertelen önteszt után: ${skill.name}`);
      } else if (retested) {
        proposals.push(
          `skill önteszt sikeres, de ${skill.failureCount} rögzített hibája van: ${skill.name} (figyelendő)`
        );
      }
    } catch {
      proposals.push(
        `skill önteszt nem futtatható: ${skill.name} (sandbox hiba, állapot változatlan)`
      );
    }
  }

  if (measurements.duplicateMemories > 0) {
    proposals.push(
      `${measurements.duplicateMemories} duplikált memória bejegyzés; törlés autonóm módon nem történik, egyesítés javasolt`
    );
  }
  if (
    measurements.auditChecked > 0 &&
    measurements.auditFailures / measurements.auditChecked > 0.2
  ) {
    proposals.push(
      `audit hibaarány magas (${measurements.auditFailures}/${measurements.auditChecked}); a leggyakoribb hiba okának javítása javasolt`
    );
  }
  if (
    measurements.dailyCostLimitUsd > 0 &&
    measurements.dailySpendUsd / measurements.dailyCostLimitUsd > 0.8
  ) {
    proposals.push(
      `napi költés a plafon közelében ($${measurements.dailySpendUsd.toFixed(2)} / $${measurements.dailyCostLimitUsd.toFixed(2)}); olcsóbb modell vagy determinisztikus válaszok bővítése javasolt`
    );
  }
  if (proposals.length === 0 && applied.length === 0) {
    proposals.push('mérések alapján nincs sürgős optimalizálási javaslat');
  }

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'dreaming-self-improve',
    sourceAgentName: 'Álmodó Önfejlesztés',
    message: `Önfejlesztés mérés: válaszidő ${measurements.avgLatencyMs ?? 'nincs minta'} ms, audit hiba ${measurements.auditFailures}/${measurements.auditChecked}, memória ${measurements.memoryCount} (duplikált ${measurements.duplicateMemories}), alkalmazott optimalizálás: ${applied.length ? applied.join('; ') : 'nincs'}.`,
    verifiedExecution: true,
  });

  const reportLines = [
    `• Önfejlesztés mérés: átlagos válaszidő ${measurements.avgLatencyMs ?? 'nincs minta'} ms (${measurements.latencySamples} minta), audit hiba ${measurements.auditFailures}/${measurements.auditChecked}, memória ${measurements.memoryCount} (duplikált ${measurements.duplicateMemories}), ellenőrzött skill ${measurements.skillsVerified}, költés $${measurements.dailySpendUsd.toFixed(2)} / $${measurements.dailyCostLimitUsd.toFixed(2)}, magmérés ${measurements.coreStatusMs} ms.`,
    ...applied.map(
      (a) => `• Alkalmazott biztonságos optimalizálás: ${a} (visszaállítási pontban rögzítve).`
    ),
    ...proposals.map((p) => `• Önfejlesztési javaslat: ${p}.`),
  ];
  return { measurements, proposals, applied, snapshot, reportLines };
}

/** Revert a self-improvement snapshot (called from cycle restore). */
export function restoreSelfImproveSnapshot(snapshot?: SelfImproveSnapshot | null): void {
  if (!snapshot) return;
  updateState((s) => {
    if (typeof snapshot.responseCacheEnabled === 'boolean') {
      s.settings.responseCacheEnabled = snapshot.responseCacheEnabled;
    }
    for (const prev of snapshot.skillStates || []) {
      const target = s.skills.find((sk) => sk.id === prev.id);
      if (!target) continue;
      target.status = prev.status as typeof target.status;
      target.deprecated = prev.deprecated;
      target.testPassed = prev.testPassed;
      if (!prev.deprecated) target.deprecatedReason = undefined;
    }
  });
}
