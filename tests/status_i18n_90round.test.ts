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
const PKG_VERSION = (
  JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version.replaceAll('.', '\\.');
const PROMPTS: Array<[string, string, RegExp]> = [
  [
    'hu',
    'Zárd le a tesztet: verzió, költés, memória darabszám egy válaszban.',
    new RegExp(`verzió: ${PKG_VERSION}`),
  ],
  [
    'en',
    "What version are you running, how many memories and today's spend?",
    new RegExp(`version: ${PKG_VERSION}`),
  ],
  [
    'de',
    'Welche Version läuft, wie viele Erinnerungen und heutige Ausgaben?',
    new RegExp(`Version: ${PKG_VERSION}`),
  ],
  [
    'es',
    '¿Qué versión tienes, cuántos recuerdos y cuánto gasto hoy?',
    new RegExp(`Versión de NovaSwarm: ${PKG_VERSION}`),
  ],
  [
    'fr',
    'Quelle version, combien de souvenirs et dépenses du jour ?',
    new RegExp(`Version de NovaSwarm : ${PKG_VERSION}`),
  ],
  [
    'it',
    'Quale versione, quanti ricordi e spesa di oggi?',
    new RegExp(`Versione di NovaSwarm: ${PKG_VERSION}`),
  ],
  [
    'pt',
    'Qual a versão, quantas memórias e gasto de hoje?',
    new RegExp(`Versão do NovaSwarm: ${PKG_VERSION}`),
  ],
  [
    'ru',
    'Какая версия, сколько воспоминаний и расходы за сегодня?',
    new RegExp(`Версия NovaSwarm: ${PKG_VERSION}`),
  ],
  ['zh', '你是什么版本，有多少条记忆，今天花费多少？', new RegExp(`版本：${PKG_VERSION}`)],
  [
    'ja',
    'どのバージョンで、記憶はいくつ、今日の支出は？',
    new RegExp(`バージョン：${PKG_VERSION}`),
  ],
  [
    'ar',
    'ما هو الإصدار، كم عدد الذكريات، وكم إنفاق اليوم؟',
    new RegExp(`إصدار NovaSwarm: ${PKG_VERSION}`),
  ],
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
