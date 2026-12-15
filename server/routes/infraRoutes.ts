import {
  addSshProfile,
  checkAllSslTargets,
  controlDockerContainer,
  executeSshProfileCommand,
  getDockerContainerLogs,
  getVpnStatus,
  inspectAndAnalyzeSystemdUnit,
  inspectDiskHealth,
  listDockerContainers,
  listSystemdUnits,
  readSafeEnvConfig,
  runHostSelfDiagnostics,
  runRsyncExternalBackup,
  scanLanDevices,
  updateSafeEnvConfig,
} from '../infra/hostAdmin';
import {
  decryptFileAes256,
  encryptFileAes256,
  executeSshFleetBulk,
  generateDockerComposeTemplate,
  generateReverseProxyTemplate,
  inspectFirewallAndOpenPorts,
  inspectHardwareSensorsAndGpio,
  inspectLinuxCronAndTimers,
  inspectReverseProxyConfigs,
  inspectSystemdDependenciesAndResources,
  proposeUfwRule,
  runNetworkDiagnostics,
} from '../infra/superAdmin';
import { generateDailyBriefingText, refreshAllRssFeeds } from '../integrations/ecosystem';
import { getState, updateState } from '../state/store';
import { notifyApprovalToTelegram } from '../telegram/bot';
import { handleApiError } from './routeError';
import express from 'express';
import crypto from 'node:crypto';

