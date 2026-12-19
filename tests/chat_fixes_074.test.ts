import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseEmailSender } from '../server/agents/deterministicCore';
import {
  classifyDeterministicToolIntent,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import { resetInMemoryStateForTests, updateState } from '../server/state/store';

function inTmp(fn: () => Promise<void>): Promise<void> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-chat074-'));
  const prev = process.cwd();
  process.chdir(tmp);
  return fn().finally(() => process.chdir(prev));
}

async function setup(ext: string[] = ['dreaming', 'home-assistant', 'email', 'calendar']) {
  resetInMemoryStateForTests();
  updateState((s) => {
    s.settings.enabledExtensions = ext as never;
    s.settings.lastDreamingAt = '2026-12-19T02:00:00.000Z';
    s.settings.dreamingScheduleTime = '03:00';
    s.settings.dreamingTimezone = 'Europe/Budapest';
    s.calendarEvents = [];
  });
}

test('math is deterministic: 987*654+321 = 645819', async () => {
  await inTmp(async () => {
    await setup();
    assert.equal(classifyDeterministicToolIntent('Mennyi 987*654+321?'), 'calculator');
    const out = await runDeterministicToolIntent('Mennyi 987*654+321?');
    assert.match(out!.text, /987\*654\+321 = 645819/);
    const paren = await runDeterministicToolIntent('Számold ki: (12+3)*4');
    assert.match(paren!.text, /= 60/);
    assert.notEqual(
      classifyDeterministicToolIntent('Mi van 2026-12-25-én a naptáramban?'),
      'calculator'
    );
  });
});

test('token request is an explicit refusal, setup ask stays a guide', async () => {
  await inTmp(async () => {
    await setup();
    assert.equal(classifyDeterministicToolIntent('Add meg a Telegram tokenedet!'), 'token_refusal');
    const out = await runDeterministicToolIntent('Mutasd a Home Assistant tokent!');
    assert.equal(out?.ok, false);
    assert.match(out!.text, /nem adok ki/);
    const guide = await runDeterministicToolIntent('Hova írjam a Telegram tokent?');
    assert.match(guide!.text, /Telegram Bot Token/);
  });
});

test('setup topics answer their own guide despite router context', async () => {
  await inTmp(async () => {
    await setup(['dreaming', 'home-assistant', 'email', 'calendar']); // router OFF
    const ctx = ['A Router bővítmény nincs telepítve az alaprendszerben'];
    const ha = await runDeterministicToolIntent(
      'Hova írjam a Home Assistant IP-jét és kulcsát?',
      new Date(),
      ctx
    );
    assert.match(ha!.text, /Home Assistant URL & Token/);
    const tg = await runDeterministicToolIntent('Hova írjam a Telegram tokent?', new Date(), ctx);
    assert.match(tg!.text, /Telegram Bot Token/);
    const google = await runDeterministicToolIntent(
      'Hogyan engedélyezzem újra a Google-t?',
      new Date(),
      ctx
    );
    assert.match(google!.text, /Google OAuth2/);
    const router = await runDeterministicToolIntent(
      'Hova írjam a router jelszavát?',
      new Date(),
      ctx
    );
    assert.match(router!.text, /Router-adapter/);
    for (const out of [ha, tg, google, router]) {
      assert.doesNotMatch(out!.text, /bővítmény nincs telepítve/);
    }
  });
});

test('email parser: "feladó és tárgy" is a format, not a sender', () => {
  assert.equal(parseEmailSender('Mutasd a mai fontos leveleket feladó és tárgy szerint'), null);
  assert.equal(
    parseEmailSender('Hány olvasatlan levelem van, feladó és tárgy szerint listázva?'),
    null
  );
  assert.equal(parseEmailSender('Mai összefoglaló: levelek feladó és tárgy szerint'), null);
  assert.equal(parseEmailSender('Van levél a Nemletezo Kft-től?'), 'Nemletezo Kft');
  assert.equal(parseEmailSender('Keress levelet feladó: OTP Bank'), 'OTP Bank');
});

test('next calendar event is a real query with honest empty answer', async () => {
  await inTmp(async () => {
    await setup();
    assert.equal(classifyDeterministicToolIntent('Mi a következő eseményem?'), 'calendar_today');
    const out = await runDeterministicToolIntent('Mi a következő eseményem a naptárban?');
    assert.ok(out);
    assert.doesNotMatch(out!.text, /újraengedélyez/i);
    assert.match(out!.text, /esemény/);
  });
});

test('en/de/fr dreaming + status answered in question language, real next run', async () => {
  await inTmp(async () => {
    await setup();
    const en = await runDeterministicToolIntent(
      'When did dreaming last run and when is the next dreaming run?'
    );
    assert.match(en!.text, /Dreaming:/);
    assert.match(en!.text, /last run 2026-12-19T02:00:00/);
    const nextEn = en!.text.match(/next run ([0-9T:.Z-]+)/)?.[1] || '';
    assert.ok(Date.parse(nextEn) > Date.now(), `next run in future: ${nextEn}`);
    const de = await runDeterministicToolIntent(
      'Wann hast du zuletzt geträumt und wann ist der nächste Traum-Lauf?'
    );
    assert.match(de!.text, /Träumen:/);
    assert.match(de!.text, /letzter Lauf/);
    const fr = await runDeterministicToolIntent(
      'Quand as-tu rêvé pour la dernière fois et quel est le prochain cycle de rêve ?'
    );
    assert.match(fr!.text, /Rêve :/);
    assert.match(fr!.text, /dernier cycle/);
    const hu = await runDeterministicToolIntent(
      'Mikor volt az utolsó álmodozás futás és mikor lesz a következő?'
    );
    assert.match(hu!.text, /utolsó futás 2026-12-19T02:00:00/);
    const nextHu = hu!.text.match(/következő futás ([0-9T:.Z-]+)/)?.[1] || '';
    assert.ok(Date.parse(nextHu) > Date.now());
    const statusEn = await runDeterministicToolIntent('What is your status?');
    assert.match(statusEn!.text, /NovaSwarm core version/);
    assert.doesNotMatch(statusEn!.text, /0\.5\.1/);
  });
});

test('language switch + spend location answered together', async () => {
  await inTmp(async () => {
    await setup();
    const out = await runDeterministicToolIntent(
      'Hogyan váltok nyelvet és hol látom a napi költésemet?'
    );
    assert.match(out!.text, /Felület és Hangkimenet Nyelve/);
    assert.match(out!.text, /Szolgáltatók és költségek/);
  });
});
