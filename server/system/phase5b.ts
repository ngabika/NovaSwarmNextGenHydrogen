// NovaSwarm 0.9.4-B fázismodul (spec 12.3, 12.4, 16.3, 16.5, 17.4):
// Google szolgáltatások (Gmail/Naptár/Drive/Fotók) OAuth2 állapotmodell,
// ICS naptár + email fejlécek, Tippmix meccslista/odds, külső katalógus-
// import, cron végrehajtó logika, OS frissítés jóváhagyási kapuval.
// Őszinteségi szabály (spec 3.3): "csatlakozva" csak sikeres, valós
// ellenőrző hívás (probe) után mondható; token puszta megléte nem elég.
// Token/titok csak a vaultban él (server.js SECRETS), válaszba/logba/
// auditba sosem kerül. Minden külső hívás injektálható fetch-csel/forrással
// tesztelhető mockkal, $0 költéssel. Fogadás sosem automatikus, OS
// frissítés élesben runner nélkül nem fut.
import { validateCronJob, nextCronRun } from "../memory/phase4c.js";
import { errMsg, errCode } from "../state/index.js";
import type { NovaConfig, DynamicRecord, PhaseContext } from "../state/index.js";
import { st, serverT } from "../i18n.js";
import { googleSetupChecklist, googleChecklistText } from "./round52.js";
import { safeFetchResponse } from "./safeFetch.js";
export { googleSetupChecklist, googleChecklistText };

let ctx: PhaseContext | null = null; // {cfg,audit,saveCfg,fetchImpl,emailSource,tippmixSource,osRunner,cronRunner}
const audit = (e: string, d: string) => { try { ctx?.audit?.(e, d); } catch {} };
const cfgOf = (cfg?: NovaConfig): NovaConfig => cfg || ctx?.cfg || ({} as NovaConfig);
export const phase5bHelp = (cfg?: NovaConfig) =>
  st(cfg?.language ?? ctx?.cfg?.language, "srv.help.phase5b");
export const PHASE5B_HELP = st("hu", "srv.help.phase5b");

export function initPhase5b(c: PhaseContext) {
  ctx = c;
  const cfg = ctx!.cfg;
  if (cfg.googleClientId === undefined) cfg.googleClientId = "";
  if (cfg.googleClientSecret === undefined) cfg.googleClientSecret = "";
  if (cfg.googleRefreshToken === undefined) cfg.googleRefreshToken = "";
  if (cfg.googleAccessToken === undefined) cfg.googleAccessToken = "";
  if (cfg.googleTokenExpiresAt === undefined) cfg.googleTokenExpiresAt = null;
  if (!Array.isArray(cfg.googleScopes)) cfg.googleScopes = [];
  if (cfg.calendarIcsUrl === undefined) cfg.calendarIcsUrl = "";
  if (cfg.tippmixSourceUrl === undefined) cfg.tippmixSourceUrl = "";
  if (cfg.catalogUrl === undefined) cfg.catalogUrl = "";
  if (!Array.isArray(cfg.importedTemplates)) cfg.importedTemplates = [];
  if (!Array.isArray(cfg.cronJobs)) cfg.cronJobs = [];
  return ctx;
}

// ================= 12.4 Google OAuth2 állapotmodell =================
// Szolgáltatásonként saját scope és valós, olcsó ellenőrző végpont (probe).
// 0.9.32 Google MCP: minden szolgáltatás, scope mező szóközzel elválasztott lista.
export const GOOGLE_SERVICES: Record<string, { label: string; scope: string; probeUrl: string; probeMethod?: string; probeBody?: string; serviceProbeUrl?: string }> = {
  gmail: { label: "Gmail",
    scope: "https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/gmail.send",
    probeUrl: "https://gmail.googleapis.com/gmail/v1/users/me/profile" },
  calendar: { label: "Naptár",
    scope: "https://www.googleapis.com/auth/calendar",
    probeUrl: "https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=1" },
  contacts: { label: "Kontaktok",
    scope: "https://www.googleapis.com/auth/contacts",
    probeUrl: "https://people.googleapis.com/v1/people/me/connections?pageSize=1&personFields=names" },
  drive: { label: "Drive",
    scope: "https://www.googleapis.com/auth/drive",
    probeUrl: "https://www.googleapis.com/drive/v3/about?fields=user" },
  docs: { label: "Docs",
    scope: "https://www.googleapis.com/auth/documents",
    probeUrl: "https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id,name,mimeType)&q=mimeType%3D%27application%2Fvnd.google-apps.document%27",
    serviceProbeUrl: "https://docs.googleapis.com/v1/documents/{id}" },
  sheets: { label: "Sheets",
    scope: "https://www.googleapis.com/auth/spreadsheets",
    probeUrl: "https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id,name,mimeType)&q=mimeType%3D%27application%2Fvnd.google-apps.spreadsheet%27",
    serviceProbeUrl: "https://sheets.googleapis.com/v4/spreadsheets/{id}?includeGridData=false" },
  slides: { label: "Slides",
    scope: "https://www.googleapis.com/auth/presentations",
    probeUrl: "https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id,name,mimeType)&q=mimeType%3D%27application%2Fvnd.google-apps.presentation%27",
    serviceProbeUrl: "https://slides.googleapis.com/v1/presentations/{id}" },
  tasks: { label: "Tasks",
    scope: "https://www.googleapis.com/auth/tasks",
    probeUrl: "https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=1" },
  forms: { label: "Forms",
    scope: "https://www.googleapis.com/auth/forms.body https://www.googleapis.com/auth/forms.responses.readonly",
    probeUrl: "https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id,name,mimeType)&q=mimeType%3D%27application%2Fvnd.google-apps.form%27",
    serviceProbeUrl: "https://forms.googleapis.com/v1/forms/{id}" },
  photos: { label: "Fotók",
    scope: "https://www.googleapis.com/auth/photoslibrary.readonly",
    probeUrl: "https://photoslibrary.googleapis.com/v1/mediaItems?pageSize=1" },
  youtube: { label: "YouTube",
    scope: "https://www.googleapis.com/auth/youtube.readonly",
    probeUrl: "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true" },
  youtubeAnalytics: { label: "YouTube Analytics",
    scope: "https://www.googleapis.com/auth/yt-analytics.readonly",
    probeUrl: "https://youtubeanalytics.googleapis.com/v2/reports?ids=channel%3D%3DMINE&startDate=2026-01-01&endDate=2026-01-02&metrics=views" },
  driveActivity: { label: "Drive Activity",
    scope: "https://www.googleapis.com/auth/drive.activity.readonly",
    probeUrl: "https://driveactivity.googleapis.com/v2/activity:query",
    probeMethod: "POST", probeBody: "{\"pageSize\":1}" },
  chat: { label: "Google Chat",
    scope: "https://www.googleapis.com/auth/chat.spaces.readonly https://www.googleapis.com/auth/chat.messages.readonly",
    probeUrl: "https://chat.googleapis.com/v1/spaces?pageSize=1" },
  meet: { label: "Google Meet",
    scope: "https://www.googleapis.com/auth/meetings.space.readonly",
    probeUrl: "https://meet.googleapis.com/v2/conferenceRecords?pageSize=1" },
  analytics: { label: "Google Analytics",
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    probeUrl: "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=1" },
  searchConsole: { label: "Search Console",
    scope: "https://www.googleapis.com/auth/webmasters.readonly",
    probeUrl: "https://www.googleapis.com/webmasters/v3/sites" },
  books: { label: "Google Books",
    scope: "https://www.googleapis.com/auth/books",
    probeUrl: "https://www.googleapis.com/books/v1/mylibrary/bookshelves" },
  photosPicker: { label: "Photos Picker",
    scope: "https://www.googleapis.com/auth/photospicker.mediaitems.readonly",
    probeUrl: "https://photospicker.googleapis.com/v1/sessions?pageSize=1" },
  workspaceEvents: { label: "Workspace Events",
    scope: "https://www.googleapis.com/auth/chat.messages.readonly https://www.googleapis.com/auth/meetings.space.readonly",
    probeUrl: "https://workspaceevents.googleapis.com/v1/subscriptions?pageSize=1&filter=event_types%3A%22google.workspace.chat.message.v1.created%22" },
  classroom: { label: "Google Classroom",
    scope: "https://www.googleapis.com/auth/classroom.courses.readonly",
    probeUrl: "https://classroom.googleapis.com/v1/courses?pageSize=1" },
  blogger: { label: "Blogger",
    scope: "https://www.googleapis.com/auth/blogger.readonly",
    probeUrl: "https://www.googleapis.com/blogger/v3/users/self/blogs" },
};
// 0.9.36: engedélyezett, de nem felhasználói OAuth-probe-bal beköthető API-k.
// Őszinte státusz: kulcs/service account/remote MCP kell, nem hamisítunk csatlakozást.
export const GOOGLE_EXTRA_SERVICES = [
  { label: "Gemini API", state: "api_key_required", note: "Gemini kulcs a vaultban/providerben" },
  { label: "Firebase Cloud Messaging", state: "service_account_required", note: "service account kell" },
  { label: "Workspace MCP", state: "remote_mcp_gated", note: "remote MCP bekötés külön jóváhagyással" },
  { label: "Gmail MCP", state: "remote_mcp_gated", note: "remote MCP bekötés külön jóváhagyással" },
] as const;

export const googleScopeList = (service: string) =>
  (GOOGLE_SERVICES[service]?.scope || "").split(/\s+/).filter(Boolean);
