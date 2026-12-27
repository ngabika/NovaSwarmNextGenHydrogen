// API réteg a meglévő NovaSwarm backendhez (ns094 server.js + phase modulok).
// Minden válaszforma a backend forrásból olvasva; státusz sosem kitalált:
// ha egy végpont hibázik, a hívó őszinte hibaüzenetet mutat.
export interface Me {
  version: string;
  authenticated: boolean;
  setupRequired: boolean;
  lockdown: boolean;
}
export interface Skill {
  name: string;
  version: string;
  description: string;
  enabled: boolean;
  error: string;
}
export interface LanDevice {
  mac: string;
  ip?: string;
  [k: string]: unknown;
}
export interface Agent {
  id: number;
  name: string;
  avatar: string;
  role: string;
  supervisorId: number | null;
  systemPrompt: string;
  model: string;
  searchAllowed: boolean;
  hostAllowed: boolean;
  active: boolean;
  technical: boolean;
  created?: string;
  updated?: string;
}
export interface OrgNode extends Agent {
  children: OrgNode[];
}
export interface KanbanCard {
  id: number;
  title: string;
  description?: string;
  status: string;
  agentId?: number | null;
  agent?: string | null;
  created?: string;
  updated?: string;
}
export interface Auditor {
  agent: string;
  status: string;
  ok: boolean | null;
  lastCheckAt: string | null;
  findings: Array<{ type?: string; severity?: string; detail?: string }>;
  label: string;
}
export interface WizardState {
  started: boolean;
  done: boolean;
  step: number;
  stepName: string | null;
  steps: string[];
  completed: string[];
  language?: string | null;
  providerMode?: string | null;
  provider?: string | null;
  telegram?: string | null;
  introMemoryId?: number | null;
  firstAgentId?: number | null;
  hostGate?: boolean | null;
  recommendation?: { archetype: string; score: number; reason: string };
}
export interface Archetype {
  id: string;
  name: string;
  role: string;
  recommended: boolean;
}
/** /api/phase4a és a settings phase4a része. */
export interface Phase4a {
  language: string;
  locales: string[];
  localeMeta: Record<string, { name: string; dir: string }>;
  strings: Record<string, string>;
  wizard: WizardState;
  archetypes: Archetype[];
  agents: Agent[];
  orgChart: OrgNode[];
  auditor: Auditor;
  kanban: Record<string, KanbanCard[]>;
  delegations?: unknown;
  providerKeysConfigured: Record<string, boolean>;
  ollamaOnly: boolean;
  ollamaUrl: string;
  ollamaModel: string;
}
/** /api/settings GET és POST válasza (settingsView + apiToken generáláskor). */
export interface Settings extends Partial<Phase4a> {
  ok?: boolean;
  rootAccess: boolean;
  lockdown: boolean;
  hasBedrockKey: boolean;
  hasGeminiKey: boolean;
  hasApiToken: boolean;
  spendCapUsd?: number;
  skillsEnabled: boolean;
  autoMcpEnabled: boolean;
  dreamingEnabled: boolean;
  dreamingHour: number;
  dreamingCapUsd: number;
  mcpSecretNames: string[];
  skills: Skill[];
  mcpServers: string[];
  haUrl: string;
  hasHaToken: boolean;
  routerType: string;
  routerHost: string;
  routerUser: string;
  hasRouterPassword: boolean;
  lanWatchEnabled: boolean;
  lanTrusted: string[];
  lanAlerted: string[];
  lanDevices: LanDevice[];
  apiToken?: string;
  [k: string]: unknown;
}
export interface Hardware {
  cpu: { model: string; cores: number; loadAvg1m: number };
  ram: { totalBytes: number; freeBytes: number; usedRatio: number | null };
  disk:
    | { totalBytes: number; freeBytes: number; freeRatio: number | null }
    | { available: false; value: null; note: string };
  temperature: { available: boolean; value: number | null; unit?: string; note?: string };
  battery: { available: boolean; value: number | null; unit?: string; note?: string };
  measuredAt: string;
}
export interface CostStatus {
  enabled: boolean;
  spentUsd: number;
  limitUsd: number;
  remainingUsd: number | null;
  state: string;
  message?: string;
}
export interface Phase4cStatus {
  hardware: Hardware;
  cost: CostStatus;
  dailyCostLimitEnabled?: boolean;
  dailyCostLimitUsd?: number;
  [k: string]: unknown;
}
export interface TerminalSessionInfo {
  id: string;
  owner: string;
  mode: string;
  startedAt: string;
  cols: number;
  rows: number;
}
export interface Phase4bStatus {
  version: string;
  providers: Record<string, { poolSize: number; nextIndex: number | null; configured: boolean }>;
  providerOrder: string[];
  quota?: Record<string, unknown>;
  models: Record<string, Array<{ id: string; tier: string; estimated: boolean }>>;
  manualPriority?: unknown;
  modelRefresh: { lastAt: string | null; intervalDays: number; nextAt: string; due: boolean };
  terminal: {
    mode: string;
    realPty: boolean;
    label: string;
    hostGateOpen: boolean;
    sessions: TerminalSessionInfo[];
  };
  emergencyStop?: { active?: boolean; [k: string]: unknown };
  [k: string]: unknown;
}
export interface Phase5bStatus {
  google?: {
    services?: Array<{ connected?: boolean; [k: string]: unknown }>;
    [k: string]: unknown;
  };
  cronDue?: number;
  osUpdate?: { requiresApproval: boolean; requiresHostGate: boolean; runnerBound: boolean };
  [k: string]: unknown;
}
export interface DreamingPreview {
  enabled: boolean;
  hour: number;
  capUsd: number;
  plannedActions: string[];
  metrics?: Record<string, unknown>;
  note?: string;
}
export interface DocsResponse {
  version: string;
  module: string;
  sections: Array<{ id: string; title: string; body: string }>;
}

