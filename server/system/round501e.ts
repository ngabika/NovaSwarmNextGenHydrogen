// NovaSwarm 0.9.29 (5. csomag): 481–499 planned/partial tételek élő magja.
// Csak tiszta függvények: nincs I/O, nincs hálózat, nincs workflow-szerkesztés,
// az idő és a véletlen mindig bemenet (now / seed), így determinisztikusan
// tesztelhető. Őszinte korlát: az élő futások (Pi-terhelés, 72 órás teszt,
// valódi CI, Telegram-hálózat) nincsenek bekötve — itt a terv, a segéd és
// az eredmény-értékelő él, ezért a státuszok "partial"-ok, nem "implemented".
import { createHash } from "node:crypto";

function sha256(data: string): string {
  return createHash("sha256").update(data, "utf8").digest("hex");
}

/** Ékezetfüggetlen normalizálás a magyar parancsokhoz. */
export function normalizeHu501e(text: string): string {
  return String(text ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

/** Determinisztikus PRNG (mulberry32) seedelt tesztekhez. */
export function seededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* 481: CI-mátrix ARM64 terv (workflow fájlt NEM szerkesztünk)         */
/* ------------------------------------------------------------------ */

export interface CiJob {
  name: string; os: string; arch: "x64" | "arm64"; node: string;
  steps: string[];
}

export function ciMatrixPlan(opts: {
  nodeVersions?: string[]; includeArm64?: boolean; includeX64?: boolean;
} = {}): { jobs: CiJob[]; yaml: string; note: string } {
  const nodes = opts.nodeVersions?.length ? opts.nodeVersions : ["22"];
  const runners: { os: string; arch: "x64" | "arm64" }[] = [];
  if (opts.includeX64 !== false) runners.push({ os: "ubuntu-latest", arch: "x64" });
  if (opts.includeArm64 !== false) runners.push({ os: "ubuntu-24.04-arm", arch: "arm64" });
  const steps = ["checkout", "setup-node", "npm ci",
    "npx tsc -p tsconfig.server.json", "node --test test/"];
  const jobs: CiJob[] = [];
  for (const r of runners)
    for (const node of nodes)
      jobs.push({ name: `teszt-${r.arch}-node${node}`, os: r.os,
        arch: r.arch, node, steps: [...steps] });
  const yaml = [
    "# TERV — nem élő workflow, kézzel kell beilleszteni (481).",
    "jobs:",
    "  teszt:",
    "    strategy:",
    "      fail-fast: false",
    "      matrix:",
    "        include:",
    ...jobs.map((j) =>
      `          - { name: ${j.name}, os: ${j.os}, arch: ${j.arch}, node: "${j.node}" }`),
    "    runs-on: ${{ matrix.os }}",
    "    steps:",
    "      - uses: actions/checkout@v4",
    "      - uses: actions/setup-node@v4",
    "        with: { node-version: \"${{ matrix.node }}\", cache: npm }",
    "      - run: npm ci",
    "      - run: npx tsc -p tsconfig.server.json",
    "      - run: node --test test/",
  ].join("\n");
  return { jobs, yaml,
    note: "Csak terv: a .github/workflows fájlt ez a modul nem módosítja; " +
      "ARM64 job csak akkor zöld, ha a runner tényleg lefutott." };
}

/* ------------------------------------------------------------------ */
/* 482: lefedettségi küszöb értékelő                                   */
/* ------------------------------------------------------------------ */

export const CRITICAL_MODULES = ["audit", "vault", "auth", "sandbox",
  "approval", "lockdown"];

export interface ModuleCoverage {
  name: string; linesPct: number; branchesPct?: number;
}

export function coverageGate(modules: ModuleCoverage[], opts: {
  criticalPct?: number; defaultPct?: number; critical?: string[];
} = {}): {
  ok: boolean; averagePct: number;
  failures: { name: string; linesPct: number; thresholdPct: number }[];
  warnings: string[];
} {
  const criticalPct = opts.criticalPct ?? 90;
  const defaultPct = opts.defaultPct ?? 80;
  const critical = new Set((opts.critical ?? CRITICAL_MODULES)
    .map((c) => c.toLowerCase()));
  const failures: { name: string; linesPct: number; thresholdPct: number }[] = [];
  const warnings: string[] = [];
  if (!modules.length) warnings.push("nincs lefedettségi bemenet");
  for (const m of modules) {
    const isCritical = [...critical].some((c) =>
      m.name.toLowerCase().includes(c));
    const thresholdPct = isCritical ? criticalPct : defaultPct;
    if (m.linesPct < thresholdPct)
      failures.push({ name: m.name, linesPct: m.linesPct, thresholdPct });
    if (m.branchesPct !== undefined && m.branchesPct < thresholdPct - 10)
      warnings.push(`${m.name}: ág-lefedettség ${m.branchesPct}% alacsony`);
  }
  const averagePct = modules.length
    ? Math.round((modules.reduce((s, m) => s + m.linesPct, 0) /
        modules.length) * 10) / 10
    : 0;
  return { ok: modules.length > 0 && failures.length === 0,
    averagePct, failures, warnings };
}

/* ------------------------------------------------------------------ */
/* 483: audit hash-lánc tulajdonságteszt-segéd                         */
/* ------------------------------------------------------------------ */

export interface AuditChainEntry {
  seq: number; ts: number; actor: string; action: string;
  prevHash: string; hash: string;
}

const AUDIT_ACTORS = ["gabor", "novaswarm", "supervisor", "telegram"];
const AUDIT_ACTIONS = ["jovahagyas", "elutasitas", "backup", "ota",
  "skill-futtatas", "beallitas-modositas", "lockdown", "bejelentkezes"];

export function auditEntryHash(e: Omit<AuditChainEntry, "hash">): string {
  return sha256([e.seq, e.ts, e.actor, e.action, e.prevHash].join("|"));
}

/** Véletlen, de seedelt érvényes lánc tulajdonságteszthez. */
export function generateAuditChain(seed: number, count: number,
    startTs = 1_700_000_000_000): AuditChainEntry[] {
  const rnd = seededRng(seed);
  const chain: AuditChainEntry[] = [];
  let prevHash = "GENESIS";
  for (let i = 0; i < count; i++) {
    const base = {
      seq: i + 1,
      ts: startTs + i * 60_000 + Math.floor(rnd() * 30_000),
      actor: AUDIT_ACTORS[Math.floor(rnd() * AUDIT_ACTORS.length)] ?? "novaswarm",
      action: AUDIT_ACTIONS[Math.floor(rnd() * AUDIT_ACTIONS.length)] ?? "backup",
      prevHash,
    };
    const entry = { ...base, hash: auditEntryHash(base) };
    chain.push(entry);
    prevHash = entry.hash;
  }
  return chain;
}

export function verifyAuditChain(chain: AuditChainEntry[]): {
  ok: boolean; brokenAt: number | null; reason: string;
} {
  let prevHash = "GENESIS";
  for (let i = 0; i < chain.length; i++) {
    const e = chain[i];
    if (!e) return { ok: false, brokenAt: i + 1, reason: "hiányzó bejegyzés" };
    if (e.seq !== i + 1)
      return { ok: false, brokenAt: e.seq,
        reason: `sorszámhézag: várt ${i + 1}, kapott ${e.seq}` };
    if (e.prevHash !== prevHash)
      return { ok: false, brokenAt: e.seq, reason: "prevHash nem illeszkedik" };
    if (e.hash !== auditEntryHash(e))
      return { ok: false, brokenAt: e.seq,
        reason: "hash nem egyezik (módosított bejegyzés)" };
    prevHash = e.hash;
  }
  return { ok: true, brokenAt: null, reason: `${chain.length} bejegyzés ép` };
}

/* ------------------------------------------------------------------ */
/* 484: parser fuzzing segéd (seedelt mutátor + osztályozó)            */
/* ------------------------------------------------------------------ */

/** Determinisztikus mutációk: ugyanaz a seed+input mindig ugyanazt adja. */
export function mutateInput(seed: number, input: string,
    rounds = 20): string[] {
  const rnd = seededRng(seed);
  const out: string[] = [];
  const specials = ["\x00", "\n", "\"", "'", "{", "}", "[", "]", "\\",
    "💥", "áéőű", "-1", "999999999999999999", "null", "undefined", "..%2f"];
  for (let r = 0; r < rounds; r++) {
    let s = input;
    const ops = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < ops; k++) {
      const op = Math.floor(rnd() * 6);
      const pos = s.length ? Math.floor(rnd() * s.length) : 0;
      if (op === 0) s = s.slice(0, pos); // csonkítás
      else if (op === 1) // karaktercsere
        s = s.slice(0, pos) +
          String.fromCharCode(32 + Math.floor(rnd() * 95)) + s.slice(pos + 1);
      else if (op === 2) // speciális beszúrás
        s = s.slice(0, pos) +
          (specials[Math.floor(rnd() * specials.length)] ?? "") + s.slice(pos);
      else if (op === 3 && s.length > 1) { // szelet duplikálása
        const end = Math.min(s.length, pos + 1 + Math.floor(rnd() * 8));
        s = s.slice(0, end) + s.slice(pos, end) + s.slice(end);
      } else if (op === 4 && s.length > 1) { // két karakter cseréje
        const j = Math.floor(rnd() * s.length);
        const arr = [...s];
        const tmp = arr[pos] ?? "";
        arr[pos] = arr[j] ?? "";
        arr[j] = tmp;
        s = arr.join("");
      } else s = s + s; // duplázás
    }
    out.push(s);
  }
  return out;
}

export type FuzzOutcome = "ok" | "kezelt-hiba" | "összeomlás" | "időtúllépés";

export function classifyFuzzOutcome(result: {
  threw?: boolean; errorName?: string; timedOut?: boolean;
  exitCode?: number | null;
}): FuzzOutcome {
  if (result.timedOut) return "időtúllépés";
  if (result.exitCode != null && result.exitCode !== 0) return "összeomlás";
  if (!result.threw) return "ok";
  // A parser saját, várt hibája kezelt; minden más összeomlás-gyanús.
  if (result.errorName && /^(SyntaxError|TypeError|RangeError|ParseError|ValidationError)$/
      .test(result.errorName)) return "kezelt-hiba";
  return "összeomlás";
}

/** Seedelt fuzz-kör egy parserfüggvényen; összeomlást nem nyel el csendben. */
export function runFuzzCases(seed: number, corpus: string[],
    parse: (input: string) => unknown, roundsPerInput = 20): {
  total: number; counts: Record<FuzzOutcome, number>;
  crashes: { input: string; errorName: string }[];
} {
  const counts: Record<FuzzOutcome, number> =
    { ok: 0, "kezelt-hiba": 0, "összeomlás": 0, "időtúllépés": 0 };
  const crashes: { input: string; errorName: string }[] = [];
  let total = 0;
  corpus.forEach((input, idx) => {
    for (const mutated of mutateInput(seed + idx, input, roundsPerInput)) {
      total++;
      try {
        parse(mutated);
        counts.ok++;
      } catch (err) {
        const errorName = err instanceof Error ? err.name : "UnknownError";
        const outcome = classifyFuzzOutcome({ threw: true, errorName });
        counts[outcome]++;
        if (outcome === "összeomlás")
          crashes.push({ input: mutated.slice(0, 200), errorName });
      }
    }
  });
  return { total, counts, crashes };
}

/* ------------------------------------------------------------------ */
/* 485: E2E mock szolgáltató válaszépítő                               */
/* ------------------------------------------------------------------ */

export type MockScenario = "ok" | "hiba" | "rate-limit" | "üres" | "tool-call";

export function mockProviderResponse(opts: {
  scenario?: MockScenario; text?: string; model?: string;
  toolName?: string; toolArgs?: Record<string, unknown>;
} = {}): { status: number; mock: true; body: Record<string, unknown> } {
  const scenario = opts.scenario ?? "ok";
  const model = opts.model ?? "mock-modell";
  const id = "mock-" + sha256(scenario + (opts.text ?? "")).slice(0, 12);
  if (scenario === "hiba")
    return { status: 500, mock: true, body: { id, error: {
      type: "mock_error", message: "🎭 mock szolgáltatóhiba (nem valódi)" } } };
  if (scenario === "rate-limit")
    return { status: 429, mock: true, body: { id, error: {
      type: "rate_limit", message: "🎭 mock rate limit", retryAfterSec: 30 } } };
  const message: Record<string, unknown> = scenario === "tool-call"
    ? { role: "assistant", content: null, tool_calls: [{
        id: id + "-tool", type: "function",
        function: { name: opts.toolName ?? "mock_tool",
          arguments: JSON.stringify(opts.toolArgs ?? {}) } }] }
    : { role: "assistant",
        content: scenario === "üres" ? "" : (opts.text ?? "🎭 mock válasz") };
  return { status: 200, mock: true, body: {
    id, object: "chat.completion", model,
    choices: [{ index: 0, message,
      finish_reason: scenario === "tool-call" ? "tool_calls" : "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  } };
}

/* ------------------------------------------------------------------ */
/* 486: szolgáltatói szerződésteszt rögzített válasz ellenőrző         */
/* ------------------------------------------------------------------ */

function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export function checkRecordedResponse(recorded: unknown, spec: {
  requiredPaths: string[];
  types?: Record<string, "string" | "number" | "boolean" | "object" | "array">;
}): { ok: boolean; missing: string[]; typeMismatch: string[] } {
  const missing: string[] = [];
  const typeMismatch: string[] = [];
  for (const path of spec.requiredPaths)
    if (getPath(recorded, path) === undefined) missing.push(path);
  for (const [path, type] of Object.entries(spec.types ?? {})) {
    const v = getPath(recorded, path);
    if (v === undefined) continue;
    const actual = Array.isArray(v) ? "array" : typeof v;
    if (actual !== type) typeMismatch.push(`${path}: várt ${type}, kapott ${actual}`);
  }
  return { ok: missing.length === 0 && typeMismatch.length === 0,
    missing, typeMismatch };
}

/** Alap szerződés chat-completion alakú válaszra. */
export const CHAT_CONTRACT = {
  requiredPaths: ["id", "choices", "choices.0.message.role"],
  types: { id: "string", choices: "array" } as
    Record<string, "string" | "array">,
};

/* ------------------------------------------------------------------ */
/* 487: Telegram mock integrációs segéd (üzenet rögzítő)               */
/* ------------------------------------------------------------------ */

export interface TelegramSent {
  chatId: number; text: string; messageId: number; at: number;
}

export function createTelegramRecorder(now: () => number = () => 0): {
  sent: TelegramSent[];
  sendMessage: (chatId: number, text: string) => TelegramSent;
  assertSentContains: (substr: string) => boolean;
  lastTo: (chatId: number) => TelegramSent | null;
  clear: () => void;
} {
  const sent: TelegramSent[] = [];
  let nextId = 1;
  return {
    sent,
    sendMessage(chatId, text) {
      const msg = { chatId, text: String(text), messageId: nextId++, at: now() };
      sent.push(msg);
      return msg;
    },
    assertSentContains: (substr) => sent.some((m) => m.text.includes(substr)),
    lastTo: (chatId) => [...sent].reverse().find((m) => m.chatId === chatId) ?? null,
    clear: () => { sent.length = 0; },
  };
}

/** Bejövő Telegram update lényegi mezői (hálózat nélkül). */
export function parseTelegramUpdate(update: unknown): {
  chatId: number | null; text: string; command: string | null;
} {
  const msg = (update as { message?: Record<string, unknown> })?.message;
  const chat = msg?.chat as { id?: number } | undefined;
  const text = typeof msg?.text === "string" ? msg.text : "";
  const cmd = /^\/([a-z0-9_]+)/i.exec(text.trim());
  return { chatId: typeof chat?.id === "number" ? chat.id : null,
    text, command: cmd?.[1]?.toLowerCase() ?? null };
}

/* ------------------------------------------------------------------ */
/* 488: migrációs teszt régi DB séma ellenőrző                         */
/* ------------------------------------------------------------------ */

/** Minimálisan elvárt táblák/oszlopok séma-verziónként. */
export const LEGACY_SCHEMAS: Record<number, Record<string, string[]>> = {
  1: { messages: ["id", "role", "text", "ts"],
       settings: ["key", "value"] },
  2: { messages: ["id", "role", "text", "ts", "thread_id"],
       settings: ["key", "value"],
       audit: ["seq", "ts", "actor", "action", "hash"] },
  3: { messages: ["id", "role", "text", "ts", "thread_id"],
       settings: ["key", "value"],
       audit: ["seq", "ts", "actor", "action", "prev_hash", "hash"],
       memories: ["id", "text", "created_at"] },
};
export const CURRENT_SCHEMA_VERSION = 3;

export function checkLegacySchema(
    schema: Record<string, string[]>, fromVersion: number): {
  ok: boolean; missingTables: string[]; missingColumns: string[];
  migrationSteps: string[];
} {
  const expected = LEGACY_SCHEMAS[fromVersion];
  if (!expected)
    return { ok: false, missingTables: [], missingColumns: [],
      migrationSteps: [`ismeretlen régi séma-verzió: ${fromVersion}`] };
  const missingTables = Object.keys(expected)
    .filter((t) => !(t in schema));
  const missingColumns: string[] = [];
  for (const [table, cols] of Object.entries(expected)) {
    const have = new Set(schema[table] ?? []);
    for (const c of cols)
      if (table in schema && !have.has(c)) missingColumns.push(`${table}.${c}`);
  }
  const migrationSteps: string[] = [];
  for (let v = fromVersion; v < CURRENT_SCHEMA_VERSION; v++)
    migrationSteps.push(`migráció v${v} → v${v + 1} (backup előtte kötelező)`);
  if (!migrationSteps.length) migrationSteps.push("már aktuális séma");
  return { ok: missingTables.length === 0 && missingColumns.length === 0,
    missingTables, missingColumns, migrationSteps };
}

/* ------------------------------------------------------------------ */
/* 489: áramszünet-szimuláció döntés OTA/backup közben                 */
/* ------------------------------------------------------------------ */

export type PowerLossPhase = "idle" | "ota-letoltes" | "ota-telepites" |
  "backup-iras" | "backup-ellenorzes";

export function powerLossDecision(input: {
  phase: PowerLossPhase; progressPct?: number;
  hasSnapshot: boolean; checksumOk?: boolean;
}): { action: string; safe: boolean; reasons: string[] } {
  const reasons: string[] = [];
  switch (input.phase) {
    case "idle":
      return { action: "nincs teendő", safe: true,
        reasons: ["nem futott írás, állapot ép"] };
    case "ota-letoltes":
      reasons.push("részleges letöltés eldobható, a futó verzió érintetlen");
      return { action: "letöltés újraindítása", safe: true, reasons };
    case "backup-iras":
      reasons.push("félkész backup érvénytelennek jelölendő, nem használható visszaállításra");
      if (!input.hasSnapshot)
        reasons.push("⚠️ nincs korábbi ép snapshot — új backup azonnal kell");
      return { action: "félkész backup eldobása, új backup",
        safe: input.hasSnapshot, reasons };
    case "backup-ellenorzes":
      return input.checksumOk
        ? { action: "backup épnek tekinthető", safe: true,
            reasons: ["ellenőrzőösszeg egyezik"] }
        : { action: "backup újraellenőrzése", safe: false,
            reasons: ["ellenőrzőösszeg nem igazolt áramszünet után"] };
    case "ota-telepites":
      if (input.hasSnapshot) {
        reasons.push("telepítés félbeszakadt, snapshotból visszaállítható");
        return { action: "visszaállítás snapshotból", safe: true, reasons };
      }
      reasons.push("⛔ telepítés snapshot nélkül szakadt félbe — kézi helyreállítás kell");
      return { action: "kézi helyreállítás", safe: false, reasons };
  }
}

/* ------------------------------------------------------------------ */
/* 490: Pi terhelésteszt terv + eredmény értékelő (élő futás kapu)     */
/* ------------------------------------------------------------------ */

export function piLoadTestPlan(opts: { ramMb?: number } = {}): {
  stages: { name: string; minutes: number; load: string }[];
  limits: { cpuPct: number; memMb: number; tempC: number; latencyMs: number };
  gate: string;
} {
  const ramMb = opts.ramMb ?? 2048; // Pi 4, 2 GB
  return {
    stages: [
      { name: "alapjárat", minutes: 5, load: "csak szolgáltatások" },
      { name: "chat-terhelés", minutes: 15, load: "10 párhuzamos üzenet" },
      { name: "skill-terhelés", minutes: 15, load: "sandbox feladatok sorban" },
      { name: "csúcs", minutes: 10, load: "chat + skill + backup egyszerre" },
      { name: "lehűlés", minutes: 5, load: "terhelés nélkül, hőmérés" },
    ],
    limits: { cpuPct: 90, memMb: Math.floor(ramMb * 0.85),
      tempC: 80, latencyMs: 3000 },
    gate: "élő futás csak Gábor jóváhagyásával indul a Pi-n (kapu)",
  };
}

export interface LoadSample {
  cpuPct: number; memMb: number; tempC: number; latencyMs: number;
}

export function evaluateLoadResult(samples: LoadSample[], opts: {
  liveRunApproved: boolean;
  limits?: { cpuPct: number; memMb: number; tempC: number; latencyMs: number };
}): { verdict: string; breaches: string[]; peaks: LoadSample | null } {
  const limits = opts.limits ?? piLoadTestPlan().limits;
  if (!opts.liveRunApproved)
    return { verdict: "kapu: élő futás jóváhagyásra vár", breaches: [],
      peaks: null };
  if (!samples.length)
    return { verdict: "nincs minta — nem értékelhető", breaches: [],
      peaks: null };
  const peaks: LoadSample = {
    cpuPct: Math.max(...samples.map((s) => s.cpuPct)),
    memMb: Math.max(...samples.map((s) => s.memMb)),
    tempC: Math.max(...samples.map((s) => s.tempC)),
    latencyMs: Math.max(...samples.map((s) => s.latencyMs)),
  };
  const breaches: string[] = [];
  if (peaks.cpuPct > limits.cpuPct)
    breaches.push(`CPU csúcs ${peaks.cpuPct}% > ${limits.cpuPct}%`);
  if (peaks.memMb > limits.memMb)
    breaches.push(`memória csúcs ${peaks.memMb} MB > ${limits.memMb} MB`);
  if (peaks.tempC > limits.tempC)
    breaches.push(`hőmérséklet ${peaks.tempC}°C > ${limits.tempC}°C (throttling-veszély)`);
  if (peaks.latencyMs > limits.latencyMs)
    breaches.push(`válaszidő csúcs ${peaks.latencyMs} ms > ${limits.latencyMs} ms`);
  return { verdict: breaches.length ? "bukott" : "megfelelt",
    breaches, peaks };
}

/* ------------------------------------------------------------------ */
/* 491: 72 órás tartóssági teszt terv + napló értékelő                 */
/* ------------------------------------------------------------------ */

export function soakTestPlan(hours = 72): {
  hours: number; checkpoints: string[]; gate: string;
} {
  return { hours, gate: "élő 72 órás futás csak jóváhagyással (kapu)",
    checkpoints: [
      "óránkénti memória/CPU/hő minta naplózása",
      "6 óránként chat-próbaüzenet és válaszidő",
      "naponta backup + audit-lánc ellenőrzés",
      "hiba és újraindulás minden előfordulásának rögzítése",
      "végén: memóriaszivárgás-trend és hibaarány értékelése",
    ] };
}

export interface SoakEntry {
  tHours: number; memMb: number; errors?: number; restarts?: number;
}

export function evaluateSoakLog(entries: SoakEntry[],
    targetHours = 72): {
  verdict: string; durationHours: number; leakMbPerHour: number;
  totalErrors: number; totalRestarts: number; problems: string[];
} {
  const problems: string[] = [];
  if (entries.length < 2)
    return { verdict: "nincs elég naplóbejegyzés", durationHours: 0,
      leakMbPerHour: 0, totalErrors: 0, totalRestarts: 0,
      problems: ["legalább 2 minta kell"] };
  const sorted = [...entries].sort((a, b) => a.tHours - b.tHours);
  const first = sorted[0] as SoakEntry;
  const last = sorted[sorted.length - 1] as SoakEntry;
  const durationHours = Math.round((last.tHours - first.tHours) * 10) / 10;
  const leakMbPerHour = durationHours > 0
    ? Math.round(((last.memMb - first.memMb) / durationHours) * 100) / 100 : 0;
  const totalErrors = sorted.reduce((s, e) => s + (e.errors ?? 0), 0);
  const totalRestarts = sorted.reduce((s, e) => s + (e.restarts ?? 0), 0);
  if (durationHours < targetHours)
    problems.push(`csak ${durationHours} óra futott a ${targetHours}-ból`);
  if (leakMbPerHour > 1)
    problems.push(`memórianövekedés ${leakMbPerHour} MB/óra (szivárgás-gyanú)`);
  if (totalRestarts > 0) problems.push(`${totalRestarts} újraindulás`);
  if (totalErrors > 10) problems.push(`${totalErrors} hiba a naplóban`);
  return { verdict: problems.length ? "problémás" : "megfelelt",
    durationHours, leakMbPerHour, totalErrors, totalRestarts, problems };
}

/* ------------------------------------------------------------------ */
/* 492: biztonsági regressziós csomag lista + értékelő                 */
/* ------------------------------------------------------------------ */

export const SECURITY_REGRESSION_SUITE: {
  id: string; title: string; category: string;
}[] = [
  { id: "sec-audit-lanc", title: "Audit hash-lánc sértetlenség", category: "audit" },
  { id: "sec-lockdown", title: "LOCKDOWN minden futást megállít", category: "vezérlés" },
  { id: "sec-auth-failclosed", title: "Auth hiba esetén zárt (fail-closed)", category: "auth" },
  { id: "sec-sandbox", title: "Skill sandboxból nem lép ki", category: "sandbox" },
  { id: "sec-vault", title: "Vault titok nem kerül naplóba/chatbe", category: "titok" },
  { id: "sec-injekcio", title: "Külső tartalom nem utasítás (injekció)", category: "injekció" },
  { id: "sec-jovahagyas", title: "Jóváhagyás tartalomhoz kötött", category: "jóváhagyás" },
  { id: "sec-redakcio", title: "Naplóredakció kulcsmintákra", category: "titok" },
  { id: "sec-ssrf", title: "SSRF/belső hálózat tiltása", category: "hálózat" },
  { id: "sec-rollback", title: "Snapshot rollback működik", category: "helyreállítás" },
];

export function evaluateSecuritySuite(
    results: Record<string, "pass" | "fail" | "skip">): {
  ok: boolean; passed: number; failed: string[]; skipped: string[];
  missing: string[];
} {
  const failed: string[] = [], skipped: string[] = [], missing: string[] = [];
  let passed = 0;
  for (const item of SECURITY_REGRESSION_SUITE) {
    const r = results[item.id];
    if (r === "pass") passed++;
    else if (r === "fail") failed.push(item.id);
    else if (r === "skip") skipped.push(item.id);
    else missing.push(item.id);
  }
  // Biztonsági csomagban a skip/missing is bukás: csendben nem zöldülhet.
  return { ok: failed.length === 0 && skipped.length === 0 &&
      missing.length === 0,
    passed, failed, skipped, missing };
}

/* ------------------------------------------------------------------ */
/* 493: akadálymentességi regresszió értékelő                          */
/* ------------------------------------------------------------------ */

export interface A11yViolation {
  rule: string; count: number;
  impact: "critical" | "serious" | "moderate" | "minor";
}

export function a11yRegression(current: A11yViolation[],
    baseline: A11yViolation[]): {
  ok: boolean; newViolations: string[]; worsened: string[];
  improved: string[]; blocking: string[];
} {
  const base = new Map(baseline.map((v) => [v.rule, v]));
  const cur = new Map(current.map((v) => [v.rule, v]));
  const newViolations: string[] = [], worsened: string[] = [],
    improved: string[] = [], blocking: string[] = [];
  for (const v of current) {
    const b = base.get(v.rule);
    if (!b) {
      newViolations.push(v.rule);
      if (v.impact === "critical" || v.impact === "serious")
        blocking.push(`${v.rule} (${v.impact}, új)`);
    } else if (v.count > b.count) {
      worsened.push(`${v.rule}: ${b.count} → ${v.count}`);
      if (v.impact === "critical" || v.impact === "serious")
        blocking.push(`${v.rule} (${v.impact}, romlott)`);
    } else if (v.count < b.count) improved.push(v.rule);
  }
  for (const v of baseline)
    if (!cur.has(v.rule)) improved.push(v.rule);
  return { ok: blocking.length === 0, newViolations, worsened,
    improved, blocking };
}

/* ------------------------------------------------------------------ */
/* 494: 11 nyelv pillanatkép összehasonlító                            */
/* ------------------------------------------------------------------ */

export const LANGS_11 = ["hu", "en", "de", "fr", "es", "it", "pt",
  "nl", "pl", "cs", "sk"];

export function i18nSnapshotCompare(
    snapshots: Record<string, Record<string, string>>,
    reference = "hu"): {
  ok: boolean; referenceKeys: number; missingLanguages: string[];
  perLanguage: Record<string, {
    missing: string[]; extra: string[]; untranslated: string[];
    coveragePct: number;
  }>;
} {
  const ref = snapshots[reference] ?? {};
  const refKeys = Object.keys(ref);
  const missingLanguages = LANGS_11.filter((l) => !(l in snapshots));
  const perLanguage: Record<string, {
    missing: string[]; extra: string[]; untranslated: string[];
    coveragePct: number;
  }> = {};
  for (const lang of LANGS_11) {
    if (lang === reference) continue;
    const snap = snapshots[lang] ?? {};
    const missing = refKeys.filter((k) => !(k in snap) || !snap[k]);
    const extra = Object.keys(snap).filter((k) => !(k in ref));
    const untranslated = refKeys.filter((k) =>
      snap[k] && snap[k] === ref[k] && /[a-záéíóöőúüű]{4,}/i.test(ref[k] ?? ""));
    perLanguage[lang] = { missing, extra, untranslated,
      coveragePct: refKeys.length
        ? Math.round(((refKeys.length - missing.length) / refKeys.length) *
            1000) / 10 : 100 };
  }
  const ok = missingLanguages.length === 0 &&
    Object.values(perLanguage).every((l) => l.missing.length === 0);
  return { ok, referenceKeys: refKeys.length, missingLanguages, perLanguage };
}

/* ------------------------------------------------------------------ */
/* 495: vizuális regresszió eltérés értékelő (hash/küszöb)             */
/* ------------------------------------------------------------------ */

export function visualHash(data: string): string {
  return sha256(String(data ?? ""));
}

export function visualDiff(input: {
  baselineHash: string; currentHash: string;
  diffPct?: number; thresholdPct?: number;
}): { ok: boolean; changed: boolean; verdict: string } {
  const threshold = input.thresholdPct ?? 0.1;
  if (input.baselineHash === input.currentHash)
    return { ok: true, changed: false, verdict: "azonos hash, nincs eltérés" };
  if (input.diffPct === undefined)
    return { ok: false, changed: true,
      verdict: "hash eltér, diff% nélkül nem dönthető el — emberi ellenőrzés" };
  const ok = input.diffPct <= threshold;
  return { ok, changed: true,
    verdict: ok
      ? `eltérés ${input.diffPct}% ≤ ${threshold}% küszöb (zaj)`
      : `eltérés ${input.diffPct}% > ${threshold}% küszöb (vizuális regresszió-gyanú)` };
}

export function evaluateVisualSet(screens: {
  name: string; baselineHash: string; currentHash: string;
  diffPct?: number;
}[], thresholdPct = 0.1): {
  ok: boolean; flagged: string[]; identical: number;
} {
  const flagged: string[] = [];
  let identical = 0;
  for (const s of screens) {
    const r = visualDiff({ ...s, thresholdPct });
    if (!r.changed) identical++;
    else if (!r.ok) flagged.push(`${s.name}: ${r.verdict}`);
  }
  return { ok: flagged.length === 0, flagged, identical };
}

/* ------------------------------------------------------------------ */
/* 496: licenc/függőség ellenőrző                                      */
/* ------------------------------------------------------------------ */

const LICENSE_ALLOW = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause",
  "Apache-2.0", "0BSD", "Unlicense", "CC0-1.0", "BlueOak-1.0.0"]);
const LICENSE_COPYLEFT = /^(A?GPL|LGPL|MPL|EPL|EUPL)/i;

export interface DependencyInfo {
  name: string; version?: string; license?: string;
  vulnerabilities?: { severity: "low" | "moderate" | "high" | "critical" }[];
}

export function checkDependencies(deps: DependencyInfo[]): {
  ok: boolean; copyleft: string[]; unknownLicense: string[];
  incompatible: string[]; vulnCounts: Record<string, number>;
  blockingVulns: string[];
} {
  const copyleft: string[] = [], unknownLicense: string[] = [],
    incompatible: string[] = [], blockingVulns: string[] = [];
  const vulnCounts: Record<string, number> =
    { low: 0, moderate: 0, high: 0, critical: 0 };
  for (const d of deps) {
    const lic = (d.license ?? "").trim();
    if (!lic || lic === "UNKNOWN") unknownLicense.push(d.name);
    else if (LICENSE_COPYLEFT.test(lic)) copyleft.push(`${d.name} (${lic})`);
    else if (!LICENSE_ALLOW.has(lic)) incompatible.push(`${d.name} (${lic})`);
    for (const v of d.vulnerabilities ?? []) {
      vulnCounts[v.severity] = (vulnCounts[v.severity] ?? 0) + 1;
      if (v.severity === "high" || v.severity === "critical")
        blockingVulns.push(`${d.name}: ${v.severity}`);
    }
  }
  return { ok: copyleft.length === 0 && unknownLicense.length === 0 &&
      incompatible.length === 0 && blockingVulns.length === 0,
    copyleft, unknownLicense, incompatible, vulnCounts, blockingVulns };
}

/* ------------------------------------------------------------------ */
/* 497: reprodukálható build ellenőrzőösszeg manifest                  */
/* ------------------------------------------------------------------ */

export interface BuildFile { path: string; content?: string; sha256?: string }

export function buildManifest(files: BuildFile[]): {
  entries: { path: string; sha256: string }[]; manifestHash: string;
} {
  const entries = files.map((f) => ({
    path: f.path.replace(/\\/g, "/"),
    // Sorvég-normalizálás: CRLF/LF különbség ne törje a reprodukálhatóságot.
    sha256: f.sha256 ?? sha256((f.content ?? "").replace(/\r\n/g, "\n")),
  })).sort((a, b) => a.path.localeCompare(b.path));
  const manifestHash = sha256(
    entries.map((e) => `${e.sha256}  ${e.path}`).join("\n"));
  return { entries, manifestHash };
}

export function verifyManifest(
    manifest: { entries: { path: string; sha256: string }[];
      manifestHash: string },
    files: BuildFile[]): {
  ok: boolean; mismatched: string[]; missing: string[]; extra: string[];
} {
  const actual = buildManifest(files);
  const expected = new Map(manifest.entries.map((e) => [e.path, e.sha256]));
  const got = new Map(actual.entries.map((e) => [e.path, e.sha256]));
  const mismatched = [...expected.keys()]
    .filter((p) => got.has(p) && got.get(p) !== expected.get(p));
  const missing = [...expected.keys()].filter((p) => !got.has(p));
  const extra = [...got.keys()].filter((p) => !expected.has(p));
  return { ok: mismatched.length === 0 && missing.length === 0 &&
      extra.length === 0 && actual.manifestHash === manifest.manifestHash,
    mismatched, missing, extra };
}

/* ------------------------------------------------------------------ */
/* 498: flaky karantén szabály döntés                                  */
/* ------------------------------------------------------------------ */

export function flakyDecision(input: {
  test: string;
  history: ("pass" | "fail")[]; // időrendben, utolsó a legfrissebb
  owner?: string; quarantineExpiresAt?: number | null;
  quarantined?: boolean;
}, now = 0): {
  decision: "karantén" | "marad" | "visszaengedés" | "javítás-szükséges";
  flakeRatePct: number; runs: number; reasons: string[];
} {
  const runs = input.history.length;
  const fails = input.history.filter((h) => h === "fail").length;
  const passes = runs - fails;
  const flakeRatePct = runs ? Math.round((fails / runs) * 1000) / 10 : 0;
  const reasons: string[] = [];
  const last20 = input.history.slice(-20);
  if (input.quarantined) {
    if (last20.length >= 20 && last20.every((h) => h === "pass")) {
      reasons.push("utolsó 20 futás mind zöld");
      return { decision: "visszaengedés", flakeRatePct, runs, reasons };
    }
    if (input.quarantineExpiresAt != null &&
        input.quarantineExpiresAt <= now) {
      reasons.push("karantén lejárt, teszt még nem stabil — javítani kell, nem hosszabbítani csendben");
      return { decision: "javítás-szükséges", flakeRatePct, runs, reasons };
    }
    reasons.push("karanténban, még nem bizonyított stabil");
    return { decision: "marad", flakeRatePct, runs, reasons };
  }
  if (runs >= 10 && passes > 0 && fails > 0 && flakeRatePct >= 20) {
    if (!input.owner) reasons.push("⚠️ karanténhoz felelős kell");
    if (input.quarantineExpiresAt == null)
      reasons.push("⚠️ karanténhoz lejárati dátum kell");
    reasons.push(`flaky: ${fails}/${runs} bukás (${flakeRatePct}%)`);
    return { decision: "karantén", flakeRatePct, runs, reasons };
  }
  if (runs > 0 && passes === 0) {
    reasons.push("minden futás bukik — ez nem flaky, hanem törött teszt/kód");
    return { decision: "javítás-szükséges", flakeRatePct, runs, reasons };
  }
  reasons.push(runs < 10 ? "kevés futás a döntéshez" : "stabil");
  return { decision: "marad", flakeRatePct, runs, reasons };
}

/* ------------------------------------------------------------------ */
/* 499: tiszta telepítési kiadási próba ellenőrzőlista értékelő        */
/* ------------------------------------------------------------------ */

export const RELEASE_CHECKLIST: { id: string; title: string }[] = [
  { id: "tiszta-pi", title: "Tiszta Pi/OS kép, előző telepítés nélkül" },
  { id: "telepito-check", title: "Telepítő --check zöld" },
  { id: "setup-wizard", title: "Setup Wizard végigvihető mind a 11 nyelven" },
  { id: "elso-chat", title: "Első chat válaszol (mock vagy valódi kulcs)" },
  { id: "telegram", title: "Telegram összekötés és üzenetváltás" },
  { id: "backup-restore", title: "Backup készítés és visszaállítási próba" },
  { id: "ota", title: "OTA frissítés és rollback próba" },
  { id: "audit-lanc", title: "Audit-lánc ellenőrzése telepítés után" },
  { id: "lockdown", title: "LOCKDOWN és feloldás próbája" },
  { id: "ujraindulas", title: "Újraindulás után minden szolgáltatás feláll" },
  { id: "dokumentacio", title: "Kiadási jegyzet és ismert korlátok kész" },
  { id: "checksum", title: "Build ellenőrzőösszeg közzétéve" },
];

export function releaseChecklistEval(checks: Record<string, boolean>): {
  ok: boolean; done: number; total: number; scorePct: number;
  missing: string[];
} {
  const missing = RELEASE_CHECKLIST
    .filter((c) => !checks[c.id]).map((c) => `${c.id}: ${c.title}`);
  const done = RELEASE_CHECKLIST.length - missing.length;
  return { ok: missing.length === 0, done,
    total: RELEASE_CHECKLIST.length,
    scorePct: Math.round((done / RELEASE_CHECKLIST.length) * 1000) / 10,
    missing };
}

/* ------------------------------------------------------------------ */
/* Javaslatlista 481–499 őszinte státusszal                            */
/* ------------------------------------------------------------------ */

export type ProposalStatus501e = "implemented" | "partial" | "planned";
export interface Proposal501e {
  id: number; title: string; status: ProposalStatus501e; note: string;
}

// Őszinte: a tiszta mag és a tesztek élnek, az élő bekötés (CI workflow,
// Pi-futás, hálózati Telegram, valódi képernyőképek) még hiányzik.
export const PROPOSALS_501E: Proposal501e[] = [
  { id: 481, title: "CI-mátrix ARM64-re", status: "partial",
    note: "tervgenerátor kész, workflow fájl nincs módosítva, ARM64 futás nem igazolt" },
  { id: 482, title: "Kritikus modulok lefedettségi küszöbe", status: "partial",
    note: "küszöb-értékelő kész, CI-ba kötés és valódi lefedettségmérés hiányzik" },
  { id: 483, title: "Audit hash-lánc tulajdonságalapú tesztje", status: "partial",
    note: "seedelt láncgenerátor+ellenőrző kész, élő auditnaplóra futtatás hiányzik" },
  { id: 484, title: "Parser-fuzzing", status: "partial",
    note: "determinisztikus mutátor+osztályozó kész, éles parserre ütemezett futás hiányzik" },
  { id: 485, title: "E2E tesztek mock szolgáltatókkal", status: "partial",
    note: "mock válaszépítő kész, teljes E2E folyamat bekötése hiányzik" },
  { id: 486, title: "Szolgáltatói szerződéstesztek rögzített válaszokkal",
    status: "partial",
    note: "rögzítettválasz-ellenőrző kész, valódi rögzítések gyűjtése hiányzik" },
  { id: 487, title: "Telegram mock integrációs teszt", status: "partial",
    note: "üzenetrögzítő mock kész, hálózati Telegram teszt nincs" },
  { id: 488, title: "Migrációs tesztek régi adatbázisokkal", status: "partial",
    note: "régi séma ellenőrző+migrációs terv kész, valódi régi DB-ken futtatás hiányzik" },
  { id: 489, title: "Áramszünet-szimuláció OTA és backup közben",
    status: "partial",
    note: "döntési logika kész, valódi áramelvételes próba nem történt" },
  { id: 490, title: "Terhelésteszt Pi 2 GB-on", status: "partial",
    note: "terv+értékelő kész, élő futás jóváhagyási kapu mögött, nem futott" },
  { id: 491, title: "72 órás tartóssági teszt", status: "partial",
    note: "terv+naplóértékelő kész, élő 72 órás futás nem történt" },
  { id: 492, title: "Biztonsági regressziós csomag", status: "partial",
    note: "csomaglista+értékelő kész, minden tétel élő bekötése hiányzik" },
  { id: 493, title: "Akadálymentességi regresszió", status: "partial",
    note: "regresszió-értékelő kész, böngészős a11y mérés bekötése hiányzik" },
  { id: 494, title: "11 nyelv felületi pillanatképe", status: "partial",
    note: "pillanatkép-összehasonlító kész, felületi képek készítése hiányzik" },
  { id: 495, title: "Vizuális regresszió kulcsképernyőkre", status: "partial",
    note: "hash/küszöb értékelő kész, képernyőkép-készítés és diff% mérés hiányzik" },
  { id: 496, title: "Licenc- és függőségellenőrzés", status: "partial",
    note: "ellenőrző kész, lockfile-ból automatikus gyűjtés hiányzik" },
  { id: 497, title: "Reprodukálható build és ellenőrzőösszeg",
    status: "partial",
    note: "manifest+ellenőrzés kész, kiadási folyamatba kötés hiányzik" },
  { id: 498, title: "Flaky tesztek karanténszabálya", status: "partial",
    note: "karantén-döntés kész, CI történet automatikus gyűjtése hiányzik" },
  { id: 499, title: "Tiszta telepítési kiadási próba", status: "partial",
    note: "ellenőrzőlista-értékelő kész, valódi tiszta telepítési próba nem futott" },
];

export function proposals501eSummary(): Record<ProposalStatus501e, number> {
  const out: Record<ProposalStatus501e, number> =
    { implemented: 0, partial: 0, planned: 0 };
  for (const p of PROPOSALS_501E) out[p.status]++;
  return out;
}

/* ------------------------------------------------------------------ */
/* Magyar parancsok                                                    */
/* ------------------------------------------------------------------ */

export interface Round501eContext {
  now?: number;
  coverage?: ModuleCoverage[];
  dependencies?: DependencyInfo[];
  releaseChecks?: Record<string, boolean>;
  securityResults?: Record<string, "pass" | "fail" | "skip">;
  soakEntries?: SoakEntry[];
  loadSamples?: LoadSample[];
  liveRunApproved?: boolean;
  i18nSnapshots?: Record<string, Record<string, string>>;
  schema?: Record<string, string[]>;
  schemaVersion?: number;
}

export function handleRound501e(text: string,
    ctx: Round501eContext = {}): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const norm = normalizeHu501e(raw);
  const now = ctx.now ?? Date.now();

  if (/^ci matrix\b/.test(norm) || /^ci-matrix\b/.test(norm)) {
    const plan = ciMatrixPlan();
    return [`CI mátrix terv (481) — ${plan.jobs.length} job:`,
      ...plan.jobs.map((j) => `- ${j.name}: ${j.os} (${j.arch}), Node ${j.node}`),
      `⚠️ ${plan.note}`].join("\n");
  }

  const covCmd = /^lefedettseg\s+(.+)$/.exec(norm);
  if (covCmd || /^lefedettseg$/.test(norm)) {
    let modules = ctx.coverage;
    if (covCmd?.[1]) {
      // „lefedettség audit 95 auth 88” név+szám párok.
      const tokens = covCmd[1].split(/\s+/);
      const parsed: ModuleCoverage[] = [];
      for (let i = 0; i + 1 < tokens.length; i += 2) {
        const pct = Number((tokens[i + 1] ?? "").replace(",", ".")
          .replace("%", ""));
        if (tokens[i] && Number.isFinite(pct))
          parsed.push({ name: tokens[i] as string, linesPct: pct });
      }
      if (parsed.length) modules = parsed;
    }
    if (!modules?.length)
      return "Lefedettség (482): add meg így: „lefedettség audit 95 auth 88 vault 92” " +
        "(kritikus modul küszöb 90%, többi 80%).";
    const r = coverageGate(modules);
    return [`Lefedettség (482): átlag ${r.averagePct}% — ${r.ok ? "✅ küszöb felett" : "⛔ küszöb alatt"}.`,
      ...r.failures.map((f) =>
        `- ⛔ ${f.name}: ${f.linesPct}% < ${f.thresholdPct}%`),
      ...r.warnings.map((w) => `- ⚠️ ${w}`)].join("\n");
  }

  const auditCmd = /^audit lanc (?:teszt|ellenorzes)(?:\s+(\d+))?(?:\s+(\d+))?/
    .exec(norm);
  if (auditCmd) {
    const seed = Number(auditCmd[1] ?? 42);
    const count = Math.min(Number(auditCmd[2] ?? 50), 10_000);
    const chain = generateAuditChain(seed, count);
    const v = verifyAuditChain(chain);
    return `Audit lánc teszt (483): seed ${seed}, ${count} bejegyzés — ` +
      (v.ok ? `✅ ép (${v.reason}).` : `⛔ törött: ${v.reason}.`);
  }

  const fuzzCmd = /^fuzz(?:ing)?(?:\s+(\d+))?\s*:?\s*(.*)$/.exec(norm);
  if (fuzzCmd && (fuzzCmd[2] || fuzzCmd[1])) {
    const seed = Number(fuzzCmd[1] ?? 1);
    const corpus = [fuzzCmd[2] || "{\"parancs\":\"backup\"}"];
    const r = runFuzzCases(seed, corpus, (s) => JSON.parse(s), 50);
    return [`Parser fuzzing (484): seed ${seed}, ${r.total} eset.`,
      `- ok: ${r.counts.ok}, kezelt hiba: ${r.counts["kezelt-hiba"]}, ` +
      `összeomlás: ${r.counts["összeomlás"]}`,
      ...(r.crashes.length
        ? [`⛔ összeomlás: ${r.crashes[0]?.errorName}`] : [])].join("\n");
  }

  const mockCmd = /^mock valasz(?:\s+(ok|hiba|rate-limit|ures|tool-call))?/
    .exec(norm);
  if (mockCmd) {
    const map: Record<string, MockScenario> = { ok: "ok", hiba: "hiba",
      "rate-limit": "rate-limit", ures: "üres", "tool-call": "tool-call" };
    const r = mockProviderResponse(
      { scenario: map[mockCmd[1] ?? "ok"] ?? "ok" });
    return `Mock szolgáltató válasz (485, 🎭 jelölt mock): HTTP ${r.status}\n` +
      JSON.stringify(r.body, null, 2);
  }

  if (/^telegram mock\b/.test(norm)) {
    const rec = createTelegramRecorder(() => now);
    rec.sendMessage(1, "🎭 mock próbaüzenet");
    return `Telegram mock (487): rögzítve ${rec.sent.length} üzenet, ` +
      `utolsó: „${rec.lastTo(1)?.text}”. Hálózati küldés nem történt.`;
  }

  if (/^migracio ellenorzes\b/.test(norm)) {
    if (!ctx.schema)
      return "Migráció ellenőrzés (488): nincs séma bemenet (ctx.schema üres). " +
        `Ismert régi verziók: ${Object.keys(LEGACY_SCHEMAS).join(", ")}, ` +
        `aktuális: v${CURRENT_SCHEMA_VERSION}.`;
    const r = checkLegacySchema(ctx.schema, ctx.schemaVersion ?? 1);
    return [`Migráció ellenőrzés (488): ${r.ok ? "✅ séma rendben" : "⛔ hiányos séma"}.`,
      ...(r.missingTables.length
        ? [`- hiányzó tábla: ${r.missingTables.join(", ")}`] : []),
      ...(r.missingColumns.length
        ? [`- hiányzó oszlop: ${r.missingColumns.join(", ")}`] : []),
      ...r.migrationSteps.map((s) => `- ${s}`)].join("\n");
  }

  const powerCmd = /^aramszunet\s+(idle|ota-letoltes|ota-telepites|backup-iras|backup-ellenorzes)(?:\s+(snapshot|nincs-snapshot))?/
    .exec(norm);
  if (powerCmd) {
    const r = powerLossDecision({
      phase: powerCmd[1] as PowerLossPhase,
      hasSnapshot: powerCmd[2] === "snapshot",
    });
    return [`Áramszünet-döntés (489, ${powerCmd[1]}): ${r.action} ` +
      `${r.safe ? "✅ biztonságos" : "⛔ nem biztonságos"}.`,
      ...r.reasons.map((x) => `- ${x}`)].join("\n");
  }
  if (/^aramszunet\b/.test(norm))
    return "Áramszünet (489): „áramszünet ota-telepites snapshot” vagy " +
      "„áramszünet backup-iras nincs-snapshot” formában add meg.";

  if (/^terhelesteszt\b/.test(norm)) {
    if (ctx.loadSamples?.length) {
      const r = evaluateLoadResult(ctx.loadSamples,
        { liveRunApproved: ctx.liveRunApproved === true });
      return [`Terhelésteszt értékelés (490): ${r.verdict}.`,
        ...r.breaches.map((b) => `- ⛔ ${b}`)].join("\n");
    }
    const plan = piLoadTestPlan();
    return [`Pi terhelésteszt terv (490):`,
      ...plan.stages.map((s) => `- ${s.name}: ${s.minutes} perc (${s.load})`),
      `Korlátok: CPU ≤${plan.limits.cpuPct}%, memória ≤${plan.limits.memMb} MB, ` +
      `hő ≤${plan.limits.tempC}°C, válaszidő ≤${plan.limits.latencyMs} ms.`,
      `⚠️ ${plan.gate}.`].join("\n");
  }

  if (/^(tartossagi|72 oras|soak)\b/.test(norm)) {
    if (ctx.soakEntries?.length) {
      const r = evaluateSoakLog(ctx.soakEntries);
      return [`Tartóssági napló (491): ${r.verdict}, ${r.durationHours} óra, ` +
        `memóriatrend ${r.leakMbPerHour} MB/óra, ${r.totalErrors} hiba, ` +
        `${r.totalRestarts} újraindulás.`,
        ...r.problems.map((p) => `- ⚠️ ${p}`)].join("\n");
    }
    const plan = soakTestPlan();
    return [`72 órás tartóssági teszt terv (491):`,
      ...plan.checkpoints.map((c) => `- ${c}`),
      `⚠️ ${plan.gate}.`].join("\n");
  }

  if (/^biztonsagi regresszio\b/.test(norm)) {
    if (ctx.securityResults) {
      const r = evaluateSecuritySuite(ctx.securityResults);
      return [`Biztonsági regresszió (492): ${r.passed}/${SECURITY_REGRESSION_SUITE.length} zöld` +
        `${r.ok ? " ✅" : " ⛔"}.`,
        ...(r.failed.length ? [`- bukott: ${r.failed.join(", ")}`] : []),
        ...(r.skipped.length ? [`- kihagyott (bukásnak számít): ${r.skipped.join(", ")}`] : []),
        ...(r.missing.length ? [`- nem futott: ${r.missing.join(", ")}`] : [])]
        .join("\n");
    }
    return [`Biztonsági regressziós csomag (492):`,
      ...SECURITY_REGRESSION_SUITE.map((s) => `- ${s.id}: ${s.title}`)]
      .join("\n");
  }

  if (/^akadalymentesseg\b/.test(norm))
    return "Akadálymentességi regresszió (493): értékelő kész " +
      "(új/romló critical-serious szabály blokkol), böngészős mérés " +
      "bekötése még hiányzik — élő eredményt nem állítok.";

  if (/^(nyelvi pillanatkep|11 nyelv)\b/.test(norm)) {
    if (!ctx.i18nSnapshots)
      return `11 nyelv pillanatkép (494): nyelvek: ${LANGS_11.join(", ")}. ` +
        "Nincs pillanatkép bemenet (ctx.i18nSnapshots üres).";
    const r = i18nSnapshotCompare(ctx.i18nSnapshots);
    return [`11 nyelv pillanatkép (494): ${r.ok ? "✅ teljes" : "⛔ hiányos"} ` +
      `(referencia ${r.referenceKeys} kulcs).`,
      ...(r.missingLanguages.length
        ? [`- hiányzó nyelv: ${r.missingLanguages.join(", ")}`] : []),
      ...Object.entries(r.perLanguage)
        .filter(([, l]) => l.missing.length)
        .map(([lang, l]) =>
          `- ${lang}: ${l.coveragePct}%, hiányzó: ${l.missing.join(", ")}`)]
      .join("\n");
  }

  if (/^vizualis regresszio\b/.test(norm))
    return "Vizuális regresszió (495): hash/küszöb értékelő kész " +
      "(alapküszöb 0,1% diff), képernyőkép-készítés bekötése hiányzik.";

  if (/^licenc ellenorzes\b/.test(norm)) {
    if (!ctx.dependencies?.length)
      return "Licenc ellenőrzés (496): nincs függőség bemenet " +
        "(ctx.dependencies üres). MIT-kompatibilis allowlist + copyleft jelzés él.";
    const r = checkDependencies(ctx.dependencies);
    return [`Licenc/függőség (496): ${r.ok ? "✅ rendben" : "⛔ probléma"}.`,
      ...(r.copyleft.length ? [`- copyleft: ${r.copyleft.join(", ")}`] : []),
      ...(r.unknownLicense.length
        ? [`- ismeretlen licenc: ${r.unknownLicense.join(", ")}`] : []),
      ...(r.incompatible.length
        ? [`- nem allowlist: ${r.incompatible.join(", ")}`] : []),
      ...(r.blockingVulns.length
        ? [`- blokkoló sebezhetőség: ${r.blockingVulns.join(", ")}`] : [])]
      .join("\n");
  }

  if (/^build manifest\b/.test(norm))
    return "Reprodukálható build manifest (497): rendezett SHA-256 lista + " +
      "manifest-hash kész, sorvég-normalizálással; kiadási folyamatba " +
      "kötése még hiányzik.";

  const flakyCmd = /^flaky\s+(\d+)\s+(\d+)(?:\s+(\S+))?/.exec(norm);
  if (flakyCmd) {
    const passes = Number(flakyCmd[1]);
    const fails = Number(flakyCmd[2]);
    const history: ("pass" | "fail")[] = [
      ...Array.from({ length: passes }, () => "pass" as const),
      ...Array.from({ length: fails }, () => "fail" as const),
    ];
    const r = flakyDecision({ test: flakyCmd[3] ?? "teszt", history }, now);
    return [`Flaky döntés (498): ${r.decision} ` +
      `(${fails}/${r.runs} bukás, ${r.flakeRatePct}%).`,
      ...r.reasons.map((x) => `- ${x}`)].join("\n");
  }
  if (/^flaky\b/.test(norm))
    return "Flaky (498): „flaky <zöld futás> <bukott futás> [tesztnév]”, " +
      "pl. „flaky 14 6 backup-teszt”.";

  if (/^kiadasi proba\b/.test(norm)) {
    if (ctx.releaseChecks) {
      const r = releaseChecklistEval(ctx.releaseChecks);
      return [`Kiadási próba (499): ${r.done}/${r.total} kész ` +
        `(${r.scorePct}%)${r.ok ? " ✅ mehet" : " ⛔ nem mehet"}.`,
        ...r.missing.map((m) => `- hiányzik: ${m}`)].join("\n");
    }
    return [`Tiszta telepítési kiadási próba (499) ellenőrzőlista:`,
      ...RELEASE_CHECKLIST.map((c) => `- ${c.id}: ${c.title}`),
      "Élő próba még nem futott — ez csak a lista és az értékelő."].join("\n");
  }

  if (/^(javaslatok 481|481-499|501e)( lista| allapot)?$/.test(norm)) {
    const s = proposals501eSummary();
    return `481–499 javaslatok: ${s.implemented} megvalósítva, ` +
      `${s.partial} részben (tiszta mag kész, élő bekötés hiányzik), ` +
      `${s.planned} tervezett (összesen ${PROPOSALS_501E.length}).`;
  }

  return null;
}
