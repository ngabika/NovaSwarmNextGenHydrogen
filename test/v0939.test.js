// 0.9.39: CI javítás regresszió. A reachability kapu a GitHubon maradt
// pre-rewrite holt kódot (allowlist) nem buktatja, új holt kódot igen.
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { execFileSync } from "node:child_process";
const srv = await import("../dist/server/index.js");
test("verzió 0.9.39", () => assert.equal(srv.VERSION, "0.9.39"));
function fixture(deadFile) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "reach-"));
  fs.mkdirSync(path.join(root, "server/legacy"), { recursive: true });
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(root, "server/index.ts"), "export const x=1;\n");
  fs.writeFileSync(path.join(root, "src/main.tsx"), "export const y=1;\n");
  fs.writeFileSync(path.join(root, deadFile), "export const z=1;\n");
  fs.writeFileSync(path.join(root, "tsconfig.server.json"), JSON.stringify({ include: ["server/index.ts"] }));
  fs.writeFileSync(path.join(root, "tsconfig.app.json"), JSON.stringify({ include: ["src/main.tsx"] }));
  fs.writeFileSync(path.join(root, "scripts/reachability-legacy.json"),
    JSON.stringify({ legacy_dirs: ["server/legacy/"], legacy_files: [] }));
  return root;
}
function run(root) {
  try {
    const out = execFileSync(process.execPath,
      [path.resolve("scripts/check-reachability.mjs")],
      { env: { ...process.env, REACH_ROOT: root }, encoding: "utf8" });
    return { code: 0, out };
  } catch (e) { return { code: e.status, out: String(e.stdout || "") }; }
}
test("legacy holt kód allowlisttel átmegy", () => {
  const r = run(fixture("server/legacy/old.ts"));
  assert.equal(r.code, 0, r.out); assert.match(r.out, /1 legacy/);
});
test("új holt kód elbukik", () => {
  const r = run(fixture("server/newdead.ts"));
  assert.equal(r.code, 1, r.out); assert.match(r.out, /newdead/);
});
test("allowlist shrink-only leltár létezik", () => {
  const a = JSON.parse(fs.readFileSync("scripts/reachability-legacy.json", "utf8"));
  assert.ok(a.legacy_dirs.length > 0 && a.legacy_files.length > 0);
  assert.ok(!a.legacy_dirs.some((d) => d === "server/system/"));
});
