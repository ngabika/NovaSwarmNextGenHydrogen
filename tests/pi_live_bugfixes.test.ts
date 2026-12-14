import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildCurrentDateTimeContext,
  buildDynamicAgentSystemPrompt,
  buildMorningBriefMessage,
  isSuspiciousOrTemplateResponse,
  shouldSkipCoordinatorDelegation,
} from '../server/agents/engine';
import { runDreamingCycle } from '../server/dreaming/engine';
import {
  addPersistentMemory,
  getMemoryGraphData,
  runSalienceDecayAndTiering,
  searchMemories,
} from '../server/memory/vectorStore';
import { createApiRouter } from '../server/routes/api';
import express from 'express';
import {
  AGENT_TOOLS_INSTRUCTION,
  parseAllToolCallsFromResponse,
  stripToolCallTags,
} from '../server/agents/tools';
import { createCalendarEventGuarded } from '../server/integrations/ecosystem';
import { executeGoogleWorkspaceTool, GOOGLE_WORKSPACE_MCP_ID } from '../server/mcp/googleWorkspace';
import {
  buildGoogleOAuthUrl,
  callMcpTool,
  exchangeGoogleOAuthCode,
  listMcpTools,
} from '../server/mcp/manager';
import { executeAgentTool } from '../server/agents/tools';
import { normalizeBedrockModelId } from '../server/providers/bedrock';
import {
  autoRecoverExpiredKeyModelMatrix,
  getKeyModelMatrixDiagnostics,
  requestDailyBudgetIncrease,
} from '../server/providers/router';
import { classifyProviderError } from '../server/providers/smartRouting';
import { requireWebAuthMiddleware } from '../server/security/auth';
import { safeFetch } from '../server/security/safeFetch';
import { fetchOpenMeteoWeather } from '../server/power/universalSuite';
import {
  getMcpCredentialSecret,
  getState,
  resetInMemoryStateForTests,
  setMcpCredentialSecret,
  setTelegramTokenSecret,
  updateState,
} from '../server/state/store';

