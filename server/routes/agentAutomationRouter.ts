import express from 'express';
import type {
  AgentHandoffLogEntry,
  AutomationRuleBundle,
  HierarchicalGoalNode,
  ProviderId,
  RoutingPresetMode,
  TaskType,
  VisualAutomationRule,
} from '../../shared/types';
import {
  analyzeClarifyingNeed,
  createGoalTreeNode,
  estimateTaskDuration,
  evaluateConfidenceAndUncertainty,
  generateAndVerifyAlternativePlans,
  generateAutomaticPostMortem,
  logAgentHandoff,
  packContextWithinTokenBudget,
  recordAgentReflection,
  scoreEisenhowerItem,
  syncKanbanToEisenhower,
  updateGoalNodeStatus,
  updateHandoffLogStatus,
  completeTaskDuration,
} from '../agents/agentIntelligenceSuite';
import {
  AUTOMATION_TEMPLATES,
  createSignedWebhook,
  createVisualAutomationRule,
  deleteVisualAutomationRule,
  detectRuleConflicts,
  diagnoseRuleHealth,
  executeVisualRuleWithTrace,
  exportAutomationBundle,
  generateHmacSignatureHeader,
  getSolarAndHolidayPreview,
  importAutomationBundle,
  installAutomationTemplate,
  simulateLastWeekRules,
  updateVisualAutomationRule,
  verifyAndTriggerSignedWebhook,
} from '../automation/automationStudioSuite';
import { recordAnonymizedError } from '../platform/reliabilityAndDiagnostics';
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
} from '../providers/modelIntelligenceSuite';
import { getState } from '../state/store';

