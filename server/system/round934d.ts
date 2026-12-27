// NovaSwarm 0.9.34 D csomag: maradék gated platform/dashboard/
// enterprise döntésmotorok. Minden funkció tiszta, determinisztikus
// függvény: nincs hálózati hívás, nincs fájlírás, nincs véletlen és
// nincs aktuális idő — a végrehajtást mindig a hívó köti be, a kapuk
// döntése után. Alapállások, amelyekből ez a modul nem enged:
// - platform: a Raspberry Pi az elsődleges cél, a többi mögötte áll;
// - dashboard/auth: alapból single-user (egy tulajdonos), a
//   szerepkörök és a többfelhasználós mód kapu mögött vannak;
// - enterprise/telemetria: alapból KI, előnézet és az előnézetre
//   szóló jóváhagyás nélkül semmi nem küldhető;
// - MDM/föderáció és társai: prepared-gated, külön jóváhagyással;
// - rejtett/debug felületek: owner-only, másnak a létezésük sem
//   derül ki a válaszból;
// - router-optimalizálás: csak időablak-terv readback-kel, ez a
//   modul soha nem alkalmaz beállítást;
// - Home Assistant vezérlés: csak tételes entitás+akció
//   jóváhagyással, „mindent engedélyezek" típusú wildcard nincs.
import { createHash } from "node:crypto";

/* ------------------------------------------------------------ */
/* Közös segédek                                                 */
/* ------------------------------------------------------------ */

export function normalizeHu934d(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function shortHash(input: string): string {
  return createHash("sha256").update(input).digest("hex").slice(0, 16);
}

function isHour(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) &&
    value >= 0 && value <= 23;
}

/* ------------------------------------------------------------ */
/* (1) Platform / telepítés / CLI döntésmotor — Pi elsődleges    */
/* ------------------------------------------------------------ */

export type PlatformId =
  | "raspberry-pi" | "linux-x64" | "linux-arm64" | "docker"
  | "macos" | "windows";

export type PlatformSupport = "primary" | "supported" | "prepared-gated";

export interface PlatformProfile {
  id: PlatformId;
  nameHu: string;
  support: PlatformSupport;
  installMethodHu: string;
  prerequisitesHu: string[];
  minRamMb: number;
  recommendedRamMb: number;
  notesHu: string;
}

/** Sorrend = prioritás: a Pi az elsődleges, minden más mögötte. */
export const PLATFORM_PROFILES: PlatformProfile[] = [
  {
    id: "raspberry-pi",
    nameHu: "Raspberry Pi (Linux, ARM64)",
    support: "primary",
    installMethodHu: "Natív telepítő a Pi-n, systemd szolgáltatásként",
    prerequisitesHu: ["64 bites Raspberry Pi OS / Debian",
      "Node.js 22+", "legalább 8 GB szabad tárhely"],
    minRamMb: 1024,
    recommendedRamMb: 2048,
    notesHu: "Ez az elsődleges és tesztelt célplatform; minden " +
      "funkció először itt készül el és itt igazolódik.",
  },
  {
    id: "linux-arm64",
    nameHu: "Linux ARM64 (nem Pi)",
    support: "supported",
    installMethodHu: "Natív telepítő, systemd szolgáltatásként",
    prerequisitesHu: ["Debian/Ubuntu alapú disztribúció",
      "Node.js 22+"],
    minRamMb: 1024,
    recommendedRamMb: 2048,
    notesHu: "A Pi-útvonalat követi, hardverspecifikus részek nélkül.",
  },
  {
    id: "linux-x64",
    nameHu: "Linux x86_64",
    support: "supported",
    installMethodHu: "Natív telepítő, systemd szolgáltatásként",
    prerequisitesHu: ["Debian/Ubuntu alapú disztribúció",
      "Node.js 22+"],
    minRamMb: 1024,
    recommendedRamMb: 2048,
    notesHu: "Szerverre/mini-PC-re; a Pi marad az elsődleges cél.",
  },
  {
    id: "docker",
    nameHu: "Docker konténer",
    support: "supported",
    installMethodHu: "Konténerkép, kötetre mentett állapottal",
    prerequisitesHu: ["Docker Engine", "perzisztens kötet az állapotnak"],
    minRamMb: 1024,
    recommendedRamMb: 2048,
    notesHu: "Csak nem-Pi gépen ajánlott; Pi-n a natív telepítés " +
      "az elsődleges, konténer ott nem váltja ki.",
  },
  {
    id: "macos",
    nameHu: "macOS",
    support: "prepared-gated",
    installMethodHu: "Előkészített, de nem elsődleges útvonal",
    prerequisitesHu: ["Node.js 22+", "külön platform-jóváhagyás"],
    minRamMb: 2048,
    recommendedRamMb: 4096,
    notesHu: "Kapu mögött: külön jóváhagyás nélkül nem telepítünk rá.",
  },
  {
    id: "windows",
    nameHu: "Windows",
    support: "prepared-gated",
    installMethodHu: "Előkészített, de nem elsődleges útvonal",
    prerequisitesHu: ["Node.js 22+", "külön platform-jóváhagyás"],
    minRamMb: 2048,
    recommendedRamMb: 4096,
    notesHu: "Kapu mögött: külön jóváhagyás nélkül nem telepítünk rá.",
  },
];

export function platformById(id: string): PlatformProfile | null {
  return PLATFORM_PROFILES.find((p) => p.id === id) ?? null;
}

export interface PlatformProbe {
  os?: string;
  arch?: string;
  isRaspberryPi?: boolean;
  ramMb?: number;
  hasDocker?: boolean;
  preferDocker?: boolean;
}

export interface PlatformDecision {
  ok: boolean;
  gated: boolean;
  recommendedId: PlatformId | null;
  isPrimary: boolean;
  reasonHu: string;
  warningsHu: string[];
  installMethodHu: string | null;
}

