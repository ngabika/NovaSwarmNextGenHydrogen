// 0.9.25c regressziók: szélső esetek a browser/action/phase4a/phase2/
// phase4c/phase4b modulokban (valós hibák, egyenként bizonyítva).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const browser = await import("../dist/server/system/browser.js");
const action = await import("../dist/server/system/action.js");
const p4a = await import("../dist/server/agents/phase4a.js");
const p2 = await import("../dist/server/skills/phase2.js");
const p4c = await import("../dist/server/memory/phase4c.js");
const p4b = await import("../dist/server/providers/phase4b.js");

// ---- browser.ts ----
test("1. normalizeBrowserUrl: hibás URL nem dob, idegen séma nem mangolódik", () => {
  for (const u of ["example.com:99999", "example.com:abc",
      "https://[::1", "localhost:99999", "ftp://example.com/x",
      "ws://example.com", "mailto:a@b.com",
      "chrome-extension://abc/page.html", "blob:https://example.com/id"])
    assert.match(browser.normalizeBrowserUrl(u), /duckduckgo\.com\/\?q=/, u);
  assert.equal(browser.normalizeBrowserUrl("example.com:8080/x"),
    "http://example.com:8080/x");
  assert.equal(browser.normalizeBrowserUrl("localhost:3000"),
    "http://localhost:3000/");
  assert.equal(browser.normalizeBrowserUrl("[::1]:8080"),
    "http://[::1]:8080/");
});

test("2. isBrowserRequest: fül zárása/váltása név szerint is", () => {
  assert.deepEqual(browser.isBrowserRequest("zárd be a GitHub fület"),
    { action: "closetab", ref: "GitHub" });
  assert.deepEqual(browser.isBrowserRequest("válts a GitHub fülre"),
    { action: "switchtab", ref: "GitHub" });
  assert.deepEqual(browser.isBrowserRequest("zárd be a 2. fület"),
    { action: "closetab", ref: "2" });
  assert.deepEqual(browser.isBrowserRequest("zárd be a fület"),
    { action: "closetab", ref: "" });
});

// ---- action.ts ----
test("3. kereső-parser: érvénytelen entitás nem dob, nincs dupla dekódolás", () => {
  const hits = action.parseDuckDuckGoHtml(
    `<a class="result__a" href="https://x.hu/">Alma &#x110000; &amp;lt;tag&amp;gt;</a>`);
  assert.equal(hits.length, 1);
  assert.match(hits[0].title, /Alma � &lt;tag&gt;/);
});

test("4. kereső-parser: attribútum-sorrend és extra b_algo osztály", () => {
  const ddg = action.parseDuckDuckGoHtml(
    `<a href='https://x.hu/' class='result__a'>Alma cím</a>`);
  assert.deepEqual(ddg.map((h) => h.url), ["https://x.hu/"]);
  const bing = action.parseBingHtml(
    `<li class="b_algo b_vtl"><h2><a href="https://x.hu/">Alma</a></h2></li>` +
    `<h2><a href="https://widget.hu/">Widget</a></h2>`);
  assert.deepEqual(bing.map((h) => h.url), ["https://x.hu/"]);
});

test("5. hitsRelevant: ékezetes rövid és ragozott keresőszó", () => {
  assert.equal(action.hitsRelevant("víz",
    [{ title: "Vízállás jelentés" }]), true);
  assert.equal(action.hitsRelevant("almát",
    [{ title: "Alma ára" }]), true);
  assert.equal(action.hitsRelevant("víz",
    [{ title: "Időjárás holnap" }]), false);
  assert.equal(action.hitsRelevant("autó",
    [{ title: "Autizmus kutatás" }]), false);
});

test("6. parseDailyCron: egyjegyű perc nem lesz másik óra", () => {
  const j = action.parseDailyCron("minden nap 7:5-kor státusz");
  assert.equal(j.schedule.hour, 7);
  assert.equal(j.schedule.minute, 5);
});

