import { test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chat, cfg, VERSION, mcpTools, executeTool, mcpStopAll } from "../server.js";

test("verzió 0.8.1", () => assert.equal(VERSION, "0.8.1"));
test("root alapértelmezés KI", () => assert.equal(cfg.rootAccess, false));
test("kulcs nélkül őszinte hiba", async () => {
  const b = cfg.bedrockKey, g = cfg.geminiKey;
  cfg.bedrockKey = ""; cfg.geminiKey = "";
  await assert.rejects(chat([{ role: "user", text: "szia" }], "bedrock"), /Bedrock/);
  await assert.rejects(chat([{ role: "user", text: "szia" }], "gemini"), /Gemini/);
  cfg.bedrockKey = b; cfg.geminiKey = g;
});
test("MCP eszköz listázás és hívás fixture szerverrel", async () => {
  const fixture = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mcp-")), "fixture.js");
  fs.writeFileSync(fixture, `
    import readline from "node:readline";
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    readline.createInterface({ input: process.stdin }).on("line", (line) => {
      const m = JSON.parse(line);
      if (m.method === "initialize") send({ jsonrpc: "2.0", id: m.id, result: {
        protocolVersion: "2024-11-05", capabilities: { tools: {} },
        serverInfo: { name: "fixture", version: "1" } } });
      else if (m.method === "tools/list") send({ jsonrpc: "2.0", id: m.id, result: { tools: [{
        name: "osszead", description: "Két szám összeadása",
        inputSchema: { type: "object", properties: { a: { type: "number" },
          b: { type: "number" } }, required: ["a", "b"] } }] } });
      else if (m.method === "tools/call") send({ jsonrpc: "2.0", id: m.id, result: {
        content: [{ type: "text", text: String(m.params.arguments.a + m.params.arguments.b) }] } });
    });`);
  cfg.mcpServers = [{ name: "teszt", command: `node ${fixture}` }];
  try {
    const tools = await mcpTools();
    assert.deepEqual(tools.map((t) => t.name), ["teszt__osszead"]);
    assert.equal(await executeTool(tools, "teszt__osszead", { a: 19, b: 23 }), "42");
    assert.match(await executeTool(tools, "nincs__ilyen", {}), /Ismeretlen eszköz/);
  } finally { mcpStopAll(); cfg.mcpServers = []; }
});
