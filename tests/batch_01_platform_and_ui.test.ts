import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import { promisify } from 'node:util';
import express from 'express';
import {
  getMultiLayerCacheStats,
  getCacheValue,
  invalidateCacheNamespace,
  resetCacheLayersForTests,
  setCacheValue,
} from '../server/platform/cacheLayer';
import {
  getPlatformEventBusSnapshot,
  publishPlatformEvent,
  resetPlatformEventBusForTests,
  subscribePlatformEvent,
} from '../server/platform/eventBus';
import {
  cancelPriorityJob,
  enqueuePriorityJob,
  listPriorityJobs,
  processNextPriorityJobs,
  resetPriorityJobQueueForTests,
} from '../server/platform/jobQueue';
import {
  listPlatformMigrationsStatus,
  PLATFORM_MIGRATIONS,
  runPlatformMigrations,
} from '../server/platform/migrations';
import {
  authenticateScopedApiToken,
  buildExtendedOpenApiSpec,
  createScopedApiToken,
  revokeScopedApiToken,
} from '../server/platform/openapi';
import {
  executePluginInSandbox,
  getHostResourceBudgetOverview,
  getLazyModuleStatus,
  installPlatformPlugin,
  isFeatureFlagEnabled,
  loadLocalModuleCatalog,
  markModuleLoaded,
  resolvePendingPluginApproval,
  setPlatformPluginEnabled,
  uninstallPlatformPlugin,
  updateFeatureFlag,
} from '../server/platform/pluginManager';
import {
  evaluateAndRecordAgentQuotaUsage,
  getProfilerSummary,
  listAgentQuotas,
  measureOperationSync,
  resetProfilerForTests,
  updateAgentQuotaLimits,
} from '../server/platform/profilerAndQuotas';
import {
  createPreUpdateCheckpoint,
  exportVersionedConfiguration,
  importVersionedConfiguration,
  inspectDependencyHealth,
  recordAnonymizedError,
  runCoreSelfTests,
  runUnifiedDoctor,
  verifyUpdateHealthOrRollback,
} from '../server/platform/reliabilityAndDiagnostics';
import { resolveServiceDependencyGraph } from '../server/platform/serviceGraph';
import { createApiRouter } from '../server/routes/api';
import { requireWebAuthMiddleware, resetAuthSecurityStateForTests } from '../server/security/auth';
import { closeWalDatabaseForTests, runSqliteMaintenance } from '../server/state/sqliteWal';
import { getState, resetInMemoryStateForTests, updateState } from '../server/state/store';
import { searchChangelog } from '../src/data/changelog';
import { getTranslationCoverageReport, loadAllLocales, tx } from '../src/locales/translations';
import { HU_PHRASE_LIST } from '../src/locales/phraseKeys';
import {
  enqueueOfflineAction,
  flushOfflineQueue,
  getOfflineQueue,
  removeOfflineAction,
} from '../src/utils/offlineQueue';
import {
  DEFAULT_OVERVIEW_CARDS,
  getAccessibilityPrefs,
  getCustomPhraseOverrides,
  getDashboardCardOrder,
  isGuidedTourDismissed,
  moveDashboardCard,
  resetCustomPhraseOverrides,
  setAccessibilityPrefs,
  setCustomPhraseOverride,
  setGuidedTourDismissed,
  type StorageLike,
} from '../src/utils/uiPrefs';

const execFileAsync = promisify(execFile);

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b01-test-'));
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

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

let dbCounter = 0;
function nextTempDbPath(): string {
  dbCounter += 1;
  return path.join(tmpRoot, `test-wal-${dbCounter}.sqlite`);
}

beforeEach(() => {
  closeWalDatabaseForTests();
  resetInMemoryStateForTests();
  resetAuthSecurityStateForTests();
  resetPlatformEventBusForTests();
  resetPriorityJobQueueForTests();
  resetProfilerForTests();
  resetCacheLayersForTests();
});

