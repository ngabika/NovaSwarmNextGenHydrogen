// NovaSwarm 0.9.27: spec-hiányok zárása őszinte korlátokkal.
// Google bekötési ellenőrzőlista, router optimalizálási terv (csak terv,
// alkalmazás nélkül), OS-frissítés éles runner whitelisttel.
import { spawn } from "node:child_process";
import type { DynamicRecord } from "../state/index.js";

export interface GoogleChecklistStep {
  id: string; done: boolean; label: string; hint: string;
}
export function googleSetupChecklist(cfg: DynamicRecord = {},
    redirectUri = ""): { ready: boolean; next: string | null;
      redirectUri: string; steps: GoogleChecklistStep[] } {
  const clientId = String(cfg.googleClientId || "").trim();
  const clientIdOk = /\.apps\.googleusercontent\.com$/.test(clientId);
  const secretOk = !!cfg.googleClientSecret;
  const redirect = String(cfg.googleRedirectUri || redirectUri || "").trim();
  let redirectOk = false;
  try {
    const u = new URL(redirect);
    redirectOk = (u.protocol === "https:" ||
      (u.protocol === "http:" &&
        /^(localhost|127\.0\.0\.1|100\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/
          .test(u.hostname))) &&
      u.pathname.endsWith("/api/phase5b/google/callback");
  } catch { redirectOk = false; }
  const tokenOk = !!(cfg.googleRefreshToken || cfg.googleAccessToken);
  const steps: GoogleChecklistStep[] = [
    { id: "clientId", done: clientIdOk, label: "OAuth Client ID",
      hint: clientId && !clientIdOk
        ? "A Client ID vége .apps.googleusercontent.com kell legyen."
        : "Google Cloud → APIs & Services → Credentials → OAuth client ID (Web application)." },
    { id: "secret", done: secretOk, label: "OAuth Client Secret",
      hint: "Csak a NovaSwarm felületén add meg, chatbe ne írd." },
    { id: "redirect", done: redirectOk, label: "Redirect URI",
      hint: redirect
        ? `Ezt pontosan add hozzá a Google Cloud klienshez: ${redirect}`
        : "A felület által mutatott redirect URI-t add hozzá a Google Cloud klienshez." },
    { id: "connect", done: tokenOk, label: "Bekötés jóváhagyása",
      hint: "Mentés után „Google bekötése”, majd engedélyezd a kért scope-okat." },
    { id: "probe", done: false, label: "Állapot ellenőrzése",
      hint: "Bekötés után futtasd az ellenőrzést; csatlakozva csak sikeres probe után mondunk." },
  ];
  const next = steps.find((s) => !s.done && s.id !== "probe")?.id ??
    (tokenOk ? "probe" : null);
  return { ready: clientIdOk && secretOk && redirectOk,
    next, redirectUri: redirect, steps };
}
export function googleChecklistText(cfg: DynamicRecord = {},
    redirectUri = ""): string {
  const c = googleSetupChecklist(cfg, redirectUri);
  return ["Google bekötési ellenőrzőlista:",
    ...c.steps.map((s) => `${s.done ? "✅" : "⬜"} ${s.label} — ${s.hint}`),
    c.ready
      ? "Következő lépés: Google bekötése gomb a Beállításokban."
      : "A hiányzó lépés után mentés, majd Google bekötése.",
  ].join("\n");
}

export interface RouterPlanStep {
  id: string; priority: string; change: string; from: string; to: string;
  risk: string; rollback: string; wifiDrop: boolean;
}
export function routerOptimizationPlan(input: string | string[] = ""):
    { applied: false; approvalRequired: true; steps: RouterPlanStep[];
      text: string } {
  const t = (Array.isArray(input) ? input.join("\n") : String(input || ""))
    .split("\n").filter((ln) =>
      !/(supported|capable|capability)[^=\n]*=/i.test(ln)).join("\n");
  const steps: RouterPlanStep[] = [];
  const add = (s: RouterPlanStep) => steps.push(s);
  if (/tkip/i.test(t)) add({ id: "wpa2-aes", priority: "P1",
    change: "Titkosítás", from: "WPA/WPA2 + AES/TKIP", to: "WPA2-Personal + AES only",
    risk: "Nagyon régi kliens kieshet; Wi-Fi jelszó nem változik.",
    rollback: "Titkosítás visszaállítása WPA/WPA2 + AES/TKIP-re.", wifiDrop: true });
  if (/wps[^=\n]*(enable|enabled|status)[^=\n]*=(true|1|enabled)/i.test(t) ||
      /wps[^=\n]*=(true|1|enabled)/i.test(t))
    add({ id: "wps-off", priority: "P1", change: "WPS",
      from: "bekapcsolva", to: "kikapcsolva mindkét sávon",
      risk: "Új eszköz csak jelszóval csatlakozik.",
      rollback: "WPS visszakapcsolása.", wifiDrop: false });
  if (/autochannel[^=\n]*=(true|1)/i.test(t))
    add({ id: "fixed-channel", priority: "P2", change: "Csatorna",
      from: "AutoChannel", to: "2,4 GHz ch11, 5 GHz ch60 (korábbi jóváhagyott terv)",
      risk: "Alkalmazáskor rövid Wi-Fi kiesés; zsúfolt környezetben csatornát újra kell mérni.",
      rollback: "AutoChannel visszakapcsolása.", wifiDrop: true });
  if (/operatingstandards?[^=\n]*=[^\n]*\bb\b/i.test(t) ||
      /standards?[^=\n]*=[^\n]*802\.11b/i.test(t))
    add({ id: "no-11b", priority: "P2", change: "2,4 GHz üzemmód",
      from: "b/g/n", to: "g/n/ax",
      risk: "Csak 802.11b-t tudó ősi eszköz nem csatlakozik.",
      rollback: "Üzemmód visszaállítása b/g/n-re.", wifiDrop: true });
  if (/channelwidth[^=\n]*=(auto|40|80\/40)/i.test(t))
    add({ id: "width", priority: "P2", change: "Csatornaszélesség",
      from: "AUTO", to: "2,4 GHz fix 20 MHz, 5 GHz explicit 80 MHz",
      risk: "Alkalmazáskor rövid Wi-Fi kiesés.",
      rollback: "Szélesség visszaállítása AUTO-ra.", wifiDrop: true });
  if (/(guest|hotspot|telekom)[^\n]*enable[^=\n]*=(true|1)/i.test(t) ||
      /ssid[^=\n]*=(telekom|guest|vendég)/i.test(t))
    add({ id: "hotspot-off", priority: "P2", change: "Telekom-Hotspot",
      from: "aktív", to: "kikapcsolva",
      risk: "Vendég/hotspot csatlakozás megszűnik.",
      rollback: "Hotspot visszakapcsolása.", wifiDrop: false });
  if (/upnp[^=\n]*=(true|1|enabled)/i.test(t))
    add({ id: "upnp-off", priority: "P1", change: "UPnP",
      from: "bekapcsolva", to: "kikapcsolva",
      risk: "Egyes játékok/kamerák kézi portnyitást igényelhetnek.",
      rollback: "UPnP visszakapcsolása.", wifiDrop: false });
  const text = steps.length
    ? ["Router optimalizálási terv (CSAK TERV, semmit nem alkalmaztam):",
      ...steps.map((s, i) =>
        `${i + 1}. [${s.priority}] ${s.change}: ${s.from} → ${s.to}` +
        `${s.wifiDrop ? " (rövid Wi-Fi kieséssel)" : ""}\n` +
        `   Kockázat: ${s.risk}\n   Visszaállítás: ${s.rollback}`),
      "Alkalmazás csak Gábor kifejezett döntésére, egy Wi-Fi kiesési ablakban, " +
      "előtte pillanatképpel és utána visszaolvasással."].join("\n")
    : "Router optimalizálási terv: a rendelkezésre álló adatok alapján nincs " +
      "tervezett módosítás. Semmit nem alkalmaztam.";
  return { applied: false, approvalRequired: true, steps, text };
}

const OS_ARGV_WHITELIST = new Set([
  "apt-get update", "apt-get -y upgrade", "dnf -y upgrade",
  "apk update", "apk upgrade", "pacman -Syu --noconfirm",
]);
export function isWhitelistedOsArgv(argv: unknown): argv is string[] {
  return Array.isArray(argv) && argv.every((x) => typeof x === "string") &&
    OS_ARGV_WHITELIST.has(argv.join(" "));
}
/** Éles OS-frissítés runner: csak whitelist argv, shell nélkül, timeouttal.
 *  A kapuk (jóváhagyás + root) a hívóban vannak; itt újra ellenőrizzük
 *  az argv-t, hogy injektált parancs akkor se fusson, ha a hívó hibázik. */
export function createOsRunner(opts: { timeoutMs?: number;
    spawnImpl?: typeof spawn } = {}) {
  const timeoutMs = Math.min(30 * 60 * 1000,
    Math.max(1000, Number(opts.timeoutMs) || 15 * 60 * 1000));
  const spawnImpl = opts.spawnImpl || spawn;
  return (argv: string[]) => new Promise<DynamicRecord>((resolve) => {
    if (!isWhitelistedOsArgv(argv))
      return resolve({ code: 126, output: "nem whitelist OS parancs, nem futott" });
    const [cmd, ...args] = argv as [string, ...string[]];
    const proc = spawnImpl(cmd, args, { shell: false, detached: true,
      env: { ...process.env, DEBIAN_FRONTEND: "noninteractive",
        LANG: "C.UTF-8" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", done = false;
    const finish = (code: number | null, extra = "") => {
      if (done) return; done = true; clearTimeout(timer);
      resolve({ code: code ?? 1, output: (out + extra).slice(-4000) });
    };
    const timer = setTimeout(() => {
      try { if (proc.pid) process.kill(-proc.pid, "SIGKILL"); } catch {}
      finish(124, "\nOS frissítés időtúllépés, folyamat leállítva.");
    }, timeoutMs);
    proc.stdout?.on("data", (d) => { out = (out + d).slice(-8000); });
    proc.stderr?.on("data", (d) => { out = (out + d).slice(-8000); });
    proc.on("error", (e) => finish(127, String(e?.message || e)));
    proc.on("close", (code) => finish(code));
  });
}
