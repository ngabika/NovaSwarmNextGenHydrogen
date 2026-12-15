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
import { resetInMemoryStateForTests } from '../server/state/store';

function inTempDir(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-int-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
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
