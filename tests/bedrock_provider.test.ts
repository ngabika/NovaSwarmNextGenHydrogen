import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addProviderKey,
  buildBedrockAllowedHosts,
  discoverModels,
  parseBedrockKeyAndRegion,
  PROVIDER_ALLOWED_HOSTS,
  removeProviderKey,
  resetKeyCursorsForTests,
  selectModelForProvider,
} from '../server/providers/router';
import { safeFetch, SafeFetchError } from '../server/security/safeFetch';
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

test('SSRF allowlist permits validated Bedrock hosts and still blocks non-Bedrock amazonaws.com hosts', async () => {
  const bedrockHosts = buildBedrockAllowedHosts('us-east-1');
  assert.deepEqual(bedrockHosts, [
    'bedrock.us-east-1.amazonaws.com',
    'bedrock-runtime.us-east-1.amazonaws.com',
  ]);
  assert.throws(() => buildBedrockAllowedHosts('*.amazonaws.com'), /Érvénytelen/);
  assert.throws(() => buildBedrockAllowedHosts('us-east-1.evil.com'), /Érvénytelen/);

  const allowedHosts = [...PROVIDER_ALLOWED_HOSTS, ...bedrockHosts];
  const mockDns = async () => [{ address: '54.239.28.85', family: 4 }];
  const mockFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        output: { message: { content: [{ text: 'Szia Bedrock!' }] } },
        usage: { inputTokens: 4, outputTokens: 2 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  // Bedrock converse passes fixed-host allowlist (no HOST_NOT_ALLOWED)
  const converseRes = await safeFetch(
    'https://bedrock-runtime.us-east-1.amazonaws.com/model/amazon.nova-lite-v1%3A0/converse',
    {
      profile: 'fixed-host',
      allowedHosts,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ABSK_TEST' },
      body: JSON.stringify({ messages: [{ role: 'user', content: [{ text: 'hi' }] }] }),
      dnsLookup: mockDns,
      fetchImpl: mockFetch,
      skipAudit: true,
    }
  );
  assert.equal(converseRes.status, 200);

  // Bedrock discovery passes fixed-host allowlist
  const discoveryRes = await safeFetch(
    'https://bedrock.us-east-1.amazonaws.com/foundation-models?byOutputModality=TEXT',
    {
      profile: 'fixed-host',
      allowedHosts,
      headers: { Authorization: 'Bearer ABSK_TEST' },
      dnsLookup: mockDns,
      fetchImpl: mockFetch,
      skipAudit: true,
    }
  );
  assert.equal(discoveryRes.status, 200);

  // Non-Bedrock amazonaws.com hosts remain strictly blocked
  for (const blockedUrl of [
    'https://s3.us-east-1.amazonaws.com/secret-bucket',
    'https://ec2.us-east-1.amazonaws.com/',
    'https://bedrock-runtime.eu-west-1.amazonaws.com/model/test/converse',
  ]) {
    await assert.rejects(
      () =>
        safeFetch(blockedUrl, {
          profile: 'fixed-host',
          allowedHosts,
          dnsLookup: mockDns,
          fetchImpl: mockFetch,
          skipAudit: true,
        }),
      (err: unknown) => err instanceof SafeFetchError && err.code === 'HOST_NOT_ALLOWED'
    );
  }
});
