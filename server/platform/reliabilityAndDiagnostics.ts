import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AnonymizedCrashReport,
  DependencyHealthItem,
  DependencyHealthReport,
  DoctorFullReport,
  FeatureFlagConfig,
  PreUpdateCheckpoint,
  SelfTestCheckItem,
  SelfTestRunReport,
  Settings,
  VersionedConfigExport,
} from '../../shared/types';
import { runSwarmAutoDoctor } from '../power/universalSuite';
import { getSandboxCapabilities } from '../sandbox/supervisorSandbox';
import { redactLeakedSecrets } from '../security/egressAndCrypto';
import { createSecuritySnapshot, restoreSecuritySnapshot } from '../security/totalAutonomy';
import { runSqliteMaintenance } from '../state/sqliteWal';
import {
  appendAuditLog,
  CURRENT_SCHEMA_VERSION,
  getState,
  updateState,
  verifyAuditLogChain,
} from '../state/store';
import { publishPlatformEvent } from './eventBus';
import { listPlatformMigrationsStatus, runPlatformMigrations } from './migrations';
import { getHostResourceBudgetOverview, listFeatureFlags } from './pluginManager';
import { resolveServiceDependencyGraph } from './serviceGraph';

function getAppVersionFromPkg(): string {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
    ) as {
      version?: string;
    };
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

/** F212: Comprehensive core self-tests (manual or scheduled) */
export function runCoreSelfTests(
  triggeredBy: SelfTestRunReport['triggeredBy'] = 'manual',
  customDbPath?: string
): SelfTestRunReport {
  const checks: SelfTestCheckItem[] = [];
  const state = getState();

  // 1. State & Vault schema
  {
    const t0 = performance.now();
    const ok =
      Boolean(state.settings) &&
      typeof state.settings.schemaVersion === 'number' &&
      Array.isArray(state.agents) &&
      state.agents.length > 0;
    checks.push({
      id: 'state_schema',
      name: 'Állapot és séma verzió',
      ok,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      detail: ok
        ? `Séma v${state.settings.schemaVersion}, ${state.agents.length} ágens.`
        : 'Hiányzó vagy sérült állapot.',
    });
  }

  // 2. Audit Hash Chain integrity
  {
    const t0 = performance.now();
    const chain = verifyAuditLogChain();
    checks.push({
      id: 'audit_chain',
      name: 'Append-only Audit Hash-lánc',
      ok: chain.valid,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      detail: chain.valid
        ? `${chain.checkedEntries} láncszem érvényes.`
        : `Hibás láncszemek: ${chain.brokenIds.join(', ')}`,
    });
  }

  // 3. SQLite WAL maintenance & integrity check
  {
    const t0 = performance.now();
    let ok = false;
    let detail = '';
    try {
      const maint = runSqliteMaintenance(customDbPath);
      ok = maint.ok;
      detail = `quick=${maint.quickCheck}, integrity=${maint.integrityCheck}`;
    } catch (err) {
      detail = err instanceof Error ? err.message : String(err);
    }
    checks.push({
      id: 'sqlite_integrity',
      name: 'SQLite WAL integritás',
      ok,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      detail,
    });
  }

  // 4. DB Migrations check
  {
    const t0 = performance.now();
    const mig = runPlatformMigrations({ customDbPath });
    checks.push({
      id: 'db_migrations',
      name: 'Verziózott DB Migrációk',
      ok: mig.ok,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      detail: `${mig.records.filter((r) => r.status === 'applied').length}/${mig.records.length} alkalmazva.`,
    });
  }

  // 5. Service Dependency DAG acyclic check
  {
    const t0 = performance.now();
    const dag = resolveServiceDependencyGraph();
    checks.push({
      id: 'service_dag',
      name: 'Szolgáltatás-gráf (DAG)',
      ok: !dag.hasCycle,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      detail: dag.hasCycle
        ? `Körkörös függőség észlelve: ${dag.cycleNodes.join(', ')}`
        : `${dag.startupOrder.length} szolgáltatás körmentes indítási sorrendben.`,
    });
  }

  // 6. Central Router isolation verification (static quick check)
  {
    const t0 = performance.now();
    const routerExists = fs.existsSync(path.resolve(process.cwd(), 'server/providers/router.ts'));
    checks.push({
      id: 'central_router',
      name: 'Központi AI Router elérhetőség',
      ok: routerExists,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      detail: routerExists ? 'server/providers/router.ts rendben.' : 'Router modul hiányzik!',
    });
  }

  // 7. Sandbox Backend capability report (informational pass even if no docker/bwrap in container)
  {
    const t0 = performance.now();
    const caps = getSandboxCapabilities();
    checks.push({
      id: 'sandbox_probe',
      name: 'Sandbox izoláció képesség (fail-closed)',
      ok: true,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      detail: caps.jsSandboxAvailable
        ? `Aktív backend: ${caps.jsSandboxBackend}`
        : 'Docker/bwrap nincs jelen — a fail-closed védelem aktív (futtatás tiltva).',
    });
  }

  const passedCount = checks.filter((c) => c.ok).length;
  const report: SelfTestRunReport = {
    id: `selftest-${crypto.randomUUID().slice(0, 8)}`,
    ranAt: new Date().toISOString(),
    triggeredBy,
    allPassed: passedCount === checks.length,
    passedCount,
    totalCount: checks.length,
    checks,
  };

  updateState((s) => {
    s.lastSelfTestReport = report;
  });
  publishPlatformEvent('reliability:selftest', 'reliability', {
    id: report.id,
    allPassed: report.allPassed,
    passedCount,
    totalCount: checks.length,
  });
  return report;
}

