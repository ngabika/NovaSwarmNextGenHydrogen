// NovaSwarm 500 javaslat, 3. csomag (201-300): Telegram/WebUI, hang/kep/
// fajlok, bongeszo/webkereses, memoria/tudas, mobil/PWA.
// Determinisztikus mag: minden fuggveny tiszta, halozat/hardver nelkul
// tesztelheto. Ami bongeszo-, hardver-, push-, auth- vagy felulet-kapus,
// az PROPOSALS_C-ben "prepared-gated" jelolest kap: itt csak a dontesi
// logika / formazo / generator keszult el, eles bekotes nelkul nem allitjuk,
// hogy mukodik. A modul bekotese (import + tsconfig include) kulon lepes.

export type ProposalStatusC = "implemented-core" | "prepared-gated";
export interface ProposalC { id: number; title: string; status: ProposalStatusC; note: string }

const G = "prepared-gated" as const;
const I = "implemented-core" as const;
const gatedNote = "Dontesi logika/formazo kesz; eles felulet/bongeszo/hardver bekotes szukseges.";
const coreNote = "Determinisztikus mag kesz es tesztelt; feluleti bekotes kulon lepes.";

export const PROPOSALS_C: ProposalC[] = [
  [201, "Vázlat-szinkron", G], [202, "Olvasott pozíció jelzése", I],
  [203, "Témaszálak", G], [204, "Keresés a beszélgetésben", I],
  [205, "Rögzített üzenetek", I], [206, "Reakció visszajelzésként", I],
  [207, "Szerkesztés/törlés állapota", I], [208, "Összecsukható hosszú válaszok", I],
  [209, "Kódblokk műveletek", I], [210, "Táblázat mobilnézete", I],
  [211, "Állapotsáv", I], [212, "Stop gomb mindkét felületen", G],
  [213, "Feladatsor láthatósága", I], [214, "Parancspaletta", I],
  [215, "Prompt-sablonok", I], [216, "Billentyűparancsok WebUI-hoz", I],
  [217, "Megjelenési beállítások", I], [218, "Üzenetenkénti fordítás", G],
  [219, "Értesítési csendes időszak", I], [220, "Kapcsolatállapot és offline sor", I],
  [221, "Hangüzenet átiratának jóváhagyása", I],
  [222, "Felolvasási sebesség és hang választása", I],
  [223, "Hang normalizálása", G], [224, "Push-to-talk a WebUI-ban", I],
  [225, "Képjelölés küldés előtt", G], [226, "Kijelölhető OCR-szöveg", G],
  [227, "OCR-bizonytalanság jelölése", I], [228, "Táblázat képből CSV-be", I],
  [229, "Dokumentumszkennelés segéd", G], [230, "Fájlelőnézet", G],
  [231, "Méretkorlátok őszinte jelzése", I], [232, "Fájlverziók és duplikátumok", I],
  [233, "Keresés fájltartalomban", I],
  [234, "Fájlnév-javaslat tartalom alapján", I],
  [235, "EXIF-adatok eltávolítása", G],
  [236, "Időbélyeges hangátirat", I], [237, "Videó kulcsképekkel", G],
  [238, "Veszélyes melléklet figyelmeztetése", I],
  [239, "Csomagolt letöltés", I], [240, "Lejáró helyi megosztási link", G],
  [241, "Forráskártyák", I], [242, "Keresési szűrők", I],
  [243, "Több keresőforrás összevetése", I], [244, "Olvasónézet", G],
  [245, "Halott linkek ellenőrzése", G], [246, "Kétforrásos tényjelölés", I],
  [247, "Ár- és készletfigyelés engedéllyel", G],
  [248, "Böngészőfülek csoportosítása", G],
  [249, "Átvétel oka és visszaadási összegzés", I],
  [250, "Jelszómezőnél megállás", I],
  [251, "Űrlap-előnézet jóváhagyással", I],
  [252, "Letöltési karantén", I], [253, "Képernyőkép kijelölt elemmel", G],
  [254, "Oldalváltozás-figyelés", G], [255, "RSS-követés", G],
  [256, "Mentett keresések", I], [257, "Weboldal helyi archiválása", G],
  [258, "Lekérdezési korlátok tisztelete", I],
  [259, "Oldalfordítás eredeti mellett", G],
  [260, "Látható szinonimabővítés kereséskor", I],
  [261, "Forrás és dátum minden memóriánál", I],
  [262, "Bizalmi szint jelölése", I],
  [263, "Elavuló emlékek felülvizsgálata", I], [264, "Entitáslapok", I],
  [265, "Kapcsolatok könnyű gráfnézete", G],
  [266, "Szerkeszthető magyar szinonimaszótár", I],
  [267, "Elgépelés-tűrés", I], [268, "Találat magyarázata", I],
  [269, "Duplikált emlékek összevonása", I],
  [270, "Ellentmondás észlelése", I], [271, "Tudásbázis-import", G],
  [272, "Obsidian ütközéskezelés", G], [273, "Címkék és gyűjtemények", I],
  [274, "Napi memória-javaslat", I], [275, "Valódi „felejtsd el”", G],
  [276, "Privát memória elkülönítése", I], [277, "Egységes keresés", I],
  [278, "Idézetre ugrás", I], [279, "Hordozható export/import", G],
  [280, "Indexelés ütemezése", I], [281, "Telepíthető PWA", I],
  [282, "Egykezes mobilnavigáció", G], [283, "Érintési gesztusok", G],
  [284, "Képernyőolvasó-támogatás", G], [285, "Látható billentyűfókusz", G],
  [286, "Nagyítás törés nélkül", G], [287, "Offline olvasási gyorsítótár", I],
  [288, "Kategóriánkénti push-értesítés", G], [289, "Megosztási cél", G],
  [290, "QR-kódos párosítás", G], [291, "Eszköz- és munkamenet-lista", G],
  [292, "Alacsony sávszélességű mód", I],
  [293, "Adaptív frissítési ütem", I],
  [294, "Gyorsparancs-parancsikonok", I], [295, "Profilok elkülönítése", G],
  [296, "Csak olvasható vendégnézet", G],
  [297, "Hibajelentés egy kattintással", I],
  [298, "„Mi változott” kártya frissítés után", I],
  [299, "Beállításkereső magyarázatokkal", I],
  [300, "Hozzáférhetőségi ellenőrző lista kiadáshoz", I],
].map(([id, title, status]) => ({
  id: id as number, title: title as string, status: status as ProposalStatusC,
  note: status === G ? gatedNote : coreNote,
}));

export function proposalsCSummary(): string {
  const impl = PROPOSALS_C.filter((p) => p.status === I).length;
  const gated = PROPOSALS_C.length - impl;
  return `201-300 csomag: ${PROPOSALS_C.length} javaslat, ${impl} determinisztikus mag kész, ` +
    `${gated} prepared-gated (böngésző/hardver/felület/push/auth bekötés kell hozzá).`;
}

// --- Alap segedek -----------------------------------------------------------
export function foldHu(s: string): string {
  return String(s ?? "").toLowerCase().normalize("NFD")
    .replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}
