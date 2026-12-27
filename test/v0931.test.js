import { test, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v0931-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.writeFileSync(process.env.NOVASWARM_CONFIG, JSON.stringify({}), { mode: 0o600 });
const srv = await import("../dist/server/index.js");
const p2 = await import("../dist/server/skills/phase2.js");
after(() => { srv.mcpStopAll(); srv.server.close?.(); });

test("verzió 0.9.37", () => assert.equal(srv.VERSION, "0.9.37"));

test("skill menü: leírás, szerkesztés sandboxszal, kikapcsolás, törlés megerősítéssel", async () => {
  const r = await p2.createSkill({ name: "menu-skill", description: "Eredeti leírás",
    trigger: "menu", code: "export default function(){ return 'ok' }",
    testInput: {}, testExpected: "ok" }, "test");
  assert.equal(r.ok, true);
  const d = p2.skillDetail("menu-skill");
  assert.equal(d.description, "Eredeti leírás"); assert.equal(d.enabled, true);
  const bad = await p2.updateSkill("menu-skill",
    { code: "export default function(){ throw new Error('x') }" });
  assert.equal(bad.ok, false);
  assert.match(p2.skillDetail("menu-skill").code, /return 'ok'/);
  const good = await p2.updateSkill("menu-skill",
    { description: "Új magyar leírás: ok választ ad.", trigger: "menu2" });
  assert.equal(good.ok, true);
  assert.equal(good.skill.description, "Új magyar leírás: ok választ ad.");
  assert.equal(p2.setSkillEnabled("menu-skill", false).enabled, false);
  assert.equal(p2.deleteSkill("menu-skill", "rossz").ok, false);
  assert.equal(p2.deleteSkill("menu-skill", "menu-skill").ok, true);
  assert.equal(p2.skillDetail("menu-skill"), null);
});

test("MCP kikapcsolt szerver nem ad eszközt", async () => {
  srv.cfg.mcpServers = [{ name: "ki-mcp", command: "node /nonexistent.mjs",
    approved: true, enabled: false, description: "Kikapcsolt teszt MCP" }];
  const tools = await srv.mcpTools();
  assert.equal(tools.filter((t) => t.name.startsWith("ki-mcp")).length, 0);
  srv.cfg.mcpServers = [];
});
