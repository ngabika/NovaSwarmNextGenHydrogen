import crypto from 'node:crypto';
import { safeFetch } from '../security/safeFetch';
import { isSystemLockedDown } from '../security/totalAutonomy';
import {
  appendAuditLog,
  getNamedSecret,
  hasNamedSecret,
  maskSecret,
  setNamedSecret,
} from '../state/store';

export type ConnectorCategory = 'google_workspace' | 'ai_model' | 'app_ecosystem' | 'custom_api';

export interface ConnectorDefinition {
  id: string;
  name: string;
  category: ConnectorCategory;
  description: string;
  baseUrl: string;
  authType: 'oauth2' | 'api_key' | 'bearer' | 'webhook' | 'none';
  defaultScopes: string[];
  readOnlyDefault: boolean;
  writeEnabled: boolean;
  enabled: boolean;
  secretKeyName: string;
  healthStatus: 'unknown' | 'connected' | 'missing_secret' | 'error';
  lastCheckedAt: string | null;
  lastError: string | null;
  isCustom?: boolean;
  endpoints?: Array<{
    name: string;
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    description: string;
    requiresApproval: boolean;
  }>;
  modelHint?: string;
}

export interface ConnectorPublicView extends ConnectorDefinition {
  hasSecret: boolean;
  secretPreview: string;
}

export interface CustomConnectorSpec {
  name: string;
  description?: string;
  baseUrl: string;
  authType?: 'api_key' | 'bearer' | 'webhook' | 'none';
  defaultScopes?: string[];
  endpoints?: Array<{
    name: string;
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    description?: string;
  }>;
}

const DEFAULT_CONNECTORS: Array<
  Omit<
    ConnectorDefinition,
    'hasSecret' | 'secretPreview' | 'healthStatus' | 'lastCheckedAt' | 'lastError'
  >