export function tokensHu(s: string): string[] {
  return foldHu(s).split(/[^a-z0-9]+/).filter((t) => t.length > 1);
}
export function formatFt(n: number): string {
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} Ft`;
}
export function formatUsd(n: number): string {
  return `$${n.toFixed(n < 0.1 ? 4 : 2)}`;
}
export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n]!;
}
export function jaccard(a: string, b: string): number {
  const A = new Set(tokensHu(a)), B = new Set(tokensHu(b));
  if (!A.size && !B.size) return 1;
  let inter = 0; for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter || 1);
}

// --- 201-220 Telegram/WebUI -------------------------------------------------
export interface ChatMessageC {
  id?: string; sender?: string; text: string; at?: string;
  pinned?: boolean; edited?: boolean; deleted?: boolean; thread?: string;
}
export interface SearchHitC { index: number; message: ChatMessageC; snippet: string; score: number }

export function searchConversation(messages: ChatMessageC[], query: string,
    opts: { sender?: string; from?: string; to?: string; limit?: number } = {}): SearchHitC[] {
  const q = tokensHu(query);
  if (!q.length) return [];
  const hits: SearchHitC[] = [];
  messages.forEach((message, index) => {
    if (opts.sender && foldHu(message.sender ?? "") !== foldHu(opts.sender)) return;
    if (opts.from && (message.at ?? "") < opts.from) return;
    if (opts.to && (message.at ?? "") > opts.to) return;
    const hay = foldHu(message.text);
    const score = q.filter((t) => hay.includes(t)).length;
    if (score === 0) return;
    const pos = Math.max(0, hay.indexOf(q[0]!) - 30);
    hits.push({ index, message, score,
      snippet: (pos > 0 ? "…" : "") + message.text.slice(pos, pos + 110) });
  });
  return hits.sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, opts.limit ?? 20);
}
export function firstUnreadIndex(total: number, lastReadIndex: number): number | null {
  if (total <= 0) return null;
  const next = Math.max(0, lastReadIndex + 1);
  return next < total ? next : null;
}
export function pinnedMessages(messages: ChatMessageC[]): ChatMessageC[] {
  return messages.filter((m) => m.pinned && !m.deleted);
}
export function messageStateLabel(m: ChatMessageC): string {
  if (m.deleted) return "[törölt üzenet]";
  return m.edited ? `${m.text} (szerkesztve)` : m.text;
}
export function reactionSummary(reactions: string[]): string {
  const up = reactions.filter((r) => r === "👍").length;
  const down = reactions.filter((r) => r === "👎").length;
  return `👍 ${up} · 👎 ${down} (csak visszajelzés, automatikus tanulás nélkül)`;
}
export function collapseLongAnswer(text: string, maxChars = 900):
    { collapsed: boolean; preview: string; sections: { title: string; body: string }[] } {
  const sections: { title: string; body: string }[] = [];
  let title = "Bevezető"; let body: string[] = [];
  for (const line of String(text).split("\n")) {
    const h = line.match(/^#{1,3}\s+(.+)$/);
    if (h) { if (body.join("").trim()) sections.push({ title, body: body.join("\n").trim() });
      title = h[1]!; body = []; } else body.push(line);
  }
  if (body.join("").trim() || !sections.length)
    sections.push({ title, body: body.join("\n").trim() });
  const collapsed = text.length > maxChars;
  return { collapsed, sections,
    preview: collapsed ? text.slice(0, maxChars).trimEnd() + " …" : text };
}
export function extractCodeBlocks(text: string):
    { language: string; code: string; lines: number; filename: string }[] {
  const out: { language: string; code: string; lines: number; filename: string }[] = [];
  const re = /```(\w*)\n([\s\S]*?)```/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const language = m[1] || "text";
    const ext = ({ ts: "ts", typescript: "ts", js: "js", javascript: "js",
      python: "py", py: "py", bash: "sh", sh: "sh", json: "json" } as Record<string, string>)[language] ?? "txt";
    out.push({ language, code: m[2]!.replace(/\n$/, ""),
      lines: m[2]!.trimEnd().split("\n").length,
      filename: `kodblokk-${out.length + 1}.${ext}` });
  }
  return out;
}
export function markdownTableToCards(md: string): string[] {
  const rows = md.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("|"));
  if (rows.length < 2) return [];
  const cells = (r: string) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const head = cells(rows[0]!);
  return rows.slice(2).map((r) => cells(r)
    .map((c, i) => `${head[i] ?? `oszlop${i + 1}`}: ${c}`).join(" · "));
}
export interface StatusBarInputC {
  model?: string; task?: string; costUsd?: number; dailyLimitUsd?: number;
  tokensIn?: number; tokensOut?: number; queue?: number; online?: boolean;
}
export function statusBarText(s: StatusBarInputC = {}): string {
  const parts = [
    s.online === false ? "⚪ offline" : "🟢 online",
    `modell: ${s.model?.trim() || "ismeretlen"}`,
    `feladat: ${s.task?.trim() || "nincs futó"}`,
  ];
  if (typeof s.costUsd === "number") {
    parts.push(`költség: ${formatUsd(s.costUsd)}` +
      (s.dailyLimitUsd ? ` / ${formatUsd(s.dailyLimitUsd)} napi keret` : ""));
  } else parts.push("költség: nincs adat (nem becsülünk)");
  if (s.tokensIn || s.tokensOut)
    parts.push(`token: ${s.tokensIn ?? 0} be / ${s.tokensOut ?? 0} ki`);
  if (s.queue) parts.push(`sorban: ${s.queue}`);
  return parts.join(" · ");
}
export function stopDecision(running: boolean): { action: string; text: string } {
  return running
    ? { action: "stop-requested", text: "Stop kérve mindkét felületen; visszaigazolás a futó feladat leállása után jár, nem előbb." }
    : { action: "nothing-running", text: "Nincs futó feladat, nincs mit leállítani." };
}
export function taskQueueText(tasks: { name: string; state: string }[]): string {
  if (!tasks.length) return "Feladatsor üres.";
  return tasks.map((t, i) => `${i + 1}. ${t.name} — ${t.state}`).join("\n");
}
export interface CommandHelpC { command: string; description: string; example: string }
export const COMMANDS_C: CommandHelpC[] = [
  { command: "állapotsáv", description: "Aktív modell, futó feladat és költség", example: "állapotsáv" },
  { command: "beszélgetésben keresd", description: "Keresés a közös előzményben", example: "beszélgetésben keresd: számla" },
  { command: "parancspaletta", description: "Kereshető parancslista", example: "parancspaletta fájl" },
  { command: "link ellenőrzés", description: "Link biztonsági ellenőrzése kattintás előtt", example: "link ellenőrzés https://pelda.hu" },
  { command: "forráskártyák", description: "Webes források kártyánként, dátummal", example: "forráskártyák" },
  { command: "csendes időszak", description: "Értesítés most mehet-e vagy kötegeljük", example: "csendes időszak" },
  { command: "fájl duplikátumok", description: "Azonos hashű fájlok jelölése", example: "fájl duplikátumok" },
  { command: "memória duplikátumok", description: "Közel azonos emlékek összevonási javaslata", example: "memória duplikátumok" },
  { command: "pwa manifest", description: "Telepíthető PWA manifest JSON", example: "pwa manifest" },
  { command: "service worker", description: "Offline gyorsítótár service worker kód", example: "service worker" },
  { command: "ocr tisztítás", description: "OCR-szöveg tisztítása és számlamezők", example: "ocr tisztítás: <szöveg>" },
  { command: "jelszómező szabály", description: "Megállás és átadás jelszómezőnél", example: "jelszómező szabály" },
  { command: "beállítás kereső", description: "Beállítás keresése magyarázattal", example: "beállítás kereső téma" },
  { command: "hozzáférhetőségi lista", description: "Kiadás előtti ellenőrző lista", example: "hozzáférhetőségi lista" },
];
export function searchCommandHelp(query = ""): CommandHelpC[] {
  const q = foldHu(query);
  if (!q) return [...COMMANDS_C];
  return COMMANDS_C.filter((c) =>
    foldHu(`${c.command} ${c.description}`).includes(q) ||
    tokensHu(q).some((t) => foldHu(c.command).includes(t)));
}
export function renderPromptTemplate(template: string,
    vars: Record<string, string>): { text: string; missing: string[] } {
  const missing: string[] = [];
  const text = template.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => {
    if (vars[k] === undefined) { missing.push(k); return `{{${k}}}`; }
    return vars[k]!;
  });
  return { text, missing };
}
export const KEYBOARD_SHORTCUTS_C = [
  { keys: "Ctrl+K", action: "Parancspaletta / keresés" },
  { keys: "Ctrl+Enter", action: "Küldés" },
  { keys: "Esc", action: "Futó válasz stop kérése (visszaigazolással)" },
  { keys: "Ctrl+Shift+N", action: "Új témaszál" },
];
export function appearanceSettings(input: { theme?: string; fontPx?: number; contrast?: string } = {}):
    { theme: string; fontPx: number; contrast: string } {
  return {
    theme: input.theme === "light" ? "light" : "dark",
    fontPx: Math.min(24, Math.max(12, Math.round(input.fontPx ?? 16))),
    contrast: input.contrast === "high" ? "high" : "normal",
  };
}

// --- Ertesites: csendes idoszak + kotegeles (219, 85-86 logika) -------------
export type PriorityC = "critical" | "important" | "info";
export interface NotificationC { title: string; category?: string; priority?: PriorityC; at?: string }
export function inQuietHours(hour: number, start = 22, end = 7): boolean {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return start <= end ? h >= start && h < end : h >= start || h < end;
}
export function notificationDecision(n: NotificationC,
    opts: { hour: number; quietStart?: number; quietEnd?: number; exceptions?: string[] }):
    { action: "deliver" | "batch" | "deliver-critical"; reason: string } {
  const quiet = inQuietHours(opts.hour, opts.quietStart ?? 22, opts.quietEnd ?? 7);
  const exempt = (opts.exceptions ?? []).some((e) =>
    foldHu(e) === foldHu(n.category ?? "") || foldHu(n.title).includes(foldHu(e)));
  if (n.priority === "critical")
    return { action: "deliver-critical", reason: "Kritikus értesítés csendes időszakban is átmegy." };
  if (quiet && !exempt)
    return { action: "batch", reason: "Csendes időszak: kötegeljük reggelre, nem zavarunk." };
  if (quiet && exempt)
    return { action: "deliver", reason: "Kivétellistás kategória, csendes időszakban is mehet." };
  return { action: "deliver", reason: "Nincs csendes időszak." };
}
export function batchNotifications(list: NotificationC[]): string {
  if (!list.length) return "Nincs kötegelt értesítés.";
  const byCat = new Map<string, NotificationC[]>();
  for (const n of list) {
    const k = n.category?.trim() || "általános";
    byCat.set(k, [...(byCat.get(k) ?? []), n]);
  }
  const lines = [`🔕 Kötegelt értesítések (${list.length}):`];
  for (const [cat, items] of [...byCat.entries()].sort())
    lines.push(`• ${cat} (${items.length}): ${items.map((i) => i.title).join("; ")}`);
  return lines.join("\n");
}
export function offlineQueueEnqueue<T extends { id: string }>(queue: T[], item: T):
    { queue: T[]; added: boolean; text: string } {
  if (queue.some((q) => q.id === item.id))
    return { queue, added: false, text: "Már sorban áll, nem duplikáljuk. Még nem ért célba." };
  return { queue: [...queue, item], added: true,
    text: "Offline sorba téve; még nem ért célba, kapcsolat után küldjük." };
}

// --- 221-240 Hang/kep/fajlok ------------------------------------------------
export function cleanTranscript(text: string): string {
  return String(text).replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1").trim()
    .replace(/^./, (c) => c.toUpperCase());
}
export function transcriptApproval(text: string, confidence?: number):
    { needsApproval: true; cleaned: string; warning: string } {
  return { needsApproval: true, cleaned: cleanTranscript(text),
    warning: confidence !== undefined && confidence < 0.8
      ? `Alacsony átirat-bizonyosság (${Math.round(confidence * 100)}%): küldés előtt ellenőrizd, félrehallás lehet.`
      : "Átirat küldés előtt szerkeszthető és jóváhagyandó." };
}
export function ttsSettings(input: { rate?: number; voice?: string } = {}):
    { rate: number; voice: string; note: string } {
  return { rate: Math.min(2, Math.max(0.5, input.rate ?? 1)),
    voice: input.voice?.trim() || "alap",
    note: "Pi 2 GB RAM mellett a helyi TTS minősége korlátozott; ezt nem ígérjük felhős szintűnek." };
}
export function pushToTalkDecision(heldMs: number, maxMs = 120_000):
    { accept: boolean; text: string } {
  if (heldMs < 300) return { accept: false, text: "Túl rövid nyomás, véletlen érintésnek vesszük." };
  if (heldMs > maxMs) return { accept: true, text: `Rögzítés a ${Math.round(maxMs / 1000)} mp-es korlátnál leállítva.` };
  return { accept: true, text: "Rögzítés elfogadva, átirat jóváhagyásra vár." };
}
export function cleanOcrText(text: string): string {
  return String(text)
    .replace(/(\d)[Oo](?=[\d\s]|$)/g, "$10").replace(/(\d)[lI](?=\d)/g, "$11")
    .replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n").replace(/\s+([,.!?;:])/g, "$1").trim();
}
export interface OcrWordC { word: string; confidence: number }
export function markUncertainOcr(words: OcrWordC[], threshold = 0.8):
    { text: string; uncertain: string[] } {
  const uncertain = words.filter((w) => w.confidence < threshold).map((w) => w.word);
  return { uncertain,
    text: words.map((w) => w.confidence < threshold ? `[?${w.word}]` : w.word).join(" ") };
}
export interface InvoiceFieldsC {
  issuer: string | null; invoiceNumber: string | null;
  totalFt: number | null; dueDate: string | null; amountsFt: number[];
}
export function extractInvoiceFields(raw: string): InvoiceFieldsC {
  const text = cleanOcrText(raw);
  const amounts = [...text.matchAll(/(\d[\d .]*\d|\d+)\s*(?:Ft|HUF)\b/gi)]
    .map((m) => Number(m[1]!.replace(/[ .]/g, ""))).filter((n) => n > 0);
  const totalM = text.match(/(?:összesen|fizetendő|végösszeg|total)[^\d]{0,20}(\d[\d .]*\d|\d+)\s*(?:Ft|HUF)?/i);
  const dueM = text.match(/(?:határidő|esedékesség|fizetési határidő)[^\d]{0,20}(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/i);
  const numM = text.match(/(?:számlaszám|bizonylatszám|invoice no\.?)\s*:?\s*([A-Z0-9][A-Z0-9\-/]{3,})/i);
  const issM = text.match(/(?:szolgáltató|kibocsátó|eladó)\s*:\s*(.+)/i);
  return {
    issuer: issM ? issM[1]!.trim() : null,
    invoiceNumber: numM ? numM[1]! : null,
    totalFt: totalM ? Number(totalM[1]!.replace(/[ .]/g, "")) : (amounts.length ? Math.max(...amounts) : null),
    dueDate: dueM ? `${dueM[1]}-${dueM[2]!.padStart(2, "0")}-${dueM[3]!.padStart(2, "0")}` : null,
    amountsFt: amounts,
  };
}
export function ocrTableToCsv(text: string): string {
  return String(text).split("\n").map((l) => l.trim()).filter(Boolean)
    .map((line) => line.split(/\s{2,}|\t|\|/).map((c) => c.trim())
      .map((c) => /[",;]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(";"))
    .join("\n");
}
export function timestampedTranscript(segments: { startSec: number; text: string }[]): string {
  return segments.map((s) => {
    const mm = String(Math.floor(s.startSec / 60)).padStart(2, "0");
    const ss = String(Math.floor(s.startSec % 60)).padStart(2, "0");
    return `[${mm}:${ss}] ${cleanTranscript(s.text)}`;
  }).join("\n");
}
export interface FileMetaC {
  name: string; size?: number; hash?: string; modifiedAt?: string;
  content?: string; mime?: string;
}
export function filterFiles(files: FileMetaC[],
    f: { query?: string; ext?: string; minSize?: number; maxSize?: number;
         modifiedAfter?: string; contentQuery?: string } = {}): FileMetaC[] {
  return files.filter((file) => {
    if (f.query && !foldHu(file.name).includes(foldHu(f.query))) return false;
    if (f.ext && !foldHu(file.name).endsWith("." + foldHu(f.ext).replace(/^\./, ""))) return false;
    if (f.minSize !== undefined && (file.size ?? 0) < f.minSize) return false;
    if (f.maxSize !== undefined && (file.size ?? 0) > f.maxSize) return false;
    if (f.modifiedAfter && (file.modifiedAt ?? "") < f.modifiedAfter) return false;
    if (f.contentQuery && !foldHu(file.content ?? "").includes(foldHu(f.contentQuery))) return false;
    return true;
  });
}
export function findDuplicateFiles(files: FileMetaC[]):
    { key: string; files: FileMetaC[]; basis: string }[] {
  const groups = new Map<string, { files: FileMetaC[]; basis: string }>();
  for (const file of files) {
    const key = file.hash ? `hash:${file.hash}`
      : file.size !== undefined ? `size+name:${file.size}:${foldHu(file.name)}` : "";
    if (!key) continue;
    const g = groups.get(key) ?? { files: [], basis: file.hash ? "azonos hash" : "azonos méret+név (gyengébb jel)" };
    g.files.push(file); groups.set(key, g);
  }
  return [...groups.entries()].filter(([, g]) => g.files.length > 1)
    .map(([key, g]) => ({ key, files: g.files, basis: g.basis }));
}
export function uploadSizeCheck(sizeBytes: number,
    limits: { maxFileBytes?: number; freeBytes?: number } = {}):
    { ok: boolean; text: string } {
  const max = limits.maxFileBytes ?? 50 * 1024 * 1024;
  const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
  if (sizeBytes > max)
    return { ok: false, text: `Túl nagy fájl (${mb(sizeBytes)} > ${mb(max)} korlát, Pi 2 GB RAM): nem indítjuk el némán.` };
  if (limits.freeBytes !== undefined && sizeBytes > limits.freeBytes)
    return { ok: false, text: `Nincs elég szabad hely (${mb(limits.freeBytes)} szabad, ${mb(sizeBytes)} kell).` };
  return { ok: true, text: `Méret rendben (${mb(sizeBytes)} / ${mb(max)}).` };
}
const DANGEROUS_EXT = new Set(["exe", "msi", "bat", "cmd", "ps1", "scr", "com",
  "docm", "xlsm", "pptm", "jar", "vbs", "js", "hta", "lnk"]);
export function dangerousAttachment(name: string):
    { dangerous: boolean; reason: string } {
  const parts = foldHu(name).split(".");
  const ext = parts[parts.length - 1] ?? "";
  if (parts.length > 2 && DANGEROUS_EXT.has(ext))
    return { dangerous: true, reason: `Kettős kiterjesztés és futtatható/makrós típus (.${ext}): megnyitás előtt megállunk.` };
  if (DANGEROUS_EXT.has(ext))
    return { dangerous: true, reason: `Futtatható vagy makrós fájl (.${ext}): csak külön jóváhagyással nyitható.` };
  return { dangerous: false, reason: "Nem ismert veszélyes típus; ettől még nem garantáltan biztonságos." };
}
export function suggestFileName(content: string, ext = "txt"): string {
  const words = tokensHu(content).filter((w) => w.length > 3).slice(0, 4);
  return `${words.join("-") || "dokumentum"}.${ext.replace(/^\./, "")}`;
}
export function exifStripPlan(fields: string[]): { remove: string[]; text: string } {
  const sensitive = fields.filter((f) =>
    /gps|location|hely|device|eszköz|serial|sorozatszám|datetime|idő/i.test(f));
  return { remove: sensitive,
    text: sensitive.length
      ? `Megosztás előtt eltávolítandó EXIF: ${sensitive.join(", ")}. Az eredeti fájl érintetlen marad; a tényleges törlés képfeldolgozó bekötést igényel (prepared-gated).`
      : "Nincs érzékeny EXIF-mező a listában." };
}
export function zipManifest(files: FileMetaC[]): { count: number; totalBytes: number; text: string } {
  const totalBytes = files.reduce((a, f) => a + (f.size ?? 0), 0);
  return { count: files.length, totalBytes,
    text: `ZIP-csomag terv: ${files.length} fájl, ${(totalBytes / 1048576).toFixed(1)} MB. Folytatható letöltés szerveroldali bekötést igényel.` };
}
export function shareLinkDecision(opts: { expiresAt: string; now: string; lanOnly?: boolean }):
    { valid: boolean; text: string } {
  const valid = opts.now < opts.expiresAt;
  return { valid, text: valid
    ? `Megosztási link érvényes ${opts.expiresAt}-ig${opts.lanOnly ? ", csak helyi hálózaton" : ""}, visszavonható.`
    : "A megosztási link lejárt, nem használható." };
}

// --- 241-260 Bongeszo/webkereses --------------------------------------------
export interface SourceC { title: string; url: string; date?: string; publisher?: string }
export function formatSourceCard(s: SourceC, index = 1): string {
  let host = s.url;
  try { host = new URL(s.url).hostname; } catch { /* nyers url marad */ }
  return `[${index}] ${s.title}\n    Forrás: ${s.publisher ?? host} · Dátum: ${s.date ?? "ismeretlen (nem találgatunk)"}\n    ${s.url}`;
}
export function formatSourceCards(sources: SourceC[]): string {
  const dedup = dedupeSources(sources);
  if (!dedup.length) return "Nincs forrás: állítást forrás nélkül nem jelölünk tényként.";
  return dedup.map((s, i) => formatSourceCard(s, i + 1)).join("\n");
}
export function dedupeSources(sources: SourceC[]): SourceC[] {
  const seen = new Set<string>(); const out: SourceC[] = [];
  for (const s of sources) {
    const key = s.url.replace(/\/$/, "").toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(s); }
  }
  return out;
}
export function factConfidence(claim: string, sources: SourceC[]):
    { level: "two-source" | "single-source" | "unsourced"; text: string } {
  const hosts = new Set<string>();
  for (const s of dedupeSources(sources)) {
    try { hosts.add(new URL(s.url).hostname.replace(/^www\./, "")); }
    catch { hosts.add(s.url); }
  }
  if (hosts.size >= 2)
    return { level: "two-source", text: `✅ Kétforrásos: „${claim}” — ${hosts.size} független domain támasztja alá (${[...hosts].join(", ")}).` };
  if (hosts.size === 1)
    return { level: "single-source", text: `⚠️ Egyforrásos: „${claim}” — csak egy forrás (${[...hosts][0]}), kezeld óvatosan.` };
  return { level: "unsourced", text: `❓ Forrás nélküli állítás: „${claim}” — nem jelöljük tényként.` };
}
export function searchFiltersText(f: { days?: number; language?: string; country?: string }): string {
  const parts: string[] = [];
  if (f.days) parts.push(`utolsó ${f.days} nap`);
  if (f.language) parts.push(`nyelv: ${f.language}`);
  if (f.country) parts.push(`ország: ${f.country}`);
  return parts.length ? `Alkalmazott keresési szűrők: ${parts.join(", ")}.` : "Nincs keresési szűrő alkalmazva.";
}
const SYNONYMS_C: Record<string, string[]> = {
  kocsi: ["autó"], auto: ["kocsi"], számla: ["szamla", "díjbekérő"],
  telefon: ["mobil"], lakás: ["otthon"], olcsó: ["kedvező ár"],
};
export function expandQueryVisible(query: string, extra: Record<string, string[]> = {}):
    { original: string; expanded: string; added: string[] } {
  const dict = { ...SYNONYMS_C, ...extra };
  const added: string[] = [];
  for (const t of tokensHu(query))
    for (const syn of dict[t] ?? []) if (!added.includes(syn)) added.push(syn);
  return { original: query, added,
    expanded: added.length ? `${query} (${added.join(" VAGY ")})` : query };
}
const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "rb.gy", "shorturl.at"]);
const BRANDS = ["otp", "telekom", "mvm", "paypal", "google", "microsoft", "apple", "facebook", "nav"];
export function assessLink(rawUrl: string, expectedDomain?: string):
    { level: "ok" | "caution" | "danger"; score: number; reasons: string[]; host: string } {
  const reasons: string[] = []; let score = 0; let host = "";
  let u: URL;
  try { u = new URL(rawUrl.trim()); }
  catch { return { level: "danger", score: 100, host: "", reasons: ["Érvénytelen URL, nem nyitjuk meg."] }; }
  host = u.hostname.toLowerCase();
  if (u.protocol !== "https:") { score += 30; reasons.push("Nem HTTPS kapcsolat."); }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) { score += 40; reasons.push("Domain helyett IP-cím a cél."); }
  if (host.includes("xn--")) { score += 40; reasons.push("Punycode domain (betűutánzás gyanúja)."); }
  if (rawUrl.includes("@")) { score += 40; reasons.push("@ jel az URL-ben: a valódi cél elrejthető vele."); }
  if (SHORTENERS.has(host)) { score += 25; reasons.push("Rövidített link: a cél kattintás előtt nem látszik."); }
  if (host.split(".").length > 4) { score += 15; reasons.push("Szokatlanul sok aldomin szint."); }
  for (const brand of BRANDS) {
    const registrable = host.split(".").slice(-2).join(".");
    if (host.includes(brand) && !registrable.startsWith(brand + ".") &&
        registrable !== `${brand}.hu` && registrable !== `${brand}.com`) {
      score += 45; reasons.push(`„${brand}” név a domainben, de nem a hivatalos domain (${registrable}).`);
      break;
    }
  }
  if (expectedDomain && host !== expectedDomain.toLowerCase() &&
      !host.endsWith("." + expectedDomain.toLowerCase())) {
    score += 55; reasons.push(`A cél (${host}) eltér a várt domaintől (${expectedDomain}).`);
  }
  if (/\.(zip|mov|top|xyz|click|loan)$/.test(host)) {
    score += 15; reasons.push("Gyakran visszaélésre használt végződés.");
  }
  const level = score >= 50 ? "danger" : score >= 20 ? "caution" : "ok";
  if (!reasons.length) reasons.push("Nincs ismert gyanújel; ez nem garancia a biztonságra.");
  return { level, score, reasons, host };
}
export interface FormFieldC { name?: string; type?: string; autocomplete?: string; label?: string; value?: string }
export function passwordFieldDecision(fields: FormFieldC[]):
    { action: "stop-handover" | "preview-with-approval"; reasons: string[]; text: string } {
  const reasons: string[] = [];
  for (const f of fields) {
    const hay = foldHu(`${f.name ?? ""} ${f.autocomplete ?? ""} ${f.label ?? ""}`);
    if ((f.type ?? "").toLowerCase() === "password" ||
        /current-password|new-password/.test(hay)) reasons.push("jelszómező");
    else if (/one-time-code|otp|verification/.test(hay)) reasons.push("egyszeri kód mező");
    else if (/cc-number|card|kartya/.test(hay)) reasons.push("bankkártya mező");
  }
  if (reasons.length) {
    const uniq = [...new Set(reasons)];
    return { action: "stop-handover", reasons: uniq,
      text: `🛑 Megállás: ${uniq.join(", ")} észlelve. A NovaSwarm jelszót/kódot/kártyaadatot soha nem tölt ki; átadja a vezérlést neked.` };
  }
  return { action: "preview-with-approval", reasons: [],
    text: "Nincs jelszó/kód/kártya mező. A kitöltési terv küldés előtt jóváhagyásra vár." };
}
export function formPreview(fields: FormFieldC[]): string {
  if (!fields.length) return "Nincs űrlapmező.";
  return fields.map((f) => {
    const sensitive = /password|otp|code|card|kartya|jelszo/.test(
      foldHu(`${f.name ?? ""} ${f.type ?? ""} ${f.autocomplete ?? ""}`));
    const value = sensitive ? "•••• (nem töltjük ki)" : (f.value ?? "").slice(0, 60);
    return `• ${f.label ?? f.name ?? "mező"}: ${value || "(üres)"}`;
  }).join("\n");
}
export function downloadQuarantineDecision(name: string, sizeBytes = 0):
    { action: "quarantine" | "allow-preview"; text: string } {
  const danger = dangerousAttachment(name);
  if (danger.dangerous)
    return { action: "quarantine", text: `Karantén: ${danger.reason} Előnézet és jóváhagyás nélkül nem kerül a fájlkezelőbe.` };
  const size = uploadSizeCheck(sizeBytes);
  if (!size.ok) return { action: "quarantine", text: `Karantén: ${size.text}` };
  return { action: "allow-preview", text: "Letöltés előnézetre engedhető; fájlkezelőbe csak jóváhagyás után kerül." };
}
export function handoverSummary(reason: string, actions: string[]): string {
  return `Böngésző átvétel oka: ${reason || "nincs megadva"}.\n` +
    (actions.length ? `Visszaadási összegzés:\n${actions.map((a) => `• ${a}`).join("\n")}`
      : "Visszaadási összegzés: nem történt rögzített művelet.");
}
export function rateLimitDecision(opts: { robotsAllowed?: boolean; retryAfterSec?: number; requestsLastMinute?: number; limitPerMinute?: number }):
    { allowed: boolean; text: string } {
  if (opts.robotsAllowed === false)
    return { allowed: false, text: "A robots.txt tiltja: nem kérdezzük le, és ezt őszintén jelezzük találgatás helyett." };
  if (opts.retryAfterSec && opts.retryAfterSec > 0)
    return { allowed: false, text: `Rate limit: ${opts.retryAfterSec} mp várakozás kötelező (Retry-After).` };
  if ((opts.requestsLastMinute ?? 0) >= (opts.limitPerMinute ?? 20))
    return { allowed: false, text: "Elértük a saját lekérdezési korlátot erre a percre." };
  return { allowed: true, text: "Lekérdezés a korlátokon belül." };
}
export function savedSearchesText(list: { query: string; savedAt: string }[]): string {
  return list.length
    ? list.map((s) => `• ${s.query} (mentve: ${s.savedAt}) — újrafuttatás friss dátummal`).join("\n")
    : "Nincs mentett keresés.";
}
export function groupBrowserTabs(tabs: { title: string; group?: string }[]): string {
  const by = new Map<string, string[]>();
  for (const t of tabs) by.set(t.group ?? "csoport nélkül",
    [...(by.get(t.group ?? "csoport nélkül") ?? []), t.title]);
  return [...by.entries()].map(([g, ts]) => `${g}: ${ts.join(", ")}`).join("\n") ||
    "Nincs nyitott fül.";
}

// --- 261-280 Memoria/tudas --------------------------------------------------
export interface MemoryC {
  id?: string; text: string; source?: string; at?: string;
  confidence?: number; tags?: string[]; private?: boolean; expiresAt?: string;
  entity?: string;
}
export function memoryProvenance(m: MemoryC): string {
  const conf = m.confidence === undefined ? "ismeretlen bizalom"
    : m.confidence >= 0.85 ? "biztos" : m.confidence >= 0.55 ? "valószínű" : "bizonytalan";
  return `${m.text} [forrás: ${m.source ?? "ismeretlen"}, dátum: ${m.at ?? "ismeretlen"}, bizalom: ${conf}${m.private ? ", privát" : ""}]`;
}
export function staleMemories(memories: MemoryC[], today: string): MemoryC[] {
  return memories.filter((m) => m.expiresAt !== undefined && m.expiresAt < today);
}
export function findDuplicateMemories(memories: MemoryC[], threshold = 0.75):
    { a: MemoryC; b: MemoryC; similarity: number; text: string }[] {
  const out: { a: MemoryC; b: MemoryC; similarity: number; text: string }[] = [];
  for (let i = 0; i < memories.length; i++)
    for (let j = i + 1; j < memories.length; j++) {
      const sim = jaccard(memories[i]!.text, memories[j]!.text);
      if (sim >= threshold) out.push({ a: memories[i]!, b: memories[j]!, similarity: sim,
        text: `Összevonási javaslat (${Math.round(sim * 100)}% hasonlóság), csak jóváhagyással, nem automatikusan.` });
    }
  return out.sort((x, y) => y.similarity - x.similarity);
}
export function memorySummaryCandidates(memories: MemoryC[], today: string):
    { memory: MemoryC; reason: string }[] {
  const out: { memory: MemoryC; reason: string }[] = [];
  for (const m of memories) {
    if (m.expiresAt && m.expiresAt < today)
      out.push({ memory: m, reason: `elavult (lejárt: ${m.expiresAt}), felülvizsgálat kell` });
    else if ((m.confidence ?? 1) < 0.55)
      out.push({ memory: m, reason: "bizonytalan, megerősítés kérhető" });
    else if (m.text.length > 400)
      out.push({ memory: m, reason: "hosszú emlék, összefoglaló jelölt" });
  }
  return out;
}
export function detectContradictions(memories: MemoryC[]):
    { a: MemoryC; b: MemoryC; reason: string }[] {
  const out: { a: MemoryC; b: MemoryC; reason: string }[] = [];
  const negation = /\b(nem|nincs|soha|tilos)\b/;
  for (let i = 0; i < memories.length; i++)
    for (let j = i + 1; j < memories.length; j++) {
      const a = memories[i]!, b = memories[j]!;
      if (jaccard(a.text, b.text) < 0.45) continue;
      const na = negation.test(foldHu(a.text)), nb = negation.test(foldHu(b.text));
      const numsA = a.text.match(/\d[\d ]*/g) ?? [], numsB = b.text.match(/\d[\d ]*/g) ?? [];
      if (na !== nb) out.push({ a, b, reason: "tagadás eltér a két emlékben; döntés kell, csendes felülírás nincs" });
      else if (numsA.length && numsB.length && numsA.join() !== numsB.join())
        out.push({ a, b, reason: `számérték eltér (${numsA.join(",")} vs ${numsB.join(",")}); döntés kell` });
    }
  return out;
}
export function entityPages(memories: MemoryC[]): Record<string, MemoryC[]> {
  const out: Record<string, MemoryC[]> = {};
  for (const m of memories) {
    const key = m.entity?.trim() || "besorolatlan";
    out[key] = [...(out[key] ?? []), m];
  }
  return out;
}
export function typoSuggestions(word: string, vocabulary: string[], maxDist = 2): string[] {
  const w = foldHu(word);
  return vocabulary.filter((v) => {
    const d = levenshtein(w, foldHu(v));
    return d > 0 && d <= maxDist;
  }).sort((a, b) => levenshtein(w, foldHu(a)) - levenshtein(w, foldHu(b))).slice(0, 5);
}
export function explainMemoryHit(memory: MemoryC, query: string,
    synonyms: Record<string, string[]> = {}): string {
  const hay = foldHu(memory.text);
  const matched: string[] = [];
  for (const t of tokensHu(query)) {
    if (hay.includes(t)) matched.push(t);
    for (const syn of synonyms[t] ?? [])
      if (hay.includes(foldHu(syn))) matched.push(`${t}→${syn} (szinonima)`);
  }
  return matched.length
    ? `Találat oka: ${matched.join(", ")}. ${memoryProvenance(memory)}`
    : `Nincs közvetlen egyezés. ${memoryProvenance(memory)}`;
}
export function filterByTag(memories: MemoryC[], tag: string): MemoryC[] {
  return memories.filter((m) => (m.tags ?? []).some((t) => foldHu(t) === foldHu(tag)));
}
export function exportableMemories(memories: MemoryC[]): MemoryC[] {
  return memories.filter((m) => !m.private);
}
export function dailyMemoryProposals(memories: MemoryC[]): string {
  if (!memories.length) return "Nincs jóváhagyásra váró emlék ma.";
  return "Jóváhagyásra váró emlékek (egyenként elutasíthatók):\n" +
    memories.map((m, i) => `${i + 1}. ${memoryProvenance(m)}`).join("\n");
}
export function unifiedSearch(query: string, input: {
    messages?: ChatMessageC[]; files?: FileMetaC[]; memories?: MemoryC[] } = {}): string {
  const chat = searchConversation(input.messages ?? [], query, { limit: 5 });
  const files = filterFiles(input.files ?? [], { contentQuery: query }).slice(0, 5);
  const mems = (input.memories ?? []).filter((m) =>
    tokensHu(query).some((t) => foldHu(m.text).includes(t))).slice(0, 5);
  const lines = [`Egységes keresés: „${query}”`];
  lines.push(`Beszélgetés (${chat.length}):`, ...chat.map((h) => `  • ${h.snippet}`));
  lines.push(`Fájlok (${files.length}):`, ...files.map((f) => `  • ${f.name}`));
  lines.push(`Memória (${mems.length}):`, ...mems.map((m) => `  • ${memoryProvenance(m)}`));
  return lines.join("\n");
}
export function citationJump(m: MemoryC): string {
  return m.id ? `Ugrás az eredetire: #${m.id} (${m.source ?? "forrás ismeretlen"}, ${m.at ?? "dátum ismeretlen"})`
    : "Nincs eredeti azonosító ehhez az emlékhez; ugrást nem találgatunk.";
}
export function indexScheduleDecision(hour: number, cpuLoadPct: number):
    { run: boolean; text: string } {
  if (cpuLoadPct > 70) return { run: false, text: "Magas Pi-terhelés: indexelés elhalasztva (2 GB RAM korlát)." };
  if (hour >= 1 && hour < 6) return { run: true, text: "Éjszakai, terhelésmentes ablak: indexelés futhat, állapotjelzéssel." };
  return { run: false, text: "Indexelés éjszakai ablakra ütemezve, nappal nem terheljük a Pi-t." };
}

