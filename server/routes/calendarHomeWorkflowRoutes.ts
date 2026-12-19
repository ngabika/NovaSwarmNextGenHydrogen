import { type ExpenseRecord, type WorkflowDefinition } from '../../shared/types';
import {
  buildSvgChartArtifact,
  createCustomWebhook,
  evaluateHomeAssistantWorkflowTriggers,
  executeWorkflow,
  exportSanitizedBundle,
  importSanitizedBundle,
  logFocusSession,
  runSandboxedCodeInterpreter,
  toggleHabitCheckin,
} from '../automation/workflowsAndProductivity';
import {
  callHomeAssistantService,
  categorizeMerchant,
  createCalendarEventGuarded,
  deleteCalendarEventGuarded,
  fetchEmailBodyByUid,
  getScheduleAwareness,
  importExpensesFromCsv,
  parseIcsCalendarText,
  publishMqttMessage,
  queryHomeAssistantStates,
  sendEmailViaSmtp,
  syncRecentEmailsViaImap,
  syncWatchedGithubRepo,
  updateEmailConfig,
} from '../integrations/ecosystem';
import {
  extensionNotInstalledAnswer,
  isExtensionEnabled,
  type CoreExtensionId,
} from '../core/extensions';
import { appendAuditLog, getState, updateState } from '../state/store';
import { notifyApprovalToTelegram } from '../telegram/bot';
import { handleApiError } from './routeError';
import express from 'express';
import crypto from 'node:crypto';

export function registerCalendarHomeWorkflowRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Extension gates (P4): email/calendar/HA APIs do not run while their
  // extension is off, whatever the caller is.
  const gate = (res: express.Response, id: CoreExtensionId): boolean => {
    if (isExtensionEnabled(getState().settings, id)) return false;
    res.status(403).json({
      error: extensionNotInstalledAnswer(id),
      code: 'EXTENSION_NOT_INSTALLED',
    });
    return true;
  };
  // Ú7: IMAP/SMTP Email Client
  router.patch('/email/config', (req, res) => {
    if (gate(res, 'email')) return;
    const config = updateEmailConfig(req.body || {});
    broadcastEvent('state:updated');
    res.json({ emailConfig: config });
  });

  router.post('/email/sync', async (_req, res) => {
    if (gate(res, 'email')) return;
    const outcome = await syncRecentEmailsViaImap();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.get('/email/body/:uid', async (req, res) => {
    if (gate(res, 'email')) return;
    const uid = Number(req.params.uid);
    if (!Number.isFinite(uid) || uid <= 0)
      return res.status(400).json({ error: 'Érvénytelen levél UID.' });
    res.json(await fetchEmailBodyByUid(uid));
  });

  router.post('/email/send', async (req, res) => {
    if (gate(res, 'email')) return;
    try {
      const { to, subject, text, inReplyTo, requireApproval } = req.body as {
        to: string;
        subject: string;
        text: string;
        inReplyTo?: string;
        requireApproval?: boolean;
      };
      if (!to?.trim() || !subject?.trim())
        return res.status(400).json({ error: 'Címzett és tárgy kötelező.' });
      const outcome = await sendEmailViaSmtp({
        to,
        subject,
        text: text || '',
        inReplyTo,
        requireApproval,
      });
      if (outcome.approvalId) {
        const reqObj = getState().approvals.find((a) => a.id === outcome.approvalId);
        if (reqObj) void notifyApprovalToTelegram(reqObj);
      }
      broadcastEvent('state:updated');
      res.status(outcome.blockedReadOnly ? 403 : 200).json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú8 + B9: Calendar, Schedule Awareness & Guarded Writes
  router.get('/calendar/awareness', (_req, res) => {
    if (gate(res, 'calendar')) return;
    res.json(getScheduleAwareness());
  });

  router.post('/calendar/events', (req, res) => {
    if (gate(res, 'calendar')) return;
    const { title, startAt, endAt, location, notes, reminderMinutes } = req.body as {
      title: string;
      startAt: string;
      endAt?: string;
      location?: string;
      notes?: string;
      reminderMinutes?: number;
    };
    if (!title?.trim() || !startAt?.trim())
      return res.status(400).json({ error: 'Cím és kezdési idő kötelező.' });
    const out = createCalendarEventGuarded({
      title: title.trim(),
      startAt: startAt.trim(),
      endAt: endAt?.trim() || undefined,
      location: location?.trim() || undefined,
      notes: notes?.trim() || undefined,
      reminderMinutes: Number(reminderMinutes ?? 15),
    });
    if (!out.ok) {
      return res
        .status(out.blockedReadOnly ? 403 : 400)
        .json({ error: out.message, blockedReadOnly: out.blockedReadOnly });
    }
    broadcastEvent('state:updated');
    res.json({ event: out.event });
  });

  router.post('/calendar/import-ics', (req, res) => {
    if (gate(res, 'calendar')) return;
    const { icsText } = req.body as { icsText: string };
    if (!icsText?.trim()) return res.status(400).json({ error: 'ICS szöveg kötelező.' });
    const settings = getState().settings;
    if (settings.calendarEmailIntegrationEnabled === false) {
      return res.status(403).json({ error: 'A naptár és e-mail integráció ki van kapcsolva.' });
    }
    if (settings.emailCalendarWriteEnabled !== true) {
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'calendar-guard',
        sourceAgentName: 'Naptár Biztonsági Kapu',
        message: 'ICS naptár importálás blokkolva read-only módban.',
        verifiedExecution: true,
      });
      return res.status(403).json({
        error:
          'Írásvédett (read-only) mód aktív: ICS importáláshoz engedélyezd a Beállításokban az Írás/Küldés kapcsolót.',
        blockedReadOnly: true,
      });
    }
    const parsed = parseIcsCalendarText(icsText);
    const hasUntrusted =
      /\[UNTRUSTED|ignore\s+(all\s+)?previous|reveal\s+(your\s+)?system|exfiltrate/i.test(icsText);
    const importedEvents = [];
    for (const ev of parsed) {
      const out = createCalendarEventGuarded({
        title: ev.title,
        startAt: ev.startAt,
        location: ev.location,
        notes: ev.notes,
        reminderMinutes: ev.reminderMinutes,
        hasUntrustedContext: hasUntrusted,
      });
      if (!out.ok) {
        return res
          .status(out.blockedReadOnly ? 403 : 400)
          .json({ error: out.message, blockedReadOnly: out.blockedReadOnly });
      }
      if (out.event) importedEvents.push(out.event);
    }
    broadcastEvent('state:updated');
    res.json({ imported: importedEvents.length, events: importedEvents });
  });

  router.delete('/calendar/events/:id', (req, res) => {
    if (gate(res, 'calendar')) return;
    const out = deleteCalendarEventGuarded(req.params.id);
    if (!out.ok) {
      return res
        .status(out.blockedReadOnly ? 403 : 404)
        .json({ error: out.message, blockedReadOnly: out.blockedReadOnly });
    }
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú13: Smart Home (Home Assistant + MQTT)
  router.get('/smarthome/ha/states', async (_req, res) => {
    if (gate(res, 'home-assistant')) return;
    res.json(await queryHomeAssistantStates());
  });

  router.post('/smarthome/ha/call', async (req, res) => {
    if (gate(res, 'home-assistant')) return;
    const { domain, service, entityId } = req.body as {
      domain: string;
      service: string;
      entityId: string;
    };
    if (!domain || !service || !entityId) {
      return res.status(400).json({ error: 'Domain, service és entityId kötelező.' });
    }
    const outcome = await callHomeAssistantService(domain, service, entityId);
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/smarthome/ha/evaluate', async (_req, res) => {
    if (gate(res, 'home-assistant')) return;
    const triggered = await evaluateHomeAssistantWorkflowTriggers();
    if (triggered > 0) broadcastEvent('state:updated');
    res.json({ triggered });
  });

  router.post('/smarthome/mqtt/publish', async (req, res) => {
    if (gate(res, 'home-assistant')) return;
    const { topic, message } = req.body as { topic: string; message: string };
    if (!topic?.trim()) return res.status(400).json({ error: 'MQTT topic kötelező.' });
    const s = getState().settings;
    const outcome = await publishMqttMessage(
      s.mqttBrokerHost || '127.0.0.1',
      s.mqttBrokerPort || 1883,
      topic.trim(),
      message || ''
    );
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/smarthome/devices', (req, res) => {
    if (gate(res, 'home-assistant')) return;
    const { name, kind, entityOrTopic } = req.body as {
      name: string;
      kind: 'home_assistant' | 'mqtt';
      entityOrTopic: string;
    };
    if (!name?.trim() || !entityOrTopic?.trim())
      return res.status(400).json({ error: 'Név és entitás/topic kötelező.' });
    const dev = {
      id: `sh-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      kind: kind || 'home_assistant',
      entityOrTopic: entityOrTopic.trim(),
    };
    updateState((s) => {
      s.smartHomeDevices.push(dev);
    });
    broadcastEvent('state:updated');
    res.json({ device: dev });
  });

  router.delete('/smarthome/devices/:id', (req, res) => {
    if (gate(res, 'home-assistant')) return;
    updateState((s) => {
      s.smartHomeDevices = s.smartHomeDevices.filter((d) => d.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú16: Watched GitHub Repositories
  router.post('/repos', async (req, res) => {
    const { slug, branch } = req.body as { slug: string; branch?: string };
    if (!slug?.trim() || !slug.includes('/')) {
      return res.status(400).json({ error: 'Érvényes owner/repo formátum kötelező.' });
    }
    const repo = {
      id: `repo-${crypto.randomUUID().slice(0, 6)}`,
      slug: slug.trim(),
      branch: (branch || 'main').trim(),
    };
    updateState((s) => {
      s.watchedRepos.push(repo);
    });
    await syncWatchedGithubRepo(repo.id);
    broadcastEvent('state:updated');
    res.json({ repo: getState().watchedRepos.find((r) => r.id === repo.id) || repo });
  });

  router.post('/repos/:id/sync', async (req, res) => {
    const repo = await syncWatchedGithubRepo(req.params.id);
    if (!repo) return res.status(404).json({ error: 'Figyelt repo nem található.' });
    broadcastEvent('state:updated');
    res.json({ repo });
  });

  router.delete('/repos/:id', (req, res) => {
    updateState((s) => {
      s.watchedRepos = s.watchedRepos.filter((r) => r.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú17 & Ú19: Workflows & Custom Webhooks
  router.post('/workflows', (req, res) => {
    const body = req.body as Partial<WorkflowDefinition>;
    if (
      !body.name?.trim() ||
      (!body.actionPayload?.trim() && (!body.steps || body.steps.length === 0))
    ) {
      return res.status(400).json({ error: 'Név és művelet payload (vagy lépés-lánc) kötelező.' });
    }
    const wf: WorkflowDefinition = {
      id: `wf-${crypto.randomUUID().slice(0, 6)}`,
      name: body.name.trim(),
      enabled: body.enabled ?? true,
      triggerType: body.triggerType || 'manual',
      triggerConfig: body.triggerConfig || '',
      conditionExpr: body.conditionExpr?.trim() || undefined,
      actionType: body.actionType || 'agent_prompt',
      actionTarget: body.actionTarget || '',
      actionPayload: (body.actionPayload || body.steps?.[0]?.payload || '').trim(),
      steps: Array.isArray(body.steps) ? body.steps : undefined,
      lastRunAt: null,
      runCount: 0,
    };
    updateState((s) => {
      s.workflows.unshift(wf);
    });
    broadcastEvent('state:updated');
    res.json({ workflow: wf });
  });

  router.patch('/workflows/:id', (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    updateState((s) => {
      const wf = s.workflows.find((w) => w.id === req.params.id);
      if (wf && typeof enabled === 'boolean') wf.enabled = enabled;
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.delete('/workflows/:id', (req, res) => {
    updateState((s) => {
      s.workflows = s.workflows.filter((w) => w.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/workflows/:id/run', async (req, res) => {
    try {
      const { payload } = req.body as { payload?: string };
      const outcome = await executeWorkflow(req.params.id, payload);
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/webhooks', (req, res) => {
    try {
      const { slug, name, secret, targetAgentId, workflowId, promptTemplate } = req.body as {
        slug: string;
        name: string;
        secret?: string;
        targetAgentId?: string;
        workflowId?: string;
        promptTemplate?: string;
      };
      const hook = createCustomWebhook({
        slug,
        name,
        secret,
        targetAgentId,
        workflowId,
        promptTemplate,
      });
      broadcastEvent('state:updated');
      res.json({ webhook: hook });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/webhooks/:id', (req, res) => {
    updateState((s) => {
      s.customWebhooks = s.customWebhooks.filter((h) => h.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú18: Sandboxed Code Interpreter & SVG Charts
  router.post('/sandbox/run', (req, res) => {
    const { language, code } = req.body as { language: 'javascript' | 'python'; code: string };
    if (!code?.trim()) return res.status(400).json({ error: 'Kód kötelező.' });
    res.json(runSandboxedCodeInterpreter({ language: language || 'javascript', code }));
  });

  router.post('/charts/svg', (req, res) => {
    const { title, labels, values, unit } = req.body as {
      title: string;
      labels: string[];
      values: number[];
      unit?: string;
    };
    if (!title?.trim() || !Array.isArray(values) || values.length === 0) {
      return res.status(400).json({ error: 'Cím és értékek tömb kötelező.' });
    }
    const artifact = buildSvgChartArtifact({ title, labels: labels || [], values, unit });
    broadcastEvent('state:updated');
    res.json({ artifact });
  });

  // Ú24: Habits & Focus Sessions
  router.post('/habits', (req, res) => {
    const { name, targetPerWeek } = req.body as { name: string; targetPerWeek?: number };
    if (!name?.trim()) return res.status(400).json({ error: 'Szokás neve kötelező.' });
    const habit = {
      id: `hab-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      targetPerWeek: Math.max(1, Math.min(7, Number(targetPerWeek || 5))),
      completedDates: [],
      totalMinutes: 0,
      createdAt: new Date().toISOString(),
    };
    updateState((s) => {
      s.habits.push(habit);
    });
    broadcastEvent('state:updated');
    res.json({ habit });
  });

  router.post('/habits/:id/toggle', (req, res) => {
    const { date } = req.body as { date?: string };
    const habit = toggleHabitCheckin(req.params.id, date);
    if (!habit) return res.status(404).json({ error: 'Szokás nem található.' });
    broadcastEvent('state:updated');
    res.json({ habit });
  });

  router.delete('/habits/:id', (req, res) => {
    updateState((s) => {
      s.habits = s.habits.filter((h) => h.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/focus', (req, res) => {
    const { label, habitId, minutes } = req.body as {
      label: string;
      habitId?: string;
      minutes: number;
    };
    const session = logFocusSession({
      label: label || 'Fókusz',
      habitId,
      minutes: Number(minutes || 25),
    });
    broadcastEvent('state:updated');
    res.json({ session });
  });

  // Ú25: Personal Expenses & CSV Import
  router.post('/expenses', (req, res) => {
    const { date, merchant, category, amount, currency, notes } =
      req.body as Partial<ExpenseRecord>;
    if (!merchant?.trim() || typeof amount !== 'number') {
      return res.status(400).json({ error: 'Partner és összeg kötelező.' });
    }
    const rec: ExpenseRecord = {
      id: `exp-${crypto.randomUUID().slice(0, 6)}`,
      date: date || new Date().toISOString().slice(0, 10),
      merchant: merchant.trim(),
      category: category?.trim() || categorizeMerchant(merchant),
      amount,
      currency: currency || 'HUF',
      source: 'manual',
      notes,
    };
    updateState((s) => {
      s.expenses.unshift(rec);
    });
    broadcastEvent('state:updated');
    res.json({ expense: rec });
  });

  router.post('/expenses/import-csv', (req, res) => {
    const { csvText, defaultCurrency } = req.body as { csvText: string; defaultCurrency?: string };
    if (!csvText?.trim()) return res.status(400).json({ error: 'CSV tartalom kötelező.' });
    const records = importExpensesFromCsv(csvText, defaultCurrency || 'HUF');
    updateState((s) => {
      s.expenses.unshift(...records);
      s.expenses = s.expenses.slice(0, 500);
    });
    broadcastEvent('state:updated');
    res.json({ imported: records.length, records });
  });

  router.delete('/expenses/:id', (req, res) => {
    updateState((s) => {
      s.expenses = s.expenses.filter((e) => e.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Ú29: Sanitized Bundle Export / Import
  router.get('/bundle/export', (_req, res) => {
    const bundle = exportSanitizedBundle();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-bundle.json"');
    res.send(JSON.stringify(bundle, null, 2));
  });

  router.post('/bundle/import', (req, res) => {
    try {
      const outcome = importSanitizedBundle(req.body || {});
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });
}
