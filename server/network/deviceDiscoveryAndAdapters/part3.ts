import crypto from 'node:crypto';
import type {
  AutonomyRule,
  DeviceAdapterActionRecord,
  DeviceAdapterType,
  DeviceHabitEvent,
  LanDeviceInventoryItem,
  PendingDeviceCredentialPrompt,
  SmartHomeHabitProposal,
} from '../../../shared/types';
import {
  appendAuditLog,
  getDeviceCredentialSecret,
  getState,
  setDeviceCredentialSecret,
  updateState,
} from '../../state/store';

export function detectHabitPatternsAndProposeAutomations(
  minOccurrences = 3
): SmartHomeHabitProposal[] {
  const s = getState();
  if (s.settings.smartHomeHabitLearningEnabled === false) return [];

  const history = s.deviceHabitEvents || [];
  const buckets = new Map<string, DeviceHabitEvent[]>();
  for (const ev of history) {
    const key = `${ev.deviceId}|${ev.action.toLowerCase()}|${ev.hourOfDay}`;
    const list = buckets.get(key) || [];
    list.push(ev);
    buckets.set(key, list);
  }

  const existingKeys = new Set(
    (s.smartHomeHabitProposals || []).map(
      (p) => `${p.deviceId}|${p.action.toLowerCase()}|${p.hourOfDay}`
    )
  );

  const created: SmartHomeHabitProposal[] = [];
  for (const [key, list] of buckets.entries()) {
    if (list.length < minOccurrences || existingKeys.has(key)) continue;
    const sample = list[0];
    const hourStr = `${String(sample.hourOfDay).padStart(2, '0')}:00`;
    const roomLabel = sample.room || 'Okosotthon';
    const proposal: SmartHomeHabitProposal = {
      id: `habprop-${crypto.randomUUID().slice(0, 8)}`,
      deviceId: sample.deviceId,
      deviceName: sample.deviceName,
      room: roomLabel,
      action: sample.action,
      hourOfDay: sample.hourOfDay,
      occurrenceCount: list.length,
      confidencePct: Math.min(98, 60 + list.length * 8),
      title: `Szokás-javaslat: ${sample.deviceName} (${sample.action}) ~${hourStr} körül`,
      description: `Az elmúlt időszakban ${list.length} alkalommal hajtottad végre a(z) "${sample.action}" műveletet a(z) ${roomLabel} helyiségben ${hourStr} környékén.`,
      suggestedRule: {
        name: `Szokás (${roomLabel}): ${sample.deviceName} ${hourStr}`,
        triggerKind: 'manual_event',
        thresholdValue: 1,
        actionKind: 'run_agent_prompt',
        actionTarget: `Hajtsd végre a(z) ${sample.deviceName} (${sample.deviceId}) eszközön a(z) ${sample.action} műveletet (${hourStr} rutin).`,
        naturalLanguageSource: `Minden nap ${hourStr} körül futtasd: ${sample.deviceName} ${sample.action}`,
      },
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    created.push(proposal);
    existingKeys.add(key);
  }

  if (created.length > 0) {
    updateState((draft) => {
      draft.smartHomeHabitProposals = [...created, ...(draft.smartHomeHabitProposals || [])].slice(
        0,
        40
      );
    });
    appendAuditLog({
      type: 'workflow',
      sourceAgentId: 'habit-learner',
      sourceAgentName: 'Okosotthon Szokástanuló',
      message: `${created.length} új automatizálási javaslat született felismert használati szokások alapján.`,
      verifiedExecution: true,
    });
  }

  return created;
}

export function resolveHabitProposal(
  proposalId: string,
  decision: 'accepted' | 'dismissed'
): { proposal: SmartHomeHabitProposal | null; createdRule?: AutonomyRule } {
  const existing = (getState().smartHomeHabitProposals || []).find((p) => p.id === proposalId);
  if (!existing) return { proposal: null };

  const now = new Date().toISOString();
  let createdRule: AutonomyRule | undefined;

  if (decision === 'accepted' && existing.status === 'pending') {
    createdRule = {
      id: `rule-${crypto.randomUUID().slice(0, 8)}`,
      name: existing.suggestedRule.name,
      enabled: true,
      triggerKind: existing.suggestedRule.triggerKind,
      thresholdValue: existing.suggestedRule.thresholdValue,
      actionKind: existing.suggestedRule.actionKind,
      actionTarget: existing.suggestedRule.actionTarget,
      cooldownMinutes: 60,
      maxRunsPerHour: 2,
      recentRunTimestamps: [],
      naturalLanguageSource: existing.suggestedRule.naturalLanguageSource,
      triggerCount: 0,
      createdAt: now,
    };
  }

  let updated: SmartHomeHabitProposal | null = null;
  updateState((s) => {
    if (createdRule) {
      s.autonomyRules = [createdRule, ...(s.autonomyRules || [])];
    }
    const target = (s.smartHomeHabitProposals || []).find((p) => p.id === proposalId);
    if (target) {
      target.status = decision;
      target.resolvedAt = now;
      if (createdRule) target.createdRuleId = createdRule.id;
      updated = { ...target };
    }
  });

  if (updated) {
    appendAuditLog({
      type: 'workflow',
      sourceAgentId: 'habit-learner',
      sourceAgentName: 'Okosotthon Szokástanuló',
      message: `Szokás-javaslat ${decision === 'accepted' ? 'elfogadva (szabály létrehozva)' : 'elutasítva'}: ${existing.title}`,
      verifiedExecution: true,
    });
  }

  return { proposal: updated, createdRule };
}
