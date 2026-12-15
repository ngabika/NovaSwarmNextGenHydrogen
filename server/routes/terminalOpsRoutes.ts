import { SELF_DOCUMENTATION_TEXT, handleUserTurn } from '../agents/engine';
import {
  computeSecurityHardeningScore,
  getOtaCommitHistory,
  rollbackOtaToCommit,
} from '../infra/superAdmin';
import { applyApprovedRouterBlock } from '../network/networkDiagnosticsSuite';
import { runUnifiedDoctor } from '../platform/reliabilityAndDiagnostics';
import { hasValidHumanSessionCookie } from '../security/auth';
import {
  activateKillSwitch,
  assertHostPermission,
  deactivateKillSwitch,
  resolveApproval,
} from '../security/permissionGate';
import {
  applyGuardedSelfModification,
  getCommitDiff,
  getRecentGitHistory,
  rollbackSelfModToCommit,
} from '../selfmod/gitGuard';
import { getState, hasWebAuthPassword, updateState } from '../state/store';
import {
  applyOtaUpdate,
  checkOtaUpdates,
  createBackupPoint,
  getOtaGitDiff,
  maybeSendDailyAuditAnchorToTelegram,
  registerCronTask,
  requestOsPackageUpgradeAsync,
  restoreBackupPoint,
} from '../system/ops';
import {
  notifyApprovalToTelegram,
  processTelegramInput,
  sendTelegramMessage,
} from '../telegram/bot';
import {
  closeTerminalSession,
  createTerminalSession,
  getTerminalBuffer,
  getTerminalRecording,
  listTerminalRecordings,
  listTerminalSessions,
} from '../terminal/ptyManager';
import { handleApiError } from './routeError';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function registerTerminalOpsRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Terminal REST endpoints
  router.get('/terminal/sessions', (_req, res) => {
    res.json({ sessions: listTerminalSessions() });
  });

  router.post('/terminal/sessions', (req, res) => {
    try {
      const { initiator, agentId, cols, rows } = req.body as {
        initiator?: string;
        agentId?: string;
        cols?: number;
        rows?: number;
      };
      const session = createTerminalSession({
        initiator: initiator || 'Felhasználó',
        agentId,
        cols,
        rows,
      });
      broadcastEvent('state:updated');
      res.json({ session });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/terminal/sessions/:id', (req, res) => {
    closeTerminalSession(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/terminal/sessions/:id/buffer', (req, res) => {
    const lines = Math.min(150, Math.max(10, Number(req.query.lines || 50)));
    res.json({ sessionId: req.params.id, buffer: getTerminalBuffer(req.params.id, lines) });
  });

  router.get('/terminal/recordings', (_req, res) => {
    res.json({ recordings: listTerminalRecordings() });
  });

  router.get('/terminal/recordings/:id', (req, res) => {
    const rec = getTerminalRecording(req.params.id);
    if (!rec) return res.status(404).json({ error: 'Terminál felvétel nem található.' });
    res.json({ recording: rec });
  });

  // Approvals & Kill Switch
  router.post('/approvals/:id/resolve', (req, res) => {
    const { decision } = req.body as { decision: 'approved' | 'rejected' };
    const resolved = resolveApproval(req.params.id, decision, 'web');
    if (!resolved) return res.status(404).json({ error: 'Függőben lévő kérelem nem található.' });
    if (resolved.type === 'router_block' && resolved.status === 'approved') {
      applyApprovedRouterBlock(resolved);
    }
    broadcastEvent('state:updated');
    res.json({ approval: resolved });
  });

  router.post('/kill-switch', (req, res) => {
    if (req.headers['x-novaswarm-tool'] || req.headers.authorization) {
      return res.status(403).json({
        error: 'Ágens vagy Bearer token nem módosíthatja a vészleállítót.',
        code: 'AGENT_PRIVILEGE_BOUNDARY',
      });
    }
    if (hasWebAuthPassword() && !hasValidHumanSessionCookie(req.headers)) {
      return res.status(401).json({
        error: 'A vészleállító kapcsolásához érvényes emberi Web UI munkamenet-süti szükséges.',
        code: 'HUMAN_SESSION_REQUIRED',
      });
    }
    const { active } = req.body as { active: boolean };
    if (active) {
      activateKillSwitch('web');
    } else {
      if (getState().settings.lockdownActive) {
        return res.status(423).json({
          error:
            'LOCKDOWN vészleállítás aktív — feloldás kizárólag a tulajdonos jelszavával a /api/total-autonomy/unlock végponton lehetséges.',
          code: 'LOCKDOWN_REQUIRES_VERIFIED_UNLOCK',
        });
      }
      deactivateKillSwitch();
    }
    broadcastEvent('state:updated');
    res.json({ active: getState().settings.killSwitchActive });
  });

  // Self-modification, Git History, Diff & Rollback (M15)
  router.get('/selfmod/history', (_req, res) => {
    res.json({ commits: getRecentGitHistory() });
  });

  router.get('/selfmod/diff/:hash', (req, res) => {
    res.json(getCommitDiff(req.params.hash));
  });

  router.post('/selfmod/rollback', (req, res) => {
    try {
      const { hash } = req.body as { hash: string };
      if (!hash?.trim()) return res.status(400).json({ error: 'Commit hash kötelező.' });
      const result = rollbackSelfModToCommit(hash.trim());
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/selfmod/apply', (req, res) => {
    try {
      const { targetPath, newContent, commitMessage, agentId } = req.body as {
        targetPath: string;
        newContent: string;
        commitMessage?: string;
        agentId?: string;
      };
      const result = applyGuardedSelfModification({
        targetPath,
        newContent,
        commitMessage: commitMessage || `feat(selfmod): update ${targetPath}`,
        agentId: agentId || 'user',
      });
      if (result.pendingApproval && result.approvalId) {
        const reqObj = getState().approvals.find((a) => a.id === result.approvalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
        else {
          void sendTelegramMessage(
            `Érzékeny önmódosítási kérelem: ${targetPath}\nJóváhagyás: /approve ${result.approvalId.slice(0, 8)}`
          );
        }
      }
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  /** M33: Scoped search-and-replace self-modification patch */
  router.post('/selfmod/apply-diff', (req, res) => {
    try {
      const { targetPath, search, replace, commitMessage, agentId } = req.body as {
        targetPath: string;
        search: string;
        replace: string;
        commitMessage?: string;
        agentId?: string;
      };
      if (!targetPath?.trim() || typeof search !== 'string' || !search.length) {
        return res.status(400).json({ error: 'Célfájl és keresendő blokk kötelező.' });
      }
      const abs = path.resolve(process.cwd(), targetPath.replace(/^\/+/, ''));
      if (!abs.startsWith(process.cwd() + path.sep) || !fs.existsSync(abs)) {
        return res.status(404).json({ error: 'Fájl nem található a projektben.' });
      }
      const original = fs.readFileSync(abs, 'utf8');
      if (!original.includes(search)) {
        return res
          .status(400)
          .json({ error: 'A keresett kódrészlet nem található pontos egyezéssel a fájlban.' });
      }
      const updated = original.replace(search, replace ?? '');
      const result = applyGuardedSelfModification({
        targetPath,
        newContent: updated,
        commitMessage: commitMessage || `patch(selfmod): update ${targetPath}`,
        agentId: agentId || 'user',
      });
      if (result.pendingApproval && result.approvalId) {
        const reqObj = getState().approvals.find((a) => a.id === result.approvalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
      }
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // System Backups, OS Upgrade, OTA, Docs, Cron, Telegram Command Tester
  router.post('/system/backup', (_req, res) => {
    const point = createBackupPoint();
    broadcastEvent('state:updated');
    res.json({ backup: point });
  });

  router.post('/system/restore/:id', (req, res) => {
    const ok = restoreBackupPoint(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Mentési pont nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/system/os-upgrade', async (_req, res) => {
    try {
      const result = await requestOsPackageUpgradeAsync('Web UI');
      if (result.queuedApprovalId) {
        const reqObj = getState().approvals.find((a) => a.id === result.queuedApprovalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
        else {
          void sendTelegramMessage(
            `OS csomagfrissítés jóváhagyásra vár: ${result.command}\nJóváhagyás: /approve ${result.queuedApprovalId.slice(0, 8)}`
          );
        }
      }
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/system/ota', async (_req, res) => {
    const status = await checkOtaUpdates();
    res.json(status);
  });

  router.get('/system/ota/diff', (_req, res) => {
    res.json(getOtaGitDiff());
  });

  router.post('/system/ota/apply', (_req, res) => {
    const result = applyOtaUpdate();
    broadcastEvent('state:updated');
    res.json(result);
  });

  router.get('/system/ota/commits', (_req, res) => {
    res.json({ commits: getOtaCommitHistory(12) });
  });

  router.post('/system/ota/rollback', (req, res) => {
    try {
      const { hash } = req.body as { hash: string };
      const out = rollbackOtaToCommit(hash || '');
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/system/hardening', (_req, res) => {
    res.json(computeSecurityHardeningScore());
  });

  router.post('/system/doctor', async (_req, res) => {
    const out = await runUnifiedDoctor();
    broadcastEvent('state:updated');
    res.json(out);
  });

  router.get('/system/docs', (_req, res) => {
    res.json({ documentation: SELF_DOCUMENTATION_TEXT });
  });

  router.post('/cron', (req, res) => {
    const { name, cronExpression, prompt, targetAgentId } = req.body as {
      name: string;
      cronExpression: string;
      prompt: string;
      targetAgentId?: string;
    };
    if (!name?.trim() || !cronExpression?.trim() || !prompt?.trim()) {
      return res.status(400).json({ error: 'Név, cron kifejezés és feladat prompt kötelező.' });
    }
    const task = {
      id: `cron-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      cronExpression: cronExpression.trim(),
      prompt: prompt.trim(),
      targetAgentId: targetAgentId || getState().agents.find((a) => !a.isSupervisor)?.id || '',
      enabled: true,
      lastRunAt: null,
      lastResult: null,
    };
    updateState((s) => {
      s.cronTasks.push(task);
    });
    registerCronTask(task, async (t) => {
      const state = getState();
      if (state.settings.killSwitchActive) return;
      const turn = await handleUserTurn({
        threadId: state.threads[0]?.id || 'thread-main',
        content: `[Cron: ${t.name}] ${t.prompt}`,
        channel: 'web',
        targetAgentId: t.targetAgentId,
      });
      updateState((s) => {
        const ref = s.cronTasks.find((c) => c.id === t.id);
        if (ref) {
          ref.lastRunAt = new Date().toISOString();
          ref.lastResult = turn.coordinatorReply.content.slice(0, 200);
        }
      });
      broadcastEvent('state:updated');
    });
    broadcastEvent('state:updated');
    res.json({ task });
  });

  router.delete('/cron/:id', (req, res) => {
    updateState((s) => {
      s.cronTasks = s.cronTasks.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/telegram/command', async (req, res) => {
    try {
      const { text } = req.body as { text: string };
      if (!text?.trim()) return res.status(400).json({ error: 'Parancs vagy szöveg kötelező.' });
      const reply = await processTelegramInput(text);
      broadcastEvent('state:updated');
      res.json({ reply });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/host/check-access', (_req, res) => {
    try {
      assertHostPermission('host_access_check');
      res.json({ granted: true });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // M22: Audit Export (JSON / CSV)
  router.get('/audit/export', (req, res) => {
    const format = String(req.query.format || 'json').toLowerCase();
    const logs = getState().auditLogs;
    if (format === 'csv') {
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = 'id,timestamp,type,sourceAgentId,sourceAgentName,verifiedExecution,message\n';
      const rows = logs
        .map((l) =>
          [
            l.id,
            l.timestamp,
            l.type,
            l.sourceAgentId,
            l.sourceAgentName,
            l.verifiedExecution ? 'true' : 'false',
            l.message,
          ]
            .map(esc)
            .join(',')
        )
        .join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-audit.csv"');
      return res.send(header + rows);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-audit.json"');
    return res.send(JSON.stringify(logs, null, 2));
  });

  router.post('/audit/anchor-telegram', async (req, res) => {
    try {
      const out = await maybeSendDailyAuditAnchorToTelegram(undefined, {
        force: Boolean(req.body?.force),
      });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });
}
