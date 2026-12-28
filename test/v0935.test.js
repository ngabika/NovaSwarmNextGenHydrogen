// 0.9.38: 200 körös éles teszt két hibájának regressziós tesztje.
// 1) számológép skill ezres tagolással adja az eredményt (10 000).
// 2) „fordítsd meg alma” szövegfordítás, nem üzenetfordítás-gated válasz.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0935-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend");
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const srv = await import("../dist/server/index.js");
const p2 = await import("../dist/server/skills/phase2.js");
const r500c = await import("../dist/server/system/round500c.js");

test("verzió 0.9.39", () => assert.equal(srv.VERSION, "0.9.39"));

test("számológép skill: ezres tagolás", () => {
  const tpl = p2.SKILL_TEMPLATES.find((t) => t.name === "szamologep");
  const fn = new Function(tpl.code.replace("export default", "return"))();
  assert.match(fn({ expression: "100*100", text: "mennyi 100*100?" }), /10 000/);
  assert.match(fn({ expression: "19+23", text: "19+23" }), /= 42/);
});

test("fordítsd meg: nem üzenetfordítás-gated", () => {
  assert.equal(r500c.handleRound500c("fordítsd meg alma"), null);
  assert.match(r500c.handleRound500c("fordítsd angolra: alma") || "",
    /Üzenetfordítás/);
});

test("éles üzenetút: fordítsd meg alma -> amla", async () => {
  await p2.seedBuiltinSkills();
  const r = await srv.handleMessage("fordítsd meg alma", "web");
  assert.match(r, /amla/);
});
