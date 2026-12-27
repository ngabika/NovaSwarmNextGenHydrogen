// 0.9.19 teljes értékű közös böngésző: headless Chromium a Pi-n,
// CDP-n keresztül, több füllel, mint egy igazi böngésző.
// Gábor kérése 2026-12-26: „Úgy működjön a böngésző rész mint neked
// teljeles mértékben.” Fülek, navigáció, keresés címmezőből, kattintás
// (dupla/jobb/húzás), görgetés, billentyűzet, beillesztés, szöveg/HTML
// kiolvasás, elemkeresés, űrlapkitöltés, letöltések, képernyőkép.
// Jelszómezőt SOHA nem tölt ki, jelszót nem ír be, bevitt tartalmat
// nem naplóz. Átvétel alatt a NovaSwarm nem avatkozik be.
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DynamicRecord } from "../state/index.js";

const CDP_PORT = Number(process.env.NOVASWARM_CDP_PORT || 9222);
export const BROWSER_VIEWPORT = { width: 1280, height: 800 };
export let browserController: "novaswarm" | "human" = "novaswarm";
export function setBrowserController(c: "novaswarm" | "human") {
  browserController = c;
  return browserController;
}

interface Tab {
  id: string;
  ws: WebSocket;
  pending: Map<number, { resolve: (v: DynamicRecord) => void;
    reject: (e: Error) => void }>;
  url: string;
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
}
let proc: ChildProcess | null = null;
let msgId = 0;
const tabs = new Map<string, Tab>();
let activeTabId = "";
let downloadsDir = "";

export interface BrowserTabView { id: string; title: string; url: string;
  active: boolean }
export const browserState: { url: string; title: string; running: boolean;
  tabs: BrowserTabView[]; activeTabId: string; canGoBack: boolean;
  canGoForward: boolean } =
  { url: "", title: "", running: false, tabs: [], activeTabId: "",
    canGoBack: false, canGoForward: false };

function syncState() {
  const act = tabs.get(activeTabId);
  browserState.url = act?.url || "";
  browserState.title = act?.title || "";
  browserState.running = tabs.size > 0;
  browserState.activeTabId = activeTabId;
  browserState.canGoBack = !!act?.canGoBack;
  browserState.canGoForward = !!act?.canGoForward;
  browserState.tabs = [...tabs.values()].map((t) => ({
    id: t.id, title: t.title || "(cím nélkül)", url: t.url,
    active: t.id === activeTabId }));
}
function chromiumBin(): string | null {
  for (const b of [process.env.NOVASWARM_CHROMIUM, "/usr/bin/chromium",
      "/usr/bin/chromium-browser", "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable"])
    if (b && fs.existsSync(b)) return b;
  return null;
}
export function browserAvailable(): boolean { return !!chromiumBin(); }

