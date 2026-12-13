import express from 'express';
import {
  approvePendingDevice,
  checkIdempotency,
  closePairingWindow,
  completePairingRequest,
  evaluateConnectionLadder,
  getDiscoveryDocument,
  getDynamicAllowedHosts,
  getMdnsAdvertisement,
  getRemoteConfig,
  getRemoteEventsSince,
  hasDeviceRole,
  issueStepUpChallenge,
  listPairedDevices,
  MOBILE_API_VERSION,
  openPairingWindow,
  revokeDevice,
  runRemoteDoctor,
  storeIdempotency,
  updateDeviceRole,
  updateRemoteConfig,
  verifySignedDeviceRequest,
  verifyStepUpSignature,
  emitRemoteEvent,
  type DeviceRole,
  type PairedDevice,
  type RemoteRouteKind,
  type StepUpChallenge,
} from '../remote/remoteAccessEngine';
import {
  activateEmergencyLockdown,
  isSystemLockedDown,
  unlockEmergencyLockdown,
} from '../security/totalAutonomy';
import { getState } from '../state/store';
import { getBrowserSession } from '../muse/browserController';
import { handleApiError } from './routeError';

interface AuthenticatedMobileRequest extends express.Request {
  remoteDevice?: PairedDevice;
}

const VALID_ROLES = new Set<DeviceRole>(['full', 'operator', 'approver', 'viewer']);

function requireDeviceAuth(minRole: DeviceRole = 'viewer') {
  return (req: AuthenticatedMobileRequest, res: express.Response, next: express.NextFunction) => {
    const deviceId = String(req.headers['x-ns-device-id'] || '').trim();
    const timestamp = String(req.headers['x-ns-timestamp'] || '').trim();
    const nonce = String(req.headers['x-ns-nonce'] || '').trim();
    const signatureBase64 = String(req.headers['x-ns-signature'] || '').trim();
    const route = String(req.headers['x-ns-route'] || 'lan').trim() as RemoteRouteKind;

    if (!deviceId || !timestamp || !nonce || !signatureBase64) {
      return res.status(401).json({
        error:
          'A távoli végpont mindig Ed25519 eszköz-hitelesítést kér (nincs jelszó nélküli távoli mód).',
      });
    }

    const bodyText =
      req.method === 'GET' || req.method === 'HEAD' ? '' : JSON.stringify(req.body ?? {});
    const verified = verifySignedDeviceRequest({
      deviceId,
      timestamp,
      nonce,
      signatureBase64,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      bodyText,
      route,
    });
    if (!verified.ok) {
      return res.status(verified.status).json({ error: verified.error });
    }
    if (!hasDeviceRole(verified.device, minRole)) {
      return res.status(403).json({
        error: `Elégtelen jogosultsági szint (szükséges: ${minRole}, aktuális: ${verified.device.role}).`,
      });
    }
    req.remoteDevice = verified.device;
    next();
  };
}

/**
 * Versioned Mobile API (`/api/v1`).
 * Never inherits LAN password-less mode; every protected route requires Ed25519 device signature.
 */
