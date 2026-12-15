import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  McpAuthType,
  McpPendingInstall,
  McpServer,
  McpTransport,
} from '../../../shared/types';
import { redactLeakedSecrets, validateSafeOutboundUrl } from '../../security/egressAndCrypto';
import {
  appendAuditLog,
  createApprovalRequest,
  deleteMcpCredentialSecret,
  getMcpCredentialSecret,
  getState,
  setMcpCredentialSecret,
  updateState,
} from '../../state/store';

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

export interface StdioSafetyAssessment {
  safe: boolean;
  reasons: string[];
  normalizedCommand: string;
  normalizedArgs: string[];
}

export interface McpInstallDecision {
  action: 'install' | 'require_approval';
  evaluation: McpCandidateEvaluation;
  sourceType: McpServer['sourceType'];
  resolvedOrigin: string;
  commandHash?: string;
  decisionReason: string;
  readonly [MCP_DECISION_TOKEN]: symbol;
}

const MCP_DECISION_TOKEN = Symbol('MCP_DECISION_GATE_TOKEN');
const MCP_GATE_PROOF = Symbol('MCP_DECISION_GATE_PROOF');

const FORBIDDEN_STDIO_INTERPRETERS = new Set([
  'sh',
  'bash',
  'dash',
  'zsh',
  'fish',
  'ksh',
  'csh',
  'env',
  'node',
  'nodejs',
  'python',
  'python3',
  'perl',
  'ruby',
  'php',
  'lua',
  'deno',
  'bun',
  'npx',
  'pnpm',
  'yarn',
  'uv',
  'uvx',
  'pipx',
  'java',
  'powershell',
  'pwsh',
  'busybox',
]);

const VERSIONED_INTERPRETER_RE =
  /^(python|node|nodejs|perl|ruby|php|lua|java|powershell|pwsh|deno|bun)\d+(?:\.\d+)*$/i;

const SHELL_META_RE = /[;&|`$<>()\r\n]/;

const RISK_RANK: Record<'low' | 'medium' | 'high', number> = {
  low: 0,
  medium: 1,
  high: 2,
};

function stripExeSuffix(name: string): string {
  return name.replace(/\.(exe|cmd|bat)$/i, '');
}

export function computeStdioCommandHash(command: string, args: string[] = []): string {
  const normalizedCommand = command.trim();
  const normalizedArgs = args.map((a) => String(a).trim()).filter(Boolean);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ command: normalizedCommand, args: normalizedArgs }))
    .digest('hex');
}

export function assessStdioSafety(command?: string, args?: string[]): StdioSafetyAssessment {
  const normalizedCommand = String(command || '').trim();
  const normalizedArgs = Array.isArray(args)
    ? args.map((a) => String(a).trim()).filter(Boolean)
    : [];
  const reasons: string[] = [];

  if (!normalizedCommand) {
    reasons.push('Hiányzó stdio parancs');
    return { safe: false, reasons, normalizedCommand, normalizedArgs };
  }

  if (!/^[a-zA-Z0-9_./-]+$/.test(normalizedCommand) || SHELL_META_RE.test(normalizedCommand)) {
    reasons.push(`Érvénytelen vagy tiltott karakterek a parancsban (${normalizedCommand})`);
  }

  const baseName = stripExeSuffix(
    path.posix.basename(normalizedCommand.replace(/\\/g, '/')).toLowerCase()
  );
  if (FORBIDDEN_STDIO_INTERPRETERS.has(baseName) || VERSIONED_INTERPRETER_RE.test(baseName)) {
    reasons.push(`Tiltott/magas kockázatú shell vagy interpreter parancs (${baseName})`);
  }

  for (const arg of normalizedArgs) {
    if (SHELL_META_RE.test(arg)) {
      reasons.push(`Shell metakarakter az argumentumban (${arg.slice(0, 32)})`);
    }
    if (
      arg === '-c' ||
      arg === '-e' ||
      arg === '--eval' ||
      arg === '--exec' ||
      /^-([ce])=/i.test(arg) ||
      /^--(eval|exec)=/i.test(arg) ||
      /^-[a-zA-Z]*[ce]$/.test(arg)
    ) {
      reasons.push(`Veszélyes végrehajtási kapcsoló az argumentumban (${arg})`);
    }
  }

  return {
    safe: reasons.length === 0,
    reasons,
    normalizedCommand,
    normalizedArgs,
  };
}

function parseStrictWhitelistUrl(raw: string): {
  scheme: 'http' | 'https';
  host: string;
  port: string;
  pathname: string;
  search: string;
  normalized: string;
} | null {
  if (!raw || /\s/.test(raw)) return null;
  if (raw.includes('#') || raw.includes('\\')) return null;
  const lowerRaw = raw.toLowerCase();
  if (lowerRaw.includes('%2e') || lowerRaw.includes('%2f') || lowerRaw.includes('%5c')) return null;

  const schemeMatch = lowerRaw.match(/^(https?):\/\/([^/?#]*)(.*)$/);
  if (!schemeMatch) return null;
  const rawAuthority = schemeMatch[2];
  const rawRest = schemeMatch[3] || '/';
  if (!rawAuthority || rawAuthority.includes('@')) return null;
  const rawPathOnly = rawRest.split('?')[0] || '/';
  if (/\/\/|\/\.(\/|$)|\/\.\.(\/|$)/.test(rawPathOnly)) return null;

  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password || u.hash) return null;
  const scheme = u.protocol.slice(0, -1) as 'http' | 'https';
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return null;
  const port = u.port || (scheme === 'https' ? '443' : '80');
  const pathname = u.pathname || '/';
  const segs = pathname.split('/');
  for (let i = 1; i < segs.length; i++) {
    const seg = segs[i];
    if (seg === '.' || seg === '..') return null;
    if (seg === '' && i < segs.length - 1) return null;
  }
  const search = u.search || '';
  return {
    scheme,
    host,
    port,
    pathname,
    search,
    normalized: `${scheme}://${host}:${port}${pathname}${search}`,
  };
}

