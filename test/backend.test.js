// 0.9.6 backend új tesztek: host kapu (API + WebSocket), Ollama probe
// őszintesége, Google auto-refresh + OAuth route-ok, frontend kiszolgálás.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import WebSocket from "ws";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns095-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const srv = await import("../dist/server/index.js");
const ollama = await import("../dist/server/providers/ollama.js");
const p5 = await import("../dist/server/system/phase5b.js");
const { mountFrontend } = await import("../dist/server/routes/frontend.js");
const { isHostGateOpen } = await import("../dist/server/state/index.js");

await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.server.address().port}`;
after(() => srv.server.close?.());

let cookie = "";
async function api(p, body, method) {
  const r = await fetch(base + p, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = r.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  return [r, await r.json().catch(() => ({}))];
}

test("Express: healthz/me nyilvános, API auth nélkül 401, setup+login", async () => {
  const [rh, health] = await api("/healthz");
  assert.equal(rh.status, 200);
  assert.equal(health.version, "0.9.28");
  const [r401] = await api("/api/settings");
  assert.equal(r401.status, 401); // fail-closed
  const [rs] = await api("/api/setup", { password: "teszt-jelszo-123" });
  assert.equal(rs.status, 200);
  assert.ok(cookie.includes("ns_session="));
  const [, me] = await api("/api/me");
  assert.equal(me.authenticated, true);
  const [rRoot] = await api("/");
  assert.equal(rRoot.status, 200); // legacy fallback, nincs frontend build
});

test("host kapu KI: terminál API 403 és WS error, spawn nélkül", async () => {
  assert.equal(isHostGateOpen({ rootAccess: false }), false);
  assert.equal(srv.cfg.rootAccess, false); // alap KI
  const [r, d] = await api("/api/phase4b/terminal", { action: "create" });
  assert.equal(r.status, 403);
  assert.equal(d.blocked, true);
  assert.match(d.error, /Host hozzáférés KI/);
  // WS auth nélkül: upgrade elutasítva.
  const noAuth = await new Promise((resolve) => {
    const ws = new WebSocket(base.replace("http", "ws") + "/api/terminal/ws");
    ws.on("error", () => resolve("error"));
    ws.on("open", () => resolve("open"));
  });
  assert.equal(noAuth, "error");
  // WS auth-tal, kapu KI: create -> blocked error üzenet.
  const msg = await new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace("http", "ws") + "/api/terminal/ws", {
      headers: { cookie },
    });
    ws.on("open", () => ws.send(JSON.stringify({ type: "create" })));
    ws.on("message", (raw) => {
      ws.close();
      resolve(JSON.parse(String(raw)));
    });
    ws.on("error", reject);
  });
  assert.equal(msg.type, "error");
  assert.equal(msg.blocked, true);
});

test("host kapu BE: WS terminál session, echo kimenet, kill", async () => {
  await api("/api/settings", { rootAccess: true });
  const out = await new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace("http", "ws") + "/api/terminal/ws", {
      headers: { cookie },
    });
    let buf = "";
    const timer = setTimeout(
      () => reject(new Error("terminál timeout: " + buf.slice(0, 200))),
      10000,
    );
    ws.on("open", () => ws.send(JSON.stringify({ type: "create", cols: 80, rows: 24 })));
    ws.on("message", (raw) => {
      const m = JSON.parse(String(raw));
      if (m.type === "created") {
        assert.ok(["node-pty", "script-fallback"].includes(m.mode), m.mode);
        ws.send(JSON.stringify({ type: "write", data: "echo NS095-WS-OK\n" }));
      } else if (m.type === "data") {
        buf += m.data;
        if (buf.includes("NS095-WS-OK")) {
          clearTimeout(timer);
          ws.send(JSON.stringify({ type: "kill" }));
          ws.close();
          resolve(buf);
        }
      } else if (m.type === "error") reject(new Error(m.error));
    });
    ws.on("error", reject);
  });
  assert.ok(out.includes("NS095-WS-OK"));
  await api("/api/settings", { rootAccess: false }); // vissza alapra
});

test("Ollama őszinteség: nincs bekötve / nincs ellenőrizve / elérhetetlen / csatlakozva", async () => {
  ollama.resetOllamaProbe();
  let calls = 0;
  const noUrl = await ollama.probeOllama({
    url: "",
    fetchImpl: async () => {
      calls++;
      throw new Error("nem hívható");
    },
  });
  assert.equal(noUrl.state, "not_configured");
  assert.equal(calls, 0); // URL nélkül fetch sem indul
  assert.equal(ollama.ollamaStatus({ ollamaUrl: "" }).state, "not_configured");
  assert.equal(
    ollama.ollamaStatus({ ollamaUrl: "http://127.0.0.1:11434" }).state,
    "unchecked", // probe nélkül sosem "csatlakozva"
  );
  const down = await ollama.probeOllama({
    url: "http://127.0.0.1:11434",
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.equal(down.state, "unreachable"); // pl. crash-loopos Ollama a Pi-n
  assert.equal(ollama.ollamaStatus({ ollamaUrl: "http://127.0.0.1:11434" }).state, "unreachable");
  const up = await ollama.probeOllama({
    url: "http://127.0.0.1:11434/",
    fetchImpl: async (url) => {
      assert.match(url, /\/api\/tags$/);
      return {
        ok: true,
        status: 200,
        json: async () => ({ models: [{ name: "llama3.2:1b" }] }),
      };
    },
  });
  assert.equal(up.state, "connected");
  assert.deepEqual(up.models, ["llama3.2:1b"]);
  // URL-váltás után a régi probe nem érvényes.
  assert.equal(ollama.ollamaStatus({ ollamaUrl: "http://192.168.1.50:11434" }).state, "unchecked");
});

test("Ollama HTTP: státusz/probe őszinte, zárt port elérhetetlen", async () => {
  const [, s0] = await api("/api/ollama/status");
  assert.equal(s0.ollama.state, "not_configured");
  assert.ok(s0.recommendation.model);
  assert.ok(s0.recommendation.hardware.totalRamGb > 0);
  await api("/api/settings", { ollamaUrl: "http://127.0.0.1:1" });
  const [, s1] = await api("/api/ollama/status");
  assert.equal(s1.ollama.state, "unchecked");
  const [, pr] = await api("/api/ollama/probe", {});
  assert.equal(pr.ollama.state, "unreachable");
  assert.equal(pr.ollama.ok, false);
});

test("Ollama modellajánlás hardver alapján (2 GB RAM: max 1B)", () => {
  const hw = (totalRamGb, cpuCores) => ({
    totalRamGb,
    freeRamGb: totalRamGb / 2,
    cpuCores,
    cpuModel: "teszt",
  });
  assert.equal(ollama.recommendOllamaModel(hw(2, 4)).model, "llama3.2:1b");
  assert.equal(ollama.recommendOllamaModel(hw(8, 4)).model, "llama3.2:3b");
  assert.equal(ollama.recommendOllamaModel(hw(16, 8)).model, "llama3.1:8b");
  assert.equal(ollama.recommendOllamaModel(hw(32, 8)).model, "qwen2.5:14b");
  assert.equal(ollama.recommendOllamaModel(hw(16, 2)).model, "llama3.2:3b");
});

test("Google auto-refresh: lejárt token frissül probe előtt, refresh nélkül őszinte hiba", async () => {
  const cfg = {
    googleClientId: "client-123",
    googleClientSecret: "SECRET-VALUE-1",
    googleRefreshToken: "REFRESH-VALUE-1",
    googleAccessToken: "ACCESS-OLD",
    googleTokenExpiresAt: new Date(Date.now() - 60000).toISOString(),
    googleScopes: [],
  };
  const seen = [];
  const fetchImpl = async (url, opts) => {
    seen.push(url);
    if (url.includes("oauth2.googleapis.com/token"))
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: "ACCESS-NEW", expires_in: 3600 }),
      };
    assert.equal(opts.headers.authorization, "Bearer ACCESS-NEW");
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const probe = await p5.probeGoogleService("gmail", { cfg, fetchImpl });
  assert.equal(probe.connected, true);
  assert.equal(cfg.googleAccessToken, "ACCESS-NEW");
  assert.ok(seen[0].includes("oauth2.googleapis.com/token")); // refresh előbb
  // Refresh token nélkül: nincs fetch, őszinte "nincs bekötve/lejárt".
  let calls = 0;
  const dead = await p5.ensureFreshGoogleToken({
    cfg: { googleAccessToken: "X", googleTokenExpiresAt: "2020-01-01" },
    fetchImpl: async () => {
      calls++;
      throw new Error("nem hívható");
    },
  });
  assert.equal(dead.ok, false);
  assert.equal(calls, 0);
  assert.match(dead.error, /lejárt|nincs bekötve/);
});

test("Google OAuth route-ok: auth-url csak klienssel, callback state-kapu", async () => {
  const [r0, d0] = await api("/api/phase5b/google/auth-url");
  assert.equal(r0.status, 400);
  assert.match(d0.error, /nincs bekötve/);
  await api("/api/settings", {
    googleClientId: "client-123",
    googleClientSecret: "SECRET-VALUE-1",
  });
  const [r1, d1] = await api("/api/phase5b/google/auth-url");
  assert.equal(r1.status, 200);
  const u = new URL(d1.url);
  assert.equal(u.origin, "https://accounts.google.com");
  assert.ok(u.searchParams.get("state").length >= 32);
  assert.match(d1.redirectUri, /\/api\/phase5b\/google\/callback$/);
  assert.ok(!JSON.stringify(d1).includes("SECRET-VALUE-1"));
  // Rossz state: callback elutasít, token-csere nem indul.
  const bad = await fetch(base + "/api/phase5b/google/callback?code=x&state=rossz");
  assert.equal(bad.status, 400);
});

test("frontend kiszolgálás: dist/index.html + assets, szerverkód nem szivárog", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ns095-fe-"));
  fs.mkdirSync(path.join(root, "dist", "assets"), { recursive: true });
  fs.mkdirSync(path.join(root, "dist", "server"), { recursive: true });
  fs.writeFileSync(path.join(root, "dist", "index.html"), "<h1>FE</h1>");
  fs.writeFileSync(path.join(root, "dist", "assets", "app.js"), "console.log(1)");
  fs.writeFileSync(path.join(root, "dist", "server", "index.js"), "TITOK-KOD");
  const app = express();
  mountFrontend(app, root, () => "<h1>legacy</h1>");
  const srv2 = app.listen(0, "127.0.0.1");
  await new Promise((r) => srv2.on("listening", r));
  const b = `http://127.0.0.1:${srv2.address().port}`;
  try {
    assert.match(await (await fetch(b + "/")).text(), /<h1>FE<\/h1>/);
    assert.equal((await fetch(b + "/assets/app.js")).status, 200);
    const leak = await fetch(b + "/server/index.js");
    assert.equal(leak.status, 404);
    assert.ok(!(await leak.text()).includes("TITOK-KOD"));
  } finally {
    srv2.close();
  }
});
