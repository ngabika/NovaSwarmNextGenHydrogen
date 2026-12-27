import test from "node:test";
import assert from "node:assert/strict";
import {
  OPENCLAW_FEATURES, SLASH_COMMANDS, normalizeChannelMessage, channelStatus,
  parseSlashCommand, planSlashDispatch, decideSessionContext,
  estimateTokens, toolPermissionDecision, planPluginSkillLoad,
  heartbeatDecision, messageScheduleDecision, classifyMediaMessage,
  groupMentionFilter, redactSecrets1693c, formatTrajectoryExport,
  debugGate, openclawSummary, summary1693c, handleRound1693c,
} from "../dist/server/system/round1693c.js";

// OpenClaw integrációs csomag C (0.9.33): 351 funkció regiszter + motorok.
const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);

test("regiszter: pontosan 351 tétel, egyedi id, érvényes kind/status", () => {
  assert.equal(OPENCLAW_FEATURES.length, 351);
  assert.equal(new Set(OPENCLAW_FEATURES.map((f) => f.id)).size, 351);
  assert.deepEqual(OPENCLAW_FEATURES.map((f) => f.sourceNo),
    Array.from({ length: 351 }, (_, i) => i + 1));
  for (const f of OPENCLAW_FEATURES) {
    assert.ok(["mcp", "skill"].includes(f.kind), f.id);
    assert.ok(["implemented", "implemented-core", "prepared-gated",
      "needs-data", "needs-hardware"].includes(f.status), f.id);
    assert.ok(f.name.length > 2 && f.group && f.description.length > 5, f.id);
  }
  const s = openclawSummary();
  assert.equal(s.total, 351);
  assert.equal(Object.values(s.byStatus).reduce((a, b) => a + b, 0), 351);
  assert.equal(s.byKind.mcp + s.byKind.skill, 351);
  assert.equal(Object.keys(s.byGroup).length, 13);
  assert.equal(summary1693c().total, 351);
});

test("csatornák: Telegram/WebChat implemented, többi prepared-gated", () => {
  const byNo = (n) => OPENCLAW_FEATURES.find((f) => f.sourceNo === n);
  assert.equal(byNo(68).status, "implemented"); // Telegram
  assert.equal(byNo(90).status, "implemented"); // WebChat
  for (const n of [67, 69, 70, 72, 73, 76, 77]) // WA/Slack/Discord/Signal/iMsg/Teams/Matrix
    assert.equal(byNo(n).status, "prepared-gated", String(n));
  assert.equal(channelStatus("telegram"), "implemented");
  assert.equal(channelStatus("WhatsApp"), "prepared-gated");
  assert.equal(byNo(100).status, "implemented"); // Bedrock
  assert.equal(byNo(99).status, "implemented"); // Gemini
  assert.equal(byNo(102).status, "implemented"); // Ollama
  assert.equal(byNo(96).status, "prepared-gated"); // Anthropic kulcs kell
  assert.equal(byNo(204).status, "needs-hardware"); // kamera node
});

