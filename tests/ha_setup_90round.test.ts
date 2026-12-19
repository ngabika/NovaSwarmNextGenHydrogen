import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  classifyIntegrationSetupTopic,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import {
  formatHomeAssistantCounts,
  type HomeAssistantState,
} from '../server/integrations/homeAssistant';
import { createInitialState, resetInMemoryStateForTests } from '../server/state/store';

// 90-round test: free-form HA count fell to the LLM / dumped 80 entities
// with names; Bedrock key guidance pointed at the Telegram token field;
// backup password / morning brief / daily spend locations were invented.
function states(sensor: number, sw: number, light: number): HomeAssistantState[] {
  const mk = (domain: string, n: number): HomeAssistantState[] =>
    Array.from({ length: n }, (_, i) => ({
      entity_id: `${domain}.teszt_${i}`,
      state: 'on',
      attributes: { friendly_name: `Személyes Név ${i}` },
    }));
  return [...mk('sensor', sensor), ...mk('switch', sw), ...mk('light', light)];
}

test('90-round: HA count is counts only, sensor/switch/light named even at 0', () => {
  const text = formatHomeAssistantCounts(states(183, 1, 0));
  assert.match(text, /összesen 184 entitás/);
  assert.match(text, /sensor 183, switch 1, light 0/);
  assert.doesNotMatch(text, /Személyes Név/);
  assert.doesNotMatch(text, /sensor\.teszt_/);
  for (const prompt of [
    'Hány szenzor, kapcsoló és lámpa van a Home Assistantban?',
    'Mennyi entitás van típusonként a Home Assistantban?',
    'Home Assistant: hány eszköz van összesen?',
  ]) {
    assert.equal(classifyDeterministicToolIntent(prompt), 'home_assistant_entities', prompt);
  }
});

test('90-round: Bedrock key guidance is the key pool, not Telegram token', async () => {
  const state = createInitialState();
  state.settings.enabledExtensions = ['router', 'home-assistant'];
  resetInMemoryStateForTests(state);
  assert.equal(classifyIntegrationSetupTopic('Hova írjam be a Bedrock kulcsot?'), 'bedrock');
  assert.equal(classifyIntegrationSetupTopic('Hova írjam a Sagemcom router jelszavát?'), 'router');
  const out = await runDeterministicToolIntent('Hova írjam be a Bedrock kulcsot?');
  assert.match(out?.text || '', /Kulcs-Pool/);
  assert.match(out?.text || '', /Amazon Bedrock \(AWS\)/);
  assert.match(out?.text || '', /Nem a Telegram Bot Token mezőbe/);
  const router = await runDeterministicToolIntent('Hova írjam a Sagemcom router jelszavát?');
  assert.match(router?.text || '', /Telekom Sagemcom/);
  assert.match(router?.text || '', /írási engedély/);
  assert.match(router?.text || '', /módosítom is/);
});

test('90-round: backup password / morning brief / daily spend real locations', async () => {
  const backup = await runDeterministicToolIntent('Hol állítom be a backup jelszót?');
  assert.equal(backup?.intent, 'ui_guide');
  assert.match(backup?.text || '', /Titkosítási jelszó \(Vaultban tárolva\)/);
  assert.match(backup?.text || '', /Okos funkciók, biztonsági mentés és szenzorok/);
  const morning = await runDeterministicToolIntent('Hol kapcsolom ki a reggeli összefoglalót?');
  assert.match(morning?.text || '', /Mit csinált az éjjel” jelentés és Telegram brief/);
  const spend = await runDeterministicToolIntent('Hol látom a napi költést?');
  assert.match(spend?.text || '', /Szolgáltatók és költségek/);
  assert.match(spend?.text || '', /Napi költés/);
});
