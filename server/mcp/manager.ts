import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { McpAuthType, McpPendingInstall, McpServer, McpTransport } from '../../shared/types';
import { redactLeakedSecrets, validateSafeOutboundUrl } from '../security/egressAndCrypto';
import { assertHostPermission } from '../security/permissionGate';
import {
  appendAuditLog,
  createApprovalRequest,
  deleteMcpCredentialSecret,
  getMcpCredentialSecret,
  getState,
  setMcpCredentialSecret,
  updateState,
} from '../state/store';

export interface CatalogTemplate {
  name: string;
  description: string;
  endpointUrl: string;
  authType: McpAuthType;
  transport?: McpTransport;
  command?: string;
  args?: string[];
  kind: 'mcp' | 'skill';
  code?: string;
  capabilities?: string[];
  requestedPermissions?: string[];
  riskLevel?: 'low' | 'medium' | 'high';
  estimatedCostNote?: string;
}

export interface McpCandidateEvaluation {
  trustedSource: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  requestedPermissions: string[];
  estimatedCostNote: string;
  worthIt: boolean;
  rationale: string;
}

export function loadLocalMcpCatalog(catalogPath?: string): CatalogTemplate[] {
  const configured = catalogPath?.trim() || getState().settings.mcpCatalogPath?.trim() || 'config/mcp-catalog.json';
  const resolved = path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
  if (!fs.existsSync(resolved)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(resolved, 'utf8');
    const parsed = JSON.parse(raw) as { items?: CatalogTemplate[] } | CatalogTemplate[];
    const items = Array.isArray(parsed) ? parsed : parsed.items ?? [];
    return items.filter(
      (item) => item && typeof item.name === 'string' && (typeof item.endpointUrl === 'string' || typeof item.command === 'string')
    );
  } catch {
    return [];
  }
}

export function isCatalogSourceWhitelisted(sourceOrigin: string): boolean {
  const clean = sourceOrigin.trim();
  if (!clean || clean === 'local_catalog' || clean.startsWith('local:')) {
    return true;
  }
  const whitelist = getState().settings.mcpWhitelistedCatalogSources || [];
  for (const entry of whitelist) {
    const w = entry.trim();
    if (!w) continue;
    if (w === clean || w === 'local_catalog' && clean === 'local_catalog') return true;
    if (clean.startsWith(w)) return true;
    try {
      const cleanUrl = new URL(clean);
      const wlUrl = new URL(w);
      if (cleanUrl.origin === wlUrl.origin) return true;
    } catch {
      // non-URL literal comparison handled above
    }
  }
  return false;
}

export function evaluateMcpCandidate(
  item: CatalogTemplate,
  sourceOrigin: string,
  capabilityQuery?: string
): McpCandidateEvaluation {
  const trustedSource = isCatalogSourceWhitelisted(sourceOrigin);
  const perms =
    Array.isArray(item.requestedPermissions) && item.requestedPermissions.length > 0
      ? item.requestedPermissions
      : item.transport === 'stdio'
      ? ['process:stdio']
      : ['net:outbound'];

  const hasDangerousPerm = perms.some((p) => /write|exec|shell|admin|sudo|root|\*/i.test(p));
  const riskLevel: 'low' | 'medium' | 'high' =
    item.riskLevel || (hasDangerousPerm ? 'high' : item.transport === 'stdio' ? 'medium' : 'low');
  const estimatedCostNote = item.estimatedCostNote?.trim() || 'Ingyenes / konfigurációtól függő';

  let matchesQuery = true;
  if (capabilityQuery?.trim()) {
    const terms = capabilityQuery
      .toLowerCase()
      .split(/[^a-z0-9áéíóöőúüű_-]+/i)
      .filter((t) => t.length >= 2);
    const hay = `${item.name} ${item.description} ${(item.capabilities || []).join(' ')}`.toLowerCase();
    matchesQuery = terms.length === 0 || terms.some((t) => hay.includes(t));
  }

  const worthIt = matchesQuery && !(riskLevel === 'high' && !trustedSource);
  const rationaleParts = [
    trustedSource ? `Megbízható forrás (${sourceOrigin})` : `Nem ellenőrzött külső forrás (${sourceOrigin})`,
    `Kockázat: ${riskLevel}`,
    `Engedélyek: ${perms.join(', ')}`,
    `Költség: ${estimatedCostNote}`,
  ];
  return {
    trustedSource,
    riskLevel,
    requestedPermissions: perms,
    estimatedCostNote,
    worthIt,
    rationale: rationaleParts.join(' · '),
  };
}

