// NovaSwarm 0.9.7 — valódi sandbox futtatás (C részfeladat bekötése).
// Elsődleges mód: systemd-run (dedikált novaswarm-sandbox user +
// CPUQuota/TasksMax/MemoryMax cgroup limitek) + bwrap namespace
// (fájlrendszer csak a munkamappa írható, hálózat alapból tiltva).
// Őszinte fallback: ha a systemd-run User= nem elérhető (szolgáltatás
// nem rootként fut és polkit sem engedi), bwrap-only mód fut a
// szolgáltatás userével — cgroup limitek és külön user nélkül.
// Ha bwrap sincs: scrubbed env + timeout, izoláció nélkül.
// A visszaadott mode/isolation MINDIG a ténylegesen használt szintet
// mondja, sosem erősebbet a valósnál. Ez nem konténer.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { errMsg } from "../state/index.js";
import type { DynamicRecord } from "../state/index.js";

export type SandboxMode = "systemd-run+bwrap" | "bwrap" | "none";

export interface SandboxStatus {
  prlimit: boolean; limits: string;
  bwrap: boolean;
  systemdRun: boolean;
  sandboxUser: string;
  sandboxUserExists: boolean;
  uid: number;
  preferredMode: SandboxMode;
}

const SANDBOX_USER = process.env.NOVASWARM_SANDBOX_USER || "novaswarm-sandbox";

const which = (name: string): string | null => {
  for (const dir of ["/usr/bin", "/bin", "/usr/local/bin"]) {
    const p = path.join(dir, name);
    try { fs.accessSync(p, fs.constants.X_OK); return p; } catch {}
  }
  return null;
};

const userExists = (name: string): boolean => {
  try {
    return fs.readFileSync("/etc/passwd", "utf8").split("\n")
      .some((line) => line.startsWith(name + ":"));
  } catch { return false; }
};

let cachedStatus: SandboxStatus | null = null;
export function sandboxStatus(): SandboxStatus {
  if (cachedStatus) return cachedStatus;
  const bwrap = !!which("bwrap");
  const systemdRun = !!which("systemd-run");
  const exists = userExists(SANDBOX_USER);
  const forced = process.env.NOVASWARM_SANDBOX_MODE;
  let preferredMode: SandboxMode = "none";
  if (forced === "none") preferredMode = "none";
  else if (forced === "bwrap" && bwrap) preferredMode = "bwrap";
  else if (bwrap && systemdRun && exists) preferredMode = "systemd-run+bwrap";
  else if (bwrap) preferredMode = "bwrap";
  cachedStatus = { bwrap, systemdRun, prlimit: !!which("prlimit"),
    limits: "CPU 10s, memória 2GB virtuális, fájl 64MB, folyamat 128 (prlimit, ha elérhető)",
    sandboxUser: SANDBOX_USER,
    sandboxUserExists: exists,
    uid: typeof process.getuid === "function" ? process.getuid() : -1,
    preferredMode };
  return cachedStatus;
}

export const isolationLabel = (mode: SandboxMode, network: boolean): string =>
  mode === "systemd-run+bwrap"
    ? `systemd-run (User=${SANDBOX_USER}, CPUQuota 20%, TasksMax 64, ` +
      `MemoryMax 256M*) + bwrap namespace, csak a munkamappa írható, ` +
      `hálózat ${network ? "engedélyezett" : "tiltva"} (nem konténer; ` +
      `*memory cgroup controller nélkül a MemoryMax nem érvényesül)`
    : mode === "bwrap"
      ? `bwrap namespace a szolgáltatás userével (külön sandbox user és ` +
        `cgroup limitek nélkül), csak a munkamappa írható, hálózat ` +
        `${network ? "engedélyezett" : "tiltva"} (nem konténer)`
      : `izolált tmp másolat + scrubbed env + timeout (nem konténer, ` +
        `namespace izoláció nincs, hálózat nincs tiltva)`;

/** Általános, mód-független leírás eszköz-dokumentációhoz. */
export const SANDBOX_NOTE =
  "bwrap namespace sandbox (systemd-run + dedikált user és cgroup " +
  "limitek, ha elérhető; különben őszintén jelölt bwrap-only vagy " +
  "izoláció nélküli fallback), csak a munkamappa írható, hálózat " +
  "alapból tiltva (nem konténer)";

