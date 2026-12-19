import assert from 'node:assert/strict';
import test from 'node:test';
import { runDeterministicToolIntent } from '../server/agents/deterministicTools';
import { createInitialState, resetInMemoryStateForTests } from '../server/state/store';

// Regression (2026-12-19 live test): preview question got an invented model
// explanation instead of real candidates/gates, and the self-improvement
// question returned only status+morning package without measurements.
test('dreaming preview and self-improve questions answer from real data', async () => {
  const s = createInitialState();
  s.settings.enabledExtensions = ['dreaming'];
  resetInMemoryStateForTests(s);
  const preview = await runDeterministicToolIntent(
    'Mi az álmodozás előnézete, mely jelöltek kerülnének át tartós memóriába és miért?'
  );
  assert.equal(preview?.toolName, 'dreaming_preview');
  assert.match(preview!.text, /Álmodozás előnézet \(írás nélkül, valós jelöltek\): \d+ jelölt/);
  const selfImprove = await runDeterministicToolIntent(
    'Hogyan fejleszted magad álmodozás közben, mi az önfejlesztés státusza?'
  );
  assert.equal(selfImprove?.toolName, 'dreaming_self_improve');
  assert.match(selfImprove!.text, /Önfejlesztés álmodozás közben \(valós mérés/);
  assert.match(selfImprove!.text, /audit hibák \d+\/\d+/);
});