export const ALL_GOOGLE_SCOPES = [...new Set(
  Object.values(GOOGLE_SERVICES).flatMap((s) => s.scope.split(/\s+/)))];
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
// A probe eredménye csak memóriában él: újraindítás után újra
// "nem ellenőrzött" az állapot, nem hamisítunk csatlakozást.
let lastGoogleProbe: DynamicRecord | null = null; // {at, results:{service:{connected,status,error}}}
export const GOOGLE_PROBE_FRESH_MS = 60 * 60 * 1000;

/** Token lejárat ms-ban, vagy null ha hiányzik/érvénytelen. Érvénytelen
 *  lejárat sosem számít frissnek. */
export function googleTokenExpiryMs(cfg: NovaConfig): number | null {
  const raw = cfgOf(cfg).googleTokenExpiresAt;
  if (raw === null || raw === undefined || raw === "") return null;
  const ms = typeof raw === "number" ? raw : new Date(raw).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}
export function googleAuthState(cfg: NovaConfig, now = new Date()) {
  const c = cfgOf(cfg);
  const hasClientId = !!String(c.googleClientId || "").trim();
  const hasClientSecret = !!c.googleClientSecret;
  const hasRefreshToken = !!c.googleRefreshToken;
  const hasAccessToken = !!c.googleAccessToken;
  const expiresAt = c.googleTokenExpiresAt || null;
  const expiryMs = googleTokenExpiryMs(c);
  // Access token érvényes lejárat nélkül lejártként kezelendő.
  const expired = hasAccessToken &&
    (expiryMs === null || expiryMs <= now.getTime());
  let state: string;
  if (!hasClientId || !hasClientSecret) state = "not_configured";
  else if (!hasAccessToken && !hasRefreshToken) state = "not_connected";
  else if (expired && !hasRefreshToken) state = "expired";
  else state = "configured_unverified";
  return { state, hasClientId, hasClientSecret, hasRefreshToken,
    hasAccessToken, expiresAt, expired: !!expired,
    scopes: Array.isArray(c.googleScopes) ? [...c.googleScopes] : [],
    // Csatlakozottnak csak friss, sikeres probe után számít (lásd lent).
    connected: false };
}
export function googleServiceStatus(service: string, cfg: NovaConfig, now = new Date()) {
  const svc = Object.hasOwn(GOOGLE_SERVICES, service)
    ? GOOGLE_SERVICES[service] : undefined;
  if (!svc) throw new Error(`ismeretlen Google szolgáltatás: ${service}`);
  const auth = googleAuthState(cfg, now);
  const probe = lastGoogleProbe?.results?.[service] || null;
  const probeFresh = !!lastGoogleProbe &&
    now.getTime() - new Date(lastGoogleProbe.at).getTime() <= GOOGLE_PROBE_FRESH_MS;
  const connected = !!(probeFresh && probe?.connected && !auth.expired &&
    auth.hasAccessToken);
  let state = auth.state;
  if (connected) state = "connected";
  else if (probeFresh && probe && !probe.connected &&
      auth.state === "configured_unverified") state = "probe_failed";
  return { service, label: svc.label, scope: svc.scope,
    scopeGranted: googleScopeList(service).every((x) => auth.scopes.includes(x)),
    state, connected,
    verifiedAt: connected ? (lastGoogleProbe?.at ?? null) : null,
    probeStatus: probeFresh ? (probe?.status ?? null) : null,
    probeError: probeFresh && !connected ? (probe?.error || null) : null };
}
export function googleStatus(cfg: NovaConfig, now = new Date()) {
  return { auth: googleAuthState(cfg, now),
    services: Object.keys(GOOGLE_SERVICES)
      .map((s) => googleServiceStatus(s, cfg, now)) };
}
const GOOGLE_STATE_KEYS: Record<string, string> = {
  not_configured: "srv.google.notConfigured",
  not_connected: "srv.google.notConnected",
  expired: "srv.google.expired",
  configured_unverified: "srv.google.unverified",
  probe_failed: "srv.google.probeFailed",
  connected: "srv.google.connected",
};
const googleStateText = (state: string, cfg?: NovaConfig) =>
  st(cfg?.language ?? ctx?.cfg?.language, GOOGLE_STATE_KEYS[state] || state);
const GOOGLE_STATE_TEXT = Object.fromEntries(Object.entries(GOOGLE_STATE_KEYS)
  .map(([state, key]) => [state, st("hu", key)]));
