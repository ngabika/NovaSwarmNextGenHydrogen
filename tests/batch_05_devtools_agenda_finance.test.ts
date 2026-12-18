import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import express from 'express';
import {
  addWatchedRepoEntry,
  analyzeSystemOrNginxLogs,
  controlDockerContainerSafe,
  detectConfigDrift,
  explainTestFailureLog,
  generateDependencyUpgradePrDraft,
  generateDocsDraftFromCode,
  getDockerAndComposeOverview,
  parseComposeServices,
  removeWatchedRepoEntry,
  runAllowlistedTestsAndExplain,
  runLocalCiPipeline,
  runSandboxedCodeReview,
  scanSecretsSafely,
  summarizeGitRepoAndChanges,
  upsertLocalCiPipeline,
} from '../server/devtools/devToolsSuite';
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
} from '../server/finance/personalFinanceSuite';
import { listFeatureFlags } from '../server/platform/pluginManager';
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
  shouldSuppressAgentChatter,
  startPomodoroTimer,
  upsertGtdTask,
} from '../server/productivity/agendaSuite';
import { createApiRouter } from '../server/routes/api';
import { createBatch05Router } from '../server/routes/devToolsAgendaFinanceRouter';
import { closeWalDatabaseForTests } from '../server/state/sqliteWal';
import {
  createInitialState,
  getState,
  resetInMemoryStateForTests,
  updateState,
} from '../server/state/store';
import { processTelegramInput } from '../server/telegram/bot';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b05-test-'));
const prevEnv = {
  NOVASWARM_DATA_DIR: process.env.NOVASWARM_DATA_DIR,
  NOVASWARM_AUDIT_JSONL_PATH: process.env.NOVASWARM_AUDIT_JSONL_PATH,
  NOVASWARM_LOGIN_LOCKS_PATH: process.env.NOVASWARM_LOGIN_LOCKS_PATH,
  NOVASWARM_LOCKDOWN_FILE: process.env.NOVASWARM_LOCKDOWN_FILE,
};

process.env.NOVASWARM_DATA_DIR = tmpRoot;
process.env.NOVASWARM_AUDIT_JSONL_PATH = path.join(tmpRoot, 'audit-chain.jsonl');
process.env.NOVASWARM_LOGIN_LOCKS_PATH = path.join(tmpRoot, '.login-locks.json');
process.env.NOVASWARM_LOCKDOWN_FILE = path.join(tmpRoot, 'LOCKDOWN');

beforeEach(() => {
  closeWalDatabaseForTests();
  for (const name of fs.readdirSync(tmpRoot)) {
    fs.rmSync(path.join(tmpRoot, name), { recursive: true, force: true });
  }
  resetInMemoryStateForTests(createInitialState());
});