test("normalizálás: Telegram, Slack, Discord, WhatsApp egységes forma", () => {
  const tg = normalizeChannelMessage({ update_id: 1, message: {
    message_id: 5, date: 1766832000, text: "Szia @novaswarm",
    from: { id: 42, first_name: "Gábor" },
    chat: { id: -100, type: "supergroup" },
    photo: [{ file_id: "a", file_size: 100 }, { file_id: "b", file_size: 900 }],
  }});
  assert.equal(tg.channel, "telegram");
  assert.equal(tg.chatType, "group");
  assert.equal(tg.senderName, "Gábor");
  assert.equal(tg.timestampMs, 1766832000000);
  assert.equal(tg.media[0].kind, "image");
  assert.equal(tg.media[0].sizeBytes, 900); // legnagyobb fotó
  assert.deepEqual(tg.mentions, ["novaswarm"]);
  assert.equal(tg.channelStatus, "implemented");

  const slack = normalizeChannelMessage({ team_id: "T1", event: {
    type: "message", user: "U1", channel: "C1", text: "hello",
    ts: "1766832000.000100", files: [{ mimetype: "application/pdf",
      name: "a.pdf", size: 10 }] } });
  assert.equal(slack.channel, "slack");
  assert.equal(slack.channelStatus, "prepared-gated");
  assert.equal(slack.media[0].kind, "document");

  const discord = normalizeChannelMessage({ guild_id: "g", channel_id: "c",
    id: "m1", content: "yo", author: { id: "u", username: "x", bot: true },
    attachments: [{ content_type: "audio/ogg", filename: "v.ogg" }] });
  assert.equal(discord.channel, "discord");
  assert.equal(discord.chatType, "channel");
  assert.equal(discord.isBot, true);
  assert.equal(discord.media[0].kind, "voice");

  const wa = normalizeChannelMessage({ key: { remoteJid: "3630@s.whatsapp.net",
    id: "w1" }, message: undefined, body: "szia" });
  assert.equal(wa.channel, "whatsapp");
  assert.equal(wa.channelStatus, "prepared-gated");

  const junk = normalizeChannelMessage(null);
  assert.equal(junk.channel, "unknown");
  assert.equal(junk.text, "");
  assert.doesNotThrow(() => normalizeChannelMessage("x"));
  assert.doesNotThrow(() => normalizeChannelMessage([1, 2]));
});

test("slash parser + dispatch terv", () => {
  const p = parseSlashCommand("/think high");
  assert.equal(p.isCommand, true);
  assert.equal(p.canonical, "think");
  assert.deepEqual(p.args, ["high"]);
  assert.equal(p.valid, true);
  assert.equal(parseSlashCommand("/think ultra").valid, false);
  assert.equal(parseSlashCommand("szia /help").isCommand, false);
  assert.equal(parseSlashCommand("/whoami").canonical, "status");
  assert.equal(parseSlashCommand("/steer").valid, false);

  const owner = planSlashDispatch(parseSlashCommand("/restart"),
    { isOwner: true });
  assert.equal(owner.action, "execute");
  const guest = planSlashDispatch(parseSlashCommand("/restart"),
    { isOwner: false });
  assert.equal(guest.action, "deny");
  assert.equal(planSlashDispatch(parseSlashCommand("/debug show"),
    { isOwner: false }).action, "deny");
  assert.equal(planSlashDispatch(parseSlashCommand("/nemletezik"),
    { isOwner: true }).action, "unknown");
  assert.equal(planSlashDispatch(parseSlashCommand("/think ultra"),
    { isOwner: true }).action, "invalid");
  const other = planSlashDispatch(parseSlashCommand("/help@masikbot"),
    { isOwner: true, botUsername: "novaswarm" });
  assert.equal(other.action, "deny");
  const dock = planSlashDispatch(parseSlashCommand("/dock-slack"),
    { isOwner: true });
  assert.equal(dock.action, "ask-approval");
  assert.equal(dock.target, "slack");
  assert.ok(SLASH_COMMANDS.length >= 20);
});

test("session/kontextus döntés", () => {
  const dm = decideSessionContext({ channel: "telegram", chatType: "dm",
    senderId: "42", historyChars: 4000 });
  assert.equal(dm.sessionKey, "agent:main:telegram:dm:42");
  assert.equal(dm.action, "reuse");
  const grp = decideSessionContext({ channel: "telegram", chatType: "group",
    chatId: "-100", senderId: "42" });
  assert.equal(grp.sessionKey, "agent:main:telegram:group:-100");
  const big = decideSessionContext({ historyChars: 4_000_000,
    contextLimitTokens: 100_000 });
  assert.equal(big.action, "compact-then-reuse");
  assert.equal(big.flushMemoryBeforeCompact, true);
  assert.equal(decideSessionContext({ command: "/new" }).action, "new");
  assert.equal(decideSessionContext({ command: "fork" }).action, "fork");
  assert.equal(decideSessionContext({ idleMinutes: 90,
    idleResetMinutes: 60 }).action, "new");
  assert.equal(estimateTokens("12345678"), 2);
});

