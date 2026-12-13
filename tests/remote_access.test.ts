import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import express from 'express';
import http from 'node:http';
import {
  approvePendingDevice,
  buildCanonicalRequestString,
  completePairingRequest,
  evaluateConnectionLadder,
  expireInactiveDevices,
  getDiscoveryDocument,
  getDynamicAllowedHosts,
  hasDeviceRole,
  isCgnatIp,
  issueStepUpChallenge,
  listPairedDevices,
  openPairingWindow,
  resetRemoteAccessForTests,
  revokeDevice,
  runRemoteDoctor,
  updateDeviceRole,
  updateRemoteConfig,
  verifySignedDeviceRequest,
  verifyStepUpSignature,
} from '../server/remote/remoteAccessEngine';
import {
  createMobileApiV1Router,
  createRemoteAdminRouter,
} from '../server/routes/mobileApiV1Router';

function makeDeviceKeypair() {
  return crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

function signRequest(params: {
  privateKeyPem: string;
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  bodyText: string;
}): string {
  const canonical = buildCanonicalRequestString(params);
  return crypto.sign(null, Buffer.from(canonical, 'utf8'), params.privateKeyPem).toString('base64');
}

test('Remote access discovery is minimal, opt-in disabled by default, and leaks no secrets', () => {
  resetRemoteAccessForTests();
  const disc = getDiscoveryDocument();
  assert.equal(disc.pairingWindowOpen, false);
  assert.equal(disc.mdnsService, '_novaswarm._tcp');
  assert.ok(disc.fingerprint.length > 10);
  assert.equal('pairingToken' in disc, false);
  assert.equal('privateKey' in disc, false);
});

test('Pairing window enforces single-use token, Ed25519 verification, replay protection, RBAC, step-up, and immediate revocation', () => {
  resetRemoteAccessForTests();
  const keys = makeDeviceKeypair();
  const qr = openPairingWindow({ requestedRole: 'operator' });

  // Wrong token fails
  assert.throws(() =>
    completePairingRequest({
      pairingToken: 'wrong-token',
      deviceName: 'Phone',
      devicePublicKeyPem: keys.publicKey,
    })
  );

  // Valid token succeeds and immediately invalidates the window
  const paired = completePairingRequest({
    pairingToken: qr.pairingToken,
    deviceName: 'Pixel 9',
    devicePublicKeyPem: keys.publicKey,
    allowedHost: 'pixel9.tailnet.ts.net',
  });
  assert.equal(paired.device.status, 'pending');
  assert.throws(() =>
    completePairingRequest({
      pairingToken: qr.pairingToken,
      deviceName: 'Replay Phone',
      devicePublicKeyPem: keys.publicKey,
    })
  );

  // Owner approves -> dynamic host allowlist expands
  const active = approvePendingDevice(paired.device.id);
  assert.equal(active.status, 'active');
  assert.ok(getDynamicAllowedHosts().includes('pixel9.tailnet.ts.net'));

  // Signed request passes once, replay nonce is rejected
  const ts = String(Date.now());
  const nonce = 'nonce-' + crypto.randomBytes(8).toString('hex');
  const sig = signRequest({
    privateKeyPem: keys.privateKey,
    method: 'GET',
    path: '/api/v1/overview',
    timestamp: ts,
    nonce,
    bodyText: '',
  });
  const ok1 = verifySignedDeviceRequest({
    deviceId: active.id,
    timestamp: ts,
    nonce,
    signatureBase64: sig,
    method: 'GET',
    path: '/api/v1/overview',
    bodyText: '',
  });
  assert.equal(ok1.ok, true);

  const replay = verifySignedDeviceRequest({
    deviceId: active.id,
    timestamp: ts,
    nonce,
    signatureBase64: sig,
    method: 'GET',
    path: '/api/v1/overview',
    bodyText: '',
  });
  assert.equal(replay.ok, false);

  // Expired timestamp rejected
  const oldTs = String(Date.now() - 10 * 60 * 1000);
  const oldNonce = 'old-' + crypto.randomBytes(8).toString('hex');
  const oldSig = signRequest({
    privateKeyPem: keys.privateKey,
    method: 'GET',
    path: '/api/v1/overview',
    timestamp: oldTs,
    nonce: oldNonce,
    bodyText: '',
  });
  assert.equal(
    verifySignedDeviceRequest({
      deviceId: active.id,
      timestamp: oldTs,
      nonce: oldNonce,
      signatureBase64: oldSig,
      method: 'GET',
      path: '/api/v1/overview',
      bodyText: '',
    }).ok,
    false
  );

  // Role escalation check & step-up single-use verification
  assert.equal(hasDeviceRole(active, 'operator'), true);
  assert.equal(hasDeviceRole(active, 'full'), false);
  updateDeviceRole(active.id, 'full');
  assert.equal(hasDeviceRole(active, 'full'), true);

  const ch = issueStepUpChallenge(active.id, 'unlock_lockdown');
  const chSig = crypto
    .sign(null, Buffer.from(`STEPUP:${ch.id}:${ch.scope}:${ch.nonce}`, 'utf8'), keys.privateKey)
    .toString('base64');
  assert.equal(
    verifyStepUpSignature({
      challengeId: ch.id,
      deviceId: active.id,
      signatureBase64: chSig,
      expectedScope: 'unlock_lockdown',
    }),
    true
  );
  // Single use: second verify fails
  assert.equal(
    verifyStepUpSignature({
      challengeId: ch.id,
      deviceId: active.id,
      signatureBase64: chSig,
      expectedScope: 'unlock_lockdown',
    }),
    false
  );

  // Immediate revocation removes dynamic host and blocks further signed requests
  revokeDevice(active.id);
  assert.equal(getDynamicAllowedHosts().includes('pixel9.tailnet.ts.net'), false);
  const afterRevoke = verifySignedDeviceRequest({
    deviceId: active.id,
    timestamp: String(Date.now()),
    nonce: 'postrev-' + crypto.randomBytes(8).toString('hex'),
    signatureBase64: sig,
    method: 'GET',
    path: '/api/v1/overview',
    bodyText: '',
  });
  assert.equal(afterRevoke.ok, false);
});

test('Inactive device expiry, CGNAT detection, connection ladder, and remote doctor report', () => {
  resetRemoteAccessForTests();
  const keys = makeDeviceKeypair();
  const qr = openPairingWindow();
  const paired = completePairingRequest({
    pairingToken: qr.pairingToken,
    deviceName: 'Old Tablet',
    devicePublicKeyPem: keys.publicKey,
    autoApprove: true,
  });
  const futureMs = Date.now() + 91 * 24 * 60 * 60 * 1000;
  assert.equal(expireInactiveDevices(futureMs), 1);
  assert.equal(listPairedDevices().find((d) => d.id === paired.device.id)?.status, 'expired');

  assert.equal(isCgnatIp('100.64.12.3'), true);
  assert.equal(isCgnatIp('192.168.1.1'), true);
  assert.equal(isCgnatIp('8.8.8.8'), false);

  updateRemoteConfig({
    enabled: true,
    tailscaleEnabled: true,
    tailscaleHost: 'node.tailnet.ts.net',
    wireguardEnabled: true,
    wireguardEndpoint: 'home.duckdns.org:51820',
    relayEnabled: true,
    relayUrl: 'wss://relay.example.com',
  });
  const ladder = evaluateConnectionLadder({
    lan: false,
    tailscale: true,
    wireguard: true,
    relay: true,
  });
  assert.equal(ladder.selectedRoute, 'tailscale');

  const doctor = runRemoteDoctor({
    wanIp: '100.64.5.10',
    publicIp: '203.0.113.5',
    wireguardUp: true,
    tailscaleUp: true,
    upnpOk: false,
    relayUp: true,
    clockSkewSec: 2,
  });
  assert.equal(doctor.cgnatDetected, true);
  assert.ok(doctor.checks.length >= 6);
});

test('Mobile API v1 rejects unsigned requests and owner /api/remote blocks agent tool tamper', async () => {
  resetRemoteAccessForTests();
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v1',
    createMobileApiV1Router(() => {})
  );
  app.use(
    '/api/remote',
    createRemoteAdminRouter(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as { port: number }).port;

  try {
    const unsigned = await fetch(`http://127.0.0.1:${port}/api/v1/overview`);
    assert.equal(unsigned.status, 401);

    const tamper = await fetch(`http://127.0.0.1:${port}/api/remote/pairing/open`, {
      method: 'POST',
      headers: { 'x-novaswarm-tool': 'agent-test', 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(tamper.status, 403);
  } finally {
    server.close();
  }
});
