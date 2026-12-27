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
import path from "node:path";
import { spawn } from "node:child_process";
import { errMsg } from "../state/index.js";
import type { DynamicRecord } from "../state/index.js";

export type SandboxMode = "systemd-run+bwrap" | "bwrap" | "none";

export interface SandboxStatus {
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
  cachedStatus = { bwrap, systemdRun, sandboxUser: SANDBOX_USER,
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

function runRaw(file: string, args: string[], opts: RunSandboxedOptions,
  env: Record<string, string>): Promise<RawResult> {
  return new Promise((resolve) => {
    let out = "", err = "", done = false, timedOut = false;
    const proc = spawn(file, args, { cwd: opts.cwd, env,
      stdio: ["pipe", "pipe", "pipe"] });
    const finish = (r: RawResult) => { if (!done) { done = true; resolve(r); } };
    const timer = setTimeout(() => {
      timedOut = true;
      try { proc.kill("SIGKILL"); } catch {}
    }, opts.timeoutMs ?? 10000);
    proc.stdout.on("data", (d) => { out += d; if (out.length > (1 << 20)) proc.kill("SIGKILL"); });
    proc.stderr.on("data", (d) => { err += d; if (err.length > (1 << 20)) proc.kill("SIGKILL"); });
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

function bwrapArgs(opts: RunSandboxedOptions,
  env: Record<string, string>, withProc = true): string[] {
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
  args.push("--dev", "/dev", "--tmpfs", "/tmp",
    "--bind", cwd, cwd, "--chdir", cwd, "--clearenv");
  for (const [k, v] of Object.entries(env)) args.push("--setenv", k, v);
  args.push("--", opts.command, ...(opts.args ?? []));
  return args;
}

const SYSTEMD_FAIL = /Failed to (connect|start|create)|Access denied|Interactive authentication required|System has not been booted|Connection (timed out|refused)|not authorized|Permission denied.*systemd/i;
const BWRAP_FAIL = /^bwrap:|Creating new namespace failed|bwrap: .*Operation not permitted/m;

/**
 * Parancs futtatása a legerősebb elérhető izolációval, őszinte
 * mode/isolation jelöléssel. A fallback csak az izolációs réteg
 * bizonyított hibájánál lép életbe, a parancs saját hibájánál nem.
 */
export async function runSandboxed(opts: RunSandboxedOptions): Promise<DynamicRecord> {
  const status = sandboxStatus();
  const network = !!opts.network;
  const env: Record<string, string> = { PATH: "/usr/bin:/bin",
    LANG: "C.UTF-8", TZ: "Europe/Budapest", HOME: path.resolve(opts.cwd),
    ...(opts.env ?? {}) };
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

  // Kísérletek sorrendben; proc-mount tiltás esetén proc nélkül is
  // megpróbáljuk, mielőtt gyengébb módra esnénk vissza.
  interface Attempt { mode: SandboxMode; file: string; args: string[] }
  const attempts: Attempt[] = [];
  if (status.preferredMode === "systemd-run+bwrap" && bwrap && systemdRun)
    for (const withProc of [true, false])
      attempts.push({ mode: "systemd-run+bwrap", file: systemdRun,
        args: ["--wait", "--pipe", "--collect", "--quiet",
          "-p", `User=${SANDBOX_USER}`, "-p", "CPUQuota=20%",
          "-p", "TasksMax=64", "-p", "MemoryMax=256M",
          "-E", `PATH=${env.PATH}`,
          "--", bwrap, ...bwrapArgs(opts, env, withProc)] });
  if (status.preferredMode !== "none" && bwrap)
    for (const withProc of [true, false])
      attempts.push({ mode: "bwrap", file: bwrap,
        args: bwrapArgs(opts, env, withProc) });

  for (const attempt of attempts) {
    const r = await runRaw(attempt.file, attempt.args, opts, env);
    const layerFailed = !!r.spawnError ||
      ((SYSTEMD_FAIL.test(r.stderr) || BWRAP_FAIL.test(r.stderr)) &&
        !r.stdout);
    if (!layerFailed) {
      // Azonos mód proc nélküli újrapróbálása nem fallback.
      if (attempt.mode === attempts[0]?.mode) fallbackReason = null;
      return finish(attempt.mode, r);
    }
    if (!fallbackReason)
      fallbackReason = `${attempt.mode} mód nem indult (` +
        (r.spawnError || r.stderr.trim().split("\n")[0] || "ismeretlen hiba") +
        `), gyengébb izolációra fallback`;
  }

  // 0.9.22 fail-closed: ha izoláció elérhető volt, de minden réteg
  // hibázott, nem futtatjuk újra izoláció nélkül (gyermek stderr
  // befolyásolhatta a réteghibának látszó kimenetet).
  if (attempts.length)
    return { ok: false, exitCode: null, stdout: "",
      stderr: "Sandbox réteg nem indult, parancs nem futott le izoláció nélkül.",
      timedOut: false, mode: "none", networkIsolated: false,
      isolation: "nem futott (fail-closed)",
      ...(fallbackReason ? { fallbackReason } : {}) };
  const r = await runRaw(opts.command, opts.args ?? [], opts, env);
  return finish("none", r);
}
