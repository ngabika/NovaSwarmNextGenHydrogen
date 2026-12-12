import express from 'express';
import {
  addWatchedRepoEntry,
  analyzeSystemOrNginxLogs,
  controlDockerContainerSafe,
  detectConfigDrift,
  generateDependencyUpgradePrDraft,
  generateDocsDraftFromCode,
  getDockerAndComposeOverview,
  removeWatchedRepoEntry,
  runAllowlistedTestsAndExplain,
  runLocalCiPipeline,
  runSandboxedCodeReview,
  scanSecretsSafely,
  summarizeGitRepoAndChanges,
  upsertLocalCiPipeline,
} from '../devtools/devToolsSuite';
import {
  FINANCE_NON_ADVISORY_NOTICE_HU,
  addFinanceEntry,
  contributeSavingsGoal,
  detectRecurringPriceHikes,
  detectRecurringSubscriptionsFromLedger,
  evaluateMonthlyBudgets,
  exportTaxYearPack,
  fetchPublicHufExchangeRates,
  getIncomeExpenseAnalytics,
  importFinanceCsvLocal,
  isFinanceCloudAiAllowed,
  markUtilityBillPaid,
  parseLocalReceiptOcr,
  upsertCurrencyWatchAlert,
  upsertMonthlyBudgetCap,
  upsertSavingsGoalItem,
  upsertTaxChecklistItem,
  upsertUtilityBillReminder,
} from '../finance/personalFinanceSuite';
import { recordAnonymizedError } from '../platform/reliabilityAndDiagnostics';
import {
  buildMorningStarterPack,
  captureQuickItem,
  completeGtdTaskWithRecurrence,
  computeHabitStreakStats,
  deleteGtdTask,
  finishPomodoroTimer,
  generateWeeklyReviewAndPlan,
  getDeadlineForecast,
  getIdeasForResurfacing,
  isFocusGuardCurrentlyActive,
  prepareMeetingDossierAndSummary,
  resurfaceIdeaAction,
  setFocusGuardState,
  startPomodoroTimer,
  upsertGtdTask,
} from '../productivity/agendaSuite';
import { getState } from '../state/store';

