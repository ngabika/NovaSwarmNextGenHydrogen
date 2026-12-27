// NovaSwarm 502+ folytatas, C csomag: 441-460 partial tetelek elo
// bekotese a round501c determinisztikus magja fole. Ami itt "elo":
// valos Node/OS adatok (process, os, statfs), valos fajlok olvasasa
// (hash/meret/kor, config, naplo, SQLite-fejlec), valos kriptografia
// (HMAC-SHA256 es Ed25519, node:crypto). Ami tovabbra is kapu mogott
// van es ez a modul NEM hajtja vegre: telepites, OTA-telepites es
// rollback-vegrehajtas, kulso backupcel engedelyezese, config fajlba
// irasa, naplo rotacioja/torlese, VACUUM, diagnosztika megosztasa,
// helyreallitas vegrehajtasa. A handleRound502c bekotese az index.ts-be
// kulon lepes; ez a fajl onmagaban nem allitja, hogy mar routolva van.

import {
  createHash, createHmac, generateKeyPairSync, sign as cryptoSign,
  timingSafeEqual, verify as cryptoVerify,
} from "node:crypto";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import {
  checkPrerequisites, dbMaintenanceDecision, diagnosticBundle,
  disasterRecoveryPlan, exportConfigVersioned, healthReadyResponses,
  inMaintenanceWindow, logRotationDecision, otaRollbackDecision,
  redactSecrets, sdWearPlan, timeSyncAssessment, updateChannelDecision,
  validateConfigImport, validateExternalBackupTarget, validateOtaManifest,
  type DisasterScenario, type OtaManifest, type PrereqCheck,
} from "./round501c.js";

export type ProposalStatus502c =
  | "implemented-live" | "implemented-core" | "prepared-gated" | "implemented";
export interface Proposal502c {
  id: number; title: string; status: ProposalStatus502c; note: string;
}
const L = "implemented-live" as const;
const gatedNote =
  "Elo dontes/validacio valos adatokbol kesz es tesztelt; a vegrehajtas " +
  "jovahagyas es kulon bekotes mogott marad.";
const unchangedCore =
  "A round501c magja valtozatlanul ervenyes; ebben a korben nem bovult.";
const unchangedGated =
  "A round501c terve/dontese ervenyes; eles vegrehajtas tovabbra is kapu mogott.";

export const PROPOSALS_502C: Proposal502c[] = [
  { id: 441, title: "Telepítő --check gépi kimenete", status: L,
    note: "JSON-generator valos kornyezeti adatokkal + argv-parser kesz; az install.sh bekotese kulon lepes." },
  { id: 442, title: "Telepítési dry-run terv", status: "implemented-core", note: unchangedCore },
  { id: 443, title: "Előfeltétel-ellenőrzés bővítése", status: L,
    note: "Valos Node/OS/RAM/lemez (statfs) adatokbol ellenoriz; portellenorzes aszinkron." },
  { id: 444, title: "Megszakadt telepítés folytatása", status: "prepared-gated", note: unchangedGated },
  { id: 445, title: "Aláírt OTA-manifeszt", status: L,
    note: "HMAC-SHA256 es Ed25519 alairas/ellenorzes node:crypto-val, fajlbol hash-elt manifeszt; kulcskezeles es OTA-telepites kapu mogott." },
  { id: 446, title: "OTA egészségellenőrzéses visszaállással", status: L, note: gatedNote },
  { id: 447, title: "Backup-megőrzési szabály és helyelőrejelzés", status: "implemented",
    note: "Mar kesz a round500e checkBackup retenciojaban; itt nem duplikaljuk." },
  { id: 448, title: "Automatikus visszaállítási próba", status: "prepared-gated", note: unchangedGated },
  { id: 449, title: "Opcionális külső backupcél", status: L,
    note: "Backupfajl validatora valos hash+meret+kor alapjan kesz; kulso cel engedelyezese kapu mogott." },
  { id: 450, title: "Verziózott konfiguráció export/import", status: L,
    note: "Valos configfajl olvasasa, titokszurt export es import-terv kesz; fajlba iras kapu mogott." },
  { id: 451, title: "Egészség- és készenléti végpont", status: L,
    note: "Health/ready valasz elo folyamat-/lemezadatokkal kesz; HTTP-route bekotese kulon lepes." },
  { id: 452, title: "Naplórotáció és lemezbetelés-védelem", status: L,
    note: "Valos naplofajlok es lemezhasznalat alapjan dont; rotacio/torles kapu mogott." },
  { id: 453, title: "Systemd erőforráskorlátok", status: "prepared-gated", note: unchangedGated },
  { id: 454, title: "Adatbázis-karbantartás ütemezése", status: L,
    note: "SQLite-fejlecbol olvasott meret/freelist + terv es tervellenorzo kesz; VACUUM kapu mogott." },
  { id: 455, title: "Időszinkron-ellenőrzés", status: L,
    note: "Eltérésbecslés valos mintákból (NTP-stílusú, medián); NTP-lekérdezés maga nem történik itt." },
  { id: 456, title: "SD-kártya kopásának csökkentése", status: L,
    note: "Kopásbecslés írásmennyiségből, /proc/diskstats olvasással ahol elérhető; endurance feltevés jelölve." },
  { id: 457, title: "Frissítési csatornák és karbantartási ablak", status: L,
    note: "Ablakellenőrző valós órával és verzió-összehasonlítással; frissítés indítása kapu mögött." },
  { id: 458, title: "Eltávolító adatválasztással", status: "prepared-gated", note: unchangedGated },
  { id: 459, title: "Redaktált diagnosztikai csomag", status: L,
    note: "Csomag elo adatokbol, titokszuressel kesz; fajlba iras/megosztas kapu mogott." },
  { id: 460, title: "Katasztrófa-helyreállítási forgatókönyv", status: L,
    note: "Helyreallitasi allapotgep a forgatokonyv-terv felett kesz; visszaallitas vegrehajtasa kapu mogott." },
];

export function proposals502cSummary(): string {
  const c = (s: ProposalStatus502c) =>
    PROPOSALS_502C.filter((p) => p.status === s).length;
  return `441–460 (502c): ${PROPOSALS_502C.length} javaslat, ` +
    `${c(L)} implemented-live, ${c("implemented-core")} implemented-core, ` +
    `${c("prepared-gated")} prepared-gated, ${c("implemented")} implemented (447, mashol kesz).`;
}

/* ---------- kozos segedek ---------- */

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const MB = 1024 * 1024;
function diskInfo(diskPath: string):
  { freeMb: number; totalMb: number; usedPct: number } | null {
  try {
    const st = fs.statfsSync(diskPath);
    const total = st.blocks * st.bsize;
    const free = st.bavail * st.bsize;
    if (total <= 0) return null;
    return {
      freeMb: Math.floor(free / MB),
      totalMb: Math.floor(total / MB),
      usedPct: Math.round(((total - free) / total) * 1000) / 10,
    };
  } catch { return null; }
}

