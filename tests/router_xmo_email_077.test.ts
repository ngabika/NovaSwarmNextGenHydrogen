import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getRouterStatus,
  isSagemcomMaxSession,
  isSagemcomSuccess,
} from '../server/network/routerAdapters';
import { buildEmailSearchQuery } from '../server/agents/deterministicCore';
import { listAutoExtensions, skillStatusHu } from '../server/core/autoExtensions';
import type { NovaSwarmState } from '../shared/types';

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

test('0.7.7: XMO_NO_ERR 16777239 is success, max-session 16777226 is distinct', () => {
  assert.equal(
    isSagemcomSuccess({ reply: { error: { code: 16777239, description: 'XMO_NO_ERR' } } }),
    true
  );
  assert.equal(
    isSagemcomSuccess({ reply: { error: { description: 'XMO_REQUEST_NO_ERR' } } }),
    true
  );
  assert.equal(
    isSagemcomSuccess({
      reply: { error: { code: 16777226, description: 'XMO_MAX_SESSION_COUNT_ERR' } },
    }),
    false
  );
  assert.equal(
    isSagemcomMaxSession({
      reply: { error: { code: 16777226, description: 'XMO_MAX_SESSION_COUNT_ERR' } },
    }),
    true
  );
});

test('0.7.7: max-session waits once, retries with clean auth, logs out', async () => {
  const authKeys: string[] = [];
  const methods: string[] = [];
  let logins = 0;
  const fetchMock = async (_url: string, init?: RequestInit) => {
    const payload = JSON.parse(decodeURIComponent(String(init?.body || '').slice(4))) as {
      request: { actions: Array<{ method: string }>; 'auth-key': string };
    };
    authKeys.push(payload.request['auth-key']);
    const method = payload.request.actions[0].method;
    methods.push(method);
    if (method === 'logIn') {
      logins += 1;
      if (logins === 1) {
        // Real max-session reply: JWT present, no session id/nonce.
        return jsonResponse({
          reply: {
            error: { code: 16777226, description: 'XMO_MAX_SESSION_COUNT_ERR' },
            auth: { token: 'poison-jwt' },
            actions: [{ callbacks: [{ parameters: {} }] }],
          },
        });
      }
      return jsonResponse({
        reply: {
          error: { code: 16777239, description: 'XMO_NO_ERR' },
          auth: { token: 'good-jwt' },
          actions: [{ callbacks: [{ parameters: { id: 7, nonce: 'nonce7' } }] }],
        },
      });
    }
    if (method === 'logOut') {
      return jsonResponse({
        reply: { error: { code: 16777239, description: 'XMO_NO_ERR' }, actions: [] },
      });
    }
    const value = (v: unknown) => ({ callbacks: [{ parameters: { value: v } }] });
    return jsonResponse({
      reply: {
        error: { code: 16777239, description: 'XMO_NO_ERR' },
        actions: [
          value({ DeviceInfo: { ModelName: 'F@st 5670', SoftwareVersion: 'SGFm100330' } }),
          value({ Hosts: [] }),
          value({ Radio: [] }),
          value({ Pool: [] }),
          value({ PortMapping: [] }),
        ],
      },
    });
  };
  const waits: number[] = [];
  const st = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'titkos' },
    fetchMock,
    {
      maxSessionWaitMs: 1234,
      sleep: async (ms) => {
        waits.push(ms);
      },
    }
  );
  assert.equal(st.reachable, true);
  assert.match(st.model || '', /F@st 5670/);
  assert.deepEqual(waits, [1234], 'egyetlen várakozás');
  assert.equal(logins, 2, 'egyetlen újrapróba');
  assert.match(authKeys[1], /^[0-9a-f]{128}$/, 'retry auth-key nem a mérgezett JWT');
  assert.equal(authKeys[2], 'good-jwt', 'sikeres login JWT-je utazik tovább');
  assert.equal(methods[methods.length - 1], 'logOut', 'tiszta kijelentkezés');
  assert.ok(!JSON.stringify(st).includes('titkos'));
});

test('0.7.7: persistent max-session fails honestly after one retry', async () => {
  let logins = 0;
  const st = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'titkos' },
    async () => {
      logins += 1;
      return jsonResponse({
        reply: {
          error: { code: 16777226, description: 'XMO_MAX_SESSION_COUNT_ERR' },
          auth: { token: 'poison-jwt' },
          actions: [{ callbacks: [{ parameters: {} }] }],
        },
      });
    },
    { maxSessionWaitMs: 1, sleep: async () => {} }
  );
  assert.equal(st.reachable, false);
  assert.equal(logins, 2);
  assert.match(st.message, /XMO_MAX_SESSION_COUNT_ERR/);
  assert.match(st.message, /Jelentkezz ki/);
  assert.ok(!st.message.includes('titkos'));
});

test('0.7.7: email "mai" is the Budapest day, "Gmailben" is not "ma"', () => {
  const now = new Date('2026-12-26T08:00:00Z');
  assert.equal(
    buildEmailSearchQuery('Milyen fontos levelek vannak a Gmailben?', now).query,
    'is:important in:inbox newer_than:7d'
  );
  assert.equal(
    buildEmailSearchQuery('Milyen mai fontos levelek vannak?', now).query,
    'is:important in:inbox after:2026/12/26'
  );
  assert.equal(
    buildEmailSearchQuery('Érkezett ma email a főnökömtől?', now).query,
    'from:(főnököm) after:2026/12/26'
  );
  assert.equal(buildEmailSearchQuery('Bejövő emailek a Gmailben', now).wantsToday, false);
});

test('0.7.7: untested MCP is not reported as test-passed; status labels Hungarian', () => {
  const state = {
    skills: [],
    mcpServers: [
      {
        id: 'm1',
        name: 'auto-spotify',
        sourceOrigin: 'auto-extension',
        status: 'untested',
        enabled: true,
        args: ['x.mjs'],
        endpointUrl: 'stdio://node x.mjs',
        lastCheckedAt: '2026-12-26T00:00:00Z',
        metrics: { totalCalls: 0 },
      },
      {
        id: 'm2',
        name: 'auto-github',
        sourceOrigin: 'auto-extension',
        status: 'connected',
        enabled: true,
        args: ['y.mjs'],
        endpointUrl: 'stdio://node y.mjs',
        lastCheckedAt: '2026-12-26T00:00:00Z',
        metrics: { totalCalls: 2 },
      },
    ],
  } as unknown as NovaSwarmState;
  const records = listAutoExtensions(state);
  assert.equal(records.find((r) => r.name === 'auto-spotify')?.testPassed, false);
  assert.equal(records.find((r) => r.name === 'auto-github')?.testPassed, true);
  assert.equal(skillStatusHu('untested'), 'teszteletlen');
  assert.equal(skillStatusHu('rejected'), 'elutasított');
});
