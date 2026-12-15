import { type ProviderId } from '../../shared/types';
import { createVirtualKey, revokeVirtualKey } from '../gateway/openaiProxy';
import {
  addProviderKey,
  addProviderKeysBulk,
  clearResponseCache,
  computeMonthlyProjection,
  discoverModels,
  getLlmQueueStatus,
  getModelRankingsPreview,
  invokeWithFailover,
  processLlmRequestQueueTick,
  removeProviderKey,
  resetProviderCooldowns,
  unloadOllamaModel,
  updateProviderKeyConfig,
  warmOllamaModel,
} from '../providers/router';
import { analyzeGeminiProjectSharing } from '../providers/smartRouting';
import { getState, updateState } from '../state/store';
import {
  benchmarkOllamaModel,
  detectDetailedHardware,
  reselectOllamaSuite,
} from '../system/ollamaSelector';
import { handleApiError } from './routeError';
import express from 'express';

export function registerProviderGatewayRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Multi-provider key pool, matrix, task routing, queue, cooldowns, cache & Virtual Keys
  router.post('/providers/keys', (req, res) => {
    try {
      const { provider, rawKey, label, projectId } = req.body as {
        provider: ProviderId;
        rawKey: string;
        label?: string;
        projectId?: string;
      };
      if (!provider || !rawKey?.trim()) {
        return res.status(400).json({ error: 'Szolgáltató és API kulcs kötelező.' });
      }
      const entry = addProviderKey(provider, rawKey, label, projectId);
      const geminiProjectReport =
        provider === 'gemini'
          ? analyzeGeminiProjectSharing(getState().settings.providerKeys.gemini)
          : undefined;
      broadcastEvent('state:updated');
      res.json({ ok: true, entry, geminiProjectReport });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/keys/bulk', (req, res) => {
    try {
      const { provider, rawKeysText, labelPrefix, projectId } = req.body as {
        provider: ProviderId;
        rawKeysText: string;
        labelPrefix?: string;
        projectId?: string;
      };
      if (!provider || !rawKeysText?.trim()) {
        return res.status(400).json({ error: 'Szolgáltató és legalább egy API kulcs kötelező.' });
      }
      const result = addProviderKeysBulk({ provider, rawKeysText, labelPrefix, projectId });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...result });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/providers/keys/:provider/:keyId', (req, res) => {
    try {
      const { enabled, label, projectId } = req.body as {
        enabled?: boolean;
        label?: string;
        projectId?: string;
      };
      const updated = updateProviderKeyConfig(req.params.provider as ProviderId, req.params.keyId, {
        enabled,
        label,
        projectId,
      });
      if (!updated) {
        return res.status(404).json({ error: 'A megadott kulcs nem található.' });
      }
      const geminiProjectReport =
        req.params.provider === 'gemini'
          ? analyzeGeminiProjectSharing(getState().settings.providerKeys.gemini)
          : undefined;
      broadcastEvent('state:updated');
      res.json({ ok: true, entry: updated, geminiProjectReport });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/providers/keys/:provider/:keyId', (req, res) => {
    removeProviderKey(req.params.provider as ProviderId, req.params.keyId);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/providers/reset-cooldowns', (_req, res) => {
    resetProviderCooldowns();
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/providers/discover', async (_req, res) => {
    try {
      const result = await discoverModels();
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/providers/matrix', (req, res) => {
    const state = getState();
    const taskType = (
      typeof req.query.taskType === 'string' ? req.query.taskType : 'simple_fast'
    ) as import('../../shared/types').TaskType;
    res.json({
      matrix: state.keyModelMatrix || [],
      geminiProjectReport: analyzeGeminiProjectSharing(state.settings.providerKeys.gemini || []),
      routedCallLogs: (state.routedCallLogs || []).slice(0, 20),
      queuedLlmRequests: getLlmQueueStatus(),
      taskRankings: getModelRankingsPreview(taskType),
      hardware: detectDetailedHardware(),
    });
  });

  router.put('/providers/task-rankings', (req, res) => {
    const { taskType, models } = req.body as {
      taskType: import('../../shared/types').TaskType;
      models: string[];
    };
    if (!taskType || !Array.isArray(models)) {
      return res.status(400).json({ error: 'taskType és models[] kötelező.' });
    }
    updateState((s) => {
      s.settings.taskModelRankingOverrides = s.settings.taskModelRankingOverrides || {};
      s.settings.taskModelRankingOverrides[taskType] = models
        .map((m) => String(m).trim())
        .filter(Boolean);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true, overrides: getState().settings.taskModelRankingOverrides });
  });

  router.put('/providers/blocklist', (req, res) => {
    const { modelBlocklist } = req.body as { modelBlocklist?: string[] };
    if (!Array.isArray(modelBlocklist)) {
      return res.status(400).json({ error: 'modelBlocklist[] kötelező.' });
    }
    updateState((s) => {
      s.settings.modelBlocklist = modelBlocklist.map((m) => String(m).trim()).filter(Boolean);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true, modelBlocklist: getState().settings.modelBlocklist });
  });

  router.post('/providers/queue/drain', async (_req, res) => {
    try {
      const out = await processLlmRequestQueueTick();
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/ollama/reselect', async (req, res) => {
    try {
      const {
        pullMissing = true,
        runBenchmark = false,
        checkRemoteRegistry = false,
      } = (req.body || {}) as {
        pullMissing?: boolean;
        runBenchmark?: boolean;
        checkRemoteRegistry?: boolean;
      };
      const out = await reselectOllamaSuite({
        pullMissing,
        runBenchmark,
        checkRemoteRegistry,
      });
      broadcastEvent('state:updated');
      res.json({ ok: true, ...out });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/ollama/benchmark', async (req, res) => {
    try {
      const { model } = (req.body || {}) as { model?: string };
      const out = await benchmarkOllamaModel(model);
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/providers/test-failover', async (req, res) => {
    try {
      const { prompt, taskType, preferredProvider, preferredModel } = req.body as {
        prompt?: string;
        taskType?: import('../../shared/types').TaskType;
        preferredProvider?: ProviderId;
        preferredModel?: string;
      };
      const result = await invokeWithFailover({
        prompt: prompt || 'Válaszolj röviden: Működik az intelligens router és failover?',
        complexity: 'simple',
        taskType,
        preferredProvider,
        preferredModel,
        bypassCache: true,
      });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/gateway/virtual-keys', (req, res) => {
    try {
      const { name, maxBudgetUsd, rpmLimit, allowedModels, expiresAt, allowedIps } = req.body as {
        name: string;
        maxBudgetUsd?: number;
        rpmLimit?: number;
        allowedModels?: string[];
        expiresAt?: string;
        allowedIps?: string[];
      };
      const created = createVirtualKey({
        name: name || 'Client Key',
        maxBudgetUsd,
        rpmLimit,
        allowedModels,
        expiresAt,
        allowedIps,
      });
      broadcastEvent('state:updated');
      res.json(created);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/gateway/virtual-keys/:id', (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    updateState((s) => {
      const vk = s.virtualKeys.find((k) => k.id === req.params.id);
      if (vk && typeof enabled === 'boolean') vk.enabled = enabled;
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.delete('/gateway/virtual-keys/:id', (req, res) => {
    revokeVirtualKey(req.params.id);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/gateway/cache/clear', (_req, res) => {
    const cleared = clearResponseCache();
    broadcastEvent('state:updated');
    res.json({ ok: true, cleared });
  });

  router.get('/gateway/projection', (_req, res) => {
    res.json(computeMonthlyProjection());
  });

  router.post('/providers/ollama/warm', async (_req, res) => {
    const outcome = await warmOllamaModel();
    broadcastEvent('state:updated');
    res.json(outcome);
  });

  router.post('/providers/ollama/unload', async (_req, res) => {
    const outcome = await unloadOllamaModel();
    broadcastEvent('state:updated');
    res.json(outcome);
  });
}
