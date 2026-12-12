import express from 'express';
import { buildOrRefreshWorldModel } from '../agents/autonomyOrchestrator';
import {
  dispatchWebPushNotification,
  ensureVapidKeys,
  removeWebPushSubscription,
  saveWebPushSubscription,
} from '../channels/webPush';
import {
  assignDeviceToRoom,
  detectHabitPatternsAndProposeAutomations,
  discoverLanDevicesSafe,
  executeDeviceControl,
  resolveHabitProposal,
  saveDeviceCredentialsSafe,
  suggestRoomsForDevices,
  undoDeviceAction,
} from '../network/deviceDiscoveryAndAdapters';
import { syncLifecycleWithInventory } from '../network/networkDiagnosticsSuite';
import { getState, updateState } from '../state/store';
import { handleApiError } from './routeError';

export function createNetworkPushRouter(
  broadcastEvent: (type: string, payload?: unknown) => void
): express.Router {
  const router = express.Router();

  // ===== LAN Discovery & Extensible 12-Adapter Device Control + B10 Smart Home Rooms & Habits =====
  router.get('/network/devices', (_req, res) => {
    const s = getState();
    res.json({
      devices: s.lanDeviceInventory || [],
      pendingPrompts: (s.pendingDevicePrompts || []).filter((p) => p.status === 'pending'),
      actionHistory: (s.deviceActionHistory || []).slice(0, 60),
    });
  });

  router.patch('/network/devices/:id/room', (req, res) => {
    const { room } = (req.body || {}) as { room?: string };
    if (!room?.trim()) return res.status(400).json({ error: 'room megadása kötelező.' });
    const device = assignDeviceToRoom(req.params.id, room.trim());
    if (!device) return res.status(404).json({ error: 'Eszköz nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true, device });
  });

  router.post('/network/devices/suggest-rooms', (_req, res) => {
    const out = suggestRoomsForDevices();
    broadcastEvent('state:updated');
    res.json({ ok: true, ...out });
  });

  router.get('/network/habits', (_req, res) => {
    const s = getState();
    res.json({
      history: (s.deviceHabitEvents || []).slice(0, 80),
      proposals: s.smartHomeHabitProposals || [],
    });
  });

  router.post('/network/habits/detect', (req, res) => {
    const minOccurrences =
      typeof req.body?.minOccurrences === 'number' ? req.body.minOccurrences : 3;
    const proposals = detectHabitPatternsAndProposeAutomations(Math.max(2, minOccurrences));
    broadcastEvent('state:updated');
    res.json({ ok: true, createdCount: proposals.length, proposals });
  });

  router.post('/network/habits/:id/resolve', (req, res) => {
    const { decision } = (req.body || {}) as { decision?: 'accepted' | 'dismissed' };
    if (decision !== 'accepted' && decision !== 'dismissed') {
      return res.status(400).json({ error: 'Érvényes decision szükséges: accepted | dismissed.' });
    }
    const out = resolveHabitProposal(req.params.id, decision);
    if (!out.proposal) return res.status(404).json({ error: 'Szokás-javaslat nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true, ...out });
  });

  router.post('/network/devices/discover', async (req, res) => {
    try {
      const { targets } = (req.body || {}) as { targets?: string[] };
      const out = await discoverLanDevicesSafe({ targets });
      syncLifecycleWithInventory(out.devices || getState().lanDeviceInventory || []);
      buildOrRefreshWorldModel();
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/network/devices/:id/credentials', (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res.status(403).json({ error: 'Ágens nem állíthat be eszköz-hitelesítést.' });
      }
      const creds = (req.body?.credentials || req.body || {}) as Record<string, string>;
      const out = saveDeviceCredentialsSafe(req.params.id, creds);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/network/devices/:id/control', async (req, res) => {
    try {
      const { mode, action, params, dryRun } = (req.body || {}) as {
        mode?: 'status' | 'read' | 'act';
        action?: string;
        params?: Record<string, unknown>;
        dryRun?: boolean;
      };
      const out = await executeDeviceControl({
        deviceId: req.params.id,
        mode: mode || 'status',
        action,
        actionParams: params,
        dryRun,
      });
      broadcastEvent('state:updated');
      res.status(out.ok || out.needsCredentials ? 200 : 400).json(out);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/network/actions/:actionId/undo', async (req, res) => {
    try {
      const out = await undoDeviceAction(req.params.actionId);
      broadcastEvent('state:updated');
      res.status(out.ok ? 200 : 400).json(out);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/network/prompts/:id/dismiss', (req, res) => {
    updateState((s) => {
      const p = (s.pendingDevicePrompts || []).find((x) => x.id === req.params.id);
      if (p) {
        p.status = 'dismissed';
        p.resolvedAt = new Date().toISOString();
      }
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // B11: Mobile Web Push Subscriptions & Test Dispatch
  router.get('/push/vapid-public-key', (_req, res) => {
    const keys = ensureVapidKeys();
    res.json({
      publicKey: keys.publicKey,
      subscriptionsCount: (getState().webPushSubscriptions || []).length,
    });
  });

  router.post('/push/subscribe', (req, res) => {
    try {
      const { endpoint, keys, userAgent } = (req.body || {}) as {
        endpoint?: string;
        keys?: { p256dh: string; auth: string };
        userAgent?: string;
      };
      if (!endpoint || !keys)
        return res.status(400).json({ error: 'Érvénytelen Web Push feliratkozási adat.' });
      const subscription = saveWebPushSubscription({ endpoint, keys, userAgent });
      broadcastEvent('state:updated');
      res.json({ ok: true, subscription });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/push/unsubscribe', (req, res) => {
    const { endpointOrId } = (req.body || {}) as { endpointOrId?: string };
    if (!endpointOrId) return res.status(400).json({ error: 'endpointOrId kötelező.' });
    const removed = removeWebPushSubscription(endpointOrId);
    broadcastEvent('state:updated');
    res.json({ ok: true, removed });
  });

  router.post('/push/test', async (req, res) => {
    try {
      const { title, body } = (req.body || {}) as { title?: string; body?: string };
      const out = await dispatchWebPushNotification(
        {
          title: title?.trim() || 'NovaSwarm Teszt Értesítés',
          body: body?.trim() || 'A Web Push csatorna aktív és működik.',
          tag: 'novaswarm-test',
        },
        { broadcastEvent }
      );
      res.json({ ok: true, ...out });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  return router;
}
