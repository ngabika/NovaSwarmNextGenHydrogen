// 0.9.8 regresszió: jelszó beállítása nincs helyi hálózathoz kötve
// (Gábor kérése). A /api/setup handlerben nem lehet IP-kapu, a
// LAN-only üzenet kulcsai kikerültek minden locale-ból, és a setup
// LAN-ról (127.0.0.1) továbbra is működik, fail-closed védelemmel.
import { test, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novaswarm-v098-"));
process.env.NOVASWARM_DATA_DIR = path.join(tmp, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(tmp, "no-frontend-build");
process.env.NOVASWARM_CONFIG = path.join(tmp, "config.json");
fs.mkdirSync(process.env.NOVASWARM_DATA_DIR, { recursive: true });

const { cfg, VERSION, server, mcpStopAll } =
  await import("../dist/server/index.js");
after(() => { mcpStopAll(); server.close?.(); });

test("verzió 0.9.8, root alap KI", () => {
  assert.equal(VERSION, "0.9.38");
  assert.equal(cfg.rootAccess, false);
});

test("setup handlerben nincs helyi-hálózat IP-kapu", () => {
  const src = fs.readFileSync(
    new URL("../server/index.ts", import.meta.url), "utf8");
  const start = src.indexOf('app.post("/api/setup"');
  const end = src.indexOf('app.post("/api/login"', start);
  assert.ok(start >= 0 && end > start);
  const handler = src.slice(start, end);
  assert.ok(!handler.includes("isPrivateIp"),
    "setup handlerben IP-kapu maradt");
  assert.ok(!handler.includes("setupLanOnly"));
  assert.ok(!src.includes("auth.setup.rejected"));
});

test("LAN-only üzenet kulcsai minden locale-ból kikerültek", () => {
  const dir = new URL("../src/locales/", import.meta.url);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
  assert.equal(files.length, 11);
  for (const f of files) {
    const dict = JSON.parse(fs.readFileSync(new URL(f, dir), "utf8"));
    assert.ok(!("errors.setupLocalOnly" in dict), f);
    assert.ok(!("srv.err.setupLanOnly" in dict), f);
  }
});

test("setup LAN-ról működik, védelem marad (rövid jelszó, ismétlés)", async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (p, body) => {
    const r = await fetch(base + p, { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body) });
    return [r, await r.json().catch(() => ({}))];
  };
  let [r, d] = await post("/api/setup", { password: "rovid" });
  assert.equal(r.status, 400);
  [r, d] = await post("/api/setup", { password: "teszt-jelszo-123" });
  assert.equal(r.status, 200);
  assert.equal(d.ok, true);
  [r] = await post("/api/setup", { password: "masik-jelszo-123" });
  assert.equal(r.status, 403, "második setup továbbra is tiltott");
  server.close();
});