// --- 281-300 Mobil/PWA/hozzaferhetoseg --------------------------------------
export function pwaManifest(opts: { name?: string; shortName?: string;
    themeColor?: string; backgroundColor?: string } = {}): Record<string, unknown> {
  return {
    name: opts.name ?? "NovaSwarm", short_name: opts.shortName ?? "NovaSwarm",
    start_url: "/", scope: "/", display: "standalone", orientation: "portrait",
    lang: "hu", theme_color: opts.themeColor ?? "#111827",
    background_color: opts.backgroundColor ?? "#111827",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Hangjegyzet", url: "/?action=voice" },
      { name: "Állapotsáv", url: "/?action=status" },
      { name: "Keresés", url: "/?action=search" },
    ],
  };
}
export function pwaManifestJson(opts: Parameters<typeof pwaManifest>[0] = {}): string {
  return JSON.stringify(pwaManifest(opts), null, 2);
}
export function serviceWorkerSource(cacheName = "novaswarm-v1",
    assets: string[] = ["/", "/index.html"]): string {
  return [
    `const CACHE = ${JSON.stringify(cacheName)};`,
    `const ASSETS = ${JSON.stringify(assets)};`,
    `self.addEventListener("install", (e) => {`,
    `  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));`,
    `  self.skipWaiting();`,
    `});`,
    `self.addEventListener("activate", (e) => {`,
    `  e.waitUntil(caches.keys().then((keys) => Promise.all(`,
    `    keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));`,
    `  self.clients.claim();`,
    `});`,
    `self.addEventListener("fetch", (e) => {`,
    `  const url = new URL(e.request.url);`,
    `  if (e.request.method !== "GET") return; // kuldés csak online, sorba allitva`,
    `  if (url.pathname.startsWith("/api/")) { // network-first, offline jelolessel`,
    `    e.respondWith(fetch(e.request).catch(() => new Response(`,
    `      JSON.stringify({ offline: true }),`,
    `      { headers: { "Content-Type": "application/json" } })));`,
    `    return;`,
    `  }`,
    `  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));`,
    `});`,
  ].join("\n");
}
export function adaptivePollingMs(opts: { visible?: boolean; batteryPct?: number; online?: boolean } = {}): number {
  if (opts.online === false) return 60_000;
  if (!opts.visible) return 30_000;
  if ((opts.batteryPct ?? 100) < 20) return 15_000;
  return 3_000;
}
export function lowBandwidthDecision(opts: { effectiveType?: string; saveData?: boolean } = {}):
    { low: boolean; text: string } {
  const low = !!opts.saveData || /2g|slow/.test(opts.effectiveType ?? "");
  return { low, text: low
    ? "Alacsony sávszélességű mód: képek és előnézetek kihagyva, szöveg előtérben."
    : "Normál mód: előnézetek betölthetők." };
}
export function bugReportRedaction(text: string): string {
  return String(text)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/(\+36|06)[\s-]?\d{1,2}[\s-]?\d{3}[\s-]?\d{3,4}/g, "[telefon]")
    .replace(/(token|secret|password|jelszo|jelszó|api[_-]?key)\s*[:=]\s*\S+/gi, "$1=[rejtve]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[hosszú azonosító rejtve]");
}
export function whatsNewCard(version: string, changes: string[], limits: string[] = []): string {
  return [`Mi változott — ${version}:`,
    ...changes.map((c) => `• ${c}`),
    ...(limits.length ? ["Ismert korlátok:", ...limits.map((l) => `• ${l}`)] : []),
  ].join("\n");
}
export interface SettingHelpC { key: string; label: string; description: string }
export const SETTINGS_C: SettingHelpC[] = [
  { key: "theme", label: "Téma", description: "Sötét/világos megjelenés eszközönként mentve." },
  { key: "font", label: "Betűméret", description: "12-24 px, 200%-os nagyításnál is törés nélkül." },
  { key: "quiet", label: "Csendes időszak", description: "Éjszakai némítás kivétellistával; kritikus jelzés átmegy." },
  { key: "tts", label: "Felolvasás", description: "Sebesség és hang; helyi TTS minősége Pi-korlátos." },
  { key: "push", label: "Push értesítés", description: "Kategóriánként kapcsolható; bekötése prepared-gated." },
  { key: "lowband", label: "Alacsony sávszélesség", description: "Képek/előnézetek kihagyása gyenge kapcsolaton." },
];
export function searchSettings(query = ""): SettingHelpC[] {
  const q = foldHu(query);
  if (!q) return [...SETTINGS_C];
  return SETTINGS_C.filter((s) => foldHu(`${s.key} ${s.label} ${s.description}`).includes(q));
}
export const ACCESSIBILITY_CHECKLIST_C = [
  "Minden vezérlő elérhető billentyűzettel, látható fókuszjelöléssel",
  "ARIA-címkék és logikus fókuszsorrend mind a 11 nyelven",
  "200%-os zoom és nagy betű mellett sincs törés/vízszintes görgetés",
  "Kontraszt legalább 4.5:1 szövegre, sötét és világos témában is",
  "Érintési célpont legalább 44x44 px, egykezes alsó navigáció",
  "Képernyőolvasóval végigpróbált fő folyamatok, eredmény rögzítve",
  "Offline állapot egyértelműen jelölve, küldés csak online",
];
export function accessibilityChecklistText(done: boolean[] = []): string {
  return ACCESSIBILITY_CHECKLIST_C.map((item, i) =>
    `${done[i] ? "✅" : "⬜"} ${item}`).join("\n") +
    "\nA lista kész; a tényleges felületi ellenőrzés kiadáskor kézi lépés.";
}

