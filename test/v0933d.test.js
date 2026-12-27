import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// 1693d (D csomag): Claude Code 464 tétel. A modul a szülő integrációs
// lépésében kerül be az index/tsconfig alá; addig a teszt maga fordítja
// le a saját fájlját, hogy önállóan is zöld legyen.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
{
  execFileSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"),
    "server/system/round1693d.ts",
    "--outDir", "dist/server/system",
    "--rootDir", "server/system",
    "--module", "NodeNext", "--moduleResolution", "NodeNext",
    "--target", "ES2022", "--strict", "--skipLibCheck",
    "--types", "node",
  ], { cwd: root, stdio: "inherit" });
}
const {
  CLAUDECODE_FEATURES, CLAUDECODE_GROUPS, claudeCodeFeatureById,
  searchClaudeCodeFeatures, claudeCodeSummary, round1693dSummary,
  SLASH_COMMANDS, findSlashCommand, parseSlashCommand, splitSlashArgs,
  suggestSlashCommands, parseCustomSlashCommand, expandCustomSlashCommand,
  HOOK_EVENTS, isKnownHookEvent, isFunctionHookEvent, evaluateHooks,
  PERMISSION_MODES, parsePermissionRule, evaluatePermission,
  mergeSettings, planSubagentDelegation,
  createTodoList, transitionTodo, todoProgress, planPhaseTransition,
  summarizeDiff, estimateTokens, contextBreakdown, compactionDecision,
  createCheckpoint, restorePlan, validateMcpConfig, parseMcpToolName,
  parseMemoryImports, planMemoryLoad, globMatch1693d, handleRound1693d,
} = await import("../dist/server/system/round1693d.js");

test("regiszter: 464 tétel, egyedi id-k 1..464, 19 csoport", () => {
  assert.equal(CLAUDECODE_FEATURES.length, 464);
  assert.deepEqual(CLAUDECODE_FEATURES.map((f) => f.id),
    Array.from({ length: 464 }, (_, i) => i + 1));
  assert.equal(CLAUDECODE_GROUPS.length, 19);
  for (const f of CLAUDECODE_FEATURES) {
    assert.ok(f.name.length > 0, `név ${f.id}`);
    assert.ok(f.description.length > 0, `leírás ${f.id}`);
    assert.ok(["mcp", "skill"].includes(f.kind));
    assert.ok(["implemented", "implemented-core", "prepared-gated",
      "needs-data"].includes(f.status));
  }
});

test("regiszter: státusz/kind eloszlás és summary egyezik", () => {
  const s = claudeCodeSummary();
  assert.equal(s.total, 464);
  assert.equal(Object.values(s.byStatus).reduce((a, b) => a + b, 0), 464);
  assert.equal(s.byKind.mcp + s.byKind.skill, 464);
  assert.ok(s.byStatus.implemented >= 10);
  assert.ok(s.byStatus["prepared-gated"] > 0);
  assert.ok(s.byStatus["needs-data"] > 0);
  assert.equal(round1693dSummary().total, 464);
  assert.match(round1693dSummary().noteHu, /464/);
});

test("regiszter: keresés és id-lookup", () => {
  assert.ok(claudeCodeFeatureById(347).description.includes("default"));
  assert.equal(claudeCodeFeatureById(9999), null);
  const hooks = searchClaudeCodeFeatures("PreToolUse");
  assert.ok(hooks.some((f) => f.id === 233));
  const gated = searchClaudeCodeFeatures("", { status: "needs-data" });
  assert.ok(gated.every((f) => f.status === "needs-data"));
  assert.ok(searchClaudeCodeFeatures("mcp", { kind: "mcp" }).length > 0);
});

test("slash regiszter: legalább 110 ismert parancs, rejtettek jelölve", () => {
  assert.ok(SLASH_COMMANDS.length >= 110);
  for (const name of ["help", "compact", "model", "diff", "rewind",
    "mcp", "hooks", "plan", "memory", "agents", "btw", "loop"]) {
    assert.ok(findSlashCommand(name), name);
  }
  assert.equal(findSlashCommand("heapdump").hidden, true);
  assert.equal(findSlashCommand("bg").name, "bg");
});

