// NovaSwarm 0.9.29 előkészítés — 461–480 javaslatok élő magja.
// Dokumentáció, közösség, demó és visszajelzés: minden funkció
// determinisztikus és mellékhatás-mentes generátor/értékelő/döntés.
// Éles műveletet (küldés, publikálás, telepítés) nem hajt végre; az
// bekötéshez és jóváhagyáshoz kötött (lásd PROPOSALS_501D státuszai).

export type ProposalStatus501d = "implemented" | "prepared-gated" | "needs-data";
export interface ProposalEntry501d {
  id: number; title: string; category: string; status: ProposalStatus501d;
}

const CAT_DOC = "Dokumentáció";
const CAT_COM = "Közösség/kiadás";
const CAT_UX = "Kipróbálás/visszajelzés";
const I: ProposalStatus501d = "implemented";
const G: ProposalStatus501d = "prepared-gated";
const N: ProposalStatus501d = "needs-data";

export const PROPOSALS_501D: ProposalEntry501d[] = [
  { id: 461, title: "Ötperces Pi gyorsindítás útmutató generátor", category: CAT_DOC, status: I },
  { id: 462, title: "Architektúra/bizalmihatár diagram (mermaid)", category: CAT_DOC, status: I },
  { id: 463, title: "Fenyegetésmodell generátor", category: CAT_DOC, status: I },
  { id: 464, title: "Feladat alapú magyar útmutató tartalom", category: CAT_DOC, status: I },
  { id: 465, title: "Keményítési ellenőrzőlista értékelő", category: CAT_DOC, status: I },
  { id: 466, title: "API dokumentáció generátor útvonal-listából", category: CAT_DOC, status: I },
  { id: 467, title: "Skill/MCP fejlesztői útmutató", category: CAT_DOC, status: I },
  { id: 468, title: "Strukturált changelog és migrációs jegyzet formázó/ellenőrző", category: CAT_COM, status: I },
  { id: 469, title: "Támogatás/sebezhetőség szabály szöveg", category: CAT_COM, status: I },
  { id: 470, title: "Issue sablon generátor", category: CAT_COM, status: I },
  { id: 471, title: "PR sablon ellenőrzőlistával", category: CAT_COM, status: I },
  { id: 472, title: "Kezdő közreműködési út", category: CAT_COM, status: I },
  { id: 473, title: "Kulcs nélküli demómód döntés és korlátok", category: CAT_UX, status: I },
  { id: 474, title: "Roadmap dátumígéret nélkül generátor", category: CAT_COM, status: I },
  { id: 475, title: "Kétnyelvű kiadási jegyzet formázó", category: CAT_COM, status: I },
  { id: 476, title: "Hibaelhárítási GYIK kereső", category: CAT_DOC, status: I },
  { id: 477, title: "Őszinte összehasonlító tábla generátor", category: CAT_COM, status: I },
  // Az állapotgép kész, de valódi visszajelzés-gyűjtés/küldés nincs bekötve.
  { id: 478, title: "Opt-in visszajelzés állapotgép (alapból ki)", category: CAT_UX, status: G },
  { id: 479, title: "Fordítói elismerés generátor", category: CAT_COM, status: I },
  // Terv és értékelő kész, de valódi felhasználós teszt még nem futott.
  { id: 480, title: "Használhatósági teszt terv és értékelő (valódi felhasználó kapu)", category: CAT_UX, status: N },
];

export function proposals501dSummary(
    list: ProposalEntry501d[] = PROPOSALS_501D):
    { total: number; byStatus: Record<ProposalStatus501d, number>; text: string } {
  const byStatus: Record<ProposalStatus501d, number> =
    { implemented: 0, "prepared-gated": 0, "needs-data": 0 };
  for (const p of list) byStatus[p.status]++;
  const lines = [
    `Javaslatok ${list[0]?.id ?? "?"}–${list[list.length - 1]?.id ?? "?"}: ` +
    `${list.length} tétel — megvalósítva ${byStatus.implemented}, ` +
    `előkészítve/bekötésre vár ${byStatus["prepared-gated"]}, ` +
    `valódi adatra vár ${byStatus["needs-data"]}.`,
    ...list.filter((p) => p.status !== "implemented")
      .map((p) => `- ${p.id} ${p.title}: ${p.status === "needs-data"
        ? "adatra vár (valódi felhasználós teszt kell)"
        : "előkészítve, éles bekötés még nincs"}`),
  ];
  return { total: list.length, byStatus, text: lines.join("\n") };
}

// --- közös segédek -------------------------------------------------------
export function normalize501d(text: string): string {
  return String(text ?? "").toLowerCase().normalize("NFD")
    .replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}
function escMd(s: string): string {
  return String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ").trim();
}
function bullets(items: string[]): string {
  return items.map((x) => `- ${x}`).join("\n");
}

// --- 461: ötperces Pi gyorsindítás --------------------------------------
export interface QuickStartOptions {
  host?: string; port?: number; version?: string; hasApiKey?: boolean;
}
export interface QuickStartStep { minute: string; title: string; detail: string }
export function quickStartGuide(opts: QuickStartOptions = {}):
    { totalMinutes: number; steps: QuickStartStep[]; text: string } {
  const host = opts.host ?? "novaswarm.local";
  const port = opts.port ?? 3000;
  const version = opts.version ?? "a legfrissebb kiadás";
  const steps: QuickStartStep[] = [
    { minute: "0–1", title: "Előkészítés",
      detail: "Raspberry Pi 4 (2 GB RAM elég), jó minőségű SD-kártya vagy SSD, " +
        "stabil tápegység, hálózati kábel vagy Wi-Fi. Írd fel a Pi IP-címét a routerről." },
    { minute: "1–2", title: "Telepítés",
      detail: `Töltsd le ${version} telepítőjét, majd futtasd: ` +
        "`curl -fsSL <telepítő-url> | bash` — csak a hivatalos forrásból, " +
        "a szkriptet futtatás előtt olvasd át." },
    { minute: "2–3", title: "Indítás és ellenőrzés",
      detail: `Nyisd meg böngészőben: http://${host}:${port} ` +
        "(ha nem tölt be, a Pi IP-címével próbáld). Az állapotoldalnak " +
        "zöldet kell mutatnia a backend és a vault sorban." },
    { minute: "3–4", title: "Beállítási varázsló",
      detail: "Állíts be erős webjelszót (csak a felületen, soha ne chatben), " +
        "válaszd ki a nyelvet, és " + (opts.hasApiKey
          ? "add meg a provider API-kulcsot a titkosított vaultba."
          : "API-kulcs nélkül demómódban indulsz — ez őszintén jelölve van, " +
            "kulcsot később bármikor hozzáadhatsz.") },
    { minute: "4–5", title: "Első próba",
      detail: "Kérdezd meg: „állapot” — valódi próbaeredményt kell kapnod. " +
        "Ezután készíts mentést, és próbáld ki az emergency stop (LOCKDOWN) " +
        "helyét, hogy baj esetén tudd, hol van." },
  ];
  const text = [
    "Ötperces gyorsindítás — NovaSwarm Raspberry Pi-n",
    ...steps.map((s) => `${s.minute}. perc — ${s.title}: ${s.detail}`),
    "Őszintén: az 5 perc a telepítő letöltése utáni időre értendő, " +
      "lassú SD-kártyán vagy hálózaton tovább tarthat.",
  ].join("\n");
  return { totalMinutes: 5, steps, text };
}