export interface RunSandboxedOptions {
  command: string;
  args?: string[];
  cwd: string;
  timeoutMs?: number;
  network?: boolean;
  stdin?: string;
  env?: Record<string, string>;
  /** Extra csak-olvasható bindok (pl. node bináris mappája). */
  bindRo?: string[];
}

interface RawResult { ok: boolean; exitCode: number | null;
  stdout: string; stderr: string; timedOut: boolean; spawnError?: string }

/** 0/NaN/negatív/2^31 fölötti timeout nem ölhet azonnal és nem
 *  kapcsolhatja ki a védelmet: érvénytelen -> alapértelmezés, felül
 *  5 percre korlátozva. */
export function normalizeSandboxTimeout(timeoutMs?: number): number {
  const t = Number(timeoutMs);
  if (!Number.isFinite(t) || t <= 0) return 10000;
  return Math.min(300000, Math.max(50, Math.round(t)));
}
// Loader-/runtime-befecskendező env kulcsok sosem mehetnek át, a PATH
// rögzített: a hívó env-je a gyereket szolgálja, nem a sandbox binárist.
const ENV_KEY_OK = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ENV_KEY_BLOCKED = /^(LD_|DYLD_|NODE_OPTIONS$|NODE_PATH$|PYTHONPATH$|PYTHONSTARTUP$|RUBYOPT$|PERL5OPT$|BASH_ENV$|ENV$|ZDOTDIR$)/;
export function scrubSandboxEnv(cwd: string,
    extra?: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = { LANG: "C.UTF-8",
    TZ: "Europe/Budapest", HOME: path.resolve(cwd) };
  for (const [k, v] of Object.entries(extra ?? {})) {
    if (!ENV_KEY_OK.test(k) || ENV_KEY_BLOCKED.test(k)) continue;
    if (typeof v !== "string" || v.includes("\0")) continue;
    env[k] = v;
  }
  env.PATH = "/usr/bin:/bin";
  return env;
}
function runRaw(file: string, args: string[], opts: RunSandboxedOptions,
  env: Record<string, string>): Promise<RawResult> {
  return new Promise((resolve) => {
    let out = "", err = "", done = false, timedOut = false;
    // detached: saját process group, hogy timeout/kimenet-túlcsordulás
    // esetén az unoka folyamatok is meghaljanak, ne csak a közvetlen gyerek.
    const proc = spawn(file, args, { cwd: opts.cwd, env, detached: true,
      stdio: ["pipe", "pipe", "pipe"] });
    const killTree = () => {
      try {
        if (proc.pid) process.kill(-proc.pid, "SIGKILL");
        else proc.kill("SIGKILL");
      } catch { try { proc.kill("SIGKILL"); } catch {} }
    };
    const finish = (r: RawResult) => { if (!done) { done = true; resolve(r); } };
    const timer = setTimeout(() => {
      timedOut = true;
      killTree();
    }, normalizeSandboxTimeout(opts.timeoutMs));
    proc.stdout.on("data", (d) => { out += d; if (out.length > (1 << 20)) killTree(); });
    proc.stderr.on("data", (d) => { err += d; if (err.length > (1 << 20)) killTree(); });
    proc.on("error", (e) => { clearTimeout(timer);
      finish({ ok: false, exitCode: null, stdout: out, stderr: err,
        timedOut, spawnError: errMsg(e) }); });
    proc.on("close", (code) => { clearTimeout(timer);
      finish({ ok: code === 0 && !timedOut, exitCode: code,
        stdout: out.slice(0, 65536), stderr: err.slice(0, 65536), timedOut }); });
    proc.stdin.on("error", () => {});
    proc.stdin.end(opts.stdin ?? "");
  });
}

