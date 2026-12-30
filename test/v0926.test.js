import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { googleSetupChecklist, routerOptimizationPlan,
  isWhitelistedOsArgv, createOsRunner } from "../dist/server/system/round52.js";
import { limitedCommand, sandboxStatus } from "../dist/server/system/sandbox.js";
import { VectorMemory, expandSynonyms } from "../dist/server/memory/phase4c.js";
import { VERSION } from "../dist/server/state/index.js";

test("verzió 0.9.41", () => assert.equal(VERSION, "0.9.41"));
test("google checklist hiányzó és kész állapot", () => {
  const empty = googleSetupChecklist({}, "http://100.84.36.126:3000/api/phase5b/google/callback");
  assert.equal(empty.ready, false); assert.equal(empty.next, "clientId");
  const ready = googleSetupChecklist({ googleClientId: "x.apps.googleusercontent.com",
    googleClientSecret: "s", googleRedirectUri: "https://example.com/api/phase5b/google/callback" });
  assert.equal(ready.ready, true); assert.equal(ready.next, "connect");
  const bad = googleSetupChecklist({ googleClientId: "rossz",
    googleClientSecret: "s" }, "https://evil.example/callback");
  assert.equal(bad.ready, false);
  assert.match(bad.steps[0].hint, /googleusercontent/);
});
test("router terv csak terv, rollbackkal", () => {
  const p = routerOptimizationPlan([
    "Encryption=TKIP,AES", "WPSEnabled=true", "AutoChannel=true",
    "OperatingStandards=b,g,n", "ChannelWidth=AUTO",
    "SSID=Telekom-Hotspot", "EncryptionModesSupported=TKIP"]);
  assert.equal(p.applied, false); assert.equal(p.approvalRequired, true);
  assert.ok(p.steps.length >= 5);
  assert.match(p.text, /CSAK TERV/); assert.match(p.text, /Visszaállítás/);
  assert.equal(routerOptimizationPlan("WPA2 AES").steps.length, 0);
});
test("OS runner whitelist", async () => {
  assert.equal(isWhitelistedOsArgv(["apt-get", "update"]), true);
  assert.equal(isWhitelistedOsArgv(["apt-get", "remove", "x"]), false);
  assert.equal(isWhitelistedOsArgv(["sh", "-c", "id"]), false);
  const run = createOsRunner();
  const bad = await run(["sh", "-c", "echo hacked"]);
  assert.equal(bad.code, 126);
});
test("sandbox limitek prlimit ha elérhető", () => {
  const cmd = limitedCommand({ command: "/bin/true", args: [], cwd: "/tmp", timeoutMs: 5000 });
  if (sandboxStatus().prlimit) {
    assert.match(cmd[0], /prlimit$/);
    assert.ok(cmd.some((x) => x.startsWith("--as=")));
    assert.ok(cmd.some((x) => x.startsWith("--nproc=")));
  } else assert.deepEqual(cmd, ["/bin/true"]);
});
test("szinonima memória talál közös szó nélkül", () => {
  assert.ok(expandSynonyms(["auto"]).includes("kocsi"));
  const vm = new VectorMemory();
  vm.add(1, "A kocsi frissítése kész");
  vm.add(2, "Vacsora recept paradicsommal");
  const hits = vm.search("auto", 5);
  assert.equal(hits[0]?.id, 1);
});
test("install --check nem módosít", () => {
  const out = execFileSync("bash", ["install.sh", "--check"],
    { cwd: new URL("..", import.meta.url), encoding: "utf8" });
  assert.match(out, /Ellenőrzés kész/);
  assert.match(fs.readFileSync(new URL("../install.sh", import.meta.url), "utf8"),
    /--open/);
});