/** Fajl sha256-a reszletekben olvasva, a teljes fajl betoltese nelkul. */
export function hashFileSha256(filePath: string): string {
  const hash = createHash("sha256");
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(64 * 1024);
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n === 0) break;
      hash.update(buf.subarray(0, n));
    }
  } finally { fs.closeSync(fd); }
  return hash.digest("hex");
}

/* ---------- 443: elofeltetelek valos adatokbol ---------- */

export interface LiveEnvironment {
  nodeVersion: string; platform: string; arch: string; osRelease: string;
  cpuCores: number; ramMb: number; freeRamMb: number;
  diskPath: string; freeDiskMb: number | null; totalDiskMb: number | null;
  diskUsedPct: number | null; uptimeSec: number; loadAvg1m: number;
}

export function collectLiveEnvironment(opts: { diskPath?: string } = {}):
  LiveEnvironment {
  const diskPath = opts.diskPath ?? process.cwd();
  const disk = diskInfo(diskPath);
  return {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    cpuCores: os.cpus().length,
    ramMb: Math.floor(os.totalmem() / MB),
    freeRamMb: Math.floor(os.freemem() / MB),
    diskPath,
    freeDiskMb: disk?.freeMb ?? null,
    totalDiskMb: disk?.totalMb ?? null,
    diskUsedPct: disk?.usedPct ?? null,
    uptimeSec: Math.floor(process.uptime()),
    loadAvg1m: Math.round((os.loadavg()[0] ?? 0) * 100) / 100,
  };
}

/** Szabad-e a port: rovid ideig megprobalunk rahallgatni, aztan zarunk. */
export function checkPortFree(port: number, host = "127.0.0.1"):
  Promise<{ port: number; free: boolean; detail: string }> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", (err: NodeJS.ErrnoException) => resolve({
      port, free: false,
      detail: err.code === "EADDRINUSE"
        ? `a(z) ${port} port foglalt` : `portellenőrzés hiba: ${err.code ?? err.message}`,
    }));
    srv.listen(port, host, () => srv.close(() => resolve({
      port, free: true, detail: `a(z) ${port} port szabad`,
    })));
  });
}

export function checkPrerequisitesLive(opts: {
  diskPath?: string; portFree?: boolean; minNodeMajor?: number;
  minDiskMb?: number; minRamMb?: number; env?: LiveEnvironment;
} = {}): {
  ok: boolean; env: LiveEnvironment; checks: PrereqCheck[];
  problems: string[]; warnings: string[];
} {
  const env = opts.env ?? collectLiveEnvironment({ diskPath: opts.diskPath });
  const base = checkPrerequisites({
    nodeVersion: env.nodeVersion,
    freeDiskMb: env.freeDiskMb ?? undefined,
    ramMb: env.ramMb, arch: env.arch, os: env.platform,
    portFree: opts.portFree,
    minNodeMajor: opts.minNodeMajor, minDiskMb: opts.minDiskMb,
    minRamMb: opts.minRamMb,
  });
  const checks = [...base.checks];
  let writable = false;
  try { fs.accessSync(env.diskPath, fs.constants.W_OK); writable = true; }
  catch { writable = false; }
  checks.push({
    name: "írhatóság", ok: writable,
    level: writable ? "ok" : "hiba",
    detail: writable ? `${env.diskPath} írható` : `${env.diskPath} nem írható`,
  });
  if (env.freeRamMb < 256) checks.push({
    name: "szabad RAM", ok: true, level: "figyelmeztetés",
    detail: `csak ${env.freeRamMb} MB szabad RAM telepítéskor`,
  });
  return {
    ok: checks.every((c) => c.ok), env, checks,
    problems: checks.filter((c) => c.level === "hiba").map((c) => c.detail),
    warnings: checks.filter((c) => c.level === "figyelmeztetés")
      .map((c) => c.detail),
  };
}

/* ---------- 441: telepito --check JSON elo adatokkal ---------- */

export function parseInstallerCheckArgs(argv: string[]): {
  mode: "check" | "install" | "help"; json: boolean;
  version: string | null; diskPath: string | null; errors: string[];
} {
  const errors: string[] = [];
  let mode: "check" | "install" | "help" = "install";
  let json = false, version: string | null = null, diskPath: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (a === "--check") mode = "check";
    else if (a === "--json") json = true;
    else if (a === "--help" || a === "-h") mode = "help";
    else if (a === "--version") version = argv[++i] ?? null;
    else if (a.startsWith("--version=")) version = a.slice("--version=".length);
    else if (a === "--disk-path") diskPath = argv[++i] ?? null;
    else if (a.startsWith("--disk-path=")) diskPath = a.slice("--disk-path=".length);
    else errors.push(`ismeretlen kapcsoló: ${a}`);
  }
  if (mode === "check" && !json) json = true; // --check gepi kimenetet ad
  return { mode, json, version, diskPath, errors };
}

export function installerCheckJsonLive(opts: {
  version?: string; diskPath?: string; portFree?: boolean;
  minNodeMajor?: number; minDiskMb?: number; minRamMb?: number;
  generatedAt?: string; env?: LiveEnvironment;
} = {}): { json: string; exitCode: number; ok: boolean;
  body: Record<string, unknown> } {
  const r = checkPrerequisitesLive(opts);
  const failed = r.checks.filter((c) => !c.ok);
  const body: Record<string, unknown> = {
    tool: "novaswarm-installer", mode: "check", schemaVersion: 1,
    version: opts.version ?? null,
    generatedAt: opts.generatedAt ?? new Date().toISOString(),
    ok: r.ok,
    summary: { total: r.checks.length,
      passed: r.checks.length - failed.length, failed: failed.length },
    environment: {
      node: r.env.nodeVersion, platform: r.env.platform, arch: r.env.arch,
      cpuCores: r.env.cpuCores, ramMb: r.env.ramMb,
      freeDiskMb: r.env.freeDiskMb, diskUsedPct: r.env.diskUsedPct,
    },
    checks: r.checks,
    problems: r.problems, warnings: r.warnings,
  };
  return { json: JSON.stringify(body, null, 2),
    exitCode: r.ok ? 0 : 1, ok: r.ok, body };
}

/* ---------- 445: alairt OTA-manifeszt HMAC + Ed25519 ---------- */

export interface SignedOtaManifestLive {
  manifest: OtaManifest;
  algorithm: "HMAC-SHA256" | "Ed25519";
  signature: string; // HMAC: hex, Ed25519: base64
}

