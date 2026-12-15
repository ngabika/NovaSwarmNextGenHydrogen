import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  fetchGithubCiStatus,
  formatBudgetStatus,
  resolveConfiguredCiRepo,
} from '../server/agents/budgetCiStatus';
import { executeAgentTool } from '../server/agents/tools';
import {
  decorateGoogleWorkspaceServers,
  executeGoogleWorkspaceTool,
  getGoogleScopeStatus,
  GOOGLE_WORKSPACE_MCP_ID,
} from '../server/mcp/googleWorkspace';
import { buildGoogleOAuthUrl } from '../server/mcp/manager';
import {
  getState,
  resetInMemoryStateForTests,
  setMcpCredentialSecret,
  updateState,
} from '../server/state/store';
import { GOOGLE_WORKSPACE_SCOPES, missingGoogleWorkspaceScopes } from '../shared/googleScopes';

function withTempEnv(fn: () => Promise<void> | void): Promise<void> | void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-scope-ci-budget-'));
  const prevCwd = process.cwd();
  const prevClientId = process.env.GOOGLE_CLIENT_ID;
  process.chdir(tmpDir);
  resetInMemoryStateForTests();
  const cleanup = () => {
    process.chdir(prevCwd);
    if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevClientId;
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

const FULL_SCOPE = GOOGLE_WORKSPACE_SCOPES.join(' ');

test('Google scope: single source list, auth URL requests all five scopes, no drive.file', async () => {
  await withTempEnv(async () => {
    assert.deepEqual(
      [...GOOGLE_WORKSPACE_SCOPES],
      [
        'https://www.googleapis.com/auth/gmail.readonly',
        'https://www.googleapis.com/auth/calendar.readonly',
        'https://www.googleapis.com/auth/calendar.events',
        'https://www.googleapis.com/auth/drive.readonly',
        'https://www.googleapis.com/auth/photoslibrary.readonly',
      ]
    );
    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    const info = buildGoogleOAuthUrl('http://localhost:3000/api/mcp/google-oauth-callback');
    assert.equal(info.configured, true);
    const url = new URL(info.url || '');
    const requested = (url.searchParams.get('scope') || '').split(' ');
    assert.deepEqual(requested, [...GOOGLE_WORKSPACE_SCOPES]);
    assert.ok(!info.url?.includes('drive.file'));
    assert.deepEqual(info.requiredScopes, [...GOOGLE_WORKSPACE_SCOPES]);

    // Old narrow token: missing scopes detected, broader grants satisfy.
    const missing = missingGoogleWorkspaceScopes(
      'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/drive.file'
    );
    assert.ok(missing.includes('https://www.googleapis.com/auth/drive.readonly'));
    assert.ok(missing.includes('https://www.googleapis.com/auth/calendar.events'));
    assert.ok(missing.includes('https://www.googleapis.com/auth/photoslibrary.readonly'));
    assert.deepEqual(missingGoogleWorkspaceScopes(FULL_SCOPE), []);
    assert.deepEqual(
      missingGoogleWorkspaceScopes(
        'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar https://mail.google.com/ https://www.googleapis.com/auth/photoslibrary'
      ),
      []
    );
  });
});

test('Google scope: narrow token flags re-auth in state decoration for the UI', async () => {
  await withTempEnv(async () => {
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'old-narrow-tok',
      scope:
        'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/drive.file',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const status = getGoogleScopeStatus();
    assert.equal(status.reauthRequired, true);
    assert.ok(status.missingScopes.includes('https://www.googleapis.com/auth/drive.readonly'));

    const decorated = decorateGoogleWorkspaceServers(getState().mcpServers);
    const srv = decorated.find((m) => m.id === GOOGLE_WORKSPACE_MCP_ID);
    assert.equal(srv?.googleReauthRequired, true);
    assert.ok(
      srv?.googleMissingScopes?.includes('https://www.googleapis.com/auth/calendar.events')
    );
    // No token material in the decorated copy.
    assert.ok(!JSON.stringify(srv).includes('old-narrow-tok'));

    // Full scope: no warning.
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'full-tok',
      scope: FULL_SCOPE,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    assert.equal(getGoogleScopeStatus().reauthRequired, false);
  });
});

test('UI: McpSkillsView renders re-authorization warning and button', () => {
  const uiPath = path.join(process.cwd(), 'src/components/McpSkillsView.tsx');
  const partsDir = path.join(process.cwd(), 'src/components/McpSkillsView');
  let ui = fs.readFileSync(uiPath, 'utf8');
  if (fs.existsSync(partsDir)) {
    for (const name of fs.readdirSync(partsDir).sort()) {
      if (name.endsWith('.tsx')) ui += '\n' + fs.readFileSync(path.join(partsDir, name), 'utf8');
    }
  }
  assert.ok(ui.includes('googleReauthRequired'));
  assert.ok(ui.includes('Újraengedélyezés (Google OAuth2)'));
  assert.ok(ui.includes('handleGoogleOAuth'));
});

test('Drive search: tokenized name+fullText query, accent/case-insensitive partial fallback', async () => {
  await withTempEnv(async () => {
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'full-tok',
      scope: FULL_SCOPE,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const seenQueries: string[] = [];
    let call = 0;
    const mockFetch = (async (input: string | URL | Request) => {
      const u = new URL(input.toString());
      seenQueries.push(u.searchParams.get('q') || '');
      call += 1;
      if (call === 1) {
        return new Response(JSON.stringify({ files: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          files: [
            {
              id: 'f-cv',
              name: 'Nagy Gábor CV 2026.pdf',
              description: 'Önéletrajz',
              mimeType: 'application/pdf',
              modifiedTime: '2026-11-03T10:00:00Z',
            },
            { id: 'f-other', name: 'Számla.pdf', mimeType: 'application/pdf' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const res = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'gabor cv' },
      mockFetch
    );
    assert.equal(res.ok, true);
    assert.ok(res.output.includes('Nagy Gábor CV 2026.pdf'));
    assert.ok(!res.output.includes('Számla.pdf'));
    // Primary query: per-token partial match on name and full text.
    assert.ok(seenQueries[0].includes("name contains 'gabor'"));
    assert.ok(seenQueries[0].includes("fullText contains 'gabor'"));
    assert.ok(seenQueries[0].includes("name contains 'cv'"));
    assert.ok(seenQueries[0].includes('trashed = false'));
  });
});

test('Drive search: narrow scope empty result and 403 both give re-auth guidance', async () => {
  await withTempEnv(async () => {
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'old-narrow-tok',
      scope: 'https://www.googleapis.com/auth/drive.file',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const emptyFetch = (async () =>
      new Response(JSON.stringify({ files: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;
    const emptyRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'CV' },
      emptyFetch
    );
    assert.equal(emptyRes.ok, true);
    assert.ok(emptyRes.output.includes('drive.file'));
    assert.ok(emptyRes.output.includes('drive.readonly'));
    assert.ok(emptyRes.output.includes('újraengedélyezés'));

    const forbiddenFetch = (async () =>
      new Response(
        JSON.stringify({
          error: { code: 403, message: 'Request had insufficient authentication scopes.' },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )) as unknown as typeof fetch;
    const errRes = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'search_drive_files',
      { query: 'CV' },
      forbiddenFetch
    );
    assert.equal(errRes.ok, false);
    assert.ok(errRes.output.includes('drive.readonly'));
    assert.ok(errRes.output.includes('újraengedélyezés'));
    assert.ok(!errRes.output.includes('insufficient authentication scopes'));
  });
});

test('Calendar write: missing calendar.events and 403 give honest re-auth message, no raw Google error', async () => {
  await withTempEnv(async () => {
    updateState((s) => {
      s.settings.emailCalendarWriteEnabled = true;
    });
    // Known narrow scope: blocked before any API call.
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'readonly-tok',
      scope:
        'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/photoslibrary.readonly',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    let fetchCalls = 0;
    const countingFetch = (async () => {
      fetchCalls += 1;
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    const blocked = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'create_calendar_event',
      { title: 'Teszt', startAt: '2026-12-20T10:00:00+01:00' },
      countingFetch
    );
    assert.equal(blocked.ok, false);
    assert.equal(fetchCalls, 0);
    assert.ok(blocked.output.includes('calendar.events'));
    assert.ok(blocked.output.includes('újraengedélyezés'));
    assert.ok(blocked.output.includes('nem jött létre'));

    // Unknown scope but Google answers 403: still a readable message.
    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      accessToken: 'unknown-scope-tok',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const forbiddenFetch = (async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            message: 'Request had insufficient authentication scopes.',
            status: 'PERMISSION_DENIED',
          },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )) as unknown as typeof fetch;
    const denied = await executeGoogleWorkspaceTool(
      GOOGLE_WORKSPACE_MCP_ID,
      'create_calendar_event',
      { title: 'Teszt', startAt: '2026-12-20T10:00:00+01:00' },
      forbiddenFetch
    );
    assert.equal(denied.ok, false);
    assert.ok(denied.output.includes('calendar.events'));
    assert.ok(denied.output.includes('újraengedélyezés'));
    assert.ok(!denied.output.includes('insufficient authentication scopes'));
    assert.ok(!denied.output.includes('PERMISSION_DENIED'));
  });
});

test('github_ci_status: only the configured repo is queried; latest commit without run is flagged', async () => {
  const seenUrls: string[] = [];
  const mockFetch = (async (input: string | URL | Request) => {
    const url = input.toString();
    seenUrls.push(url);
    if (url.includes('/actions/runs')) {
      return new Response(
        JSON.stringify({
          workflow_runs: [
            {
              name: 'CI',
              head_branch: 'main',
              head_sha: 'fd7e1b7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
              status: 'completed',
              conclusion: 'success',
              created_at: '2026-12-14T18:00:00Z',
              html_url: 'https://github.com/ngabika/NovaSwarmNextGenHydrogen/actions/runs/1',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify([
        {
          sha: '671d86cbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          commit: { committer: { date: '2026-12-14T21:00:00Z' } },
        },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as unknown as typeof fetch;

  const res = await fetchGithubCiStatus({
    repo: 'ngabika/NovaSwarmNextGenHydrogen',
    fetchImpl: mockFetch,
    now: new Date('2026-12-14T22:00:00Z'),
  });
  assert.equal(res.ok, true);
  assert.ok(seenUrls.every((u) => u.includes('ngabika/NovaSwarmNextGenHydrogen')));
  assert.ok(res.observation.includes('671d86c'));
  assert.ok(res.observation.includes('még nincs CI futás'));
  assert.ok(res.observation.includes('fd7e1b7'));
  assert.ok(res.observation.includes('2026-12-14T18:00:00Z'));
  assert.ok(res.observation.includes('2026-12-14T22:00:00.000Z'));
});

test('github_ci_status: matching latest run, and honest error naming the configured repo', async () => {
  const okFetch = (async (input: string | URL | Request) => {
    const url = input.toString();
    if (url.includes('/actions/runs')) {
      return new Response(
        JSON.stringify({
          workflow_runs: [
            {
              name: 'CI',
              head_branch: 'main',
              head_sha: '671d86cbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
              status: 'completed',
              conclusion: 'success',
              created_at: '2026-12-14T21:05:00Z',
              html_url: 'https://example.invalid/runs/2',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify([
        {
          sha: '671d86cbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          commit: { committer: { date: '2026-12-14T21:00:00Z' } },
        },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as unknown as typeof fetch;
  const ok = await fetchGithubCiStatus({
    repo: 'ngabika/NovaSwarmNextGenHydrogen',
    fetchImpl: okFetch,
  });
  assert.equal(ok.ok, true);
  assert.ok(ok.observation.includes('ZÖLD'));
  assert.ok(ok.observation.includes('671d86c'));
  assert.ok(!ok.observation.includes('még nincs CI futás'));

  const notFoundFetch = (async () =>
    new Response(JSON.stringify({ message: 'Not Found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch;
  const err = await fetchGithubCiStatus({
    repo: 'ngabika/NovaSwarmNextGenHydrogen',
    fetchImpl: notFoundFetch,
  });
  assert.equal(err.ok, false);
  assert.ok(err.observation.includes('ngabika/NovaSwarmNextGenHydrogen'));
  assert.ok(err.observation.includes('HTTP 404'));
  assert.ok(!err.observation.includes('NovaSwarm/core'));
});

test('github_ci_status tool: invalid configured slug errors without guessing another repo', async () => {
  await withTempEnv(async () => {
    const agent = getState().agents[0];
    updateState((s) => {
      s.settings.otaRepoSlug = '';
    });
    assert.equal(resolveConfiguredCiRepo(getState().settings).ok, false);
    const res = await executeAgentTool({
      agent,
      toolName: 'github_ci_status',
      args: { repo: 'NovaSwarm/core' },
      isolationMode: 'main_host',
    });
    assert.equal(res.step.ok, false);
    assert.ok(res.observation.includes('otaRepoSlug'));
    assert.ok(res.observation.includes('nem találgatok'));
  });
});

test('budget_status: current USD spend, limit and remaining; fresh on every call; no euros', async () => {
  const formatted = formatBudgetStatus({
    dailySpendUsd: 9.97,
    dailyCostLimitUsd: 20,
    dailyCostLimitEnabled: true,
    dailySpendDate: '2026-12-14',
  });
  assert.ok(formatted.includes('Mai költés: $9.9700 USD'));
  assert.ok(formatted.includes('$20.00 USD'));
  assert.ok(formatted.includes('$10.0300 USD'));
  assert.ok(!formatted.includes('€'));

  await withTempEnv(async () => {
    const agent = getState().agents[0];
    updateState((s) => {
      s.settings.dailySpendUsd = 7.16;
      s.settings.dailyCostLimitUsd = 20;
      s.settings.dailyCostLimitEnabled = true;
    });
    const first = await executeAgentTool({
      agent,
      toolName: 'budget_status',
      args: {},
      isolationMode: 'main_host',
    });
    assert.ok(first.observation.includes('$7.1600'));

    updateState((s) => {
      s.settings.dailySpendUsd = 7.63;
    });
    const second = await executeAgentTool({
      agent,
      toolName: 'budget_status',
      args: {},
      isolationMode: 'main_host',
    });
    assert.ok(second.observation.includes('Mai költés: $7.6300 USD'));
    assert.ok(second.observation.includes('$12.3700 USD'));
    assert.ok(!second.observation.includes('€'));
  });
});
