// 0.9.38d: helyi admin CLI (scripts/novaswarm-cli.mjs), ideiglenes
// mappával. Csak a CLI-t futtatja, a szervert nem importálja/indítja.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyPassword, verifyAuditLines } from "../scripts/novaswarm-cli.mjs";

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)),
  "..", "scripts", "novaswarm-cli.mjs");
function tmpRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-cli-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
function run(root, args, input = "") {
  return spawnSync(process.execPath, [CLI, "--root", root, ...args], {
    input, encoding: "utf8",
    env: { ...process.env, NOVASWARM_ROOT: "", NOVASWARM_CONFIG: "",
      NOVASWARM_DATA_DIR: "" },
  });
}
const readCfg = (root) =>
  JSON.parse(fs.readFileSync(path.join(root, "config.json"), "utf8"));
const auditText = (root) =>
  fs.readFileSync(path.join(root, "data", "audit.jsonl"), "utf8");

test("status friss mappán nem hoz létre fájlt, hash-t nem szivárogtat", (t) => {
  const root = tmpRoot(t);
  const r = run(root, ["--json", "status"]);
  assert.equal(r.status, 0, r.stderr);
  const s = JSON.parse(r.stdout);
  assert.equal(s.configExists, false);
  assert.equal(s.setupRequired, true);
  assert.equal(s.lockdown, false);
  assert.equal(fs.existsSync(path.join(root, "config.json")), false);
  assert.equal(fs.existsSync(path.join(root, "data")), false);
});

test("set-password stdinről: scrypt hash, vault/mezők megmaradnak, audit lánc OK", (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, "config.json"), JSON.stringify({
    lockdown: false, rootAccess: false, language: "hu", customField: 42,
    apiTokenHash: "a".repeat(64),
    vault: { geminiKey: "v1:iv:tag:ct" },
  }), { mode: 0o600 });
  const pw = "titkos jelszó 123";
  const r = run(root, ["set-password"], pw + "\n");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!r.stdout.includes(pw) && !r.stderr.includes(pw));
  const cfg = readCfg(root);
  assert.match(cfg.authHash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.equal(verifyPassword(pw, cfg.authHash), true);
  assert.equal(verifyPassword("rossz jelszó", cfg.authHash), false);
  assert.equal(cfg.vault.geminiKey, "v1:iv:tag:ct");
  assert.equal(cfg.customField, 42);
  assert.equal(cfg.apiTokenHash, ""); // jelszóváltás visszavonja a tokent
  assert.equal(fs.statSync(path.join(root, "config.json")).mode & 0o777, 0o600);
  const audit = auditText(root);
  assert.ok(!audit.includes(pw) && !audit.includes(cfg.authHash));
  assert.match(audit, /cli\.set-password/);
  assert.equal(verifyAuditLines(audit.trim().split("\n")).ok, true);
});

test("jelszó argv-ból és rövid jelszó elutasítva, config változatlan", (t) => {
  const root = tmpRoot(t);
  assert.equal(run(root, ["set-password"], "hosszú-jelszó-1\n").status, 0);
  const before = fs.readFileSync(path.join(root, "config.json"), "utf8");
  const argvPw = "argv-jelszo-999";
  const r1 = run(root, ["set-password", argvPw]);
  assert.equal(r1.status, 2);
  assert.ok(!r1.stderr.includes(argvPw) && !r1.stdout.includes(argvPw));
  const r2 = run(root, ["set-password"], "rövid\n");
  assert.equal(r2.status, 1);
  assert.equal(fs.readFileSync(path.join(root, "config.json"), "utf8"), before);
});

