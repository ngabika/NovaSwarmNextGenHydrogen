// NovaSwarm autonómia-profilok (0.9.37 C csomag, előkészítő modul).
//
// Őszinte állapot: ez a modul MÉG NINCS bekötve a szerverbe (nincs
// settings UI, nincs route, a runRoot továbbra is a régi úton fut).
// Tiszta függvényeket ad, amik a négy profilt — Biztonságos / Önálló /
// Teljes / Egyéni — a MEGLÉVŐ cfg-kapcsolókra képezik le
// (server/state/index.ts NovaConfig), plusz jóváhagyási és
// exec-timeout szabályt, amit a bekötésnek kell kikényszerítenie.
// Részletek és bekötési lépések: docs/autonomy.md.
//
// Alapelvek:
// - A profil nem új kapcsolórendszer: csak a meglévő kapcsolók
//   együttes beállítása (rootAccess, skillsEnabled, autoMcpEnabled,
//   dreamingEnabled, lanWatchEnabled, dailyCostLimitEnabled,
//   backupSchedule). Pénzösszegeket (spendCapUsd,
//   dailyCostLimitUsd, dreamingCapUsd) profil sosem ír át: az összeg
//   külön döntés, nem autonómia-kérdés.
// - Garanciák profilból nem kapcsolhatók ki: audit napló, LOCKDOWN /
//   vészleállító, snapshot önmódosítás előtt (+ napi backup),
//   kötelező exec-timeout. Ezek nem cfg-kapcsolók, és ez a modul
//   semmilyen bemenetre nem ad vissza kikapcsolt garanciát.
// - A profilváltás nem old fel LOCKDOWN-t és nem nyúl az
//   emergencyStop állapothoz: a lockdown állapot, nem kapcsoló.
// - A profil nem hagy jóvá MCP-szervereket: mcpServers[].approved /
//   hash-allowlist változatlan marad minden profilban, Teljesben is.
// - Fail-closed: ismeretlen profil, érvénytelen kapcsolóérték vagy
//   dobó getter esetén a legszigorúbb értelmezés (Biztonságos /
//   blokk) érvényes, sosem a megengedőbb.

export type AutonomyProfileId = "safe" | "independent" | "full" | "custom";

export type BackupSchedule = "daily" | "weekly" | "monthly" | "manual";

/** A profil által kezelt, meglévő cfg-kapcsolók (NovaConfig részhalmaza). */
export interface AutonomySwitches {
  /** Host kapu (spec 8.2): root parancsfuttatás + terminál. */
  rootAccess: boolean;
  skillsEnabled: boolean;
  autoMcpEnabled: boolean;
  dreamingEnabled: boolean;
  lanWatchEnabled: boolean;
  dailyCostLimitEnabled: boolean;
  backupSchedule: BackupSchedule;
}

export type AutonomySwitchKey = keyof AutonomySwitches;

/** Műveletfajták, amikre jóváhagyási szabály vonatkozhat. */
export type ApprovalActionKind =
  | "destructive" // guardDestructive listája (rm -rf /, mkfs, shutdown…)
  | "externalWrite" // küldés / törlés / fizetés külső szolgáltatásban
  | "osUpdate" // OS-frissítés whitelist runnerrel
  | "routerChange" // router-beállítás alkalmazása (terv nem)
  | "selfModify" // saját forráskód módosítása
  | "haControl"; // Home Assistant kapcsolás

export interface ApprovalPolicy {
  destructive: boolean;
  externalWrite: boolean;
  osUpdate: boolean;
  routerChange: boolean;
  selfModify: boolean;
  haControl: boolean;
}

/** Exec-időkorlátok ezredmásodpercben. 0 / végtelen sosem érvényes. */
export interface ExecTimeouts {
  /** run_command root exec (jelenleg fix 60_000 a server/index.ts-ben). */
  rootExecMs: number;
  /** Sandbox-futtatás (sandbox.ts: alap 10_000, plafon 300_000). */
  sandboxMs: number;
  /** MCP kérés-várakozás (jelenleg fix 30_000 a server/index.ts-ben). */
  mcpRequestMs: number;
}

/**
 * Nem kikapcsolható garanciák. A típus szó szerint `true`-t követel:
 * kikapcsolt garanciát tartalmazó objektum típusosan sem létezhet.
 */
