import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  QuizActivePowerUp,
  QuizEventLogEntry,
  QuizGiftEvent,
  QuizQuestion,
  QuizQuestionType,
  QuizStudioConfig,
  QuizViewerRecord,
} from '../../shared/types';
import { runPlatformMigrations, type PlatformMigrationDef } from '../platform/migrations';
import {
  BUILTIN_HUNGARIAN_QUESTIONS,
  createDefaultQuizConfig,
  isAllowedTikTokAvatarUrl,
} from './defaultBank';

export function getQuizDbPath(): string {
  const custom = process.env.NOVASWARM_QUIZ_DB_PATH?.trim();
  if (custom) return custom;
  const dataDir = process.env.NOVASWARM_DATA_DIR?.trim() || process.cwd();
  return path.join(dataDir, 'quiz-studio.sqlite');
}

const QUIZ_MIGRATIONS: PlatformMigrationDef[] = [
  {
    version: 1001,
    name: 'quiz_studio_core_tables',
    sql: `
      CREATE TABLE IF NOT EXISTS quiz_state_kv (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS quiz_questions (
        id TEXT PRIMARY KEY,
        topic TEXT NOT NULL,
        type TEXT NOT NULL,
        text TEXT NOT NULL,
        options_json TEXT NOT NULL,
        correct_answer TEXT NOT NULL,
        explanation TEXT,
        difficulty TEXT NOT NULL DEFAULT 'medium',
        source TEXT NOT NULL DEFAULT 'local_bank',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_quiz_questions_topic ON quiz_questions(topic);

      CREATE TABLE IF NOT EXISTS quiz_viewers (
        user_id TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        username TEXT NOT NULL,
        display_name TEXT NOT NULL,
        avatar_url TEXT,
        score INTEGER NOT NULL DEFAULT 0,
        correct_count INTEGER NOT NULL DEFAULT 0,
        answered_count INTEGER NOT NULL DEFAULT 0,
        total_gift_coins INTEGER NOT NULL DEFAULT 0,
        daily_gift_coins INTEGER NOT NULL DEFAULT 0,
        last_gift_day TEXT,
        banned INTEGER NOT NULL DEFAULT 0,
        last_seen_at TEXT NOT NULL,
        PRIMARY KEY (user_id, is_demo)
      );
      CREATE INDEX IF NOT EXISTS idx_quiz_viewers_score ON quiz_viewers(is_demo, score DESC);
      CREATE INDEX IF NOT EXISTS idx_quiz_viewers_donors ON quiz_viewers(is_demo, total_gift_coins DESC);

      CREATE TABLE IF NOT EXISTS quiz_gifts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        gift_id TEXT NOT NULL,
        gift_name TEXT NOT NULL,
        repeat_count INTEGER NOT NULL DEFAULT 1,
        streak_id TEXT,
        coins INTEGER NOT NULL DEFAULT 0,
        effect_applied TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_quiz_gifts_streak ON quiz_gifts(streak_id);
      CREATE INDEX IF NOT EXISTS idx_quiz_gifts_created ON quiz_gifts(created_at DESC);

      CREATE TABLE IF NOT EXISTS quiz_active_powerups (
        id TEXT PRIMARY KEY,
        rule_id TEXT NOT NULL,
        effect TEXT NOT NULL,
        label_hu TEXT NOT NULL,
        triggered_by TEXT NOT NULL,
        remaining_questions INTEGER,
        expires_at_ms INTEGER,
        activated_at_ms INTEGER NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS quiz_round_history (
        id TEXT PRIMARY KEY,
        round_number INTEGER NOT NULL,
        topic TEXT NOT NULL,
        source TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        top_winner TEXT,
        questions_count INTEGER NOT NULL DEFAULT 8,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS quiz_events (
        id TEXT PRIMARY KEY,
        level TEXT NOT NULL,
        category TEXT NOT NULL,
        message TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_quiz_events_created ON quiz_events(created_at DESC);
    `,
  },
];