export function loadLocalMcpCatalog(catalogPath?: string): CatalogTemplate[] {
  const configured =
    catalogPath?.trim() || getState().settings.mcpCatalogPath?.trim() || 'config/mcp-catalog.json';
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
  if (!fs.existsSync(resolved)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(resolved, 'utf8');
    const parsed = JSON.parse(raw) as { items?: CatalogTemplate[] } | CatalogTemplate[];
    const items = Array.isArray(parsed) ? parsed : (parsed.items ?? []);
    return items.filter(
      (item) =>
        item &&
        typeof item.name === 'string' &&
        (typeof item.endpointUrl === 'string' || typeof item.command === 'string')
    );
  } catch {
    return [];
  }
}

export function isCatalogSourceWhitelisted(sourceOrigin: string): boolean {
  const clean = String(sourceOrigin || '').trim();
  if (!clean || clean === 'inline_untrusted' || clean.startsWith('local:')) {
    return false;
  }
  if (clean === 'local_catalog') {
    return true;
  }

  const cand = parseStrictWhitelistUrl(clean);
  if (!cand) return false;

  const whitelist = getState().settings.mcpWhitelistedCatalogSources || [];
  for (const entry of whitelist) {
    const w = String(entry || '').trim();
    if (!w) continue;
    const wl = parseStrictWhitelistUrl(w);
    if (!wl) continue;
    if (cand.scheme !== wl.scheme || cand.host !== wl.host || cand.port !== wl.port) continue;
    if (cand.normalized === wl.normalized) return true;
    // Origin-level wildcard forbidden: path '/' only matches exact root
    if (wl.pathname === '/') continue;
    // Path-boundary-delimited prefix match without query smuggling
    if (wl.search !== '' || cand.search !== '') continue;
    if (wl.pathname.endsWith('/')) {
      if (cand.pathname.startsWith(wl.pathname)) return true;
    } else if (cand.pathname.startsWith(`${wl.pathname}/`)) {
      return true;
    }
  }
  return false;
}

export function isStdioCommandAllowlisted(command?: string): boolean {
  const clean = String(command || '').trim();
  if (!clean) return false;
  const allowlist = getState().settings.mcpWhitelistedStdioCommands || [];
  if (allowlist.length === 0) return false;
  const baseName = path.posix.basename(clean.replace(/\\/g, '/')).toLowerCase();
  return allowlist.some((entry) => {
    const e = String(entry || '').trim();
    if (!e) return false;
    return e === clean || e.toLowerCase() === baseName;
  });
}

export function isHttpHostAllowlisted(endpointUrl?: string): boolean {
  const raw = String(endpointUrl || '').trim();
  if (!raw) return false;
  const allowlist = getState().settings.mcpWhitelistedHttpHosts || [];
  if (allowlist.length === 0) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const port = u.port || (u.protocol === 'https:' ? '443' : '80');
    const hostPort = `${host}:${port}`;
    return allowlist.some((entry) => {
      const e = String(entry || '')
        .trim()
        .toLowerCase();
      return e === host || e === hostPort;
    });
  } catch {
    return false;
  }
}

