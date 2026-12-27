// NovaSwarm 501+ folytatas, C csomag: 441-460 planned/partial tetelek
// elo magja tiszta fuggvenyekkel. 447 mar kesz (round500e checkBackup
// retencioja), itt nem duplikaljuk. Ami eles vegrehajtast igenyel
// (telepites, OTA-visszaallitas, kulso backup, torles, systemd-irás),
// az itt csak terv/dontes/validacio: vegrehajtas kapu mogott, kulon
// bekotes nelkul nem allitjuk, hogy elesben mukodik.

import { createHmac, timingSafeEqual } from "node:crypto";

export type ProposalStatus501c =
  | "implemented-core" | "prepared-gated" | "implemented";
export interface Proposal501c {
  id: number; title: string; status: ProposalStatus501c; note: string;
}
const I = "implemented-core" as const;
const G = "prepared-gated" as const;
const core = "Determinisztikus mag kesz es tesztelt; feluleti/telepito bekotes kulon lepes.";
const gated = "Terv/dontes/validacio kesz; eles vegrehajtas jovahagyas es kulon bekotes mogott.";

export const PROPOSALS_501C: Proposal501c[] = [
  { id: 441, title: "Telepítő --check gépi kimenete", status: I, note: core },
  { id: 442, title: "Telepítési dry-run terv", status: I, note: core },
  { id: 443, title: "Előfeltétel-ellenőrzés bővítése", status: I, note: core },
  { id: 444, title: "Megszakadt telepítés folytatása", status: G, note: gated },
  { id: 445, title: "Aláírt OTA-manifeszt", status: G, note: "HMAC generalas/ellenorzes kesz; kulcskezeles es eles OTA-bekotes kapu mogott." },
  { id: 446, title: "OTA egészségellenőrzéses visszaállással", status: G, note: gated },
  { id: 447, title: "Backup-megőrzési szabály és helyelőrejelzés", status: "implemented", note: "Mar kesz a round500e checkBackup retenciojaban; itt nem duplikaljuk." },
  { id: 448, title: "Automatikus visszaállítási próba", status: G, note: gated },
  { id: 449, title: "Opcionális külső backupcél", status: G, note: gated },
  { id: 450, title: "Verziózott konfiguráció export/import", status: I, note: core },
  { id: 451, title: "Egészség- és készenléti végpont", status: I, note: core },
  { id: 452, title: "Naplórotáció és lemezbetelés-védelem", status: G, note: gated },
  { id: 453, title: "Systemd erőforráskorlátok", status: G, note: "Unit-snippet generator kesz; fajlba iras/daemon-reload kapu mogott." },
  { id: 454, title: "Adatbázis-karbantartás ütemezése", status: G, note: gated },
  { id: 455, title: "Időszinkron-ellenőrzés", status: I, note: core },
  { id: 456, title: "SD-kártya kopásának csökkentése", status: I, note: core },
  { id: 457, title: "Frissítési csatornák és karbantartási ablak", status: G, note: gated },
  { id: 458, title: "Eltávolító adatválasztással", status: G, note: "Csak terv; torles kizarolag kifejezett megerosites es jovahagyas utan." },
  { id: 459, title: "Redaktált diagnosztikai csomag", status: I, note: core },
  { id: 460, title: "Katasztrófa-helyreállítási forgatókönyv", status: I, note: core },
];

export function proposals501cSummary(): string {
  const c = (s: ProposalStatus501c) =>
    PROPOSALS_501C.filter((p) => p.status === s).length;
  return `441–460: ${PROPOSALS_501C.length} javaslat, ` +
    `${c(I)} implemented-core, ${c(G)} prepared-gated, ${c("implemented")} implemented (447, mashol kesz).`;
}

/* ---------- kozos segedek: titokszures ---------- */

const SECRET_KEY =
  /(pass(word|wd)?|token|secret|api[_-]?key|private[_-]?key|credential|auth|session|cookie|vault)/i;