export function decidePlatform(probe: PlatformProbe = {}): PlatformDecision {
  const os = normalizeHu934d(probe.os ?? "");
  const arch = normalizeHu934d(probe.arch ?? "");
  const warningsHu: string[] = [];
  let id: PlatformId | null = null;
  let reasonHu = "";

  if (probe.isRaspberryPi) {
    // A Pi mindig nyer: Docker-kérés sem írja felül a natív utat.
    id = "raspberry-pi";
    reasonHu = "Raspberry Pi észlelve: ez az elsődleges platform, " +
      "natív telepítéssel.";
    if (probe.preferDocker) {
      warningsHu.push("Pi-n a Docker nem ajánlott: a natív " +
        "telepítés az elsődleges, a konténer csak kerülőút lenne.");
    }
  } else if (probe.preferDocker && probe.hasDocker) {
    id = "docker";
    reasonHu = "Kifejezett Docker-kérés elérhető Dockerrel, nem Pi-n.";
  } else if (os.includes("linux") &&
    (arch === "arm64" || arch === "aarch64")) {
    id = "linux-arm64";
    reasonHu = "Linux ARM64, de nem Pi: támogatott, a Pi mögött.";
  } else if (os.includes("linux") &&
    (arch === "x64" || arch === "x86_64" || arch === "amd64")) {
    id = "linux-x64";
    reasonHu = "Linux x86_64: támogatott, a Pi mögött.";
  } else if (os.includes("mac") || os === "darwin") {
    id = "macos";
    reasonHu = "macOS: előkészített, kapu mögötti platform.";
  } else if (os.includes("win")) {
    id = "windows";
    reasonHu = "Windows: előkészített, kapu mögötti platform.";
  }

  if (!id) {
    return {
      ok: false, gated: true, recommendedId: null, isPrimary: false,
      reasonHu: "Ismeretlen platform: nem találgatunk, telepítési " +
        "döntés csak azonosított rendszerre születik.",
      warningsHu, installMethodHu: null,
    };
  }

  const profile = platformById(id) as PlatformProfile;
  let gated = profile.support === "prepared-gated";
  if (typeof probe.ramMb === "number" && Number.isFinite(probe.ramMb)) {
    if (probe.ramMb < profile.minRamMb) {
      gated = true;
      warningsHu.push(`Kevés memória: ${probe.ramMb} MB < ` +
        `${profile.minRamMb} MB minimum — telepítés kapu mögött.`);
    } else if (probe.ramMb < profile.recommendedRamMb) {
      warningsHu.push(`Szűk memória: ${probe.ramMb} MB, ajánlott ` +
        `${profile.recommendedRamMb} MB — könnyű módban fusson.`);
    }
  }
  if (gated && profile.support === "prepared-gated") {
    warningsHu.push("Prepared-gated platform: külön " +
      "platform-jóváhagyás kell a telepítéshez.");
  }
  return {
    ok: true, gated, recommendedId: id,
    isPrimary: profile.support === "primary",
    reasonHu, warningsHu, installMethodHu: profile.installMethodHu,
  };
}

export interface InstallPlanOptions {
  approved?: boolean;
  backupDone?: boolean;
  platformApproved?: boolean;
  /** Alapból true: terv készül, végrehajtás nem. */
  dryRun?: boolean;
}

export interface InstallPlan {
  ok: boolean;
  platformId: PlatformId | null;
  mode: "dry-run" | "execute-ready" | "gated";
  canExecute: boolean;
  executed: false;
  stepsHu: string[];
  cliCommands: string[];
  gateReasonsHu: string[];
}

export function planInstall(
  platformId: string,
  options: InstallPlanOptions = {},
): InstallPlan {
  const profile = platformById(platformId);
  if (!profile) {
    return {
      ok: false, platformId: null, mode: "gated", canExecute: false,
      executed: false, stepsHu: [], cliCommands: [],
      gateReasonsHu: [`Ismeretlen platform: ${platformId}`],
    };
  }
  const gateReasonsHu: string[] = [];
  if (!options.approved) {
    gateReasonsHu.push("Telepítési jóváhagyás hiányzik.");
  }
  if (!options.backupDone) {
    gateReasonsHu.push("Frissítés/telepítés előtti mentés hiányzik.");
  }
  if (profile.support === "prepared-gated" && !options.platformApproved) {
    gateReasonsHu.push("Prepared-gated platform külön jóváhagyása " +
      "hiányzik.");
  }
  const dryRun = options.dryRun !== false;
  if (dryRun) {
    gateReasonsHu.push("Dry-run mód: csak terv készül, semmi nem fut.");
  }
  const canExecute = gateReasonsHu.length === 0;
  return {
    ok: true,
    platformId: profile.id,
    mode: canExecute ? "execute-ready" : dryRun ? "dry-run" : "gated",
    canExecute,
    executed: false,
    stepsHu: [
      `Előfeltételek ellenőrzése: ${profile.prerequisitesHu.join("; ")}.`,
      "Állapotmentés (snapshot) készítése és ellenőrzése.",
      `Telepítés: ${profile.installMethodHu}.`,
      "Szolgáltatás indítása és egészség-ellenőrzés (doctor).",
      "Verzió és funkciólista visszaolvasása (readback); eltérésnél " +
        "visszaállítás a mentésből.",
    ],
    cliCommands: [
      "novaswarm doctor",
      "novaswarm backup",
      `novaswarm install --platform ${profile.id}`,
      "novaswarm status",
    ],
    gateReasonsHu,
  };
}

export type CliIntent =
  | "status" | "doctor" | "logs" | "install" | "update"
  | "backup" | "rollback" | "uninstall";

export interface CliDecision {
  ok: boolean;
  intent: string;
  command: string | null;
  mutating: boolean;
  approvalRequired: boolean;
  confirmPhraseRequired: boolean;
  reasonHu: string;
}

const CLI_TABLE: Record<CliIntent, Omit<CliDecision, "ok" | "intent">> = {
  status: {
    command: "novaswarm status", mutating: false,
    approvalRequired: false, confirmPhraseRequired: false,
    reasonHu: "Csak olvas: állapot és verzió.",
  },
  doctor: {
    command: "novaswarm doctor", mutating: false,
    approvalRequired: false, confirmPhraseRequired: false,
    reasonHu: "Csak olvas: előfeltétel- és egészség-ellenőrzés.",
  },
  logs: {
    command: "novaswarm logs", mutating: false,
    approvalRequired: false, confirmPhraseRequired: false,
    reasonHu: "Csak olvas: napló, titkok kitakarva.",
  },
  backup: {
    command: "novaswarm backup", mutating: true,
    approvalRequired: false, confirmPhraseRequired: false,
    reasonHu: "Mentést ír, meglévő állapotot nem módosít.",
  },
  install: {
    command: "novaswarm install", mutating: true,
    approvalRequired: true, confirmPhraseRequired: false,
    reasonHu: "Telepítés csak jóváhagyással és mentés után.",
  },
  update: {
    command: "novaswarm update", mutating: true,
    approvalRequired: true, confirmPhraseRequired: false,
    reasonHu: "Frissítés csak jóváhagyással, mentéssel és " +
      "visszaolvasással.",
  },
  rollback: {
    command: "novaswarm rollback", mutating: true,
    approvalRequired: true, confirmPhraseRequired: false,
    reasonHu: "Visszaállítás csak jóváhagyással, megnevezett " +
      "mentésből.",
  },
  uninstall: {
    command: "novaswarm uninstall", mutating: true,
    approvalRequired: true, confirmPhraseRequired: true,
    reasonHu: "Eltávolítás jóváhagyással és külön megerősítő " +
      "kifejezéssel; adat csak külön döntéssel törlődik.",
  },
};

