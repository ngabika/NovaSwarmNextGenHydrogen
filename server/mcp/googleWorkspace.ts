import type { McpServer } from '../../shared/types';
import {
  googleReauthMessage,
  googleScopeShortName,
  isGoogleScopeInsufficientError,
  missingGoogleWorkspaceScopes,
  parseGrantedScopes,
} from '../../shared/googleScopes';
import { safeFetch } from '../security/safeFetch';
import { tagUntrustedContent } from '../security/totalAutonomy';
import {
  getMcpCredentialSecret,
  getState,
  setMcpCredentialSecret,
  updateState,
} from '../state/store';

export const GOOGLE_WORKSPACE_MCP_ID = 'mcp-google-workspace';

export interface GoogleScopeStatus {
  grantedScopes: string[];
  missingScopes: string[];
  /** True only when a token exists and its known scope lacks a required permission. */
  reauthRequired: boolean;
  hasToken: boolean;
}

export function getGoogleScopeStatus(mcpId: string = GOOGLE_WORKSPACE_MCP_ID): GoogleScopeStatus {
  const creds = getMcpCredentialSecret(mcpId);
  const grantedScopes = parseGrantedScopes(creds?.scope);
  const missingScopes = missingGoogleWorkspaceScopes(creds?.scope);
  const hasToken = Boolean(creds?.accessToken || creds?.refreshToken);
  return {
    grantedScopes,
    missingScopes,
    // Unknown (empty) scope must not block/warn: only a known, too-narrow
    // grant (e.g. an old drive.file-only token) needs re-authorization.
    reauthRequired: hasToken && grantedScopes.length > 0 && missingScopes.length > 0,
    hasToken,
  };
}

/**
 * Returns copies of the MCP server list with the Google scope summary filled
 * in from the vault, so the Web UI can show the re-authorization warning
 * immediately after an update, without waiting for a token refresh.
 * Scope strings are not secrets; tokens are never included.
 */
export function decorateGoogleWorkspaceServers(servers: McpServer[]): McpServer[] {
  const status = getGoogleScopeStatus();
  return servers.map((srv) =>
    srv.isGoogleWorkspace || srv.id === GOOGLE_WORKSPACE_MCP_ID
      ? {
          ...srv,
          googleGrantedScopes: status.grantedScopes,
          googleMissingScopes: status.missingScopes,
          googleReauthRequired: status.reauthRequired,
        }
      : srv
  );
}

function syncGoogleScopeStatusToState(mcpId: string): GoogleScopeStatus {
  const status = getGoogleScopeStatus(mcpId);
  updateState((s) => {
    const srv = s.mcpServers.find((m) => m.id === mcpId || m.isGoogleWorkspace);
    if (!srv) return;
    srv.googleGrantedScopes = status.grantedScopes;
    srv.googleMissingScopes = status.missingScopes;
    srv.googleReauthRequired = status.reauthRequired;
  });
  return status;
}

export interface GoogleWorkspaceToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const GOOGLE_WORKSPACE_TOOLS: GoogleWorkspaceToolDefinition[] = [
  {
    name: 'search_messages',
    description:
      'Gmail üzenetek keresése (Gmail query szintaxis, pl. "is:unread", "from:valaki", "számla").',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Gmail keresési kifejezés' },
        maxResults: {
          type: 'number',
          description: 'Találatok száma (alapértelmezett: 5, max: 10)',
        },
      },
    },
  },
  {
    name: 'get_message',
    description: 'Egy konkrét Gmail levél fejléceinek és törzsének lekérése messageId alapján.',
    inputSchema: {
      type: 'object',
      properties: {
        messageId: { type: 'string', description: 'Gmail üzenet azonosító' },
      },
      required: ['messageId'],
    },
  },
  {
    name: 'list_calendar_events',
    description: 'Google Naptár események listázása időtartomány szerint.',
    inputSchema: {
      type: 'object',
      properties: {
        timeMin: { type: 'string', description: 'ISO-8601 kezdő időpont' },
        timeMax: { type: 'string', description: 'ISO-8601 záró időpont' },
        query: { type: 'string', description: 'Szabadszavas szűrő' },
        maxResults: { type: 'number', description: 'Maximum események száma (alap: 10)' },
      },
    },
  },
  {
    name: 'create_calendar_event',
    description: 'Új esemény / emlékeztető létrehozása a Google Naptárban.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Esemény címe' },
        startAt: { type: 'string', description: 'ISO-8601 kezdő időpont' },
        endAt: { type: 'string', description: 'ISO-8601 záró időpont (opcionális)' },
        description: { type: 'string', description: 'Leírás / megjegyzés' },
        location: { type: 'string', description: 'Helyszín' },
      },
      required: ['title', 'startAt'],
    },
  },
  {
    name: 'search_drive_files',
    description: 'Google Drive fájlok keresése név vagy kulcsszó alapján.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Fájlnév vagy kulcsszó' },
        maxResults: { type: 'number', description: 'Maximum találatok száma (alap: 10)' },
      },
    },
  },
];

