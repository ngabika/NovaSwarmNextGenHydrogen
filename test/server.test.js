import { test } from "node:test";
import assert from "node:assert";
import { chat, cfg, VERSION } from "../server.js";

test("verzió 0.8.0", () => assert.equal(VERSION, "0.8.0"));
test("root alapértelmezés KI", () => assert.equal(cfg.rootAccess, false));
test("kulcs nélkül őszinte hiba", async () => {
  const b = cfg.bedrockKey, g = cfg.geminiKey;
  cfg.bedrockKey = ""; cfg.geminiKey = "";
  await assert.rejects(chat([{ role: "user", text: "szia" }], "bedrock"), /Bedrock/);
  await assert.rejects(chat([{ role: "user", text: "szia" }], "gemini"), /Gemini/);
  cfg.bedrockKey = b; cfg.geminiKey = g;
});
