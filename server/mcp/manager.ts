import { safeFetch } from '../security/safeFetch';

const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'lan', caller: 'manager' });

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
import {
  GOOGLE_WORKSPACE_SCOPE_STRING,
  GOOGLE_WORKSPACE_SCOPES,
  googleReauthMessage,
} from '../../shared/googleScopes';
import {
  executeGoogleWorkspaceTool,
  getGoogleScopeStatus,
  GOOGLE_WORKSPACE_MCP_ID,
  GOOGLE_WORKSPACE_TOOLS,
  markGoogleWorkspaceConnected,
} from './googleWorkspace';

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

async function invokeStdioJsonRpc(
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

export async function exchangeGoogleOAuthCode(params: {
  code: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  ok: boolean;
  status: 'connected' | 'error';
  message: string;
  hasRefreshToken?: boolean;
  missingScopes?: string[];
  reauthRequired?: boolean;
}> {
  const code = String(params.code || '').trim();
  if (!code) {
    return { ok: false, status: 'error', message: 'Hiányzó OAuth2 authorization code.' };
  }
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return {
      ok: false,
      status: 'error',
      message: 'GOOGLE_CLIENT_ID vagy GOOGLE_CLIENT_SECRET nincs konfigurálva a szerveren.',
    };
  }

  const doFetch: typeof fetch =
    params.fetchImpl ||
    ((input: string | URL | Request, init?: RequestInit) =>
      safeFetch(input.toString(), {
        ...(init as Record<string, unknown>),
        profile: 'public',
        caller: 'google-oauth',
      }));

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
  });

  try {
    const res = await doFetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      token_type?: string;
      error?: string;
      error_description?: string;
    };

    if (!res.ok || !data.access_token) {
      const errMsg = data.error_description || data.error || `HTTP ${res.status}`;
      updateState((s) => {
        const srv = s.mcpServers.find(
          (m) => m.id === GOOGLE_WORKSPACE_MCP_ID || m.isGoogleWorkspace
        );
        if (srv) {
          srv.status = 'error';
          srv.lastCheckedAt = new Date().toISOString();
          srv.lastCheckMessage = `OAuth2 token csere sikertelen: ${errMsg}`;
        }
      });
      return {
        ok: false,
        status: 'error',
        message: `Google OAuth2 token csere sikertelen: ${errMsg}`,
      };
    }

    const existing = getMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID) || {};
    const expiresInSec = Number(data.expires_in || 3600);
    const refreshToken = data.refresh_token || existing.refreshToken || '';

    setMcpCredentialSecret(GOOGLE_WORKSPACE_MCP_ID, {
      ...existing,
      accessToken: data.access_token,
      ...(refreshToken ? { refreshToken } : {}),
      tokenType: data.token_type || 'Bearer',
      scope: data.scope || existing.scope || '',
      expiresAt: new Date(Date.now() + Math.max(60, expiresInSec) * 1000).toISOString(),
    });

    markGoogleWorkspaceConnected(GOOGLE_WORKSPACE_MCP_ID);
    const scopeStatus = getGoogleScopeStatus(GOOGLE_WORKSPACE_MCP_ID);
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'google-oauth',
      sourceAgentName: 'Google OAuth2',
      message: `Google Workspace sikeresen csatlakoztatva (${refreshToken ? 'refresh tokennel' : 'refresh token nélkül'}).`,
      verifiedExecution: true,
    });

    return {
      ok: true,
      status: 'connected',
      message: scopeStatus.reauthRequired
        ? googleReauthMessage(
            scopeStatus.missingScopes,
            'Google Workspace OAuth2 csatlakoztatva, de nem minden engedélyt kaptunk meg.'
          )
        : 'Google Workspace OAuth2 sikeresen csatlakoztatva.',
      hasRefreshToken: Boolean(refreshToken),
      missingScopes: scopeStatus.missingScopes,
      reauthRequired: scopeStatus.reauthRequired,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: 'error',
      message: `Google OAuth2 callback hiba: ${msg}`,
    };
  }
}

export interface McpToolInfo {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

function buildMcpAuthHeaders(
  srv: McpServer,
  creds: Record<string, string> | null
): Record<string, string> {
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

  if (srv.isGoogleWorkspace || srv.id === GOOGLE_WORKSPACE_MCP_ID) {
    return {
      mcpId: srv.id,
      mcpName: srv.name,
      tools: GOOGLE_WORKSPACE_TOOLS,
    };
  }

  const creds = getMcpCredentialSecret(mcpId);

  if (srv.transport === 'stdio') {
    if (!srv.command?.trim()) throw new Error(`MCP stdio parancs hiányzik (${srv.name}).`);
    assertStdioMcpExecutionAllowed(srv);
    const data = (await invokeStdioJsonRpc(
      srv.command,
      srv.args || [],
      'tools/list',
      {},
      creds || undefined,
      srv.approvedCommandHash
    )) as {
      result?: { tools?: McpToolInfo[] };
      error?: { message?: string };
    };
    if (data.error?.message) throw new Error(`MCP stdio hiba (${srv.name}): ${data.error.message}`);
    const tools = data.result?.tools ?? [];
    return {
      mcpId: srv.id,
      mcpName: srv.name,
      tools: Array.isArray(tools) ? tools : [],
      raw: data,
    };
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
    if (srv.isGoogleWorkspace || srv.id === GOOGLE_WORKSPACE_MCP_ID) {
      const wsResult = await executeGoogleWorkspaceTool(
        srv.id,
        toolName.trim(),
        args,
        fetchImpl === fetch ? undefined : fetchImpl
      );
      const latencyMs = Date.now() - startedAt;
      const safeOutput = redactLeakedSecrets(wsResult.output).redacted;
      recordMcpCallOutcome(mcpId, wsResult.ok, latencyMs);
      appendAuditLog({
        type: 'action',
        sourceAgentId: 'mcp-manager',
        sourceAgentName: 'Google Workspace MCP',
        message: `MCP [${srv.name}] -> ${toolName}: ${wsResult.ok ? 'OK' : 'ERR'} (${latencyMs}ms)`,
        verifiedExecution: true,
      });
      return { ok: wsResult.ok, output: safeOutput, raw: wsResult.raw };
    }
    if (srv.transport === 'stdio') {
      if (!srv.command?.trim()) throw new Error(`MCP stdio parancs hiányzik (${srv.name}).`);
      assertStdioMcpExecutionAllowed(srv);
      data = (await invokeStdioJsonRpc(
        srv.command,
        srv.args || [],
        'tools/call',
        { name: toolName.trim(), arguments: args },
        creds || undefined,
        srv.approvedCommandHash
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
    return {
      ok: false,
      output: redactLeakedSecrets(`MCP hiba: ${data.error.message}`).redacted,
      raw: data,
    };
  }

  const resObj = data.result as
    { content?: Array<{ type?: string; text?: string }>; isError?: boolean } | undefined;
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
