import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dedupeUnknownLanMacs,
  selectNewLanAlerts,
  parseTrustMacs,
} from '../server/power/autonomyRulesEngine/part2';

const devices = [
  { ip: '192.168.1.140', mac: 'E2:71:F7:20:3B:02' },
  { ip: '192.168.1.1', mac: '10:d7:b0:9a:65:fd' },
  { ip: 'fe80::12d7:b0ff:fe9a:65fd', mac: '10:d7:b0:9a:65:fd' },
  { ip: '192.168.1.88', mac: 'dc:a6:32:b1:f6:5e' },
  { ip: '192.168.1.99', mac: 'not-a-mac' },
];

test('LAN sentinel dedupes IPv4/IPv6 by MAC and drops trusted', () => {
  const unknown = dedupeUnknownLanMacs(devices, ['dc:a6:32:b1:f6:5e']);
  assert.deepEqual(unknown, [
    { ip: '192.168.1.140', mac: 'e2:71:f7:20:3b:02' },
    { ip: '192.168.1.1', mac: '10:d7:b0:9a:65:fd' },
  ]);
});

test('LAN sentinel alerts only once per unknown MAC', () => {
  const unknown = dedupeUnknownLanMacs(devices, []);
  assert.equal(selectNewLanAlerts(unknown, []).length, 3);
  assert.deepEqual(
    selectNewLanAlerts(unknown, unknown.map((u) => u.mac)),
    []
  );
  assert.equal(selectNewLanAlerts(unknown, ['10:D7:B0:9A:65:FD']).length, 2);
});

test('/trustmac parses multiple MACs, dedupes, drops junk', () => {
  assert.deepEqual(
    parseTrustMacs('e2:71:f7:20:3b:02, 10:d7:b0:9a:65:fd e2:71:f7:20:3b:02 junk'),
    ['e2:71:f7:20:3b:02', '10:d7:b0:9a:65:fd']
  );
  assert.deepEqual(parseTrustMacs('hello'), []);
});