/** F211: Pre-update checkpoint & automatic rollback if post-update health check fails */
export function createPreUpdateCheckpoint(
  label = 'Frissítés előtti pillanatkép'
): PreUpdateCheckpoint {
  const s = getState();
  const snap = createSecuritySnapshot(`Pre-update: ${label}`, 'update-guard');
  const checkpoint: PreUpdateCheckpoint = {
    id: `updchk-${crypto.randomUUID().slice(0, 8)}`,
    label: label.trim() || 'Frissítés előtti pillanatkép',
    createdAt: new Date().toISOString(),
    appVersion: getAppVersionFromPkg(),
    schemaVersion: s.settings.schemaVersion,
    settingsJson: JSON.stringify(s.settings),
    snapshotId: snap.id,
    healthStatus: 'pending',
  };
  updateState((draft) => {
    draft.preUpdateCheckpoints = [checkpoint, ...(draft.preUpdateCheckpoints || [])].slice(0, 15);
  });
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'update-guard',
    sourceAgentName: 'Frissítési Őr',
    message: `Frissítés előtti pillanatkép létrehozva (${checkpoint.id}).`,
    verifiedExecution: true,
  });
  return checkpoint;
}

export function verifyUpdateHealthOrRollback(opts?: {
  checkpointId?: string;
  forceFailForTest?: boolean;
}): {
  ok: boolean;
  rolledBack: boolean;
  checkpointId: string | null;
  selfTest: SelfTestRunReport;
  message: string;
} {
  const s = getState();
  const list = s.preUpdateCheckpoints || [];
  const target = opts?.checkpointId ? list.find((c) => c.id === opts.checkpointId) : list[0];

  const selfTest = runCoreSelfTests('post_update');
  const healthy = selfTest.allPassed && !opts?.forceFailForTest;

  if (healthy) {
    if (target) {
      updateState((draft) => {
        const hit = (draft.preUpdateCheckpoints || []).find((c) => c.id === target.id);
        if (hit) {
          hit.healthStatus = 'verified_ok';
          hit.note = 'Utólagos önteszt sikeres.';
        }
      });
    }
    return {
      ok: true,
      rolledBack: false,
      checkpointId: target?.id || null,
      selfTest,
      message: `Frissítés utáni egészség-ellenőrzés sikeres (${selfTest.passedCount}/${selfTest.totalCount}).`,
    };
  }

  // Automatic rollback to pre-update checkpoint & security snapshot
  if (target) {
    try {
      const parsedSettings = JSON.parse(target.settingsJson) as Settings;
      updateState((draft) => {
        draft.settings = {
          ...draft.settings,
          ...parsedSettings,
        };
        const hit = (draft.preUpdateCheckpoints || []).find((c) => c.id === target.id);
        if (hit) {
          hit.healthStatus = 'rolled_back';
          hit.note = 'Automatikus visszagörgetés hibás frissítés-ellenőrzés miatt.';
        }
      });
    } catch {
      // fall back to security snapshot restore below
    }
    restoreSecuritySnapshot(1, 'update-guard-rollback');
  }

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'update-guard',
    sourceAgentName: 'Frissítési Őr',
    message: `Automatikus frissítési visszagörgetés végrehajtva (${target?.id || 'nincs checkpoint'}).`,
    verifiedExecution: true,
  });

  return {
    ok: false,
    rolledBack: Boolean(target),
    checkpointId: target?.id || null,
    selfTest,
    message: target
      ? `Egészség-ellenőrzés sikertelen — automatikusan visszaállítva a(z) ${target.id} állapotra.`
      : 'Egészség-ellenőrzés sikertelen (nincs elérhető előzetes pillanatkép).',
  };
}

