import crypto from 'node:crypto';
import type {
  QuizActivePowerUp,
  QuizOverlaySnapshot,
  QuizPowerUpEffect,
  QuizPowerUpRule,
  QuizQuestion,
  QuizStatePhase,
  QuizStudioConfig,
} from '../../shared/types';
import { containsProfanity, isAllowedTikTokAvatarUrl } from './defaultBank';
import {
  appendQuizEventLog,
  getTopQuizDonors,
  getTopQuizPlayers,
  hasGiftStreakBeenProcessed,
  isViewerBanned,
  loadActivePowerUps,
  loadQuizConfig,
  persistActivePowerUps,
  recordQuizGift,
  recordRoundHistory,
  upsertQuizViewer,
} from './db';

/** Normalize Hungarian diacritics (á é í ó ö ő ú ü ű) and punctuation for fair answer matching */
export function normalizeHungarianText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[őö]/g, 'o')
    .replace(/[űü]/g, 'u')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function similarityRatio(a: string, b: string): number {
  const na = normalizeHungarianText(a);
  const nb = normalizeHungarianText(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const dist = levenshteinDistance(na, nb);
  return 1 - dist / Math.max(na.length, nb.length);
}

export function evaluateQuizAnswer(question: QuizQuestion, rawAnswer: string): {
  isValidFormat: boolean;
  isCorrect: boolean;
  similarity: number;
} {
  const cleaned = String(rawAnswer || '').trim().slice(0, 120);
  if (!cleaned) return { isValidFormat: false, isCorrect: false, similarity: 0 };

  const norm = normalizeHungarianText(cleaned);

  if (question.type === 'multiple_choice') {
    const canonicalLetter = question.correctAnswer.trim().toUpperCase();
    const letterIdx = ['A', 'B', 'C', 'D'].indexOf(canonicalLetter);
    const letterMatch = norm.match(/^([abcd])(?:\s|[).]|$)/i);
    if (letterMatch) {
      return {
        isValidFormat: true,
        isCorrect: letterMatch[1].toUpperCase() === canonicalLetter,
        similarity: letterMatch[1].toUpperCase() === canonicalLetter ? 1 : 0,
      };
    }
    // Accept numeric 1-4 as A-D
    const numMatch = norm.match(/^([1234])$/);
    if (numMatch) {
      const picked = ['A', 'B', 'C', 'D'][Number(numMatch[1]) - 1];
      return { isValidFormat: true, isCorrect: picked === canonicalLetter, similarity: picked === canonicalLetter ? 1 : 0 };
    }
    // Allow matching the option text directly (≥80% similarity)
    if (letterIdx >= 0 && question.options[letterIdx]) {
      const sim = similarityRatio(cleaned, question.options[letterIdx]);
      if (sim >= 0.8) {
        return { isValidFormat: true, isCorrect: true, similarity: sim };
      }
    }
    return { isValidFormat: true, isCorrect: false, similarity: 0 };
  }

  if (question.type === 'true_false') {
    const isTrueGuess = /^(igaz|true|i|igen|1)$/i.test(norm);
    const isFalseGuess = /^(hamis|false|h|nem|0|2)$/i.test(norm);
    if (!isTrueGuess && !isFalseGuess) {
      return { isValidFormat: false, isCorrect: false, similarity: 0 };
    }
    const correctIsTrue = normalizeHungarianText(question.correctAnswer) === 'igaz';
    const isCorrect = (isTrueGuess && correctIsTrue) || (isFalseGuess && !correctIsTrue);
    return { isValidFormat: true, isCorrect, similarity: isCorrect ? 1 : 0 };
  }

  // fill_in: Hungarian diacritics-insensitive + Levenshtein ≥ 80%
  const sim = similarityRatio(cleaned, question.correctAnswer);
  return {
    isValidFormat: true,
    isCorrect: sim >= 0.8,
    similarity: Number(sim.toFixed(3)),
  };
}

export function computeQuestionScore(params: {
  remainingSec: number;
  totalDurationSec: number;
  multiplier: 1 | 2 | 3;
}): number {
  const base = 100;
  const ratio = Math.max(0, Math.min(1, params.remainingSec / Math.max(1, params.totalDurationSec)));
  const speedBonus = Math.round(ratio * 50);
  return (base + speedBonus) * params.multiplier;
}

