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
  formatIntegrationStatus,
  integrationStatusLines,
  ttsStatusLine,
} from '../server/integrations/integrationStatus';
import { resetInMemoryStateForTests, updateState } from '../server/state/store';

function inTempDir(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-int-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  updateState((st) => {
    st.settings.enabledExtensions = ['home-assistant', 'router', 'email', 'calendar'];
  });
  return fn().finally(() => process.chdir(prev));
}

test('integration status intents are deterministic', () => {
  assert.equal(
    classifyDeterministicToolIntent('Mi az integrációk állapota?'),
    'integration_status'
  );
  assert.equal(
    classifyDeterministicToolIntent('Home Assistant állapota? be van állítva?'),
    'integration_status'
  );
  assert.equal(classifyDeterministicToolIntent('Router adapter állapota?'), 'integration_status');
  assert.equal(
    classifyDeterministicToolIntent('Kép-generálás állapota, kvóta?'),
    'integration_status'
  );
  assert.equal(
    classifyDeterministicToolIntent('TTS állapota, működik a felolvasás?'),
    'integration_status'
  );
  assert.equal(
    classifyDeterministicToolIntent('Google újraengedélyezés kell? mi az állapota?'),
    'integration_status'
  );
  assert.equal(classifyDeterministicToolIntent('Keresd meg a CV-t a Drive-on'), 'drive_search');
});

test('unconfigured integrations report honestly, without secrets', async () => {
  await inTempDir(async () => {
    const lines = integrationStatusLines();
    const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
    assert.equal(byId.home_assistant.configured, false);
    assert.match(byId.home_assistant.text, /nincs beállítva/);
    assert.equal(byId.router.configured, false);
    assert.match(byId.router.text, /nincs beállítva/);
    assert.equal(byId.gemini_image.configured, false);
    assert.match(byId.gemini_image.text, /nincs aktív Gemini/);
    assert.match(byId.google.text, /Google:/);
    const all = formatIntegrationStatus();
    assert.doesNotMatch(all, /token.*[A-Za-z0-9_-]{20,}/i);
    const res = await runDeterministicToolIntent('Home Assistant állapota?');
    assert.ok(res);
    assert.match(res.text, /Home Assistant: nincs beállítva/);
  });
});

test('TTS status reflects binary presence honestly', () => {
  const none = ttsStatusLine(() => false);
  assert.equal(none.configured, false);
  assert.match(none.text, /sem Piper, sem espeak-ng/);
  const espeakOnly = ttsStatusLine((bin) => bin === 'espeak-ng');
  assert.equal(espeakOnly.configured, true);
  assert.match(espeakOnly.text, /espeak-ng/);
  assert.match(espeakOnly.text, /Piper nincs telepítve/);
});

test('drive search without Google token is honest, invents no files', async () => {
  await inTempDir(async () => {
    const res = await runDeterministicToolIntent('Keresd meg a CV-t a Drive-on');
    assert.ok(res);
    assert.equal(res.intent, 'drive_search');
    assert.equal(res.ok, false);
    assert.doesNotMatch(res.text, /\.pdf/i);
  });
});

test('integration setup questions point to the NovaSwarm WebUI (v0.4.2)', async () => {
  const cases: Array<[string, string[]]> = [
    // Gábor's exact Telegram messages, 2026-12-15 22:43.
    ['Hova írjam be a Home assistant ip-jét, és kulcsát?', []],
    [
      'De ahhoz hova írjam hogy te rá tudj csatlakozni :)',
      ['Hova írjam be a Home assistant ip-jét, és kulcsát?'],
    ],
    ['hova irjam a home assistant tokent?', []],
    ['HOME ASSISTANT: hol adjam meg a címet és a kulcsot?', []],
    ['Router beállítás: hova írjam a jelszót, hogy csatlakozni tudj?', []],
    ['Hol adjam meg a MikroTik felhasználónevét?', []],
    ['Google újraengedélyezés hol van?', []],
    ['Hova írjam a Gemini kulcsot?', []],
    ['Piper TTS beállítás hol van?', []],
  ];
  for (const [question, context] of cases) {
    assert.equal(classifyDeterministicToolIntent(question, context), 'integration_setup', question);
  }
  // Status questions stay status answers.
  assert.equal(
    classifyDeterministicToolIntent('Home Assistant állapota? be van állítva?'),
    'integration_status'
  );

  await inTempDir(async () => {
    const ha = await runDeterministicToolIntent(
      'Hova írjam be a Home assistant ip-jét, és kulcsát?'
    );
    assert.ok(ha);
    assert.match(ha.text, /tudok csatlakozni a Home Assistantodhoz/);
    assert.match(ha.text, /Rendszer → Beállítások → „Hang, Telegram és integrációk" csoport/);
    assert.match(ha.text, /Home Assistant URL & Token/);
    assert.match(ha.text, /vaultba/);
    assert.match(ha.text, /chatbe\/Telegramra ne írd/);
    assert.match(ha.text, /Jelenlegi állapot: Home Assistant: nincs beállítva/);
    assert.doesNotMatch(ha.text, /nem tudok csatlakozni|nem tud csatlakozni/);

    const followUp = await runDeterministicToolIntent(
      'De ahhoz hova írjam hogy te rá tudj csatlakozni :)',
      new Date(),
      ['Hova írjam be a Home assistant ip-jét, és kulcsát?']
    );
    assert.ok(followUp);
    assert.match(followUp.text, /Home Assistant URL & Token/);
    assert.doesNotMatch(followUp.text, /nem tudok csatlakozni/);

    const router = await runDeterministicToolIntent('Router beállítás: hova írjam a jelszót?');
    assert.ok(router);
    assert.match(router.text, /Router-adapter \(csak LAN\)/);
    assert.match(router.text, /Telekom Sagemcom/);
    assert.match(router.text, /autonóm módon módosítom/);
    assert.match(router.text, /vaultba/);

    const google = await runDeterministicToolIntent('Google újraengedélyezés hol van?');
    assert.ok(google);
    assert.match(google.text, /Szolgáltatók és költségek → MCP & Skillek/);
    assert.match(google.text, /Újraengedélyezés \(Google OAuth2\)/);

    const gemini = await runDeterministicToolIntent('Hova írjam a Gemini kulcsot?');
    assert.ok(gemini);
    assert.match(gemini.text, /Szolgáltatók és költségek képernyő/);
    assert.match(gemini.text, /chatbe\/Telegramra ne írd/);

    const tts = await runDeterministicToolIntent('Piper TTS beállítás hol van?');
    assert.ok(tts);
    assert.match(tts.text, /Piper Neurális TTS Parancs \/ Útvonal/);
  });
});
