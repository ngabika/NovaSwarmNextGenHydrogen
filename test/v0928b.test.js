import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PROPOSALS_B, addItem, amountSpike, calendarConflicts, checkPhishing,
  dueStatus, fuelConsumption, handleRound500b, loadStore, markPaid,
  monthlyFixedCost, morningBriefing, parseShoppingList, procrastination,
  reminderSchedule, saveStore, trialWarning, whatNeedsMe,
} from "../dist/server/system/round500b.js";

const TODAY = "2026-12-27";
const tmp = () => mkdtempSync(join(tmpdir(), "ns500b-"));

test("PROPOSALS_B 101-200 teljes, státuszokkal", () => {
  assert.equal(PROPOSALS_B.length, 100);
  assert.equal(PROPOSALS_B[0].id, 101);
  assert.equal(PROPOSALS_B[99].id, 200);
  assert.ok(PROPOSALS_B.every((p) => ["implemented", "prepared-gated", "needs-data"].includes(p.status)));
  assert.ok(PROPOSALS_B.filter((p) => p.status === "implemented").length >= 60);
  assert.equal(PROPOSALS_B.find((p) => p.id === 102).status, "prepared-gated");
});

test("rögzítés parancs + perzisztencia atomikus fájlba", () => {
  const dir = tmp();
  const out = handleRound500b("számla rögzítés Telekom 10135 2026-12-28", { dataDir: dir, today: TODAY });
  assert.match(out, /Telekom/);
  assert.match(out, /10 135 Ft/);
  assert.match(out, /Mentettem/);
  assert.ok(existsSync(join(dir, "round500b.json")));
  const store = loadStore(dir);
  assert.equal(store.items.length, 1);
  assert.equal(store.items[0].recurrence, "havi"); // Telekom sablon
  assert.match(handleRound500b("számlák", { dataDir: dir, today: TODAY }), /nyitott összeg: 10 135 Ft/);
});

test("típusok: kupon/garancia/vizsga rögzítés", () => {
  const dir = tmp();
  assert.match(handleRound500b("kupon rögzítés HappyFood 2000 2026-12-31", { dataDir: dir, today: TODAY }), /kupon/);
  assert.match(handleRound500b("garancia rögzítés Mosógép 2027-06-01", { dataDir: dir, today: TODAY }), /garancia/);
  assert.equal(loadStore(dir).items.length, 2);
});

test("fizetve bizonyíték nélkül nem megerősített, bizonyítékkal fizetve", () => {
  const store = { items: [], shopping: [], fuel: [] };
  addItem(store, { title: "MVM áram", amountFt: 23625, dueDate: "2026-12-29" }, TODAY);
  const un = markPaid(store, "MVM");
  assert.equal(un.status, "paid-unconfirmed");
  assert.equal(dueStatus(un, TODAY).state, "fizetve-nem-megerősített");
  const ok = markPaid(store, "MVM", { source: "sikeres fizetés email", date: TODAY });
  assert.equal(ok.status, "paid");
  assert.equal(dueStatus(ok, TODAY).reminderDue, false);
});

test("lépcsős emlékeztető 7/3/1/0 és lejárt eszkaláció", () => {
  const store = { items: [], shopping: [], fuel: [] };
  const a = addItem(store, { title: "BKM", dueDate: "2027-01-03" }, TODAY);
  assert.equal(dueStatus(a, TODAY).reminderStage, 7);
  assert.deepEqual(reminderSchedule(a), ["2026-12-27", "2026-12-31", "2027-01-02", "2027-01-03"]);
  const late = addItem(store, { title: "Gáz", dueDate: "2026-12-09" }, TODAY);
  const st = dueStatus(late, TODAY);
  assert.equal(st.state, "lejárt");
  assert.equal(st.escalation, 18);
  assert.equal(st.reminderDue, true);
});