export interface QuizEngineClock {
  nowMs: () => number;
}

export interface QuizEngineCallbacks {
  onPhaseChange?: (phase: QuizStatePhase, snapshot: QuizOverlaySnapshot) => void;
  onSnapshot?: (snapshot: QuizOverlaySnapshot) => void;
  onRequestQuestions?: (topic: string, count: number) => Promise<QuizQuestion[]>;
  onRoundComplete?: (roundNumber: number, topic: string) => void;
}

export interface ChatInputEvent {
  userId: string;
  username: string;
  displayName?: string;
  avatarUrl?: string | null;
  comment: string;
  isDemo?: boolean;
}

export interface GiftInputEvent {
  userId: string;
  username: string;
  displayName?: string;
  avatarUrl?: string | null;
  giftId: string;
  giftName: string;
  repeatCount: number;
  repeatEnd?: boolean;
  streakId?: string;
  coins: number;
  isDemo?: boolean;
}

export class QuizEngine {
  private clock: QuizEngineClock;
  private callbacks: QuizEngineCallbacks;
  private phase: QuizStatePhase = 'IDLE';
  private previousPhaseBeforePause: QuizStatePhase = 'IDLE';
  private isDemo = true;
  private roundNumber = 0;
  private currentTopic = 'Földrajz';
  private questions: QuizQuestion[] = [];
  private questionIndex = 0;
  private hiddenOptions: string[] = [];
  private phaseEndsAtMs = 0;
  private answeredUsersCurrentQuestion = new Set<string>();
  private lastAnswerAttemptByUser = new Map<string, number>();
  private topicVoteOptions: Array<{ slot: number; name: string; votes: number }> = [];
  private votedUsersCurrentTopic = new Set<string>();
  private activePowerUps: QuizActivePowerUp[] = [];
  private lastToast: QuizOverlaySnapshot['lastToast'] = null;
  private processedGiftStreaksMem = new Set<string>();
  private prefetchedTopic: string | null = null;
  private prefetchedQuestions: QuizQuestion[] = [];
  private forcedNextTopic: string | null = null;
  private pausedRemainingMs = 0;

  constructor(options?: { clock?: QuizEngineClock; callbacks?: QuizEngineCallbacks }) {
    this.clock = options?.clock ?? { nowMs: () => Date.now() };
    this.callbacks = options?.callbacks ?? {};
    this.activePowerUps = loadActivePowerUps(this.isDemo);
    this.pruneExpiredPowerUps();
  }

  public getPhase(): QuizStatePhase {
    return this.phase;
  }

  public getIsDemo(): boolean {
    return this.isDemo;
  }

  public getRoundNumber(): number {
    return this.roundNumber;
  }

  public getCurrentTopic(): string {
    return this.currentTopic;
  }

  public getQuestionIndex(): number {
    return this.questionIndex;
  }

  public getPrefetchInfo(): { topic: string | null; count: number } {
    return { topic: this.prefetchedTopic, count: this.prefetchedQuestions.length };
  }

  public setPrefetchedQuestions(topic: string, questions: QuizQuestion[]): void {
    this.prefetchedTopic = topic;
    this.prefetchedQuestions = questions;
  }

  public getActivePowerUps(): QuizActivePowerUp[] {
    this.pruneExpiredPowerUps();
    return [...this.activePowerUps];
  }

  public getActiveMultiplier(): 1 | 2 | 3 {
    this.pruneExpiredPowerUps();
    let best: 1 | 2 | 3 = 1;
    for (const p of this.activePowerUps) {
      if (p.effect === 'multiplier_3x') best = 3;
      else if (p.effect === 'multiplier_2x' && best < 2) best = 2;
    }
    return best;
  }

  private pruneExpiredPowerUps(): void {
    const now = this.clock.nowMs();
    const before = this.activePowerUps.length;
    this.activePowerUps = this.activePowerUps.filter((p) => {
      if (p.expiresAtMs !== null && p.expiresAtMs <= now) return false;
      if (p.remainingQuestions !== null && p.remainingQuestions <= 0) return false;
      return true;
    });
    if (this.activePowerUps.length !== before) {
      persistActivePowerUps(this.activePowerUps, this.isDemo);
    }
  }