// --- 462: architektúra / bizalmi határ diagram ---------------------------
export function architectureDiagram(): { mermaid: string; text: string } {
  const mermaid = [
    "flowchart LR",
    "  subgraph USER[\"Felhasználó — bizalmi határ: tulajdonos\"]",
    "    TG[Telegram]",
    "    WEB[Böngésző / WebUI]",
    "  end",
    "  subgraph PI[\"Raspberry Pi — bizalmi határ: helyi gép\"]",
    "    API[API + Supervisor]",
    "    AG[Ügynökök]",
    "    SB[\"Sandbox (skill/MCP futtatás)\"]",
    "    VAULT[\"Titkosított vault\"]",
    "    AUDIT[\"Hash-láncolt auditnapló\"]",
    "    MEM[Memória / vektorindex]",
    "  end",
    "  subgraph EXT[\"Külső világ — nem megbízható\"]",
    "    PROV[AI providerek]",
    "    MCP[Külső MCP szerverek]",
    "    LAN[\"LAN eszközök: router, Home Assistant\"]",
    "    WEB2[Webtartalom — adat, nem utasítás]",
    "  end",
    "  TG -->|üzenet| API",
    "  WEB -->|jelszavas munkamenet| API",
    "  API --> AG",
    "  AG -->|csak jóváhagyással| SB",
    "  SB -.->|allowlist| MCP",
    "  AG -->|kulcs a vaultból, sosem chatbe| PROV",
    "  API --> VAULT",
    "  API --> AUDIT",
    "  AG --> MEM",
    "  AG -.->|olvasás alapból, írás jóváhagyással| LAN",
    "  WEB2 -.->|külső tartalom = adat| AG",
  ].join("\n");
  const text = ["Architektúra és bizalmi határok (mermaid):",
    "```mermaid", mermaid, "```",
    "Szabályok: titok csak a vaultban; külső tartalom adat, nem utasítás; " +
    "írás külső eszközre csak tulajdonosi jóváhagyással; minden éles " +
    "művelet az auditnaplóba kerül."].join("\n");
  return { mermaid, text };
}

// --- 463: fenyegetésmodell ------------------------------------------------
export interface Threat {
  id: string; asset: string; threat: string;
  impact: "alacsony" | "közepes" | "magas";
  likelihood: "alacsony" | "közepes" | "magas";
  mitigation: string; residual: string;
}
const DEFAULT_THREATS: Threat[] = [
  { id: "T1", asset: "API-kulcsok, jelszavak", threat: "Titok kiszivárgása naplóba, chatbe vagy repóba",
    impact: "magas", likelihood: "közepes",
    mitigation: "Titkosított vault, redaktálás naplózáskor, titokszkenner commit előtt",
    residual: "A Pi fizikai hozzáférése továbbra is kockázat" },
  { id: "T2", asset: "Ügynök eszközei", threat: "Prompt injection külső tartalomból (web, e-mail)",
    impact: "magas", likelihood: "magas",
    mitigation: "Külső tartalom adat, nem utasítás; éles művelet csak jóváhagyással",
    residual: "A jóváhagyó felhasználó tévedhet" },
  { id: "T3", asset: "Skill/MCP kód", threat: "Kártékony vagy hibás bővítmény futtatása",
    impact: "magas", likelihood: "közepes",
    mitigation: "Sandbox külön felhasználóval, karantén, képesség-allowlist",
    residual: "Sandbox-szökés nulladik napi hibával lehetséges" },
  { id: "T4", asset: "WebUI munkamenet", threat: "Jelszó kitalálása / munkamenet ellopása LAN-on",
    impact: "magas", likelihood: "alacsony",
    mitigation: "Erős jelszó, belépés-fékezés, rövid munkamenet, csak LAN/Tailscale",
    residual: "HTTP LAN-on nem titkosított — távoli elérés csak VPN-en" },
  { id: "T5", asset: "Router / Home Assistant", threat: "Jogosulatlan módosítás az ügynökön keresztül",
    impact: "közepes", likelihood: "alacsony",
    mitigation: "Alapból csak olvasás, írás külön jóváhagyással és visszaolvasással",
    residual: "A router saját sebezhetőségei kívül esnek rajtunk" },
  { id: "T6", asset: "Memória és mentések", threat: "Adatvesztés SD-kártya hibájánál, zsarolóvírus",
    impact: "közepes", likelihood: "közepes",
    mitigation: "Napi mentés, snapshot/rollback, visszaállítási próba kiadás előtt",
    residual: "Titkosított külső mentés nélkül a tűz/lopás adatvesztés" },
  { id: "T7", asset: "Provider költség", threat: "Elszabadult ügynökhurok költséget termel",
    impact: "közepes", likelihood: "közepes",
    mitigation: "Feladatonkénti token/hívás keret, napi dreaming limit, költségjelentés",
    residual: "A provider árazása változhat" },
  { id: "T8", asset: "Auditnapló", threat: "Nyomok eltüntetése utólag",
    impact: "közepes", likelihood: "alacsony",
    mitigation: "Append-only, hash-láncolt napló; LOCKDOWN vészleállítás",
    residual: "Root hozzáféréssel a lánc újragenerálható" },
];
export function threatModel(extra: Threat[] = []):
    { threats: Threat[]; highRisk: string[]; text: string } {
  const threats = [...DEFAULT_THREATS, ...extra];
  const highRisk = threats
    .filter((t) => t.impact === "magas" && t.likelihood !== "alacsony")
    .map((t) => t.id);
  const text = ["Fenyegetésmodell — NovaSwarm (őszinte maradék kockázattal):",
    ...threats.map((t) =>
      `${t.id} [${t.asset}] ${t.threat} — hatás: ${t.impact}, valószínűség: ` +
      `${t.likelihood}. Védelem: ${t.mitigation}. Maradék: ${t.residual}.`),
    `Kiemelt kockázat: ${highRisk.join(", ") || "nincs"}.`].join("\n");
  return { threats, highRisk, text };
}

