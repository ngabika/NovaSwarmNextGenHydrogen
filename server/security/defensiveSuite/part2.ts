import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AgentActionRiskItem,
  AttackSimulationProbeResult,
  AttackSimulationRun,
  AuditExportVerifyResult,
  AuditLogType,
  BackupRestoreTestResult,
  DetailedSecurityScoreItem,
  DetailedSecurityScoreReport,
  KnownLoginDevice,
  LoginHistoryEntry,
  PackageVulnerabilityItem,
  PackageVulnerabilityReport,
  SecretRotationItem,
} from '../../../shared/types';
import { createEncryptedBackupArchive, decryptBackupArchive } from '../../infra/externalBackup';
import {
  appendAuditLog,
  getNamedSecret,
  getState,
  getStatePaths,
  hasWebAuthPassword,
  updateState,
  verifyAuditJsonlChain,
  verifyAuditLogChain,
} from '../../state/store';
import { maskSecretsInLogsAndText } from './part1';

// ============================================================================
// F085: Agent Action Risk Classification + "High Risk" Quick View
// ============================================================================

export function classifyAgentActionsByRisk(opts?: { minRisk?: 'all' | 'high' }): {
  items: AgentActionRiskItem[];
  highRiskCount: number;
  criticalCount: number;
} {
  const s = getState();
  const items: AgentActionRiskItem[] = [];

  for (const ap of s.approvals.filter((a) => a.status === 'pending')) {
    const isCritical =
      ap.type === 'os_upgrade' ||
      ap.type === 'partition_disk' ||
      ap.type === 'destructive_shell' ||
      ap.type === 'full_restore';
    items.push({
      id: `ap:${ap.id}`,
      source: 'approval',
      title: `${ap.title} (${ap.commandOrTarget.slice(0, 60)})`,
      actor: ap.requestedBy,
      riskLevel: isCritical ? 'critical' : 'high',
      reasons: ['Jóváhagyásra váró destruktív/rendszerszintű művelet', `Típus: ${ap.type}`],
      targetView: 'system',
      createdAt: ap.createdAt,
    });
  }

  for (const mcp of (s.mcpPendingInstalls || []).filter((m) => m.status === 'pending')) {
    const reasons = [`Forrás: ${mcp.sourceOrigin}`, `Transzport: ${mcp.transport}`];
    if (mcp.requestedPermissions.length > 0) {
      reasons.push(`Engedélyek: ${mcp.requestedPermissions.join(', ')}`);
    }
    items.push({
      id: `mcp:${mcp.id}`,
      source: 'mcp_pending',
      title: `MCP telepítés: ${mcp.name}`,
      actor: 'MCP Felfedező',
      riskLevel: mcp.riskLevel === 'high' ? 'high' : mcp.riskLevel === 'medium' ? 'medium' : 'low',
      reasons,
      targetView: 'mcp',
      createdAt: mcp.createdAt,
    });
  }

  for (const tool of s.dynamicTools.filter((t) => t.enabled)) {
    const riskLevel: AgentActionRiskItem['riskLevel'] =
      tool.kind === 'sandbox_js' ? 'medium' : 'low';
    items.push({
      id: `tool:${tool.id}`,
      source: 'dynamic_tool',
      title: `Dinamikus eszköz: ${tool.name} (${tool.kind})`,
      actor: 'Eszközök',
      riskLevel,
      reasons: [
        tool.kind === 'sandbox_js' ? 'Sandboxolt JS kód végrehajtás' : 'HTTP végpont hívás',
      ],
      targetView: 'workbench',
      createdAt: tool.createdAt,
    });
  }

  for (const rule of (s.autonomyRules || []).filter((r) => r.enabled)) {
    const highRiskAction =
      rule.actionKind === 'run_agent_prompt' ||
      rule.actionKind === 'gpio_set' ||
      rule.actionKind === 'ram_cleanup';
    items.push({
      id: `rule:${rule.id}`,
      source: 'rule',
      title: `Autonóm szabály: ${rule.name}`,
      actor: 'Szabálymotor',
      riskLevel: highRiskAction ? 'medium' : 'low',
      reasons: [`Esemény: ${rule.triggerKind} -> ${rule.actionKind}`],
      targetView: 'autonomy',
      createdAt: rule.createdAt,
    });
  }

  for (const ag of s.agents.filter((a) => a.active)) {
    const reasons: string[] = [];
    let riskLevel: AgentActionRiskItem['riskLevel'] = 'low';
    if (ag.hostExecutionEnabled) {
      reasons.push('Gazdagép parancs-hozzáférés engedélyezve');
      riskLevel = s.settings.dangerousExecAutoApprove ? 'critical' : 'high';
    }
    if (ag.webSearchEnabled) {
      reasons.push('Webes keresés engedélyezve');
      if (riskLevel === 'low') riskLevel = 'medium';
    }
    if (reasons.length === 0) reasons.push('Csak szöveges/belső kontextus hozzáférés');

    items.push({
      id: `agent:${ag.id}`,
      source: 'agent',
      title: `Ágens jogosultság: ${ag.name}`,
      actor: ag.role,
      riskLevel,
      reasons,
      targetView: 'agents',
      createdAt: ag.updatedAt,
    });
  }

  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  items.sort((a, b) => order[a.riskLevel] - order[b.riskLevel]);

  const highRiskCount = items.filter(
    (i) => i.riskLevel === 'high' || i.riskLevel === 'critical'
  ).length;
  const criticalCount = items.filter((i) => i.riskLevel === 'critical').length;
  const filtered =
    opts?.minRisk === 'high'
      ? items.filter((i) => i.riskLevel === 'high' || i.riskLevel === 'critical')
      : items;

  return { items: filtered, highRiskCount, criticalCount };
}

