import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import {
  buildHomeAssistantServicePayload,
  callHomeAssistantService,
  homeAssistantServiceTimeoutMs,
} from '../server/integrations/ecosystem';
import {
  evaluateBudgetLevel,
  formatReliabilityReport,
  isScheduledBackupDue,
  runReliabilityTick,
} from '../server/infra/reliability';
import {
  checkProviderBudget,
  recordProviderSpend,
  resetProviderBudgetsForTests,
  setProviderBudget,
} from '../server/providers/budget';
import {
  getState,
  resetInMemoryStateForTests,
  setNamedSecret,
  updateState,
} from '../server/state/store';

function inTempDir(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-reliability-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  return fn().finally(() => process.chdir(prev));
}

test('budget levels: ok below 80%, warning at 80%, soft stop at 100%', () => {
  assert.equal(evaluateBudgetLevel(39.99, 50), 'ok');
  assert.equal(evaluateBudgetLevel(40, 50), 'warning');
  assert.equal(evaluateBudgetLevel(49.99, 50), 'warning');
  assert.equal(evaluateBudgetLevel(50, 50), 'stop');
  assert.equal(evaluateBudgetLevel(60, 50), 'stop');

  resetProviderBudgetsForTests();
  setProviderBudget({
    provider: 'bedrock',
    dailyLimitUsd: 50,
    monthlyLimitUsd: 0,
    warnRatio: 0.8,
    hardStop: true,
  });
  recordProviderSpend('bedrock', 40);
  let status = checkProviderBudget('bedrock');
  assert.equal(status.level, 'warning');
  assert.equal(status.allowed, true);
  recordProviderSpend('bedrock', 10);
  status = checkProviderBudget('bedrock');
  assert.equal(status.level, 'exceeded');
  assert.equal(status.allowed, false);
  resetProviderBudgetsForTests();
});

test('scheduled backup due logic follows daily/weekly/monthly/manual', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  assert.equal(isScheduledBackupDue('daily', null, now), true);
  assert.equal(isScheduledBackupDue('daily', '2026-12-15T11:59:00Z', now), true);
  assert.equal(isScheduledBackupDue('daily', '2026-12-16T11:00:00Z', now), false);
  assert.equal(isScheduledBackupDue('weekly', '2026-12-10T12:00:00Z', now), false);
  assert.equal(isScheduledBackupDue('manual', null, now), false);
});

test('reliability tick starts 7-day run, samples hourly, backs up when due, daily report audited', async () => {
  await inTempDir(async () => {
    updateState((s) => {
      s.settings.backupSchedule = 'daily';
      s.settings.lastBackupAt = null;
      s.settings.dailyCostLimitUsd = 50;
      s.settings.dailySpendUsd = 1.25;
    });
    const first = runReliabilityTick(new Date('2026-12-16T12:00:00Z'));
    assert.equal(first.started, true);
    assert.equal(first.sampled, true);
    assert.equal(first.backupCreated, true);
    assert.ok(first.dailyReport);
    assert.match(first.dailyReport || '', /7 napos mérés/);
    assert.match(first.dailyReport || '', /\$1\.25 \/ \$50\.00/);

    const state = getState();
    assert.equal(state.reliabilityRun?.targetDays, 7);
    assert.equal(state.reliabilityRun?.samples.length, 1);
    assert.ok(state.settings.lastBackupAt);
    assert.ok(state.backups.length >= 1);
    assert.ok(
      state.auditLogs.some((entry) => entry.message.includes('Napi önellenőrzés')),
      'daily self-check is audited'
    );

    const second = runReliabilityTick(new Date('2026-12-16T12:30:00Z'));
    assert.equal(second.started, false);
    assert.equal(second.sampled, false);
    assert.equal(second.backupCreated, false);
    assert.equal(second.dailyReport, null);

    const third = runReliabilityTick(new Date('2026-12-16T13:01:00Z'));
    assert.equal(third.sampled, true);
    assert.equal(getState().reliabilityRun?.samples.length, 2);
  });
});

