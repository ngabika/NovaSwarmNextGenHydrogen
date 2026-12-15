import crypto from 'node:crypto';
import type {
  AgentBenchmarkRun,
  AutonomousMission,
  DailyJournalEntry,
  DynamicToolDef,
  FlashcardItem,
  ProviderId,
  ResearchReport,
  SavedApiRequest,
  SharedList,
  SubscriptionItem,
  WatchedPage,
} from '../../../shared/types';
import { ensureDailyObsidianNote, runSalienceDecayAndTiering } from '../../memory/vectorStore';
import {
  invokeWithFailover,
  resetProviderCooldowns,
  transcribeAudioBuffer,
  type RouterDependencies,
} from '../../providers/router';
import { appendAuditLog, getState, updateState } from '../../state/store';
import { runUptimeChecks } from '../../system/ops';

/** B1: Autonomous Goal / Mission Planner-Executor */
export async function runAutonomousMission(
  goal: string,
  agentId?: string | null,
  broadcastEvent?: (type: string, payload?: unknown) => void,
  routerDeps?: RouterDependencies
): Promise<AutonomousMission> {
  const cleanGoal = goal.trim();
  if (!cleanGoal) throw new Error('Küldetési cél (goal) kötelező.');
  const state = getState();
  const agent =
    (agentId && state.agents.find((a) => a.id === agentId && a.active)) ||
    state.agents.find((a) => !a.isSupervisor && a.active);
  if (!agent) throw new Error('Nincs aktív felhasználói ágens a küldetés végrehajtásához.');

  let stepTitles: string[] = [];
  try {
    const planRes = await invokeWithFailover(
      {
        complexity: 'simple',
        prompt: `Bontsd fel az alábbi célt 3–4 egymásra épülő, konkrét végrehajtási lépésre (soronként 1 rövid feladat, számozás nélkül):\nCél: ${cleanGoal}`,
      },
      routerDeps
    );
    stepTitles = planRes.text
      .split('\n')
      .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
      .filter((l) => l.length > 4)
      .slice(0, 4);
  } catch {
    stepTitles = [
      `Helyzetfeltárás és információgyűjtés: ${cleanGoal}`,
      `Konkrét megoldási terv vagy művelet kidolgozása`,
      `Ellenőrzés és végső jelentés összeállítása`,
    ];
  }
  if (stepTitles.length === 0) {
    stepTitles = [`Küldetés teljesítése: ${cleanGoal}`];
  }

  const mission: AutonomousMission = {
    id: `msn-${crypto.randomUUID().slice(0, 8)}`,
    goal: cleanGoal,
    agentId: agent.id,
    status: 'running',
    steps: stepTitles.map((title) => ({ title, status: 'pending', detail: '' })),
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.missions.unshift(mission);
    s.missions = s.missions.slice(0, 20);
  });
  broadcastEvent?.('state:updated');

  const { runAgentWithTools } = await import('../../agents/engine');
  const resultsSummary: string[] = [];

  for (let i = 0; i < mission.steps.length; i++) {
    const stepTitle = mission.steps[i].title;
    try {
      const res = await runAgentWithTools({
        agent,
        prompt: `Autonóm küldetés (${cleanGoal})\nAktuális lépés (${i + 1}/${mission.steps.length}): ${stepTitle}\nElőző eredmények:\n${resultsSummary.join('\n') || 'Nincs'}`,
        complexity: 'simple',
        isolationMode: 'sandboxed',
        maxSteps: 3,
        routerDeps,
      });
      resultsSummary.push(`### ${stepTitle}\n${res.text.slice(0, 500)}`);
      updateState((s) => {
        const ref = s.missions.find((m) => m.id === mission.id);
        if (ref && ref.steps[i]) {
          ref.steps[i].status = 'done';
          ref.steps[i].detail = res.text.slice(0, 400);
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsSummary.push(`### ${stepTitle}\nHIBA: ${msg}`);
      updateState((s) => {
        const ref = s.missions.find((m) => m.id === mission.id);
        if (ref && ref.steps[i]) {
          ref.steps[i].status = 'failed';
          ref.steps[i].detail = msg;
        }
      });
    }
    broadcastEvent?.('state:updated');
  }

  const updatedMission = getState().missions.find((m) => m.id === mission.id)!;
  const anyFailed = updatedMission.steps.some((st) => st.status === 'failed');
  const allFailed = updatedMission.steps.every((st) => st.status === 'failed');

  updateState((s) => {
    const ref = s.missions.find((m) => m.id === mission.id);
    if (ref) {
      ref.status = allFailed ? 'failed' : 'completed';
      ref.finalSummary = resultsSummary.join('\n\n');
      ref.completedAt = new Date().toISOString();
    }
  });

  appendAuditLog({
    type: 'action',
    sourceAgentId: agent.id,
    sourceAgentName: agent.name,
    message: `Autonóm küldetés lezárult (${anyFailed ? 'részleges' : 'sikeres'}): ${cleanGoal}`,
    verifiedExecution: !allFailed,
  });
  broadcastEvent?.('state:updated');
  return getState().missions.find((m) => m.id === mission.id)!;
}

/** B3: Swarm Auto-Doctor / Telemetry Self-Healer */
export async function runSwarmAutoDoctor(): Promise<{
  checkedAt: string;
  healedActions: string[];
  warnings: string[];
  uptimeSummary: string;
}> {
  const state = getState();
  const healedActions: string[] = [];
  const warnings: string[] = [];

  // 1. Reset cooled-down provider keys if cooldown expired or user asks doctor
  const nowMs = Date.now();
  let cooledCount = 0;
  for (const p of Object.keys(state.settings.providerKeys) as ProviderId[]) {
    for (const k of state.settings.providerKeys[p]) {
      if (k.cooldownUntil && Date.parse(k.cooldownUntil) <= nowMs) cooledCount++;
      else if (k.cooldownUntil) cooledCount++;
    }
  }
  if (cooledCount > 0) {
    resetProviderCooldowns();
    healedActions.push(`${cooledCount} cooldown alatti API kulcs felszabadítva.`);
  }

  // 2. Run salience decay & tiering hygiene
  const decay = runSalienceDecayAndTiering();
  if (decay.decayed + decay.warmedToWarm + decay.cooledToCold > 0) {
    healedActions.push(
      `Memória karbantartás: ${decay.decayed} salience frissítve, ${decay.cooledToCold} archiválva.`
    );
  }

  // 3. Re-probe uptime targets
  const uptime = await runUptimeChecks();
  const down = uptime.filter((u) => u.status === 'down');
  if (down.length > 0) {
    warnings.push(
      `${down.length} uptime célpont jelenleg nem elérhető: ${down.map((d) => d.name).join(', ')}`
    );
  }

  // 4. Inspect stale pending approvals & workflows
  const pendingApprovals = state.approvals.filter((a) => a.status === 'pending').length;
  if (pendingApprovals > 0) {
    warnings.push(`${pendingApprovals} függőben lévő jóváhagyási kérelem vár döntésre.`);
  }
  if (state.settings.killSwitchActive) {
    warnings.push('A Vészleállító (Kill Switch) jelenleg aktív.');
  }
  if (!state.settings.lastBackupAt) {
    warnings.push('Még nem készült egyetlen biztonsági mentés sem.');
  }

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'auto-doctor',
    sourceAgentName: 'Öngyógyító Doktor',
    message: `Diagnosztika kész: ${healedActions.length} javítás, ${warnings.length} figyelmeztetés.`,
    verifiedExecution: true,
  });

  return {
    checkedAt: new Date().toISOString(),
    healedActions,
    warnings,
    uptimeSummary: `${uptime.filter((u) => u.status === 'up').length}/${uptime.length} célpont online`,
  };
}