export function decideCliCommand(intent: string): CliDecision {
  const key = normalizeHu934d(intent) as CliIntent;
  const row = CLI_TABLE[key];
  if (!row) {
    return {
      ok: false, intent, command: null, mutating: false,
      approvalRequired: true, confirmPhraseRequired: false,
      reasonHu: `Ismeretlen CLI-szándék: ${intent} — nem találunk ` +
        "ki parancsot.",
    };
  }
  return { ok: true, intent: key, ...row };
}

/* ------------------------------------------------------------ */
/* (2) Dashboard / felhasználók / auth — single-user alap        */
/* ------------------------------------------------------------ */

export type DashboardRoleId = "owner" | "operator" | "viewer";

export type DashboardAction =
  | "read" | "operate" | "configure" | "manage_users"
  | "manage_roles" | "debug" | "approve";

export interface DashboardRole {
  id: DashboardRoleId;
  nameHu: string;
  permissions: DashboardAction[];
  notesHu: string;
}

/** Szerepkörök léteznek, de alapból csak a tulajdonos él. */
export const DASHBOARD_ROLES: DashboardRole[] = [
  {
    id: "owner",
    nameHu: "Tulajdonos",
    permissions: ["read", "operate", "configure", "manage_users",
      "manage_roles", "debug", "approve"],
    notesHu: "Az egyetlen alapértelmezett felhasználó; pontosan " +
      "egy tulajdonos lehet.",
  },
  {
    id: "operator",
    nameHu: "Operátor",
    permissions: ["read", "operate"],
    notesHu: "Kapu mögött: csak többfelhasználós mód " +
      "jóváhagyása után hozható létre.",
  },
  {
    id: "viewer",
    nameHu: "Néző",
    permissions: ["read"],
    notesHu: "Kapu mögött: csak olvas, semmit nem vezérel.",
  },
];

export const DEFAULT_AUTH_POLICY = {
  mode: "single-user",
  defaultRole: "owner" as DashboardRoleId,
  multiUserEnabledByDefault: false,
  rolesBehindGate: true,
  exactlyOneOwner: true,
  unauthenticatedAccess: false,
  sessionIdleTimeoutMinutes: 720,
  noteHu: "Alapból egyetlen felhasználó (a tulajdonos) van; " +
    "további felhasználó és szerepkör csak külön jóváhagyási " +
    "kapu mögött kapcsolható be.",
} as const;

export function dashboardRoleById(id: string): DashboardRole | null {
  return DASHBOARD_ROLES.find((r) => r.id === id) ?? null;
}

export interface AuthGateInput {
  authenticated?: boolean;
  role?: string;
  action: DashboardAction;
  userCount?: number;
  multiUserApproved?: boolean;
}

export interface AuthGateDecision {
  allowed: boolean;
  gated: boolean;
  reasonHu: string;
}

export function authGateDecision(input: AuthGateInput): AuthGateDecision {
  if (!input.authenticated) {
    return {
      allowed: false, gated: true,
      reasonHu: "Bejelentkezés nélkül nincs dashboard-hozzáférés.",
    };
  }
  const role = dashboardRoleById(input.role ?? "");
  if (!role) {
    return {
      allowed: false, gated: true,
      reasonHu: "Ismeretlen szerepkör: hozzáférés megtagadva " +
        "(fail-closed).",
    };
  }
  const userCount = input.userCount ?? 1;
  if (role.id !== "owner" && !input.multiUserApproved) {
    return {
      allowed: false, gated: true,
      reasonHu: "Single-user alapállás: nem-tulajdonos szerepkör " +
        "csak a többfelhasználós mód jóváhagyása után él.",
    };
  }
  if ((input.action === "manage_users" ||
    input.action === "manage_roles") && !input.multiUserApproved) {
    return {
      allowed: false, gated: true,
      reasonHu: "Felhasználó-/szerepkör-kezelés kapu mögött van: " +
        "előbb a többfelhasználós módot kell jóváhagyni.",
    };
  }
  if (!role.permissions.includes(input.action)) {
    return {
      allowed: false, gated: true,
      reasonHu: `A(z) ${role.nameHu} szerepkör nem végezheti: ` +
        `${input.action}.`,
    };
  }
  return {
    allowed: true, gated: false,
    reasonHu: userCount > 1 && !input.multiUserApproved
      ? "Tulajdonosi hozzáférés engedélyezve; figyelem: több " +
        "felhasználó látszik jóváhagyott többfelhasználós mód nélkül."
      : "Engedélyezve a szerepkör jogosultságai szerint.",
  };
}

export interface UserProvisioningInput {
  existingUserCount?: number;
  requestedRole: string;
  multiUserApproved?: boolean;
  approvedByOwner?: boolean;
}

export interface UserProvisioningPlan {
  ok: boolean;
  canCreate: boolean;
  gated: boolean;
  created: false;
  reasonHu: string;
  stepsHu: string[];
}

export function planUserProvisioning(
  input: UserProvisioningInput,
): UserProvisioningPlan {
  const role = dashboardRoleById(input.requestedRole);
  const stepsHu = [
    "Többfelhasználós mód jóváhagyásának ellenőrzése.",
    "Tulajdonosi jóváhagyás a konkrét felhasználóra és szerepkörre.",
    "Meghívó/jelszó beállítása a felhasználó által, nem chatben.",
    "Első bejelentkezés és szerepkör visszaolvasása (readback).",
  ];
  if (!role) {
    return {
      ok: false, canCreate: false, gated: true, created: false,
      reasonHu: `Ismeretlen szerepkör: ${input.requestedRole}.`,
      stepsHu,
    };
  }
  if (role.id === "owner" && (input.existingUserCount ?? 1) >= 1) {
    return {
      ok: true, canCreate: false, gated: true, created: false,
      reasonHu: "Pontosan egy tulajdonos lehet: második owner nem " +
        "hozható létre, csak tulajdonos-átadás külön eljárással.",
      stepsHu,
    };
  }
  if (!input.multiUserApproved) {
    return {
      ok: true, canCreate: false, gated: true, created: false,
      reasonHu: "Single-user alapállás: új felhasználó csak a " +
        "többfelhasználós mód jóváhagyása után hozható létre.",
      stepsHu,
    };
  }
  if (!input.approvedByOwner) {
    return {
      ok: true, canCreate: false, gated: true, created: false,
      reasonHu: "Tulajdonosi jóváhagyás hiányzik ehhez a " +
        "felhasználóhoz.",
      stepsHu,
    };
  }
  return {
    ok: true, canCreate: true, gated: false, created: false,
    reasonHu: `Létrehozható: ${role.nameHu} szerepkör, jóváhagyott ` +
      "többfelhasználós módban. A létrehozást a hívó végzi.",
    stepsHu,
  };
}