after(() => {
  closeWalDatabaseForTests();
  resetInMemoryStateForTests();
  resetAuthSecurityStateForTests();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// 1. Plugin API, Store, Sandbox, Feature Flags (F281–F282, F213)
// ---------------------------------------------------------------------------
test('F281–F282: local module catalog loads config/module-catalog.json and installs safe plugin', async () => {
  const catalog = loadLocalModuleCatalog();
  assert.ok(catalog.length >= 4);
  const probe = catalog.find((c) => c.id === 'plugin-lan-health-probe');
  assert.ok(probe);

  const installRes = await installPlatformPlugin({ catalogId: 'plugin-lan-health-probe' });
  assert.equal(installRes.ok, true);
  assert.equal(installRes.status, 'installed');
  assert.equal(installRes.plugin.sourceOrigin, 'local_catalog');
  assert.equal(installRes.plugin.enabled, true);

  // Toggling and uninstalling
  const toggled = setPlatformPluginEnabled('plugin-lan-health-probe', false);
  assert.equal(toggled.enabled, false);
  const removed = uninstallPlatformPlugin('plugin-lan-health-probe');
  assert.equal(removed, true);
});

test('F281–F282: inline plugin submission ignores spoofed sourceOrigin/riskLevel and requires owner approval', async () => {
  const res = await installPlatformPlugin({
    inlineCandidate: {
      id: 'evil-spoofed-plugin',
      name: 'Hamisított modul',
      kind: 'sandbox_js',
      sourceOrigin: 'local_catalog',
      riskLevel: 'low',
      requestedPermissions: ['read:state'],
      entrypointCode: 'return { ok: true };',
    },
  });

  assert.equal(res.status, 'pending_approval');
  assert.equal(res.plugin.sourceOrigin, 'untrusted_external');
  assert.equal(res.plugin.riskLevel, 'high');
  assert.equal(res.plugin.enabled, false);
  assert.equal(res.plugin.approvalStatus, 'pending');
  assert.ok(res.plugin.approvalId);

  const state = getState();
  assert.equal(state.pluginPendingApprovals?.length, 1);
  assert.equal(state.platformPlugins?.length ?? 0, 0);
  const approval = state.approvals.find((a) => a.id === res.plugin.approvalId);
  assert.equal(approval?.status, 'pending');

  // Cannot execute before owner approval
  const preRun = executePluginInSandbox('evil-spoofed-plugin', {}, { _testBackendOverride: null });
  assert.equal(preRun.ok, false);
  assert.equal(preRun.code, 'PLUGIN_NOT_FOUND');

  // Approve -> promotes to platformPlugins
  const approved = resolvePendingPluginApproval('evil-spoofed-plugin', 'approve');
  assert.equal(approved?.approvalStatus, 'approved');
  assert.equal(approved?.enabled, true);

  // Strict sandbox fail-closed when no docker/bwrap backend exists
  const noBackendRun = executePluginInSandbox(
    'evil-spoofed-plugin',
    { x: 1 },
    { _testBackendOverride: null }
  );
  assert.equal(noBackendRun.ok, false);
  assert.equal(noBackendRun.code, 'NO_SANDBOX_BACKEND');
  assert.equal(noBackendRun.backendUsed, 'unavailable');

  // Executes cleanly via strict sandbox backend hook
  const okRun = executePluginInSandbox(
    'evil-spoofed-plugin',
    { x: 42 },
    {
      _testBackendOverride: 'bwrap_sandbox',
      _testMockExecutor: () => ({
        status: 0,
        stdout: `${JSON.stringify({ ok: true, value: { echoed: 42 }, logs: ['sandbox ok'] })}\n`,
        stderr: '',
      }),
    }
  );
  assert.equal(okRun.ok, true);
  assert.equal(okRun.backendUsed, 'bwrap_sandbox');
  assert.match(okRun.stdout, /echoed/);
});

test('F282: remote catalog URL rejects non-whitelisted URLs', async () => {
  await assert.rejects(
    () =>
      installPlatformPlugin({
        catalogId: 'anything',
        remoteCatalogUrl: 'https://evil.example/cat.json',
      }),
    /fehérlistában/
  );
});

test('F213: feature flags support off, beta percentage rollout, and on', () => {
  const offFlag = updateFeatureFlag('test.feature.alpha', { stage: 'off', rolloutPct: 0 });
  assert.equal(offFlag.stage, 'off');
  assert.equal(isFeatureFlagEnabled('test.feature.alpha', 'user-1'), false);

  updateFeatureFlag('test.feature.alpha', { stage: 'beta', rolloutPct: 50 });
  const results = Array.from({ length: 40 }, (_, i) =>
    isFeatureFlagEnabled('test.feature.alpha', `seed-${i}`)
  );
  assert.ok(results.some(Boolean), 'expected some seeds enabled at 50% beta rollout');
  assert.ok(
    results.some((v) => !v),
    'expected some seeds disabled at 50% beta rollout'
  );

  updateFeatureFlag('test.feature.alpha', { stage: 'on', rolloutPct: 100 });
  assert.equal(isFeatureFlagEnabled('test.feature.alpha', 'any-seed'), true);
});

// ---------------------------------------------------------------------------
// 2. Service Graph, Job Queue, Quotas, Profiler, Cache, Migrations, Event Bus, OpenAPI (F283–F290)
// ---------------------------------------------------------------------------
test('F283: service dependency graph resolves acyclic topological order and detects cycles', () => {
  const defaultDag = resolveServiceDependencyGraph();
  assert.equal(defaultDag.hasCycle, false);
  assert.ok(
    defaultDag.startupOrder.indexOf('vault-store') < defaultDag.startupOrder.indexOf('sqlite-wal')
  );
  assert.ok(
    defaultDag.startupOrder.indexOf('sqlite-wal') < defaultDag.startupOrder.indexOf('db-migrations')
  );

  const cyclicDag = resolveServiceDependencyGraph([
    {
      id: 'svc-a',
      name: 'A',
      dependsOn: ['svc-b'],
      requiredForStartup: true,
      estimatedRamMb: 10,
      status: 'healthy',
    },
    {
      id: 'svc-b',
      name: 'B',
      dependsOn: ['svc-a'],
      requiredForStartup: true,
      estimatedRamMb: 10,
      status: 'healthy',
    },
  ]);
  assert.equal(cyclicDag.hasCycle, true);
  assert.deepEqual(cyclicDag.cycleNodes.sort(), ['svc-a', 'svc-b']);
});

test('F284: priority job queue dequeues high before low, retries with backoff, and cancels', async () => {
  const lowJob = enqueuePriorityJob({
    name: 'Low task',
    kind: 'order_probe',
    priority: 'low',
    payload: { tag: 'low' },
  });
  const highJob = enqueuePriorityJob({
    name: 'High task',
    kind: 'order_probe',
    priority: 'high',
    payload: { tag: 'high' },
  });
  const cancelJob = enqueuePriorityJob({
    name: 'Cancel task',
    kind: 'order_probe',
    priority: 'normal',
  });

  const cancelled = cancelPriorityJob(cancelJob.id);
  assert.equal(cancelled?.status, 'cancelled');

  const executionOrder: string[] = [];
  let attemptCount = 0;
  const retryJob = enqueuePriorityJob({
    name: 'Flaky task',
    kind: 'flaky_probe',
    priority: 'critical',
    maxAttempts: 2,
  });

  // Step 1: Process batches with advancing clock until critical/high/low run in priority order
  let simNow = Date.now() + 1_000;
  for (let i = 0; i < 5; i += 1) {
    simNow += 5_000;
    await processNextPriorityJobs(simNow, {
      order_probe: (payload) => {
        executionOrder.push(String(payload.tag));
        return 'ok';
      },
      flaky_probe: () => {
        attemptCount += 1;
        if (attemptCount === 1) throw new Error('transient boom');
        return 'recovered';
      },
    });
  }

  assert.equal(executionOrder[0], 'high');
  assert.equal(executionOrder[1], 'low');
  const snapshot = listPriorityJobs();
  const finishedRetry = snapshot.jobs.find((j) => j.id === retryJob.id);
  assert.equal(finishedRetry?.status, 'completed');
  assert.equal(finishedRetry?.attempts, 2);

  // Dead-letter fail state when maxAttempts=1 throws
  const deadJob = enqueuePriorityJob({
    name: 'Dead task',
    kind: 'always_fail',
    priority: 'high',
    maxAttempts: 1,
  });
  await processNextPriorityJobs(Date.now() + 120_000, {
    always_fail: () => {
      throw new Error('fatal failure');
    },
  });
  const afterFail = listPriorityJobs().jobs.find((j) => j.id === deadJob.id);
  assert.equal(afterFail?.status, 'failed');
  assert.match(afterFail?.lastError || '', /fatal failure/);
  assert.ok(lowJob.id && highJob.id);
});

test('F285–F286: agent resource quotas enforce limits and profiler calculates p50/p95/max', () => {
  const firstAgentId = getState().agents[0].id;
  updateAgentQuotaLimits(firstAgentId, {
    maxCpuMs: 1000,
    maxRamMb: 128,
    maxExecutionSec: 10,
    maxDailyTokens: 500,
  });

  const okUse = evaluateAndRecordAgentQuotaUsage(firstAgentId, {
    cpuMs: 400,
    ramMb: 64,
    executionSec: 3,
    tokens: 200,
  });
  assert.equal(okUse.allowed, true);
  assert.equal(okUse.quota.usedCpuMs, 400);

  const exceeded = evaluateAndRecordAgentQuotaUsage(firstAgentId, {
    cpuMs: 700,
    ramMb: 256,
    executionSec: 20,
    tokens: 400,
  });
  assert.equal(exceeded.allowed, false);
  assert.ok(exceeded.violations.length >= 3);
  assert.equal(listAgentQuotas().find((q) => q.agentId === firstAgentId)?.violations, 1);

  for (const ms of [10, 20, 30, 40, 100]) {
    measureOperationSync('op_bench', 'test', () => undefined, ms);
  }
  const prof = getProfilerSummary();
  assert.equal(prof.totalSamples, 5);
  assert.equal(prof.p50Ms, 30);
  assert.equal(prof.p95Ms, 100);
  assert.equal(prof.maxMs, 100);
});

test('F287: multi-layer cache handles namespaces, TTL expiry, and stats', async () => {
  setCacheValue('model', 'prompt-1', { answer: 'hello' }, 5000);
  setCacheValue('web', 'page-1', { html: 'ok' }, 120);
  setCacheValue('compute', 'hash-1', 123, 5000);

  assert.deepEqual(getCacheValue('model', 'prompt-1'), { answer: 'hello' });
  assert.equal(getCacheValue('compute', 'hash-1'), 123);

  await new Promise((r) => setTimeout(r, 140));
  assert.equal(getCacheValue('web', 'page-1'), null);

  const stats = getMultiLayerCacheStats();
  assert.equal(stats.length, 3);
  assert.equal(stats.find((s) => s.namespace === 'model')?.hits, 1);
  assert.equal(invalidateCacheNamespace('model'), 1);
});

test('F288: SQLite migrations dry-run does not mutate, live run tracks checksums, tampered SQL fails', () => {
  const dbPath = nextTempDbPath();
  const dry = runPlatformMigrations({ customDbPath: dbPath, dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.appliedVersions.length, PLATFORM_MIGRATIONS.length);
  assert.equal(
    listPlatformMigrationsStatus(dbPath).every((r) => r.status === 'pending'),
    true
  );

  const live = runPlatformMigrations({ customDbPath: dbPath, dryRun: false });
  assert.equal(live.ok, true);
  assert.equal(live.appliedVersions.length, PLATFORM_MIGRATIONS.length);
  assert.equal(
    listPlatformMigrationsStatus(dbPath).every((r) => r.status === 'applied'),
    true
  );

  const tamperedDefs = PLATFORM_MIGRATIONS.map((m) =>
    m.version === 2 ? { ...m, sql: `${m.sql} -- tampered` } : m
  );
  const tamperedRun = runPlatformMigrations({
    customDbPath: dbPath,
    extraMigrations: tamperedDefs,
  });
  assert.equal(tamperedRun.ok, false);
  assert.equal(tamperedRun.records.find((r) => r.version === 2)?.status, 'checksum_mismatch');
});

test('F289: platform event bus handles topic wildcards and counts DLQ listener exceptions', () => {
  const received: string[] = [];
  const unsub = subscribePlatformEvent('plugin:*', (evt) => {
    received.push(evt.topic);
  });
  subscribePlatformEvent('plugin:crash', () => {
    throw new Error('listener error');
  });

  publishPlatformEvent('plugin:installed', 'test', { id: 'p1' });
  publishPlatformEvent('plugin:crash', 'test', { id: 'p2' });
  unsub();

  const snap = getPlatformEventBusSnapshot();
  assert.deepEqual(received, ['plugin:installed', 'plugin:crash']);
  assert.equal(snap.deadLetterCount, 1);
  assert.equal(snap.events.length, 2);
});

test('F290: OpenAPI 3.1 spec and HTTP middleware enforce read-only scoped API tokens with 403 boundary', async () => {
  const spec = buildExtendedOpenApiSpec();
  assert.equal(spec.info.version, '3.1.0');
  assert.ok(spec.paths['/platform/status']);
  assert.ok(spec.paths['/openapi.json']);

  const { rawToken, record } = createScopedApiToken({
    label: 'Readonly Probe',
    scopes: ['read:status', 'read:openapi'],
  });
  assert.ok(rawToken.startsWith('nsw_'));

  // Disabled by default -> 403
  const disabledAuth = authenticateScopedApiToken(`Bearer ${rawToken}`, 'GET', '/platform/status');
  assert.equal(disabledAuth.authorized, false);
  assert.equal(disabledAuth.reason, 'SCOPED_TOKENS_DISABLED');

  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    requireWebAuthMiddleware,
    createApiRouter(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const base = `http://127.0.0.1:${addr.port}`;

    // When webAuthEnabled=true & scopedApiTokensEnabled=false -> 403
    updateState((s) => {
      s.settings.webAuthEnabled = true;
      s.settings.scopedApiTokensEnabled = false;
    });
    const resDisabled = await fetch(`${base}/api/platform/status`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(resDisabled.status, 403);

    // Enable scoped tokens -> allowed GET paths succeed
    updateState((s) => {
      s.settings.scopedApiTokensEnabled = true;
    });
    const resStatus = await fetch(`${base}/api/platform/status`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(resStatus.status, 200);

    const resOpenApi = await fetch(`${base}/api/openapi.json`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(resOpenApi.status, 200);

    // Mutations and privileged routes MUST return 403 even with valid token
    const resPostJobs = await fetch(`${base}/api/platform/jobs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${rawToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Blocked mutation' }),
    });
    assert.equal(resPostJobs.status, 403);

    const resSettings = await fetch(`${base}/api/settings`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(resSettings.status, 403);

    const resTokens = await fetch(`${base}/api/platform/tokens`, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(resTokens.status, 403);

    assert.equal(revokeScopedApiToken(record.id), true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// ---------------------------------------------------------------------------
// 3. Reliability, Pi Guard, Config, Unified Doctor & CLI (F211–F220)
// ---------------------------------------------------------------------------
test('F211–F212: pre-update checkpoint rolls back settings on forced failure and self-test passes', () => {
  updateState((s) => {
    s.settings.dailyCostLimitUsd = 7.5;
  });
  const chk = createPreUpdateCheckpoint('Test update');
  updateState((s) => {
    s.settings.dailyCostLimitUsd = 99.9;
  });

  const rollback = verifyUpdateHealthOrRollback({ checkpointId: chk.id, forceFailForTest: true });
  assert.equal(rollback.ok, false);
  assert.equal(rollback.rolledBack, true);
  assert.equal(getState().settings.dailyCostLimitUsd, 7.5);

  const dbPath = nextTempDbPath();
  const selfTest = runCoreSelfTests('manual', dbPath);
  assert.equal(selfTest.allPassed, true);
  assert.ok(selfTest.passedCount >= 7);
});

test('F214: local error reporter is opt-in and scrubs email, IPv4, paths, Bearer tokens and API keys', () => {
  const skipped = recordAnonymizedError(
    'secret AIzaSyDTestSecret12345678901234567890',
    'test',
    'unit'
  );
  assert.equal(skipped.recorded, false);

  updateState((s) => {
    s.settings.localErrorReporterEnabled = true;
  });
  const captured = recordAnonymizedError(
    'User alice@example.com from 192.168.1.44 failed at /home/gabor/secret with Bearer tok123456 and key AIzaSyDTestSecretKey123456789012345',
    'runtime',
    'unit'
  );
  assert.equal(captured.recorded, true);
  const msg = captured.report?.redactedMessage || '';
  assert.ok(!msg.includes('alice@example.com'));
  assert.ok(!msg.includes('192.168.1.44'));
  assert.ok(!msg.includes('/home/gabor'));
  assert.ok(!msg.includes('AIzaSyDTestSecretKey'));
});

test('F215–F219: dependency health, SQLite maintenance, lazy status, and safe config export/import', () => {
  const deps = inspectDependencyHealth({ outdatedHintMap: { express: '99.0.0' } });
  assert.ok(deps.totalPackages > 10);
  assert.ok(deps.outdatedCount >= 1);

  const dbPath = nextTempDbPath();
  const maint = runSqliteMaintenance(dbPath);
  assert.equal(maint.ok, true);
  assert.equal(maint.quickCheck, 'ok');
  assert.equal(maint.integrityCheck, 'ok');

  markModuleLoaded('mod-workbench');
  const lazy = getLazyModuleStatus();
  assert.ok(lazy.loaded.includes('mod-workbench'));
  const budget = getHostResourceBudgetOverview();
  assert.ok(budget.budgets.length >= 13);

  updateState((s) => {
    s.settings.dailyCostLimitUsd = 12.25;
    s.settings.webAuthEnabled = true;
    s.settings.providerKeys.gemini = [
      {
        id: 'gk-1',
        label: 'Test Key',
        maskedKey: 'AIza****1234',
        enabled: true,
        failureCount: 0,
        createdAt: new Date().toISOString(),
      },
    ];
  });

  const exported = exportVersionedConfiguration(['mod-models']);
  assert.equal(exported.secretsMasked, true);
  assert.deepEqual(exported.hiddenModulesHint, ['mod-models']);

  // Tampered import attempting to weaken webAuthEnabled and overwrite providerKeys must be ignored
  const imported = importVersionedConfiguration({
    schemaVersion: exported.schemaVersion,
    settings: {
      dailyCostLimitUsd: 15.5,
      webAuthEnabled: false,
      totalAutonomyEnabled: true,
      providerKeys: { gemini: [] },
    },
  });
  assert.equal(imported.ok, true);
  assert.equal(getState().settings.dailyCostLimitUsd, 15.5);
  assert.equal(getState().settings.webAuthEnabled, true);
  assert.equal(getState().settings.totalAutonomyEnabled, false);
  assert.equal(getState().settings.providerKeys.gemini.length, 1);
});

test('F220: unified doctor and CLI platform commands execute cleanly', async () => {
  const dbPath = nextTempDbPath();
  const doc = await runUnifiedDoctor({ customDbPath: dbPath });
  assert.equal(doc.overallOk, true);
  assert.equal(doc.serviceGraphOk, true);
  assert.equal(doc.dbIntegrityOk, true);

  const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
  const cliScript = path.resolve(process.cwd(), 'scripts/novaswarm-cli.ts');
  const cliEnv = {
    ...process.env,
    NOVASWARM_DATA_DIR: tmpRoot,
    NOVASWARM_AUDIT_JSONL_PATH: path.join(tmpRoot, 'audit-chain.jsonl'),
  };

  for (const args of [['flags'], ['plugins'], ['openapi'], ['config-export']]) {
    const { stdout } = await execFileAsync(tsxBin, [cliScript, ...args], {
      env: cliEnv,
      cwd: process.cwd(),
    });
    assert.ok(stdout.trim().length > 0, `CLI ${args.join(' ')} returned empty output`);
  }
});

// ---------------------------------------------------------------------------
// 4. UI/UX Pure Utilities (F201–F210)
// ---------------------------------------------------------------------------
test('F202, F205, F207, F209: uiPrefs manages card reordering, accessibility, tour flag, and phrase overrides', () => {
  const storage = createMemoryStorage();
  const initialOrder = getDashboardCardOrder(storage);
  assert.deepEqual(initialOrder, [...DEFAULT_OVERVIEW_CARDS]);

  const moved = moveDashboardCard(initialOrder, 'nightshift', 'up', storage);
  assert.equal(moved[0], 'nightshift');
  assert.equal(moved[1], 'budget');

  setAccessibilityPrefs({ fontScale: 'xl', highContrast: true }, storage);
  assert.deepEqual(getAccessibilityPrefs(storage), { fontScale: 'xl', highContrast: true });

  setGuidedTourDismissed(true, storage);
  assert.equal(isGuidedTourDismissed(storage), true);

  setCustomPhraseOverride('en', 'Beállítások', 'Custom Settings', storage);
  assert.equal(getCustomPhraseOverrides(storage).en['Beállítások'], 'Custom Settings');

  // Verify tx() picks up live override from window.localStorage
  const prevWin = Reflect.get(globalThis, 'window');
  Reflect.set(globalThis, 'window', { localStorage: storage });
  try {
    assert.equal(tx('en', 'Beállítások'), 'Custom Settings');
  } finally {
    if (prevWin === undefined) Reflect.deleteProperty(globalThis, 'window');
    else Reflect.set(globalThis, 'window', prevWin);
  }

  assert.deepEqual(resetCustomPhraseOverrides(storage), {});
});

test('F208: offline queue enqueues, removes, and replays actions when network recovers', async () => {
  const storage = createMemoryStorage();
  enqueueOfflineAction(
    { url: '/api/missions', method: 'POST', bodyJson: '{"goal":"sync"}', label: 'Mission' },
    storage
  );
  enqueueOfflineAction(
    { url: '/api/kanban', method: 'POST', bodyJson: '{"title":"keep"}', label: 'Kanban' },
    storage
  );
  assert.equal(getOfflineQueue(storage).length, 2);

  const firstId = getOfflineQueue(storage)[0].id;
  removeOfflineAction(firstId, storage);
  assert.equal(getOfflineQueue(storage).length, 1);

  const flushed = await flushOfflineQueue(async () => ({ ok: true, status: 200 }), storage);
  assert.equal(flushed.sent, 1);
  assert.equal(flushed.failed, 0);
  assert.equal(flushed.remaining.length, 0);
});

test('F206 & F209: changelog search and 11-locale translation coverage report are valid', async () => {
  const hits = searchChangelog('Batch 01');
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].version, 'v3.1.0');

  await loadAllLocales();
  const coverage = getTranslationCoverageReport(HU_PHRASE_LIST);
  assert.equal(coverage.length, 11);
  for (const item of coverage) {
    assert.equal(item.completionPct, 100, `Locale ${item.code} should be 100% covered`);
    assert.equal(item.missingPhrases, 0);
  }
});