export interface AutonomyGuarantees {
  /** Append-only, hash-láncolt audit napló minden profilban. */
  auditLog: true;
  /** LOCKDOWN + vészleállító minden profilban elérhető és blokkol. */
  lockdown: true;
  /** Git snapshot önmódosítás előtt, hiba esetén rollback. */
  snapshotBeforeSelfModify: true;
  /** Destruktív futtatás előtt mentés/snapshot Teljes profilban is. */
  snapshotBeforeDestructive: true;
  /** Exec-timeout nem kapcsolható ki (nincs 0/végtelen érték). */
  execTimeoutAlways: true;
  /** Titok csak vaultból, profilváltással sem kerül ki. */
  vaultSecretsOnly: true;
}

export const AUTONOMY_GUARANTEES: Readonly<AutonomyGuarantees> = Object.freeze({
  auditLog: true,
  lockdown: true,
  snapshotBeforeSelfModify: true,
  snapshotBeforeDestructive: true,
  execTimeoutAlways: true,
  vaultSecretsOnly: true,
});

export const GUARANTEE_KEYS = Object.keys(
  AUTONOMY_GUARANTEES,
) as (keyof AutonomyGuarantees)[];

/** Timeout-plafonok: a sandbox.ts meglévő 300_000-es plafonjához igazítva. */
export const EXEC_TIMEOUT_LIMITS: Readonly<
  Record<keyof ExecTimeouts, { minMs: number; maxMs: number; defaultMs: number }>
> = Object.freeze({
  rootExecMs: { minMs: 1000, maxMs: 300000, defaultMs: 60000 },
  sandboxMs: { minMs: 50, maxMs: 300000, defaultMs: 10000 },
  mcpRequestMs: { minMs: 1000, maxMs: 120000, defaultMs: 30000 },
});

export interface AutonomyProfile {
  id: Exclude<AutonomyProfileId, "custom">;
  labelHu: string;
  descriptionHu: string;
  switches: Readonly<AutonomySwitches>;
  approval: Readonly<ApprovalPolicy>;
  timeouts: Readonly<ExecTimeouts>;
  guarantees: Readonly<AutonomyGuarantees>;
}

function profile(
  p: Omit<AutonomyProfile, "guarantees">,
): Readonly<AutonomyProfile> {
  return Object.freeze({
    ...p,
    switches: Object.freeze({ ...p.switches }),
    approval: Object.freeze({ ...p.approval }),
    timeouts: Object.freeze({ ...p.timeouts }),
    guarantees: AUTONOMY_GUARANTEES,
  });
}

/**
 * A három kész profil. Önálló és Teljes kapcsoló-állása azonos: a
 * meglévő kapcsolók telítődnek (minden BE), a különbség a
 * jóváhagyási szabály és az exec-timeout. Ezért a cfg-ből önmagában
 * nem dönthető el, Önálló vagy Teljes van-e érvényben — a bekötésnek
 * a profil azonosítóját külön tárolnia kell (lásd detectProfile).
 *
 * Teljes profilban sincs jóváhagyás-kérés (Gábor kérése: NovaSwarm
 * ne kérjen engedélyt), de a garanciák maradnak: audit, LOCKDOWN,
 * snapshot destruktív/önmódosító futtatás előtt, timeout, vault.
 * A költségkeret kapcsolója Teljesben is BE marad: az autonómia nem
 * korlátlan költés; az összeget külön lehet emelni.
 */
export const AUTONOMY_PROFILES: Readonly<
  Record<Exclude<AutonomyProfileId, "custom">, Readonly<AutonomyProfile>>
