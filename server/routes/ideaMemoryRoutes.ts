import {
  type IdeaItem,
  type IdeaStatus,
  type KanbanCard,
  type MemoryTier,
} from '../../shared/types';
import { breakdownKanbanCardWithAi } from '../agents/engine';
import {
  applyReflexionSuggestion,
  getDreamingStatus,
  previewDreamPromotion,
  promoteDreamSkillDraft,
  restoreDreamingCycle,
  runDreamingCycle,
} from '../dreaming/engine';
import {
  addPersistentMemoryAsync,
  deleteVaultNote,
  ensureDailyObsidianNote,
  getMemoryGraphData,
  getVaultBacklinks,
  listObsidianNotes,
  readVaultNote,
  restoreSupersededMemory,
  runSalienceDecayAndTiering,
  saveVaultNote,
  searchMemoriesAsync,
  searchObsidianVault,
} from '../memory/vectorStore';
import {
  getOfflinePackStats,
  ingestDocumentToRag,
  listRagDocuments,
  searchOfflineKnowledgePack,
} from '../rag/documents';
import { extensionNotInstalledAnswer, isExtensionEnabled } from '../core/extensions';
import { getState, updateState } from '../state/store';
import { collectHardwareMetrics } from '../system/ops';
import {
  detectHeadlessBrowserBinary,
  performWebSearch,
  runHeadlessBrowserAction,
} from '../web/searchAndBrowser';
import { handleApiError } from './routeError';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';

