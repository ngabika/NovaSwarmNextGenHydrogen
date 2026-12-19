import { safeFetch } from '../../security/safeFetch';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import type {
  McpAuthType,
  McpPendingInstall,
  McpServer,
  McpTransport,
} from '../../../shared/types';
import { redactLeakedSecrets, validateSafeOutboundUrl } from '../../security/egressAndCrypto';
import { assertHostPermission } from '../../security/permissionGate';
import {
  appendAuditLog,
  createApprovalRequest,
  deleteMcpCredentialSecret,
  getMcpCredentialSecret,
  getState,
  setMcpCredentialSecret,
  updateState,
} from '../../state/store';
import {
  GOOGLE_WORKSPACE_SCOPE_STRING,
  GOOGLE_WORKSPACE_SCOPES,
  googleReauthMessage,
} from '../../../shared/googleScopes';
import {
  executeGoogleWorkspaceTool,
  getGoogleScopeStatus,
  GOOGLE_WORKSPACE_MCP_ID,
  GOOGLE_WORKSPACE_TOOLS,
  markGoogleWorkspaceConnected,
} from '../googleWorkspace';
import {
  CatalogTemplate,
  assessStdioSafety,
  computeStdioCommandHash,
  decideMcpInstall,
  loadLocalMcpCatalog,
  registerMcpServer,
} from './part1';

const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'lan', caller: 'manager' });

