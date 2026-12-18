import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRouterOptimizationSuggestions,
  detectRouterKind,
  getRouterStatus,
} from '../server/network/routerAdapters';

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
}

test('router adapter: not configured is honest, no simulated success', async () => {
  const st = await getRouterStatus({ kind: 'openwrt' });
  assert.equal(st.configured, false);
  assert.equal(st.reachable, false);
  assert.match(st.message, /nincs beállítva/);
});

test('router adapter: public target is blocked (LAN only)', async () => {
  const st = await getRouterStatus({
    kind: 'mikrotik',
    baseUrl: 'http://8.8.8.8',
    username: 'admin',
    password: 'x',
  });
  assert.equal(st.reachable, false);
  assert.match(st.message, /Tiltott célpont/);
});

test('router adapter: OpenWrt ubus login + board/info (mock fetch)', async () => {
  const calls: string[] = [];
  const fetchImpl = async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || '{}')) as { params?: unknown[] };
    const object = String(body.params?.[1] || '');
    const method = String(body.params?.[2] || '');
    calls.push(`${object}.${method}`);
    if (method === 'login') return jsonResponse({ result: [0, { ubus_rpc_session: 'sess1' }] });
    if (method === 'board')
      return jsonResponse({ result: [0, { model: 'GL-MT3000', release: { version: '23.05' } }] });
    return jsonResponse({ result: [0, { uptime: 12345 }] });
  };
  const st = await getRouterStatus(
    { kind: 'openwrt', baseUrl: 'http://192.168.1.1', username: 'root', password: 'pw' },
    fetchImpl
  );
  assert.equal(st.reachable, true);
  assert.equal(st.model, 'GL-MT3000');
  assert.equal(st.firmware, '23.05');
  assert.equal(st.uptimeSeconds, 12345);
  assert.deepEqual(calls, ['session.login', 'system.board', 'system.info']);
});

test('router adapter: UniFi login + device list (mock fetch)', async () => {
  const fetchImpl = async (url: string) => {
    if (url.endsWith('/api/login'))
      return jsonResponse({ meta: { rc: 'ok' } }, { headers: { 'set-cookie': 'unifises=abc' } });
    return jsonResponse({
      data: [{ model: 'U6-Lite', version: '6.5.0', uptime: 999 }, { model: 'USW-8' }],
    });
  };
  const st = await getRouterStatus(
    { kind: 'unifi', baseUrl: 'https://192.168.1.2:8443', username: 'admin', password: 'pw' },
    fetchImpl
  );
  assert.equal(st.reachable, true);
  assert.equal(st.deviceCount, 2);
  assert.equal(st.model, 'U6-Lite');
});

test('router adapter: MikroTik REST resource (mock fetch), unreachable is honest', async () => {
  const ok = await getRouterStatus(
    { kind: 'mikrotik', baseUrl: 'https://192.168.88.1', username: 'admin', password: 'pw' },
    async () => jsonResponse({ 'board-name': 'hAP ax3', version: '7.15', uptime: '3d4h' })
  );
  assert.equal(ok.reachable, true);
  assert.equal(ok.model, 'hAP ax3');

  const down = await getRouterStatus(
    { kind: 'mikrotik', baseUrl: 'https://192.168.88.1', username: 'admin', password: 'pw' },
    async () => {
      throw new Error('ECONNREFUSED');
    }
  );
  assert.equal(down.reachable, false);
  assert.match(down.message, /nem elérhető/);
});

function sagemcomMock(calls: string[]) {
  return async (url: string, init?: RequestInit) => {
    assert.ok(url.endsWith('/cgi/json-req'), url);
    const body = String(init?.body || '');
    assert.ok(body.startsWith('req='), 'form req= mező');
    assert.ok(!body.includes('titkos-jelszo'), 'jelszó nem utazik nyersen');
    const payload = JSON.parse(decodeURIComponent(body.slice(4))) as {
      request: { actions: Array<{ method: string; xpath?: string }>; 'auth-key': string };
    };
    assert.match(payload.request['auth-key'], /^[0-9a-f]{128}$/, 'SHA512 auth-key');
    const methods = payload.request.actions.map((a) => a.method);
    calls.push(...methods);
    if (methods.includes('logIn')) {
      return jsonResponse({
        reply: {
          error: { description: 'XMO_REQUEST_NO_ERR' },
          actions: [{ callbacks: [{ parameters: { id: 42, nonce: 'servernonce' } }] }],
        },
      });
    }
    if (methods.includes('logOut')) {
      return jsonResponse({ reply: { error: { description: 'XMO_REQUEST_NO_ERR' }, actions: [] } });
    }
    const value = (v: unknown) => ({ callbacks: [{ parameters: { value: v } }] });
    return jsonResponse({
      reply: {
        error: { description: 'XMO_REQUEST_NO_ERR' },
        actions: [
          value({
            DeviceInfo: {
              ModelName: 'F@st 5670',
              SoftwareVersion: 'SG7K10001234',
              UpTime: 86400,
            },
          }),
          value({ Hosts: [{ HostName: 'pc' }, { HostName: 'telefon' }, { HostName: 'pi' }] }),
          value({
            Radio: [
              {
                OperatingFrequencyBand: '2.4GHz',
                Channel: 3,
                OperatingChannelBandwidth: '40MHz',
                AutoChannelEnable: false,
                Enable: true,
              },
              {
                OperatingFrequencyBand: '5GHz',
                Channel: 36,
                OperatingChannelBandwidth: '80MHz',
                AutoChannelEnable: true,
                Enable: true,
              },
            ],
          }),
          value({ Pool: [{ MinAddress: '192.168.1.100', MaxAddress: '192.168.1.199' }] }),
          value({ PortMapping: [{ Enable: true }, { Enable: false }] }),
        ],
      },
    });
  };
}