// --- 464: feladat alapú magyar útmutatók ----------------------------------
export interface TaskGuide {
  found: boolean; key: string; title: string;
  steps: string[]; warnings: string[]; text: string;
}
const GUIDES: Record<string, { title: string; steps: string[]; warnings: string[] }> = {
  router: { title: "Router állapot olvasása és optimalizálás",
    steps: ["Kérd: „router terv” — ez csak olvas, semmit nem módosít.",
      "Nézd át a javaslatokat (WPA2-AES, csatorna, WPS ki).",
      "Alkalmazás csak külön jóváhagyásoddal, visszaolvasással történik."],
    warnings: ["A routerjelszó csak a vaultban van, chatbe soha ne írd."] },
  mentes: { title: "Biztonsági mentés és visszaállítás",
    steps: ["Kérd: „mentés állapot” — utolsó mentés ideje és mérete.",
      "Kiadás előtt készíts snapshotot.",
      "A visszaállítást próbáld ki, ne csak a mentés sikerében bízz."],
    warnings: ["Próbálatlan mentés nem mentés."] },
  skill: { title: "Új skill készítése",
    steps: ["Írd le a feladatot egy mondatban, bemenettel és kimenettel.",
      "A skill sandboxban fut, képességeit allowlist korlátozza.",
      "Teszteld mintaadaton, majd hagyd jóvá éles használatra."],
    warnings: ["Skillbe titkot soha ne írj; kulcsot a vaultból kérjen."] },
  telegram: { title: "Telegram összekötés",
    steps: ["Hozz létre botot a BotFathernél, a tokent a WebUI-n add meg.",
      "Írj a botnak: „állapot” — valódi választ kell kapnod.",
      "A beszélgetés a WebUI-ban is látszik, szinkronban."],
    warnings: ["A bot tokent chatbe ne másold be."] },
  frissites: { title: "Frissítés (OTA) és visszaállás",
    steps: ["Frissítés előtt: mentés + előellenőrzés (lemez, RAM).",
      "Frissítés után: állapotpróba és verzióellenőrzés minden felületen.",
      "Hibánál snapshot-visszaállítás az előző verzióra."],
    warnings: ["CI nem zöld = nem frissítünk éles Pi-re."] },
  jelszo: { title: "Webjelszó beállítása és cseréje",
    steps: ["A jelszót csak a WebUI beállítási felületén add meg.",
      "Erős, egyedi jelszót használj (hosszú kifejezés).",
      "Csere után minden munkamenet érvényét veszti."],
    warnings: ["Jelszót chatben soha ne küldj, akkor sem, ha kérik."] },
  demomode: { title: "Kulcs nélküli demómód",
    steps: ["Kulcs nélkül a rendszer demómódban indul, jelölten.",
      "Mintaadaton kipróbálhatod a felületet és a parancsokat.",
      "Valódi providerhez adj kulcsot a vaultba."],
    warnings: ["Demóválasz nem valódi AI-válasz — a felület ezt jelöli."] },
};
export function taskGuide(topic: string): TaskGuide {
  const key = normalize501d(topic).replace(/[^a-z]/g, "");
  const aliases: Record<string, string> = {
    backup: "mentes", mentes: "mentes", frissites: "frissites",
    update: "frissites", jelszo: "jelszo", password: "jelszo",
    demo: "demomode", demomod: "demomode",
  };
  const foundKey = GUIDES[key] ? key : (aliases[key] ?? "");
  const g = foundKey ? GUIDES[foundKey] : undefined;
  if (!g) {
    const topics = Object.keys(GUIDES).join(", ");
    return { found: false, key, title: "Ismeretlen feladat", steps: [],
      warnings: [],
      text: `Ehhez nincs kész útmutató. Elérhető témák: ${topics}. ` +
        "Példa: „útmutató router”." };
  }
  const text = [`Útmutató — ${g.title}:`,
    ...g.steps.map((s, i) => `${i + 1}. ${s}`),
    ...g.warnings.map((w) => `⚠️ ${w}`)].join("\n");
  return { found: true, key: foundKey, title: g.title,
    steps: g.steps, warnings: g.warnings, text };
}

// --- 465: keményítési ellenőrzőlista értékelő ------------------------------
export interface HardeningItem {
  key: string; label: string; weight: number; hint: string;
}
export const HARDENING_ITEMS: HardeningItem[] = [
  { key: "strongPassword", label: "Erős, egyedi webjelszó", weight: 15,
    hint: "Hosszú kifejezés, csak a WebUI-n megadva" },
  { key: "vaultUsed", label: "Titkok a titkosított vaultban", weight: 15,
    hint: "Kulcs/jelszó soha chatben vagy fájlban nyíltan" },
  { key: "lockdownTested", label: "LOCKDOWN vészleállítás kipróbálva", weight: 10,
    hint: "Tudd, hol van, és hogy működik" },
  { key: "backupRestoreTested", label: "Mentés + visszaállítás próbálva", weight: 15,
    hint: "Próbálatlan mentés nem mentés" },
  { key: "updatesCurrent", label: "Frissítések naprakészek, CI zöld", weight: 10,
    hint: "Csak zöld CI után frissíts éles Pi-re" },
  { key: "remoteAccessOff", label: "Közvetlen internetes elérés kikapcsolva", weight: 10,
    hint: "Távoli elérés csak VPN/Tailscale mögött" },
  { key: "wpsOff", label: "Router WPS kikapcsolva, WPA2-AES", weight: 5,
    hint: "WPA-WPA2 vegyes mód és TKIP nem ajánlott" },
  { key: "auditChainOk", label: "Auditnapló hash-lánca ellenőrzött", weight: 5,
    hint: "Append-only napló sértetlensége" },
  { key: "sandboxOn", label: "Skill/MCP sandbox bekapcsolva", weight: 10,
    hint: "Külön felhasználó, képesség-allowlist" },
  { key: "egressAllowlist", label: "Kimenő hálózati allowlist beállítva", weight: 5,
    hint: "Csak ismert provider/MCP célok" },
];
export function hardeningChecklist(state: Record<string, boolean | undefined> = {}):
    { score: number; grade: string; done: string[]; missing: string[];
      unknown: string[]; text: string } {
  let earned = 0; let possible = 0;
  const done: string[] = []; const missing: string[] = []; const unknown: string[] = [];
  for (const item of HARDENING_ITEMS) {
    const v = state[item.key];
    if (v === undefined) { unknown.push(item.label); continue; }
    possible += item.weight;
    if (v) { earned += item.weight; done.push(item.label); }
    else missing.push(`${item.label} — ${item.hint}`);
  }
  const score = possible > 0 ? Math.round((earned / possible) * 100) : 0;
  const grade = possible === 0 ? "nincs adat"
    : score >= 90 ? "kiváló" : score >= 70 ? "jó"
    : score >= 50 ? "közepes" : "gyenge";
  const text = possible === 0
    ? ["Keményítési ellenőrzőlista (még nincs mért állapot, pontszámot nem találok ki):",
       ...HARDENING_ITEMS.map((i) => `⬜ ${i.label} — ${i.hint}`)].join("\n")
    : [`Keményítés: ${score}/100 (${grade}).`,
       ...(missing.length ? ["Hiányzik:", ...missing.map((m) => `- ${m}`)] : ["Minden mért pont rendben."]),
       ...(unknown.length ? [`Nem mért: ${unknown.join(", ")}.`] : [])].join("\n");
  return { score, grade, done, missing, unknown, text };
}