export function evaluateMcpCandidate(
  item: CatalogTemplate,
  serverResolvedOrigin: string,
  capabilityQuery?: string
): McpCandidateEvaluation {
  const trustedSource = isCatalogSourceWhitelisted(serverResolvedOrigin);
  const transport: McpTransport = item.transport || 'http';
  const perms =
    Array.isArray(item.requestedPermissions) && item.requestedPermissions.length > 0
      ? item.requestedPermissions.map((p) => String(p).trim()).filter(Boolean)
      : transport === 'stdio'
        ? ['process:stdio']
        : ['net:outbound'];

  const hasDangerousPerm = perms.some((p) => /write|exec|shell|admin|sudo|root|\*/i.test(p));

  let computedRisk: 'low' | 'medium' | 'high' = 'low';
  const riskNotes: string[] = [];

  if (transport === 'stdio') {
    const safety = assessStdioSafety(item.command, item.args);
    if (!safety.safe) {
      computedRisk = 'high';
      if (!perms.includes('host_exec')) {
        perms.push('host_exec');
      }
      riskNotes.push(...safety.reasons);
    } else if (hasDangerousPerm) {
      computedRisk = 'high';
    }
  } else {
    const urlCheck = validateSafeOutboundUrl(item.endpointUrl || '');
    if (!urlCheck.ok) {
      computedRisk = 'high';
      riskNotes.push(urlCheck.reason || 'Tiltott URL');
    } else if (hasDangerousPerm) {
      computedRisk = 'high';
    }
  }

  // Item's own riskLevel can ONLY escalate risk (never downgrade server-computed risk)
  const itemRisk =
    item.riskLevel === 'high' || item.riskLevel === 'medium' || item.riskLevel === 'low'
      ? item.riskLevel
      : 'low';
  const riskLevel: 'low' | 'medium' | 'high' =
    RISK_RANK[itemRisk] > RISK_RANK[computedRisk] ? itemRisk : computedRisk;

  const estimatedCostNote = item.estimatedCostNote?.trim() || 'Ingyenes / konfigurációtól függő';

  let matchesQuery = true;
  if (capabilityQuery?.trim()) {
    const terms = capabilityQuery
      .toLowerCase()
      .split(/[^a-z0-9áéíóöőúüű_-]+/i)
      .filter((t) => t.length >= 2);
    const hay =
      `${item.name} ${item.description} ${(item.capabilities || []).join(' ')}`.toLowerCase();
    matchesQuery = terms.length === 0 || terms.some((t) => hay.includes(t));
  }

  const worthIt = matchesQuery && !(riskLevel === 'high' && !trustedSource);
  const rationaleParts = [
    trustedSource
      ? `Megbízható forrás (${serverResolvedOrigin})`
      : `Nem ellenőrzött forrás (${serverResolvedOrigin})`,
    `Kockázat: ${riskLevel}${riskNotes.length ? ` (${riskNotes.join('; ')})` : ''}`,
    `Engedélyek: ${perms.join(', ')}`,
    `Költség: ${estimatedCostNote}`,
  ];
  return {
    trustedSource,
    riskLevel,
    requestedPermissions: perms,
    estimatedCostNote,
    worthIt,
    rationale: redactLeakedSecrets(rationaleParts.join(' · ')).redacted,
  };
}

