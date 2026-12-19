import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildDreamMcpSource,
  detectDreamPatterns,
  isValidDreamTag,
} from '../server/dreaming/creator';
import { isDreamingDue, runDreamingCycle } from '../server/dreaming/engine';
import { resetInMemoryStateForTests, updateState } from '../server/state/store';

test('P3: malicious theme cannot inject code into generated MCP source', () => {
  const evil = 'x\nprocess.exit(1);//';
  const src = buildDreamMcpSource(evil);
  assert.ok(!src.includes('process.exit(1)'));
  assert.ok(!src.split('\n').some((l) => l.trim() === 'process.exit(1);//'));
  assert.equal(isValidDreamTag('valid-tag_1'), true);
  assert.equal(isValidDreamTag(evil), false);
  assert.equal(isValidDreamTag('a b'), false);
});

test('P3: detectDreamPatterns ignores non-slug tags', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-dream074-'));
  const prev = process.cwd();
  process.chdir(tmp);
  try {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.shortTermSignals = [0, 1, 2].map((i) => ({
        id: `sig-${i}`,
        content: 'x',
        source: 'user',
        origin: 'user' as const,
        tags: ['evil\ncode', 'valid-tag'],
        createdAt: new Date().toISOString(),
      })) as never;
      s.memories = [];
    });
    const patterns = detectDreamPatterns();
    assert.deepEqual(
      patterns.map((p) => p.theme),
      ['valid-tag']
    );
  } finally {
    process.chdir(prev);
  }
});

test('P9: dreaming run lock rejects overlapping cycle', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-dreamlock-'));
  const prev = process.cwd();
  process.chdir(tmp);
  try {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.settings.dreamingEnabled = true;
      s.shortTermSignals = [];
      s.memories = [];
    });
    const first = runDreamingCycle({ forceRun: true });
    const second = await runDreamingCycle({ forceRun: true });
    assert.equal(second.executed, false);
    assert.match(second.skippedReason!, /futás-zár/);
    const firstOut = await first;
    assert.equal(firstOut.executed, true);
  } finally {
    process.chdir(prev);
  }
});

test('P9: isDreamingDue honours timezone and 00:xx schedule', () => {
  const base = {
    dreamingEnabled: true,
    dreamingScheduleTime: '00:30',
    dreamingTimezone: 'Europe/Budapest',
    lastDreamingAt: '2026-12-18T00:30:00.000Z',
  } as never;
  // 2026-12-19 01:00 CET = 00:00 UTC: today's 00:30 CET slot passed.
  const due = isDreamingDue(base, new Date('2026-12-19T00:00:00.000Z'));
  assert.equal(due.due, true);
  assert.ok(Date.parse(due.nextRunAt) > Date.parse('2026-12-19T00:00:00.000Z'));
  // Same instant in a zone where 00:30 has not yet occurred today and
  // yesterday's slot was already run: not due.
  const ny = {
    dreamingEnabled: true,
    dreamingScheduleTime: '00:30',
    dreamingTimezone: 'America/New_York',
    lastDreamingAt: '2026-12-19T05:30:00.000Z',
  } as never;
  assert.equal(isDreamingDue(ny, new Date('2026-12-19T12:00:00.000Z')).due, false);
});
