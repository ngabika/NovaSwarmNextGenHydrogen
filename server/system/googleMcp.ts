// NovaSwarm 0.9.32: beépített Google MCP (Gábor kérése 2026-12-27).
// Gmail, Naptár, Kontaktok, Drive, Docs, Sheets, Slides, Tasks, Forms,
// Fotók egyetlen MCP-ként, OAuth tokennel a vaultból. Titok értéke
// válaszba/auditba sosem kerül. Küldés/törlés csak jóváhagyással.
import { errMsg } from "../state/index.js";
import type { NovaConfig, DynamicRecord } from "../state/index.js";
import { ensureFreshGoogleToken, googleStatus, GOOGLE_EXTRA_SERVICES } from "./phase5b.js";

export const GOOGLE_MCP_NAME = "google";
export const GOOGLE_MCP_DESCRIPTION =
  "Google MCP: Gmail, Naptár, Kontaktok, Drive, Docs, Sheets, Slides, " +
  "Tasks, Forms, Fotók, YouTube, Chat, Meet, Analytics, Search Console, " +
  "Books, Classroom, Blogger és további engedélyezett Google API-k OAuth " +
  "bekötés után. Küldés és törlés " +
  "csak jóváhagyással fut.";

export function ensureGoogleMcpEntry(cfg: NovaConfig) {
  cfg.mcpServers = Array.isArray(cfg.mcpServers) ? cfg.mcpServers : [];
  let entry = cfg.mcpServers.find((x) => x.builtin === "google" ||
    x.name === GOOGLE_MCP_NAME);
  if (!entry) {
    entry = { name: GOOGLE_MCP_NAME, builtin: "google",
      command: "builtin:google-mcp", description: GOOGLE_MCP_DESCRIPTION,
      enabled: true, approved: true, auto: false };
    cfg.mcpServers.push(entry);
  } else {
    entry.builtin = "google";
    if (!entry.command) entry.command = "builtin:google-mcp";
    if (!entry.description) entry.description = GOOGLE_MCP_DESCRIPTION;
    entry.approved = true;
  }
  return entry;
}
export const googleMcpEnabled = (cfg: NovaConfig) => {
  const e = (cfg.mcpServers || []).find((x) => x.builtin === "google" ||
    x.name === GOOGLE_MCP_NAME);
  return !!e && e.enabled !== false;
};

interface ToolDef { name: string; description: string; write?: boolean;
  approval?: boolean; properties: DynamicRecord; required?: string[] }
