import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import express from 'express';
import {
  analyzeClarifyingNeed,
  completeTaskDuration,
  createGoalTreeNode,
  detectGoalDependencyCycle,
  estimateTaskDuration,
  evaluateConfidenceAndUncertainty,
  generateAndVerifyAlternativePlans,
  generateAutomaticPostMortem,
  getCategoryMultiplier,
  logAgentHandoff,
  packContextWithinTokenBudget,
  recordAgentReflection,
  scoreEisenhowerItem,
  syncKanbanToEisenhower,
  updateGoalNodeStatus,
  updateHandoffLogStatus,
} from '../server/agents/agentIntelligenceSuite';
import {
  AUTOMATION_TEMPLATES,
  computeSolarTimes,
  createSignedWebhook,
  createVisualAutomationRule,
  deleteVisualAutomationRule,
  detectRuleConflicts,
  diagnoseRuleHealth,
  evaluateCompoundConditionTree,
  executeVisualRuleWithTrace,
  exportAutomationBundle,
  generateHmacSignatureHeader,
  getHungarianPublicHoliday,
  getSolarAndHolidayPreview,
  importAutomationBundle,
  installAutomationTemplate,
  simulateLastWeekRules,
  updateVisualAutomationRule,
  verifyAndTriggerSignedWebhook,
} from '../server/automation/automationStudioSuite';
import {
  applyRoutingPreset,
  continueInterruptedResponse,
  deleteLocalOllamaModel,
  estimateTokensAndBudget,
  getKeyHealthForecasts,
  getLocalOllamaInventory,
  getModelProfileCards,
  getModelQualitySummary,
  getPromptCacheOverview,
  pullLocalOllamaModel,
  recordModelQualityRating,
  runModelAbComparison,
  scanAndBypassProviderOutages,
  toggleProviderOutageBypass,
  updatePromptCacheSettings,
} from '../server/providers/modelIntelligenceSuite';
import type { LlmInvokeResult } from '../server/providers/router';
import { createBatch03Router } from '../server/routes/agentAutomationRouter';
import { closeWalDatabaseForTests } from '../server/state/sqliteWal';
import { getState, resetInMemoryStateForTests, updateState } from '../server/state/store';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-b03-test-'));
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
  resetInMemoryStateForTests();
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
// C) MODELS & KEYS INTELLIGENCE (F021–F030)
// ============================================================================

test('F021 & F024: Model A/B comparator ranks richer response higher and logs quality ratings', async () => {
  const fakeInvoke = async (req: {
    preferredProvider?: string;
    preferredModel?: string;
  }): Promise<LlmInvokeResult> => {
    const isB = req.preferredModel === 'model-b';
    return {
      text: isB
        ? 'Részletes válasz a TypeScript migráció és Raspberry Pi naplózás kapcsán:\n1. Ellenőrizd a naplót.\n2. Teszteld a teljesítményt.\n3. Készíts biztonsági mentést.'
        : 'Rövid.',
      provider: (req.preferredProvider as LlmInvokeResult['provider']) || 'gemini',
      model: req.preferredModel || 'model-a',
      keyId: 'k-test',
      costUsd: isB ? 0.0005 : 0.0001,
      attempts: [],
    };
  };

  const run = await runModelAbComparison({
    prompt: 'Készíts tervet a TypeScript migráció és Raspberry Pi naplózás ellenőrzéséhez.',
    modelA: { provider: 'gemini', modelId: 'model-a' },
    modelB: { provider: 'openai', modelId: 'model-b' },
    invokeFn: fakeInvoke as never,
  });

  assert.equal(run.winner, 'B');
  assert.ok(run.modelB.score > run.modelA.score);

  recordModelQualityRating({
    provider: 'ollama',
    modelId: 'qwen2.5:3b',
    taskType: 'simple_fast',
    score: 91,
    note: 'Gyors és pontos helyi válasz',
  });
  const summary = getModelQualitySummary();
  assert.ok(summary.some((g) => g.modelId === 'qwen2.5:3b' && g.avgScore === 91));
});

