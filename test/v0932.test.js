// 0.9.32 Google MCP tesztek: beépített MCP bejegyzés, eszközök mock
// fetch-csel, küldés/törlés jóváhagyási kapu, kikapcsolt MCP nem fut,
// titok nem jelenik meg.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0932-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend");
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const gm = await import("../dist/server/system/googleMcp.js");
const p5 = await import("../dist/server/system/phase5b.js");
const srv = await import("../dist/server/index.js");

const jsonRes = (body, status = 200) => ({ ok: status < 300, status,
  json: async () => body, text: async () => JSON.stringify(body) });
const cfg = (over = {}) => ({ mcpServers: [], lockdown: false,
  googleClientId: "client-123", googleClientSecret: "SECRET-1",
  googleRefreshToken: "REFRESH-1", googleAccessToken: "ACCESS-1",
  googleTokenExpiresAt: new Date(Date.now() + 3600e3).toISOString(),
  googleScopes: p5.ALL_GOOGLE_SCOPES, ...over });

test("verzió 0.9.32, Google MCP bejegyzés az MCP listában", async () => {
  assert.equal(srv.VERSION, "0.9.41");
  const entry = (srv.cfg.mcpServers || []).find((x) => x.builtin === "google");
  assert.ok(entry, "google MCP bejegyzés megvan");
  assert.match(entry.description, /Gmail.*Kontaktok/);
  assert.match(await srv.handleMessage("google mcp", "web"),
    /Google MCP: BE kapcsolva.*33 eszköz/);
});

test("google mcp: eszközlista minden szolgáltatásra", () => {
  const c = cfg(); gm.ensureGoogleMcpEntry(c);
  const tools = gm.googleMcpTools(c, {});
  const names = tools.map((t) => t.name);
  for (const n of ["google__gmail_search", "google__gmail_send",
    "google__calendar_list", "google__contacts_search",
    "google__drive_search", "google__docs_read", "google__sheets_read",
    "google__slides_read", "google__tasks_list", "google__forms_read",
    "google__photos_list", "google__google_api"])
    assert.ok(names.includes(n), n);
  assert.equal(tools.length, 33);
});

test("google mcp: kontakt és gmail keresés mock fetch-csel", async () => {
  const c = cfg(); gm.ensureGoogleMcpEntry(c);
  const seen = [];
  const fetchImpl = async (url, opts) => { seen.push([url, opts]);
    if (url.includes("people:searchContacts"))
      return jsonRes({ results: [{ person: { names: [{ displayName: "Teszt Elek" }] } }] });
    if (url.includes("/messages?"))
      return jsonRes({ messages: [{ id: "m1" }] });
    if (url.includes("/messages/m1"))
      return jsonRes({ snippet: "szia", labelIds: ["UNREAD"],
        payload: { headers: [{ name: "From", value: "a@b.hu" },
          { name: "Subject", value: "Tárgy" }, { name: "Date", value: "2026-12-27" }] } });
    return jsonRes({});
  };
  const contacts = await gm.callGoogleMcpTool("contacts_search",
    { query: "Teszt" }, { cfg: c, fetchImpl });
  assert.match(contacts, /Teszt Elek/);
  const gmail = await gm.callGoogleMcpTool("gmail_search",
    { query: "számla" }, { cfg: c, fetchImpl });
  assert.match(gmail, /a@b\.hu \| Tárgy \[olvasatlan\]/);
  assert.match(seen[0][1].headers.authorization, /^Bearer /);
  assert.doesNotMatch(contacts + gmail, /ACCESS-1|SECRET-1/);
});

test("google mcp: küldés és törlés csak jóváhagyással", async () => {
  const c = cfg(); gm.ensureGoogleMcpEntry(c);
  let calls = 0;
  const fetchImpl = async () => { calls++; return jsonRes({ id: "sent1" }); };
  const no = await gm.callGoogleMcpTool("gmail_send",
    { to: "a@b.hu", subject: "Szia", body: "x" }, { cfg: c, fetchImpl });
  assert.match(no, /JÓVÁHAGYÁS KELL/); assert.equal(calls, 0);
  const del = await gm.callGoogleMcpTool("calendar_delete",
    { id: "e1" }, { cfg: c, fetchImpl });
  assert.match(del, /JÓVÁHAGYÁS KELL/); assert.equal(calls, 0);
  const yes = await gm.callGoogleMcpTool("gmail_send",
    { to: "a@b.hu", subject: "Szia", body: "x", approved: true },
    { cfg: c, fetchImpl });
  assert.match(yes, /Email elküldve.*sent1/); assert.equal(calls, 1);
});