> = Object.freeze({
  safe: profile({
    id: "safe",
    labelHu: "Biztonságos",
    descriptionHu:
      "Nincs root, nincs automatikus skill/MCP-létrehozás és dreaming. " +
      "Minden mellékhatásos művelet jóváhagyással fut, rövid timeoutokkal.",
    switches: {
      rootAccess: false,
      skillsEnabled: false,
      autoMcpEnabled: false,
      dreamingEnabled: false,
      lanWatchEnabled: true,
      dailyCostLimitEnabled: true,
      backupSchedule: "daily",
    },
    approval: {
      destructive: true,
      externalWrite: true,
      osUpdate: true,
      routerChange: true,
      selfModify: true,
      haControl: true,
    },
    timeouts: { rootExecMs: 30000, sandboxMs: 10000, mcpRequestMs: 15000 },
  }),
  independent: profile({
    id: "independent",
    labelHu: "Önálló",
    descriptionHu:
      "Root, skill, auto-MCP és dreaming BE: a feladatokat maga végzi el. " +
      "Destruktív, külső küldés/törlés, OS-frissítés és router-módosítás " +
      "továbbra is jóváhagyással fut.",
    switches: {
      rootAccess: true,
      skillsEnabled: true,
      autoMcpEnabled: true,
      dreamingEnabled: true,
      lanWatchEnabled: true,
      dailyCostLimitEnabled: true,
      backupSchedule: "daily",
    },
    approval: {
      destructive: true,
      externalWrite: true,
      osUpdate: true,
      routerChange: true,
      selfModify: false,
      haControl: false,
    },
    timeouts: { rootExecMs: 60000, sandboxMs: 60000, mcpRequestMs: 30000 },
  }),
  full: profile({
    id: "full",
    labelHu: "Teljes",
    descriptionHu:
      "Minden kapcsoló BE, jóváhagyás-kérés nélkül, hosszabb " +
      "timeoutokkal. Audit, LOCKDOWN, snapshot és költségkeret " +
      "ekkor is érvényben marad.",
    switches: {
      rootAccess: true,
      skillsEnabled: true,
      autoMcpEnabled: true,
      dreamingEnabled: true,
      lanWatchEnabled: true,
      dailyCostLimitEnabled: true,
      backupSchedule: "daily",
    },
    approval: {
      destructive: false,
      externalWrite: false,
      osUpdate: false,
      routerChange: false,
      selfModify: false,
      haControl: false,
    },
    timeouts: { rootExecMs: 300000, sandboxMs: 300000, mcpRequestMs: 60000 },
  }),
});

export const AUTONOMY_PROFILE_IDS: readonly AutonomyProfileId[] = Object.freeze([
  "safe",
  "independent",
  "full",
  "custom",
]);

export const CUSTOM_PROFILE_LABEL_HU = "Egyéni";

const SWITCH_KEYS: readonly AutonomySwitchKey[] = [
  "rootAccess",
  "skillsEnabled",
  "autoMcpEnabled",
  "dreamingEnabled",
  "lanWatchEnabled",
  "dailyCostLimitEnabled",
  "backupSchedule",
];

const BACKUP_SCHEDULES: readonly BackupSchedule[] = [
  "daily",
  "weekly",
  "monthly",
  "manual",
];

/** Kulcsok, amiket profil sosem írhat: garancia, állapot, pénz, titok. */
const NEVER_PROFILE_MANAGED = new Set<string>([
  ...GUARANTEE_KEYS,
  "lockdown",
  "emergencyStop",
  "spendCapUsd",
  "dailyCostLimitUsd",
  "dreamingCapUsd",
  "dreamingHour",
  "backupHour",
  "mcpServers",
  "authHash",
  "apiTokenHash",
]);

export function isAutonomyProfileId(v: unknown): v is AutonomyProfileId {
  return (
    v === "safe" || v === "independent" || v === "full" || v === "custom"
  );
}

/** Magyar címke; ismeretlen azonosítóra fail-closed a Biztonságos. */
export function autonomyProfileLabelHu(id: unknown): string {
  if (id === "custom") return CUSTOM_PROFILE_LABEL_HU;
  if (id === "independent" || id === "full") {
    return AUTONOMY_PROFILES[id].labelHu;
  }
  return AUTONOMY_PROFILES.safe.labelHu;
}

function readKey(cfg: unknown, key: string): unknown {
  try {
    if (cfg === null || typeof cfg !== "object") return undefined;
    return (cfg as Record<string, unknown>)[key];
  } catch {
    return undefined; // dobó getter: fail-closed alapérték
  }
}

/**
 * A cfg aktuális kapcsoló-állása a meglévő alapérték-szemantikával:
 * rootAccess csak `=== true` esetén BE (isHostGateOpen), a többi
 * kapcsoló `!== false` esetén BE (settingsView), backupSchedule
 * alapból "daily" (phase4c init). Érvénytelen érték = alapérték.
 */