export class ApiError extends Error {
  status: number;
  serverError: string;
  constructor(status: number, serverError: string) {
    super(serverError || `HTTP ${status}`);
    this.status = status;
    this.serverError = serverError;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      credentials: "same-origin",
      ...init,
      // A hívó saját fejlécét nem írhatja felül a JSON content-type,
      // és fordítva: a sorrend miatt korábban az init.headers teljesen
      // elnyelte a content-type-ot (vagy az nyelte el a hívóét).
      headers: {
        ...(init?.body ? { "content-type": "application/json" } : {}),
        ...((init?.headers as Record<string, string> | undefined) ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, "");
  }
  const data = (r.status === 204 ? {} : await r.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!r.ok)
    throw new ApiError(
      r.status,
      // Csak string hibát fogadunk el; objektum "[object Object]"-ként
      // félrevezetné az errorKey illesztést.
      typeof data.error === "string" ? data.error : "",
    );
  return data as T;
}
export const apiGet = <T>(url: string) => request<T>(url);
export const apiPost = <T>(url: string, body: unknown) =>
  request<T>(url, { method: "POST", body: JSON.stringify(body ?? {}) });

/**
 * Szerver hibaüzenet (magyar) -> i18n kulcs. Ismeretlen hibánál generikus
 * kulcs + HTTP státusz jelenik meg, nem a nyers szerver szöveg, hogy minden
 * hibaüzenet a felület nyelvén szóljon.
 */
export function errorKey(e: unknown): { key: string; status?: number } {
  if (!(e instanceof ApiError)) return { key: "errors.generic" };
  if (e.status === 0) return { key: "errors.network" };
  const s = e.serverError;
  const rules: Array<[RegExp, string]> = [
    [/hibás jelszó/i, "errors.wrongPassword"],
    [/min\. 8 karakter/i, "errors.passwordTooShort"],
    [/jelszó már be van állítva/i, "errors.passwordAlreadySet"],
    [/túl sok hibás/i, "errors.tooManyAttempts"],
    [/belépés szükséges/i, "errors.loginRequired"],
    [/először állíts be web jelszót/i, "errors.setupRequired"],
    [/üres üzenet/i, "errors.emptyMessage"],
    [/MCP név/i, "errors.invalidMcpName"],
    [/nincs ilyen skill/i, "errors.skillNotFound"],
    [/sorrend-kapu|wizard már kész/i, "errors.wizardOrder"],
    [/nincs ilyen oldal/i, "errors.notFound"],
    [/kell|kötelező|érvénytelen|ismeretlen|nem lehet|csak LAN|0-100/i, "errors.invalidValue"],
  ];
  for (const [re, key] of rules) if (re.test(s)) return { key, status: e.status };
  return { key: "errors.generic", status: e.status };
}