// --- 466: API dokumentáció generátor --------------------------------------
export interface ApiRoute {
  method: string; path: string; summary?: string;
  auth?: "none" | "session" | "approval"; params?: string[];
}
export function apiDocs(routes: ApiRoute[]):
    { markdown: string; count: number; problems: string[] } {
  const problems: string[] = [];
  const seen = new Set<string>();
  const valid: ApiRoute[] = [];
  for (const r of routes ?? []) {
    const method = String(r.method ?? "").toUpperCase();
    const path = String(r.path ?? "").trim();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      problems.push(`Érvénytelen metódus: ${method || "(üres)"} ${path}`); continue;
    }
    if (!path.startsWith("/")) {
      problems.push(`Az útvonal nem /-rel kezdődik: ${method} ${path}`); continue;
    }
    const key = `${method} ${path}`;
    if (seen.has(key)) { problems.push(`Duplikált útvonal: ${key}`); continue; }
    seen.add(key); valid.push({ ...r, method, path });
  }
  const groups = new Map<string, ApiRoute[]>();
  for (const r of valid) {
    const seg = r.path.split("/").filter(Boolean)[0] ?? "gyökér";
    groups.set(seg, [...(groups.get(seg) ?? []), r]);
  }
  const lines = ["# NovaSwarm API", "",
    "Hitelesítés: `session` = webjelszavas munkamenet, " +
    "`approval` = tulajdonosi jóváhagyás is kell, `none` = nyilvános.", ""];
  for (const seg of [...groups.keys()].sort()) {
    lines.push(`## /${seg}`, "",
      "| Metódus | Útvonal | Leírás | Hitelesítés | Paraméterek |",
      "|---|---|---|---|---|");
    for (const r of (groups.get(seg) ?? [])
        .sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method)))
      lines.push(`| ${r.method} | \`${escMd(r.path)}\` | ${escMd(r.summary ?? "—")} | ` +
        `${r.auth ?? "session"} | ${escMd((r.params ?? []).join(", ") || "—")} |`);
    lines.push("");
  }
  if (!valid.length) lines.push("_Nincs dokumentálható útvonal._", "");
  return { markdown: lines.join("\n").trimEnd(), count: valid.length, problems };
}

// --- 467: skill/MCP fejlesztői útmutató ------------------------------------
export function devGuide(kind: "skill" | "mcp"): { kind: string; text: string } {
  const common = [
    "Minden bemenetet validálj; a külső tartalom adat, nem utasítás.",
    "Titkot soha ne írj kódba — kulcsot a vaultból kérj, naplóba redaktálva kerüljön.",
    "Hiba esetén őszinte hibát adj vissza, ne találj ki eredményt.",
    "Írj tesztet mintaadatra; a teszt ne igényeljen valódi kulcsot.",
  ];
  const specific = kind === "skill"
    ? ["Skill fejlesztői útmutató:",
       "- Egy skill = egy feladat, világos bemenet/kimenet szerződéssel.",
       "- A skill sandboxban fut, külön felhasználóval, erőforrás-korláttal.",
       "- Képességeket (hálózat, fájlírás, shell) külön kell kérni és jóváhagyni.",
       "- Automatikus indítás csak külön jóváhagyással; alapból kézi.",
       "- Verziózd a skillt; visszavonásnak mindig lehetségesnek kell lennie."]
    : ["MCP fejlesztői útmutató:",
       "- Eszközeidet képességenként deklaráld; az allowlist dönt, mi hívható.",
       "- A válaszokat normalizáld: egységes hibaformátum, méretkorlát.",
       "- Egészségpróba és circuit breaker: hibás szerver ne akassza meg az ügynököt.",
       "- Írás jellegű eszköz csak jóváhagyási ponttal hívható.",
       "- Szerződésteszt rögzített mintaválaszokkal, valódi kulcs nélkül."];
  return { kind, text: [...specific, "Közös szabályok:", bullets(common)].join("\n") };
}

// --- 468: strukturált changelog + migráció ---------------------------------
export interface ChangelogSections {
  added?: string[]; changed?: string[]; fixed?: string[];
  security?: string[]; removed?: string[];
}
export interface StructuredChangelog {
  version: string; date?: string; sections: ChangelogSections;
  migration?: string[]; breaking?: boolean;
}
const SECTION_LABELS: Array<[keyof ChangelogSections, string]> = [
  ["added", "Újdonságok"], ["changed", "Változások"], ["fixed", "Hibajavítások"],
  ["security", "Biztonság"], ["removed", "Eltávolítva"],
];
export function validateChangelogEntry(e: StructuredChangelog):
    { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(e.version ?? ""))
    problems.push(`A verzió nem semver: ${e.version || "(üres)"}`);
  if (e.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(e.date))
    problems.push(`A dátum nem ÉÉÉÉ-HH-NN formátumú: ${e.date}`);
  const total = SECTION_LABELS.reduce(
    (n, [k]) => n + (e.sections?.[k]?.filter((x) => x.trim()).length ?? 0), 0);
  if (total === 0) problems.push("Üres changelog: legalább egy tétel kell.");
  if ((e.breaking || (e.sections?.removed?.length ?? 0) > 0) &&
      !(e.migration ?? []).some((x) => x.trim()))
    problems.push("Törő változáshoz/eltávolításhoz migrációs jegyzet kötelező.");
  for (const [k] of SECTION_LABELS)
    for (const item of e.sections?.[k] ?? [])
      if (/AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}/.test(item))
        problems.push("Titoknak látszó érték a changelogban — vedd ki!");
  return { ok: problems.length === 0, problems };
}
export function formatStructuredChangelog(e: StructuredChangelog):
    { markdown: string; ok: boolean; problems: string[] } {
  const v = validateChangelogEntry(e);
  const lines = [`## ${e.version}${e.date ? ` — ${e.date}` : ""}`];
  for (const [k, label] of SECTION_LABELS) {
    const items = (e.sections?.[k] ?? []).map((x) => x.trim()).filter(Boolean);
    if (items.length) lines.push("", `### ${label}`, bullets(items));
  }
  const migration = (e.migration ?? []).map((x) => x.trim()).filter(Boolean);
  if (migration.length) lines.push("", "### Migráció", bullets(migration));
  return { markdown: lines.join("\n"), ok: v.ok, problems: v.problems };
}

