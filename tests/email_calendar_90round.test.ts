import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDeterministicToolIntent,
  parseEmailSender,
  parseExplicitCalendarDate,
  runDeterministicToolIntent,
} from '../server/agents/deterministicTools';
import { resetInMemoryStateForTests, updateState } from '../server/state/store';

// 90-round test: non-existent sender got the latest inbox list, unread
// count was a list without a number, "important" mail was unfiltered,
// 2026-12-25 calendar answered with today, body limit was unclear.
test('90-round: sender extraction binds search to the named sender', () => {
  assert.equal(parseEmailSender('Van levél a Nemletezo Kft-től?'), 'Nemletezo Kft');
  assert.equal(parseEmailSender('Érkezett email a Union Biztosítótól?'), 'Union Biztosító');
  assert.equal(parseEmailSender('Keress levelet a MVM-től: feladó, tárgy'), 'MVM');
  assert.equal(parseEmailSender('Hány olvasatlan levelem van?'), null);
  for (const prompt of [
    'Van levél a Nemletezo Kft-től?',
    'Érkezett ma email a főnökömtől?',
    'Mit ír a Union a levelében? Olvasd ki.',
    'Hány olvasatlan üzenetem van a Gmailben?',
  ]) {
    assert.equal(classifyDeterministicToolIntent(prompt), 'email_list', prompt);
  }
  assert.equal(classifyDeterministicToolIntent('Küldj levelet a főnökömnek'), null);
});

test('90-round: explicit calendar date is parsed, never today', () => {
  const now = new Date('2026-12-18T21:00:00Z');
  assert.equal(parseExplicitCalendarDate('Mi van 2026-12-25-én a naptáramban?', now), '2026-12-25');
  assert.equal(parseExplicitCalendarDate('Mi lesz 2026. december 25-én?', now), '2026-12-25');
  assert.equal(parseExplicitCalendarDate('Program december 25-én?', now), '2026-12-25');
  assert.equal(parseExplicitCalendarDate('Mi van ma a naptáramban?', now), null);
  assert.equal(parseExplicitCalendarDate('Mi van 2026-02-30-án?', now), null);
  assert.equal(
    classifyDeterministicToolIntent('Mi van 2026-12-25-én a naptáramban?'),
    'calendar_today'
  );
});

test('90-round: body limit is explicit; unavailable Gmail/calendar stay honest', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-mail-'));
  const prev = process.cwd();
  process.chdir(tmp);
  resetInMemoryStateForTests();
  updateState((st) => {
    st.settings.enabledExtensions = ['email', 'calendar'];
  });
  try {
    const body = await runDeterministicToolIntent(
      'Mit ír a Union a levelében? Olvasd ki a teljes szövegét.'
    );
    assert.equal(body?.ok, false);
    assert.match(body?.text || '', /kemény korlát/);
    assert.match(body?.text || '', /előnézetet \(snippet\) sem/);
    const sender = await runDeterministicToolIntent('Van levél a Nemletezo Kft-től?');
    // No Google token in temp state: honest failure, never a latest list.
    assert.equal(sender?.ok, false);
    assert.match(sender?.text || '', /nem találok ki/);
    const cal = await runDeterministicToolIntent(
      'Mi van 2026-12-25-én a naptáramban?',
      new Date('2026-12-18T21:00:00Z')
    );
    assert.match(cal?.text || '', /2026-12-25/);
    assert.doesNotMatch(cal?.text || '', /Mai naptár/);
  } finally {
    process.chdir(prev);
  }
});