export function createBatch03Router(broadcastEvent: (type: string, payload?: unknown) => void) {
  const router = express.Router();

  const handleErr = (res: express.Response, err: unknown, tag = 'batch03') => {
    const msg = err instanceof Error ? err.message : String(err);
    recordAnonymizedError(msg, 'batch03_api', tag);
    res.status(400).json({ error: msg });
  };

  // ==================== C) MODELS & KEYS (F021–F030) ====================
  router.get('/models/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        routingPreset: s.settings.routingPreset || 'balanced',
        providerOrder: s.settings.providerOrder || [],
        forecasts: getKeyHealthForecasts(s),
        cacheOverview: getPromptCacheOverview(s),
        qualityRatings: s.modelQualityRatings || [],
        qualitySummary: getModelQualitySummary(s),
        profileCards: getModelProfileCards(s),
        outages: s.providerOutages || [],
        abComparisons: s.modelAbComparisons || [],
        continuations: s.promptContinuations || [],
      });
    } catch (err) {
      handleErr(res, err, 'models:overview');
    }
  });

  router.post('/models/ab-compare', async (req, res) => {
    try {
      const body = req.body as {
        prompt: string;
        modelA: { provider: ProviderId; modelId: string };
        modelB: { provider: ProviderId; modelId: string };
        taskType?: TaskType;
      };
      const run = await runModelAbComparison(body);
      broadcastEvent('state:updated');
      res.json({ run });
    } catch (err) {
      handleErr(res, err, 'models:ab-compare');
    }
  });

  router.get('/models/key-health', (_req, res) => {
    try {
      res.json({ forecasts: getKeyHealthForecasts() });
    } catch (err) {
      handleErr(res, err, 'models:key-health');
    }
  });

  router.post('/models/cache', (req, res) => {
    try {
      const body = (req.body || {}) as { enabled?: boolean; ttlSec?: number; clear?: boolean };
      const out = updatePromptCacheSettings(body);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'models:cache');
    }
  });

  router.post('/models/quality-rate', (req, res) => {
    try {
      const body = req.body as {
        provider: ProviderId;
        modelId: string;
        taskType: TaskType;
        score: number;
        note?: string;
      };
      const rating = recordModelQualityRating(body);
      broadcastEvent('state:updated');
      res.json({ rating, summary: getModelQualitySummary() });
    } catch (err) {
      handleErr(res, err, 'models:quality-rate');
    }
  });

  router.post('/models/continue', async (req, res) => {
    try {
      const body = req.body as {
        originalPrompt: string;
        partialResponse: string;
        failedProvider: ProviderId;
        failedModelId: string;
        continuationProvider?: ProviderId;
        continuationModelId?: string;
      };
      const continuation = await continueInterruptedResponse(body);
      broadcastEvent('state:updated');
      res.json({ continuation });
    } catch (err) {
      handleErr(res, err, 'models:continue');
    }
  });

  router.post('/models/estimate-budget', (req, res) => {
    try {
      const body = req.body as {
        prompt: string;
        expectedOutputTokens?: number;
        provider?: ProviderId;
        modelId?: string;
      };
      res.json({ estimate: estimateTokensAndBudget(body) });
    } catch (err) {
      handleErr(res, err, 'models:estimate-budget');
    }
  });

  router.get('/models/profiles', (_req, res) => {
    try {
      res.json({ profiles: getModelProfileCards() });
    } catch (err) {
      handleErr(res, err, 'models:profiles');
    }
  });

  router.get('/models/ollama/inventory', async (_req, res) => {
    try {
      const inventory = await getLocalOllamaInventory();
      res.json({ inventory });
    } catch (err) {
      handleErr(res, err, 'models:ollama:inventory');
    }
  });

  router.post('/models/ollama/pull', async (req, res) => {
    try {
      const { modelName } = req.body as { modelName: string };
      const out = await pullLocalOllamaModel(modelName);
      broadcastEvent('state:updated');
      res.status(out.ok ? 200 : 502).json(out);
    } catch (err) {
      handleErr(res, err, 'models:ollama:pull');
    }
  });

  router.delete('/models/ollama/:name', async (req, res) => {
    try {
      const out = await deleteLocalOllamaModel(decodeURIComponent(req.params.name));
      broadcastEvent('state:updated');
      res.status(out.ok ? 200 : 502).json(out);
    } catch (err) {
      handleErr(res, err, 'models:ollama:delete');
    }
  });

  router.post('/models/preset', (req, res) => {
    try {
      const { mode } = req.body as { mode: RoutingPresetMode };
      if (mode !== 'eco' && mode !== 'balanced' && mode !== 'max_quality') {
        return res
          .status(400)
          .json({ error: 'Érvénytelen útválasztási profil (eco | balanced | max_quality).' });
      }
      const out = applyRoutingPreset(mode);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'models:preset');
    }
  });

  router.post('/models/outages/scan', (req, res) => {
    try {
      const { autoBypass } = (req.body || {}) as { autoBypass?: boolean };
      const out = scanAndBypassProviderOutages(autoBypass !== false);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'models:outages:scan');
    }
  });

  router.post('/models/outages/toggle', (req, res) => {
    try {
      const { provider, bypassed, reason } = req.body as {
        provider: ProviderId;
        bypassed: boolean;
        reason?: string;
      };
      const out = toggleProviderOutageBypass(provider, Boolean(bypassed), reason);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'models:outages:toggle');
    }
  });

  // ==================== A) AGENTS & PLANNING (F001–F010) ====================
  router.get('/agents/overview', (_req, res) => {
    try {
      const s = getState();
      res.json({
        goalTrees: s.goalTrees || [],
        reflections: s.agentReflections || [],
        uncertaintyChecks: s.uncertaintyChecks || [],
        durationEstimates: s.durationEstimates || [],
        postMortems: s.postMortems || [],
        eisenhowerItems: s.eisenhowerItems || [],
        alternativePlanRuns: s.alternativePlanRuns || [],
        clarifyingQuestions: s.clarifyingQuestions || [],
        handoffLogEntries: s.handoffLogEntries || [],
      });
    } catch (err) {
      handleErr(res, err, 'agents:overview');
    }
  });

  router.post('/agents/goals', (req, res) => {
    try {
      const body = req.body as {
        title: string;
        horizon?: HierarchicalGoalNode['horizon'];
        parentGoalId?: string;
        dependsOnGoalIds?: string[];
        milestones?: string[];
        estimatedMinutes?: number;
      };
      const goal = createGoalTreeNode(body);
      broadcastEvent('state:updated');
      res.json({ goal });
    } catch (err) {
      handleErr(res, err, 'agents:goals:create');
    }
  });

  router.patch('/agents/goals/:id/status', (req, res) => {
    try {
      const { status } = req.body as { status: NonNullable<HierarchicalGoalNode['status']> };
      const goal = updateGoalNodeStatus(req.params.id, status);
      broadcastEvent('state:updated');
      res.json({ goal });
    } catch (err) {
      handleErr(res, err, 'agents:goals:status');
    }
  });

  router.post('/agents/reflections', (req, res) => {
    try {
      const body = req.body as {
        agentId: string;
        taskTitle: string;
        outcome: 'success' | 'partial' | 'failed';
        wentWell: string;
        wentWrong: string;
        lessonLearned: string;
        saveToMemory?: boolean;
      };
      const reflection = recordAgentReflection(body);
      broadcastEvent('state:updated');
      res.json({ reflection });
    } catch (err) {
      handleErr(res, err, 'agents:reflections');
    }
  });

  router.post('/agents/uncertainty-check', (req, res) => {
    try {
      const body = req.body as {
        taskOrPrompt: string;
        selfReportedConfidencePct?: number;
        thresholdPct?: number;
      };
      const check = evaluateConfidenceAndUncertainty(body);
      broadcastEvent('state:updated');
      res.json({ check });
    } catch (err) {
      handleErr(res, err, 'agents:uncertainty');
    }
  });

  router.post('/agents/duration-estimate', (req, res) => {
    try {
      const body = req.body as { category: string; taskTitle: string; baselineMinutes: number };
      const estimate = estimateTaskDuration(body);
      broadcastEvent('state:updated');
      res.json({ estimate });
    } catch (err) {
      handleErr(res, err, 'agents:duration');
    }
  });

  router.patch('/agents/duration-estimate/:id/complete', (req, res) => {
    try {
      const { actualMinutes } = req.body as { actualMinutes: number };
      const estimate = completeTaskDuration(req.params.id, actualMinutes);
      broadcastEvent('state:updated');
      res.json({ estimate });
    } catch (err) {
      handleErr(res, err, 'agents:duration:complete');
    }
  });

  router.post('/agents/post-mortem', async (req, res) => {
    try {
      const body = req.body as { taskTitle: string; errorSummary: string; agentId?: string };
      const postMortem = await generateAutomaticPostMortem(body);
      broadcastEvent('state:updated');
      res.json({ postMortem });
    } catch (err) {
      handleErr(res, err, 'agents:post-mortem');
    }
  });

  router.post('/agents/eisenhower', (req, res) => {
    try {
      const body = req.body as {
        title: string;
        urgency: number;
        importance: number;
        linkedKanbanId?: string;
      };
      const item = scoreEisenhowerItem(body);
      broadcastEvent('state:updated');
      res.json({ item });
    } catch (err) {
      handleErr(res, err, 'agents:eisenhower');
    }
  });

  router.post('/agents/eisenhower/sync-kanban', (_req, res) => {
    try {
      const items = syncKanbanToEisenhower();
      broadcastEvent('state:updated');
      res.json({ items });
    } catch (err) {
      handleErr(res, err, 'agents:eisenhower:sync');
    }
  });

  router.post('/agents/context-pack', (req, res) => {
    try {
      const body = req.body as { query: string; tokenBudget: number };
      res.json({ packed: packContextWithinTokenBudget(body) });
    } catch (err) {
      handleErr(res, err, 'agents:context-pack');
    }
  });

  router.post('/agents/ab-plan', async (req, res) => {
    try {
      const body = req.body as { goal: string; constraints?: string };
      const comparison = await generateAndVerifyAlternativePlans(body);
      broadcastEvent('state:updated');
      res.json({ comparison });
    } catch (err) {
      handleErr(res, err, 'agents:ab-plan');
    }
  });

  router.post('/agents/clarify', (req, res) => {
    try {
      const body = req.body as { prompt: string; knownContext?: string };
      const result = analyzeClarifyingNeed(body);
      broadcastEvent('state:updated');
      res.json({ result });
    } catch (err) {
      handleErr(res, err, 'agents:clarify');
    }
  });

  router.post('/agents/handoffs', (req, res) => {
    try {
      const body = req.body as {
        fromAgentId: string;
        toAgentId: string;
        taskTitle: string;
        summary: string;
        contextSnapshot?: string;
      };
      const entry = logAgentHandoff(body);
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'agents:handoffs');
    }
  });

  router.patch('/agents/handoffs/:id/status', (req, res) => {
    try {
      const { status } = req.body as { status: AgentHandoffLogEntry['status'] };
      const entry = updateHandoffLogStatus(req.params.id, status);
      broadcastEvent('state:updated');
      res.json({ entry });
    } catch (err) {
      handleErr(res, err, 'agents:handoffs:status');
    }
  });

  // ==================== F) AUTOMATIONS (F051–F060) ====================
  router.get('/automations/overview', (req, res) => {
    try {
      const s = getState();
      const latQ = req.query.lat ? Number(req.query.lat) : undefined;
      const lonQ = req.query.lon ? Number(req.query.lon) : undefined;
      res.json({
        templates: AUTOMATION_TEMPLATES,
        visualRules: s.visualAutomationRules || [],
        executionTraces: s.ruleExecutionTraces || [],
        conflicts: detectRuleConflicts(),
        health: diagnoseRuleHealth(),
        solarPreview: getSolarAndHolidayPreview({ lat: latQ, lon: lonQ }),
        signedWebhooks: s.signedWebhooks || [],
      });
    } catch (err) {
      handleErr(res, err, 'automations:overview');
    }
  });

  router.post('/automations/templates/:id/install', (req, res) => {
    try {
      const rule = installAutomationTemplate(req.params.id);
      broadcastEvent('state:updated');
      res.json({ rule });
    } catch (err) {
      handleErr(res, err, 'automations:templates:install');
    }
  });

  router.post('/automations/rules', (req, res) => {
    try {
      const rule = createVisualAutomationRule(req.body as Partial<VisualAutomationRule>);
      broadcastEvent('state:updated');
      res.json({ rule });
    } catch (err) {
      handleErr(res, err, 'automations:rules:create');
    }
  });

  router.patch('/automations/rules/:id', (req, res) => {
    try {
      const rule = updateVisualAutomationRule(
        req.params.id,
        req.body as Partial<VisualAutomationRule>
      );
      broadcastEvent('state:updated');
      res.json({ rule });
    } catch (err) {
      handleErr(res, err, 'automations:rules:update');
    }
  });

  router.delete('/automations/rules/:id', (req, res) => {
    try {
      deleteVisualAutomationRule(req.params.id);
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'automations:rules:delete');
    }
  });

  router.post('/automations/rules/:id/trace', (req, res) => {
    try {
      const body = (req.body || {}) as {
        dryRun?: boolean;
        telemetryOverride?: {
          cpu?: number;
          ram?: number;
          temp?: number;
          disk?: number;
          daily_spend_usd?: number;
        };
      };
      const trace = executeVisualRuleWithTrace(req.params.id, body);
      broadcastEvent('state:updated');
      res.json({ trace });
    } catch (err) {
      handleErr(res, err, 'automations:rules:trace');
    }
  });

  router.get('/automations/conflicts', (_req, res) => {
    try {
      res.json({ report: detectRuleConflicts() });
    } catch (err) {
      handleErr(res, err, 'automations:conflicts');
    }
  });

  router.get('/automations/solar-holidays', (req, res) => {
    try {
      const lat = req.query.lat ? Number(req.query.lat) : undefined;
      const lon = req.query.lon ? Number(req.query.lon) : undefined;
      res.json({ preview: getSolarAndHolidayPreview({ lat, lon }) });
    } catch (err) {
      handleErr(res, err, 'automations:solar');
    }
  });

  router.post('/automations/webhooks/signed', (req, res) => {
    try {
      const body = req.body as {
        slug: string;
        name: string;
        secret?: string;
        replayWindowSec?: number;
        targetRuleId?: string;
        targetAgentId?: string;
        promptTemplate?: string;
      };
      const webhook = createSignedWebhook(body);
      broadcastEvent('state:updated');
      res.json({ webhook });
    } catch (err) {
      handleErr(res, err, 'automations:webhooks:create');
    }
  });

  router.post('/automations/webhooks/signed/:slug/sign-preview', (req, res) => {
    try {
      const { secret, payload } = req.body as { secret: string; payload: string };
      if (!secret?.trim())
        return res
          .status(400)
          .json({ error: 'Teszt titkos kulcs megadása kötelező az aláírás előnézethez.' });
      const raw = typeof payload === 'string' ? payload : JSON.stringify(payload ?? {});
      res.json({
        signatureHeader: generateHmacSignatureHeader(secret.trim(), raw),
        timestampHeader: String(Math.floor(Date.now() / 1000)),
      });
    } catch (err) {
      handleErr(res, err, 'automations:webhooks:sign-preview');
    }
  });

  router.post('/automations/webhooks/signed/:slug/trigger', (req, res) => {
    try {
      const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
      const signatureHeader =
        req.header('x-novaswarm-signature') || req.header('x-hub-signature-256') || undefined;
      const timestampHeader = req.header('x-novaswarm-timestamp') || undefined;
      const nonceHeader = req.header('x-novaswarm-nonce') || undefined;

      const out = verifyAndTriggerSignedWebhook({
        slug: req.params.slug,
        rawBody,
        signatureHeader,
        timestampHeader,
        nonceHeader,
      });
      broadcastEvent('state:updated');
      res.status(out.statusCode).json(out);
    } catch (err) {
      handleErr(res, err, 'automations:webhooks:trigger');
    }
  });

  router.get('/automations/bundle/export', (_req, res) => {
    try {
      res.json({ bundle: exportAutomationBundle() });
    } catch (err) {
      handleErr(res, err, 'automations:bundle:export');
    }
  });

  router.post('/automations/bundle/import', (req, res) => {
    try {
      const { bundle } = req.body as { bundle: AutomationRuleBundle };
      const out = importAutomationBundle(bundle);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err, 'automations:bundle:import');
    }
  });

  router.post('/automations/simulate-week', (_req, res) => {
    try {
      res.json({ report: simulateLastWeekRules() });
    } catch (err) {
      handleErr(res, err, 'automations:simulate-week');
    }
  });

  router.get('/automations/health', (_req, res) => {
    try {
      res.json({ diagnostic: diagnoseRuleHealth() });
    } catch (err) {
      handleErr(res, err, 'automations:health');
    }
  });

  return router;
}
