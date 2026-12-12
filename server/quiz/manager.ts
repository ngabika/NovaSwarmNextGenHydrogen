import crypto from 'node:crypto';
import type { QuizAdminStatus, QuizOverlaySnapshot, QuizStudioConfig } from '../../shared/types';
import { isFeatureFlagEnabled } from '../platform/pluginManager';
import { isSystemLockedDown } from '../security/totalAutonomy';
import { appendAuditLog, getState } from '../state/store';
import {
  appendQuizEventLog,
  countLocalBankQuestions,
  getQuizSeparatedStats,
  listBannedViewers,
  listQuizEventLog,
  loadQuizConfig,
  pruneQuizRetention,
  saveQuizConfig,
} from './db';
import { POWERUP_PRESETS } from './defaultBank';
import { QuizEngine } from './engine';
import { generateQuizRoundPack } from './generator';
import { getHostRamTotalMb, getQuizRtmpStatus, QuizStreamerManager } from './streamer';
import {
  computeReconnectBackoffMs,
  DemoTikTokConnectorAdapter,
  LiveTikTokConnectorAdapter,
  type TikTokConnectorAdapter,
} from './tiktokAdapter';

type SnapshotListener = (snapshot: QuizOverlaySnapshot) => void;

class QuizStudioManager {
  public readonly engine: QuizEngine;
  public readonly streamer = new QuizStreamerManager();
  private adapter: TikTokConnectorAdapter | null = null;
  private listeners = new Set<SnapshotListener>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connected = false;
  private reconnectAttempt = 0;
  private viewerCount = 0;
  private lastModel: string | null = null;
  private lastProvider: string | null = null;
  private lastSource: 'ai' | 'local_bank' | 'manual' | null = null;
  private lastAiError: string | null = null;

  constructor() {
    this.engine = new QuizEngine({
      callbacks: {
        onSnapshot: (snap) => this.broadcast(snap),
        onRequestQuestions: async (topic, count) => {
          const out = await generateQuizRoundPack({
            topic,
            count,
            isDemo: this.engine.getIsDemo(),
          });
          this.lastModel = out.model;
          this.lastProvider = out.provider;
          this.lastSource = out.source;
          this.lastAiError = out.error;
          return out.questions;
        },
        onRoundComplete: (roundNumber, topic) => {
          const cfg = loadQuizConfig();
          if (cfg.reloadChromiumEveryRounds > 0 && roundNumber % cfg.reloadChromiumEveryRounds === 0) {
            appendQuizEventLog({
              level: 'info',
              category: 'streamer',
              message: `Automatikus Chromium memória-frissítés jelölve (${roundNumber}. kör után).`,
              isDemo: this.engine.getIsDemo(),
            });
          }
          // Pre-fetch next round silently in background
          void generateQuizRoundPack({ topic, count: cfg.questionsPerRound, isDemo: this.engine.getIsDemo() }).then((out) => {
            this.engine.setPrefetchedQuestions(topic, out.questions);
            this.lastModel = out.model;
            this.lastProvider = out.provider;
            this.lastSource = out.source;
          }).catch(() => {});
        },
      },
    });
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private broadcast(snapshot: QuizOverlaySnapshot): void {
    for (const fn of this.listeners) {
      try {
        fn(snapshot);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  public isEnabled(): boolean {
    return isFeatureFlagEnabled('quiz.tiktokStudio');
  }

  public async start(options?: {
    username?: string;
    demoMode?: boolean;
    customAdapter?: TikTokConnectorAdapter;
  }): Promise<QuizAdminStatus> {
    if (isSystemLockedDown()) {
      throw new Error('LOCKDOWN aktív — a Kvíz Stúdió nem indítható el.');
    }

    const cfg = loadQuizConfig();
    if (typeof options?.username === 'string') cfg.tiktokUsername = options.username.trim().slice(0, 64);
    if (typeof options?.demoMode === 'boolean') cfg.demoMode = options.demoMode;
    saveQuizConfig(cfg);

    // Retention cleanup on start
    pruneQuizRetention(cfg.retentionDays);

    await this.stopConnectorOnly();

    const enabledTopics = cfg.topics.filter((t) => t.enabled);
    const topic = enabledTopics[0]?.name || 'Földrajz';
    const pack = await generateQuizRoundPack({
      topic,
      count: cfg.questionsPerRound,
      isDemo: cfg.demoMode,
    });
    this.lastModel = pack.model;
    this.lastProvider = pack.provider;
    this.lastSource = pack.source;
    this.lastAiError = pack.error;

    this.engine.start({ isDemo: cfg.demoMode, initialTopic: topic, questions: pack.questions });

    const adapter =
      options?.customAdapter ??
      (cfg.demoMode ? new DemoTikTokConnectorAdapter() : new LiveTikTokConnectorAdapter());
    this.adapter = adapter;

    try {
      await adapter.connect(cfg.tiktokUsername, {
        onChat: (evt) => this.engine.handleChatMessage(evt),
        onGift: (evt) => this.engine.handleGift(evt),
        onSocial: () => {},
        onStatus: (st) => {
          this.connected = st.connected;
          if (typeof st.viewerCount === 'number') this.viewerCount = st.viewerCount;
          if (!st.connected && !cfg.demoMode) {
            this.scheduleReconnect(cfg.tiktokUsername);
          }
        },
      });
      this.reconnectAttempt = 0;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendQuizEventLog({
        level: 'warn',
        category: 'tiktok',
        message: `TikTok csatlakozási hiba (Demo módra váltás): ${msg.slice(0, 160)}`,
        isDemo: true,
      });
      this.connected = false;
      this.scheduleReconnect(cfg.tiktokUsername);
    }

    this.startTickLoop();
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'quiz-studio',
      sourceAgentName: 'Kvíz Stúdió',
      message: `Kvíz Stúdió elindítva (mód: ${cfg.demoMode ? 'demo' : 'live'}, csatorna: ${cfg.tiktokUsername || 'nincs'}).`,
      verifiedExecution: true,
    });

    return this.getAdminStatus();
  }

  private scheduleReconnect(username: string): void {
    if (this.reconnectTimer || isSystemLockedDown() || this.engine.getPhase() === 'IDLE') return;
    const delayMs = computeReconnectBackoffMs({ attempt: this.reconnectAttempt, baseMs: 15_000, capMs: 60_000 });
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (isSystemLockedDown() || this.engine.getPhase() === 'IDLE') return;
      void this.start({ username, demoMode: false }).catch(() => {});
    }, delayMs);
  }