const SECRET_VALUE =
  /(bearer\s+\S+|sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i;

export function isSecretKey(key: string): boolean { return SECRET_KEY.test(key); }

/** Rekurzivan redaktal titkokat; visszaadja a masolatot es az utvonalakat. */
export function redactSecrets(value: unknown, path = ""):
  { value: unknown; redactedPaths: string[] } {
  const paths: string[] = [];
  const walk = (v: unknown, p: string): unknown => {
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${p}[${i}]`));
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        const kp = p ? `${p}.${k}` : k;
        if (isSecretKey(k) && val !== "" && val != null) {
          out[k] = "[REDAKTÁLVA]"; paths.push(kp);
        } else out[k] = walk(val, kp);
      }
      return out;
    }
    if (typeof v === "string" && SECRET_VALUE.test(v)) {
      paths.push(p || "(ertek)"); return "[REDAKTÁLVA]";
    }
    return v;
  };
  return { value: walk(value, path), redactedPaths: paths };
}

export function redactText(text: string): { text: string; redactions: number } {
  let n = 0;
  const out = String(text)
    .replace(/(bearer\s+)\S+/gi, (_m, a: string) => { n++; return `${a}[REDAKTÁLVA]`; })
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{16,})\b/g,
      () => { n++; return "[REDAKTÁLVA]"; })
    .replace(/((?:password|passwd|token|secret|api[_-]?key|jelszó|jelszo)\s*[:=]\s*)\S+/gi,
      (_m, a: string) => { n++; return `${a}[REDAKTÁLVA]`; })
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/gi,
      (_m, a: string) => { n++; return `${a}[REDAKTÁLVA]@`; });
  return { text: out, redactions: n };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/* ---------- 443: elofeltetelek ---------- */

export interface PrereqInput {
  nodeVersion?: string; freeDiskMb?: number; ramMb?: number;
  arch?: string; os?: string; portFree?: boolean;
  minNodeMajor?: number; minDiskMb?: number; minRamMb?: number;
}
export interface PrereqCheck {
  name: string; ok: boolean; level: "ok" | "figyelmeztetés" | "hiba";
  detail: string;
}
export function checkPrerequisites(input: PrereqInput):
  { ok: boolean; checks: PrereqCheck[]; problems: string[]; warnings: string[] } {
  const checks: PrereqCheck[] = [];
  const add = (name: string, level: PrereqCheck["level"], detail: string) =>
    checks.push({ name, ok: level !== "hiba", level, detail });
  const minNode = input.minNodeMajor ?? 22;
  const m = /^v?(\d+)(?:\.(\d+))?/.exec(String(input.nodeVersion ?? "").trim());
  if (!m) add("node", "hiba", `Node verzió ismeretlen (kell: ${minNode}+)`);
  else if (Number(m[1]) < minNode)
    add("node", "hiba", `Node ${input.nodeVersion} túl régi (kell: ${minNode}+)`);
  else add("node", "ok", `Node ${input.nodeVersion}`);
  const minDisk = input.minDiskMb ?? 1024;
  if (input.freeDiskMb === undefined) add("lemez", "hiba", "szabad lemez ismeretlen");
  else if (input.freeDiskMb < minDisk)
    add("lemez", "hiba", `kevés szabad hely: ${input.freeDiskMb} MB (kell: ${minDisk} MB)`);
  else if (input.freeDiskMb < minDisk * 2)
    add("lemez", "figyelmeztetés", `${input.freeDiskMb} MB szabad; rollbackhez ${minDisk * 2} MB ajánlott`);
  else add("lemez", "ok", `${input.freeDiskMb} MB szabad`);
  const minRam = input.minRamMb ?? 1024;
  if (input.ramMb === undefined) add("ram", "hiba", "RAM ismeretlen");
  else if (input.ramMb < minRam)
    add("ram", "hiba", `kevés RAM: ${input.ramMb} MB (kell: ${minRam} MB)`);
  else if (input.ramMb <= 2048)
    add("ram", "figyelmeztetés", `${input.ramMb} MB RAM: swap és memóriakorlát ajánlott`);
  else add("ram", "ok", `${input.ramMb} MB RAM`);
  if (input.arch !== undefined)
    add("architektúra", ["arm64", "x64", "arm"].includes(input.arch) ? "ok" : "figyelmeztetés",
      `architektúra: ${input.arch}`);
  if (input.os !== undefined)
    add("operációs rendszer", input.os === "linux" ? "ok" : "figyelmeztetés",
      `OS: ${input.os}${input.os === "linux" ? "" : " (systemd csak Linuxon)"}`);
  if (input.portFree !== undefined)
    add("port", input.portFree ? "ok" : "hiba",
      input.portFree ? "port szabad" : "a port foglalt");
  return {
    ok: checks.every((c) => c.ok), checks,
    problems: checks.filter((c) => c.level === "hiba").map((c) => c.detail),
    warnings: checks.filter((c) => c.level === "figyelmeztetés").map((c) => c.detail),
  };
}

/* ---------- 441: telepito --check gepi JSON ---------- */

export function formatInstallerCheckJson(input: {
  version?: string; checks: PrereqCheck[] | { name: string; ok: boolean; detail?: string }[];
}): { json: string; exitCode: number; ok: boolean } {
  const checks = input.checks.map((c) => ({
    name: c.name, ok: c.ok,
    ...("level" in c ? { level: c.level } : {}),
    detail: c.detail ?? "",
  }));
  const failed = checks.filter((c) => !c.ok);
  const ok = failed.length === 0 && checks.length > 0;
  const body = {
    tool: "novaswarm-installer", mode: "check", schemaVersion: 1,
    version: input.version ?? null, ok,
    summary: { total: checks.length, passed: checks.length - failed.length,
      failed: failed.length },
    checks,
  };
  return { json: JSON.stringify(body, null, 2), exitCode: ok ? 0 : 1, ok };
}

/* ---------- 442: dry-run terv ---------- */

export const INSTALL_STEPS = [
  "előfeltételek ellenőrzése", "telepítési könyvtár létrehozása",
  "csomag letöltése és ellenőrzőösszeg-ellenőrzés",
  "függőségek telepítése", "konfiguráció létrehozása",
  "systemd szolgáltatás beállítása", "első indítás és health-ellenőrzés",
] as const;

export function installDryRunPlan(opts: {
  installDir?: string; version?: string; withService?: boolean;
  estimatedSizeMb?: number;
} = {}): {
  dryRun: true; writes: false; requiresApprovalToExecute: true;
  steps: { order: number; title: string; action: string; writes: false }[];
  estimatedDiskMb: number; estimatedMinutes: number; risks: string[];
} {
  const dir = opts.installDir ?? "/opt/novaswarm";
  const size = opts.estimatedSizeMb ?? 450;
  const actions = [
    "Node/lemez/RAM/port ellenőrzése, írás nélkül",
    `mkdir -p ${dir} (csak tervben)`,
    `NovaSwarm ${opts.version ?? "(verzió megadandó)"} letöltése, sha256 ellenőrzése`,
    "npm ci --omit=dev a telepítési könyvtárban",
    "config.json létrehozása titkok nélkül; titkok külön, biztonságos úton",
    opts.withService === false
      ? "systemd szolgáltatás kihagyva (kézi indítás)"
      : "novaswarm.service létrehozása erőforráskorlátokkal, enable",
    "indítás, /health és /ready ellenőrzése, hiba esetén visszaállítás",
  ];
  return {
    dryRun: true, writes: false, requiresApprovalToExecute: true,
    steps: INSTALL_STEPS.map((title, i) => ({
      order: i + 1, title, action: actions[i] ?? "", writes: false as const,
    })),
    estimatedDiskMb: size * 2, // csomag + rollback masolat
    estimatedMinutes: 5,
    risks: [
      "dry-run: semmi nem íródik, a valódi telepítés külön jóváhagyást igényel",
      "rollbackhez a csomagméret kétszerese kell szabadon",
      "titkokat (API-kulcs, jelszó) nem a tervbe és nem chatbe írunk",
    ],
  };
}

/* ---------- 444: megszakadt telepites allapotgep ---------- */

export type InstallState =
  | "not-started" | "preflight" | "downloading" | "installing"
  | "configuring" | "verifying" | "done" | "failed" | "interrupted";
export interface InstallProgress {
  state: InstallState; completedSteps: string[]; failedStep?: string;
}
const STATE_STEP: Partial<Record<InstallState, string>> = {
  preflight: INSTALL_STEPS[0], downloading: INSTALL_STEPS[2],
  installing: INSTALL_STEPS[3], configuring: INSTALL_STEPS[4],
  verifying: INSTALL_STEPS[6],
};
export function installResumeDecision(p: InstallProgress): {
  canResume: boolean; resumeFromStep: string | null;
  skipSteps: string[]; nextAction: string; needsApproval: boolean;
} {
  const done = INSTALL_STEPS.filter((s) => p.completedSteps.includes(s));
  const remaining = INSTALL_STEPS.filter((s) => !p.completedSteps.includes(s));
  if (p.state === "done" || remaining.length === 0)
    return { canResume: false, resumeFromStep: null, skipSteps: [...done],
      nextAction: "telepítés kész, nincs folytatandó lépés", needsApproval: false };
  if (p.state === "not-started")
    return { canResume: false, resumeFromStep: INSTALL_STEPS[0], skipSteps: [],
      nextAction: "új telepítés indítható dry-run tervvel", needsApproval: true };
  const resumeFromStep = p.failedStep && remaining.includes(p.failedStep as never)
    ? p.failedStep : (remaining[0] ?? null);
  return {
    canResume: true, resumeFromStep, skipSteps: [...done],
    nextAction: p.state === "failed" || p.state === "interrupted"
      ? `folytatás innen: ${resumeFromStep}; a kész lépések kihagyhatók, ` +
        "a félkész lépés idempotensen újrafuttatandó"
      : `folytatás a(z) ${p.state} állapotból: ${resumeFromStep}`,
    needsApproval: true,
  };
}
export function installTransition(p: InstallProgress,
  event: "start" | "step-done" | "fail" | "interrupt" | "resume" | "finish"):
  InstallProgress & { allowed: boolean; note: string } {
  const order: InstallState[] = ["preflight", "downloading", "installing",
    "configuring", "verifying", "done"];
  if (event === "interrupt" && !["done", "not-started"].includes(p.state))
    return { ...p, state: "interrupted", allowed: true,
      note: "állapot mentve, folytatható" };
  if (event === "fail" && !["done", "not-started"].includes(p.state))
    return { ...p, state: "failed",
      failedStep: STATE_STEP[p.state] ?? p.failedStep, allowed: true,
      note: "hiba rögzítve, folytatás a hibás lépéstől" };
  if (event === "start" && p.state === "not-started")
    return { ...p, state: "preflight", allowed: true, note: "telepítés indul" };
  if (event === "resume" && ["failed", "interrupted"].includes(p.state)) {
    const d = installResumeDecision(p);
    const idx = INSTALL_STEPS.indexOf(d.resumeFromStep as never);
    const state = order[Math.min(Math.max(idx, 0), order.length - 2)] ?? "preflight";
    return { ...p, state, allowed: true, note: d.nextAction };
  }
  if ((event === "step-done" || event === "finish") && order.includes(p.state)) {
    const step = STATE_STEP[p.state];
    const completedSteps = step && !p.completedSteps.includes(step)
      ? [...p.completedSteps, step] : p.completedSteps;
    const next = order[order.indexOf(p.state) + 1] ?? "done";
    return { state: event === "finish" ? "done" : next, completedSteps,
      allowed: true, note: step ? `kész: ${step}` : "lépés kész" };
  }
  return { ...p, allowed: false,
    note: `érvénytelen átmenet: ${p.state} + ${event}` };
}

/* ---------- 445: alairt OTA-manifeszt (HMAC) ---------- */

export interface OtaManifest {
  version: string; channel: "stable" | "beta";
  sha256: string; sizeBytes: number; releasedAt: string;
  minCurrentVersion?: string;
}
export function validateOtaManifest(m: Partial<OtaManifest>): string[] {
  const e: string[] = [];
  if (!/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(String(m.version ?? "")))
    e.push("érvénytelen verziószám");
  if (m.channel !== "stable" && m.channel !== "beta")
    e.push("csatorna csak stable vagy beta lehet");
  if (!/^[0-9a-f]{64}$/i.test(String(m.sha256 ?? "")))
    e.push("sha256 64 hex karakter kell legyen");
  if (!Number.isFinite(m.sizeBytes) || (m.sizeBytes ?? 0) <= 0)
    e.push("sizeBytes pozitív szám kell legyen");
  if (!m.releasedAt || Number.isNaN(Date.parse(m.releasedAt)))
    e.push("releasedAt érvényes dátum kell legyen");
  return e;
}
export function signOtaManifest(manifest: OtaManifest, secret: string):
  { manifest: OtaManifest; algorithm: "HMAC-SHA256"; signature: string } {
  const errors = validateOtaManifest(manifest);
  if (errors.length) throw new Error(`érvénytelen manifeszt: ${errors.join("; ")}`);
  if (!secret || secret.length < 16)
    throw new Error("az aláíró titok legalább 16 karakter kell legyen");
  const signature = createHmac("sha256", secret)
    .update(canonical(manifest)).digest("hex");
  return { manifest, algorithm: "HMAC-SHA256", signature };
}
export function verifyOtaManifest(
  signed: { manifest: OtaManifest; signature: string }, secret: string):
  { valid: boolean; reasons: string[] } {
  const reasons = validateOtaManifest(signed.manifest);
  if (!secret) reasons.push("nincs aláíró titok megadva");
  if (reasons.length) return { valid: false, reasons };
  const expected = createHmac("sha256", secret)
    .update(canonical(signed.manifest)).digest();
  let given: Buffer;
  try { given = Buffer.from(String(signed.signature), "hex"); }
  catch { return { valid: false, reasons: ["érvénytelen aláírás-formátum"] }; }
  const valid = given.length === expected.length &&
    timingSafeEqual(given, expected);
  return { valid, reasons: valid ? ["aláírás érvényes"]
    : ["aláírás nem egyezik: a manifeszt módosult vagy rossz a titok"] };
}

/* ---------- 446: OTA health + visszaallitas dontes ---------- */

export function otaRollbackDecision(input: {
  probes: { name: string; ok: boolean; critical?: boolean }[];
  consecutiveFailures?: number; soakMinutesElapsed?: number;
  requiredSoakMinutes?: number;
}): { decision: "commit" | "várj" | "rollback"; reasons: string[] } {
  const reasons: string[] = [];
  const criticalFail = input.probes.filter((p) => p.critical && !p.ok);
  const fails = input.probes.filter((p) => !p.ok);
  if (criticalFail.length) {
    reasons.push(`kritikus próba bukott: ${criticalFail.map((p) => p.name).join(", ")}`);
    return { decision: "rollback", reasons };
  }
  if ((input.consecutiveFailures ?? 0) >= 3) {
    reasons.push(`${input.consecutiveFailures} egymás utáni health-hiba (határ: 3)`);
    return { decision: "rollback", reasons };
  }
  if (fails.length) {
    reasons.push(`nem kritikus hiba: ${fails.map((p) => p.name).join(", ")}; újramérés`);
    return { decision: "várj", reasons };
  }
  const soak = input.soakMinutesElapsed ?? 0;
  const need = input.requiredSoakMinutes ?? 10;
  if (soak < need) {
    reasons.push(`minden próba jó, de a megfigyelési időből ${need - soak} perc hátra van`);
    return { decision: "várj", reasons };
  }
  reasons.push("minden próba jó és a megfigyelési idő letelt");
  return { decision: "commit", reasons };
}

/* ---------- 448: visszaallitasi proba terv + ertekelo ---------- */

export function rollbackDrillPlan(opts: {
  backupAgeHours?: number | null; rtoMinutes?: number;
} = {}): { steps: string[]; rtoMinutes: number; warnings: string[];
  executesRestore: false; needsApproval: boolean } {
  const warnings: string[] = [];
  if (opts.backupAgeHours === null || opts.backupAgeHours === undefined)
    warnings.push("nincs ismert mentés: a próba előbb friss mentést igényel");
  else if (opts.backupAgeHours > 26)
    warnings.push(`a mentés ${opts.backupAgeHours} órás, frissebb ajánlott a próbához`);
  return {
    steps: [
      "legfrissebb mentés kiválasztása, ellenőrzőösszeg-ellenőrzés",
      "visszaállítás ideiglenes könyvtárba (éles adat érintetlen)",
      "adatbázis-integritás ellenőrzése (PRAGMA integrity_check megfelelője)",
      "próbaindítás külön porton, /health és /ready ellenőrzése",
      "kulcsfunkciók füsttesztje (bejelentkezés, memória, üzenet)",
      "ideiglenes környezet törlése, eredmény naplózása",
    ],
    rtoMinutes: opts.rtoMinutes ?? 30, warnings,
    executesRestore: false, needsApproval: true,
  };
}
export function evaluateRollbackDrill(r: {
  checksumOk: boolean; integrityOk: boolean; healthOk: boolean;
  smokeOk: boolean; durationMinutes: number; rtoMinutes?: number;
}): { passed: boolean; withinRto: boolean; failures: string[]; summary: string } {
  const failures: string[] = [];
  if (!r.checksumOk) failures.push("ellenőrzőösszeg nem egyezik");
  if (!r.integrityOk) failures.push("adatbázis-integritás hibás");
  if (!r.healthOk) failures.push("health/ready nem jó a próbaindításnál");
  if (!r.smokeOk) failures.push("füstteszt bukott");
  const withinRto = r.durationMinutes <= (r.rtoMinutes ?? 30);
  if (!withinRto)
    failures.push(`időtartam ${r.durationMinutes} perc > RTO ${r.rtoMinutes ?? 30} perc`);
  const passed = failures.length === 0;
  return { passed, withinRto, failures,
    summary: passed
      ? `visszaállítási próba sikeres ${r.durationMinutes} perc alatt`
      : `visszaállítási próba sikertelen: ${failures.join("; ")}` };
}

/* ---------- 449: kulso backupcel validator (kapu) ---------- */

export function validateExternalBackupTarget(t: {
  kind: "s3" | "sftp" | "nas" | "usb" | "local";
  url?: string; path?: string; encrypted?: boolean;
  retentionDays?: number; testRestorePlanned?: boolean;
}): { ok: boolean; errors: string[]; warnings: string[];
  gate: { requiresApproval: true; requiresTestRestore: true; autoEnable: false } } {
  const errors: string[] = [], warnings: string[] = [];
  if (t.kind === "local")
    errors.push("helyi cél nem külső backup: SD-/lemezhiba ellen nem véd");
  if (!t.encrypted) errors.push("külső cél csak titkosított mentéssel engedélyezett");
  const target = t.url ?? t.path ?? "";
  if (!target) errors.push("cél (url vagy path) megadása kötelező");
  if (/^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i.test(target))
    errors.push("a cél URL-je beágyazott hitelesítő adatot tartalmaz; titok csak vaultból");
  if (t.kind === "s3" && target && !/^https:\/\//i.test(target) && !/^s3:\/\//i.test(target))
    errors.push("S3 cél https:// vagy s3:// kell legyen");
  if (t.kind === "sftp" && target && !/^sftp:\/\//i.test(target))
    errors.push("SFTP cél sftp:// kell legyen");
  if ((t.kind === "usb" || t.kind === "nas") && target && !target.startsWith("/"))
    errors.push("USB/NAS cél abszolút csatolási útvonal kell legyen");
  if (t.retentionDays !== undefined && t.retentionDays < 7)
    warnings.push(`megőrzés ${t.retentionDays} nap: legalább 7 nap ajánlott`);
  if (!t.testRestorePlanned)
    warnings.push("visszaállítási próba nélkül a külső cél nem tekinthető bizonyítottnak");
  return { ok: errors.length === 0, errors, warnings,
    gate: { requiresApproval: true, requiresTestRestore: true, autoEnable: false } };
}

/* ---------- 450: verziozott config export/import ---------- */

export const CONFIG_SCHEMA_VERSION = 1;
export function exportConfigVersioned(config: Record<string, unknown>,
  opts: { exportedAt?: string; appVersion?: string } = {}): {
  schemaVersion: number; exportedAt: string | null; appVersion: string | null;
  config: Record<string, unknown>; removedSecrets: string[]; includesSecrets: false;
} {
  const { value, redactedPaths } = redactSecrets(config);
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    exportedAt: opts.exportedAt ?? null, appVersion: opts.appVersion ?? null,
    config: value as Record<string, unknown>,
    removedSecrets: redactedPaths, includesSecrets: false,
  };
}
export function validateConfigImport(payload: unknown,
  opts: { knownKeys?: string[] } = {}): {
  ok: boolean; errors: string[]; warnings: string[];
  config: Record<string, unknown> | null; strippedSecrets: string[];
} {
  const errors: string[] = [], warnings: string[] = [];
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return { ok: false, errors: ["import nem objektum"], warnings,
      config: null, strippedSecrets: [] };
  const p = payload as Record<string, unknown>;
  if (p.schemaVersion !== CONFIG_SCHEMA_VERSION)
    errors.push(`nem támogatott schemaVersion: ${String(p.schemaVersion)} ` +
      `(támogatott: ${CONFIG_SCHEMA_VERSION})`);
  if (!p.config || typeof p.config !== "object" || Array.isArray(p.config))
    errors.push("hiányzó vagy érvénytelen config mező");
  if (errors.length)
    return { ok: false, errors, warnings, config: null, strippedSecrets: [] };
  const raw = p.config as Record<string, unknown>;
  const { value, redactedPaths } = redactSecrets(raw);
  if (redactedPaths.length)
    warnings.push(`titokmezők eltávolítva importkor: ${redactedPaths.join(", ")}; ` +
      "titkokat külön, biztonságos úton kell megadni");
  if (opts.knownKeys) {
    const unknown = Object.keys(raw).filter((k) => !opts.knownKeys!.includes(k));
    if (unknown.length) warnings.push(`ismeretlen kulcsok: ${unknown.join(", ")}`);
  }
  return { ok: true, errors, warnings,
    config: value as Record<string, unknown>, strippedSecrets: redactedPaths };
}

/* ---------- 451: health/ready valasz epito ---------- */

export function healthReadyResponses(input: {
  version: string; uptimeSec: number;
  components: Record<string, { ok: boolean; critical?: boolean; detail?: string }>;
}): {
  health: { statusCode: 200; body: Record<string, unknown> };
  ready: { statusCode: 200 | 503; body: Record<string, unknown> };
} {
  const entries = Object.entries(input.components);
  const criticalDown = entries.filter(([, c]) => c.critical && !c.ok)
    .map(([n]) => n);
  const degraded = entries.filter(([, c]) => !c.ok).map(([n]) => n);
  const components = Object.fromEntries(entries.map(([n, c]) =>
    [n, { ok: c.ok, ...(c.detail ? { detail: c.detail } : {}) }]));
  const base = { version: input.version,
    uptimeSec: Math.max(0, Math.floor(input.uptimeSec)), components };
  // Liveness: a folyamat el, ezert health mindig 200; readiness kapuz.
  return {
    health: { statusCode: 200, body: { status: degraded.length ? "degraded" : "ok", ...base } },
    ready: criticalDown.length
      ? { statusCode: 503, body: { status: "not-ready", down: criticalDown, ...base } }
      : { statusCode: 200, body: { status: "ready", ...base } },
  };
}

/* ---------- 452: naplorotacio + lemezbeteles ---------- */

export function logRotationDecision(input: {
  logSizeMb: number; diskUsedPct: number;
  maxLogMb?: number; keepFiles?: number; freeDiskMb?: number;
}): { action: "none" | "rotate" | "rotate-and-prune" | "critical-prune";
  reasons: string[]; keepFiles: number; compress: boolean } {
  const maxLog = input.maxLogMb ?? 50;
  const reasons: string[] = [];
  let action: "none" | "rotate" | "rotate-and-prune" | "critical-prune" = "none";
  if (input.diskUsedPct >= 95 || (input.freeDiskMb !== undefined && input.freeDiskMb < 256)) {
    action = "critical-prune";
    reasons.push(`lemez kritikus: ${input.diskUsedPct}% használt; ` +
      "legrégebbi naplók törlése és riasztás kell");
  } else if (input.diskUsedPct >= 85) {
    action = "rotate-and-prune";
    reasons.push(`lemez ${input.diskUsedPct}% használt (határ: 85%)`);
  } else if (input.logSizeMb >= maxLog) {
    action = "rotate";
    reasons.push(`napló ${input.logSizeMb} MB (határ: ${maxLog} MB)`);
  } else reasons.push(`napló ${input.logSizeMb} MB, lemez ${input.diskUsedPct}%: rendben`);
  return { action, reasons,
    keepFiles: action === "critical-prune" ? 2 : (input.keepFiles ?? 7),
    compress: action !== "none" };
}

/* ---------- 453: systemd eroforraskorlat generator ---------- */

export function systemdResourceLimits(opts: {
  ramMb?: number; cpuCores?: number; memoryPct?: number; cpuPct?: number;
  tasksMax?: number; serviceName?: string;
} = {}): { unitSnippet: string; memoryMaxMb: number; cpuQuotaPct: number;
  tasksMax: number; notes: string[] } {
  const ram = opts.ramMb ?? 2048;
  const cores = Math.max(1, opts.cpuCores ?? 4);
  const memoryMaxMb = Math.max(256,
    Math.floor(ram * ((opts.memoryPct ?? 60) / 100)));
  const cpuQuotaPct = Math.min(cores * 100,
    Math.max(25, Math.round(cores * 100 * ((opts.cpuPct ?? 75) / 100))));
  const tasksMax = opts.tasksMax ?? 512;
  const unitSnippet = [
    `# ${opts.serviceName ?? "novaswarm"}.service — erőforráskorlátok (terv, kapu mögött írandó)`,
    "[Service]",
    `MemoryMax=${memoryMaxMb}M`,
    `MemoryHigh=${Math.floor(memoryMaxMb * 0.85)}M`,
    `CPUQuota=${cpuQuotaPct}%`,
    `TasksMax=${tasksMax}`,
    "LimitNOFILE=8192",
    "Restart=on-failure",
    "RestartSec=5",
  ].join("\n");
  return { unitSnippet, memoryMaxMb, cpuQuotaPct, tasksMax, notes: [
    `${ram} MB RAM ${opts.memoryPct ?? 60}%-a a szolgáltatásé, a rendszernek marad tartalék`,
    "alkalmazás: unit-fájl írása + daemon-reload, jóváhagyás után",
  ] };
}

/* ---------- 454: DB karbantartas utemezes ---------- */

export function dbMaintenanceDecision(input: {
  dbSizeMb: number; freelistPct?: number; daysSinceVacuum?: number;
  hour?: number; windowStartHour?: number; windowEndHour?: number;
}): { action: "none" | "analyze" | "vacuum" | "vacuum-and-analyze";
  runNow: boolean; reasons: string[]; estimatedMinutes: number } {
  const reasons: string[] = [];
  const freelist = input.freelistPct ?? 0;
  const days = input.daysSinceVacuum ?? 0;
  let action: "none" | "analyze" | "vacuum" | "vacuum-and-analyze" = "none";
  if (freelist >= 20 || days >= 30) {
    action = "vacuum-and-analyze";
    if (freelist >= 20) reasons.push(`szabad lapok aránya ${freelist}% (határ: 20%)`);
    if (days >= 30) reasons.push(`${days} napja nem volt VACUUM (határ: 30)`);
  } else if (freelist >= 10 || days >= 14) {
    action = "analyze";
    reasons.push(`freelist ${freelist}%, utolsó VACUUM ${days} napja: ANALYZE elég`);
  } else reasons.push("adatbázis rendben, karbantartás nem esedékes");
  const start = input.windowStartHour ?? 2, end = input.windowEndHour ?? 5;
  const hour = input.hour;
  const inWindow = hour === undefined ? false
    : start <= end ? hour >= start && hour < end : hour >= start || hour < end;
  if (action !== "none" && !inWindow)
    reasons.push(`csak karbantartási ablakban futhat (${start}:00–${end}:00)`);
  return { action, runNow: action !== "none" && inWindow, reasons,
    estimatedMinutes: action === "none" ? 0
      : Math.max(1, Math.ceil(input.dbSizeMb / 200)) };
}

/* ---------- 455: idoszinkron elteres ---------- */

export function timeSyncAssessment(offsetMs: number): {
  level: "ok" | "figyelmeztetés" | "kritikus"; offsetSec: number;
  advice: string;
} {
  const abs = Math.abs(offsetMs);
  const offsetSec = Math.round(offsetMs / 100) / 10;
  if (abs <= 1000) return { level: "ok", offsetSec,
    advice: "óra szinkronban van" };
  if (abs <= 30000) return { level: "figyelmeztetés", offsetSec,
    advice: "NTP-szinkron ellenőrzése ajánlott; naplók és ütemezések csúszhatnak" };
  return { level: "kritikus", offsetSec,
    advice: "nagy óraeltérés: tokenek/TOTP és tanúsítványok hibázhatnak; " +
      "NTP javítása azonnal kell" };
}

/* ---------- 456: SD kopas csokkentes + irasbecsles ---------- */

export function sdWearPlan(input: {
  writesPerDayMb: number; cardSizeGb?: number; enduranceTbw?: number;
  logToSd?: boolean; swapOnSd?: boolean;
}): { estimatedYears: number | null; level: "ok" | "figyelmeztetés" | "kritikus";
  assumption: string; measures: string[] } {
  const size = input.cardSizeGb ?? 32;
  const tbw = input.enduranceTbw ?? size; // ~1000 teljes feluliras, jeloljuk
  const assumption = input.enduranceTbw
    ? `gyártói endurance: ${tbw} TBW`
    : `becsült endurance: ${tbw} TBW (~1000 teljes felülírás, nem gyártói adat)`;
  const years = input.writesPerDayMb > 0
    ? Math.round((tbw * 1024 * 1024) / (input.writesPerDayMb * 365) * 10) / 10
    : null;
  const level = years === null || years >= 5 ? "ok"
    : years >= 2 ? "figyelmeztetés" : "kritikus";
  const measures: string[] = [];
  if (input.logToSd !== false)
    measures.push("naplók tmpfs-be (RAM) vagy naplórotáció szigorítása");
  if (input.swapOnSd) measures.push("swap kikapcsolása SD-ről, zram használata");
  measures.push("noatime csatolás", "adatbázis WAL + ritkább checkpoint",
    "felesleges írások csökkentése (cache tmpfs-be)",
    "rendszeres külső mentés: SD-hiba esetén ez a valódi védelem");
  return { estimatedYears: years, level, assumption, measures };
}

/* ---------- 457: frissitesi csatorna + karbantartasi ablak ---------- */

export function inMaintenanceWindow(hour: number, start: number, end: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return start <= end ? h >= start && h < end : h >= start || h < end;
}
export function updateChannelDecision(input: {
  channel: "stable" | "beta"; targetVersion: string;
  hour: number; windowStartHour?: number; windowEndHour?: number;
  emergency?: boolean;
}): { decision: "mehet" | "várakozás" | "tiltott"; reasons: string[] } {
  const reasons: string[] = [];
  const pre = /^\d+\.\d+\.\d+-/.test(input.targetVersion.replace(/^v/, ""));
  if (pre && input.channel === "stable") {
    reasons.push("prerelease verzió stable csatornán nem települ");
    return { decision: "tiltott", reasons };
  }
  const start = input.windowStartHour ?? 2, end = input.windowEndHour ?? 5;
  if (!input.emergency && !inMaintenanceWindow(input.hour, start, end)) {
    reasons.push(`karbantartási ablakon kívül (${start}:00–${end}:00), ` +
      "frissítés az ablakig vár");
    return { decision: "várakozás", reasons };
  }
  reasons.push(input.emergency
    ? "sürgős frissítés: ablakon kívül is mehet, jóváhagyással"
    : `${input.channel} csatorna, karbantartási ablakban vagyunk`);
  return { decision: "mehet", reasons };
}

/* ---------- 458: eltavolito adatvalasztasi terv (kapu) ---------- */

export function uninstallDataPlan(selection: {
  app?: boolean; service?: boolean; config?: boolean;
  data?: boolean; backups?: boolean; logs?: boolean;
} = {}, opts: { confirmation?: string } = {}): {
  plan: { category: string; action: "törlés" | "megőrzés"; note: string }[];
  executed: false; canExecute: boolean; gate: string;
} {
  const cats: [keyof typeof selection, string, boolean, string][] = [
    ["app", "alkalmazásfájlok", true, "újratelepíthető"],
    ["service", "systemd szolgáltatás", true, "disable + unit törlése"],
    ["config", "konfiguráció", false, "titkokat tartalmazhat, alapból megőrzendő"],
    ["data", "adatok és memória", false, "visszafordíthatatlan, alapból megőrzendő"],
    ["backups", "biztonsági mentések", false, "utolsó védőháló, alapból megőrzendő"],
    ["logs", "naplók", true, "diagnosztikához még kellhet"],
  ];
  const plan = cats.map(([key, category, dflt, note]) => ({
    category,
    action: (selection[key] ?? dflt) ? "törlés" as const : "megőrzés" as const,
    note,
  }));
  const deletesData = plan.some((p) =>
    p.action === "törlés" &&
    ["konfiguráció", "adatok és memória", "biztonsági mentések"].includes(p.category));
  const confirmed = opts.confirmation === "TÖRLÉS";
  return {
    plan, executed: false,
    canExecute: !deletesData || confirmed,
    gate: deletesData && !confirmed
      ? "adat/konfig/mentés törléséhez kifejezett „TÖRLÉS” megerősítés és jóváhagyás kell"
      : "törlés csak jóváhagyás után, ez a függvény nem töröl semmit",
  };
}

/* ---------- 459: redaktalt diagnosztikai csomag ---------- */

export function diagnosticBundle(input: {
  version?: string; uptimeSec?: number;
  components?: Record<string, { ok: boolean; detail?: string }>;
  config?: Record<string, unknown>; logLines?: string[];
  environment?: Record<string, string>;
}): { bundle: Record<string, unknown>; files: { name: string; bytes: number }[];
  redactions: number; includesSecrets: false } {
  const cfg = redactSecrets(input.config ?? {});
  const env = redactSecrets(input.environment ?? {});
  let redactions = cfg.redactedPaths.length + env.redactedPaths.length;
  const logs = (input.logLines ?? []).slice(-200).map((l) => {
    const r = redactText(l); redactions += r.redactions; return r.text;
  });
  const bundle: Record<string, unknown> = {
    generatedFor: "NovaSwarm diagnosztika (redaktált)",
    version: input.version ?? null, uptimeSec: input.uptimeSec ?? null,
    components: input.components ?? {}, config: cfg.value,
    environment: env.value, logTail: logs,
    note: "titkok, tokenek és hitelesítő adatok eltávolítva; " +
      "megosztás előtt nézd át",
  };
  const files = [
    { name: "diagnostics.json", bytes: JSON.stringify(bundle).length },
    { name: "log-tail.txt", bytes: logs.join("\n").length },
  ];
  return { bundle, files, redactions, includesSecrets: false };
}

/* ---------- 460: katasztrofa-helyreallitas ---------- */

export type DisasterScenario =
  | "sd-death" | "db-corrupt" | "pi-death" | "accidental-delete" | "ransomware";
export function disasterRecoveryPlan(scenario: DisasterScenario,
  opts: { backupAgeHours?: number | null; hasExternalBackup?: boolean } = {}): {
  scenario: DisasterScenario; title: string; steps: string[];
  rtoMinutes: number; prerequisites: string[]; warnings: string[];
} {
  const plans: Record<DisasterScenario,
    { title: string; rtoMinutes: number; steps: string[] }> = {
    "sd-death": { title: "SD-kártya meghalt", rtoMinutes: 60, steps: [
      "új SD-kártya előkészítése, rendszer telepítése",
      "NovaSwarm telepítése dry-run terv alapján",
      "legfrissebb mentés visszaállítása, integritás-ellenőrzés",
      "titkok visszaadása vaultból/biztonságos úton (nem chatből)",
      "health/ready és füstteszt, ütemezések ellenőrzése"] },
    "db-corrupt": { title: "Adatbázis sérült", rtoMinutes: 30, steps: [
      "szolgáltatás leállítása, sérült DB félretétele vizsgálatra",
      "legfrissebb ép mentés visszaállítása",
      "integritás-ellenőrzés, hiányzó időszak jelölése",
      "indítás, health/ready ellenőrzése"] },
    "pi-death": { title: "Raspberry Pi meghalt", rtoMinutes: 120, steps: [
      "cserehardver beszerzése, SD/SSD átköltöztetése vagy újratelepítés",
      "mentés visszaállítása, hálózati beállítások (IP/Tailscale) helyreállítása",
      "titkok és integrációk újrakötése, füstteszt"] },
    "accidental-delete": { title: "Véletlen törlés", rtoMinutes: 30, steps: [
      "írások leállítása a további felülírás ellen",
      "legfrissebb mentésből csak a törölt rész visszaállítása",
      "ellenőrzés, majd szolgáltatás újraindítása"] },
    "ransomware": { title: "Zsarolóvírus / kompromittálódás", rtoMinutes: 240, steps: [
      "eszköz leválasztása a hálózatról azonnal",
      "tiszta rendszer telepítése, nem a fertőzött visszaállítása",
      "csak ellenőrzött, fertőzés előtti külső mentés használata",
      "minden titok és jelszó lecserélése, tokenek visszavonása",
      "visszaállítás, füstteszt, incidens naplózása"] },
  };
  const p = plans[scenario];
  const warnings: string[] = [];
  if (opts.backupAgeHours === null || opts.backupAgeHours === undefined)
    warnings.push("nincs ismert mentés: a helyreállítás adatvesztéssel járhat");
  else if (opts.backupAgeHours > 26)
    warnings.push(`a mentés ${opts.backupAgeHours} órás: azóta keletkezett adat elveszhet`);
  if (!opts.hasExternalBackup)
    warnings.push("nincs külső mentés: eszközhiba esetén a helyi mentés is elveszhet");
  return { scenario, title: p.title, steps: p.steps, rtoMinutes: p.rtoMinutes,
    prerequisites: ["friss, ellenőrzött mentés", "titkok biztonságos elérése",
      "telepítési terv (dry-run)"],
    warnings };
}

/* ---------- magyar parancsok ---------- */

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function numAfter(t: string, key: string): number | undefined {
  const m = new RegExp(`${key}\\D{0,12}(\\d+)`).exec(t);
  return m ? Number(m[1]) : undefined;
}

export function handleRound501c(text: string): string | null {
  const t = norm(text);
  if (/(441|442|443|444|445|446|447|448|449|450|451|452|453|454|455|456|457|458|459|460)/.test(t) &&
      /(javaslat|statusz|allapot|csomag)/.test(t))
    return proposals501cSummary() + "\n" + PROPOSALS_501C
      .map((p) => `${p.id}. ${p.title} — ${p.status}`).join("\n");
  if (t.includes("telepitesi terv") || t.includes("dry-run") || t.includes("dry run")) {
    const plan = installDryRunPlan();
    return "Telepítési dry-run terv (semmi nem íródik):\n" +
      plan.steps.map((s) => `${s.order}. ${s.title} — ${s.action}`).join("\n") +
      `\nBecsült lemez: ${plan.estimatedDiskMb} MB, idő: ~${plan.estimatedMinutes} perc. ` +
      "Valódi telepítés külön jóváhagyással.";
  }
  if (t.includes("elofeltetelek") || t.includes("elofeltetel")) {
    const node = numAfter(t, "node"), disk = numAfter(t, "lemez"),
      ram = numAfter(t, "ram");
    if (node === undefined && disk === undefined && ram === undefined)
      return "Előfeltételek: Node 22+, legalább 1024 MB szabad lemez " +
        "(rollbackhez 2048 MB ajánlott), legalább 1024 MB RAM " +
        "(2 GB alatt swap és memóriakorlát). Adj számokat is, pl.: " +
        "„előfeltételek node 22 lemez 4096 ram 2048”.";
    const r = checkPrerequisites({ nodeVersion: node ? String(node) : undefined,
      freeDiskMb: disk, ramMb: ram });
    return (r.ok ? "Előfeltételek rendben.\n" : "Előfeltétel-hibák:\n") +
      r.checks.map((c) => `- ${c.name}: ${c.detail}`).join("\n");
  }
  if (t.includes("systemd limitek") || t.includes("systemd korlat") ||
      t.includes("eroforraskorlat")) {
    const ram = numAfter(t, "ram") ?? 2048;
    const r = systemdResourceLimits({ ramMb: ram });
    return `Systemd limitek ${ram} MB RAM-ra (terv, írás kapu mögött):\n` +
      r.unitSnippet;
  }
  if (t.includes("diagnosztika")) {
    const d = diagnosticBundle({});
    return "Redaktált diagnosztikai csomag: verzió, uptime, komponensek, " +
      "titokszűrt config és naplóvég kerül bele; titok soha. " +
      `Fájlok: ${d.files.map((f) => f.name).join(", ")}. ` +
      "Éles adatokkal a bekötött végpont tölti fel, megosztás előtt átnézendő.";
  }
  if (t.includes("helyreallitasi terv") || t.includes("katasztrofa")) {
    const scenario: DisasterScenario = t.includes("sd") ? "sd-death"
      : t.includes("adatbazis") || t.includes("db") ? "db-corrupt"
      : t.includes("zsarolo") || t.includes("ransomware") ? "ransomware"
      : t.includes("torles") ? "accidental-delete" : "pi-death";
    const p = disasterRecoveryPlan(scenario);
    return `Helyreállítási terv — ${p.title} (RTO ~${p.rtoMinutes} perc):\n` +
      p.steps.map((s, i) => `${i + 1}. ${s}`).join("\n") +
      `\nElőfeltételek: ${p.prerequisites.join(", ")}.`;
  }
  if (t.includes("visszaallitasi proba") || t.includes("rollback proba")) {
    const p = rollbackDrillPlan();
    return "Visszaállítási próba terve (éles adat érintetlen, jóváhagyás kell):\n" +
      p.steps.map((s, i) => `${i + 1}. ${s}`).join("\n") +
      `\nRTO-cél: ${p.rtoMinutes} perc.`;
  }
  if (t.includes("kulso backup") || t.includes("backupcel"))
    return "Külső backupcél csak titkosítva, beágyazott hitelesítő adat nélkül, " +
      "jóváhagyással és visszaállítási próbával engedélyezett; helyi cél nem külső backup.";
  if (t.includes("config export") || t.includes("konfiguracio export"))
    return `Verziózott config export (schemaVersion ${CONFIG_SCHEMA_VERSION}): ` +
      "titokmezők automatikusan kikerülnek, importkor is szűrjük őket.";
  if (t.includes("health") || t.includes("ready") || t.includes("keszenlet"))
    return "Health: a folyamat él (mindig 200, degraded jelzéssel). " +
      "Ready: 503, ha kritikus komponens nem jó, különben 200.";
  if (t.includes("naplorotacio") || t.includes("lemezbeteles"))
    return "Naplórotáció: 50 MB felett rotál, 85% lemezhasználatnál prune, " +
      "95% felett kritikus prune + riasztás (végrehajtás kapu mögött).";
  if (t.includes("db karbantartas") || t.includes("adatbazis karbantartas"))
    return "DB-karbantartás: freelist ≥20% vagy 30 nap VACUUM nélkül → " +
      "VACUUM+ANALYZE, csak karbantartási ablakban (alapból 2:00–5:00).";
  if (t.includes("idoszinkron") || t.includes("oraelteres")) {
    const sec = numAfter(t, "masodperc") ?? numAfter(t, "mp");
    if (sec === undefined)
      return "Időszinkron: 1 mp alatt ok, 30 mp felett kritikus " +
        "(token/TOTP hibázhat). Pl.: „időszinkron 45 másodperc”.";
    const r = timeSyncAssessment(sec * 1000);
    return `Óraeltérés ${r.offsetSec} mp: ${r.level}. ${r.advice}`;
  }
  if (t.includes("sd kopas") || t.includes("sd-kartya kopas")) {
    const writes = numAfter(t, "iras") ?? 500;
    const r = sdWearPlan({ writesPerDayMb: writes, swapOnSd: t.includes("swap") });
    return `SD-kopás napi ${writes} MB írással: becsült élettartam ` +
      `${r.estimatedYears ?? "—"} év (${r.level}; ${r.assumption}).\n` +
      r.measures.map((m) => `- ${m}`).join("\n");
  }
  if (t.includes("frissitesi csatorna") || t.includes("karbantartasi ablak"))
    return "Frissítési csatorna: stable csak kiadást kap, prerelease csak " +
      "beta csatornán; telepítés karbantartási ablakban (alapból 2:00–5:00), " +
      "sürgős javítás jóváhagyással ablakon kívül is mehet.";
  if (t.includes("eltavolito") || t.includes("uninstall")) {
    const p = uninstallDataPlan();
    return "Eltávolítási terv (alapból adat/konfig/mentés megmarad):\n" +
      p.plan.map((x) => `- ${x.category}: ${x.action}`).join("\n") +
      `\n${p.gate}.`;
  }
  if (t.includes("ota") || t.includes("alairt manifeszt"))
    return "Aláírt OTA-manifeszt: HMAC-SHA256 kanonikus JSON felett, " +
      "ellenőrzés időzítésbiztos összehasonlítással; health-hiba esetén " +
      "visszaállítási döntés (kritikus próba vagy 3 hiba → rollback).";
  if (t.includes("megszakadt telepites") || t.includes("telepites folytatasa"))
    return "Megszakadt telepítés: a kész lépések kihagyhatók, a félkész lépés " +
      "idempotensen újrafuttatandó; folytatás jóváhagyással.";
  return null;
}