export async function autonomousDiscoverAndInstallMcp(opts: {
  capabilityQuery: string;
  catalogUrl?: string;
  catalogPath?: string;
  catalogItems?: CatalogTemplate[];
  sourceOrigin?: string;
  autoTest?: boolean;
  fetchImpl?: typeof fetch;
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
    return {
      installed: [],
      pendingApprovals: [],
      skipped: ['Üres képesség-lekérdezés.'],
      candidateCount: 0,
    };
  }

  const state = getState();
  const effectiveCatalogUrl =
    opts.catalogUrl?.trim() || (!opts.catalogItems ? state.settings.mcpCatalogUrl?.trim() : '');
  const catalog: Array<{ item: CatalogTemplate; serverResolvedOrigin: string }> = [];

  // SECURITY: Caller/request sourceOrigin is ALWAYS ignored.
  // Inline catalog items are ALWAYS untrusted ('inline_untrusted').
  if (opts.catalogItems && opts.catalogItems.length > 0) {
    catalog.push(
      ...opts.catalogItems.map((item) => ({ item, serverResolvedOrigin: 'inline_untrusted' }))
    );
  }

  // External catalog URL resolves origin exclusively from actual fetched URL (after redirects).
  if (effectiveCatalogUrl) {
    const fetched = await fetchExternalCatalogWithOrigin(effectiveCatalogUrl, opts.fetchImpl);
    catalog.push(
      ...fetched.items.map((item) => ({ item, serverResolvedOrigin: fetched.resolvedOrigin }))
    );
  }

  // 'local_catalog' origin is resolved strictly from disk catalog file.
  if (!opts.catalogItems && !effectiveCatalogUrl) {
    const localItems = loadLocalMcpCatalog(opts.catalogPath);
    catalog.push(...localItems.map((item) => ({ item, serverResolvedOrigin: 'local_catalog' })));
  }

  const existingNames = new Set(getState().mcpServers.map((m) => m.name.toLowerCase()));
  const existingPendingNames = new Set(
    (getState().mcpPendingInstalls || [])
      .filter((p) => p.status === 'pending')
      .map((p) => p.name.toLowerCase())
  );
  const installed: McpServer[] = [];
  const pendingApprovals: McpPendingInstall[] = [];
  const skipped: string[] = [];

  for (const { item, serverResolvedOrigin } of catalog) {
    if (item.kind !== 'mcp' && item.kind !== undefined) continue;
    const hay =
      `${item.name} ${item.description} ${(item.capabilities || []).join(' ')}`.toLowerCase();
    const matches = queryTerms.some((term) => hay.includes(term));
    if (!matches) continue;
    const lowerName = item.name.trim().toLowerCase();
    if (existingNames.has(lowerName)) {
      skipped.push(`${item.name} (már telepítve)`);
      continue;
    }

    const decision = decideMcpInstall(item, serverResolvedOrigin, {
      mode: 'auto_discover',
      capabilityQuery: opts.capabilityQuery,
    });
    const { evaluation } = decision;

    if (decision.action !== 'install') {
      if (existingPendingNames.has(lowerName)) {
        skipped.push(`${item.name} (jóváhagyásra vár)`);
        continue;
      }
      const approval = createApprovalRequest({
        type: 'sensitive_selfmod',
        title: `MCP telepítés jóváhagyás: ${item.name}`,
        commandOrTarget: redactLeakedSecrets(
          `${item.name} (${decision.resolvedOrigin}${item.transport === 'stdio' ? `, cmd=${item.command} ${(item.args || []).join(' ')}` : `, url=${item.endpointUrl}`})`
        ).redacted,
        requestedBy: 'mcp-autodiscover',
        impactSummary: evaluation.trustedSource
          ? `Kézi jóváhagyás szükséges az MCP telepítéséhez: ${decision.decisionReason} (${evaluation.rationale})`
          : `NEM WHITELISTELT KÜLSŐ MCP FORRÁS — Tulajdonosi jóváhagyás kötelező még Totális Autonómia módban is: ${decision.decisionReason} (${evaluation.rationale})`,
      });

      const pending: McpPendingInstall = {
        id: `mcppend-${crypto.randomUUID().slice(0, 8)}`,
        approvalId: approval.id,
        name: item.name.trim(),
        description: (item.description || '').trim(),
        endpointUrl: item.endpointUrl,
        transport: item.transport || 'http',
        command: item.command,
        args: item.args,
        authType: item.authType || 'none',
        sourceOrigin: decision.resolvedOrigin,
        requestedPermissions: evaluation.requestedPermissions,
        riskLevel: evaluation.riskLevel,
        estimatedCostNote: evaluation.estimatedCostNote,
        capabilities: item.capabilities,
        worthIt: evaluation.worthIt,
        rationale: evaluation.rationale,
        status: 'pending',
        commandHash: decision.commandHash,
        decisionReason: decision.decisionReason,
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
        message: redactLeakedSecrets(
          `MCP telepítés jóváhagyási sorba téve (${item.name}, forrás=${decision.resolvedOrigin}, kockázat=${evaluation.riskLevel}, parancs=${item.command || '-'} ${(item.args || []).join(' ')}): ${decision.decisionReason}`
        ).redacted,
        verifiedExecution: true,
      });
      continue;
    }

    const created = registerMcpServer(
      {
        name: item.name,
        description: item.description || '',
        endpointUrl: item.endpointUrl,
        transport: item.transport || 'http',
        command: item.command,
        args: item.args,
        authType: item.authType || 'none',
        capabilities: item.capabilities,
        autoDiscovered: true,
        enabled: true,
        sourceType: decision.sourceType,
        sourceOrigin: decision.resolvedOrigin,
        requestedPermissions: evaluation.requestedPermissions,
        riskLevel: evaluation.riskLevel,
        estimatedCostNote: evaluation.estimatedCostNote,
        trustedSource: evaluation.trustedSource,
        approvedCommandHash: decision.commandHash,
        decisionReason: decision.decisionReason,
      },
      decision
    );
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
    const template: CatalogTemplate = {
      name: pending.name,
      description: pending.description,
      endpointUrl: pending.endpointUrl,
      authType: pending.authType,
      transport: pending.transport,
      command: pending.command,
      args: pending.args,
      kind: 'mcp',
      capabilities: pending.capabilities,
      requestedPermissions: pending.requestedPermissions,
      riskLevel: pending.riskLevel,
      estimatedCostNote: pending.estimatedCostNote,
    };
    const gateDecision = decideMcpInstall(template, pending.sourceOrigin, {
      mode: 'pending_approval',
    });
    installed = registerMcpServer(
      {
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
        sourceType: gateDecision.sourceType,
        sourceOrigin: gateDecision.resolvedOrigin,
        requestedPermissions: gateDecision.evaluation.requestedPermissions,
        riskLevel: gateDecision.evaluation.riskLevel,
        estimatedCostNote: gateDecision.evaluation.estimatedCostNote,
        trustedSource: gateDecision.evaluation.trustedSource,
        approvedCommandHash: pending.commandHash || gateDecision.commandHash,
        decisionReason: gateDecision.decisionReason,
      },
      gateDecision
    );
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
    message: redactLeakedSecrets(
      `MCP függő telepítés ${decision === 'approved' ? 'jóváhagyva és telepítve' : 'elutasítva'}: ${pending.name} (forrás=${pending.sourceOrigin}, kockázat=${pending.riskLevel}, parancs=${pending.command || '-'} ${(pending.args || []).join(' ')})`
    ).redacted,
    verifiedExecution: true,
  });

  return { pending: updatedPending, installed };
}