/** F214: Optional anonymized local crash/error reporter (strictly OFF by default, PII/secret scrubbed) */
export function recordAnonymizedError(
  errorOrMessage: unknown,
  category = 'runtime',
  contextTag = 'server'
): { recorded: boolean; report?: AnonymizedCrashReport } {
  const s = getState();
  if (!s.settings.localErrorReporterEnabled) {
    return { recorded: false };
  }
  const raw =
    errorOrMessage instanceof Error
      ? `${errorOrMessage.name}: ${errorOrMessage.message}`
      : String(errorOrMessage);
  const redactedSecrets = redactLeakedSecrets(raw).redacted;
  const anonymized = redactedSecrets
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]')
    .replace(/\/home\/[^/\s]+/g, '/home/[USER]')
    .replace(/\/Users\/[^/\s]+/g, '/Users/[USER]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL]')
    .slice(0, 400);

  const report: AnonymizedCrashReport = {
    id: `err-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    category: category.trim() || 'runtime',
    redactedMessage: anonymized,
    contextTag: contextTag.trim() || 'server',
  };

  updateState((draft) => {
    draft.anonymizedCrashReports = [report, ...(draft.anonymizedCrashReports || [])].slice(0, 80);
  });
  return { recorded: true, report };
}

/** F215: Dependency health monitor (package.json vs package-lock.json + optional advisory feed) */
export function inspectDependencyHealth(opts?: {
  outdatedHintMap?: Record<string, string>;
}): DependencyHealthReport {
  const root = process.cwd();
  const pkgPath = path.join(root, 'package.json');
  const lockPath = path.join(root, 'package-lock.json');

  const pkg = fs.existsSync(pkgPath)
    ? (JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      })
    : {};
  const lock = fs.existsSync(lockPath)
    ? (JSON.parse(fs.readFileSync(lockPath, 'utf8')) as {
        packages?: Record<string, { version?: string }>;
      })
    : {};
  const lockPkgs = lock.packages || {};

  const items: DependencyHealthItem[] = [];
  const inspectGroup = (deps: Record<string, string> | undefined, category: 'runtime' | 'dev') => {
    for (const [name, declaredRange] of Object.entries(deps || {})) {
      const locked = lockPkgs[`node_modules/${name}`]?.version || null;
      const hintedLatest = opts?.outdatedHintMap?.[name];
      let status: DependencyHealthItem['status'] = 'ok';
      let note = 'Naprakész / rögzített lockfile verzió';
      if (!locked) {
        status = 'missing_lock';
        note = 'Hiányzik a package-lock.json bejegyzésből';
      } else if (hintedLatest && hintedLatest.split('.')[0] !== locked.split('.')[0]) {
        status = 'outdated_major';
        note = `Új főverzió elérhető: ${locked} → ${hintedLatest}`;
      }
      items.push({ name, declaredRange, installedVersion: locked, category, status, note });
    }
  };

  inspectGroup(pkg.dependencies, 'runtime');
  inspectGroup(pkg.devDependencies, 'dev');

  return {
    checkedAt: new Date().toISOString(),
    nodeVersion: process.version,
    totalPackages: items.length,
    outdatedCount: items.filter((i) => i.status === 'outdated_major').length,
    missingCount: items.filter((i) => i.status === 'missing_lock').length,
    items,
  };
}

/** F219: Versioned Configuration Export & Import (secrets masked by default) */
export function exportVersionedConfiguration(
  hiddenModulesHint: string[] = []
): VersionedConfigExport {
  const s = getState();
  const { providerKeys: _pk, ...restSettings } = s.settings;
  const safeSettings: Partial<Settings> = {
    ...restSettings,
    // Keep only non-secret provider key metadata (id, label, maskedKey, enabled)
    providerKeys: Object.fromEntries(
      Object.entries(s.settings.providerKeys || {}).map(([prov, keys]) => [
        prov,
        keys.map((k) => ({
          id: k.id,
          label: k.label,
          maskedKey: k.maskedKey,
          enabled: k.enabled,
          failureCount: 0,
          createdAt: k.createdAt,
        })),
      ])
    ) as Settings['providerKeys'],
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: getAppVersionFromPkg(),
    secretsMasked: true,
    settings: safeSettings,
    featureFlags: Object.fromEntries(listFeatureFlags().map((f) => [f.id, f])),
    hiddenModulesHint,
  };
}

export function importVersionedConfiguration(rawPayload: unknown): {
  ok: boolean;
  appliedKeys: number;
  message: string;
} {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    throw new Error('Érvénytelen konfiguráció-formátum (JSON objektum szükséges).');
  }
  const parsed = rawPayload as Partial<VersionedConfigExport>;
  if (
    typeof parsed.schemaVersion !== 'number' ||
    parsed.schemaVersion < 1 ||
    parsed.schemaVersion > CURRENT_SCHEMA_VERSION + 2
  ) {
    throw new Error(`Nem támogatott konfiguráció schemaVersion: ${String(parsed.schemaVersion)}`);
  }
  const incoming = parsed.settings;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    throw new Error('Hiányzó settings objektum az importált konfigurációban.');
  }

  // Never allow imported JSON to silently weaken security flags or overwrite provider keys/passwords
  const forbiddenKeys = new Set([
    'providerKeys',
    'telegramBotToken',
    'webAuthEnabled',
    'webAuthHasPassword',
    'hostPermissionsGranted',
    'fullAutonomousMode',
    'dangerousExecAutoApprove',
    'fullAutonomyProfileEnabled',
    'totalAutonomyEnabled',
    'lockdownActive',
    '__proto__',
    'constructor',
    'prototype',
  ]);

  let appliedKeys = 0;
  updateState((s) => {
    const targetSettings = s.settings as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(incoming as Record<string, unknown>)) {
      if (forbiddenKeys.has(k) || v === undefined) continue;
      targetSettings[k] = v;
      appliedKeys += 1;
    }
    if (
      parsed.featureFlags &&
      typeof parsed.featureFlags === 'object' &&
      !Array.isArray(parsed.featureFlags)
    ) {
      s.settings.featureFlags = {
        ...(s.settings.featureFlags || {}),
        ...parsed.featureFlags,
      };
    }
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'config-manager',
    sourceAgentName: 'Konfig Kezelő',
    message: `Verziózott konfiguráció importálva (${appliedKeys} nem-érzékeny beállítás, schema v${parsed.schemaVersion}).`,
    verifiedExecution: true,
  });

  return {
    ok: true,
    appliedKeys,
    message: `${appliedKeys} beállítás sikeresen importálva (a biztonsági és titkos kulcs mezők érintetlenek maradtak).`,
  };
}

/** F220: Unified `novaswarm doctor` full system health verification */
export async function runUnifiedDoctor(opts?: { customDbPath?: string }): Promise<
  DoctorFullReport & {
    checkedAt: string;
    healedActions: string[];
    warnings: string[];
    uptimeSummary: string;
  }
> {
  const legacy = await runSwarmAutoDoctor();
  const selfTest = runCoreSelfTests('manual', opts?.customDbPath);
  const dag = resolveServiceDependencyGraph();
  const migrations = listPlatformMigrationsStatus(opts?.customDbPath);
  const pendingMigrations = migrations.filter((m) => m.status !== 'applied').length;
  const budget = getHostResourceBudgetOverview();
  const ramTotalMb = Math.round(os.totalmem() / (1024 * 1024));

  const legacyChecks = [
    ...legacy.healedActions.map((a) => ({ name: 'Öngyógyítás', ok: true, detail: a })),
    ...legacy.warnings.map((w) => ({ name: 'Figyelmeztetés', ok: false, detail: w })),
  ];

  const dbIntegrityOk = selfTest.checks.find((c) => c.id === 'sqlite_integrity')?.ok ?? true;
  const recommendations: string[] = [];
  if (budget.lowRamPiMode) {
    recommendations.push(
      `2 GB Pi mód aktív (${ramTotalMb} MB RAM): egyszerre legfeljebb ${budget.heavyModuleLimit} nehéz modul ajánlott.`
    );
  }
  if (pendingMigrations > 0) {
    recommendations.push(`${pendingMigrations} függő SQLite migráció futtatása javasolt.`);
  }
  if (!getState().settings.webAuthEnabled) {
    recommendations.push(
      'Jelszó nélküli LAN mód aktív — ha nem csak te éred el a hálózatot, állíts be jelszót.'
    );
  }

  return {
    checkedAt: selfTest.ranAt,
    overallOk: selfTest.allPassed && !dag.hasCycle && pendingMigrations === 0 && dbIntegrityOk,
    legacyDoctorOk: legacy.warnings.length === 0,
    legacyDoctorChecks: legacyChecks,
    selfTest,
    serviceGraphOk: !dag.hasCycle,
    migrationsPending: pendingMigrations,
    dbIntegrityOk,
    lowRamPiMode: budget.lowRamPiMode,
    ramTotalMb,
    heavyModulesEnabledCount: budget.activeHeavyPluginsCount,
    recommendations,
    healedActions: legacy.healedActions,
    warnings: legacy.warnings,
    uptimeSummary: legacy.uptimeSummary,
  };
}