  private decrementQuestionPowerUps(): void {
    for (const p of this.activePowerUps) {
      if (p.remainingQuestions !== null) {
        p.remainingQuestions = Math.max(0, p.remainingQuestions - 1);
      }
    }
    this.pruneExpiredPowerUps();
    persistActivePowerUps(this.activePowerUps, this.isDemo);
  }

  private setPhase(next: QuizStatePhase, durationSec = 0): void {
    const prev = this.phase;
    this.phase = next;
    this.phaseEndsAtMs = durationSec > 0 ? this.clock.nowMs() + durationSec * 1000 : 0;
    if (prev !== next) {
      appendQuizEventLog({
        level: 'info',
        category: 'state',
        message: `Állapotváltás: ${prev} → ${next} (téma: ${this.currentTopic})`,
        isDemo: this.isDemo,
      });
    }
    const snap = this.buildOverlaySnapshot();
    this.callbacks.onPhaseChange?.(next, snap);
    this.callbacks.onSnapshot?.(snap);
  }

  public start(options: { isDemo: boolean; initialTopic?: string; questions?: QuizQuestion[] }): void {
    const config = loadQuizConfig();
    this.isDemo = options.isDemo;
    this.activePowerUps = loadActivePowerUps(this.isDemo);
    this.pruneExpiredPowerUps();
    this.roundNumber = Math.max(1, this.roundNumber + 1);
    const enabledTopics = config.topics.filter((t) => t.enabled);
    this.currentTopic =
      options.initialTopic || enabledTopics[0]?.name || 'Földrajz';
    this.questionIndex = 0;
    this.hiddenOptions = [];
    this.answeredUsersCurrentQuestion.clear();
    this.setPhase(this.isDemo ? 'DEMO' : 'CONNECTING', 1);

    if (options.questions && options.questions.length > 0) {
      this.questions = options.questions.slice(0, config.questionsPerRound);
      this.setPhase('ROUND_INTRO', config.roundIntroDurationSec);
    }
  }

  public beginRoundWithQuestions(topic: string, questions: QuizQuestion[]): void {
    const config = loadQuizConfig();
    this.currentTopic = topic;
    this.questions = questions.slice(0, config.questionsPerRound);
    this.questionIndex = 0;
    this.hiddenOptions = [];
    this.answeredUsersCurrentQuestion.clear();
    this.setPhase('ROUND_INTRO', config.roundIntroDurationSec);
  }

  public stop(): void {
    this.questions = [];
    this.questionIndex = 0;
    this.hiddenOptions = [];
    this.answeredUsersCurrentQuestion.clear();
    this.votedUsersCurrentTopic.clear();
    this.topicVoteOptions = [];
    this.setPhase('IDLE', 0);
  }

  public togglePause(): QuizStatePhase {
    if (this.phase === 'IDLE') return 'IDLE';
    if (this.phase === 'PAUSED') {
      const remSec = Math.max(1, Math.ceil(this.pausedRemainingMs / 1000));
      this.setPhase(this.previousPhaseBeforePause, remSec);
      return this.phase;
    }
    this.previousPhaseBeforePause = this.phase;
    this.pausedRemainingMs = Math.max(0, this.phaseEndsAtMs - this.clock.nowMs());
    this.setPhase('PAUSED', 0);
    return 'PAUSED';
  }

  public forceNextTopic(topic: string): void {
    const clean = topic.trim().slice(0, 64);
    if (!clean) return;
    this.forcedNextTopic = clean;
    this.setToast(`Következő téma kényszerítve: ${clean}`, 'info');
    if (this.phase === 'TOPIC_VOTE') {
      this.currentTopic = clean;
      this.forcedNextTopic = null;
      this.startNextRoundGeneration();
    }
  }

  public skipCurrentQuestion(): void {
    if (this.phase !== 'QUESTION' && this.phase !== 'EVALUATE') return;
    const config = loadQuizConfig();
    this.setToast('Kérdés átugorva!', 'skip');
    this.hiddenOptions = [];
    this.answeredUsersCurrentQuestion.clear();
    this.decrementQuestionPowerUps();
    if (this.questionIndex + 1 < this.questions.length) {
      this.questionIndex += 1;
      this.setPhase('QUESTION', config.questionDurationSec);
    } else {
      this.finishRound();
    }
  }

