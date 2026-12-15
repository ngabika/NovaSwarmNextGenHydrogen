import { type ProviderId } from '../../shared/types';
import { exploreDatabase } from '../infra/superAdmin';
import { buildExtendedOpenApiSpec } from '../platform/openapi';
import {
  addFlashcard,
  addSharedListItem,
  addSubscription,
  aiCompareTexts,
  chapterizeAudioBase64,
  checkPasswordStrengthAndBreach,
  checkWatchedPages,
  computeSideBySideDiff,
  executeApiStudioRequest,
  exportFlashcardsCsv,
  extractYoutubeTranscriptAndCards,
  fetchOpenMeteoWeather,
  generateStructuredReport,
  getOrCreateDefaultSharedList,
  getSubscriptionSummary,
  registerDynamicTool,
  removeSharedListItem,
  reviewFlashcardSM2,
  reviewGitDiffOrPr,
  runAgentCapabilityBenchmark,
  runAutonomousMission,
  runDeepResearch,
  runPromptArena,
  saveDailyJournalEntry,
  scanAndImportGithubSkill,
  toggleSharedListItem,
  translateTextForInterpreter,
} from '../power/universalSuite';
import { getState, updateState } from '../state/store';
import { handleApiError } from './routeError';
import express from 'express';
import crypto from 'node:crypto';