test("7. cleanSearchQuery: hírlevél nem hírszándék", () => {
  assert.equal(action.cleanSearchQuery("hírlevél feliratkozás"),
    "hírlevél feliratkozás");
  assert.match(action.cleanSearchQuery("friss hírek"), /Magyarország$/);
});

test("8. isActionRequest: írjál / add meg / számold ki is cselekvő", () => {
  assert.equal(action.isActionRequest("Írjál egy verset"), true);
  assert.equal(action.isActionRequest("Add meg a címet"), true);
  assert.equal(action.isActionRequest("Számold ki: 2+2"), true);
  assert.equal(action.isActionRequest("Szia, hogy vagy?"), false);
});

// ---- phase4a.ts ----
const db = new DatabaseSync(":memory:");
const cfg4a = { language: "hu", wizard: { step: 0, done: false } };
p4a.initPhase4a({ cfg: cfg4a, db, audit: () => {}, saveCfg: () => {},
  memorySave: () => 1, setSecret: (f, v) => { cfg4a[f] = v; } });

test("9. ágensnév: 1.0 nem id, tisztán numerikusra átnevezni sem lehet", () => {
  assert.equal(p4a.createAgent({ name: "1.0" }).ok, true);
  assert.equal(p4a.getAgent("1.0").name, "1.0");
  assert.equal(p4a.getAgent(1).name, "Felügyelő");
  assert.equal(p4a.createAgent({ name: "Béla" }).ok, true);
  assert.equal(p4a.updateAgent("Béla", { name: "123" }).ok, false);
  assert.equal(p4a.getAgent("Béla").name, "Béla");
});

test("10. Felügyelőnek névvel megadott felettes sem adható", () => {
  assert.equal(p4a.updateAgent("Felügyelő", { supervisor: "Béla" }).ok, false);
  assert.equal(p4a.getAgent("Felügyelő").supervisorId, null);
});

test("11. wizard: __proto__ nem szolgáltató", () => {
  assert.equal(p4a.wizardAdvance("language", { language: "hu" }).ok, true);
  assert.equal(p4a.wizardAdvance("provider",
    { provider: "__proto__", apiKey: "x" }).ok, false);
  assert.equal(p4a.wizardAdvance("provider",
    { provider: "constructor", apiKey: "x" }).ok, false);
  assert.equal(p4a.wizardState().stepName, "provider");
});

test("12. orgChart: ciklikus hierarchia nem tűnik el, JSON-ozható", () => {
  const ins = db.prepare(
    "INSERT INTO agents(name,supervisor_id,active,technical,created,updated) VALUES(?,NULL,1,0,'','')");
  const a = Number(ins.run("CiklusA").lastInsertRowid);
  const b = Number(ins.run("CiklusB").lastInsertRowid);
  db.prepare("UPDATE agents SET supervisor_id=? WHERE id=?").run(b, a);
  db.prepare("UPDATE agents SET supervisor_id=? WHERE id=?").run(a, b);
  assert.match(p4a.orgChartText(), /CiklusA/);
  assert.match(p4a.orgChartText(), /CiklusB/);
  assert.doesNotThrow(() => JSON.stringify(p4a.orgChart()));
});

// ---- phase2.ts ----
test("13. validateCode: felhasználói részlet minden eltolásban tiltott", () => {
  const u = "0123456789ABCDEFGHIJ";
  assert.ok(p2.validateCode(
    `export default function(){ return "${u.slice(3, 15)}" }`, u));
  assert.equal(p2.validateCode(
    "export default function(input){ return String(input.text || '') }", u),
    null);
});