test('reliability report is honest about encrypted backup and budget warning', async () => {
  await inTempDir(async () => {
    updateState((s) => {
      s.settings.dailySpendUsd = 41;
      s.settings.dailyCostLimitUsd = 50;
      s.settings.externalEncryptedBackupEnabled = false;
      s.settings.hasExternalBackupPassword = false;
    });
    const report = formatReliabilityReport(getState(), new Date('2026-12-16T12:00:00Z'), {
      valid: true,
      checkedEntries: 12,
    });
    assert.match(report, /titkosított külső backup nincs beállítva/);
    assert.match(report, /80% figyelmeztetési szint/);
    assert.match(report, /hash-lánc ép/);
  });
});

test('deterministic reliability and backup status questions', async () => {
  await inTempDir(async () => {
    assert.equal(classifyDeterministicToolIntent('Mi a backup állapota?'), 'reliability');
    assert.equal(classifyDeterministicToolIntent('Megbízhatóság állapota?'), 'reliability');
    assert.equal(
      classifyDeterministicToolIntent('Mi a sensor.backup_backup_manager_state állapota?'),
      'home_assistant_entity'
    );
    const res = await runDeterministicToolIntent('Mi a backup állapota?');
    assert.ok(res);
    assert.equal(res.intent, 'reliability');
    assert.match(res.text, /Backup:/);
    assert.match(res.text, /Költés:/);
  });
});

test('HA service payload omits empty entity_id and long operations get long timeout', async () => {
  assert.deepEqual(buildHomeAssistantServicePayload(''), {});
  assert.deepEqual(buildHomeAssistantServicePayload('  '), {});
  assert.deepEqual(buildHomeAssistantServicePayload('light.nappali'), {
    entity_id: 'light.nappali',
  });
  assert.deepEqual(buildHomeAssistantServicePayload('', { name: 'mentes' }), { name: 'mentes' });
  assert.equal(homeAssistantServiceTimeoutMs('hassio', 'backup_full'), 600_000);
  assert.equal(homeAssistantServiceTimeoutMs('hassio', 'backup_partial'), 600_000);
  assert.equal(homeAssistantServiceTimeoutMs('homeassistant', 'restart'), 600_000);
  assert.equal(homeAssistantServiceTimeoutMs('light', 'turn_on'), 15_000);

  await inTempDir(async () => {
    updateState((s) => {
      s.settings.enabledExtensions = ['home-assistant'];
      s.settings.homeAssistantUrl = 'http://192.168.1.88:8123';
    });
    setNamedSecret('home_assistant_token', 'teszt-token-nem-valodi');
    let seenBody = '';
    let seenUrl = '';
    const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
      seenUrl = String(url);
      seenBody = String(init?.body || '');
      return { ok: true, status: 200, json: async () => [] } as Response;
    }) as typeof fetch;
    const res = await callHomeAssistantService('hassio', 'backup_full', '', fetchImpl, {
      name: 'teszt',
    });
    assert.equal(res.ok, true);
    assert.match(seenUrl, /\/api\/services\/hassio\/backup_full$/);
    assert.deepEqual(JSON.parse(seenBody), { name: 'teszt' });
    assert.ok(!seenBody.includes('entity_id'));
  });
});

test('backup.create is rejected with the real HA service names, without a fetch', async () => {
  await inTempDir(async () => {
    updateState((s) => {
      s.settings.homeAssistantUrl = 'http://192.168.1.88:8123';
    });
    setNamedSecret('home_assistant_token', 'teszt-token-nem-valodi');
    let fetched = false;
    const fetchImpl = (async () => {
      fetched = true;
      return { ok: true, status: 200, json: async () => [] } as Response;
    }) as typeof fetch;
    const res = await callHomeAssistantService('backup', 'create', '', fetchImpl);
    assert.equal(res.ok, false);
    assert.equal(fetched, false);
    assert.match(res.message, /nem létezik/);
    assert.match(res.message, /hassio\.backup_full/);
    assert.match(res.message, /hassio\.backup_partial/);
    assert.ok(
      getState().auditLogs.some((entry) => entry.message.includes('backup.create')),
      'rejection is audited'
    );
  });
});
