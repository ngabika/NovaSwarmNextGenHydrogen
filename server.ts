import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { runAutonomousKanbanWorkerTick, runNightShiftCycle } from './server/agents/engine';
import {
  evaluateHomeAssistantWorkflowTriggers,
  executeWorkflow,
  triggerCustomWebhook,
} from './server/automation/workflowsAndProductivity';
import { pollExternalChannels } from './server/channels/connectors';
import { isExtensionEnabled } from './server/core/extensions';
import { isDreamingDue, runDreamingCycle } from './server/dreaming/engine';
import { createOpenAiProxyRouter } from './server/gateway/openaiProxy';
import { dispatchWebPushNotification } from './server/channels/webPush';
import { runExternalEncryptedBackup } from './server/infra/externalBackup';
import { runReliabilityTick } from './server/infra/reliability';
import { detectHabitPatternsAndProposeAutomations } from './server/network/deviceDiscoveryAndAdapters';
import { resolveSharedPortalResource } from './server/power/lifeAndFinanceStudio';
import {
  consumeEphemeralNote,
  pruneExpiredEphemeralNotes,
  resolveApiMockRequest,
} from './server/power/workbenchStudioEngine';
import { checkWatchedPages } from './server/power/universalSuite';
import {
  checkOllamaIdleUnload,
  discoverModels,
  listInstalledOllamaModelsViaRouter,
  processLlmRequestQueueTick,
  pullOllamaModelViaRouter,
} from './server/providers/router';
import { createApiRouter } from './server/routes/api';
import { createMobileApiV1Router } from './server/routes/mobileApiV1Router';
import { getDiscoveryDocument } from './server/remote/remoteAccessEngine';
import {
  ensureOneTimeSetupCode,
  getWsUpgradeDecision,
  requireAllowedHostMiddleware,
} from './server/security/auth';
import {
  checkSudoNopasswd,
  maybeRunDailyAutoPhoenixSnapshot,
} from './server/security/autonomyProfile';
import {
  createDefaultApiRateLimitMiddleware,
  createPublicRouteRateLimitMiddleware,
  createSelectiveJsonBodyMiddleware,
} from './server/security/rateLimit';
import { expireStaleApprovals } from './server/security/permissionGate';
import { flushDailyExceptionDigest, isSystemLockedDown } from './server/security/totalAutonomy';
import {
  buildOrRefreshWorldModel,
  runWeeklySelfEvaluationBenchmark,
} from './server/agents/autonomyOrchestrator';
import { closeSqliteWal, runSqliteMaintenance } from './server/state/sqliteWal';
import { getState, pruneRetentionData, updateState } from './server/state/store';
import {
  applyOtaUpdate,
  checkOtaUpdates,
  collectHardwareMetrics,
  maybeSendDailyAuditAnchorToTelegram,
  runHeartbeatTick,
} from './server/system/ops';
import { sendTelegramMessage, startTelegramPolling } from './server/telegram/bot';
import {
  attachWebSocketToSession,
  createTerminalSession,
  resizeTerminalSession,
  writeToTerminalSession,
} from './server/terminal/ptyManager';
import {
  applyHardwareAdaptiveOptimization,
  runRamOomWatchdogTick,
} from './server/system/hardwareOptimizer';
import {
  buildProactiveBrief,
  runEmailInboxTriage,
  runSelfHealingDaemonTick,
  runVisualWatchCheck,
} from './server/power/autonomySchedulerEngine';
import {
  evaluateAutonomyRules,
  processDueSmartReminders,
  runDockerWatchtowerHeal,
  runLanSentinelAndSpeedtest,
} from './server/power/autonomyRulesEngine';
import {
  consumeDropShareToken,
  processDueCountdownTimers,
} from './server/power/knowledgeOpsEngine';
import { speakOnHostSpeaker } from './server/system/ops';
import { processNextPriorityJobs } from './server/platform/jobQueue';
import { runPlatformMigrations } from './server/platform/migrations';
import {
  recordAnonymizedError,
  runCoreSelfTests,
} from './server/platform/reliabilityAndDiagnostics';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const APP_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as {
      version?: string;
    };
    return pkg.version || 'unknown';
  } catch {
    return 'unknown';
  }
})();
const isProduction = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const bootStartedAt = Date.now();
  try {
    runPlatformMigrations();
  } catch (err) {
    recordAnonymizedError(err, 'startup_migrations', 'server');
  }
  const app = express();
  app.use(requireAllowedHostMiddleware);
  app.use(createSelectiveJsonBodyMiddleware());
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  const apiRateLimiter = createDefaultApiRateLimitMiddleware();
  const publicRateLimiter = createPublicRouteRateLimitMiddleware();

  const server = http.createServer(app);

  // WebSocket hub for /ws/events (live state push) and /ws/terminal (real PTY streaming)
  const wssEvents = new WebSocketServer({ noServer: true });
  const wssTerminal = new WebSocketServer({ noServer: true });
  const eventClients = new Set<WebSocket>();

  let stateUpdatedTimer: ReturnType<typeof setTimeout> | null = null;
  const emitWsPacket = (type: string, payload?: unknown) => {
    const packet = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
    for (const client of eventClients) {
      if (client.readyState === 1) {
        client.send(packet);
      }
    }
  };
  const broadcastEvent = (type: string, payload?: unknown) => {
    // M265: Coalesce rapid state:updated events into a single frame (150ms debounce)
    if (type === 'state:updated' && payload === undefined) {
      if (stateUpdatedTimer) return;
      stateUpdatedTimer = setTimeout(() => {
        stateUpdatedTimer = null;
        emitWsPacket('state:updated');
      }, 150);
      return;
    }
    emitWsPacket(type, payload);
  };

  wssEvents.on('connection', (ws) => {
    eventClients.add(ws);
    ws.on('close', () => eventClients.delete(ws));
  });

  wssTerminal.on('connection', (ws) => {
    let boundSessionId: string | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: 'attach' | 'create' | 'input' | 'resize';
          sessionId?: string;
          data?: string;
          cols?: number;
          rows?: number;
          initiator?: string;
        };

        if (msg.type === 'create') {
          const session = createTerminalSession({
            initiator: msg.initiator || 'Felhasználó',
            cols: msg.cols,
            rows: msg.rows,
          });
          boundSessionId = session.id;
          attachWebSocketToSession(session.id, ws);
          ws.send(JSON.stringify({ type: 'created', session }));
          broadcastEvent('state:updated');
        } else if (msg.type === 'attach' && msg.sessionId) {
          boundSessionId = msg.sessionId;
          attachWebSocketToSession(msg.sessionId, ws);
          ws.send(JSON.stringify({ type: 'attached', sessionId: msg.sessionId }));
        } else if (
          msg.type === 'input' &&
          (msg.sessionId || boundSessionId) &&
          typeof msg.data === 'string'
        ) {
          writeToTerminalSession(msg.sessionId || boundSessionId!, msg.data);
        } else if (
          msg.type === 'resize' &&
          (msg.sessionId || boundSessionId) &&
          msg.cols &&
          msg.rows
        ) {
          resizeTerminalSession(msg.sessionId || boundSessionId!, msg.cols, msg.rows);
        }
      } catch (err) {
        ws.send(
          JSON.stringify({
            type: 'error',
            error: err instanceof Error ? err.message : String(err),
          })
        );
      }
    });
  });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`)
      .pathname;
    if (pathname === '/ws/events' || pathname === '/ws/terminal') {
      const decision = getWsUpgradeDecision(request);
      if (!decision.authorized) {
        const statusText = decision.statusCode === 403 ? 'Forbidden' : 'Unauthorized';
        socket.write(`HTTP/1.1 ${decision.statusCode} ${statusText}\r\n\r\n`);
        socket.destroy();
        return;
      }
      if (pathname === '/ws/events') {
        wssEvents.handleUpgrade(request, socket, head, (ws) => {
          wssEvents.emit('connection', ws, request);
        });
      } else {
        wssTerminal.handleUpgrade(request, socket, head, (ws) => {
          wssTerminal.emit('connection', ws, request);
        });
      }
      return;
    }
    if (isProduction || process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE)) {
      socket.destroy();
    }
  });

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, service: 'novaswarm', version: APP_VERSION, port: PORT });
  });

  // Mount OpenAI-compatible AI Gateway Proxy (/v1/models, /v1/chat/completions, /v1/embeddings)
  app.use('/v1', apiRateLimiter, createOpenAiProxyRouter(broadcastEvent));

  // Mount Custom Incoming Webhooks (/hooks/:slug & /hooks/signed/:slug)
  app.post('/hooks/signed/:slug', publicRateLimiter, async (req, res) => {
    try {
      const { verifyAndTriggerSignedWebhook } =
        await import('./server/automation/automationStudioSuite');
      const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
      const out = verifyAndTriggerSignedWebhook({
        slug: req.params.slug,
        rawBody,
        signatureHeader:
          req.header('x-novaswarm-signature') || req.header('x-hub-signature-256') || undefined,
        timestampHeader: req.header('x-novaswarm-timestamp') || undefined,
        nonceHeader: req.header('x-novaswarm-nonce') || undefined,
      });
      broadcastEvent('state:updated');
      res.status(out.statusCode).json(out);
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/hooks/:slug', async (req, res) => {
    try {
      const secret = req.header('x-webhook-secret') || req.query.secret?.toString();
      const sig256 = req.header('x-hub-signature-256');
      const out = await triggerCustomWebhook(req.params.slug, secret, req.body, sig256);
      broadcastEvent('state:updated');
      res.status(out.ok ? 200 : 403).json(out);
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  const escapeHtmlStrict = (val: string) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  // Stricter rate limit on unauthenticated public share / portal / burn / drop / mock / app routes
  app.use(['/share', '/apps', '/mock', '/burn', '/drop'], publicRateLimiter);

  // Ú100: Public read-only shared portal view
  app.get('/share/:token', (req, res) => {
    const resolved = resolveSharedPortalResource(req.params.token);
    if (!resolved) {
      return res.status(404).send('<h1>A megosztott hivatkozás lejárt vagy nem található.</h1>');
    }
    const safeTitle = escapeHtmlStrict(resolved.link.title);
    const safeType = escapeHtmlStrict(String(resolved.link.resourceType || ''));
    const safeBody = escapeHtmlStrict(JSON.stringify(resolved.payload, null, 2));
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.send(
      `<!doctype html><html lang="hu"><head><meta charset="utf-8"><title>${safeTitle} — NovaSwarm Megosztás</title><style>body{font-family:ui-sans-serif,system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#0f172a;background:#f8fafc}pre{background:#fff;border:1px solid #e2e8f0;padding:16px;border-radius:8px;overflow:auto;font-size:13px}</style></head><body><h1>${safeTitle}</h1><p>Típus: ${safeType} · Megtekintések: ${Number(resolved.link.views) || 0}</p><pre>${safeBody}</pre></body></html>`
    );
  });

  // Ú206: Self-Hosted App Builder route (/apps/:slug) — isolated via CSP sandbox so user HTML cannot steal cookies/WS
  app.get('/apps/:slug', (req, res) => {
    const found = getState().hostedMiniApps.find((a) => a.slug === req.params.slug);
    if (!found) {
      return res.status(404).send('<h1>A keresett Mini-App nem található.</h1>');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Security-Policy',
      "sandbox allow-scripts allow-forms; default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    return res.send(found.htmlContent);
  });

  // Ú218: Live API Mock Server (/mock/:slug)
  app.all('/mock/:slug', (req, res) => {
    const out = resolveApiMockRequest(req.params.slug, req.method);
    res.status(out.statusCode).json(out.body);
  });

  // Ú244 & Ú257: Once-Time Secret ("Égő Cetli") public LAN viewer
  app.get('/burn/:token', (req, res) => {
    const out = consumeEphemeralNote(req.params.token);
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader('Cache-Control', 'no-store');
    if (!out.ok) {
      return res
        .status(404)
        .send(
          `<!doctype html><html lang="hu"><body style="font-family:system-ui;max-width:600px;margin:48px auto;padding:16px"><h2>Égő Cetli</h2><p>${escapeHtmlStrict(out.reason || 'A cetli lejárt vagy megsemmisült.')}</p></body></html>`
        );
    }
    return res.send(
      `<!doctype html><html lang="hu"><body style="font-family:system-ui;max-width:640px;margin:48px auto;padding:24px;background:#f8fafc"><h2>${escapeHtmlStrict(out.title || 'Titkos Üzenet')}</h2><p style="color:#b45309;font-size:13px">${out.burnedNow ? 'Ez az üzenet a megnyitással megsemmisült.' : 'Ideiglenes széf tartalom.'}</p><pre style="background:#fff;border:1px solid #cbd5e1;padding:16px;border-radius:8px;white-space:pre-wrap">${escapeHtmlStrict(out.content || '')}</pre></body></html>`
    );
  });

  // Ú314: Expiring LAN Drop File Share Token endpoint (/drop/:token)
  app.get('/drop/:token', (req, res) => {
    const out = consumeDropShareToken(req.params.token);
    if (!out.ok || !out.filePath || !out.fileName) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      return res
        .status(404)
        .send(
          `<!doctype html><html lang="hu"><body style="font-family:system-ui;max-width:560px;margin:48px auto;padding:16px"><h2>LAN Drop Megosztás</h2><p>${escapeHtmlStrict(out.reason || 'A link érvénytelen.')}</p></body></html>`
        );
    }
    return res.download(out.filePath, out.fileName);
  });

  // Unauthenticated minimal discovery endpoint for mobile LAN/remote pairing
  app.get('/.well-known/novaswarm.json', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getDiscoveryDocument());
  });

  // Versioned Mobile API (`/api/v1`) — always requires Ed25519 device auth (independent of LAN password-less mode)
  app.use('/api/v1', apiRateLimiter, createMobileApiV1Router(broadcastEvent));

  // Mount NovaSwarm Control Plane API routes
  app.use('/api', apiRateLimiter, createApiRouter(broadcastEvent));

  // Mount Vite middleware in development, static dist/ in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.K_SERVICE) ||
      Boolean(process.env.CLOUD_RUN_TIMEOUT_SECONDS);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server },
        ws: disableHmr ? false : undefined,
      },
      appType: 'spa',
    });
    if (disableHmr) {
      // Vite 8.3 still emits an HMR WebSocket connection in /@vite/client even when
      // hmr/ws are false in middlewareMode. Serve a lightweight stub that keeps CSS
      // injection working without attempting any doomed proxy WebSocket connection.
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
const sheets = new Map();
export function updateStyle(id, content) {
  let style = sheets.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheets.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheets.get(id);
  if (style) {
    style.remove();
    sheets.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const indexPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexPath)) {
      console.warn(
        `[NovaSwarm] Figyelem: ${indexPath} nem található! Futtasd az 'npm run build' parancsot a Web UI kiszolgálásához.`
      );
    }
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexPath)) {
        return res
          .status(503)
          .send('NovaSwarm Web UI nincs még lefordítva. Futtasd: npm run build');
      }
      return res.sendFile(indexPath);
    });
  }

  getState();
  ensureOneTimeSetupCode();
  // v0.7.8: non-critical startup work (sudo probe, daily snapshot,
  // reliability tick, hardware tuning, Telegram polling) is deferred until
  // after server.listen so /healthz and the Web UI answer as early as
  // possible on slow hardware (Pi cold start was ~27 s, ~11 s of it here).
  // State load and the one-time setup code stay before listen (auth safety).
  const runDeferredStartupInit = async () => {
    // Each step yields to the event loop first, so a slow synchronous step
    // cannot starve /healthz or the Web UI while it runs; step timings are
    // logged so the next slow step is visible in the journal.
    const steps: Array<[string, () => void]> = [
      [
        'sudo-probe',
        () => {
          const sudoStat = checkSudoNopasswd();
          if (!sudoStat.hasNopasswd) {
            console.warn(`[NovaSwarm SUDO FIGYELEM] ${sudoStat.message}`);
          } else {
            console.info(`[NovaSwarm SUDO] ${sudoStat.message}`);
          }
        },
      ],
      ['daily-snapshot', () => maybeRunDailyAutoPhoenixSnapshot()],
      // v0.5.0: start/continue the 7-day reliability measurement, run the
      // scheduled local backup when due, emit the daily self-check report.
      ['reliability-tick', () => runReliabilityTick()],
      ['hardware-tuning', () => applyHardwareAdaptiveOptimization(false)],
      ['telegram-polling', () => startTelegramPolling()],
    ];
    for (const [name, step] of steps) {
      await new Promise((resolve) => setImmediate(resolve));
      const stepStartedAt = Date.now();
      try {
        step();
      } catch {
        // non-fatal
      }
      console.log(`[NovaSwarm] Startup step ${name}: ${Date.now() - stepStartedAt} ms`);
    }
  };

  // Idle Dreaming + Autonomous Kanban Backlog Worker scheduler
  setInterval(() => {
    const s = getState();
    if (!s.settings.onboardingCompleted || isSystemLockedDown()) return;
    if (s.activeExplicitTaskAgentId) return;
    const idleMs = Date.now() - Date.parse(s.lastActivityAt);
    const thresholdMs = Math.max(1, s.settings.dreamingIdleMinutes) * 60_000;
    // Nightly scheduled dreaming (default on, 03:00) runs even with no
    // signals: empty run closes without a model call, morning package made.
    // Timezone-correct due check (P9): isDreamingDue handles the
    // configured IANA zone and 00:xx schedules; the old local setHours
    // math used the host zone and turned 00 into 03.
    const dreamingDue =
      isExtensionEnabled(s.settings, 'dreaming') &&
      s.settings.dreamingEnabled !== false &&
      isDreamingDue(s.settings).due;
    if (
      dreamingDue ||
      (isExtensionEnabled(s.settings, 'dreaming') &&
        s.settings.dreamingEnabled !== false &&
        idleMs >= thresholdMs &&
        s.shortTermSignals.length > 0)
    ) {
      const hw = collectHardwareMetrics();
      void runDreamingCycle({ hardware: hw }).then(() => broadcastEvent('state:updated'));
      return;
    }
    if (s.settings.autonomousKanbanWorkerEnabled && idleMs >= 90_000) {
      const hw = collectHardwareMetrics();
      if (!hw.throttledReason) {
        void runAutonomousKanbanWorkerTick().then((r) => {
          if (r.worked) broadcastEvent('state:updated');
        });
      }
    }
  }, 60_000);

  // Autonomous Heartbeat & Uptime scheduler
  setInterval(() => {
    const s = getState();
    if (!s.settings.onboardingCompleted || isSystemLockedDown() || !s.settings.heartbeatEnabled)
      return;
    if (s.activeExplicitTaskAgentId) return; // Explicit user instruction takes priority
    const hw = collectHardwareMetrics();
    if (hw.throttledReason) return;

    const lastHb = s.settings.lastHeartbeatAt ? Date.parse(s.settings.lastHeartbeatAt) : 0;
    const intervalMs = Math.max(1, s.settings.heartbeatIntervalMinutes || 5) * 60_000;
    if (Date.now() - lastHb >= intervalMs) {
      void runHeartbeatTick(async (msg) => {
        await sendTelegramMessage(msg);
      }).then(() => broadcastEvent('state:updated'));
    }
  }, 60_000);

  // Daily automatic model discovery refresh (24h)
  setInterval(
    () => {
      const s = getState();
      const last = s.settings.lastModelDiscoveryAt
        ? Date.parse(s.settings.lastModelDiscoveryAt)
        : 0;
      const oneDayMs = 24 * 60 * 60 * 1000;
      if (Date.now() - last >= oneDayMs) {
        void discoverModels().then(() => broadcastEvent('state:updated'));
      }
    },
    60 * 60 * 1000
  );

  // GitHub Automatic OTA Update scheduler
  let lastAutoOtaCheckMs = 0;
  setInterval(
    () => {
      const s = getState();
      if (!s.settings.autoUpdateEnabled || isSystemLockedDown()) return;
      const intervalMs = Math.max(1, s.settings.autoUpdateCheckHours || 6) * 3_600_000;
      if (Date.now() - lastAutoOtaCheckMs < intervalMs) return;
      lastAutoOtaCheckMs = Date.now();
      void checkOtaUpdates().then((status) => {
        if (status.updateAvailable && status.hasGitRepo) {
          applyOtaUpdate();
          broadcastEvent('state:updated');
        }
      });
    },
    15 * 60 * 1000
  );

  // M21 Approval Expiry + Ú8 Calendar Reminders + Ú17 Periodic Workflows + M41 Ollama Idle Unload + M57 HA Triggers (every 60s)
  let watchdogCounter = 0;
  setInterval(() => {
    let changed = false;
    const expired = expireStaleApprovals();
    if (expired > 0) changed = true;

    void checkOllamaIdleUnload().then((unloaded) => {
      if (unloaded) broadcastEvent('state:updated');
    });

    const s = getState();
    const nowMs = Date.now();
    for (const ev of s.calendarEvents) {
      if (ev.triggered) continue;
      const startMs = Date.parse(ev.startAt);
      if (!Number.isFinite(startMs)) continue;
      const leadMs = Math.max(0, ev.reminderMinutes || 0) * 60_000;
      if (nowMs >= startMs - leadMs && nowMs <= startMs + 3_600_000) {
        updateState((draft) => {
          const ref = draft.calendarEvents.find((x) => x.id === ev.id);
          if (ref) ref.triggered = true;
        });
        broadcastEvent('reminder:alert', ev);
        void sendTelegramMessage(
          `Emlékeztető: ${ev.title} (${new Date(ev.startAt).toLocaleString()})`
        );
        changed = true;
      }
    }

    if (!isSystemLockedDown() && s.settings.onboardingCompleted) {
      for (const wf of s.workflows) {
        if (!wf.enabled || wf.triggerType !== 'cron') continue;
        const everyMins = Number(wf.triggerConfig);
        if (Number.isFinite(everyMins) && everyMins > 0) {
          const lastMs = wf.lastRunAt ? Date.parse(wf.lastRunAt) : 0;
          if (nowMs - lastMs >= everyMins * 60_000) {
            void executeWorkflow(wf.id).then(() => broadcastEvent('state:updated'));
          }
        }
      }
      if (s.workflows.some((w) => w.enabled && w.triggerType === 'ha_state')) {
        void evaluateHomeAssistantWorkflowTriggers().then((t) => {
          if (t > 0) broadcastEvent('state:updated');
        });
      }
      watchdogCounter += 1;
      if (watchdogCounter % 10 === 0 && s.watchedPages.length > 0) {
        void checkWatchedPages().then(() => broadcastEvent('state:updated'));
      }
      if (watchdogCounter % 15 === 0 && (s.visualWatchItems?.length ?? 0) > 0) {
        void runVisualWatchCheck().then((vw) => {
          for (const ch of vw.changedItems) {
            void sendTelegramMessage(`Vizuális oldalváltozás észlelve: ${ch.name} (${ch.url})`);
          }
          if (vw.changedItems.length > 0) broadcastEvent('state:updated');
        });
      }
      if (watchdogCounter % 5 === 0 && s.settings.selfHealingDaemonEnabled !== false) {
        void runSelfHealingDaemonTick().then((h) => {
          if (h.healedActions.length > 0 || h.failedServices.length > 0)
            broadcastEvent('state:updated');
        });
      }
      if (watchdogCounter % 5 === 0 && s.settings.dockerAutoHealEnabled !== false) {
        void runDockerWatchtowerHeal({ autoRestartExited: true }).then((d) => {
          if (d.restarted.length > 0) broadcastEvent('state:updated');
        });
      }
      if (watchdogCounter % Math.max(10, s.settings.speedtestIntervalMinutes || 60) === 0) {
        void runLanSentinelAndSpeedtest({ runSpeedtest: true }).then(() =>
          broadcastEvent('state:updated')
        );
      }
      if (s.settings.ruleAutomationsEnabled !== false) {
        void evaluateAutonomyRules().then((ev) => {
          if (ev.triggered.length > 0) broadcastEvent('state:updated');
        });
      }
    }

    // RAM/OOM Watchdog runs regardless of kill switch to protect host stability
    void runRamOomWatchdogTick().then((wd) => {
      if (wd.triggered) {
        broadcastEvent('state:updated');
        if (wd.ramPercent >= 93) {
          void sendTelegramMessage(
            `RAM Őrszem riasztás (${wd.ramPercent}%): ${wd.actionsTaken.join(', ')}`
          );
          void dispatchWebPushNotification(
            {
              title: 'NovaSwarm RAM Őrszem',
              body: `${wd.ramPercent}% — ${wd.actionsTaken.join(', ')}`,
            },
            { broadcastEvent }
          );
        }
      }
    });

    // Proactive Morning/Evening Brief + Email Triage minute check
    if (s.settings.onboardingCompleted && !isSystemLockedDown()) {
      const nowD = new Date();
      const hhmm = `${String(nowD.getHours()).padStart(2, '0')}:${String(nowD.getMinutes()).padStart(2, '0')}`;
      const todayPrefix = nowD.toISOString().slice(0, 10);
      const events = s.proactiveEvents || [];
      if (
        s.settings.morningBriefTime &&
        hhmm === s.settings.morningBriefTime &&
        !events.some((e) => e.kind === 'morning_brief' && e.createdAt.startsWith(todayPrefix))
      ) {
        void buildProactiveBrief('morning').then((b) => {
          void sendTelegramMessage(b.text);
          void dispatchWebPushNotification(
            { title: b.title, body: b.text.slice(0, 220) },
            { broadcastEvent }
          );
          if (s.settings.inboxTriageEnabled !== false) runEmailInboxTriage();
          broadcastEvent('state:updated');
        });
      }
      if (
        s.settings.eveningBriefTime &&
        hhmm === s.settings.eveningBriefTime &&
        !events.some((e) => e.kind === 'evening_brief' && e.createdAt.startsWith(todayPrefix))
      ) {
        void buildProactiveBrief('evening').then((b) => {
          void sendTelegramMessage(b.text);
          void dispatchWebPushNotification(
            { title: b.title, body: b.text.slice(0, 220) },
            { broadcastEvent }
          );
          broadcastEvent('state:updated');
        });
      }
    }

    if (changed) broadcastEvent('state:updated');
  }, 60_000);

  // M18 Bidirectional Discord/Slack Polling, Batch 6 Smart Reminders & Batch 7 Countdown Timers (every 25s)
  setInterval(() => {
    const s = getState();
    if (!isSystemLockedDown()) {
      void processDueSmartReminders().then((rem) => {
        if (rem.firedCount > 0) broadcastEvent('state:updated');
      });
      const doneTimers = processDueCountdownTimers();
      if (doneTimers.completedCount > 0) {
        for (const tm of doneTimers.completedTimers) {
          broadcastEvent('timer:done', tm);
          void sendTelegramMessage(`⏱️ Időzítő lejárt: ${tm.label}`).catch(() => {});
          if (s.settings.ttsHostSpeakerEnabled) {
            speakOnHostSpeaker(`Lejárt az időzítő: ${tm.label}`);
          }
        }
        broadcastEvent('state:updated');
      }
    }
    if (!isSystemLockedDown()) {
      void processLlmRequestQueueTick().then((qOut) => {
        if (qOut.completed > 0) broadcastEvent('state:updated');
      });
      void processNextPriorityJobs().then((jOut) => {
        if (jOut.processed > 0) broadcastEvent('state:updated');
      });
    }
    if (isSystemLockedDown() || !s.settings.onboardingCompleted) return;
    if (!s.channelConnectors.some((c) => c.enabled && c.pollingEnabled)) return;
    void pollExternalChannels().then((r) => {
      if (r.processed > 0) broadcastEvent('state:updated');
    });
  }, 25_000);

  // Retry deferred offline Ollama pulls periodically when Ollama & internet return
  setInterval(() => {
    const pending = getState().settings.ollamaPendingPullModels || [];
    if (pending.length === 0) return;
    void (async () => {
      const probe = await listInstalledOllamaModelsViaRouter();
      if (!probe.reachable) return;
      const fulfilled: string[] = [];
      for (const m of pending) {
        if (probe.models.some((x) => x.name === m || x.name.startsWith(`${m}:`))) {
          fulfilled.push(m);
          continue;
        }
        const pulled = await pullOllamaModelViaRouter(m);
        if (pulled.ok) fulfilled.push(m);
      }
      if (fulfilled.length > 0) {
        updateState((draft) => {
          draft.settings.ollamaPendingPullModels = (
            draft.settings.ollamaPendingPullModels || []
          ).filter((x) => !fulfilled.includes(x));
        });
        broadcastEvent('state:updated');
      }
    })();
  }, 15 * 60_000);

  // Ú61 Night Shift Scheduler, M156 Retention Pruner, Total Autonomy Exception Digest & Weekly Benchmark
  setInterval(() => {
    const s = getState();
    if (isSystemLockedDown() || !s.settings.onboardingCompleted) return;
    if (s.settings.nightShiftEnabled && !s.activeExplicitTaskAgentId) {
      const lastNs = s.settings.lastNightShiftAt ? Date.parse(s.settings.lastNightShiftAt) : 0;
      const intervalMs = Math.max(15, s.settings.nightShiftIntervalMinutes || 180) * 60_000;
      if (Date.now() - lastNs >= intervalMs) {
        const hw = collectHardwareMetrics();
        if (!hw.throttledReason) {
          void runNightShiftCycle().then(() => broadcastEvent('state:updated'));
        }
      }
    }
    pruneRetentionData();
    pruneExpiredEphemeralNotes();
    try {
      const autoSnap = maybeRunDailyAutoPhoenixSnapshot();
      if (autoSnap.created) {
        broadcastEvent('state:updated');
      }
    } catch {
      // non-fatal
    }
    void maybeSendDailyAuditAnchorToTelegram().catch(() => {});
    if (s.settings.totalAutonomyEnabled) {
      const summaryHour = s.settings.exceptionTelegramSummaryHour ?? 20;
      if (new Date().getHours() >= summaryHour) {
        void flushDailyExceptionDigest().catch(() => {});
      }
      buildOrRefreshWorldModel();
      if (s.settings.weeklyBenchmarkEnabled !== false) {
        const latestEval = (s.weeklyEvaluations || [])[0];
        const weekMs = 7 * 24 * 60 * 60 * 1000;
        if (!latestEval || Date.now() - Date.parse(latestEval.createdAt) >= weekMs) {
          void runWeeklySelfEvaluationBenchmark({ force: false }).catch(() => {});
        }
      }
    }
    if (s.settings.smartHomeHabitLearningEnabled !== false) {
      try {
        const proposed = detectHabitPatternsAndProposeAutomations(3);
        if (proposed.length > 0) broadcastEvent('state:updated');
      } catch {
        // non-fatal
      }
    }
    if (
      s.settings.externalEncryptedBackupEnabled &&
      (s.settings.hasExternalBackupPassword || process.env.NOVASWARM_BACKUP_PASSWORD)
    ) {
      const lastExt = s.settings.lastExternalBackupAt
        ? Date.parse(s.settings.lastExternalBackupAt)
        : 0;
      const dayMs = 24 * 60 * 60 * 1000;
      if (Date.now() - lastExt >= dayMs) {
        void runExternalEncryptedBackup()
          .then(() => broadcastEvent('state:updated'))
          .catch(() => {});
      }
    }
    try {
      runSqliteMaintenance();
    } catch {
      // non-fatal
    }
    try {
      const reliability = runReliabilityTick();
      if (reliability.sampled || reliability.backupCreated || reliability.dailyReport) {
        broadcastEvent('state:updated');
      }
    } catch {
      // non-fatal
    }
    const selfTestEveryMs = Math.max(1, s.settings.scheduledSelfTestHours || 24) * 3600_000;
    const lastSelfAt = s.lastSelfTestReport?.ranAt ? Date.parse(s.lastSelfTestReport.ranAt) : 0;
    if (Date.now() - lastSelfAt >= selfTestEveryMs) {
      try {
        runCoreSelfTests('scheduled');
      } catch {
        // non-fatal
      }
    }
  }, 15 * 60_000);

  const shutdownGracefully = () => {
    try {
      closeSqliteWal();
    } catch {
      // best effort
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2500);
  };
  process.on('SIGTERM', shutdownGracefully);
  process.on('SIGINT', shutdownGracefully);

  server.on('error', (err) => {
    console.error(`NovaSwarm HTTP szerver hiba (port ${PORT}):`, err);
    process.exit(1);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `NovaSwarm server running on http://0.0.0.0:${PORT} (listen after ${Date.now() - bootStartedAt} ms)`
    );
    setImmediate(async () => {
      const deferredStartedAt = Date.now();
      try {
        await runDeferredStartupInit();
      } catch (err) {
        console.warn('[NovaSwarm] Deferred startup init error (non-fatal):', err);
      }
      console.log(`[NovaSwarm] Deferred startup init done in ${Date.now() - deferredStartedAt} ms`);
    });
  });
}

bootstrap().catch((err) => {
  console.error('Fatal NovaSwarm startup error:', err);
  process.exit(1);
});