export function readAutonomySwitches(cfg: unknown): AutonomySwitches {
  const backup = readKey(cfg, "backupSchedule");
  return {
    rootAccess: readKey(cfg, "rootAccess") === true,
    skillsEnabled: readKey(cfg, "skillsEnabled") !== false,
    autoMcpEnabled: readKey(cfg, "autoMcpEnabled") !== false,
    dreamingEnabled: readKey(cfg, "dreamingEnabled") !== false,
    lanWatchEnabled: readKey(cfg, "lanWatchEnabled") !== false,
    dailyCostLimitEnabled: readKey(cfg, "dailyCostLimitEnabled") !== false,
    backupSchedule: BACKUP_SCHEDULES.includes(backup as BackupSchedule)
      ? (backup as BackupSchedule)
      : "daily",
  };
}

function switchesEqual(a: AutonomySwitches, b: AutonomySwitches): boolean {
  return SWITCH_KEYS.every((k) => a[k] === b[k]);
}

/**
 * Melyik profilnak felel meg a cfg kapcsoló-állása?
 * Önálló és Teljes kapcsolói azonosak, ezért tárolt profilazonosító
 * nélkül az óvatosabb Önálló a válasz; tárolt "full" csak akkor
 * érvényes, ha a kapcsolók tényleg a Teljes állásban vannak.
 * Egyébként Egyéni.
 */
export function detectAutonomyProfile(
  cfg: unknown,
  storedProfileId?: unknown,
): AutonomyProfileId {
  const current = readAutonomySwitches(cfg);
  if (switchesEqual(current, AUTONOMY_PROFILES.safe.switches)) return "safe";
  if (switchesEqual(current, AUTONOMY_PROFILES.independent.switches)) {
    return storedProfileId === "full" ? "full" : "independent";
  }
  return "custom";
}

export interface CustomOverridesResult {
  /** Érvényes, alkalmazható kapcsoló-felülírások. */
  switches: Partial<AutonomySwitches>;
  approval: Partial<ApprovalPolicy>;
  timeouts: Partial<ExecTimeouts>;
  /** Elutasított kulcsok indokkal (garancia, pénz, ismeretlen…). */
  rejected: { key: string; reasonHu: string }[];
}

const APPROVAL_KEYS: readonly ApprovalActionKind[] = [
  "destructive",
  "externalWrite",
  "osUpdate",
  "routerChange",
  "selfModify",
  "haControl",
];

const TIMEOUT_KEYS = Object.keys(EXEC_TIMEOUT_LIMITS) as (keyof ExecTimeouts)[];

/**
 * Egyéni felülírások validálása. Garanciát, LOCKDOWN-állapotot,
 * pénzösszeget, MCP-szerverlistát vagy ismeretlen kulcsot tartalmazó
 * bemenet nem dob hibát, hanem az adott kulcs elutasításra kerül és
 * a többi érvényes felülírás megmarad. Timeout-érték normalizálva
 * kerül vissza (plafonnal), sosem 0/végtelen.
 */
export function validateCustomOverrides(input: unknown): CustomOverridesResult {
  const out: CustomOverridesResult = {
    switches: {},
    approval: {},
    timeouts: {},
    rejected: [],
  };
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    if (input !== undefined && input !== null) {
      out.rejected.push({
        key: "(bemenet)",
        reasonHu: "az egyéni felülírás objektum kell legyen",
      });
    }
    return out;
  }
  for (const key of Object.keys(input as Record<string, unknown>)) {
    const value = readKey(input, key);
    if (NEVER_PROFILE_MANAGED.has(key)) {
      out.rejected.push({
        key,
        reasonHu: GUARANTEE_KEYS.includes(key as keyof AutonomyGuarantees)
          ? "garancia, profilból nem kapcsolható ki"
          : "profil által nem kezelt mező (állapot/pénz/titok/szerverlista)",
      });
      continue;
    }
    if ((SWITCH_KEYS as readonly string[]).includes(key)) {
      if (key === "backupSchedule") {
        if (BACKUP_SCHEDULES.includes(value as BackupSchedule)) {
          out.switches.backupSchedule = value as BackupSchedule;
        } else {
          out.rejected.push({
            key,
            reasonHu: `backupSchedule csak ${BACKUP_SCHEDULES.join("/")} lehet`,
          });
        }
      } else if (typeof value === "boolean") {
        (out.switches as Record<string, unknown>)[key] = value;
      } else {
        out.rejected.push({ key, reasonHu: "kapcsoló csak boolean lehet" });
      }
      continue;
    }
    if ((APPROVAL_KEYS as readonly string[]).includes(key)) {
      if (typeof value === "boolean") {
        out.approval[key as ApprovalActionKind] = value;
      } else {
        out.rejected.push({
          key,
          reasonHu: "jóváhagyási szabály csak boolean lehet",
        });
      }
      continue;
    }
    if ((TIMEOUT_KEYS as readonly string[]).includes(key)) {
      const k = key as keyof ExecTimeouts;
      out.timeouts[k] = normalizeExecTimeout(k, value);
      continue;
    }
    out.rejected.push({ key, reasonHu: "ismeretlen autonómia-kulcs" });
  }
  return out;
}