test("slash parser: argumentumok, idézőjelek, névtér, ismeretlen", () => {
  const p = parseSlashCommand('/compact tartsd meg a "fontos döntéseket"');
  assert.equal(p.ok, true);
  assert.equal(p.known, true);
  assert.equal(p.name, "compact");
  assert.deepEqual(p.argsList, ["tartsd", "meg", "a", "fontos döntéseket"]);
  const ns = parseSlashCommand("/myplugin:deploy prod");
  assert.equal(ns.namespace, "myplugin");
  assert.equal(ns.name, "deploy");
  const bad = parseSlashCommand("/compakt");
  assert.equal(bad.known, false);
  assert.ok(bad.suggestions.includes("/compact"));
  assert.equal(parseSlashCommand("compact").ok, false);
  assert.deepEqual(splitSlashArgs("a 'b c' d"), ["a", "b c", "d"]);
  assert.ok(suggestSlashCommands("modl").includes("/model"));
});

test("egyedi slash parancs: frontmatter, $ARGUMENTS, shell kapu", () => {
  const spec = parseCustomSlashCommand("deploy", [
    "---", "description: Telepítés", "allowed-tools: Bash, Read",
    "argument-hint: [környezet]", "---",
    "Telepíts ide: $ARGUMENTS ($1). Állapot: !`git status`",
  ].join("\n"));
  assert.equal(spec.description, "Telepítés");
  assert.deepEqual(spec.allowedTools, ["Bash", "Read"]);
  assert.equal(spec.usesArguments, true);
  assert.deepEqual(spec.shellEmbeds, ["git status"]);
  const out = expandCustomSlashCommand(spec, "prod");
  assert.match(out.prompt, /Telepíts ide: prod \(prod\)/);
  assert.deepEqual(out.gatedShellEmbeds, ["git status"]);
  assert.match(out.noteHu, /kapu/);
});

test("hook motor: blokkolás, matcher, context, rewrite", () => {
  assert.ok(HOOK_EVENTS.length >= 35);
  assert.equal(isKnownHookEvent("PreToolUse"), true);
  assert.equal(isKnownHookEvent("NincsIlyen"), false);
  assert.equal(isFunctionHookEvent("tool.run"), true);
  const rules = [
    { id: "no-push", event: "PreToolUse", matcher: "Bash(git push:*)",
      action: { type: "block", reason: "push csak jóváhagyással" } },
    { id: "ctx", event: "PreToolUse", matcher: "Bash",
      action: { type: "context", additionalContext: "óvatosan" } },
    { id: "rw", event: "PreToolUse", matcher: "Bash(grep:*)",
      action: { type: "rewrite", updatedInput: { command: "rg x" } } },
  ];
  const blocked = evaluateHooks("PreToolUse",
    { toolName: "Bash", command: "git push origin main" }, rules);
  assert.equal(blocked.decision, "block");
  assert.equal(blocked.blockingRule, "no-push");
  assert.equal(blocked.continueSession, false);
  assert.deepEqual(blocked.additionalContext, ["óvatosan"]);
  const rw = evaluateHooks("PreToolUse",
    { toolName: "Bash", command: "grep -r x ." }, rules);
  assert.equal(rw.decision, "none");
  assert.deepEqual(rw.updatedInput, { command: "rg x" });
  const none = evaluateHooks("PostToolUse", { toolName: "Read" }, rules);
  assert.equal(none.decision, "none");
  assert.deepEqual(none.matched, []);
});

test("engedélypolitika: módok és szabályok", () => {
  assert.deepEqual([...PERMISSION_MODES],
    ["default", "acceptEdits", "plan", "bypassPermissions", "dontAsk",
      "auto"]);
  // default: olvasás megy, írás kérdez
  assert.equal(evaluatePermission({ mode: "default", tool: "Read" })
    .decision, "allow");
  assert.equal(evaluatePermission({ mode: "default", tool: "Write" })
    .decision, "ask");
  // acceptEdits
  assert.equal(evaluatePermission({ mode: "acceptEdits", tool: "Edit" })
    .decision, "allow");
  assert.equal(evaluatePermission({ mode: "acceptEdits", tool: "Bash",
    command: "ls" }).decision, "ask");
  // plan: írás tiltva
  assert.equal(evaluatePermission({ mode: "plan", tool: "Write" })
    .decision, "deny");
  assert.equal(evaluatePermission({ mode: "plan", tool: "Grep" })
    .decision, "allow");
  // dontAsk
  assert.equal(evaluatePermission({ mode: "dontAsk", tool: "Write" })
    .decision, "deny");
  // auto osztályozóval és nélküle
  assert.equal(evaluatePermission({ mode: "auto", tool: "Bash",
    classifierVerdict: "deny" }).decision, "deny");
  assert.equal(evaluatePermission({ mode: "auto", tool: "Bash" })
    .decision, "ask");
});

