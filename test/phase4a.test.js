// 0.9.3-A tesztek: ágensek/hierarchia, Felügyelő, delegálás, wizard, i18n, Kanban.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns093a-"));
process.env.NOVASWARM_DATA_DIR = path.join(dir, "data");
process.env.NOVASWARM_FRONTEND_DIR = path.join(dir, "no-frontend-build"); // legacy PAGE teszt, build-sorrendtől függetlenül
process.env.NOVASWARM_CONFIG = path.join(dir, "config.json");
process.env.PORT = "0";
const p4 = await import("../dist/server/agents/phase4a.js");
const srv = await import("../dist/server/index.js");

// HTTP bekötés először (server saját ctx-e), utána egységtesztek friss DB-vel.
test("HTTP: wizard sorrend-kapu, kulcs csak vaultba, panel adat minta nélkül", async () => {
  await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const j = async (p, body, cookie) => {
    const r = await fetch(base + p, { method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return [r, await r.json().catch(() => ({}))];
  };
  try {
    let [r, d] = await j("/api/phase4a");
    assert.equal(r.status, 401); // auth fail-closed a wizard/panel előtt is
    [r] = await j("/api/setup", { password: "teszt-jelszo-123" });
    assert.equal(r.status, 200);
    const cookie = r.headers.get("set-cookie").split(";")[0];
    [r, d] = await j("/api/phase4a", null, cookie);
    assert.equal(r.status, 200);
    assert.equal(d.agents.length, 1); // csak a technikai Felügyelő, nincs minta-ágens
    assert.equal(d.agents[0].technical, true);
    assert.deepEqual(d.kanban, { todo: [], in_progress: [], done: [] });
    assert.equal(d.auditor.status, "not-checked");
    assert.equal(d.wizard.done, false);
    // Sorrend-kapu: provider nyelv előtt tilos.
    [r, d] = await j("/api/wizard", { step: "provider", ollamaOnly: true }, cookie);
    assert.equal(r.status, 400); assert.match(d.error, /sorrend-kapu/);
    [r, d] = await j("/api/wizard", { step: "language", language: "de" }, cookie);
    assert.equal(r.status, 200);
    [r, d] = await j("/api/wizard",
      { step: "provider", provider: "openai", apiKey: "teszt-openai-kulcs-123" }, cookie);
    assert.equal(r.status, 200);
    assert.ok(!JSON.stringify(d).includes("teszt-openai-kulcs"), "kulcs a válaszban");
    const cfgFile = fs.readFileSync(path.join(dir, "config.json"), "utf8");
    assert.ok(!cfgFile.includes("teszt-openai-kulcs"), "kulcs plain a configban");
    assert.match(cfgFile, /"vault"/);
    [r] = await j("/api/wizard", { step: "telegram", skip: true }, cookie);
    assert.equal(r.status, 200);
    [r, d] = await j("/api/wizard",
      { step: "intro", text: "Szoftverfejlesztő vagyok, kódot írok és GitHubon dolgozom." }, cookie);
    assert.equal(r.status, 200);
    assert.equal(d.wizard.recommendation.archetype, "developer");
    [r, d] = await j("/api/wizard",
      { step: "firstAgent", archetype: "developer" }, cookie);
    assert.equal(r.status, 200);
    [r, d] = await j("/api/wizard", { step: "hostGate", allow: false }, cookie);
    assert.equal(r.status, 200); assert.equal(d.wizard.done, true);
    [r, d] = await j("/api/phase4a", null, cookie);
    assert.equal(d.language, "de");
    assert.equal(d.providerKeysConfigured.openai, true);
    assert.ok(d.agents.some((a) => a.name === "Entwickler-Copilot"));
    [r, d] = await j("/api/chat", { text: "/kanban" }, cookie);
    assert.match(d.reply, /Zu erledigen \(0\)/); // i18n hatás a felületen
    [r, d] = await j("/api/auditor/check", {}, cookie);
    assert.equal(r.status, 200); assert.equal(typeof d.ok, "boolean");
  } finally { srv.server.close(); }
});

let cfg, audits, memories, auditEntries;
function setup(over = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE messages(id INTEGER PRIMARY KEY, ts TEXT, channel TEXT, role TEXT, text TEXT);
    CREATE TABLE memories(id INTEGER PRIMARY KEY, ts TEXT, text TEXT, source TEXT);`);
  cfg = { language: "hu", rootAccess: false, ...over };
  audits = []; memories = []; auditEntries = [];
  p4.initPhase4a({ cfg, db, audit: (e, d) => audits.push([e, d]),
    saveCfg: () => {}, auditVerify: () => ({ ok: true, count: audits.length }),
    auditEntries: () => auditEntries,
    memorySave: (text, source) => {
      const r = db.prepare("INSERT INTO memories(ts,text,source) VALUES(?,?,?)")
        .run(new Date().toISOString(), text, source);
      memories.push([text, source]); return Number(r.lastInsertRowid);
    },
    setSecret: (f, v) => { cfg[f] = v; },
    setHostGate: (on) => { cfg.rootAccess = !!on; } });
  return db;
}

test("nincs minta-adat; Felügyelő állandó technikai szerep", () => {
  setup();
  const agents = p4.listAgents();
  assert.equal(agents.length, 1);
  assert.equal(agents[0].name, "Felügyelő");
  assert.equal(agents[0].technical, true);
  assert.deepEqual(p4.kanbanBoard(), { todo: [], in_progress: [], done: [] });
  assert.equal(p4.listDelegations().length, 0);
  assert.equal(p4.deleteAgent("Felügyelő").ok, false);
  assert.equal(p4.updateAgent("Felügyelő", { active: false }).ok, false);
  const st = p4.auditorStatus();
  assert.equal(st.status, "not-checked"); assert.equal(st.ok, null);
  assert.match(st.label, /Nincs ellenőrizve/);
});

test("hierarchia: ciklus és ön-felettes blokkolva, org-chart beágyazott", () => {
  setup();
  const a = p4.createAgent({ name: "Főnök", role: "koordinátor" }).agent;
  const b = p4.createAgent({ name: "Közép", supervisorId: a.id }).agent;
  const c = p4.createAgent({ name: "Beosztott", supervisor: "Közép" }).agent;
  assert.equal(c.supervisorId, b.id);
  const cyc = p4.updateAgent(a.id, { supervisorId: c.id });
  assert.equal(cyc.ok, false); assert.match(cyc.error, /ciklus/);
  assert.equal(p4.getAgent(a.id).supervisorId, null); // nem íródott át
  assert.match(p4.updateAgent(a.id, { supervisorId: a.id }).error, /saját felettese/);
  assert.equal(p4.createAgent({ name: "X", supervisorId: 999 }).ok, false);
  assert.equal(p4.createAgent({ name: "főnök" }).ok, false); // duplikált név
  const chart = p4.orgChart();
  const root = chart.find((x) => x.name === "Főnök");
  assert.equal(root.children[0].name, "Közép");
  assert.equal(root.children[0].children[0].name, "Beosztott");
  assert.match(p4.orgChartText(), /- Beosztott/);
});

test("ágens-engedélyeknek valós kapu-hatása van", () => {
  setup();
  p4.createAgent({ name: "Munkás", searchAllowed: true, hostAllowed: false });
  assert.equal(p4.agentCan("Munkás", "search").allowed, true);
  assert.equal(p4.agentCan("Munkás", "host").allowed, false); // globális kapu KI
  cfg.rootAccess = true;
  assert.match(p4.agentCan("Munkás", "host").reason, /host-engedélye KI/);
  // 0.9.15: szerver eszközöknél az egyetlen globális root kapu dönt
  assert.equal(p4.phase4aHostToolAllowed(), true);
  p4.updateAgent("Munkás", { hostAllowed: true });
  assert.equal(p4.agentCan("Munkás", "host").allowed, true);
  assert.equal(p4.phase4aHostToolAllowed(), true);
  p4.updateAgent("Munkás", { active: false });
  assert.equal(p4.agentCan("Munkás", "search").allowed, false);
  cfg.rootAccess = false;
  assert.equal(p4.phase4aHostToolAllowed(), false);
});

test("delegálás név szerint célba ér, lezárás válasszal, összefoglaló", () => {
  setup();
  p4.createAgent({ name: "Koordinátor" });
  p4.createAgent({ name: "Kutató" });
  p4.createAgent({ name: "Alvó", active: false });
  assert.equal(p4.delegateMessage({ to: "NincsIlyen", text: "x" }).ok, false);
  assert.match(p4.delegateMessage({ to: "Alvó", text: "x" }).error, /inaktív/);
  const r = p4.delegateMessage({ from: "Koordinátor", to: "kutató", text: "Nézz utána X-nek" });
  assert.equal(r.ok, true); assert.equal(r.message.status, "delivered");
  const inbox = p4.inboxFor("Kutató", { unreadOnly: true });
  assert.equal(inbox.messages.length, 1);
  assert.equal(inbox.messages[0].text, "Nézz utána X-nek");
  assert.equal(p4.completeDelegation(r.message.id,
    { by: "Koordinátor", result: "kész" }).ok, false); // csak címzett zárhat
  const done = p4.completeDelegation(r.message.id,
    { by: "Kutató", result: "X megvan.", evidence: "tool.call@teszt" });
  assert.equal(done.ok, true);
  const reply = p4.inboxFor("Koordinátor").messages;
  assert.equal(reply.length, 1); assert.equal(reply[0].kind, "result");
  const sum = p4.coordinatorSummary();
  assert.equal(sum.coordinator, "Koordinátor");
  assert.equal(sum.done, 1); assert.equal(sum.perAgent["Kutató"].done, 1);
});

test("Felügyelő: bizonyíték nélküli siker-állítás jelölve, bizonyítékkal nem", () => {
  const db = setup();
  const ts = new Date().toISOString();
  db.prepare("INSERT INTO messages(ts,channel,role,text) VALUES(?,?,?,?)")
    .run(ts, "web", "assistant", "Telepítettem a programot, minden kész van.");
  let r = p4.runAuditorCheck();
  assert.equal(r.ok, false);
  assert.ok(r.findings.some((f) => f.type === "unproven-claim"));
  assert.equal(p4.auditorStatus().status, "discrepancy");
  assert.match(p4.auditorStatus().label, /Eltérés/);
  // Ugyanaz az állítás eszköz-audit bizonyítékkal: nincs jelölés.
  const db2 = setup();
  db2.prepare("INSERT INTO messages(ts,channel,role,text) VALUES(?,?,?,?)")
    .run(ts, "web", "assistant", "Telepítettem a programot.");
  auditEntries = [{ ts: new Date(Date.parse(ts) - 120000).toISOString(),
    event: "tool.call", detail: "run_command" }];
  r = p4.runAuditorCheck();
  assert.equal(r.ok, true);
  assert.equal(p4.auditorStatus().status, "ok");
  assert.match(p4.auditorStatus().label, /Minden rendben/);
  // Tiszta mag + delegálás-eredmény bizonyíték nélkül.
  assert.equal(p4.auditClaims([{ text: "Elmentettem.", evidence: [] }]).length, 1);
  assert.equal(p4.auditClaims([{ text: "Elmentettem.", evidence: ["memory.save#1"] }]).length, 0);
  assert.equal(p4.auditClaims([{ text: "Szia, miben segíthetek?", evidence: [] }]).length, 0);
});

test("wizard: sorrend, kapuk, ollama-only, ajánlás, egyetlen kész-állapot", () => {
  setup();
  assert.equal(p4.wizardState().done, false);
  assert.match(p4.wizardAdvance("intro", { text: "x".repeat(20) }).error, /sorrend-kapu/);
  assert.equal(p4.wizardAdvance("language", { language: "xx" }).ok, false);
  assert.equal(p4.wizardAdvance("language", { language: "hu" }).ok, true);
  assert.equal(p4.wizardAdvance("provider", { provider: "gemini" }).ok, false); // kulcs nélkül nem lép
  assert.equal(p4.wizardAdvance("provider", { ollamaOnly: true, ollamaModel: "llama3.2:3b" }).ok, true);
  assert.equal(cfg.ollamaOnly, true); assert.equal(cfg.ollamaModel, "llama3.2:3b");
  assert.equal(p4.wizardAdvance("telegram", {}).ok, false); // token vagy skip kell
  assert.equal(p4.wizardAdvance("telegram", { skip: true }).ok, true);
  assert.equal(p4.wizardAdvance("intro", { text: "rövid" }).ok, false);
  const intro = "Üzletet vezetek, ügyfelekkel és marketinggel foglalkozom.";
  assert.equal(p4.wizardAdvance("intro", { text: intro }).ok, true);
  assert.deepEqual(memories, [[intro, "wizard-intro"]]); // bemutatkozás memóriába
  assert.equal(p4.wizardState().recommendation.archetype, "business");
  assert.equal(p4.archetypeList().find((a) => a.recommended).id, "business");
  assert.equal(p4.wizardAdvance("firstAgent", { archetype: "business" }).ok, true);
  const first = p4.getAgent(p4.wizardState().firstAgentId);
  assert.equal(first.name, "Üzleti/Stratégiai Tanácsadó");
  assert.equal(p4.wizardAdvance("hostGate", {}).ok, false); // explicit válasz kell
  assert.equal(p4.wizardAdvance("hostGate", { allow: true }).ok, true);
  assert.equal(cfg.rootAccess, true); // host kapu valós hatása
  assert.equal(p4.wizardComplete(), true);
  assert.equal(p4.wizardAdvance("language", { language: "en" }).ok, false);
  assert.equal(p4.recommendArchetype("Szervert üzemeltetek Linuxon.").archetype, "sysadmin");
  assert.equal(p4.recommendArchetype("Csak beszélgetni szeretnék.").archetype, "general");
});

test("wizard API kulcs: csak setSecret úton, állapotban/auditban nincs", () => {
  setup();
  p4.wizardAdvance("language", { language: "en" });
  const r = p4.wizardAdvance("provider",
    { provider: "anthropic", apiKey: "teszt-anthropic-kulcs-456" });
  assert.equal(r.ok, true);
  assert.equal(cfg.anthropicKey, "teszt-anthropic-kulcs-456");
  assert.ok(!JSON.stringify(cfg.wizard).includes("teszt-anthropic"));
  assert.ok(!JSON.stringify(audits).includes("teszt-anthropic"));
  assert.equal(p4.phase4aSettingsView().providerKeysConfigured.anthropic, true);
  assert.ok(!JSON.stringify(p4.phase4aSettingsView()).includes("teszt-anthropic"));
});

test("i18n: 11 nyelv minden kulcsa megvan, fallback jelölt, ar RTL", () => {
  setup();
  assert.equal(p4.LOCALES.length, 11);
  for (const lang of p4.LOCALES) {
    assert.deepEqual(Object.keys(p4.I18N[lang]).sort(), [...p4.I18N_KEYS].sort(), lang);
    for (const k of p4.I18N_KEYS) assert.ok(p4.I18N[lang][k].trim(), `${lang}.${k}`);
  }
  assert.equal(p4.translate("de", "settings"), "Einstellungen");
  assert.equal(p4.translate("ja", "kanban"), "カンバン");
  assert.equal(p4.LOCALE_META.ar.dir, "rtl");
  const partial = { hu: {}, en: { chat: "Chat" } };
  assert.equal(p4.translate("hu", "chat", partial), "Chat (en)"); // őszinte jelölés
  assert.equal(p4.translate("hu", "nincsIlyenKulcs"), "⟦nincsIlyenKulcs⟧");
  assert.equal(p4.setLanguage("fr").ok, true);
  assert.equal(p4.t("settings"), "Paramètres");
  assert.equal(p4.setLanguage("xx").ok, false);
});

test("Kanban: CRUD, mozgatás, ágens-hozzárendelés", () => {
  setup();
  p4.createAgent({ name: "Dolgozó" });
  assert.equal(p4.createCard({ title: "" }).ok, false);
  assert.equal(p4.createCard({ title: "X", agent: "NincsIlyen" }).ok, false);
  const c = p4.createCard({ title: "Első feladat", agent: "Dolgozó" }).card;
  assert.equal(c.status, "todo"); assert.equal(c.agent, "Dolgozó");
  assert.equal(p4.moveCard(c.id, "in_progress").card.status, "in_progress");
  assert.equal(p4.moveCard(c.id, "rossz").ok, false);
  assert.equal(p4.moveCard(c.id, "done").card.status, "done");
  const board = p4.kanbanBoard();
  assert.equal(board.done.length, 1); assert.equal(board.todo.length, 0);
  assert.match(p4.kanbanText(), /Kész \(1\):\n  #\d+ Első feladat \[Dolgozó\]/);
  assert.equal(p4.updateCard(c.id, { agent: null }).card.agent, null);
  assert.equal(p4.deleteCard(c.id).ok, true);
  assert.equal(p4.listCards().length, 0);
});

test("deterministic parancsok és modell-eszközök valós hatással", async () => {
  setup();
  p4.createAgent({ name: "Koordinátor" });
  p4.createAgent({ name: "Kutató" });
  assert.match(await p4.phase4aDeterministic("/agents"), /Koordinátor/);
  assert.match(await p4.phase4aDeterministic("delegálás @Kutató: keresd meg X-et"),
    /Delegálva: #\d+ -> Kutató/);
  assert.equal(p4.inboxFor("Kutató").messages.length, 1);
  assert.match(await p4.phase4aDeterministic("/delegálások"), /függőben 1/);
  assert.equal(await p4.phase4aDeterministic("sima csevegés"), null);
  const tools = Object.fromEntries(p4.phase4aTools().map((x) => [x.name, x]));
  assert.match(await tools.kanban_add.call({ title: "Eszköz-kártya", agent: "Kutató" }),
    /Kártya #\d+ \(todo\)/);
  const card = p4.listCards()[0];
  assert.match(await tools.kanban_move.call({ id: card.id, status: "done" }), /-> done/);
  assert.match(await tools.auditor_check.call({}), /"checkedAt"/);
  assert.ok(p4.phase4aStatusLines().some((l) => l.startsWith("Ágensek: 2")));
});