export function registerInfraRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // M25, M26, Ú9-Ú15, Ú26: Host Diagnostics, .env, Docker, Systemd, LAN, VPN, Disk/Rsync, SSH Fleet, SSL
  router.get('/system/diagnostics', async (_req, res) => {
    res.json(await runHostSelfDiagnostics());
  });

  router.get('/system/env', (_req, res) => {
    res.json({ vars: readSafeEnvConfig() });
  });

  router.patch('/system/env', (req, res) => {
    try {
      const { vars } = req.body as { vars: Record<string, string> };
      const updated = updateSafeEnvConfig(vars || {});
      res.json({ vars: updated });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/docker', (_req, res) => {
    res.json(listDockerContainers());
  });

  router.get('/infra/docker/:id/logs', (req, res) => {
    const lines = Number(req.query.lines || 60);
    res.json({ logs: getDockerContainerLogs(req.params.id, lines) });
  });

  router.post('/infra/docker/:id/:action', (req, res) => {
    try {
      const action = req.params.action as 'start' | 'stop' | 'restart';
      if (!['start', 'stop', 'restart'].includes(action)) {
        return res.status(400).json({ error: 'Érvénytelen Docker művelet.' });
      }
      const result = controlDockerContainer(req.params.id, action);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/systemd', (_req, res) => {
    res.json(listSystemdUnits());
  });

  router.post('/infra/systemd/:unit/analyze', async (req, res) => {
    res.json(await inspectAndAnalyzeSystemdUnit(req.params.unit));
  });

  router.get('/infra/systemd/:unit/details', (req, res) => {
    res.json(inspectSystemdDependenciesAndResources(req.params.unit));
  });

  router.get('/infra/lan', (_req, res) => {
    res.json(scanLanDevices());
  });

  router.get('/infra/vpn', (_req, res) => {
    res.json(getVpnStatus());
  });

  router.get('/infra/disks', (_req, res) => {
    res.json(inspectDiskHealth());
  });

  router.post('/infra/rsync', (req, res) => {
    try {
      const { targetDir } = req.body as { targetDir?: string };
      const target = targetDir?.trim() || getState().settings.backupRsyncTarget;
      if (!target) return res.status(400).json({ error: 'Rsync célmappa kötelező.' });
      res.json(runRsyncExternalBackup(target));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/ssh', (_req, res) => {
    res.json({ profiles: getState().sshProfiles });
  });

  router.post('/infra/ssh', (req, res) => {
    const { name, host, port, username, keyPath } = req.body as {
      name: string;
      host: string;
      port?: number;
      username: string;
      keyPath?: string;
    };
    if (!name?.trim() || !host?.trim() || !username?.trim()) {
      return res.status(400).json({ error: 'Név, host és felhasználónév kötelező.' });
    }
    const profile = addSshProfile({ name, host, port, username, keyPath });
    broadcastEvent('state:updated');
    res.json({ profile });
  });

  router.delete('/infra/ssh/:id', (req, res) => {
    updateState((s) => {
      s.sshProfiles = s.sshProfiles.filter((p) => p.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/infra/ssh/:id/exec', (req, res) => {
    try {
      const { command } = req.body as { command: string };
      if (!command?.trim()) return res.status(400).json({ error: 'Parancs kötelező.' });
      const result = executeSshProfileCommand(req.params.id, command.trim());
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/infra/ssh/bulk', async (req, res) => {
    try {
      const { profileIds, command } = req.body as { profileIds?: string[]; command: string };
      if (!command?.trim()) return res.status(400).json({ error: 'Parancs kötelező.' });
      const results = await executeSshFleetBulk(profileIds || [], command.trim());
      broadcastEvent('state:updated');
      res.json({ results });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // SuperAdmin Linux Infrastructure Endpoints (Ú37–Ú42, Ú57)
  router.get('/infra/firewall', (_req, res) => {
    res.json(inspectFirewallAndOpenPorts());
  });

  router.post('/infra/firewall/rule', (req, res) => {
    try {
      const { rule } = req.body as { rule: string };
      const out = proposeUfwRule(rule || '');
      const reqObj = getState().approvals.find((a) => a.id === out.approvalId);
      if (reqObj) void notifyApprovalToTelegram(reqObj);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/hardware', (_req, res) => {
    res.json(inspectHardwareSensorsAndGpio());
  });

  router.post('/infra/network', async (req, res) => {
    try {
      const { targetHost } = req.body as { targetHost: string };
      res.json(await runNetworkDiagnostics(targetHost || '1.1.1.1'));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/cron', (_req, res) => {
    res.json(inspectLinuxCronAndTimers());
  });

  router.post('/infra/vault/encrypt', (req, res) => {
    try {
      const { relPath, passphrase } = req.body as { relPath: string; passphrase: string };
      res.json(encryptFileAes256(relPath || '', passphrase || ''));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/infra/vault/decrypt', (req, res) => {
    try {
      const { relEncPath, passphrase } = req.body as { relEncPath: string; passphrase: string };
      res.json(decryptFileAes256(relEncPath || '', passphrase || ''));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/infra/proxy', (_req, res) => {
    res.json(inspectReverseProxyConfigs());
  });

  router.post('/infra/proxy/template', (req, res) => {
    const { kind, domain, upstreamPort } = req.body as {
      kind: 'nginx' | 'caddy';
      domain: string;
      upstreamPort?: number;
    };
    res.json({
      template: generateReverseProxyTemplate(
        kind || 'caddy',
        domain || 'novaswarm.local',
        upstreamPort
      ),
    });
  });

  router.post('/infra/docker/compose', (req, res) => {
    const { stack } = req.body as {
      stack: 'searxng' | 'mosquitto' | 'ntfy' | 'uptime_kuma' | 'postgres';
    };
    res.json({ yaml: generateDockerComposeTemplate(stack || 'searxng') });
  });

  router.post('/infra/ssl', async (req, res) => {
    const { host, port } = req.body as { host: string; port?: number };
    if (!host?.trim()) return res.status(400).json({ error: 'Host kötelező.' });
    const target = {
      id: `ssl-${crypto.randomUUID().slice(0, 6)}`,
      host: host
        .trim()
        .replace(/^https?:\/\//i, '')
        .split('/')[0],
      port: Number(port || 443),
    };
    updateState((s) => {
      s.sslTargets.push(target);
    });
    const results = await checkAllSslTargets();
    broadcastEvent('state:updated');
    res.json({ targets: results });
  });

  router.delete('/infra/ssl/:id', (req, res) => {
    updateState((s) => {
      s.sslTargets = s.sslTargets.filter((t) => t.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/infra/ssl/check', async (_req, res) => {
    const targets = await checkAllSslTargets();
    broadcastEvent('state:updated');
    res.json({ targets });
  });

  // Ú6: RSS Feeds & Daily Briefing
  router.post('/rss/feeds', async (req, res) => {
    const { name, url } = req.body as { name: string; url: string };
    if (!name?.trim() || !url?.trim())
      return res.status(400).json({ error: 'Név és feed URL kötelező.' });
    const feed = {
      id: `rss-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      url: url.trim(),
      enabled: true,
      lastCheckedAt: null,
    };
    updateState((s) => {
      s.rssFeeds.push(feed);
    });
    await refreshAllRssFeeds();
    broadcastEvent('state:updated');
    res.json({ feed });
  });

  router.delete('/rss/feeds/:id', (req, res) => {
    updateState((s) => {
      s.rssFeeds = s.rssFeeds.filter((f) => f.id !== req.params.id);
      s.rssFeedItems = s.rssFeedItems.filter((i) => i.feedId !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/rss/refresh', async (_req, res) => {
    const items = await refreshAllRssFeeds();
    broadcastEvent('state:updated');
    res.json({ items });
  });

  router.get('/rss/briefing', async (_req, res) => {
    const briefing = await generateDailyBriefingText();
    res.json({ briefing });
  });
}
