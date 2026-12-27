// 0.9.7 integrátor tesztek: sandbox bekötés (canary + hálózat),
// gzip + cache fejlécek. Őszinte mód-jelölés minden környezetben:
// ahol bwrap nincs, a teszt a fallback jelölést ellenőrzi, nem
// állít izolációt.
import { test, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import express from "express";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v097-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.mkdirSync(process.env.NOVASWARM_DATA_DIR, { recursive: true });

const sandbox = await import("../dist/server/system/sandbox.js");
const p4c = await import("../dist/server/memory/phase4c.js");
const p2 = await import("../dist/server/skills/phase2.js");
const frontend = await import("../dist/server/routes/frontend.js");

test("sandbox: destruktív parancs nem érint valós fájlt (canary)", async () => {
  const src = fs.mkdtempSync(path.join(tmp, "src-"));
  fs.writeFileSync(path.join(src, "victim.txt"), "valós adat");
  fs.writeFileSync(path.join(src, "config.json"), '{"titok":"nem-mehet"}');
  const outside = path.join(tmp, "outside-canary.txt");
  fs.writeFileSync(outside, "kinti canary");
  const status = sandbox.sandboxStatus();
  const script = status.preferredMode === "none"
    ? "require('fs').rmSync('victim.txt')"
    : `require('fs').rmSync('victim.txt');` +
      `try{require('fs').rmSync(${JSON.stringify(outside)})}catch(e){}` +
      `try{require('fs').writeFileSync('/etc/novaswarm-pwned','x')}catch(e){}`;
  const r = await p4c.sandboxDryRun({ sourceDir: src,
    command: process.execPath, args: ["-e", script] });
  assert.equal(r.ok, true, r.stderr);
  assert.ok(!r.filesAfter.includes("victim.txt"), "másolatban törlődött");
  assert.ok(!r.filesAfter.includes("config.json"),
    "titokfájl nem került a másolatba");
  assert.equal(fs.readFileSync(path.join(src, "victim.txt"), "utf8"),
    "valós adat", "valós fájl érintetlen");
  assert.equal(fs.readFileSync(outside, "utf8"), "kinti canary",
    "sandboxon kívüli canary érintetlen");
  assert.ok(["systemd-run+bwrap", "bwrap", "none"].includes(r.mode));
  assert.match(r.isolation, /nem konténer/);
  if (r.mode === "none")
    assert.match(r.isolation, /izoláció nincs/);
  else assert.equal(r.networkIsolated, true);
});

test("sandbox: hálózat tiltva namespace módban, őszinte jelölés", async () => {
  const host = http.createServer((_req, res) => res.end("host-ok"));
  await new Promise((resolve) => host.listen(0, "127.0.0.1", resolve));
  const port = host.address().port;
  try {
    const dir = fs.mkdtempSync(path.join(tmp, "net-"));
    const r = await sandbox.runSandboxed({ command: process.execPath,
      args: ["-e",
        `fetch('http://127.0.0.1:${port}/').then(async r=>` +
        `console.log('REACHED:'+await r.text()))` +
        `.catch(()=>console.log('BLOCKED'))`],
      cwd: dir, timeoutMs: 8000 });
    if (r.mode === "none") {
      assert.equal(r.networkIsolated, false);
      assert.match(r.isolation, /hálózat nincs tiltva/);
    } else {
      assert.equal(r.networkIsolated, true);
      assert.match(r.stdout, /BLOCKED/, "host localhost nem érhető el");
      assert.doesNotMatch(r.stdout, /REACHED/);
    }
  } finally { host.close(); }
});

test("sandboxRun: skill kód fut, mód őszintén jelölve", async () => {
  const dir = fs.mkdtempSync(path.join(tmp, "skill-"));
  const file = path.join(dir, "skill.mjs");
  fs.writeFileSync(file,
    "export default function(input){ return String(Number(input.n)*2) }");
  const r = await p2.sandboxRun(file, { n: 21 });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.out, "42");
  assert.ok(["systemd-run+bwrap", "bwrap", "none"].includes(r.sandboxMode));
  assert.match(r.isolation, /nem konténer/);
});

const rawGet = (port, urlPath, headers = {}) => new Promise((resolve, reject) => {
  http.get({ host: "127.0.0.1", port, path: urlPath, headers }, (res) => {
    const chunks = [];
    res.on("data", (c) => chunks.push(c));
    res.on("end", () => resolve({ status: res.statusCode,
      headers: res.headers, body: Buffer.concat(chunks) }));
  }).on("error", reject);
});

test("gzip + cache: hash-elt asset immutable, index no-cache", async () => {
  const root = fs.mkdtempSync(path.join(tmp, "web-"));
  fs.mkdirSync(path.join(root, "dist", "assets"), { recursive: true });
  fs.mkdirSync(path.join(root, "public"), { recursive: true });
  const js = "console.log('novaswarm');\n".repeat(2000); // ~50 kB
  fs.writeFileSync(path.join(root, "dist", "assets", "index-AbC12345.js"), js);
  fs.writeFileSync(path.join(root, "dist", "index.html"),
    "<html><body>" + "NovaSwarm ".repeat(200) + "</body></html>");
  const app = express();
  frontend.mountFrontend(app, root, () => "<html>legacy</html>");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.on("listening", resolve));
  const port = server.address().port;
  try {
    const gz = await rawGet(port, "/assets/index-AbC12345.js",
      { "Accept-Encoding": "gzip" });
    assert.equal(gz.status, 200);
    assert.equal(gz.headers["content-encoding"], "gzip");
    assert.equal(gz.headers["cache-control"],
      "public, max-age=31536000, immutable");
    assert.ok(gz.body.length < js.length / 5,
      `gzip ${gz.body.length} << nyers ${js.length}`);
    assert.equal(zlib.gunzipSync(gz.body).toString(), js);

    const plain = await rawGet(port, "/assets/index-AbC12345.js");
    assert.equal(plain.headers["content-encoding"], undefined);
    assert.equal(plain.body.length, js.length);

    const index = await rawGet(port, "/", { "Accept-Encoding": "gzip" });
    assert.equal(index.status, 200);
    assert.equal(index.headers["cache-control"], "no-cache");
    assert.equal(index.headers["content-encoding"], "gzip");

    const missing = await rawGet(port, "/assets/nincs-ilyen.js");
    assert.equal(missing.status, 404);
    const traversal = await rawGet(port, "/assets/%2e%2e%2findex.html");
    assert.equal(traversal.status, 404);
  } finally { server.close(); }
});

after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
