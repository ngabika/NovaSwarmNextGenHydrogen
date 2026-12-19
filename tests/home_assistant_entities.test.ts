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
  formatHomeAssistantStates,
  queryHomeAssistantStates,
  type HomeAssistantState,
} from '../server/integrations/ecosystem';
import {
  getState,
  resetInMemoryStateForTests,
  setNamedSecret,
  updateState,
} from '../server/state/store';

function inTempDir(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-ha-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  updateState((st) => {
    st.settings.enabledExtensions = ['home-assistant'];
  });
  return fn().finally(() => process.chdir(prev));
}

const HA_TOKEN = 'HA_TEST_TOKEN_DO_NOT_LEAK_123';

function mockStates(count = 55): HomeAssistantState[] {
  const states: HomeAssistantState[] = [
    {
      entity_id: 'sensor.backup_backup_manager_state',
      state: 'idle',
      attributes: { friendly_name: 'Backup state' },
    },
    { entity_id: 'person.nagy_gabor', state: 'home', attributes: { friendly_name: 'Gábor' } },
    { entity_id: 'zone.home', state: '1' },
    { entity_id: 'media_player.tv', state: 'unavailable' },
  ];
  for (let i = states.length; i < count; i += 1) {
    states.push({ entity_id: `sensor.extra_${i}`, state: String(i) });
  }
  return states;
}

function mockFetch(states: HomeAssistantState[]): typeof fetch {
  return (async (url: string | URL) => {
    if (String(url).includes('/api/services/')) {
      return { ok: true, status: 200, json: async () => [] } as Response;
    }
    return { ok: true, status: 200, json: async () => states } as Response;
  }) as typeof fetch;
}

function configureHa(): void {
  updateState((s) => {
    s.settings.homeAssistantUrl = 'http://192.168.1.88:8123';
    s.settings.homeAssistantHasToken = true;
  });
  setNamedSecret('home_assistant_token', HA_TOKEN);
}

test('Home Assistant entity list intent wins over setup/status wording (v0.4.3)', () => {
  const listCases = [
    'Listázd a Home Assistant entitásokat',
    'Listázd a Home Assistant entitásokat típusonként, entity_id-val',
    'Listázd a Home Assistant entitásokat típusonként, entity_id-val, be van állítva?',
    'Mutasd az összes Home Assistant entitást darabszámmal',
    'Milyen entitások vannak a Home Assistantban?',
    'Sorold fel a Home Assistant eszközöket',
  ];
  for (const q of listCases) {
    assert.equal(classifyDeterministicToolIntent(q), 'home_assistant_entities', q);
  }
  assert.equal(
    classifyDeterministicToolIntent('Mi a sensor.backup_backup_manager_state állapota?'),
    'home_assistant_entity'
  );
  assert.equal(
    classifyDeterministicToolIntent('Home Assistant: media_player.tv állapota?'),
    'home_assistant_entity'
  );
  // Setup and status questions keep their own answers.
  assert.equal(
    classifyDeterministicToolIntent('Hova írjam be a Home assistant ip-jét, és kulcsát?'),
    'integration_setup'
  );
  assert.equal(
    classifyDeterministicToolIntent('Home Assistant állapota? be van állítva?'),
    'integration_status'
  );
});

test('entity list formatting: counts cover the full set, truncation is honest', () => {
  const states = mockStates(55);
  const full = formatHomeAssistantStates(states);
  assert.match(full, /összesen 55 entitás/);
  assert.match(full, /sensor 52/);
  assert.match(full, /person 1/);
  assert.match(full, /zone 1/);
  assert.match(full, /media_player 1/);
  assert.match(full, /A teljes listában nincs light\/switch entitás/);
  assert.doesNotMatch(full, /vágva/);
  assert.match(full, /sensor\.backup_backup_manager_state: idle/);

  const capped = formatHomeAssistantStates(states, 10);
  assert.match(capped, /az első 10 a\(z\) 55 entitásból/);
  assert.match(capped, /típusonkénti darabszám a teljes listára vonatkozik/);
  assert.match(capped, /sensor 52/);

  const withLight = formatHomeAssistantStates([
    ...states,
    { entity_id: 'light.nappali', state: 'on' },
  ]);
  assert.match(withLight, /light 1/);
  assert.doesNotMatch(withLight, /nincs light\/switch/);
});

