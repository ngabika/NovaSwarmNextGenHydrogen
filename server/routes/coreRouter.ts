import express from 'express';
import { z } from 'zod';
import { loadValidatedConfig, validateApiPayload } from '../core/config';
import { buildTrustTimelineFromAudit } from '../core/trust';
import {
  checkProviderBudget,
  listProviderBudgetStatuses,
  setProviderBudget,
} from '../providers/budget';
import { getState } from '../state/store';
import { handleApiError } from './routeError';

const ProviderIdSchema = z.enum([
  'gemini',
  'openai',
  'anthropic',
  'openrouter',
  'bedrock',
  'ollama',
]);
const BudgetRuleSchema = z.object({
  dailyLimitUsd: z.number().min(0).max(100000).optional(),
  monthlyLimitUsd: z.number().min(0).max(1000000).optional(),
  warnRatio: z.number().gt(0).lte(1).optional(),
  hardStop: z.boolean().optional(),
});

/**
 * Core layer HTTP surface: trust timeline, per-provider budgets, safe config,
 * onboarding status. Mounted behind the same web-auth + LOCKDOWN middleware
 * as the rest of /api (see createApiRouter).
 */
export function createCoreRouter(): express.Router {
  const router = express.Router();

  router.get('/trust/timeline', (req, res) => {
    try {
      const limit = Number(req.query.limit || 100);
      res.json({ ok: true, items: buildTrustTimelineFromAudit(undefined, limit) });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/providers/budgets', (_req, res) => {
    res.json({ ok: true, budgets: listProviderBudgetStatuses() });
  });

  router.put('/providers/budgets/:provider', (req, res) => {
    try {
      const provider = validateApiPayload(ProviderIdSchema, req.params.provider);
      const rule = validateApiPayload(BudgetRuleSchema, req.body || {});
      setProviderBudget({ provider, ...rule });
      res.json({ ok: true, budget: checkProviderBudget(provider) });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/core/config', (_req, res) => {
    const cfg = loadValidatedConfig();
    // Safe view only: no secrets, no key material.
    res.json({
      ok: true,
      config: {
        port: cfg.port,
        lanOnly: cfg.lanOnly,
        passwordRequired: cfg.passwordRequired,
        allowNopasswdSudo: cfg.allowNopasswdSudo,
        sandboxRequired: cfg.sandboxRequired,
        remoteAccessEnabled: cfg.remoteAccessEnabled,
        awsBedrockRegion: cfg.awsBedrockRegion,
        tierPolicy: cfg.tierPolicy,
      },
    });
  });

  router.get('/onboarding/status', (_req, res) => {
    const s = getState();
    const hasProviderKey = Object.values(s.settings.providerKeys || {}).some(
      (keys) => Array.isArray(keys) && keys.length > 0
    );
    res.json({
      ok: true,
      onboardingCompleted: Boolean(s.settings.onboardingCompleted),
      hasProviderKey,
      telegramConfigured: Boolean(s.settings.telegramEnabled && s.settings.telegramChatId),
      steps: [
        { id: 'provider-key', done: hasProviderKey },
        { id: 'test-message', done: Boolean(s.settings.onboardingCompleted) },
        { id: 'first-automation', done: (s.cronTasks || []).length > 0 },
      ],
    });
  });

  return router;
}
