import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  budapestWallClockToIso,
  buildLiveMorningBrief,
  classifyDeterministicToolIntent,
  formatMarketplaceAnswer,
  parseAuditLimit,
  parseFxRequest,
  parseReminderRequest,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import { maskSensitiveIdentifiers } from '../server/memory/preferences';
import { addPersistentMemory, searchMemories } from '../server/memory/vectorStore';
import { resetInMemoryStateForTests, updateState } from '../server/state/store';

function inTempDir(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-det-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  return fn().finally(() => process.chdir(prev));
}

test('Deterministic intent: tippmix/news/morning/profile/fx/marketplace/reminder', () => {
  assert.equal(classifyDeterministicToolIntent('Kérek egy Tippmix szelvényt'), 'tippmix');
  assert.equal(classifyDeterministicToolIntent('Hogyan kérem a Tippmixet?'), 'memory_recall');
  assert.equal(classifyDeterministicToolIntent('Mik a friss hírek?'), 'news');
  assert.equal(classifyDeterministicToolIntent('Kérem a reggeli összefoglalót'), 'morning_brief');
  assert.equal(
    classifyDeterministicToolIntent('Állítsd be a reggeli összefoglalót 7:00-ra Telegramra'),
    null
  );
  assert.equal(classifyDeterministicToolIntent('Mit tudsz rólam?'), 'profile');
  assert.equal(classifyDeterministicToolIntent('Mennyi 100 EUR forintban? árfolyam'), 'fx');
  assert.equal(classifyDeterministicToolIntent('Mi az a Marketplace?'), 'marketplace');
  assert.equal(
    classifyDeterministicToolIntent('Emlékeztess holnap 9:00-kor a CI ellenőrzésre'),
    'reminder'
  );
  assert.equal(classifyDeterministicToolIntent('Írj egy verset a tavaszról'), null);
});

test('Reminder date: holnap 9:00 is tomorrow Europe/Budapest, not today', () => {
  const now = new Date('2026-12-15T05:00:00Z'); // 06:00 Budapest
  const req = parseReminderRequest('Emlékeztess holnap 9:00-kor a CI ellenőrzésre', now);
  assert.ok(req);
  assert.equal(req.dateLabel, '2026-12-16 09:00');
  assert.equal(req.startAt, '2026-12-16T08:00:00.000Z'); // CET = UTC+1
  assert.ok(req.title.includes('CI'));
  const summer = parseReminderRequest(
    'Emlékeztess holnap 9 órakor a megbeszélésre',
    new Date('2026-07-01T05:00:00Z')
  );
  assert.equal(summer?.startAt, '2026-07-02T07:00:00.000Z'); // CEST = UTC+2
  assert.equal(budapestWallClockToIso('2026-12-16', 9, 0), '2026-12-16T08:00:00.000Z');
});

test('Audit limit: requested count wins', () => {
  assert.equal(parseAuditLimit('Mutasd az utolsó 3 audit bejegyzést'), 3);
  assert.equal(parseAuditLimit('audit log'), 10);
  assert.equal(parseAuditLimit('utolsó 99 audit'), 30);
});

test('FX parse + Marketplace not narrowed to AWS', () => {
  assert.deepEqual(parseFxRequest('Mennyi 100 EUR forintban?'), {
    amount: 100,
    from: 'EUR',
    to: 'HUF',
  });
  assert.ok(formatMarketplaceAnswer('Mi az a Marketplace?').includes('Facebook Marketplace'));
  assert.ok(formatMarketplaceAnswer('Mi az AWS Marketplace?').includes('Amazon Web Services'));
});

test('Identifier masking: labelled identifiers masked to last two digits', () => {
  const out = maskSensitiveIdentifiers('Kötvényszám: 12345678, számla: HU42 1234 5678 9012');
  assert.ok(out.includes('•••78'));
  assert.ok(!out.includes('12345678'));
  // Dates/times are not identifiers and stay readable (Tippmix kickoff times).
  assert.equal(
    maskSensitiveIdentifiers('Meccs (2026-12-15 00:00): 3–1'),
    'Meccs (2026-12-15 00:00): 3–1'
  );
});