test("remove-password csak --yes-szel, lockdown/unlock configba ír", (t) => {
  const root = tmpRoot(t);
  assert.equal(run(root, ["set-password"], "hosszú-jelszó-1\n").status, 0);
  assert.equal(run(root, ["remove-password"]).status, 2);
  assert.ok(readCfg(root).authHash);
  assert.equal(run(root, ["remove-password", "--yes"]).status, 0);
  assert.equal(readCfg(root).authHash, "");
  assert.equal(run(root, ["lockdown"]).status, 0);
  assert.equal(readCfg(root).lockdown, true);
  assert.equal(run(root, ["unlock"]).status, 0);
  assert.equal(readCfg(root).lockdown, false);
  const events = auditText(root).trim().split("\n")
    .map((l) => JSON.parse(l).event);
  assert.deepEqual(events, ["cli.set-password", "cli.remove-password",
    "cli.lockdown", "cli.unlock"]);
  assert.equal(verifyAuditLines(auditText(root).trim().split("\n")).ok, true);
});

test("setup-code: csak hash tárolódik, lejárat van, revoke törli", (t) => {
  const root = tmpRoot(t);
  const r = run(root, ["setup-code", "--ttl-minutes", "30"]);
  assert.equal(r.status, 0, r.stderr);
  const code = /[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/.exec(r.stdout)?.[0];
  assert.ok(code, r.stdout);
  const cfg = readCfg(root);
  assert.match(cfg.setupCodeHash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.equal(verifyPassword(code.replace(/-/g, ""), cfg.setupCodeHash), true);
  const ttlMs = Date.parse(cfg.setupCodeExpiresAt) - Date.now();
  assert.ok(ttlMs > 29 * 60000 && ttlMs <= 30 * 60000, String(ttlMs));
  assert.ok(!fs.readFileSync(path.join(root, "config.json"), "utf8").includes(code));
  assert.ok(!auditText(root).includes(code));
  assert.equal(run(root, ["setup-code", "--revoke"]).status, 0);
  assert.equal(readCfg(root).setupCodeHash, undefined);
  assert.equal(run(root, ["setup-code", "--ttl-minutes", "0"]).status, 2);
});

test("reset-login-lock: zárfájl törlődik, jelölő + audit készül", (t) => {
  const root = tmpRoot(t);
  fs.mkdirSync(path.join(root, "data"));
  fs.writeFileSync(path.join(root, "data", "login-fails.json"), "{}");
  const r = run(root, ["reset-login-lock"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.existsSync(path.join(root, "data", "login-fails.json")), false);
  const marker = JSON.parse(fs.readFileSync(
    path.join(root, "data", "login-lock-reset.json"), "utf8"));
  assert.equal(marker.version, 1);
  assert.match(marker.id, /^[0-9a-f]{32}$/);
  assert.ok(Number.isFinite(Date.parse(marker.resetAt)));
  assert.match(auditText(root), /cli\.reset-login-lock/);
});

test("doctor csak olvas; törött audit láncot hibának jelez", (t) => {
  const root = tmpRoot(t);
  const fresh = run(root, ["doctor"]);
  assert.equal(fs.existsSync(path.join(root, "config.json")), false);
  assert.equal(fs.existsSync(path.join(root, "data")), false);
  assert.match(fresh.stdout, /Összesen:/);
  assert.equal(run(root, ["lockdown"]).status, 0);
  const auditPath = path.join(root, "data", "audit.jsonl");
  const rec = JSON.parse(fs.readFileSync(auditPath, "utf8").trim());
  rec.detail = "hamisított";
  fs.writeFileSync(auditPath, JSON.stringify(rec) + "\n");
  const r = run(root, ["--json", "doctor"]);
  assert.equal(r.status, 1);
  const d = JSON.parse(r.stdout);
  assert.ok(d.checks.some((c) => c.name === "audit" && c.level === "fail"));
  assert.ok(d.checks.some((c) => c.name === "lockdown" && c.level === "warn"));
});

test("hibás configot fail-closed nem ír felül", (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, "config.json"), "{nem json");
  const r = run(root, ["lockdown"]);
  assert.equal(r.status, 1);
  assert.equal(fs.readFileSync(path.join(root, "config.json"), "utf8"), "{nem json");
  assert.equal(run(root, ["ismeretlen-parancs"]).status, 2);
});
