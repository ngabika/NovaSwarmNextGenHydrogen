import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runAgentWithTools } from '../server/agents/engine';
import { executeAgentTool, normalizeKanbanStatus } from '../server/agents/tools';
import {
  fetchNewsHeadlines,
  fetchUpcomingMatches,
  formatNewsHeadlines,
  formatTippmixTicket,
  parseEspnScoreboard,
  parseNewsRssXml,
  validateForecastDays,
  type UpcomingMatch,
} from '../server/integrations/liveDataSuite';
import { fetchOpenMeteoWeather } from '../server/power/universalSuite';
import {
  createInitialState,
  getState,
  resetInMemoryStateForTests,
  updateState,
} from '../server/state/store';

function withTempEnv(fn: () => Promise<void> | void): Promise<void> | void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-live-data-'));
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

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/* ---------- 8+20: Időjárás előrejelzés ---------- */

test('Weather: Újpest 3 napos valódi előrejelzés dátumonként (ma/holnap/holnapután)', async () => {
  await withTempEnv(async () => {
    const seenUrls: string[] = [];
    const mockFetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      seenUrls.push(url);
      if (url.includes('api.open-meteo.com')) {
        return jsonResponse({
          current: {
            time: '2026-12-15T08:00',
            temperature_2m: 1.3,
            wind_speed_10m: 9,
            weather_code: 3,
          },
          daily: {
            time: ['2026-12-15', '2026-12-16', '2026-12-17'],
            weather_code: [3, 61, 0],
            temperature_2m_min: [-0.1, 2.0, -3.5],
            temperature_2m_max: [6.2, 7.0, 1.0],
          },
        });
      }
      return new Response('Not found', { status: 404 });
    }) as unknown as typeof fetch;

    const w = await fetchOpenMeteoWeather('Újpest', mockFetch);
    assert.equal(w.ok, true);
    assert.ok(w.location.includes('Újpest'));
    assert.ok(w.location.includes('Budapest IV'));
    assert.ok(seenUrls.some((u) => u.includes('forecast_days=3')));
    assert.equal(w.forecast?.length, 3);
    assert.deepEqual(
      w.forecast?.map((f) => [f.label, f.date, f.minC, f.maxC, f.available]),
      [
        ['ma', '2026-12-15', -0.1, 6.2, true],
        ['holnap', '2026-12-16', 2.0, 7.0, true],
        ['holnapután', '2026-12-17', -3.5, 1.0, true],
      ]
    );
    assert.equal(w.forecast?.[1].condition, 'Esős');
    assert.equal(w.forecastNote, undefined);
  });
});

test('Weather: mai adat SOHA nem jelenik meg jövőbeli dátummal; hiány őszintén jelezve', async () => {
  // Dátumvalidálás egység szinten: csak mai bejegyzés van.
  const slots = validateForecastDays(
    [{ date: '2026-12-15', minC: -0.1, maxC: 6.2, condition: 'Felhős' }],
    '2026-12-15'
  );
  assert.equal(slots[0].available, true);
  assert.equal(slots[1].available, false);
  assert.equal(slots[1].date, '2026-12-16');
  assert.equal(slots[1].minC, undefined);
  assert.equal(slots[2].available, false);

  await withTempEnv(async () => {
    // Elsődleges csak mát ad, alternatív (wttr.in) is csak mát: holnap hiányzik.
    const mockFetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      if (url.includes('api.open-meteo.com')) {
        return jsonResponse({
          current: { time: '2026-12-15T08:00', temperature_2m: 1.3, weather_code: 3 },
          daily: {
            time: ['2026-12-15'],
            weather_code: [3],
            temperature_2m_min: [-0.1],
            temperature_2m_max: [6.2],
          },
        });
      }
      if (url.includes('wttr.in')) {
        return jsonResponse({
          current_condition: [
            {
              temp_C: '1',
              windspeedKmph: '9',
              weatherDesc: [{ value: 'Cloudy' }],
              localObsDateTime: '2026-12-15 08:00 AM',
            },
          ],
          weather: [{ date: '2026-12-15', mintempC: '0', maxtempC: '6' }],
        });
      }
      return new Response('Not found', { status: 404 });
    }) as unknown as typeof fetch;

    const w = await fetchOpenMeteoWeather('Újpest', mockFetch);
    assert.equal(w.ok, true);
    assert.equal(w.forecast?.[0].available, true);
    assert.equal(w.forecast?.[1].available, false);
    assert.equal(w.forecast?.[1].maxC, undefined, 'mai max nem kerülhet holnapi dátumra');
    assert.ok(w.forecastNote?.includes('nem adok vissza jövőbeli dátummal'));
  });
});

