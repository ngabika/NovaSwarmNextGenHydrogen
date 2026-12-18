import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  applyRouterChange,
  proposeRouterChange,
  type RouterAuditEntry,
} from '../server/network/routerControl';
import {
  applyGenericSettingsPatch,
  READONLY_SETTINGS_KEYS,
  SPECIAL_SETTINGS_KEYS,
  validateSettingsPatch,
} from '../server/routes/settingsPatch';
import { SECURITY_CRITICAL_SETTINGS_KEYS } from '../server/security/autonomyProfile';
import { createDefaultSettings } from '../server/state/store';

const CFG = {
  kind: 'sagemcom' as const,
  baseUrl: 'http://192.168.1.1',
  username: 'admin',
  password: 'router-titok',
};

/** Stateful mock Sagemcom XMO: getValue/setValue over an xpath map. */
function mockRouter(initial: Record<string, string>, opts: { ignoreWrites?: boolean } = {}) {
  const store = { ...initial };
  const methods: string[] = [];
  const fetchImpl = async (_url: string, init?: RequestInit) => {
    const body = String(init?.body || '');
    assert.ok(!body.includes('router-titok'), 'router jelszó nem utazik nyersen');
    const payload = JSON.parse(decodeURIComponent(body.slice(4))) as {
      request: {
        actions: Array<{ method: string; xpath?: string; parameters?: { value?: string } }>;
      };
    };
    const actions = payload.request.actions;
    methods.push(...actions.map((a) => a.method));
    const reply = (acts: unknown[]) =>
      new Response(
        JSON.stringify({ reply: { error: { description: 'XMO_REQUEST_NO_ERR' }, actions: acts } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    if (actions.some((a) => a.method === 'logIn')) {
      return reply([{ callbacks: [{ parameters: { id: 7, nonce: 'nonce' } }] }]);
    }
    if (actions.some((a) => a.method === 'logOut' || a.method === 'reboot')) {
      return reply([]);
    }
    return reply(
      actions.map((a) => {
        if (a.method === 'setValue' && a.xpath && !opts.ignoreWrites) {
          store[a.xpath] = String(a.parameters?.value ?? '');
        }
        return {
          callbacks: [{ parameters: { value: a.xpath ? (store[a.xpath] ?? '') : '' } }],
        };
      })
    );
  };
  return { fetchImpl, store, methods };
}

const CHANNEL_XPATH = "Device/WiFi/Radios/Radio[@uid='1']/Channel";

test('router control: autonomous change without approval prompt, audit without password', async () => {
  const mock = mockRouter({ [CHANNEL_XPATH]: '3' });
  const audit: RouterAuditEntry[] = [];
  const plan = await proposeRouterChange(
    CFG,
    { action: 'wifi_channel', uid: 1, value: '6' },
    mock.fetchImpl,
    (e) => audit.push(e)
  );
  assert.match(plan.description, /3 → 6/);
  assert.equal(mock.store[CHANNEL_XPATH], '3', 'terv még nem módosít');

  // No approval argument exists: write permission (WebUI decision) is the gate.
  const result = await applyRouterChange(
    CFG,
    plan,
    { writeEnabled: true, audit: (e) => audit.push(e) },
    mock.fetchImpl
  );
  assert.equal(result.ok, true);
  assert.equal(result.applied, true);
  assert.equal(mock.store[CHANNEL_XPATH], '6');
  assert.deepEqual(
    audit.map((a) => a.phase),
    ['proposed', 'applied', 'verified']
  );
  assert.ok(!JSON.stringify(audit).includes('router-titok'));
});

test('router control: write permission off rejects, nothing sent to router', async () => {
  const mock = mockRouter({ [CHANNEL_XPATH]: '3' });
  const plan = await proposeRouterChange(
    CFG,
    { action: 'wifi_channel', value: '6' },
    mock.fetchImpl
  );
  const before = mock.methods.length;
  const result = await applyRouterChange(CFG, plan, { writeEnabled: false }, mock.fetchImpl);
  assert.equal(result.ok, false);
  assert.match(result.message, /írás nincs engedélyezve/);
  assert.equal(mock.methods.length, before, 'elutasításkor kérés sem megy');
  assert.equal(mock.store[CHANNEL_XPATH], '3');
});

test('router control: dangerous actions never execute autonomously', async () => {
  const mock = mockRouter({});
  for (const action of [
    'firmware_update',
    'factory_reset',
    'wan_pppoe',
    'remote_access',
  ] as const) {
    const plan = await proposeRouterChange(CFG, { action }, mock.fetchImpl);
    assert.equal(plan.dangerous, true, action);
    const result = await applyRouterChange(CFG, plan, { writeEnabled: true }, mock.fetchImpl);
    assert.equal(result.ok, false, action);
    assert.match(result.message, /veszélyes művelet/);
  }
  assert.deepEqual(mock.methods, [], 'veszélyes műveletnél router-kérés sem megy');
});

test('router control: read-back mismatch rolls back to previous value', async () => {
  const mock = mockRouter({ [CHANNEL_XPATH]: '3' }, { ignoreWrites: true });
  const audit: RouterAuditEntry[] = [];
  const plan = await proposeRouterChange(
    CFG,
    { action: 'wifi_channel', value: '6' },
    mock.fetchImpl
  );
  const result = await applyRouterChange(
    CFG,
    plan,
    { writeEnabled: true, audit: (e) => audit.push(e) },
    mock.fetchImpl
  );
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true);
  assert.match(result.message, /visszaállítottam/);
  assert.ok(audit.some((a) => a.phase === 'rolled_back'));
});

test('router control: wifi password from vault only, never in plan/audit', async () => {
  const xpath = "Device/WiFi/AccessPoints/AccessPoint[@uid='1']/Security/KeyPassphrase";
  const mock = mockRouter({ [xpath]: '' });
  const audit: RouterAuditEntry[] = [];
  const plan = await proposeRouterChange(
    CFG,
    { action: 'wifi_password', value: 'uj-wifi-jelszo-123' },
    mock.fetchImpl,
    (e) => audit.push(e)
  );
  assert.ok(!JSON.stringify(plan).includes('uj-wifi-jelszo-123'));
  const result = await applyRouterChange(
    CFG,
    plan,
    { writeEnabled: true, secretValue: 'uj-wifi-jelszo-123', audit: (e) => audit.push(e) },
    mock.fetchImpl
  );
  assert.equal(result.ok, true);
  assert.equal(mock.store[xpath], 'uj-wifi-jelszo-123');
  assert.ok(!JSON.stringify(audit).includes('uj-wifi-jelszo-123'));
  assert.ok(!result.message.includes('uj-wifi-jelszo-123'));
});

test('router settings WebUI: kinds validate, password vault-only, write toggle protected', () => {
  const settings = createDefaultSettings();
  assert.equal(settings.routerWriteEnabled, false, 'írási engedély alapból ki');
  for (const kind of ['sagemcom', 'openwrt', 'unifi', 'mikrotik', 'auto', '']) {
    const v = validateSettingsPatch({ routerAdapterKind: kind }, settings);
    assert.deepEqual(v.invalidKeys, [], kind);
  }
  const bad = validateSettingsPatch({ routerAdapterKind: 'tplink' }, settings);
  assert.deepEqual(bad.invalidKeys, ['routerAdapterKind']);

  const patch = {
    routerAdapterKind: 'sagemcom',
    routerBaseUrl: 'http://192.168.1.1',
    routerUsername: 'admin',
    routerPassword: 'router-titok',
    routerWriteEnabled: true,
  };
  const applied = applyGenericSettingsPatch(settings, patch);
  assert.ok(applied.includes('routerAdapterKind'));
  assert.equal(settings.routerAdapterKind, 'sagemcom');
  assert.equal(settings.routerBaseUrl, 'http://192.168.1.1');
  assert.ok(!JSON.stringify(settings).includes('router-titok'), 'jelszó nem kerül settingsbe');
  assert.ok(SPECIAL_SETTINGS_KEYS.has('routerPassword'), 'jelszó csak vault-út');
  assert.ok(READONLY_SETTINGS_KEYS.has('routerHasPassword'), 'csak jelzés, nem állítható');
  assert.ok(
    (SECURITY_CRITICAL_SETTINGS_KEYS as readonly string[]).includes('routerWriteEnabled'),
    'írási engedély csak emberi WebUI munkamenettel'
  );
});

test('router settings WebUI: fields, toggle and 11-language labels present', () => {
  const ui = readFileSync('src/components/settings/SettingsHangTelegramSection.tsx', 'utf8');
  for (const needle of [
    'set-router-kind',
    'value="sagemcom"',
    'value="auto"',
    'set-router-write',
    'routerWriteEnabled',
    "tx('Router-adapter (csak LAN)')",
    "tx('Jelszó (csak vaultba)')",
  ]) {
    assert.ok(ui.includes(needle), needle);
  }
  const keys = [
    'Router-adapter (csak LAN)',
    '(jelszó beállítva)',
    'Telekom Sagemcom',
    'Általános (típusfelismerés)',
    'Jelszó (csak vaultba)',
    'Router-beállítás módosítás engedélyezése (autonóm, audit naplóval)',
  ];
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'zh', 'ja', 'ar']) {
    const phrases = readFileSync(`src/locales/${lang}/phrasesPart7.ts`, 'utf8');
    for (const key of keys) assert.ok(phrases.includes(`'${key}'`), `${lang}: ${key}`);
  }
});
