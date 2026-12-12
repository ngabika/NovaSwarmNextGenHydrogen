import crypto from 'node:crypto';
import type { DbMigrationRecord } from '../../shared/types';
import { getWalDatabase } from '../state/sqliteWal';

export interface PlatformMigrationDef {
  version: number;
  name: string;
  sql: string;
}

export const PLATFORM_MIGRATIONS: PlatformMigrationDef[] = [
  {
    version: 1,
    name: 'create_schema_migrations_v2_registry',
    sql: `CREATE TABLE IF NOT EXISTS schema_migrations_v2 (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );`,
  },
  {
    version: 2,
    name: 'create_platform_kv_store',
    sql: `CREATE TABLE IF NOT EXISTS platform_kv (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );`,
  },
  {
    version: 3,
    name: 'create_platform_job_history',
    sql: `CREATE TABLE IF NOT EXISTS platform_job_history (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      priority TEXT NOT NULL,
      status TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_platform_job_history_created ON platform_job_history(created_at DESC);`,
  },
  {
    version: 4,
    name: 'create_platform_plugin_audit',
    sql: `CREATE TABLE IF NOT EXISTS platform_plugin_audit (
      id TEXT PRIMARY KEY,
      plugin_id TEXT NOT NULL,
      action TEXT NOT NULL,
      ok INTEGER NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );`,
  },
];

function computeSqlChecksum(sql: string): string {
  return crypto.createHash('sha256').update(sql.trim()).digest('hex').slice(0, 16);
}

export function listPlatformMigrationsStatus(
  customDbPath?: string,
  extraMigrations?: PlatformMigrationDef[]
): DbMigrationRecord[] {
  const db = getWalDatabase(customDbPath);
  db.exec(PLATFORM_MIGRATIONS[0].sql);

  const rows = db
    .prepare(
      'SELECT version, name, checksum, applied_at FROM schema_migrations_v2 ORDER BY version ASC'
    )
    .all() as Array<{ version: number; name: string; checksum: string; applied_at: string }>;
  const appliedMap = new Map(rows.map((r) => [r.version, r]));

  const list = extraMigrations || PLATFORM_MIGRATIONS;
  return list.map((m) => {
    const checksum = computeSqlChecksum(m.sql);
    const existing = appliedMap.get(m.version);
    if (!existing) {
      return {
        version: m.version,
        name: m.name,
        checksum,
        appliedAt: null,
        status: 'pending',
      };
    }
    return {
      version: m.version,
      name: m.name,
      checksum: existing.checksum,
      appliedAt: existing.applied_at,
      status: existing.checksum === checksum ? 'applied' : 'checksum_mismatch',
    };
  });
}

export function runPlatformMigrations(opts?: {
  customDbPath?: string;
  dryRun?: boolean;
  extraMigrations?: PlatformMigrationDef[];
}): {
  ok: boolean;
  dryRun: boolean;
  appliedVersions: number[];
  records: DbMigrationRecord[];
} {
  const db = getWalDatabase(opts?.customDbPath);
  db.exec(PLATFORM_MIGRATIONS[0].sql);

  const defs = opts?.extraMigrations || PLATFORM_MIGRATIONS;
  const statusBefore = listPlatformMigrationsStatus(opts?.customDbPath, defs);
  const mismatch = statusBefore.find((r) => r.status === 'checksum_mismatch');
  if (mismatch) {
    return {
      ok: false,
      dryRun: Boolean(opts?.dryRun),
      appliedVersions: [],
      records: statusBefore,
    };
  }

  const appliedVersions: number[] = [];
  for (const def of defs) {
    const rec = statusBefore.find((r) => r.version === def.version);
    if (rec?.status === 'applied') continue;
    if (opts?.dryRun) {
      appliedVersions.push(def.version);
      continue;
    }
    const now = new Date().toISOString();
    const checksum = computeSqlChecksum(def.sql);
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(def.sql);
      db.prepare(
        `INSERT OR REPLACE INTO schema_migrations_v2 (version, name, checksum, applied_at)
         VALUES (?, ?, ?, ?)`
      ).run(def.version, def.name, checksum, now);
      db.exec('COMMIT;');
      appliedVersions.push(def.version);
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  return {
    ok: true,
    dryRun: Boolean(opts?.dryRun),
    appliedVersions,
    records: listPlatformMigrationsStatus(opts?.customDbPath, defs),
  };
}