// --- Magyar parancskezelő ----------------------------------------------------
export interface Round500cContext {
  messages?: ChatMessageC[]; files?: FileMetaC[]; memories?: MemoryC[];
  notifications?: NotificationC[]; sources?: SourceC[];
  model?: string; task?: string; costUsd?: number; dailyLimitUsd?: number;
  tokensIn?: number; tokensOut?: number; queue?: number; online?: boolean;
  hour?: number; quietStart?: number; quietEnd?: number; today?: string;
}
const GATED_COMMANDS: [RegExp, string][] = [
  [/qr.*parosit|parosit.*qr/, "QR-kódos párosítás: prepared-gated, auth-bekötés és rövid életű kódkezelés kell hozzá; jelszót chatben nem kérünk."],
  [/push.*(bekapcsol|ertesit)|ertesit.*push/, "Kategóriánkénti push: prepared-gated, böngésző push-subscription és szerverkulcs bekötése kell hozzá."],
  [/vendegnezet|vendégnézet|profil.*elkulonit/, "Vendégnézet/profil-elkülönítés: prepared-gated, auth- és jogosultság-bekötés kell hozzá."],
  [/forditsd(?! meg)|forditas|translate/, "Üzenetfordítás: prepared-gated, fordító provider bekötése kell; az eredeti mindig elérhető marad."],
  [/kepjelol|rajzolj.*kep|jelold.*kep/, "Képjelölés: prepared-gated, felületi rajzoló bekötése kell hozzá."],
  [/exif.*(torol|eltavolit|töröl)/, "EXIF-törlés: a terv kész (exifStripPlan), a tényleges képfeldolgozás prepared-gated; eredeti fájl érintetlen marad."],
  [/arfigyel|keszletfigyel|árfigyel/, "Ár-/készletfigyelés: prepared-gated, csak jóváhagyott oldalakon, ritka lekérdezéssel mehet."],
  [/felejtsd el|torold.*memoria|töröld.*memória/, "Valódi „felejtsd el”: prepared-gated, minden másolat és index törlése naplózott visszaigazolással kell; részleges törlést nem állítunk késznek."],
];