/**
 * Egy exec-timeout normalizálása a sandbox.ts meglévő szabályával
 * összhangban: érvénytelen (nem szám, NaN, végtelen, <= 0) értékre
 * alapérték, egyébként [min, max] közé szorítva. A timeout ezzel
 * nem kapcsolható ki és nem nyújtható a plafon fölé.
 */
export function normalizeExecTimeout(
  kind: keyof ExecTimeouts,
  value: unknown,
): number {
  const limit = EXEC_TIMEOUT_LIMITS[kind] ?? EXEC_TIMEOUT_LIMITS.rootExecMs;
  const t = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(t) || t <= 0) return limit.defaultMs;
  return Math.min(limit.maxMs, Math.max(limit.minMs, Math.round(t)));
}

export function normalizeExecTimeouts(
  input: Partial<Record<keyof ExecTimeouts, unknown>> | null | undefined,
): ExecTimeouts {
  return {
    rootExecMs: normalizeExecTimeout("rootExecMs", input?.rootExecMs),
    sandboxMs: normalizeExecTimeout("sandboxMs", input?.sandboxMs),
    mcpRequestMs: normalizeExecTimeout("mcpRequestMs", input?.mcpRequestMs),
  };
}

export interface ResolvedAutonomy {
  profileId: AutonomyProfileId;
  labelHu: string;
  /** A cfg-be írandó kapcsoló-patch (csak kezelt kulcsok). */
  switches: AutonomySwitches;
  approval: ApprovalPolicy;
  timeouts: ExecTimeouts;
  guarantees: Readonly<AutonomyGuarantees>;
  /** Egyéni felülírásból elutasított kulcsok (kész profilnál üres). */
  rejected: { key: string; reasonHu: string }[];
}

/**
 * Profil feloldása alkalmazható kapcsoló-patch-csé és szabályokká.
 * Tiszta függvény: nem ír cfg-t, nem ment, nem auditál — a bekötés
 * dolga a patch alkalmazása, mentése és auditálása.
 *
 * - safe/independent/full: a kész profil állása, a cfg-től függetlenül.
 * - custom: a cfg jelenlegi állása + érvényes felülírások; a
 *   jóváhagyási szabály és timeout alapja az Önálló profil
 *   (óvatos alap: destruktív/külső/OS/router jóváhagyással).
 * - ismeretlen profilazonosító: fail-closed Biztonságos.
 */
export function resolveAutonomyProfile(
  profileId: unknown,
  cfg?: unknown,
  customOverrides?: unknown,
): ResolvedAutonomy {
  if (profileId === "custom") {
    const v = validateCustomOverrides(customOverrides);
    return {
      profileId: "custom",
      labelHu: CUSTOM_PROFILE_LABEL_HU,
      switches: { ...readAutonomySwitches(cfg), ...v.switches },
      approval: { ...AUTONOMY_PROFILES.independent.approval, ...v.approval },
      timeouts: normalizeExecTimeouts({
        ...AUTONOMY_PROFILES.independent.timeouts,
        ...v.timeouts,
      }),
      guarantees: AUTONOMY_GUARANTEES,
      rejected: v.rejected,
    };
  }
  const id: Exclude<AutonomyProfileId, "custom"> =
    profileId === "independent" || profileId === "full"
      ? profileId
      : "safe";
  const p = AUTONOMY_PROFILES[id];
  return {
    profileId: id,
    labelHu: p.labelHu,
    switches: { ...p.switches },
    approval: { ...p.approval },
    timeouts: { ...p.timeouts },
    guarantees: AUTONOMY_GUARANTEES,
    rejected: [],
  };
}