let cachedDb: DatabaseSync | null = null;
let cachedDbPath: string | null = null;

export function closeQuizDb(): void {
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore
    }
    cachedDb = null;
    cachedDbPath = null;
  }
}

export function getQuizDb(): DatabaseSync {
  const target = getQuizDbPath();
  if (cachedDb && cachedDbPath === target) return cachedDb;
  closeQuizDb();

  runPlatformMigrations({
    customDbPath: target,
    extraMigrations: QUIZ_MIGRATIONS,
    dryRun: false,
  });

  const db = new DatabaseSync(target);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 3000;');
  db.exec('PRAGMA foreign_keys = ON;');

  // Seed built-in Hungarian question bank once if empty
  const cntRow = db.prepare('SELECT COUNT(*) as c FROM quiz_questions').get() as { c: number };
  if ((cntRow?.c ?? 0) === 0) {
    const ins = db.prepare(`
      INSERT OR IGNORE INTO quiz_questions
      (id, topic, type, text, options_json, correct_answer, explanation, difficulty, source, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    for (let i = 0; i < BUILTIN_HUNGARIAN_QUESTIONS.length; i++) {
      const q = BUILTIN_HUNGARIAN_QUESTIONS[i];
      ins.run(
        `bank-${i + 1}`,
        q.topic,
        q.type,
        q.text,
        JSON.stringify(q.options),
        q.correctAnswer,
        q.explanation || null,
        q.difficulty,
        q.source,
        now
      );
    }
  }

  cachedDb = db;
  cachedDbPath = target;
  return db;
}

export function loadQuizConfig(): QuizStudioConfig {
  const db = getQuizDb();
  const row = db.prepare('SELECT value_json FROM quiz_state_kv WHERE key = ?').get('config') as
    | { value_json: string }
    | undefined;
  const defaults = createDefaultQuizConfig();
  if (!row) {
    saveQuizConfig(defaults);
    return defaults;
  }
  try {
    const parsed = JSON.parse(row.value_json) as Partial<QuizStudioConfig>;
    return {
      ...defaults,
      ...parsed,
      overlayToken:
        typeof parsed.overlayToken === 'string' && parsed.overlayToken.length >= 16
          ? parsed.overlayToken
          : defaults.overlayToken,
      powerUpRules: Array.isArray(parsed.powerUpRules) ? parsed.powerUpRules : defaults.powerUpRules,
      topics: Array.isArray(parsed.topics) && parsed.topics.length > 0 ? parsed.topics : defaults.topics,
    };
  } catch {
    return defaults;
  }
}

export function saveQuizConfig(config: QuizStudioConfig): void {
  const db = getQuizDb();
  db.prepare(`
    INSERT INTO quiz_state_kv (key, value_json, updated_at)
    VALUES ('config', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
  `).run(JSON.stringify(config), new Date().toISOString());
}

export function listQuizQuestions(topic?: string, limit = 100): QuizQuestion[] {
  const db = getQuizDb();
  const rows = topic
    ? (db
        .prepare('SELECT * FROM quiz_questions WHERE topic = ? ORDER BY created_at DESC LIMIT ?')
        .all(topic, limit) as Array<Record<string, unknown>>)
    : (db
        .prepare('SELECT * FROM quiz_questions ORDER BY created_at DESC LIMIT ?')
        .all(limit) as Array<Record<string, unknown>>);
  return rows.map((r) => ({
    id: String(r.id),
    topic: String(r.topic),
    type: String(r.type) as QuizQuestionType,
    text: String(r.text),
    options: JSON.parse(String(r.options_json || '[]')) as string[],
    correctAnswer: String(r.correct_answer),
    explanation: r.explanation ? String(r.explanation) : undefined,
    difficulty: (String(r.difficulty || 'medium') as 'easy' | 'medium' | 'hard'),
    source: (String(r.source || 'local_bank') as 'ai' | 'local_bank' | 'manual'),
    createdAt: String(r.created_at),
  }));
}

export function countLocalBankQuestions(): number {
  const db = getQuizDb();
  const row = db.prepare('SELECT COUNT(*) as c FROM quiz_questions').get() as { c: number };
  return row?.c ?? 0;
}

export function insertQuizQuestions(questions: QuizQuestion[]): number {
  const db = getQuizDb();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO quiz_questions
    (id, topic, type, text, options_json, correct_answer, explanation, difficulty, source, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  let inserted = 0;
  for (const q of questions) {
    const res = stmt.run(
      q.id || `q-${crypto.randomUUID().slice(0, 10)}`,
      q.topic,
      q.type,
      q.text,
      JSON.stringify(q.options || []),
      q.correctAnswer,
      q.explanation || null,
      q.difficulty || 'medium',
      q.source || 'manual',
      q.createdAt || new Date().toISOString()
    );
    if (res.changes > 0) inserted++;
  }
  return inserted;
}

export function upsertQuizViewer(input: {
  userId: string;
  username: string;
  displayName?: string;
  avatarUrl?: string | null;
  isDemo: boolean;
  scoreDelta?: number;
  correctDelta?: number;
  answeredDelta?: number;
  giftCoinsDelta?: number;
  todayIso?: string;
}): QuizViewerRecord {
  const db = getQuizDb();
  const isDemoInt = input.isDemo ? 1 : 0;
  const safeAvatar = isAllowedTikTokAvatarUrl(input.avatarUrl);
  const now = new Date().toISOString();
  const today = input.todayIso || now.slice(0, 10);

  const existing = db
    .prepare('SELECT * FROM quiz_viewers WHERE user_id = ? AND is_demo = ?')
    .get(input.userId, isDemoInt) as Record<string, unknown> | undefined;

  if (!existing) {
    const score = Math.max(0, input.scoreDelta ?? 0);
    const correct = Math.max(0, input.correctDelta ?? 0);
    const answered = Math.max(0, input.answeredDelta ?? 0);
    const coins = Math.max(0, input.giftCoinsDelta ?? 0);
    db.prepare(`
      INSERT INTO quiz_viewers
      (user_id, is_demo, username, display_name, avatar_url, score, correct_count, answered_count, total_gift_coins, daily_gift_coins, last_gift_day, banned, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      input.userId,
      isDemoInt,
      input.username.slice(0, 64),
      (input.displayName || input.username).slice(0, 64),
      safeAvatar,
      score,
      correct,
      answered,
      coins,
      coins,
      coins > 0 ? today : null,
      now
    );
    return {
      userId: input.userId,
      username: input.username.slice(0, 64),
      displayName: (input.displayName || input.username).slice(0, 64),
      avatarUrl: safeAvatar,
      score,
      correctCount: correct,
      answeredCount: answered,
      totalGiftCoins: coins,
      dailyGiftCoins: coins,
      lastGiftDay: coins > 0 ? today : null,
      banned: false,
      isDemo: input.isDemo,
      lastSeenAt: now,
    };
  }

  const prevDay = existing.last_gift_day ? String(existing.last_gift_day) : null;
  const giftDelta = Math.max(0, input.giftCoinsDelta ?? 0);
  const nextDaily = giftDelta > 0
    ? (prevDay === today ? Number(existing.daily_gift_coins || 0) + giftDelta : giftDelta)
    : (prevDay === today ? Number(existing.daily_gift_coins || 0) : 0);
  const nextTotalCoins = Number(existing.total_gift_coins || 0) + giftDelta;
  const nextScore = Math.max(0, Number(existing.score || 0) + (input.scoreDelta ?? 0));
  const nextCorrect = Math.max(0, Number(existing.correct_count || 0) + (input.correctDelta ?? 0));
  const nextAnswered = Math.max(0, Number(existing.answered_count || 0) + (input.answeredDelta ?? 0));
  const nextAvatar = safeAvatar ?? (existing.avatar_url ? String(existing.avatar_url) : null);
  const nextGiftDay = giftDelta > 0 ? today : prevDay;

  db.prepare(`
    UPDATE quiz_viewers
    SET username = ?, display_name = ?, avatar_url = ?, score = ?, correct_count = ?, answered_count = ?,
        total_gift_coins = ?, daily_gift_coins = ?, last_gift_day = ?, last_seen_at = ?
    WHERE user_id = ? AND is_demo = ?
  `).run(
    input.username.slice(0, 64),
    (input.displayName || input.username).slice(0, 64),
    nextAvatar,
    nextScore,
    nextCorrect,
    nextAnswered,
    nextTotalCoins,
    nextDaily,
    nextGiftDay,
    now,
    input.userId,
    isDemoInt
  );

  return {
    userId: input.userId,
    username: input.username.slice(0, 64),
    displayName: (input.displayName || input.username).slice(0, 64),
    avatarUrl: nextAvatar,
    score: nextScore,
    correctCount: nextCorrect,
    answeredCount: nextAnswered,
    totalGiftCoins: nextTotalCoins,
    dailyGiftCoins: nextDaily,
    lastGiftDay: nextGiftDay,
    banned: Number(existing.banned || 0) === 1,
    isDemo: input.isDemo,
    lastSeenAt: now,
  };
}

export function getTopQuizPlayers(isDemo: boolean, limit = 5): QuizViewerRecord[] {
  const db = getQuizDb();
  const rows = db
    .prepare(
      'SELECT * FROM quiz_viewers WHERE is_demo = ? AND banned = 0 AND score > 0 ORDER BY score DESC, correct_count DESC LIMIT ?'
    )
    .all(isDemo ? 1 : 0, limit) as Array<Record<string, unknown>>;
  return rows.map(rowToViewer);
}

export function getTopQuizDonors(
  isDemo: boolean,
  scope: 'daily' | 'all_time',
  todayIso = new Date().toISOString().slice(0, 10),
  limit = 3
): QuizViewerRecord[] {
  const db = getQuizDb();
  const rows =
    scope === 'daily'
      ? (db
          .prepare(
            'SELECT * FROM quiz_viewers WHERE is_demo = ? AND banned = 0 AND last_gift_day = ? AND daily_gift_coins > 0 ORDER BY daily_gift_coins DESC LIMIT ?'
          )
          .all(isDemo ? 1 : 0, todayIso, limit) as Array<Record<string, unknown>>)
      : (db
          .prepare(
            'SELECT * FROM quiz_viewers WHERE is_demo = ? AND banned = 0 AND total_gift_coins > 0 ORDER BY total_gift_coins DESC LIMIT ?'
          )
          .all(isDemo ? 1 : 0, limit) as Array<Record<string, unknown>>);
  return rows.map(rowToViewer);
}

function rowToViewer(r: Record<string, unknown>): QuizViewerRecord {
  return {
    userId: String(r.user_id),
    username: String(r.username),
    displayName: String(r.display_name),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    score: Number(r.score || 0),
    correctCount: Number(r.correct_count || 0),
    answeredCount: Number(r.answered_count || 0),
    totalGiftCoins: Number(r.total_gift_coins || 0),
    dailyGiftCoins: Number(r.daily_gift_coins || 0),
    lastGiftDay: r.last_gift_day ? String(r.last_gift_day) : null,
    banned: Number(r.banned || 0) === 1,
    isDemo: Number(r.is_demo || 0) === 1,
    lastSeenAt: String(r.last_seen_at),
  };
}

export function setViewerBanned(usernameOrId: string, banned: boolean): number {
  const db = getQuizDb();
  const res = db
    .prepare('UPDATE quiz_viewers SET banned = ? WHERE user_id = ? OR LOWER(username) = LOWER(?)')
    .run(banned ? 1 : 0, usernameOrId, usernameOrId);
  return Number(res.changes || 0);
}

export function isViewerBanned(userId: string, username: string): boolean {
  const db = getQuizDb();
  const row = db
    .prepare('SELECT banned FROM quiz_viewers WHERE (user_id = ? OR LOWER(username) = LOWER(?)) AND banned = 1 LIMIT 1')
    .get(userId, username);
  return Boolean(row);
}

export function listBannedViewers(): string[] {
  const db = getQuizDb();
  const rows = db
    .prepare('SELECT DISTINCT username FROM quiz_viewers WHERE banned = 1 ORDER BY username ASC')
    .all() as Array<{ username: string }>;
  return rows.map((r) => r.username);
}

export function hasGiftStreakBeenProcessed(streakId: string): boolean {
  if (!streakId) return false;
  const db = getQuizDb();
  const row = db.prepare('SELECT id FROM quiz_gifts WHERE streak_id = ? LIMIT 1').get(streakId);
  return Boolean(row);
}

export function recordQuizGift(evt: QuizGiftEvent): void {
  const db = getQuizDb();
  db.prepare(`
    INSERT INTO quiz_gifts
    (id, user_id, username, gift_id, gift_name, repeat_count, streak_id, coins, effect_applied, is_demo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    evt.id,
    evt.userId,
    evt.username.slice(0, 64),
    evt.giftId,
    evt.giftName.slice(0, 64),
    evt.repeatCount,
    evt.streakId || null,
    evt.coins,
    evt.effectApplied || null,
    evt.isDemo ? 1 : 0,
    evt.createdAt
  );
}

export function persistActivePowerUps(powerUps: QuizActivePowerUp[], isDemo: boolean): void {
  const db = getQuizDb();
  db.prepare('DELETE FROM quiz_active_powerups WHERE is_demo = ?').run(isDemo ? 1 : 0);
  const stmt = db.prepare(`
    INSERT INTO quiz_active_powerups
    (id, rule_id, effect, label_hu, triggered_by, remaining_questions, expires_at_ms, activated_at_ms, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of powerUps) {
    stmt.run(
      p.id,
      p.ruleId,
      p.effect,
      p.labelHu,
      p.triggeredByUsername,
      p.remainingQuestions,
      p.expiresAtMs,
      p.activatedAtMs,
      isDemo ? 1 : 0
    );
  }
}

export function loadActivePowerUps(isDemo: boolean): QuizActivePowerUp[] {
  const db = getQuizDb();
  const rows = db
    .prepare('SELECT * FROM quiz_active_powerups WHERE is_demo = ? ORDER BY activated_at_ms ASC')
    .all(isDemo ? 1 : 0) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    ruleId: String(r.rule_id),
    effect: String(r.effect) as QuizActivePowerUp['effect'],
    labelHu: String(r.label_hu),
    triggeredByUsername: String(r.triggered_by),
    remainingQuestions: r.remaining_questions === null ? null : Number(r.remaining_questions),
    expiresAtMs: r.expires_at_ms === null ? null : Number(r.expires_at_ms),
    activatedAtMs: Number(r.activated_at_ms),
    isDemo: Number(r.is_demo || 0) === 1,
  }));
}

