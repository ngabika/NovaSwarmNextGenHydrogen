import express from 'express';
import type {
  CacheNamespace,
  FeatureFlagStage,
  JobPriority,
  ScopedApiTokenScope,
} from '../../shared/types';
import { runSqliteMaintenance } from '../state/sqliteWal';
import { getState, updateState } from '../state/store';
import { getMultiLayerCacheStats, invalidateCacheNamespace } from '../platform/cacheLayer';
import { getPlatformEventBusSnapshot, publishPlatformEvent } from '../platform/eventBus';
import {
  cancelPriorityJob,
  enqueuePriorityJob,
  listPriorityJobs,
  processNextPriorityJobs,
} from '../platform/jobQueue';
import { listPlatformMigrationsStatus, runPlatformMigrations } from '../platform/migrations';
import {
  buildExtendedOpenApiSpec,
  createScopedApiToken,
  revokeScopedApiToken,
} from '../platform/openapi';
import {
  executePluginInSandbox,
  fetchTrustedRemoteModuleCatalog,
  getHostResourceBudgetOverview,
  getLazyModuleStatus,
  installPlatformPlugin,
  listFeatureFlags,
  loadLocalModuleCatalog,
  markModuleLoaded,
  resolvePendingPluginApproval,
  setPlatformPluginEnabled,
  uninstallPlatformPlugin,
  updateFeatureFlag,
} from '../platform/pluginManager';
import {
  getProfilerSummary,
  listAgentQuotas,
  updateAgentQuotaLimits,
} from '../platform/profilerAndQuotas';
import {
  createPreUpdateCheckpoint,
  exportVersionedConfiguration,
  importVersionedConfiguration,
  inspectDependencyHealth,
  recordAnonymizedError,
  runCoreSelfTests,
  runUnifiedDoctor,
  verifyUpdateHealthOrRollback,
} from '../platform/reliabilityAndDiagnostics';
import { resolveServiceDependencyGraph } from '../platform/serviceGraph';

