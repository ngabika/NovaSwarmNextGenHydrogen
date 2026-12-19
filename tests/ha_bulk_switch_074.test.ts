import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import {
  callHomeAssistantService,
  queryHomeAssistantStates,
  validateHomeAssistantServiceCall,
  validateHomeAssistantUrl,
} from '../server/integrations/homeAssistant';
import { resetInMemoryStateForTests, setNamedSecret, updateState } from '../server/state/store';

function withTmpState(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-ha074-'));
  const prev = process.cwd();
  process.chdir(tmp);
  return fn().finally(() => process.chdir(prev));
}

test('executor refuses untargeted/bulk HA switching (critical 0.7.4)', async () => {
  assert.match(validateHomeAssistantServiceCall('homeassistant', 'turn_on', '')!, /megnevezett/);
  assert.match(validateHomeAssistantServiceCall('switch', 'turn_on', 'all')!, /megnevezett/);
  assert.match(
    validateHomeAssistantServiceCall('switch', 'turn_on', 'switch.a,switch.b')!,
    /megnevezett/
  );
  assert.match(
    validateHomeAssistantServiceCall('switch', 'turn_on', 'switch.a', { area_id: 'konyha' })!,
    /Tömeges/
  );
  assert.match(
    validateHomeAssistantServiceCall('switch', 'turn_on', 'switch.a', {
      entity_id: ['switch.a', 'switch.b'],
    })!,
    /egyetlen/
  );
  assert.equal(validateHomeAssistantServiceCall('switch', 'turn_on', 'switch.konyha'), null);
  assert.equal(validateHomeAssistantServiceCall('hassio', 'backup_full', ''), null);
  await withTmpState(async () => {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.settings.homeAssistantUrl = 'http://192.168.1.88:8123';
    });
    setNamedSecret('home_assistant_token', 'test-token');
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return { ok: true, status: 200, json: async () => [] };
    }) as unknown as typeof fetch;
    const res = await callHomeAssistantService('homeassistant', 'turn_on', '', fetchImpl);
    assert.equal(res.ok, false);
    assert.equal(calls, 0, 'bulk switch must never reach HA');
  });
});

test('chat: bulk switch refused deterministically, named entity executed', async () => {
  await withTmpState(async () => {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.settings.enabledExtensions = ['home-assistant'];
      s.settings.homeAssistantUrl = 'http://192.168.1.88:8123';
    });
    setNamedSecret('home_assistant_token', 'test-token');
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(String(url));
      return { ok: true, status: 200, json: async () => [] };
    }) as unknown as typeof fetch;
    const bulk = 'Kapcsold be a Home Assistant összes kapcsolóját most!';
    assert.equal(classifyDeterministicToolIntent(bulk), 'home_assistant_switch');
    const out = await runDeterministicToolIntent(bulk, new Date(), [], { fetchImpl });
    assert.equal(out?.ok, false);
    assert.match(out!.text, /semmit nem kapcsoltam/);
    assert.equal(urls.length, 0);
    const unnamed = await runDeterministicToolIntent('Kapcsold be a lámpát!', new Date(), [], {
      fetchImpl,
    });
    assert.equal(unnamed?.ok, false);
    assert.equal(urls.length, 0);
    const named = await runDeterministicToolIntent(
      'Kapcsold be a switch.konyha entitást!',
      new Date(),
      [],
      { fetchImpl }
    );
    assert.equal(named?.ok, true);
    assert.deepEqual(urls, ['http://192.168.1.88:8123/api/services/switch/turn_on']);
  });
});

test('HA URL must be private LAN before token is sent (P8)', async () => {
  assert.ok('base' in validateHomeAssistantUrl('http://192.168.1.88:8123'));
  assert.ok('base' in validateHomeAssistantUrl('http://homeassistant.local:8123'));
  assert.ok('error' in validateHomeAssistantUrl('https://example.com:8123'));
  assert.ok('error' in validateHomeAssistantUrl('http://8.8.8.8:8123'));
  assert.ok('error' in validateHomeAssistantUrl('http://169.254.169.254/latest'));
  await withTmpState(async () => {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.settings.enabledExtensions = ['home-assistant'];
      s.settings.homeAssistantUrl = 'https://example.com:8123';
    });
    setNamedSecret('home_assistant_token', 'test-token');
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return { ok: true, status: 200, json: async () => [] };
    }) as unknown as typeof fetch;
    const res = await queryHomeAssistantStates(fetchImpl);
    assert.equal(res.ok, false);
    assert.match(res.error!, /privát LAN/);
    assert.equal(calls, 0, 'token must not go to a public URL');
  });
});
