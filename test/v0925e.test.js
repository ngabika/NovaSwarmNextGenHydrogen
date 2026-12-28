// 0.9.25e: WebUI/routes/scripts audit regressziós tesztek.
// Funkcionális, ahol lehet (frontend route-ok transzpilálva, shell scriptek
// temp mappában, router-forward python importtal), máshol forrás-állítás.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ns0925e-"));

async function loadFrontend() {
  const src = read("server/routes/frontend.ts");
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const dir = tmp();
  const file = path.join(dir, "frontend.mjs");
  fs.writeFileSync(file, out);
  return import(file);
}

function fakeRes() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    status(c) {
      this.statusCode = c;
      return this;
    },
    type() {
      return this;
    },
    send(b) {
      this.body = b;
      return this;
    },
    end(b) {
      this.body = b ?? null;
      return this;
    },
  };
}
const fakeReq = (p, headers = {}) => ({ path: p, headers, method: "GET" });

test("frontend: hibás %-kódolás 404, nem 500/URIError", async () => {
  const fe = await loadFrontend();
  assert.equal(fe.safeDecode("%E0%A4%A"), null);
  assert.equal(fe.safeDecode("a%20b"), "a b");
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "dist", "assets"), { recursive: true });
  fs.mkdirSync(path.join(dir, "public"), { recursive: true });
  const handlers = {};
  fe.mountFrontend({ get: (p, h) => (handlers[p] = h) }, dir, () => "<html>legacy</html>");
  const res = fakeRes();
  handlers["/assets/*"](fakeReq("/assets/%E0%A4%A"), res);
  assert.equal(res.statusCode, 404);
  const res2 = fakeRes();
  handlers["*"](fakeReq("/%E0%A4%A"), res2, () => assert.fail("next nem hívható"));
  assert.equal(res2.statusCode, 404);
});

test("frontend: gzip q=0 tiltás, ETag lista/gyenge, nosniff, hash-cache", async () => {
  const fe = await loadFrontend();
  assert.equal(fe.acceptsGzip(fakeReq("/", { "accept-encoding": "gzip;q=0" })), false);
  assert.equal(fe.acceptsGzip(fakeReq("/", { "accept-encoding": "br, gzip;q=0.5" })), true);
  assert.equal(fe.etagMatches('W/"abc", "def"', '"def"'), true);
  assert.equal(fe.etagMatches("*", '"def"'), true);
  assert.equal(fe.etagMatches('"xyz"', '"def"'), false);

  const dir = tmp();
  const assets = path.join(dir, "dist", "assets");
  fs.mkdirSync(assets, { recursive: true });
  fs.mkdirSync(path.join(dir, "public"), { recursive: true });
  fs.writeFileSync(path.join(assets, "index-AbCd1234.js"), "x".repeat(2000));
  fs.writeFileSync(path.join(assets, "logo.png"), "png");
  const handlers = {};
  fe.mountFrontend({ get: (p, h) => (handlers[p] = h) }, dir, () => "legacy");

  const noGzip = fakeRes();
  handlers["/assets/*"](
    fakeReq("/assets/index-AbCd1234.js", { "accept-encoding": "gzip;q=0" }),
    noGzip,
  );
  assert.equal(noGzip.headers["content-encoding"], undefined);
  assert.match(noGzip.headers["cache-control"], /immutable/);
  assert.equal(noGzip.headers["x-content-type-options"], "nosniff");

  const gz = fakeRes();
  handlers["/assets/*"](fakeReq("/assets/index-AbCd1234.js", { "accept-encoding": "gzip" }), gz);
  assert.equal(gz.headers["content-encoding"], "gzip");

  const etag = noGzip.headers.etag;
  const notModified = fakeRes();
  handlers["/assets/*"](
    fakeReq("/assets/index-AbCd1234.js", { "if-none-match": `"other", W/${etag}` }),
    notModified,
  );
  assert.equal(notModified.statusCode, 304);

  const plain = fakeRes();
  handlers["/assets/*"](fakeReq("/assets/logo.png"), plain);
  assert.doesNotMatch(plain.headers["cache-control"], /immutable/);
});

test("frontend: public symlink nem jut ki a mappából", async () => {
  const fe = await loadFrontend();
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "dist", "assets"), { recursive: true });
  fs.mkdirSync(path.join(dir, "public"), { recursive: true });
  const secret = path.join(dir, "secret.txt");
  fs.writeFileSync(secret, "TITOK");
  fs.symlinkSync(secret, path.join(dir, "public", "link.txt"));
  const handlers = {};
  fe.mountFrontend({ get: (p, h) => (handlers[p] = h) }, dir, () => "legacy");
  const res = fakeRes();
  let nextCalled = false;
  handlers["*"](fakeReq("/link.txt"), res, () => (nextCalled = true));
  assert.equal(nextCalled, true);
  assert.notEqual(String(res.body || ""), "TITOK");
});