export function createMobileApiV1Router(
  broadcastEvent: (type: string, payload?: unknown) => void
): express.Router {
  const router = express.Router();

  router.get('/meta', (_req, res) => {
    res.json(getDiscoveryDocument());
  });

  router.post('/pair/complete', (req, res) => {
    try {
      const body = (req.body || {}) as {
        pairingToken?: string;
        deviceName?: string;
        devicePublicKeyPem?: string;
        platform?: 'android' | 'other';
        requestedRole?: DeviceRole;
      };
      const out = completePairingRequest({
        pairingToken: String(body.pairingToken || ''),
        deviceName: String(body.deviceName || 'Android telefon'),
        devicePublicKeyPem: String(body.devicePublicKeyPem || ''),
        platform: body.platform || 'android',
        requestedRole:
          body.requestedRole && VALID_ROLES.has(body.requestedRole)
            ? body.requestedRole
            : undefined,
        autoApprove: false,
      });
      broadcastEvent('state:updated');
      res.status(201).json({
        ok: true,
        apiVersion: MOBILE_API_VERSION,
        device: {
          id: out.device.id,
          name: out.device.name,
          role: out.device.role,
          status: out.device.status,
          fingerprint: out.device.fingerprint,
        },
        connectionBundle: out.connectionBundle,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Párosítási hiba.' });
    }
  });

  // Always accessible during LOCKDOWN so owner can check state & trigger stop/step-up unlock
  router.get('/overview', requireDeviceAuth('viewer'), (req: AuthenticatedMobileRequest, res) => {
    const state = getState();
    const lockdownActive = isSystemLockedDown();
    const browserSession = getBrowserSession();
    const pendingApprovals = browserSession.pendingApprovals.filter(
      (a) => a.status === 'pending'
    ).length;

    res.json({
      apiVersion: MOBILE_API_VERSION,
      serverTime: new Date().toISOString(),
      device: {
        id: req.remoteDevice!.id,
        name: req.remoteDevice!.name,
        role: req.remoteDevice!.role,
      },
      lockdownActive,
      pendingApprovals,
      agentsCount: state.agents.length,
      missionsCount: state.missions.length,
    });
  });

  router.get('/approvals', requireDeviceAuth('approver'), (_req, res) => {
    const pending = getBrowserSession().pendingApprovals.filter((a) => a.status === 'pending');
    res.json({ approvals: pending });
  });

  router.post(
    '/emergency-stop',
    requireDeviceAuth('approver'),
    async (req: AuthenticatedMobileRequest, res) => {
      try {
        const reason = String(
          req.body?.reason || `Távoli vészleállítás (${req.remoteDevice!.name})`
        );
        await activateEmergencyLockdown('web', reason);
        emitRemoteEvent('security.lockdown_activated', { byDevice: req.remoteDevice!.id });
        broadcastEvent('state:updated');
        res.json({ ok: true, lockdownActive: true });
      } catch (err) {
        handleApiError(res, err);
      }
    }
  );

  router.post(
    '/step-up/challenge',
    requireDeviceAuth('full'),
    (req: AuthenticatedMobileRequest, res) => {
      try {
        const scope = String(req.body?.scope || 'unlock_lockdown') as StepUpChallenge['scope'];
        const challenge = issueStepUpChallenge(req.remoteDevice!.id, scope);
        res.json({ ok: true, challenge });
      } catch (err) {
        handleApiError(res, err);
      }
    }
  );

  router.post(
    '/emergency-unlock',
    requireDeviceAuth('full'),
    async (req: AuthenticatedMobileRequest, res) => {
      try {
        const { challengeId, signatureBase64 } = (req.body || {}) as {
          challengeId?: string;
          signatureBase64?: string;
        };
        if (!challengeId || !signatureBase64) {
          return res
            .status(400)
            .json({ error: 'Biometrikus step-up kihívás és aláírás kötelező.' });
        }
        const ok = verifyStepUpSignature({
          challengeId,
          deviceId: req.remoteDevice!.id,
          signatureBase64,
          expectedScope: 'unlock_lockdown',
        });
        if (!ok) {
          return res.status(403).json({ error: 'Érvénytelen vagy lejárt step-up megerősítés.' });
        }
        await unlockEmergencyLockdown({ actorLabel: req.remoteDevice!.id });
        emitRemoteEvent('security.lockdown_unlocked', { byDevice: req.remoteDevice!.id });
        broadcastEvent('state:updated');
        res.json({ ok: true, lockdownActive: false });
      } catch (err) {
        handleApiError(res, err);
      }
    }
  );

  router.post(
    '/idempotent-action',
    requireDeviceAuth('operator'),
    (req: AuthenticatedMobileRequest, res) => {
      const key = String(req.headers['idempotency-key'] || '').trim();
      if (!key) {
        return res.status(400).json({ error: 'Idempotency-Key fejléc kötelező.' });
      }
      const cached = checkIdempotency(key);
      if (cached) {
        return res.status(cached.statusCode).json({ ...cached.body, replayed: true });
      }
      const event = emitRemoteEvent('mobile.action', {
        deviceId: req.remoteDevice!.id,
        action: String(req.body?.action || 'ping').slice(0, 64),
      });
      const body = { ok: true, seq: event.seq, replayed: false };
      storeIdempotency(key, 200, body);
      res.json(body);
    }
  );

  router.get('/events', requireDeviceAuth('viewer'), (req, res) => {
    const lastIdHeader = String(req.headers['last-event-id'] || req.query.since || '0');
    const lastSeq = Number.isFinite(Number(lastIdHeader)) ? Number(lastIdHeader) : 0;
    const missed = getRemoteEventsSince(lastSeq);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    for (const ev of missed) {
      res.write(`id: ${ev.seq}\nevent: ${ev.type}\ndata: ${JSON.stringify(ev.payload)}\n\n`);
    }
    res.end();
  });

  return router;
}

/**
 * Owner web-panel router (`/api/remote`).
 * Inherits `requireWebAuthMiddleware` from `/api` and blocks agent tool tampering.
 */
export function createRemoteAdminRouter(
  broadcastEvent: (type: string, payload?: unknown) => void
): express.Router {
  const router = express.Router();

  router.get('/status', (_req, res) => {
    res.json({
      config: getRemoteConfig(),
      discovery: getDiscoveryDocument(),
      mdns: getMdnsAdvertisement(),
      devices: listPairedDevices().map((d) => ({
        ...d,
        publicKeyPem: undefined,
      })),
      allowedHosts: getDynamicAllowedHosts(),
      ladder: evaluateConnectionLadder(),
      doctor: runRemoteDoctor(),
    });
  });

  router.patch('/config', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res.status(403).json({
        error: 'Ágens nem módosíthatja a távoli elérés biztonsági beállításait.',
      });
    }
    try {
      const updated = updateRemoteConfig((req.body || {}) as Record<string, unknown>);
      broadcastEvent('state:updated');
      res.json({ ok: true, config: updated });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/pairing/open', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res.status(403).json({
        error: 'Ágens nem nyithat párosítási ablakot tulajdonosi jóváhagyás nélkül.',
      });
    }
    const requestedRole = VALID_ROLES.has(req.body?.requestedRole)
      ? (req.body.requestedRole as DeviceRole)
      : 'operator';
    const qrPayload = openPairingWindow({ requestedRole });
    res.json({ ok: true, qrPayload });
  });

  router.post('/pairing/close', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res.status(403).json({ error: 'Ágens nem zárhatja le a párosítási ablakot.' });
    }
    closePairingWindow();
    res.json({ ok: true });
  });

  router.get('/devices', (_req, res) => {
    res.json({
      devices: listPairedDevices().map((d) => ({ ...d, publicKeyPem: undefined })),
    });
  });

  router.post('/devices/:id/approve', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res.status(403).json({ error: 'Ágens nem hagyhat jóvá új eszközt.' });
    }
    try {
      const d = approvePendingDevice(req.params.id);
      broadcastEvent('state:updated');
      res.json({ ok: true, device: { ...d, publicKeyPem: undefined } });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.patch('/devices/:id/role', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res.status(403).json({ error: 'Ágens nem módosíthat eszköz-jogosultságot.' });
    }
    try {
      const role = req.body?.role as DeviceRole;
      if (!VALID_ROLES.has(role)) {
        return res.status(400).json({ error: 'Érvénytelen jogosultsági szint.' });
      }
      const d = updateDeviceRole(req.params.id, role);
      broadcastEvent('state:updated');
      res.json({ ok: true, device: { ...d, publicKeyPem: undefined } });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/devices/:id/revoke', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res.status(403).json({ error: 'Ágens nem vonhat vissza eszközt.' });
    }
    try {
      const d = revokeDevice(req.params.id, req.body?.reason);
      broadcastEvent('state:updated');
      res.json({ ok: true, device: { ...d, publicKeyPem: undefined } });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/doctor', (_req, res) => {
    res.json({ doctor: runRemoteDoctor(), ladder: evaluateConnectionLadder() });
  });

  return router;
}
