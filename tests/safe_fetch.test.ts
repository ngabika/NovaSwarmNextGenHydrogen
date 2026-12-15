import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  classifyIpAddress,
  normalizeObfuscatedIpv4,
  safeFetch,
  SafeFetchError,
} from '../server/security/safeFetch';

function walkServerTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkServerTs(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

describe('safeFetch centralized outbound HTTP security layer', () => {
  it('static guard: zero direct fetch/http.request/https.request/undici calls under server/ outside safeFetch.ts', () => {
    const files = walkServerTs(path.join(process.cwd(), 'server'));
    const offenders: string[] = [];
    for (const file of files) {
      const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
      if (rel === 'server/security/safeFetch.ts') continue;
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // Ignore single-line comments and defensiveSuite HTML injection fixture string
        if (/^\s*\/\//.test(line)) continue;
        if (rel.startsWith('server/security/defensiveSuite') && line.includes('evil.invalid'))
          continue;
        if (
          /\bfetch\s*\(|\bhttp\.request\s*\(|\bhttps\.request\s*\(|from\s+['"]undici['"]/.test(line)
        ) {
          offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
        }
      }
    }
    assert.deepEqual(
      offenders,
      [],
      `Direct outbound HTTP found outside safeFetch.ts:\n${offenders.join('\n')}`
    );
  });

  it('normalizes obfuscated IPv4 encodings (decimal, hex, octal, short, IPv6-mapped)', () => {
    assert.equal(normalizeObfuscatedIpv4('2130706433'), '127.0.0.1');
    assert.equal(normalizeObfuscatedIpv4('0x7f000001'), '127.0.0.1');
    assert.equal(normalizeObfuscatedIpv4('0177.0.0.1'), '127.0.0.1');
    assert.equal(normalizeObfuscatedIpv4('127.1'), '127.0.0.1');
    assert.equal(normalizeObfuscatedIpv4('::ffff:127.0.0.1'), '127.0.0.1');
    assert.equal(normalizeObfuscatedIpv4('::ffff:7f00:1'), '127.0.0.1');
    assert.equal(classifyIpAddress('169.254.169.254').kind, 'metadata');
    assert.equal(classifyIpAddress('fd00:ec2::254').kind, 'metadata');
    assert.equal(classifyIpAddress('192.168.1.50').kind, 'private_rfc1918');
  });

  it('blocks non-http protocols, userinfo tricks, loopback, metadata, and private IPs on public profile', async () => {
    const blockedUrls = [
      'file:///etc/passwd',
      'ftp://example.com/a',
      'gopher://example.com/1',
      'https://user:pass@example.com/',
      'http://127.0.0.1:3000/api/state',
      'http://localhost:8080/x',
      'http://2130706433/',
      'http://0x7f000001/',
      'http://169.254.169.254/latest/meta-data/',
      'http://metadata.google.internal/',
      'http://192.168.1.10/status',
      'http://10.0.0.5/internal',
      'http://[::ffff:127.0.0.1]/',
    ];
    for (const url of blockedUrls) {
      await assert.rejects(
        () =>
          safeFetch(url, {
            profile: 'public',
            skipAudit: true,
            fetchImpl: async () => new Response('ok'),
          }),
        SafeFetchError,
        `Expected blocked URL: ${url}`
      );
    }
  });

  it('blocks DNS rebinding when second resolution flips to private/loopback IP', async () => {
    let calls = 0;
    const dnsLookup = async () => {
      calls++;
      return calls === 1
        ? [{ address: '93.184.216.34', family: 4 }]
        : [{ address: '127.0.0.1', family: 4 }];
    };
    await assert.rejects(
      () =>
        safeFetch('https://rebind.example.com/data', {
          profile: 'public',
          dnsLookup,
          skipAudit: true,
          fetchImpl: async () => new Response('secret'),
        }),
      (err: unknown) => err instanceof SafeFetchError && err.code === 'DNS_REBIND_BLOCKED'
    );
  });

  it('blocks redirect to internal IP and strips Authorization header on cross-origin redirect', async () => {
    let capturedHeaders: Record<string, string> = {};
    const mockFetch: typeof fetch = async (input, init) => {
      const u = String(input);
      if (u.startsWith('https://a.example.com/')) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://b.example.com/final' },
        });
      }
      if (u.startsWith('https://b.example.com/')) {
        capturedHeaders = (init?.headers || {}) as Record<string, string>;
        return new Response('ok', { status: 200 });
      }
      return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } });
    };
    const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];

    const res = await safeFetch('https://a.example.com/start', {
      profile: 'public',
      dnsLookup: publicDns,
      fetchImpl: mockFetch,
      headers: { Authorization: 'Bearer topsecret', Accept: 'text/plain' },
      skipAudit: true,
    });
    assert.equal(res.status, 200);
    assert.equal(capturedHeaders.Authorization, undefined);
    assert.equal(capturedHeaders.Accept, 'text/plain');

    await assert.rejects(
      () =>
        safeFetch('https://evil.example.com/redir', {
          profile: 'public',
          dnsLookup: publicDns,
          fetchImpl: mockFetch,
          skipAudit: true,
        }),
      SafeFetchError
    );
  });

  it('enforces response byte cap, timeout, LAN profile allowlist, and Telegram fixed-host profile', async () => {
    const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];

    // Byte cap exceeded (streamed)
    await assert.rejects(
      () =>
        safeFetch('https://big.example.com/file', {
          profile: 'public',
          dnsLookup: publicDns,
          maxBytes: 1024,
          skipAudit: true,
          fetchImpl: async () => new Response('x'.repeat(4096)),
        }),
      (err: unknown) => err instanceof SafeFetchError && err.code === 'RESPONSE_TOO_LARGE'
    );

    // Timeout
    await assert.rejects(
      () =>
        safeFetch('https://slow.example.com/', {
          profile: 'public',
          dnsLookup: publicDns,
          timeoutMs: 200,
          skipAudit: true,
          fetchImpl: async (_u, init) =>
            new Promise((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
            }),
        }),
      Error
    );

    // LAN profile allows configured RFC1918 device, blocks unconfigured one
    const lanOk = await safeFetch('http://192.168.1.50:8123/api/', {
      profile: 'lan',
      allowedLanHosts: ['192.168.1.50'],
      skipAudit: true,
      fetchImpl: async () => new Response('{"ok":true}', { status: 200 }),
    });
    assert.equal(lanOk.status, 200);

    await assert.rejects(
      () =>
        safeFetch('http://192.168.1.99/admin', {
          profile: 'lan',
          allowedLanHosts: ['192.168.1.50'],
          skipAudit: true,
          fetchImpl: async () => new Response('no'),
        }),
      SafeFetchError
    );

    // fixed-host Telegram profile allows api.telegram.org and blocks others
    const tgOk = await safeFetch('https://api.telegram.org/bot123/getMe', {
      profile: 'fixed-host',
      allowedHosts: ['api.telegram.org'],
      dnsLookup: publicDns,
      skipAudit: true,
      fetchImpl: async () => new Response('{"ok":true}', { status: 200 }),
    });
    assert.equal(tgOk.status, 200);

    await assert.rejects(
      () =>
        safeFetch('https://evil.telegram.org/bot123/getMe', {
          profile: 'fixed-host',
          allowedHosts: ['api.telegram.org'],
          dnsLookup: publicDns,
          skipAudit: true,
          fetchImpl: async () => new Response('no'),
        }),
      SafeFetchError
    );
  });
});