test("kiugrás, próbaidő, havi fix költség", () => {
  const store = { items: [], shopping: [], fuel: [] };
  const spike = addItem(store, { title: "Áram", amountFt: 30000, previousAmountFt: 20000, dueDate: "2027-01-10" }, TODAY);
  assert.equal(amountSpike(spike).spike, true);
  assert.equal(amountSpike(spike).pct, 50);
  const trial = addItem(store, { kind: "elofizetes", title: "PróbaApp", amountFt: 2990, dueDate: "2026-12-30", trialEnds: "2026-12-29", recurrence: "havi" }, TODAY);
  assert.match(trialWarning(trial, TODAY), /próbaidő vége/);
  addItem(store, { kind: "biztositas", title: "KGFB", amountFt: 86783, dueDate: "2027-12-12", recurrence: "eves" }, TODAY);
  const m = monthlyFixedCost(store);
  assert.equal(m.totalFt, Math.round(2990 + 86783 / 12));
});

test("phishing: hamis OTP domain magas, hivatalos alacsony", () => {
  const bad = checkPhishing("Azonnal! Fiók zárolva, add meg jelszó: http://otpbank-secure.xyz/login");
  assert.equal(bad.verdict, "magas");
  assert.ok(bad.reasons.length >= 2);
  const good = checkPhishing("Számlád elérhető: https://www.telekom.hu/ugyfelszolgalat");
  assert.equal(good.verdict, "alacsony");
  const mismatch = checkPhishing("https://bit.ly/xyz", { sender: "info@telekom.hu" });
  assert.ok(mismatch.score >= 3);
  assert.match(handleRound500b("phishing ellenőrzés http://nav-visszaterites.example.com", { today: TODAY }), /magas kockázat/);
});

test("briefing és mi kell tőlem bemeneti adatokból", () => {
  const store = { items: [], shopping: [], fuel: [] };
  addItem(store, { title: "Díjbeszedő víz", amountFt: 9340, dueDate: "2026-12-29" }, TODAY);
  const b = morningBriefing({ today: TODAY, store, weather: "2°C, derült",
    events: [{ title: "Munka", start: "2026-12-27T08:00", end: "2026-12-27T16:00" }],
    emails: [{ from: "telekom.hu", subject: "Számla határidő" }] });
  assert.match(b, /Reggeli briefing/);
  assert.match(b, /Díjbeszedő/);
  assert.match(b, /1 sürgős/);
  assert.match(handleRound500b("mi kell tőlem", { store, today: TODAY }), /semmi sürgős/);
  addItem(store, { title: "Lejárt gáz", amountFt: 4321, dueDate: "2026-12-09" }, TODAY);
  assert.match(whatNeedsMe({ today: TODAY, store }), /lejárt tételt/);
});

test("naptárütközés és halogatás", () => {
  const c = calendarConflicts([
    { title: "A", start: "2026-12-28T09:00", end: "2026-12-28T10:00" },
    { title: "B", start: "2026-12-28T09:30", end: "2026-12-28T10:30" },
    { title: "C", start: "2026-12-28T11:00", end: "2026-12-28T12:00" },
  ]);
  assert.equal(c.length, 1);
  assert.match(procrastination([{ title: "Iratok", postponed: 4 }]), /töröljem/);
});

test("üzemanyag-fogyasztás és bevásárlólista összesítő", () => {
  const f = fuelConsumption([
    { date: "2026-12-01", odometerKm: 100000, liters: 40 },
    { date: "2026-12-20", odometerKm: 100500, liters: 35, priceFt: 21000 },
  ]);
  assert.equal(f.avgPer100, 7);
  assert.equal(f.costPerKmFt, 42);
  assert.match(handleRound500b("fogyasztás 500 km 35 liter"), /7\.00 l\/100 km/);
  const list = parseShoppingList("2 tej, kenyér, 1 kg liszt, tej");
  assert.equal(list.find((e) => e.name === "tej").qty, 3);
  const dir = tmp();
  assert.match(handleRound500b("bevásárlólista: tej, tej, kenyér", { dataDir: dir }), /tej: 2/);
  assert.equal(loadStore(dir).shopping.length, 2);
});

test("kapuk őszinték: gmail OAuth, fizetés nem indul, ismeretlen null", () => {
  assert.match(handleRound500b("gmail keresés Telekom számla"), /OAuth/);
  assert.match(handleRound500b("fizess Telekom"), /soha nem indítok/);
  assert.equal(handleRound500b("mesélj egy viccet"), null);
  const store = { items: [], shopping: [], fuel: [] };
  const dir = tmp();
  saveStore(dir, store);
  assert.deepEqual(loadStore(dir), store);
});