const S = { type: "string" }, N = { type: "number" }, B = { type: "boolean" };
export const GOOGLE_MCP_TOOLS: ToolDef[] = [
  { name: "gmail_search", description: "Gmail keresés lekérdezéssel, fejlécekkel.",
    properties: { query: S, limit: N } },
  { name: "gmail_read", description: "Gmail üzenet olvasása azonosítóval.",
    properties: { id: S }, required: ["id"] },
  { name: "gmail_send", description: "Email küldése Gmailből. Jóváhagyás kell (approved=true).",
    write: true, approval: true,
    properties: { to: S, subject: S, body: S, approved: B },
    required: ["to", "subject", "body"] },
  { name: "gmail_trash", description: "Gmail üzenet kukába tétele. Jóváhagyás kell.",
    write: true, approval: true, properties: { id: S, approved: B },
    required: ["id"] },
  { name: "calendar_list", description: "Google Naptár közelgő eseményei.",
    properties: { limit: N } },
  { name: "calendar_create", description: "Naptáresemény létrehozása (ISO kezdés/vég).",
    write: true, properties: { summary: S, start: S, end: S, location: S,
      description: S }, required: ["summary", "start", "end"] },
  { name: "calendar_delete", description: "Naptáresemény törlése. Jóváhagyás kell.",
    write: true, approval: true, properties: { id: S, approved: B },
    required: ["id"] },
  { name: "contacts_search", description: "Google Kontaktok keresése név/email alapján.",
    properties: { query: S, limit: N } },
  { name: "contacts_create", description: "Új Google kontakt létrehozása.",
    write: true, properties: { name: S, email: S, phone: S },
    required: ["name"] },
  { name: "drive_search", description: "Google Drive fájlkeresés név/tartalom alapján.",
    properties: { query: S, limit: N } },
  { name: "drive_read", description: "Drive fájl metaadata és szöveges exportja, ha lehet.",
    properties: { id: S }, required: ["id"] },
  { name: "docs_read", description: "Google Docs dokumentum szövegének olvasása.",
    properties: { id: S }, required: ["id"] },
  { name: "docs_create", description: "Új Google Docs dokumentum létrehozása.",
    write: true, properties: { title: S }, required: ["title"] },
  { name: "sheets_read", description: "Google Sheets tartomány olvasása.",
    properties: { id: S, range: S }, required: ["id"] },
  { name: "sheets_append", description: "Sor hozzáfűzése Google Sheetshez.",
    write: true, properties: { id: S, range: S,
      values: { type: "array", items: S } }, required: ["id", "values"] },
  { name: "slides_read", description: "Google Slides prezentáció szerkezetének olvasása.",
    properties: { id: S }, required: ["id"] },
  { name: "tasks_list", description: "Google Tasks feladatok listája.",
    properties: { limit: N } },
  { name: "tasks_create", description: "Új Google Tasks feladat létrehozása.",
    write: true, properties: { title: S, notes: S, due: S },
    required: ["title"] },
  { name: "forms_read", description: "Google Forms űrlap olvasása.",
    properties: { id: S }, required: ["id"] },
  { name: "photos_list", description: "Google Fotók legutóbbi elemeinek listája.",
    properties: { limit: N } },
  { name: "youtube_channel", description: "Saját YouTube csatorna adatai.",
    properties: {} },
  { name: "youtube_analytics", description: "YouTube Analytics nézettség jelentés.",
    properties: { start: S, end: S } },
  { name: "drive_activity", description: "Drive Activity legutóbbi tevékenységek.",
    properties: { limit: N } },
  { name: "chat_spaces", description: "Google Chat terek listája.",
    properties: { limit: N } },
  { name: "meet_conferences", description: "Google Meet konferenciák listája.",
    properties: { limit: N } },
  { name: "analytics_accounts", description: "Google Analytics fiók-összefoglalók.",
    properties: {} },
  { name: "searchconsole_sites", description: "Search Console webhelyek listája.",
    properties: {} },
  { name: "books_shelves", description: "Google Books könyvespolcok listája.",
    properties: {} },
  { name: "photos_picker_sessions", description: "Photos Picker munkamenetek listája.",
    properties: { limit: N } },
  { name: "workspace_events", description: "Workspace Events feliratkozások listája.",
    properties: { limit: N } },
  { name: "classroom_courses", description: "Google Classroom kurzusok listája.",
    properties: { limit: N } },
  { name: "blogger_blogs", description: "Blogger blogok listája.",
    properties: {} },
  { name: "google_api", description: "Általános Google API hívás googleapis.com végpontra, minden további szolgáltatáshoz. Nem-GET jóváhagyással.",
    write: true, properties: { method: S, url: S,
      body: { type: "object" }, approved: B }, required: ["url"] },
];
const toolDef = (name: string) => GOOGLE_MCP_TOOLS.find((t) => t.name === name);
const enc = encodeURIComponent;
const clampLimit = (v: unknown, def = 10, max = 50) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(max, n) : def;
};

