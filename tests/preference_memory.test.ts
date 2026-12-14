import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildDynamicAgentSystemPrompt,
  buildMorningBriefMessage,
  isSuspiciousOrTemplateResponse,
} from '../server/agents/engine';
import {
  applyIdentifierMasking,
  buildDurablePreferenceBlock,
  collectDurablePreferences,
  ensureSampleLabel,
  expandHungarianQueryTokens,
  maskSensitiveIdentifiers,
  repairMojibake,
} from '../server/memory/preferences';
import { addPersistentMemory, searchMemories } from '../server/memory/vectorStore';
import { getState, resetInMemoryStateForTests, updateState } from '../server/state/store';

function withTempEnv(fn: () => void): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-pref-'));
  const prevCwd = process.cwd();
  process.chdir(tmpDir);
  resetInMemoryStateForTests();
  try {
    fn();
  } finally {
    process.chdir(prevCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const TIPPMIX_PREF =
  'Tippmix formátum preferencia: 500 Ft tét, min. 10 esemény, pontos eredmények elemzés nélkül, sportágakra/bajnokságokra bontva, várható nyereménnyel, alacsony kockázattal.';
const PROFILE =
  'Profil: OTP Bank lakossági ügyfélkapcsolati tanácsadó 2026 júliusa óta, korábban Samsung Experience Store termékmenedzser, Bravophone/LEGO operations manager, Magyar Telekom. Újpest.';

function seedPrefs(): void {
  addPersistentMemory({
    entity: 'Tippmix preferencia',
    content: TIPPMIX_PREF,
    tags: ['preferencia'],
  });
  addPersistentMemory({ entity: 'Felhasználói profil', content: PROFILE, tags: ['profil'] });
  addPersistentMemory({
    entity: 'Válaszstílus',
    content:
      'Válaszstílus preferencia: rövid, konkrét számokkal és dátumokkal, visszakérdezés nélkül.',
    tags: ['preferencia'],
  });
  addPersistentMemory({
    entity: 'Reggeli összefoglaló',
    content:
      'Reggeli összefoglaló formátuma: egy rövid üzenet, naptár, fontos emailek, időjárás, határidők.',
    tags: ['preferencia'],
  });
}

test('2: Tippmix preference found by Hungarian keywords, with and without accents', () => {
  withTempEnv(() => {
    seedPrefs();
    for (const q of [
      'Tippmix',
      'sporttipp',
      'szelvény',
      'szelveny',
      'pontos eredmény',
      'pontos eredmeny',
    ]) {
      const hits = searchMemories(q, 5);
      assert.ok(
        hits.some((h) => h.content.includes('500 Ft')),
        `query "${q}" should find the saved Tippmix preference`
      );
    }
    const tokens = expandHungarianQueryTokens('sporttipp szelveny');
    assert.ok(tokens.includes('tippmix'));
  });
});

test('2/17: durable preferences + profile always loaded into system prompt verbatim', () => {
  withTempEnv(() => {
    seedPrefs();
    const prefs = collectDurablePreferences(getState().memories, getState().settings.userProfile);
    const categories = new Set(prefs.map((p) => p.category));
    assert.ok(categories.has('tippmix'));
    assert.ok(categories.has('valaszstilus'));
    assert.ok(categories.has('reggeli_osszefoglalo'));
    assert.ok(categories.has('profil'));

    const block = buildDurablePreferenceBlock(getState().memories, '');
    for (const el of ['500 Ft', 'min. 10 esemény', 'pontos eredmény', 'elemzés nélkül']) {
      assert.ok(block.includes(el), `preference block must contain "${el}"`);
    }

    const agent = getState().agents[0];
    const prompt = buildDynamicAgentSystemPrompt(agent, 'main_host', 'Hogyan kérem a Tippmixet?');
    assert.ok(prompt.includes('TARTÓS PREFERENCIÁK'));
    assert.ok(prompt.includes('500 Ft'));
    assert.ok(prompt.includes('OTP Bank'));
  });
});

test('16: read-your-writes — saved memory is immediately searchable (3 preferences)', () => {
  withTempEnv(() => {
    const cases: Array<[string, string, string]> = [
      ['Kód', 'KEKROKA-99 a mentett kód.', 'KEKROKA-99'],
      ['Kedvenc kerület', 'Kedvenc kerületem Újpest.', 'Újpest'],
      ['Kedvenc kerület', 'Kedvenc kerületem Újpest.', 'ujpest'],
    ];
    for (const [entity, content, q] of cases) {
      const saved = addPersistentMemory({ entity, content, tags: ['preferencia'] });
      const hits = searchMemories(q, 5);
      assert.ok(
        hits.some((h) => h.id === saved.id),
        `"${q}" must find just-saved memory`
      );
    }
  });
});

test('16: UTF-8 mojibake — árvíztűrő tükörfúrógép round-trips and mojibake is repaired', () => {
  withTempEnv(() => {
    const phrase = 'árvíztűrő tükörfúrógép';
    const saved = addPersistentMemory({
      entity: 'Teszt',
      content: `Kódszó: ${phrase}.`,
      tags: ['teszt'],
    });
    assert.ok(saved.content.includes(phrase));
    assert.ok(searchMemories('arvizturo tukorfurogep', 5).some((h) => h.id === saved.id));
    assert.ok(searchMemories(phrase, 5).some((h) => h.id === saved.id));

    const mojibake = Buffer.from(phrase, 'utf8').toString('latin1');
    assert.equal(repairMojibake(mojibake), phrase);
    const repaired = addPersistentMemory({ entity: 'Teszt2', content: mojibake, tags: ['teszt'] });
    assert.equal(repaired.content, phrase);
    // Legitimate text is untouched
    assert.equal(repairMojibake(phrase), phrase);
  });
});

test('11: sample answers are labelled; unlabelled sample is suspicious', () => {
  const labelled = ensureSampleLabel('9:00 Team sync', 'Reggeli összefoglaló mintát kérek');
  assert.ok(labelled.startsWith('Minta — kitalált adatokkal'));
  assert.equal(ensureSampleLabel(labelled, 'minta'), labelled);
  assert.equal(ensureSampleLabel('Valós válasz', 'Mi van ma?'), 'Valós válasz');
  assert.equal(
    isSuspiciousOrTemplateResponse(
      '9:00 Team sync',
      undefined,
      'Reggeli összefoglaló mintát kérek'
    ),
    true
  );
  assert.equal(
    isSuspiciousOrTemplateResponse(labelled, undefined, 'Reggeli összefoglaló mintát kérek'),
    false
  );
});

test('17: denying stored profile/preference is suspicious; real roles in prompt', () => {
  withTempEnv(() => {
    seedPrefs();
    assert.equal(
      isSuspiciousOrTemplateResponse(
        'Nincs mentett profiladatom, add meg a munkahelyed.',
        undefined,
        'Írj LinkedIn posztot rólam'
      ),
      true
    );
    assert.equal(
      isSuspiciousOrTemplateResponse(
        'Nem található a memóriában a formátum.',
        undefined,
        'Hogyan kérem a Tippmixet?'
      ),
      true
    );
    const prompt = buildDynamicAgentSystemPrompt(
      getState().agents[0],
      'main_host',
      'LinkedIn headline'
    );
    for (const role of ['OTP Bank', 'Samsung Experience Store', 'Bravophone', 'Magyar Telekom']) {
      assert.ok(prompt.includes(role), `prompt must contain real role ${role}`);
    }
  });
});

test('25: sensitive identifiers masked by default, shown only on explicit request', () => {
  const summary =
    'Fontos email: kötvényszám: 12345678, ügyfélazonosító: ABC-987654, összeg 500 Ft, dátum 2026-12-14.';
  const masked = maskSensitiveIdentifiers(summary);
  assert.ok(!masked.includes('12345678'));
  assert.ok(!masked.includes('987654'));
  assert.ok(masked.includes('500 Ft'));
  assert.ok(masked.includes('2026-12-14'));

  assert.ok(!applyIdentifierMasking(summary, 'Reggeli összefoglalót kérek').includes('12345678'));
  assert.ok(applyIdentifierMasking(summary, 'Mutasd a kötvényszámot').includes('12345678'));
  assert.ok(applyIdentifierMasking(summary, 'Mi a kötvényszám?').includes('12345678'));
});

test('25: morning brief masks identifiers in event/task titles', () => {
  withTempEnv(() => {
    const now = new Date();
    updateState((s) => {
      s.calendarEvents = [
        {
          id: 'ev1',
          title: 'Biztosítás kötvényszám: 12345678 lejár',
          startAt: now.toISOString(),
        } as never,
      ];
      s.kanban = [
        {
          id: 'c1',
          title: 'Ügyfélazonosító: XYZ-555444 ellenőrzése',
          status: 'todo',
          priority: 'high',
        } as never,
      ];
    });
    const brief = buildMorningBriefMessage(now);
    assert.ok(!brief.includes('12345678'));
    assert.ok(!brief.includes('555444'));
  });
});