export function registerMcpServer(input: {
  name: string;
  description: string;
  endpointUrl?: string;
  transport?: McpTransport;
  command?: string;
  args?: string[];
  authType: McpAuthType;
  capabilities?: string[];
  autoDiscovered?: boolean;
  enabled?: boolean;
  sourceType?: McpServer['sourceType'];
  sourceOrigin?: string;
  requestedPermissions?: string[];
  riskLevel?: McpServer['riskLevel'];
  estimatedCostNote?: string;
  trustedSource?: boolean;
}): McpServer {
  const transport: McpTransport = input.transport || 'http';
  const server: McpServer = {
    id: `mcp-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    description: input.description.trim(),
    endpointUrl: (input.endpointUrl || (transport === 'stdio' ? `stdio://${input.command || ''}` : '')).trim(),
    transport,
    command: input.command?.trim() || undefined,
    args: Array.isArray(input.args) ? input.args.map((a) => String(a).trim()).filter(Boolean) : undefined,
    authType: input.authType,
    hasCredentials: false,
    oauthConfigured: false,
    status: input.authType === 'oauth2' ? 'not_configured' : 'untested',
    enabled: input.enabled ?? true,
    capabilities: Array.isArray(input.capabilities) ? input.capabilities.map((c) => c.trim()).filter(Boolean) : undefined,
    metrics: { totalCalls: 0, successCalls: 0, avgLatencyMs: 0, lastCalledAt: null },
    roiVerdict: 'untested',
    autoDiscovered: Boolean(input.autoDiscovered),
    sourceType: input.sourceType || 'manual',
    sourceOrigin: input.sourceOrigin,
    requestedPermissions: input.requestedPermissions,
    riskLevel: input.riskLevel,
    estimatedCostNote: input.estimatedCostNote,
    trustedSource: input.trustedSource,
    lastCheckedAt: null,
    lastCheckMessage:
      input.authType === 'oauth2'
        ? 'Nincs bekötve — OAuth2 hitelesítés szükséges'
        : 'Még nem tesztelve — kattints a Kapcsolat tesztelése gombra',
  };

  updateState((s) => {
    s.mcpServers.push(server);
  });

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'mcp-manager',
    sourceAgentName: 'MCP Kezelő',
    message: `MCP szerver regisztrálva (${transport}): ${server.name} (${transport === 'stdio' ? `${server.command} ${(server.args || []).join(' ')}` : server.endpointUrl})`,
  });

  return server;
}

export function uninstallMcpServer(mcpId: string): boolean {
  const existing = getState().mcpServers.find((m) => m.id === mcpId);
  if (!existing) return false;

  deleteMcpCredentialSecret(mcpId);
  updateState((s) => {
    s.mcpServers = s.mcpServers.filter((m) => m.id !== mcpId);
    for (const ag of s.agents) {
      if (Array.isArray(ag.allowedMcpIds) && ag.allowedMcpIds.includes(mcpId)) {
        ag.allowedMcpIds = ag.allowedMcpIds.filter((id) => id !== mcpId);
      }
    }
  });

  appendAuditLog({
    type: 'action',
    sourceAgentId: 'mcp-manager',
    sourceAgentName: 'MCP Kezelő',
    message: `MCP szerver eltávolítva és hitelesítő adatai törölve: ${existing.name} (${mcpId})`,
    verifiedExecution: true,
  });

  return true;
}