test('Weather: elsődleges hiányos előrejelzését alternatív forrás tölti ki', async () => {
  await withTempEnv(async () => {
    const mockFetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      if (url.includes('api.open-meteo.com')) {
        return jsonResponse({
          current: { time: '2026-12-15T08:00', temperature_2m: 1.3, weather_code: 3 },
          daily: {
            time: ['2026-12-15'],
            weather_code: [3],
            temperature_2m_min: [-0.1],
            temperature_2m_max: [6.2],
          },
        });
      }
      if (url.includes('wttr.in')) {
        return jsonResponse({
          current_condition: [
            {
              temp_C: '1',
              windspeedKmph: '9',
              weatherDesc: [{ value: 'Cloudy' }],
              localObsDateTime: '2026-12-15 08:00 AM',
            },
          ],
          weather: [
            { date: '2026-12-15', mintempC: '0', maxtempC: '6' },
            { date: '2026-12-16', mintempC: '2', maxtempC: '7' },
            { date: '2026-12-17', mintempC: '-4', maxtempC: '1' },
          ],
        });
      }
      return new Response('Not found', { status: 404 });
    }) as unknown as typeof fetch;

    const w = await fetchOpenMeteoWeather('Újpest', mockFetch);
    assert.equal(w.ok, true);
    assert.deepEqual(
      w.forecast?.map((f) => [f.date, f.available]),
      [
        ['2026-12-15', true],
        ['2026-12-16', true],
        ['2026-12-17', true],
      ]
    );
    assert.equal(w.forecast?.[1].minC, 2);
    assert.equal(w.forecastNote, undefined);
  });
});