test("engedélypolitika: bypass csak jóváhagyással, deny mindent ver", () => {
  const noApproval = evaluatePermission(
    { mode: "bypassPermissions", tool: "Bash", command: "rm -rf x" });
  assert.equal(noApproval.decision, "ask");
  assert.equal(noApproval.requiresApproval, true);
  assert.equal(evaluatePermission({ mode: "bypassPermissions",
    tool: "Bash", bypassApproved: true }).decision, "allow");
  assert.equal(evaluatePermission({ mode: "bypassPermissions",
    tool: "Bash", bypassApproved: true, disableBypass: true })
    .decision, "ask");
  const denied = evaluatePermission({ mode: "bypassPermissions",
    tool: "Read", path: "~/.ssh/id_rsa", bypassApproved: true,
    rules: { deny: ["Read(~/.ssh/**)"] } });
  assert.equal(denied.decision, "deny");
  const allowed = evaluatePermission({ mode: "default", tool: "Bash",
    command: "git commit -m x",
    rules: { allow: ["Bash(git commit:*)"] } });
  assert.equal(allowed.decision, "allow");
  assert.equal(parsePermissionRule("Bash(git push:*)").pattern,
    "git push:*");
  assert.equal(parsePermissionRule("rossz szabály!!"), null);
});

test("settings egyesítés: prioritás, managed zárolás, union listák", () => {
  const merged = mergeSettings([
    { source: "user", values: { model: "sonnet", theme: "dark",
      permissions: { allow: ["Read"], defaultMode: "default" } } },
    { source: "project", values: { model: "opus",
      permissions: { allow: ["Grep"] } } },
    { source: "local", values: { theme: "light" } },
    { source: "managed", values: {
      permissions: { defaultMode: "plan" },
      disableBypassPermissionsMode: true } },
    { source: "cli", values: { model: "haiku",
      permissions: { defaultMode: "bypassPermissions" } } },
  ]);
  assert.equal(merged.settings.model, "haiku"); // cli > project > user
  assert.equal(merged.settings.theme, "light"); // local > user
  assert.equal(merged.settings.permissions.defaultMode, "plan");
  assert.equal(merged.provenance["permissions.defaultMode"], "managed");
  assert.ok(merged.lockedKeys.includes(
    "permissions.defaultMode"));
  assert.ok(merged.conflicts.some((c) =>
    c.path === "permissions.defaultMode" && c.ignored === "cli"));
  assert.deepEqual(
    [...merged.settings.permissions.allow].sort(), ["Grep", "Read"]);
});

test("subagent terv: Explore csak olvas, korlátok, kapu", () => {
  const explore = planSubagentDelegation({ task: "keresd meg az authot",
    type: "Explore", tools: ["Read", "Write", "Bash"] });
  assert.equal(explore.ok, true);
  assert.deepEqual(explore.allowedTools, ["Read"]);
  assert.deepEqual(explore.removedTools, ["Write", "Bash"]);
  assert.equal(explore.gated, false);
  const general = planSubagentDelegation({ task: "javítsd ki",
    isolation: "worktree", background: true });
  assert.equal(general.gated, true);
  assert.match(general.gateReasonHu, /kapu/);
  const over = planSubagentDelegation({ task: "x", depth: 3, maxDepth: 3,
    running: 8, maxConcurrent: 8 });
  assert.equal(over.ok, false);
  assert.equal(over.errorsHu.length, 2);
});

