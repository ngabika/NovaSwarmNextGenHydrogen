import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import {
  closeBrowserTab,
  createBrowserTab,
  extractDomSnapshot,
  getBrowserSession,
  performBrowserAction,
  resetBrowserSessionsForTests,
  resolveBrowserApproval,
  runBrowserActionPlan,
  switchBrowserTab,
} from '../server/muse/browserController';
import {
  buildMcpExportForConnector,
  createCustomConnector,
  deleteCustomConnector,
  listConnectors,
  parseNaturalCalendarEvent,
  resetConnectorRegistryForTests,
  updateConnectorConfig,
} from '../server/muse/universalConnectors';
import { createApiRouter } from '../server/routes/api';
import { createInitialState, resetInMemoryStateForTests } from '../server/state/store';

function makeMockHtmlResponse(html: string, url = 'https://93.184.216.34/'): Response {
  const res = new Response(html, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
  Object.defineProperty(res, 'url', { value: url });
  return res;
}

test('Built-in Browser: multi-tab lifecycle, DOM extraction, secret masking, takeover & Sentinel approval', async () => {
  resetInMemoryStateForTests(createInitialState());
  resetBrowserSessionsForTests();

  const initial = getBrowserSession();
  assert.equal(initial.tabs.length, 1);

  const tab2 = createBrowserTab('Teszt lap');
  assert.equal(getBrowserSession().tabs.length, 2);
  switchBrowserTab(tab2.id);
  assert.equal(getBrowserSession().activeTabId, tab2.id);

  const html = `
    <html>
      <head><title>NovaSwarm Demo Shop</title></head>
      <body>
        <h1>Welcome</h1>
        <a id="docs-link" href="/docs">Documentation</a>
        <input id="email" name="email" type="email" placeholder="Email" />
        <input id="pw" name="password" type="password" placeholder="Password" />
        <button id="buy-btn">Complete Purchase</button>
      </body>
    </html>
  `;

  const navRes = await performBrowserAction({
    tabId: tab2.id,
    action: 'navigate',
    url: 'https://93.184.216.34/',
    fetchImpl: async () => makeMockHtmlResponse(html, 'https://93.184.216.34/'),
  });
  assert.equal(navRes.ok, true);
  assert.equal(navRes.tab.title, 'NovaSwarm Demo Shop');
  assert.ok(navRes.tab.elements.length >= 4);

  // Password field value must be masked
  const typePw = await performBrowserAction({
    tabId: tab2.id,
    action: 'type',
    selector: '#pw',
    value: 'SuperSecret123!',
  });
  assert.equal(typePw.ok, true);
  assert.equal(typePw.tab.formValues['#pw'], '***MASKED***');

  // Sensitive click MUST pause for Sentinel approval
  const buyClick = await performBrowserAction({
    tabId: tab2.id,
    action: 'click',
    selector: '#buy-btn',
  });
  assert.equal(buyClick.ok, false);
  assert.equal(buyClick.status, 'paused_for_approval');
  assert.ok(buyClick.approval?.id);

  // Approve and confirm execution
  const approved = await resolveBrowserApproval(buyClick.approval.id, 'approved');
  assert.equal(approved.ok, true);
  assert.equal(approved.executionResult?.ok, true);

  // Human takeover blocks automated agent actions until released
  await performBrowserAction({ tabId: tab2.id, action: 'takeover' });
  const blocked = await performBrowserAction({
    tabId: tab2.id,
    action: 'extract',
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 'paused_human_control');

  await performBrowserAction({ tabId: tab2.id, action: 'release' });
  const plan = await runBrowserActionPlan(
    [{ action: 'extract' }, { action: 'submit', selector: '#buy-btn' }],
    { tabId: tab2.id }
  );
  assert.equal(plan.ok, false);
  assert.equal(plan.completedSteps, 1);
  assert.equal(plan.stoppedReason, 'paused_for_approval');

  closeBrowserTab(tab2.id);
  assert.equal(getBrowserSession().tabs.length, 1);
});

test('Built-in Browser: blocks SSRF targets (loopback and cloud metadata)', async () => {
  resetInMemoryStateForTests(createInitialState());
  resetBrowserSessionsForTests();

  const loopback = await performBrowserAction({
    action: 'navigate',
    url: 'http://127.0.0.1:3000/api/state',
  });
  assert.equal(loopback.ok, false);
  assert.equal(loopback.status, 'error');

  const meta = await performBrowserAction({
    action: 'navigate',
    url: 'http://169.254.169.254/latest/meta-data/',
  });
  assert.equal(meta.ok, false);
  assert.equal(meta.status, 'error');

  const snap = extractDomSnapshot(
    '<a href="javascript:alert(1)">Bad</a><a href="https://example.com/ok">Good</a>',
    'https://example.com'
  );
  assert.equal(snap.elements.length, 1);
  assert.equal(snap.elements[0].href, 'https://example.com/ok');
});

test('Universal Connector Hub: Google Workspace, Multi-AI, Vault masking, Custom API SSRF guard & MCP export', () => {
  resetInMemoryStateForTests(createInitialState());
  resetConnectorRegistryForTests();

  const google = listConnectors('google_workspace');
  assert.ok(google.length >= 6);
  assert.ok(google.every((c) => c.readOnlyDefault && !c.writeEnabled));

  const aiModels = listConnectors('ai_model');
  assert.ok(aiModels.some((c) => c.id === 'ai-openai'));
  assert.ok(aiModels.some((c) => c.id === 'ai-anthropic'));
  assert.ok(aiModels.some((c) => c.id === 'ai-gemini'));

  // Secret saved to Vault is never returned raw
  const updated = updateConnectorConfig('google-gmail', {
    enabled: true,
    secretValue: 'ya29.super-secret-oauth-token-value',
  });
  assert.equal(updated.enabled, true);
  assert.equal(updated.hasSecret, true);
  assert.ok(!JSON.stringify(updated).includes('super-secret-oauth-token-value'));

  // Custom connector rejects HTTP and loopback URLs
  assert.throws(() =>
    createCustomConnector({ name: 'Bad HTTP', baseUrl: 'http://example.com/api' })
  );
  assert.throws(() =>
    createCustomConnector({ name: 'Bad Loopback', baseUrl: 'https://127.0.0.1/api' })
  );

  // Valid custom connector creates read-only default + marks POST as approval-required
  const custom = createCustomConnector({
    name: 'My CRM',
    baseUrl: 'https://crm.example.com/v1',
    endpoints: [
      { name: 'list_contacts', method: 'GET', path: '/contacts' },
      { name: 'create_contact', method: 'POST', path: '/contacts' },
    ],
  });
  assert.equal(custom.writeEnabled, false);
  assert.equal(custom.endpoints?.[0].requiresApproval, false);
  assert.equal(custom.endpoints?.[1].requiresApproval, true);

  const mcp = buildMcpExportForConnector(custom.id);
  assert.equal(mcp.tools.length, 2);
  assert.equal(mcp.tools[1].requiresApproval, true);

  assert.equal(deleteCustomConnector(custom.id), true);

  const calDraft = parseNaturalCalendarEvent(
    'Hozz létre holnap 14:30 Google Meet egyeztetést a csapattal'
  );
  assert.equal(calDraft.dateHint.toLowerCase(), 'holnap');
  assert.equal(calDraft.timeHint, '14:30');
  assert.equal(calDraft.includeGoogleMeet, true);
  assert.equal(calDraft.requiresApproval, true);
});

test('Agent Studio HTTP router: serves browser/connectors and enforces x-novaswarm-tool tamper guard', async () => {
  const s = createInitialState();
  s.settings.webAuthEnabled = false;
  resetInMemoryStateForTests(s);
  resetBrowserSessionsForTests();
  resetConnectorRegistryForTests();

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const base = `http://127.0.0.1:${port}`;

  try {
    const connRes = await fetch(`${base}/api/agent-studio/connectors`);
    assert.equal(connRes.status, 200);
    const connData = (await connRes.json()) as { connectors: unknown[] };
    assert.ok(connData.connectors.length >= 20);

    // Agent tamper guard MUST reject connector mutations with HTTP 403
    const tamperRes = await fetch(`${base}/api/agent-studio/connectors/google-gmail`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-novaswarm-tool': '1' },
      body: JSON.stringify({ writeEnabled: true }),
    });
    assert.equal(tamperRes.status, 403);

    const calRes = await fetch(`${base}/api/agent-studio/calendar/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Schedule tomorrow 10:00 meet sync' }),
    });
    assert.equal(calRes.status, 200);
    const calData = (await calRes.json()) as { draft: { includeGoogleMeet: boolean } };
    assert.equal(calData.draft.includeGoogleMeet, true);
  } finally {
    server.close();
  }
});