> = [
  // Google Workspace suite (read-only by default!)
  {
    id: 'google-gmail',
    name: 'Gmail',
    category: 'google_workspace',
    description:
      'Levelek keresése, olvasása, szűrése, címkézés és piszkozatok készítése (küldés jóváhagyással).',
    baseUrl: 'https://gmail.googleapis.com/gmail/v1',
    authType: 'oauth2',
    defaultScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_google_gmail_token',
  },
  {
    id: 'google-calendar',
    name: 'Google Naptár',
    category: 'google_workspace',
    description:
      'Események listázása, szabadidő-ellenőrzés, természetes nyelvű naptáresemény-tervezés és Meet linkek.',
    baseUrl: 'https://www.googleapis.com/calendar/v3',
    authType: 'oauth2',
    defaultScopes: ['https://www.googleapis.com/auth/calendar.readonly'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_google_calendar_token',
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    category: 'google_workspace',
    description: 'Fájlok keresése, metaadat-listázás és dokumentumok biztonságos olvasása.',
    baseUrl: 'https://www.googleapis.com/drive/v3',
    authType: 'oauth2',
    defaultScopes: ['https://www.googleapis.com/auth/drive.readonly'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_google_drive_token',
  },
  {
    id: 'google-docs',
    name: 'Google Docs',
    category: 'google_workspace',
    description:
      'Dokumentumok összefoglalása, szerkezet-kinyerés és jóváhagyott piszkozat-frissítés.',
    baseUrl: 'https://docs.googleapis.com/v1',
    authType: 'oauth2',
    defaultScopes: ['https://www.googleapis.com/auth/documents.readonly'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_google_docs_token',
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets',
    category: 'google_workspace',
    description: 'Táblázatok olvasása, KPI-k és összegzések készítése, jóváhagyott sorbeszúrás.',
    baseUrl: 'https://sheets.googleapis.com/v4',
    authType: 'oauth2',
    defaultScopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_google_sheets_token',
  },
  {
    id: 'google-tasks',
    name: 'Google Tasks',
    category: 'google_workspace',
    description: 'Feladatlisták szinkronizálása a NovaSwarm Kanban táblával.',
    baseUrl: 'https://tasks.googleapis.com/tasks/v1',
    authType: 'oauth2',
    defaultScopes: ['https://www.googleapis.com/auth/tasks.readonly'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_google_tasks_token',
  },
  {
    id: 'google-youtube',
    name: 'YouTube Data API',
    category: 'google_workspace',
    description: 'Videó-metaadatok, lejátszási listák és csatorna-információk lekérése.',
    baseUrl: 'https://www.googleapis.com/youtube/v3',
    authType: 'api_key',
    defaultScopes: ['https://www.googleapis.com/auth/youtube.readonly'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_google_youtube_key',
  },

  // Multi-AI Bridge (connect with other AIs)
  {
    id: 'ai-openai',
    name: 'OpenAI / ChatGPT',
    category: 'ai_model',
    description: 'Összeköttetés OpenAI GPT és reasoning modellekkel (OpenAI-kompatibilis végpont).',
    baseUrl: 'https://api.openai.com/v1',
    authType: 'bearer',
    defaultScopes: ['models:read', 'chat:completions'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_openai_key',
    modelHint: 'gpt-4.1',
  },
  {
    id: 'ai-anthropic',
    name: 'Anthropic / Claude',
    category: 'ai_model',
    description: 'Claude modellek összekapcsolása elemzéshez, kódoláshoz és másodvéleményhez.',
    baseUrl: 'https://api.anthropic.com/v1',
    authType: 'api_key',
    defaultScopes: ['messages:create'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_anthropic_key',
    modelHint: 'claude-sonnet-4',
  },
  {
    id: 'ai-gemini',
    name: 'Google Gemini',
    category: 'ai_model',
    description:
      'Gemini modellek központi routeren keresztül (a kulcs a titkosított Vaultban marad).',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    authType: 'api_key',
    defaultScopes: ['generateContent'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_gemini_key',
    modelHint: 'gemini-2.5-flash',
  },
  {
    id: 'ai-deepseek',
    name: 'DeepSeek',
    category: 'ai_model',
    description: 'DeepSeek chat és reasoning modellek költséghatékony delegáláshoz.',
    baseUrl: 'https://api.deepseek.com/v1',
    authType: 'bearer',
    defaultScopes: ['chat:completions'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_deepseek_key',
    modelHint: 'deepseek-reasoner',
  },
  {
    id: 'ai-mistral',
    name: 'Mistral AI',
    category: 'ai_model',
    description: 'Európai Mistral modellek összekötése szöveg- és kódfeladatokhoz.',
    baseUrl: 'https://api.mistral.ai/v1',
    authType: 'bearer',
    defaultScopes: ['chat:completions'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_mistral_key',
    modelHint: 'mistral-large-latest',
  },
  {
    id: 'ai-groq',
    name: 'Groq',
    category: 'ai_model',
    description: 'Ultra-alacsony késleltetésű Groq inferencia gyors ágens-lépésekhez.',
    baseUrl: 'https://api.groq.com/openai/v1',
    authType: 'bearer',
    defaultScopes: ['chat:completions'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_groq_key',
    modelHint: 'llama-3.3-70b-versatile',
  },
  {
    id: 'ai-perplexity',
    name: 'Perplexity',
    category: 'ai_model',
    description: 'Valós idejű forrásjelölt webes kutatási válaszok delegálása.',
    baseUrl: 'https://api.perplexity.ai',
    authType: 'bearer',
    defaultScopes: ['chat:completions'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_perplexity_key',
    modelHint: 'sonar-pro',
  },
  {
    id: 'ai-xai',
    name: 'xAI / Grok',
    category: 'ai_model',
    description: 'Grok modellek összekötése alternatív érvelési és összefoglalási lánchoz.',
    baseUrl: 'https://api.x.ai/v1',
    authType: 'bearer',
    defaultScopes: ['chat:completions'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_xai_key',
    modelHint: 'grok-3',
  },
  {
    id: 'ai-openrouter',
    name: 'OpenRouter',
    category: 'ai_model',
    description: 'Egységes átjáró több száz felhős és ingyenes AI-modellhez.',
    baseUrl: 'https://openrouter.ai/api/v1',
    authType: 'bearer',
    defaultScopes: ['chat:completions'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_ai_openrouter_key',
    modelHint: 'auto',
  },

  // Everyday App & Social Ecosystem
  {
    id: 'app-whatsapp',
    name: 'WhatsApp Business',
    category: 'app_ecosystem',
    description: 'Üzenet-fogadás és jóváhagyott válaszok WhatsApp Cloud API-n keresztül.',
    baseUrl: 'https://graph.facebook.com/v21.0',
    authType: 'bearer',
    defaultScopes: ['whatsapp_business_messaging'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_whatsapp_token',
  },
  {
    id: 'app-github',
    name: 'GitHub',
    category: 'app_ecosystem',
    description: 'Repók, Pull Requestek, Issue-k és Actions futások követése.',
    baseUrl: 'https://api.github.com',
    authType: 'bearer',
    defaultScopes: ['repo:read', 'actions:read'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_github_token',
  },
  {
    id: 'app-notion',
    name: 'Notion',
    category: 'app_ecosystem',
    description: 'Oldalak és adatbázisok keresése, szinkronizálása a tudásbázissal.',
    baseUrl: 'https://api.notion.com/v1',
    authType: 'bearer',
    defaultScopes: ['pages:read'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_notion_token',
  },
  {
    id: 'app-slack',
    name: 'Slack',
    category: 'app_ecosystem',
    description: 'Csatorna-összefoglalók és jóváhagyott csapatüzenetek küldése.',
    baseUrl: 'https://slack.com/api',
    authType: 'bearer',
    defaultScopes: ['channels:history', 'chat:write'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_slack_token',
  },
  {
    id: 'app-discord',
    name: 'Discord',
    category: 'app_ecosystem',
    description: 'Szerver-események figyelése és webhook/bot értesítések.',
    baseUrl: 'https://discord.com/api/v10',
    authType: 'bearer',
    defaultScopes: ['messages:read'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_discord_token',
  },
  {
    id: 'app-linear',
    name: 'Linear',
    category: 'app_ecosystem',
    description: 'Sprint és feladat-szinkronizáció a Kanban táblával.',
    baseUrl: 'https://api.linear.app/graphql',
    authType: 'api_key',
    defaultScopes: ['read'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_linear_key',
  },
  {
    id: 'app-spotify',
    name: 'Spotify',
    category: 'app_ecosystem',
    description: 'Lejátszási listák és aktuális zene lekérdezése/vezérlése.',
    baseUrl: 'https://api.spotify.com/v1',
    authType: 'oauth2',
    defaultScopes: ['user-read-playback-state'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_spotify_token',
  },
  {
    id: 'app-n8n',
    name: 'n8n / Zapier / Make Webhook',
    category: 'app_ecosystem',
    description: 'Külső automatizálási munkafolyamatok indítása aláírt HTTPS webhookkal.',
    baseUrl: 'https://hooks.example.com',
    authType: 'webhook',
    defaultScopes: ['webhook:trigger'],
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: false,
    secretKeyName: 'connector_app_webhook_secret',
  },
];

let connectorRegistry: Map<string, ConnectorDefinition> | null = null;

function ensureRegistry(): Map<string, ConnectorDefinition> {
  if (!connectorRegistry) {
    connectorRegistry = new Map();
    for (const def of DEFAULT_CONNECTORS) {
      connectorRegistry.set(def.id, {
        ...def,
        healthStatus: hasNamedSecret(def.secretKeyName) ? 'connected' : 'missing_secret',
        lastCheckedAt: null,
        lastError: null,
      });
    }
  }
  return connectorRegistry;
}

export function resetConnectorRegistryForTests(): void {
  connectorRegistry = null;
}

function toPublicView(def: ConnectorDefinition): ConnectorPublicView {
  const hasSecret = hasNamedSecret(def.secretKeyName);
  const raw = hasSecret ? getNamedSecret(def.secretKeyName) : '';
  return {
    ...def,
    hasSecret,
    secretPreview: raw ? maskSecret(raw) : '',
  };
}

export function listConnectors(category?: ConnectorCategory): ConnectorPublicView[] {
  const all = Array.from(ensureRegistry().values());
  const filtered = category ? all.filter((c) => c.category === category) : all;
  return filtered.map(toPublicView);
}

export function getConnector(id: string): ConnectorPublicView | null {
  const def = ensureRegistry().get(id);
  return def ? toPublicView(def) : null;
}

export function updateConnectorConfig(
  id: string,
  patch: {
    enabled?: boolean;
    writeEnabled?: boolean;
    baseUrl?: string;
    scopes?: string[];
    secretValue?: string;
    modelHint?: string;
  }
): ConnectorPublicView {
  const reg = ensureRegistry();
  const def = reg.get(id);
  if (!def) throw new Error('A csatlakozó nem található.');

  if (patch.baseUrl !== undefined) {
    validatePublicHttpsBaseUrl(patch.baseUrl);
    def.baseUrl = patch.baseUrl.trim();
  }
  if (typeof patch.enabled === 'boolean') def.enabled = patch.enabled;
  if (typeof patch.writeEnabled === 'boolean') def.writeEnabled = patch.writeEnabled;
  if (Array.isArray(patch.scopes)) {
    def.defaultScopes = patch.scopes.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof patch.modelHint === 'string') {
    def.modelHint = patch.modelHint.trim();
  }
  if (typeof patch.secretValue === 'string' && patch.secretValue.trim()) {
    setNamedSecret(def.secretKeyName, patch.secretValue.trim());
    def.healthStatus = 'connected';
    def.lastError = null;
  }

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'connector-hub',
    sourceAgentName: 'Csatlakozó Központ',
    message: `Csatlakozó frissítve: ${def.name} (enabled=${def.enabled}, write=${def.writeEnabled})`,
    verifiedExecution: true,
  });

  return toPublicView(def);
}

export function validatePublicHttpsBaseUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Érvénytelen alap URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Biztonsági okból kizárólag HTTPS csatlakozó URL engedélyezett.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Az URL nem tartalmazhat beágyazott felhasználónevet vagy jelszót.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error(
      'Privát vagy loopback célcím nem engedélyezett külső csatlakozóként (SSRF-védelem).'
    );
  }
  return parsed;
}

/**
 * Custom API Connector Generator (Meta Muse signature feature).
 * Creates a validated, SSRF-safe, read-only-by-default connector from a spec or OpenAPI snippet.
 */
export function createCustomConnector(spec: CustomConnectorSpec): ConnectorPublicView {
  const name = spec.name?.trim();
  if (!name || name.length < 2) {
    throw new Error('A csatlakozó neve kötelező (legalább 2 karakter).');
  }
  const parsed = validatePublicHttpsBaseUrl(spec.baseUrl);
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const id = `custom-${slug || 'api'}-${crypto.randomUUID().slice(0, 6)}`;
  const secretKeyName = `connector_${id.replace(/-/g, '_')}_secret`;

  const endpoints = (spec.endpoints || []).slice(0, 30).map((ep) => {
    const method = (
      ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(ep.method) ? ep.method : 'GET'
    ) as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    const cleanPath = ep.path.startsWith('/') ? ep.path : `/${ep.path}`;
    return {
      name: ep.name?.trim() || `${method} ${cleanPath}`,
      method,
      path: cleanPath,
      description: ep.description?.trim() || '',
      requiresApproval: method !== 'GET',
    };
  });

  const def: ConnectorDefinition = {
    id,
    name,
    category: 'custom_api',
    description: spec.description?.trim() || `Egyedi API csatlakozó (${parsed.hostname}).`,
    baseUrl: `${parsed.origin}${parsed.pathname.replace(/\/$/, '')}`,
    authType: spec.authType || 'bearer',
    defaultScopes: (spec.defaultScopes || ['read']).map((s) => s.trim()).filter(Boolean),
    readOnlyDefault: true,
    writeEnabled: false,
    enabled: true,
    secretKeyName,
    healthStatus: hasNamedSecret(secretKeyName) ? 'connected' : 'missing_secret',
    lastCheckedAt: null,
    lastError: null,
    isCustom: true,
    endpoints,
  };

  ensureRegistry().set(id, def);

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'connector-generator',
    sourceAgentName: 'Egyedi Csatlakozó Generátor',
    message: `Új egyedi csatlakozó létrehozva: ${def.name} (${def.baseUrl}, ${endpoints.length} végpont)`,
    verifiedExecution: true,
  });

  return toPublicView(def);
}

export function deleteCustomConnector(id: string): boolean {
  const reg = ensureRegistry();
  const def = reg.get(id);
  if (!def || !def.isCustom) return false;
  reg.delete(id);
  return true;
}

export function buildMcpExportForConnector(id: string): {
  serverName: string;
  transport: 'http';
  baseUrl: string;
  tools: Array<{
    name: string;
    description: string;
    method: string;
    path: string;
    requiresApproval: boolean;
  }>;
} {
  const def = ensureRegistry().get(id);
  if (!def) throw new Error('A csatlakozó nem található.');
  const safeName = def.id.replace(/[^a-z0-9_]/gi, '_');
  const endpoints = def.endpoints?.length
    ? def.endpoints
    : [
        {
          name: `${safeName}_read`,
          method: 'GET' as const,
          path: '/',
          description: `${def.name} csak-olvasási lekérdezés`,
          requiresApproval: false,
        },
      ];
  return {
    serverName: `novaswarm_${safeName}`,
    transport: 'http',
    baseUrl: def.baseUrl,
    tools: endpoints.map((ep) => ({
      name: `${safeName}_${ep.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`.slice(0, 64),
      description: ep.description || `${def.name}: ${ep.method} ${ep.path}`,
      method: ep.method,
      path: ep.path,
      requiresApproval: ep.requiresApproval,
    })),
  };
}

export async function probeConnectorHealth(
  id: string,
  fetchImpl?: typeof globalThis.fetch
): Promise<ConnectorPublicView> {
  const reg = ensureRegistry();
  const def = reg.get(id);
  if (!def) throw new Error('A csatlakozó nem található.');

  const secret = hasNamedSecret(def.secretKeyName) ? getNamedSecret(def.secretKeyName) : '';
  if (def.authType !== 'none' && !secret) {
    def.healthStatus = 'missing_secret';
    def.lastError = 'Nincs kulcs vagy token eltárolva a titkosított Vaultban.';
    def.lastCheckedAt = new Date().toISOString();
    return toPublicView(def);
  }

  try {
    const parsed = validatePublicHttpsBaseUrl(def.baseUrl);
    const headers: Record<string, string> = {};
    if (secret) {
      if (def.authType === 'bearer' || def.authType === 'oauth2') {
        headers.Authorization = `Bearer ${secret}`;
      } else if (def.authType === 'api_key') {
        headers['x-api-key'] = secret;
      }
    }
    const res = await safeFetch(parsed.toString(), {
      profile: 'fixed-host',
      allowedHosts: [parsed.hostname.toLowerCase()],
      method: 'GET',
      headers,
      timeoutMs: 4000,
      maxBytes: 32 * 1024,
      fetchImpl,
    });
    def.lastCheckedAt = new Date().toISOString();
    if (res.status >= 200 && res.status < 500) {
      def.healthStatus = res.ok ? 'connected' : 'error';
      def.lastError = res.ok ? null : `HTTP ${res.status}`;
    } else {
      def.healthStatus = 'error';
      def.lastError = `HTTP ${res.status}`;
    }
  } catch (err) {
    def.lastCheckedAt = new Date().toISOString();
    def.healthStatus = 'error';
    def.lastError = err instanceof Error ? err.message : String(err);
  }

  return toPublicView(def);
}

/**
 * Parses Hungarian or English natural-language calendar instructions into a structured draft.
 * Always returns a draft requiring confirmation before creating invites.
 */
export function parseNaturalCalendarEvent(text: string): {
  title: string;
  dateHint: string;
  timeHint: string;
  includeGoogleMeet: boolean;
  requiresApproval: true;
} {
  const cleaned = text.trim();
  const timeMatch = cleaned.match(
    /\b([01]?\d|2[0-3]):([0-5]\d)\b|\b(\d{1,2})\s*(?:óra|ora|pm|am)\b/i
  );
  const dateMatch = cleaned.match(
    /\b(ma|holnap|holnapután|hétfőn|kedden|szerdán|csütörtökön|pénteken|szombaton|vasárnap|tomorrow|today|monday|tuesday|wednesday|thursday|friday|\d{4}-\d{2}-\d{2})\b/i
  );
  const includeGoogleMeet = /\b(meet|videóhívás|videohivas|online|call)\b/i.test(cleaned);
  const title = cleaned
    .replace(/\b(hozz létre|készíts|vedd fel|schedule|create|set up)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  return {
    title: title || 'Új naptáresemény',
    dateHint: dateMatch ? dateMatch[0] : 'ma',
    timeHint: timeMatch ? timeMatch[0] : '10:00',
    includeGoogleMeet,
    requiresApproval: true,
  };
}

export function isHighImpactConnectorAction(action: string): boolean {
  if (isSystemLockedDown()) return true;
  return /^(email:send|calendar:invite|browser:submit|browser:checkout|api:write|payment:|whatsapp:send|slack:send)/i.test(
    action.trim()
  );
}