test("todo állapotgép: egy in_progress, érvénytelen átmenet tiltva", () => {
  let list = createTodoList(["a", "b", "c"]);
  assert.equal(todoProgress(list).percent, 0);
  let r = transitionTodo(list, "todo-1", "completed");
  assert.equal(r.ok, false); // pending -> completed nem mehet
  r = transitionTodo(list, "todo-1", "in_progress");
  assert.equal(r.ok, true);
  list = r.list;
  r = transitionTodo(list, "todo-2", "in_progress");
  assert.equal(r.ok, false); // már van folyamatban lévő
  list = transitionTodo(list, "todo-1", "completed").list;
  list = transitionTodo(list, "todo-2", "cancelled").list;
  const p = todoProgress(list);
  assert.equal(p.completed, 1);
  assert.equal(p.percent, 50); // cancelled nem számít bele
});

test("terv állapotgép: jóváhagyási kapu", () => {
  assert.equal(planPhaseTransition("idle", "enter").phase, "planning");
  const submit = planPhaseTransition("planning", "submit");
  assert.equal(submit.phase, "awaiting-approval");
  assert.equal(submit.gated, true);
  assert.equal(planPhaseTransition("awaiting-approval", "approve").phase,
    "executing");
  assert.equal(planPhaseTransition("idle", "approve").ok, false);
});

test("diff-összefoglaló: fájlok, sorok, kockázatok", () => {
  const diff = [
    "diff --git a/src/a.ts b/src/a.ts",
    "--- a/src/a.ts", "+++ b/src/a.ts",
    "@@ -1,2 +1,3 @@", " context", "-régi", "+új", "+még egy",
    "diff --git a/src/b.ts b/src/b.ts",
    "new file mode 100644", "--- /dev/null", "+++ b/src/b.ts",
    "@@ -0,0 +1 @@", "+hello",
  ].join("\n");
  const s = summarizeDiff(diff);
  assert.equal(s.totalFiles, 2);
  assert.equal(s.additions, 3);
  assert.equal(s.deletions, 1);
  assert.equal(s.hunks, 2);
  assert.equal(s.files[1].status, "added");
  assert.ok(s.risksHu.some((r) => r.includes("teszt")));
  assert.equal(summarizeDiff("").totalFiles, 0);
});

test("kontextus: tokenbecslés, bontás, tömörítési döntés", () => {
  assert.ok(estimateTokens("a".repeat(400)) >= 100);
  assert.equal(estimateTokens(""), 0);
  const b = contextBreakdown({ system: 100, messages: 900 });
  assert.equal(b.total, 1000);
  const no = compactionDecision({ usedTokens: 50_000,
    limitTokens: 200_000 });
  assert.equal(no.shouldCompact, false);
  assert.equal(no.usedPercent, 25);
  const yes = compactionDecision({ usedTokens: 180_000,
    limitTokens: 200_000, instruction: "döntések maradjanak" });
  assert.equal(yes.shouldCompact, true);
  assert.ok(yes.estimatedFreedTokens > 0);
  assert.ok(yes.stepsHu.some((s) => s.includes("PreCompact")));
  const forced = compactionDecision({ usedTokens: 10, force: true });
  assert.equal(forced.shouldCompact, true);
});

test("checkpoint és visszaállítási terv kapuval", () => {
  const ckpt = createCheckpoint({ label: "jó állapot", turn: 5,
    now: 1000, files: [{ path: "a.ts", hash: "h1", size: 10 },
      { path: "b.ts", hash: "h2", size: 20 }] });
  assert.match(ckpt.id, /^ckpt-[0-9a-f]{12}$/);
  const plan = restorePlan({ checkpoint: ckpt, currentFiles: [
    { path: "a.ts", hash: "más", size: 11 },
    { path: "c.ts", hash: "h3", size: 5 }] });
  assert.equal(plan.gated, true);
  assert.deepEqual(plan.changed, ["a.ts"]);
  assert.deepEqual(plan.missingNow, ["b.ts"]);
  assert.deepEqual(plan.addedSince, ["c.ts"]);
  assert.ok(plan.warningsHu.length >= 2);
  const approved = restorePlan({ checkpoint: ckpt, currentFiles: [],
    scope: "conversation", approved: true });
  assert.equal(approved.gated, false);
});