export function limitedCommand(opts: RunSandboxedOptions): string[] {
  const prlimit = which("prlimit");
  const cmd = [opts.command, ...(opts.args ?? [])];
  if (!prlimit) return cmd;
  const cpu = Math.max(1, Math.ceil(normalizeSandboxTimeout(opts.timeoutMs) / 1000));
  return [prlimit, `--cpu=${cpu}`, "--as=2147483648", "--fsize=67108864",
    "--nproc=128", "--nofile=256", "--", ...cmd];
}
function bwrapArgs(opts: RunSandboxedOptions,
  _env: Record<string, string>, withProc = true): string[] {
  const cwd = path.resolve(opts.cwd);
  const args = ["--die-with-parent", "--unshare-all"];
  if (opts.network) args.push("--share-net");
  // Minimális rootfs: rendszer csak olvasható, /tmp üres tmpfs,
  // egyedül a munkamappa írható (azonos útvonalon).
  for (const dir of ["/usr", "/bin", "/lib", "/lib64", "/etc", "/opt"])
    args.push("--ro-bind-try", dir, dir);
  const extra = [...(opts.bindRo ?? [])];
  // Abszolút parancs (pl. node nem /usr alatt): a mappája olvasható bind.
  if (path.isAbsolute(opts.command)) extra.push(path.dirname(opts.command));
  for (const dir of extra)
    if (fs.existsSync(dir)) args.push("--ro-bind-try", dir, dir);
  if (withProc) args.push("--proc", "/proc");
  // Nincs --clearenv/--setenv: az env értékek (titok is lehet köztük)
  // nem kerülhetnek argv-be (/proc/<pid>/cmdline más usernek is látszik).
  // A gyerek a spawn scrubbed env-jét örökli (systemd módban az
  // EnvironmentFile-on át kapja meg, lásd lent).
  args.push("--dev", "/dev", "--tmpfs", "/tmp",
    "--bind", cwd, cwd, "--chdir", cwd);
  args.push("--", ...limitedCommand(opts));
  return args;
}

/**
 * Parancs futtatása a legerősebb elérhető izolációval, őszinte
 * mode/isolation jelöléssel.
 *
 * A réteg működését ártalmatlan probe-paranccsal (/bin/true) ellenőrizzük
 * ELŐRE, és a valódi parancs pontosan EGYSZER fut le a kiválasztott
 * módban. Így a gyerek stderr-je nem tudja réteghibának álcázva magát
 * gyengébb izolációra lefokoztatni és duplán lefuttatni a parancsot.
 * Ha minden elérhető réteg probe-ja hibázik: fail-closed, a parancs
 * izoláció nélkül nem fut le.
 */