/* ------------------------------------------------------------ */
/* (3) Enterprise / telemetria — alapból KI, előnézet nélkül nem */
/* ------------------------------------------------------------ */

export const TELEMETRY_POLICY = {
  enabledByDefault: false,
  previewRequired: true,
  approvalBoundToPreviewHash: true,
  contentIncluded: false,
  noteHu: "A telemetria alapból KI van kapcsolva. Bekapcsolva is " +
    "csak az előnézetben megmutatott és jóváhagyott tartalom " +
    "küldhető; előnézet nélkül nincs küldés.",
} as const;

/** Csak ezek a mezők kerülhetnek egyáltalán előnézetbe. */
export const TELEMETRY_ALLOWED_FIELDS = [
  "version", "platform", "uptime_bucket", "feature_counts",
  "error_codes", "test_pass_count", "language",
] as const;

export interface TelemetryPreview {
  fields: Record<string, string | number | boolean>;
  droppedFields: string[];
  previewTextHu: string;
  previewHash: string;
}

export function buildTelemetryPreview(
  payload: Record<string, unknown> = {},
): TelemetryPreview {
  const fields: Record<string, string | number | boolean> = {};
  const droppedFields: string[] = [];
  for (const [key, value] of Object.entries(payload)) {
    const allowed = (TELEMETRY_ALLOWED_FIELDS as readonly string[])
      .includes(key);
    const scalar = typeof value === "string" ||
      typeof value === "number" || typeof value === "boolean";
    if (allowed && scalar) {
      fields[key] = value as string | number | boolean;
    } else {
      // Tartalom, azonosító, titok vagy ismeretlen mező: kimarad,
      // és az előnézetben név szerint látszik, hogy kimaradt.
      droppedFields.push(key);
    }
  }
  const canonical = JSON.stringify(
    Object.keys(fields).sort().map((k) => [k, fields[k]]));
  const lines = Object.keys(fields).sort()
    .map((k) => `- ${k}: ${String(fields[k])}`);
  return {
    fields,
    droppedFields: droppedFields.sort(),
    previewTextHu: [
      "Telemetria-előnézet (csak ez küldhető, jóváhagyás után):",
      ...(lines.length ? lines : ["- (üres: nincs küldhető mező)"]),
      ...(droppedFields.length
        ? [`Kihagyva (nem küldhető): ${droppedFields.sort().join(", ")}`]
        : []),
    ].join("\n"),
    previewHash: shortHash(canonical),
  };
}

export interface TelemetryGateInput {
  enabled?: boolean;
  endpointConfigured?: boolean;
  /** Az előnézet hash-e, amit a tulajdonos látott. */
  previewHash?: string;
  /** A jóváhagyás erre a hash-re szól. */
  approvedPreviewHash?: string;
  /** Ha megvan, a tényleges tartalom hash-ének kell egyeznie. */
  payload?: Record<string, unknown>;
}

export interface TelemetryGateDecision {
  canSend: boolean;
  gated: boolean;
  sent: false;
  reasonHu: string;
  preview: TelemetryPreview | null;
}

export function telemetryGateDecision(
  input: TelemetryGateInput = {},
): TelemetryGateDecision {
  const preview = input.payload
    ? buildTelemetryPreview(input.payload) : null;
  const deny = (reasonHu: string): TelemetryGateDecision => ({
    canSend: false, gated: true, sent: false, reasonHu, preview,
  });
  if (!input.enabled) {
    return deny("Telemetria KI (alapállás): semmi nem küldhető.");
  }
  if (!input.endpointConfigured) {
    return deny("Nincs beállított telemetria-végpont: nincs hova " +
      "küldeni, és nem is küldünk.");
  }
  const effectiveHash = preview?.previewHash ?? input.previewHash;
  if (!effectiveHash) {
    return deny("Előnézet nélkül nem küldünk: előbb meg kell " +
      "mutatni a pontos tartalmat.");
  }
  if (!input.approvedPreviewHash) {
    return deny("Az előnézetre szóló jóváhagyás hiányzik.");
  }
  if (input.approvedPreviewHash !== effectiveHash) {
    return deny("A jóváhagyott előnézet és a küldendő tartalom " +
      "eltér (hash nem egyezik): új előnézet és új jóváhagyás kell.");
  }
  if (preview && Object.keys(preview.fields).length === 0) {
    return deny("Üres előnézet: nincs küldhető mező.");
  }
  return {
    canSend: true, gated: false, sent: false,
    reasonHu: "Küldhető: bekapcsolva, végpont beállítva, a tartalom " +
      "megegyezik a jóváhagyott előnézettel. A küldést a hívó végzi.",
    preview,
  };
}

export type EnterpriseFeatureId =
  | "mdm-managed-settings" | "federation" | "sso"
  | "audit-export" | "otel-export" | "support-access";

export interface EnterpriseFeature {
  id: EnterpriseFeatureId;
  nameHu: string;
  status: "prepared-gated";
  requirementsHu: string[];
  notesHu: string;
}