test("MCP validálás: stdio/http, HTTPS, deny lista, titok figyelmeztetés", () => {
  const ok = validateMcpConfig({ mcpServers: {
    helyi: { command: "node", args: ["srv.js"] },
    tavoli: { type: "http", url: "https://example.com/mcp",
      alwaysLoad: true },
  } });
  assert.equal(ok.ok, true);
  assert.equal(ok.servers.length, 2);
  assert.equal(ok.servers[1].alwaysLoad, true);
  const bad = validateMcpConfig({ mcpServers: {
    rossz: { type: "stdio" },
    inseg: { type: "http", url: "http://example.com/mcp" },
    tiltott: { command: "x" },
  } }, { deniedServers: ["tiltott"] });
  assert.equal(bad.ok, false);
  assert.equal(bad.errorsHu.length, 3);
  const secret = validateMcpConfig({ mcpServers: {
    s: { command: "x", env: { API_KEY: "nem-irjuk-ki" } } } });
  assert.equal(secret.ok, true);
  assert.ok(secret.warningsHu.some((w) => w.includes("vault")));
  assert.deepEqual(parseMcpToolName("mcp__github__search"),
    { server: "github", tool: "search" });
  assert.equal(parseMcpToolName("Read"), null);
});

test("memória betöltési terv: rétegek, AGENTS.md módok, kizárás", () => {
  const files = [
    "/managed/CLAUDE.md", "/home/u/.claude/CLAUDE.md",
    "/proj/CLAUDE.md", "/proj/AGENTS.md",
    "/proj/app/AGENTS.md", "/proj/app/sub/CLAUDE.md",
    "/proj/secret/CLAUDE.md",
  ];
  const plan = planMemoryLoad({ cwd: "/proj/app", home: "/home/u",
    managedPath: "/managed/CLAUDE.md", existingFiles: files,
    nestedDirs: ["/proj/app/sub"] });
  const paths = plan.steps.map((s) => s.path);
  assert.deepEqual(paths, [
    "/managed/CLAUDE.md", "/home/u/.claude/CLAUDE.md",
    "/proj/CLAUDE.md", "/proj/app/AGENTS.md", "/proj/app/sub/CLAUDE.md",
  ]);
  assert.equal(plan.steps.at(-1).loadWhen, "on-read");
  assert.ok(plan.skipped.some((s) => s.path === "/proj/AGENTS.md"));
  const managedOnly = planMemoryLoad({ cwd: "/proj/app", home: "/home/u",
    managedPath: "/managed/CLAUDE.md", existingFiles: files,
    mode: "managed-only" });
  assert.deepEqual(managedOnly.steps.map((s) => s.path),
    ["/managed/CLAUDE.md"]);
  assert.deepEqual(parseMemoryImports("lásd @docs/a.md és @x"),
    ["docs/a.md"]);
});

test("glob illesztés", () => {
  assert.equal(globMatch1693d("~/.ssh/**", "~/.ssh/id_rsa"), true);
  assert.equal(globMatch1693d("mcp__*", "mcp__github__x"), true);
  assert.equal(globMatch1693d("src/*.ts", "src/a/b.ts"), false);
});

test("handleRound1693d: magyar parancsok és null", () => {
  assert.match(handleRound1693d("claude code funkciók"), /19|464/);
  assert.match(handleRound1693d("claude code funkciók needs-data"),
    /needs-data/);
  assert.match(handleRound1693d("claude code funkció 347"), /default/);
  assert.match(handleRound1693d("slash parancsok"), /\/compact/);
  assert.match(handleRound1693d("slash parancs /compact most"),
    /compact/);
  assert.match(handleRound1693d("/diff"), /diff/);
  assert.match(handleRound1693d("hook események"), /PreToolUse/);
  assert.match(handleRound1693d("engedély módok"), /bypass/);
  assert.match(handleRound1693d("kontextus tömörítés 180000 200000"),
    /tömörítés|küszöb/);
  assert.match(handleRound1693d("claude code"), /464/);
  assert.equal(handleRound1693d("szia, mi újság?"), null);
  assert.equal(handleRound1693d(""), null);
  assert.equal(handleRound1693d("/ismeretlenparancs"), null);
});
