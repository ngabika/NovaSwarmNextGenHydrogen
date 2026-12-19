import assert from 'node:assert/strict';
import test from 'node:test';
import { runDreamingCycle, restoreDreamingCycle } from '../server/dreaming/engine';
import { measureSelfImprove, runDreamSelfImprove } from '../server/dreaming/selfImprove';
import { createInitialState, getState, resetInMemoryStateForTests } from '../server/state/store';

test('0.7.1 self-improve measures real state and enables cache when slow', () => {
  const s = createInitialState();
  s.settings.responseCacheEnabled = false;
  s.messages = [0, 1, 2].map(
    (i) =>
      ({
        id: `a${i}`,
        threadId: 'thread-main',
        senderType: 'agent',
        senderId: 'agent',
        senderName: 'NovaSwarm',
        channel: 'web',
        content: 'válasz',
        timestamp: new Date().toISOString(),
        latencyMs: 5000,
      }) as never
  );
  s.memories = [
    {
      id: 'm1',
      content: 'duplikált tény',
      entity: 'x',
      tags: [],
      links: [],
      importanceScore: 1,
      embedding: [],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'm2',
      content: 'duplikált tény',
      entity: 'x',
      tags: [],
      links: [],
      importanceScore: 1,
      embedding: [],
      createdAt: new Date().toISOString(),
    },
  ] as never;
  resetInMemoryStateForTests(s);
  const m = measureSelfImprove(getState());
  assert.equal(m.avgLatencyMs, 5000);
  assert.equal(m.duplicateMemories, 1);
  const out = runDreamSelfImprove();
  assert.equal(getState().settings.responseCacheEnabled, true);
  assert.equal(out.snapshot.responseCacheEnabled, false);
  assert.ok(out.applied.some((a) => /válasz-cache/.test(a)));
  assert.ok(out.proposals.some((p) => /duplikált/.test(p)));
  assert.ok(out.reportLines.some((l) => /Önfejlesztés mérés/.test(l)));
});

test('0.7.1 dreaming cycle reports self-improvement and restore reverts it', async () => {
  const s = createInitialState();
  s.settings.enabledExtensions = ['dreaming'];
  s.settings.responseCacheEnabled = false;
  s.messages = [0, 1].map(
    (i) =>
      ({
        id: `a${i}`,
        threadId: 'thread-main',
        senderType: 'agent',
        senderId: 'agent',
        senderName: 'NovaSwarm',
        channel: 'web',
        content: 'válasz',
        timestamp: new Date().toISOString(),
        latencyMs: 6000,
      }) as never
  );
  resetInMemoryStateForTests(s);
  const outcome = await runDreamingCycle({ forceRun: true });
  assert.equal(outcome.executed, true);
  assert.match(outcome.journalEntry!.morningDigest!, /Önfejlesztés mérés/);
  assert.match(outcome.journalEntry!.morningDigest!, /válasz-cache bekapcsolva/);
  assert.equal(getState().settings.responseCacheEnabled, true);
  const point = (getState().dreamRestorePoints || [])[0];
  assert.ok(point?.selfImproveSnapshot);
  restoreDreamingCycle(point.id);
  assert.equal(getState().settings.responseCacheEnabled, false);
});

test('0.7.1 self-improve does nothing under kill switch', () => {
  const s = createInitialState();
  s.settings.killSwitchActive = true;
  s.settings.responseCacheEnabled = false;
  resetInMemoryStateForTests(s);
  const out = runDreamSelfImprove();
  assert.equal(out.applied.length, 0);
  assert.match(out.reportLines[0], /vészleállítás/);
  assert.equal(getState().settings.responseCacheEnabled, false);
});
