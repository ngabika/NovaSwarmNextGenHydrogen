import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runDeterministicToolIntent } from '../server/agents/deterministicTools';
import {
  extensionNotInstalledAnswer,
  isExtensionEnabled,
  listCoreExtensions,
  normalizeEnabledExtensions,
} from '../server/core/extensions';
import { migrateStateNonDestructive } from '../server/state/stateMigration';
import { createInitialState, resetInMemoryStateForTests, updateState } from '../server/state/store';
import { validateSettingsPatch } from '../server/routes/settingsPatch';

test('core defaults: no legacy extension enabled, $50 daily cap, hu language', () => {
  const s = createInitialState();
  assert.deepEqual(s.settings.enabledExtensions, []);
  assert.equal(s.settings.dailyCostLimitUsd, 50);
  assert.equal(s.settings.language, 'hu');
  assert.equal(
    listCoreExtensions(s.settings).every((e) => !e.enabled),
    true
  );
  assert.deepEqual(normalizeEnabledExtensions(['email', 'bogus', 'email']), ['email']);
});

test('missing extensions answer honestly in chat, enabled dreaming gives real status', async () => {
  const s = createInitialState();
  s.settings.dailySpendUsd = 1.25;
  resetInMemoryStateForTests(s);
  for (const q of [
    'Kérek egy Tippmix szelvényt',
    'Milyen fontos levelek érkeztek ma?',
    'Mi van holnap a naptáramban?',
    'Listázd a Home Assistant entitásokat',
    'Router adapter állapota?',
    'Mi az álmodozás állapota?',
  ]) {
    const out = await runDeterministicToolIntent(q);
    assert.equal(out?.intent, 'extension_missing', q);
    assert.match(out!.text, /nincs telepítve/);
  }
  const core = await runDeterministicToolIntent(
    'Mi az alaprendszer állapota és milyen bővítmények vannak?'
  );
  assert.equal(core?.intent, 'core_status');
  assert.match(core!.text, /Mai költés: \$1\.25 \/ napi keret \$50\.00/);
  assert.match(core!.text, /Álmodozás: ki/);
  s.settings.enabledExtensions = ['dreaming'];
  const dream = await runDeterministicToolIntent('Mi az álmodozás állapota?');
  assert.equal(dream?.toolName, 'dreaming_status');
  assert.match(dream!.text, /ütemezés 03:00 Europe\/Budapest/);
  assert.match(dream!.text, /Top-3/);
});

test('migration preserves memories/settings, drops unknown extensions', () => {
  const old = createInitialState();
  old.settings.enabledExtensions = ['email', 'unknown-extension'];
  old.settings.dailyCostLimitUsd = 50;
  old.memories = [
    {
      id: 'm1',
      content: 'kódszó: TESZT-070',
      entity: 'teszt',
      tags: [],
      importanceScore: 1,
      createdAt: new Date().toISOString(),
    } as never,
  ];
  const migrated = migrateStateNonDestructive(old);
  assert.deepEqual(migrated.settings.enabledExtensions, ['email']);
  assert.equal(migrated.memories.length, 1);
  assert.equal(isExtensionEnabled(migrated.settings, 'email'), true);
  assert.equal(isExtensionEnabled(migrated.settings, 'router'), false);
  assert.match(extensionNotInstalledAnswer('router'), /Router bővítmény nincs telepítve/);
});

test('settings patch rejects unknown extension ids', () => {
  const s = createInitialState();
  assert.deepEqual(
    validateSettingsPatch({ enabledExtensions: ['email'] }, s.settings).invalidKeys,
    []
  );
  assert.deepEqual(
    validateSettingsPatch({ enabledExtensions: ['bogus'] }, s.settings).invalidKeys,
    ['enabledExtensions']
  );
});

test('version is semver and healthz exposes it', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  const server = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
  assert.match(server, /app\.get\('\/healthz'.*version: APP_VERSION/s);
});

test('0.7.0: rejected/disabled skill and disabled MCP cannot execute', async () => {
  const { executeSkillInSandbox } = await import('../server/skills/loader');
  const { listMcpTools, callMcpTool, testMcpConnection } = await import('../server/mcp/manager');
  updateState((s) => {
    s.skills.push({
      id: 'skill-rejected-core',
      name: 'Rejected core skill',
      description: 'test',
      filePath: 'skills/rejected.js',
      code: 'function run(){ return 1; }',
      createdByAgentId: 'test',
      status: 'rejected',
      sandboxReport: 'rejected',
      createdAt: new Date().toISOString(),
      version: 1,
      enabled: true,
    } as never);
    const google = s.mcpServers.find((m) => m.id === 'mcp-google-workspace');
    if (google) google.enabled = false;
  });
  assert.throws(() => executeSkillInSandbox('skill-rejected-core'), /nincs jóváhagyva/);
  await assert.rejects(() => listMcpTools('mcp-google-workspace'), /ki van kapcsolva/);
  await assert.rejects(
    () => callMcpTool('mcp-google-workspace', 'search_messages', {}),
    /ki van kapcsolva/
  );
  await assert.rejects(() => testMcpConnection('mcp-google-workspace'), /ki van kapcsolva/);
  updateState((s) => {
    s.skills = s.skills.filter((sk) => sk.id !== 'skill-rejected-core');
    const google = s.mcpServers.find((m) => m.id === 'mcp-google-workspace');
    if (google) google.enabled = true;
  });
});
