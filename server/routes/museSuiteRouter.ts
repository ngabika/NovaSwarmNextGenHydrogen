import express from 'express';
import {
  closeBrowserTab,
  createBrowserTab,
  getBrowserSession,
  performBrowserAction,
  resolveBrowserApproval,
  runBrowserActionPlan,
  switchBrowserTab,
  type BrowserActionKind,
  type BrowserPlanStep,
} from '../muse/browserController';
import {
  buildMcpExportForConnector,
  createCustomConnector,
  deleteCustomConnector,
  getConnector,
  listConnectors,
  parseNaturalCalendarEvent,
  probeConnectorHealth,
  updateConnectorConfig,
  type ConnectorCategory,
  type CustomConnectorSpec,
} from '../muse/universalConnectors';
import { handleApiError } from './routeError';
import {
  createWorkflow,
  deleteKnowledgeDocument,
  deleteWorkflow,
  generateDailyBrief,
  getDailyBriefState,
  getHeadlessBrowserStatus,
  ingestKnowledgeDocument,
  ingestKnowledgeFromUrl,
  interpretVoiceCommand,
  listConsensusHistory,
  listKnowledgeDocuments,
  listWorkflows,
  runMultiModelConsensus,
  runWorkflow,
  searchKnowledge,
  toggleWorkflow,
  updateDailyBriefConfig,
  updateHeadlessBrowserConfig,
  type HeadlessBrowserConfig,
  type WorkflowStep,
  type WorkflowTriggerType,
} from '../muse/agentStudioExtensions';

const VALID_BROWSER_ACTIONS = new Set<BrowserActionKind>([
  'navigate',
  'back',
  'forward',
  'reload',
  'click',
  'type',
  'submit',
  'extract',
  'wait',
  'takeover',
  'release',
]);

const VALID_CATEGORIES = new Set<ConnectorCategory>([
  'google_workspace',
  'ai_model',
  'app_ecosystem',
  'custom_api',
]);