export function recordMcpCallOutcome(mcpId: string, ok: boolean, latencyMs: number): void {
  const safeLatency = Math.max(0, Math.round(latencyMs));
  updateState((s) => {
    const srv = s.mcpServers.find((m) => m.id === mcpId);
    if (!srv) return;
    const prev = srv.metrics ?? { totalCalls: 0, successCalls: 0, avgLatencyMs: 0, lastCalledAt: null };
    const nextTotal = prev.totalCalls + 1;
    const nextSuccess = prev.successCalls + (ok ? 1 : 0);
    const nextAvg =
      nextTotal === 1
        ? safeLatency
        : Math.round((prev.avgLatencyMs * prev.totalCalls + safeLatency) / nextTotal);
    srv.metrics = {
      totalCalls: nextTotal,
      successCalls: nextSuccess,
      avgLatencyMs: nextAvg,
      lastCalledAt: new Date().toISOString(),
    };
  });
}

export async function autonomousDiscoverAndInstallMcp(opts: {
  capabilityQuery: string;
  catalogUrl?: string;
  catalogPath?: string;
  catalogItems?: CatalogTemplate[];
  sourceOrigin?: string;
  autoTest?: boolean;
}): Promise<{
  installed: McpServer[];
  pendingApprovals: McpPendingInstall[];
  skipped: string[];
  candidateCount: number;
}> {
  const queryTerms = opts.capabilityQuery
    .toLowerCase()
    .split(/[^a-z0-9áéíóöőúüű_-]+/i)
    .filter((t) => t.length >= 2);
  if (queryTerms.length === 0) {
    return { installed: [], pendingApprovals: [], skipped: ['Üres képesség-lekérdezés.'], candidateCount: 0 };
  }

  const state = getState();
  const effectiveCatalogUrl = opts.catalogUrl?.trim() || (!opts.catalogItems ? state.settings.mcpCatalogUrl?.trim() : '');
  let catalog: Array<{ item: CatalogTemplate; origin: string }> = [];

  if (opts.catalogItems && opts.catalogItems.length > 0) {
    const origin = opts.sourceOrigin?.trim() || 'local_catalog';
    catalog.push(...opts.catalogItems.map((item) => ({ item, origin })));
  }

  if (effectiveCatalogUrl) {
    const fetched = await fetchExternalCatalog(effectiveCatalogUrl);
    catalog.push(...fetched.map((item) => ({ item, origin: effectiveCatalogUrl })));
  }

  if (!opts.catalogItems && !effectiveCatalogUrl) {
    const localItems = loadLocalMcpCatalog(opts.catalogPath);
    catalog.push(...localItems.map((item) => ({ item, origin: 'local_catalog' })));
  }

  const existingNames = new Set(getState().mcpServers.map((m) => m.name.toLowerCase()));
  const existingPendingNames = new Set(
    (getState().mcpPendingInstalls || []).filter((p) => p.status === 'pending').map((p) => p.name.toLowerCase())
  );
  const installed: McpServer[] = [];
  const pendingApprovals: McpPendingInstall[] = [];
  const skipped: string[] = [];

  for (const { item, origin } of catalog) {
    if (item.kind !== 'mcp' && item.kind !== undefined) continue;
    const hay = `${item.name} ${item.description} ${(item.capabilities || []).join(' ')}`.toLowerCase();
    const matches = queryTerms.some((term) => hay.includes(term));
    if (!matches) continue;
    const lowerName = item.name.trim().toLowerCase();
    if (existingNames.has(lowerName)) {
      skipped.push(`${item.name} (már telepítve)`);
      continue;
    }

    const evaluation = evaluateMcpCandidate(item, origin, opts.capabilityQuery);
    const autoDiscoverAllowed = state.settings.mcpAutoDiscoverEnabled !== false;
    const canAutoInstall = autoDiscoverAllowed && evaluation.trustedSource && evaluation.riskLevel !== 'high';

    if (!canAutoInstall) {
      if (existingPendingNames.has(lowerName)) {
        skipped.push(`${item.name} (jóváhagyásra vár)`);
        continue;
      }
      const approval = createApprovalRequest({
        type: 'sensitive_selfmod',
        title: `MCP telepítés jóváhagyás: ${item.name}`,
        commandOrTarget: `${item.name} (${origin})`,
        requestedBy: 'mcp-autodiscover',
        impactSummary: evaluation.trustedSource
          ? `Kézi jóváhagyás szükséges az MCP telepítéséhez (${evaluation.rationale})`
          : `NEM WHITELISTELT KÜLSŐ MCP FORRÁS — Tulajdonosi jóváhagyás kötelező még Totális Autonómia módban is (${evaluation.rationale})`,
      });

      const pending: McpPendingInstall = {
        id: `mcppend-${crypto.randomUUID().slice(0, 8)}`,
        approvalId: approval.id,
        name: item.name.trim(),
        description: item.description.trim(),
        endpointUrl: item.endpointUrl,
        transport: item.transport || 'http',
        command: item.command,
        args: item.args,
        authType: item.authType || 'none',
        sourceOrigin: origin,
        requestedPermissions: evaluation.requestedPermissions,
        riskLevel: evaluation.riskLevel,
        estimatedCostNote: evaluation.estimatedCostNote,
        capabilities: item.capabilities,
        worthIt: evaluation.worthIt,
        rationale: evaluation.rationale,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      updateState((s) => {
        s.mcpPendingInstalls = [pending, ...(s.mcpPendingInstalls || [])].slice(0, 50);
      });
      existingPendingNames.add(lowerName);
      pendingApprovals.push(pending);

      appendAuditLog({
        type: 'security',
        sourceAgentId: 'mcp-autodiscover',
        sourceAgentName: 'MCP Felderítő',
        message: `MCP telepítés jóváhagyási sorba téve (${item.name}, forrás: ${origin}): ${evaluation.rationale}`,
        verifiedExecution: true,
      });
      continue;
    }

    const created = registerMcpServer({
      name: item.name,
      description: item.description,
      endpointUrl: item.endpointUrl,
      transport: item.transport || 'http',
      command: item.command,
      args: item.args,
      authType: item.authType || 'none',
      capabilities: item.capabilities,
      autoDiscovered: true,
      enabled: true,
      sourceType: origin === 'local_catalog' ? 'local_catalog' : 'whitelisted_url',
      sourceOrigin: origin,
      requestedPermissions: evaluation.requestedPermissions,
      riskLevel: evaluation.riskLevel,
      estimatedCostNote: evaluation.estimatedCostNote,
      trustedSource: true,
    });
    existingNames.add(created.name.toLowerCase());

    if (opts.autoTest !== false && created.authType === 'none') {
      await testMcpConnection(created.id).catch(() => {});
    }
    const refreshed = getState().mcpServers.find((m) => m.id === created.id) || created;
    installed.push(refreshed);
  }

  if (installed.length > 0) {
    appendAuditLog({
      type: 'action',
      sourceAgentId: 'mcp-autodiscover',
      sourceAgentName: 'Autonóm MCP Felderítő',
      message: `Autonóm MCP telepítés (${opts.capabilityQuery}): ${installed.map((i) => i.name).join(', ')}`,
      verifiedExecution: true,
    });
  }

  return { installed, pendingApprovals, skipped, candidateCount: catalog.length };
}

export async function resolvePendingMcpInstall(
  pendingId: string,
  decision: 'approved' | 'rejected',
  autoTest = false
): Promise<{ pending: McpPendingInstall | null; installed?: McpServer }> {
  const pending = (getState().mcpPendingInstalls || []).find((p) => p.id === pendingId);
  if (!pending) return { pending: null };
  if (pending.status !== 'pending') {
    return { pending };
  }

  const now = new Date().toISOString();
  let installed: McpServer | undefined;

  if (decision === 'approved') {
    installed = registerMcpServer({
      name: pending.name,
      description: pending.description,
      endpointUrl: pending.endpointUrl,
      transport: pending.transport,
      command: pending.command,
      args: pending.args,
      authType: pending.authType,
      capabilities: pending.capabilities,
      autoDiscovered: true,
      enabled: true,
      sourceType: isCatalogSourceWhitelisted(pending.sourceOrigin) ? 'whitelisted_url' : 'external_url',
      sourceOrigin: pending.sourceOrigin,
      requestedPermissions: pending.requestedPermissions,
      riskLevel: pending.riskLevel,
      estimatedCostNote: pending.estimatedCostNote,
      trustedSource: isCatalogSourceWhitelisted(pending.sourceOrigin),
    });
    if (autoTest && installed.authType === 'none') {
      await testMcpConnection(installed.id).catch(() => {});
    }
  }

  let updatedPending: McpPendingInstall | null = null;
  updateState((s) => {
    const ref = (s.mcpPendingInstalls || []).find((p) => p.id === pendingId);
    if (ref) {
      ref.status = decision;
      ref.resolvedAt = now;
      updatedPending = { ...ref };
    }
    if (pending.approvalId) {
      const appr = s.approvals.find((a) => a.id === pending.approvalId);
      if (appr && appr.status === 'pending') {
        appr.status = decision;
        appr.resolvedAt = now;
      }
    }
  });

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'mcp-manager',
    sourceAgentName: 'MCP Jóváhagyási Kapu',
    message: `MCP függő telepítés ${decision === 'approved' ? 'jóváhagyva és telepítve' : 'elutasítva'}: ${pending.name} (${pending.sourceOrigin})`,
    verifiedExecution: true,
  });

  return { pending: updatedPending, installed };
}