test("legacy script parse-olható, safe storage + tts teszt nem kapcsol be", () => {
  const src = read("server/routes/legacyUi.ts");
  const m = src.match(/phase5aScript = `([\s\S]*?)`;/);
  assert.ok(m, "phase5aScript megvan");
  // A sablonban \\x1b formában szerepel, kiszolgáláskor \x1b lesz.
  assert.doesNotThrow(() => new Function(m[1].replace(/\\\\/g, "\\")));
  assert.match(src, /nsStoreGet\('ns-tts'\)/);
  assert.match(src, /nsSpeak\(NS_TTS_TEST\[NS\.lang\]\|\|NS_TTS_TEST\.en,true\)/);
  assert.match(src, /w\.completed\.includes\(s\)/);
  assert.match(src, /if\(ok\)key\.value=''/);
  assert.doesNotMatch(src, /localStorage\.getItem\('ns-tts'\)/);
});

test("check-i18n: duplikált kulcs és ismeretlen használt kulcs hibázik", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "locales"), { recursive: true });
  fs.copyFileSync(
    path.join(root, "scripts/check-i18n.mjs"),
    path.join(dir, "scripts/check-i18n.mjs"),
  );
  for (const f of fs
    .readdirSync(path.join(root, "src/locales"))
    .filter((name) => name.endsWith(".json")))
    fs.copyFileSync(path.join(root, "src/locales", f), path.join(dir, "src/locales", f));
  fs.writeFileSync(path.join(dir, "src/App.tsx"), 't("common.save");\n');
  const run = () =>
    spawnSync("node", [path.join(dir, "scripts/check-i18n.mjs")], { encoding: "utf8" });
  assert.equal(run().status, 0, run().stderr);

  fs.writeFileSync(path.join(dir, "src/App.tsx"), 't("common.nincsIlyen");\n');
  const bad = run();
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /used but missing/);

  fs.writeFileSync(path.join(dir, "src/App.tsx"), 't("common.save");\n');
  const huPath = path.join(dir, "src/locales/hu.json");
  const hu = fs.readFileSync(huPath, "utf8");
  fs.writeFileSync(huPath, hu.replace('"common.save":', '"common.save": "X",\n  "common.save":'));
  const dup = run();
  assert.notEqual(dup.status, 0);
  assert.match(dup.stderr, /duplicate/);
});

test("i18n: common.copyFailed mind a 11 nyelven megvan", () => {
  for (const lang of ["hu", "en", "de", "es", "fr", "it", "pt", "ru", "zh", "ja", "ar"]) {
    const data = JSON.parse(read(`src/locales/${lang}.json`));
    assert.ok(data["common.copyFailed"]?.trim(), lang);
  }
});

test("shell: ismeretlen kapcsoló exit 2 mindhárom scriptnél", () => {
  for (const s of ["install.sh", "update.sh", "uninstall.sh"]) {
    const r = spawnSync("bash", [path.join(root, s), "--bogus"], { encoding: "utf8" });
    assert.equal(r.status, 2, s);
  }
});

test("uninstall: EOF stdin nem öli meg, mentés 600 joggal, csak létező utak", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "data"));
  fs.writeFileSync(path.join(dir, "data/x.txt"), "titok");
  fs.copyFileSync(path.join(root, "uninstall.sh"), path.join(dir, "uninstall.sh"));
  const eof = spawnSync("bash", ["uninstall.sh"], { cwd: dir, input: "", encoding: "utf8" });
  assert.equal(eof.status, 0, eof.stderr);
  const backup = spawnSync("bash", ["uninstall.sh"], {
    cwd: dir,
    input: "i\nn\n",
    encoding: "utf8",
  });
  assert.equal(backup.status, 0, backup.stderr);
  const file = fs.readdirSync(dir).find((f) => f.endsWith(".tar.gz"));
  assert.ok(file, "mentés létrejött config/memory-vault nélkül is");
  assert.equal(fs.statSync(path.join(dir, file)).mode & 0o777, 0o600);
});

test("update.sh: nincs git add -A, stash kizárja a titkokat, build is fut", () => {
  const src = read("update.sh");
  assert.doesNotMatch(src, /^git add -A/m);
  assert.match(src, /git stash push --include-untracked/);
  assert.match(src, /exclude\)config\.json/);
  assert.match(src, /exclude\)memory-vault/);
  assert.match(src, /npm run build/);
  assert.match(src, /git reset --hard "\$BEFORE"/);
});