after(() => {
  closeWalDatabaseForTests();
  resetInMemoryStateForTests();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

// ============================================================================
// G) DEVTOOLS STUDIO SUITE (F061–F070)
// ============================================================================

test('F061: Watched Git repos CRUD and PR/commit summary without inventing missing commits', async () => {
  const repo = addWatchedRepoEntry({
    slug: 'ngabika/NovaSwarmNextGenHydrogen',
    branch: 'feature/batch-05',
  });
  assert.equal(repo.slug, 'ngabika/NovaSwarmNextGenHydrogen');
  assert.equal(repo.branch, 'feature/batch-05');
  assert.equal(getState().watchedRepos.length, 1);

  const summary = await summarizeGitRepoAndChanges({
    commitsOrDiffText: 'feat(b05): add devtools suite\nfix(b05): mask secrets in scans',
    useAi: true,
    invokeAi: async () => '• DevTools és titok-maszkoló hozzáadva',
  });
  assert.equal(summary.watchedRepos.length, 1);
  assert.match(summary.summaryMarkdown, /DevTools/);

  assert.equal(removeWatchedRepoEntry(repo.id), true);
  assert.equal(getState().watchedRepos.length, 0);
});

test('F062: Sandboxed diff review detects static security findings and fails closed if sandbox backend unavailable', async () => {
  const dangerousDiff = [
    '+++ b/src/evil.ts',
    '+const apiKey = "AIzaSyDummyKeyForTest123456789012345678";',
    '+eval(userInput);',
    '+const q = "SELECT * FROM users WHERE name = \'" + userInput;',
  ].join('\n');

  const noBackendRes = await runSandboxedCodeReview({
    title: 'Fail-closed teszt',
    diffText: dangerousDiff,
    _testBackendOverride: null,
  });
  assert.equal(noBackendRes.sandboxCode, 'NO_SANDBOX_BACKEND');
  assert.equal(noBackendRes.sandboxStatus, 'unavailable');
  assert.equal(noBackendRes.untrustedExternal, true);
  assert.ok(noBackendRes.staticFindings.some((f) => f.severity === 'critical'));
  assert.ok(noBackendRes.staticFindings.some((f) => /eval/i.test(f.message)));
  assert.ok(noBackendRes.staticFindings.some((f) => /SQL/i.test(f.message)));

  const mockIsolatedRes = await runSandboxedCodeReview({
    title: 'Izolált sandbox teszt',
    diffText: '+const ok = 42;\n-const old = 1;',
    _testBackendOverride: 'bwrap_sandbox',
    _testMockExecutor: () => ({
      status: 0,
      stdout: JSON.stringify({
        ok: true,
        value: { verifiedLines: 2, added: 1, removed: 1 },
        logs: [],
      }),
      stderr: '',
    }),
  });
  assert.equal(mockIsolatedRes.sandboxStatus, 'bwrap_sandbox');
  assert.equal(mockIsolatedRes.sandboxError, null);
  assert.equal(mockIsolatedRes.linesAdded, 1);
  assert.equal(mockIsolatedRes.linesRemoved, 1);
});

test('F063: Test runner enforces strict allowlist and explains failures in Hungarian', async () => {
  updateState((s) => {
    s.settings.hostPermissionsGranted = true;
  });

  await assert.rejects(
    () =>
      runAllowlistedTestsAndExplain({
        preset: 'custom_file',
        testFileRelPath: '../server/evil.ts',
      }),
    /Engedélyezett tesztfájl formátum/
  );

  const dry = await runAllowlistedTestsAndExplain({ preset: 'ui_manifest', dryRun: true });
  assert.equal(dry.passed, true);
  assert.match(dry.outputPreview, /\[DRY-RUN\]/);

  const explained = explainTestFailureLog(
    'Error: Cannot find native binding for @rolldown/binding-linux-arm64-gnu\nAssertionError: Expected 1 to equal 2'
  );
  assert.ok(explained.rootCauses.length >= 2);
  assert.match(explained.explanation, /natív platform bináris/i);
  assert.match(explained.suggestedFix, /npm install --no-audit --no-fund/);

  const failedLogRun = await runAllowlistedTestsAndExplain({
    rawLogText: 'FAIL tests/sample.test.ts\nAssertionError: Expected 10 to equal 20',
  });
  assert.equal(failedLogRun.passed, false);
  assert.equal(failedLogRun.exitCode, 1);
  assert.ok(failedLogRun.suggestedFix);
});

test('F064: Dependency upgrade PR draft flags vulnerable npm and pip specs', () => {
  const npmDraft = generateDependencyUpgradePrDraft({
    ecosystem: 'npm',
    manifestText: JSON.stringify({
      dependencies: { express: '^4.17.1', lodash: '4.17.19', react: '^19.0.0' },
      devDependencies: { vite: '^5.1.0', tsx: 'latest' },
    }),
  });
  assert.equal(npmDraft.ecosystem, 'npm');
  assert.equal(npmDraft.checkedPackagesCount, 5);
  assert.ok(
    npmDraft.recommendations.some((r) => r.packageName === 'lodash' && r.severity === 'high')
  );
  assert.ok(
    npmDraft.recommendations.some((r) => r.packageName === 'vite' && r.severity === 'high')
  );
  assert.ok(npmDraft.recommendations.some((r) => r.packageName === 'tsx'));
  assert.match(npmDraft.prMarkdownDraft, /package-lock\.json/);

  const pipDraft = generateDependencyUpgradePrDraft({
    ecosystem: 'pip',
    manifestText: 'requests==2.25.0\nurllib3==1.26.15\nflask\n',
  });
  assert.equal(pipDraft.ecosystem, 'pip');
  assert.equal(pipDraft.checkedPackagesCount, 3);
  assert.equal(pipDraft.recommendations.length, 3);
});

test('F065: Docker Compose parser & control gates destructive stop behind approval', () => {
  const services = parseComposeServices(
    [
      'services:',
      '  novaswarm:',
      '    image: node:22-alpine',
      '    restart: unless-stopped',
      '    ports:',
      '      - "3000:3000"',
      '  ollama:',
      '    image: ollama/ollama:latest',
    ].join('\n')
  );
  assert.equal(services.length, 2);
  assert.equal(services[0].name, 'novaswarm');
  assert.deepEqual(services[0].ports, ['3000:3000']);

  const ov = getDockerAndComposeOverview('services:\n  db:\n    image: postgres:16\n');
  assert.equal(ov.composeFound, true);
  assert.equal(ov.composeServices[0].name, 'db');

  // Stop without host permissions throws
  assert.throws(
    () => controlDockerContainerSafe({ containerId: 'novaswarm-app', action: 'stop' }),
    /gazdagép|host/i
  );

  updateState((s) => {
    s.settings.hostPermissionsGranted = true;
  });

  const dry = controlDockerContainerSafe({
    containerId: 'novaswarm-app',
    action: 'restart',
    dryRun: true,
  });
  assert.equal(dry.ok, true);
  assert.match(dry.message, /DRY-RUN/);

  const stopRes = controlDockerContainerSafe({ containerId: 'novaswarm-app', action: 'stop' });
  assert.equal(stopRes.ok, false);
  assert.equal(stopRes.requiresApproval, true);
  assert.ok(stopRes.approvalId);
});

test('F066: Log analyzer flags OOM, 5xx spikes, brute-force & crashes as untrustedExternal', () => {
  const rec = analyzeSystemOrNginxLogs({
    sourceKind: 'nginx',
    rawLogText: [
      '2026-05-01 01:00:00 kernel: Out of memory: Killed process 1234 (node)',
      '10.0.0.5 - "GET /api/a HTTP/1.1" 502 120 "-"',
      '10.0.0.5 - "GET /api/b HTTP/1.1" 500 120 "-"',
      'sshd[99]: Failed password for invalid user root from 192.168.1.99',
      'sshd[99]: Failed password for invalid user admin from 192.168.1.99',
      'sshd[99]: authentication failure for root',
      'systemd[1]: Main process exited, code=exited, status=1',
      'upstream timed out while reading response header',
    ].join('\n'),
  });
  assert.equal(rec.untrustedExternal, true);
  assert.ok(rec.anomalies.some((a) => a.kind === 'oom' && a.severity === 'critical'));
  assert.ok(rec.anomalies.some((a) => a.kind === '5xx_spike'));
  assert.ok(rec.anomalies.some((a) => a.kind === 'brute_force'));
  assert.ok(rec.anomalies.some((a) => a.kind === 'service_crash'));
  assert.ok(rec.anomalies.some((a) => a.kind === 'latency_spike'));
});

test('F067 & F068: Config drift detector and repo secret scanner never expose raw secret values', () => {
  const drift = detectConfigDrift({
    expectedText: 'PORT=3000\nAPI_SECRET=expectedSecret99\nDEBUG=false',
    actualText: 'PORT=3001\nAPI_SECRET=actualLeakedSecret88\nEXTRA_FLAG=1',
  });
  assert.equal(drift.driftCount, 4);
  const secItem = drift.items.find((i) => i.key === 'API_SECRET');
  assert.ok(secItem);
  assert.equal(secItem.expectedPreview, '[MASZKOLT_TITOK]');
  assert.equal(secItem.actualPreview, '[MASZKOLT_TITOK]');
  assert.equal(
    drift.items.some((i) => i.key === 'DEBUG' && i.status === 'missing'),
    true
  );

  const rawGh = 'ghp_1234567890ABCDEFGHIJKLMNopqrstuv';
  const rawGem = 'AIzaSyDummyLeakedKey9876543210ABCDEFGH';
  const scan = scanSecretsSafely({
    targetLabel: 'test-snippet.ts',
    textContent: `const a = "${rawGh}";\nconst b = "${rawGem}";\n`,
  });
  assert.equal(scan.findingsCount, 2);
  for (const f of scan.findings) {
    assert.equal(f.maskedPreview.includes(rawGh), false);
    assert.equal(f.maskedPreview.includes(rawGem), false);
  }
});

test('F069 & F070: Local Pi CI enforces command allowlist + HMAC-SHA256 webhook, Docs generator extracts exports & routes', async () => {
  assert.throws(
    () => upsertLocalCiPipeline({ name: 'Rossz CI', commands: ['rm -rf /'] }),
    /engedélyezett helyi CI parancs/i
  );

  const pipeline = upsertLocalCiPipeline({
    name: 'Pi Guard CI',
    branch: 'feature/batch-05',
    commands: ['npm run lint', 'npm test'],
    autoOnPush: true,
    webhookSecret: 'super-ci-hmac-secret',
  });
  assert.equal(pipeline.webhookSecretConfigured, true);

  const rawBody = JSON.stringify({ dryRun: true, ref: 'refs/heads/feature/batch-05' });
  const goodSig = `sha256=${crypto.createHmac('sha256', 'super-ci-hmac-secret').update(rawBody).digest('hex')}`;

  assert.throws(
    () =>
      runLocalCiPipeline(pipeline.id, {
        dryRun: true,
        signatureHeader: 'sha256=deadbeef',
        rawBody,
      }),
    /HMAC-SHA256/
  );

  const ran = runLocalCiPipeline(pipeline.id, { dryRun: true, signatureHeader: goodSig, rawBody });
  assert.equal(ran.lastStatus, 'passed');
  assert.match(ran.lastOutput || '', /DRY-RUN/);

  const docs = await generateDocsDraftFromCode({
    moduleTitle: 'Minta Modul',
    rawSnippet: `
      export async function syncPiStatus() { return true; }
      export const API_VER = '1.0';
      router.get('/api/sample', handler);
      router.post('/api/sample/run', handler);
    `,
  });
  assert.ok(docs.exportsFound.includes('syncPiStatus'));
  assert.ok(docs.exportsFound.includes('API_VER'));
  assert.ok(docs.routesFound.includes('GET /api/sample'));
  assert.ok(docs.routesFound.includes('POST /api/sample/run'));
});

// ============================================================================
// K) AGENDA & PRODUCTIVITY SUITE (F101–F110)
// ============================================================================

test('F101–F105: Morning starter pack, recurring GTD completion, focus guard, Pomodoro & habit streaks', async () => {
  updateState((s) => {
    const today = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    s.calendarEvents.push({
      id: 'ev-1',
      title: 'Reggeli szinkron',
      startAt: `${today}T09:00:00.000Z`,
      endAt: `${today}T09:30:00.000Z`,
      reminderMinutes: 15,
      createdAt: nowIso,
    });
    s.habits.push({
      id: 'hab-1',
      name: 'Reggeli séta',
      targetPerWeek: 5,
      completedDates: [today],
      totalMinutes: 30,
      createdAt: nowIso,
    });
  });

  const task = upsertGtdTask({
    title: 'Havi szerver ellenőrzés',
    bucket: 'next_actions',
    priority: 'high',
    dueAt: '2026-05-01T10:00:00.000Z',
    recurrence: 'monthly',
  });
  const doneRes = completeGtdTaskWithRecurrence(task.id);
  assert.equal(doneRes.completed.status, 'done');
  assert.ok(doneRes.nextRecurring);
  assert.equal(doneRes.nextRecurring.status, 'open');
  assert.equal(doneRes.nextRecurring.dueAt?.startsWith('2026-06-01'), true);

  const guard = setFocusGuardState({ active: true, durationMinutes: 45, allowUrgent: true });
  assert.equal(guard.active, true);
  assert.equal(isFocusGuardCurrentlyActive(), true);
  assert.equal(shouldSuppressAgentChatter('info'), true);
  assert.equal(shouldSuppressAgentChatter('warning'), true);
  assert.equal(shouldSuppressAgentChatter('emergency'), false);

  const pomo = startPomodoroTimer({
    taskTitle: 'Batch 05 tesztírás',
    project: 'NovaSwarm',
    workMinutes: 25,
  });
  const finished = finishPomodoroTimer(pomo.id, { elapsedMinutesOverride: 25 });
  assert.equal(finished.status, 'completed');
  assert.equal(getState().focusSessions.length, 1);

  const morning = await buildMorningStarterPack({ skipNetwork: true });
  assert.equal(morning.todayEvents.length, 1);
  assert.equal(morning.focusGuardActive, true);
  assert.ok(morning.openTasks.some((t) => t.id === doneRes.nextRecurring!.id));

  const habitStats = computeHabitStreakStats();
  assert.equal(habitStats.totalActiveStreaks, 1);
  assert.equal(habitStats.habits[0].checkedToday, true);

  assert.equal(deleteGtdTask(doneRes.nextRecurring!.id), true);
});

test('F106–F110: Weekly review, deadline forecast, meeting dossier, quick capture (UI + Telegram) & idea resurfacing', async () => {
  updateState((s) => {
    s.crmContacts.push({
      id: 'crm-1',
      name: 'Kovács Péter',
      relation: 'partner',
      notes: 'Pi fürt bővítés',
      lastContactedAt: new Date().toISOString(),
    });
  });

  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  const in12h = new Date(Date.now() + 12 * 3_600_000).toISOString();
  upsertGtdTask({ title: 'Lejárt számla átutalás', dueAt: yesterday, priority: 'high' });
  upsertGtdTask({ title: 'Esti mentés ellenőrzése', dueAt: in12h, priority: 'medium' });

  const forecast = getDeadlineForecast();
  assert.equal(forecast.overdue.length, 1);
  assert.equal(forecast.critical24h.length, 1);

  const review = generateWeeklyReviewAndPlan([
    'Pi CI befejezése',
    'Teszt lefedettség 100%',
    'Havi pénzügy zárás',
  ]);
  assert.equal(review.top3Priorities.length, 3);
  assert.match(review.summaryText, /Heti áttekintés/);

  const prep = await prepareMeetingDossierAndSummary({
    title: 'Infrastruktúra egyeztetés',
    participants: ['Kovács Péter'],
    rawNotes: '- [ ] UPS akku rendelése\nTODO: Prometheus riasztás hangolása',
    promoteActionItems: true,
  });
  assert.equal(prep.brief.actionItems.length, 2);
  assert.equal(prep.brief.actionItems[0].exportedToKanban, true);
  assert.equal(prep.createdGtdIds.length, 2);
  assert.match(prep.brief.summary, /Kovács Péter/);

  const capGtd = captureQuickItem({
    text: 'Router firmware frissítése #projekt:Halozat #sürgős #hetente',
    source: 'ui',
  });
  assert.equal(capGtd.kind, 'gtd');
  assert.equal(capGtd.gtdTask?.project, 'Halozat');
  assert.equal(capGtd.gtdTask?.priority, 'high');
  assert.equal(capGtd.gtdTask?.recurrence, 'weekly');

  const capIdea = captureQuickItem({
    text: '#ötlet Helyi napelem többletből Pi töltés',
    source: 'telegram',
  });
  assert.equal(capIdea.kind, 'idea');
  assert.ok(capIdea.idea);

  let resurf = getIdeasForResurfacing();
  assert.ok(resurf.dueForReview.some((i) => i.id === capIdea.idea!.id));

  resurfaceIdeaAction(capIdea.idea!.id, 'snooze_7d');
  resurf = getIdeasForResurfacing();
  assert.equal(
    resurf.dueForReview.some((i) => i.id === capIdea.idea!.id),
    false
  );

  const promoted = resurfaceIdeaAction(capIdea.idea!.id, 'promote_gtd');
  assert.equal(promoted.idea.status, 'promoted');
  assert.ok(promoted.promotedTask);
});

// ============================================================================
// L) PERSONAL FINANCE STUDIO SUITE (F111–F120)
// ============================================================================

test('F111–F116: Local CSV import, utility bill auto-next, budgets, subscriptions, offline FX alerts & savings goals', async () => {
  assert.equal(isFinanceCloudAiAllowed(), false);
  assert.match(FINANCE_NON_ADVISORY_NOTICE_HU, /NEM minősül pénzügyi/i);

  const csvRes = importFinanceCsvLocal(
    [
      'Dátum;Partner;Összeg;Kategória;Típus',
      '2026-05-01;Munkahely Kft Fizetés;650000;Bevétel;bevétel',
      '2026-04-05;Spotify Family;-3200;Előfizetés;kiadás',
      '2026-05-05;Spotify Family;-3600;Előfizetés;kiadás',
      '2026-05-10;Lidl Bevásárlás;-28000;Élelmiszer;kiadás',
    ].join('\n')
  );
  assert.equal(csvRes.importedCount, 4);

  const subs = detectRecurringSubscriptionsFromLedger();
  assert.ok(subs.some((s) => /Spotify Family/i.test(s.merchant) && s.cadence === 'monthly'));

  const bill = upsertUtilityBillReminder({
    title: 'MVM Áramszámla',
    provider: 'MVM Next',
    category: 'Áram',
    amountHuf: 18500,
    dueDate: '2026-05-15',
    recurrence: 'monthly',
  });
  const paidRes = markUtilityBillPaid(bill.id);
  assert.equal(paidRes.paidBill.paid, true);
  assert.ok(paidRes.nextBill);
  assert.equal(paidRes.nextBill.dueDate, '2026-06-15');
  assert.equal(paidRes.financeEntry?.category, 'Rezsi');

  const thisMonth = new Date().toISOString().slice(0, 7);
  addFinanceEntry({
    kind: 'expense',
    date: `${thisMonth}-02`,
    merchantOrSource: 'Spar',
    category: 'Élelmiszer',
    amountHuf: 45000,
  });
  upsertMonthlyBudgetCap({
    category: 'Élelmiszer',
    monthYYYYMM: thisMonth,
    monthlyLimitHuf: 40000,
    warnAtPct: 80,
  });
  const evalBudgets = evaluateMonthlyBudgets(thisMonth);
  assert.equal(evalBudgets[0].status, 'exceeded');

  upsertCurrencyWatchAlert({ baseCurrency: 'EUR', targetHuf: 420, direction: 'below' });
  const fx = await fetchPublicHufExchangeRates({ forceOfflineFallback: true });
  assert.equal(fx.source, 'offline_cache');
  assert.ok(fx.ratesPerUnitHuf.EUR > 300);
  assert.equal(fx.triggeredAlerts.length, 1);

  const goal = upsertSavingsGoalItem({
    title: 'Vésztartalék',
    targetAmount: 500000,
    currentAmount: 100000,
  });
  const updatedGoal = contributeSavingsGoal(goal.id, 50000);
  assert.equal(updatedGoal.currentAmount, 150000);
});

test('F117–F120: 6-month analytics, tax checklist export notice, local receipt OCR (card masked) & price hike detection', () => {
  addFinanceEntry({ kind: 'income', merchantOrSource: 'Ügyfél Kft', amountHuf: 300000 });
  addFinanceEntry({
    kind: 'expense',
    date: '2026-03-01',
    merchantOrSource: 'Digi Internet',
    amountHuf: 7500,
  });
  addFinanceEntry({
    kind: 'expense',
    date: '2026-05-01',
    merchantOrSource: 'Digi Internet',
    amountHuf: 9200,
  });

  const analytics = getIncomeExpenseAnalytics(6);
  assert.equal(analytics.monthlySeries.length, 6);
  assert.match(analytics.nonAdvisoryNotice, /NEM minősül pénzügyi/i);

  const taxItem = upsertTaxChecklistItem({
    taxYear: 2026,
    title: 'Egészségpénztár igazolás',
    category: 'Egészségpénztár',
    amountHuf: 120000,
    hasDocument: true,
  });
  assert.equal(taxItem.hasDocument, true);
  const pack = exportTaxYearPack(2026);
  assert.equal(pack.totalAmountHuf, 120000);
  assert.match(pack.markdownReport, /NEM minősül pénzügyi/i);
  assert.match(pack.csvExport, /Egészségpénztár/);

  const ocr = parseLocalReceiptOcr({
    label: 'Lidl blokk',
    _testTesseractOutput: [
      'LIDL MAGYARORSZÁG BT.',
      'Dátum: 2026.05.12',
      'Kártyaszám: 4532 1234 5678 9012',
      'Kenyér 690 Ft',
      'ÁFA 27%: 1 820 Ft',
      'ÖSSZESEN: 8 540 Ft',
    ].join('\n'),
    createExpenseEntry: true,
  });
  assert.equal(ocr.record.localOnly, true);
  assert.equal(ocr.record.engine, 'tesseract_local');
  assert.equal(ocr.record.totalHuf, 8540);
  assert.equal(ocr.record.vatHuf, 1820);
  assert.equal(ocr.record.rawMaskedText.includes('4532 1234'), false);
  assert.match(ocr.record.rawMaskedText, /\*\*\*\*-\*\*\*\*-\*\*\*\*/);
  assert.equal(ocr.createdEntry?.amountHuf, 8540);

  const hikes = detectRecurringPriceHikes(10);
  assert.ok(
    hikes.some((h) => h.merchant === 'Digi Internet' && h.deltaHuf === 1700 && h.increasePct > 20)
  );
});

// ============================================================================
// TELELGRAM PARITY, FEATURE FLAGS, HTTP ROUTES & AGENT TAMPER GUARD
// ============================================================================

test('Batch 05 Feature Flags, Telegram /rogzit|/todo|/otlet parity, HTTP endpoints & financeCloudAiAllowed tamper block', async () => {
  const flags = listFeatureFlags();
  assert.ok(flags.some((f) => f.id === 'devtools.studio'));
  assert.ok(flags.some((f) => f.id === 'productivity.agendaHub'));
  assert.ok(flags.some((f) => f.id === 'finance.personalStudio'));

  // Telegram quick capture vs preserved /inbox
  const tgTodo = await processTelegramInput('/todo Backup futtatása #projekt:Pi #sürgős');
  assert.match(tgTodo, /GTD feladat rögzítve/i);
  assert.ok(
    (getState().gtdTasks || []).some(
      (t) => t.title.includes('Backup futtatása') && t.source === 'telegram'
    )
  );

  const tgIdea = await processTelegramInput('/otlet Solar AI vezérlés bővítése');
  assert.match(tgIdea, /Ötlet elmentve/i);
  assert.ok(
    getState().ideas.some(
      (i) => i.title.includes('Solar AI') && (i.tags || []).includes('telegram')
    )
  );

  const tgInbox = await processTelegramInput('/inbox');
  assert.match(tgInbox, /Email Triage|Postaláda|e-mail/i);

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createApiRouter(() => {})
  );
  app.use(
    '/api/batch05',
    createBatch05Router(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Agent tool requests MUST NOT flip financeCloudAiAllowed
    const tamperRes = await fetch(`${base}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-novaswarm-tool': 'agent-runtime',
      },
      body: JSON.stringify({ financeCloudAiAllowed: true }),
    });
    // Agent tamper attempt is a visible 403, never a silent 200 (90-round audit).
    assert.equal(tamperRes.status, 403);
    assert.equal(getState().settings.financeCloudAiAllowed, false);

    // 2. DevTools overview & secrets scan over HTTP
    const devRes = await fetch(`${base}/api/batch05/devtools/overview`);
    assert.equal(devRes.status, 200);
    const devJson = (await devRes.json()) as { watchedRepos: unknown[]; docker: unknown };
    assert.ok(Array.isArray(devJson.watchedRepos));

    // 3. Agenda quick capture & overview over HTTP
    const capRes = await fetch(`${base}/api/batch05/agenda/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'HTTP próba feladat #projekt:Teszt', source: 'ui' }),
    });
    assert.equal(capRes.status, 200);
    const agRes = await fetch(`${base}/api/batch05/agenda/overview`);
    assert.equal(agRes.status, 200);

    // 4. Finance overview & local receipt OCR over HTTP
    const finRes = await fetch(`${base}/api/batch05/finance/overview`);
    assert.equal(finRes.status, 200);
    const finJson = (await finRes.json()) as { notice: string; cloudAiAllowed: boolean };
    assert.match(finJson.notice, /NEM minősül pénzügyi/i);
    assert.equal(finJson.cloudAiAllowed, false);

    const ocrRes = await fetch(`${base}/api/batch05/finance/receipt-ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText: 'SPAR\nÖSSZESEN: 4200 Ft', createExpenseEntry: true }),
    });
    assert.equal(ocrRes.status, 200);
    const ocrJson = (await ocrRes.json()) as { record: { localOnly: boolean; totalHuf: number } };
    assert.equal(ocrJson.record.localOnly, true);
    assert.equal(ocrJson.record.totalHuf, 4200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
