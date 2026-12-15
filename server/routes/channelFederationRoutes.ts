import { type ChannelConnectorType } from '../../shared/types';
import {
  createChannelConnector,
  deleteChannelConnector,
  handleInboundChannelEvent,
  pollExternalChannels,
  resolvePairingRequest,
  sendToChannelConnector,
  updateChannelPollingConfig,
} from '../channels/connectors';
import {
  addFederationPeer,
  handoffKanbanToPeer,
  pingFederationPeer,
  receiveFederationMessage,
  receiveKanbanHandoff,
  receiveSharedMemories,
  removeFederationPeer,
  sendFederationMessage,
  syncSharedMemoriesWithPeers,
  verifyFederationInboundAuth,
} from '../federation/bridge';
import { getState } from '../state/store';
import {
  addUptimeTarget,
  removeUptimeTarget,
  runHeartbeatTick,
  runUptimeChecks,
} from '../system/ops';
import { sendTelegramMessage } from '../telegram/bot';
import { handleApiError } from './routeError';
import express from 'express';

export function registerChannelFederationRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Multi-Channel Connectors & Pairing (incl. M18 Bidirectional Polling)
  router.post('/channels', (req, res) => {
    const { type, name, webhookUrl, secret, defaultAgentId } = req.body as {
      type: ChannelConnectorType;
      name: string;
      webhookUrl: string;
      secret?: string;
      defaultAgentId?: string | null;
    };
    if (!name?.trim() || !webhookUrl?.trim()) {
      return res.status(400).json({ error: 'Csatlakozó név és webhook URL kötelező.' });
    }
    const connector = createChannelConnector({
      type: type || 'webhook',
      name,
      webhookUrl,
      secret,
      defaultAgentId,
    });
    broadcastEvent('state:updated');
    res.json({ connector });
  });

  router.patch('/channels/:id/polling', (req, res) => {
    const { pollingEnabled, channelId, botToken } = req.body as {
      pollingEnabled: boolean;
      channelId?: string;
      botToken?: string;
    };
    const updated = updateChannelPollingConfig(req.params.id, {
      pollingEnabled,
      channelId,
      botToken,
    });
    if (!updated) return res.status(404).json({ error: 'Csatlakozó nem található.' });
    broadcastEvent('state:updated');
    res.json({ connector: updated });
  });

  router.post('/channels/poll', async (_req, res) => {
    const outcome = await pollExternalChannels();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.delete('/channels/:id', (req, res) => {
    deleteChannelConnector(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/channels/:id/test', async (req, res) => {
    const result = await sendToChannelConnector(
      req.params.id,
      'NovaSwarm csatorna kapcsolat-teszt (OK)'
    );
    broadcastEvent('state:updated');
    res.json(result);
  });

  router.post('/channels/inbound/:connectorId', async (req, res) => {
    try {
      // Slack Events API url_verification challenge
      if (req.body?.type === 'url_verification' && req.body?.challenge) {
        return res.json({ challenge: req.body.challenge });
      }
      // Discord interaction ping
      if (req.body?.type === 1) {
        return res.json({ type: 1 });
      }
      const text =
        req.body?.text || req.body?.content || req.body?.event?.text || req.body?.message || '';
      const senderId = String(
        req.body?.senderId || req.body?.user_id || req.body?.author?.id || 'external-user'
      );
      const senderLabel = String(
        req.body?.senderLabel || req.body?.user_name || req.body?.author?.username || senderId
      );
      if (!String(text).trim()) {
        return res.status(400).json({ error: 'Üres bejövő üzenet.' });
      }
      const result = await handleInboundChannelEvent({
        connectorId: req.params.connectorId,
        senderId,
        senderLabel,
        text: String(text),
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/pairing/:id/resolve', (req, res) => {
    const { decision } = req.body as { decision: 'approved' | 'rejected' };
    const resolved = resolvePairingRequest(req.params.id, decision);
    if (!resolved)
      return res.status(404).json({ error: 'Függő párosítási kérelem nem található.' });
    broadcastEvent('state:updated');
    res.json({ pairing: resolved });
  });

  // P2P Federation
  router.get('/federation/manifest', (_req, res) => {
    const state = getState();
    res.json({
      instanceName: state.settings.instanceName,
      federationEnabled: state.settings.federationEnabled,
      agents: state.agents
        .filter((a) => !a.isSupervisor && a.active)
        .map((a) => ({ id: a.id, name: a.name, role: a.role })),
    });
  });

  router.post('/federation/peers', (req, res) => {
    try {
      const { name, baseUrl, sharedToken } = req.body as {
        name: string;
        baseUrl: string;
        sharedToken?: string;
      };
      if (!name?.trim() || !baseUrl?.trim()) {
        return res.status(400).json({ error: 'Társ neve és alap URL kötelező.' });
      }
      const peer = addFederationPeer({ name, baseUrl, sharedToken });
      broadcastEvent('state:updated');
      res.json({ peer });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/federation/peers/:id', (req, res) => {
    removeFederationPeer(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/federation/peers/:id/ping', async (req, res) => {
    const peer = await pingFederationPeer(req.params.id);
    if (!peer) return res.status(404).json({ error: 'Föderációs társ nem található.' });
    broadcastEvent('state:updated');
    res.json({ peer });
  });

  router.post('/federation/ping-all', async (_req, res) => {
    const peers = getState().federationPeers;
    const results = await Promise.all(peers.map((p) => pingFederationPeer(p.id)));
    broadcastEvent('state:updated');
    res.json({ peers: results.filter(Boolean) });
  });

  router.post('/federation/send', async (req, res) => {
    try {
      const { address, content, fromAgent } = req.body as {
        address: string;
        content: string;
        fromAgent?: string;
      };
      const outcome = await sendFederationMessage({ address, content, fromAgent });
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/inbound', async (req, res) => {
    try {
      const auth = verifyFederationInboundAuth(req.headers.authorization);
      if (!auth.ok) return res.status(403).json({ ok: false, error: auth.error });
      const { fromNode, fromAgent, targetAgent, content } = req.body as {
        fromNode: string;
        fromAgent: string;
        targetAgent: string;
        content: string;
      };
      const outcome = await receiveFederationMessage({
        fromNode: fromNode || 'remote',
        fromAgent: fromAgent || 'agent',
        targetAgent: targetAgent || 'coordinator',
        content: content || '',
      });
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/handoff', async (req, res) => {
    try {
      const { cardId, peerId } = req.body as { cardId: string; peerId: string };
      const outcome = await handoffKanbanToPeer(cardId, peerId);
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/handoff-inbound', (req, res) => {
    try {
      const auth = verifyFederationInboundAuth(req.headers.authorization);
      if (!auth.ok) return res.status(403).json({ ok: false, error: auth.error });
      const result = receiveKanbanHandoff(req.body);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/federation/memory-sync', async (_req, res) => {
    const outcome = await syncSharedMemoriesWithPeers();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/federation/memory-sync-inbound', (req, res) => {
    const auth = verifyFederationInboundAuth(req.headers.authorization);
    if (!auth.ok) return res.status(403).json({ ok: false, error: auth.error });
    const { fromNode, entries, memories } = req.body as {
      fromNode: string;
      entries?: Array<{ content: string; entity: string; tags: string[] }>;
      memories?: Array<{ content: string; entity: string; tags: string[] }>;
    };
    const outcome = receiveSharedMemories(fromNode || 'remote', memories || entries || []);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  // Uptime Monitor & Heartbeat
  router.post('/uptime', (req, res) => {
    const { name, url, expectedText, intervalMinutes } = req.body as {
      name: string;
      url: string;
      expectedText?: string;
      intervalMinutes?: number;
    };
    if (!name?.trim() || !url?.trim()) {
      return res.status(400).json({ error: 'Célpont neve és URL kötelező.' });
    }
    const target = addUptimeTarget({ name, url, expectedText, intervalMinutes });
    broadcastEvent('state:updated');
    res.json({ target });
  });

  router.delete('/uptime/:id', (req, res) => {
    removeUptimeTarget(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/uptime/run', async (_req, res) => {
    const targets = await runUptimeChecks(fetch, async (msg) => {
      await sendTelegramMessage(msg);
    });
    broadcastEvent('state:updated');
    res.json({ targets });
  });

  router.post('/heartbeat/run', async (_req, res) => {
    const outcome = await runHeartbeatTick(async (msg) => {
      await sendTelegramMessage(msg);
    });
    broadcastEvent('state:updated');
    res.json(outcome);
  });
}
