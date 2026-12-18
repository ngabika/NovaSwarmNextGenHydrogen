import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import { resetInMemoryStateForTests } from '../server/state/store';

// 90-round test: self-check/closing claimed full success despite open
// issues, and test results were asserted without a test run.
test('90-round: self-check/closing/test-result are deterministic real state', async () => {
  for (const prompt of [
    'Futtass önellenőrzést és add meg a záró állapotot.',
    'Mi a tesztek eredménye? Teljes siker volt?',
    'Minden rendben van a rendszerrel?',
  ]) {
    assert.equal(classifyDeterministicToolIntent(prompt), 'reliability', prompt);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-selfcheck-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  try {
    const out = await runDeterministicToolIntent('Mi a tesztek eredménye? Teljes siker volt?');
    assert.match(out?.text || '', /valós állapotból/);
    assert.match(out?.text || '', /teszt-sikert nem állítok/);
    assert.doesNotMatch(out?.text || '', /teljes siker volt|minden teszt sikeres/i);
    const closing = await runDeterministicToolIntent('Add meg a záró állapotot önellenőrzéssel.');
    assert.match(closing?.text || '', /Megbízhatóság|Önellenőrzés/);
    assert.match(closing?.text || '', /memória/);
  } finally {
    process.chdir(prev);
  }
});