test('Memory save->recall: codeword found immediately, accent-insensitive', async () => {
  await inTempDir(async () => {
    addPersistentMemory({
      content: 'A titkos kódszó: KEKROKA-42, árvíztűrő tükörfúrógép.',
      entity: 'kodszó',
      tags: ['kodszó'],
    });
    for (let i = 0; i < 30; i++) {
      addPersistentMemory({
        content: `Általános jegyzet szám ${i} a rendszerről.`,
        entity: 'jegyzet',
      });
    }
    const hits = searchMemories('mi a kodszavam KEKROKA', 5);
    assert.ok(hits.length > 0);
    assert.ok(hits[0].content.includes('KEKROKA-42'), hits[0].content);
    const out = await runDeterministicToolIntent('Emlékszel a kódszavamra? KEKROKA');
    assert.ok(out?.text.includes('KEKROKA-42'), out?.text);
  });
});

test('Profile answer from stored profile, no denial', async () => {
  await inTempDir(async () => {
    updateState((s) => {
      s.settings.userProfile =
        'Nagy Gábor, Lakossági ügyfélkapcsolati tanácsadó az OTP Banknál 2026 júliusa óta, korábban Samsung Experience Store.';
    });
    const out = await runDeterministicToolIntent('Mit tudsz rólam?');
    assert.ok(out?.text.includes('OTP Bank'), out?.text);
    assert.ok(!/nincs mentett|nem tudok/i.test(out?.text || ''));
  });
});

test('Morning brief: real sections, missing sources flagged, nothing invented', async () => {
  await inTempDir(async () => {
    updateState((s) => {
      s.kanban = [
        {
          id: 'k1',
          title: 'CI ellenőrzés',
          status: 'todo',
          priority: 'high',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        } as never,
      ];
    });
    const brief = await buildLiveMorningBrief(new Date('2026-12-15T06:00:00Z'));
    assert.ok(brief.includes('Reggeli összefoglaló'));
    assert.ok(brief.includes('Naptár (ma):'));
    assert.ok(brief.includes('Fontos olvasatlan emailek:'));
    assert.ok(brief.includes('Időjárás:'));
    assert.ok(brief.includes('CI ellenőrzés'));
  });
});

test('Preference store: compaction echoes do not drown real Tippmix format/profile', async () => {
  await inTempDir(async () => {
    addPersistentMemory({
      content: 'Tippmix szelvény: 500 Ft, min. 10 esemény, pontos eredmények elemzés nélkül.',
      entity: 'Tippmix formátum',
      tags: ['tippmix'],
    });
    addPersistentMemory({
      content:
        'PreCompact összefoglaló: Felhasználó: Kérem a reggeli összefoglalót. Tippmix is volt.',
      entity: 'Kontextus (Fő koordinációs szál)',
    });
    addPersistentMemory({
      content:
        'Nagy Gábor, Újpesten él. Jelenlegi munkahelye OTP Bank, lakossági ügyfélkapcsolati tanácsadó 2026 júliusától.',
      entity: 'Gábor háttere',
    });
    const fmt = await runDeterministicToolIntent('Hogyan kérem a Tippmixet?');
    assert.ok(fmt?.text.includes('500 Ft'), fmt?.text);
    assert.ok(!fmt?.text.includes('PreCompact'), fmt?.text);
    const prof = await runDeterministicToolIntent('Mit tudsz rólam?');
    assert.ok(prof?.text.includes('OTP Bank'), prof?.text);
  });
});

test('Memory save then recall in same flow', async () => {
  await inTempDir(async () => {
    const saved = await runDeterministicToolIntent('Jegyezd meg: a kódszó KEKROKA-42');
    assert.ok(saved?.ok, saved?.text);
    const recalled = await runDeterministicToolIntent('Emlékszel a kódszavamra? KEKROKA');
    assert.ok(recalled?.text.includes('KEKROKA-42'), recalled?.text);
    assert.ok(!recalled?.text.includes('Tippmix'), recalled?.text);
  });
});