export function updateMcpCredentials(mcpId: string, creds: Record<string, string>): McpServer | null {
  setMcpCredentialSecret(mcpId, creds);
  let updated: McpServer | null = null;
  updateState((s) => {
    const srv = s.mcpServers.find((m) => m.id === mcpId);
    if (!srv) return;
    srv.hasCredentials = Object.values(creds).some((v) => v.trim().length > 0);
    if (srv.authType === 'oauth2') {
      srv.oauthConfigured = Boolean(creds.accessToken || creds.refreshToken);
      if (!srv.oauthConfigured) {
        srv.status = 'not_configured';
        srv.lastCheckMessage = 'Nincs bekötve — OAuth2 token hiányzik';
      }
    }
    updated = srv;
  });
  return updated;
}

async function invokeStdioJsonRpc(
  command: string,
  args: string[],
  method: string,
  params: Record<string, unknown>,
  envOverrides?: Record<string, string>
): Promise<{ result?: unknown; error?: { message?: string } }> {
  assertHostPermission(`mcp:stdio:${command}`);
  if (!/^[a-zA-Z0-9_./-]+$/.test(command.trim())) {
    throw new Error(`Érvénytelen vagy tiltott MCP stdio parancsnév: ${command}`);
  }
  const safeBaseEnv: Record<string, string> = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: process.env.HOME || '/tmp',
    LANG: process.env.LANG || 'C.UTF-8',
    NODE_ENV: process.env.NODE_ENV || 'production',
  };
  return new Promise((resolve, reject) => {
    const child = spawn(command.trim(), args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...safeBaseEnv, ...(envOverrides || {}) },
    });

    let stdoutBuf = '';
    let stderrBuf = '';
    let finished = false;
    const targetId = 2;

    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore
        }
        reject(new Error(`stdio MCP időtúllépés (6s) — ${command}`));
      }
    }, 6000);

    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split('\n');
      stdoutBuf = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed) as { id?: number; result?: unknown; error?: { message?: string } };
          if (msg.id === targetId && !finished) {
            finished = true;
            clearTimeout(timer);
            try {
              child.kill('SIGTERM');
            } catch {
              // ignore
            }
            resolve(msg);
            return;
          }
        } catch {
          // ignore non-JSON log lines
        }
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (!finished) {
        finished = true;
        clearTimeout(timer);
        reject(new Error(`stdio MCP indítási hiba (${command}): ${err.message}`));
      }
    });

    child.on('exit', (code) => {
      if (!finished) {
        finished = true;
        clearTimeout(timer);
        reject(new Error(`stdio MCP folyamat kilépett (code=${code}): ${redactLeakedSecrets(stderrBuf).redacted.slice(0, 200)}`));
      }
    });

    const initMsg = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'novaswarm', version: '2.0.0' } },
    });
    const notifyMsg = JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
    const reqMsg = JSON.stringify({ jsonrpc: '2.0', id: targetId, method, params });

    child.stdin?.write(`${initMsg}\n${notifyMsg}\n${reqMsg}\n`);
  });
}