  private finishRound(): void {
    const config = loadQuizConfig();
    const top = getTopQuizPlayers(this.isDemo, 1)[0];
    recordRoundHistory({
      roundNumber: this.roundNumber,
      topic: this.currentTopic,
      source: this.questions[0]?.source || 'local_bank',
      isDemo: this.isDemo,
      topWinner: top?.displayName || null,
      questionsCount: this.questions.length,
    });
    this.callbacks.onRoundComplete?.(this.roundNumber, this.currentTopic);
    this.setPhase('LEADERBOARD', config.leaderboardDurationSec);
  }

  private prepareTopicVote(): void {
    const config = loadQuizConfig();
    const enabled = config.topics.filter((t) => t.enabled);
    const pool = enabled.filter((t) => t.name !== this.currentTopic);
    const candidates = (pool.length >= 3 ? pool : enabled).slice(0, 4);
    this.votedUsersCurrentTopic.clear();
    this.topicVoteOptions = candidates.map((t, idx) => ({
      slot: idx + 1,
      name: t.name,
      votes: 0,
    }));
    this.setPhase('TOPIC_VOTE', config.topicVoteDurationSec);
  }

  public pickWinningTopic(): string {
    if (this.forcedNextTopic) {
      const t = this.forcedNextTopic;
      this.forcedNextTopic = null;
      return t;
    }
    if (this.topicVoteOptions.length === 0) return this.currentTopic;
    // Deterministic tie-break: highest votes, then lowest slot number
    const sorted = [...this.topicVoteOptions].sort((a, b) => {
      if (b.votes !== a.votes) return b.votes - a.votes;
      return a.slot - b.slot;
    });
    return sorted[0].name;
  }

  private startNextRoundGeneration(): void {
    const config = loadQuizConfig();
    this.roundNumber += 1;
    if (this.prefetchedTopic === this.currentTopic && this.prefetchedQuestions.length > 0) {
      const pack = this.prefetchedQuestions.slice(0, config.questionsPerRound);
      this.prefetchedTopic = null;
      this.prefetchedQuestions = [];
      this.beginRoundWithQuestions(this.currentTopic, pack);
      return;
    }
    this.setPhase('GENERATING', 12);
    if (this.callbacks.onRequestQuestions) {
      void this.callbacks
        .onRequestQuestions(this.currentTopic, config.questionsPerRound)
        .then((pack) => {
          if (this.phase === 'GENERATING' && pack.length > 0) {
            this.beginRoundWithQuestions(this.currentTopic, pack);
          }
        })
        .catch(() => {
          // Stay safe; fallback generator resolves internally
        });
    }
  }

  /** Advance state machine using fake or real clock */
  public tick(): QuizStatePhase {
    this.pruneExpiredPowerUps();
    if (this.phase === 'IDLE' || this.phase === 'PAUSED') return this.phase;
    const now = this.clock.nowMs();
    if (this.phaseEndsAtMs > 0 && now < this.phaseEndsAtMs) {
      return this.phase;
    }

    const config = loadQuizConfig();
    switch (this.phase) {
      case 'CONNECTING':
      case 'DEMO':
        if (this.questions.length > 0) {
          this.setPhase('ROUND_INTRO', config.roundIntroDurationSec);
        } else {
          this.startNextRoundGeneration();
        }
        break;
      case 'ROUND_INTRO':
        this.hiddenOptions = [];
        this.answeredUsersCurrentQuestion.clear();
        if (this.questions.length > 0) {
          this.setPhase('QUESTION', config.questionDurationSec);
        } else {
          this.startNextRoundGeneration();
        }
        break;
      case 'QUESTION':
        this.setPhase('EVALUATE', config.evaluateDurationSec);
        break;
      case 'EVALUATE':
        this.hiddenOptions = [];
        this.answeredUsersCurrentQuestion.clear();
        this.decrementQuestionPowerUps();
        if (this.questionIndex + 1 < this.questions.length) {
          this.questionIndex += 1;
          this.setPhase('QUESTION', config.questionDurationSec);
        } else {
          this.finishRound();
        }
        break;
      case 'LEADERBOARD':
        this.prepareTopicVote();
        break;
      case 'TOPIC_VOTE':
        this.currentTopic = this.pickWinningTopic();
        this.startNextRoundGeneration();
        break;
      case 'GENERATING':
        // Wait for async generator callback unless caller provides questions
        break;
    }
    return this.phase;
  }