export async function runSandboxed(opts: RunSandboxedOptions): Promise<DynamicRecord> {
  const status = sandboxStatus();
  const network = !!opts.network;
  const env = scrubSandboxEnv(opts.cwd, opts.env);
  const bwrap = which("bwrap");
  const systemdRun = which("systemd-run");
  let fallbackReason: string | null = null;

  const finish = (mode: SandboxMode, r: RawResult): DynamicRecord => ({
    ok: r.ok, exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr,
    timedOut: r.timedOut, mode, networkIsolated: mode !== "none" && !network,
    isolation: isolationLabel(mode, network),
    ...(fallbackReason ? { fallbackReason } : {}),
    ...(r.spawnError ? { error: r.spawnError } : {}),
  });

  interface Attempt { mode: SandboxMode; file: string; args: string[] }
  // systemd módban az env nem mehet argv-be (-E): 0600-ás EnvironmentFile
  // adja át (privát temp könyvtárban, futás után törölve). Újsoros érték
  // esetén a systemd mód kimarad, bwrap örökli az env-et közvetlenül.
  let envFileDir: string | null = null;
  let envFile: string | null = null;
  const envHasNewline = Object.values(env).some((v) => v.includes("\n"));
  const makeEnvFile = (): string | null => {
    if (envFile) return envFile;
    try {
      envFileDir = fs.mkdtempSync(path.join(os.tmpdir(), "ns-sandbox-env-"));
      fs.chmodSync(envFileDir, 0o700);
      envFile = path.join(envFileDir, "env");
      const body = Object.entries(env)
        .map(([k, v]) => `${k}="${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)
        .join("\n") + "\n";
      fs.writeFileSync(envFile, body, { mode: 0o600 });
      return envFile;
    } catch { return null; }
  };
  const cleanupEnvFile = () => {
    if (envFileDir) {
      try { fs.rmSync(envFileDir, { recursive: true, force: true }); } catch {}
      envFileDir = null; envFile = null;
    }
  };

  const buildAttempt = (mode: SandboxMode, withProc: boolean,
      cmd: RunSandboxedOptions): Attempt | null => {
    if (mode === "systemd-run+bwrap") {
      if (!bwrap || !systemdRun || envHasNewline) return null;
      const ef = makeEnvFile();
      if (!ef) return null;
      return { mode, file: systemdRun,
        args: ["--wait", "--pipe", "--collect", "--quiet",
          "-p", `User=${SANDBOX_USER}`, "-p", "CPUQuota=20%",
          "-p", "TasksMax=64", "-p", "MemoryMax=256M",
          "-p", `EnvironmentFile=${ef}`,
          "--", bwrap, ...bwrapArgs(cmd, env, withProc)] };
    }
    if (mode === "bwrap") {
      if (!bwrap) return null;
      return { mode, file: bwrap, args: bwrapArgs(cmd, env, withProc) };
    }
    return null;
  };

  try {
    const modes: SandboxMode[] = [];
    if (status.preferredMode === "systemd-run+bwrap")
      modes.push("systemd-run+bwrap", "bwrap");
    else if (status.preferredMode === "bwrap") modes.push("bwrap");

    if (modes.length) {
      const probeBin = which("true");
      let selected: { mode: SandboxMode; withProc: boolean } | null = null;
      let firstMode: SandboxMode | null = null;
      for (const mode of modes) {
        for (const withProc of [true, false]) {
          const probeOpts: RunSandboxedOptions = { command: probeBin ?? "",
            args: [], cwd: opts.cwd, network: opts.network,
            timeoutMs: 5000, stdin: "", bindRo: opts.bindRo };
          const attempt = buildAttempt(mode, withProc, probeOpts);
          if (!attempt) continue;
          if (!firstMode) firstMode = mode;
          if (!probeBin) { selected = { mode, withProc }; break; }
          const probe = await runRaw(attempt.file, attempt.args,
            probeOpts, env);
          if (!probe.spawnError && probe.exitCode === 0 && !probe.timedOut) {
            selected = { mode, withProc };
            break;
          }
          if (mode !== firstMode && !fallbackReason)
            fallbackReason = `${firstMode} mód nem indult (probe hiba), ` +
              "gyengébb izolációra fallback";
          else if (mode === firstMode && modes.length > 1 && !fallbackReason)
            fallbackReason = `${mode} mód nem indult (` +
              (probe.spawnError ||
                probe.stderr.trim().split("\n")[0] || "probe hiba") +
              "), gyengébb izolációra fallback";
        }
        if (selected) break;
      }
      if (!selected) {
        // Fail-closed: elérhető izoláció volt, de egyik réteg sem indult.
        return { ok: false, exitCode: null, stdout: "",
          stderr: "Sandbox réteg nem indult, parancs nem futott le izoláció nélkül.",
          timedOut: false, mode: "none", networkIsolated: false,
          isolation: "nem futott (fail-closed)",
          ...(fallbackReason ? { fallbackReason } : {}) };
      }
      if (selected.mode === firstMode) fallbackReason = null;
      const attempt = buildAttempt(selected.mode, selected.withProc, opts);
      if (!attempt)
        return { ok: false, exitCode: null, stdout: "",
          stderr: "Sandbox réteg nem indult, parancs nem futott le izoláció nélkül.",
          timedOut: false, mode: "none", networkIsolated: false,
          isolation: "nem futott (fail-closed)",
          ...(fallbackReason ? { fallbackReason } : {}) };
      // A valódi parancs pontosan egyszer fut, a kimenete alapján
      // nincs lefokozás és nincs újrapróbálás.
      const r = await runRaw(attempt.file, attempt.args, opts, env);
      return finish(selected.mode, r);
    }

    const lc = limitedCommand(opts);
    const r = await runRaw(lc[0] as string, lc.slice(1), opts, env);
    return finish("none", r);
  } finally {
    cleanupEnvFile();
  }
}