test("google mcp: kikapcsolva nem fut, bekötés nélkül őszinte", async () => {
  const off = cfg(); const e = gm.ensureGoogleMcpEntry(off);
  e.enabled = false;
  assert.equal(gm.googleMcpTools(off, {}).length, 0);
  assert.match(await gm.callGoogleMcpTool("contacts_search", {},
    { cfg: off, fetchImpl: async () => jsonRes({}) }), /ki van kapcsolva/);
  const bare = { mcpServers: [], lockdown: false };
  gm.ensureGoogleMcpEntry(bare);
  let calls = 0;
  const r = await gm.callGoogleMcpTool("gmail_search", {},
    { cfg: bare, fetchImpl: async () => { calls++; return jsonRes({}); } });
  assert.match(r, /nincs bekötve/); assert.equal(calls, 0);
});

test("google mcp: általános API csak googleapis.com, írás jóváhagyással", async () => {
  const c = cfg(); gm.ensureGoogleMcpEntry(c);
  const fetchImpl = async () => jsonRes({ ok: 1 });
  assert.match(await gm.callGoogleMcpTool("google_api",
    { url: "https://evil.example/x" }, { cfg: c, fetchImpl }),
    /csak https:\/\/\*\.googleapis\.com/);
  assert.match(await gm.callGoogleMcpTool("google_api",
    { method: "POST", url: "https://www.googleapis.com/drive/v3/files",
      body: {} }, { cfg: c, fetchImpl }), /JÓVÁHAGYÁS KELL/);
  assert.match(await gm.callGoogleMcpTool("google_api",
    { url: "https://www.googleapis.com/drive/v3/about" },
    { cfg: c, fetchImpl }), /Google API válasz/);
});

test("google: auth URL minden scope-pal", () => {
  const r = p5.buildGoogleAuthUrl({ clientId: "client-123",
    redirectUri: "http://127.0.0.1:3000/oauth", state: "s" });
  const scope = new URL(r.url).searchParams.get("scope");
  for (const part of ["gmail.modify", "gmail.send", "auth/calendar",
    "auth/contacts", "auth/drive", "auth/documents", "auth/spreadsheets",
    "auth/presentations", "auth/tasks", "forms.body", "photoslibrary"])
    assert.match(scope, new RegExp(part.replace(".", "\\.")));
  assert.equal(Object.keys(p5.GOOGLE_SERVICES).length, 22);
});

const bm = await import("../dist/server/system/builtinMcp.js");
const ph2 = await import("../dist/server/skills/phase2.js");

test("builtin mcp: csoportok menüben, kikapcsolt csoport eszköze nem él", async () => {
  const names = (srv.cfg.mcpServers || []).map((x) => x.name);
  for (const n of ["google", "otthon", "bongeszo", "fajlok", "rendszer",
    "memoria", "ugynokok"]) assert.ok(names.includes(n), n);
  const c = { mcpServers: [] };
  bm.ensureBuiltinMcpEntries(c);
  const tools = [{ name: "ha_report" }, { name: "browser_open" },
    { name: "create_skill" }, { name: "save_memory" }];
  assert.equal(bm.gateToolsByMcp(c, tools).length, 4);
  c.mcpServers.find((x) => x.builtin === "otthon").enabled = false;
  const gated = bm.gateToolsByMcp(c, tools).map((t) => t.name);
  assert.ok(!gated.includes("ha_report"));
  assert.ok(gated.includes("create_skill")); // meta-mag marad
  assert.match(await srv.handleMessage("mcp csoportok", "web"),
    /Otthon MCP[\s\S]*Magban marad/);
});

test("builtin skill: seed a Skill menübe, áfa/bmi skill fut", async () => {
  const r = await ph2.seedBuiltinSkills();
  assert.equal(r.total, 25); // 0.9.41: +4 growth skill
  const names = ph2.listSkills().map((s) => s.name);
  for (const n of ["szamologep", "afa-szamolo", "bmi-szamolo",
    "szazalek-szamolo", "egysegar-szamolo"]) assert.ok(names.includes(n), n);
  const detail = ph2.skillDetail("afa-szamolo");
  assert.match(detail.description, /ÁFA/);
  assert.equal(detail.enabled, true, detail.error);
});
