import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import type { HomeAssistantState } from '../server/integrations/ecosystem';
import { resetInMemoryStateForTests, setNamedSecret, updateState } from '../server/state/store';

const states: HomeAssistantState[] = [
  { entity_id: 'person.nagy_gabor', state: 'home', attributes: { friendly_name: 'Gábor' } },
  { entity_id: 'zone.home', state: '1' },
  {
    entity_id: 'sensor.backup_backup_manager_state',
    state: 'idle',
    attributes: { friendly_name: 'Backup state' },
  },
  {
    entity_id: 'sensor.backup_last_successful_automatic_backup',
    state: '2026-12-19T02:12:40+00:00',
  },
  { entity_id: 'sensor.extra_1', state: '42' },
];

function mockFetch(): typeof fetch {
  return (async () => ({
    ok: true,
    status: 200,
    json: async () => states,
  })) as unknown as typeof fetch;
}

test('named HA entity state ask does not dump the full list (v0.7.3)', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-ha073-'));
  const prev = process.cwd();
  process.chdir(tmp);
  try {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.settings.enabledExtensions = ['home-assistant'];
      s.settings.homeAssistantUrl = 'http://192.168.1.88:8123';
      s.settings.homeAssistantHasToken = true;
    });
    setNamedSecret('home_assistant_token', 'test-token');
    const q =
      'Milyen állapotban van a person.nagy_gabor és a zone.home entitás? És mikor volt az utolsó sikeres automatikus Home Assistant mentés?';
    assert.equal(classifyDeterministicToolIntent(q), 'home_assistant_entity');
    const out = await runDeterministicToolIntent(q, new Date(), [], { fetchImpl: mockFetch() });
    assert.ok(out);
    assert.match(out.text, /person\.nagy_gabor \(Gábor\): home/);
    assert.match(out.text, /zone\.home: 1/);
    assert.match(out.text, /sensor\.backup_last_successful_automatic_backup: 2026-12-19/);
    assert.doesNotMatch(out.text, /sensor\.extra_1/);
    assert.doesNotMatch(out.text, /összesen 5 entitás/);
    // Explicit list and count asks keep their own intents.
    assert.equal(
      classifyDeterministicToolIntent('Listázd a Home Assistant entitásokat típusonként'),
      'home_assistant_entities'
    );
    assert.equal(
      classifyDeterministicToolIntent('Hány Home Assistant entitás van összesen és típusonként?'),
      'home_assistant_entities'
    );
  } finally {
    process.chdir(prev);
  }
});
