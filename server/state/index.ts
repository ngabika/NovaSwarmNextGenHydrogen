// Egységes állapot (spec 3.1): egyetlen cfg objektum az igazság-forrás.
// A config.json + data/ vault formátum kompatibilis a 0.9.4-gyel:
// titkok csak a vault mezőben, AES-256-GCM-mel titkosítva (server/index.ts).
export const VERSION = "0.9.41" as const;

/**
 * Dinamikus határ-objektum: JSON-ból, SQLite-sorból vagy felhasználói
 * beállításból érkező, futásidőben ellenőrzött rekord. Ez az egyetlen
 * hely, ahol explicit `any` marad a szerverkódban: a phase-modulok a
 * mezőket futásidőben validálják (String()/Number()/Array.isArray),
 * a hívási felület többi része konkrétan típusozott (strict mód).
 */
export type DynamicRecord = Record<string, any>;

/** Ismeretlen alakú rekord, szűkítés nélkül nem olvasható mezőnként. */
export type UnknownRecord = Record<string, unknown>;

/** SQLite-szerű felület (node:sqlite DatabaseSync strukturálisan illeszkedik). */
export interface StatementLike {
  get(...args: unknown[]): DynamicRecord | undefined;
  all(...args: unknown[]): DynamicRecord[];
  run(...args: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}
export interface DbLike {
  prepare(sql: string): StatementLike;
  exec(sql: string): void;
}

export interface NovaConfig {
  rootAccess: boolean; // host kapu, alap KI (spec 8.2)
  lockdown: boolean;
  language: string;
  ollamaOnly: boolean;
  ollamaUrl: string; // üres = nincs bekötve (nem hamisítunk alapértéket)
  ollamaModel: string;
  providerOrder?: string[];
  providerKeys?: Record<string, string[]>;
  providerKeyIndex?: Record<string, number>;
  // szolgáltatók / modellek
  bedrockRegion?: string;
  bedrockModel?: string;
  bedrockKey?: string;
  geminiModel?: string;
  geminiKey?: string;
  openaiKey?: string;
  anthropicKey?: string;
  openrouterKey?: string;
  deepseekKey?: string;
  discoveredModels?: Record<string, DynamicRecord[]>;
  modelPriority?: Record<string, string[]>;
  modelRefresh?: DynamicRecord;
  spendCapUsd?: number;
  dailyCostLimitEnabled?: boolean;
  dailyCostLimitUsd?: number;
  // skillek / MCP / dreaming
  skillsEnabled?: boolean;
  autoMcpEnabled?: boolean;
  dreamingEnabled?: boolean;
  dreamingHour?: number;
  dreamingCapUsd?: number;
  mcpServers?: DynamicRecord[];
  mcpSecrets?: Record<string, string>;
  // üzenetküldés / integrációk
  telegramToken?: string;
  telegramChatId?: string;
  telegramTestPending?: { code: string; at: string; expiresAt: number };
  telegramTestVerifiedAt?: string;
  haUrl?: string;
  haToken?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  googleRefreshToken?: string;
  googleAccessToken?: string;
  googleTokenExpiresAt?: string | number | null;
  googleScopes?: string[];
  googleRedirectUri?: string;
  calendarIcsUrl?: string;
  tippmixSourceUrl?: string;
  catalogUrl?: string;
  importedTemplates?: DynamicRecord[];
  obsidianVaultDir?: string;
  // router / LAN
  routerType?: string;
  routerHost?: string;
  routerUser?: string;
  routerPassword?: string;
  lanWatchEnabled?: boolean;
  lanTrusted?: string[];
  lanAlerted?: string[];
  lanDevices?: DynamicRecord[];
  // phase-állapot a cfg-ben
  wizard?: DynamicRecord;
  kanbanCards?: DynamicRecord[];
  cronJobs?: DynamicRecord[];
  emergencyStop?: DynamicRecord | boolean;
  backupSchedule?: string;
  backupHour?: number;
  lastBackupAt?: string | null;
  otaUrl?: string;
  otaCache?: DynamicRecord | null;
  // auth (csak hash)
  authHash?: string;
  apiTokenHash?: string;
  setupCodeHash?: string;
  setupCodeExpiresAt?: number | string;
  setupCodeAttempts?: number;
  deletedBuiltinSkills?: string[];
  editedBuiltinSkills?: string[];
  [key: string]: unknown;
}

export type AuditFn = (event: string, detail?: string) => unknown;

/**
 * Phase-modulok injektált kontextusa (server/index.ts adja át initkor).
 * Minden mező opcionális a cfg kivételével: a modulok a hiányzó
 * képességet őszintén jelzik, nem hamisítják.
 */
export interface PhaseContext {
  cfg: NovaConfig;
  db?: DbLike;
  audit?: AuditFn;
  saveCfg?: () => void;
  DATA?: string;
  DIR?: string;
  VERSION?: string;
  configPath?: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  hostGate?: () => boolean;
  setHostGate?: (on: boolean) => unknown;
  setLockdown?: (on: boolean, source?: string) => unknown;
  setSecret?: (field: string, value: string) => unknown;
  telegramSend?: (text: string) => Promise<unknown>;
  memorySave?: (text: string, source?: string) => unknown;
  memorySearch?: (query: string, limit?: number) => DynamicRecord[];
  memoryCount?: () => number;
  auditVerify?: () => DynamicRecord;
  auditEntries?: () => DynamicRecord[];
  processDelegation?: (target: DynamicRecord, text: string) => Promise<unknown>;
  spendToday?: () => DynamicRecord;
  capUsd?: () => number;
  capReached?: () => boolean;
  costStatus?: () => DynamicRecord;
  rawModel?: (prompt: string) => Promise<string>;
  mcpToolList?: () => Promise<DynamicRecord[]>;
  mcpStopAll?: () => unknown;
  stopMcp?: () => unknown;
  dreamingCycle?: (arg: DynamicRecord) => DynamicRecord;
  statusText?: () => string;
  kanbanCards?: () => DynamicRecord[];
  replaceKanbanCards?: (cards: DynamicRecord[]) => unknown;
  emailSource?: (arg: DynamicRecord) => Promise<DynamicRecord>;
  tippmixSource?: (arg: DynamicRecord) => Promise<DynamicRecord>;
  osRunner?: (arg: DynamicRecord) => Promise<DynamicRecord>;
  cronRunner?: (job: DynamicRecord) => Promise<unknown>;
  ptyImpl?: DynamicRecord;
  spawnImpl?: (...args: unknown[]) => DynamicRecord;
  shell?: string;
  [key: string]: unknown;
}

/**
 * catch-ág unknown hibájának üzenete. Sosem dob: null-prototípusú
 * objektum, dobó getter/Proxy vagy nem-string message esetén is
 * őszinte, általános üzenetet ad (a hibakezelő maga nem hibázhat).
 */
export function errMsg(e: unknown): string {
  try {
    if (e instanceof Error) {
      const m: unknown = e.message;
      return typeof m === "string" && m ? m : "ismeretlen hiba";
    }
    if (typeof e === "string") return e || "ismeretlen hiba";
    if (e === null || e === undefined) return "ismeretlen hiba";
    const s = String(e);
    return s && s !== "[object Object]" ? s : "ismeretlen hiba";
  } catch {
    return "ismeretlen hiba";
  }
}

/** catch-ág unknown hibájának Node hibakódja, ha van. Sosem dob. */
export function errCode(e: unknown): string | undefined {
  try {
    const code: unknown = (e as NodeJS.ErrnoException | null)?.code;
    return typeof code === "string" && code ? code : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A host kapu egyetlen ellenőrzési pontja: cfg.rootAccess (spec 8.2).
 * Hiányzó/érvénytelen cfg vagy dobó getter esetén fail-closed: zárva.
 */
export function isHostGateOpen(cfg: Pick<NovaConfig, "rootAccess"> | null | undefined): boolean {
  try {
    return cfg?.rootAccess === true;
  } catch {
    return false;
  }
}
