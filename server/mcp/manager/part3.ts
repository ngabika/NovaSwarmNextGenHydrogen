import { safeFetch } from '../../security/safeFetch';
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
import { recordMcpCallOutcome } from './part1';
import { assertStdioMcpExecutionAllowed, invokeStdioJsonRpc } from './part2';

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
  if (srv.enabled === false) throw new Error(`Az MCP szerver ki van kapcsolva: ${srv.name}`);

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
  if (srv.enabled === false) throw new Error(`Az MCP szerver ki van kapcsolva: ${srv.name}`);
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
