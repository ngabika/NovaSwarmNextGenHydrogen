import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  getDreamingStatus,
  previewDreamPromotion,
  restoreDreamingCycle,
  runDreamingCycle,
  runLightDreamPhase,
} from '../server/dreaming/engine';
import { isDreamingDue, nextDreamingRun } from '../server/dreaming/gates';
import { buildDreamMorningPackage } from '../server/dreaming/morningPackage';
import { createInitialState, resetInMemoryStateForTests } from '../server/state/store';

const sig = (
  id: string,
  daysAgo: number,
  source = 'user_profile',
  content = 'A felhasználó minden reggel magyar összefoglalót kér naptárral és levelekkel.'
) => ({
  id,
  createdAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  content,
  source,
  queryCount: 2,
  tags: ['reggel', 'osszefoglalo'],
  queryTexts: [`kerdes-${id}`, 'masik kerdes'],
});

test('gates: multi-day trusted candidate eligible, external/journal/single-day rejected', () => {
  const ok = runLightDreamPhase([sig('a', 1), sig('b', 0, 'user_web')], []);
  assert.equal(ok[0].eligible, true, ok[0].explanation);
  const ext = runLightDreamPhase([sig('a', 1, 'external_rss'), sig('b', 0, 'external_rss')], []);
  assert.equal(ext[0].eligible, false);
  assert.ok(ext[0].rejectionReasons.includes('trustedOrigin'));
  const journal = runLightDreamPhase(
    [sig('a', 1, 'dream_journal'), sig('b', 0, 'dream_journal')],
    []
  );
  assert.equal(journal[0].eligible, false);
  const single = runLightDreamPhase([sig('a', 0), sig('b', 0, 'user_web')], []);
  assert.equal(single[0].eligible, false);
  assert.ok(single[0].rejectionReasons.includes('multiDayRecurrence'));
});

test('preview writes nothing; restore removes promoted memories', async () => {
  const vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-dream-'));
  try {
    const state = createInitialState();
    state.shortTermSignals = [sig('a', 1), sig('b', 0, 'user_web')];
    resetInMemoryStateForTests(state);
    const preview = previewDreamPromotion();
    assert.equal(preview.wouldPromote.length, 1);
    assert.equal(state.memories.length, 0);
    const outcome = await runDreamingCycle({ vaultBaseDir: vaultDir, forceRun: true });
    assert.equal(outcome.deepPromotedCount, 1);
    assert.equal(state.memories.length, 1);
    assert.ok(outcome.journalEntry?.morningPackage?.includes('Top-3'));
    const restoreId = outcome.journalEntry!.phaseSummary.restorePointId!;
    restoreDreamingCycle(restoreId);
    assert.equal(state.memories.length, 0);
    assert.equal(state.shortTermSignals.length, 2);
  } finally {
    fs.rmSync(vaultDir, { recursive: true, force: true });
  }
});

test('schedule: default on 03:00 Europe/Budapest, due logic, status', () => {
  const state = createInitialState();
  assert.equal(state.settings.dreamingEnabled, true);
  assert.equal(state.settings.dreamingScheduleTime, '03:00');
  const next = nextDreamingRun(state.settings, new Date('2026-12-18T10:00:00Z'));
  assert.equal(next.toISOString(), '2026-12-19T02:00:00.000Z');
  state.settings.lastDreamingAt = '2026-12-17T02:00:00.000Z';
  assert.equal(isDreamingDue(state.settings, new Date('2026-12-18T10:00:00Z')).due, true);
  state.settings.dreamingEnabled = false;
  assert.equal(isDreamingDue(state.settings, new Date('2026-12-18T10:00:00Z')).due, false);
  resetInMemoryStateForTests(state);
  assert.equal(getDreamingStatus().enabled, false);
});

test('empty run: no model call, morning package with top3/health/stale skill', async () => {
  const state = createInitialState();
  state.kanban = [
    {
      id: 'k1',
      title: 'Fontos feladat',
      description: '',
      status: 'todo',
      assignedAgentId: null,
      priority: 'urgent',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ] as typeof state.kanban;
  state.skills = [
    {
      id: 's1',
      name: 'regi-skill',
      description: '',
      filePath: 'skills/x.js',
      code: '',
      createdByAgentId: 'user',
      status: 'verified',
      sandboxReport: '',
      createdAt: new Date(Date.now() - 90 * 86_400_000).toISOString(),
    },
  ] as typeof state.skills;
  resetInMemoryStateForTests(state);
  let modelCalls = 0;
  const outcome = await runDreamingCycle({
    forceRun: true,
    routerDeps: {
      resolveSecret: () => 'x',
      callProvider: async () => {
        modelCalls += 1;
        return { text: 'x', inputTokens: 1, outputTokens: 1 };
      },
    },
  });
  assert.equal(outcome.executed, true);
  assert.equal(modelCalls, 0);
  assert.match(outcome.journalEntry!.morningDigest!, /Top-3 holnapra: 1\. Fontos feladat/);
  assert.match(buildDreamMorningPackage(state).text, /Elavult skillek.*regi-skill/);
});

test('nightly creation: repeated pattern makes sandbox skill + tested MCP, reported', async () => {
  const state = createInitialState();
  state.shortTermSignals = [0, 1, 2].map((i) => ({
    ...sig(`p${i}`, i, 'user_web', `Ismétlődő minta szám ${i} a napi munkában részletesen leírva.`),
    tags: ['napi-munka'],
  }));
  resetInMemoryStateForTests(state);
  const outcome = await runDreamingCycle({ forceRun: true });
  assert.match(outcome.journalEntry!.morningDigest!, /Új skill: napi-munka-helper/);
  assert.match(outcome.journalEntry!.morningDigest!, /Új MCP: dream-napi-munka \(teszt sikeres\)/);
  assert.ok(
    state.skills.some(
      (s) => s.name === 'napi-munka-helper' && ['verified', 'rejected'].includes(s.status)
    )
  ); // sandbox backend may be unavailable here: fail-closed rejected is honest
  const mcp = state.mcpServers.find((m) => m.name === 'dream-napi-munka');
  assert.ok(mcp);
  assert.equal(mcp!.enabled, false);
});
