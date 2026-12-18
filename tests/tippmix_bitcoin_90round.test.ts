import assert from 'node:assert/strict';
import test from 'node:test';
import {
  runDeterministicToolIntent,
  tippmixWantsTicket,
} from '../server/agents/deterministicTools';
import {
  formatTippmixTicket,
  formatUpcomingMatches,
  type UpcomingMatch,
} from '../server/integrations/liveDataSuite';

// 90-round test: mai/holnapi list showed the next 4 days in UTC, ESPN was
// presented as Tippmix, ticket scores were unlabelled, Bitcoin had no
// HUF price or fresh timestamp.
const MATCHES: UpcomingMatch[] = [
  {
    sport: 'Labdarúgás',
    league: 'Premier League',
    homeTeam: 'Arsenal',
    awayTeam: 'Chelsea',
    startsAt: '2026-12-19T19:45:00.000Z', // 20:45 Budapest
  },
  {
    sport: 'Labdarúgás',
    league: 'La Liga',
    homeTeam: 'Real Madrid',
    awayTeam: 'Sevilla',
    startsAt: '2026-12-20T20:00:00.000Z',
  },
];

test('90-round: match list is date-filtered, Budapest time, ESPN labelled not Tippmix', () => {
  const today = formatUpcomingMatches(MATCHES, { dateIso: '2026-12-19', dateLabel: 'ma' });
  assert.match(today, /Arsenal/);
  assert.doesNotMatch(today, /Real Madrid/);
  assert.match(today, /2026-12-19 20:45/);
  assert.doesNotMatch(today, /UTC/);
  assert.match(today, /ESPN scoreboard — nem a Tippmix kínálata/);
  const empty = formatUpcomingMatches(MATCHES, { dateIso: '2026-12-25', dateLabel: '2026-12-25' });
  assert.match(empty, /nincs meccs ezen a napon/);
  assert.doesNotMatch(empty, /Arsenal/);
});

test('90-round: ticket only on explicit ask, exact scores labelled as invented guesses', () => {
  assert.equal(tippmixWantsTicket('Mai Tippmix meccsek'), false);
  assert.equal(tippmixWantsTicket('Adj Tippmix szelvényt pontos eredményekkel'), true);
  const ticket = formatTippmixTicket(MATCHES, { dateIso: '2026-12-19', dateLabel: 'ma' });
  assert.match(ticket, /kitalált jóslatok/);
  assert.match(ticket, /nem a Tippmix kínálata/);
  assert.match(ticket, /Arsenal – Chelsea \(2026-12-19 20:45\): \d–\d/);
  assert.doesNotMatch(ticket, /Real Madrid/);
});

test('90-round: Bitcoin answer has HUF price and source timestamp', async () => {
  const now = new Date('2026-12-18T21:00:00Z');
  const out = await runDeterministicToolIntent('Mennyi a Bitcoin ára most?', now, [], {
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          bitcoin: { usd: 97412, huf: 38500000, last_updated_at: now.getTime() / 1000 },
        }),
        { status: 200 }
      ),
  });
  assert.equal(out?.ok, true);
  assert.match(out?.text || '', /97,412 USD/);
  assert.match(out?.text || '', /HUF/);
  assert.match(out?.text || '', /magyar idő/);
  const stale = await runDeterministicToolIntent('Mennyi a Bitcoin ára most?', now, [], {
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          bitcoin: { usd: 1, huf: 400, last_updated_at: now.getTime() / 1000 - 7200 },
        }),
        { status: 200 }
      ),
  });
  assert.match(stale?.text || '', /elavult/);
});