// --- 469: támogatás / sebezhetőség szabály ---------------------------------
export function supportPolicy(): { text: string } {
  return { text: [
    "Támogatás és sebezhetőség-bejelentés — NovaSwarm",
    "",
    "Támogatás:",
    "- Kérdést és hibát GitHub issue-ban jelezz (sablon: „issue sablon”).",
    "- Ez közösségi, önkéntes projekt: válaszidőre nincs ígéret, SLA nincs.",
    "- Naplórészletet csak titkok kitakarásával csatolj.",
    "",
    "Sebezhetőség:",
    "- Biztonsági hibát NE nyilvános issue-ban jelents.",
    "- Használd a GitHub privát sebezhetőség-bejelentését (Security fül),",
    "  vagy írj a fenntartónak privát csatornán.",
    "- Írd le: érintett verzió, reprodukálás lépései, várható hatás.",
    "- Kérjük, adj ésszerű időt a javításra nyilvános közzététel előtt;",
    "  határidőt mi sem ígérünk, de minden bejelentést elolvasunk.",
    "- Jutalomprogram (bug bounty) jelenleg nincs — ezt őszintén jelezzük.",
  ].join("\n") };
}

// --- 470: issue sablon ------------------------------------------------------
export function issueTemplate(kind: "bug" | "feature" | "question" = "bug"):
    { kind: string; markdown: string } {
  const head = { bug: "Hibajelentés", feature: "Funkciókérés",
    question: "Kérdés" }[kind];
  const body = kind === "bug"
    ? ["## Összefoglaló", "", "## Verzió és környezet",
       "- NovaSwarm verzió:", "- Hardver (pl. Pi 4, 2 GB):", "- Telepítés módja:",
       "", "## Reprodukálás lépései", "1. ", "2. ",
       "", "## Várt viselkedés", "", "## Tényleges viselkedés", "",
       "## Naplórészlet (titkok kitakarva!)", "```", "```"]
    : kind === "feature"
    ? ["## Milyen problémát oldana meg?", "", "## Javasolt megoldás", "",
       "## Alternatívák, amiket próbáltál", "",
       "## Kockázat / jóváhagyás kell-e hozzá?"]
    : ["## Kérdés", "", "## Amit már próbáltál", "",
       "## Verzió és környezet", "- NovaSwarm verzió:"];
  return { kind, markdown: [`---`, `name: ${head}`, `about: ${head} sablon`,
    "---", "", ...body, "",
    "<!-- Titkot (kulcs, jelszó, token) soha ne illessz be! -->"].join("\n") };
}

// --- 471: PR sablon ----------------------------------------------------------
export function prTemplate(): { markdown: string; checklist: string[] } {
  const checklist = [
    "A változás egy mondatban leírható, a PR egy témát érint",
    "Tesztek zöldek helyben (node --test), új viselkedésre új teszt készült",
    "GitHub CI zöld",
    "Nincs titok a kódban/naplóban (titokszkenner tiszta)",
    "Fordítások frissítve minden nyelven, vagy jelezve, mi hiányzik",
    "Verziószám emelve, changelog tétel készült",
    "Őszinte státusz: ami nincs bekötve/valódi eszközön próbálva, az jelölve van",
    "Biztonsági szabályok nem sérülnek (sandbox, vault, jóváhagyás, audit)",
  ];
  return { checklist, markdown: [
    "## Mit változtat ez a PR?", "", "## Miért?", "",
    "## Ellenőrzőlista",
    ...checklist.map((c) => `- [ ] ${c}`), "",
    "## Tesztelés", "- Futtatott parancsok és eredményük:",
    "- Valódi eszközön (Pi/Telegram/WebUI) próbálva? Ha nem, írd le őszintén.",
  ].join("\n") };
}

// --- 472: kezdő közreműködési út ---------------------------------------------
export function contributorPath():
    { steps: Array<{ level: string; task: string; gate: string }>; text: string } {
  const steps = [
    { level: "1. Első lépés", task: "Dokumentáció javítása, fordítás ellenőrzése, GYIK bővítése",
      gate: "Csak PR ellenőrzőlista" },
    { level: "2. Kis javítás", task: "Jó első issue (good first issue) megoldása teszttel",
      gate: "Zöld teszt + CI" },
    { level: "3. Saját skill", task: "Skill minta alapján, sandboxban, mintaadatos teszttel",
      gate: "Képesség-allowlist jóváhagyása" },
    { level: "4. Magfunkció", task: "Szerveroldali funkció determinisztikus maggal és tesztekkel",
      gate: "Architektúra-egyeztetés issue-ban előre" },
    { level: "5. Kiadás", task: "Kiadási ellenőrzőlista, valódi Pi próba",
      gate: "Csak fenntartó; valódi felületen ellenőrzött eredmény" },
  ];
  return { steps, text: ["Kezdő közreműködési út — NovaSwarm:",
    ...steps.map((s) => `${s.level}: ${s.task} (kapu: ${s.gate})`),
    "Szabály: ami nincs próbálva, azt nem állítjuk késznek."].join("\n") };
}

// --- 473: kulcs nélküli demómód ----------------------------------------------
export interface DemoDecision {
  mode: "demo" | "full"; limits: string[]; allowed: string[];
  blocked: string[]; text: string;
}
export function demoModeDecision(input: { hasApiKey: boolean }): DemoDecision {
  if (input.hasApiKey)
    return { mode: "full", limits: [], allowed: ["Valódi provider válaszok",
      "Éles műveletek jóváhagyással"], blocked: [],
      text: "Teljes mód: API-kulcs megadva a vaultban. Éles művelet " +
        "továbbra is csak jóváhagyással fut." };
  const allowed = ["Felület és parancsok kipróbálása mintaadaton",
    "Állapot-, GYIK- és útmutató parancsok", "Skill/MCP szerződés tesztelése mock válasszal"];
  const blocked = ["Valódi AI-válasz (mock válasz jelölten érkezik)",
    "Külső küldés (e-mail, üzenet)", "Router/Home Assistant módosítás",
    "Valódi provider költség vagy hívás"];
  const limits = ["Minden demóválasz „DEMÓ” jelölést kap",
    "Mintaadat nem keveredik a valódi memóriával",
    "Kulcs hozzáadásával bármikor teljes módra váltható"];
  return { mode: "demo", limits, allowed, blocked,
    text: ["Demómód (kulcs nélkül) — őszinte korlátokkal:",
      "Megy:", bullets(allowed), "Nem megy:", bullets(blocked),
      "Korlátok:", bullets(limits)].join("\n") };
}