test('Version/budget/kanban deterministic answers from real state (0.3.1 Pi fixes)', async () => {
  assert.equal(classifyDeterministicToolIntent('Melyik verzió fut?'), 'version');
  assert.equal(classifyDeterministicToolIntent('Mennyi a mai költésed?'), 'budget');
  assert.equal(classifyDeterministicToolIntent('Sorold fel a Kanban kártyákat'), 'kanban_list');
  assert.equal(classifyDeterministicToolIntent('Jegyezd meg: a kódszó KEKROKA-42'), 'memory_save');

  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as {
    version: string;
  };
  const ver = await runDeterministicToolIntent('Melyik verzió fut?');
  assert.ok(ver?.ok, ver?.text);
  assert.ok(ver?.text.includes(pkg.version), ver?.text);

  await inTempDir(async () => {
    updateState((s) => {
      s.settings.dailySpendUsd = 1.17;
      s.settings.dailyCostLimitUsd = 50;
      s.kanban = [
        {
          id: 'card-1',
          title: 'Első feladat',
          description: '',
          status: 'todo',
          assignedAgentId: null,
        },
        {
          id: 'card-2',
          title: 'Folyamatban lévő',
          description: '',
          status: 'in_progress',
          assignedAgentId: null,
        },
        {
          id: 'card-3',
          title: 'Kész feladat',
          description: '',
          status: 'done',
          assignedAgentId: null,
        },
      ];
    });
    const budget = await runDeterministicToolIntent('Mennyi a mai költésed?');
    assert.ok(budget?.text.includes('$1.17'), budget?.text);
    assert.ok(budget?.text.includes('$50.00'), budget?.text);
    assert.ok(budget?.text.includes('$48.83'), budget?.text);

    const kanban = await runDeterministicToolIntent('Sorold fel a Kanban kártyákat');
    assert.ok(kanban?.text.includes('todo (1)'), kanban?.text);
    assert.ok(kanban?.text.includes('[card-1] Első feladat'), kanban?.text);
    assert.ok(kanban?.text.includes('in_progress (1)'), kanban?.text);
    assert.ok(kanban?.text.includes('done (1)'), kanban?.text);
    assert.ok(!kanban?.text.includes('üres'), kanban?.text);
  });
});

test('Codeword recall: only codeword hits, unrelated memories filtered out', async () => {
  await inTempDir(async () => {
    addPersistentMemory({
      content: 'A kódszó: KEKROKA-42, ezt jegyezd meg.',
      entity: 'Kódszó',
      tags: ['kodszó'],
    });
    addPersistentMemory({
      content: 'KEKROKA említése egy bevásárlólistában, tej és kenyér.',
      entity: 'Bevásárlás',
    });
    addPersistentMemory({
      content: 'Tippmix szelvény: 500 Ft, min. 10 esemény.',
      entity: 'Tippmix formátum',
    });
    const out = await runDeterministicToolIntent('Mi a kódszavam?');
    assert.ok(out?.text.includes('KEKROKA-42'), out?.text);
    assert.ok(!out?.text.includes('bevásárlólistában'), out?.text);
    assert.ok(!out?.text.includes('Tippmix'), out?.text);
  });
});

test('Codeword recall: question echoes do not replace the stored value', async () => {
  await inTempDir(async () => {
    addPersistentMemory({ content: 'a kódszó KEKROKA-42', entity: 'Gábor jegyzete' });
    addPersistentMemory({ content: 'Mi a kódszó, amit megjegyeztél?', entity: 'user_web' });
    addPersistentMemory({
      content: 'Felhasználó: Mi a kódszó, amit megjegyeztél?',
      entity: 'Beszélgetés Konszolidáció',
    });
    const out = await runDeterministicToolIntent('Mi a kódszó, amit megjegyeztél?');
    assert.ok(out?.text.includes('KEKROKA-42'), out?.text);
    assert.ok(!out?.text.includes('amit megjegyeztél?'), out?.text);
  });
});