export const ENTERPRISE_FEATURES: EnterpriseFeature[] = [
  {
    id: "mdm-managed-settings",
    nameHu: "MDM managed settings",
    status: "prepared-gated",
    requirementsHu: ["kezelt eszköz igazolása",
      "tulajdonosi jóváhagyás", "beállítás-előnézet"],
    notesHu: "Vállalati eszközkezelés csak igazoltan kezelt " +
      "eszközön, külön jóváhagyással.",
  },
  {
    id: "federation",
    nameHu: "Föderáció (több példány összekötése)",
    status: "prepared-gated",
    requirementsHu: ["HTTPS társvégpont", "társankénti token",
      "tulajdonosi jóváhagyás", "opt-in, fail-closed"],
    notesHu: "Példányok összekötése csak opt-in módon; token és " +
      "HTTPS nélkül a kapu zárva marad.",
  },
  {
    id: "sso",
    nameHu: "SSO / vállalati bejelentkezés",
    status: "prepared-gated",
    requirementsHu: ["azonosító-szolgáltató beállítása",
      "tulajdonosi jóváhagyás"],
    notesHu: "Single-user alapállásban nincs SSO; csak " +
      "többfelhasználós móddal együtt értelmes.",
  },
  {
    id: "audit-export",
    nameHu: "Auditnapló-export",
    status: "prepared-gated",
    requirementsHu: ["export-előnézet", "tulajdonosi jóváhagyás"],
    notesHu: "Az auditnapló alapból helyben marad; export csak " +
      "előnézettel és jóváhagyással.",
  },
  {
    id: "otel-export",
    nameHu: "OpenTelemetry export",
    status: "prepared-gated",
    requirementsHu: ["OTLP végpont", "tartalom-szűrés beállítása",
      "tulajdonosi jóváhagyás"],
    notesHu: "Metrika/log export tartalom nélkül, alapból KI.",
  },
  {
    id: "support-access",
    nameHu: "Támogatási hozzáférés",
    status: "prepared-gated",
    requirementsHu: ["időkorlátos engedély", "tulajdonosi jóváhagyás",
      "visszavonhatóság"],
    notesHu: "Külső hozzáférés csak időkorláttal és bármikor " +
      "visszavonhatóan.",
  },
];

export function enterpriseFeatureById(
  id: string,
): EnterpriseFeature | null {
  return ENTERPRISE_FEATURES.find((f) => f.id === id) ?? null;
}

export interface EnterpriseGateInput {
  approved?: boolean;
  configured?: boolean;
  httpsPeer?: boolean;
  peerTokenConfigured?: boolean;
  managedDeviceConfirmed?: boolean;
}

export interface EnterpriseGateDecision {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  activated: false;
  reasonHu: string;
  missingHu: string[];
}

export function enterpriseGateDecision(
  featureId: string,
  input: EnterpriseGateInput = {},
): EnterpriseGateDecision {
  const feature = enterpriseFeatureById(featureId);
  if (!feature) {
    return {
      ok: false, allowed: false, gated: true, activated: false,
      reasonHu: `Ismeretlen enterprise funkció: ${featureId}.`,
      missingHu: [],
    };
  }
  const missingHu: string[] = [];
  if (!input.approved) missingHu.push("tulajdonosi jóváhagyás");
  if (!input.configured) missingHu.push("beállítás");
  if (feature.id === "federation") {
    if (!input.httpsPeer) missingHu.push("HTTPS társvégpont");
    if (!input.peerTokenConfigured) {
      missingHu.push("társankénti token");
    }
  }
  if (feature.id === "mdm-managed-settings" &&
    !input.managedDeviceConfirmed) {
    missingHu.push("kezelt eszköz igazolása");
  }
  if (missingHu.length > 0) {
    return {
      ok: true, allowed: false, gated: true, activated: false,
      reasonHu: `${feature.nameHu} prepared-gated; hiányzik: ` +
        `${missingHu.join(", ")}.`,
      missingHu,
    };
  }
  return {
    ok: true, allowed: true, gated: false, activated: false,
    reasonHu: `${feature.nameHu}: a kapu feltételei teljesülnek; ` +
      "a bekapcsolást a hívó végzi, ez a modul nem aktivál.",
    missingHu: [],
  };
}

/* ------------------------------------------------------------ */
/* (4) Rejtett / debug — owner-only kapu                         */
/* ------------------------------------------------------------ */

export const HIDDEN_DEBUG_COMMANDS = [
  { id: "debug", nameHu: "Debug felület", ownerOnly: true },
  { id: "hidden-settings", nameHu: "Rejtett beállítások",
    ownerOnly: true },
  { id: "raw-state", nameHu: "Nyers állapot", ownerOnly: true },
  { id: "feature-flags", nameHu: "Feature flag-ek", ownerOnly: true },
] as const;

export interface DebugGateInput {
  command: string;
  authenticated?: boolean;
  isOwner?: boolean;
}

export interface DebugGateDecision {
  ok: boolean;
  allowed: boolean;
  gated: boolean;
  /** Nem-tulajdonosnak a parancs létezése sem derül ki. */
  revealExistence: boolean;
  responseHu: string;
}

export function debugGateDecision(
  input: DebugGateInput,
): DebugGateDecision {
  const known = HIDDEN_DEBUG_COMMANDS
    .some((c) => c.id === normalizeHu934d(input.command));
  if (!known) {
    return {
      ok: false, allowed: false, gated: true, revealExistence: false,
      responseHu: "Ismeretlen parancs.",
    };
  }
  if (!input.authenticated || !input.isOwner) {
    return {
      ok: true, allowed: false, gated: true, revealExistence: false,
      responseHu: "Ismeretlen parancs.",
    };
  }
  return {
    ok: true, allowed: true, gated: false, revealExistence: true,
    responseHu: "Owner-only debug hozzáférés engedélyezve; a " +
      "kimenetben titok nem jelenhet meg (scrub kötelező).",
  };
}