export async function testMcpConnection(mcpId: string): Promise<McpServer> {
  const state = getState();
  const srv = state.mcpServers.find((m) => m.id === mcpId);
  if (!srv) {
    throw new Error(`MCP szerver nem található: ${mcpId}`);
  }

  const creds = getMcpCredentialSecret(mcpId);
  if (srv.authType === 'oauth2' && !srv.oauthConfigured && !creds?.accessToken) {
    updateState((s) => {
      const target = s.mcpServers.find((m) => m.id === mcpId);
      if (target) {
        target.status = 'not_configured';
        target.lastCheckedAt = new Date().toISOString();
        target.lastCheckMessage = 'Nincs bekötve — érvényes OAuth2 hozzáférési token szükséges';
      }
    });
    return getState().mcpServers.find((m) => m.id === mcpId)!;
  }

  const now = new Date().toISOString();

  if (srv.transport === 'stdio') {
    if (!srv.command?.trim()) {
      updateState((s) => {
        const target = s.mcpServers.find((m) => m.id === mcpId);
        if (target) {
          target.status = 'error';
          target.lastCheckedAt = now;
          target.lastCheckMessage = 'Hiányzó stdio parancs';
        }
      });
      return getState().mcpServers.find((m) => m.id === mcpId)!;
    }

    try {
      const resp = await invokeStdioJsonRpc(srv.command, srv.args || [], 'tools/list', {}, creds || undefined);
      const ok = !resp.error;
      updateState((s) => {
        const target = s.mcpServers.find((m) => m.id === mcpId);
        if (target) {
          target.status = ok ? 'connected' : 'error';
          target.lastCheckedAt = now;
          target.lastCheckMessage = ok
            ? `Valós stdio JSON-RPC kapcsolat rendben (${srv.command})`
            : redactLeakedSecrets(`stdio hiba: ${resp.error?.message}`).redacted;
        }
      });
    } catch (err) {
      const msg = redactLeakedSecrets(err instanceof Error ? err.message : String(err)).redacted;
      updateState((s) => {
        const target = s.mcpServers.find((m) => m.id === mcpId);
        if (target) {
          target.status = 'disconnected';
          target.lastCheckedAt = now;
          target.lastCheckMessage = msg;
        }
      });
    }
  } else {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (srv.authType === 'apikey' && creds?.apiKey) {
      headers['Authorization'] = `Bearer ${creds.apiKey}`;
    } else if (srv.authType === 'basic' && creds?.username) {
      const token = Buffer.from(`${creds.username}:${creds.password || ''}`).toString('base64');
      headers['Authorization'] = `Basic ${token}`;
    } else if (srv.authType === 'oauth2' && creds?.accessToken) {
      headers['Authorization'] = `Bearer ${creds.accessToken}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const urlCheck = validateSafeOutboundUrl(srv.endpointUrl);
      if (!urlCheck.ok) {
        throw new Error(urlCheck.reason || 'Tiltott MCP célpont URL.');
      }
      const res = await fetch(srv.endpointUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);

      const isOk = res.ok;
      updateState((s) => {
        const target = s.mcpServers.find((m) => m.id === mcpId);
        if (target) {
          target.status = isOk ? 'connected' : 'error';
          target.lastCheckedAt = now;
          target.lastCheckMessage = isOk
            ? `Valós kapcsolat rendben (HTTP ${res.status})`
            : `Sikertelen válasz (HTTP ${res.status} ${res.statusText})`;
        }
      });
    } catch (err) {
      clearTimeout(timer);
      const msg = redactLeakedSecrets(err instanceof Error ? err.message : String(err)).redacted;
      updateState((s) => {
        const target = s.mcpServers.find((m) => m.id === mcpId);
        if (target) {
          target.status = 'disconnected';
          target.lastCheckedAt = now;
          target.lastCheckMessage = `Hálózati hiba: ${msg}`;
        }
      });
    }
  }

  const finalSrv = getState().mcpServers.find((m) => m.id === mcpId)!;
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'mcp-manager',
    sourceAgentName: 'MCP Kezelő',
    message: redactLeakedSecrets(
      `MCP kapcsolat teszt (${finalSrv.name}): ${finalSrv.status} — ${finalSrv.lastCheckMessage}`
    ).redacted,
    verifiedExecution: true,
  });

  return finalSrv;
}

export async function fetchExternalCatalog(catalogUrl: string): Promise<CatalogTemplate[]> {
  const urlCheck = validateSafeOutboundUrl(catalogUrl);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.reason || 'Tiltott katalógus URL (SSRF védelem).');
  }
  const res = await fetch(catalogUrl, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) {
    throw new Error(`Külső katalógus lekérése sikertelen: HTTP ${res.status}`);
  }
  const json = (await res.json()) as { items?: CatalogTemplate[] } | CatalogTemplate[];
  const items = Array.isArray(json) ? json : json.items ?? [];
  return items.filter(
    (item) => item && typeof item.name === 'string' && (typeof item.endpointUrl === 'string' || typeof item.command === 'string')
  );
}

export function buildGoogleOAuthUrl(redirectUri: string): { configured: boolean; url: string | null; reason?: string } {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return {
      configured: false,
      url: null,
      reason: 'Nincs konfigurálva GOOGLE_CLIENT_ID a szerver környezetben (.env). Valós OAuth2 hitelesítéshez add meg a Google Cloud OAuth2 kliens adatait.',
    };
  }
  const scopes = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/photoslibrary.readonly',
  ].join(' ');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: scopes,
  });
  return {
    configured: true,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  };
}

export interface McpToolInfo {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

function buildMcpAuthHeaders(srv: McpServer, creds: Record<string, string> | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (srv.authType === 'apikey' && creds?.apiKey) {
    headers['Authorization'] = `Bearer ${creds.apiKey}`;
  } else if (srv.authType === 'basic' && creds?.username) {
    const token = Buffer.from(`${creds.username}:${creds.password || ''}`).toString('base64');
    headers['Authorization'] = `Basic ${token}`;
  } else if (srv.authType === 'oauth2' && creds?.accessToken) {
    headers['Authorization'] = `Bearer ${creds.accessToken}`;
  }
  return headers;
}

export async function listMcpTools(
  mcpId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ mcpId: string; mcpName: string; tools: McpToolInfo[]; raw?: unknown }> {
  const state = getState();
  const srv = state.mcpServers.find((m) => m.id === mcpId);
  if (!srv) throw new Error(`MCP szerver nem található: ${mcpId}`);

  const creds = getMcpCredentialSecret(mcpId);

  if (srv.transport === 'stdio') {
    if (!srv.command?.trim()) throw new Error(`MCP stdio parancs hiányzik (${srv.name}).`);
    const data = (await invokeStdioJsonRpc(srv.command, srv.args || [], 'tools/list', {}, creds || undefined)) as {
      result?: { tools?: McpToolInfo[] };
      error?: { message?: string };
    };
    if (data.error?.message) throw new Error(`MCP stdio hiba (${srv.name}): ${data.error.message}`);
    const tools = data.result?.tools ?? [];
    return { mcpId: srv.id, mcpName: srv.name, tools: Array.isArray(tools) ? tools : [], raw: data };
  }

  const urlCheck = validateSafeOutboundUrl(srv.endpointUrl);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.reason || 'Tiltott MCP HTTP URL (SSRF védelem).');
  }
  const headers = buildMcpAuthHeaders(srv, creds);
  const res = await fetchImpl(srv.endpointUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    throw new Error(`MCP tools/list sikertelen (${srv.name}): HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    result?: { tools?: McpToolInfo[] };
    tools?: McpToolInfo[];
    error?: { message?: string };
  };
  if (data.error?.message) {
    throw new Error(`MCP hiba (${srv.name}): ${data.error.message}`);
  }
  const tools = data.result?.tools ?? data.tools ?? [];
  return {
    mcpId: srv.id,
    mcpName: srv.name,
    tools: Array.isArray(tools) ? tools : [],
    raw: data,
  };
}

export async function callMcpTool(
  mcpId: string,
  toolName: string,
  args: Record<string, unknown> = {},
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; output: string; raw?: unknown }> {
  const state = getState();
  const srv = state.mcpServers.find((m) => m.id === mcpId);
  if (!srv) throw new Error(`MCP szerver nem található: ${mcpId}`);
  if (!toolName.trim()) throw new Error('MCP toolName kötelező.');

  const creds = getMcpCredentialSecret(mcpId);

  let data: {
    result?: { content?: Array<{ type?: string; text?: string }>; isError?: boolean } | unknown;
    error?: { message?: string };
  };

  const startedAt = Date.now();
  try {
    if (srv.transport === 'stdio') {
      if (!srv.command?.trim()) throw new Error(`MCP stdio parancs hiányzik (${srv.name}).`);
      data = (await invokeStdioJsonRpc(
        srv.command,
        srv.args || [],
        'tools/call',
        { name: toolName.trim(), arguments: args },
        creds || undefined
      )) as typeof data;
    } else {
      const urlCheck = validateSafeOutboundUrl(srv.endpointUrl);
      if (!urlCheck.ok) {
        throw new Error(urlCheck.reason || 'Tiltott MCP HTTP URL (SSRF védelem).');
      }
      const headers = buildMcpAuthHeaders(srv, creds);
      const res = await fetchImpl(srv.endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: { name: toolName.trim(), arguments: args },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        throw new Error(`MCP tools/call sikertelen (${srv.name}/${toolName}): HTTP ${res.status}`);
      }
      data = (await res.json()) as typeof data;
    }
  } catch (err) {
    recordMcpCallOutcome(mcpId, false, Date.now() - startedAt);
    throw err;
  }

  const latencyMs = Date.now() - startedAt;

  if (data.error?.message) {
    recordMcpCallOutcome(mcpId, false, latencyMs);
    return { ok: false, output: redactLeakedSecrets(`MCP hiba: ${data.error.message}`).redacted, raw: data };
  }

  const resObj = data.result as { content?: Array<{ type?: string; text?: string }>; isError?: boolean } | undefined;
  let output = '';
  if (resObj && Array.isArray(resObj.content)) {
    output = resObj.content
      .map((c) => (typeof c.text === 'string' ? c.text : JSON.stringify(c)))
      .join('\n');
  } else {
    output = JSON.stringify(data.result ?? data);
  }
  const safeOutput = redactLeakedSecrets(output).redacted;

  const ok = !resObj?.isError;
  recordMcpCallOutcome(mcpId, ok, latencyMs);
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'mcp-manager',
    sourceAgentName: 'MCP Eszköz Hívás',
    message: `MCP [${srv.name}] -> ${toolName}: ${ok ? 'OK' : 'ERR'} (${latencyMs}ms, ${safeOutput.slice(0, 100)})`,
    verifiedExecution: true,
  });

  return { ok, output: safeOutput, raw: data };
}
