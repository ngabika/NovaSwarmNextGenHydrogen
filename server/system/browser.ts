// 0.9.15 böngésző-vezérlés: headless Chromium a Pi-n, CDP-n keresztül.
// Gábor kérése 2026-12-26: „Ez a böngészűt tudja irányítani a
// novaswarm is :)” Oldal megnyitása, cím/szöveg kiolvasása, kattintás,
// űrlapkitöltés. Jelszómezőt SOHA nem tölt ki, jelszót nem ír be.
// Egyetlen munkamenet, localhost CDP port, profil a data/ alatt.
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DynamicRecord } from "../state/index.js";

const CDP_PORT = Number(process.env.NOVASWARM_CDP_PORT || 9222);
let proc: ChildProcess | null = null;
let ws: WebSocket | null = null;
let msgId = 0;
const pending = new Map<number, { resolve: (v: DynamicRecord) => void;
  reject: (e: Error) => void }>();
export let browserState = { url: "", title: "", running: false };

function chromiumBin(): string | null {
  for (const b of [process.env.NOVASWARM_CHROMIUM, "/usr/bin/chromium",
      "/usr/bin/chromium-browser", "/usr/bin/google-chrome"])
    if (b && fs.existsSync(b)) return b;
  return null;
}
export function browserAvailable(): boolean { return !!chromiumBin(); }