export function updateMcpCredentials(
  mcpId: string,
  creds: Record<string, string>
): McpServer | null {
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

function verifyCommandHashTimingSafe(
  approvedHash: string | undefined,
  currentHash: string
): boolean {
  if (!approvedHash || !/^[0-9a-f]{64}$/i.test(approvedHash)) return false;
  const bufA = Buffer.from(approvedHash.toLowerCase(), 'hex');
  const bufB = Buffer.from(currentHash.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function assertStdioMcpExecutionAllowed(srv: McpServer): void {
  const command = String(srv.command || '').trim();
  const args = Array.isArray(srv.args) ? srv.args.map((a) => String(a).trim()).filter(Boolean) : [];
  assertHostPermission(`mcp:stdio:${command}`);
  if (!command || !/^[a-zA-Z0-9_./-]+$/.test(command)) {
    throw new Error(`Érvénytelen vagy tiltott MCP stdio parancsnév: ${command}`);
  }

  const safety = assessStdioSafety(command, args);
  const currentHash = computeStdioCommandHash(command, args);
  const hasApprovedHash = Boolean(srv.approvedCommandHash);
  const hashMatches = verifyCommandHashTimingSafe(srv.approvedCommandHash, currentHash);

  if (!safety.safe) {
    if (!hashMatches) {
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'mcp-stdio-guard',
        sourceAgentName: 'MCP Stdio Őr',
        message: redactLeakedSecrets(
          `Blokkolt jóváhagyás nélküli vagy módosított stdio MCP parancsfuttatás (${srv.name}): parancs=${command} ${args.join(' ')} (${safety.reasons.join('; ')})`
        ).redacted,
        verifiedExecution: true,
      });
      throw new Error(
        `MCP stdio futtatás megtagadva (${srv.name}): a shell/interpreter parancs vagy argumentumok nem rendelkeznek érvényes jóváhagyási hash-sel — tulajdonosi jóváhagyás szükséges.`
      );
    }
  } else if (hasApprovedHash && !hashMatches) {
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'mcp-stdio-guard',
      sourceAgentName: 'MCP Stdio Őr',
      message: redactLeakedSecrets(
        `Blokkolt módosított stdio MCP parancsfuttatás (${srv.name}): jóváhagyás utáni parancs/argumentum változás észlelve.`
      ).redacted,
      verifiedExecution: true,
    });
    throw new Error(
      `MCP stdio futtatás megtagadva (${srv.name}): a parancs vagy az argumentumok megváltoztak a jóváhagyás óta — újbóli jóváhagyás szükséges.`
    );
  }
}