function createDefaultFetch(): typeof fetch {
  return (input: string | URL | Request, init?: RequestInit) =>
    safeFetch(input.toString(), {
      ...(init as Record<string, unknown>),
      profile: 'public',
      caller: 'google-workspace',
    });
}

function getHeaderValue(
  headers: Array<{ name?: string; value?: string }> | undefined,
  name: string
): string {
  const lower = name.toLowerCase();
  return headers?.find((h) => h.name?.toLowerCase() === lower)?.value || '';
}

function decodeBase64Url(data?: string): string {
  if (!data) return '';
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function extractMessageBody(payload?: {
  body?: { data?: string };
  mimeType?: string;
  parts?: Array<{
    mimeType?: string;
    body?: { data?: string };
    parts?: Array<{ mimeType?: string; body?: { data?: string } }>;
  }>;
}): string {
  if (!payload) return '';
  if (payload.body?.data) return decodeBase64Url(payload.body.data);
  for (const part of payload.parts || []) {
    if (part.mimeType === 'text/plain' && part.body?.data) {
      return decodeBase64Url(part.body.data);
    }
    if (part.parts) {
      const nested = extractMessageBody(part);
      if (nested) return nested;
    }
  }
  const htmlPart = (payload.parts || []).find((p) => p.mimeType === 'text/html' && p.body?.data);
  if (htmlPart?.body?.data) {
    return decodeBase64Url(htmlPart.body.data)
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return '';
}

export async function refreshGoogleAccessToken(
  mcpId: string = GOOGLE_WORKSPACE_MCP_ID,
  fetchImpl?: typeof fetch
): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('Hiányzik a GOOGLE_CLIENT_ID vagy GOOGLE_CLIENT_SECRET a tokenfrissítéshez.');
  }
  const creds = getMcpCredentialSecret(mcpId);
  const refreshToken = creds?.refreshToken?.trim();
  if (!refreshToken) {
    throw new Error(
      'Nincs tárolt Google refreshToken — indítsd újra a Google OAuth2 csatlakozást.'
    );
  }

  const doFetch = fetchImpl || createDefaultFetch();
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await doFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      `Google tokenfrissítés sikertelen: ${data.error_description || data.error || `HTTP ${res.status}`}`
    );
  }

  const expiresInSec = Number(data.expires_in || 3600);
  setMcpCredentialSecret(mcpId, {
    ...(creds || {}),
    accessToken: data.access_token,
    refreshToken,
    tokenType: data.token_type || creds?.tokenType || 'Bearer',
    scope: data.scope || creds?.scope || '',
    expiresAt: new Date(Date.now() + Math.max(60, expiresInSec) * 1000).toISOString(),
  });
  // A refresh can never widen the original grant, so re-check the granted
  // scope against the single required list and surface any gap in the UI
  // instead of failing later inside Drive/Calendar calls.
  syncGoogleScopeStatusToState(mcpId);
  return data.access_token;
}

export async function getValidGoogleAccessToken(
  mcpId: string = GOOGLE_WORKSPACE_MCP_ID,
  fetchImpl?: typeof fetch
): Promise<string> {
  const creds = getMcpCredentialSecret(mcpId);
  if (!creds) {
    throw new Error('Google Workspace nincs hitelesítve — fejezd be a Google OAuth2 belépést.');
  }
  const expiresAtMs = creds.expiresAt ? Date.parse(creds.expiresAt) : NaN;
  const needsRefresh =
    !creds.accessToken || (!Number.isNaN(expiresAtMs) && expiresAtMs <= Date.now() + 60_000);
  if (needsRefresh && creds.refreshToken) {
    return refreshGoogleAccessToken(mcpId, fetchImpl);
  }
  if (!creds.accessToken) {
    throw new Error('Google accessToken hiányzik — hitelesíts újra.');
  }
  return creds.accessToken;
}