export function registerIdeaMemoryRoutes(
  router: express.Router,
  broadcastEvent: (type: string, payload?: unknown) => void,
  handleErr: typeof handleApiError
): void {
  // Ötletláda (IdeaBox)
  router.post('/ideas', (req, res) => {
    const { title, description, impact, effort } = req.body as {
      title: string;
      description?: string;
      impact?: number;
      effort?: number;
    };
    if (!title?.trim()) return res.status(400).json({ error: 'Ötlet címe kötelező.' });
    const imp = Math.min(5, Math.max(1, Number(impact ?? 3)));
    const eff = Math.min(5, Math.max(1, Number(effort ?? 2)));
    const now = new Date().toISOString();
    const idea: IdeaItem = {
      id: `idea-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      description: (description || '').trim(),
      status: 'new',
      impact: imp,
      effort: eff,
      score: imp - eff,
      comments: [],
      createdAt: now,
      updatedAt: now,
    };
    updateState((s) => {
      s.ideas.unshift(idea);
    });
    broadcastEvent('state:updated');
    res.json({ idea });
  });

  router.patch('/ideas/:id', (req, res) => {
    const { status, impact, effort } = req.body as {
      status?: IdeaStatus;
      impact?: number;
      effort?: number;
    };
    let updated: IdeaItem | null = null;
    updateState((s) => {
      const idea = s.ideas.find((i) => i.id === req.params.id);
      if (!idea) return;
      if (status) idea.status = status;
      if (typeof impact === 'number') idea.impact = Math.min(5, Math.max(1, impact));
      if (typeof effort === 'number') idea.effort = Math.min(5, Math.max(1, effort));
      idea.score = idea.impact - idea.effort;
      idea.updatedAt = new Date().toISOString();
      updated = idea;
    });
    if (!updated) return res.status(404).json({ error: 'Ötlet nem található.' });
    broadcastEvent('state:updated');
    res.json({ idea: updated });
  });

  router.post('/ideas/:id/comments', (req, res) => {
    const { text, author } = req.body as { text: string; author?: string };
    if (!text?.trim()) return res.status(400).json({ error: 'Megjegyzés kötelező.' });
    let updated: IdeaItem | null = null;
    updateState((s) => {
      const idea = s.ideas.find((i) => i.id === req.params.id);
      if (!idea) return;
      idea.comments.push({
        id: crypto.randomUUID().slice(0, 8),
        author: (author || 'Felhasználó').trim(),
        text: text.trim(),
        createdAt: new Date().toISOString(),
      });
      idea.updatedAt = new Date().toISOString();
      updated = idea;
    });
    if (!updated) return res.status(404).json({ error: 'Ötlet nem található.' });
    broadcastEvent('state:updated');
    res.json({ idea: updated });
  });

  router.post('/ideas/:id/promote', async (req, res) => {
    const { withAiBreakdown } = req.body as { withAiBreakdown?: boolean };
    const state = getState();
    const idea = state.ideas.find((i) => i.id === req.params.id);
    if (!idea) return res.status(404).json({ error: 'Ötlet nem található.' });

    const now = new Date().toISOString();
    const firstAgentId = state.agents.find((a) => !a.isSupervisor && a.active)?.id ?? null;
    const card: KanbanCard = {
      id: `card-${crypto.randomUUID().slice(0, 8)}`,
      title: idea.title,
      description:
        `${idea.description}\n(Ötletláda Impact=${idea.impact}, Effort=${idea.effort}, Score=${idea.score})`.trim(),
      status: 'todo',
      assignedAgentId: firstAgentId,
      priority: idea.score >= 2 ? 'high' : 'medium',
      subtasks: [],
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    updateState((s) => {
      s.kanban.unshift(card);
      const ref = s.ideas.find((i) => i.id === idea.id);
      if (ref) {
        ref.status = 'kanban';
        ref.linkedCardId = card.id;
        ref.updatedAt = now;
      }
    });

    if (withAiBreakdown) {
      await breakdownKanbanCardWithAi(card.id);
    }

    broadcastEvent('state:updated');
    res.json({ card: getState().kanban.find((c) => c.id === card.id) });
  });

  router.delete('/ideas/:id', (req, res) => {
    updateState((s) => {
      s.ideas = s.ideas.filter((i) => i.id !== req.params.id);
    });
    broadcastEvent('state:updated');
    res.json({ ok: true });
  });

  // Tiered Hybrid Memory, Graph & Dreaming
  router.post('/memory/search', async (req, res) => {
    const { query, tier } = req.body as { query: string; tier?: MemoryTier | 'all' };
    const results = await searchMemoriesAsync(query || '', 12, {
      tier: tier || 'all',
      reinforce: true,
    });
    res.json({ results });
  });

  router.post('/memory/add', async (req, res) => {
    const { content, entity, tags, links, tier } = req.body as {
      content: string;
      entity?: string;
      tags?: string[];
      links?: string[];
      tier?: MemoryTier;
    };
    if (!content?.trim()) return res.status(400).json({ error: 'Tartalom kötelező.' });
    const entry = await addPersistentMemoryAsync({
      content: content.trim(),
      entity: (entity || 'Kézi Jegyzet').trim(),
      tags: tags && tags.length > 0 ? tags : ['memory'],
      links: links || [],
      tier: tier || 'hot',
    });
    broadcastEvent('state:updated');
    res.json({ entry });
  });

  router.post('/memory/decay', (_req, res) => {
    const stats = runSalienceDecayAndTiering();
    broadcastEvent('state:updated');
    res.json(stats);
  });

  router.get('/memory/graph', (_req, res) => {
    res.json(getMemoryGraphData());
  });

  router.get('/memory/vault', (_req, res) => {
    res.json({ notes: listObsidianNotes() });
  });

  router.post('/memories/:id/restore', (req, res) => {
    try {
      const restored = restoreSupersededMemory(req.params.id);
      broadcastEvent('state:updated');
      res.json({ memory: restored });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/memory/wiki/search', (req, res) => {
    const q = String(req.query.q || '');
    res.json({ hits: searchObsidianVault(q) });
  });

  router.get('/memory/wiki/backlinks', (req, res) => {
    const relPath = String(req.query.path || '');
    if (!relPath) return res.json({ backlinks: [] });
    res.json({ backlinks: getVaultBacklinks(relPath) });
  });

  router.post('/memory/wiki/daily', (req, res) => {
    try {
      const { date, section } = req.body as { date?: string; section?: string };
      const note = ensureDailyObsidianNote(date, section);
      broadcastEvent('state:updated');
      res.json({ note });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú23: Interactive Obsidian/Markdown Wiki Editor
  router.get('/memory/wiki', (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      if (!relPath) return res.json({ notes: listObsidianNotes() });
      res.json({ note: readVaultNote(relPath) });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/memory/wiki', (req, res) => {
    try {
      const { path: relPath, content } = req.body as { path: string; content: string };
      if (!relPath?.trim()) return res.status(400).json({ error: 'Fájlnév kötelező.' });
      const note = saveVaultNote(relPath, content || '');
      broadcastEvent('state:updated');
      res.json({ note });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.delete('/memory/wiki', (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      if (!relPath) return res.status(400).json({ error: 'Fájlnév kötelező.' });
      deleteVaultNote(relPath);
      broadcastEvent('state:updated');
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú3: Local RAG Document Upload & Listing
  router.get('/rag/documents', (_req, res) => {
    res.json({ documents: listRagDocuments() });
  });

  router.post('/rag/upload', async (req, res) => {
    try {
      const { filename, contentBase64, contentText } = req.body as {
        filename: string;
        contentBase64?: string;
        contentText?: string;
      };
      if (!filename?.trim() || (!contentBase64 && !contentText)) {
        return res.status(400).json({ error: 'Fájlnév és tartalom kötelező.' });
      }
      const dataBase64 = contentBase64
        ? contentBase64
        : Buffer.from(contentText || '', 'utf8').toString('base64');
      const result = await ingestDocumentToRag({ filename: filename.trim(), dataBase64 });
      broadcastEvent('state:updated');
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  // Ú27: Offline Survival Knowledge Pack
  router.get('/offline/search', (req, res) => {
    const q = String(req.query.q || '');
    const stats = getOfflinePackStats();
    const hits = q.trim() ? searchOfflineKnowledgePack(q) : { found: false, matches: [] };
    res.json({ stats, ...hits });
  });

  // Ú1 & Ú2: Live Web Search & Headless Browser Actions
  router.post('/web/search', async (req, res) => {
    try {
      const { query, maxResults } = req.body as { query: string; maxResults?: number };
      if (!query?.trim()) return res.status(400).json({ error: 'Keresőkifejezés kötelező.' });
      const result = await performWebSearch(query.trim(), maxResults || 6);
      res.json(result);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/browser/status', (_req, res) => {
    const bin = detectHeadlessBrowserBinary();
    res.json({ available: Boolean(bin), binary: bin });
  });

  router.post('/browser/action', async (req, res) => {
    try {
      const { url, action } = req.body as {
        url: string;
        action?: 'inspect' | 'screenshot' | 'navigate_dom' | 'extract_links';
      };
      if (!url?.trim()) return res.status(400).json({ error: 'URL kötelező.' });
      const mappedAction: 'navigate_dom' | 'screenshot' | 'extract_links' =
        action === 'screenshot'
          ? 'screenshot'
          : action === 'extract_links'
            ? 'extract_links'
            : 'navigate_dom';
      const out = await runHeadlessBrowserAction({ url: url.trim(), action: mappedAction });
      res.json(out);
    } catch (err) {
      handleErr(res, err);
    }
  });

  const dreamingMissing = (res: express.Response): boolean => {
    if (isExtensionEnabled(getState().settings, 'dreaming')) return false;
    res.status(404).json({
      error: extensionNotInstalledAnswer('dreaming'),
      extension: 'dreaming',
      installed: false,
    });
    return true;
  };
  router.post('/dreaming/run', async (_req, res) => {
    if (dreamingMissing(res)) return;
    try {
      const hardware = collectHardwareMetrics();
      const outcome = await runDreamingCycle({ hardware, forceRun: true });
      broadcastEvent('state:updated');
      res.json(outcome);
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.get('/dreaming/status', (_req, res) => {
    if (dreamingMissing(res)) return;
    res.json(getDreamingStatus());
  });

  router.get('/dreaming/preview', (_req, res) => {
    if (dreamingMissing(res)) return;
    res.json(previewDreamPromotion());
  });

  router.post('/dreaming/restore/:id', (req, res) => {
    if (dreamingMissing(res)) return;
    try {
      const point = restoreDreamingCycle(req.params.id);
      broadcastEvent('state:updated');
      res.json({ restored: point.id, removedMemories: point.promotedMemoryIds.length });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/dreaming/drafts/:id/promote', (req, res) => {
    if (dreamingMissing(res)) return;
    try {
      const skill = promoteDreamSkillDraft(req.params.id);
      broadcastEvent('state:updated');
      res.json({ skill });
    } catch (err) {
      handleErr(res, err);
    }
  });

  router.post('/reflexion/:id/apply', (req, res) => {
    try {
      const agent = applyReflexionSuggestion(req.params.id);
      broadcastEvent('state:updated');
      res.json({ agent });
    } catch (err) {
      handleErr(res, err);
    }
  });
}