test('ha_states returns all entities (no 40 cap) and writes an audit entry', async () => {
  await inTempDir(async () => {
    configureHa();
    const res = await queryHomeAssistantStates(mockFetch(mockStates(55)));
    assert.equal(res.ok, true);
    assert.equal(res.states.length, 55);
    assert.equal(res.totalCount, 55);
    const audit = getState().auditLogs;
    const entry = audit.find((a) => a.message.includes('smart_home ha_states'));
    assert.ok(entry, 'ha_states audit entry exists');
    assert.match(entry.message, /OK/);
    assert.match(entry.message, /55 entitás/);
    assert.equal(entry.metadata?.tool, 'smart_home');
    assert.equal(entry.metadata?.mode, 'ha_states');
    assert.ok(!JSON.stringify(audit).includes(HA_TOKEN), 'token never in audit log');
  });
});

test('ha_service writes an audit entry with the entity, without the token', async () => {
  await inTempDir(async () => {
    configureHa();
    const res = await callHomeAssistantService(
      'light',
      'turn_on',
      'light.nappali',
      mockFetch(mockStates())
    );
    assert.equal(res.ok, true);
    const audit = getState().auditLogs;
    const entry = audit.find((a) => a.message.includes('smart_home ha_service'));
    assert.ok(entry, 'ha_service audit entry exists');
    assert.match(entry.message, /light\.turn_on/);
    assert.match(entry.message, /light\.nappali/);
    assert.equal(entry.metadata?.entityId, 'light.nappali');
    assert.ok(!JSON.stringify(audit).includes(HA_TOKEN), 'token never in audit log');
  });
});

test('deterministic entity list and single entity answers use real HA data', async () => {
  await inTempDir(async () => {
    configureHa();
    const fetchImpl = mockFetch(mockStates(55));

    const list = await runDeterministicToolIntent(
      'Listázd a Home Assistant entitásokat típusonként, entity_id-val, be van állítva?',
      new Date(),
      [],
      { fetchImpl }
    );
    assert.ok(list);
    assert.equal(list.intent, 'home_assistant_entities');
    assert.equal(list.toolName, 'smart_home');
    assert.equal(list.ok, true);
    assert.match(list.text, /összesen 55 entitás/);
    assert.match(list.text, /sensor 52/);
    assert.doesNotMatch(list.text, /Hova írjam|Beállítások →/);

    const single = await runDeterministicToolIntent(
      'Mi a sensor.backup_backup_manager_state állapota?',
      new Date(),
      [],
      { fetchImpl }
    );
    assert.ok(single);
    assert.equal(single.intent, 'home_assistant_entity');
    assert.match(single.text, /sensor\.backup_backup_manager_state \(Backup state\): idle/);

    const missing = await runDeterministicToolIntent(
      'Mi a sensor.nem_letezo_teszt_entitas_xyz állapota?',
      new Date(),
      [],
      { fetchImpl }
    );
    assert.ok(missing);
    assert.equal(missing.ok, false);
    assert.match(missing.text, /nem található a Home Assistant 55 entitása között/);
    assert.match(missing.text, /nem találok ki/);

    const audit = getState().auditLogs.filter((a) => a.message.includes('smart_home ha_states'));
    assert.ok(audit.length >= 3, 'each deterministic HA query is audited');
    assert.ok(!JSON.stringify(getState().auditLogs).includes(HA_TOKEN));
  });
});

test('unconfigured Home Assistant entity query is honest and audited', async () => {
  await inTempDir(async () => {
    const res = await runDeterministicToolIntent('Listázd a Home Assistant entitásokat');
    assert.ok(res);
    assert.equal(res.ok, false);
    assert.match(res.text, /nem kérdezhetők le/);
    assert.match(res.text, /nem találok ki/);
    const entry = getState().auditLogs.find((a) => a.message.includes('smart_home ha_states'));
    assert.ok(entry);
    assert.match(entry.message, /SIKERTELEN/);
  });
});