export function recordRoundHistory(params: {
  roundNumber: number;
  topic: string;
  source: string;
  isDemo: boolean;
  topWinner?: string | null;
  questionsCount: number;
}): void {
  const db = getQuizDb();
  db.prepare(`
    INSERT INTO quiz_round_history (id, round_number, topic, source, is_demo, top_winner, questions_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `rnd-${crypto.randomUUID().slice(0, 10)}`,
    params.roundNumber,
    params.topic,
    params.source,
    params.isDemo ? 1 : 0,
    params.topWinner || null,
    params.questionsCount,
    new Date().toISOString()
  );
}

export function appendQuizEventLog(entry: Omit<QuizEventLogEntry, 'id' | 'createdAt'>): QuizEventLogEntry {
  const db = getQuizDb();
  const full: QuizEventLogEntry = {
    id: `qe-${crypto.randomUUID().slice(0, 10)}`,
    level: entry.level,
    category: entry.category,
    message: entry.message.slice(0, 400),
    isDemo: entry.isDemo,
    createdAt: new Date().toISOString(),
  };
  db.prepare(`
    INSERT INTO quiz_events (id, level, category, message, is_demo, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(full.id, full.level, full.category, full.message, full.isDemo ? 1 : 0, full.createdAt);
  return full;
}

export function listQuizEventLog(limit = 60): QuizEventLogEntry[] {
  const db = getQuizDb();
  const rows = db
    .prepare('SELECT * FROM quiz_events ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    level: String(r.level) as QuizEventLogEntry['level'],
    category: String(r.category) as QuizEventLogEntry['category'],
    message: String(r.message),
    isDemo: Number(r.is_demo || 0) === 1,
    createdAt: String(r.created_at),
  }));
}

