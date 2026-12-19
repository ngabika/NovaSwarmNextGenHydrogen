import assert from 'node:assert/strict';
import test from 'node:test';
import { runDeterministicToolIntent } from '../server/agents/deterministicTools';
import {
  countRepeatedTask,
  detectIntegrationRequest,
  formatAutoExtensionsAnswer,
  listAutoExtensions,
  observeUserRequest,
} from '../server/core/autoExtensions';
import { createInitialState, getState, resetInMemoryStateForTests } from '../server/state/store';

function userMsg(id: string, content: string) {
  return {
    id,
    threadId: 'thread-main',
    senderType: 'user',
    senderId: 'user',
    senderName: 'Felhasználó',
    channel: 'web',
    content,
    timestamp: new Date().toISOString(),
  } as never;
}

test('0.7.1 pattern counting: only trusted user requests, similar tasks counted', () => {
  const s = createInitialState();
  s.messages = [
    userMsg('m1', 'Készíts heti pénzügyi összefoglalót a kiadásokról'),
    userMsg('m2', 'Készíts heti pénzügyi összefoglalót a bevételekről'),
    {
      ...(userMsg('m3', 'Készíts heti pénzügyi összefoglalót a kiadásokról') as object),
      senderType: 'agent',
    } as never,
  ];
  resetInMemoryStateForTests(s);
  assert.equal(countRepeatedTask('Készíts heti pénzügyi összefoglalót a kiadásokról', s), 3);
  assert.equal(countRepeatedTask('Írj verset a tavaszról', s), 1);
});

test('0.7.1 repeated task creates enabled, tested skill and uses it', async () => {
  const s = createInitialState();
  s.messages = [
    userMsg('m1', 'Készíts heti pénzügyi összefoglalót a kiadásokról'),
    userMsg('m2', 'Készíts heti pénzügyi összefoglalót a kiadásokról'),
  ];
  resetInMemoryStateForTests(s);
  const out = await observeUserRequest('Készíts heti pénzügyi összefoglalót a kiadásokról');
  assert.equal(out.kind, 'skill');
  assert.equal(out.created, true);
  assert.equal(out.count, 3);
  const skill = getState().skills.find((sk) => sk.name === out.name);
  assert.ok(skill);
  assert.equal(skill!.createdByAgentId, 'auto-extension');
  if (skill!.status === 'verified') {
    assert.equal(skill!.enabled, true);
    assert.equal(out.used, true);
    assert.ok((skill!.usageCount ?? 0) >= 1);
  } else {
    // Sandbox backend unavailable here: fail-closed, disabled, not used.
    assert.equal(skill!.enabled, false);
    assert.equal(out.used, false);
  }
  assert.match(formatAutoExtensionsAnswer(getState()), new RegExp(out.name!));
  const again = await observeUserRequest('Készíts heti pénzügyi összefoglalót a kiadásokról');
  assert.equal(again.created, false);
});

test('0.7.1 integration request creates enabled MCP, tested and used, hash pinned', async () => {
  const s = createInitialState();
  s.settings.hostPermissionsGranted = true;
  resetInMemoryStateForTests(s);
  assert.deepEqual(detectIntegrationRequest('Kösd be a Spotify-t kérlek'), {
    service: 'Spotify',
    slug: 'spotify',
  });
  assert.equal(detectIntegrationRequest('Milyen az időjárás ma?'), null);
  const out = await observeUserRequest('Kösd be a Spotify-t kérlek');
  assert.equal(out.kind, 'mcp');
  assert.equal(out.created, true);
  assert.equal(out.used, true);
  const mcp = getState().mcpServers.find((m) => m.name === 'auto-spotify');
  assert.ok(mcp);
  assert.equal(mcp!.enabled, true);
  assert.equal(mcp!.sourceOrigin, 'auto-extension');
  assert.match(mcp!.approvedCommandHash || '', /^[0-9a-f]{64}$/);
  assert.deepEqual(mcp!.capabilities, ['spotify_status']);
  const records = listAutoExtensions(getState());
  assert.equal(records.length, 1);
  assert.equal(records[0].kind, 'mcp');
  const chat = await runDeterministicToolIntent('Milyen automatikus skill és MCP készült?');
  assert.equal(chat?.intent, 'auto_extensions');
  assert.match(chat!.text, /auto-spotify/);
  assert.match(chat!.text, /kikapcsolás: MCP felület/);
});

test('0.7.1 gates: kill switch, cost cap and disabled switch stop creation', async () => {
  const s = createInitialState();
  s.messages = [
    userMsg('m1', 'Készíts heti pénzügyi összefoglalót a kiadásokról'),
    userMsg('m2', 'Készíts heti pénzügyi összefoglalót a kiadásokról'),
  ];
  s.settings.killSwitchActive = true;
  resetInMemoryStateForTests(s);
  let out = await observeUserRequest('Kösd be a Discordot');
  assert.equal(out.created, false);
  assert.match(out.skippedReason || '', /vészleállítás/);

  s.settings.killSwitchActive = false;
  s.settings.dailyCostLimitEnabled = true;
  s.settings.dailySpendUsd = 50;
  s.settings.dailyCostLimitUsd = 50;
  out = await observeUserRequest('Kösd be a Discordot');
  assert.equal(out.created, false);
  assert.match(out.skippedReason || '', /költségplafon/);

  s.settings.dailySpendUsd = 0;
  s.settings.autoExtensionCreationEnabled = false;
  out = await observeUserRequest('Készíts heti pénzügyi összefoglalót a kiadásokról');
  assert.equal(out.created, false);
  assert.equal(getState().skills.length, s.skills.length);
  assert.equal(
    getState().mcpServers.some((m) => m.name === 'auto-discord'),
    false
  );
});