export function createPlatformRouter(broadcastEvent: (type: string, payload?: unknown) => void) {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    recordAnonymizedError(msg, 'platform_api', 'platformRouter');
    res.status(400).json({ error: msg });
  };

  router.get('/status', (_req, res) => {
    const s = getState();
    const budget = getHostResourceBudgetOverview();
    const lazy = getLazyModuleStatus();
    const dag = resolveServiceDependencyGraph();
    const migs = listPlatformMigrationsStatus();
    res.json({
      budget,
      lazy,
      serviceGraphSummary: {
        hasCycle: dag.hasCycle,
        nodeCount: dag.nodes.length,
        totalEstimatedRamMb: dag.totalEstimatedRamMb,
      },
      migrationsApplied: migs.filter((m) => m.status === 'applied').length,
      migrationsTotal: migs.length,
      pluginsInstalled: (s.platformPlugins || []).length,
      pluginsPending: (s.pluginPendingApprovals || []).length,
      lastSelfTestReport: s.lastSelfTestReport || null,
      scopedApiTokensEnabled: Boolean(s.settings.scopedApiTokensEnabled),
      localErrorReporterEnabled: Boolean(s.settings.localErrorReporterEnabled),
    });
  });

  // F282: Module Catalog
  router.get('/catalog', async (req, res) => {
    try {
      const localItems = loadLocalModuleCatalog();
      const remoteUrl = typeof req.query.remoteUrl === 'string' ? req.query.remoteUrl.trim() : '';
      const remoteItems = remoteUrl ? await fetchTrustedRemoteModuleCatalog(remoteUrl) : [];
      res.json({ localItems, remoteItems });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // F281: Plugins
  router.get('/plugins', (_req, res) => {
    const s = getState();
    res.json({
      installed: s.platformPlugins || [],
      pendingApprovals: s.pluginPendingApprovals || [],
    });
  });

  router.post('/plugins/install', async (req, res) => {
    try {
      const out = await installPlatformPlugin(req.body || {});
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/plugins/:id/approval', (req, res) => {
    try {
      const decision = req.body?.decision === 'approve' ? 'approve' : 'reject';
      const resolved = resolvePendingPluginApproval(req.params.id, decision);
      if (!resolved) return res.status(404).json({ error: 'Függőben lévő plugin nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true, plugin: resolved });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/plugins/:id', (req, res) => {
    try {
      const enabled = Boolean(req.body?.enabled);
      const ack = Boolean(req.body?.acknowledgeResourceWarning);
      const updated = setPlatformPluginEnabled(req.params.id, enabled, ack);
      broadcastEvent('state:updated');
      res.json({ ok: true, plugin: updated });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/plugins/:id', (req, res) => {
    const removed = uninstallPlatformPlugin(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Plugin nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/plugins/:id/execute', (req, res) => {
    const inputData =
      req.body?.input && typeof req.body.input === 'object' && !Array.isArray(req.body.input)
        ? (req.body.input as Record<string, unknown>)
        : {};
    const out = executePluginInSandbox(req.params.id, inputData);
    broadcastEvent('state:updated');
    res.status(out.ok ? 200 : 400).json(out);
  });

  // F213 & F218: Feature Flags & Lazy Load Marking
  router.get('/flags', (_req, res) => {
    res.json({ flags: listFeatureFlags(), lazy: getLazyModuleStatus() });
  });

  router.patch('/flags/:id', (req, res) => {
    try {
      const updated = updateFeatureFlag(req.params.id, {
        stage: req.body?.stage as FeatureFlagStage | undefined,
        rolloutPct: typeof req.body?.rolloutPct === 'number' ? req.body.rolloutPct : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, flag: updated });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/modules/:id/loaded', (req, res) => {
    markModuleLoaded(req.params.id);
    res.json({ ok: true, lazy: getLazyModuleStatus() });
  });

  // F283: Service Dependency Graph
  router.get('/service-graph', (_req, res) => {
    res.json(resolveServiceDependencyGraph());
  });

  // F284: Priority Background Job Queue
  router.get('/jobs', (_req, res) => {
    res.json(listPriorityJobs());
  });

  router.post('/jobs', (req, res) => {
    try {
      const job = enqueuePriorityJob({
        name: String(req.body?.name || 'Platform ellenőrző feladat'),
        kind: String(req.body?.kind || 'noop_check'),
        priority: (req.body?.priority || 'normal') as JobPriority,
        maxAttempts: typeof req.body?.maxAttempts === 'number' ? req.body.maxAttempts : 3,
        payload: req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {},
      });
      res.json({ ok: true, job });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/jobs/process', async (_req, res) => {
    const out = await processNextPriorityJobs();
    res.json({ ok: true, ...out, ...listPriorityJobs() });
  });

  router.post('/jobs/:id/cancel', (req, res) => {
    const job = cancelPriorityJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'Háttérfeladat nem található.' });
    res.json({ ok: true, job });
  });

  // F285 & F286: Agent Quotas & Profiler
  router.get('/quotas', (_req, res) => {
    res.json({ quotas: listAgentQuotas() });
  });

  router.patch('/quotas/:agentId', (req, res) => {
    try {
      const updated = updateAgentQuotaLimits(req.params.agentId, req.body || {});
      broadcastEvent('state:updated');
      res.json({ ok: true, quota: updated });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/profiler', (_req, res) => {
    res.json(getProfilerSummary());
  });

  // F287: Multi-layer Cache
  router.get('/cache', (_req, res) => {
    res.json({ layers: getMultiLayerCacheStats() });
  });

  router.post('/cache/invalidate', (req, res) => {
    const ns = req.body?.namespace as CacheNamespace | undefined;
    if (ns && (ns === 'model' || ns === 'web' || ns === 'compute')) {
      const cleared = invalidateCacheNamespace(ns);
      return res.json({ ok: true, namespace: ns, cleared });
    }
    const cleared =
      invalidateCacheNamespace('model') +
      invalidateCacheNamespace('web') +
      invalidateCacheNamespace('compute');
    return res.json({ ok: true, namespace: 'all', cleared });
  });

  // F288: SQLite Migrations
  router.get('/migrations', (_req, res) => {
    res.json({ records: listPlatformMigrationsStatus() });
  });

  router.post('/migrations/run', (req, res) => {
    try {
      const dryRun = Boolean(req.body?.dryRun);
      const out = runPlatformMigrations({ dryRun });
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // F289: Event Bus
  router.get('/events', (_req, res) => {
    res.json(getPlatformEventBusSnapshot());
  });

  router.post('/events', (req, res) => {
    const topic = String(req.body?.topic || 'platform:ping');
    const event = publishPlatformEvent(topic, 'ui', req.body?.payload || {});
    res.json({ ok: true, event });
  });

  // F211–F220: Reliability, Maintenance, Config Export/Import & Doctor
  router.get('/reliability/summary', (_req, res) => {
    const s = getState();
    res.json({
      checkpoints: s.preUpdateCheckpoints || [],
      lastSelfTest: s.lastSelfTestReport || null,
      crashReports: (s.anonymizedCrashReports || []).slice(0, 30),
      localErrorReporterEnabled: Boolean(s.settings.localErrorReporterEnabled),
      scheduledSelfTestHours: s.settings.scheduledSelfTestHours ?? 24,
      dependencies: inspectDependencyHealth(),
    });
  });

  router.post('/reliability/checkpoint', (req, res) => {
    const label =
      typeof req.body?.label === 'string' ? req.body.label : 'Kézi frissítés előtti mentés';
    const checkpoint = createPreUpdateCheckpoint(label);
    broadcastEvent('state:updated');
    res.json({ ok: true, checkpoint });
  });

  router.post('/reliability/verify-or-rollback', (req, res) => {
    const out = verifyUpdateHealthOrRollback({
      checkpointId: typeof req.body?.checkpointId === 'string' ? req.body.checkpointId : undefined,
      forceFailForTest: Boolean(req.body?.forceFailForTest),
    });
    broadcastEvent('state:updated');
    res.json(out);
  });

  router.post('/reliability/self-test', (_req, res) => {
    const report = runCoreSelfTests('manual');
    broadcastEvent('state:updated');
    res.json(report);
  });

  router.post('/reliability/db-maintenance', (_req, res) => {
    try {
      const report = runSqliteMaintenance();
      res.json(report);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/reliability/dependencies', (_req, res) => {
    res.json(inspectDependencyHealth());
  });

  router.get('/reliability/config/export', (req, res) => {
    const hidden =
      typeof req.query.hiddenModules === 'string'
        ? req.query.hiddenModules.split(',').filter(Boolean)
        : [];
    res.json(exportVersionedConfiguration(hidden));
  });

  router.post('/reliability/config/import', (req, res) => {
    try {
      const out = importVersionedConfiguration(req.body);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/reliability/doctor', async (_req, res) => {
    try {
      const out = await runUnifiedDoctor();
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // F290: OpenAPI & Scoped External API Tokens (never allow scoped tokens to mint/revoke tokens!)
  router.get('/openapi', (_req, res) => {
    res.json(buildExtendedOpenApiSpec());
  });

  router.get('/tokens', (_req, res) => {
    const s = getState();
    res.json({
      enabled: Boolean(s.settings.scopedApiTokensEnabled),
      tokens: s.scopedApiTokens || [],
    });
  });

  router.post('/tokens', (req, res) => {
    try {
      if (req.headers.authorization?.toLowerCase().startsWith('bearer nsw_')) {
        return res
          .status(403)
          .json({ error: 'Korlátozott külső token nem hozhat létre új tokent.' });
      }
      const label = String(req.body?.label || 'Olvasási API kulcs');
      const scopes = Array.isArray(req.body?.scopes)
        ? (req.body.scopes as ScopedApiTokenScope[])
        : (['read:status', 'read:openapi'] as ScopedApiTokenScope[]);
      const out = createScopedApiToken({ label, scopes });
      broadcastEvent('state:updated');
      res.json({ ok: true, rawToken: out.rawToken, token: out.record });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/tokens/toggle', (req, res) => {
    if (req.headers.authorization?.toLowerCase().startsWith('bearer nsw_')) {
      return res.status(403).json({ error: 'Tiltott művelet külső tokennel.' });
    }
    const enabled = Boolean(req.body?.enabled);
    updateState((s) => {
      s.settings.scopedApiTokensEnabled = enabled;
    });
    broadcastEvent('state:updated');
    res.json({ ok: true, enabled });
  });

  router.delete('/tokens/:id', (req, res) => {
    if (req.headers.authorization?.toLowerCase().startsWith('bearer nsw_')) {
      return res.status(403).json({ error: 'Tiltott művelet külső tokennel.' });
    }
    const removed = revokeScopedApiToken(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Token nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  return router;
}