export function createMuseSuiteRouter(
  broadcastEvent: (type: string, payload?: unknown) => void
): express.Router {
  const router = express.Router();

  // ===== Controllable Built-in Browser =====
  router.get('/browser', (_req, res) => {
    res.json({ session: getBrowserSession() });
  });

  router.post('/browser/tabs', (req, res) => {
    try {
      const { label } = (req.body || {}) as { label?: string };
      const tab = createBrowserTab(label);
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, tab, session: getBrowserSession() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/browser/tabs/:tabId/switch', (req, res) => {
    try {
      const tab = switchBrowserTab(req.params.tabId);
      res.json({ ok: true, tab, session: getBrowserSession() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.delete('/browser/tabs/:tabId', (req, res) => {
    try {
      const session = closeBrowserTab(req.params.tabId);
      broadcastEvent('state:updated');
      res.json({ ok: true, session });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/browser/action', async (req, res) => {
    try {
      const { tabId, action, url, selector, value } = (req.body || {}) as {
        tabId?: string;
        action?: string;
        url?: string;
        selector?: string;
        value?: string;
      };
      if (!action || !VALID_BROWSER_ACTIONS.has(action as BrowserActionKind)) {
        return res.status(400).json({ error: 'Érvénytelen böngésző művelet.' });
      }
      const result = await performBrowserAction({
        tabId,
        action: action as BrowserActionKind,
        url,
        selector,
        value,
      });
      broadcastEvent('state:updated');
      res.status(result.ok || result.status === 'paused_for_approval' ? 200 : 400).json({
        ...result,
        session: getBrowserSession(),
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/browser/plan', async (req, res) => {
    try {
      const { tabId, steps } = (req.body || {}) as { tabId?: string; steps?: BrowserPlanStep[] };
      if (!Array.isArray(steps) || steps.length === 0) {
        return res.status(400).json({ error: 'Legalább egy műveleti lépés szükséges.' });
      }
      const out = await runBrowserActionPlan(steps, { tabId });
      broadcastEvent('state:updated');
      res.json({ ...out, session: getBrowserSession() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/browser/approvals/:approvalId', async (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res
          .status(403)
          .json({ error: 'Ágens nem hagyhatja jóvá a saját böngészős műveletét.' });
      }
      const { decision } = (req.body || {}) as { decision?: 'approved' | 'rejected' };
      if (decision !== 'approved' && decision !== 'rejected') {
        return res.status(400).json({ error: 'decision kötelező: approved | rejected.' });
      }
      const out = await resolveBrowserApproval(req.params.approvalId, decision);
      broadcastEvent('state:updated');
      res.json({ ...out, session: getBrowserSession() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ===== Universal Connector Hub (Google Workspace, Multi-AI, Apps, Custom API) =====
  router.get('/connectors', (req, res) => {
    const rawCat = typeof req.query.category === 'string' ? req.query.category : undefined;
    const category =
      rawCat && VALID_CATEGORIES.has(rawCat as ConnectorCategory)
        ? (rawCat as ConnectorCategory)
        : undefined;
    res.json({ connectors: listConnectors(category) });
  });

  router.get('/connectors/:id', (req, res) => {
    const connector = getConnector(req.params.id);
    if (!connector) return res.status(404).json({ error: 'A csatlakozó nem található.' });
    res.json({ connector });
  });

  router.patch('/connectors/:id', (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          error: 'Ágens nem módosíthatja a csatlakozó hitelesítését vagy írási jogosultságát.',
        });
      }
      const body = (req.body || {}) as {
        enabled?: boolean;
        writeEnabled?: boolean;
        baseUrl?: string;
        scopes?: string[];
        secretValue?: string;
        modelHint?: string;
      };
      const connector = updateConnectorConfig(req.params.id, body);
      broadcastEvent('state:updated');
      res.json({ ok: true, connector });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/connectors/:id/probe', async (req, res) => {
    try {
      const connector = await probeConnectorHealth(req.params.id);
      broadcastEvent('state:updated');
      res.json({ ok: connector.healthStatus === 'connected', connector });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/connectors/:id/mcp-export', (req, res) => {
    try {
      const mcp = buildMcpExportForConnector(req.params.id);
      res.json({ mcp });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/connectors/custom', (req, res) => {
    try {
      if (req.headers['x-novaswarm-tool']) {
        return res.status(403).json({
          error:
            'Ágens nem hozhat létre közvetlen külső csatlakozót tulajdonosi jóváhagyás nélkül.',
        });
      }
      const spec = (req.body || {}) as CustomConnectorSpec;
      const connector = createCustomConnector(spec);
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, connector });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.delete('/connectors/custom/:id', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res.status(403).json({ error: 'Ágens nem törölhet csatlakozót.' });
    }
    const deleted = deleteCustomConnector(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Egyedi csatlakozó nem található.' });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/calendar/parse', (req, res) => {
    const { text } = (req.body || {}) as { text?: string };
    if (!text?.trim()) return res.status(400).json({ error: 'A szöveg megadása kötelező.' });
    res.json({ draft: parseNaturalCalendarEvent(text) });
  });

  // ===== Headless Browser (Playwright) Adapter =====
  router.get('/browser/headless', (_req, res) => {
    res.json(getHeadlessBrowserStatus());
  });

  router.patch('/browser/headless', (req, res) => {
    if (req.headers['x-novaswarm-tool']) {
      return res
        .status(403)
        .json({ error: 'Ágens nem módosíthatja a böngésző motor beállítását.' });
    }
    const patch = (req.body || {}) as Partial<HeadlessBrowserConfig>;
    res.json(updateHeadlessBrowserConfig(patch));
  });

  // ===== Connected Workflow / Recipe Engine =====
  router.get('/workflows', (_req, res) => {
    res.json(listWorkflows());
  });

  router.post('/workflows', (req, res) => {
    try {
      const body = (req.body || {}) as {
        name?: string;
        description?: string;
        trigger?: WorkflowTriggerType;
        scheduleCron?: string;
        steps?: WorkflowStep[];
      };
      const workflow = createWorkflow({
        name: String(body.name || ''),
        description: body.description,
        trigger: body.trigger || 'manual',
        scheduleCron: body.scheduleCron,
        steps: body.steps,
      });
      broadcastEvent('state:updated');
      res.status(201).json({ ok: true, workflow });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.patch('/workflows/:id', (req, res) => {
    try {
      const { enabled } = (req.body || {}) as { enabled?: boolean };
      const workflow = toggleWorkflow(req.params.id, Boolean(enabled));
      res.json({ ok: true, workflow });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.delete('/workflows/:id', (req, res) => {
    const deleted = deleteWorkflow(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'A munkafolyamat nem található.' });
    res.json({ ok: true });
  });

  router.post('/workflows/:id/run', (req, res) => {
    try {
      const body = (req.body || {}) as { dryRun?: boolean; approveSensitive?: boolean };
      if (body.approveSensitive && req.headers['x-novaswarm-tool']) {
        return res
          .status(403)
          .json({ error: 'Ágens nem hagyhatja jóvá a saját érzékeny lépését.' });
      }
      const run = runWorkflow(req.params.id, body);
      broadcastEvent('state:updated');
      res.json({ ok: true, run });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ===== Multi-Model Consensus =====
  router.get('/consensus', (_req, res) => {
    res.json({ history: listConsensusHistory() });
  });

  router.post('/consensus', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        prompt?: string;
        models?: string[];
        allowLiveRouter?: boolean;
      };
      const result = await runMultiModelConsensus({
        prompt: String(body.prompt || ''),
        models: body.models,
        allowLiveRouter: body.allowLiveRouter,
      });
      res.json({ ok: true, result });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ===== Personal Knowledge Base (RAG) =====
  router.get('/knowledge', (_req, res) => {
    res.json({ documents: listKnowledgeDocuments() });
  });

  router.post('/knowledge', (req, res) => {
    try {
      const body = (req.body || {}) as {
        title?: string;
        content?: string;
        sourceType?: 'note' | 'file' | 'drive' | 'url';
        sourceRef?: string;
        tags?: string[];
      };
      const document = ingestKnowledgeDocument({
        title: String(body.title || ''),
        content: String(body.content || ''),
        sourceType: body.sourceType,
        sourceRef: body.sourceRef,
        tags: body.tags,
      });
      res.status(201).json({ ok: true, document });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/knowledge/url', async (req, res) => {
    try {
      const body = (req.body || {}) as { url?: string; title?: string; tags?: string[] };
      const document = await ingestKnowledgeFromUrl({
        url: String(body.url || ''),
        title: body.title,
        tags: body.tags,
      });
      res.status(201).json({ ok: true, document });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.delete('/knowledge/:id', (req, res) => {
    const deleted = deleteKnowledgeDocument(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Dokumentum nem található.' });
    res.json({ ok: true });
  });

  router.get('/knowledge/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const hits = searchKnowledge(q);
    res.json({ query: q, hits });
  });

  // ===== Proactive Daily Brief =====
  router.get('/brief', (_req, res) => {
    res.json(getDailyBriefState());
  });

  router.patch('/brief', (req, res) => {
    const config = updateDailyBriefConfig((req.body || {}) as Record<string, unknown>);
    res.json({ ok: true, config });
  });

  router.post('/brief/generate', (req, res) => {
    const period =
      req.body?.period === 'morning' || req.body?.period === 'evening' ? req.body.period : 'manual';
    const report = generateDailyBrief(period);
    res.json({ ok: true, report });
  });

  // ===== Voice Assistant Intent Parser =====
  router.post('/voice/intent', (req, res) => {
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript : '';
    res.json(interpretVoiceCommand(transcript));
  });

  return router;
}