export function registerProductivityResearchRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Universal Power Suite (Ú31–Ú60 & B1–B2)
  router.post('/agents/:id/benchmark', async (req, res) => {
    try {
      const run = await runAgentCapabilityBenchmark(req.params.id);
      broadcastEvent('state:updated');
      res.json({ run });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/research', async (req, res) => {
    try {
      const { query } = req.body as { query: string };
      const report = await runDeepResearch(query || '');
      broadcastEvent('state:updated');
      res.json({ report });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/api-studio/execute', async (req, res) => {
    try {
      const out = await executeApiStudioRequest(req.body || {});
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/api-studio/requests/:id', (req, res) => {
    updateState((s) => {
      s.savedApiRequests = s.savedApiRequests.filter((r) => r.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/db/connections', (req, res) => {
    const { name, engine, target } = req.body as {
      name: string;
      engine: 'sqlite' | 'postgres';
      target: string;
    };
    if (!name?.trim() || !target?.trim())
      return res.status(400).json({ error: 'Név és útvonal/URI kötelező.' });
    const conn = {
      id: `db-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      engine: engine || 'sqlite',
      target: target.trim(),
    };
    updateState((s) => {
      s.databaseConnections.unshift(conn);
    });
    broadcastEvent('state:updated');
    res.json({ connection: conn });
  });

  router.delete('/db/connections/:id', (req, res) => {
    updateState((s) => {
      s.databaseConnections = s.databaseConnections.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/db/query', async (req, res) => {
    const { connectionId, engine, target, sql } = req.body as {
      connectionId?: string;
      engine?: 'sqlite' | 'postgres';
      target?: string;
      sql: string;
    };
    const out = await exploreDatabase({ connectionId, engine, target, sql: sql || '' });
    res.json(out);
  });

  router.post('/diff/compare', async (req, res) => {
    try {
      const { textA, textB, withAi } = req.body as {
        textA: string;
        textB: string;
        withAi?: boolean;
      };
      const diff = computeSideBySideDiff(textA || '', textB || '');
      let aiSummary: string | undefined;
      if (withAi) {
        try {
          aiSummary = await aiCompareTexts(textA || '', textB || '');
        } catch (err) {
          aiSummary = `AI összehasonlítás hiba: ${err instanceof Error ? err.message : String(err)}`;
        }
      }
      res.json({ diff, aiSummary });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/code/review', async (req, res) => {
    try {
      const { target } = req.body as { target?: string };
      res.json(await reviewGitDiffOrPr(target));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/watchdog/pages', async (req, res) => {
    const { name, url } = req.body as { name: string; url: string };
    if (!name?.trim() || !url?.trim())
      return res.status(400).json({ error: 'Név és URL kötelező.' });
    const page = {
      id: `wp-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      url: url.trim(),
      changeCount: 0,
    };
    updateState((s) => {
      s.watchedPages.unshift(page);
    });
    await checkWatchedPages();
    broadcastEvent('state:updated');
    res.json({ pages: getState().watchedPages });
  });

  router.delete('/watchdog/pages/:id', (req, res) => {
    updateState((s) => {
      s.watchedPages = s.watchedPages.filter((p) => p.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/watchdog/check', async (_req, res) => {
    const pages = await checkWatchedPages();
    broadcastEvent('state:updated');
    res.json({ pages });
  });

  router.post('/media/chapters', async (req, res) => {
    try {
      const { mimeType, dataBase64, title, saveToVault } = req.body as {
        mimeType?: string;
        dataBase64: string;
        title?: string;
        saveToVault?: boolean;
      };
      if (!dataBase64?.trim()) return res.status(400).json({ error: 'Hanganyag kötelező.' });
      const out = await chapterizeAudioBase64({
        mimeType: mimeType || 'audio/webm',
        dataBase64,
        title,
        saveToVault,
      });
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/media/youtube', async (req, res) => {
    try {
      const { url, createCards } = req.body as { url: string; createCards?: boolean };
      const out = await extractYoutubeTranscriptAndCards(url || '', Boolean(createCards));
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/translate', async (req, res) => {
    try {
      const { text, targetLang } = req.body as { text: string; targetLang?: string };
      res.json(await translateTextForInterpreter(text || '', targetLang || 'angol'));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/flashcards', (req, res) => {
    try {
      const { front, back, tags } = req.body as { front: string; back: string; tags?: string[] };
      const card = addFlashcard({ front, back, tags });
      broadcastEvent('state:updated');
      res.json({ card });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/flashcards/:id/review', (req, res) => {
    const { quality } = req.body as { quality: 0 | 1 | 2 | 3 | 4 | 5 };
    const card = reviewFlashcardSM2(req.params.id, quality ?? 4);
    if (!card) return res.status(404).json({ error: 'Tanulókártya nem található.' });
    broadcastEvent('state:updated');
    res.json({ card });
  });

  router.delete('/flashcards/:id', (req, res) => {
    updateState((s) => {
      s.flashcards = s.flashcards.filter((c) => c.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/flashcards/export', (_req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="novaswarm-flashcards.csv"');
    res.send(exportFlashcardsCsv());
  });

  router.post('/reports/generate', async (req, res) => {
    try {
      const { kind, title, context } = req.body as {
        kind: 'worklog' | 'audit' | 'invoice' | 'meeting';
        title: string;
        context?: string;
      };
      if (!title?.trim()) return res.status(400).json({ error: 'Dokumentum címe kötelező.' });
      res.json(
        await generateStructuredReport({ kind: kind || 'worklog', title: title.trim(), context })
      );
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/journal', (req, res) => {
    const body = req.body as {
      date?: string;
      mood?: number;
      energy?: number;
      topGoals?: string[];
      completedNotes?: string;
      gratitudeOrNotes?: string;
    };
    const entry = saveDailyJournalEntry({
      date: body.date,
      mood: Number(body.mood ?? 4),
      energy: Number(body.energy ?? 4),
      topGoals: Array.isArray(body.topGoals) ? body.topGoals : [],
      completedNotes: body.completedNotes || '',
      gratitudeOrNotes: body.gratitudeOrNotes || '',
    });
    broadcastEvent('state:updated');
    res.json({ entry });
  });

  router.post('/lists/items', (req, res) => {
    try {
      const { listIdOrName, text, addedBy } = req.body as {
        listIdOrName?: string;
        text: string;
        addedBy?: string;
      };
      const list = addSharedListItem(
        listIdOrName || 'Bevásárlólista',
        text || '',
        addedBy || 'Web'
      );
      broadcastEvent('state:updated');
      res.json({ list });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/lists/:listId/items/:itemId/toggle', (req, res) => {
    const list = toggleSharedListItem(req.params.listId, req.params.itemId);
    if (!list) return res.status(404).json({ error: 'Lista tétel nem található.' });
    broadcastEvent('state:updated');
    res.json({ list });
  });

  router.delete('/lists/:listId/items/:itemId', (req, res) => {
    removeSharedListItem(req.params.listId, req.params.itemId);
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/lists/default', (_req, res) => {
    res.json({ list: getOrCreateDefaultSharedList() });
  });

  router.post('/subscriptions', (req, res) => {
    try {
      const item = addSubscription(req.body || {});
      broadcastEvent('state:updated');
      res.json({ subscription: item });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/subscriptions/:id', (req, res) => {
    updateState((s) => {
      s.subscriptions = s.subscriptions.filter((x) => x.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.get('/subscriptions/summary', (_req, res) => {
    res.json(getSubscriptionSummary());
  });

  router.post('/security/password-check', async (req, res) => {
    try {
      const { password } = req.body as { password: string };
      res.json(await checkPasswordStrengthAndBreach(password || ''));
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/arena/run', async (req, res) => {
    try {
      const { prompt, targets } = req.body as {
        prompt: string;
        targets: Array<{ providerId: ProviderId; modelId?: string }>;
      };
      const results = await runPromptArena(prompt || '', targets || []);
      broadcastEvent('state:updated');
      res.json({ results });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/tools/dynamic', (req, res) => {
    try {
      const { name, description, kind, targetOrCode } = req.body as {
        name: string;
        description?: string;
        kind: 'http_get' | 'http_post' | 'sandbox_js';
        targetOrCode: string;
      };
      const tool = registerDynamicTool({
        name: name || '',
        description: description || '',
        kind: kind || 'http_get',
        targetOrCode: targetOrCode || '',
      });
      broadcastEvent('state:updated');
      res.json({ tool });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.patch('/tools/dynamic/:id', (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    updateState((s) => {
      const t = s.dynamicTools.find((x) => x.id === req.params.id);
      if (t && typeof enabled === 'boolean') t.enabled = enabled;
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.delete('/tools/dynamic/:id', (req, res) => {
    updateState((s) => {
      s.dynamicTools = s.dynamicTools.filter((x) => x.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  router.post('/missions', async (req, res) => {
    try {
      const { goal, agentId } = req.body as { goal: string; agentId?: string | null };
      const mission = await runAutonomousMission(goal || '', agentId, broadcastEvent);
      broadcastEvent('state:updated');
      res.json({ mission });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/weather', async (req, res) => {
    const loc = req.query.location ? String(req.query.location) : undefined;
    res.json(await fetchOpenMeteoWeather(loc));
  });

  router.post('/skills/import-github', async (req, res) => {
    try {
      const { url } = req.body as { url: string };
      const out = await scanAndImportGithubSkill(url || '');
      broadcastEvent('state:updated');
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/openapi.json', (_req, res) => {
    res.json(buildExtendedOpenApiSpec());
  });
}