export function googleStatusText(cfg: NovaConfig, now = new Date()) {
  const { services } = googleStatus(cfg, now);
  const connectedCount = services.filter((x) => x.connected).length;
  return [`Google szolgáltatások állapota: ${connectedCount}/${services.length} connected`,
    ...services.map((s) => `- ${s.label}: ${googleStateText(s.state)}` +
      (s.verifiedAt ? ` (ellenőrizve: ${s.verifiedAt})` : "") +
      (s.probeError ? ` — ${s.probeError}` : ""))].join("\n");
}
// OAuth2 engedélyező URL összeállítása (tiszta függvény, titok nélkül).
export function buildGoogleAuthUrl({ clientId, redirectUri,
  services = Object.keys(GOOGLE_SERVICES), state = "" }: DynamicRecord = {}) {
  if (!String(clientId || "").trim())
    return { ok: false, error: "nincs Google OAuth clientId beállítva" };
  if (!String(redirectUri || "").trim())
    return { ok: false, error: "redirectUri kell az OAuth folyamathoz" };
  const scopes = (Array.isArray(services) ? services : [])
    .map((s: string) => Object.hasOwn(GOOGLE_SERVICES, s)
      ? GOOGLE_SERVICES[s]?.scope : undefined).filter(Boolean);
  if (!scopes.length) return { ok: false, error: "nincs érvényes szolgáltatás" };
  const u = new URL(GOOGLE_AUTH_URL);
  u.searchParams.set("client_id", String(clientId).trim());
  u.searchParams.set("redirect_uri", String(redirectUri).trim());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", scopes.join(" "));
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  if (state) u.searchParams.set("state", String(state));
  return { ok: true, url: u.toString(), scopes };
}
async function googleTokenRequest(params: DynamicRecord, fetchImpl: typeof fetch) {
  const f = fetchImpl || ctx?.fetchImpl || globalThis.fetch;
  if (typeof f !== "function")
    return { ok: false, error: "nincs fetch bekötve a token-kéréshez" };
  let r;
  try {
    r = await f(GOOGLE_TOKEN_URL, { method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params).toString() });
  } catch (e) { return { ok: false, error: `hálózati hiba: ${errMsg(e)}` }; }
  const data = (await r.json().catch(() => ({}))) as DynamicRecord;
  if (!r.ok || !data.access_token)
    // A hibaüzenetbe sosem kerül kliens-titok/kód/token érték.
    return { ok: false, status: r.status,
      error: `Google token-kérés sikertelen (${r.status})` +
        (data.error ? `: ${String(data.error).slice(0, 80)}` : "") };
  const expiresInSec = data.expires_in === undefined ? 3600
    : Number(data.expires_in);
  if (!Number.isFinite(expiresInSec) || expiresInSec <= 0 ||
      expiresInSec > 30 * 86400)
    return { ok: false, status: r.status,
      error: "Google token-kérés sikertelen: érvénytelen expires_in" };
  return { ok: true, status: r.status,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || "",
    expiresInSec,
    scopes: String(data.scope || "").split(/\s+/).filter(Boolean) };
}
export async function exchangeGoogleCode({ code, clientId, clientSecret,
  redirectUri, fetchImpl }: DynamicRecord = {}) {
  if (!code || !clientId || !clientSecret || !redirectUri)
    return { ok: false, error: "kód, clientId, clientSecret és redirectUri kell" };
  return googleTokenRequest({ code, client_id: clientId,
    client_secret: clientSecret, redirect_uri: redirectUri,
    grant_type: "authorization_code" }, fetchImpl);
}
export async function refreshGoogleAccessToken({ refreshToken, clientId,
  clientSecret, fetchImpl }: DynamicRecord = {}) {
  if (!refreshToken || !clientId || !clientSecret)
    return { ok: false, error: "refresh token, clientId és clientSecret kell" };
  return googleTokenRequest({ refresh_token: refreshToken,
    client_id: clientId, client_secret: clientSecret,
    grant_type: "refresh_token" }, fetchImpl);
}
// Tokenek tárolása: csak cfg mezőkbe, amiket a server.js vaultba titkosít
// mentéskor. Érték sosem kerül auditba/válaszba.
export function storeGoogleTokens(tokens: DynamicRecord, cfg: NovaConfig, now = new Date()) {
  const c = cfgOf(cfg);
  if (!tokens?.accessToken || typeof tokens.accessToken !== "string")
    return { ok: false, error: "nincs access token" };
  if (tokens.refreshToken !== undefined && tokens.refreshToken !== "" &&
      typeof tokens.refreshToken !== "string")
    return { ok: false, error: "érvénytelen refresh token" };
  const expiresInSec = tokens.expiresInSec === undefined ? 3600
    : Number(tokens.expiresInSec);
  // Negatív/óriási/NaN élettartam: elutasítva, cfg érintetlen marad.
  if (!Number.isFinite(expiresInSec) || expiresInSec <= 0 ||
      expiresInSec > 30 * 86400 || !Number.isFinite(now?.getTime?.()))
    return { ok: false, error: "érvénytelen token-élettartam (expiresInSec)" };
  const expiresAt = new Date(now.getTime() + expiresInSec * 1000);
  if (!Number.isFinite(expiresAt.getTime()))
    return { ok: false, error: "érvénytelen token-élettartam (expiresInSec)" };
  c.googleAccessToken = tokens.accessToken;
  if (tokens.refreshToken) c.googleRefreshToken = tokens.refreshToken;
  c.googleTokenExpiresAt = expiresAt.toISOString();
  if (Array.isArray(tokens.scopes) && tokens.scopes.length)
    c.googleScopes = tokens.scopes.filter((x: unknown) => typeof x === "string");
  lastGoogleProbe = null; // új token = újra ellenőrizendő, nem "csatlakozva"
  audit("google.tokens.stored", "token vaultba mentve (érték nélkül)");
  return { ok: true, expiresAt: c.googleTokenExpiresAt,
    scopes: [...(c.googleScopes || [])] };
}
// Auto token-refresh: lejárt/közel lejáró access token esetén refresh
// tokennel újítunk (probe/email előtt hívva), és vaultba mentünk.
// Refresh nélkül őszinte hiba, nem hamisítunk érvényes tokent.
export async function ensureFreshGoogleToken({ cfg, fetchImpl,
  now = new Date(), marginMs = 60000 }: DynamicRecord = {}) {
  const c = cfgOf(cfg);
  const expiresAt = googleTokenExpiryMs(c);
  const margin = Number.isFinite(Number(marginMs)) && Number(marginMs) >= 0
    ? Number(marginMs) : 60000;
  if (c.googleAccessToken && expiresAt !== null &&
      expiresAt - now.getTime() > margin)
    return { ok: true, refreshed: false, expiresAt: c.googleTokenExpiresAt || null };
  if (!c.googleRefreshToken || !c.googleClientId || !c.googleClientSecret)
    return { ok: false, refreshed: false,
      error: !c.googleAccessToken && !c.googleRefreshToken
        ? "Google nincs bekötve (nincs token)"
        : "Google token lejárt és nincs refresh lehetőség (újra be kell kötni)" };
  const r = await refreshGoogleAccessToken({
    refreshToken: c.googleRefreshToken, clientId: c.googleClientId,
    clientSecret: c.googleClientSecret, fetchImpl });
  if (!r.ok) return { ok: false, refreshed: false, error: r.error };
  const stored = storeGoogleTokens(r, c, now);
  if (c === ctx?.cfg) ctx!.saveCfg?.(); // vaultba, érték kiírása nélkül
  audit("google.token.refresh", "access token automatikusan frissítve");
  return { ok: true, refreshed: true, expiresAt: stored.expiresAt };
}
export function disconnectGoogle(cfg: NovaConfig) {
  const c = cfgOf(cfg);
  c.googleAccessToken = ""; c.googleRefreshToken = "";
  c.googleTokenExpiresAt = null; c.googleScopes = [];
  lastGoogleProbe = null;
  audit("google.disconnect", "tokenek törölve");
  return { ok: true };
}
// Valós ellenőrzés: tényleges hívás a szolgáltatás végpontjára a
// tokennel. Token nélkül fetch sem indul, az állapot őszintén
// "nincs bekötve". 0.9.40: szolgáltatásonkénti timeout, párhuzamos
// probe, Google hiba-ok diagnosztika (API nincs engedélyezve / scope
// hiány / token elutasítva), Docs/Sheets/Slides/Forms esetén a Drive
// keresés után szolgáltatás-saját GET is fut, ha van fájl.
export const GOOGLE_PROBE_TIMEOUT_MS = 8000;
async function fetchWithTimeout(f: typeof fetch, url: string,
    init: DynamicRecord, timeoutMs: number) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      f(url, { ...init, signal: controller.signal }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => { controller.abort();
          reject(Object.assign(new Error("timeout"), { code: "timeout" }));
        }, timeoutMs);
      }),
    ]);
  } finally { clearTimeout(timer); }
}
function googleProbeDiagnostic(status: number, data: DynamicRecord) {
  const raw = JSON.stringify(data?.error || data || {}).slice(0, 600);
  const msg = String(data?.error?.message || data?.error_description ||
    data?.error?.status || "").slice(0, 160);
  if (/SERVICE_DISABLED|has not been used|is disabled|not enabled/i.test(raw))
    return { code: "api_not_enabled",
      error: `a Google API nincs engedélyezve a projektben (${status})${msg ? `: ${msg}` : ""}` };
  if (/insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT|scope/i.test(raw) && status === 403)
    return { code: "scope_missing",
      error: `hiányzó Google scope, újra kell kötni (${status})${msg ? `: ${msg}` : ""}` };
  if (status === 401 || status === 403)
    return { code: "token_rejected",
      error: `a Google elutasította a tokent (${status})${msg ? `: ${msg}` : ""}` };
  if (status === 404)
    return { code: "not_found",
      error: `a Google 404 választ adott${msg ? `: ${msg}` : ""}` };
  if (status === 429)
    return { code: "rate_limited", error: "Google kvóta/rate limit (429)" };
  return { code: `http_${status}`,
    error: `a Google ${status} választ adott${msg ? `: ${msg}` : ""}` };
}
async function googleProbeCall(f: typeof fetch, url: string,
    token: string, timeoutMs: number, method = "GET", body?: string) {
  const r = await fetchWithTimeout(f, url, { method,
    ...(body ? { body } : {}),
    headers: { authorization: `Bearer ${token}`,
      ...(body ? { "content-type": "application/json" } : {}) } }, timeoutMs);
  let data: DynamicRecord = {};
  try { data = await r.json() as DynamicRecord; } catch { data = {}; }
  return { r, data };
}
export async function probeGoogleService(service: string, { cfg, fetchImpl,
  now = new Date(), timeoutMs = GOOGLE_PROBE_TIMEOUT_MS,
  skipFresh = false }: DynamicRecord = {}) {
  const svc = Object.hasOwn(GOOGLE_SERVICES, service)
    ? GOOGLE_SERVICES[service] : undefined;
  if (!svc) throw new Error(`ismeretlen Google szolgáltatás: ${service}`);
  const c = cfgOf(cfg);
  const timeout = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
    ? Math.min(30000, Number(timeoutMs)) : GOOGLE_PROBE_TIMEOUT_MS;
  if (!skipFresh) {
    const fresh = await ensureFreshGoogleToken({ cfg: c, fetchImpl, now });
    if (!fresh.ok || !c.googleAccessToken)
      return { service, connected: false, status: null, code: "not_connected",
        error: fresh.error || googleStateText(googleAuthState(c, now).state, c) };
  } else if (!c.googleAccessToken)
    return { service, connected: false, status: null, code: "not_connected",
      error: "Google nincs bekötve (nincs token)" };
  const f = fetchImpl || ctx?.fetchImpl || globalThis.fetch;
  if (typeof f !== "function")
    return { service, connected: false, status: null, code: "no_fetch",
      error: "nincs fetch bekötve az ellenőrzéshez" };
  const started = Date.now();
  try {
    const first = await googleProbeCall(f, svc.probeUrl,
      c.googleAccessToken, timeout, svc.probeMethod || "GET", svc.probeBody);
    if (!first.r.ok) {
      const d = googleProbeDiagnostic(first.r.status, first.data);
      return { service, connected: false, status: first.r.status,
        code: d.code, error: d.error, durationMs: Date.now() - started };
    }
    // Docs/Sheets/Slides/Forms: szolgáltatás-saját végpont is, ha a
    // Drive keresés talált fájlt. Fájl nélkül őszintén jelöljük, hogy
    // csak a keresés bizonyított, nem hamisítunk saját probe-ot.
    if (svc.serviceProbeUrl) {
      const id = first.data?.files?.[0]?.id;
      if (!id)
        return { service, connected: true, status: first.r.status,
          code: "ok_drive_search_no_file", error: null,
          probeKind: "drive_search_no_file",
          note: "nincs ilyen fájl, Drive keresés OK; szolgáltatás-saját GET fájl nélkül nem futott",
          durationMs: Date.now() - started };
      const second = await googleProbeCall(f,
        svc.serviceProbeUrl.replace("{id}", encodeURIComponent(String(id))),
        c.googleAccessToken, timeout);
      if (!second.r.ok) {
        const d = googleProbeDiagnostic(second.r.status, second.data);
        return { service, connected: false, status: second.r.status,
          code: d.code, error: d.error, probeKind: "service_get",
          durationMs: Date.now() - started };
      }
      return { service, connected: true, status: second.r.status,
        code: "ok", error: null, probeKind: "service_get",
        durationMs: Date.now() - started };
    }
    return { service, connected: true, status: first.r.status,
      code: "ok", error: null, probeKind: "service_endpoint",
      durationMs: Date.now() - started };
  } catch (e) {
    const timeoutHit = (e as DynamicRecord)?.code === "timeout" ||
      /timeout|aborted/i.test(errMsg(e));
    return { service, connected: false, status: null,
      code: timeoutHit ? "timeout" : "network_error",
      error: timeoutHit
        ? `Google probe időtúllépés (${timeout} ms)`
        : `hálózati hiba: ${errMsg(e)}`,
      durationMs: Date.now() - started };
  }
}
export async function probeGoogleServices({ cfg, fetchImpl,
  now = new Date(), timeoutMs = GOOGLE_PROBE_TIMEOUT_MS }: DynamicRecord = {}) {
  const c = cfgOf(cfg);
  const services = Object.keys(GOOGLE_SERVICES);
  const fresh = await ensureFreshGoogleToken({ cfg: c, fetchImpl, now });
  let results: DynamicRecord;
  if (!fresh.ok || !c.googleAccessToken) {
    // Token nélkül fetch sem indul: őszintén 0/22.
    results = Object.fromEntries(services.map((service) => [service, {
      service, connected: false, status: null, code: "not_connected",
      error: fresh.error || "Google nincs bekötve (nincs token)" }]));
  } else {
    const settled = await Promise.all(services.map((service) =>
      probeGoogleService(service, { cfg: c, fetchImpl, now, timeoutMs,
        skipFresh: true })));
    results = Object.fromEntries(settled.map((r) => [r.service, r]));
  }
  lastGoogleProbe = { at: now.toISOString(), results };
  const connectedCount = (Object.values(results) as DynamicRecord[])
    .filter((r) => r.connected).length;
  audit("google.probe", `${connectedCount}/${services.length} szolgáltatás OK`);
  return { at: lastGoogleProbe.at, results, connectedCount,
    total: services.length, summary: `${connectedCount}/${services.length}`,
    status: googleStatus(cfg, now) };
}