test("14. számológép: csonka/záratlan kifejezés hiba, százalék utótag", () => {
  const calc = new Function(
    p2.SKILL_TEMPLATES[0].code.replace("export default", "return"))();
  assert.throws(() => calc({ expression: "2+3 4" }), /hibás kifejezés/);
  assert.throws(() => calc({ expression: "(2+3" }), /hibás kifejezés/);
  assert.throws(() => calc({ expression: "2+" }), /hibás kifejezés/);
  assert.match(calc({ expression: "50%" }), /= 0\.5$/);
  assert.match(calc({ expression: "50%+10" }), /= 10\.5$/);
  assert.match(calc({ expression: "10%3" }), /= 1$/);
  assert.match(calc({ expression: "19+23" }), /= 42$/);
});

test("15. skill sablon: parancs-előtag kettőspont nélkül is levágódik", () => {
  const byKind = (k) => p2.SKILL_TEMPLATES.find((t) => t.kind === k);
  assert.equal(byKind("reverse").inputFrom("fordítsd meg alma").text, "alma");
  assert.equal(byKind("upper").inputFrom("nagybetűsítsd alma").text, "alma");
  assert.equal(byKind("wordcount")
    .inputFrom("hány szó alma körte szilva").text, "alma körte szilva");
  assert.equal(byKind("wordcount")
    .inputFrom("hány szó ez: egy kettő három").text, "egy kettő három");
});

// ---- phase4c.ts ----
test("16. vektor-memória: hash-ütközés önmagában nem találat, limit védett", () => {
  const vm = new p4c.VectorMemory();
  vm.add(1, "szilva könyv");
  assert.deepEqual(vm.search("írás"), []); // korábban tfidf=0, score>0 volt
  vm.add(2, "alma körte");
  vm.add(3, "alma szilva");
  assert.equal(vm.search("alma", -1).length, 0);
  assert.equal(vm.search("alma", 0).length, 0);
  assert.equal(vm.search("alma", 1).length, 1);
});

test("17. MessageStore: limit=0 és negatív limit üres listát ad", () => {
  const store = new p4c.MessageStore();
  store.add({ channel: "web", role: "user", text: "a" });
  store.add({ channel: "web", role: "user", text: "b" });
  assert.deepEqual(store.list({ limit: 0 }), []);
  assert.deepEqual(store.list({ limit: -1 }), []);
  assert.equal(store.list({ limit: 1 })[0].text, "b");
});

test("18. validateCronJob: perc elhagyható, végtelen intervallum tilos", () => {
  assert.equal(p4c.validateCronJob({ name: "x", action: "y",
    schedule: { type: "daily", hour: 7 } }).ok, true);
  assert.equal(p4c.validateCronJob({ name: "x", action: "y",
    schedule: { type: "interval", intervalMinutes: Infinity } }).ok, false);
  assert.equal(p4c.validateCronJob({ name: "x", action: "y",
    schedule: { type: "weekly", hour: 7, weekday: 1.5 } }).ok, false);
});

test("19. verzió: SemVer prerelease sorrend, szemét utótag elutasítva", () => {
  assert.equal(p4c.compareVersions("1.0.0-alpha.2", "1.0.0-alpha.10"), -1);
  assert.equal(p4c.compareVersions("1.0.0-alpha", "1.0.0-alpha.1"), -1);
  assert.equal(p4c.compareVersions("1.0.0+build5", "1.0.0"), 0);
  assert.equal(p4c.parseVersion("1.2.3.4"), null);
  assert.equal(p4c.parseVersion("1.2.3garbage"), null);
});