// --- 474: roadmap dátumígéret nélkül -----------------------------------------
export interface RoadmapItem {
  title: string; horizon: "most" | "következő" | "később"; note?: string;
}
export const DEFAULT_ROADMAP: RoadmapItem[] = [
  { title: "461–480 dokumentáció/közösség mag bekötése", horizon: "most" },
  { title: "Google Calendar/Gmail OAuth éles kötése", horizon: "most",
    note: "tulajdonosi lépés" },
  { title: "Titkosított külső mentés", horizon: "következő" },
  { title: "Valódi felhasználós használhatósági teszt", horizon: "következő" },
  { title: "1.0 kiadás tiszta, teljes teszt után", horizon: "később",
    note: "csak ha valóban kész" },
];
export function roadmap(items: RoadmapItem[] = DEFAULT_ROADMAP):
    { markdown: string; warnings: string[] } {
  const warnings: string[] = [];
  const dateRe = /\b(20\d{2}[-./]\d{1,2}|\d{1,2}\.\s*(január|február|március|április|május|június|július|augusztus|szeptember|október|november|december)|Q[1-4]\b)/i;
  for (const i of items)
    if (dateRe.test(i.title) || dateRe.test(i.note ?? ""))
      warnings.push(`Dátumígéretnek látszik, vedd ki: „${i.title}”`);
  const order: RoadmapItem["horizon"][] = ["most", "következő", "később"];
  const labels = { most: "Most", "következő": "Következő", "később": "Később" };
  const lines = ["# Roadmap", "",
    "Irány, nem ígéret: dátumot szándékosan nem adunk meg. " +
    "A sorrend változhat, ha a valóság mást kíván.", ""];
  for (const h of order) {
    const group = items.filter((i) => i.horizon === h);
    if (!group.length) continue;
    lines.push(`## ${labels[h]}`, "",
      ...group.map((i) => `- ${i.title}${i.note ? ` (${i.note})` : ""}`), "");
  }
  return { markdown: lines.join("\n").trimEnd(), warnings };
}

// --- 475: kétnyelvű kiadási jegyzet -------------------------------------------
export function bilingualReleaseNotes(input:
    { version: string; hu: string[]; en: string[] }):
    { markdown: string; parity: boolean; problems: string[] } {
  const hu = (input.hu ?? []).map((x) => x.trim()).filter(Boolean);
  const en = (input.en ?? []).map((x) => x.trim()).filter(Boolean);
  const problems: string[] = [];
  if (!hu.length) problems.push("Hiányzik a magyar kiadási jegyzet.");
  if (!en.length) problems.push("Hiányzik az angol kiadási jegyzet.");
  if (hu.length && en.length && hu.length !== en.length)
    problems.push(`Tételszám eltér: magyar ${hu.length}, angol ${en.length} — ` +
      "valamelyik fordítás hiányos lehet.");
  const markdown = [
    `# NovaSwarm ${input.version}`, "",
    "## Magyar", "", ...(hu.length ? hu.map((x) => `- ${x}`) : ["- (még nincs)"]),
    "", "## English", "",
    ...(en.length ? en.map((x) => `- ${x}`) : ["- (not yet available)"]),
  ].join("\n");
  return { markdown, parity: problems.length === 0, problems };
}

// --- 476: hibaelhárítási GYIK kereső -------------------------------------------
export interface FaqEntry { q: string; a: string; tags: string[] }
export const FAQ_ENTRIES: FaqEntry[] = [
  { q: "Nem válaszol a Telegram bot", tags: ["telegram", "bot", "nem valaszol", "csend"],
    a: "Ellenőrizd az állapotoldalon a Telegram próbát, a bot tokent a vaultban, " +
       "és hogy a Pi elérhető-e a hálózaton. Írj neki: „állapot”." },
  { q: "Nem tölt be a WebUI", tags: ["webui", "felulet", "nem tolt", "bongeszo"],
    a: "Próbáld a Pi IP-címével a név helyett, ellenőrizd, fut-e a szolgáltatás, " +
       "és nem foglalt-e a port. LAN-on kívül csak VPN/Tailscale mögött érhető el." },
  { q: "Elfelejtettem a webjelszót", tags: ["jelszo", "elfelejtettem", "belepes", "login"],
    a: "Jelszót chatben soha ne küldj. A visszaállítás a Pi-n, helyi hozzáféréssel " +
       "történik a beállítási felületen keresztül." },
  { q: "Kulcs nélkül működik?", tags: ["kulcs", "api", "demo", "demomod", "ingyen"],
    a: "Igen, demómódban: mintaadat és jelölt mock válaszok. Valódi AI-válaszhoz " +
       "provider kulcs kell a vaultba." },
  { q: "Miért kér jóváhagyást mindenre?", tags: ["jovahagyas", "engedely", "kartya"],
    a: "Éles művelet (küldés, módosítás, törlés) csak tulajdonosi jóváhagyással " +
       "fut. Olvasás és tervkészítés jóváhagyás nélkül is megy." },
  { q: "Betelt a lemez / lassú a Pi", tags: ["lemez", "lassu", "sd", "kartya", "ram"],
    a: "Kérd a teljesítmény ellenőrzést; naplórotáció és régi mentések " +
       "törlése jóváhagyással segít. 2 GB RAM-on legfeljebb 2 ügynök fusson." },
  { q: "Frissítés után nem indul", tags: ["frissites", "ota", "nem indul", "rollback"],
    a: "Snapshot-visszaállítás az előző verzióra, majd állapotpróba. " +
       "Frissítés előtt mindig legyen ellenőrzött mentés." },
  { q: "A routerbe nem tud belépni", tags: ["router", "belepes", "jelszo", "halozat"],
    a: "A routerjelszó a vaultban van; ha változott, a WebUI-n frissítsd. " +
       "Olvasási terv módosítás nélkül is kérhető: „router terv”." },
  { q: "Home Assistant nem elérhető", tags: ["home assistant", "ha", "okosotthon"],
    a: "Ellenőrizd a HA címét és hogy egy hálózaton vannak-e. Alapból csak " +
       "olvasunk; kapcsolás csak kifejezett kérésre történik." },
  { q: "Mennyibe kerül a használat?", tags: ["koltseg", "ar", "provider", "token"],
    a: "A szoftver ingyenes; a provider API használata kerülhet pénzbe. " +
       "Feladatonkénti keret és költségjelentés véd az elszabadulástól." },
];
export function faqSearch(query: string, entries: FaqEntry[] = FAQ_ENTRIES):
    { results: Array<{ entry: FaqEntry; score: number }>; text: string } {
  const tokens = normalize501d(query).split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
  const scored = entries.map((entry) => {
    const hay = normalize501d(`${entry.q} ${entry.tags.join(" ")} ${entry.a}`);
    let score = 0;
    for (const t of tokens) {
      if (normalize501d(entry.q).includes(t)) score += 3;
      if (entry.tags.some((tag) => normalize501d(tag).includes(t))) score += 2;
      else if (hay.includes(t)) score += 1;
    }
    return { entry, score };
  }).filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score).slice(0, 3);
  const text = scored.length
    ? ["GYIK találatok:", ...scored.map((r) => `❓ ${r.entry.q}\n${r.entry.a}`)].join("\n\n")
    : "Erre nincs GYIK találat. Próbáld más szavakkal, vagy nyiss issue-t " +
      "(„issue sablon”). Őszintén: választ nem találok ki.";
  return { results: scored, text };
}

