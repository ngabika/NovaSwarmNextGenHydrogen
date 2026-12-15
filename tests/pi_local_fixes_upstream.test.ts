import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildGatewaySystemInstruction } from '../server/gateway/openaiProxy';
import { fetchUpcomingMatches } from '../server/integrations/liveDataSuite';
import {
  clearResponseCache,
  computeTrigramFreq,
  findSemanticCacheHit,
  responseCache,
} from '../server/providers/responseCache';

test('Pi fix: semantic cache does not return previous answer for a different question', () => {
  clearResponseCache();
  const stored =
    'user: Milyen az időjárás Újpesten holnap, és kell-e esernyő a reggeli induláshoz?';
  responseCache.set('k1', {
    text: 'Holnap eső várható.',
    provider: 'bedrock',
    model: 'test',
    estimatedCostUsd: 0,
    expiresAt: Date.now() + 60_000,
    normPrompt: stored.toLowerCase(),
    trigrams: computeTrigramFreq(stored.toLowerCase()),
    preset: 'fast',
  });
  // Same conversation history, different final question (observed live bug).
  const different =
    'user: Milyen az időjárás Újpesten holnap, és kell-e esernyő a reggeli induláshoz? assistant: Holnap eső várható. user: És mennyi a napi költségkeretem dollárban?';
  assert.equal(findSemanticCacheHit(different, 'fast'), null);
  // Exact same prompt still hits.
  assert.equal(findSemanticCacheHit(stored, 'fast')?.text, 'Holnap eső várható.');
  clearResponseCache();
});

test('Pi fix: gateway injects identity and Budapest date/time', () => {
  const out = buildGatewaySystemInstruction(['Extra szabály.'], new Date('2026-12-15T05:00:00Z'));
  assert.ok(out.includes('Te a NovaSwarm vagy'));
  assert.ok(out.includes('Europe/Budapest'));
  assert.ok(out.includes('2026'));
  assert.ok(out.includes('12'));
  assert.ok(out.includes('15'));
  assert.ok(out.endsWith('Extra szabály.'));
});

test('Pi fix: ESPN upcoming matches use month form, not rejected date range', async () => {
  const urls: string[] = [];
  const mockFetch = (async (input: string | URL | Request) => {
    urls.push(input.toString());
    return new Response(JSON.stringify({ events: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  await fetchUpcomingMatches(mockFetch, new Date('2026-12-15T08:00:00Z'));
  assert.ok(urls.length > 0);
  for (const url of urls) {
    assert.match(url, /dates=202612(&|$)/);
    assert.ok(!/dates=\d{8}-\d{8}/.test(url), `range form rejected by ESPN: ${url}`);
  }
});

test('Pi fix: update.sh re-execs when it changed during pull and warns without service', () => {
  const script = fs.readFileSync(new URL('../update.sh', import.meta.url), 'utf8');
  assert.ok(script.includes('NOVASWARM_UPDATE_REEXEC'));
  assert.ok(script.includes('exec bash'));
  assert.ok(script.includes('nem található, a szolgáltatás nem indult újra'));
  // pipefail + grep -q SIGPIPE made the restart branch silently skip.
  assert.ok(!script.includes('list-unit-files | grep -q'));
  assert.ok(script.includes('wait_for_healthz'));
});