test("20. Obsidian: sortörés nem injektál frontmatter-kulcsot/címsort", () => {
  const md = p4c.obsidianNote({ title: "Cím\n# Hamis", body: "x",
    source: "a\nadmin: true", links: ["x\n- [[y]]"], tags: ["!!alma!!"] });
  assert.doesNotMatch(md, /^admin:/m);
  assert.doesNotMatch(md, /^# Hamis$/m);
  assert.match(md, /tags: \[alma\]/);
});

test("21. tiltott zóna: .envrc, .github/actions, private.key.txt", () => {
  assert.ok(p4c.forbiddenZone(".envrc"));
  assert.ok(p4c.forbiddenZone(".github/actions/x/action.yml"));
  assert.ok(p4c.forbiddenZone("private.key.txt"));
  assert.equal(p4c.forbiddenZone("src/app.js"), null);
});

test("22. backup: ütemezési pont számít, label nem lép ki, nincs félkész mappa", () => {
  const due = p4c.backupDue({ schedule: "daily", hour: 2,
    lastBackupAt: new Date(2026, 11, 26, 3, 0),
    now: new Date(2026, 11, 27, 2, 30) });
  assert.equal(due.due, true);
  const notDue = p4c.backupDue({ schedule: "daily", hour: 2,
    lastBackupAt: new Date(2026, 11, 27, 2, 15),
    now: new Date(2026, 11, 27, 2, 30) });
  assert.equal(notDue.due, false);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ns0925c-"));
  const src = path.join(tmp, "adat.txt");
  fs.writeFileSync(src, "adat");
  const root = path.join(tmp, "backups");
  const bk = p4c.createBackup({ files: [src], backupRoot: root,
    label: "../../evil" });
  assert.equal(bk.ok, true);
  assert.equal(path.dirname(bk.dir), root);
  const root2 = path.join(tmp, "backups2");
  const bad = p4c.createBackup({ files: [path.join(tmp, "nincs.txt")],
    backupRoot: root2 });
  assert.equal(bad.ok, false);
  assert.equal(fs.existsSync(root2), false);
});

// ---- phase4b.ts ----
const lockdownCalls = [];
const cfg4b = {
  providerKeys: { gemini: ["k1", "k2"] },
  providerKeyIndex: { gemini: -1 },
  ollamaUrl: "http://127.0.0.1:11434", ollamaModel: "m",
  modelRefresh: { lastAt: "garbage", intervalDays: 7 },
};
p4b.initPhase4b({ cfg: cfg4b, saveCfg: () => {}, audit: () => {},
  setLockdown: (v, s) => lockdownCalls.push([v, s]) });

test("23. kulcs-pool: negatív/tört perzisztált index is valós kulcsot ad", () => {
  const first = p4b.nextKey("gemini");
  assert.equal(first.index, 1);
  assert.equal(first.key, "k2");
  cfg4b.providerKeyIndex.gemini = 1.5;
  assert.equal(p4b.nextKey("gemini").key, "k2");
  cfg4b.providerKeyIndex.gemini = -3;
  assert.equal(p4b.poolStatus().gemini.nextIndex, 1);
});

test("24. modellfrissítés: sérült lastAt esedékes, nextRefreshAt nem dob", () => {
  assert.equal(p4b.refreshDue(), true);
  assert.equal(p4b.nextRefreshAt(), null);
});

test("25. vészleállító: inaktív feloldás nem old fel más lockdownt", () => {
  const r = p4b.emergencyResume("test");
  assert.equal(r.unchanged, true);
  assert.deepEqual(lockdownCalls, []);
  p4b.emergencyStop("test");
  assert.deepEqual(lockdownCalls.at(-1), [true, "emergency:test"]);
  p4b.emergencyResume("test");
  assert.deepEqual(lockdownCalls.at(-1), [false, "emergency-resume:test"]);
});

test("26. beállítások: Ollama leválasztható, prioritás/kvóta védett", () => {
  const r = p4b.applyPhase4bSettings({ ollamaUrl: "" });
  assert.ok(r.changed.includes("ollamaUrl"));
  assert.equal(cfg4b.ollamaUrl, "");
  assert.equal(p4b.setManualPriority("gemini", "model-x").ok, false);
  assert.deepEqual(
    p4b.setManualPriority("gemini", ["a", "a", "b"]).manual, ["a", "b"]);
  assert.equal(p4b.parseQuotaHeaders(
    { "x-ratelimit-remaining": "abc" }), null);
});