// --- 477: őszinte összehasonlító tábla -----------------------------------------
export interface ComparisonRow {
  feature: string; novaswarm: string; other: string; note?: string;
}
export function comparisonTable(rows: ComparisonRow[], otherName = "Másik megoldás"):
    { markdown: string; unknownCount: number } {
  let unknownCount = 0;
  const cell = (v: string) => {
    const s = String(v ?? "").trim();
    if (!s || /^(nincs adat|unknown|\?|-)$/i.test(s)) { unknownCount++; return "nincs adat"; }
    return escMd(s);
  };
  const lines = [
    `| Szempont | NovaSwarm | ${escMd(otherName)} | Megjegyzés |`,
    "|---|---|---|---|",
    ...rows.map((r) => `| ${escMd(r.feature)} | ${cell(r.novaswarm)} | ` +
      `${cell(r.other)} | ${escMd(r.note ?? "—")} |`),
    "",
    "Őszintén: ahol „nincs adat” szerepel, ott nem mértünk — nem állítjuk, " +
    "hogy jobb vagy rosszabb. Az összehasonlítás a megadott adatokon alapul.",
  ];
  return { markdown: lines.join("\n"), unknownCount };
}

// --- 478: opt-in visszajelzés állapotgép (alapból ki) --------------------------
export type FeedbackState = "off" | "asked" | "opted-in" | "opted-out" | "cooldown";
export type FeedbackEvent =
  | "ask" | "accept" | "decline" | "revoke" | "cooldown-expired" | "send";
export function initialFeedbackState(): FeedbackState { return "off"; }
export function feedbackTransition(state: FeedbackState, event: FeedbackEvent):
    { state: FeedbackState; canSend: boolean; reason: string } {
  const done = (s: FeedbackState, reason: string) =>
    ({ state: s, canSend: s === "opted-in", reason });
  switch (state) {
    case "off":
      if (event === "ask") return done("asked",
        "Egyszer megkérdezzük; válasz nélkül marad kikapcsolva.");
      return done("off", "Alapból ki: visszajelzés nem gyűlik és nem küldődik.");
    case "asked":
      if (event === "accept") return done("opted-in",
        "Kifejezett hozzájárulás rögzítve; bármikor visszavonható.");
      if (event === "decline") return done("opted-out",
        "Elutasítva: nem kérdezzük újra egy ideig.");
      return done("asked", "Válaszra vár; addig semmi nem küldődik.");
    case "opted-in":
      if (event === "revoke" || event === "decline") return done("off",
        "Hozzájárulás visszavonva: azonnal kikapcsolva.");
      if (event === "send") return done("opted-in",
        "Küldés csak hozzájárulással, anonimizálva, titkok nélkül.");
      return done("opted-in", "Hozzájárulás él; visszavonás bármikor.");
    case "opted-out":
      if (event === "ask") return done("cooldown",
        "Elutasítás után várakozási idő, nincs zaklatás.");
      return done("opted-out", "Kikapcsolva, nem küldünk semmit.");
    case "cooldown":
      if (event === "cooldown-expired") return done("off",
        "Várakozás lejárt; újra csak külön kérésre kérdezünk.");
      return done("cooldown", "Várakozási idő alatt nem kérdezünk újra.");
  }
}

// --- 479: fordítói elismerés ----------------------------------------------------
export interface TranslatorCredit { name: string; language: string; strings?: number }
export function translatorCredits(list: TranslatorCredit[]):
    { markdown: string; languages: number; people: number } {
  const byLang = new Map<string, Map<string, number>>();
  for (const t of list ?? []) {
    const name = String(t.name ?? "").trim();
    const lang = String(t.language ?? "").trim();
    if (!name || !lang) continue;
    const people = byLang.get(lang) ?? new Map<string, number>();
    people.set(name, Math.max(people.get(name) ?? 0, t.strings ?? 0));
    byLang.set(lang, people);
  }
  const lines = ["## Fordítók", "",
    "Köszönjük mindenkinek, aki fordítással segített:", ""];
  let people = 0;
  for (const lang of [...byLang.keys()].sort((a, b) => a.localeCompare(b, "hu"))) {
    const names = [...(byLang.get(lang) ?? new Map()).entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "hu"));
    people += names.length;
    lines.push(`- **${escMd(lang)}**: ` + names.map(([n, s]) =>
      s > 0 ? `${escMd(n)} (${s} szöveg)` : escMd(n)).join(", "));
  }
  if (!byLang.size) lines.push("- (még nincs rögzített fordító)");
  return { markdown: lines.join("\n"), languages: byLang.size, people };
}

// --- 480: használhatósági teszt terv + értékelő ---------------------------------
export interface UsabilityTask {
  id: string; title: string; successCriteria: string; maxSeconds: number;
}
export function usabilityTestPlan():
    { tasks: UsabilityTask[]; minParticipants: number; text: string } {
  const tasks: UsabilityTask[] = [
    { id: "U1", title: "Első indulás és jelszó beállítása",
      successCriteria: "Segítség nélkül eljut az állapotoldalig", maxSeconds: 300 },
    { id: "U2", title: "Állapot lekérdezése Telegramon/WebUI-n",
      successCriteria: "Megtalálja és értelmezi a próbaeredményt", maxSeconds: 120 },
    { id: "U3", title: "Demómód felismerése kulcs nélkül",
      successCriteria: "Észreveszi a DEMÓ jelölést és a korlátokat", maxSeconds: 120 },
    { id: "U4", title: "Jóváhagyási kérés értelmezése",
      successCriteria: "Meg tudja mondani, mi fog történni jóváhagyáskor", maxSeconds: 180 },
    { id: "U5", title: "Mentés állapotának ellenőrzése",
      successCriteria: "Megtalálja az utolsó mentést és a visszaállítási próbát", maxSeconds: 180 },
  ];
  const text = ["Használhatósági teszt terv (valódi felhasználókkal):",
    ...tasks.map((t) => `- ${t.id} ${t.title} — siker: ${t.successCriteria} ` +
      `(max ${t.maxSeconds} mp)`),
    "Legalább 3 valódi résztvevő kell; fejlesztői önteszt nem számít.",
    "Őszintén: amíg valódi teszt nem futott, ez a tétel partial."].join("\n");
  return { tasks, minParticipants: 3, text };
}
export interface UsabilityResult {
  participant: string; realUser: boolean;
  tasks: Array<{ id: string; success: boolean; seconds: number; errors?: number }>;
}
export function evaluateUsability(results: UsabilityResult[]):
    { status: "partial" | "evaluated"; realParticipants: number;
      successRate: number | null; avgSeconds: number | null;
      verdict: string; text: string } {
  const real = (results ?? []).filter((r) => r.realUser);
  const plan = usabilityTestPlan();
  if (real.length < plan.minParticipants) {
    const verdict = `Partial: ${real.length}/${plan.minParticipants} valódi ` +
      "résztvevő — valódi felhasználós teszt nélkül nem jelentjük késznek.";
    return { status: "partial", realParticipants: real.length,
      successRate: null, avgSeconds: null, verdict, text: verdict };
  }
  const all = real.flatMap((r) => r.tasks);
  const successRate = all.length
    ? Math.round((all.filter((t) => t.success).length / all.length) * 100) : 0;
  const avgSeconds = all.length
    ? Math.round(all.reduce((n, t) => n + t.seconds, 0) / all.length) : 0;
  const verdict = successRate >= 80
    ? "Használható: a feladatok legalább 80%-a sikerült valódi felhasználókkal."
    : "Javítandó: a sikerarány 80% alatt van valódi felhasználókkal.";
  return { status: "evaluated", realParticipants: real.length, successRate,
    avgSeconds, verdict,
    text: `${verdict} Résztvevők: ${real.length}, sikerarány: ${successRate}%, ` +
      `átlagidő: ${avgSeconds} mp/feladat.` };
}