export async function invokeStdioJsonRpc(
  command: string,
  args: string[],
  method: string,
  params: Record<string, unknown>,
  envOverrides?: Record<string, string>,
  approvedCommandHash?: string
): Promise<{ result?: unknown; error?: { message?: string } }> {
  assertHostPermission(`mcp:stdio:${command}`);
  const cleanCommand = command.trim();
  const cleanArgs = Array.isArray(args) ? args.map((a) => String(a).trim()).filter(Boolean) : [];
  if (!/^[a-zA-Z0-9_./-]+$/.test(cleanCommand)) {
    throw new Error(`Érvénytelen vagy tiltott MCP stdio parancsnév: ${command}`);
  }
  const safety = assessStdioSafety(cleanCommand, cleanArgs);
  const currentHash = computeStdioCommandHash(cleanCommand, cleanArgs);
  const hashMatches = verifyCommandHashTimingSafe(approvedCommandHash, currentHash);
  if (!safety.safe && !hashMatches) {
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'mcp-stdio-guard',
      sourceAgentName: 'MCP Stdio Őr',
      message: redactLeakedSecrets(
        `invokeStdioJsonRpc blokkolva (${cleanCommand} ${cleanArgs.join(' ')}): ${safety.reasons.join('; ')}`
      ).redacted,
      verifiedExecution: true,
    });
    throw new Error(
      `MCP stdio futtatás megtagadva: tiltott shell/interpreter parancs vagy módosított argumentumok (${cleanCommand}).`
    );
  }
  if (approvedCommandHash && !hashMatches) {
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'mcp-stdio-guard',
      sourceAgentName: 'MCP Stdio Őr',
      message: redactLeakedSecrets(
        `invokeStdioJsonRpc blokkolva: approvedCommandHash eltérés (${cleanCommand} ${cleanArgs.join(' ')})`
      ).redacted,
      verifiedExecution: true,
    });
    throw new Error(
      `MCP stdio futtatás megtagadva: jóváhagyott parancs-hash eltérés (${cleanCommand}).`
    );
  }
  const safeBaseEnv: Record<string, string> = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: process.env.HOME || '/tmp',
    LANG: process.env.LANG || 'C.UTF-8',
    NODE_ENV: process.env.NODE_ENV || 'production',
  };
  return new Promise((resolve, reject) => {
    const child = spawn(cleanCommand, cleanArgs, {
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
          const msg = JSON.parse(trimmed) as {
            id?: number;
            result?: unknown;
            error?: { message?: string };
          };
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
        reject(
          new Error(
            `stdio MCP folyamat kilépett (code=${code}): ${redactLeakedSecrets(stderrBuf).redacted.slice(0, 200)}`
          )
        );
      }
    });

    const initMsg = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'novaswarm', version: '2.0.0' },
      },
    });
    const notifyMsg = JSON.stringify({
      jsonrpc: '2.0',
      method: 'notifications/initialized',
      params: {},
    });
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
  if (srv.enabled === false) {
    throw new Error(`Az MCP szerver ki van kapcsolva: ${srv.name}`);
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
      assertStdioMcpExecutionAllowed(srv);
      const resp = await invokeStdioJsonRpc(
        srv.command,
        srv.args || [],
        'tools/list',
        {},
        creds || undefined,
        srv.approvedCommandHash
      );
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
      const res = await __sf(srv.endpointUrl, {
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

export async function fetchExternalCatalogWithOrigin(
  catalogUrl: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ items: CatalogTemplate[]; resolvedOrigin: string }> {
  const urlCheck = validateSafeOutboundUrl(catalogUrl);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.reason || 'Tiltott katalógus URL (SSRF védelem).');
  }
  const res = await fetchImpl(catalogUrl, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) {
    throw new Error(`Külső katalógus lekérése sikertelen: HTTP ${res.status}`);
  }
  const resolvedOrigin = res.url && res.url.trim() ? res.url.trim() : catalogUrl;
  const resolvedCheck = validateSafeOutboundUrl(resolvedOrigin);
  if (!resolvedCheck.ok) {
    throw new Error(resolvedCheck.reason || 'Tiltott átirányítási katalógus URL (SSRF védelem).');
  }
  const json = (await res.json()) as { items?: CatalogTemplate[] } | CatalogTemplate[];
  const items = Array.isArray(json) ? json : (json.items ?? []);
  return {
    resolvedOrigin,
    items: items.filter(
      (item) =>
        item &&
        typeof item.name === 'string' &&
        (typeof item.endpointUrl === 'string' || typeof item.command === 'string')
    ),
  };
}

export async function fetchExternalCatalog(
  catalogUrl: string,
  fetchImpl: typeof fetch = fetch
): Promise<CatalogTemplate[]> {
  const { items } = await fetchExternalCatalogWithOrigin(catalogUrl, fetchImpl);
  return items;
}

export function buildGoogleOAuthUrl(redirectUri: string): {
  configured: boolean;
  url: string | null;
  reason?: string;
  requiredScopes: string[];
  missingScopes: string[];
  reauthRequired: boolean;
} {
  const scopeStatus = getGoogleScopeStatus(GOOGLE_WORKSPACE_MCP_ID);
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return {
      configured: false,
      url: null,
      reason:
        'Nincs konfigurálva GOOGLE_CLIENT_ID a szerver környezetben (.env). Valós OAuth2 hitelesítéshez add meg a Google Cloud OAuth2 kliens adatait.',
      requiredScopes: [...GOOGLE_WORKSPACE_SCOPES],
      missingScopes: scopeStatus.missingScopes,
      reauthRequired: scopeStatus.reauthRequired,
    };
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    // Single source of truth: shared/googleScopes.ts (auth URL, scope checks, UI).
    scope: GOOGLE_WORKSPACE_SCOPE_STRING,
  });
  return {
    configured: true,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    requiredScopes: [...GOOGLE_WORKSPACE_SCOPES],
    missingScopes: scopeStatus.missingScopes,
    reauthRequired: scopeStatus.reauthRequired,
  };
}
