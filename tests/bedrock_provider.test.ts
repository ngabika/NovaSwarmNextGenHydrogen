import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addProviderKey,
  discoverModels,
  parseBedrockKeyAndRegion,
  removeProviderKey,
  resetKeyCursorsForTests,
  selectModelForProvider,
} from '../server/providers/router';
import { getState, updateState } from '../server/state/store';

test('parseBedrockKeyAndRegion handles default region, region::key prefix, and rejects invalid regions', () => {
  const prev = process.env.AWS_BEDROCK_REGION;
  try {
    delete process.env.AWS_BEDROCK_REGION;
    assert.deepEqual(parseBedrockKeyAndRegion('ABSKtestkey123'), {
      region: 'us-east-1',
      apiKey: 'ABSKtestkey123',
    });

    assert.deepEqual(parseBedrockKeyAndRegion('eu-central-1::ABSKfrankfurt999'), {
      region: 'eu-central-1',
      apiKey: 'ABSKfrankfurt999',
    });

    assert.throws(() => parseBedrockKeyAndRegion('evil.com/path::ABSKbad'), /Érvénytelen/);
    assert.throws(() => parseBedrockKeyAndRegion('us-east-1.attacker.tld::ABSKbad'), /Érvénytelen/);
  } finally {
    if (prev !== undefined) process.env.AWS_BEDROCK_REGION = prev;
    else delete process.env.AWS_BEDROCK_REGION;
  }
});

test('Bedrock key pool, model selection, and mocked discovery (200 + scoped 403 fallback)', async () => {
  resetKeyCursorsForTests();
  const entry = addProviderKey('bedrock', 'eu-central-1::ABSK_FAKE_KEY_12345', 'AWS Bedrock Teszt');
  assert.ok(entry.id);
  assert.equal(entry.maskedKey.includes('ABSK_FAKE_KEY_12345'), false);

  try {
    const state = getState();
    assert.equal(
      selectModelForProvider('bedrock', 'complex', state, 'amazon.nova-pro-v1:0'),
      'amazon.nova-pro-v1:0'
    );
    assert.equal(
      selectModelForProvider(
        'bedrock',
        'complex',
        state,
        'eu.anthropic.claude-3-7-sonnet-20250219-v1:0'
      ),
      'eu.anthropic.claude-3-7-sonnet-20250219-v1:0'
    );

    const calls: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://bedrock.eu-central-1.amazonaws.com/foundation-models')) {
        const auth = new Headers(init?.headers).get('authorization');
        assert.equal(auth, 'Bearer ABSK_FAKE_KEY_12345');
        return new Response(
          JSON.stringify({
            modelSummaries: [
              { modelId: 'amazon.nova-pro-v1:0', modelName: 'Amazon Nova Pro' },
              { modelId: 'amazon.nova-lite-v1:0', modelName: 'Amazon Nova Lite' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    };

    const res = await discoverModels({ fetchFn: mockFetch });
    assert.ok(calls.some((u) => u.includes('bedrock.eu-central-1.amazonaws.com')));
    assert.ok(res.models.some((m) => m.provider === 'bedrock' && m.id === 'amazon.nova-pro-v1:0'));

    // Scoped runtime-only key (HTTP 403 on ListFoundationModels) still registers Nova fallbacks
    updateState((s) => {
      s.discoveredModels = s.discoveredModels.filter((m) => m.provider !== 'bedrock');
    });
    const res403 = await discoverModels({
      fetchFn: async (input) => {
        const url = String(input);
        if (url.startsWith('https://bedrock.eu-central-1.amazonaws.com/foundation-models')) {
          return new Response('AccessDenied', { status: 403 });
        }
        return new Response('{}', { status: 404 });
      },
    });
    assert.ok(
      res403.models.some((m) => m.provider === 'bedrock' && m.id === 'amazon.nova-lite-v1:0')
    );
  } finally {
    removeProviderKey('bedrock', entry.id);
  }
});