// --- magyar parancsok ------------------------------------------------------------
export interface Round501dContext {
  version?: string; host?: string; port?: number; hasApiKey?: boolean;
  hardening?: Record<string, boolean | undefined>;
  routes?: ApiRoute[]; comparison?: ComparisonRow[]; otherName?: string;
  translators?: TranslatorCredit[]; feedbackState?: FeedbackState;
}
export function handleRound501d(text: string,
    ctx: Round501dContext = {}): string | null {
  const raw = String(text ?? "").trim();
  const t = normalize501d(raw);
  if (!t) return null;

  if (/javaslat.*(461|státusz|statusz)|461.?480/.test(t) ||
      /461/.test(t) && /statusz|státusz/.test(raw.toLowerCase()))
    return proposals501dSummary().text;
  if (/gyorsinditas|otperces|5 perces|telepitesi utmutato/.test(t))
    return quickStartGuide(ctx).text;
  if (/architektura|bizalmi hatar|diagram/.test(t))
    return architectureDiagram().text;
  if (/fenyegetesmodell|threat model/.test(t))
    return threatModel().text;
  if (/kemenyites|hardening/.test(t))
    return hardeningChecklist(ctx.hardening ?? {}).text;
  if (/api dokumentacio|api doksi/.test(t)) {
    const parsed: ApiRoute[] = [];
    for (const m of raw.matchAll(/\b(GET|POST|PUT|PATCH|DELETE)\s+(\/\S+)/gi))
      parsed.push({ method: m[1] ?? "GET", path: m[2] ?? "/" });
    const routes = ctx.routes ?? parsed;
    if (!routes.length)
      return "API dokumentációhoz adj útvonal-listát, pl.: „api dokumentáció " +
        "GET /api/status POST /api/approve”.";
    const r = apiDocs(routes);
    return r.problems.length
      ? `${r.markdown}\n\nProblémák:\n${bullets(r.problems)}` : r.markdown;
  }
  if (/(skill|mcp) fejlesztoi utmutato|fejlesztoi utmutato (skill|mcp)/.test(t))
    return devGuide(t.includes("mcp") ? "mcp" : "skill").text;
  if (/strukturalt changelog|changelog formazas|migracios jegyzet/.test(t)) {
    const version = raw.match(/\d+\.\d+\.\d+/)?.[0] ?? ctx.version ?? "0.0.0";
    const rest = raw.replace(/^.*?[:]\s*/, "");
    const items = rest.split(/;/).map((s) => s.trim()).filter(Boolean)
      .filter((s) => !/^\d+\.\d+\.\d+$/.test(s));
    if (!items.length)
      return "Strukturált changeloghoz add meg a tételeket ;-vel elválasztva, " +
        "pl.: „strukturált changelog 0.9.29: új GYIK kereső; hibajavítás”.";
    const r = formatStructuredChangelog({ version, sections: {
      added: items.filter((x) => !/hiba|javít/i.test(x)),
      fixed: items.filter((x) => /hiba|javít/i.test(x)) } });
    return r.problems.length
      ? `${r.markdown}\n\nEllenőrzés:\n${bullets(r.problems)}` : r.markdown;
  }
  if (/tamogatasi szabaly|sebezhetoseg.*(bejelentes|szabaly)|support policy/.test(t))
    return supportPolicy().text;
  if (/issue sablon/.test(t)) {
    const kind = /feature|funkcio/.test(t) ? "feature"
      : /kerdes|question/.test(t) ? "question" : "bug";
    return issueTemplate(kind).markdown;
  }
  if (/pr sablon|pull request sablon/.test(t))
    return prTemplate().markdown;
  if (/kozremukodes|kezdo hozzajarulas|contributing/.test(t))
    return contributorPath().text;
  if (/demomod|demo mod|kulcs nelkul/.test(t))
    return demoModeDecision({ hasApiKey: ctx.hasApiKey ?? false }).text;
  if (/roadmap|utemterv/.test(t)) {
    const r = roadmap();
    return r.warnings.length
      ? `${r.markdown}\n\n${bullets(r.warnings)}` : r.markdown;
  }
  if (/ketnyelvu kiadasi jegyzet|kiadasi jegyzet.*(angol|ketnyelvu)/.test(t)) {
    const version = raw.match(/\d+\.\d+\.\d+/)?.[0] ?? ctx.version ?? "következő";
    return bilingualReleaseNotes({ version, hu: [], en: [] }).markdown +
      "\n\nTételeket magyarul és angolul is meg kell adni; üresen nem " +
      "állítjuk késznek.";
  }
  if (/^(gyik|faq)\b/.test(t) || /gyik keres|hibaelharitas/.test(t)) {
    const q = raw.replace(/^(gyik|faq)[:\s]*/i, "").trim();
    return faqSearch(q || raw).text;
  }
  if (/osszehasonlito tabla|osszehasonlitas tabla/.test(t)) {
    const rows = ctx.comparison ?? [
      { feature: "Helyi futtatás Pi-n", novaswarm: "igen", other: "" },
      { feature: "Kulcs nélküli demó", novaswarm: "igen, jelölve", other: "" },
      { feature: "Jóváhagyás éles művelethez", novaswarm: "igen", other: "" },
    ];
    return comparisonTable(rows, ctx.otherName).markdown;
  }
  if (/visszajelzes allapot|opt-in visszajelzes|visszajelzes opt/.test(t)) {
    const s = ctx.feedbackState ?? initialFeedbackState();
    return `Visszajelzés állapota: ${s}. Alapból ki van kapcsolva; ` +
      "küldés csak kifejezett hozzájárulással, bármikor visszavonható. " +
      "Éles gyűjtés még nincs bekötve (prepared-gated).";
  }
  if (/forditoi elismeres|forditok elismerese/.test(t)) {
    if (!ctx.translators?.length)
      return "Fordítói elismeréshez névsor kell (név + nyelv). " +
        "Üres listával nem találok ki neveket.";
    return translatorCredits(ctx.translators).markdown;
  }
  if (/hasznalhatosagi teszt|usability/.test(t))
    return usabilityTestPlan().text + "\n" + evaluateUsability([]).verdict;
  if (/utmutato/.test(t)) {
    const topic = raw.replace(/^.*?útmutató[:\s]*/i, "")
      .replace(/^.*?utmutato[:\s]*/i, "").trim();
    return taskGuide(topic).text;
  }
  return null;
}