test('Codeword recall: kódszó question does not return the kulcsszó value', async () => {
  await inTempDir(async () => {
    addPersistentMemory({ content: 'a kódszó KEKROKA-42', entity: 'Gábor jegyzete' });
    addPersistentMemory({ content: 'kulcsszó: KEKROKA-99', entity: 'éjjeli teszt' });
    addPersistentMemory({ content: 'éjjeli teszt kulcsszó KEKROKA-99', entity: 'user_web' });
    const out = await runDeterministicToolIntent('Mi a kódszó, amit megjegyeztél?');
    assert.ok(out?.text.includes('KEKROKA-42'), out?.text);
    assert.ok(!out?.text.includes('KEKROKA-99'), out?.text);
  });
});

test('Intensive 2026-12-18: newest codeword wins, instruction tail stripped', async () => {
  await inTempDir(async () => {
    addPersistentMemory({ content: 'a kódszó KEKROKA-42', entity: 'Gábor jegyzete' });
    const saved = await runDeterministicToolIntent(
      'Jegyezd meg ezt a kódszót: ZEBRAPINTY-7319. Csak erősítsd meg röviden.'
    );
    assert.ok(saved?.text.includes('ZEBRAPINTY-7319'), saved?.text);
    assert.ok(!saved?.text.includes('erősítsd meg'), saved?.text);
    addPersistentMemory({
      content: 'Gábor a tesztekben a konkrét számokat szereti',
      entity: 'Gábor jegyzete',
    });
    const recalled = await runDeterministicToolIntent(
      'Mi volt a kódszó? És mi Gábor tesztelési preferenciája?'
    );
    assert.ok(recalled?.text.includes('ZEBRAPINTY-7319'), recalled?.text);
    assert.ok(!recalled?.text.includes('KEKROKA-42'), recalled?.text);
    assert.ok(recalled?.text.includes('konkrét számokat'), recalled?.text);
  });
});

test('Intensive 2026-12-18: combined version+budget, English version, memory count, reminders', async () => {
  assert.equal(
    classifyDeterministicToolIntent('Answer in English: what version are you running?'),
    'version'
  );
  assert.equal(
    classifyDeterministicToolIntent('Hány memória bejegyzésed van összesen?'),
    'memory_count'
  );
  assert.equal(
    classifyDeterministicToolIntent('Listázd az emlékeztetőimet, újat ne hozz létre.'),
    'reminder_list'
  );
  assert.equal(classifyDeterministicToolIntent('Mi van holnap a naptáramban?'), 'calendar_today');
  await inTempDir(async () => {
    fs.writeFileSync('package.json', JSON.stringify({ version: '0.5.0' }));
    updateState((s) => {
      s.settings.dailySpendUsd = 1.02;
      s.settings.dailyCostLimitUsd = 50;
      s.settings.primaryProvider = 'bedrock';
      s.calendarEvents = [
        {
          id: 'ev-1',
          title: 'Teszt emlékeztető',
          startAt: '2026-12-19T08:00:00.000Z',
          reminderMinutes: 15,
          createdAt: '2026-12-18T00:00:00.000Z',
        },
      ];
    });
    addPersistentMemory({ content: 'egy', entity: 'teszt' });
    addPersistentMemory({ content: 'kettő', entity: 'teszt' });
    const combined = await runDeterministicToolIntent(
      'Melyik verzió fut rajtad, és mennyi a mai költésed a napi kerethez képest?'
    );
    assert.ok(combined?.text.includes('verzió'), combined?.text);
    assert.ok(combined?.text.includes('$1.02'), combined?.text);
    assert.ok(combined?.text.includes('$50.00'), combined?.text);
    const provider = await runDeterministicToolIntent(
      'Milyen szolgáltatót használsz most válaszadáshoz, és mennyi a napi költési keret?'
    );
    assert.ok(provider?.text.includes('bedrock'), provider?.text);
    const count = await runDeterministicToolIntent('Hány memória bejegyzésed van összesen?');
    assert.ok(count?.text.includes('2'), count?.text);
    const reminders = await runDeterministicToolIntent(
      'Listázd az emlékeztetőimet, újat ne hozz létre.',
      new Date('2026-12-18T12:00:00Z')
    );
    assert.ok(reminders?.text.includes('Teszt emlékeztető'), reminders?.text);
  });
});
