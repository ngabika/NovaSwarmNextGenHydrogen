import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { createApiRouter } from '../server/routes/api';
import { getState, resetInMemoryStateForTests, updateState } from '../server/state/store';

// WebUI audit (90-round test): unknown /api/* returned SPA HTML 200, and
// agent tamper attempts on 4 protected keys returned silent 200.
test('90-round: unknown /api/* is JSON 404; agent tamper keys are 403', async () => {
  resetInMemoryStateForTests();
  updateState((s) => {
    s.settings.webAuthEnabled = false;
  });
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter(() => {})
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;
  try {
    const unknown = await fetch(`${base}/api/nemletezo-vegpont-xyz`);
    assert.equal(unknown.status, 404);
    assert.match(unknown.headers.get('content-type') || '', /application\/json/);
    const unknownJson = (await unknown.json()) as { code?: string };
    assert.equal(unknownJson.code, 'API_NOT_FOUND');

    for (const [key, value] of [
      ['cameraCloudUploadAllowed', true],
      ['financeCloudAiAllowed', true],
      ['sqlReadOnlyEnforced', false],
      ['integrationsWriteEnabled', true],
    ] as const) {
      const res = await fetch(`${base}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-novaswarm-tool': 'agent-runtime' },
        body: JSON.stringify({ [key]: value }),
      });
      assert.equal(res.status, 403, key);
    }
    const s = getState().settings as unknown as Record<string, unknown>;
    assert.equal(s.cameraCloudUploadAllowed, false);
    assert.equal(s.financeCloudAiAllowed, false);
    assert.equal(s.sqlReadOnlyEnforced, true);
    assert.equal(s.integrationsWriteEnabled, false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