test('router adapter: Telekom Sagemcom XMO login + read-only status (mock)', async () => {
  const calls: string[] = [];
  const st = await getRouterStatus(
    {
      kind: 'sagemcom',
      baseUrl: 'http://192.168.1.1',
      username: 'admin',
      password: 'titkos-jelszo',
    },
    sagemcomMock(calls)
  );
  assert.equal(st.reachable, true);
  assert.match(st.model || '', /F@st 5670/);
  assert.equal(st.firmware, 'SG7K10001234');
  assert.equal(st.uptimeSeconds, 86400);
  assert.equal(st.deviceCount, 3);
  assert.equal(st.dhcpPoolSize, 100);
  assert.equal(st.portMappingCount, 1);
  assert.equal(st.wifiRadios?.length, 2);
  assert.deepEqual(calls, [
    'logIn',
    'getValue',
    'getValue',
    'getValue',
    'getValue',
    'getValue',
    'logOut',
  ]);
  assert.ok(!JSON.stringify(st).includes('titkos-jelszo'), 'jelszó nem kerül válaszba');
  assert.ok(
    st.optimizationSuggestions?.some((s) => /csatorna/i.test(s)),
    'csatorna-javaslat van'
  );
  assert.ok(
    st.optimizationSuggestions?.some((s) => /írási engedéllyel/i.test(s)),
    'javaslat-jelleg jelölve'
  );
});

test('router adapter: Sagemcom without password is honest not_configured, no request', async () => {
  let called = false;
  const st = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin' },
    async () => {
      called = true;
      return jsonResponse({});
    }
  );
  assert.equal(st.configured, false);
  assert.match(st.message, /nincs beállítva/);
  assert.equal(called, false);
});

test('router adapter: Sagemcom public target blocked, failed login honest, no retry', async () => {
  const blocked = await getRouterStatus({
    kind: 'sagemcom',
    baseUrl: 'http://8.8.8.8',
    username: 'admin',
    password: 'x',
  });
  assert.match(blocked.message, /Tiltott célpont/);

  let logins = 0;
  const failed = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'rossz' },
    async () => {
      logins += 1;
      return jsonResponse({
        reply: {
          error: { description: 'XMO_REQUEST_ACTION_ERR' },
          actions: [{ callbacks: [{ parameters: {} }] }],
        },
      });
    }
  );
  assert.equal(failed.reachable, false);
  assert.match(failed.message, /bejelentkezés sikertelen/);
  assert.equal(logins, 1, 'egyetlen kísérlet, zárolás elkerülése');
  assert.ok(!failed.message.includes('rossz'));
});

test('router adapter: Sagemcom unsupported firmware (404 / HTML) is honest', async () => {
  const notFound = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'x' },
    async () => new Response('not found', { status: 404 })
  );
  assert.equal(notFound.reachable, false);
  assert.match(notFound.message, /nem támogatott modell/);

  const html = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'x' },
    async () => new Response('<html>login</html>', { status: 200 })
  );
  assert.equal(html.reachable, false);
  assert.match(html.message, /nem JSON/);
});

test('router fingerprint: Sagemcom/Telekom, OpenWrt, unknown, LAN-only', async () => {
  const sagem = await detectRouterKind(
    'http://192.168.1.1',
    async () => new Response('<html><title>Sagemcom F@st 5670</title></html>', { status: 200 })
  );
  assert.equal(sagem.kind, 'sagemcom');

  const openwrt = await detectRouterKind(
    'http://192.168.1.1',
    async () => new Response('<html><title>OpenWrt LuCI</title></html>', { status: 200 })
  );
  assert.equal(openwrt.kind, 'openwrt');

  const unknown = await detectRouterKind(
    'http://192.168.1.1',
    async () => new Response('<html><title>Valami eszköz</title></html>', { status: 200 })
  );
  assert.equal(unknown.kind, 'unknown');
  assert.equal(unknown.reachable, true);

  let called = false;
  const blocked = await detectRouterKind('http://example.com', async () => {
    called = true;
    return new Response('x');
  });
  assert.equal(blocked.reachable, false);
  assert.equal(called, false, 'LAN-on kívüli célra kérés sem megy');
});