// ============================================================================
// F088: Audit Log Search, Export & Dual Hash-Chain Verifier
// ============================================================================

function csvCell(v: string): string {
  const s = String(v ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function searchExportAndVerifyAuditLogs(opts?: {
  q?: string;
  type?: string;
  from?: string;
  to?: string;
  limit?: number;
  format?: 'json' | 'csv';
}): AuditExportVerifyResult {
  const s = getState();
  const q = (opts?.q || '').trim().toLowerCase();
  const typeFilter = (opts?.type || '').trim();
  const fromMs = opts?.from ? Date.parse(opts.from) : NaN;
  const toMs = opts?.to ? Date.parse(opts.to) : NaN;
  const format = opts?.format === 'csv' ? 'csv' : 'json';
  const limit = Math.max(1, Math.min(2000, opts?.limit ?? 250));

  let matched = s.auditLogs.filter((l) => {
    if (typeFilter && l.type !== typeFilter) return false;
    const ts = Date.parse(l.timestamp);
    if (Number.isFinite(fromMs) && ts < fromMs) return false;
    if (Number.isFinite(toMs) && ts > toMs) return false;
    if (q) {
      const hay = `${l.type} ${l.sourceAgentName} ${l.message}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  matched = matched.slice(-limit).reverse();

  let secretsMaskedCount = 0;
  const safeRows = matched.map((l) => {
    const masked = maskSecretsInLogsAndText(l.message);
    secretsMaskedCount += masked.foundCount;
    return {
      id: l.id,
      timestamp: l.timestamp,
      type: l.type,
      sourceAgentId: l.sourceAgentId,
      sourceAgentName: l.sourceAgentName,
      message: masked.masked,
      verifiedExecution: Boolean(l.verifiedExecution),
      prevHash: l.prevHash || null,
      hash: l.hash || null,
    };
  });

  const content =
    format === 'csv'
      ? [
          'id,timestamp,type,sourceAgentName,verifiedExecution,message,prevHash,hash',
          ...safeRows.map((r) =>
            [
              csvCell(r.id),
              csvCell(r.timestamp),
              csvCell(r.type),
              csvCell(r.sourceAgentName),
              csvCell(String(r.verifiedExecution)),
              csvCell(r.message),
              csvCell(r.prevHash || ''),
              csvCell(r.hash || ''),
            ].join(',')
          ),
        ].join('\n')
      : JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            totalMatched: safeRows.length,
            entries: safeRows,
          },
          null,
          2
        );

  const inMemoryChain = verifyAuditLogChain();
  const jsonlChain = verifyAuditJsonlChain();

  return {
    totalMatched: safeRows.length,
    exportedFormat: format,
    secretsMaskedCount,
    content,
    inMemoryChain,
    jsonlChain,
  };
}

// ============================================================================
// F089: Vulnerable Package Notification (Local package-lock.json + Advisory DB)
// ============================================================================

export interface OfflineAdvisoryRule {
  packageName: string;
  belowVersion: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  advisoryId: string;
  title: string;
  patchedRange: string;
}

const BUILTIN_OFFLINE_ADVISORIES: OfflineAdvisoryRule[] = [
  {
    packageName: 'express',
    belowVersion: '4.21.0',
    severity: 'moderate',
    advisoryId: 'GHSA-qw6h-vgh9-j6wx',
    title: 'express nyílt átirányítás / query parsing kockázat régebbi 4.x verziókban',
    patchedRange: '>=4.21.0',
  },
  {
    packageName: 'ws',
    belowVersion: '8.17.1',
    severity: 'high',
    advisoryId: 'GHSA-3h5v-q93c-6h6q',
    title: 'ws DoS támadás túl sok HTTP fejléc esetén',
    patchedRange: '>=8.17.1',
  },
  {
    packageName: 'lodash',
    belowVersion: '4.17.21',
    severity: 'critical',
    advisoryId: 'GHSA-35jh-r3h4-6jhm',
    title: 'lodash prototype pollution és command injection',
    patchedRange: '>=4.17.21',
  },
  {
    packageName: 'vite',
    belowVersion: '5.4.14',
    severity: 'moderate',
    advisoryId: 'GHSA-vg6x-rcgg-rjx6',
    title: 'Vite dev server engedélyezési hiányosság régebbi kiadásokban',
    patchedRange: '>=5.4.14',
  },
  {
    packageName: 'path-to-regexp',
    belowVersion: '0.1.12',
    severity: 'high',
    advisoryId: 'GHSA-9wv6-86v2-598j',
    title: 'ReDoS sérülékenység reguláris útvonal-illesztésben',
    patchedRange: '>=0.1.12',
  },
];

function compareSemver(aRaw: string, bRaw: string): number {
  const clean = (v: string) =>
    v
      .replace(/^[^0-9]*/, '')
      .split('-')[0]
      .split('.')
      .slice(0, 3)
      .map((n) => parseInt(n, 10) || 0);
  const a = clean(aRaw);
  const b = clean(bRaw);
  for (let i = 0; i < 3; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function scanLocalPackagesForVulnerabilities(opts?: {
  lockfilePath?: string;
  customAdvisories?: OfflineAdvisoryRule[];
}): PackageVulnerabilityReport {
  const lockPath = opts?.lockfilePath || path.resolve(process.cwd(), 'package-lock.json');
  const installed = new Map<string, string>();

  if (fs.existsSync(lockPath)) {
    try {
      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as {
        packages?: Record<string, { version?: string }>;
        dependencies?: Record<string, { version?: string }>;
      };
      if (lock.packages) {
        for (const [pkgPath, meta] of Object.entries(lock.packages)) {
          if (!pkgPath || !meta.version) continue;
          const idx = pkgPath.lastIndexOf('node_modules/');
          if (idx === -1) continue;
          const name = pkgPath.slice(idx + 'node_modules/'.length);
          if (!installed.has(name)) installed.set(name, meta.version);
        }
      } else if (lock.dependencies) {
        for (const [name, meta] of Object.entries(lock.dependencies)) {
          if (meta.version) installed.set(name, meta.version);
        }
      }
    } catch {
      // ignore corrupted lockfile
    }
  }

  const rules =
    opts?.customAdvisories && opts.customAdvisories.length > 0
      ? opts.customAdvisories
      : BUILTIN_OFFLINE_ADVISORIES;

  const items: PackageVulnerabilityItem[] = [];
  for (const rule of rules) {
    const ver = installed.get(rule.packageName);
    if (!ver) continue;
    if (compareSemver(ver, rule.belowVersion) < 0) {
      items.push({
        name: rule.packageName,
        installedVersion: ver,
        severity: rule.severity,
        advisoryId: rule.advisoryId,
        title: rule.title,
        patchedRange: rule.patchedRange,
        fixHint: `npm install ${rule.packageName}@latest`,
      });
    }
  }

  const criticalOrHighCount = items.filter(
    (i) => i.severity === 'high' || i.severity === 'critical'
  ).length;

  return {
    scannedAt: new Date().toISOString(),
    totalPackagesScanned: installed.size,
    vulnerableCount: items.length,
    criticalOrHighCount,
    sourceMode: opts?.customAdvisories ? 'custom_advisory_db' : 'offline_advisory_db',
    items,
    notice:
      'Helyi package-lock.json ellenőrzés beépített offline CVE-listával (élő külső advisory feed internet-kapcsolattól függ és külön futtatható: npm audit).',
  };
}

// ============================================================================
// F090: Automatic Backup-Restore Verification Test in Temp Directory
// ============================================================================

export function runTempBackupRestoreVerification(opts?: {
  password?: string;
}): BackupRestoreTestResult {
  const t0 = Date.now();
  const id = `bkptest-${crypto.randomUUID().slice(0, 8)}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-bkp-verify-'));
  const pw =
    opts?.password?.trim() ||
    getNamedSecret('external_backup_password') ||
    `verify-${crypto.randomBytes(12).toString('hex')}`;

  try {
    const archive = createEncryptedBackupArchive(pw);
    const archivePath = path.join(tmpDir, 'verify-backup.nsbkp');
    fs.writeFileSync(archivePath, archive.buffer, { mode: 0o600 });

    const diskRead = fs.readFileSync(archivePath);
    const decoded = decryptBackupArchive(diskRead, pw);

    if (!Array.isArray(decoded.state.agents) || !Array.isArray(decoded.state.memories)) {
      throw new Error('Visszafejtett mentésből hiányoznak az alap gyűjtemények.');
    }

    const result: BackupRestoreTestResult = {
      id,
      ranAt: new Date().toISOString(),
      ok: true,
      durationMs: Math.max(1, Date.now() - t0),
      tempDirUsed: tmpDir,
      archiveBytes: archive.sizeBytes,
      verifiedAgentsCount: decoded.state.agents.length,
      verifiedMemoriesCount: decoded.state.memories.length,
      verifiedSecretsCount: Object.keys(decoded.vaultBundle || {}).length,
    };

    updateState((s) => {
      s.lastBackupRestoreTest = result;
    });

    appendAuditLog({
      type: 'security',
      sourceAgentId: 'backup-verifier',
      sourceAgentName: 'Mentés-visszaállítási Próba',
      message: `Ideiglenes könyvtáras visszaállítási próba sikeres (${archive.sizeBytes} B, ${result.verifiedAgentsCount} ágens, ${result.verifiedMemoriesCount} memória).`,
      verifiedExecution: true,
    });

    return result;
  } catch (err) {
    const result: BackupRestoreTestResult = {
      id,
      ranAt: new Date().toISOString(),
      ok: false,
      durationMs: Math.max(1, Date.now() - t0),
      tempDirUsed: tmpDir,
      archiveBytes: 0,
      verifiedAgentsCount: 0,
      verifiedMemoriesCount: 0,
      verifiedSecretsCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
    updateState((s) => {
      s.lastBackupRestoreTest = result;
    });
    return result;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}
