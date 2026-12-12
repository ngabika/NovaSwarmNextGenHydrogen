import express from 'express';
import {
  buildOrRefreshWorldModel,
  resolveWeeklyRoutingRecommendation,
  runGoalLoopCycle,
  runWeeklySelfEvaluationBenchmark,
} from '../agents/autonomyOrchestrator';
import { buildNightShiftMorningReport, rollbackNightShiftChange } from '../agents/engine';
import { runExternalEncryptedBackup } from '../infra/externalBackup';
import { extractClientIp, hasValidHumanSessionCookie } from '../security/auth';
import {
  activateEmergencyLockdown,
  getTotalAutonomySummary,
  resetTaskCircuit,
  restoreSecuritySnapshot,
  runSecurityWatchdog,
  toggleTotalAutonomyMode,
  unlockEmergencyLockdown,
} from '../security/totalAutonomy';
import { getState, hasWebAuthPassword } from '../state/store';
import { computeCostAndEnergyReport } from '../system/costEnergyMonitor';
import { handleApiError } from './routeError';

export function createAutonomyOpsRouter(
  broadcastEvent: (type: string, payload?: unknown) => void
): express.Router {
  const router = express.Router();

  // ===== Total Autonomy, Lockdown, Security Restore, Watchdog & Decision Log =====
  router.get('/total-autonomy/status', (_req, res) => {
    const s = getState();
    res.json({
      ...getTotalAutonomySummary(),
      worldModelNodes: (s.worldModelNodes || []).slice(0, 100),
      worldModelEdges: (s.worldModelEdges || []).slice(0, 150),
      weeklyEvaluations: (s.weeklyEvaluations || []).slice(0, 10),
      goalCycles: (s.goalCycles || []).slice(0, 20),
    });
  });

  router.post('/total-autonomy/toggle', async (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
        return res.status(403).json({
          error: 'Ágens vagy Bearer token nem kapcsolhatja a Totális autonómia módot.',
          code: 'AGENT_PRIVILEGE_BOUNDARY',
        });
      }
      if (hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
        return res.status(401).json({
          error:
            'A Totális autonómia kapcsolásához érvényes emberi Web UI munkamenet-süti szükséges.',
          code: 'HUMAN_SESSION_REQUIRED',
        });
      }
      const { enabled, password } = req.body as { enabled?: boolean; password?: string };
      if (typeof enabled !== 'boolean') {
        return res.status(400).json({ error: 'Az "enabled" boolean mező kötelező.' });
      }
      const result = await toggleTotalAutonomyMode({
        enabled,
        password,
        clientIp: extractClientIp(req),
      });
      if (result.retryAfterSeconds) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      if (!result.ok) {
        return res.status(result.statusCode).json({
          error: result.error,
          code: result.code,
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      broadcastEvent('state:updated');
      return res.json({ ok: true, settings: result.settings, summary: getTotalAutonomySummary() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/total-autonomy/lockdown', async (req, res) => {
    try {
      const { reason } = (req.body || {}) as { reason?: string };
      const result = await activateEmergencyLockdown(
        'web',
        reason?.trim() || 'Web UI vészleállítás'
      );
      broadcastEvent('state:updated');
      res.json({ ok: true, ...result });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/total-autonomy/unlock', async (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          error:
            'Ágens nem oldhatja fel a vészleállítást — kizárólag a tulajdonos hitelesített jelszavával lehetséges.',
          code: 'INVIOLABLE_GUARANTEE',
        });
      }
      const { password } = (req.body || {}) as { password?: string };
      const result = await unlockEmergencyLockdown({
        password,
        actorIp: extractClientIp(req),
        actorLabel: 'web-owner',
      });
      if (result.retryAfterSeconds) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      if (!result.ok) {
        return res.status(result.statusCode).json({
          error: result.error,
          code: result.code,
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      broadcastEvent('state:updated');
      res.json({ ok: true, settings: getState().settings });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/total-autonomy/restore', (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res
          .status(403)
          .json({ error: 'Ágens nem hívhatja közvetlenül a kézi biztonsági visszaállítást.' });
      }
      const { stepsBack } = (req.body || {}) as { stepsBack?: number };
      const result = restoreSecuritySnapshot(Math.max(1, Number(stepsBack || 1) || 1), 'web-owner');
      broadcastEvent('state:updated');
      res.status(result.ok ? 200 : 404).json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/total-autonomy/watchdog/run', async (_req, res) => {
    try {
      const snaps = getState().securitySnapshots || [];
      const latestId = snaps[0]?.id || 'manual-probe';
      const wd = await runSecurityWatchdog({
        snapshotId: latestId,
        changeLabel: 'Kézi ellenőrzés',
      });
      broadcastEvent('state:updated');
      res.json(wd);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/total-autonomy/circuit-breaker/reset', (req, res) => {
    try {
      const { taskKey } = (req.body || {}) as { taskKey?: string };
      if (!taskKey?.trim()) return res.status(400).json({ error: 'taskKey kötelező.' });
      resetTaskCircuit(taskKey.trim());
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/total-autonomy/decisions', (req, res) => {
    const q = String(req.query.q || '')
      .trim()
      .toLowerCase();
    const category = String(req.query.category || '').trim();
    const highImpactOnly = req.query.highImpact === '1' || req.query.highImpact === 'true';
    const items = (getState().autonomyDecisions || []).filter((d) => {
      if (category && d.category !== category) return false;
      if (highImpactOnly && !d.highImpact) return false;
      if (q) {
        const hay = `${d.decision} ${d.rationale} ${d.agentId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    res.json({ decisions: items.slice(0, 150) });
  });

  router.post('/total-autonomy/world-model/refresh', (_req, res) => {
    const wm = buildOrRefreshWorldModel();
    broadcastEvent('state:updated');
    res.json(wm);
  });

  router.post('/total-autonomy/benchmark/run', async (req, res) => {
    try {
      const force = req.body?.force !== false;
      const report = await runWeeklySelfEvaluationBenchmark({ force });
      broadcastEvent('state:updated');
      res.json({ report });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/total-autonomy/benchmark/recommendations', (req, res) => {
    const { reportId, recommendationId, decision } = (req.body || {}) as {
      reportId?: string;
      recommendationId?: string;
      decision?: 'accepted' | 'dismissed';
    };
    if (!reportId || !recommendationId || (decision !== 'accepted' && decision !== 'dismissed')) {
      return res
        .status(400)
        .json({ error: 'reportId, recommendationId és érvényes decision kötelező.' });
    }
    const out = resolveWeeklyRoutingRecommendation(reportId, recommendationId, decision);
    if (!out.recommendation) return res.status(404).json({ error: 'Javaslat nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true, ...out });
  });

  // B5: Morning Night-Shift Report & 1-Click Per-Change Rollback
  router.get('/nightshift/morning-report', (req, res) => {
    const runId = typeof req.query.runId === 'string' ? req.query.runId : undefined;
    res.json({ report: buildNightShiftMorningReport(runId) });
  });

  router.post('/nightshift/rollback/:changeId', (req, res) => {
    try {
      const { runId } = (req.body || {}) as { runId?: string };
      const out = rollbackNightShiftChange(runId || '', req.params.changeId);
      if (!out.ok) return res.status(400).json(out);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // B7: External Encrypted Backups
  router.get('/system/external-backups', (_req, res) => {
    res.json({ backups: getState().externalBackups || [] });
  });

  router.post('/system/external-backup/run', async (req, res) => {
    try {
      const { password, targetType, destination } = (req.body || {}) as {
        password?: string;
        targetType?: 'usb_mount' | 'ssh_rsync' | 's3_compatible';
        destination?: string;
      };
      const record = await runExternalEncryptedBackup({ password, targetType, destination });
      broadcastEvent('state:updated');
      res.status(record.ok ? 200 : 400).json({ ok: record.ok, record });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // B8: Cost & Energy Monitor
  router.get('/analytics/cost-energy', (req, res) => {
    const days = typeof req.query.days === 'string' ? Number(req.query.days) : 30;
    const report = computeCostAndEnergyReport(Number.isFinite(days) && days > 0 ? days : 30);
    res.json({ report });
  });

  router.post('/total-autonomy/goal-cycle', async (req, res) => {
    try {
      const { goal } = (req.body || {}) as { goal?: string };
      if (!goal?.trim()) return res.status(400).json({ error: 'goal kötelező.' });
      const cycle = await runGoalLoopCycle({ goal: goal.trim() });
      broadcastEvent('state:updated');
      res.json({ cycle });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  return router;
}
