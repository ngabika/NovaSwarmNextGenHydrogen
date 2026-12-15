/**
 * Single source of truth for the Google Workspace OAuth2 scopes.
 *
 * The auth URL (server/mcp/manager.ts), the token exchange/refresh scope
 * checks (server/mcp/googleWorkspace.ts) and the Web UI re-authorization
 * warning (src/components/McpSkillsView.tsx) must all derive from this list
 * so they can never drift apart again (Drive search silently failing on an
 * old drive.file-only token was exactly that drift).
 */
export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/photoslibrary.readonly',
] as const;

export type GoogleWorkspaceScope = (typeof GOOGLE_WORKSPACE_SCOPES)[number];

export const GOOGLE_WORKSPACE_SCOPE_STRING = GOOGLE_WORKSPACE_SCOPES.join(' ');

/** Broader granted scopes that also satisfy a required narrower scope. */
const SCOPE_IMPLICATIONS: Record<string, string[]> = {
  'https://www.googleapis.com/auth/gmail.readonly': [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://mail.google.com/',
  ],
  'https://www.googleapis.com/auth/calendar.readonly': [
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/calendar.events.readonly',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar',
  ],
  'https://www.googleapis.com/auth/calendar.events': [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar',
  ],
  'https://www.googleapis.com/auth/drive.readonly': [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/drive',
  ],
  'https://www.googleapis.com/auth/photoslibrary.readonly': [
    'https://www.googleapis.com/auth/photoslibrary.readonly',
    'https://www.googleapis.com/auth/photoslibrary',
  ],
};

export function parseGrantedScopes(scope: string | null | undefined): string[] {
  return String(scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Required scopes not covered by the granted scope string. An empty/unknown
 * granted scope (e.g. a manually pasted token) reports every scope as
 * missing; callers that must not block on unknown scope check emptiness
 * themselves via parseGrantedScopes.
 */
export function missingGoogleWorkspaceScopes(scope: string | null | undefined): string[] {
  const granted = new Set(parseGrantedScopes(scope));
  return GOOGLE_WORKSPACE_SCOPES.filter((required) => {
    const satisfying = SCOPE_IMPLICATIONS[required] || [required];
    return !satisfying.some((candidate) => granted.has(candidate));
  });
}

export function googleScopeShortName(scope: string): string {
  return scope.replace('https://www.googleapis.com/auth/', '');
}

export function googleReauthMessage(missingScopes: string[], context?: string): string {
  const missing = missingScopes.map(googleScopeShortName).join(', ');
  const prefix = context ? `${context} ` : '';
  return (
    `${prefix}Hiányzó Google engedély: ${missing}. ` +
    'A meglévő tokennel ez nem működik, újraengedélyezés kell: NovaSwarm WebUI → Szolgáltatók és költségek → MCP & Skillek, ' +
    'a Google Workspace sorában kattints az „Újraengedélyezés (Google OAuth2)" gombra, és a Google felületén engedélyezd ' +
    'az összes kért jogosultságot. Utána próbáld újra.'
  );
}

export function isGoogleScopeInsufficientError(status: number, bodyText: string): boolean {
  return (
    status === 403 &&
    /insufficient|scope|permission|ACCESS_TOKEN_SCOPE_INSUFFICIENT|forbidden/i.test(bodyText || '')
  );
}