export function generateOtaKeyPair(): {
  publicKeyPem: string; privateKeyPem: string;
  note: string;
} {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    note: "a privát kulcs titok: vaultba/fájlba való, soha nem chatbe vagy logba",
  };
}

export function manifestFromFileLive(filePath: string, opts: {
  version: string; channel: "stable" | "beta"; releasedAt?: string;
  minCurrentVersion?: string;
}): OtaManifest {
  const st = fs.statSync(filePath);
  if (!st.isFile()) throw new Error(`nem fájl: ${filePath}`);
  const manifest: OtaManifest = {
    version: opts.version, channel: opts.channel,
    sha256: hashFileSha256(filePath), sizeBytes: st.size,
    releasedAt: opts.releasedAt ?? new Date().toISOString(),
    ...(opts.minCurrentVersion
      ? { minCurrentVersion: opts.minCurrentVersion } : {}),
  };
  const errors = validateOtaManifest(manifest);
  if (errors.length) throw new Error(`érvénytelen manifeszt: ${errors.join("; ")}`);
  return manifest;
}

export function signOtaManifestLive(manifest: OtaManifest,
  key: { hmacSecret: string } | { privateKeyPem: string }):
  SignedOtaManifestLive {
  const errors = validateOtaManifest(manifest);
  if (errors.length) throw new Error(`érvénytelen manifeszt: ${errors.join("; ")}`);
  const payload = Buffer.from(canonicalJson(manifest), "utf8");
  if ("hmacSecret" in key) {
    if (!key.hmacSecret || key.hmacSecret.length < 16)
      throw new Error("az aláíró titok legalább 16 karakter kell legyen");
    return { manifest, algorithm: "HMAC-SHA256",
      signature: createHmac("sha256", key.hmacSecret)
        .update(payload).digest("hex") };
  }
  return { manifest, algorithm: "Ed25519",
    signature: cryptoSign(null, payload, key.privateKeyPem).toString("base64") };
}

export function verifyOtaManifestLive(signed: SignedOtaManifestLive,
  key: { hmacSecret: string } | { publicKeyPem: string }):
  { valid: boolean; reasons: string[] } {
  const reasons = validateOtaManifest(signed.manifest);
  if (reasons.length) return { valid: false, reasons };
  const payload = Buffer.from(canonicalJson(signed.manifest), "utf8");
  try {
    if (signed.algorithm === "HMAC-SHA256") {
      if (!("hmacSecret" in key) || !key.hmacSecret)
        return { valid: false, reasons: ["HMAC-manifeszthez aláíró titok kell"] };
      const expected = createHmac("sha256", key.hmacSecret)
        .update(payload).digest();
      const given = Buffer.from(String(signed.signature), "hex");
      const valid = given.length === expected.length &&
        timingSafeEqual(given, expected);
      return { valid, reasons: [valid ? "HMAC-aláírás érvényes"
        : "HMAC-aláírás nem egyezik: a manifeszt módosult vagy rossz a titok"] };
    }
    if (signed.algorithm === "Ed25519") {
      if (!("publicKeyPem" in key) || !key.publicKeyPem)
        return { valid: false, reasons: ["Ed25519-manifeszthez publikus kulcs kell"] };
      const valid = cryptoVerify(null, payload, key.publicKeyPem,
        Buffer.from(String(signed.signature), "base64"));
      return { valid, reasons: [valid ? "Ed25519-aláírás érvényes"
        : "Ed25519-aláírás nem egyezik: a manifeszt módosult vagy rossz a kulcs"] };
    }
    return { valid: false,
      reasons: [`ismeretlen aláírási algoritmus: ${String(signed.algorithm)}`] };
  } catch (err) {
    return { valid: false,
      reasons: [`aláírás-ellenőrzési hiba: ${err instanceof Error ? err.message : String(err)}`] };
  }
}

/* ---------- 451 + 446: health/ready es rollback elo adatokbol ---------- */

export interface LiveProbe { name: string; ok: boolean; critical: boolean;
  detail: string; }

export function collectLiveProbes(opts: {
  diskPath?: string; minFreeDiskMb?: number; maxRssMb?: number;
  components?: Record<string, { ok: boolean; critical?: boolean;
    detail?: string }>;
} = {}): LiveProbe[] {
  const env = collectLiveEnvironment({ diskPath: opts.diskPath });
  const rssMb = Math.floor(process.memoryUsage().rss / MB);
  const maxRss = opts.maxRssMb ?? Math.max(256, Math.floor(env.ramMb * 0.8));
  const minFree = opts.minFreeDiskMb ?? 256;
  const probes: LiveProbe[] = [
    { name: "folyamat", ok: true, critical: true,
      detail: `él, uptime ${env.uptimeSec} mp` },
    { name: "memória", ok: rssMb <= maxRss, critical: true,
      detail: `RSS ${rssMb} MB (határ ${maxRss} MB)` },
    { name: "lemez", ok: env.freeDiskMb !== null && env.freeDiskMb >= minFree,
      critical: true,
      detail: env.freeDiskMb === null ? "szabad lemez ismeretlen"
        : `${env.freeDiskMb} MB szabad (határ ${minFree} MB)` },
    { name: "terhelés", ok: env.loadAvg1m <= Math.max(1, env.cpuCores * 2),
      critical: false,
      detail: `loadavg(1m) ${env.loadAvg1m}, magok: ${env.cpuCores}` },
  ];
  for (const [name, c] of Object.entries(opts.components ?? {}))
    probes.push({ name, ok: c.ok, critical: c.critical ?? false,
      detail: c.detail ?? (c.ok ? "rendben" : "hiba") });
  return probes;
}

export function healthReadyLive(opts: {
  version: string; diskPath?: string; minFreeDiskMb?: number;
  maxRssMb?: number;
  components?: Record<string, { ok: boolean; critical?: boolean;
    detail?: string }>;
}): {
  health: { statusCode: 200; contentType: string; body: Record<string, unknown>; json: string };
  ready: { statusCode: 200 | 503; contentType: string; body: Record<string, unknown>; json: string };
  probes: LiveProbe[];
} {
  const probes = collectLiveProbes(opts);
  const components = Object.fromEntries(probes.map((p) =>
    [p.name, { ok: p.ok, critical: p.critical, detail: p.detail }]));
  const r = healthReadyResponses({ version: opts.version,
    uptimeSec: process.uptime(), components });
  const wrap = <T extends 200 | 503>(x: { statusCode: T;
    body: Record<string, unknown> }) => ({
    statusCode: x.statusCode, contentType: "application/json",
    body: x.body, json: JSON.stringify(x.body),
  });
  return { health: wrap(r.health), ready: wrap(r.ready), probes };
}