/**
 * Garancia-kikényszerítés tetszőleges bemenetre (pl. settings POST):
 * a visszaadott garanciák mindig mind BE vannak, a kikapcsolási
 * kísérletek listázva térnek vissza, hogy a bekötés auditálhassa.
 */
export function enforceGuarantees(input?: unknown): {
  guarantees: Readonly<AutonomyGuarantees>;
  rejectedDisableAttempts: (keyof AutonomyGuarantees)[];
} {
  const rejectedDisableAttempts: (keyof AutonomyGuarantees)[] = [];
  if (input !== null && typeof input === "object") {
    for (const key of GUARANTEE_KEYS) {
      if (readKey(input, key) === false) rejectedDisableAttempts.push(key);
    }
  }
  return { guarantees: AUTONOMY_GUARANTEES, rejectedDisableAttempts };
}

export interface ExecutionDecision {
  allowed: boolean;
  needsApproval: boolean;
  /** LOCKDOWN/vészleállító miatt blokkolt (profil nem oldja fel). */
  blockedByLockdown: boolean;
  /** Futtatás előtt snapshot/mentés kötelező (garancia). */
  snapshotRequired: boolean;
  reasonHu: string;
}

/**
 * Egy művelet futtatási döntése profil + állapot alapján.
 * LOCKDOWN vagy aktív vészleállító minden profilt blokkol, a
 * Teljest is. Snapshot destruktív és önmódosító művelet előtt
 * minden profilban kötelező; ha a snapshot nem készül el, a
 * bekötésnek blokkolnia kell (ahogy a selfModify ma is teszi).
 */
export function decideAutonomyExecution(input: {
  profileId?: unknown;
  cfg?: unknown;
  customOverrides?: unknown;
  action: ApprovalActionKind;
  lockdown?: unknown;
  emergencyStopActive?: unknown;
}): ExecutionDecision {
  const resolved = resolveAutonomyProfile(
    input?.profileId,
    input?.cfg,
    input?.customOverrides,
  );
  const snapshotRequired =
    input?.action === "destructive" || input?.action === "selfModify";
  if (input?.lockdown === true || input?.emergencyStopActive === true) {
    return {
      allowed: false,
      needsApproval: false,
      blockedByLockdown: true,
      snapshotRequired,
      reasonHu:
        "LOCKDOWN/vészleállító aktív: profil nem oldja fel, feloldás csak kézzel.",
    };
  }
  const needsApproval =
    resolved.approval[input?.action as ApprovalActionKind] !== false;
  return {
    allowed: !needsApproval,
    needsApproval,
    blockedByLockdown: false,
    snapshotRequired,
    reasonHu: needsApproval
      ? `${resolved.labelHu} profil: ${String(input?.action)} jóváhagyással fut.`
      : `${resolved.labelHu} profil: ${String(input?.action)} jóváhagyás nélkül futhat` +
        (snapshotRequired ? ", snapshot után." : "."),
  };
}

/**
 * sudo -n újraírási döntés (terv, tiszta függvény).
 *
 * Jelenlegi út (server/index.ts runRoot/runCommand):
 *   exec(`sudo -n bash -c '<kézzel escape-elt parancs>'`,
 *        { shell: "/bin/bash", timeout: 60000,
 *          env: { ...process.env, HOME: "/root" } })
 * Problémák: dupla shell-parse és kézi idézőjel-escape (törékeny),
 * a teljes process.env (benne esetleges titkok) átöröklődik a root
 * gyerekbe, a .bashrc-zajt utólagos regex szűri a kimenetből.
 *
 * Döntés: execFile argv-forma, külső shell nélkül:
 *   execFile("sudo", ["-n", "--", "/bin/bash", "-c", command],
 *            { shell: false, timeout, maxBuffer, env: scrubbed })
 * - A `-n` marad: nem interaktív, jelszót sosem kér és nem lóg;
 *   ha a sudoers jelszót követel, őszintén hibával áll le.
 *   Nincs `sudo -S` vault-jelszóval és nincs jelszó-prompt.
 * - A parancs egyetlen argv-elem a bash -c-nek: nincs escape-réteg,
 *   a run_command shell-szemantikája változatlan.
 * - Nem login shell (`-c`, nem `-lc`): nincs .bashrc mellékhatás/zaj,
 *   a PATH rögzített a scrubbed env-ben (sandbox.ts mintájára).
 * - Ha a folyamat már root (uid 0), a sudo kihagyható; egyébként
 *   kötelező, profil (Teljes sem) nem hagyhatja el.
 * - Üres vagy NUL-t tartalmazó parancs elutasítva.
 */