export function createBatch05Router(broadcastEvent: (type: string, payload?: unknown) => void) {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown, tag = 'batch05') => {
    const msg = err instanceof Error ? err.message : String(err);
    recordAnonymizedError(msg, 'batch05_api', tag);
    res.status(400).json({ error: msg });
  };

  // ==================== G) DEVTOOLS STUDIO (F061–F070) ====================
  router.get('/devtools/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        watchedRepos: s.watchedRepos || [],
        codeReviews: s.devCodeReviews || [],
        testRuns: s.devTestRuns || [],
        logAnalyses: s.devLogAnalyses || [],
        secretScans: s.devSecretScans || [],
        ciPipelines: s.localCiPipelines || [],
        docker: getDockerAndComposeOverview(),
      });
    } catch (err) {
      handleErr(res, err, 'devtools:overview');
    }
  });

  router.post('/devtools/git/watch', (req, res) => {
    try {
      const entry = addWatchedRepoEntry(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'devtools:git:watch');
    }
  });

  router.delete('/devtools/git/watch/:id', (req, res) => {
    try {
      const removed = removeWatchedRepoEntry(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Figyelt repó nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'devtools:git:watch:delete');
    }
  });

  router.post('/devtools/git/summary', async (req, res) => {
    try {
      const result = await summarizeGitRepoAndChanges(req.body || {});
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'devtools:git:summary');
    }
  });

  router.post('/devtools/review', async (req, res) => {
    try {
      const record = await runSandboxedCodeReview(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'devtools:review');
    }
  });

  router.post('/devtools/test', async (req, res) => {
    try {
      const record = await runAllowlistedTestsAndExplain(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'devtools:test');
    }
  });

  router.post('/devtools/deps/pr-draft', (req, res) => {
    try {
      const draft = generateDependencyUpgradePrDraft(req.body || {});
      res.json(draft);
    } catch (err) {
      handleErr(res, err, 'devtools:deps:pr-draft');
    }
  });

  router.post('/devtools/docker/control', (req, res) => {
    try {
      const result = controlDockerContainerSafe(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'devtools:docker:control');
    }
  });

  router.post('/devtools/logs/analyze', (req, res) => {
    try {
      const record = analyzeSystemOrNginxLogs(req.body || {});
      broadcastEvent('state:updated');
      res.json({ record });
    } catch (err) {
      handleErr(res, err, 'devtools:logs:analyze');
    }
  });

  router.post('/devtools/drift', (req, res) => {
    try {
      const report = detectConfigDrift(req.body || {});
      res.json(report);
    } catch (err) {
      handleErr(res, err, 'devtools:drift');
    }
  });

  router.post('/devtools/secrets/scan', (req, res) => {
    try {
      const result = scanSecretsSafely(req.body || {});
      broadcastEvent('state:updated');
      res.json({ result });
    } catch (err) {
      handleErr(res, err, 'devtools:secrets:scan');
    }
  });

  router.post('/devtools/ci/pipelines', (req, res) => {
    try {
      const pipeline = upsertLocalCiPipeline(req.body || {});
      broadcastEvent('state:updated');
      res.json({ pipeline });
    } catch (err) {
      handleErr(res, err, 'devtools:ci:pipelines');
    }
  });

  router.post('/devtools/ci/pipelines/:id/run', (req, res) => {
    try {
      const body = req.body || {};
      const sigHeader = req.headers['x-hub-signature-256'];
      const signatureHeader = typeof sigHeader === 'string' ? sigHeader : undefined;
      const rawBody = signatureHeader ? JSON.stringify(body) : undefined;
      const pipeline = runLocalCiPipeline(req.params.id, {
        dryRun: body.dryRun !== undefined ? Boolean(body.dryRun) : undefined,
        signatureHeader,
        rawBody,
      });
      broadcastEvent('state:updated');
      res.json({ pipeline });
    } catch (err) {
      handleErr(res, err, 'devtools:ci:run');
    }
  });

  router.post('/devtools/docs/draft', async (req, res) => {
    try {
      const result = await generateDocsDraftFromCode(req.body || {});
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'devtools:docs:draft');
    }
  });

  // ==================== K) AGENDA & PRODUCTIVITY (F101–F110) ====================
  router.get('/agenda/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        gtdTasks: s.gtdTasks || [],
        focusGuard: {
          active: isFocusGuardCurrentlyActive(),
          until: s.settings.focusGuardUntil ?? null,
          allowUrgent: s.settings.focusGuardAllowUrgent !== false,
        },
        pomodoroSessions: s.pomodoroSessions || [],
        habitStats: computeHabitStreakStats(),
        weeklyReviews: s.weeklyReviews || [],
        deadlines: getDeadlineForecast(),
        meetingBriefs: s.meetingBriefs || [],
        ideasResurface: getIdeasForResurfacing(),
      });
    } catch (err) {
      handleErr(res, err, 'agenda:overview');
    }
  });

  router.post('/agenda/morning-pack', async (req, res) => {
    try {
      const pack = await buildMorningStarterPack({
        skipNetwork: Boolean((req.body || {}).skipNetwork),
      });
      res.json({ pack });
    } catch (err) {
      handleErr(res, err, 'agenda:morning-pack');
    }
  });

  router.post('/agenda/gtd', (req, res) => {
    try {
      const task = upsertGtdTask(req.body || {});
      broadcastEvent('state:updated');
      res.json({ task });
    } catch (err) {
      handleErr(res, err, 'agenda:gtd:upsert');
    }
  });

  router.post('/agenda/gtd/:id/complete', (req, res) => {
    try {
      const result = completeGtdTaskWithRecurrence(req.params.id);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'agenda:gtd:complete');
    }
  });

  router.delete('/agenda/gtd/:id', (req, res) => {
    try {
      const removed = deleteGtdTask(req.params.id);
      if (!removed) return res.status(404).json({ error: 'GTD feladat nem található.' });
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'agenda:gtd:delete');
    }
  });

  router.post('/agenda/focus-guard', (req, res) => {
    try {
      const state = setFocusGuardState(req.body || {});
      broadcastEvent('state:updated');
      res.json({ focusGuard: state });
    } catch (err) {
      handleErr(res, err, 'agenda:focus-guard');
    }
  });

  router.post('/agenda/pomodoro/start', (req, res) => {
    try {
      const session = startPomodoroTimer(req.body || {});
      broadcastEvent('state:updated');
      res.json({ session });
    } catch (err) {
      handleErr(res, err, 'agenda:pomodoro:start');
    }
  });

  router.post('/agenda/pomodoro/:id/stop', (req, res) => {
    try {
      const session = finishPomodoroTimer(req.params.id, req.body || {});
      broadcastEvent('state:updated');
      res.json({ session });
    } catch (err) {
      handleErr(res, err, 'agenda:pomodoro:stop');
    }
  });

  router.post('/agenda/weekly-review', (req, res) => {
    try {
      const priorities = Array.isArray((req.body || {}).top3Priorities)
        ? (req.body.top3Priorities as string[])
        : undefined;
      const review = generateWeeklyReviewAndPlan(priorities);
      broadcastEvent('state:updated');
      res.json({ review });
    } catch (err) {
      handleErr(res, err, 'agenda:weekly-review');
    }
  });

  router.post('/agenda/meeting/prep', async (req, res) => {
    try {
      const result = await prepareMeetingDossierAndSummary(req.body || {});
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'agenda:meeting:prep');
    }
  });

  router.post('/agenda/capture', (req, res) => {
    try {
      const body = (req.body || {}) as {
        text: string;
        source?: 'ui' | 'telegram';
        kindOverride?: 'auto' | 'gtd' | 'idea';
      };
      const result = captureQuickItem({
        text: body.text,
        source: body.source === 'telegram' ? 'telegram' : 'ui',
        kindOverride: body.kindOverride,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'agenda:capture');
    }
  });

  router.post('/agenda/ideas/:id/resurface', (req, res) => {
    try {
      const action = (req.body || {}).action as 'promote_gtd' | 'snooze_7d' | 'archive';
      if (action !== 'promote_gtd' && action !== 'snooze_7d' && action !== 'archive') {
        return res
          .status(400)
          .json({ error: 'Érvénytelen művelet (promote_gtd | snooze_7d | archive).' });
      }
      const result = resurfaceIdeaAction(req.params.id, action);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'agenda:ideas:resurface');
    }
  });

  // ==================== L) PERSONAL FINANCE STUDIO (F111–F120) ====================
  router.get('/finance/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        notice: FINANCE_NON_ADVISORY_NOTICE_HU,
        cloudAiAllowed: isFinanceCloudAiAllowed(),
        entries: s.financeEntries || [],
        bills: s.utilityBillReminders || [],
        budgets: evaluateMonthlyBudgets(),
        subscriptionsDetected: detectRecurringSubscriptionsFromLedger(),
        currencyRates: s.currencyRates || null,
        rateAlerts: s.currencyWatchAlerts || [],
        savingsGoals: s.savingsGoals || [],
        analytics: getIncomeExpenseAnalytics(),
        taxItems: s.taxChecklistItems || [],
        receipts: s.receiptOcrRecords || [],
        priceHikes: detectRecurringPriceHikes(),
      });
    } catch (err) {
      handleErr(res, err, 'finance:overview');
    }
  });

  router.post('/finance/entries', (req, res) => {
    try {
      const entry = addFinanceEntry(req.body || {});
      broadcastEvent('state:updated');
      res.json({ entry, notice: FINANCE_NON_ADVISORY_NOTICE_HU });
    } catch (err) {
      handleErr(res, err, 'finance:entries');
    }
  });

  router.post('/finance/csv-import', (req, res) => {
    try {
      const result = importFinanceCsvLocal(String((req.body || {}).csvContent || ''));
      broadcastEvent('state:updated');
      res.json({ ...result, notice: FINANCE_NON_ADVISORY_NOTICE_HU });
    } catch (err) {
      handleErr(res, err, 'finance:csv-import');
    }
  });

  router.post('/finance/bills', (req, res) => {
    try {
      const bill = upsertUtilityBillReminder(req.body || {});
      broadcastEvent('state:updated');
      res.json({ bill });
    } catch (err) {
      handleErr(res, err, 'finance:bills');
    }
  });

  router.post('/finance/bills/:id/paid', (req, res) => {
    try {
      const result = markUtilityBillPaid(req.params.id);
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'finance:bills:paid');
    }
  });

  router.post('/finance/budgets', (req, res) => {
    try {
      const cap = upsertMonthlyBudgetCap(req.body || {});
      broadcastEvent('state:updated');
      res.json({ cap, evaluated: evaluateMonthlyBudgets(cap.monthYYYYMM) });
    } catch (err) {
      handleErr(res, err, 'finance:budgets');
    }
  });

  router.post('/finance/rates/refresh', async (req, res) => {
    try {
      const result = await fetchPublicHufExchangeRates({
        forceOfflineFallback: Boolean((req.body || {}).forceOfflineFallback),
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err, 'finance:rates:refresh');
    }
  });

  router.post('/finance/rate-alerts', (req, res) => {
    try {
      const alert = upsertCurrencyWatchAlert(req.body || {});
      broadcastEvent('state:updated');
      res.json({ alert });
    } catch (err) {
      handleErr(res, err, 'finance:rate-alerts');
    }
  });

  router.post('/finance/savings', (req, res) => {
    try {
      const goal = upsertSavingsGoalItem(req.body || {});
      broadcastEvent('state:updated');
      res.json({ goal });
    } catch (err) {
      handleErr(res, err, 'finance:savings');
    }
  });

  router.post('/finance/savings/:id/contribute', (req, res) => {
    try {
      const goal = contributeSavingsGoal(req.params.id, Number((req.body || {}).amountHuf || 0));
      broadcastEvent('state:updated');
      res.json({ goal });
    } catch (err) {
      handleErr(res, err, 'finance:savings:contribute');
    }
  });

  router.post('/finance/tax-items', (req, res) => {
    try {
      const item = upsertTaxChecklistItem(req.body || {});
      broadcastEvent('state:updated');
      res.json({ item, notice: FINANCE_NON_ADVISORY_NOTICE_HU });
    } catch (err) {
      handleErr(res, err, 'finance:tax-items');
    }
  });

  router.get('/finance/tax-pack/:year', (req, res) => {
    try {
      const year = Math.max(
        2000,
        Math.min(2100, Number(req.params.year) || new Date().getFullYear())
      );
      const pack = exportTaxYearPack(year);
      res.json({ ...pack, notice: FINANCE_NON_ADVISORY_NOTICE_HU });
    } catch (err) {
      handleErr(res, err, 'finance:tax-pack');
    }
  });

  router.post('/finance/receipt-ocr', (req, res) => {
    try {
      const result = parseLocalReceiptOcr(req.body || {});
      broadcastEvent('state:updated');
      res.json({ ...result, notice: FINANCE_NON_ADVISORY_NOTICE_HU });
    } catch (err) {
      handleErr(res, err, 'finance:receipt-ocr');
    }
  });

  return router;
}