async function googleFetch(cfg: NovaConfig, fetchImpl: typeof fetch | undefined,
    url: string, init: DynamicRecord = {}) {
  const fresh = await ensureFreshGoogleToken({ cfg, fetchImpl });
  if (!fresh.ok || !cfg.googleAccessToken)
    return { ok: false, status: 0,
      text: `Google MCP: nincs bekötve. ${fresh.error || ""} ` +
        "Bekötés: Beállítások → Google (saját Google Cloud OAuth kliens, " +
        "titok csak a felületen), majd Google bekötése és engedélyezés." };
  const f = fetchImpl || globalThis.fetch;
  try {
    const r = await f(url, { ...init, headers: {
      authorization: `Bearer ${cfg.googleAccessToken}`,
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers || {}) } });
    const text = await r.text().catch(() => "");
    if (!r.ok) return { ok: false, status: r.status,
      text: `Google MCP hiba (${r.status}): ${text.slice(0, 500)}` };
    let data: DynamicRecord = {};
    try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 4000) }; }
    return { ok: true, status: r.status, data, text };
  } catch (e) {
    return { ok: false, status: 0, text: `Google MCP hálózati hiba: ${errMsg(e)}` };
  }
}
const out = (label: string, r: DynamicRecord) =>
  r.ok ? `${label}:\n${JSON.stringify(r.data, null, 1).slice(0, 7000)}` : r.text;