  public handleChatMessage(evt: ChatInputEvent): {
    accepted: boolean;
    reason?: string;
    pointsAwarded?: number;
    votedSlot?: number;
  } {
    const isDemo = evt.isDemo ?? this.isDemo;
    const comment = String(evt.comment || '').trim().slice(0, 140);
    if (!comment) return { accepted: false, reason: 'empty' };

    if (isViewerBanned(evt.userId, evt.username)) {
      return { accepted: false, reason: 'banned' };
    }
    if (containsProfanity(comment)) {
      appendQuizEventLog({
        level: 'warn',
        category: 'moderation',
        message: 'Szitkozódás szűrve a chatből.',
        isDemo,
      });
      return { accepted: false, reason: 'profanity' };
    }

    // Per-player rate limit (min 1.2s between processed messages)
    const now = this.clock.nowMs();
    const lastTs = this.lastAnswerAttemptByUser.get(evt.userId) ?? 0;
    if (now - lastTs < 1200) {
      return { accepted: false, reason: 'rate_limited' };
    }
    this.lastAnswerAttemptByUser.set(evt.userId, now);

    // Strictly numeric topic vote (1–4)
    if (this.phase === 'TOPIC_VOTE') {
      const m = comment.match(/^([1-4])$/);
      if (!m) return { accepted: false, reason: 'vote_not_numeric' };
      const slot = Number(m[1]);
      if (this.votedUsersCurrentTopic.has(evt.userId)) {
        return { accepted: false, reason: 'already_voted' };
      }
      const option = this.topicVoteOptions.find((o) => o.slot === slot);
      if (!option) return { accepted: false, reason: 'invalid_slot' };
      option.votes += 1;
      this.votedUsersCurrentTopic.add(evt.userId);
      upsertQuizViewer({
        userId: evt.userId,
        username: evt.username,
        displayName: evt.displayName,
        avatarUrl: evt.avatarUrl,
        isDemo,
      });
      this.callbacks.onSnapshot?.(this.buildOverlaySnapshot());
      return { accepted: true, votedSlot: slot };
    }

    if (this.phase !== 'QUESTION') {
      return { accepted: false, reason: 'not_question_phase' };
    }

    const q = this.questions[this.questionIndex];
    if (!q) return { accepted: false, reason: 'no_question' };

    // Only the FIRST valid answer counts per player per question
    if (this.answeredUsersCurrentQuestion.has(evt.userId)) {
      return { accepted: false, reason: 'already_answered' };
    }

    const evalRes = evaluateQuizAnswer(q, comment);
    if (!evalRes.isValidFormat) {
      return { accepted: false, reason: 'invalid_format' };
    }

    this.answeredUsersCurrentQuestion.add(evt.userId);
    const config = loadQuizConfig();
    const remainingSec = Math.max(0, (this.phaseEndsAtMs - now) / 1000);
    const multiplier = this.getActiveMultiplier();
    const points = evalRes.isCorrect
      ? computeQuestionScore({
          remainingSec,
          totalDurationSec: config.questionDurationSec,
          multiplier,
        })
      : 0;

    upsertQuizViewer({
      userId: evt.userId,
      username: evt.username,
      displayName: evt.displayName,
      avatarUrl: evt.avatarUrl,
      isDemo,
      scoreDelta: points,
      correctDelta: evalRes.isCorrect ? 1 : 0,
      answeredDelta: 1,
    });

    if (evalRes.isCorrect) {
      this.setToast(`${evt.displayName || evt.username} +${points} pt (${multiplier}×)!`, 'correct');
    }
    this.callbacks.onSnapshot?.(this.buildOverlaySnapshot());
    return { accepted: true, pointsAwarded: points };
  }