export interface SudoExecPlan {
  ok: boolean;
  file: string;
  args: string[];
  shell: false;
  timeoutMs: number;
  maxBufferBytes: number;
  /** Csak ezek az env-kulcsok mehetnek át; process.env nem öröklődik. */
  env: Record<string, string>;
  interactive: false;
  usesSudo: boolean;
  errorHu?: string;
}

export function planSudoExec(
  command: unknown,
  options?: {
    profileId?: unknown;
    timeoutMs?: unknown;
    uid?: unknown;
    maxBufferBytes?: unknown;
  },
): SudoExecPlan {
  const resolved = resolveAutonomyProfile(options?.profileId);
  const timeoutMs = normalizeExecTimeout(
    "rootExecMs",
    options?.timeoutMs ?? resolved.timeouts.rootExecMs,
  );
  const maxBufferRaw = Number(options?.maxBufferBytes);
  const maxBufferBytes =
    Number.isFinite(maxBufferRaw) && maxBufferRaw > 0
      ? Math.min(16 * 1024 * 1024, Math.max(65536, Math.round(maxBufferRaw)))
      : 1024 * 1024;
  const env: Record<string, string> = {
    PATH: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    HOME: "/root",
    LANG: "C.UTF-8",
    TZ: "Europe/Budapest",
  };
  const cmd = typeof command === "string" ? command : "";
  if (!cmd.trim() || cmd.includes("\0")) {
    return {
      ok: false,
      file: "",
      args: [],
      shell: false,
      timeoutMs,
      maxBufferBytes,
      env,
      interactive: false,
      usesSudo: false,
      errorHu: "üres vagy érvénytelen parancs nem futtatható",
    };
  }
  const alreadyRoot = options?.uid === 0;
  return {
    ok: true,
    file: alreadyRoot ? "/bin/bash" : "sudo",
    args: alreadyRoot
      ? ["-c", cmd]
      : ["-n", "--", "/bin/bash", "-c", cmd],
    shell: false,
    timeoutMs,
    maxBufferBytes,
    env,
    interactive: false,
    usesSudo: !alreadyRoot,
  };
}

/** Emberi összefoglaló a settings felületre / státuszra. */
export function autonomySummaryHu(
  profileId: unknown,
  cfg?: unknown,
  customOverrides?: unknown,
): string {
  const r = resolveAutonomyProfile(profileId, cfg, customOverrides);
  const onOff = (b: boolean) => (b ? "BE" : "KI");
  const approvalKinds = APPROVAL_KEYS.filter((k) => r.approval[k]);
  return [
    `Autonómia: ${r.labelHu}`,
    `root=${onOff(r.switches.rootAccess)} skill=${onOff(r.switches.skillsEnabled)} ` +
      `auto-MCP=${onOff(r.switches.autoMcpEnabled)} dreaming=${onOff(r.switches.dreamingEnabled)} ` +
      `LAN-őrszem=${onOff(r.switches.lanWatchEnabled)} ` +
      `költségkeret=${onOff(r.switches.dailyCostLimitEnabled)} ` +
      `backup=${r.switches.backupSchedule}`,
    approvalKinds.length
      ? `Jóváhagyással fut: ${approvalKinds.join(", ")}`
      : "Jóváhagyás-kérés nélkül fut (audit + LOCKDOWN + snapshot marad)",
    `Timeout: root exec ${r.timeouts.rootExecMs} ms, ` +
      `sandbox ${r.timeouts.sandboxMs} ms, MCP ${r.timeouts.mcpRequestMs} ms`,
  ].join("\n");
}