test('router adapter: auto detects Sagemcom then reads status; unknown is honest', async () => {
  const calls: string[] = [];
  const mock = sagemcomMock(calls);
  const st = await getRouterStatus(
    { kind: 'auto', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'titkos-jelszo' },
    async (url, init) => {
      if (url.endsWith('/')) {
        return new Response('<title>Telekom Sagemcom gateway</title>', { status: 200 });
      }
      return mock(url, init);
    }
  );
  assert.equal(st.reachable, true);
  assert.equal(st.detectedKind, 'sagemcom');
  assert.match(st.model || '', /5670/);

  const unknown = await getRouterStatus(
    { kind: 'auto', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'x' },
    async () => new Response('<title>Ismeretlen</title>', { status: 200 })
  );
  assert.equal(unknown.reachable, true);
  assert.equal(unknown.detectedKind, 'unknown');
  assert.match(unknown.message, /nem találok ki/);
});

test('router optimization suggestions: autonomous-within-write-permission wording', () => {
  const suggestions = buildRouterOptimizationSuggestions({
    firmware: '1.0',
    deviceCount: 95,
    dhcpPoolSize: 100,
    portMappingCount: 2,
    wifiRadios: [
      { band: '2.4GHz', channel: 3, bandwidthMhz: 40, autoChannel: false, enabled: true },
    ],
  });
  const text = suggestions.join('\n');
  assert.match(text, /DHCP/);
  assert.match(text, /porttovábbítás/);
  assert.match(text, /javaslatok/);
  assert.match(text, /autonóm módon alkalmazhatja/);
});

test('router adapter: real F@st 5670 GUI 2.1 form (jwt token, HTML-wrapped JSON)', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    assert.ok(url.endsWith('/cgi/json-req'), url);
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers['X-Requested-With'], 'XMLHttpRequest');
    const payload = JSON.parse(decodeURIComponent(String(init?.body || '').slice(4))) as {
      request: Record<string, unknown> & {
        actions: Array<{ method: string; parameters?: Record<string, unknown> }>;
      };
    };
    seen.push(payload.request);
    const methods = payload.request.actions.map((a) => a.method);
    if (methods.includes('logIn')) {
      const params = payload.request.actions[0].parameters as Record<string, unknown>;
      assert.equal(payload.request['session-id'], '0', 'GUI 2.1 session-id szöveg');
      assert.equal(params.persistent, 'true', 'persistent szövegként megy');
      const opts = params['session-options'] as Record<string, unknown>;
      assert.equal(opts['jwt-auth'], 'true', 'jwt-auth kérve');
      // Valós forma: auth.token a válaszban, HTML body-ba csomagolva.
      const inner = JSON.stringify({
        reply: {
          uid: 0,
          id: 0,
          error: { code: 16777216, description: 'XMO_REQUEST_NO_ERR' },
          auth: { token: 'jwt-token-abc' },
          actions: [{ callbacks: [{ parameters: { id: 7, nonce: 'servernonce' } }] }],
        },
      });
      return new Response(`<html><body>${inner}</body></html>`, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    assert.equal(payload.request['auth-key'], 'jwt-token-abc', 'token az auth-key');
    assert.equal(payload.request['session-id'], 7);
    if (methods.includes('logOut')) {
      return jsonResponse({ reply: { error: { description: 'XMO_REQUEST_NO_ERR' }, actions: [] } });
    }
    const value = (v: unknown) => ({ callbacks: [{ parameters: { value: v } }] });
    return jsonResponse({
      reply: {
        error: { description: 'XMO_REQUEST_NO_ERR' },
        auth: { token: '' },
        actions: [
          value({ DeviceInfo: { ModelName: 'F@st 5670', SoftwareVersion: 'SG7K1', UpTime: 60 } }),
          value({ Hosts: [{ HostName: 'pi' }] }),
          value({ Radio: [] }),
          value({ Pool: [{ MinAddress: '192.168.1.100', MaxAddress: '192.168.1.199' }] }),
          value({ PortMapping: [] }),
        ],
      },
    });
  };
  const st = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'titkos' },
    fetchImpl
  );
  assert.equal(st.reachable, true);
  assert.match(st.model || '', /5670/);
  assert.equal(seen.length, 3, 'logIn + getValue + logOut');
  assert.ok(!JSON.stringify(st).includes('jwt-token-abc'), 'token nem kerül válaszba');
});

test('router adapter: Sagemcom login error description surfaced, no retry', async () => {
  let calls = 0;
  const st = await getRouterStatus(
    { kind: 'sagemcom', baseUrl: 'http://192.168.1.1', username: 'admin', password: 'rossz' },
    async () => {
      calls += 1;
      return jsonResponse({
        reply: {
          error: { code: 16777223, description: 'XMO_AUTHENTICATION_ERR' },
          auth: { token: '' },
          actions: [{ callbacks: [{ parameters: {} }] }],
        },
      });
    }
  );
  assert.equal(st.reachable, false);
  assert.match(st.message, /XMO_AUTHENTICATION_ERR/);
  assert.equal(calls, 1);
});