test('F022: API key health forecast predicts critical exhaustion when quota is nearly consumed', () => {
  updateState((s) => {
    s.settings.providerKeys.gemini = [
      {
        id: 'gem-k1',
        label: 'Fő Gemini Kulcs',
        maskedKey: 'AIza...test',
        enabled: true,
        failureCount: 0,
        rpmLimit: 10,
        requestsLastMinute: 9,
      },
    ];
    s.quotas.gemini = {
      provider: 'gemini',
      limitRequests: 100,
      remainingRequests: 4,
      remainingTokens: 10000,
      resetAt: null,
      isEstimated: true,
      lastCheckedAt: new Date().toISOString(),
      sourceNote: 'teszt',
    };
  });

  const forecasts = getKeyHealthForecasts();
  assert.equal(forecasts.length, 1);
  assert.equal(forecasts[0].status, 'critical');
  assert.ok(forecasts[0].estimatedMinutesToRpmExhaustion !== null);
  assert.ok(forecasts[0].estimatedHoursToDailyExhaustion !== null);
});

test('F023, F026, F027, F029: Prompt cache settings, token+USD budget guard, model profile cards, and routing presets', () => {
  const preset = applyRoutingPreset('eco');
  assert.equal(preset.routingPreset, 'eco');
  assert.equal(preset.providerOrder[0], 'ollama');
  assert.equal(preset.hybridLocalFirst, true);

  const updatedCache = updatePromptCacheSettings({ enabled: true, ttlSec: 1200, clear: true });
  assert.equal(updatedCache.overview.ttlSec, 1200);
  assert.equal(updatedCache.overview.entriesCount, 0);

  updateState((s) => {
    s.settings.promptBudgetGuardUsd = 0.01;
  });
  const bigPrompt = 'Készíts nagyon részletes elemzést '.repeat(600);
  const estimate = estimateTokensAndBudget({
    prompt: bigPrompt,
    expectedOutputTokens: 8000,
    provider: 'anthropic',
    modelId: 'claude-3-opus',
  });
  assert.equal(estimate.withinBudget, false);
  assert.ok(estimate.estimatedCostUsd > 0.01);
  assert.ok(estimate.warning && estimate.warning.includes('meghaladja'));

  const cards = getModelProfileCards();
  assert.ok(cards.length >= 3);
  assert.ok(cards.some((c) => c.strengths.length > 0));
});

test('F025: Resume interrupted response delegates seamlessly to fallback model', async () => {
  const fakeInvoke = async (): Promise<LlmInvokeResult> => ({
    text: 'és végül ellenőrizd a systemd naplókat.',
    provider: 'openai',
    model: 'gpt-4o-mini',
    keyId: 'k2',
    costUsd: 0.0002,
    attempts: [],
  });

  const rec = await continueInterruptedResponse({
    originalPrompt: 'Írd le a Pi szerviz karbantartás lépéseit.',
    partialResponse: 'Először futtass állapotellenőrzést,',
    failedProvider: 'gemini',
    failedModelId: 'gemini-2.5-flash',
    continuationProvider: 'openai',
    continuationModelId: 'gpt-4o-mini',
    invokeFn: fakeInvoke as never,
  });

  assert.equal(rec.continuationProvider, 'openai');
  assert.ok(rec.combinedResponse.includes('Először futtass állapotellenőrzést'));
  assert.ok(rec.combinedResponse.includes('systemd naplókat'));
});

