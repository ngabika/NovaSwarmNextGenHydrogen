import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildIntentGuidance,
  buildRefinementPrompt,
  classifyIntent,
  deterministicTranslation,
  fixTranslationOutput,
  formatAuditRecent,
  formatAutomations,
  formatHonestToolError,
  formatPluginsStatus,
  formatSystemStatus,
  isFastPathIntent,
  isOffTopicResponse,
  readAuditChainTail,
  readSystemMetrics,
  repairToolCallJson,
  stripEngineeringFooter,
} from '../server/agents/intentResponse';
import { executeAgentTool, parseAllToolCallsFromResponse } from '../server/agents/tools';
import { getState, resetInMemoryStateForTests, updateState } from '../server/state/store';

function withTempEnv(fn: () => Promise<void> | void): Promise<void> | void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-f-'));
  const prevCwd = process.cwd();
  process.chdir(tmpDir);
  resetInMemoryStateForTests();
  const cleanup = () => {
    process.chdir(prevCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };
  try {
    const out = fn();
    if (out && typeof (out as Promise<void>).then === 'function') {
      return (out as Promise<void>).finally(cleanup);
    }
    cleanup();
    return undefined;
  } catch (err) {
    cleanup();
    throw err;
  }
}

/* Fix 9: footer only on code-changing engineering answers */
test('9: footer stripped for translation/weather/email/tippmix, kept for code fix', () => {
  const withFooter = 'Csütörtök\nMódosított fájlok: nincs\nTeszteredmény: OK';
  assert.equal(stripEngineeringFooter(withFooter, 'Fordítsd le: Thursday'), 'Csütörtök');
  assert.equal(
    stripEngineeringFooter(
      'Napok: +6 fok.\nMódosított fájlok: nincs\nTeszteredmény: OK',
      'Milyen az időjárás Újpesten?'
    ),
    'Napok: +6 fok.'
  );
  assert.equal(
    stripEngineeringFooter(
      'Szelvény kész.\n- Módosított fájlok: nincs\n- Teszteredmény: OK',
      'Tippmix szelvényt kérek'
    ),
    'Szelvény kész.'
  );
  const eng = 'Javítva.\nMódosított fájlok: engine.ts\nTeszteredmény: 12/12 zöld';
  assert.equal(
    stripEngineeringFooter(eng, 'Javítsd a hibát az engine.ts kódban és futtasd a teszteket'),
    eng
  );
  // Code explanation without change: footer with no content still stripped
  assert.equal(
    stripEngineeringFooter(
      'A függvény X-et csinál.\nMódosított fájlok: nincs\nTeszteredmény: OK',
      'Mit csinál ez a kód?'
    ),
    'A függvény X-et csinál.'
  );
});

/* Fix 10: refinement keeps context, off-topic detected */
test('10: refinement prompt preserves original question; off-topic reply detected', () => {
  const prompt = buildRefinementPrompt({
    originalPrompt: 'Adj Árukereső tippeket a termékoldalhoz röviden',
    previousReply: 'Szeretnél dokumentum-összefoglalást?',
  });
  assert.ok(prompt.includes('Árukereső'));
  assert.ok(prompt.includes('MARADJ EBBEN A KONTEXTUSBAN'));
  assert.equal(
    isOffTopicResponse(
      'Szeretnél dokumentum-összefoglalást készítsek?',
      'Adj Árukereső tippeket a termékoldalhoz'
    ),
    true
  );
  assert.equal(
    isOffTopicResponse(
      'Árukereső tipp: pontos GTIN és jó kategória.',
      'Adj Árukereső tippeket a termékoldalhoz'
    ),
    false
  );
  assert.equal(isOffTopicResponse('', 'Bármi kérdés itt'), true);
});