/** Egymás utáni health-hibák számlálójának léptetése (tiszta). */
export function updateHealthFailureStreak(previous: number, ok: boolean): number {
  return ok ? 0 : Math.max(0, Math.floor(previous)) + 1;
}

export function rollbackDecisionFromLiveHealth(opts: {
  diskPath?: string; minFreeDiskMb?: number; maxRssMb?: number;
  components?: Record<string, { ok: boolean; critical?: boolean;
    detail?: string }>;
  consecutiveFailures?: number; soakMinutesElapsed?: number;
  requiredSoakMinutes?: number;
} = {}): { decision: "commit" | "várj" | "rollback"; reasons: string[];
  probes: LiveProbe[]; executesRollback: false; needsApproval: true } {
  const probes = collectLiveProbes(opts);
  const d = otaRollbackDecision({ probes,
    consecutiveFailures: opts.consecutiveFailures,
    soakMinutesElapsed: opts.soakMinutesElapsed,
    requiredSoakMinutes: opts.requiredSoakMinutes });
  return { ...d, probes, executesRollback: false, needsApproval: true };
}

/* ---------- 449: kulso backup validalas hash+meret+kor ---------- */

export function validateBackupFileLive(filePath: string, opts: {
  expectedSha256?: string; expectedSizeBytes?: number;
  maxAgeHours?: number; minSizeBytes?: number; nowMs?: number;
} = {}): {
  ok: boolean; exists: boolean; sizeBytes: number | null;
  sha256: string | null; ageHours: number | null;
  errors: string[]; warnings: string[];
} {
  const errors: string[] = [], warnings: string[] = [];
  let st: fs.Stats;
  try { st = fs.statSync(filePath); }
  catch {
    return { ok: false, exists: false, sizeBytes: null, sha256: null,
      ageHours: null, errors: [`a mentésfájl nem található: ${filePath}`],
      warnings };
  }
  if (!st.isFile()) errors.push(`nem fájl: ${filePath}`);
  const minSize = opts.minSizeBytes ?? 1;
  if (st.size < minSize)
    errors.push(`a mentés túl kicsi: ${st.size} bájt (minimum ${minSize})`);
  if (opts.expectedSizeBytes !== undefined &&
      st.size !== opts.expectedSizeBytes)
    errors.push(`méret nem egyezik: ${st.size} != ${opts.expectedSizeBytes} bájt`);
  const ageHours = Math.round(
    (((opts.nowMs ?? Date.now()) - st.mtimeMs) / 3600000) * 10) / 10;
  if (opts.maxAgeHours !== undefined && ageHours > opts.maxAgeHours)
    errors.push(`a mentés ${ageHours} órás (határ ${opts.maxAgeHours} óra)`);
  else if (ageHours > 26)
    warnings.push(`a mentés ${ageHours} órás, frissebb ajánlott`);
  let sha256: string | null = null;
  if (st.isFile()) {
    sha256 = hashFileSha256(filePath);
    if (opts.expectedSha256 &&
        sha256.toLowerCase() !== opts.expectedSha256.toLowerCase())
      errors.push("sha256 nem egyezik: a mentés sérült vagy másik fájl");
  }
  return { ok: errors.length === 0, exists: true, sizeBytes: st.size,
    sha256, ageHours, errors, warnings };
}

export function validateExternalBackupLive(input: {
  target: Parameters<typeof validateExternalBackupTarget>[0];
  filePath?: string; expectedSha256?: string; maxAgeHours?: number;
}): { ok: boolean; errors: string[]; warnings: string[];
  target: ReturnType<typeof validateExternalBackupTarget>;
  file: ReturnType<typeof validateBackupFileLive> | null;
  gate: { requiresApproval: true; requiresTestRestore: true; autoEnable: false } } {
  const target = validateExternalBackupTarget(input.target);
  const file = input.filePath
    ? validateBackupFileLive(input.filePath,
      { expectedSha256: input.expectedSha256,
        maxAgeHours: input.maxAgeHours })
    : null;
  const errors = [...target.errors, ...(file?.errors ?? [])];
  const warnings = [...target.warnings, ...(file?.warnings ?? [])];
  if (!file) warnings.push("nincs helyi mentésfájl megadva hash-ellenőrzéshez");
  return { ok: errors.length === 0, errors, warnings, target, file,
    gate: target.gate };
}

/* ---------- 450: config export/import elo fajlbol ---------- */

