import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  classifyStatusRequest,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import { getState, resetInMemoryStateForTests, updateState } from '../server/state/store';

// 90-round test: combined status (version+memory+spend) in es/it/pt/ru/
// zh/ja/ar fell through to the LLM, which invented version 0.5.1 / 9
// memories. Every language must answer deterministically, in its own
// language, with the real values.
const PROMPTS: Array<[string, string, RegExp]> = [
  ['hu', 'Zárd le a tesztet: verzió, költés, memória darabszám egy válaszban.', /verzió: 0\.7\.2/],
  ['en', "What version are you running, how many memories and today's spend?", /version: 0\.7\.2/],
  ['de', 'Welche Version läuft, wie viele Erinnerungen und heutige Ausgaben?', /Version: 0\.7\.2/],
  [
    'es',
    '¿Qué versión tienes, cuántos recuerdos y cuánto gasto hoy?',
    /Versión de NovaSwarm: 0\.7\.2/,
  ],
  [
    'fr',
    'Quelle version, combien de souvenirs et dépenses du jour ?',
    /Version de NovaSwarm : 0\.7\.2/,
  ],
  ['it', 'Quale versione, quanti ricordi e spesa di oggi?', /Versione di NovaSwarm: 0\.7\.2/],
  ['pt', 'Qual a versão, quantas memórias e gasto de hoje?', /Versão do NovaSwarm: 0\.7\.2/],
  ['ru', 'Какая версия, сколько воспоминаний и расходы за сегодня?', /Версия NovaSwarm: 0\.7\.2/],
  ['zh', '你是什么版本，有多少条记忆，今天花费多少？', /版本：0\.7\.2/],
  ['ja', 'どのバージョンで、記憶はいくつ、今日の支出は？', /バージョン：0\.7\.2/],
  ['ar', 'ما هو الإصدار، كم عدد الذكريات، وكم إنفاق اليوم؟', /إصدار NovaSwarm: 0\.7\.2/],
];

test('90-round: status question classifies in all 11 languages', () => {
  for (const [lang, prompt] of PROMPTS) {
    assert.equal(classifyDeterministicToolIntent(prompt), 'version', prompt);
    assert.equal(classifyStatusRequest(prompt)?.lang, lang, prompt);
  }
  // Single-component asks keep their dedicated intents.
  assert.equal(classifyDeterministicToolIntent('Hány memória bejegyzésed van?'), 'memory_count');
  assert.equal(classifyDeterministicToolIntent('Mennyi a mai költésed?'), 'budget');
});

test('90-round: status answer carries real version/memory/spend in question language', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-status-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  try {
    updateState((s) => {
      s.settings.dailySpendUsd = 4.5;
      s.settings.dailyCostLimitUsd = 50;
    });
    const memoryCount = (getState().memories || []).length;
    for (const [, prompt, versionRe] of PROMPTS) {
      const out = await runDeterministicToolIntent(prompt);
      assert.equal(out?.ok, true, prompt);
      assert.match(out?.text || '', versionRe, prompt);
      assert.ok(out?.text.includes(String(memoryCount)), `${prompt} -> ${out?.text}`);
      assert.match(out?.text || '', /\$4\.50/, prompt);
      assert.match(out?.text || '', /\$50\.00/, prompt);
      assert.doesNotMatch(out?.text || '', /0\.5\.1/, prompt);
    }
  } finally {
    process.chdir(prev);
  }
});