/* ---------- 4+21: Hírek ---------- */

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Google News</title>
<item><title>Fontos bejelentés történt - Telex</title><link>https://example.hu/hir1</link>
<pubDate>Tue, 15 Dec 2026 07:30:00 GMT</pubDate><source url="https://telex.hu">Telex</source></item>
<item><title>Második hír dátum nélkül - Index</title><link>https://example.hu/hir2</link>
<source url="https://index.hu">Index</source></item>
</channel></rss>`;

test('News: RSS parse dátummal és forrásmegjelöléssel, dátumot nem talál ki', () => {
  const items = parseNewsRssXml(SAMPLE_RSS, 'Google News');
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'Fontos bejelentés történt');
  assert.equal(items[0].source, 'Telex');
  assert.equal(items[0].publishedAt, '2026-12-15T07:30:00.000Z');
  assert.equal(items[1].source, 'Index');
  assert.equal(items[1].publishedAt, undefined);
});

test('News: egyik forrás timeout/hiba esetén részleges eredmény jelzéssel', async () => {
  let call = 0;
  const mockFetch = (async () => {
    call += 1;
    if (call === 1) throw new Error('The operation timed out');
    return new Response(SAMPLE_RSS, { status: 200, headers: { 'Content-Type': 'text/xml' } });
  }) as unknown as typeof fetch;

  const result = await fetchNewsHeadlines('altalanos', mockFetch);
  assert.equal(result.ok, true);
  assert.equal(result.headlines.length, 2);
  assert.ok(result.partialError?.includes('Részleges eredmény'));
  const formatted = formatNewsHeadlines(result);
  assert.ok(formatted.includes('Telex, 2026-12-15 07:30'));
  assert.ok(formatted.includes('dátum ismeretlen'));
});

/* ---------- 4+21: Sport / Tippmix ---------- */

function espnEvent(home: string, away: string, dateIso: string, state = 'pre') {
  return {
    date: dateIso,
    status: { type: { state, completed: state === 'post' } },
    competitions: [
      {
        competitors: [
          { homeAway: 'home', team: { displayName: home } },
          { homeAway: 'away', team: { displayName: away } },
        ],
      },
    ],
  };
}

test('Sport: csak jövőbeli, el nem kezdett meccs kerül a listába', () => {
  const now = new Date('2026-12-15T08:00:00Z');
  const data = {
    leagues: [{ name: 'English Premier League' }],
    events: [
      espnEvent('Arsenal', 'Chelsea', '2026-12-16T20:00:00Z'),
      espnEvent('Liverpool', 'Everton', '2026-12-14T20:00:00Z', 'post'),
      espnEvent('Spurs', 'West Ham', '2026-12-15T07:00:00Z', 'in'),
    ],
  };
  const matches = parseEspnScoreboard(
    data,
    { sportLabel: 'Labdarúgás', leagueLabel: 'Premier League' },
    now
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].homeTeam, 'Arsenal');
  assert.equal(matches[0].league, 'English Premier League');
});

test('Sport: meccslista részleges hibával is visszajön, jelzéssel', async () => {
  const now = new Date('2026-12-15T08:00:00Z');
  const mockFetch = (async (input: string | URL | Request) => {
    const url = input.toString();
    if (url.includes('/nba/')) return new Response('err', { status: 500 });
    const slug = url.split('/sports/')[1]?.split('/scoreboard')[0] || 'x';
    return jsonResponse({
      events: [
        espnEvent(`${slug} Hazai A`, `${slug} Vendég A`, '2026-12-16T18:00:00Z'),
        espnEvent(`${slug} Hazai B`, `${slug} Vendég B`, '2026-12-17T18:00:00Z'),
      ],
    });
  }) as unknown as typeof fetch;

  const result = await fetchUpcomingMatches(mockFetch, now);
  assert.equal(result.ok, true);
  assert.ok(result.matches.length >= 10, `legalább 10 meccs: ${result.matches.length}`);
  assert.ok(result.partialError?.includes('Részleges meccslista'));
  assert.ok(result.matches.every((m) => Date.parse(m.startsAt) > now.getTime()));
});

test('Tippmix: min. 10 pontos eredmény elemzés nélkül, csoportosítva, 500 Ft', () => {
  const matches: UpcomingMatch[] = Array.from({ length: 12 }, (_, i) => ({
    sport: i < 10 ? 'Labdarúgás' : 'Kosárlabda',
    league: i < 10 ? 'Premier League' : 'NBA',
    homeTeam: `Hazai ${i}`,
    awayTeam: `Vendég ${i}`,
    startsAt: '2026-12-16T20:00:00.000Z',
  }));
  const ticket = formatTippmixTicket(matches);
  const scoreLines = ticket.split('\n').filter((l) => /: \d+–\d+$/.test(l));
  assert.ok(scoreLines.length >= 10, `pontos eredmények: ${scoreLines.length}`);
  assert.ok(ticket.includes('500 Ft'));
  assert.ok(ticket.includes('Labdarúgás – Premier League:'));
  assert.ok(ticket.includes('Kosárlabda – NBA:'));
  assert.ok(ticket.includes('Várható nyeremény: odds-adat hiányában nem számolható'));
  assert.ok(!/elemzés|indoklás|mert /i.test(ticket.replace('elemzés nélkül', '')));
});

test('Tippmix: kevés valós meccsnél részleges szelvény őszinte jelzéssel', () => {
  const matches: UpcomingMatch[] = Array.from({ length: 3 }, (_, i) => ({
    sport: 'Labdarúgás',
    league: 'NB I',
    homeTeam: `Hazai ${i}`,
    awayTeam: `Vendég ${i}`,
    startsAt: '2026-12-16T20:00:00.000Z',
  }));
  const ticket = formatTippmixTicket(matches);
  assert.ok(ticket.includes('Részleges szelvény: csak 3 valós jövőbeli eseményt'));
  assert.equal(formatTippmixTicket([]).includes('kitalált párosítás nélkül'), true);
});

/* ---------- 7+22: Kanban ---------- */

test('Kanban: létrehozás -> mozgatás -> lista mindig aktuális állapotot mutat', async () => {
  await withTempEnv(async () => {
    updateState((s) => {
      s.kanban = [];
    });
    const agent = getState().agents[0];

    const created = await executeAgentTool({
      agent,
      toolName: 'kanban_create',
      args: { title: 'teszt kártya lánc' },
      isolationMode: 'main_host',
    });
    assert.equal(created.step.ok, true);
    const cardId = String((created.step.args as Record<string, unknown>).cardId);
    assert.ok(cardId.startsWith('card-'));
    assert.ok(created.observation.includes(cardId));

    const moved = await executeAgentTool({
      agent,
      toolName: 'kanban_move',
      args: { cardId, status: 'folyamatban' },
      isolationMode: 'main_host',
    });
    assert.equal(moved.step.ok, true);
    assert.ok(moved.observation.includes('in_progress'));
    assert.equal(getState().kanban.find((c) => c.id === cardId)?.status, 'in_progress');

    const listed = await executeAgentTool({
      agent,
      toolName: 'kanban_list',
      args: {},
      isolationMode: 'main_host',
    });
    const inProgressSection = listed.observation.split('in_progress (')[1] || '';
    assert.ok(inProgressSection.includes(cardId), 'lista in_progress oszlopban mutatja');
    const todoSection = listed.observation.split('todo (')[1]?.split('in_progress')[0] || '';
    assert.ok(!todoSection.includes(cardId), 'lista nem mutatja todo-ban mozgatás után');

    const done = await executeAgentTool({
      agent,
      toolName: 'kanban_move',
      args: { cardId, status: 'done' },
      isolationMode: 'main_host',
    });
    assert.equal(done.step.ok, true);
    const listed2 = await executeAgentTool({
      agent,
      toolName: 'kanban_list',
      args: {},
      isolationMode: 'main_host',
    });
    assert.ok((listed2.observation.split('done (')[1] || '').includes(cardId));
  });
});

test('Kanban: létrehozás cél státusszal egy lépésben; érvénytelen státusz hiba', async () => {
  await withTempEnv(async () => {
    updateState((s) => {
      s.kanban = [];
    });
    const agent = getState().agents[0];
    const created = await executeAgentTool({
      agent,
      toolName: 'kanban_create',
      args: { title: 'azonnal kész kártya', status: 'done' },
      isolationMode: 'main_host',
    });
    assert.equal(created.step.ok, true);
    const cardId = String((created.step.args as Record<string, unknown>).cardId);
    assert.equal(getState().kanban.find((c) => c.id === cardId)?.status, 'done');

    const bad = await executeAgentTool({
      agent,
      toolName: 'kanban_move',
      args: { cardId, status: 'valahol' },
      isolationMode: 'main_host',
    });
    assert.equal(bad.step.ok, false);
    assert.ok(bad.observation.includes('Érvénytelen Kanban státusz'));
    assert.equal(getState().kanban.find((c) => c.id === cardId)?.status, 'done');

    assert.equal(normalizeKanbanStatus('in-progress'), 'in_progress');
    assert.equal(normalizeKanbanStatus('kész'), 'done');
    assert.equal(normalizeKanbanStatus('teendő'), 'todo');
  });
});

test('Kanban: többlépéses lánc egy válaszban sorban lefut (create+move+list)', async () => {
  await withTempEnv(async () => {
    const state = createInitialState();
    state.settings.ollamaOnlyMode = true;
    state.kanban = [];
    resetInMemoryStateForTests(state);
    const agent = state.agents[0];

    let call = 0;
    const result = await runAgentWithTools({
      agent,
      prompt: 'Hozz létre egy "lánc teszt" Kanban kártyát, mozgasd in_progress-be, majd listázd!',
      complexity: 'simple',
      isolationMode: 'main_host',
      routerDeps: {
        callProvider: async () => {
          call += 1;
          if (call === 1) {
            return {
              text: [
                '<tool_call>{"name":"kanban_create","args":{"title":"lánc teszt"}}</tool_call>',
                '<tool_call>{"name":"kanban_move","args":{"cardId":"{{cardId}}","status":"in_progress"}}</tool_call>',
                '<tool_call>{"name":"kanban_list","args":{}}</tool_call>',
              ].join('\n'),
              inputTokens: 10,
              outputTokens: 10,
            };
          }
          return {
            text: 'Kész: a lánc teszt kártya in_progress oszlopban van, a lista visszaigazolta.',
            inputTokens: 10,
            outputTokens: 10,
          };
        },
      },
    });

    const card = getState().kanban.find((c) => c.title === 'lánc teszt');
    assert.ok(card, 'kártya létrejött');
    assert.equal(card?.status, 'in_progress', 'mozgatás is lefutott a láncban');
    assert.deepEqual(
      result.toolTrace.map((t) => t.tool),
      ['kanban_create', 'kanban_move', 'kanban_list']
    );
    assert.ok(result.toolTrace.every((t) => t.ok));
  });
});