  private startTickLoop(): void {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => {
      if (isSystemLockedDown()) {
        void this.stop('lockdown');
        return;
      }
      this.engine.tick();
      this.broadcast(this.engine.buildOverlaySnapshot());
    }, 1000);
  }

  private async stopConnectorOnly(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.adapter) {
      try {
        await this.adapter.disconnect();
      } catch {
        // ignore
      }
      this.adapter = null;
    }
    this.connected = false;
  }

  public async stop(reason = 'manual'): Promise<QuizAdminStatus> {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    await this.stopConnectorOnly();
    this.engine.stop();
    this.streamer.stop(reason);
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'quiz-studio',
      sourceAgentName: 'Kvíz Stúdió',
      message: `Kvíz Stúdió és stream leállítva (ok: ${reason}).`,
      verifiedExecution: true,
    });
    this.broadcast(this.engine.buildOverlaySnapshot());
    return this.getAdminStatus();
  }

  public regenerateOverlayToken(): string {
    const cfg = loadQuizConfig();
    cfg.overlayToken = crypto.randomBytes(18).toString('hex');
    saveQuizConfig(cfg);
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'quiz-studio',
      sourceAgentName: 'Kvíz Stúdió',
      message: 'Kvíz Overlay olvasási token újragenerálva.',
      verifiedExecution: true,
    });
    return cfg.overlayToken;
  }

  public verifyOverlayToken(token: string | undefined | null): boolean {
    if (!token || typeof token !== 'string') return false;
    const cfg = loadQuizConfig();
    const expected = Buffer.from(cfg.overlayToken, 'utf8');
    const actual = Buffer.from(token.trim(), 'utf8');
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  }

  public updateConfig(patch: Partial<QuizStudioConfig>): QuizStudioConfig {
    const cfg = loadQuizConfig();
    const next: QuizStudioConfig = {
      ...cfg,
      ...patch,
      overlayToken: cfg.overlayToken, // Never allow arbitrary token overwrite via patch
      rtmpUrlConfigured: cfg.rtmpUrlConfigured,
      rtmpKeyMasked: cfg.rtmpKeyMasked,
    };
    if (patch.powerUpPreset && POWERUP_PRESETS[patch.powerUpPreset] && !patch.powerUpRules) {
      next.powerUpRules = structuredClone(POWERUP_PRESETS[patch.powerUpPreset]);
    }
    next.retentionDays = Math.max(1, Math.min(365, Math.floor(next.retentionDays || 30)));
    next.questionsPerRound = Math.max(1, Math.min(12, Math.floor(next.questionsPerRound || 8)));
    saveQuizConfig(next);
    this.broadcast(this.engine.buildOverlaySnapshot());
    return next;
  }

  public getAdminStatus(): QuizAdminStatus {
    const cfg = loadQuizConfig();
    const rtmp = getQuizRtmpStatus();
    cfg.rtmpUrlConfigured = rtmp.rtmpUrlConfigured;
    cfg.rtmpKeyMasked = rtmp.rtmpKeyMasked;
    const stats = getQuizSeparatedStats();
    const prefetch = this.engine.getPrefetchInfo();
    const hostRamTotalMb = getHostRamTotalMb();

    return {
      enabled: this.isEnabled(),
      config: cfg,
      phase: this.engine.getPhase(),
      isDemo: this.engine.getIsDemo(),
      connected: this.connected,
      reconnectAttempt: this.reconnectAttempt,
      roundNumber: this.engine.getRoundNumber(),
      currentTopic: this.engine.getCurrentTopic(),
      questionIndex: this.engine.getQuestionIndex(),
      questionsPerRound: cfg.questionsPerRound,
      prefetchedTopic: prefetch.topic,
      prefetchedCount: prefetch.count,
      viewerCount: this.viewerCount,
      realStats: stats.realStats,
      demoStats: stats.demoStats,
      localBankCount: countLocalBankQuestions(),
      streamer: this.streamer.getTelemetry(),
      resourceEstimate: {
        moduleRamMb: 64,
        moduleCpuPct: 8,
        moduleDiskMb: 35,
        streamerExtraRamMb: 420,
        hostRamTotalMb,
        recommendMinRamMb: 4096,
        lowRamPiWarning: hostRamTotalMb <= 2200,
      },
      overlay: this.engine.buildOverlaySnapshot(),
      recentEvents: listQuizEventLog(50),
      bannedUsers: listBannedViewers(),
      activePowerUps: this.engine.getActivePowerUps(),
      routerStatus: {
        lastModel: this.lastModel || getState().settings.ollamaModel || null,
        lastProvider: this.lastProvider || getState().settings.primaryProvider || null,
        lastSource: this.lastSource,
        lastError: this.lastAiError,
      },
    };
  }
}

export const quizStudioManager = new QuizStudioManager();
