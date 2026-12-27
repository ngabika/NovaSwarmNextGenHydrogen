// 0.9.24: teljes Telegram–WebUI beszélgetés-szinkron.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0924-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const srv = await import("../dist/server/index.js");
await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.server.address().port}`;
after(() => srv.server.close?.());
let cookie = "";
async function api(p, body) {
  const r = await fetch(base + p, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json",
      ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = r.headers.get("set-cookie");
  if (sc) cookie = sc.split(";")[0];
  return [r, await r.json().catch(() => ({}))];
}

test("0.9.24 szinkron: előzmény, forrás, dedup, szál", async () => {
  assert.equal(srv.VERSION, "0.9.24");
  const [r401] = await api("/api/messages");
  assert.equal(r401.status, 401);
  await api("/api/setup", { password: "teszt-jelszo-123" });

  // WebUI üzenet clientId-val, ismétlés nem duplikál user üzenetet.
  const [, c1] = await api("/api/chat",
    { text: "státusz", clientId: "teszt-1" });
  assert.ok(c1.userId > 0 && c1.replyId > c1.userId);
  const [, c2] = await api("/api/chat",
    { text: "státusz", clientId: "teszt-1" });
  assert.equal(c2.userId, c1.userId);

  // Telegram csatorna üzenete ugyanabban a tárban, ext deduppal.
  await srv.handleMessage("státusz", "telegram", undefined,
    { ext: "tg:123:42" });
  await srv.handleMessage("státusz", "telegram", undefined,
    { ext: "tg:123:42" });

  const [, h] = await api("/api/messages?limit=200");
  const users = h.messages.filter((m) => m.role === "user");
  assert.equal(users.filter((m) => m.ext === "web:teszt-1").length, 1);
  assert.equal(users.filter((m) => m.ext === "tg:123:42").length, 1);
  assert.ok(h.messages.some((m) => m.channel === "telegram"));
  assert.ok(h.messages.some((m) => m.channel === "web"));
  const ids = h.messages.map((m) => m.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
  assert.ok(h.messages.every((m) => m.ts && m.thread));

  // after lapozás csak újat ad.
  const [, inc] = await api(`/api/messages?after=${ids[ids.length - 1]}`);
  assert.equal(inc.messages.length, 0);

  // Szálváltás szinkronban: új szál üres, vissza fő szál előzmény megvan.
  const [, t1] = await api("/api/threads", { thread: "teszt-szál" });
  assert.equal(t1.thread, "teszt-szál");
  assert.equal(t1.messages.length, 0);
  const [, t2] = await api("/api/threads", { thread: "fő" });
  assert.ok(t2.messages.length >= 4);
  assert.ok(t2.threads.some((x) => x.thread === "teszt-szál") ||
    t2.activeThread === "fő");
});