export async function callGoogleMcpTool(name: string, args: DynamicRecord = {},
    deps: DynamicRecord = {}): Promise<string> {
  const cfg: NovaConfig = deps.cfg || {};
  const audit = deps.audit as ((e: string, d: string) => void) | undefined;
  const def = toolDef(name);
  if (!def) return `Google MCP: ismeretlen eszköz: ${name}`;
  if (!googleMcpEnabled(cfg))
    return "Google MCP ki van kapcsolva az MCP menüben; kapcsold be a használathoz.";
  if (cfg.lockdown) return "LOCKDOWN BE: Google MCP nem fut.";
  const method = String(args.method || "GET").toUpperCase();
  const needsApproval = def.approval ||
    (name === "google_api" && method !== "GET");
  if (needsApproval && args.approved !== true)
    return `JÓVÁHAGYÁS KELL: ${name} küldés/törlés/írás csak Gábor ` +
      "jóváhagyásával fut (approved=true). Nem futtattam le.";
  audit?.("google.mcp.call", name);
  const F = deps.fetchImpl as typeof fetch | undefined;
  const q = String(args.query || "").trim();
  const id = enc(String(args.id || ""));
  switch (name) {
    case "gmail_search": {
      const list = await googleFetch(cfg, F,
        "https://gmail.googleapis.com/gmail/v1/users/me/messages?" +
        new URLSearchParams({ maxResults: String(clampLimit(args.limit)),
          ...(q ? { q } : {}) }));
      if (!list.ok) return list.text;
      const rows: string[] = [];
      for (const m of (list.data?.messages || []).slice(0, clampLimit(args.limit))) {
        const mr = await googleFetch(cfg, F,
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${enc(m.id)}` +
          "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date");
        if (!mr.ok) continue;
        const hs = Object.fromEntries((mr.data?.payload?.headers || [])
          .map((h: DynamicRecord) => [String(h.name).toLowerCase(), h.value]));
        rows.push(`- ${m.id} | ${hs.date || ""} | ${hs.from || ""} | ${hs.subject || ""}` +
          `${(mr.data?.labelIds || []).includes("UNREAD") ? " [olvasatlan]" : ""}` +
          `${mr.data?.snippet ? `\n  ${String(mr.data.snippet).slice(0, 200)}` : ""}`);
      }
      return rows.length ? `Gmail találatok (${rows.length}):\n${rows.join("\n")}`
        : "Gmail: nincs találat.";
    }
    case "gmail_read":
      return out("Gmail üzenet", await googleFetch(cfg, F,
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`));
    case "gmail_send": {
      const raw = Buffer.from(
        `To: ${String(args.to)}\r\nSubject: =?UTF-8?B?${Buffer.from(String(args.subject)).toString("base64")}?=\r\n` +
        "Content-Type: text/plain; charset=UTF-8\r\n\r\n" + String(args.body || ""))
        .toString("base64url");
      const r = await googleFetch(cfg, F,
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        { method: "POST", body: JSON.stringify({ raw }) });
      return r.ok ? `Email elküldve Gmailből, üzenetazonosító: ${r.data?.id || "?"}` : r.text;
    }
    case "gmail_trash": {
      const r = await googleFetch(cfg, F,
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}/trash`,
        { method: "POST", body: "{}" });
      return r.ok ? `Gmail üzenet kukába téve: ${args.id}` : r.text;
    }
    case "calendar_list":
      return out("Naptár események", await googleFetch(cfg, F,
        "https://www.googleapis.com/calendar/v3/calendars/primary/events?" +
        new URLSearchParams({ maxResults: String(clampLimit(args.limit, 20)),
          singleEvents: "true", orderBy: "startTime",
          timeMin: new Date().toISOString() })));
    case "calendar_create": {
      const r = await googleFetch(cfg, F,
        "https://www.googleapis.com/calendar/v3/calendars/primary/events",
        { method: "POST", body: JSON.stringify({ summary: String(args.summary),
          location: args.location || undefined,
          description: args.description || undefined,
          start: { dateTime: String(args.start), timeZone: "Europe/Budapest" },
          end: { dateTime: String(args.end), timeZone: "Europe/Budapest" } }) });
      return r.ok ? `Naptáresemény létrehozva: ${r.data?.summary || args.summary} (${r.data?.id || "?"})` : r.text;
    }
    case "calendar_delete": {
      const r = await googleFetch(cfg, F,
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${id}`,
        { method: "DELETE" });
      return r.ok ? `Naptáresemény törölve: ${args.id}` : r.text;
    }
    case "contacts_search": {
      const url = q
        ? "https://people.googleapis.com/v1/people:searchContacts?" +
          new URLSearchParams({ query: q, readMask: "names,emailAddresses,phoneNumbers",
            pageSize: String(clampLimit(args.limit, 20)) })
        : "https://people.googleapis.com/v1/people/me/connections?" +
          new URLSearchParams({ personFields: "names,emailAddresses,phoneNumbers",
            pageSize: String(clampLimit(args.limit, 20)) });
      return out("Kontaktok", await googleFetch(cfg, F, url));
    }
    case "contacts_create": {
      const r = await googleFetch(cfg, F,
        "https://people.googleapis.com/v1/people:createContact",
        { method: "POST", body: JSON.stringify({
          names: [{ givenName: String(args.name) }],
          ...(args.email ? { emailAddresses: [{ value: String(args.email) }] } : {}),
          ...(args.phone ? { phoneNumbers: [{ value: String(args.phone) }] } : {}) }) });
      return r.ok ? `Kontakt létrehozva: ${args.name} (${r.data?.resourceName || "?"})` : r.text;
    }
    case "drive_search":
      return out("Drive találatok", await googleFetch(cfg, F,
        "https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({
          q: q ? `name contains '${q.replace(/'/g, "\\'")}' and trashed=false`
            : "trashed=false",
          pageSize: String(clampLimit(args.limit, 20)),
          fields: "files(id,name,mimeType,modifiedTime,size,webViewLink)" })));
    case "drive_read": {
      const meta = await googleFetch(cfg, F,
        `https://www.googleapis.com/drive/v3/files/${id}?fields=id,name,mimeType,modifiedTime,size,webViewLink`);
      if (!meta.ok) return meta.text;
      const mime = String(meta.data?.mimeType || "");
      if (mime.startsWith("application/vnd.google-apps.")) {
        const exp = await googleFetch(cfg, F,
          `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text/plain`);
        return out("Drive fájl", meta) + (exp.ok
          ? `\nSzöveg:\n${String(exp.text || "").slice(0, 5000)}` : "");
      }
      return out("Drive fájl", meta);
    }
    case "docs_read":
      return out("Docs dokumentum", await googleFetch(cfg, F,
        `https://docs.googleapis.com/v1/documents/${id}`));
    case "docs_create": {
      const r = await googleFetch(cfg, F, "https://docs.googleapis.com/v1/documents",
        { method: "POST", body: JSON.stringify({ title: String(args.title) }) });
      return r.ok ? `Docs dokumentum létrehozva: ${args.title} (${r.data?.documentId || "?"})` : r.text;
    }
    case "sheets_read":
      return out("Sheets tartomány", await googleFetch(cfg, F,
        `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/` +
        enc(String(args.range || "A1:Z100"))));
    case "sheets_append": {
      const range = String(args.range || "A1");
      const r = await googleFetch(cfg, F,
        `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/` +
        `${enc(range)}:append?valueInputOption=USER_ENTERED`,
        { method: "POST", body: JSON.stringify({
          values: [(args.values || []).map(String)] }) });
      return r.ok ? "Sheets sor hozzáfűzve." : r.text;
    }
    case "slides_read":
      return out("Slides prezentáció", await googleFetch(cfg, F,
        `https://slides.googleapis.com/v1/presentations/${id}`));
    case "tasks_list": {
      const lists = await googleFetch(cfg, F,
        "https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=20");
      if (!lists.ok) return lists.text;
      const first = lists.data?.items?.[0]?.id;
      if (!first) return "Google Tasks: nincs feladatlista.";
      return out("Google Tasks", await googleFetch(cfg, F,
        `https://tasks.googleapis.com/tasks/v1/lists/${enc(first)}/tasks?` +
        new URLSearchParams({ maxResults: String(clampLimit(args.limit, 20)),
          showCompleted: "false" })));
    }
    case "tasks_create": {
      const lists = await googleFetch(cfg, F,
        "https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=1");
      const first = lists.data?.items?.[0]?.id;
      if (!lists.ok || !first) return lists.ok
        ? "Google Tasks: nincs feladatlista." : lists.text;
      const r = await googleFetch(cfg, F,
        `https://tasks.googleapis.com/tasks/v1/lists/${enc(first)}/tasks`,
        { method: "POST", body: JSON.stringify({ title: String(args.title),
          notes: args.notes || undefined, due: args.due || undefined }) });
      return r.ok ? `Google Tasks feladat létrehozva: ${args.title}` : r.text;
    }
    case "forms_read":
      return out("Forms űrlap", await googleFetch(cfg, F,
        `https://forms.googleapis.com/v1/forms/${id}`));
    case "photos_list":
      return out("Google Fotók", await googleFetch(cfg, F,
        "https://photoslibrary.googleapis.com/v1/mediaItems?" +
        new URLSearchParams({ pageSize: String(clampLimit(args.limit, 20)) })));
    case "youtube_channel":
      return out("YouTube csatorna", await googleFetch(cfg, F,
        "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true"));
    case "youtube_analytics":
      return out("YouTube Analytics", await googleFetch(cfg, F,
        "https://youtubeanalytics.googleapis.com/v2/reports?" +
        new URLSearchParams({ ids: "channel==MINE",
          startDate: String(args.start || "2026-01-01"),
          endDate: String(args.end || "2026-12-31"), metrics: "views" })));
    case "drive_activity":
      return out("Drive Activity", await googleFetch(cfg, F,
        "https://driveactivity.googleapis.com/v2/activity:query",
        { method: "POST", body: JSON.stringify({ pageSize: clampLimit(args.limit, 10) }) }));
    case "chat_spaces":
      return out("Google Chat terek", await googleFetch(cfg, F,
        "https://chat.googleapis.com/v1/spaces?" +
        new URLSearchParams({ pageSize: String(clampLimit(args.limit, 20)) })));
    case "meet_conferences":
      return out("Google Meet konferenciák", await googleFetch(cfg, F,
        "https://meet.googleapis.com/v2/conferenceRecords?" +
        new URLSearchParams({ pageSize: String(clampLimit(args.limit, 20)) })));
    case "analytics_accounts":
      return out("Google Analytics", await googleFetch(cfg, F,
        "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=20"));
    case "searchconsole_sites":
      return out("Search Console", await googleFetch(cfg, F,
        "https://www.googleapis.com/webmasters/v3/sites"));
    case "books_shelves":
      return out("Google Books", await googleFetch(cfg, F,
        "https://www.googleapis.com/books/v1/mylibrary/bookshelves"));
    case "photos_picker_sessions":
      return out("Photos Picker", await googleFetch(cfg, F,
        "https://photospicker.googleapis.com/v1/sessions?" +
        new URLSearchParams({ pageSize: String(clampLimit(args.limit, 20)) })));
    case "workspace_events":
      return out("Workspace Events", await googleFetch(cfg, F,
        "https://workspaceevents.googleapis.com/v1/subscriptions?" +
        new URLSearchParams({ pageSize: String(clampLimit(args.limit, 20)),
          filter: 'event_types:"google.workspace.chat.message.v1.created"' })));
    case "classroom_courses":
      return out("Google Classroom", await googleFetch(cfg, F,
        "https://classroom.googleapis.com/v1/courses?" +
        new URLSearchParams({ pageSize: String(clampLimit(args.limit, 20)) })));
    case "blogger_blogs":
      return out("Blogger", await googleFetch(cfg, F,
        "https://www.googleapis.com/blogger/v3/users/self/blogs"));
    case "google_api": {
      let u: URL;
      try { u = new URL(String(args.url || "")); }
      catch { return "Google MCP: érvénytelen URL."; }
      if (u.protocol !== "https:" ||
          !(u.hostname === "googleapis.com" || u.hostname.endsWith(".googleapis.com")))
        return "Google MCP: csak https://*.googleapis.com végpont hívható.";
      return out("Google API válasz", await googleFetch(cfg, F, u.toString(),
        { method, ...(args.body ? { body: JSON.stringify(args.body) } : {}) }));
    }
    default:
      return `Google MCP: ismeretlen eszköz: ${name}`;
  }
}

