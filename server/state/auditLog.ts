import { type ApprovalRequest, type AuditLogEntry, type UnifiedMessage } from '../../shared/types';
import { novaBus } from './eventBus';
import { syncAuditEntryToWal, syncMessageToWal } from './sqliteWal';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getState, preserveInMemoryTestMode, updateState } from './statePersistence';
import { getAuditHmacKey, getAuditJsonlPath } from './vaultCrypto';

export function computeAuditHash(entry: AuditLogEntry, prevHash: string): string {
  const payload = `${prevHash}|${entry.id}|${entry.timestamp}|${entry.type}|${entry.sourceAgentId}|${entry.message}`;
  return crypto.createHmac('sha256', getAuditHmacKey()).update(payload).digest('hex');
}

export interface AuditJsonlAnchorRecord {
  kind: 'rotation_anchor';
  timestamp: string;
  anchorPrevHash: string;
  rotatedArchive?: string;
}

export interface AuditJsonlEntryRecord {
  kind: 'entry';
  jsonlPrevHash: string;
  jsonlHash: string;
  entry: AuditLogEntry;
}

export interface ParsedAuditJsonlLine {
  kind?: string;
  jsonlPrevHash?: string;
  jsonlHash?: string;
  anchorPrevHash?: string;
  entry?: AuditLogEntry;
}

export function readLastJsonlHash(jsonlPath: string): string {
  if (!fs.existsSync(jsonlPath)) return 'GENESIS';
  try {
    // Tail read only: the audit chain grows append-only, and reading the
    // whole file on every append made emergency-stop audit writes slow.
    const fd = fs.openSync(jsonlPath, 'r');
    let raw = '';
    try {
      const size = fs.fstatSync(fd).size;
      const tailBytes = Math.min(size, 256 * 1024);
      const buf = Buffer.alloc(tailBytes);
      fs.readSync(fd, buf, 0, tailBytes, size - tailBytes);
      raw = buf.toString('utf8');
      if (size > tailBytes) {
        const firstNewline = raw.indexOf('\n');
        raw = firstNewline >= 0 ? raw.slice(firstNewline + 1) : '';
      }
    } finally {
      fs.closeSync(fd);
    }
    raw = raw.trim();
    if (!raw) return 'GENESIS';
    const lines = raw.split('\n').filter((l) => l.trim().length > 0);
    for (let i = lines.length - 1; i >= 0; i--) {
      const parsed = JSON.parse(lines[i]) as ParsedAuditJsonlLine;
      if (parsed.kind === 'entry' && typeof parsed.jsonlHash === 'string') {
        return parsed.jsonlHash;
      }
      if (parsed.kind === 'rotation_anchor' && typeof parsed.anchorPrevHash === 'string') {
        return parsed.anchorPrevHash;
      }
    }
  } catch {
    // fallback if tail unreadable
  }
  return 'GENESIS';
}

export function appendAuditJsonlEntry(
  entry: AuditLogEntry,
  targetPath = getAuditJsonlPath()
): void {
  try {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const jsonlPrevHash = readLastJsonlHash(targetPath);
    const jsonlHash = computeAuditHash(entry, jsonlPrevHash);
    const record: AuditJsonlEntryRecord = {
      kind: 'entry',
      jsonlPrevHash,
      jsonlHash,
      entry,
    };
    fs.appendFileSync(targetPath, `${JSON.stringify(record)}\n`, {
      encoding: 'utf8',
      flag: 'a',
      mode: 0o600,
    });
  } catch {
    // non-fatal best effort if directory cannot be written
  }
}