async function waitCdp(timeoutMs = 20000): Promise<string> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`,
        { signal: AbortSignal.timeout(2000) });
      const list = await r.json() as DynamicRecord[];
      const page = list.find((x) => x.type === "page" &&
        x.webSocketDebuggerUrl);
      if (page) return String(page.webSocketDebuggerUrl);
    } catch { /* még indul */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Chromium CDP nem indult el időben");
}

async function ensureBrowser(dataDir: string): Promise<void> {
  if (ws && ws.readyState === WebSocket.OPEN) return;
  const bin = chromiumBin();
  if (!bin) throw new Error("Nincs Chromium telepítve a gazdagépen " +
    "(apt install chromium), böngésző-vezérlés nem elérhető");
  let existing = "";
  try { existing = await waitCdp(1500); } catch { /* nincs futó */ }
  if (!existing && (!proc || proc.exitCode !== null)) {
    const profile = path.join(dataDir, "browser-profile");
    fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
    proc = spawn(bin, ["--headless=new", "--disable-gpu",
      "--disable-dev-shm-usage", "--no-first-run",
      "--disable-extensions", "--mute-audio",
      `--remote-debugging-address=127.0.0.1`,
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${profile}`, "about:blank"],
      { stdio: "ignore", detached: false });
    proc.on("exit", () => { browserState.running = false; ws = null; });
  }
  const url = existing || await waitCdp();
  ws = new WebSocket(url);
  await new Promise<void>((resolve, reject) => {
    ws!.onopen = () => resolve();
    ws!.onerror = () => reject(new Error("CDP WebSocket hiba"));
  });
  ws.onmessage = (ev) => {
    try {
      const m = JSON.parse(String(ev.data)) as DynamicRecord;
      const p = pending.get(Number(m.id));
      if (p) {
        pending.delete(Number(m.id));
        if (m.error) p.reject(new Error(JSON.stringify(m.error)));
        else p.resolve(m.result || {});
      }
    } catch { /* esemény, nem válasz */ }
  };
  browserState.running = true;
  await cdp("Page.enable");
  await cdp("Runtime.enable");
}
function cdp(method: string, params: DynamicRecord = {}):
    Promise<DynamicRecord> {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== WebSocket.OPEN)
      return reject(new Error("Böngésző nincs nyitva"));
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      if (pending.delete(id)) reject(new Error(`CDP timeout: ${method}`));
    }, 30000);
  });
}
async function evaluate<T>(expr: string): Promise<T> {
  const r = await cdp("Runtime.evaluate",
    { expression: expr, returnByValue: true, awaitPromise: true });
  const res = r.result as DynamicRecord;
  if (r.exceptionDetails)
    throw new Error("Oldal JS hiba: " +
      String((r.exceptionDetails as DynamicRecord)?.text || ""));
  return res?.value as T;
}
async function snapshot(): Promise<DynamicRecord> {
  const s = await evaluate<DynamicRecord>(
    `({url: location.href, title: document.title,
       text: (document.body?.innerText || "").replace(/\\s+/g, " ")
         .trim().slice(0, 1500),
       links: [...document.querySelectorAll("a")].slice(0, 15)
         .map(a => (a.innerText || a.href).trim().slice(0, 60))
         .filter(Boolean),
       fields: [...document.querySelectorAll("input,select,textarea")]
         .slice(0, 15).map(f => ({type: f.type || f.tagName,
           name: f.name || f.id || "", placeholder: f.placeholder || ""}))})`);
  browserState = { url: String(s.url || ""), title: String(s.title || ""),
    running: true };
  return s;
}
export function formatSnapshot(s: DynamicRecord, note = ""): string {
  const fields = (s.fields as DynamicRecord[] || []).map((f) =>
    `${f.type}${f.name ? ":" + f.name : ""}` +
    `${f.placeholder ? ` (${f.placeholder})` : ""}`).join(", ");
  return [`🌐 Böngésző${note ? " — " + note : ""}`,
    `Cím: ${s.title || "(nincs cím)"}`,
    `URL: ${s.url}`,
    s.text ? `Szöveg: ${String(s.text).slice(0, 800)}` : "Szöveg: (üres)",
    (s.links as string[] || []).length
      ? `Linkek: ${(s.links as string[]).join(" | ")}` : "",
    fields ? `Űrlapmezők: ${fields}` : "",
  ].filter(Boolean).join("\n");
}
export async function browserOpen(dataDir: string, rawUrl: string):
    Promise<string> {
  if (browserController === "human")
    return "Böngésző: Gábor irányít éppen, átvétel alatt nem navigálok. Add vissza az irányítást, és folytatom ugyanabban a munkamenetben.";
  let url = String(rawUrl || "").trim();
  if (!/^https?:\/\//i.test(url)) url = "http://" + url;
  const u = new URL(url);
  if (!["http:", "https:"].includes(u.protocol))
    throw new Error("Csak http/https oldal nyitható meg");
  await ensureBrowser(dataDir);
  await cdp("Page.navigate", { url: u.toString() });
  await new Promise((r) => setTimeout(r, 2500));
  return formatSnapshot(await snapshot(), "oldal megnyitva");
}
export async function browserRead(dataDir: string): Promise<string> {
  await ensureBrowser(dataDir);
  return formatSnapshot(await snapshot(), "aktuális oldal");
}
export async function browserClick(dataDir: string, target: string):
    Promise<string> {
  if (browserController === "human")
    return "Böngésző: Gábor irányít éppen, átvétel alatt nem kattintok.";
  await ensureBrowser(dataDir);
  const t = JSON.stringify(String(target || "").trim());
  const clicked = await evaluate<string>(
    `(() => { const t = ${t}.toLowerCase();
       const els = [...document.querySelectorAll("a,button,[role=button],input[type=submit],input[type=button]")];
       const el = els.find(e => (e.innerText || e.value || "")
         .trim().toLowerCase().includes(t)) ||
         document.querySelector(${t});
       if (!el) return "";
       const label = (el.innerText || el.value || el.tagName).trim()
         .slice(0, 80);
       el.click(); return label; })()`);
  if (!clicked)
    return `Böngésző: nem találtam kattintható elemet erre: „${target}”. ` +
      formatSnapshot(await snapshot());
  await new Promise((r) => setTimeout(r, 2000));
  return formatSnapshot(await snapshot(), `kattintva: ${clicked}`);
}
export async function browserFill(dataDir: string, field: string,
    value: string): Promise<string> {
  if (browserController === "human")
    return "Böngésző: Gábor irányít éppen, átvétel alatt nem töltök ki mezőt.";
  await ensureBrowser(dataDir);
  const f = JSON.stringify(String(field || "").trim());
  const v = JSON.stringify(String(value ?? ""));
  const res = await evaluate<string>(
    `(() => { const f = ${f}.toLowerCase();
       const els = [...document.querySelectorAll("input,select,textarea")];
       const el = els.find(e => (e.name || "").toLowerCase() === f ||
         (e.id || "").toLowerCase() === f ||
         (e.placeholder || "").toLowerCase().includes(f)) ||
         document.querySelector(${f});
       if (!el) return "notfound";
       if ((el.type || "").toLowerCase() === "password")
         return "password-refused";
       el.focus(); el.value = ${v};
       el.dispatchEvent(new Event("input", {bubbles: true}));
       el.dispatchEvent(new Event("change", {bubbles: true}));
       return "ok:" + (el.name || el.id || el.type); })()`);
  if (res === "password-refused")
    return "Böngésző: jelszómezőt nem töltök ki, jelszót nem írok be. " +
      "A jelszót Gábor adja meg a saját felületén.";
  if (res === "notfound")
    return `Böngésző: nem találtam mezőt erre: „${field}”. ` +
      formatSnapshot(await snapshot());
  return formatSnapshot(await snapshot(), `mező kitöltve: ${res.slice(3)}`);
}
export function isBrowserRequest(text: string): DynamicRecord | null {
  const t = String(text || "").trim();
  let m = t.match(/^(?:böngésző(?:ben)?[:\s]+)?(?:nyisd meg|menj|navigálj)(?: a böngészőben)?[:\s]+(\S+.*)$/i);
  if (m && /böngésző|https?:|^\S+\.\S+/.test(t))
    return { action: "open", url: (m[1] ?? "").trim() };
  if (/^(?:mit látsz a böngészőben|böngésző állapota|olvasd ki a böngészőt|böngésző olvasás)\b/i.test(t))
    return { action: "read" };
  m = t.match(/^kattints(?: a böngészőben)?[:\s]+(.+)$/i);
  if (m && /böngésző/.test(t)) return { action: "click", target: m[1] };
  m = t.match(/^töltsd ki(?: a böngészőben)?[:\s]+(.+?)\s*=\s*(.+)$/i);
  if (m && /böngésző/.test(t))
    return { action: "fill", field: m[1], value: m[2] };
  return null;
}

// ---- Közös munkamenet: Gábor átveheti az irányítást, majd visszaadja.
// Ugyanaz a Chromium, sütik/állapot megmarad. Emberi bevitel tartalma
// (pl. jelszó) sehova nem naplózódik.
export let browserController: "novaswarm" | "human" = "novaswarm";
export function setBrowserController(c: "novaswarm" | "human") {
  browserController = c;
  return browserController;
}
export const BROWSER_VIEWPORT = { width: 1280, height: 800 };
export async function browserScreenshot(dataDir: string): Promise<string> {
  await ensureBrowser(dataDir);
  await cdp("Emulation.setDeviceMetricsOverride",
    { ...BROWSER_VIEWPORT, deviceScaleFactor: 1, mobile: false })
    .catch(() => ({}));
  const r = await cdp("Page.captureScreenshot",
    { format: "jpeg", quality: 55 });
  await snapshot().catch(() => null);
  return String(r.data || "");
}
export async function browserInput(dataDir: string,
    ev: DynamicRecord): Promise<string> {
  await ensureBrowser(dataDir);
  if (ev.type === "click") {
    const x = Math.max(0, Math.min(BROWSER_VIEWPORT.width, Number(ev.x) || 0));
    const y = Math.max(0, Math.min(BROWSER_VIEWPORT.height, Number(ev.y) || 0));
    for (const type of ["mousePressed", "mouseReleased"])
      await cdp("Input.dispatchMouseEvent",
        { type, x, y, button: "left", clickCount: 1 });
  } else if (ev.type === "text") {
    // Tartalom nem naplózódik, csak az esemény ténye auditálható kívül.
    await cdp("Input.insertText", { text: String(ev.text || "").slice(0, 500) });
  } else if (ev.type === "key") {
    const key = String(ev.key || "").slice(0, 30);
    for (const type of ["keyDown", "keyUp"])
      await cdp("Input.dispatchKeyEvent",
        { type, key, code: key, windowsVirtualKeyCode:
          key === "Enter" ? 13 : key === "Backspace" ? 8 :
          key === "Tab" ? 9 : key === "Escape" ? 27 : 0 });
  } else if (ev.type === "scroll") {
    await cdp("Input.dispatchMouseEvent", { type: "mouseWheel",
      x: BROWSER_VIEWPORT.width / 2, y: BROWSER_VIEWPORT.height / 2,
      deltaX: 0, deltaY: Math.max(-2000, Math.min(2000, Number(ev.deltaY) || 0)) });
  }
  await new Promise((r) => setTimeout(r, 600));
  await snapshot().catch(() => null);
  return "ok";
}
export function browserLiveHtml(): string {
  return `<!doctype html><html lang="hu"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>NovaSwarm közös böngésző</title>
<style>body{font-family:system-ui;background:#111;color:#eee;margin:0;padding:10px}
button{padding:10px 14px;border-radius:8px;border:0;margin:4px;font-size:15px}
#take{background:#2e7d32;color:#fff}#give{background:#1565c0;color:#fff}
img{width:100%;border-radius:8px;background:#fff;touch-action:manipulation}
input{padding:10px;border-radius:8px;border:1px solid #555;width:55%}
#state{font-weight:700;margin:8px 0}</style></head><body>
<h2>🌐 NovaSwarm közös böngésző</h2>
<div id="state">Állapot betöltése…</div>
<button id="take">✋ Átveszem az irányítást</button>
<button id="give">🤖 Visszaadom a NovaSwarmnak</button>
<div><img id="shot" alt="Böngésző élő képe"></div>
<div><input id="txt" placeholder="Szöveg küldése a fókuszált mezőbe" autocomplete="off">
<button id="send">Küldés</button><button id="enter">Enter</button>
<button id="back">⌫</button><button id="scroll">⬇ Görgetés</button></div>
<p>Koppints a képre a kattintáshoz (átvétel után). Amit beírsz, nem naplózódik.</p>
<script>
let controller="novaswarm";
async function api(p,body){const r=await fetch(p,{method:body?"POST":"GET",
headers:{"content-type":"application/json"},
body:body?JSON.stringify(body):undefined});return r.json();}
async function refresh(){
 const s=await api("/api/browser/state");controller=s.controller;
 document.getElementById("state").textContent=
  (controller==="human"?"✋ Te irányítasz":"🤖 NovaSwarm irányít")+
  " — "+(s.title||"")+" "+(s.url||"");
 const img=document.getElementById("shot");
 img.src="/api/browser/screenshot?t="+Date.now();}
document.getElementById("take").onclick=async()=>{
 await api("/api/browser/control",{controller:"human"});refresh();};
document.getElementById("give").onclick=async()=>{
 await api("/api/browser/control",{controller:"novaswarm"});refresh();};
document.getElementById("shot").onclick=async(e)=>{
 if(controller!=="human"){alert("Előbb vedd át az irányítást");return;}
 const r=e.target.getBoundingClientRect();
 const x=(e.clientX-r.left)/r.width*1280, y=(e.clientY-r.top)/r.height*800;
 await api("/api/browser/input",{type:"click",x,y});refresh();};
document.getElementById("send").onclick=async()=>{
 const i=document.getElementById("txt");
 await api("/api/browser/input",{type:"text",text:i.value});i.value="";refresh();};
document.getElementById("enter").onclick=async()=>{
 await api("/api/browser/input",{type:"key",key:"Enter"});refresh();};
document.getElementById("back").onclick=async()=>{
 await api("/api/browser/input",{type:"key",key:"Backspace"});refresh();};
document.getElementById("scroll").onclick=async()=>{
 await api("/api/browser/input",{type:"scroll",deltaY:600});refresh();};
refresh();setInterval(refresh,3000);
</script></body></html>`;
}