export function getQuizSeparatedStats(): {
  realStats: { players: number; gifts: number; totalCoins: number; rounds: number };
  demoStats: { players: number; gifts: number; totalCoins: number; rounds: number };
} {
  const db = getQuizDb();
  const read = (isDemoInt: number) => {
    const p = db.prepare('SELECT COUNT(*) as c FROM quiz_viewers WHERE is_demo = ?').get(isDemoInt) as { c: number };
    const g = db
      .prepare('SELECT COUNT(*) as c, COALESCE(SUM(coins), 0) as s FROM quiz_gifts WHERE is_demo = ?')
      .get(isDemoInt) as { c: number; s: number };
    const r = db.prepare('SELECT COUNT(*) as c FROM quiz_round_history WHERE is_demo = ?').get(isDemoInt) as { c: number };
    return {
      players: Number(p?.c ?? 0),
      gifts: Number(g?.c ?? 0),
      totalCoins: Number(g?.s ?? 0),
      rounds: Number(r?.c ?? 0),
    };
  };
  return { realStats: read(0), demoStats: read(1) };
}

/** GDPR / Privacy: forget a single viewer everywhere in Quiz Studio DB */
export function forgetQuizViewer(userIdOrUsername: string): { deletedViewers: number; deletedGifts: number } {
  const db = getQuizDb();
  const clean = userIdOrUsername.trim();
  if (!clean) return { deletedViewers: 0, deletedGifts: 0 };
  const vRes = db
    .prepare('DELETE FROM quiz_viewers WHERE user_id = ? OR LOWER(username) = LOWER(?)')
    .run(clean, clean);
  const gRes = db
    .prepare('DELETE FROM quiz_gifts WHERE user_id = ? OR LOWER(username) = LOWER(?)')
    .run(clean, clean);
  appendQuizEventLog({
    level: 'info',
    category: 'privacy',
    message: 'Felhasználói adat elfelejtve a kvíz adatbázisból.',
    isDemo: false,
  });
  return { deletedViewers: Number(vRes.changes || 0), deletedGifts: Number(gRes.changes || 0) };
}

/** Privacy: prune old viewer, gift, event and round records beyond retentionDays (default 30) */
export function pruneQuizRetention(retentionDays = 30, nowMs = Date.now()): {
  prunedViewers: number;
  prunedGifts: number;
  prunedEvents: number;
} {
  const db = getQuizDb();
  const days = Math.max(1, Math.min(365, Math.floor(retentionDays)));
  const cutoffIso = new Date(nowMs - days * 86_400_000).toISOString();
  const pv = db.prepare('DELETE FROM quiz_viewers WHERE last_seen_at < ?').run(cutoffIso);
  const pg = db.prepare('DELETE FROM quiz_gifts WHERE created_at < ?').run(cutoffIso);
  const pe = db.prepare('DELETE FROM quiz_events WHERE created_at < ?').run(cutoffIso);
  return {
    prunedViewers: Number(pv.changes || 0),
    prunedGifts: Number(pg.changes || 0),
    prunedEvents: Number(pe.changes || 0),
  };
}