export function verifyAuditJsonlChain(targetPath = getAuditJsonlPath()): {
  exists: boolean;
  valid: boolean;
  checkedEntries: number;
  brokenLines: number[];
  lastHash: string;
} {
  if (!fs.existsSync(targetPath)) {
    return { exists: false, valid: true, checkedEntries: 0, brokenLines: [], lastHash: 'GENESIS' };
  }
  const raw = fs.readFileSync(targetPath, 'utf8');
  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  let expectedPrev = 'GENESIS';
  let checkedEntries = 0;
  const brokenLines: number[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNo = idx + 1;
    try {
      const parsed = JSON.parse(lines[idx]) as ParsedAuditJsonlLine;
      if (parsed.kind === 'rotation_anchor' && typeof parsed.anchorPrevHash === 'string') {
        expectedPrev = parsed.anchorPrevHash;
        continue;
      }
      if (parsed.kind !== 'entry' || !parsed.entry || typeof parsed.jsonlHash !== 'string') {
        brokenLines.push(lineNo);
        continue;
      }
      checkedEntries += 1;
      if (parsed.jsonlPrevHash !== expectedPrev) {
        brokenLines.push(lineNo);
      }
      const recomputed = computeAuditHash(parsed.entry, expectedPrev);
      if (recomputed !== parsed.jsonlHash) {
        if (!brokenLines.includes(lineNo)) brokenLines.push(lineNo);
      }
      expectedPrev = parsed.jsonlHash;
    } catch {
      brokenLines.push(lineNo);
    }
  }

  return {
    exists: true,
    valid: brokenLines.length === 0,
    checkedEntries,
    brokenLines,
    lastHash: expectedPrev,
  };
}