/* Fix 23: intent disambiguation */
test('23: stretching is not a reminder; email write vs search; marketplace; sample vs status', () => {
  assert.equal(classifyIntent('Nyújtás futás után'), 'health_topic');
  assert.equal(classifyIntent('Emlékeztess holnap 7:00-kor nyújtásra'), 'reminder');
  assert.equal(
    classifyIntent('Email: árajánlatot kérek / találkozó visszaigazolása'),
    'email_write'
  );
  assert.equal(classifyIntent('Írj egy emailt a találkozó visszaigazolásáról'), 'email_write');
  assert.equal(classifyIntent('Nézd meg az olvasatlan emailjeimet'), 'email_search');
  assert.equal(classifyIntent('Jött email az Allianz-tól?'), 'email_search');
  assert.equal(classifyIntent('Marketplace hirdetést keresek biciklire'), 'marketplace_general');
  assert.equal(classifyIntent('AWS Marketplace előfizetésem állapota'), 'marketplace_aws');
  assert.equal(classifyIntent('Reggeli összefoglaló minta'), 'sample');
  assert.equal(classifyIntent('Pi állapot'), 'system_status');
  assert.ok(
    buildIntentGuidance('Reggeli összefoglaló minta').includes('Minta — kitalált adatokkal')
  );
  assert.ok(buildIntentGuidance('Nyújtás futás után').includes('NEM emlékeztető'));
});

test('23: system status uses real measurement, unmeasurable stated honestly', () => {
  const m = readSystemMetrics();
  assert.ok(m.ramTotalMb > 0 && m.cpuCores >= 1 && m.uptimeHours >= 0);
  const text = formatSystemStatus({
    ...m,
    temperatureC: null,
    diskTotalGb: null,
    diskFreeGb: null,
  });
  assert.ok(text.includes('valós mérés'));
  assert.ok(text.includes('nem mérhető'));
  assert.ok(!text.includes('58,7'));
});

/* Fix 24: translation */
test('24: Thursday=csütörtök, reggelre kész != breakfast, only translation', () => {
  assert.equal(deterministicTranslation('Fordítsd le magyarra: Thursday'), 'csütörtök');
  assert.equal(deterministicTranslation('Fordítsd le angolra: csütörtök'), 'Thursday');
  assert.equal(
    deterministicTranslation('Fordítsd le angolra: „Reggelre kész promptot kérek"'),
    "I'd like a prompt ready by morning."
  );
  assert.equal(fixTranslationOutput('keddreggel', 'Fordítsd le: Thursday'), 'csütörtök');
  assert.equal(
    fixTranslationOutput(
      'I want a prompt ready for breakfast',
      'Fordítsd le angolra: Reggelre kész promptot kérek'
    ),
    'I want a prompt ready by morning'
  );
  assert.equal(
    fixTranslationOutput(
      'Fordítás: Thursday\nMódosított fájlok: nincs\nTeszteredmény: OK',
      'Fordítsd le angolra: csütörtök'
    ),
    'Thursday'
  );
  // Unknown sentence: no deterministic guess
  assert.equal(deterministicTranslation('Fordítsd le angolra: „A kutya ugat a kertben"'), null);
});

/* Fix 26a-b: tool-call repair + honest timeout/error */
test('26: malformed tool calls repaired; timeout/403 honest, no raw payload', () => {
  const repaired = repairToolCallJson("{name: 'system_status', args: {},}");
  assert.deepEqual(repaired, { name: 'system_status', args: {} });
  assert.deepEqual(repairToolCallJson('{"tool":"weather","parameters":{"location":"Újpest"}}'), {
    name: 'weather',
    args: { location: 'Újpest' },
  });
  const calls = parseAllToolCallsFromResponse(
    "<tool_call>{name: 'budget_status', args: {},}</tool_call>"
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'budget_status');

  const timeout = formatHonestToolError('deep_research', 'Error: timeout after 240000ms {"raw":1}');
  assert.ok(timeout.includes('időtúllépés'));
  assert.ok(!timeout.includes('{"raw"'));
  const forbidden = formatHonestToolError(
    'mcp_call',
    'Google API 403 {"error":{"message":"insufficient scope","token":"secret123"}}'
  );
  assert.ok(forbidden.includes('újraengedélyezés'));
  assert.ok(!forbidden.includes('secret123'));
});