export function exportConfigFileLive(configPath: string, opts: {
  appVersion?: string; exportedAt?: string;
} = {}): { ok: boolean; error: string | null;
  payload: ReturnType<typeof exportConfigVersioned> | null;
  json: string | null; removedSecrets: string[] } {
  let raw: string;
  try { raw = fs.readFileSync(configPath, "utf8"); }
  catch (err) {
    return { ok: false, payload: null, json: null, removedSecrets: [],
      error: `config nem olvasható: ${err instanceof Error ? err.message : String(err)}` };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch {
    return { ok: false, payload: null, json: null, removedSecrets: [],
      error: "config nem érvényes JSON" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    return { ok: false, payload: null, json: null, removedSecrets: [],
      error: "config gyökere nem objektum" };
  const payload = exportConfigVersioned(
    parsed as Record<string, unknown>,
    { appVersion: opts.appVersion,
      exportedAt: opts.exportedAt ?? new Date().toISOString() });
  return { ok: true, error: null, payload,
    json: JSON.stringify(payload, null, 2),
    removedSecrets: payload.removedSecrets };
}

export function importConfigPlanLive(payload: unknown, opts: {
  knownKeys?: string[]; currentConfig?: Record<string, unknown>;
} = {}): {
  ok: boolean; errors: string[]; warnings: string[];
  mergedConfig: Record<string, unknown> | null;
  changedKeys: string[]; strippedSecrets: string[];
  writes: false; requiresApproval: true;
} {
  const parsed = typeof payload === "string"
    ? (() => { try { return JSON.parse(payload) as unknown; }
        catch { return null; } })()
    : payload;
  if (parsed === null && typeof payload === "string")
    return { ok: false, errors: ["import nem érvényes JSON"], warnings: [],
      mergedConfig: null, changedKeys: [], strippedSecrets: [],
      writes: false, requiresApproval: true };
  const v = validateConfigImport(parsed, { knownKeys: opts.knownKeys });
  if (!v.ok || !v.config)
    return { ok: false, errors: v.errors, warnings: v.warnings,
      mergedConfig: null, changedKeys: [],
      strippedSecrets: v.strippedSecrets,
      writes: false, requiresApproval: true };
  const current = opts.currentConfig ?? {};
  // Redaktalt ertekkel nem irjuk felul a meglevo titkot/ertekeket.
  const incoming = Object.fromEntries(Object.entries(v.config)
    .filter(([, val]) => val !== "[REDAKTÁLVA]"));
  const mergedConfig = { ...current, ...incoming };
  const changedKeys = Object.keys(incoming).filter((k) =>
    canonicalJson(current[k]) !== canonicalJson(incoming[k]));
  return { ok: true, errors: [], warnings: v.warnings, mergedConfig,
    changedKeys, strippedSecrets: v.strippedSecrets,
    writes: false, requiresApproval: true };
}

/* ---------- 452: naplorotacio elo fajlokbol ---------- */

export function inspectLogsLive(input: {
  logDir?: string; files?: string[]; diskPath?: string;
  maxLogMb?: number; keepFiles?: number;
}): {
  ok: boolean; error: string | null;
  files: { path: string; sizeMb: number; ageDays: number }[];
  totalMb: number; diskUsedPct: number | null; freeDiskMb: number | null;
  decision: ReturnType<typeof logRotationDecision> | null;
  pruneCandidates: string[]; executes: false; needsApproval: true;
} {
  const paths: string[] = [...(input.files ?? [])];
  if (input.logDir) {
    try {
      for (const name of fs.readdirSync(input.logDir))
        paths.push(path.join(input.logDir, name));
    } catch (err) {
      return { ok: false, files: [], totalMb: 0, diskUsedPct: null,
        freeDiskMb: null, decision: null, pruneCandidates: [],
        executes: false, needsApproval: true,
        error: `naplókönyvtár nem olvasható: ${err instanceof Error ? err.message : String(err)}` };
    }
  }
  const now = Date.now();
  const files = paths.flatMap((p) => {
    try {
      const st = fs.statSync(p);
      if (!st.isFile()) return [];
      return [{ path: p,
        sizeMb: Math.round((st.size / MB) * 1000) / 1000,
        ageDays: Math.round(((now - st.mtimeMs) / 86400000) * 10) / 10,
        mtimeMs: st.mtimeMs }];
    } catch { return []; }
  }).sort((a, b) => a.mtimeMs - b.mtimeMs);
  const totalMb = Math.round(
    files.reduce((s, f) => s + f.sizeMb, 0) * 1000) / 1000;
  const disk = diskInfo(input.diskPath ?? input.logDir ?? process.cwd());
  const largest = files.reduce((m, f) => Math.max(m, f.sizeMb), 0);
  const decision = logRotationDecision({
    logSizeMb: Math.max(largest, totalMb),
    diskUsedPct: disk?.usedPct ?? 0,
    maxLogMb: input.maxLogMb, keepFiles: input.keepFiles,
    freeDiskMb: disk?.freeMb,
  });
  const keep = decision.keepFiles;
  const pruneCandidates = decision.action === "none" ? []
    : files.slice(0, Math.max(0, files.length - keep)).map((f) => f.path);
  return { ok: true, error: null,
    files: files.map(({ path: p, sizeMb, ageDays }) =>
      ({ path: p, sizeMb, ageDays })),
    totalMb, diskUsedPct: disk?.usedPct ?? null,
    freeDiskMb: disk?.freeMb ?? null, decision, pruneCandidates,
    executes: false, needsApproval: true };
}

/* ---------- 454: DB karbantartas terv + ellenorzo elo fejlecbol ---------- */

export function inspectDatabaseLive(dbPath: string, opts: {
  daysSinceVacuum?: number; hour?: number;
  windowStartHour?: number; windowEndHour?: number;
} = {}): {
  ok: boolean; error: string | null; sizeMb: number | null;
  isSqlite: boolean; pageSize: number | null; pageCount: number | null;
  freelistPages: number | null; freelistPct: number | null;
  decision: ReturnType<typeof dbMaintenanceDecision> | null;
  plan: string[]; executes: false; needsApproval: true;
} {
  let st: fs.Stats;
  try { st = fs.statSync(dbPath); }
  catch {
    return { ok: false, sizeMb: null, isSqlite: false, pageSize: null,
      pageCount: null, freelistPages: null, freelistPct: null,
      decision: null, plan: [], executes: false, needsApproval: true,
      error: `adatbázis nem található: ${dbPath}` };
  }
  const sizeMb = Math.round((st.size / MB) * 1000) / 1000;
  const head = Buffer.alloc(100);
  let read = 0;
  const fd = fs.openSync(dbPath, "r");
  try { read = fs.readSync(fd, head, 0, 100, 0); }
  finally { fs.closeSync(fd); }
  const isSqlite = read >= 16 &&
    head.subarray(0, 16).toString("latin1") === "SQLite format 3\0";
  if (!isSqlite)
    return { ok: false, sizeMb, isSqlite, pageSize: null, pageCount: null,
      freelistPages: null, freelistPct: null, decision: null, plan: [],
      executes: false, needsApproval: true,
      error: "nem SQLite adatbázis (hiányzó fejléc), karbantartás nem tervezhető" };
  const pageSizeRaw = head.readUInt16BE(16);
  const pageSize = pageSizeRaw === 1 ? 65536 : pageSizeRaw;
  const pageCount = head.readUInt32BE(28);
  const freelistPages = head.readUInt32BE(36);
  const freelistPct = pageCount > 0
    ? Math.round((freelistPages / pageCount) * 1000) / 10 : 0;
  const decision = dbMaintenanceDecision({
    dbSizeMb: sizeMb, freelistPct, daysSinceVacuum: opts.daysSinceVacuum,
    hour: opts.hour ?? new Date().getHours(),
    windowStartHour: opts.windowStartHour,
    windowEndHour: opts.windowEndHour,
  });
  const plan = decision.action === "none" ? []
    : ["friss mentés készítése és ellenőrzése (kötelező VACUUM előtt)",
       ...(decision.action.includes("vacuum") ? ["VACUUM"] : []),
       "ANALYZE", "PRAGMA integrity_check", "health/ready ellenőrzése"];
  return { ok: true, error: null, sizeMb, isSqlite, pageSize, pageCount,
    freelistPages, freelistPct, decision, plan,
    executes: false, needsApproval: true };
}

export function validateDbMaintenancePlan(plan: {
  steps: string[]; inWindow: boolean; backupVerified: boolean;
}): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [], warnings: string[] = [];
  const steps = plan.steps.map((s) => s.toLowerCase());
  const hasVacuum = steps.some((s) => s.includes("vacuum"));
  if (hasVacuum && !plan.backupVerified)
    errors.push("VACUUM csak ellenőrzött friss mentéssel futhat");
  if (hasVacuum && !steps.some((s) => s.includes("mentés") || s.includes("mentes")))
    errors.push("a tervből hiányzik a mentési lépés");
  if (steps.length && !plan.inWindow)
    errors.push("karbantartás csak karbantartási ablakban futhat");
  if (hasVacuum && !steps.some((s) => s.includes("integrity")))
    warnings.push("integrity_check lépés ajánlott VACUUM után");
  if (!steps.length) warnings.push("üres terv: nincs teendő");
  return { ok: errors.length === 0, errors, warnings };
}

/* ---------- 455: idoszinkron elteres mintakbol ---------- */

export interface TimeSyncSample {
  sentAtMs: number; serverTimeMs: number; receivedAtMs: number;
}

export function estimateTimeOffsetFromSamples(samples: TimeSyncSample[]): {
  ok: boolean; offsetMs: number | null; jitterMs: number | null;
  sampleCount: number; level: "ok" | "figyelmeztetés" | "kritikus" | null;
  advice: string;
} {
  const offsets = samples
    .filter((s) => [s.sentAtMs, s.serverTimeMs, s.receivedAtMs]
      .every(Number.isFinite) && s.receivedAtMs >= s.sentAtMs)
    .map((s) => s.serverTimeMs - (s.sentAtMs + s.receivedAtMs) / 2);
  if (!offsets.length)
    return { ok: false, offsetMs: null, jitterMs: null, sampleCount: 0,
      level: null,
      advice: "nincs érvényes minta: referenciaidő (NTP/HTTP Date) kell a becsléshez" };
  const sorted = [...offsets].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  const jitter = Math.round(
    (Math.max(...offsets) - Math.min(...offsets)) * 10) / 10;
  const offsetMs = Math.round(median * 10) / 10;
  const a = timeSyncAssessment(offsetMs);
  return { ok: true, offsetMs, jitterMs: jitter,
    sampleCount: offsets.length, level: a.level,
    advice: `${a.advice} (medián ${offsets.length} mintából, szórás ${jitter} ms)` };
}

export function timeOffsetFromHttpDate(dateHeader: string, opts: {
  sentAtMs: number; receivedAtMs: number;
}): ReturnType<typeof estimateTimeOffsetFromSamples> {
  const serverTimeMs = Date.parse(dateHeader);
  if (Number.isNaN(serverTimeMs))
    return { ok: false, offsetMs: null, jitterMs: null, sampleCount: 0,
      level: null, advice: `érvénytelen Date fejléc: ${dateHeader}` };
  return estimateTimeOffsetFromSamples([{ ...opts, serverTimeMs }]);
}

/* ---------- 456: SD kopas irasmennyisegbol ---------- */

export function parseDiskStats(text: string, device: string):
  { device: string; sectorsWritten: number; writtenMb: number } | null {
  for (const line of text.split("\n")) {
    const f = line.trim().split(/\s+/);
    // /proc/diskstats: major minor name ... sectors written = 10. mezo (index 9)
    if (f[2] === device && f.length >= 10) {
      const sectorsWritten = Number(f[9]);
      if (!Number.isFinite(sectorsWritten)) return null;
      return { device, sectorsWritten,
        writtenMb: Math.round((sectorsWritten * 512 / MB) * 10) / 10 };
    }
  }
  return null;
}

export function sdWearFromWrites(input: {
  totalWrittenMb: number; periodDays: number;
  cardSizeGb?: number; enduranceTbw?: number; alreadyWrittenTb?: number;
  logToSd?: boolean; swapOnSd?: boolean;
}): {
  writesPerDayMb: number; estimatedYears: number | null;
  remainingYears: number | null;
  level: "ok" | "figyelmeztetés" | "kritikus";
  assumption: string; measures: string[];
} {
  const days = Math.max(1, input.periodDays);
  const writesPerDayMb = Math.round((input.totalWrittenMb / days) * 10) / 10;
  const plan = sdWearPlan({ writesPerDayMb, cardSizeGb: input.cardSizeGb,
    enduranceTbw: input.enduranceTbw, logToSd: input.logToSd,
    swapOnSd: input.swapOnSd });
  const tbw = input.enduranceTbw ?? (input.cardSizeGb ?? 32);
  const remainingTb = Math.max(0, tbw - (input.alreadyWrittenTb ?? 0));
  const remainingYears = writesPerDayMb > 0
    ? Math.round((remainingTb * 1024 * 1024) /
        (writesPerDayMb * 365) * 10) / 10
    : null;
  const level = remainingYears === null || remainingYears >= 5 ? "ok"
    : remainingYears >= 2 ? "figyelmeztetés" : "kritikus";
  return { writesPerDayMb, estimatedYears: plan.estimatedYears,
    remainingYears, level, assumption: plan.assumption,
    measures: plan.measures };
}

export function sdWearLive(input: {
  device?: string; periodDays: number; cardSizeGb?: number;
  enduranceTbw?: number; diskStatsPath?: string;
  logToSd?: boolean; swapOnSd?: boolean;
}): { ok: boolean; error: string | null;
  stats: ReturnType<typeof parseDiskStats>;
  wear: ReturnType<typeof sdWearFromWrites> | null } {
  const device = input.device ?? "mmcblk0";
  let text: string;
  try { text = fs.readFileSync(input.diskStatsPath ?? "/proc/diskstats", "utf8"); }
  catch {
    return { ok: false, stats: null, wear: null,
      error: "/proc/diskstats nem olvasható ezen a rendszeren; " +
        "írásmennyiséget kézzel megadva becsülhető a kopás" };
  }
  const stats = parseDiskStats(text, device);
  if (!stats)
    return { ok: false, stats: null, wear: null,
      error: `eszköz nem található a diskstats-ban: ${device}` };
  return { ok: true, error: null, stats,
    wear: sdWearFromWrites({ totalWrittenMb: stats.writtenMb,
      periodDays: input.periodDays, cardSizeGb: input.cardSizeGb,
      enduranceTbw: input.enduranceTbw, logToSd: input.logToSd,
      swapOnSd: input.swapOnSd }) };
}

/* ---------- 457: frissitesi ablak elo oraval ---------- */

export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => v.replace(/^v/, "").split("-")[0] ?? "";
  const pa = parse(a).split(".").map((x) => Number(x) || 0);
  const pb = parse(b).split(".").map((x) => Number(x) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  const preA = a.includes("-"), preB = b.includes("-");
  if (preA === preB) return 0;
  return preA ? -1 : 1; // prerelease < kiadas
}

export function checkUpdateWindowLive(input: {
  channel: "stable" | "beta"; targetVersion: string;
  currentVersion?: string; windowStartHour?: number;
  windowEndHour?: number; emergency?: boolean; now?: Date;
}): {
  decision: "mehet" | "várakozás" | "tiltott" | "nincs-frissítés";
  reasons: string[]; inWindow: boolean; nowIso: string;
  minutesUntilWindowStart: number | null;
  updateAvailable: boolean | null; executes: false; needsApproval: true;
} {
  const now = input.now ?? new Date();
  const start = input.windowStartHour ?? 2;
  const end = input.windowEndHour ?? 5;
  const hourFloat = now.getHours() + now.getMinutes() / 60;
  const inWindow = inMaintenanceWindow(now.getHours(), start, end);
  const updateAvailable = input.currentVersion
    ? compareVersions(input.targetVersion, input.currentVersion) > 0 : null;
  let minutesUntilWindowStart: number | null = null;
  if (!inWindow) {
    let diff = start - hourFloat;
    if (diff <= 0) diff += 24;
    minutesUntilWindowStart = Math.ceil(diff * 60);
  }
  if (updateAvailable === false)
    return { decision: "nincs-frissítés", inWindow,
      nowIso: now.toISOString(), minutesUntilWindowStart,
      updateAvailable, executes: false, needsApproval: true,
      reasons: [`a célverzió (${input.targetVersion}) nem újabb a ` +
        `jelenleginél (${input.currentVersion})`] };
  const d = updateChannelDecision({ channel: input.channel,
    targetVersion: input.targetVersion, hour: now.getHours(),
    windowStartHour: start, windowEndHour: end,
    emergency: input.emergency });
  return { ...d, inWindow, nowIso: now.toISOString(),
    minutesUntilWindowStart, updateAvailable,
    executes: false, needsApproval: true };
}

/* ---------- 459: redaktalt diagnosztika elo adatokbol ---------- */

const ENV_ALLOWLIST = ["NODE_ENV", "LANG", "LC_ALL", "TZ", "PATH", "HOME",
  "USER", "SHELL"];

function readLogTail(filePath: string, maxLines: number): string[] {
  try {
    const st = fs.statSync(filePath);
    const maxBytes = 256 * 1024;
    const start = Math.max(0, st.size - maxBytes);
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(st.size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      return buf.toString("utf8").split("\n").slice(-maxLines);
    } finally { fs.closeSync(fd); }
  } catch { return []; }
}

export function diagnosticBundleLive(opts: {
  version?: string; configPath?: string;
  config?: Record<string, unknown>; logFiles?: string[];
  diskPath?: string; maxLogLines?: number;
} = {}): {
  bundle: Record<string, unknown>; json: string;
  files: { name: string; bytes: number }[]; redactions: number;
  includesSecrets: false; writes: false; needsApprovalToShare: true;
} {
  const env = collectLiveEnvironment({ diskPath: opts.diskPath });
  const probes = collectLiveProbes({ diskPath: opts.diskPath });
  let config: Record<string, unknown> = opts.config ?? {};
  if (opts.configPath) {
    const exp = exportConfigFileLive(opts.configPath);
    config = exp.ok && exp.payload ? exp.payload.config : {};
  }
  const environment = Object.fromEntries(ENV_ALLOWLIST
    .filter((k) => process.env[k] !== undefined)
    .map((k) => [k, process.env[k] ?? ""]));
  const logLines = (opts.logFiles ?? [])
    .flatMap((f) => readLogTail(f, opts.maxLogLines ?? 200));
  const d = diagnosticBundle({
    version: opts.version, uptimeSec: env.uptimeSec,
    components: Object.fromEntries(probes.map((p) =>
      [p.name, { ok: p.ok, detail: p.detail }])),
    config, environment, logLines,
  });
  const bundle: Record<string, unknown> = { ...d.bundle,
    system: { node: env.nodeVersion, platform: env.platform,
      arch: env.arch, cpuCores: env.cpuCores, ramMb: env.ramMb,
      freeDiskMb: env.freeDiskMb, diskUsedPct: env.diskUsedPct,
      loadAvg1m: env.loadAvg1m } };
  // Vedohalo: a teljes csomagot ujra titokszurjuk kiiraskor.
  const scrubbed = redactSecrets(bundle);
  const finalBundle = scrubbed.value as Record<string, unknown>;
  return { bundle: finalBundle, json: JSON.stringify(finalBundle, null, 2),
    files: d.files, redactions: d.redactions + scrubbed.redactedPaths.length,
    includesSecrets: false, writes: false, needsApprovalToShare: true };
}

/* ---------- 460: helyreallitasi allapotgep ---------- */

export type RecoveryState =
  | "idle" | "assessing" | "backup-verifying" | "restoring"
  | "verifying" | "smoke-testing" | "done" | "failed" | "aborted";
export type RecoveryEvent =
  | "start" | "assessed" | "backup-ok" | "backup-bad" | "restored"
  | "verified" | "smoke-ok" | "fail" | "abort" | "reset";

const RECOVERY_TRANSITIONS: Record<RecoveryState,
  Partial<Record<RecoveryEvent, RecoveryState>>> = {
  idle: { start: "assessing" },
  assessing: { assessed: "backup-verifying", fail: "failed", abort: "aborted" },
  "backup-verifying": { "backup-ok": "restoring", "backup-bad": "failed",
    fail: "failed", abort: "aborted" },
  restoring: { restored: "verifying", fail: "failed", abort: "aborted" },
  verifying: { verified: "smoke-testing", fail: "failed", abort: "aborted" },
  "smoke-testing": { "smoke-ok": "done", fail: "failed", abort: "aborted" },
  done: { reset: "idle" },
  failed: { start: "assessing", reset: "idle" },
  aborted: { start: "assessing", reset: "idle" },
};
const RECOVERY_ORDER: RecoveryState[] = ["idle", "assessing",
  "backup-verifying", "restoring", "verifying", "smoke-testing", "done"];

export interface RecoveryRun {
  scenario: DisasterScenario; state: RecoveryState;
  plan: ReturnType<typeof disasterRecoveryPlan>;
  history: { from: RecoveryState; event: RecoveryEvent;
    to: RecoveryState }[];
}

export function createRecoveryRun(scenario: DisasterScenario, opts: {
  backupAgeHours?: number | null; hasExternalBackup?: boolean;
} = {}): RecoveryRun {
  return { scenario, state: "idle",
    plan: disasterRecoveryPlan(scenario, opts), history: [] };
}

export function advanceRecovery(run: RecoveryRun, event: RecoveryEvent): {
  run: RecoveryRun; allowed: boolean; note: string;
  requiresApproval: boolean; progressPct: number;
} {
  const next = RECOVERY_TRANSITIONS[run.state][event];
  const progress = (s: RecoveryState) => {
    const i = RECOVERY_ORDER.indexOf(s);
    return i < 0 ? 0 : Math.round((i / (RECOVERY_ORDER.length - 1)) * 100);
  };
  if (!next)
    return { run, allowed: false, requiresApproval: false,
      progressPct: progress(run.state),
      note: `érvénytelen átmenet: ${run.state} + ${event}` };
  const requiresApproval = next === "restoring";
  const notes: Partial<Record<RecoveryState, string>> = {
    assessing: "helyzet felmérése, írások leállítása",
    "backup-verifying": "mentés hash/kor/integritás ellenőrzése",
    restoring: "visszaállítás csak jóváhagyással indítható",
    verifying: "integritás- és health/ready ellenőrzés",
    "smoke-testing": "kulcsfunkciók füsttesztje",
    done: "helyreállítás kész, incidens naplózandó",
    failed: "helyreállítás megakadt; másik mentés/forgatókönyv kell",
    aborted: "helyreállítás megszakítva, állapot megőrzött",
    idle: "alaphelyzet",
  };
  const newRun: RecoveryRun = { ...run, state: next,
    history: [...run.history, { from: run.state, event, to: next }] };
  return { run: newRun, allowed: true, requiresApproval,
    progressPct: progress(next), note: notes[next] ?? next };
}

/* ---------- magyar parancsok ---------- */

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function numAfter(t: string, key: string): number | undefined {
  const m = new RegExp(`${key}\\D{0,12}(\\d+)`).exec(t);
  return m ? Number(m[1]) : undefined;
}

export function handleRound502c(text: string): string | null {
  const t = norm(text);
  if ((t.includes("502") || t.includes("elo")) &&
      /(441|442|443|444|445|446|447|448|449|450|451|452|453|454|455|456|457|458|459|460)/.test(t) &&
      /(javaslat|statusz|allapot|csomag)/.test(t))
    return proposals502cSummary() + "\n" + PROPOSALS_502C
      .map((p) => `${p.id}. ${p.title} — ${p.status}`).join("\n");
  if (t.includes("telepito --check") || t.includes("telepito check json")) {
    const r = installerCheckJsonLive();
    return `Telepítő --check (exit ${r.exitCode}):\n${r.json}`;
  }
  if (t.includes("elo elofeltetelek") || t.includes("elo elofeltetel")) {
    const r = checkPrerequisitesLive();
    return (r.ok ? "Élő előfeltételek rendben.\n" : "Élő előfeltétel-hibák:\n") +
      r.checks.map((c) => `- ${c.name}: ${c.detail}`).join("\n");
  }
  if (t.includes("elo health") || t.includes("ready valasz")) {
    const r = healthReadyLive({ version: "0.9.29" });
    return `Health: ${r.health.statusCode} (${String(r.health.body.status)}), ` +
      `ready: ${r.ready.statusCode} (${String(r.ready.body.status)}).\n` +
      r.probes.map((p) => `- ${p.name}: ${p.ok ? "ok" : "HIBA"} — ${p.detail}`)
        .join("\n");
  }
  if (t.includes("frissitesi ablak most") || t.includes("ablakban vagyunk")) {
    const version = /(\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?)/.exec(t)?.[1]
      ?? "0.9.30";
    const r = checkUpdateWindowLive({ channel: "stable",
      targetVersion: version });
    return `Frissítési ablak most: ${r.decision}. ${r.reasons.join(" ")}` +
      (r.minutesUntilWindowStart !== null
        ? ` Az ablak ${r.minutesUntilWindowStart} perc múlva nyílik.` : "");
  }
  if (t.includes("diagnosztika csomag elo") ||
      t.includes("elo diagnosztika")) {
    const d = diagnosticBundleLive({ version: "0.9.29" });
    return "Redaktált diagnosztikai csomag élő adatokból elkészült " +
      `(titok nem került bele, redakciók: ${d.redactions}). ` +
      "Fájlba írás/megosztás jóváhagyással, átnézés után.";
  }
  if (t.includes("helyreallitasi allapotgep")) {
    const run = createRecoveryRun("sd-death");
    return `Helyreállítási állapotgép — ${run.plan.title} ` +
      `(RTO ~${run.plan.rtoMinutes} perc):\n` +
      "idle → assessing → backup-verifying → restoring (jóváhagyással) " +
      "→ verifying → smoke-testing → done; bármelyik lépésből fail/abort.";
  }
  if (t.includes("ota manifeszt alairas") || t.includes("ed25519"))
    return "Aláírt OTA-manifeszt: HMAC-SHA256 vagy Ed25519 (node:crypto), " +
      "kanonikus JSON felett; a privát kulcs/titok soha nem chatbe való, " +
      "OTA-telepítés jóváhagyással.";
  if (t.includes("backup validalas") || t.includes("mentes ellenorzes elo"))
    return "Külső backup validálás: fájl sha256 + méret + kor ellenőrzése " +
      "valós fájlon; külső cél csak titkosítva, jóváhagyással és " +
      "visszaállítási próbával engedélyezett.";
  if (t.includes("db karbantartas terv") ||
      t.includes("adatbazis karbantartas terv"))
    return "DB-karbantartás: SQLite-fejlécből méret/freelist, terv mentéssel " +
      "és integrity_check-kel, csak karbantartási ablakban; VACUUM jóváhagyással.";
  if (t.includes("naplorotacio elo"))
    return "Élő naplórotáció-döntés valós naplófájlok és lemezhasználat " +
      "alapján készül (50 MB / 85% / 95% határok); rotáció/törlés jóváhagyással.";
  if (t.includes("sd kopas elo")) {
    const writes = numAfter(t, "iras");
    if (writes === undefined)
      return "SD-kopás élő: /proc/diskstats írásmennyiségéből becsülhető, " +
        "vagy adj napi írást, pl.: „sd kopás élő írás 500”.";
    const r = sdWearFromWrites({ totalWrittenMb: writes, periodDays: 1 });
    return `SD-kopás napi ${r.writesPerDayMb} MB írással: hátralévő ` +
      `becsült élettartam ${r.remainingYears ?? "—"} év (${r.level}; ${r.assumption}).`;
  }
  if (t.includes("idoszinkron elteres")) {
    const sec = numAfter(t, "masodperc") ?? numAfter(t, "mp");
    if (sec === undefined)
      return "Időszinkron-eltérés mintákból (küldés/szerveridő/fogadás) " +
        "mediánnal becsülhető; 1 mp alatt ok, 30 mp felett kritikus.";
    const r = estimateTimeOffsetFromSamples([{ sentAtMs: 0,
      serverTimeMs: sec * 1000, receivedAtMs: 0 }]);
    return `Óraeltérés ${r.offsetMs} ms: ${r.level}. ${r.advice}`;
  }
  return null;
}