// ================= Email fejlécek (injektált forrás / Gmail API) =================
export function normalizeEmailHeader(h: DynamicRecord = {}) {
  const date = h.date ? new Date(h.date) : null;
  return { id: String(h.id || ""), from: String(h.from || "").slice(0, 200),
    subject: String(h.subject || "(nincs tárgy)").slice(0, 300),
    date: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    snippet: String(h.snippet || "").slice(0, 300),
    unread: !!h.unread };
}
const fold = (s: string) => String(s || "").toLowerCase()
  .normalize("NFD").replace(/[̀-ͯ]/g, "");
export function searchEmailHeaders(headers: DynamicRecord[] = [], query = "", limit = 20) {
  const q = fold(query).trim();
  const all = headers.map(normalizeEmailHeader)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const hits = q ? all.filter((h) =>
    fold(`${h.from} ${h.subject} ${h.snippet}`).includes(q)) : all;
  return hits.slice(0, Math.max(1, limit));
}
// Forrás nélkül őszinte hiba; forrás lehet tömb vagy (async) függvény.
export async function listEmailHeaders({ source, query = "", limit = 20 }: DynamicRecord = {}) {
  const src = source ?? ctx?.emailSource;
  if (src === undefined || src === null)
    return { ok: false, connected: false,
      error: "email nincs bekötve: nincs forrás (Gmail OAuth vagy injektált forrás kell)" };
  try {
    const raw = typeof src === "function" ? await src({ query, limit }) : src;
    if (!Array.isArray(raw))
      return { ok: false, error: "az email forrás nem listát adott vissza" };
    return { ok: true, headers: searchEmailHeaders(raw, query, limit) };
  } catch (e) { return { ok: false, error: `email forrás hiba: ${errMsg(e)}` }; }
}
// Valós Gmail fejléc-olvasás access tokennel (tesztben mock fetch).
export async function fetchGmailHeaders({ cfg, fetchImpl, query = "",
  limit = 10 }: DynamicRecord = {}) {
  const c = cfgOf(cfg);
  const fresh = await ensureFreshGoogleToken({ cfg: c, fetchImpl });
  if (!fresh.ok || !c.googleAccessToken)
    return { ok: false, connected: false,
      error: fresh.error || "Gmail nincs bekötve: nincs access token" };
  const f = fetchImpl || ctx?.fetchImpl || globalThis.fetch;
  if (typeof f !== "function")
    return { ok: false, error: "nincs fetch bekötve a Gmail olvasáshoz" };
  const headers = { authorization: `Bearer ${c.googleAccessToken}` };
  const listUrl = "https://gmail.googleapis.com/gmail/v1/users/me/messages?" +
    new URLSearchParams({ maxResults: String(Math.min(50, Math.max(1, limit))),
      ...(query ? { q: query } : {}) }).toString();
  let r;
  try { r = await f(listUrl, { headers }); }
  catch (e) { return { ok: false, error: `hálózati hiba: ${errMsg(e)}` }; }
  if (!r.ok) return { ok: false, status: r.status,
    error: `Gmail lista sikertelen (${r.status})` };
  const data = await r.json().catch(() => ({}));
  const out = [];
  for (const m of (data.messages || []).slice(0, limit)) {
    const mr = await f("https://gmail.googleapis.com/gmail/v1/users/me/" +
      `messages/${encodeURIComponent(m.id)}?format=metadata` +
      "&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date",
      { headers });
    if (!mr.ok) continue;
    const md = await mr.json().catch(() => ({}));
    const hs = Object.fromEntries((md.payload?.headers || [])
      .map((h: DynamicRecord) => [String(h.name).toLowerCase(), h.value]));
    out.push(normalizeEmailHeader({ id: m.id, from: hs.from,
      subject: hs.subject, date: hs.date, snippet: md.snippet,
      unread: (md.labelIds || []).includes("UNREAD") }));
  }
  return { ok: true, headers: out };
}
export function emailText(result: DynamicRecord, query = "") {
  if (!result?.ok) return `Email: ${result?.error || "ismeretlen hiba"}`;
  if (!result.headers.length)
    return query ? `Nincs email találat erre: ${query}` : "Nincs email fejléc.";
  return [`Email fejlécek (${result.headers.length}):`,
    ...result.headers.map((h: DynamicRecord) =>
      `- ${h.date ? h.date.slice(0, 16).replace("T", " ") : "?"} | ` +
      `${h.from} | ${h.subject}${h.unread ? " [olvasatlan]" : ""}`)].join("\n");
}

// ================= ICS naptár olvasás =================
function validYmd(y: number, mo: number, d: number): boolean {
  if (mo < 1 || mo > 12 || d < 1) return false;
  const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d <= dim;
}
function parseIcsDate(value: unknown, params = "") {
  const v = String(value || "").trim();
  let m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) {
    if (!validYmd(+m[1]!, +m[2]!, +m[3]!)) return null;
    return new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)).toISOString();
  }
  m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  // Érvénytelen komponens (feb. 30., 24:60) nem göröghet át érvényesre.
  if (!validYmd(+(y ?? 0), +(mo ?? 0), +(d ?? 0)) ||
      +(h ?? 0) > 23 || +(mi ?? 0) > 59 || +(s ?? 0) > 59) return null;
  const utcMs = Date.UTC(+(y ?? 0), +(mo ?? 1) - 1, +(d ?? 1),
    +(h ?? 0), +(mi ?? 0), +(s ?? 0));
  if (z) return new Date(utcMs).toISOString();
  // 0.9.23: TZID időzóna figyelembevétele (Intl eltolás-számítással).
  const tz = /TZID=([^;:]+)/i.exec(params)?.[1]?.replace(/^"|"$/g, "");
  if (tz) {
    try {
      const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        hourCycle: "h23" });
      let guess = utcMs;
      for (let i = 0; i < 3; i++) {
        const parts = Object.fromEntries(fmt.formatToParts(new Date(guess))
          .map((p) => [p.type, p.value]));
        const asUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!,
          +parts.hour!, +parts.minute!, +parts.second!);
        guess += utcMs - asUtc;
      }
      return new Date(guess).toISOString();
    } catch { /* ismeretlen zóna: lebegő idő alább */ }
  }
  const dt = new Date(+(y ?? 0), +(mo ?? 1) - 1, +(d ?? 1),
    +(h ?? 0), +(mi ?? 0), +(s ?? 0));
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}
const unescapeIcs = (s: string) => String(s || "")
  .replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";")
  .replace(/\\\\/g, "\\").trim();
