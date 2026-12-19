import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSagemcomReplyText, sagemcomReplyDiagnostic } from '../server/network/routerAdapters';
import {
  applyRouterChange,
  proposeRouterChange,
  validateRouterPlan,
  type RouterChangePlan,
} from '../server/network/routerControl';

const CFG = {
  kind: 'sagemcom' as const,
  baseUrl: 'http://192.168.1.1/gui/login/?x=1',
  username: 'admin',
  password: 'router-titok',
};

function mockRouter(
  initial: Record<string, string>,
  opts: { ignoreWrites?: boolean; rebootError?: string } = {}
) {
  const store = { ...initial };
  const urls: string[] = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    urls.push(url);
    const payload = JSON.parse(decodeURIComponent(String(init?.body || '').slice(4))) as {
      request: {
        actions: Array<{ method: string; xpath?: string; parameters?: { value?: string } }>;
      };
    };
    const actions = payload.request.actions;
    const reply = (acts: unknown[], error = 'XMO_REQUEST_NO_ERR') =>
      new Response(JSON.stringify({ reply: { error: { description: error }, actions: acts } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    if (actions.some((a) => a.method === 'logIn')) {
      return reply([{ callbacks: [{ parameters: { id: 7, nonce: 'nonce' } }] }]);
    }
    if (actions.some((a) => a.method === 'reboot')) {
      return reply([], opts.rebootError || 'XMO_REQUEST_NO_ERR');
    }
    if (actions.some((a) => a.method === 'logOut')) return reply([]);
    return reply(
      actions.map((a) => {
        if (a.method === 'setValue' && a.xpath && !opts.ignoreWrites) {
          store[a.xpath] = String(a.parameters?.value ?? '');
        }
        return { callbacks: [{ parameters: { value: a.xpath ? (store[a.xpath] ?? '') : '' } }] };
      })
    );
  };
  return { store, urls, fetchImpl };
}

const CHANNEL = "Device/WiFi/Radios/Radio[@uid='1']/Channel";
const KEY = "Device/WiFi/AccessPoints/AccessPoint[@uid='1']/Security/KeyPassphrase";

test('P1: hand-crafted plan with arbitrary xpath is refused at apply', async () => {
  const evil: RouterChangePlan = {
    action: 'wifi_channel',
    dangerous: false,
    description: 'csatorna',
    writes: [
      {
        xpath: "Device/WiFi/AccessPoints/AccessPoint[@uid='1']/Security/KeyPassphrase",
        value: '6',
      },
    ],
    previous: [],
  };
  assert.match(validateRouterPlan(evil)!, /nem tartozik/);
  const { fetchImpl, urls } = mockRouter({ [CHANNEL]: '1' });
  const res = await applyRouterChange(CFG, evil, { writeEnabled: true }, fetchImpl);
  assert.equal(res.ok, false);
  assert.equal(urls.length, 0, 'refused before any router contact');
  // Invalid value re-validated too.
  const badValue: RouterChangePlan = {
    action: 'wifi_channel',
    dangerous: false,
    description: 'x',
    writes: [{ xpath: CHANNEL, value: '9999' }],
    previous: [],
  };
  assert.match(validateRouterPlan(badValue)!, /csatorna/i);
  // Rollback target outside writes refused.
  const badPrev: RouterChangePlan = {
    action: 'wifi_channel',
    dangerous: false,
    description: 'x',
    writes: [{ xpath: CHANNEL, value: '6' }],
    previous: [{ xpath: KEY, value: 'titok' }],
  };
  assert.match(validateRouterPlan(badPrev)!, /visszaállítási cél/);
});

test('P2: wifi password previous value never appears in the plan', async () => {
  const { fetchImpl, urls } = mockRouter({ [KEY]: 'regi-jelszo-123' });
  const plan = await proposeRouterChange(
    CFG,
    { action: 'wifi_password', value: 'uj-jelszo-456' },
    fetchImpl
  );
  assert.equal(plan.previous[0].value, '');
  assert.ok(!JSON.stringify(plan).includes('regi-jelszo-123'));
  assert.ok(
    urls.every((u) => u === 'http://192.168.1.1/cgi/json-req'),
    'baseUrl cut to origin'
  );
});

test('P7: Sagemcom parse handles CDATA, numeric entities, JSONP; empty fails', () => {
  const payload = { reply: { error: { description: 'Ok' } } };
  assert.deepEqual(
    parseSagemcomReplyText(`<xml><![CDATA[${JSON.stringify(payload)}]]></xml>`),
    payload
  );
  assert.deepEqual(
    parseSagemcomReplyText(
      '{&#34;reply&#34;:{&#x22;error&#x22;:{&#34;description&#34;:&#34;Ok&#34;}}}'
    ),
    payload
  );
  assert.deepEqual(parseSagemcomReplyText(`callback(${JSON.stringify(payload)});`), payload);
  assert.throws(() => parseSagemcomReplyText('   '), /üres/);
  const diag = sagemcomReplyDiagnostic('<html>token: "abc123secret" ' + 'a'.repeat(50));
  assert.match(diag, /törzshossz \d+ bájt/);
  assert.ok(!diag.includes('abc123secret'));
});

test('P14: rollback and reboot outcomes are reported honestly', async () => {
  // Write ignored by router + no previous value -> no fake rollback claim.
  const plan: RouterChangePlan = {
    action: 'wifi_channel',
    dangerous: false,
    description: 'Wi-Fi csatorna: 1 → 6',
    writes: [{ xpath: CHANNEL, value: '6' }],
    previous: [{ xpath: CHANNEL, value: '' }],
  };
  const a = mockRouter({ [CHANNEL]: '1' }, { ignoreWrites: true });
  const resA = await applyRouterChange(CFG, plan, { writeEnabled: true }, a.fetchImpl);
  assert.equal(resA.rolledBack, false);
  assert.match(resA.message, /visszaállítást NEM végeztem/);
  // Reboot error from router -> not claimed started.
  const rebootPlan: RouterChangePlan = {
    action: 'reboot',
    dangerous: false,
    description: 'Router újraindítás',
    writes: [],
    previous: [],
    reboot: true,
  };
  const b = mockRouter({}, { rebootError: 'XMO_ERR' });
  const resB = await applyRouterChange(CFG, rebootPlan, { writeEnabled: true }, b.fetchImpl);
  assert.equal(resB.ok, false);
  assert.match(resB.message, /nem állítok sikeresnek/);
});