export function rotateAuditJsonlLog(targetPath = getAuditJsonlPath()): {
  rotated: boolean;
  archivePath?: string;
  anchorPrevHash: string;
  error?: string;
} {
  if (!fs.existsSync(targetPath)) {
    return { rotated: false, anchorPrevHash: 'GENESIS' };
  }
  const verifyBefore = verifyAuditJsonlChain(targetPath);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath, '.jsonl');
  const archivePath = path.join(dir, `${base}.${stamp}.jsonl`);
  try {
    fs.renameSync(targetPath, archivePath);
    const anchor: AuditJsonlAnchorRecord = {
      kind: 'rotation_anchor',
      timestamp: new Date().toISOString(),
      anchorPrevHash: verifyBefore.lastHash,
      rotatedArchive: path.basename(archivePath),
    };
    fs.appendFileSync(targetPath, `${JSON.stringify(anchor)}\n`, {
      encoding: 'utf8',
      flag: 'a',
      mode: 0o600,
    });
    return { rotated: true, archivePath, anchorPrevHash: verifyBefore.lastHash };
  } catch (err) {
    return {
      rotated: false,
      anchorPrevHash: verifyBefore.lastHash,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function verifyAuditLogChain(): {
  valid: boolean;
  checkedEntries: number;
  brokenIds: string[];
} {
  const state = getState();
  const logs = state.auditLogs;
  const brokenIds: string[] = [];
  let expectedPrev = state.auditChainAnchor?.prevHash || 'GENESIS';
  let checkedEntries = 0;

  for (const log of logs) {
    if (!log.hash) continue; // Legacy pre-chain entries
    checkedEntries += 1;
    if (log.prevHash !== expectedPrev) {
      brokenIds.push(log.id);
    }
    const recomputed = computeAuditHash(log, expectedPrev);
    if (recomputed !== log.hash) {
      if (!brokenIds.includes(log.id)) brokenIds.push(log.id);
    }
    expectedPrev = log.hash;
  }

  return { valid: brokenIds.length === 0, checkedEntries, brokenIds };
}

export function appendAuditLog(
  entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'hash' | 'prevHash'>
): AuditLogEntry {
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  let full!: AuditLogEntry;

  updateState((s) => {
    const isPasswordless = !s.settings.webAuthEnabled;
    const tagPrefix = '[JELSZÓ NÉLKÜLI LAN MÓD]';
    const shouldTagMsg =
      isPasswordless &&
      (entry.type === 'security' ||
        entry.type === 'action' ||
        entry.type === 'terminal' ||
        entry.type === 'system') &&
      !entry.message.includes(tagPrefix);
    const finalMessage = shouldTagMsg ? `${entry.message} ${tagPrefix}` : entry.message;

    const lastChained = [...s.auditLogs].reverse().find((x) => Boolean(x.hash));
    const prevHash = lastChained?.hash || s.auditChainAnchor?.prevHash || 'GENESIS';
    const baseEntry: AuditLogEntry = {
      ...entry,
      message: finalMessage,
      passwordlessMode: isPasswordless || entry.passwordlessMode ? true : undefined,
      metadata: isPasswordless
        ? { ...(entry.metadata || {}), passwordlessMode: true }
        : entry.metadata,
      id,
      timestamp,
      prevHash,
    };
    baseEntry.hash = computeAuditHash(baseEntry, prevHash);
    full = baseEntry;

    s.auditLogs.push(full);
    const maxEntries = Math.max(100, s.settings.auditLogMaxEntries || 2000);
    // Sérthetetlen garancia (Append-only): Totális autonómia módban (és biztonsági bejegyzéseknél) nem törlünk / csonkítunk naplót.
    if (!s.settings.totalAutonomyEnabled && s.auditLogs.length > maxEntries) {
      let headCut = 0;
      const targetOverflow = s.auditLogs.length - maxEntries;
      while (headCut < targetOverflow && headCut < s.auditLogs.length) {
        if (s.auditLogs[headCut]?.type === 'security') break;
        headCut += 1;
      }
      if (headCut > 0) {
        const dropped = s.auditLogs.splice(0, headCut);
        const lastDroppedHash = [...dropped].reverse().find((d) => Boolean(d.hash))?.hash;
        if (lastDroppedHash) {
          s.auditChainAnchor = {
            prevHash: lastDroppedHash,
            prunedCount: (s.auditChainAnchor?.prunedCount || 0) + dropped.length,
          };
        }
      }
    }
  });

  if (
    !preserveInMemoryTestMode ||
    process.env.NOVASWARM_DATA_DIR ||
    process.env.NOVASWARM_AUDIT_JSONL_PATH
  ) {
    appendAuditJsonlEntry(full);
  }
  if (
    !preserveInMemoryTestMode ||
    process.env.NOVASWARM_DATA_DIR ||
    process.env.NOVASWARM_AUDIT_JSONL_PATH
  ) {
    syncAuditEntryToWal(full);
  }
  novaBus.emitEvent('audit:appended', { id: full.id, type: full.type, message: full.message });
  return full;
}

export function appendUnifiedMessage(
  msg: Omit<UnifiedMessage, 'id' | 'timestamp'>
): UnifiedMessage {
  const full: UnifiedMessage = {
    ...msg,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  };

  updateState((s) => {
    s.messages.push(full);
    s.lastActivityAt = full.timestamp;
    const thread = s.threads.find((t) => t.id === full.threadId);
    if (thread) {
      thread.updatedAt = full.timestamp;
    }
  });

  syncMessageToWal(full);
  novaBus.emitEvent('state:updated', { section: 'messages', timestamp: full.timestamp });
  return full;
}

/** M156: Retention cleanup across transient logs/history (head-only prune preserves audit hash chain anchor; blocked in Total Autonomy for strict append-only audit) */
export function pruneRetentionData(daysOverride?: number): {
  prunedLogs: number;
  prunedClipboard: number;
} {
  const days = Math.max(1, daysOverride ?? getState().settings.retentionDays ?? 90);
  const cutoffMs = Date.now() - days * 86_400_000;
  let prunedLogs = 0;
  let prunedClipboard = 0;

  updateState((s) => {
    if (!s.settings.totalAutonomyEnabled) {
      let headCutIdx = 0;
      while (headCutIdx < s.auditLogs.length) {
        const item = s.auditLogs[headCutIdx];
        if (item.type === 'security' || Date.parse(item.timestamp) >= cutoffMs) {
          break;
        }
        headCutIdx++;
      }
      if (headCutIdx > 0) {
        const dropped = s.auditLogs.splice(0, headCutIdx);
        prunedLogs = dropped.length;
        const lastDroppedHash = [...dropped].reverse().find((d) => Boolean(d.hash))?.hash;
        if (lastDroppedHash) {
          s.auditChainAnchor = {
            prevHash: lastDroppedHash,
            prunedCount: (s.auditChainAnchor?.prunedCount || 0) + dropped.length,
          };
        }
      }
    }

    const beforeC = s.clipboardHistory.length;
    s.clipboardHistory = s.clipboardHistory.filter((c) => Date.parse(c.createdAt) >= cutoffMs);
    prunedClipboard = beforeC - s.clipboardHistory.length;
  });

  return { prunedLogs, prunedClipboard };
}

export function createApprovalRequest(
  req: Omit<ApprovalRequest, 'id' | 'status' | 'createdAt' | 'expiresAt'>
): ApprovalRequest {
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString(); // M21: 15-minute auto-expiry
  const full: ApprovalRequest = {
    ...req,
    id: crypto.randomUUID(),
    status: 'pending',
    createdAt,
    expiresAt,
  };
  updateState((s) => {
    s.approvals.unshift(full);
  });
  return full;
}

/** M345: Reset non-secret runtime data (optionally preserving API keys, Telegram & settings) — strictly preserves append-only audit log & security snapshots */