test("install.sh: RAM MB, .gitignore pótlás, systemd escape, USER fallback", () => {
  const src = read("install.sh");
  assert.match(src, /RAM_MB=/);
  assert.match(src, /grep -qxF "\$pat" \.gitignore/);
  assert.match(src, /chmod 700 data memory-vault/);
  assert.match(src, /sd_escape/);
  assert.match(src, /\$\{USER:-\$\(id -un\)\}/);
});

test("router-forward: token redakció, 100 Continue nem párosul, port validáció", () => {
  const py = `
import importlib.util, sys
spec = importlib.util.spec_from_file_location("rf", ${JSON.stringify(
    path.join(root, "scripts/router-forward.py"),
  )})
rf = importlib.util.module_from_spec(spec); spec.loader.exec_module(rf)
assert rf.clean_path("/api/session/abcdef0123456789abcdef0123") == "/api/session/[redacted]", rf.clean_path("/api/session/abcdef0123456789abcdef0123")
assert "redacted" in rf.clean_path("/x?y=1".replace("?y=1","/sid=abcdef0123456789"))
assert rf.clean_path("/login") == "/login"
tap = rf.HttpTap(False)
tap.feed(b"HTTP/1.1 100 Continue\\r\\n\\r\\nHTTP/1.1 200 OK\\r\\nContent-Length: 2\\r\\n\\r\\nok")
assert [d["status"] for d in tap.done] == [200], tap.done
print("PY_OK")
`;
  const r = spawnSync("python3", ["-c", py], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /PY_OK/);
  const badPort = spawnSync("python3", [path.join(root, "scripts/router-forward.py")], {
    encoding: "utf8",
    env: { ...process.env, ROUTER_FORWARD_PORT: "nemszam" },
    timeout: 5000,
  });
  assert.notEqual(badPort.status, 0);
  assert.match(badPort.stderr + badPort.stdout, /ROUTER_FORWARD_PORT/);
});

test("WebUI állapot/a11y regressziók forrásban", () => {
  const i18n = read("src/lib/i18n.tsx");
  assert.match(i18n, /safeStorage/);
  assert.match(i18n, /navigator\.languages/);
  assert.equal(i18n.match(/localStorage\.getItem/g)?.length, 1, "csak safeStorage-ban");

  const app = read("src/App.tsx");
  assert.match(app, /authBusy/);
  assert.match(app, /stickBottom/);
  assert.match(app, /aria-controls=/);
  assert.match(app, /role="log"/);
  assert.match(app, /setDraft\(\(cur\) => cur \|\| text\)/);
  assert.doesNotMatch(app, /localStorage\./);

  const browser = read("src/components/BrowserPanel.tsx");
  assert.match(browser, /Promise<boolean>/);
  assert.match(browser, /clickTimer/);
  assert.match(browser, /wheelAcc/);

  const files = read("src/components/FilesPanel.tsx");
  assert.match(files, /loadSeq/);
  assert.match(files, /loaded && !entries\.length/);
  assert.match(files, /sr-only/);

  assert.match(read("src/components/DocsPanel.tsx"), /normalize\("NFD"\)/);

  const overview = read("src/components/OverviewPanel.tsx");
  assert.match(overview, /failed\.has\("a"\)/);
  assert.match(overview, /window\.confirm/);
  assert.match(overview, /role="progressbar"/);
  assert.match(overview, /depth < 12/);

  const settings = read("src/components/SettingsPanel.tsx");
  assert.match(settings, /prevServerForm/);
  assert.match(settings, /common\.copyFailed/);
  assert.match(settings, /Number\.isInteger\(form\.dreamingHour\)/);
  assert.match(settings, /setMcpApproved\(false\)/);
  assert.match(settings, /connect-shared-browser/); // 0.9.40: consent Pi böngészőben
  assert.doesNotMatch(settings, /window\.open\(d\.authUrl/);
  assert.match(settings, /toLowerCase\(\) === d\.mac\.toLowerCase\(\)/);

  const terminal = read("src/components/TerminalPanel.tsx");
  assert.match(terminal, /refit/);
  assert.match(terminal, /replace\(\/\[\\x00-\\x1f\\x7f\]\/g, ""\)/);
  assert.doesNotMatch(terminal, /setTabs\(\(prev\) => \{\s*const next/);

  const wizard = read("src/components/WizardPanel.tsx");
  assert.match(wizard, /if \(busy\) return false/);
  assert.match(wizard, /if \(ok\) setApiKey\(""\)/);
  assert.match(wizard, /w\.completed\.includes\(s\)/);

  assert.match(read("src/lib/ui.tsx"), /Number\.isFinite\(b\)/);
  assert.match(read("src/lib/api.ts"), /typeof data\.error === "string"/);
});