test('F028 & F030: Ollama inventory/pull/delete uses injectable fetch and outage scanner bypasses failing provider', async () => {
  const seenCalls: string[] = [];
  const fakeFetch = async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    seenCalls.push(`${init?.method || 'GET'} ${u}`);
    if (u.endsWith('/api/tags')) {
      return new Response(
        JSON.stringify({
          models: [
            {
              name: 'qwen2.5:3b',
              size: 2_147_483_648,
              details: { quantization_level: 'Q4_K_M', parameter_size: '3B' },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ status: 'success' }), { status: 200 });
  };

  const inv = await getLocalOllamaInventory(fakeFetch as never);
  assert.equal(inv.reachable, true);
  assert.equal(inv.models.length, 1);
  assert.equal(inv.models[0].sizeGb, 2);
  assert.ok(inv.quantizationRecommendation.length > 10);

  const pullRes = await pullLocalOllamaModel('llama3.2:3b', fakeFetch as never);
  assert.equal(pullRes.ok, true);
  const delRes = await deleteLocalOllamaModel('llama3.2:3b', fakeFetch as never);
  assert.equal(delRes.ok, true);
  assert.ok(
    seenCalls.some((c) => c.includes('/api/pull')) &&
      seenCalls.some((c) => c.includes('/api/delete'))
  );

  updateState((s) => {
    s.settings.providerOrder = ['openai', 'gemini', 'ollama'];
    s.gatewayAnalytics.providerHealth = {
      ...(s.gatewayAnalytics.providerHealth || {}),
      openai: {
        provider: 'openai',
        totalCalls: 6,
        failedCalls: 5,
        avgLatencyMs: 900,
        lastLatencyMs: 900,
        circuitState: 'open',
      },
    } as typeof s.gatewayAnalytics.providerHealth;
  });

  const scan = scanAndBypassProviderOutages(true);
  assert.ok(scan.outages.some((o) => o.provider === 'openai' && o.bypassed));
  assert.notEqual(scan.providerOrder[0], 'openai');

  const restored = toggleProviderOutageBypass('openai', false);
  assert.equal(restored.providerOrder[0], 'openai');
  assert.ok(restored.outages.every((o) => o.provider !== 'openai' || o.status === 'recovered'));
});

// ============================================================================
// A) AGENTS & PLANNING INTELLIGENCE (F001–F010)
// ============================================================================

test('F001: Hierarchical goal tree prevents cycles, blocks incomplete dependencies, and propagates parent progress', () => {
  const parent = createGoalTreeNode({ title: 'Éves Házautomatizálás', horizon: 'quarterly' });
  const prereq = createGoalTreeNode({
    title: 'Pi hővédelem aktiválása',
    horizon: 'weekly',
    parentGoalId: parent.id,
  });
  const child = createGoalTreeNode({
    title: 'Ventilátor szabály bekapcsolása',
    horizon: 'weekly',
    parentGoalId: parent.id,
    dependsOnGoalIds: [prereq.id],
  });

  assert.equal(child.status, 'blocked');
  assert.throws(() => updateGoalNodeStatus(child.id, 'completed'), /előfeltétel/);

  assert.equal(detectGoalDependencyCycle(getState().goalTrees || [], prereq.id, [child.id]), true);

  updateGoalNodeStatus(prereq.id, 'completed');
  const refreshedChild = (getState().goalTrees || []).find((g) => g.id === child.id)!;
  assert.equal(refreshedChild.status, 'pending');

  updateGoalNodeStatus(child.id, 'completed');
  const refreshedParent = (getState().goalTrees || []).find((g) => g.id === parent.id)!;
  assert.equal(refreshedParent.progressPercent, 100);
  assert.equal(refreshedParent.status, 'completed');
});

test('F002, F003, F004, F005: Self-reflection memory, uncertainty guard, adaptive EMA duration, and post-mortem', async () => {
  const refl = recordAgentReflection({
    agentId: 'coordinator',
    taskTitle: 'Nginx jogosultság javítás',
    outcome: 'partial',
    wentWell: 'Gyors naplódiagnosztika',
    wentWrong: 'Első próba timeoutolt',
    lessonLearned: 'Használj dry-run parancsot módosítás előtt',
    saveToMemory: true,
  });
  assert.ok(refl.savedMemoryId);
  assert.ok(getState().memories.some((m) => m.id === refl.savedMemoryId));

  const uncertain = evaluateConfidenceAndUncertainty({
    taskOrPrompt: 'töröljük valami éles fájlt talán',
    thresholdPct: 75,
  });
  assert.equal(uncertain.flaggedUncertain, true);
  assert.equal(uncertain.proceedAllowed, false);
  assert.ok(uncertain.verificationSteps.length >= 2);

  const est1 = estimateTaskDuration({
    category: 'deploy',
    taskTitle: 'Pi frissítés #1',
    baselineMinutes: 20,
  });
  assert.equal(est1.estimatedMinutes, 20);
  completeTaskDuration(est1.id, 40);
  const multAfter = getCategoryMultiplier('deploy');
  assert.ok(multAfter > 1.2);
  const est2 = estimateTaskDuration({
    category: 'deploy',
    taskTitle: 'Pi frissítés #2',
    baselineMinutes: 20,
  });
  assert.ok(est2.estimatedMinutes > 20);

  const pm = await generateAutomaticPostMortem({
    taskTitle: 'Adatbázis szinkron',
    errorSummary: 'ETIMEDOUT a 192.168.1.50 felé',
  });
  assert.ok(pm.rootCause.includes('Időtúllépés'));
  assert.ok(pm.remediationSteps.length >= 2);
});

test('F006, F007, F008, F009, F010: Eisenhower+Kanban, greedy context packer, A/B plans, clarify gaps, and handoff log', async () => {
  const q1 = scoreEisenhowerItem({ title: 'Sürgős leállás', urgency: 9, importance: 9 });
  assert.equal(q1.quadrant, 'Q1_do_now');

  updateState((s) => {
    s.kanban.push({
      id: 'kb-sync-1',
      title: 'Új szenzor kalibrálás',
      description: 'Hőmérő',
      status: 'todo',
      assignedAgentId: null,
      priority: 'high',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });
  const synced = syncKanbanToEisenhower();
  assert.ok(synced.some((i) => i.linkedKanbanId === 'kb-sync-1'));

  updateState((s) => {
    s.memories.push(
      {
        id: 'mem-pack-1',
        createdAt: new Date().toISOString(),
        content: 'Raspberry Pi hőmérséklet riasztási határ 78 fok Celsius.',
        entity: 'pi',
        tags: ['pi', 'temp'],
        links: [],
        importanceScore: 0.95,
        embedding: [],
      },
      {
        id: 'mem-pack-2',
        createdAt: new Date().toISOString(),
        content: 'Teljesen irreleváns hosszú szöveg '.repeat(25),
        entity: 'other',
        tags: ['misc'],
        links: [],
        importanceScore: 0.1,
        embedding: [],
      }
    );
  });
  const packed = packContextWithinTokenBudget({
    query: 'Raspberry Pi hőmérséklet',
    tokenBudget: 65,
  });
  assert.ok(packed.usedTokens <= 65);
  assert.ok(packed.items.some((it) => it.id === 'mem-pack-1'));

  const abPlan = await generateAndVerifyAlternativePlans({
    goal: 'Éles adatbázis migráció a Raspberry Pi-n',
    constraints: 'nulla adatvesztés',
  });
  assert.equal(abPlan.recommendedPlan, 'B');
  assert.equal(abPlan.planB.verificationPassed, true);

  const vague = analyzeClarifyingNeed({ prompt: 'töröld és időzítsd a mentést' });
  assert.equal(vague.needsClarification, true);
  assert.ok(vague.questions.length >= 2);

  const clear = analyzeClarifyingNeed({
    prompt: 'Ellenőrizd a /var/log/syslog fájlt most és küldd @owner telegram csatornára',
  });
  assert.equal(clear.needsClarification, false);

  const handoff = logAgentHandoff({
    fromAgentId: 'coordinator',
    toAgentId: 'security',
    taskTitle: 'Webhook audit',
    summary: 'HMAC fejléc vizsgálat átadva',
  });
  const completedHandoff = updateHandoffLogStatus(handoff.id, 'completed');
  assert.equal(completedHandoff.status, 'completed');
});

// ============================================================================
// F) AUTOMATIONS & VISUAL STUDIO (F051–F060)
// ============================================================================

test('F051, F052, F053, F054, F057: 50 Hungarian templates, AND/OR/NOT tree eval, conflict detector, and trace debugger', () => {
  assert.equal(AUTOMATION_TEMPLATES.length, 50);
  const codes = new Set(AUTOMATION_TEMPLATES.map((t) => t.code));
  assert.equal(codes.size, 50);

  const installed = installAutomationTemplate('SZ-01');
  assert.ok(installed.name.startsWith('SZ-01:'));

  const gpioOn = createVisualAutomationRule({
    name: 'Ventilátor BE',
    triggerKind: 'temp_above',
    thresholdValue: 65,
    actionKind: 'gpio_set',
    actionTarget: 'fan:1',
  });
  const gpioOff = createVisualAutomationRule({
    name: 'Ventilátor KI',
    triggerKind: 'temp_above',
    thresholdValue: 62,
    actionKind: 'gpio_set',
    actionTarget: 'fan:0',
  });

  const conflicts = detectRuleConflicts();
  assert.equal(conflicts.hasConflicts, true);
  assert.ok(
    conflicts.conflicts.some(
      (c) =>
        c.severity === 'critical' &&
        ((c.ruleAId === gpioOn.id && c.ruleBId === gpioOff.id) ||
          (c.ruleAId === gpioOff.id && c.ruleBId === gpioOn.id))
    )
  );

  const patched = updateVisualAutomationRule(gpioOff.id, { enabled: false });
  assert.equal(patched.enabled, false);

  const compound = createVisualAutomationRule({
    name: 'Összetett CPU+Idő+NemÜnnep',
    triggerKind: 'cpu_above',
    thresholdValue: 80,
    conditionTree: {
      id: 'root-and',
      type: 'group',
      operator: 'AND',
      children: [
        { id: 'c1', type: 'leaf', leaf: { kind: 'metric', field: 'cpu', op: '>=', value: 80 } },
        {
          id: 'c2',
          type: 'group',
          operator: 'NOT',
          children: [
            {
              id: 'c2-in',
              type: 'leaf',
              leaf: { kind: 'holiday', country: 'HU', mustBeHoliday: true },
            },
          ],
        },
      ],
    },
  });

  const steps: Array<{ nodeId: string; label: string; result: boolean; detail: string }> = [];
  const matchedWorkday = evaluateCompoundConditionTree(
    compound.conditionTree,
    {
      cpu: 88,
      ram: 40,
      temp: 50,
      disk: 30,
      daily_spend_usd: 0,
      now: new Date('2026-06-10T10:00:00Z'),
      lat: 47.5,
      lon: 19.0,
    },
    steps
  );
  assert.equal(matchedWorkday, true);
  assert.ok(steps.length >= 3);

  const trace = executeVisualRuleWithTrace(compound.id, {
    dryRun: false,
    telemetryOverride: { cpu: 90, now: new Date('2026-06-10T10:00:00Z') },
  });
  assert.equal(trace.matched, true);
  assert.equal(trace.actionExecuted, true);

  deleteVisualAutomationRule(gpioOff.id);
  assert.ok(!(getState().visualAutomationRules || []).some((r) => r.id === gpioOff.id));
});

test('F055: NOAA sunrise/sunset math & Hungarian fixed + Easter/Pentecost movable holidays', () => {
  const march15 = getHungarianPublicHoliday('2026-03-15');
  assert.equal(march15.isHoliday, true);
  assert.ok(march15.name?.includes('1848'));

  // 2026 Easter Sunday is 2026-04-05 -> Good Friday 2026-04-03, Easter Monday 2026-04-06, Whit Monday 2026-05-25
  assert.equal(getHungarianPublicHoliday('2026-04-03').name, 'Nagypéntek');
  assert.equal(getHungarianPublicHoliday('2026-04-06').name, 'Húsvéthétfő');
  assert.equal(getHungarianPublicHoliday('2026-05-25').name, 'Pünkösdhétfő');
  assert.equal(getHungarianPublicHoliday('2026-06-10').isHoliday, false);

  const solar = computeSolarTimes(new Date('2026-06-21T12:00:00Z'), 47.4979, 19.0402);
  assert.ok(solar.sunset.getTime() > solar.sunrise.getTime());

  const preview = getSolarAndHolidayPreview({
    lat: 47.4979,
    lon: 19.0402,
    date: new Date('2026-03-15T12:00:00Z'),
  });
  assert.equal(preview.isHungarianHoliday, true);
  assert.ok(preview.upcomingHolidays.length >= 1);
});

test('F056: Signed HMAC-SHA256 webhook verifies authentic calls and rejects tampered/expired/replayed requests', () => {
  const rule = installAutomationTemplate('SZ-01');
  const webhook = createSignedWebhook({
    slug: 'deploy-hook',
    name: 'GitHub Deploy',
    secret: 'super-secret-signing-key-2026',
    replayWindowSec: 300,
    targetRuleId: rule.id,
  });
  assert.equal(webhook.hasSecret, true);

  const rawBody = JSON.stringify({ event: 'release', tag: 'v3.0.0' });
  const nowSec = Math.floor(Date.now() / 1000);
  const sig = generateHmacSignatureHeader('super-secret-signing-key-2026', rawBody);

  // Valid call with nonce
  const okRes = verifyAndTriggerSignedWebhook({
    slug: 'deploy-hook',
    rawBody,
    signatureHeader: sig,
    timestampHeader: String(nowSec),
    nonceHeader: 'nonce-abc-1',
    nowMs: nowSec * 1000,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.statusCode, 200);
  assert.ok(okRes.renderedPrompt?.includes('deploy-hook'));

  // Replay with same nonce -> 409
  const replayRes = verifyAndTriggerSignedWebhook({
    slug: 'deploy-hook',
    rawBody,
    signatureHeader: sig,
    timestampHeader: String(nowSec),
    nonceHeader: 'nonce-abc-1',
    nowMs: nowSec * 1000,
  });
  assert.equal(replayRes.ok, false);
  assert.equal(replayRes.statusCode, 409);

  // Tampered body -> 403
  const tamperedRes = verifyAndTriggerSignedWebhook({
    slug: 'deploy-hook',
    rawBody: JSON.stringify({ event: 'release', tag: 'evil' }),
    signatureHeader: sig,
    timestampHeader: String(nowSec),
    nonceHeader: 'nonce-abc-2',
    nowMs: nowSec * 1000,
  });
  assert.equal(tamperedRes.ok, false);
  assert.equal(tamperedRes.statusCode, 403);

  // Expired timestamp -> 403
  const expiredRes = verifyAndTriggerSignedWebhook({
    slug: 'deploy-hook',
    rawBody,
    signatureHeader: sig,
    timestampHeader: String(nowSec - 900),
    nonceHeader: 'nonce-abc-3',
    nowMs: nowSec * 1000,
  });
  assert.equal(expiredRes.ok, false);
  assert.equal(expiredRes.statusCode, 403);
});

test('F058, F059, F060: Bundle export strips secrets, 7-day dry-run simulates triggers, and health diagnoses never/over-firing rules', () => {
  const vr1 = createVisualAutomationRule({
    name: 'Titkos teszt szabály',
    actionKind: 'telegram_notify',
    actionTarget: 'Értesítés AIzaSyDummySecretValue1234567890ABCD kulccsal',
    thresholdValue: 80,
    conditionTree: {
      id: 'm1',
      type: 'leaf',
      leaf: { kind: 'metric', field: 'ram', op: '>=', value: 75 },
    },
  });

  const bundle = exportAutomationBundle();
  assert.equal(bundle.secretsStripped, true);
  const exportedRule = bundle.visualRules.find((r) => r.id === vr1.id)!;
  assert.equal(exportedRule.actionTarget.includes('AIzaSyDummySecret'), false);
  assert.ok(exportedRule.actionTarget.includes('[MASKED_SECRET]'));

  // Import once: skippedDuplicates >= 1
  const dupImport = importAutomationBundle(bundle);
  assert.ok(dupImport.skippedDuplicates >= 1);

  // Fresh import after clearing rules
  updateState((s) => {
    s.visualAutomationRules = [];
  });
  const freshImport = importAutomationBundle(bundle);
  assert.ok(freshImport.importedVisual >= 1);

  // 7-day simulation
  const sim = simulateLastWeekRules();
  assert.equal(sim.periodDays, 7);
  assert.ok(sim.totalSimulatedTriggers > 0);

  // Health diagnostics: add never_fired (5 days old, 0 hits) and over_firing (1-min cooldown, 40 hits)
  const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 3600_000).toISOString();
  updateState((s) => {
    s.visualAutomationRules = s.visualAutomationRules || [];
    s.visualAutomationRules.push(
      {
        id: 'vr-dead',
        name: 'Soha nem futott',
        description: 'test',
        category: 'Teszt',
        enabled: true,
        triggerKind: 'cpu_above',
        thresholdValue: 99,
        conditionTree: {
          id: 'x1',
          type: 'leaf',
          leaf: { kind: 'metric', field: 'cpu', op: '>=', value: 99 },
        },
        actionKind: 'log_only',
        actionTarget: 'none',
        cooldownMinutes: 60,
        triggerCount: 0,
        lastTriggeredAt: null,
        createdAt: fiveDaysAgo,
      },
      {
        id: 'vr-noisy',
        name: 'Túl zajos',
        description: 'test',
        category: 'Teszt',
        enabled: true,
        triggerKind: 'cpu_above',
        thresholdValue: 1,
        conditionTree: {
          id: 'x2',
          type: 'leaf',
          leaf: { kind: 'metric', field: 'cpu', op: '>=', value: 1 },
        },
        actionKind: 'log_only',
        actionTarget: 'none',
        cooldownMinutes: 1,
        triggerCount: 40,
        lastTriggeredAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      }
    );
  });

  const diag = diagnoseRuleHealth();
  assert.ok(diag.items.some((i) => i.ruleId === 'vr-dead' && i.status === 'never_fired'));
  assert.ok(diag.items.some((i) => i.ruleId === 'vr-noisy' && i.status === 'over_firing'));
});

// ============================================================================
// HTTP ROUTER & ARCHITECTURE GUARD SMOKE TEST
// ============================================================================

test('Architecture Guard & Batch 03 HTTP Router roundtrip', async () => {
  // Architecture invariant: @google/genai strictly only in server/providers/router.ts
  const serverDir = path.resolve(process.cwd(), 'server');
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.ts') || ent.name.endsWith('.tsx')) {
        if (fs.readFileSync(full, 'utf8').includes('@google/genai')) {
          const rel = path.relative(process.cwd(), full).replace(/\\/g, '/');
          if (
            rel !== 'server/providers/providerCall.ts' &&
            rel !== 'server/providers/mediaGeneration.ts'
          )
            offenders.push(rel);
        }
      }
    }
  };
  walk(serverDir);
  assert.deepEqual(offenders, []);

  const app = express();
  app.use(express.json());
  app.use(
    '/api/batch03',
    createBatch03Router(() => {})
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}/api/batch03`;

  try {
    const modelsOverview = await fetch(`${base}/models/overview`);
    assert.equal(modelsOverview.status, 200);

    const presetRes = await fetch(`${base}/models/preset`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'eco' }),
    });
    assert.equal(presetRes.status, 200);
    const presetJson = (await presetRes.json()) as { routingPreset: string };
    assert.equal(presetJson.routingPreset, 'eco');

    const goalRes = await fetch(`${base}/agents/goals`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'HTTP Célfa Teszt', horizon: 'weekly' }),
    });
    assert.equal(goalRes.status, 200);
    const goalJson = (await goalRes.json()) as { goal: { id: string } };
    assert.ok(goalJson.goal.id.startsWith('goal-'));

    const autoOverview = await fetch(`${base}/automations/overview`);
    assert.equal(autoOverview.status, 200);
    const autoJson = (await autoOverview.json()) as { templates: unknown[] };
    assert.equal(autoJson.templates.length, 50);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
