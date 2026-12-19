import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { missingExtensionForIntent } from '../server/agents/coreStatus';
import { buildLiveMorningBrief } from '../server/agents/deterministicCore';
import { runDeterministicToolIntent } from '../server/agents/deterministicTools';
import { executeAgentTool } from '../server/agents/tools';
import { validateSettingsPatch } from '../server/routes/settingsPatch';
import {
  getChangedSecuritySettingsKeys,
  SECURITY_CRITICAL_SETTINGS_KEYS,
} from '../server/security/autonomyProfile';
import {
  createDefaultSettings,
  getState,
  resetInMemoryStateForTests,
  updateState,
} from '../server/state/store';

function inTmp(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-gates074-'));
  const prev = process.cwd();
  process.chdir(tmp);
  return fn().finally(() => process.chdir(prev));
}

test('P5: extension/cost/endpoint/secret keys are security-critical', () => {
  for (const key of [
    'enabledExtensions',
    'autoExtensionCreationEnabled',
    'dreamingEnabled',
    'dailyCostLimitUsd',
    'routerBaseUrl',
    'routerUsername',
    'homeAssistantUrl',
    'homeAssistantToken',
    'routerPassword',
    'telegramToken',
  ]) {
    assert.ok((SECURITY_CRITICAL_SETTINGS_KEYS as readonly string[]).includes(key), key);
  }
  const settings = createDefaultSettings();
  const changed = getChangedSecuritySettingsKeys(
    { enabledExtensions: ['router'], dailyCostLimitUsd: 999, homeAssistantToken: 'x' },
    settings
  );
  assert.deepEqual(changed.sort(), [
    'dailyCostLimitUsd',
    'enabledExtensions',
    'homeAssistantToken',
  ]);
});

test('P11: SPECIAL keys validated (bool/enum/secret) and port/percent ranges', () => {
  const settings = createDefaultSettings();
  assert.deepEqual(
    validateSettingsPatch({ integrationsWriteEnabled: 'yes' }, settings).invalidKeys,
    ['integrationsWriteEnabled']
  );
  assert.deepEqual(
    validateSettingsPatch({ integrationsWriteEnabled: true }, settings).invalidKeys,
    []
  );
  assert.deepEqual(validateSettingsPatch({ familyActiveRole: 'superuser' }, settings).invalidKeys, [
    'familyActiveRole',
  ]);
  assert.deepEqual(validateSettingsPatch({ homeAssistantToken: 123 }, settings).invalidKeys, [
    'homeAssistantToken',
  ]);
  assert.deepEqual(validateSettingsPatch({ mqttBrokerPort: 70000 }, settings).invalidKeys, [
    'mqttBrokerPort',
  ]);
  assert.deepEqual(validateSettingsPatch({ batteryThrottlePercent: 140 }, settings).invalidKeys, [
    'batteryThrottlePercent',
  ]);
  assert.deepEqual(validateSettingsPatch({ mqttBrokerPort: 1883 }, settings).invalidKeys, []);
});

test('P4: self-improve/drive gates, setup guidance ungated, status topic from content', async () => {
  const off = { enabledExtensions: [] as string[] };
  assert.equal(
    missingExtensionForIntent('core_status', 'Hogyan fejleszted magad éjszaka?', [], off),
    'dreaming'
  );
  // Setup guidance never gated, router context cannot hijack HA topic.
  assert.equal(
    missingExtensionForIntent(
      'integration_setup',
      'Hova írjam a Home Assistant IP-jét és kulcsát?',
      ['router beállítás'],
      off
    ),
    null
  );
  assert.equal(
    missingExtensionForIntent('integration_status', 'Mi az integrációk állapota?', ['router'], off),
    null
  );
  await inTmp(async () => {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.settings.enabledExtensions = [];
    });
    const drive = await runDeterministicToolIntent('Keresd meg a CV-t a Drive-on');
    assert.equal(drive?.intent, 'extension_missing');
    const setup = await runDeterministicToolIntent(
      'Hova írjam a Home Assistant IP-jét és kulcsát?',
      new Date(),
      ['A router bővítmény nincs telepítve']
    );
    assert.match(setup!.text, /Home Assistant URL & Token/);
    assert.doesNotMatch(setup!.text, /Router bővítmény nincs telepítve/);
    const status = await runDeterministicToolIntent('Mi az integrációk állapota?');
    assert.doesNotMatch(status!.text, /Router-adapter:/);
    assert.doesNotMatch(status!.text, /Home Assistant: (beállítva|nincs beállítva)/);
  });
});

test('P4: MCP tool name trim/case cannot bypass email gate; morning brief gated', async () => {
  await inTmp(async () => {
    resetInMemoryStateForTests();
    updateState((s) => {
      s.settings.enabledExtensions = ['dreaming'];
    });
    const agent = getState().agents[0];
    const out = await executeAgentTool({
      agent,
      toolName: 'mcp_call',
      args: { mcpId: 'google-workspace', toolName: '  Search_Messages  ', args: {} },
      isolationMode: 'main_host',
    });
    assert.equal(out.step.ok, false);
    assert.match(out.observation, /Email bővítmény nincs telepítve/);
    const brief = await buildLiveMorningBrief(new Date('2026-12-19T06:00:00Z'));
    assert.match(brief, /Naptár bővítmény nincs telepítve/);
    assert.match(brief, /Email bővítmény nincs telepítve/);
  });
});