/** Debug-kimenet takarítása: titok sosem kerül ki nyersen. */
export function scrubDebugText(text: string): string {
  return String(text ?? "")
    .replace(/\b(Bearer)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 [redacted]")
    .replace(/\b(token|password|passwd|secret|api[-_ ]?key|jelszo|jelszó)\b(\s*[:=]\s*)\S+/gi,
      "$1$2[redacted]")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[redacted-hex]");
}

/* ------------------------------------------------------------ */
/* (5) Router-optimalizálás: időablak-terv readback-kel          */
/*     (alkalmazás nélkül — ez a modul nem módosít routert)      */
/* ------------------------------------------------------------ */

export type RouterField =
  | "security_mode" | "wifi24_channel" | "wifi24_bandwidth_mhz"
  | "wifi24_standard" | "wifi5_channel" | "wifi5_bandwidth_mhz"
  | "wps_enabled" | "hotspot_enabled" | "guest_enabled"
  | "remote_access_enabled" | "band_steering_enabled";

export const ROUTER_FIELD_LABELS_HU: Record<RouterField, string> = {
  security_mode: "Wi-Fi titkosítás",
  wifi24_channel: "2,4 GHz csatorna",
  wifi24_bandwidth_mhz: "2,4 GHz sávszélesség (MHz)",
  wifi24_standard: "2,4 GHz szabvány",
  wifi5_channel: "5 GHz csatorna",
  wifi5_bandwidth_mhz: "5 GHz sávszélesség (MHz)",
  wps_enabled: "WPS",
  hotspot_enabled: "Szolgáltatói hotspot",
  guest_enabled: "Vendéghálózat",
  remote_access_enabled: "Távoli elérés",
  band_steering_enabled: "Band steering",
};

export interface RouterChange {
  field: RouterField;
  from: string | number | boolean;
  to: string | number | boolean;
}

function validateRouterChange(change: RouterChange): string | null {
  const label = ROUTER_FIELD_LABELS_HU[change.field];
  if (!label) return `Ismeretlen router-mező: ${String(change.field)}`;
  if (change.from === change.to) {
    return `${label}: a jelenlegi és a célérték azonos, nincs teendő.`;
  }
  switch (change.field) {
    case "security_mode": {
      const to = normalizeHu934d(String(change.to));
      if (!["wpa2-aes", "wpa3", "wpa2-wpa3"].includes(to)) {
        return `${label}: csak WPA2-AES / WPA3 / WPA2-WPA3 felé ` +
          "lépünk, gyengébb titkosítás felé soha.";
      }
      return null;
    }
    case "wifi24_channel":
      return [1, 6, 11].includes(Number(change.to)) ? null
        : `${label}: csak 1, 6 vagy 11 csatorna javasolt.`;
    case "wifi24_bandwidth_mhz":
      return [20, 40].includes(Number(change.to)) ? null
        : `${label}: csak 20 vagy 40 MHz.`;
    case "wifi24_standard": {
      const to = normalizeHu934d(String(change.to));
      return ["n", "ax", "n/ax", "b/g/n/ax"].includes(to) ? null
        : `${label}: ismeretlen szabványérték: ${String(change.to)}.`;
    }
    case "wifi5_channel": {
      const ch = Number(change.to);
      return Number.isInteger(ch) && ch >= 36 && ch <= 165 ? null
        : `${label}: 36 és 165 közötti csatorna kell.`;
    }
    case "wifi5_bandwidth_mhz":
      return [20, 40, 80, 160].includes(Number(change.to)) ? null
        : `${label}: csak 20, 40, 80 vagy 160 MHz.`;
    case "wps_enabled":
    case "hotspot_enabled":
    case "remote_access_enabled":
      return change.to === false ? null
        : `${label}: tervben csak kikapcsolás szerepelhet, ` +
          "bekapcsolás nem.";
    default:
      return typeof change.to === "boolean" ? null
        : `${label}: logikai érték kell.`;
  }
}

export function isWithinWindow(
  hour: number,
  startHour: number,
  endHour: number,
): boolean {
  if (!isHour(hour) || !isHour(startHour) || !isHour(endHour)) {
    return false;
  }
  if (startHour === endHour) return false;
  if (startHour < endHour) return hour >= startHour && hour < endHour;
  return hour >= startHour || hour < endHour; // éjfélen átnyúló ablak
}

function windowDurationHours(startHour: number, endHour: number): number {
  return (endHour - startHour + 24) % 24;
}

export interface RouterWindowPlanInput {
  changes: RouterChange[];
  windowStartHour?: number;
  windowEndHour?: number;
  nowHour?: number;
  approved?: boolean;
}

export interface RouterWindowPlan {
  ok: boolean;
  applied: false;
  canApplyNow: false;
  requiresSeparateApproval: boolean;
  window: { startHour: number; endHour: number; durationHours: number };
  inWindowNow: boolean | null;
  changes: RouterChange[];
  errorsHu: string[];
  stepsHu: string[];
  readbackChecklistHu: string[];
  rollbackHu: string;
  noteHu: string;
}

export function planRouterOptimizationWindow(
  input: RouterWindowPlanInput,
): RouterWindowPlan {
  const startHour = input.windowStartHour ?? 2;
  const endHour = input.windowEndHour ?? 5;
  const errorsHu: string[] = [];
  if (!isHour(startHour) || !isHour(endHour)) {
    errorsHu.push("Az időablak kezdete/vége 0–23 közötti egész óra.");
  } else if (startHour === endHour) {
    errorsHu.push("Az időablak kezdete és vége nem lehet azonos.");
  } else if (windowDurationHours(startHour, endHour) > 6) {
    errorsHu.push("Az időablak legfeljebb 6 óra lehet.");
  }
  const changes = Array.isArray(input.changes) ? input.changes : [];
  if (changes.length === 0) {
    errorsHu.push("Nincs megnevezett változtatás: üres terv nem " +
      "alkalmazható.");
  }
  const seen = new Set<string>();
  for (const change of changes) {
    if (seen.has(change.field)) {
      errorsHu.push(`Duplikált mező a tervben: ${change.field}.`);
      continue;
    }
    seen.add(change.field);
    const error = validateRouterChange(change);
    if (error) errorsHu.push(error);
  }
  const ok = errorsHu.length === 0;
  const pad = (h: number) => String(h).padStart(2, "0");
  const readbackChecklistHu = changes.map((c) =>
    `${ROUTER_FIELD_LABELS_HU[c.field] ?? c.field}: readback = ` +
    `${String(c.to)} (volt: ${String(c.from)})`);
  return {
    ok,
    applied: false,
    canApplyNow: false,
    requiresSeparateApproval: !input.approved,
    window: {
      startHour, endHour,
      durationHours: isHour(startHour) && isHour(endHour)
        ? windowDurationHours(startHour, endHour) : 0,
    },
    inWindowNow: typeof input.nowHour === "number" &&
      isHour(startHour) && isHour(endHour)
      ? isWithinWindow(input.nowHour, startHour, endHour) : null,
    changes,
    errorsHu,
    stepsHu: ok ? [
      `Időablak: ${pad(startHour)}:00–${pad(endHour)}:00; ablakon ` +
        "kívül nem kezdünk módosítást.",
      "Ablak előtt: jelenlegi beállítások mentése (snapshot) és " +
        "visszaolvasása.",
      "Külön jóváhagyás az alkalmazásra, erre a konkrét tervre.",
      "Alkalmazás mezőnként, a titkosítás módosítása utoljára.",
      "Readback minden mezőre: a visszaolvasott értéknek a " +
        "célértékkel kell egyeznie.",
      "Kliensek újracsatlakozásának ellenőrzése; eltérésnél " +
        "visszaállítás a mentésből, még az ablakban.",
    ] : [],
    readbackChecklistHu: ok ? readbackChecklistHu : [],
    rollbackHu: "Bármely readback-eltérés vagy klienshiba esetén " +
      "visszaállítás a mentett állapotra, és jelentés a " +
      "tulajdonosnak; részleges állapot nem maradhat.",
    noteHu: "Ez csak terv: ez a modul routert nem módosít, " +
      "alkalmazás csak külön jóváhagyással, az időablakban, " +
      "readback-kel történhet.",
  };
}

export interface RouterReadbackResult {
  ok: boolean;
  matched: RouterField[];
  mismatchesHu: string[];
  rollbackRequired: boolean;
}

export function evaluateRouterReadback(
  changes: RouterChange[],
  readback: Record<string, string | number | boolean>,
): RouterReadbackResult {
  const matched: RouterField[] = [];
  const mismatchesHu: string[] = [];
  for (const change of changes) {
    const actual = readback[change.field];
    const label = ROUTER_FIELD_LABELS_HU[change.field] ?? change.field;
    if (actual === undefined) {
      mismatchesHu.push(`${label}: nincs readback-érték.`);
    } else if (String(actual) !== String(change.to)) {
      mismatchesHu.push(`${label}: cél ${String(change.to)}, ` +
        `readback ${String(actual)}.`);
    } else {
      matched.push(change.field);
    }
  }
  return {
    ok: mismatchesHu.length === 0,
    matched,
    mismatchesHu,
    rollbackRequired: mismatchesHu.length > 0,
  };
}

/* ------------------------------------------------------------ */
/* (6) HA vezérlés: csak tételes entitás+akció jóváhagyással     */
/* ------------------------------------------------------------ */

export const HA_DOMAIN_ACTIONS: Record<string, string[]> = {
  light: ["turn_on", "turn_off", "toggle"],
  switch: ["turn_on", "turn_off", "toggle"],
  fan: ["turn_on", "turn_off", "toggle"],
  climate: ["set_temperature", "set_hvac_mode", "turn_on", "turn_off"],
  cover: ["open_cover", "close_cover", "stop_cover"],
  lock: ["lock", "unlock"],
  alarm_control_panel: ["arm_home", "arm_away", "disarm"],
  media_player: ["turn_on", "turn_off", "media_play", "media_pause"],
  vacuum: ["start", "pause", "return_to_base"],
  script: ["turn_on"],
  scene: ["turn_on"],
};

/** Ezeknél a tételes jóváhagyás mellé tulajdonosi megerősítés is kell. */
export const HA_SENSITIVE_DOMAINS = ["lock", "alarm_control_panel"];

export interface HaControlRequest {
  entityId: string;
  action: string;
  params?: Record<string, unknown>;
}

export interface HaApproval {
  entityId: string;
  action: string;
  ownerConfirmed?: boolean;
}

export function haApprovalFingerprint(
  items: { entityId: string; action: string }[],
): string {
  const canonical = items
    .map((i) => `${i.entityId}|${i.action}`)
    .sort()
    .join("\n");
  return shortHash(canonical);
}

export interface HaControlItemResult {
  entityId: string;
  action: string;
  status: "approved" | "gated" | "invalid";
  reasonHu: string;
}

export interface HaControlPlan {
  ok: boolean;
  executed: false;
  items: HaControlItemResult[];
  executable: HaControlRequest[];
  fingerprint: string;
  warningsHu: string[];
  noteHu: string;
}

export function planHaControl(
  requests: HaControlRequest[],
  approvals: HaApproval[] = [],
  options: { approvedFingerprint?: string } = {},
): HaControlPlan {
  const warningsHu: string[] = [];
  const approvalByKey = new Map<string, HaApproval>();
  for (const approval of approvals) {
    if (approval.entityId.includes("*") || approval.action === "*") {
      warningsHu.push("Wildcard jóváhagyás elutasítva: csak tételes " +
        "entitás+akció jóváhagyás érvényes.");
      continue;
    }
    approvalByKey.set(`${approval.entityId}|${approval.action}`,
      approval);
  }

  const seen = new Set<string>();
  const uniqueRequests: HaControlRequest[] = [];
  for (const request of requests ?? []) {
    const key = `${request.entityId}|${request.action}`;
    if (seen.has(key)) {
      warningsHu.push(`Duplikált kérés kihagyva: ${key}.`);
      continue;
    }
    seen.add(key);
    uniqueRequests.push(request);
  }

  const fingerprint = haApprovalFingerprint(uniqueRequests);
  const fingerprintMismatch = Boolean(options.approvedFingerprint) &&
    options.approvedFingerprint !== fingerprint;
  if (fingerprintMismatch) {
    warningsHu.push("A jóváhagyás ujjlenyomata nem erre a listára " +
      "szól: a lista változott, új jóváhagyás kell.");
  }

  const items: HaControlItemResult[] = [];
  const executable: HaControlRequest[] = [];
  for (const request of uniqueRequests) {
    const { entityId, action } = request;
    const invalid = (reasonHu: string) =>
      items.push({ entityId, action, status: "invalid", reasonHu });
    if (entityId.includes("*") || action === "*") {
      invalid("Wildcard entitás/akció nem vezérelhető.");
      continue;
    }
    const match = /^([a-z_]+)\.([a-z0-9_]+)$/.exec(entityId);
    if (!match) {
      invalid("Érvénytelen entitásazonosító (domain.név alak kell).");
      continue;
    }
    const domain = match[1] as string;
    const allowedActions = HA_DOMAIN_ACTIONS[domain];
    if (!allowedActions) {
      invalid(`Ismeretlen HA domain: ${domain}.`);
      continue;
    }
    if (!allowedActions.includes(action)) {
      invalid(`A(z) ${domain} domain nem ismeri ezt az akciót: ` +
        `${action}.`);
      continue;
    }
    if (domain === "climate" && action === "set_temperature") {
      const temp = Number(request.params?.temperature);
      if (!Number.isFinite(temp) || temp < 5 || temp > 30) {
        invalid("Célhőmérséklet csak 5–30 °C között állítható.");
        continue;
      }
    }
    if (fingerprintMismatch) {
      items.push({
        entityId, action, status: "gated",
        reasonHu: "A lista ujjlenyomata eltér a jóváhagyottól.",
      });
      continue;
    }
    const approval = approvalByKey.get(`${entityId}|${action}`);
    if (!approval) {
      items.push({
        entityId, action, status: "gated",
        reasonHu: "Nincs tételes jóváhagyás erre az entitás+akció " +
          "párra.",
      });
      continue;
    }
    if (HA_SENSITIVE_DOMAINS.includes(domain) &&
      !approval.ownerConfirmed) {
      items.push({
        entityId, action, status: "gated",
        reasonHu: "Érzékeny domain: a tételes jóváhagyás mellé " +
          "tulajdonosi megerősítés is kell.",
      });
      continue;
    }
    items.push({
      entityId, action, status: "approved",
      reasonHu: "Tételes jóváhagyás megvan erre az entitás+akció párra.",
    });
    executable.push(request);
  }

  return {
    ok: items.every((i) => i.status !== "invalid"),
    executed: false,
    items,
    executable,
    fingerprint,
    warningsHu,
    noteHu: "Csak a tételesen jóváhagyott entitás+akció párok " +
      "végrehajthatók; a végrehajtást és az állapot-readbacket a " +
      "hívó végzi, ez a modul nem vezérel eszközt.",
  };
}

/* ------------------------------------------------------------ */
/* Összefoglaló és magyar parancsok                              */
/* ------------------------------------------------------------ */

export function round934dSummary() {
  return {
    platforms: PLATFORM_PROFILES.length,
    primaryPlatform: "raspberry-pi" as PlatformId,
    gatedPlatforms: PLATFORM_PROFILES
      .filter((p) => p.support === "prepared-gated").length,
    dashboardRoles: DASHBOARD_ROLES.length,
    authMode: DEFAULT_AUTH_POLICY.mode,
    multiUserEnabledByDefault:
      DEFAULT_AUTH_POLICY.multiUserEnabledByDefault,
    telemetryEnabledByDefault: TELEMETRY_POLICY.enabledByDefault,
    telemetryPreviewRequired: TELEMETRY_POLICY.previewRequired,
    enterpriseFeatures: ENTERPRISE_FEATURES.length,
    hiddenDebugCommands: HIDDEN_DEBUG_COMMANDS.length,
    routerWindowDefault: "02:00-05:00",
    routerAppliesChanges: false,
    haWildcardApproval: false,
    noteHu: "0.9.34 D: Pi elsődleges platform, single-user " +
      "dashboard szerepkör-kapuval, telemetria alapból KI és " +
      "előnézethez kötött, MDM/föderáció prepared-gated, debug " +
      "owner-only, router csak időablak-terv readback-kel, HA " +
      "csak tételes entitás+akció jóváhagyással.",
  };
}

export function handleRound934d(text: string): string | null {
  const norm = normalizeHu934d(text);
  if (!norm) return null;

  if (/^platform statusz\b/.test(norm) || norm === "platform") {
    return [
      "Platform státusz (Pi elsődleges):",
      ...PLATFORM_PROFILES.map((p) =>
        `- ${p.nameHu} (${p.id}): ${p.support}. ${p.notesHu}`),
      "Telepítés csak jóváhagyással és mentés után; dry-run " +
        "alapállásban csak terv készül.",
    ].join("\n");
  }

  if (/^telemetria kapu\b/.test(norm) || norm === "telemetria") {
    return [
      "Telemetria kapu: alapból KI van kapcsolva.",
      "Bekapcsolva is csak előnézet után küldhető bármi, és csak " +
        "az a tartalom, amit az előnézet mutatott és jóváhagytál " +
        "(hash-hez kötött jóváhagyás).",
      `Előnézetbe csak ezek a mezők kerülhetnek: ` +
        `${TELEMETRY_ALLOWED_FIELDS.join(", ")}.`,
      "Tartalom, azonosító és titok soha nem megy ki telemetriában.",
    ].join("\n");
  }

  if (/^router idoablak\b/.test(norm) ||
    /^router optimalizalas idoablak\b/.test(norm)) {
    const plan = planRouterOptimizationWindow({
      changes: [
        { field: "wps_enabled", from: true, to: false },
        { field: "security_mode", from: "wpa-wpa2-tkip",
          to: "wpa2-aes" },
      ],
    });
    return [
      `Router időablak terv (alap: ${plan.window.startHour}:00–` +
        `${plan.window.endHour}:00): alkalmazás nélkül, csak terv.`,
      ...plan.stepsHu.map((s, i) => `${i + 1}. ${s}`),
      "Readback-lista a példatervhez:",
      ...plan.readbackChecklistHu.map((r) => `- ${r}`),
      plan.noteHu,
    ].join("\n");
  }

  if (/^dashboard auth\b/.test(norm) ||
    /^felhasznalok kapu\b/.test(norm)) {
    return [
      `Dashboard auth: ${DEFAULT_AUTH_POLICY.noteHu}`,
      ...DASHBOARD_ROLES.map((r) =>
        `- ${r.nameHu} (${r.id}): ${r.permissions.join(", ")}. ` +
        r.notesHu),
    ].join("\n");
  }

  if (/^enterprise kapu\b/.test(norm) || /^mdm kapu\b/.test(norm) ||
    /^foderacio kapu\b/.test(norm)) {
    return [
      "Enterprise kapuk (mind prepared-gated, alapból KI):",
      ...ENTERPRISE_FEATURES.map((f) =>
        `- ${f.nameHu} (${f.id}): kell hozzá: ` +
        `${f.requirementsHu.join(", ")}.`),
    ].join("\n");
  }

  if (/^debug kapu\b/.test(norm)) {
    return "Debug kapu: a rejtett/debug felületek owner-only " +
      "kapu mögött vannak; nem-tulajdonosnak a létezésük sem " +
      "derül ki, a kimenetből a titkok kitakarva kerülnek ki.";
  }

  if (/^ha vezerles kapu\b/.test(norm) ||
    /^home assistant kapu\b/.test(norm)) {
    return "HA vezérlés kapu: Home Assistant eszköz csak tételes " +
      "entitás+akció jóváhagyással vezérelhető; wildcard vagy " +
      "általános engedély nem érvényes, zár/riasztó esetén " +
      "tulajdonosi megerősítés is kell.";
  }

  if (/^cli dontes\b/.test(norm)) {
    return [
      "CLI döntés: olvasó parancsok (status/doctor/logs) " +
        "jóváhagyás nélkül futhatnak.",
      "Módosító parancsok (install/update/rollback) jóváhagyással, " +
        "mentéssel és readback-kel; uninstall külön megerősítő " +
        "kifejezéssel is.",
    ].join("\n");
  }

  return null;
}