test("tool-engedélyezési politika allow/ask/deny", () => {
  assert.equal(toolPermissionDecision("read",
    { profile: "coding" }).decision, "allow");
  assert.equal(toolPermissionDecision("exec",
    { profile: "coding" }).decision, "ask");
  assert.equal(toolPermissionDecision("exec",
    { profile: "full", elevated: "full", isOwner: true }).decision, "allow");
  assert.equal(toolPermissionDecision("exec",
    { profile: "full", elevated: "full", isOwner: false }).decision, "ask");
  assert.equal(toolPermissionDecision("read",
    { profile: "full", deny: ["group:fs"] }).decision, "deny");
  assert.equal(toolPermissionDecision("browser",
    { profile: "minimal" }).decision, "deny");
  assert.equal(toolPermissionDecision("message",
    { profile: "messaging" }).decision, "ask");
  assert.equal(toolPermissionDecision("memory_search",
    { profile: "minimal" }).decision, "allow");
});

test("plugin/skill betöltési terv kockázattal", () => {
  const safe = planPluginSkillLoad({ name: "weather", kind: "skill",
    source: "bundled", permissions: ["network"] });
  assert.equal(safe.decision, "load");
  assert.equal(safe.riskLevel, "alacsony");
  const risky = planPluginSkillLoad({ name: "x", kind: "plugin",
    source: "clawhub", permissions: ["exec", "secrets"],
    registersChannel: true, scanned: false });
  assert.equal(risky.decision, "block");
  assert.equal(risky.sandboxRequired, true);
  assert.ok(risky.riskScore >= 75);
  const mid = planPluginSkillLoad({ name: "y", kind: "mcp",
    source: "workspace", permissions: ["exec"] });
  assert.equal(mid.decision, "ask-owner");
  assert.equal(mid.sandboxRequired, true);
});

test("heartbeat és üzenet-ütemezés döntés", () => {
  assert.equal(heartbeatDecision({ nowMs: NOW, hourOfDay: 12,
    hasFindings: false }).action, "silent-ok");
  assert.equal(heartbeatDecision({ nowMs: NOW, hourOfDay: 12,
    hasFindings: true }).action, "send-now");
  assert.equal(heartbeatDecision({ nowMs: NOW, hourOfDay: 3,
    activeStartHour: 7, activeEndHour: 23,
    hasFindings: true }).action, "defer");
  assert.equal(heartbeatDecision({ nowMs: NOW, hourOfDay: 12,
    lastHeartbeatMs: NOW - 60_000, hasFindings: true }).action, "defer");
  assert.equal(messageScheduleDecision({ nowMs: NOW,
    channel: "telegram" }).action, "send-now");
  assert.equal(messageScheduleDecision({ nowMs: NOW,
    channel: "slack" }).action, "defer"); // prepared-gated
  assert.equal(messageScheduleDecision({ nowMs: NOW,
    expiresAtMs: NOW - 1 }).action, "drop");
  assert.equal(messageScheduleDecision({ nowMs: NOW,
    quietHours: true, priority: "low" }).action, "defer");
  assert.equal(messageScheduleDecision({ nowMs: NOW,
    quietHours: true, priority: "high" }).action, "send-now");
});