export function decideMcpInstall(
  item: CatalogTemplate,
  serverResolvedOrigin: string,
  opts?: {
    mode?: 'auto_discover' | 'manual_register' | 'pending_approval';
    capabilityQuery?: string;
  }
): McpInstallDecision {
  const mode = opts?.mode || 'auto_discover';
  const transport: McpTransport = item.transport || 'http';
  const resolvedOrigin = String(serverResolvedOrigin || '').trim() || 'inline_untrusted';
  const evaluation = evaluateMcpCandidate(item, resolvedOrigin, opts?.capabilityQuery);
  const commandHash =
    transport === 'stdio' && item.command?.trim()
      ? computeStdioCommandHash(item.command, item.args || [])
      : undefined;

  if (transport === 'http') {
    const urlCheck = validateSafeOutboundUrl(item.endpointUrl || '');
    if (!urlCheck.ok) {
      return {
        action: 'require_approval',
        evaluation: { ...evaluation, riskLevel: 'high' },
        sourceType: 'external_url',
        resolvedOrigin,
        commandHash,
        decisionReason: urlCheck.reason || 'Tiltott HTTP MCP végpont URL (SSRF védelem).',
        [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
      };
    }
  } else if (!item.command?.trim()) {
    return {
      action: 'require_approval',
      evaluation: { ...evaluation, riskLevel: 'high' },
      sourceType: 'external_url',
      resolvedOrigin,
      commandHash,
      decisionReason: 'Hiányzó stdio parancs.',
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }

  let sourceType: McpServer['sourceType'] = 'external_url';
  if (mode === 'manual_register' && resolvedOrigin === 'manual') {
    sourceType = 'manual';
  } else if (resolvedOrigin === 'local_catalog' && evaluation.trustedSource) {
    sourceType = 'local_catalog';
  } else if (evaluation.trustedSource) {
    sourceType = 'whitelisted_url';
  } else {
    sourceType = 'external_url';
  }

  if (mode === 'pending_approval') {
    return {
      action: 'install',
      evaluation,
      sourceType,
      resolvedOrigin,
      commandHash,
      decisionReason: `Tulajdonosi jóváhagyással engedélyezve (${evaluation.rationale})`,
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }

  if (mode === 'manual_register') {
    if (transport === 'http' && evaluation.riskLevel !== 'high') {
      return {
        action: 'install',
        evaluation,
        sourceType: 'manual',
        resolvedOrigin: 'manual',
        commandHash,
        decisionReason: `Kézi HTTP MCP regisztráció (${evaluation.riskLevel} kockázat)`,
        [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
      };
    }
    if (
      transport === 'stdio' &&
      evaluation.riskLevel === 'low' &&
      isStdioCommandAllowlisted(item.command)
    ) {
      return {
        action: 'install',
        evaluation,
        sourceType: 'manual',
        resolvedOrigin: 'manual',
        commandHash,
        decisionReason: `Kézi engedélylistás stdio MCP regisztráció (${item.command})`,
        [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
      };
    }
    return {
      action: 'require_approval',
      evaluation,
      sourceType: 'manual',
      resolvedOrigin: 'manual',
      commandHash,
      decisionReason:
        transport === 'stdio'
          ? `Kézi stdio MCP (${item.command || ''}) tulajdonosi jóváhagyást igényel (${evaluation.rationale})`
          : `Magas kockázatú kézi MCP tulajdonosi jóváhagyást igényel (${evaluation.rationale})`,
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }

  // mode === 'auto_discover'
  const state = getState();
  const autoDiscoverAllowed = state.settings.mcpAutoDiscoverEnabled === true;
  if (!autoDiscoverAllowed) {
    return {
      action: 'require_approval',
      evaluation,
      sourceType,
      resolvedOrigin,
      commandHash,
      decisionReason: 'mcpAutoDiscoverEnabled=false — automatikus telepítés letiltva',
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }
  if (!evaluation.trustedSource) {
    return {
      action: 'require_approval',
      evaluation,
      sourceType,
      resolvedOrigin,
      commandHash,
      decisionReason: `Nem fehérlistás forrás (${resolvedOrigin}) — jóváhagyás kötelező Totális Autonómiában is`,
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }
  if (evaluation.riskLevel !== 'low') {
    return {
      action: 'require_approval',
      evaluation,
      sourceType,
      resolvedOrigin,
      commandHash,
      decisionReason: `Közepes/magas szerver által számolt kockázat (${evaluation.riskLevel}) — jóváhagyás kötelező`,
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }
  if (transport === 'stdio' && !isStdioCommandAllowlisted(item.command)) {
    return {
      action: 'require_approval',
      evaluation,
      sourceType,
      resolvedOrigin,
      commandHash,
      decisionReason: `Az stdio parancs (${item.command}) nincs a settings.mcpWhitelistedStdioCommands listán`,
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }
  if (transport === 'http' && !isHttpHostAllowlisted(item.endpointUrl)) {
    return {
      action: 'require_approval',
      evaluation,
      sourceType,
      resolvedOrigin,
      commandHash,
      decisionReason: `A HTTP végpont hostja (${item.endpointUrl}) nincs a settings.mcpWhitelistedHttpHosts listán`,
      [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
    };
  }

  return {
    action: 'install',
    evaluation,
    sourceType,
    resolvedOrigin,
    commandHash,
    decisionReason: `Megbízható forrás + low kockázat + engedélylistás célpont (${resolvedOrigin})`,
    [MCP_DECISION_TOKEN]: MCP_GATE_PROOF,
  };
}

export function registerMcpServer(
  input: {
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
    approvedCommandHash?: string;
    decisionReason?: string;
  },
  gateDecision?: McpInstallDecision
): McpServer {
  const transport: McpTransport = input.transport || 'http';
  const hasValidGateToken = Boolean(
    gateDecision && gateDecision[MCP_DECISION_TOKEN] === MCP_GATE_PROOF
  );

  let effectiveDecision = gateDecision;
  if (!hasValidGateToken) {
    // Direct un-gated calls cannot bypass decideMcpInstall or spoof trusted origin
    const template: CatalogTemplate = {
      name: input.name,
      description: input.description || '',
      endpointUrl:
        input.endpointUrl || (transport === 'stdio' ? `stdio://${input.command || ''}` : ''),
      authType: input.authType || 'none',
      transport,
      command: input.command,
      args: input.args,
      kind: 'mcp',
      capabilities: input.capabilities,
      requestedPermissions: input.requestedPermissions,
      riskLevel: input.riskLevel,
      estimatedCostNote: input.estimatedCostNote,
    };
    const forcedOrigin = input.autoDiscovered ? 'inline_untrusted' : 'manual';
    const forcedMode = input.autoDiscovered ? 'auto_discover' : 'manual_register';
    effectiveDecision = decideMcpInstall(template, forcedOrigin, { mode: forcedMode });
    if (effectiveDecision.action === 'require_approval') {
      appendAuditLog({
        type: 'security',
        sourceAgentId: 'mcp-gate',
        sourceAgentName: 'MCP Biztonsági Kapu',
        message: redactLeakedSecrets(
          `Közvetlen MCP regisztráció megtagadva (${input.name}, ok: ${effectiveDecision.decisionReason})`
        ).redacted,
        verifiedExecution: true,
      });
      throw new Error(`MCP telepítés jóváhagyást igényel: ${effectiveDecision.decisionReason}`);
    }
  } else if (effectiveDecision!.action === 'require_approval') {
    throw new Error(`MCP telepítés jóváhagyást igényel: ${effectiveDecision!.decisionReason}`);
  }

  const dec = effectiveDecision!;
  const server: McpServer = {
    id: `mcp-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    description: input.description.trim(),
    endpointUrl: (
      input.endpointUrl || (transport === 'stdio' ? `stdio://${input.command || ''}` : '')
    ).trim(),
    transport,
    command: input.command?.trim() || undefined,
    args: Array.isArray(input.args)
      ? input.args.map((a) => String(a).trim()).filter(Boolean)
      : undefined,
    authType: input.authType,
    hasCredentials: false,
    oauthConfigured: false,
    status: input.authType === 'oauth2' ? 'not_configured' : 'untested',
    enabled: input.enabled ?? true,
    capabilities: Array.isArray(input.capabilities)
      ? input.capabilities.map((c) => c.trim()).filter(Boolean)
      : undefined,
    metrics: { totalCalls: 0, successCalls: 0, avgLatencyMs: 0, lastCalledAt: null },
    roiVerdict: 'untested',
    autoDiscovered: Boolean(input.autoDiscovered),
    sourceType: dec.sourceType,
    sourceOrigin: dec.resolvedOrigin,
    requestedPermissions: dec.evaluation.requestedPermissions,
    riskLevel: dec.evaluation.riskLevel,
    estimatedCostNote: dec.evaluation.estimatedCostNote,
    trustedSource: dec.evaluation.trustedSource,
    approvedCommandHash: input.approvedCommandHash || dec.commandHash,
    decisionReason: dec.decisionReason,
    lastCheckedAt: null,
    lastCheckMessage:
      input.authType === 'oauth2'
        ? 'Nincs bekötve — OAuth2 hitelesítés szükséges'
        : 'Még nem tesztelve — kattints a Kapcsolat tesztelése gombra',
  };

  updateState((s) => {
    s.mcpServers.push(server);
  });

  const targetSummary =
    transport === 'stdio'
      ? `${server.command} ${(server.args || []).join(' ')}`
      : server.endpointUrl;
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'mcp-manager',
    sourceAgentName: 'MCP Kezelő',
    message: redactLeakedSecrets(
      `MCP szerver telepítve (${transport}, forrás=${dec.resolvedOrigin}, kockázat=${dec.evaluation.riskLevel}): ${server.name} (${targetSummary}) — ${dec.decisionReason}`
    ).redacted,
    verifiedExecution: true,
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
    const prev = srv.metrics ?? {
      totalCalls: 0,
      successCalls: 0,
      avgLatencyMs: 0,
      lastCalledAt: null,
    };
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