  public handleGift(evt: GiftInputEvent): {
    accepted: boolean;
    deduped?: boolean;
    effectApplied?: QuizPowerUpEffect | null;
  } {
    const isDemo = evt.isDemo ?? this.isDemo;
    if (isViewerBanned(evt.userId, evt.username)) {
      return { accepted: false };
    }

    // Gift streak deduplication: ignore intermediate streak events, and never double-apply same streakId
    if (evt.repeatEnd === false) {
      return { accepted: false, deduped: true };
    }
    if (evt.streakId) {
      if (this.processedGiftStreaksMem.has(evt.streakId) || hasGiftStreakBeenProcessed(evt.streakId)) {
        return { accepted: false, deduped: true };
      }
      this.processedGiftStreaksMem.add(evt.streakId);
    }

    const config = loadQuizConfig();
    const matchedRule = this.matchPowerUpRule(config, evt.giftId, evt.giftName);
    const totalCoins = Math.max(0, Math.round(evt.coins * Math.max(1, evt.repeatCount)));
    const nowMs = this.clock.nowMs();
    const todayIso = new Date(nowMs).toISOString().slice(0, 10);

    let bonusPoints = 0;
    let effectApplied: QuizPowerUpEffect | null = null;

    if (matchedRule) {
      effectApplied = matchedRule.effect;
      bonusPoints = matchedRule.bonusPointsToSender;
      if (matchedRule.effect === 'fifty_fifty') {
        this.applyFiftyFifty();
        this.setToast(`50:50 aktiválva: ${evt.displayName || evt.username} (+${bonusPoints} pt)!`, 'powerup');
      } else if (matchedRule.effect === 'skip_bomb') {
        this.setToast(`Bomba ugrás: ${evt.displayName || evt.username}!`, 'skip');
        this.skipCurrentQuestion();
      } else {
        const pu: QuizActivePowerUp = {
          id: `pu-${crypto.randomUUID().slice(0, 8)}`,
          ruleId: matchedRule.id,
          effect: matchedRule.effect,
          labelHu: matchedRule.labelHu,
          triggeredByUsername: evt.displayName || evt.username,
          remainingQuestions: matchedRule.expiryMode === 'questions' ? matchedRule.expiryValue : null,
          expiresAtMs:
            matchedRule.expiryMode === 'seconds' ? nowMs + matchedRule.expiryValue * 1000 : null,
          activatedAtMs: nowMs,
          isDemo,
        };
        this.activePowerUps.push(pu);
        persistActivePowerUps(this.activePowerUps, isDemo);
        this.setToast(`${matchedRule.labelHu} — ${evt.displayName || evt.username}!`, 'powerup');
      }
    }

    upsertQuizViewer({
      userId: evt.userId,
      username: evt.username,
      displayName: evt.displayName,
      avatarUrl: evt.avatarUrl,
      isDemo,
      scoreDelta: bonusPoints,
      giftCoinsDelta: totalCoins,
      todayIso,
    });

    recordQuizGift({
      id: `gift-${crypto.randomUUID().slice(0, 10)}`,
      userId: evt.userId,
      username: evt.username,
      giftId: evt.giftId,
      giftName: evt.giftName,
      repeatCount: Math.max(1, evt.repeatCount),
      streakId: evt.streakId,
      coins: totalCoins,
      effectApplied,
      isDemo,
      createdAt: new Date(nowMs).toISOString(),
    });

    appendQuizEventLog({
      level: 'info',
      category: 'gift',
      message: `Ajándék: ${evt.username} → ${evt.giftName} ×${evt.repeatCount} (${totalCoins} érme)${effectApplied ? ` [${effectApplied}]` : ''}`,
      isDemo,
    });

    this.callbacks.onSnapshot?.(this.buildOverlaySnapshot());
    return { accepted: true, effectApplied };
  }

  private matchPowerUpRule(
    config: QuizStudioConfig,
    giftId: string,
    giftName: string
  ): QuizPowerUpRule | undefined {
    const cleanId = String(giftId || '').trim();
    const cleanName = String(giftName || '').trim().toLowerCase();
    return config.powerUpRules.find((r) => {
      if (!r.enabled) return false;
      if (cleanId && r.giftId && r.giftId === cleanId) return true;
      if (cleanName && r.giftName && cleanName.includes(r.giftName.toLowerCase())) return true;
      return false;
    });
  }