export function handleRound500c(text: string, ctx: Round500cContext = {}): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const t = foldHu(raw);

  for (const [re, msg] of GATED_COMMANDS) if (re.test(t)) return msg;

  if (/jelszomezo|jelszómező/.test(t))
    return passwordFieldDecision([{ type: "password" }]).text;
  if (/^(allapotsav|mennyi a koltseg|koltseg.*modell|modell.*koltseg)/.test(t) ||
      t === "allapotsav")
    return statusBarText(ctx);
  if (/javaslat.*201|201.*300|500 javaslat.*(c|3)/.test(t))
    return proposalsCSummary();
  if (/parancspaletta|parancs.*sugo|parancs.*segitseg|milyen parancsok/.test(t)) {
    const q = raw.replace(/.*?(parancspaletta|parancs\s*súgó|parancs\s*segítség)\s*:?\s*/i, "");
    const found = searchCommandHelp(q === raw ? "" : q);
    return found.length
      ? found.map((c) => `• ${c.command} — ${c.description} (pl. „${c.example}”)`).join("\n")
      : "Nincs ilyen parancs a palettában.";
  }
  const chatSearch = raw.match(/beszélgetésben keresd\s*:?\s*(.+)$/i) ??
    raw.match(/keresés a beszélgetésben\s*:?\s*(.+)$/i);
  if (chatSearch) {
    if (!ctx.messages?.length)
      return "Nincs betöltött beszélgetés-előzmény a kereséshez (kontextus nélkül nem találgatunk).";
    const hits = searchConversation(ctx.messages, chatSearch[1]!);
    return hits.length
      ? hits.map((h) => `#${h.index} ${h.message.sender ?? "?"}: ${h.snippet}`).join("\n")
      : `Nincs találat erre: „${chatSearch[1]}”.`;
  }
  const linkM = raw.match(/https?:\/\/\S+/);
  if (linkM && /link|biztonsag|biztonság|kattint|phishing|csalo|csaló/.test(t)) {
    const a = assessLink(linkM[0]);
    const icon = a.level === "danger" ? "🛑" : a.level === "caution" ? "⚠️" : "✅";
    return `${icon} Linkellenőrzés (${a.host}, kockázat: ${a.score}/100):\n` +
      a.reasons.map((r) => `• ${r}`).join("\n");
  }
  if (/forraskartya|forráskártya|ketforras|kétforrás/.test(t)) {
    if (!ctx.sources?.length)
      return "Nincs forrás a kontextusban: forráskártyát és kétforrásos jelölést csak valós forráslistából készítünk.";
    return formatSourceCards(ctx.sources);
  }
  if (/csendes idoszak|csendes időszak|ertesites.*kotege|értesítés.*kötege/.test(t)) {
    const hour = ctx.hour ?? new Date().getHours();
    if (ctx.notifications?.length) {
      const batched = ctx.notifications.filter((n) =>
        notificationDecision(n, { hour, quietStart: ctx.quietStart, quietEnd: ctx.quietEnd }).action === "batch");
      const delivered = ctx.notifications.length - batched.length;
      return `${batchNotifications(batched)}\nAzonnal mehet: ${delivered} értesítés.`;
    }
    return inQuietHours(hour, ctx.quietStart ?? 22, ctx.quietEnd ?? 7)
      ? `Most csendes időszak van (${hour} óra): a nem kritikus értesítéseket kötegeljük, a kritikus átmegy.`
      : `Most nincs csendes időszak (${hour} óra): az értesítések azonnal mehetnek.`;
  }
  if (/fajl.*duplik|duplik.*fajl|fájl.*duplik/.test(t)) {
    if (!ctx.files?.length) return "Nincs fájllista a kontextusban a duplikátum-ellenőrzéshez.";
    const dups = findDuplicateFiles(ctx.files);
    return dups.length
      ? dups.map((d) => `• ${d.files.map((f) => f.name).join(" = ")} (${d.basis})`).join("\n")
      : "Nincs duplikátum a fájllistában.";
  }
  if (/memoria.*duplik|duplik.*memoria|memória.*duplik/.test(t)) {
    if (!ctx.memories?.length) return "Nincs memórialista a kontextusban.";
    const dups = findDuplicateMemories(ctx.memories);
    const contra = detectContradictions(ctx.memories);
    const lines = dups.length
      ? dups.map((d) => `• „${d.a.text}” ≈ „${d.b.text}” — ${d.text}`)
      : ["Nincs duplikált emlék."];
    if (contra.length) lines.push(...contra.map((c) => `⚠️ Ellentmondás: ${c.reason}`));
    return lines.join("\n");
  }
  if (/pwa manifest|manifest.*pwa|telepitheto.*manifest/.test(t)) return pwaManifestJson();
  if (/service worker/.test(t)) return serviceWorkerSource();
  const ocrM = raw.match(/ocr tisztítás\s*:?\s*([\s\S]+)$/i) ??
    raw.match(/számla mezők\s*:?\s*([\s\S]+)$/i);
  if (ocrM) {
    const cleaned = cleanOcrText(ocrM[1]!);
    const inv = extractInvoiceFields(ocrM[1]!);
    return `Tisztított szöveg:\n${cleaned}\n\nSzámlamezők (ellenőrzés előtt nem rögzítjük): ` +
      `szolgáltató: ${inv.issuer ?? "?"}, számlaszám: ${inv.invoiceNumber ?? "?"}, ` +
      `összeg: ${inv.totalFt !== null ? formatFt(inv.totalFt) : "?"}, határidő: ${inv.dueDate ?? "?"}.`;
  }
  if (/beallitas.*kereso|beállítás.*kereső|beallitas.*magyarazat/.test(t)) {
    const q = raw.replace(/.*?(beállítás\s*kereső|beallitas\s*kereso)\s*:?\s*/i, "");
    const found = searchSettings(q === raw ? "" : q);
    return found.length
      ? found.map((s) => `• ${s.label}: ${s.description}`).join("\n")
      : "Nincs ilyen beállítás.";
  }
  if (/hozzaferhetosegi|hozzáférhetőségi/.test(t)) return accessibilityChecklistText();
  if (/billentyuparancs|billentyűparancs/.test(t))
    return KEYBOARD_SHORTCUTS_C.map((k) => `• ${k.keys} — ${k.action}`).join("\n");
  if (/egyseges kereses|egységes keresés/.test(t)) {
    const q = raw.replace(/.*?(egységes keresés|egyseges kereses)\s*:?\s*/i, "");
    return unifiedSearch(q === raw ? "" : q, ctx);
  }
  return null;
}