export function googleMcpTools(cfg: NovaConfig, deps: DynamicRecord = {}) {
  if (!googleMcpEnabled(cfg) || cfg.lockdown) return [];
  return GOOGLE_MCP_TOOLS.map((t) => ({
    name: `google__${t.name}`,
    description: `[Google MCP] ${t.description}`,
    inputSchema: { type: "object", properties: t.properties,
      ...(t.required ? { required: t.required } : {}) },
    call: async (args: DynamicRecord) =>
      callGoogleMcpTool(t.name, args || {}, { ...deps, cfg }),
  }));
}

export function googleMcpStatusText(cfg: NovaConfig) {
  const entry = ensureGoogleMcpEntry(cfg);
  const g = googleStatus(cfg);
  const connected = g.services.filter((s) => s.connected).length;
  return [
    `Google MCP: ${entry.enabled === false ? "KI kapcsolva" : "BE kapcsolva"} ` +
      `az MCP menüben, ${GOOGLE_MCP_TOOLS.length} eszköz ` +
      "(Gmail, Naptár, Kontaktok, Drive, Docs, Sheets, Slides, Tasks, Forms, Fotók, YouTube, Chat, Meet, Analytics, Search Console, Books, Classroom, Blogger).",
    `OAuth állapot: ${g.auth.state}; ellenőrzött szolgáltatás: ` +
      `${connected}/${g.services.length}.`,
    ...g.services.map((s) => `- ${s.label}: ${s.state}` +
      `${s.scopeGranted ? " (scope megvan)" : " (scope még nincs meg)"}`),
    ...GOOGLE_EXTRA_SERVICES.map((x) => `- ${x.label}: ${x.state} (${x.note})`),
    connected === g.services.length
      ? "Minden Google szolgáltatás bekötve és ellenőrizve :)"
      : "Bekötés: Beállítások → Google: saját Google Cloud OAuth kliens " +
        "adatai csak a felületen, redirect URI hozzáadása, majd " +
        "„Google bekötése” és minden scope engedélyezése. " +
        "Utána: /google ellenoriz",
  ].join("\n");
}
