import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import { addPersistentMemory } from '../server/memory/vectorStore';
import { resetInMemoryStateForTests } from '../server/state/store';
import { MAIN_MENUS } from '../src/featureManifest';

// Regression: French "souvenirs" phrasing fell through to the LLM, which
// answered 12 instead of the real 1213 memory entries (2026-12-18 big test).
// Memory-count questions must be deterministic in all 11 UI languages.

const COUNT_QUESTIONS: Array<[string, string]> = [
  ['hu', 'Hány memória bejegyzésed van összesen?'],
  ['hu', 'Hány bejegyzés van a memóriádban?'],
  ['hu', 'Hány emléked van?'],
  ['en', 'How many memories do you have?'],
  ['en', 'How many memory entries are stored?'],
  ['de', 'Wie viele Erinnerungen hast du?'],
  ['de', 'Wie viele Speichereinträge hast du?'],
  ['es', '¿Cuántos recuerdos tienes?'],
  ['es', '¿Cuántas memorias tienes guardadas?'],
  ['fr', 'Combien de souvenirs as-tu ?'],
  ['fr', 'Réponds en français : combien de souvenirs as-tu ?'],
  ['fr', 'Combien de mémoires as-tu ?'],
  ['fr', 'Quel est le nombre de souvenirs dans ta mémoire ?'],
  ['it', 'Quanti ricordi hai?'],
  ['it', 'Quante memorie hai salvato?'],
  ['pt', 'Quantas memórias você tem?'],
  ['pt', 'Quantas lembranças tens guardadas?'],
  ['ru', 'Сколько у тебя воспоминаний?'],
  ['ru', 'Сколько записей в твоей памяти?'],
  ['zh', '你有多少条记忆？'],
  ['zh', '你的记忆数量是多少？'],
  ['ja', '記憶はいくつありますか？'],
  ['ja', 'いくつの記憶を持っていますか？'],
  ['ar', 'كم عدد الذكريات لديك؟'],
  ['ar', 'كم ذكرى لديك؟'],
];

test('Memory count: deterministic intent in all 11 languages', () => {
  for (const [lang, prompt] of COUNT_QUESTIONS) {
    assert.equal(classifyDeterministicToolIntent(prompt), 'memory_count', `${lang}: ${prompt}`);
  }
  // Recall / save phrasings must not be swallowed by the count intent.
  assert.equal(classifyDeterministicToolIntent('Emlékszel a kódszavamra?'), 'memory_recall');
  assert.equal(
    classifyDeterministicToolIntent('Jegyezd meg, hogy a kedvenc városom Újpest.'),
    'memory_save'
  );
});

test('Memory count: answer carries the real count, in the asked language', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-memcount-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  try {
    addPersistentMemory({ content: 'egy', entity: 'teszt' });
    addPersistentMemory({ content: 'kettő', entity: 'teszt' });
    addPersistentMemory({ content: 'három', entity: 'teszt' });
    const fr = await runDeterministicToolIntent('Combien de souvenirs as-tu ?');
    assert.equal(fr?.intent, 'memory_count');
    assert.match(fr?.text || '', /souvenirs : 3\./);
    const es = await runDeterministicToolIntent('¿Cuántos recuerdos tienes?');
    assert.match(es?.text || '', /memoria: 3\./i);
    const zh = await runDeterministicToolIntent('你有多少条记忆？');
    assert.match(zh?.text || '', /3/);
    const hu = await runDeterministicToolIntent('Hány bejegyzés van a memóriádban?');
    assert.match(hu?.text || '', /Memória bejegyzések száma: 3\./);
  } finally {
    process.chdir(prev);
  }
});

test('UI guide: deterministic section names match the WebUI MAIN_MENUS', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-uiguide-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  try {
    const sections = await runDeterministicToolIntent(
      'Sorold fel a 7 fő szekciót a felületeden magyarul.'
    );
    const text = sections?.text || '';
    let lastIndex = -1;
    for (const menu of MAIN_MENUS) {
      const idx = text.indexOf(menu.labelHu);
      assert.ok(idx > lastIndex, `${menu.labelHu} hiányzik vagy rossz sorrendben: ${text}`);
      lastIndex = idx;
    }
  } finally {
    process.chdir(prev);
  }
});