export function parseIcs(text: string) {
  const unfolded = String(text || "").replace(/\r\n/g, "\n")
    .replace(/\n[ \t]/g, ""); // sorfolytatás (folding) feloldása
  const events: DynamicRecord[] = [];
  let cur: DynamicRecord | null = null;
  for (const line of unfolded.split("\n")) {
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") {
      if (cur?.start) events.push({ uid: cur.uid || "",
        summary: cur.summary || "(nincs cím)", start: cur.start,
        end: cur.end || null, location: cur.location || "",
        rrule: cur.rrule || "", exdates: cur.exdates || [],
        description: (cur.description || "").slice(0, 500) });
      cur = null; continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const [name, ...params] = line.slice(0, idx).split(";");
    const value = line.slice(idx + 1);
    if (name === "UID") cur.uid = value.trim();
    else if (name === "SUMMARY") cur.summary = unescapeIcs(value);
    else if (name === "LOCATION") cur.location = unescapeIcs(value);
    else if (name === "DESCRIPTION") cur.description = unescapeIcs(value);
    else if (name === "DTSTART") cur.start = parseIcsDate(value, params.join(";"));
    else if (name === "DTEND") cur.end = parseIcsDate(value, params.join(";"));
    else if (name === "RRULE") cur.rrule = value.trim();
    else if (name === "EXDATE") {
      cur.exdates = cur.exdates || [];
      for (const part of value.split(",")) {
        const raw = part.trim();
        if (/^\d{8}$/.test(raw) && validYmd(+raw.slice(0, 4),
            +raw.slice(4, 6), +raw.slice(6, 8)))
          cur.exdates.push(
            `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
        else {
          const iso = parseIcsDate(raw, params.join(";"));
          if (iso) cur.exdates.push(iso);
        }
      }
    }
  }
  return events.sort((a, b) => a.start.localeCompare(b.start));
}
const BYDAY_INDEX: Record<string, number> = { MO: 0, TU: 1, WE: 2, TH: 3,
  FR: 4, SA: 5, SU: 6 }; // hétfő = 0
export function upcomingEvents(events: DynamicRecord[] = [], now = new Date(), limit = 10) {
  const out: DynamicRecord[] = [];
  const horizon = now.getTime() + 366 * 86400000;
  for (const e of Array.isArray(events) ? events : []) {
    if (!e || typeof e !== "object") continue;
    const startDate = new Date(e.start);
    if (!Number.isFinite(startDate.getTime())) continue;
    const exdates = new Set<string>(Array.isArray(e.exdates)
      ? e.exdates.map(String) : []);
    const isExcluded = (d: Date): boolean => {
      if (exdates.has(d.toISOString())) return true;
      const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return exdates.has(local) || exdates.has(d.toISOString().slice(0, 10));
    };
    const dur = e.end && Number.isFinite(new Date(e.end).getTime())
      ? new Date(e.end).getTime() - startDate.getTime() : 0;
    const pushOcc = (d: Date) => {
      if (isExcluded(d)) return;
      if (d.getTime() + Math.max(0, dur) >= now.getTime())
        out.push({ ...e, start: d.toISOString(),
          end: dur ? new Date(d.getTime() + dur).toISOString() : e.end });
    };
    const rrule = String(e.rrule || "");
    const parts: Record<string, string> = {};
    for (const kv of rrule.split(";")) {
      const i = kv.indexOf("=");
      if (i > 0) parts[kv.slice(0, i).trim().toUpperCase()] =
        kv.slice(i + 1).trim().toUpperCase();
    }
    const freq = parts.FREQ;
    if (!freq || !["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) {
      if (new Date(e.end || e.start) >= now && !isExcluded(startDate))
        out.push(e);
      continue;
    }
    const interval = Math.min(366, Math.max(1,
      Number.parseInt(parts.INTERVAL || "1", 10) || 1));
    const countRaw = Number.parseInt(parts.COUNT || "", 10);
    const count = Number.isFinite(countRaw) && countRaw > 0
      ? countRaw : Number.POSITIVE_INFINITY;
    const until = parts.UNTIL ? parseIcsDate(parts.UNTIL) : null;
    const untilMs = until ? new Date(until).getTime() : null;
    // BYDAY tokenek: MO, 1MO, -1FR ...
    const byday = (parts.BYDAY || "").split(",").map((t) => t.trim())
      .map((t) => {
        const m = t.match(/^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/);
        return m ? { ord: m[1] ? Number(m[1]) : 0,
          day: BYDAY_INDEX[m[2]!]! } : null;
      }).filter((x): x is { ord: number; day: number } => x !== null);
    const atTime = (y: number, mo: number, d: number) => new Date(y, mo, d,
      startDate.getHours(), startDate.getMinutes(), startDate.getSeconds(),
      startDate.getMilliseconds());
    const mondayIdx = (d: Date) => (d.getDay() + 6) % 7;
    // Havi/éves lépés az eredeti naphoz horgonyozva, hónap végére
    // vágva: jan. 31. -> feb. 28. -> márc. 31. (nincs drift).
    const addMonthsAnchored = (months: number) => {
      const total = startDate.getFullYear() * 12 + startDate.getMonth() + months;
      const y = Math.floor(total / 12), mo = total % 12;
      const dim = new Date(y, mo + 1, 0).getDate();
      return atTime(y, mo, Math.min(startDate.getDate(), dim));
    };
    // Jelöltek kronologikusan; a DTSTART mindig az első előfordulás.
    function* candidates(): Generator<Date> {
      let emittedStart = false;
      const startOnce = function* (): Generator<Date> {
        if (!emittedStart) { emittedStart = true; yield startDate; }
      };
      if (freq === "DAILY" || (freq === "WEEKLY" && !byday.length)) {
        const step = freq === "DAILY" ? interval : 7 * interval;
        for (let k = 0; k < 5000; k++) {
          const d = new Date(startDate);
          d.setDate(d.getDate() + step * k);
          if (freq === "DAILY" && byday.length && k > 0 &&
              !byday.some((b) => b.day === mondayIdx(d))) {
            if (d.getTime() > horizon && d.getTime() > now.getTime()) return;
            continue;
          }
          yield d;
        }
        return;
      }
      if (freq === "WEEKLY") {
        const monday = new Date(startDate);
        monday.setDate(monday.getDate() - mondayIdx(startDate));
        const days = [...new Set(byday.map((b) => b.day))].sort((a, b) => a - b);
        for (let w = 0; w < 600; w++) {
          const weekCands: Date[] = [];
          for (const day of days) {
            const d = atTime(monday.getFullYear(), monday.getMonth(),
              monday.getDate() + w * 7 * interval + day);
            if (d >= startDate) weekCands.push(d);
          }
          if (w === 0 && !weekCands.some((d) => d.getTime() === startDate.getTime()))
            yield* startOnce();
          else emittedStart = true;
          yield* weekCands;
        }
        return;
      }
      if (freq === "MONTHLY" || freq === "YEARLY") {
        const stepMonths = freq === "MONTHLY" ? interval : 12 * interval;
        for (let k = 0; k < 600; k++) {
          if (!byday.length) { yield addMonthsAnchored(stepMonths * k); continue; }
          // BYDAY a hónapban (évesnél az induló hónapban, BYMONTH nélkül
          // ez a gyakorlatban használt alak).
          const base = addMonthsAnchored(stepMonths * k);
          const y = base.getFullYear(), mo = base.getMonth();
          const dim = new Date(y, mo + 1, 0).getDate();
          const monthCands: Date[] = [];
          for (const b of byday) {
            const hits: number[] = [];
            for (let d = 1; d <= dim; d++)
              if (mondayIdx(atTime(y, mo, d)) === b.day) hits.push(d);
            const chosen = b.ord === 0 ? hits
              : b.ord > 0 ? hits.slice(b.ord - 1, b.ord)
              : hits.slice(b.ord, b.ord + 1 || undefined);
            for (const d of chosen) {
              const cand = atTime(y, mo, d);
              if (cand >= startDate) monthCands.push(cand);
            }
          }
          monthCands.sort((a, b) => a.getTime() - b.getTime());
          if (k === 0 && !monthCands.some((d) => d.getTime() === startDate.getTime()))
            yield* startOnce();
          else emittedStart = true;
          yield* monthCands;
        }
        return;
      }
    }
    let generated = 0;
    for (const cand of candidates()) {
      if (generated >= count || generated >= 5000) break;
      if (untilMs !== null && cand.getTime() > untilMs) break;
      generated++;
      pushOcc(cand);
      if (out.length > 500) break;
      // Horizonton túl legfeljebb az első jövőbeli előfordulást tartjuk.
      if (cand.getTime() > horizon) break;
    }
  }
  return out.sort((a, b) => String(a.start).localeCompare(String(b.start)))
    .slice(0, Math.min(100, Math.max(1, limit || 10)));
}
// ICS URL injektálva; URL nélkül őszinte "nincs bekötve", fetch sem indul.
// Az ICS URL titkot tartalmazhat: hibába/logba sosem írjuk ki.
export async function fetchCalendarEvents({ url, cfg, fetchImpl,
  now = new Date(), limit = 10 }: DynamicRecord = {}) {
  const u = String(url ?? cfgOf(cfg).calendarIcsUrl ?? "").trim();
  if (!u) return { ok: false, connected: false,
    error: "naptár nincs bekötve: nincs ICS URL megadva" };
  if (!/^(https?|webcal):\/\//i.test(u))
    return { ok: false, error: "az ICS URL http(s) vagy webcal kell legyen" };
  const f = fetchImpl || ctx?.fetchImpl;
  let r;
  try { r = f ? await f(u.replace(/^webcal:\/\//i, "https://"))
    : await safeFetchResponse(u.replace(/^webcal:\/\//i, "https://")); }
  catch (e) { return { ok: false, error: `hálózati hiba: ${errMsg(e)}` }; }
  if (!r.ok) return { ok: false, status: r.status,
    error: `ICS letöltés sikertelen (${r.status})` };
  const events = parseIcs(await r.text());
  return { ok: true, events, upcoming: upcomingEvents(events, now, limit) };
}
export function calendarText(result: DynamicRecord) {
  if (!result?.ok) return `Naptár: ${result?.error || "ismeretlen hiba"}`;
  if (!result.upcoming.length) return "Naptár: nincs közelgő esemény az ICS forrásban.";
  return [`Közelgő naptáresemények (${result.upcoming.length}):`,
    ...result.upcoming.map((e: DynamicRecord) =>
      `- ${e.start.slice(0, 16).replace("T", " ")} | ${e.summary}` +
      (e.location ? ` | ${e.location}` : ""))].join("\n");
}

// ================= Tippmix meccslista/odds (csak olvasás) =================
export const TIPPMIX_NOTE =
  "Csak meccslista és odds olvasása; fogadás sosem automatikus, " +
  "azt kizárólag te adhatod fel kézzel.";
export function normalizeMatch(m: DynamicRecord = {}) {
  const odds = { home: Number(m.odds?.home ?? m.oddsHome),
    draw: Number(m.odds?.draw ?? m.oddsDraw),
    away: Number(m.odds?.away ?? m.oddsAway) };
  const home = String(m.home || "").trim(), away = String(m.away || "").trim();
  if (!home || !away) return null;
  // Érvénytelen odds (<=1 vagy nem szám) esetén a meccs nem jelenik meg
  // hamis számmal: inkább kimarad, és a kihagyást jelezzük.
  if (![odds.home, odds.draw, odds.away].every((o) => Number.isFinite(o) && o > 1))
    return null;
  const startsAt = m.startsAt ? new Date(m.startsAt) : null;
  return { id: String(m.id || `${home}-${away}`),
    league: String(m.league || "").slice(0, 100), home, away,
    startsAt: startsAt && !Number.isNaN(startsAt.getTime())
      ? startsAt.toISOString() : null, odds };
}
export function parseTippmixPayload(data: DynamicRecord) {
  const list = Array.isArray(data) ? data
    : Array.isArray(data?.matches) ? data.matches : null;
  if (!list) return { ok: false, error: "a Tippmix forrás formátuma ismeretlen (lista vagy {matches:[]} kell)" };
  const matches = list.map(normalizeMatch).filter(Boolean);
  return { ok: true, matches, skipped: list.length - matches.length };
}
export async function fetchTippmixMatches({ url, cfg, fetchImpl, source }: DynamicRecord = {}) {
  const src = source ?? ctx?.tippmixSource;
  if (src !== undefined && src !== null) {
    try {
      const raw = typeof src === "function" ? await src() : src;
      return parseTippmixPayload(raw);
    } catch (e) { return { ok: false, error: `Tippmix forrás hiba: ${errMsg(e)}` }; }
  }
  const u = String(url ?? cfgOf(cfg).tippmixSourceUrl ?? "").trim();
  if (!u) return { ok: false, connected: false,
    error: "Tippmix nincs bekötve: nincs meccslista-forrás (URL) megadva" };
  if (!/^https?:\/\//i.test(u))
    return { ok: false, error: "a Tippmix forrás URL http(s) kell legyen" };
  const f = fetchImpl || ctx?.fetchImpl;
  let r;
  try { r = f ? await f(u) : await safeFetchResponse(u); }
  catch (e) { return { ok: false, error: `hálózati hiba: ${errMsg(e)}` }; }
  if (!r.ok) return { ok: false, status: r.status,
    error: `Tippmix forrás sikertelen (${r.status})` };
  return parseTippmixPayload(await r.json().catch(() => null));
}
export function tippmixText(result: DynamicRecord) {
  if (!result?.ok) return `Tippmix: ${result?.error || "ismeretlen hiba"}\n${TIPPMIX_NOTE}`;
  if (!result.matches.length)
    return `Tippmix: a forrás nem adott érvényes meccset.\n${TIPPMIX_NOTE}`;
  return [`Tippmix meccsek (${result.matches.length}):`,
    ...result.matches.map((m: DynamicRecord) =>
      `- ${m.startsAt ? m.startsAt.slice(0, 16).replace("T", " ") + " | " : ""}` +
      `${m.league ? m.league + " | " : ""}${m.home} – ${m.away} | ` +
      `odds 1/X/2: ${m.odds.home.toFixed(2)} / ${m.odds.draw.toFixed(2)} / ${m.odds.away.toFixed(2)}`),
    ...(result.skipped ? [`(${result.skipped} érvénytelen oddsú meccs kihagyva)`] : []),
    TIPPMIX_NOTE].join("\n");
}
// Nincs fogadás-feladó kódút: explicit kérésre is őszinte elutasítás.
export function refuseAutoBet() {
  audit("tippmix.bet.refused", "automatikus fogadás elutasítva");
  return { ok: false, placed: false,
    error: "fogadást nem adok fel automatikusan; " + TIPPMIX_NOTE };
}

// ================= 12.3 Külső katalógus-import =================
export const DANGEROUS_COMMAND_PATTERNS = [
  // Rekurzív+force törlés gyökérre/home-ra/aktuális mappára, bármilyen
  // flag-sorrendben, /*, //, ~, $HOME, . alakban is.
  { label: "gyökér rekurzív törlés",
    re: /\brm\b(?=[^;&|]*\s(?:-[a-z]*r[a-z]*|--recursive\b))(?=[^;&|]*\s(?:-[a-z]*f[a-z]*|--force\b))[^;&|]*\s['"]?(?:\/(?:\*|\.)?|~|\$\{?HOME\}?|\.|\*)(?:['"\s;&|]|$)/i },
  { label: "letöltés pipe shellbe/interpreterbe",
    re: /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(?:(?:ba|z|da|k|fi)?sh|python\d*(?:\.\d+)?|perl|ruby|node|php)\b/i },
  { label: "letöltés process-substitution/subshell végrehajtás",
    re: /(?:\b(?:ba|z|da)?sh\b[^;&|]*<\(\s*(?:curl|wget)\b|\$\(\s*(?:curl|wget)\b|`\s*(?:curl|wget)\b)/i },
  { label: "base64 dekódolás pipe shellbe/interpreterbe",
    re: /base64\s+(?:-d|--decode)[^|]*\|\s*(?:sudo\s+)?(?:(?:ba|z|da)?sh|python\d*|perl|ruby|node|php)\b/i },
  { label: "fájlrendszer formázás", re: /\bmkfs(\.\w+)?\b/i },
  { label: "nyers lemezírás", re: /\bdd\b[^;]*\bof=\/dev\//i },
  { label: "fork bomba", re: /:\s*\(\s*\)\s*\{[^}]*:\s*\|\s*:/ },
  // chmod -R 777 bárhová, chmod 777 -R /, a+rwx rekurzívan.
  { label: "jogosultság mindenre",
    re: /\bchmod\b(?=[^;&|]*\s(?:-R\b|--recursive\b))[^;&|]*\b(?:777|a\+rwx|ugo\+rwx)\b|\bchmod\b[^;&|]*\b777\b[^;&|]*\s['"]?(?:\/|~|\$\{?HOME\}?)(?:['"\s;&|]|$)/i },
  { label: "find törlés/végrehajtás",
    re: /\bfind\b[^;&|]*\s(?:-delete\b|-exec(?:dir)?\s+(?:sudo\s+)?(?:rm|sh|bash)\b)/i },
  { label: "reverse shell", re: /\bnc\b[^;]*\s-e\s/i },
  { label: "eval távoli/tetszőleges kód", re: /\beval\b/i },
  { label: "leállítás/újraindítás", re: /\b(shutdown|reboot|poweroff|halt)\b/i },
  { label: "sudo használat", re: /\bsudo\b/i },
];
export function scanDangerousCommand(command: string) {
  const cmd = String(command || "");
  return DANGEROUS_COMMAND_PATTERNS.filter((p) => p.re.test(cmd))
    .map((p) => p.label);
}
export function normalizeCatalogTemplate(t: DynamicRecord = {}) {
  const id = String(t.id || "").trim();
  const name = String(t.name || "").trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !name) return null;
  const command = String(t.command || "").slice(0, 1000);
  return { id, name: name.slice(0, 120),
    kind: t.kind === "mcp" ? "mcp" : "skill",
    description: String(t.description || "").slice(0, 500),
    version: String(t.version || "").slice(0, 32), command,
    dangerous: scanDangerousCommand(command),
    // Importált sablon mindig sandbox-jelöléssel és kikapcsolva érkezik;
    // a katalógus nem tudja magát élesnek/engedélyezettnek hazudni.
    sandbox: true, enabled: false, approved: false };
}
export async function fetchCatalog({ url, cfg, fetchImpl }: DynamicRecord = {}) {
  const u = String(url ?? cfgOf(cfg).catalogUrl ?? "").trim();
  if (!u) return { ok: false, connected: false,
    error: "katalógus nincs bekötve: nincs katalógus URL megadva" };
  if (!/^https?:\/\//i.test(u))
    return { ok: false, error: "a katalógus URL http(s) kell legyen" };
  const f = fetchImpl || ctx?.fetchImpl;
  let r;
  try { r = f ? await f(u) : await safeFetchResponse(u); }
  catch (e) { return { ok: false, error: `hálózati hiba: ${errMsg(e)}` }; }
  if (!r.ok) return { ok: false, status: r.status,
    error: `katalógus letöltés sikertelen (${r.status})` };
  const data = await r.json().catch(() => null);
  const list = Array.isArray(data) ? data
    : Array.isArray(data?.templates) ? data.templates : null;
  if (!list) return { ok: false,
    error: "a katalógus formátuma ismeretlen (lista vagy {templates:[]} kell)" };
  const templates = list.map(normalizeCatalogTemplate).filter(Boolean);
  return { ok: true, templates, skipped: list.length - templates.length };
}
// Import csak explicit jóváhagyott sablonra; veszélyes parancs jóváhagyással
// sem importálható. Az import nem futtat és nem kapcsol be semmit.
export function importCatalogTemplate({ template, approved = false,
  approvedIds = [], registry, cfg, now = new Date() }: DynamicRecord = {}) {
  const t = normalizeCatalogTemplate(template || {});
  if (!t) return { ok: false, error: "érvénytelen sablon (id és név kell)" };
  const isApproved = approved === true || approvedIds.includes(t.id);
  if (!isApproved)
    return { ok: false, imported: false,
      error: `a(z) ${t.id} sablon nincs jóváhagyva, nem importálom` };
  if (t.dangerous.length) {
    audit("catalog.import.blocked", `${t.id}: ${t.dangerous.join(",")}`);
    return { ok: false, imported: false, dangerous: t.dangerous,
      error: `veszélyes parancs miatt blokkolva (${t.dangerous.join(", ")}), ` +
        "jóváhagyással sem importálható" };
  }
  const reg = registry || cfgOf(cfg).importedTemplates ||
    (cfgOf(cfg).importedTemplates = []);
  if (reg.some((x: DynamicRecord) => x.id === t.id))
    return { ok: false, imported: false,
      error: `a(z) ${t.id} sablon már importálva van` };
  const record = { ...t, approved: true, sandbox: true, enabled: false,
    importedAt: now.toISOString() };
  reg.push(record);
  audit("catalog.import", `${t.id} (${t.kind}, sandbox, kikapcsolva)`);
  return { ok: true, imported: true, template: record };
}

// ================= 16.5 Cron végrehajtó logika =================
const isRecord = (v: unknown): v is DynamicRecord =>
  typeof v === "object" && v !== null && !Array.isArray(v);
function safeValidateCronJob(job: unknown) {
  if (!isRecord(job)) return { ok: false, errors: ["érvénytelen feladat"] };
  try { return validateCronJob(job); }
  catch { return { ok: false, errors: ["érvénytelen feladat"] }; }
}
export function scheduleCronJob(job: DynamicRecord, now = new Date()) {
  if (!isRecord(job)) return job;
  let next: Date | null = null;
  try { next = nextCronRun(job, now); } catch { next = null; }
  job.nextRunAt = next ? next.toISOString() : null;
  return job;
}
export function cronDue(job: DynamicRecord, now = new Date()) {
  if (!isRecord(job) || job.enabled === false) return false;
  if (!safeValidateCronJob(job).ok) return false;
  if (job.schedule?.type === "manual") return false;
  if (job.nextRunAt) {
    const t = new Date(job.nextRunAt).getTime();
    return Number.isFinite(t) && t <= now.getTime();
  }
  // nextRunAt nélkül a legutóbbi futásból számolunk; ha az sincs, még
  // nem esedékes (előbb ütemezni kell), nem futtatunk találomra.
  if (job.lastRunAt) {
    const last = new Date(job.lastRunAt);
    if (!Number.isFinite(last.getTime())) return false;
    let next: Date | null = null;
    try { next = nextCronRun(job, last); } catch { return false; }
    return !!next && next <= now;
  }
  return false;
}
async function executeCronJob(job: DynamicRecord, { runner, now, auditFn }: DynamicRecord) {
  const log = auditFn || audit;
  let result: DynamicRecord;
  try {
    const out = await runner(job);
    result = { id: job.id || null, name: job.name, status: "ok",
      output: String(out?.output ?? out ?? "").slice(0, 500) };
  } catch (e) {
    result = { id: job.id || null, name: job.name, status: "error",
      error: String(errMsg(e) || e).slice(0, 300) };
  }
  job.lastRunAt = now.toISOString();
  job.lastStatus = result.status;
  if (job.schedule?.type === "once") {
    job.enabled = false; job.nextRunAt = null; // egyszeri: lefutott, kész
  } else scheduleCronJob(job, now); // következő futás a mostani időponttól
  result.nextRunAt = job.nextRunAt;
  log(result.status === "ok" ? "cron.run" : "cron.error",
    `${job.name}: ${result.status}, következő=${job.nextRunAt || "nincs"}`);
  return result;
}
// Esedékes feladatok futtatása injektált runnerrel. Runner nélkül semmi
// nem fut és nem jelölődik lefutottnak (őszinte kihagyás).
export async function runDueCronJobs({ jobs, cfg, now = new Date(),
  runner, auditFn }: DynamicRecord = {}) {
  const list = Array.isArray(jobs) ? jobs
    : Array.isArray(cfgOf(cfg).cronJobs) ? cfgOf(cfg).cronJobs! : [];
  const run = runner === undefined ? ctx?.cronRunner : runner;
  const results: DynamicRecord[] = [];
  for (const job of list) {
    const v = safeValidateCronJob(job);
    if (!v.ok) { results.push({ id: isRecord(job) ? job.id || null : null,
      name: isRecord(job) ? job.name || "?" : "?",
      status: "invalid", errors: v.errors }); continue; }
    if (!cronDue(job, now)) continue;
    if (typeof run !== "function") {
      results.push({ id: job.id || null, name: job.name,
        status: "skipped_no_runner",
        error: "nincs cron runner bekötve, a feladat nem futott le" });
      continue;
    }
    results.push(await executeCronJob(job, { runner: run, now, auditFn }));
  }
  return { ok: true, at: now.toISOString(), results,
    ran: results.filter((r) => r.status === "ok" || r.status === "error").length };
}
export async function runCronJobNow(job: DynamicRecord, { now = new Date(), runner,
  auditFn }: DynamicRecord = {}) {
  const v = safeValidateCronJob(job);
  if (!v.ok) return { ok: false, status: "invalid", errors: v.errors };
  const run = runner === undefined ? ctx?.cronRunner : runner;
  if (typeof run !== "function")
    return { ok: false, status: "skipped_no_runner",
      error: "nincs cron runner bekötve, a feladat nem futott le" };
  return { ok: true, ...(await executeCronJob(job, { runner: run, now, auditFn })) };
}

// ================= 17.4 OS frissítés jóváhagyási kapuval =================
export const OS_UPDATE_PLANS: Record<string, string[][]> = {
  apt: [["apt-get", "update"], ["apt-get", "-y", "upgrade"]],
  dnf: [["dnf", "-y", "upgrade"]],
  apk: [["apk", "update"], ["apk", "upgrade"]],
  pacman: [["pacman", "-Syu", "--noconfirm"]],
};
// Csak előkészítés: pontos parancslista, futtatás nélkül.
export function prepareOsUpdate({ distro = "apt" }: DynamicRecord = {}) {
  const steps = typeof distro === "string" &&
    Object.hasOwn(OS_UPDATE_PLANS, distro)
    ? OS_UPDATE_PLANS[distro] : undefined;
  if (!steps) return { ok: false,
    error: `ismeretlen csomagkezelő: ${distro} (${Object.keys(OS_UPDATE_PLANS).join("/")})` };
  return { ok: true, distro, executed: false,
    requiresApproval: true, requiresHostGate: true,
    steps: steps.map((argv: string[]) => ({ argv: [...argv], display: argv.join(" ") })) };
}
export function osUpdateText(plan: DynamicRecord) {
  if (!plan?.ok) return `OS frissítés: ${plan?.error || "ismeretlen hiba"}`;
  return [`OS frissítés terve (${plan.distro}), még NEM futott le:`,
    ...plan.steps.map((s: DynamicRecord, i: number) => `${i + 1}. ${s.display}`),
    "Futtatás csak explicit jóváhagyás + host kapu (root BE) után, " +
    "bekötött runnerrel."].join("\n");
}
// Kapuk sorrendben: jóváhagyás -> host kapu -> whitelist runner (0.9.28).
export async function runOsUpdate({ plan, distro = "apt", approved = false,
  hostGate = false, runner, auditFn }: DynamicRecord = {}) {
  const log = auditFn || audit;
  // A hívó által adott terv lépéseit SOSEM hajtjuk végre: a tervet
  // mindig a whitelistből származtatjuk újra (csak a distro neve
  // vehető át a hívó tervéből), így injektált argv nem futhat.
  const wantedDistro = typeof distro === "string" && distro !== "apt"
    ? distro : (typeof plan?.distro === "string" ? plan.distro : distro);
  const p: DynamicRecord = prepareOsUpdate({ distro: wantedDistro });
  if (!p.ok) return { ok: false, executed: false, error: p.error };
  if (approved !== true) {
    log("os.update.refused", "jóváhagyás hiányzik");
    return { ok: false, executed: false, reason: "approval_required",
      error: "OS frissítés nem futott: explicit jóváhagyás kell", plan: p };
  }
  if (hostGate !== true) {
    log("os.update.refused", "host kapu zárva");
    return { ok: false, executed: false, reason: "host_gate_closed",
      error: "OS frissítés nem futott: host kapu zárva (root KI)", plan: p };
  }
  const run = runner || ctx?.osRunner;
  if (typeof run !== "function") {
    log("os.update.refused", "nincs runner bekötve");
    return { ok: false, executed: false, reason: "no_runner",
      error: "OS frissítés nem futott: éles runner nincs bekötve", plan: p };
  }
  const results = [];
  for (const step of p.steps) {
    try {
      const out = await run(step.argv);
      const code = Number(out?.code ?? 0);
      results.push({ argv: step.argv, code,
        output: String(out?.output ?? out ?? "").slice(0, 1000) });
      log("os.update.step", `${step.display} -> kód ${code}`);
      if (code !== 0) return { ok: false, executed: true, plan: p, results,
        error: `a(z) ${step.display} lépés ${code} kóddal állt le, ` +
          "a további lépések nem futottak" };
    } catch (e) {
      results.push({ argv: step.argv, code: null, error: String(errMsg(e) || e) });
      log("os.update.step", `${step.display} -> hiba`);
      return { ok: false, executed: true, plan: p, results,
        error: `a(z) ${step.display} lépés hibázott: ${errMsg(e)}` };
    }
  }
  log("os.update.done", `${p.distro}: ${results.length} lépés OK`);
  return { ok: true, executed: true, plan: p, results };
}

// ================= Deterministic parancsok + státusz/beállítás =================
export async function phase5bDeterministic(text: string, channel: string, deps: DynamicRecord = {}) {
  const t = String(text || "").trim();
  const cfg = deps.cfg || ctx?.cfg || {};
  const now = deps.now || new Date();
  let m;
  if (/^(?:google (?:bekötés|ellenőrzőlista|checklist)|\/google checklist)\b/i.test(t))
    return googleChecklistText(cfg, cfg.googleRedirectUri || "");
  if (/^\/google\s+(ellenoriz|ellenőriz|probe)\b/i.test(t)) {
    const r = await probeGoogleServices({ cfg, fetchImpl: deps.fetchImpl, now });
    return googleStatusText(cfg, now) +
      `\nEllenőrzés ideje: ${r.at} (valós hívás eredménye alapján)`;
  }
  if (/^\/google\b/i.test(t)) return googleStatusText(cfg, now);
  if ((m = t.match(/^\/email(?:\s+(.+))?$/i))) {
    const query = (m[1] || "").trim();
    const source = deps.emailSource ?? ctx?.emailSource;
    const result = source !== undefined && source !== null
      ? await listEmailHeaders({ source, query })
      : cfg.googleAccessToken || cfg.googleRefreshToken
        ? await fetchGmailHeaders({ cfg, fetchImpl: deps.fetchImpl, query })
        : await listEmailHeaders({ source: null, query });
    return emailText(result, query);
  }
  if (/^\/(naptar|naptár)\b/i.test(t)) {
    const result = await fetchCalendarEvents({ url: deps.calendarUrl, cfg,
      fetchImpl: deps.fetchImpl, now });
    return calendarText(result);
  }
  if (/^\/tippmix\s+(fogadj|fogadás|fogadas|tedd|rakj)\b/i.test(t))
    return refuseAutoBet().error;
  // Természetes magyar kérések (cselekvés-első): email/naptár olvasása
  // parancsforma nélkül is valódi forrással, őszinte bekötési állapottal.
  if (/(nézd meg|ellenőrizd|olvasd el|mik|van-e|jött-e).{0,30}(email|e-mail|levél|levelek|üzenetek)/i.test(t) ||
      /^(email|e-mail|levelek)\b/i.test(t)) {
    const source = deps.emailSource ?? ctx?.emailSource;
    const result = source !== undefined && source !== null
      ? await listEmailHeaders({ source, query: "" })
      : cfg.googleAccessToken || cfg.googleRefreshToken
        ? await fetchGmailHeaders({ cfg, fetchImpl: deps.fetchImpl, query: "" })
        : await listEmailHeaders({ source: null, query: "" });
    return emailText(result, "");
  }
  if (/(nézd meg|ellenőrizd|mi van|mik vannak|program).{0,30}(naptár|naptar)/i.test(t) ||
      /^(naptár|naptar)\b/i.test(t)) {
    const result = await fetchCalendarEvents({ url: deps.calendarUrl, cfg,
      fetchImpl: deps.fetchImpl, now });
    return calendarText(result);
  }
  if (/^\/tippmix\b/i.test(t)) {
    const result = await fetchTippmixMatches({ url: deps.tippmixUrl, cfg,
      fetchImpl: deps.fetchImpl, source: deps.tippmixSource });
    return tippmixText(result);
  }
  return null;
}
export function phase5bStatusLines(cfg?: NovaConfig, now = new Date()) {
  const c = cfgOf(cfg);
  const g = googleStatus(c, now);
  const connected = g.services.filter((s) => s.connected).length;
  const due = (c.cronJobs || []).filter((j: DynamicRecord) => cronDue(j, now)).length;
  const tr = serverT(c);
  return [
    tr("srv.p5b.googleLine", { connected, total: g.services.length,
      state: googleStateText(g.auth.state, c) }),
    tr("srv.p5b.emailLine", {
      email: ctx?.emailSource ? tr("srv.p5b.emailInjected")
        : c.googleAccessToken ? tr("srv.p5b.emailGmail")
        : tr("srv.notConnected"),
      calendar: tr(c.calendarIcsUrl ? "srv.set" : "srv.notConnected"),
      tippmix: tr(c.tippmixSourceUrl || ctx?.tippmixSource ? "srv.set"
        : "srv.notConnected") }),
    tr("srv.p5b.catalogLine", {
      count: (c.importedTemplates || []).length, due }),
  ];
}
// Beállítás-nézet: titok sosem kerül ki, csak meglét-jelző. Az ICS URL is
// titokként kezelendő (hozzáférést ad), ezért csak boolean látszik.
export function phase5bSettingsView(cfg?: NovaConfig, now = new Date()): DynamicRecord {
  const c = cfgOf(cfg);
  return { google: googleStatus(c, now),
    googleChecklist: googleSetupChecklist(c, c.googleRedirectUri || ""),
    googleClientId: c.googleClientId || "",
    googleRedirectUri: c.googleRedirectUri || "",
    hasGoogleClientSecret: !!c.googleClientSecret,
    hasGoogleRefreshToken: !!c.googleRefreshToken,
    hasGoogleAccessToken: !!c.googleAccessToken,
    hasCalendarIcsUrl: !!c.calendarIcsUrl,
    tippmixSourceUrl: c.tippmixSourceUrl || "",
    catalogUrl: c.catalogUrl || "",
    importedTemplates: (c.importedTemplates || []).map((t: DynamicRecord) => ({
      id: t.id, name: t.name, kind: t.kind, sandbox: true,
      enabled: false, importedAt: t.importedAt || null })),
    cronDue: (c.cronJobs || []).filter((j: DynamicRecord) => cronDue(j, now)).length,
    osUpdate: { requiresApproval: true, requiresHostGate: true,
      runnerBound: true } };
}
const isHttpUrl = (u: unknown) => /^https?:\/\/[^\s]+$/i.test(String(u || "").trim());
export function applyPhase5bSettings(data: DynamicRecord = {}, cfg?: NovaConfig): DynamicRecord {
  const c = cfgOf(cfg);
  if (!isRecord(data)) return { error: "érvénytelen beállítás", changed: [] };
  // Atomikus: előbb minden mezőt validálunk, csak utána módosítunk.
  // Hiba esetén a cfg teljesen érintetlen (nincs részleges módosítás,
  // titok sem cserélődik egy hibás URL miatt jelentett hiba mellett).
  const pending: Array<[string, unknown]> = [];
  const changed: string[] = [];
  const stage = (key: string, value: unknown) => {
    pending.push([key, value]);
    if (!changed.includes(key)) changed.push(key);
  };
  const stringField = (key: string): string | null | undefined => {
    // undefined = nincs megadva, null = hibás típus
    if (data[key] === undefined) return undefined;
    return typeof data[key] === "string" ? data[key] : null;
  };
  const clientId = stringField("googleClientId");
  if (clientId === null)
    return { error: "a googleClientId szöveg kell legyen", changed: [] };
  if (clientId !== undefined && clientId.trim() !== (c.googleClientId || ""))
    stage("googleClientId", clientId.trim().slice(0, 200));
  const redirect = stringField("googleRedirectUri");
  if (redirect === null)
    return { error: "a googleRedirectUri szöveg kell legyen", changed: [] };
  if (redirect !== undefined && redirect.trim() !== (c.googleRedirectUri || "")) {
    if (redirect.trim() && !isHttpUrl(redirect))
      return { error: "a googleRedirectUri http(s) URL kell legyen", changed: [] };
    stage("googleRedirectUri", redirect.trim().slice(0, 500));
  }
  // Írás-only titkok: érték befelé mehet, kifelé sosem; changed csak nevet ad.
  for (const k of ["googleClientSecret", "googleRefreshToken",
      "googleAccessToken", "calendarIcsUrl"]) {
    const v = stringField(k);
    if (v === null) return { error: `a(z) ${k} szöveg kell legyen`, changed: [] };
    if (v !== undefined && v.trim()) {
      if (k === "calendarIcsUrl" && !isHttpUrl(v) &&
          !/^webcal:\/\//i.test(v.trim()))
        return { error: "az ICS URL http(s) vagy webcal kell legyen", changed: [] };
      stage(k, v.trim());
    }
  }
  for (const k of ["tippmixSourceUrl", "catalogUrl"]) {
    const v = stringField(k);
    if (v === null) return { error: `a(z) ${k} szöveg kell legyen`, changed: [] };
    if (v !== undefined && v.trim() !== (c[k] || "")) {
      if (v.trim() && !isHttpUrl(v))
        return { error: `a(z) ${k} http(s) URL kell legyen`, changed: [] };
      stage(k, v.trim().slice(0, 500));
    }
  }
  if (data.googleScopes !== undefined) {
    if (!Array.isArray(data.googleScopes) ||
        !data.googleScopes.every((x: unknown) => typeof x === "string"))
      return { error: "a googleScopes szöveglista kell legyen", changed: [] };
    const known = new Set(ALL_GOOGLE_SCOPES);
    stage("googleScopes", data.googleScopes.filter((x: string) => known.has(x)));
  }
  const disconnect = data.googleDisconnect === true;
  // Minden valid: most alkalmazzuk egyben.
  for (const [k, v] of pending) {
    c[k] = v;
    if (k === "googleAccessToken") lastGoogleProbe = null;
  }
  if (disconnect) {
    disconnectGoogle(c);
    if (!changed.includes("googleDisconnect")) changed.push("googleDisconnect");
  }
  return { changed };
}
export function phase5bStatus(cfg?: NovaConfig, now = new Date()) {
  return phase5bSettingsView(cfg, now);
}
