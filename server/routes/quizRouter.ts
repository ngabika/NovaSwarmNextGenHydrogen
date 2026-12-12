import { Router } from 'express';
import crypto from 'node:crypto';
import type { QuizQuestion, QuizStudioConfig } from '../../shared/types';
import { setViewerBanned, forgetQuizViewer, insertQuizQuestions, listQuizQuestions, pruneQuizRetention } from '../quiz/db';
import { quizStudioManager } from '../quiz/manager';
import { runQuizStreamerDoctor, saveQuizRtmpSecrets } from '../quiz/streamer';
import { QUIZ_SFX_MANIFEST, synthesizeQuizPhrase } from '../quiz/ttsAndAudio';
import { updateFeatureFlag } from '../platform/pluginManager';
import { isSystemLockedDown } from '../security/totalAutonomy';
import { containsProfanity } from '../quiz/defaultBank';

export function createQuizRouter(): Router {
  const router = Router();

  // Read-only Overlay snapshot endpoint authenticated solely by regenerable random token
  router.get('/overlay/:token', (req, res) => {
    if (!quizStudioManager.verifyOverlayToken(req.params.token)) {
      return res.status(403).json({ ok: false, error: 'Érvénytelen overlay token.' });
    }
    return res.json({ ok: true, snapshot: quizStudioManager.engine.buildOverlaySnapshot() });
  });

  // Explicitly forbid any mutating/control call using overlay token
  router.all('/overlay/:token/*', (_req, res) => {
    return res.status(403).json({ ok: false, error: 'Az overlay token kizárólag olvasásra jogosít.' });
  });

  router.get('/status', (_req, res) => {
    res.json({ ok: true, status: quizStudioManager.getAdminStatus(), sfx: QUIZ_SFX_MANIFEST });
  });

  router.post('/enable', (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    updateFeatureFlag('quiz.tiktokStudio', {
      stage: enabled ? 'on' : 'off',
      rolloutPct: enabled ? 100 : 0,
      description: 'QZ-001+ Kvíz Stúdió (TikTok Live kvíz és interaktív stream motor)',
    });
    res.json({ ok: true, enabled, status: quizStudioManager.getAdminStatus() });
  });

  router.post('/config', (req, res) => {
    try {
      const patch = (req.body || {}) as Partial<QuizStudioConfig>;
      const updated = quizStudioManager.updateConfig(patch);
      res.json({ ok: true, config: updated, status: quizStudioManager.getAdminStatus() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/start', async (req, res) => {
    try {
      if (isSystemLockedDown()) {
        return res.status(423).json({ ok: false, error: 'LOCKDOWN aktív — indítás letiltva.' });
      }
      const { username, demoMode } = (req.body || {}) as { username?: string; demoMode?: boolean };
      const status = await quizStudioManager.start({ username, demoMode });
      res.json({ ok: true, status });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/stop', async (_req, res) => {
    const status = await quizStudioManager.stop('admin_stop');
    res.json({ ok: true, status });
  });

  router.post('/pause', (_req, res) => {
    const phase = quizStudioManager.engine.togglePause();
    res.json({ ok: true, phase, status: quizStudioManager.getAdminStatus() });
  });

  router.post('/skip', (_req, res) => {
    quizStudioManager.engine.skipCurrentQuestion();
    res.json({ ok: true, status: quizStudioManager.getAdminStatus() });
  });

  router.post('/force-topic', (req, res) => {
    const topic = String(req.body?.topic || '').trim();
    if (!topic) return res.status(400).json({ ok: false, error: 'Téma megadása kötelező.' });
    quizStudioManager.engine.forceNextTopic(topic);
    res.json({ ok: true, status: quizStudioManager.getAdminStatus() });
  });

  router.post('/overlay-token/regenerate', (_req, res) => {
    const token = quizStudioManager.regenerateOverlayToken();
    res.json({ ok: true, overlayToken: token, status: quizStudioManager.getAdminStatus() });
  });

  router.get('/questions', (req, res) => {
    const topic = typeof req.query.topic === 'string' ? req.query.topic : undefined;
    res.json({ ok: true, questions: listQuizQuestions(topic, 120) });
  });

  router.post('/questions', (req, res) => {
    try {
      const items = Array.isArray(req.body?.questions) ? req.body.questions : [req.body];
      const toInsert: QuizQuestion[] = [];
      for (const raw of items) {
        if (!raw || typeof raw !== 'object') continue;
        const text = String(raw.text || '').trim().slice(0, 200);
        const correctAnswer = String(raw.correctAnswer || '').trim().slice(0, 80);
        if (!text || !correctAnswer || containsProfanity(text) || containsProfanity(correctAnswer)) continue;
        toInsert.push({
          id: `manual-${crypto.randomUUID().slice(0, 10)}`,
          topic: String(raw.topic || 'Egyéb').trim().slice(0, 60),
          type: raw.type === 'true_false' || raw.type === 'fill_in' ? raw.type : 'multiple_choice',
          text,
          options: Array.isArray(raw.options) ? raw.options.map((o: unknown) => String(o || '').trim()).slice(0, 4) : [],
          correctAnswer,
          explanation: raw.explanation ? String(raw.explanation).trim().slice(0, 180) : undefined,
          difficulty: raw.difficulty === 'easy' || raw.difficulty === 'hard' ? raw.difficulty : 'medium',
          source: 'manual',
          createdAt: new Date().toISOString(),
        });
      }
      const inserted = insertQuizQuestions(toInsert);
      res.json({ ok: true, inserted });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/moderation/ban', (req, res) => {
    const target = String(req.body?.user || '').trim();
    const banned = req.body?.banned !== false;
    if (!target) return res.status(400).json({ ok: false, error: 'Felhasználónév vagy ID kötelező.' });
    const changes = setViewerBanned(target, banned);
    res.json({ ok: true, changes, status: quizStudioManager.getAdminStatus() });
  });

  router.post('/privacy/forget', (req, res) => {
    const target = String(req.body?.user || '').trim();
    if (!target) return res.status(400).json({ ok: false, error: 'Felhasználónév vagy ID kötelező.' });
    const out = forgetQuizViewer(target);
    res.json({ ok: true, ...out, status: quizStudioManager.getAdminStatus() });
  });

  router.post('/privacy/prune', (req, res) => {
    const days = Number(req.body?.retentionDays || 30);
    const out = pruneQuizRetention(days);
    res.json({ ok: true, ...out });
  });

  router.post('/rtmp/secrets', (req, res) => {
    try {
      const { rtmpUrl, streamKey } = (req.body || {}) as { rtmpUrl?: string; streamKey?: string };
      const out = saveQuizRtmpSecrets({ rtmpUrl, streamKey });
      res.json({ ok: true, ...out });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/streamer/start', async (req, res) => {
    const { confirmLowRam, simulate } = (req.body || {}) as { confirmLowRam?: boolean; simulate?: boolean };
    const cfg = quizStudioManager.getAdminStatus().config;
    const overlayUrl = `http://127.0.0.1:${process.env.PORT || 3000}/quiz-overlay?token=${cfg.overlayToken}`;
    const out = await quizStudioManager.streamer.start({ confirmLowRam, simulate, overlayUrl });
    res.status(out.ok ? 200 : out.warning ? 409 : 400).json(out);
  });

  router.post('/streamer/stop', (_req, res) => {
    const telemetry = quizStudioManager.streamer.stop('admin_stop');
    res.json({ ok: true, telemetry });
  });

  router.get('/streamer/doctor', (_req, res) => {
    res.json({ ok: true, report: runQuizStreamerDoctor() });
  });

  router.post('/tts/test', async (req, res) => {
    const text = String(req.body?.text || 'Üdvözlünk a NovaSwarm Kvíz Stúdióban!').trim();
    const out = await synthesizeQuizPhrase(text, true);
    res.json(out);
  });

  // Simulate chat/gift event (for Demo testing from Admin UI)
  router.post('/demo/simulate', (req, res) => {
    const { kind, username, comment, giftName, giftId, coins } = (req.body || {}) as {
      kind?: 'chat' | 'gift';
      username?: string;
      comment?: string;
      giftName?: string;
      giftId?: string;
      coins?: number;
    };
    const user = (username || 'demo_teszt').trim().slice(0, 40);
    if (kind === 'gift') {
      const out = quizStudioManager.engine.handleGift({
        userId: `sim-${user}`,
        username: user,
        displayName: user,
        giftId: giftId || '5655',
        giftName: giftName || 'Rose',
        repeatCount: 1,
        repeatEnd: true,
        streakId: `sim-${Date.now()}-${Math.random()}`,
        coins: Number(coins || 1),
        isDemo: true,
      });
      return res.json({ ok: true, result: out, status: quizStudioManager.getAdminStatus() });
    }
    const out = quizStudioManager.engine.handleChatMessage({
      userId: `sim-${user}`,
      username: user,
      displayName: user,
      comment: comment || 'A',
      isDemo: true,
    });
    return res.json({ ok: true, result: out, status: quizStudioManager.getAdminStatus() });
  });

  return router;
}