/* Fix 27: audit / automations / plugins */
test('27: audit recent redacts secrets, chain tail read, automations own-only, plugins honest', () => {
  const audit = formatAuditRecent([
    { timestamp: '2026-12-14T10:00:00Z', type: 'action', message: 'token=abc123xyz lefutott' },
  ]);
  assert.ok(audit.includes('utolsó 1 bejegyzés'));
  assert.ok(!audit.includes('abc123xyz'));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-audit-'));
  const chain = path.join(tmp, 'audit-chain.jsonl');
  fs.writeFileSync(
    chain,
    [1, 2, 3]
      .map((i) =>
        JSON.stringify({
          kind: 'entry',
          entry: { timestamp: `2026-12-14T10:0${i}:00Z`, type: 'action', message: `esemény ${i}` },
        })
      )
      .join('\n') + '\n'
  );
  const tail = readAuditChainTail(chain, 2);
  assert.equal(tail.length, 2);
  assert.equal(tail[1].message, 'esemény 3');
  fs.rmSync(tmp, { recursive: true, force: true });

  assert.ok(formatAutomations([]).includes('systemd timereket nem'));
  const autos = formatAutomations([
    {
      name: 'Reggeli összefoglaló',
      schedule: '07:00',
      enabled: true,
      source: 'NovaSwarm beállítás',
    },
  ]);
  assert.ok(autos.includes('07:00') && !autos.includes('.timer'));

  const plugins = formatPluginsStatus([], 0);
  assert.ok(plugins.includes('0 aktív'));
  assert.ok(plugins.includes('nem hiba'));
});

test('27/23: new tools execute against real state', async () => {
  await withTempEnv(async () => {
    const agent = getState().agents[0];
    updateState((s) => {
      s.cronTasks = [
        {
          id: 'cron-1',
          name: 'Teszt ütemezés',
          cronExpression: '0 7 * * *',
          prompt: 'x',
          targetAgentId: agent.id,
          enabled: true,
          lastRunAt: null,
          lastResult: null,
        },
      ];
      s.platformPlugins = [];
      s.auditLogs = [
        {
          id: 'a1',
          timestamp: '2026-12-14T10:00:00Z',
          type: 'action',
          sourceAgentId: agent.id,
          sourceAgentName: agent.name,
          message: 'valós bejegyzés',
        },
      ] as typeof s.auditLogs;
    });
    for (const toolName of [
      'system_status',
      'audit_log_recent',
      'automations_list',
      'plugins_status',
    ]) {
      const res = await executeAgentTool({ agent, toolName, args: {}, isolationMode: 'main_host' });
      assert.equal(res.step.ok, true, toolName);
      assert.ok(res.observation.length > 10, toolName);
    }
    const audit = await executeAgentTool({
      agent,
      toolName: 'audit_log_recent',
      args: { limit: 5 },
      isolationMode: 'main_host',
    });
    assert.ok(audit.observation.includes('valós bejegyzés'));
    const autos = await executeAgentTool({
      agent,
      toolName: 'automations_list',
      args: {},
      isolationMode: 'main_host',
    });
    assert.ok(autos.observation.includes('Teszt ütemezés'));
    assert.ok(!autos.observation.includes('.timer'));
  });
});

/* Fix 29: fast path + parallel deterministic tools perf */
test('29: fast-path intents skip LLM/delegation; parallel tools are fast', async () => {
  assert.equal(isFastPathIntent('Pi állapot'), true);
  assert.equal(isFastPathIntent('Audit log utolsó bejegyzések'), true);
  assert.equal(isFastPathIntent('Milyen automatizmusok vannak?'), true);
  assert.equal(isFastPathIntent('Plugin állapot'), true);
  assert.equal(isFastPathIntent('Mennyi a napi költségkeret?'), true);
  assert.equal(isFastPathIntent('Fordítsd le: Thursday'), true);
  assert.equal(isFastPathIntent('Írj egy verset a Holdról és elemezd hosszan'), false);

  await withTempEnv(async () => {
    const agent = getState().agents[0];
    const started = Date.now();
    const results = await Promise.all(
      [
        'system_status',
        'audit_log_recent',
        'automations_list',
        'plugins_status',
        'budget_status',
      ].map((toolName) =>
        executeAgentTool({ agent, toolName, args: {}, isolationMode: 'main_host' })
      )
    );
    const elapsed = Date.now() - started;
    assert.ok(results.every((r) => r.step.ok));
    // Deterministic parallel batch must be far below the 5s simple-answer goal.
    assert.ok(elapsed < 2000, `parallel deterministic tools took ${elapsed}ms`);
  });
});

test('Intensive 2026-12-18: audit explanation is not audit log listing', () => {
  assert.notEqual(
    classifyIntent('Magyarázd el röviden, mi az a hash-láncolt audit napló, és miért jó.'),
    'audit_log'
  );
  assert.equal(classifyIntent('Audit log utolsó bejegyzések'), 'audit_log');
});