test("média típusfelismerés", () => {
  assert.equal(classifyMediaMessage({ mimeType: "image/png" }).kind, "image");
  assert.equal(classifyMediaMessage({ mimeType: "audio/ogg" }).kind, "voice");
  assert.equal(classifyMediaMessage({ mimeType: "audio/mpeg" }).kind, "audio");
  assert.equal(classifyMediaMessage({ fileName: "jelentes.PDF" }).kind,
    "document");
  assert.equal(classifyMediaMessage({ fileName: "clip.mp4" }).kind, "video");
  assert.equal(classifyMediaMessage({ hasLocation: true }).kind, "location");
  assert.equal(classifyMediaMessage({ fileName: "x.xyz" }).kind, "unknown");
  assert.equal(classifyMediaMessage({ fileName: "x.xyz" })
    .needsDownloadGate, true);
  assert.equal(classifyMediaMessage({ mimeType: "video/mp4",
    sizeBytes: 50 * 1024 * 1024 }).needsDownloadGate, true);
});

test("csoport említés-szűrő", () => {
  assert.equal(groupMentionFilter({ text: "szia mindenki",
    chatType: "group" }).respond, false);
  assert.equal(groupMentionFilter({ text: "@novaswarm segíts",
    chatType: "group" }).respond, true);
  assert.equal(groupMentionFilter({ text: "bármi", chatType: "group",
    mode: "always" }).respond, true);
  assert.equal(groupMentionFilter({ text: "bármi",
    chatType: "dm" }).respond, true);
  assert.equal(groupMentionFilter({ text: "@novaswarm", chatType: "group",
    senderId: "99", allowFrom: ["42"] }).respond, false);
  assert.equal(groupMentionFilter({ text: "folytatás", chatType: "group",
    isReplyToBot: true }).respond, true);
});

test("trajectory export titokredaktálással", () => {
  const r = formatTrajectoryExport([
    { role: "user", channel: "telegram", text: "token=abc123456789 legyen" },
    { role: "assistant", text: "Bearer abcdefgh12345678 és sk-1234567890abcdef" },
    { role: "tool", tool: "exec", text: "rendben" },
  ]);
  assert.equal(r.lines, 3);
  assert.ok(r.redactedCount >= 3);
  assert.ok(!r.jsonl.includes("abc123456789"));
  assert.ok(!r.jsonl.includes("sk-1234567890abcdef"));
  assert.ok(r.jsonl.includes("[REDAKTÁLVA]"));
  for (const line of r.jsonl.trim().split("\n")) JSON.parse(line);
  assert.equal(formatTrajectoryExport([]).lines, 0);
  const bot = redactSecrets1693c("bot: 123456789:AAEabcdefghijklmnopqrstuvwxyz1234567");
  assert.ok(!bot.text.includes("AAEabcdef"));
});

test("debug owner-only kapu", () => {
  assert.equal(debugGate({ isOwner: true, debugEnabled: true,
    command: "show" }).allowed, true);
  assert.equal(debugGate({ isOwner: false, debugEnabled: true,
    command: "show" }).allowed, false);
  assert.equal(debugGate({ isOwner: true, debugEnabled: false,
    command: "show" }).allowed, false);
  assert.equal(debugGate({ isOwner: true, debugEnabled: true,
    command: "set", path: "gateway.token" }).allowed, false);
  assert.equal(debugGate({ isOwner: true, debugEnabled: true,
    command: "set", path: "agents.defaults.model" }).writesToDisk, false);
});

test("magyar parancsok, különben null", () => {
  const f = handleRound1693c("openclaw funkciók");
  assert.ok(f.includes("351"));
  assert.ok(f.includes("prepared-gated"));
  assert.ok(handleRound1693c("csatornák").includes("Telegram"));
  assert.ok(handleRound1693c("openclaw csatornák").includes("WhatsApp"));
  assert.ok(handleRound1693c("openclaw szolgáltatók").includes("Bedrock"));
  assert.ok(handleRound1693c("openclaw parancsok").includes("/compact"));
  assert.ok(handleRound1693c("openclaw keresés heartbeat")
    .includes("Heartbeat"));
  assert.equal(handleRound1693c("szia, hogy vagy?"), null);
  assert.equal(handleRound1693c(""), null);
  assert.equal(handleRound1693c("időjárás holnap"), null);
});
