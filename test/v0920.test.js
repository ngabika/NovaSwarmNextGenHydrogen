// 0.9.23: teljes éles funkcióteszt javításai. Gábor kérése 2026-12-26:
// „Tesztelj szépen sorba minden eddigi dolgot benne élesbe.”
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const __isoDir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0920-"));
process.env.NOVASWARM_DATA_DIR = path.join(__isoDir, "data");
process.env.NOVASWARM_CONFIG = path.join(__isoDir, "config.json");
const srv = await import("../dist/server/index.js");
const plus = await import("../dist/server/system/plus.js");
const features = await import("../dist/server/system/features.js");

test("verzió 0.9.30", () => assert.equal(srv.VERSION, "0.9.30"));

test("titokfájl-szűrés: config backup, session, key nevek kihagyva", () => {
  for (const n of [".ns-config-backup-test.json", ".novaswarm-ren-key",
    ".novaswarm-ren-session", ".ns-test-token", "config.json"])
    assert.equal(plus.isSecretName(n), true, n);
  assert.equal(plus.isSecretName("jegyzet.txt"), false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0920-files-"));
  fs.writeFileSync(path.join(dir, "novaswarm-jegyzet.txt"), "x");
  fs.writeFileSync(path.join(dir, ".novaswarm-ren-key"), "x");
  const out = features.searchFiles("novaswarm", { root: dir });
  assert.match(out, /novaswarm-jegyzet/);
  assert.doesNotMatch(out, /ren-key/);
});

test("képfelismerés üres Gemini-válasz: újrapróbálás, finishReason", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++;
    return { ok: true, json: async () => calls === 1
      ? { candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [] } }] }
      : { candidates: [{ finishReason: "STOP",
          content: { parts: [{ text: "Example Domain oldal" }] } }] } }; };
  const out = await plus.describeImage({ geminiKey: "teszt" },
    Buffer.from("kep"), "image/jpeg", "", fetchImpl);
  assert.equal(calls, 2);
  assert.match(out, /Example Domain/);
});
