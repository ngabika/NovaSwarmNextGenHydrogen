import assert from 'node:assert/strict';
import test from 'node:test';
import { getRouterStatus } from '../server/network/routerAdapters';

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
