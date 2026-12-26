import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// v0.7.8: slow Pi cold start (~27 s) — non-critical startup work must run
// after server.listen so /healthz answers early; state load and the
// one-time setup code stay before listen (auth safety).
const serverTs = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');

test('deferred startup init is defined and only invoked after listen', () => {
  const listenIdx = serverTs.indexOf('server.listen(');
  const invokeIdx = serverTs.indexOf('await runDeferredStartupInit();');
  assert.ok(listenIdx > 0, 'server.listen present');
  assert.ok(invokeIdx > listenIdx, 'deferred init invoked after listen');
  assert.ok(serverTs.includes('setImmediate(async () => {'), 'deferred via setImmediate');
  assert.ok(
    serverTs.includes('await new Promise((resolve) => setImmediate(resolve))'),
    'steps yield to event loop'
  );
});

test('sudo probe, snapshot, reliability, hardware tuning, telegram are deferred', () => {
  const defIdx = serverTs.indexOf('const runDeferredStartupInit');
  const endIdx = serverTs.indexOf('// Idle Dreaming');
  assert.ok(defIdx > 0 && endIdx > defIdx);
  const block = serverTs.slice(defIdx, endIdx);
  for (const name of [
    'checkSudoNopasswd()',
    'maybeRunDailyAutoPhoenixSnapshot()',
    'runReliabilityTick()',
    'applyHardwareAdaptiveOptimization(false)',
    'startTelegramPolling()',
  ]) {
    assert.ok(block.includes(name), `${name} inside deferred block`);
  }
});

test('state load and setup code stay before listen', () => {
  const listenIdx = serverTs.indexOf('server.listen(');
  const stateIdx = serverTs.indexOf('getState();\n  ensureOneTimeSetupCode();');
  assert.ok(stateIdx > 0 && stateIdx < listenIdx);
});

test('startup timing is logged', () => {
  assert.ok(serverTs.includes('listen after ${Date.now() - bootStartedAt} ms'));
  assert.ok(serverTs.includes('Deferred startup init done in'));
});
