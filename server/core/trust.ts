import type { AuditLogEntry } from '../../shared/types';
import { getState } from '../state/store';

export interface TrustTimelineItem {
  id: string;
  timestamp: string;
  actor: string;
  category: AuditLogEntry['type'];
  what: string;
  why: string;
  costUsd: number;
  reversible: boolean;
  rollbackHint?: string;
}

/**
 * Builds a transparent owner-facing Trust Timeline directly from the append-only audit log.
 * Explains what the agent did, why, estimated cost (if recorded), and whether it can be rolled back.
 */
const IDENTIFIER_RE = /\b(?:[A-Z]{2,}\d{6,}|\d{8,})\b/g;

/** Masks long numeric / alphanumeric identifiers (policy, account, customer ids). */
export function maskIdentifiers(text: string): string {
  return text.replace(IDENTIFIER_RE, (m) => `•••${m.slice(-2)}`);
}

export function buildTrustTimelineFromAudit(
  entries: AuditLogEntry[] = getState().auditLogs,
  limit = 100
): TrustTimelineItem[] {
  return entries.slice(0, Math.max(1, Math.min(500, limit))).map((e) => {
    const meta = (e.metadata || {}) as Record<string, unknown>;
    const isSecurityChange = e.type === 'security';
    const isFileOrConfig = isSecurityChange || e.type === 'terminal' || e.type === 'system';
    const costUsd =
      typeof meta.costUsd === 'number' && Number.isFinite(meta.costUsd) ? meta.costUsd : 0;
    const why =
      typeof meta.reason === 'string' && meta.reason.trim()
        ? meta.reason.trim()
        : e.verifiedExecution
          ? 'Ellenőrzött rendszer- vagy ügynökművelet'
          : 'Rögzített audit-esemény';

    return {
      id: e.id,
      timestamp: e.timestamp,
      actor: e.sourceAgentName || e.sourceAgentId || 'system',
      category: e.type,
      what: maskIdentifiers(e.message),
      why: maskIdentifiers(why),
      costUsd,
      reversible: isFileOrConfig,
      rollbackHint: isSecurityChange
        ? 'novaswarm restore-security'
        : isFileOrConfig
          ? 'Visszaállítható biztonsági pillanatképből'
          : undefined,
    };
  });
}