function withTempEnv(fn: () => Promise<void> | void): Promise<void> | void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-pi-fixes-'));
  const prevCwd = process.cwd();
  const prevClientId = process.env.GOOGLE_CLIENT_ID;
  const prevClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  process.chdir(tmpDir);
  resetInMemoryStateForTests();

  const cleanup = () => {
    process.chdir(prevCwd);
    if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevClientId;
    if (prevClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = prevClientSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  try {
    const out = fn();
    if (out && typeof (out as Promise<void>).then === 'function') {
      return (out as Promise<void>).finally(cleanup);
    }
    cleanup();
    return undefined;
  } catch (err) {
    cleanup();
    throw err;
  }
}

test('Bug 1: Google OAuth callback exchanges code for tokens, stores in vault, and marks MCP connected', async () => {
  await withTempEnv(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

    const authInfo = buildGoogleOAuthUrl('http://localhost:3000/api/mcp/google-oauth-callback');
    assert.equal(authInfo.configured, true);
    assert.ok(authInfo.url?.includes('calendar.events'));

    // Missing code returns error cleanly
    const missingCode = await exchangeGoogleOAuthCode({
      code: '',
      redirectUri: 'http://localhost:3000/api/mcp/google-oauth-callback',
    });
    assert.equal(missingCode.ok, false);
    assert.equal(missingCode.status, 'error');

    // Mocked token exchange success
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          access_token: 'mock-access-token-123',
          refresh_token: 'mock-refresh-token-456',
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'https://www.googleapis.com/auth/gmail.readonly',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as unknown as typeof fetch;

    const okRes = await exchangeGoogleOAuthCode({
      code: 'valid-auth-code',
      redirectUri: 'http://localhost:3000/api/mcp/google-oauth-callback',
      fetchImpl: mockFetch,
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.status, 'connected');
    assert.equal(okRes.hasRefreshToken, true);

    const creds = getMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID);
    assert.equal(creds?.accessToken, 'mock-access-token-123');
    assert.equal(creds?.refreshToken, 'mock-refresh-token-456');

    const srv = getState().mcpServers.find((m) => m.id === GOOGLE_WORKSPACE_MCP_ID);
    assert.equal(srv?.status, 'connected');
    assert.equal(srv?.oauthConfigured, true);

    // Mocked error response updates status to error
    const errFetch = (async () =>
      new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Code expired' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;

    const errRes = await exchangeGoogleOAuthCode({
      code: 'expired-code',
      redirectUri: 'http://localhost:3000/api/mcp/google-oauth-callback',
      fetchImpl: errFetch,
    });
    assert.equal(errRes.ok, false);
    assert.equal(errRes.status, 'error');
    assert.ok(errRes.message.includes('Code expired'));
  });
});

test('Bug 2: Google Workspace tools implement search_messages, get_message, list_calendar_events, search_drive_files with automatic token refresh', async () => {
  await withTempEnv(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

    const toolList = await listMcpTools(GOOGLE_WORKSPACE_MCP_ID);
    const names = toolList.tools.map((t) => t.name);
    assert.ok(names.includes('search_messages'));
    assert.ok(names.includes('get_message'));
    assert.ok(names.includes('list_calendar_events'));
    assert.ok(names.includes('search_drive_files'));
    assert.ok(names.includes('create_calendar_event'));

    // Prompt explicitly instructs immediate search_messages call for Gmail questions
    assert.ok(AGENT_TOOLS_INSTRUCTION.includes('search_messages'));
    assert.ok(AGENT_TOOLS_INSTRUCTION.includes('mcp-google-workspace'));

    // Seed an expired token so automatic refresh triggers
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'expired-token',
      refreshToken: 'valid-refresh',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const calledUrls: string[] = [];
    const mockFetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      calledUrls.push(url);
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'fresh-token-999', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/users/me/messages?')) {
        return new Response(JSON.stringify({ messages: [{ id: 'msg-1' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/users/me/messages/msg-1?format=metadata')) {
        return new Response(
          JSON.stringify({
            id: 'msg-1',
            snippet: 'Fontos teszt üzenet',
            payload: {
              headers: [
                { name: 'From', value: 'sender@example.com' },
                { name: 'Subject', value: 'Teszt tárgy' },
                { name: 'Date', value: 'Mon, 14 Dec 2026 08:00:00 +0100' },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/users/me/messages/msg-1?format=full')) {
        const bodyB64 = Buffer.from('Szia! Ez a teljes levéltörzs.').toString('base64url');
        return new Response(
          JSON.stringify({
            id: 'msg-1',
            payload: {
              headers: [{ name: 'Subject', value: 'Teszt tárgy' }],
              body: { data: bodyB64 },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/calendars/primary/events')) {
        return new Response(
          JSON.stringify({
            items: [
              { id: 'ev-1', summary: 'Standup', start: { dateTime: '2026-12-14T09:00:00Z' } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/drive/v3/files')) {
        return new Response(
          JSON.stringify({
            files: [{ id: 'f-1', name: 'Projektterv.pdf', mimeType: 'application/pdf' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not found', { status: 404 });
    }) as unknown as typeof fetch;

    const searchRes = await callMcpTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_messages',
      { query: 'is:unread' },
      mockFetch
    );
    assert.equal(searchRes.ok, true);
    assert.ok(searchRes.output.includes('Teszt tárgy'));
    assert.ok(calledUrls.some((u) => u.includes('oauth2.googleapis.com/token')));
    assert.equal(getMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID)?.accessToken, 'fresh-token-999');

    const msgRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'get_message',
      { messageId: 'msg-1' },
      mockFetch
    );
    assert.equal(msgRes.ok, true);
    assert.ok(msgRes.output.includes('teljes levéltörzs'));

    const calRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'list_calendar_events',
      { maxResults: 5 },
      mockFetch
    );
    assert.equal(calRes.ok, true);
    assert.ok(calRes.output.includes('Standup'));

    const driveRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'Projekt' },
      mockFetch
    );
    assert.equal(driveRes.ok, true);
    assert.ok(driveRes.output.includes('Projektterv.pdf'));
  });
});

test('Bug 3: tool_call parser handles duplicated/unclosed tags and stripToolCallTags prevents leakage', () => {
  const duplicatedUnclosed =
    'Ellenőrzöm a leveleket:\n<tool_call><tool_call>{"name":"mcp_call","args":{"mcpId":"mcp-google-workspace","toolName":"search_messages","args":{"query":"is:unread"}}}';
  const calls = parseAllToolCallsFromResponse(duplicatedUnclosed);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'mcp_call');
  assert.equal(calls[0].args.toolName, 'search_messages');

  const brokenUnclosed = 'Válasz eleje\n<tool_call><tool_call>{"name":"broken"';
  assert.equal(parseAllToolCallsFromResponse(brokenUnclosed).length, 0);
  const sanitized = stripToolCallTags(brokenUnclosed);
  assert.equal(sanitized, 'Válasz eleje');
  assert.ok(!sanitized.includes('<tool_call>'));
});

test('Bug 4: Every agent turn receives exact current local date, time, year, and timezone', () => {
  withTempEnv(() => {
    const fixed = new Date('2026-12-14T08:30:00.000Z');
    const ctx = buildCurrentDateTimeContext(fixed, 'Europe/Budapest');
    assert.ok(ctx.includes('2026'));
    assert.ok(ctx.includes('Europe/Budapest'));
    assert.ok(ctx.includes('2026-12-14T08:30:00.000Z'));

    const agent = getState().agents[0];
    const prompt = buildDynamicAgentSystemPrompt(agent, 'main_host', 'emlékeztető holnapra');
    assert.ok(prompt.includes('Aktuális helyi dátum és idő:'));
    assert.ok(prompt.includes(String(new Date().getFullYear())));
  });
});

test('Bug 5: Model-level Bedrock error is classified as model_unavailable (not auth_invalid) and us./eu. prefix is added automatically', () => {
  const validationErr = classifyProviderError(
    'HTTP 400: ValidationException: Invocation of model ID anthropic.claude-3-5-sonnet-20241022-v2:0 with on-demand throughput isn’t supported. Retry your request with the ID or ARN of an inference profile.',
    400
  );
  assert.equal(validationErr.kind, 'model_unavailable');

  const accessDeniedModel = classifyProviderError(
    "HTTP 403: AccessDeniedException: You don't have access to the model with the specified model ID.",
    403
  );
  assert.equal(accessDeniedModel.kind, 'model_unavailable');

  const realAuthError = classifyProviderError('HTTP 401: invalid_api_key', 401);
  assert.equal(realAuthError.kind, 'auth_invalid');

  assert.equal(
    normalizeBedrockModelId('anthropic.claude-3-5-sonnet-20241022-v2:0', 'us-east-1'),
    'us.anthropic.claude-3-5-sonnet-20241022-v2:0'
  );
  assert.equal(
    normalizeBedrockModelId('anthropic.claude-3-5-sonnet-20241022-v2:0', 'eu-central-1'),
    'eu.anthropic.claude-3-5-sonnet-20241022-v2:0'
  );
  assert.equal(
    normalizeBedrockModelId('us.anthropic.claude-3-5-sonnet-20241022-v2:0', 'us-east-1'),
    'us.anthropic.claude-3-5-sonnet-20241022-v2:0'
  );
  assert.equal(
    normalizeBedrockModelId('amazon.nova-lite-v1:0', 'us-east-1'),
    'amazon.nova-lite-v1:0'
  );
});

test('Bug 6: Calendar write is enabled by default for reminders while untrusted context guard remains active', () => {
  withTempEnv(() => {
    assert.equal(getState().settings.emailCalendarWriteEnabled, true);

    const created = createCalendarEventGuarded({
      title: 'Fogorvos emlékeztető',
      startAt: '2026-12-15T10:00:00.000Z',
    });
    assert.equal(created.ok, true);
    assert.ok(created.event?.id);

    const blockedUntrusted = createCalendarEventGuarded({
      title: 'Gyanús esemény',
      startAt: '2026-12-15T12:00:00.000Z',
      hasUntrustedContext: true,
    });
    assert.equal(blockedUntrusted.ok, false);
  });
});

test('Item 1 auth bypass: GET /api/mcp/google-oauth-callback works without operator cookie when webAuthEnabled is true', () => {
  withTempEnv(() => {
    updateState((s) => {
      s.settings.webAuthEnabled = true;
    });
    let nextCalled = false;
    let statusSent = 200;
    const req = {
      method: 'GET',
      path: '/mcp/google-oauth-callback',
      headers: { host: 'localhost:3000' },
      socket: { remoteAddress: '192.168.1.50' },
    } as never;
    const res = {
      status(code: number) {
        statusSent = code;
        return this;
      },
      json() {
        return this;
      },
    } as never;
    requireWebAuthMiddleware(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(statusSent, 200);
  });
});

test('Item 5/7/8/9/10/11: Legacy Bedrock error, live MCP authority, matrix diagnostics & auto-recovery, concise/sports/morning prompt rules', () => {
  withTempEnv(() => {
    const legacyErr = classifyProviderError(
      'HTTP 403: AccessDeniedException: Model is Legacy and not available for this account',
      403
    );
    assert.equal(legacyErr.kind, 'model_unavailable');

    const agent = getState().agents[0];
    const prompt = buildDynamicAgentSystemPrompt(agent, 'main_host', 'reggeli összefoglaló');
    assert.ok(prompt.includes('ÉLŐ RENDSZERÁLLAPOT'));
    assert.ok(prompt.includes('Sporttippek'));
    assert.ok(prompt.includes('Reggeli összefoglaló'));
    assert.ok(prompt.includes('rövid, lényegre törő'));

    const pastIso = new Date(Date.now() - 60_000).toISOString();
    updateState((s) => {
      s.keyModelMatrix = [
        {
          keyId: 'k1',
          provider: 'bedrock',
          modelId: 'us.anthropic.claude-3-5-sonnet-20241022-v2:0',
          status: 'rpm_cooldown',
          cooldownUntil: pastIso,
          reason: 'Model cooldown expired',
          failureCount: 1,
        },
      ];
    });
    const diagBefore = getKeyModelMatrixDiagnostics();
    assert.equal(diagBefore.expiredRecoverable, 1);

    const recovered = autoRecoverExpiredKeyModelMatrix();
    assert.equal(recovered.recoveredCount, 1);

    const diagAfter = getKeyModelMatrixDiagnostics();
    assert.equal(diagAfter.available, 1);
    assert.equal(diagAfter.expiredRecoverable, 0);
  });
});

test('Item 12: Google Drive search falls back to case-insensitive partial match when primary query returns empty', async () => {
  await withTempEnv(async () => {
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'valid-token',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    let callCount = 0;
    const mockFetch = (async () => {
      callCount += 1;
      if (callCount === 1) {
        return new Response(JSON.stringify({ files: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          files: [
            { id: 'f-99', name: 'My_Invoice_2026.pdf', mimeType: 'application/pdf' },
            { id: 'f-100', name: 'Notes.txt', mimeType: 'text/plain' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const res = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'invoice' },
      mockFetch
    );
    assert.equal(res.ok, true);
    assert.ok(res.output.includes('My_Invoice_2026.pdf'));
    assert.ok(!res.output.includes('Notes.txt'));
  });
});

test('Item 13/15/16: kanban_list/kanban_move recovery, sandboxed LAN/WoL guidance, and approval-gated budget increase', async () => {
  await withTempEnv(async () => {
    const agent = getState().agents[0];
    updateState((s) => {
      s.kanban = [
        {
          id: 'card-abc-123',
          title: 'Pi szerver mentés ellenőrzése',
          description: 'Backup teszt',
          status: 'todo',
          priority: 'high',
          assignedAgentId: agent.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];
      s.settings.dailyCostLimitUsd = 2.0;
    });

    const listRes = await executeAgentTool({
      agent,
      toolName: 'kanban_list',
      args: {},
      isolationMode: 'main_host',
    });
    assert.equal(listRes.step.ok, true);
    assert.ok(listRes.observation.includes('card-abc-123'));

    // Title-based fuzzy fallback when agent misses exact cardId
    const moveRes = await executeAgentTool({
      agent,
      toolName: 'kanban_move',
      args: { cardId: 'Pi szerver mentés', status: 'in_progress' },
      isolationMode: 'main_host',
    });
    assert.equal(moveRes.step.ok, true);
    assert.equal(getState().kanban[0].status, 'in_progress');

    // Sandboxed LAN & WoL explicitly warn not to delegate and point to approval/main_host
    const lanRes = await executeAgentTool({
      agent,
      toolName: 'lan_discover',
      args: { targets: ['192.168.1.1'] },
      isolationMode: 'sandboxed',
    });
    assert.equal(lanRes.step.ok, false);
    assert.ok(lanRes.observation.includes('NE delegáld al-ágensre'));

    const wolRes = await executeAgentTool({
      agent,
      toolName: 'wake_on_lan',
      args: { mac: 'AA:BB:CC:DD:EE:FF' },
      isolationMode: 'sandboxed',
    });
    assert.equal(wolRes.step.ok, false);
    assert.ok(wolRes.observation.includes('NE delegáld al-ágensre'));

    // Budget increase creates pending approval without silently raising limit
    const reqRes = requestDailyBudgetIncrease({
      requestedLimitUsd: 5.0,
      reason: 'Pi éles teszt',
      agentId: agent.id,
    });
    assert.equal(getState().settings.dailyCostLimitUsd, 2.0);
    assert.ok(
      getState().approvals.some((a) => a.id === reqRes.approvalId && a.status === 'pending')
    );
  });
});

test('CI lockfile sync: package-lock.json includes zod matching package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
  };
  const lock = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'package-lock.json'), 'utf8')
  ) as {
    packages?: Record<string, { dependencies?: Record<string, string>; version?: string }>;
  };
  assert.ok(pkg.dependencies?.zod, 'package.json should declare zod');
  assert.equal(lock.packages?.['']?.dependencies?.zod, pkg.dependencies?.zod);
  assert.ok(
    lock.packages?.['node_modules/zod']?.version,
    'node_modules/zod must exist in lockfile'
  );
});

test('Total Autonomy calendar gate: schedule_reminder succeeds without permission prompt, logs audit entry, and LOCKDOWN still blocks', async () => {
  await withTempEnv(async () => {
    const agent = getState().agents[0];
    // Simulate upgraded Pi state where emailCalendarWriteEnabled is false but Total Autonomy is ON
    updateState((s) => {
      s.settings.calendarEmailIntegrationEnabled = true;
      s.settings.emailCalendarWriteEnabled = false;
      s.settings.totalAutonomyEnabled = true;
    });

    const reminderRes = await executeAgentTool({
      agent,
      toolName: 'schedule_reminder',
      args: {
        title: 'Autonóm emlékeztető teszt',
        startAt: '2026-12-15T09:00:00.000Z',
        notes: 'Teljes autonómia módban engedélykérés nélkül',
      },
      isolationMode: 'main_host',
    });
    assert.equal(reminderRes.step.ok, true);
    assert.ok(
      getState().calendarEvents.some((e) => e.title === 'Autonóm emlékeztető teszt'),
      'Reminder should be persisted in calendarEvents'
    );
    assert.ok(
      getState().auditLogs.some((l) => l.message.includes('Autonóm emlékeztető teszt')),
      'Audit log must record reminder creation'
    );

    // Emergency LOCKDOWN must still block even under Total Autonomy
    updateState((s) => {
      s.settings.lockdownActive = true;
    });
    const lockedRes = createCalendarEventGuarded({
      title: 'Tiltott esemény lockdown alatt',
      startAt: '2026-12-15T11:00:00.000Z',
    });
    assert.equal(lockedRes.ok, false);
    assert.match(lockedRes.message, /LOCKDOWN/i);
  });
});

test('Google Workspace Authorization header: preserved via safeFetch (Headers/array/record), updated after 401 refresh, and redacted on persistent 401', async () => {
  await withTempEnv(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

    // 1. Verify safeFetch preserves Authorization from a Headers instance (previously lost by object spread)
    const seenSafeFetchAuth: string[] = [];
    const underlyingFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      seenSafeFetchAuth.push(h.get('authorization') || '');
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    const fakeDns = async () => [{ address: '142.250.180.1', family: 4 }];
    await safeFetch('https://www.googleapis.com/drive/v3/files', {
      profile: 'public',
      headers: new Headers({ Authorization: 'Bearer hdr-instance-tok' }),
      dnsLookup: fakeDns,
      fetchImpl: underlyingFetch,
    });
    await safeFetch('https://www.googleapis.com/drive/v3/files', {
      profile: 'public',
      headers: [['authorization', 'Bearer tuple-tok']],
      dnsLookup: fakeDns,
      fetchImpl: underlyingFetch,
    });
    assert.deepEqual(seenSafeFetchAuth, ['Bearer hdr-instance-tok', 'Bearer tuple-tok']);

    // 2. Verify Google API calls send Authorization initially and with NEW token after 401 refresh
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'stale-secret-tok-111',
      refreshToken: 'refresh-tok-222',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });

    const authHeadersSent: Array<{ url: string; auth: string }> = [];
    let refreshAttempted = false;
    const mockGoogleFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = input.toString();
      const h = new Headers(init?.headers);
      const auth = h.get('authorization') || '';
      authHeadersSent.push({ url, auth });

      if (url.includes('oauth2.googleapis.com/token')) {
        refreshAttempted = true;
        return new Response(
          JSON.stringify({ access_token: 'refreshed-secret-tok-333', expires_in: 3600 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (auth === 'Bearer stale-secret-tok-111') {
        return new Response('Unauthorized', { status: 401 });
      }
      if (auth === 'Bearer refreshed-secret-tok-333') {
        return new Response(
          JSON.stringify({
            files: [{ id: 'f-auth-ok', name: 'Auth_OK.pdf', mimeType: 'application/pdf' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Missing header', { status: 401 });
    }) as unknown as typeof fetch;

    const okAfterRefresh = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'Auth_OK' },
      mockGoogleFetch
    );
    assert.equal(refreshAttempted, true);
    assert.equal(okAfterRefresh.ok, true);
    assert.ok(okAfterRefresh.output.includes('Auth_OK.pdf'));
    const driveHeaders = authHeadersSent
      .filter((x) => x.url.includes('drive/v3/files'))
      .map((x) => x.auth);
    assert.deepEqual(driveHeaders, [
      'Bearer stale-secret-tok-111',
      'Bearer refreshed-secret-tok-333',
    ]);

    // 3. Persistent 401 returns clear Hungarian error and never leaks the raw token
    const leakedToken = 'ya29.super-secret-leaked-token-value';
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: leakedToken,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const always401Fetch = (async () =>
      new Response(`Invalid token: Bearer ${leakedToken}`, {
        status: 401,
      })) as unknown as typeof fetch;
    const errRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'Test' },
      always401Fetch
    );
    assert.equal(errRes.ok, false);
    assert.ok(errRes.output.includes('401'));
    assert.ok(
      !errRes.output.includes(leakedToken),
      'Raw access token must never leak in error output'
    );
  });
});

test('vectorStore null-safety & fault-tolerant dreaming cycle handle malformed memory entries without crashing', async () => {
  await withTempEnv(async () => {
    const validMem = {
      id: 'mem-valid-1',
      entity: 'Pi szerver',
      content: 'Az élő Raspberry Pi 5 szerver rendben fut.',
      tags: ['pi', 'ops'],
      links: ['mem-missing-fields'],
      embedding: [0.1, 0.2, 0.3],
      createdAt: new Date().toISOString(),
      lastAccessedAt: new Date().toISOString(),
      salienceScore: 0.8,
      tier: 'warm' as const,
      accessCount: 2,
    };
    const malformed1 = {
      id: 'mem-missing-fields',
      content: 'Hiányzó tags, links, entity és embedding mezők.',
    } as never;
    const malformed2 = {
      id: 'mem-empty-obj',
    } as never;
    const malformed3 = null as never;

    updateState((s) => {
      s.memories = [validMem, malformed1, malformed2, malformed3];
      s.dreamSignals = [null as never, { id: 'sig-bad' } as never];
    });

    // Must never throw on chat turn memory retrieval
    const hits = searchMemories('Raspberry Pi szerver', 5);
    assert.ok(hits.length >= 1);
    assert.ok(hits.some((m) => m.id === 'mem-valid-1'));

    // Must never throw on salience decay & tiering
    const decay = runSalienceDecayAndTiering();
    assert.equal(typeof decay.decayed, 'number');

    // Must never throw on graph generation
    const graph = getMemoryGraphData();
    assert.ok(graph.nodes.length >= 1);

    // Dreaming cycle must survive malformed entries and return cleanly
    const dreamRun = await runDreamingCycle();
    assert.ok(dreamRun);
  });
});

test('Drive fallback matches description, empty message names query, response quality guard, and Morning Brief helper', async () => {
  await withTempEnv(async () => {
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'valid-token',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    let callCount = 0;
    let seenFallbackPageSize = '';
    const mockFetch = (async (input: string | URL | Request) => {
      const u = new URL(input.toString());
      callCount += 1;
      if (callCount === 1) {
        return new Response(JSON.stringify({ files: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      seenFallbackPageSize = u.searchParams.get('pageSize') || '';
      return new Response(
        JSON.stringify({
          files: [
            {
              id: 'f-desc',
              name: 'Doc_2026.pdf',
              description: 'Fontos költségvetés összefoglaló',
              mimeType: 'application/pdf',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const descRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'költségvetés' },
      mockFetch
    );
    assert.equal(seenFallbackPageSize, '100');
    assert.equal(descRes.ok, true);
    assert.ok(descRes.output.includes('Doc_2026.pdf'));

    callCount = 0;
    const emptyRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'nemletezofajlxyz' },
      mockFetch
    );
    assert.equal(emptyRes.ok, true);
    assert.ok(emptyRes.output.includes('nemletezofajlxyz'));
    assert.ok(emptyRes.output.includes('100 fájl'));

    // Suspicious / template response detector
    assert.equal(isSuspiciousOrTemplateResponse(''), true);
    assert.equal(isSuspiciousOrTemplateResponse('...'), true);
    assert.equal(isSuspiciousOrTemplateResponse('As an AI language model I cannot do that.'), true);
    assert.equal(
      isSuspiciousOrTemplateResponse(
        'Ez egy ismételt hosszú válasz ugyanazzal a szöveggel.',
        'Ez egy ismételt hosszú válasz ugyanazzal a szöveggel.'
      ),
      true
    );
    assert.equal(isSuspiciousOrTemplateResponse('OK'), false);
    assert.equal(isSuspiciousOrTemplateResponse('Rendben, elindítottam a mentést.'), false);

    // Prompt rules: Tippmix web search + anti-delegation
    const agent = getState().agents[0];
    const prompt = buildDynamicAgentSystemPrompt(agent, 'main_host', 'mai tippmix');
    assert.ok(prompt.includes('Tippmix'));
    assert.ok(prompt.includes('tippmix_ticket'));
    assert.ok(prompt.includes('jövőbeli valós meccsek'));
    assert.ok(prompt.includes('NE delegáld feleslegesen'));

    // Morning Brief single-message helper
    const fixedNow = new Date('2026-12-14T06:00:00.000Z');
    updateState((s) => {
      s.calendarEvents = [
        {
          id: 'ev-morning',
          title: 'Reggeli standup',
          startAt: '2026-12-14T09:00:00.000Z',
          endAt: '2026-12-14T09:30:00.000Z',
          source: 'local',
        },
      ];
      s.kanban = [
        {
          id: 'k-morning',
          title: 'Pi mentés ellenőrzés',
          description: 'Ellenőrizni az éjszakai mentést',
          status: 'todo',
          priority: 'urgent',
          assignedAgentId: agent.id,
          createdAt: fixedNow.toISOString(),
          updatedAt: fixedNow.toISOString(),
        },
      ];
    });
    const brief = buildMorningBriefMessage(fixedNow);
    assert.ok(brief.includes('Reggeli összefoglaló'));
    assert.ok(brief.includes('Reggeli standup'));
    assert.ok(brief.includes('Pi mentés ellenőrzés'));
  });
});

test('95e1219 round: drive.readonly scope + re-auth hint, Újpest weather + wttr.in fallback, budget/morning/CI tools, and preference/template guards', async () => {
  await withTempEnv(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

    // 1. OAuth URL requests drive.readonly instead of drive.file
    const authInfo = buildGoogleOAuthUrl('http://localhost:3000/api/mcp/google-oauth-callback');
    assert.equal(authInfo.configured, true);
    assert.ok(authInfo.url?.includes('drive.readonly'));
    assert.ok(!authInfo.url?.includes('drive.file'));

    // Old drive.file token + empty search gives clear re-authorization hint
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'old-narrow-tok',
      scope: 'https://www.googleapis.com/auth/drive.file',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const emptyDriveFetch = (async () =>
      new Response(JSON.stringify({ files: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;
    const cvNarrowRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'CV' },
      emptyDriveFetch
    );
    assert.equal(cvNarrowRes.ok, true);
    assert.ok(cvNarrowRes.output.includes('drive.file'));
    assert.ok(cvNarrowRes.output.includes('drive.readonly'));

    // 403 insufficient scope returns explicit re-auth error
    const scope403Fetch = (async () =>
      new Response(
        JSON.stringify({ error: { message: 'Request had insufficient authentication scopes.' } }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )) as unknown as typeof fetch;
    const scopeErrRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'CV' },
      scope403Fetch
    );
    assert.equal(scopeErrRes.ok, false);
    assert.ok(scopeErrRes.output.includes('drive.readonly'));

    // 6. Weather resolves Hungarian district ("Újpest") and falls back to wttr.in when Open-Meteo fails
    const seenWeatherUrls: string[] = [];
    const fallbackWttrFetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      seenWeatherUrls.push(url);
      if (url.includes('open-meteo.com')) {
        return new Response('Upstream error', { status: 503 });
      }
      if (url.includes('wttr.in')) {
        return new Response(
          JSON.stringify({
            current_condition: [
              { temp_C: '8', windspeedKmph: '14', weatherDesc: [{ value: 'Partly cloudy' }] },
            ],
            weather: [{ mintempC: '4', maxtempC: '10' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not found', { status: 404 });
    }) as unknown as typeof fetch;
    const wRes = await fetchOpenMeteoWeather('Újpest', fallbackWttrFetch);
    assert.equal(wRes.ok, true);
    assert.equal(wRes.source, 'wttr.in');
    assert.ok(wRes.location.includes('Újpest'));
    assert.equal(wRes.temperatureC, 8);
    assert.ok(seenWeatherUrls.some((u) => u.includes('wttr.in')));

    // 3. budget_status tool
    const agent = getState().agents[0];
    updateState((s) => {
      s.settings.dailyCostLimitEnabled = true;
      s.settings.dailySpendUsd = 0.42;
      s.settings.dailyCostLimitUsd = 2.0;
    });
    const budgetRes = await executeAgentTool({
      agent,
      toolName: 'budget_status',
      args: {},
      isolationMode: 'main_host',
    });
    assert.equal(budgetRes.step.ok, true);
    assert.ok(budgetRes.observation.includes('$0.4200'));
    assert.ok(budgetRes.observation.includes('$2.00'));
    assert.ok(budgetRes.observation.includes('$1.5800'));

    // 4. morning_brief_status confirms configured Telegram without requesting token/chatId
    setTelegramTokenSecret('mock-bot-token-xyz');
    updateState((s) => {
      s.settings.telegramChatId = '123456789';
      s.settings.morningNightReportEnabled = true;
      s.settings.morningBriefTime = '07:00';
    });
    const mbRes = await executeAgentTool({
      agent,
      toolName: 'morning_brief_status',
      args: { action: 'status' },
      isolationMode: 'main_host',
    });
    assert.equal(mbRes.step.ok, true);
    assert.ok(mbRes.observation.includes('07:00'));
    assert.ok(mbRes.observation.includes('AKTÍV'));
    assert.ok(mbRes.observation.includes('NE kérj bot tokent'));
    assert.ok(!mbRes.observation.includes('mock-bot-token-xyz'));

    // 9. github_ci_status validates repo format cleanly
    const badRepoRes = await executeAgentTool({
      agent,
      toolName: 'github_ci_status',
      args: { repo: 'invalid repo name' },
      isolationMode: 'main_host',
    });
    assert.equal(badRepoRes.step.ok, false);

    // 2/5/7/8. Template detector & prompt rules
    assert.equal(
      isSuspiciousOrTemplateResponse(
        'Először regisztrálj a TippmixPro oldalon és töltsd fel a személyi igazolványodat.',
        undefined,
        'Hogyan kérem a Tippmixet?'
      ),
      true
    );
    assert.equal(
      isSuspiciousOrTemplateResponse(
        'Kérlek add meg a Telegram bot tokened és a chat ID-dat.',
        undefined,
        'Állítsd be a 7:00 reggeli összefoglalót!'
      ),
      true
    );
    assert.ok(AGENT_TOOLS_INSTRUCTION.includes('budget_status'));
    assert.ok(AGENT_TOOLS_INSTRUCTION.includes('morning_brief_status'));
    assert.ok(AGENT_TOOLS_INSTRUCTION.includes('github_ci_status'));
    const prompt = buildDynamicAgentSystemPrompt(agent, 'main_host', 'mai tippmix');
    assert.ok(prompt.includes('TILOS kitalált meccs'));
    assert.ok(prompt.includes('VÁLASZSTÍLUS-PROFIL'));
    assert.ok(prompt.includes('memory_search'));
  });
});

test('a59dc90 round: skip coordinator delegation on direct tool queries, multi-step Kanban cardId flow, Tippmix timeout & CI no-fabrication rules', async () => {
  await withTempEnv(async () => {
    // 1. Direct deterministic queries MUST NOT be delegated to a sandboxed sub-agent
    assert.equal(
      shouldSkipCoordinatorDelegation('Mennyi a napi költségkeretem és a mai költés?'),
      true
    );
    assert.equal(
      shouldSkipCoordinatorDelegation('Állítsd be a 7:00 reggeli összefoglalót Telegramra!'),
      true
    );
    assert.equal(shouldSkipCoordinatorDelegation('Hogyan kérem a Tippmixet?'), true);
    assert.equal(shouldSkipCoordinatorDelegation('Milyen az időjárás Újpesten?'), true);
    assert.equal(shouldSkipCoordinatorDelegation('Hozz létre emlékeztetőt holnap 9:00-ra'), true);
    assert.equal(
      shouldSkipCoordinatorDelegation('Nézd meg a CV fájlt a Drive-on és az olvasatlan emailt'),
      true
    );
    assert.equal(shouldSkipCoordinatorDelegation('Zöld vagy piros a GitHub CI állapot?'), true);
    assert.equal(
      shouldSkipCoordinatorDelegation('Hozz létre egy Kanban kártyát és mozgasd át done státuszba'),
      true
    );

    // Genuinely complex long architectural requests may still delegate
    const complexPrompt =
      'Tervezd meg a teljes több-ágenses architektúra refactor tervét a következő negyedévre, beleértve a moduláris határokat, a biztonsági audit rétegeket, a terheléselosztást és az összes integrációs felület rendszertervét.';
    assert.equal(shouldSkipCoordinatorDelegation(complexPrompt), false);

    // 4. Multi-step Kanban flow: create -> list with cardId -> move with created cardId
    const agent = getState().agents[0];
    const createRes = await executeAgentTool({
      agent,
      toolName: 'kanban_create',
      args: { title: 'Pi frissítés ellenőrzés', priority: 'high' },
      isolationMode: 'main_host',
    });
    assert.equal(createRes.step.ok, true);
    const createdCardId = createRes.step.outputPreview;
    assert.ok(createdCardId.startsWith('card-'));
    assert.ok(createRes.observation.includes(`cardId: ${createdCardId}`));

    const listRes = await executeAgentTool({
      agent,
      toolName: 'kanban_list',
      args: { status: 'todo' },
      isolationMode: 'main_host',
    });
    assert.equal(listRes.step.ok, true);
    assert.ok(listRes.observation.includes(createdCardId));

    const moveRes = await executeAgentTool({
      agent,
      toolName: 'kanban_move',
      args: { cardId: createdCardId, status: 'done' },
      isolationMode: 'main_host',
    });
    assert.equal(moveRes.step.ok, true);
    assert.equal(getState().kanban.find((c) => c.id === createdCardId)?.status, 'done');

    // 3 & 5. Prompt explicitly guards against Tippmix timeout and fabricated GitHub CI commits/runs
    const prompt = buildDynamicAgentSystemPrompt(agent, 'main_host', 'mai tippmix és github ci');
    assert.ok(prompt.includes('tippmix_ticket'));
    assert.ok(prompt.includes('részleges szelvény'));
    assert.ok(prompt.includes('news_headlines'));
    assert.ok(prompt.includes('TILOS kitalált commit hash vagy futás'));
  });
});

test('fd7e1b7 round: PATCH /settings persists UI toggles & rejects unknown keys with 400, Tippmix preference recall, past-match & profile-fidelity rules', async () => {
  await withTempEnv(async () => {
    const app = express();
    app.use(express.json());
    app.use(
      '/api',
      createApiRouter(() => {})
    );
    const server = app.listen(0);
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}/api`;

    try {
      // 1a. All 4 previously silently-dropped UI settings persist and read back
      const patchRes = await fetch(`${baseUrl}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          highContrastMode: true,
          agentSelfCritiquePass: false,
          proactiveFollowUpSuggestions: true,
          adaptiveVerbosity: 'concise',
        }),
      });
      assert.equal(patchRes.status, 200);
      const patchJson = (await patchRes.json()) as {
        ok: boolean;
        settings: Record<string, unknown>;
      };
      assert.equal(patchJson.ok, true);
      assert.equal(patchJson.settings.highContrastMode, true);
      assert.equal(patchJson.settings.agentSelfCritiquePass, false);
      assert.equal(patchJson.settings.proactiveFollowUpSuggestions, true);
      assert.equal(patchJson.settings.adaptiveVerbosity, 'concise');

      const s = getState().settings;
      assert.equal(s.highContrastMode, true);
      assert.equal(s.agentSelfCritiquePass, false);
      assert.equal(s.proactiveFollowUpSuggestions, true);
      assert.equal(s.adaptiveVerbosity, 'concise');

      // 1b. Unknown key MUST fail with HTTP 400 instead of silent ok:true
      const badRes = await fetch(`${baseUrl}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totallyUnknownSettingKey123: true }),
      });
      assert.equal(badRes.status, 400);
      const badJson = (await badRes.json()) as { code?: string; unknownKeys?: string[] };
      assert.equal(badJson.code, 'UNKNOWN_SETTINGS_KEY');
      assert.ok(badJson.unknownKeys?.includes('totallyUnknownSettingKey123'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // 2. Tippmix preference recall works across agent scopes and Hungarian suffixes ("Tippmixet")
    addPersistentMemory({
      entity: 'Tippmix preferencia',
      content: '500 Ft tét, min. 10 esemény, pontos eredmény elemzés nélkül.',
      tags: ['preferencia', 'tippmix', 'formatum'],
      agentId: 'agent-creator-only',
      tier: 'warm',
    });
    const memHits = searchMemories('Hogyan kérem a Tippmixet?', 5, {
      agentId: 'completely-different-agent',
    });
    assert.ok(
      memHits.some((m) => m.content.includes('500 Ft') && m.content.includes('min. 10')),
      'Tippmix preference must be recalled across agent scopes and Hungarian suffixes'
    );

    // 4 & 7. Prompt explicitly forbids past matches as tips and enforces profile fidelity
    const agent = getState().agents[0];
    const prompt = buildDynamicAgentSystemPrompt(agent, 'main_host', 'LinkedIn poszt');
    assert.ok(prompt.includes('múltbeli eredmény tippként'));
    assert.ok(prompt.includes('PROFILHŰSÉG'));
    assert.ok(prompt.includes('LinkedIn poszt'));
  });
});