function buildPlainHeaders(
  input: RequestInit['headers'],
  accessToken: string
): Record<string, string> {
  const out: Record<string, string> = {};
  const setNormalized = (key: string, value: string) => {
    const lower = key.toLowerCase();
    for (const existingKey of Object.keys(out)) {
      if (existingKey.toLowerCase() === lower) {
        delete out[existingKey];
      }
    }
    out[key] = value;
  };
  if (input instanceof Headers) {
    input.forEach((v, k) => setNormalized(k, v));
  } else if (Array.isArray(input)) {
    for (const entry of input) {
      if (entry.length >= 2) setNormalized(entry[0], entry[1]);
    }
  } else if (input && typeof input === 'object') {
    for (const [k, v] of Object.entries(input)) {
      if (typeof v === 'string') setNormalized(k, v);
      else if (Array.isArray(v)) setNormalized(k, v.join(', '));
    }
  }
  setNormalized('Authorization', `Bearer ${accessToken}`);
  setNormalized('Accept', 'application/json');
  return out;
}

function redactTokenFromText(text: string, token?: string): string {
  let clean = String(text || '');
  if (token && token.length >= 6) {
    clean = clean.split(token).join('[REDACTED]');
  }
  return clean.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]');
}

async function googleApiFetch(
  url: string,
  init: RequestInit = {},
  mcpId: string = GOOGLE_WORKSPACE_MCP_ID,
  fetchImpl?: typeof fetch
): Promise<Response> {
  const doFetch = fetchImpl || createDefaultFetch();
  let token = await getValidGoogleAccessToken(mcpId, doFetch);
  const execute = (accessToken: string) => {
    const headers = buildPlainHeaders(init.headers, accessToken);
    return doFetch(url, { ...init, headers });
  };
  let res = await execute(token);
  if (res.status === 401) {
    const creds = getMcpCredentialSecret(mcpId);
    if (creds?.refreshToken) {
      token = await refreshGoogleAccessToken(mcpId, doFetch);
      res = await execute(token);
    }
  }
  if (res.status === 401) {
    const rawBody = await res
      .clone()
      .text()
      .catch(() => '');
    const safeDetail = redactTokenFromText(rawBody, token).slice(0, 160);
    return new Response(
      JSON.stringify({
        error: {
          code: 401,
          message: `Google hitelesítés sikertelen (401) — ellenőrizd az OAuth2 csatlakozást vagy jelentkezz be újra.${safeDetail ? ` (${safeDetail})` : ''}`,
        },
      }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }
  return res;
}

export async function executeGoogleWorkspaceTool(
  mcpId: string,
  toolName: string,
  args: Record<string, unknown> = {},
  fetchImpl?: typeof fetch
): Promise<{ ok: boolean; output: string; raw?: unknown }> {
  const doFetch = fetchImpl || createDefaultFetch();

  if (toolName === 'search_messages') {
    const q = String(args.query || '').trim();
    const maxResults = Math.min(10, Math.max(1, Number(args.maxResults || 5)));
    const url = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
    if (q) url.searchParams.set('q', q);
    url.searchParams.set('maxResults', String(maxResults));

    const listRes = await googleApiFetch(url.toString(), { method: 'GET' }, mcpId, doFetch);
    if (!listRes.ok) {
      const errText = await listRes.text();
      return {
        ok: false,
        output: `Gmail keresési hiba (HTTP ${listRes.status}): ${errText.slice(0, 240)}`,
      };
    }
    const listData = (await listRes.json()) as {
      messages?: Array<{ id: string }>;
      resultSizeEstimate?: number;
    };
    const refs = listData.messages || [];
    const estimate =
      typeof listData.resultSizeEstimate === 'number' ? listData.resultSizeEstimate : refs.length;
    if (refs.length === 0) {
      return {
        ok: true,
        output: q
          ? `Találatok száma (Gmail becslés): 0\nNincs találat a(z) "${q}" Gmail keresésre.`
          : 'Találatok száma (Gmail becslés): 0\nNincs üzenet.',
        raw: { count: 0, resultSizeEstimate: 0, messageIds: [] },
      };
    }
    const items: string[] = [];
    for (const ref of refs.slice(0, maxResults)) {
      const detailUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`;
      const detRes = await googleApiFetch(detailUrl, { method: 'GET' }, mcpId, doFetch);
      if (!detRes.ok) continue;
      const det = (await detRes.json()) as {
        id: string;
        snippet?: string;
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      };
      const subject = getHeaderValue(det.payload?.headers, 'Subject') || '(nincs tárgy)';
      const from = getHeaderValue(det.payload?.headers, 'From') || '(ismeretlen feladó)';
      const date = getHeaderValue(det.payload?.headers, 'Date') || '';
      items.push(
        `- ID: ${det.id} | Feladó: ${from} | Tárgy: ${subject} | Dátum: ${date}\n  Előnézet: ${det.snippet || ''}`
      );
    }
    return {
      ok: true,
      output: tagUntrustedContent(
        'gmail-search',
        `Találatok száma (Gmail becslés): ${estimate}\n${items.join('\n')}`
      ),
      raw: { count: items.length, resultSizeEstimate: estimate, messageIds: refs.map((r) => r.id) },
    };
  }

  if (toolName === 'get_message') {
    const messageId = String(args.messageId || args.id || '').trim();
    if (!messageId) {
      return { ok: false, output: 'messageId paraméter kötelező a get_message eszközhöz.' };
    }
    const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`;
    const res = await googleApiFetch(url, { method: 'GET' }, mcpId, doFetch);
    if (!res.ok) {
      const errText = await res.text();
      return {
        ok: false,
        output: `Gmail levél lekérési hiba (HTTP ${res.status}): ${errText.slice(0, 240)}`,
      };
    }
    const msg = (await res.json()) as {
      id: string;
      snippet?: string;
      payload?: {
        headers?: Array<{ name?: string; value?: string }>;
        body?: { data?: string };
        parts?: Array<{ mimeType?: string; body?: { data?: string } }>;
      };
    };
    const subject = getHeaderValue(msg.payload?.headers, 'Subject') || '(nincs tárgy)';
    const from = getHeaderValue(msg.payload?.headers, 'From') || '(ismeretlen feladó)';
    const date = getHeaderValue(msg.payload?.headers, 'Date') || '';
    const bodyText = extractMessageBody(msg.payload) || msg.snippet || '';
    return {
      ok: true,
      output: tagUntrustedContent(
        'gmail-message',
        `ID: ${msg.id}\nFeladó: ${from}\nTárgy: ${subject}\nDátum: ${date}\n\n${bodyText.slice(0, 4000)}`
      ),
      raw: { id: msg.id, subject, from, date },
    };
  }

  if (toolName === 'list_calendar_events') {
    const maxResults = Math.min(25, Math.max(1, Number(args.maxResults || 10)));
    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    url.searchParams.set('singleEvents', 'true');
    url.searchParams.set('orderBy', 'startTime');
    url.searchParams.set('maxResults', String(maxResults));
    url.searchParams.set('timeMin', String(args.timeMin || new Date().toISOString()));
    if (args.timeMax) url.searchParams.set('timeMax', String(args.timeMax));
    if (args.query) url.searchParams.set('q', String(args.query));

    const res = await googleApiFetch(url.toString(), { method: 'GET' }, mcpId, doFetch);
    if (!res.ok) {
      const errText = await res.text();
      return {
        ok: false,
        output: `Google Naptár hiba (HTTP ${res.status}): ${errText.slice(0, 240)}`,
      };
    }
    const data = (await res.json()) as {
      items?: Array<{
        id?: string;
        summary?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        location?: string;
      }>;
    };
    const items = data.items || [];
    if (items.length === 0) {
      return { ok: true, output: 'Nincs közelgő Google Naptár esemény a megadott időszakban.' };
    }
    const lines = items.map((ev) => {
      const start = ev.start?.dateTime || ev.start?.date || '?';
      const end = ev.end?.dateTime || ev.end?.date || '';
      return `- ${ev.summary || '(cím nélkül)'} | ${start}${end ? ` → ${end}` : ''}${ev.location ? ` | ${ev.location}` : ''}`;
    });
    return {
      ok: true,
      output: tagUntrustedContent('google-calendar', lines.join('\n')),
      raw: { count: items.length, events: items },
    };
  }

  if (toolName === 'create_calendar_event') {
    if (getState().settings.emailCalendarWriteEnabled !== true) {
      return {
        ok: false,
        output:
          'Írásvédett mód aktív: Google Naptár esemény létrehozásához engedélyezd az Írás/Küldés kapcsolót a Beállításokban.',
      };
    }
    const title = String(args.title || '').trim();
    const startAt = String(args.startAt || '').trim();
    if (!title || !startAt) {
      return { ok: false, output: 'title és startAt kötelező a create_calendar_event eszközhöz.' };
    }
    const scopeStatus = getGoogleScopeStatus(mcpId);
    if (
      scopeStatus.grantedScopes.length > 0 &&
      scopeStatus.missingScopes.includes('https://www.googleapis.com/auth/calendar.events')
    ) {
      return {
        ok: false,
        output: googleReauthMessage(
          ['https://www.googleapis.com/auth/calendar.events'],
          'A Google Naptárba íráshoz calendar.events engedély kell, a jelenlegi token csak olvasásra jó, ezért az esemény nem jött létre.'
        ),
      };
    }
    const startMs = Date.parse(startAt);
    const endAt =
      typeof args.endAt === 'string' && args.endAt.trim()
        ? args.endAt.trim()
        : new Date((Number.isNaN(startMs) ? Date.now() : startMs) + 30 * 60_000).toISOString();

    const payload = {
      summary: title,
      description: args.description ? String(args.description) : undefined,
      location: args.location ? String(args.location) : undefined,
      start: { dateTime: startAt },
      end: { dateTime: endAt },
    };
    const res = await googleApiFetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      mcpId,
      doFetch
    );
    if (!res.ok) {
      const errText = await res.text();
      if (isGoogleScopeInsufficientError(res.status, errText)) {
        return {
          ok: false,
          output: googleReauthMessage(
            ['https://www.googleapis.com/auth/calendar.events'],
            'A Google elutasította a naptárírást jogosultság hiányában (403), az esemény nem jött létre.'
          ),
        };
      }
      return {
        ok: false,
        output: `Google Naptár írási hiba (HTTP ${res.status}): ${errText.slice(0, 240)}`,
      };
    }
    const created = (await res.json()) as { id?: string; htmlLink?: string; summary?: string };
    return {
      ok: true,
      output: `Google Naptár esemény létrehozva: ${created.summary || title} (${startAt})${created.htmlLink ? ` — ${created.htmlLink}` : ''}`,
      raw: created,
    };
  }

  if (toolName === 'search_drive_files') {
    const rawQuery = String(args.query || '').trim();
    const maxResults = Math.min(20, Math.max(1, Number(args.maxResults || 10)));
    const scopeStatus = getGoogleScopeStatus(mcpId);
    const driveScopeMissing =
      scopeStatus.grantedScopes.length > 0 &&
      scopeStatus.missingScopes.includes('https://www.googleapis.com/auth/drive.readonly');

    const buildUrl = (qExpr: string, pageSize: number) => {
      const u = new URL('https://www.googleapis.com/drive/v3/files');
      u.searchParams.set('pageSize', String(pageSize));
      u.searchParams.set('supportsAllDrives', 'true');
      u.searchParams.set('includeItemsFromAllDrives', 'true');
      u.searchParams.set('fields', 'files(id,name,description,mimeType,modifiedTime,webViewLink)');
      u.searchParams.set('orderBy', 'modifiedTime desc');
      u.searchParams.set('q', qExpr);
      return u;
    };

    // Partial, case-insensitive matching by name AND full text. Multi-word
    // queries match per token, so "Gábor CV" also finds "CV Nagy Gábor.pdf".
    const tokens = rawQuery.split(/\s+/).filter(Boolean);
    const escapeDriveTerm = (term: string) => term.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const primaryQuery =
      tokens.length > 0
        ? `${tokens
            .map(
              (t) =>
                `(name contains '${escapeDriveTerm(t)}' or fullText contains '${escapeDriveTerm(t)}')`
            )
            .join(' and ')} and trashed = false`
        : 'trashed = false';

    const res = await googleApiFetch(
      buildUrl(primaryQuery, maxResults).toString(),
      { method: 'GET' },
      mcpId,
      doFetch
    );
    if (!res.ok) {
      const errText = await res.text();
      if (isGoogleScopeInsufficientError(res.status, errText)) {
        return {
          ok: false,
          output: googleReauthMessage(
            ['https://www.googleapis.com/auth/drive.readonly'],
            'Google Drive jogosultság kevés (régi token scope): a teljes Drive kereséshez drive.readonly engedély szükséges.'
          ),
        };
      }
      return {
        ok: false,
        output: `Google Drive keresési hiba (HTTP ${res.status}): ${errText.slice(0, 240)}`,
      };
    }
    const data = (await res.json()) as {
      files?: Array<{
        id?: string;
        name?: string;
        description?: string;
        mimeType?: string;
        modifiedTime?: string;
        webViewLink?: string;
      }>;
    };
    let files = data.files || [];

    // Fallback: case-insensitive partial match across recent files when Drive's query returns empty
    if (rawQuery && files.length === 0) {
      const fallbackRes = await googleApiFetch(
        buildUrl('trashed = false', 100).toString(),
        { method: 'GET' },
        mcpId,
        doFetch
      );
      if (fallbackRes.ok) {
        const fbData = (await fallbackRes.json()) as typeof data;
        // Case- and accent-insensitive partial match: "gabor cv" must find
        // "Nagy Gábor CV.pdf" even when Drive's own query returned nothing.
        const normalize = (value: string) =>
          value
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
        const needles = tokens.map(normalize);
        files = (fbData.files || [])
          .filter((f) => {
            const haystack = normalize(`${f.name || ''} ${f.description || ''}`);
            return needles.every((needle) => haystack.includes(needle));
          })
          .slice(0, maxResults);
      }
    }

    if (files.length === 0) {
      const scopeHint = driveScopeMissing
        ? ` Figyelem: a jelenlegi Google token jogosultsága kevés (${scopeStatus.grantedScopes
            .map(googleScopeShortName)
            .join(', ')}), nem látja a már meglévő fájlokat. ${googleReauthMessage([
            'https://www.googleapis.com/auth/drive.readonly',
          ])}`
        : '';
      return {
        ok: true,
        output: rawQuery
          ? `Nincs Google Drive találat a(z) "${rawQuery}" keresésre (elsődleges keresés és az utolsó 100 fájl név/leírás szűrése sem adott találatot).${scopeHint}`
          : `Nincs elérhető Google Drive fájl.${scopeHint}`,
      };
    }
    const lines = files.map(
      (f) =>
        `- ${f.name || '(névtelen)'} (${f.mimeType || 'ismeretlen'}) | ID: ${f.id} | Módosítva: ${f.modifiedTime || '?'}${f.webViewLink ? ` | ${f.webViewLink}` : ''}`
    );
    return {
      ok: true,
      output: tagUntrustedContent('google-drive', lines.join('\n')),
      raw: { count: files.length, files },
    };
  }

  return {
    ok: false,
    output: `Ismeretlen Google Workspace eszköz: ${toolName}. Elérhető: ${GOOGLE_WORKSPACE_TOOLS.map((t) => t.name).join(', ')}`,
  };
}

export function markGoogleWorkspaceConnected(mcpId: string = GOOGLE_WORKSPACE_MCP_ID): void {
  const scopeStatus = getGoogleScopeStatus(mcpId);
  updateState((s) => {
    const srv = s.mcpServers.find((m) => m.id === mcpId || m.isGoogleWorkspace);
    if (!srv) return;
    srv.oauthConfigured = true;
    srv.hasCredentials = true;
    srv.status = 'connected';
    srv.lastCheckedAt = new Date().toISOString();
    srv.googleGrantedScopes = scopeStatus.grantedScopes;
    srv.googleMissingScopes = scopeStatus.missingScopes;
    srv.googleReauthRequired = scopeStatus.reauthRequired;
    srv.lastCheckMessage = scopeStatus.reauthRequired
      ? googleReauthMessage(
          scopeStatus.missingScopes,
          'Google OAuth2 csatlakoztatva, de nem minden engedélyt kaptunk meg.'
        )
      : 'Google OAuth2 sikeresen csatlakoztatva.';
  });
}
