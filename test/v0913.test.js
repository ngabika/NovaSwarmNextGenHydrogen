// 0.9.16 regresszió: Gábor 2026-12-26 nem látta a webes teszt
// kéréseit/válaszait Telegramon (csak összegző ment ki), és teljes
// router-elemzést kért NovaSwarmtól javaslatokkal.
import test from "node:test";
import assert from "node:assert/strict";

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const __isoDir = fs.mkdtempSync(path.join(os.tmpdir(), "ns-iso-"));
process.env.NOVASWARM_DATA_DIR = path.join(__isoDir, "data");
process.env.NOVASWARM_CONFIG = path.join(__isoDir, "config.json");
const srv = await import("../dist/server/index.js");
const p3 = await import("../dist/server/system/phase3.js");
const { VERSION } = await import("../dist/server/state/index.js");

test("verzió 0.9.34", () => assert.equal(VERSION, "0.9.34"));

test("webes kérés tükröződik Telegramra, telegram/cron nem dupláz", () => {
  assert.equal(srv.shouldMirrorToTelegram("web", "Csinálj backupot"), true);
  assert.equal(srv.shouldMirrorToTelegram("telegram", "Csinálj backupot"), false);
  assert.equal(srv.shouldMirrorToTelegram("cron", "/status"), false);
  assert.equal(srv.shouldMirrorToTelegram("web", "küldj telegram üzenetet: szia"), false);
});

test("hosszú válasz darabolva megy Telegramra", () => {
  const chunks = srv.chunkTelegramText("x".repeat(9000));
  assert.equal(chunks.length, 3);
  assert.ok(chunks.every((c) => c.length <= 3900));
});

const fixture = {
  "Device/DeviceInfo": { DeviceInfo: { ModelName: "Fast5670AX",
    SoftwareVersion: "SGFm100330", UpTime: 123456 } },
  "Device/WiFi/Radio": { Radio: [
    { Enable: true, Channel: 1, AutoChannelEnable: true,
      OperatingChannelBandwidth: "Auto", OperatingStandards: "b,g,n",
      TransmitPower: 100 },
    { Enable: true, Channel: 60, AutoChannelEnable: true,
      OperatingChannelBandwidth: "Auto", OperatingStandards: "a,n,ac,ax" }] },
  "Device/WiFi/AccessPoint": { AccessPoint: [
    { SSIDReference: "GRL", Security: { ModeEnabled: "WPA-WPA2-Personal",
      EncryptionMode: "AES+TKIP", KeyPassphrase: "titok-jelszo" },
      WPS: { Enable: true, ConfigMethodsEnabled: "PushButton" } }] },
  "Device/Services": { UPnP: { Enable: true } },
  "Device/Management": { RemoteAccess: { Enable: false } },
};

test("router elemzés redaktál és prioritásos javaslatot ad", () => {
  const out = p3.formatRouterAnalysis(fixture);
  assert.match(out, /Fast5670AX/);
  assert.match(out, /SGFm100330/);
  assert.doesNotMatch(out, /titok-jelszo/);
  assert.match(out, /redaktálva/);
  assert.match(out, /P1 Titkosítás: TKIP/);
  assert.match(out, /P1 WPS/);
  assert.match(out, /P2 AutoChannel/);
  assert.match(out, /P1 UPnP/);
  assert.match(out, /csak olvasás, semmit nem módosítottam/);
});

test("router_analyze eszköz és determinisztikus út létezik", async () => {
  const tools = p3.phase3Tools();
  assert.ok(tools.some((t) => t.name === "router_analyze"));
  // Jelszó nélkül őszinte, nem hárító válasz (fixture cfg).
  p3.initPhase3({ cfg: { routerHost: "192.168.1.1", routerUser: "admin",
    routerPassword: "", language: "hu" }, audit: () => {}, saveCfg: () => {} });
  const r = await p3.phase3Deterministic(
    "Lépj be a routerbe, nézd meg az összes beállítást és javasolj módosítást!");
  assert.match(r, /nincs jelszó megadva/);
});