  private applyFiftyFifty(): void {
    const q = this.questions[this.questionIndex];
    if (!q || q.type !== 'multiple_choice' || q.options.length !== 4) return;
    const correctLetter = q.correctAnswer.trim().toUpperCase();
    const wrong = ['A', 'B', 'C', 'D'].filter((l) => l !== correctLetter);
    // Deterministic slice of first 2 wrong answers
    this.hiddenOptions = wrong.slice(0, 2);
  }

  private setToast(text: string, kind: 'powerup' | 'correct' | 'info' | 'skip'): void {
    this.lastToast = {
      id: `t-${crypto.randomUUID().slice(0, 8)}`,
      text: text.slice(0, 120),
      kind,
      atMs: this.clock.nowMs(),
    };
  }

  public buildOverlaySnapshot(): QuizOverlaySnapshot {
    const config = loadQuizConfig();
    const now = this.clock.nowMs();
    const todayIso = new Date(now).toISOString().slice(0, 10);
    const activeMult = this.getActiveMultiplier();
    const q = this.questions[this.questionIndex] || null;
    const revealAnswer = this.phase === 'EVALUATE';
    const topPlayersRaw = getTopQuizPlayers(this.isDemo, 5);
    const donorsDailyRaw = getTopQuizDonors(this.isDemo, 'daily', todayIso, 3);
    const donorsAllRaw = getTopQuizDonors(this.isDemo, 'all_time', todayIso, 3);

    return {
      phase: this.phase,
      isDemo: this.isDemo,
      roundNumber: this.roundNumber,
      topic: this.currentTopic,
      questionIndex: this.questionIndex,
      questionsPerRound: config.questionsPerRound,
      question: q
        ? {
            id: q.id,
            type: q.type,
            text: q.text,
            options: q.options,
            hiddenOptions: this.hiddenOptions,
            correctAnswer: revealAnswer ? q.correctAnswer : null,
            explanation: revealAnswer ? q.explanation || null : null,
          }
        : null,
      phaseEndsAtMs: this.phaseEndsAtMs,
      remainingSec: this.phaseEndsAtMs > 0 ? Math.max(0, Math.ceil((this.phaseEndsAtMs - now) / 1000)) : 0,
      activeMultiplier: activeMult,
      activePowerUps: this.activePowerUps.map((p) => ({
        effect: p.effect,
        labelHu: p.labelHu,
        triggeredByUsername: p.triggeredByUsername,
        remainingQuestions: p.remainingQuestions,
        remainingSec: p.expiresAtMs !== null ? Math.max(0, Math.ceil((p.expiresAtMs - now) / 1000)) : null,
      })),
      topPlayers: topPlayersRaw.map((v, idx) => ({
        rank: idx + 1,
        userId: v.userId,
        username: v.username,
        displayName: v.displayName,
        avatarUrl: isAllowedTikTokAvatarUrl(v.avatarUrl),
        score: v.score,
        correctCount: v.correctCount,
        multiplierBadge: activeMult > 1 ? `${activeMult}×` : null,
      })),
      topDonorsDaily: donorsDailyRaw.map((v, idx) => ({
        rank: idx + 1,
        username: v.username,
        displayName: v.displayName,
        avatarUrl: isAllowedTikTokAvatarUrl(v.avatarUrl),
        coins: v.dailyGiftCoins,
      })),
      topDonorsAllTime: donorsAllRaw.map((v, idx) => ({
        rank: idx + 1,
        username: v.username,
        displayName: v.displayName,
        avatarUrl: isAllowedTikTokAvatarUrl(v.avatarUrl),
        coins: v.totalGiftCoins,
      })),
      giftBonuses: config.powerUpRules
        .filter((r) => r.enabled)
        .slice(0, 4)
        .map((r) => ({
          giftName: r.giftName,
          labelHu: r.labelHu,
          effect: r.effect,
        })),
      topicVoteOptions: this.topicVoteOptions,
      lastToast: this.lastToast && now - this.lastToast.atMs < 7000 ? this.lastToast : null,
      quality: config.overlayQuality,
      resolution: config.overlayResolution,
      answerCountCurrentQuestion: this.answeredUsersCurrentQuestion.size,
      updatedAtMs: now,
    };
  }
}