// Címmező logika: URL, gépnév/IP, vagy keresés (mint igazi böngészőben).
export function normalizeBrowserUrl(raw: string): string {
  const s = String(raw || "").trim();
  if (!s) return "about:blank";
  if (/^about:blank$/i.test(s)) return "about:blank";
  // 0.9.23: veszélyes sémák nem nyithatók, keresés lesz belőlük.
  if (/^(javascript|data|vbscript|file|chrome|view-source):/i.test(s))
    return "https://duckduckgo.com/?q=" + encodeURIComponent(s);
  const search = () =>
    "https://duckduckgo.com/?q=" + encodeURIComponent(s);
  // Nem http(s) séma (ftp:, ws:, mailto:, blob:, chrome-extension:…)
  // nem mangolható http://séma//… alakba: keresés lesz belőle.
  // Kivétel a gazdagép:port alak (localhost:3000, example.com:8080).
  const scheme = /^([a-z][a-z0-9+.-]*):(.*)$/i.exec(s);
  if (scheme && !/^https?$/i.test(scheme[1] ?? "") &&
      !/^\d+([/?#]\S*)?$/.test(scheme[2] ?? ""))
    return search();
  try {
    if (/^https?:\/\//i.test(s)) return new URL(s).toString();
    const hostLike = /^[^\s]+\.[^\s]{2,}([/?#]\S*)?$/.test(s) ||
      /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]\S*)?$/.test(s) ||
      /^\[[0-9a-f:]+\](:\d+)?([/?#]\S*)?$/i.test(s) ||
      /^[a-z0-9-]+(:\d+)?([/?#]\S*)?$/i.test(s) && /[:/]/.test(s);
    if (hostLike) return new URL("http://" + s).toString();
  } catch { return search(); } // pl. example.com:99999, https://[::1
  return search();
}

async function cdpHttp(pathname: string, method = "GET"):
    Promise<DynamicRecord> {
  const r = await fetch(`http://127.0.0.1:${CDP_PORT}${pathname}`,
    { method, signal: AbortSignal.timeout(5000) });
  const text = await r.text();
  try { return JSON.parse(text) as DynamicRecord; }
  catch { return { text }; }
}
async function listTargets(): Promise<DynamicRecord[]> {
  const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`,
    { signal: AbortSignal.timeout(3000) });
  const list = await r.json() as DynamicRecord[];
  return list.filter((x) => x.type === "page" && x.webSocketDebuggerUrl);
}
async function waitTargets(timeoutMs = 20000): Promise<DynamicRecord[]> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const list = await listTargets();
      if (list.length) return list;
    } catch { /* még indul */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Chromium CDP nem indult el időben");
}
function cdp(tab: Tab, method: string, params: DynamicRecord = {}):
    Promise<DynamicRecord> {
  return new Promise((resolve, reject) => {
    if (tab.ws.readyState !== WebSocket.OPEN)
      return reject(new Error("Böngészőfül nincs nyitva"));
    const id = ++msgId;
    tab.pending.set(id, { resolve, reject });
    tab.ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      if (tab.pending.delete(id)) reject(new Error(`CDP timeout: ${method}`));
    }, 30000);
  });
}
async function connectTab(target: DynamicRecord): Promise<Tab> {
  const id = String(target.id);
  const existing = tabs.get(id);
  if (existing && existing.ws.readyState === WebSocket.OPEN) {
    existing.url = String(target.url || existing.url);
    existing.title = String(target.title || existing.title);
    return existing;
  }
  const ws = new WebSocket(String(target.webSocketDebuggerUrl));
  const tab: Tab = { id, ws, pending: new Map(),
    url: String(target.url || ""), title: String(target.title || ""),
    canGoBack: false, canGoForward: false };
  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error("CDP WebSocket hiba"));
  });
  ws.onmessage = (ev) => {
    try {
      const m = JSON.parse(String(ev.data)) as DynamicRecord;
      const p = tab.pending.get(Number(m.id));
      if (p) {
        tab.pending.delete(Number(m.id));
        if (m.error) p.reject(new Error(JSON.stringify(m.error)));
        else p.resolve(m.result || {});
      }
    } catch { /* esemény, nem válasz */ }
  };
  ws.onclose = () => {
    // Függő CDP hívások ne várjanak a 30 s timeoutra zárt fül után.
    for (const p of tab.pending.values())
      p.reject(new Error("Böngészőfül bezárult"));
    tab.pending.clear();
    tabs.delete(id);
    if (activeTabId === id) activeTabId = [...tabs.keys()][0] || "";
    syncState();
  };
  tabs.set(id, tab);
  await cdp(tab, "Page.enable").catch(() => ({}));
  await cdp(tab, "Runtime.enable").catch(() => ({}));
  await cdp(tab, "Emulation.setDeviceMetricsOverride",
    { ...BROWSER_VIEWPORT, deviceScaleFactor: 1, mobile: false })
    .catch(() => ({}));
  if (downloadsDir)
    await cdp(tab, "Page.setDownloadBehavior",
      { behavior: "allow", downloadPath: downloadsDir }).catch(() => ({}));
  return tab;
}
async function ensureBrowser(dataDir: string): Promise<Tab> {
  downloadsDir = path.join(dataDir, "browser-downloads");
  fs.mkdirSync(downloadsDir, { recursive: true, mode: 0o700 });
  let targets: DynamicRecord[] = [];
  try { targets = await waitTargets(1500); } catch { /* nincs futó */ }
  if (!targets.length) {
    const bin = chromiumBin();
    if (!bin) throw new Error("Nincs Chromium telepítve a gazdagépen " +
      "(apt install chromium), böngésző nem elérhető");
    if (!proc || proc.exitCode !== null) {
      const profile = path.join(dataDir, "browser-profile");
      fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
      proc = spawn(bin, ["--headless=new", "--disable-gpu",
        "--disable-dev-shm-usage", "--no-first-run",
        "--disable-extensions", "--mute-audio",
        "--remote-debugging-address=127.0.0.1",
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${profile}`, "about:blank"],
        { stdio: "ignore", detached: false });
      proc.on("exit", () => {
        tabs.clear(); activeTabId = ""; syncState();
      });
    }
    targets = await waitTargets();
  }
  for (const t of targets) await connectTab(t).catch(() => null);
  // Bezárt külső fülek takarítása.
  const alive = new Set(targets.map((t) => String(t.id)));
  for (const id of [...tabs.keys()])
    if (!alive.has(id)) { try { tabs.get(id)?.ws.close(); } catch {} tabs.delete(id); }
  if (!tabs.has(activeTabId)) activeTabId = [...tabs.keys()][0] || "";
  syncState();
  const act = tabs.get(activeTabId);
  if (!act) throw new Error("Böngésző nem indult el");
  return act;
}
async function evaluate<T>(tab: Tab, expr: string): Promise<T> {
  const r = await cdp(tab, "Runtime.evaluate",
    { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails)
    throw new Error("Oldal JS hiba: " +
      String((r.exceptionDetails as DynamicRecord)?.text || ""));
  return (r.result as DynamicRecord)?.value as T;
}
async function refreshTabMeta(tab: Tab): Promise<void> {
  try {
    const s = await evaluate<DynamicRecord>(tab,
      `({url: location.href, title: document.title})`);
    tab.url = String(s.url || tab.url);
    tab.title = String(s.title || tab.title);
  } catch { /* navigáció közben */ }
  try {
    const h = await cdp(tab, "Page.getNavigationHistory");
    const entries = (h.entries as DynamicRecord[]) || [];
    const idx = Number(h.currentIndex || 0);
    tab.canGoBack = idx > 0;
    tab.canGoForward = idx < entries.length - 1;
  } catch { /* régi Chromium */ }
  syncState();
}
async function waitLoad(tab: Tab, timeoutMs = 9000,
    expectedUrl = ""): Promise<void> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const st = await evaluate<DynamicRecord>(tab,
        "({state: document.readyState, url: location.href})");
      // 0.9.23: régi oldal complete állapota nem bizonyíték; új URL
      // esetén megvárjuk, hogy az URL is átálljon, és complete legyen.
      const urlOk = !expectedUrl || expectedUrl === "about:blank" ||
        String(st.url || "").startsWith(expectedUrl.split("#")[0] ?? "") ||
        Date.now() - t0 > 2500;
      if (st.state === "complete" && urlOk && Date.now() - t0 > 300) break;
    } catch { /* navigáció */ }
    await new Promise((r) => setTimeout(r, 350));
  }
  await new Promise((r) => setTimeout(r, 500));
  await refreshTabMeta(tab);
}
async function snapshot(tab: Tab): Promise<DynamicRecord> {
  const s = await evaluate<DynamicRecord>(tab,
    `({url: location.href, title: document.title,
       text: (document.body?.innerText || "").replace(/\\s+/g, " ")
         .trim().slice(0, 3000),
       links: [...document.querySelectorAll("a")].slice(0, 20)
         .map(a => (a.innerText || a.href).trim().slice(0, 60))
         .filter(Boolean),
       fields: [...document.querySelectorAll("input,select,textarea")]
         .slice(0, 20).map(f => ({type: f.type || f.tagName,
           name: f.name || f.id || "", placeholder: f.placeholder || ""}))})`);
  tab.url = String(s.url || tab.url);
  tab.title = String(s.title || tab.title);
  await refreshTabMeta(tab);
  return s;
}
export function formatSnapshot(s: DynamicRecord, note = ""): string {
  const fields = (s.fields as DynamicRecord[] || []).map((f) =>
    `${f.type}${f.name ? ":" + f.name : ""}` +
    `${f.placeholder ? ` (${f.placeholder})` : ""}`).join(", ");
  const tabLines = browserState.tabs.map((t, i) =>
    `${i + 1}. ${t.active ? "▶ " : ""}${t.title} — ${t.url}`).join("\n");
  return [`🌐 Böngésző${note ? " — " + note : ""}`,
    `Cím: ${s.title || "(nincs cím)"}`,
    `URL: ${s.url}`,
    s.text ? `Szöveg: ${String(s.text).slice(0, 1200)}` : "Szöveg: (üres)",
    (s.links as string[] || []).length
      ? `Linkek: ${(s.links as string[]).join(" | ")}` : "",
    fields ? `Űrlapmezők: ${fields}` : "",
    tabLines ? `Fülek (${browserState.tabs.length}):\n${tabLines}` : "",
  ].filter(Boolean).join("\n");
}
function humanGuard(what: string, actor = "novaswarm"): string | null {
  return actor !== "human" && browserController === "human"
    ? `Böngésző: Gábor irányít éppen, átvétel alatt nem ${what}. ` +
      "Add vissza az irányítást, és folytatom ugyanabban a munkamenetben."
    : null;
}
async function navigate(tab: Tab, url: string): Promise<void> {
  await cdp(tab, "Page.navigate", { url });
  await waitLoad(tab, 9000, url);
}

export async function browserOpen(dataDir: string, rawUrl: string,
    newTab = false, actor = "novaswarm"): Promise<string> {
  const g = humanGuard("navigálok", actor); if (g) return g;
  const url = normalizeBrowserUrl(rawUrl);
  let tab = await ensureBrowser(dataDir);
  if (newTab) tab = await createTab(dataDir, url);
  else await navigate(tab, url);
  return formatSnapshot(await snapshot(tab),
    newTab ? "új fülön megnyitva" : "oldal megnyitva");
}
async function createTab(dataDir: string, url = "about:blank"): Promise<Tab> {
  await ensureBrowser(dataDir);
  let target: DynamicRecord | null = null;
  try {
    target = await cdpHttp("/json/new?" + encodeURIComponent(url), "PUT");
  } catch { target = null; }
  if (!target?.webSocketDebuggerUrl) {
    const before = new Set((await listTargets()).map((t) => String(t.id)));
    await cdpHttp("/json/new?" + encodeURIComponent(url)).catch(() => ({}));
    const list = await waitTargets();
    target = list.find((t) => !before.has(String(t.id))) || list[0] || null;
  }
  if (!target) throw new Error("Új fül nem nyílt meg");
  const tab = await connectTab(target);
  activeTabId = tab.id;
  await cdpHttp(`/json/activate/${tab.id}`).catch(() => ({}));
  await waitLoad(tab);
  syncState();
  return tab;
}
export async function browserNewTab(dataDir: string, rawUrl = "",
    actor = "novaswarm"): Promise<string> {
  const g = humanGuard("nyitok új fület", actor); if (g) return g;
  const tab = await createTab(dataDir,
    rawUrl ? normalizeBrowserUrl(rawUrl) : "about:blank");
  // 0.9.23 éles hiba: új fül válasza about:blank volt betöltés előtt.
  if (rawUrl) await waitLoad(tab).catch(() => null);
  return formatSnapshot(await snapshot(tab), "új fül");
}
export async function browserTabs(dataDir: string): Promise<string> {
  await ensureBrowser(dataDir);
  for (const t of tabs.values()) await refreshTabMeta(t);
  const lines = browserState.tabs.map((t, i) =>
    `${i + 1}. ${t.active ? "▶ aktív — " : ""}${t.title}\n   ${t.url}`);
  return `🌐 Böngészőfülek (${lines.length}):\n${lines.join("\n")}`;
}
function resolveTab(ref: string): Tab | null {
  if (!String(ref || "").trim()) return null;
  const list = [...tabs.values()];
  const n = Number(ref);
  if (Number.isInteger(n) && n >= 1 && n <= list.length)
    return list[n - 1] || null;
  return tabs.get(String(ref)) ||
    list.find((t) => t.title.toLowerCase().includes(String(ref).toLowerCase()) ||
      t.url.toLowerCase().includes(String(ref).toLowerCase())) || null;
}
export async function browserSwitchTab(dataDir: string, ref: string,
    actor = "novaswarm"): Promise<string> {
  const g = humanGuard("váltok fület", actor); if (g) return g;
  await ensureBrowser(dataDir);
  const tab = resolveTab(ref);
  if (!tab) return `Böngésző: nincs ilyen fül: „${ref}”.\n` +
    await browserTabs(dataDir);
  activeTabId = tab.id;
  await cdpHttp(`/json/activate/${tab.id}`).catch(() => ({}));
  syncState();
  return formatSnapshot(await snapshot(tab), "fül váltva");
}
export async function browserCloseTab(dataDir: string, ref = "",
    actor = "novaswarm"): Promise<string> {
  const g = humanGuard("zárok fület", actor); if (g) return g;
  const act = await ensureBrowser(dataDir);
  const tab = ref ? resolveTab(ref) : act;
  if (!tab) return `Böngésző: nincs ilyen fül: „${ref}”.`;
  if (tabs.size <= 1) {
    await navigate(tab, "about:blank");
    return formatSnapshot(await snapshot(tab),
      "utolsó fül, üres oldalra állítva");
  }
  await cdpHttp(`/json/close/${tab.id}`).catch(() => ({}));
  try { tab.ws.close(); } catch {}
  tabs.delete(tab.id);
  if (activeTabId === tab.id) activeTabId = [...tabs.keys()][0] || "";
  syncState();
  const next = tabs.get(activeTabId);
  return next
    ? formatSnapshot(await snapshot(next), "fül bezárva")
    : "Böngésző: fül bezárva.";
}
export async function browserHistory(dataDir: string,
    dir: "back" | "forward" | "reload", actor = "novaswarm"): Promise<string> {
  const g = humanGuard("navigálok", actor); if (g) return g;
  const tab = await ensureBrowser(dataDir);
  if (dir === "reload") {
    await cdp(tab, "Page.reload", { ignoreCache: false });
  } else {
    const h = await cdp(tab, "Page.getNavigationHistory");
    const entries = (h.entries as DynamicRecord[]) || [];
    const idx = Number(h.currentIndex || 0) + (dir === "back" ? -1 : 1);
    const entry = entries[idx];
    if (!entry) return formatSnapshot(await snapshot(tab),
      dir === "back" ? "nincs korábbi oldal" : "nincs következő oldal");
    await cdp(tab, "Page.navigateToHistoryEntry",
      { entryId: Number(entry.id) });
  }
  await waitLoad(tab);
  return formatSnapshot(await snapshot(tab),
    dir === "back" ? "vissza" : dir === "forward" ? "előre" : "frissítve");
}
export async function browserRead(dataDir: string,
    html = false): Promise<string> {
  const tab = await ensureBrowser(dataDir);
  if (html) {
    const h = await evaluate<string>(tab,
      "document.documentElement.outerHTML.slice(0, 6000)");
    await refreshTabMeta(tab);
    return `🌐 Böngésző HTML — ${tab.title}\nURL: ${tab.url}\n${h}`;
  }
  return formatSnapshot(await snapshot(tab), "aktuális oldal");
}
export async function browserFind(dataDir: string, text: string):
    Promise<string> {
  const tab = await ensureBrowser(dataDir);
  const q = JSON.stringify(String(text || "").trim());
  const r = await evaluate<DynamicRecord>(tab,
    `(() => { const q = ${q}.toLowerCase();
       const body = document.title + " " + (document.body?.innerText || document.body?.textContent || "");
       const idx = body.toLowerCase().indexOf(q);
       const els = [...document.querySelectorAll("a,button,[role=button],input,select,textarea,h1,h2,h3")]
         .filter(e => (e.innerText || e.value || e.placeholder || "")
           .toLowerCase().includes(q)).slice(0, 10)
         .map(e => (e.tagName.toLowerCase() + ": " +
           (e.innerText || e.value || e.placeholder || "").trim().slice(0, 80)));
       return { found: idx >= 0,
         context: idx >= 0 ? body.slice(Math.max(0, idx - 120), idx + 240)
           .replace(/\\s+/g, " ") : "", els }; })()`);
  return r.found || (r.els as string[] || []).length
    ? `🔎 Találat erre: „${text}” — ${tab.title} (${tab.url})\n` +
      (r.context ? `…${r.context}…\n` : "") +
      ((r.els as string[] || []).length
        ? `Elemek:\n${(r.els as string[]).map((e) => "- " + e).join("\n")}` : "")
    : `🔎 Nincs találat erre: „${text}” az oldalon (${tab.title}, ${tab.url}).`;
}
export async function browserClick(dataDir: string, target: string):
    Promise<string> {
  const g = humanGuard("kattintok"); if (g) return g;
  if (!String(target || "").trim())
    return "Böngésző: üres kattintási cél, nem kattintottam semmire.";
  const tab = await ensureBrowser(dataDir);
  const t = JSON.stringify(String(target || "").trim());
  const clicked = await evaluate<string>(tab,
    `(() => { const t = ${t}.toLowerCase();
       const els = [...document.querySelectorAll("a,button,[role=button],input[type=submit],input[type=button]")];
       const labelOf = e => (e.innerText || e.value || "").trim().toLowerCase();
       let el = els.find(e => labelOf(e) === t) ||
         els.find(e => labelOf(e).split(/[^a-z0-9áéíóöőúüű]+/i).includes(t)) ||
         els.find(e => labelOf(e).includes(t));
       if (!el) { try { el = document.querySelector(${t}.trim()); } catch {} }
       if (!el) return "";
       const label = (el.innerText || el.value || el.tagName).trim()
         .slice(0, 80);
       el.scrollIntoView({block: "center"}); el.click(); return label; })()`);
  if (!clicked)
    return `Böngésző: nem találtam kattintható elemet erre: „${target}”. ` +
      formatSnapshot(await snapshot(tab));
  await waitLoad(tab, 5000);
  return formatSnapshot(await snapshot(tab), `kattintva: ${clicked}`);
}
export async function browserFill(dataDir: string, field: string,
    value: string): Promise<string> {
  const g = humanGuard("töltök ki mezőt"); if (g) return g;
  if (!String(field || "").trim())
    return "Böngésző: üres mezőnév, nem töltöttem ki semmit.";
  const tab = await ensureBrowser(dataDir);
  const f = JSON.stringify(String(field || "").trim());
  const v = JSON.stringify(String(value ?? ""));
  const res = await evaluate<string>(tab,
    `(() => { const f = ${f}.toLowerCase();
       const els = [...document.querySelectorAll("input,select,textarea")];
       let el = els.find(e => (e.name || "").toLowerCase() === f ||
         (e.id || "").toLowerCase() === f ||
         (e.placeholder || "").toLowerCase().includes(f) ||
         (e.getAttribute("aria-label") || "").toLowerCase().includes(f));
       if (!el) { try { el = document.querySelector(${f}.trim()); } catch {} }
       if (!el) return "notfound";
       if ((el.type || "").toLowerCase() === "password")
         return "password-refused";
       el.focus();
       const proto = el.tagName === "TEXTAREA"
         ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
       const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
       if (setter && el.tagName !== "SELECT") setter.call(el, ${v});
       else el.value = ${v};
       el.dispatchEvent(new Event("input", {bubbles: true}));
       el.dispatchEvent(new Event("change", {bubbles: true}));
       return "ok:" + (el.name || el.id || el.type); })()`);
  if (res === "password-refused")
    return "Böngésző: jelszómezőt nem töltök ki, jelszót nem írok be. " +
      "A jelszót Gábor adja meg a saját felületén, átvétellel.";
  if (res === "notfound")
    return `Böngésző: nem találtam mezőt erre: „${field}”. ` +
      formatSnapshot(await snapshot(tab));
  return formatSnapshot(await snapshot(tab), `mező kitöltve: ${res.slice(3)}`);
}
export async function browserScreenshot(dataDir: string): Promise<string> {
  const tab = await ensureBrowser(dataDir);
  const r = await cdp(tab, "Page.captureScreenshot",
    { format: "jpeg", quality: 60 });
  await refreshTabMeta(tab).catch(() => null);
  return String(r.data || "");
}
export async function browserSaveScreenshot(dataDir: string):
    Promise<string> {
  const b64 = await browserScreenshot(dataDir);
  const dir = path.join(dataDir, "browser-screenshots");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = "kep-" + new Date().toISOString()
    .replace(/[:.]/g, "-").slice(0, 19) + ".jpg";
  const file = path.join(dir, name);
  fs.writeFileSync(file, Buffer.from(b64, "base64"), { mode: 0o600 });
  const kb = Math.round(fs.statSync(file).size / 1024);
  return `📸 Képernyőkép mentve: data/browser-screenshots/${name} ` +
    `(${kb} KB) — ${browserState.title} (${browserState.url})`;
}
export function browserDownloads(dataDir: string): string {
  const dir = path.join(dataDir, "browser-downloads");
  let files: string[] = [];
  try {
    files = fs.readdirSync(dir)
      .filter((f) => !f.endsWith(".crdownload"))
      .map((f) => {
        const st = fs.statSync(path.join(dir, f));
        return `- ${f} (${Math.round(st.size / 1024)} KB, ` +
          `${st.mtime.toLocaleString("hu-HU", { timeZone: "Europe/Budapest" })})`;
      });
  } catch { /* még nincs */ }
  return files.length
    ? `⬇️ Letöltések (data/browser-downloads):\n${files.join("\n")}`
    : "⬇️ Még nincs letöltés a böngészőből (data/browser-downloads üres).";
}

export function isBrowserRequest(text: string): DynamicRecord | null {
  const t = String(text || "").trim();
  let m = t.match(/^(?:új fül(?:ön|ben)?|nyiss új fület)(?: a böngészőben)?[:\s]*(.*)$/i);
  if (m && /böngésző|fül/.test(t))
    return { action: "newtab", url: (m[1] ?? "").trim() };
  if (/^(?:böngésző)?\s*(?:fülek|fül lista|milyen fülek vannak)/i.test(t) ||
      /^böngésző fülek/i.test(t))
    return { action: "tabs" };
  m = t.match(/^(?:zárd be|bezárás|csukd be)(?: a| az)?\s*(\d+)?\.?\s*fület/i);
  if (m) return { action: "closetab", ref: m[1] || "" };
  // Név/cím szerint is: „zárd be a GitHub fület” (resolveTab tudja).
  m = t.match(/^(?:zárd be|bezárás|csukd be)(?: a| az)?\s+(.+?)\s+fület/i);
  if (m) return { action: "closetab", ref: (m[1] ?? "").trim() };
  m = t.match(/^(?:válts|ugorj)(?: át)?(?: a| az)?\s*(\d+)\.?\s*fülre/i);
  if (m) return { action: "switchtab", ref: m[1] };
  m = t.match(/^(?:válts|ugorj)(?: át)?(?: a| az)?\s+(.+?)\s+fülre/i);
  if (m) return { action: "switchtab", ref: (m[1] ?? "").trim() };
  if (/^(?:böngésző(?:ben)?\s*)?(?:vissza|előző oldal)\b/i.test(t) &&
      /böngésző|oldal/.test(t)) return { action: "back" };
  if (/^(?:böngésző(?:ben)?\s*)?(?:előre|következő oldal)\b/i.test(t) &&
      /böngésző|oldal/.test(t)) return { action: "forward" };
  if (/^(?:frissítsd|töltsd újra)(?: a| az)?\s*(?:böngészőt|oldalt|fület)/i.test(t))
    return { action: "reload" };
  if (/^(?:képernyőkép|mentés képként|screenshot)(?: a böngészőről)?\b/i.test(t))
    return { action: "screenshot" };
  if (/^(?:letöltések|letöltött fájlok)(?: a böngészőben)?\b/i.test(t))
    return { action: "downloads" };
  m = t.match(/^(?:keresd meg|keress)(?: a böngészőben| az oldalon)?[:\s]+(.+)$/i);
  if (m && /böngésző|oldalon/.test(t))
    return { action: "find", text: (m[1] ?? "").trim() };
  m = t.match(/^(?:böngésző(?:ben)?[:\s]+)?(?:nyisd meg|menj|navigálj)(?: a böngészőben)?[:\s]+(\S+.*)$/i);
  if (m && /böngésző|https?:|^\S+\.\S+/.test(t))
    return { action: "open", url: (m[1] ?? "").trim() };
  if (/^(?:mit látsz a böngészőben|böngésző állapota|olvasd ki a böngészőt|böngésző olvasás)\b/i.test(t))
    return { action: "read" };
  if (/^(?:olvasd ki a html-t|böngésző html|html forrás)/i.test(t))
    return { action: "html" };
  m = t.match(/^kattints(?: a böngészőben)?[:\s]+(.+)$/i);
  if (m && /böngésző/.test(t)) return { action: "click", target: m[1] };
  m = t.match(/^töltsd ki(?: a böngészőben)?[:\s]+(.+?)\s*=\s*(.+)$/i);
  if (m && /böngésző/.test(t))
    return { action: "fill", field: m[1], value: m[2] };
  return null;
}

// Emberi bevitel az aktív fülön. Tartalom (pl. jelszó) sehova nem
// naplózódik, csak az esemény típusa auditálható kívül.
export async function browserInput(dataDir: string,
    ev: DynamicRecord): Promise<string> {
  const tab = await ensureBrowser(dataDir);
  const clampX = (v: unknown) => Math.max(0,
    Math.min(BROWSER_VIEWPORT.width, Number(v) || 0));
  const clampY = (v: unknown) => Math.max(0,
    Math.min(BROWSER_VIEWPORT.height, Number(v) || 0));
  const mouse = (type: string, x: number, y: number,
      extra: DynamicRecord = {}) =>
    cdp(tab, "Input.dispatchMouseEvent", { type, x, y, ...extra });
  if (ev.type === "click" || ev.type === "dblclick" ||
      ev.type === "rightclick") {
    const x = clampX(ev.x), y = clampY(ev.y);
    const button = ev.type === "rightclick" ? "right" : "left";
    const count = ev.type === "dblclick" ? 2 : 1;
    for (let i = 1; i <= count; i++) {
      await mouse("mousePressed", x, y, { button, clickCount: i });
      await mouse("mouseReleased", x, y, { button, clickCount: i });
    }
  } else if (ev.type === "drag") {
    const x = clampX(ev.x), y = clampY(ev.y);
    const x2 = clampX(ev.x2), y2 = clampY(ev.y2);
    await mouse("mousePressed", x, y, { button: "left", clickCount: 1 });
    for (let i = 1; i <= 8; i++)
      await mouse("mouseMoved", x + (x2 - x) * i / 8, y + (y2 - y) * i / 8,
        { button: "left" });
    await mouse("mouseReleased", x2, y2, { button: "left", clickCount: 1 });
  } else if (ev.type === "move") {
    await mouse("mouseMoved", clampX(ev.x), clampY(ev.y));
  } else if (ev.type === "text" || ev.type === "paste") {
    await cdp(tab, "Input.insertText",
      { text: String(ev.text || "").slice(0, 2000) });
  } else if (ev.type === "key") {
    const key = String(ev.key || "").slice(0, 30);
    const modifiers = Number(ev.modifiers) || 0;
    const codes: Record<string, number> = { Enter: 13, Backspace: 8,
      Tab: 9, Escape: 27, Delete: 46, ArrowUp: 38, ArrowDown: 40,
      ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35,
      PageUp: 33, PageDown: 34, " ": 32 };
    for (const type of ["keyDown", "keyUp"])
      await cdp(tab, "Input.dispatchKeyEvent",
        { type, key, code: key.length === 1 ? "Key" + key.toUpperCase() : key,
          modifiers,
          windowsVirtualKeyCode: codes[key] ||
            (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0),
          ...(type === "keyDown" && key.length === 1 && !modifiers
            ? { text: key } : {}) });
  } else if (ev.type === "scroll") {
    await mouse("mouseWheel",
      ev.x !== undefined ? clampX(ev.x) : BROWSER_VIEWPORT.width / 2,
      ev.y !== undefined ? clampY(ev.y) : BROWSER_VIEWPORT.height / 2,
      { deltaX: Math.max(-2000, Math.min(2000, Number(ev.deltaX) || 0)),
        deltaY: Math.max(-2000, Math.min(2000, Number(ev.deltaY) || 0)) });
  } else if (ev.type === "back" || ev.type === "forward" ||
      ev.type === "reload") {
    // Emberi navigáció átvétel alatt is engedélyezett (ő irányít).
    await browserHistory(dataDir, ev.type, "human");
    return "ok";
  } else if (ev.type === "newtab" || ev.type === "closetab" ||
      ev.type === "switchtab" || ev.type === "open") {
    if (ev.type === "newtab")
      await browserNewTab(dataDir, String(ev.url || ""), "human");
    else if (ev.type === "closetab")
      await browserCloseTab(dataDir, String(ev.ref || ""), "human");
    else if (ev.type === "switchtab")
      await browserSwitchTab(dataDir, String(ev.ref || ""), "human");
    else await browserOpen(dataDir, String(ev.url || ""), false, "human");
    return "ok";
  }
  await new Promise((r) => setTimeout(r, 450));
  await refreshTabMeta(tab).catch(() => null);
  return "ok";
}
export function browserLiveHtml(): string {
  // Kompatibilitás: a közös böngésző a WebUI 🌐 Böngésző fülén él
  // (0.9.17 óta), a /browser-live cím oda irányít.
  return `<!doctype html><html lang="hu"><head><meta charset="utf-8">
<meta http-equiv="refresh" content="0;url=/#browser">
<title>NovaSwarm közös böngésző</title></head><body>
<p>✋ Átveszem az irányítást / 🤖 Visszaadom a NovaSwarmnak — a közös böngésző a WebUI böngésző fülén érhető el, bevitt tartalom nem naplózódik:
<a href="/#browser">/#browser</a></p></body></html>`;
}
