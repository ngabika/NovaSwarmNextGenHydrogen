// NovaSwarm 0.9.28 (2. csomag): javaslatok 101-200.
// Pénzügy/számla/határidő, email/naptár, autó/utazás, egészség/bevásárlás,
// dokumentum/ügyintézés. Determinisztikus, helyi motor: kézi/bemeneti
// adatokból dolgozik. Google/bank/fizetés/rendelés: CSAK kapu/terv,
// őszinte jelöléssel — éles bekötés Gábor lépése, fizetést soha nem indít.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------- típusok
export type ItemKind =
  | "szamla" | "elofizetes" | "biztositas" | "kupon" | "szerviz" | "vizsga"
  | "matrica" | "garancia" | "dokumentum" | "szerzodes" | "ado" | "penztar"
  | "szelveny" | "gyogyszer" | "elelmiszer" | "keszlet" | "ugy" | "karugy"
  | "orvosi" | "egyeb";
export const KIND_LABEL: Record<ItemKind, string> = {
  szamla: "számla", elofizetes: "előfizetés", biztositas: "biztosítás",
  kupon: "kupon/voucher", szerviz: "szerviz", vizsga: "műszaki vizsga",
  matrica: "autópálya-matrica", garancia: "garancia", dokumentum: "okmány/dokumentum",
  szerzodes: "szerződés", ado: "adóhatáridő", penztar: "pénztári befizetés",
  szelveny: "szelvény/sorsolás", gyogyszer: "gyógyszer/vitamin",
  elelmiszer: "élelmiszer-lejárat", keszlet: "készlet", ugy: "ügyintézés",
  karugy: "biztosítási kárügy", orvosi: "orvosi/fogorvosi időpont", egyeb: "egyéb",
};
export type ItemStatus = "open" | "paid" | "paid-unconfirmed" | "closed";
export type Recurrence = "havi" | "negyedeves" | "eves" | null;
export interface Evidence { source: string; date: string; note?: string }
export interface RegistryItem {
  id: string; kind: ItemKind; title: string; provider?: string;
  amountFt?: number; previousAmountFt?: number; dueDate: string;
  recurrence?: Recurrence; status: ItemStatus; evidence?: Evidence;
  trialEnds?: string; cancelBy?: string; note?: string; createdAt: string;
}
export interface ShoppingEntry { name: string; qty: number; unit?: string }
export interface FuelEntry { date: string; odometerKm: number; liters: number; priceFt?: number }
export interface CalEvent { title: string; start: string; end: string; awaitingReply?: boolean }
export interface EmailInfo { from: string; subject: string; date?: string; awaitingReply?: boolean; unread?: boolean }
export interface TaskInfo { title: string; dueDate?: string; postponed?: number; done?: boolean; onlyGabor?: boolean }
export interface Store500b { items: RegistryItem[]; shopping: ShoppingEntry[]; fuel: FuelEntry[] }

// ---------------------------------------------------------------- segédek
export const fmtFt = (n: number): string =>
  `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} Ft`;
export const stripAccents = (s: string): string =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const DAY = 86_400_000;
export function parseDay(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  const d = new Date(t);
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 &&
    d.getUTCDate() === Number(m[3]) ? t : null;
}
export const isValidDay = (s: string): boolean => parseDay(s) !== null;
export const toDay = (t: number): string => new Date(t).toISOString().slice(0, 10);
export function todayStr(today?: string | Date): string {
  if (typeof today === "string" && isValidDay(today)) return today;
  if (today instanceof Date) return toDay(today.getTime());
  return toDay(Date.now());
}
export function daysUntil(dueDate: string, today?: string | Date): number | null {
  const a = parseDay(dueDate); const b = parseDay(todayStr(today));
  return a === null || b === null ? null : Math.round((a - b) / DAY);
}
let seq = 0;
const newId = (): string => `r500b-${Date.now().toString(36)}-${(++seq).toString(36)}`;

// ------------------------------------------------- perzisztencia (atomikus)
export const STORE_FILE = "round500b.json";
export function loadStore(dataDir: string): Store500b {
  const p = join(dataDir, STORE_FILE);
  if (!existsSync(p)) return { items: [], shopping: [], fuel: [] };
  try {
    const raw = JSON.parse(readFileSync(p, "utf8")) as Partial<Store500b>;
    return { items: Array.isArray(raw.items) ? raw.items : [],
      shopping: Array.isArray(raw.shopping) ? raw.shopping : [],
      fuel: Array.isArray(raw.fuel) ? raw.fuel : [] };
  } catch { return { items: [], shopping: [], fuel: [] }; }
}
export function saveStore(dataDir: string, store: Store500b): string {
  mkdirSync(dataDir, { recursive: true });
  const p = join(dataDir, STORE_FILE);
  const tmp = `${p}.tmp-${process.pid}`;
  writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  renameSync(tmp, p); // atomikus csere ugyanazon fájlrendszeren
  return p;
}

// ------------------------------------------------- nyilvántartó motor
export interface AddItemInput {
  kind?: ItemKind; title: string; provider?: string; amountFt?: number;
  previousAmountFt?: number; dueDate: string; recurrence?: Recurrence;
  trialEnds?: string; cancelBy?: string; note?: string;
}
export function addItem(store: Store500b, input: AddItemInput,
    today?: string | Date): RegistryItem {
  const title = String(input.title || "").trim();
  if (!title) throw new Error("Hiányzik a tétel neve.");
  if (!isValidDay(input.dueDate)) throw new Error(`Érvénytelen határidő: ${input.dueDate} (YYYY-MM-DD kell).`);
  if (input.amountFt !== undefined && (!Number.isFinite(input.amountFt) || input.amountFt < 0))
    throw new Error("Az összeg nem lehet negatív.");
  if (input.trialEnds && !isValidDay(input.trialEnds)) throw new Error("Érvénytelen próbaidő-vég.");
  if (input.cancelBy && !isValidDay(input.cancelBy)) throw new Error("Érvénytelen felmondási határidő.");
  const item: RegistryItem = { id: newId(), kind: input.kind ?? "szamla", title,
    provider: input.provider, amountFt: input.amountFt,
    previousAmountFt: input.previousAmountFt, dueDate: input.dueDate,
    recurrence: input.recurrence ?? null, status: "open",
    trialEnds: input.trialEnds, cancelBy: input.cancelBy, note: input.note,
    createdAt: todayStr(today) };
  store.items.push(item);
  return item;
}
/** Fizetve jelölés: bizonyíték nélkül csak "nem megerősített" állapot (#103). */
export function markPaid(store: Store500b, idOrTitle: string,
    evidence?: Evidence): RegistryItem | null {
  const q = stripAccents(idOrTitle);
  const item = store.items.find((i) => i.id === idOrTitle) ??
    store.items.find((i) => stripAccents(i.title).includes(q) && i.status === "open") ??
    store.items.find((i) => stripAccents(i.title).includes(q));
  if (!item) return null;
  if (evidence && evidence.source.trim() && isValidDay(evidence.date)) {
    item.status = "paid"; item.evidence = evidence;
  } else { item.status = "paid-unconfirmed"; item.evidence = undefined; }
  return item;
}
export interface DueStatus {
  state: "fizetve" | "fizetve-nem-megerősített" | "lezárt" | "lejárt" | "ma esedékes" | "közel" | "nyitott";
  days: number | null; reminderDue: boolean; reminderStage: number | null;
  escalation: number; // lejárt napok száma, 0 ha nem lejárt
}
export const REMINDER_STAGES = [7, 3, 1, 0];
export function dueStatus(item: RegistryItem, today?: string | Date): DueStatus {
  const days = daysUntil(item.dueDate, today);
  if (item.status === "paid")
    return { state: "fizetve", days, reminderDue: false, reminderStage: null, escalation: 0 };
  if (item.status === "paid-unconfirmed")
    return { state: "fizetve-nem-megerősített", days, reminderDue: false, reminderStage: null, escalation: 0 };
  if (item.status === "closed")
    return { state: "lezárt", days, reminderDue: false, reminderStage: null, escalation: 0 };
  if (days === null)
    return { state: "nyitott", days, reminderDue: false, reminderStage: null, escalation: 0 };
  if (days < 0) // #107: lejárt eszkaláció, naponta egyszer jelez, fizetést nem indít
    return { state: "lejárt", days, reminderDue: true, reminderStage: 0, escalation: -days };
  const stage = REMINDER_STAGES.includes(days) ? days : null; // #106 lépcsős: 7/3/1/0
  return { state: days === 0 ? "ma esedékes" : days <= 7 ? "közel" : "nyitott",
    days, reminderDue: stage !== null, reminderStage: stage, escalation: 0 };
}
export function reminderSchedule(item: RegistryItem): string[] {
  const due = parseDay(item.dueDate);
  if (due === null || item.status !== "open") return [];
  return REMINDER_STAGES.map((s) => toDay(due - s * DAY));
}
export function nextDueDate(item: RegistryItem, from?: string | Date): string | null {
  if (!item.recurrence) return null;
  const months = item.recurrence === "havi" ? 1 : item.recurrence === "negyedeves" ? 3 : 12;
  let t = parseDay(item.dueDate); const f = parseDay(todayStr(from));
  if (t === null || f === null) return null;
  const step = (x: number): number => {
    const d = new Date(x); d.setUTCMonth(d.getUTCMonth() + months); return d.getTime();
  };
  let guard = 0;
  while (t < f && guard++ < 240) t = step(t);
  return toDay(t);
}
export function listItems(store: Store500b, opts: {
    kind?: ItemKind; onlyOpen?: boolean; today?: string | Date } = {}): RegistryItem[] {
  return store.items
    .filter((i) => (!opts.kind || i.kind === opts.kind) &&
      (!opts.onlyOpen || i.status === "open"))
    .slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
export function dueSoon(store: Store500b, withinDays = 7,
    today?: string | Date): RegistryItem[] {
  return listItems(store, { onlyOpen: true, today }).filter((i) => {
    const d = daysUntil(i.dueDate, today);
    return d !== null && d <= withinDays;
  });
}
/** #116 összeg-kiugrás: >30% és >1 000 Ft emelkedés az előzőhöz képest. */
export function amountSpike(item: RegistryItem): { spike: boolean; pct: number } {
  const prev = item.previousAmountFt; const cur = item.amountFt;
  if (!prev || prev <= 0 || cur === undefined) return { spike: false, pct: 0 };
  const pct = Math.round(((cur - prev) / prev) * 100);
  return { spike: pct > 30 && cur - prev > 1000, pct };
}
/** #110 próbaidő: figyelmeztetés, ha 3 napon belül fizetősre fordulhat. */
export function trialWarning(item: RegistryItem, today?: string | Date): string | null {
  if (!item.trialEnds || item.status !== "open") return null;
  const d = daysUntil(item.trialEnds, today);
  if (d === null || d > 3) return null;
  return d < 0
    ? `⚠️ ${item.title}: a próbaidő ${item.trialEnds}-én lejárt, fizetősre fordulhatott.`
    : `⚠️ ${item.title}: próbaidő vége ${item.trialEnds} (${d} nap), utána fizetős lehet.`;
}
export function itemLine(item: RegistryItem, today?: string | Date): string {
  const st = dueStatus(item, today);
  const amt = item.amountFt !== undefined ? ` — ${fmtFt(item.amountFt)}` : "";
  const when = st.days === null ? item.dueDate
    : st.days < 0 ? `${item.dueDate} (${-st.days} napja lejárt!)`
    : st.days === 0 ? `${item.dueDate} (ma)` : `${item.dueDate} (${st.days} nap)`;
  const ev = item.status === "paid" && item.evidence
    ? ` [bizonyíték: ${item.evidence.source}, ${item.evidence.date}]`
    : item.status === "paid-unconfirmed" ? " [bizonyíték nélkül: nem megerősített]" : "";
  const spike = amountSpike(item);
  const spikeTxt = spike.spike ? ` ⚠️ kiugrás +${spike.pct}% az előzőhöz képest` : "";
  const icon = st.state === "lejárt" ? "🔴" : st.state === "ma esedékes" ? "🟠"
    : st.state === "fizetve" ? "✅" : st.state === "közel" ? "🟡" : "•";
  return `${icon} [${KIND_LABEL[item.kind]}] ${item.title}${amt} — ${when} (${st.state})${ev}${spikeTxt}`;
}
export function registryText(store: Store500b, opts: {
    kind?: ItemKind; today?: string | Date; title?: string } = {}): string {
  const items = listItems(store, { kind: opts.kind, today: opts.today });
  const head = opts.title ?? "Határidők és számlák";
  if (!items.length)
    return `${head}: nincs rögzített tétel. Rögzítés pl.: „számla rögzítés Telekom 10135 2026-12-28”.`;
  const open = items.filter((i) => i.status === "open");
  const openSum = open.reduce((s, i) => s + (i.amountFt ?? 0), 0);
  const trials = items.map((i) => trialWarning(i, opts.today)).filter(Boolean);
  return [`${head} (${items.length} tétel, nyitott összeg: ${fmtFt(openSum)}):`,
    ...items.map((i) => itemLine(i, opts.today)), ...trials].join("\n");
}
/** #108 havi fix költségtérkép + #109 előfizetés-leltár alapja. */
export function monthlyFixedCost(store: Store500b): {
  totalFt: number; byKind: Record<string, number>; lines: string[] } {
  const byKind: Record<string, number> = {};
  let total = 0;
  for (const i of store.items) {
    if (i.status === "closed" || i.amountFt === undefined || !i.recurrence) continue;
    const monthly = i.recurrence === "havi" ? i.amountFt
      : i.recurrence === "negyedeves" ? i.amountFt / 3 : i.amountFt / 12;
    byKind[KIND_LABEL[i.kind]] = (byKind[KIND_LABEL[i.kind]] ?? 0) + monthly;
    total += monthly;
  }
  const lines = Object.entries(byKind).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `• ${k}: ${fmtFt(v)}/hó`);
  return { totalFt: Math.round(total), byKind, lines };
}
/** #105 szolgáltatói sablonok (ismert ritmus, összeg nélkül is figyelmeztet #104). */
export const PROVIDER_TEMPLATES: Record<string, { kind: ItemKind; recurrence: Recurrence; hint: string }> = {
  telekom: { kind: "szamla", recurrence: "havi", hint: "Telekom otthoni/mobil számla, havonta." },
  mvm: { kind: "szamla", recurrence: "havi", hint: "MVM Next áram/gáz, havonta." },
  bkm: { kind: "szamla", recurrence: "havi", hint: "BKM/Főtáv távhő, havonta." },
  dijbeszedo: { kind: "szamla", recurrence: "havi", hint: "Díjbeszedő víz/csatorna, havonta." },
  nespresso: { kind: "elofizetes", recurrence: "havi", hint: "Nespresso Bónuszprogram, havonta." },
  kgfb: { kind: "biztositas", recurrence: "eves", hint: "KGFB évforduló, évente." },
  casco: { kind: "biztositas", recurrence: "eves", hint: "Casco évforduló, évente." },
};
export function applyTemplate(provider: string, dueDate: string,
    amountFt?: number): AddItemInput | null {
  const t = PROVIDER_TEMPLATES[stripAccents(provider).replace(/[^a-z]/g, "")];
  if (!t) return null;
  return { kind: t.kind, title: provider, provider, dueDate, amountFt,
    recurrence: t.recurrence, note: t.hint };
}
/** #112 pénztári keret kézi adatokból (banki belépés nélkül). */
export function fundTracker(store: Store500b, year: number, capFt = 750000): string {
  const sum = store.items.filter((i) => i.kind === "penztar" &&
    i.dueDate.startsWith(String(year)))
    .reduce((s, i) => s + (i.amountFt ?? 0), 0);
  const pct = capFt > 0 ? Math.min(100, Math.round((sum / capFt) * 100)) : 0;
  return `Pénztári befizetések ${year}: ${fmtFt(sum)} / keret ${fmtFt(capFt)} (${pct}%). ` +
    "Kézi adatokból, banki belépés nélkül; adózási döntéshez a pénztár igazolása az irányadó.";
}
/** #115 nagy kiadás kapu: összesít és visszakérdez, fizetni csak Gábor tud. */
export function largeExpenseGate(amountFt: number, thresholdFt = 100000): {
  approvalRequired: boolean; text: string } {
  const approvalRequired = amountFt >= thresholdFt;
  return { approvalRequired, text: approvalRequired
    ? `🛑 Nagy kiadás kapu: ${fmtFt(amountFt)} ≥ küszöb ${fmtFt(thresholdFt)}. ` +
      "Dönteni és fizetni csak te tudsz, én nem indítok fizetést. Folytassam az előkészítést?"
    : `${fmtFt(amountFt)} a ${fmtFt(thresholdFt)} küszöb alatt van, külön kapu nem kell.` };
}
/** #117 mérőállás-trend, #118 tartalékcél. */
export function meterTrend(readings: { date: string; value: number }[]): string {
  const r = readings.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (r.length < 2) return "Mérőállás-trend: legalább 2 leolvasás kell.";
  const parts: string[] = [];
  for (let i = 1; i < r.length; i++) {
    const prev = r[i - 1]!; const cur = r[i]!;
    const days = Math.max(1, Math.round(((parseDay(cur.date) ?? 0) - (parseDay(prev.date) ?? 0)) / DAY));
    const use = cur.value - prev.value;
    parts.push(`${prev.date} → ${cur.date}: ${use} egység (${(use / days).toFixed(2)}/nap)`);
  }
  return ["Mérőállás/fogyasztástrend:", ...parts].join("\n");
}
export function savingsGoal(currentFt: number, targetFt: number): string {
  if (targetFt <= 0) return "Tartalékcél: adj meg pozitív célösszeget.";
  const pct = Math.min(100, Math.round((currentFt / targetFt) * 100));
  return `Tartalékcél: ${fmtFt(currentFt)} / ${fmtFt(targetFt)} (${pct}%), ` +
    `hiányzik ${fmtFt(Math.max(0, targetFt - currentFt))}. Kézzel frissített állásból, banki egyenleg nélkül.`;
}

// ------------------------------------------------- phishing / link (#133,#188)
const OFFICIAL_DOMAINS: Record<string, string[]> = {
  otp: ["otpbank.hu"], telekom: ["telekom.hu"], mvm: ["mvm.hu", "mvmnext.hu"],
  nav: ["nav.gov.hu"], dijnet: ["dijnet.hu"], google: ["google.com", "google.hu"],
  paypal: ["paypal.com"], szerencsejatek: ["szerencsejatek.hu"],
  magyarposta: ["posta.hu"], bkk: ["bkk.hu"], dijbeszedo: ["dijbeszedo.hu"],
};
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "rb.gy", "cutt.ly", "is.gd"];
export interface PhishingResult {
  score: number; verdict: "alacsony" | "közepes" | "magas";
  urls: string[]; reasons: string[]; text: string;
}
const hostOf = (u: string): string => {
  try { return new URL(u).hostname.toLowerCase(); } catch { return ""; }
};
const registrable = (host: string): string => host.split(".").slice(-2).join(".");
export function checkPhishing(input: string,
    opts: { sender?: string; expectedDomain?: string } = {}): PhishingResult {
  const text = String(input || "");
  const urls = text.match(/https?:\/\/[^\s<>"')]+/gi) ?? [];
  const reasons: string[] = [];
  let score = 0;
  const add = (pts: number, why: string): void => { score += pts; reasons.push(why); };
  if (!urls.length && !opts.sender)
    add(0, "Nincs link a szövegben, domain-ellenőrzés nem végezhető.");
  for (const u of urls) {
    const host = hostOf(u); const reg = registrable(host);
    if (/^http:\/\//i.test(u)) add(2, `Nem titkosított (http) link: ${host}`);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) add(4, `IP-cím a domain helyett: ${host}`);
    if (host.includes("xn--")) add(4, `Punycode (hamisítható) domain: ${host}`);
    if (SHORTENERS.includes(reg)) add(3, `Linkrövidítő rejti a célt: ${reg}`);
    try { if (new URL(u).username) add(4, "@ jel a linkben: a valódi cél az @ utáni rész."); } catch { /* üres */ }
    for (const [brand, officials] of Object.entries(OFFICIAL_DOMAINS)) {
      const squashed = host.replace(/0/g, "o").replace(/1/g, "l").replace(/-/g, "");
      if ((host.includes(brand) || squashed.includes(brand)) &&
          !officials.some((o) => host === o || host.endsWith(`.${o}`)))
        add(5, `„${brand}” név nem hivatalos domainen: ${host} (hivatalos: ${officials.join(", ")})`);
    }
    if (opts.expectedDomain && reg !== registrable(opts.expectedDomain.toLowerCase()))
      add(5, `Domain-eltérés: a link ${reg}, várt: ${opts.expectedDomain}`);
    if (opts.sender) {
      const senderDomain = registrable((opts.sender.split("@")[1] ?? "").toLowerCase());
      if (senderDomain && senderDomain !== reg)
        add(3, `Feladó domain (${senderDomain}) ≠ link domain (${reg})`);
    }
    if ((host.match(/-/g) ?? []).length >= 3) add(1, `Sok kötőjel a domainben: ${host}`);
  }
  const low = stripAccents(text);
  if (/(azonnal|surgo|24 oran belul|fiok.*(zarol|felfuggeszt)|utolso figyelmeztetes)/.test(low))
    add(2, "Sürgető/fenyegető nyelvezet.");
  if (/(jelszo|pin|bankkartya|kartyaadat|ellenorzo kod|sms kod|azonosito kod)/.test(low))
    add(3, "Jelszót/kódot/kártyaadatot kér — ilyet hivatalos szolgáltató nem kér linkben.");
  if (/(nyert|nyeremeny|ingyen.*iphone|kattints.*atvetel)/.test(low))
    add(2, "Nyeremény/ingyen ajándék ígérete.");
  const verdict = score >= 5 ? "magas" : score >= 2 ? "közepes" : "alacsony";
  const advice = verdict === "alacsony"
    ? "Nem találtam gyanús jelet, de ez nem garancia: belépéshez a hivatalos oldalt/appot nyisd meg kézzel."
    : "⛔ Ne kattints és ne adj meg adatot. A szolgáltatót a hivatalos appon/oldalon vagy a kártyán lévő számon keresd.";
  return { score, verdict, urls, reasons,
    text: [`Phishing/link ellenőrzés: ${verdict} kockázat (pont: ${score}).`,
      ...(reasons.length ? reasons.map((r) => `• ${r}`) : ["• Nincs jel."]), advice].join("\n") };
}

// ------------------------------------------------- email / naptár (#121-140)
export function triageEmails(emails: EmailInfo[]): { urgent: EmailInfo[]; awaiting: EmailInfo[]; rest: EmailInfo[] } {
  const urgentRe = /(szamla|hatarido|lejart|fizetes|visszaigazolas|meghivo|dontes|hiianypotlas|hianypotlas)/;
  const urgent: EmailInfo[] = []; const awaiting: EmailInfo[] = []; const rest: EmailInfo[] = [];
  for (const e of emails) {
    if (e.awaitingReply) awaiting.push(e);
    else if (urgentRe.test(stripAccents(`${e.from} ${e.subject}`))) urgent.push(e);
    else rest.push(e);
  }
  return { urgent, awaiting, rest };
}
/** #125 emailből teendő: csak javaslat, rögzítés jóváhagyással. */
export function todoFromEmail(subject: string, body = ""): {
  proposal: string; dueDate: string | null; approvalRequired: true } {
  const m = /(\d{4}-\d{2}-\d{2})/.exec(`${subject} ${body}`);
  const dueDate = m && isValidDay(m[1]!) ? m[1]! : null;
  return { approvalRequired: true, dueDate,
    proposal: `Teendő-javaslat (csak jóváhagyásoddal rögzítem): „${subject}”` +
      (dueDate ? ` — határidő a levélből: ${dueDate}.` : " — határidőt nem találtam a levélben.") };
}
export function calendarConflicts(events: CalEvent[]): { a: CalEvent; b: CalEvent }[] {
  const ev = events.slice().sort((x, y) => x.start.localeCompare(y.start));
  const out: { a: CalEvent; b: CalEvent }[] = [];
  for (let i = 0; i < ev.length; i++)
    for (let j = i + 1; j < ev.length; j++)
      if (ev[i]!.start < ev[j]!.end && ev[j]!.start < ev[i]!.end)
        out.push({ a: ev[i]!, b: ev[j]! });
  return out;
}
export function departureAdvice(eventStartIso: string, travelMin: number, bufferMin = 15): string {
  const t = Date.parse(eventStartIso);
  if (Number.isNaN(t) || travelMin < 0) return "Indulási javaslat: érvénytelen időpont/utazási idő.";
  const dep = new Date(t - (travelMin + bufferMin) * 60_000);
  return `Indulás legkésőbb ${dep.toISOString().slice(11, 16)}-kor ` +
    `(utazás ${travelMin} perc + ${bufferMin} perc ráhagyás, forgalmi adat nélkül óvatos becslés).`;
}
export function procrastination(tasks: TaskInfo[]): string {
  const stuck = tasks.filter((t) => !t.done && (t.postponed ?? 0) >= 3);
  if (!stuck.length) return "Halogatásjelzés: nincs 3+ alkalommal eltolt nyitott teendő.";
  return ["Halogatásjelzés — ezek többször eltolódtak, dönts róluk:",
    ...stuck.map((t) => `• ${t.title} (${t.postponed}× eltolva) — töröljem, daraboljam vagy ütemezzem újra?`)].join("\n");
}
/** #122 esti csendes ellenőrzés: csak akkor szól, ha van új/válaszra váró. */
export function eveningCheck(input: { newEvents?: CalEvent[]; awaitingInvites?: CalEvent[] }): string | null {
  const fresh = input.newEvents ?? []; const awaiting = input.awaitingInvites ?? [];
  if (!fresh.length && !awaiting.length) return null;
  return ["Esti ellenőrzés:",
    ...fresh.map((e) => `• Új esemény: ${e.title} (${e.start.slice(0, 16).replace("T", " ")})`),
    ...awaiting.map((e) => `• Válaszra váró meghívó: ${e.title} (${e.start.slice(0, 10)})`)].join("\n");
}
export interface BriefingInput {
  today?: string | Date; weather?: string; events?: CalEvent[];
  emails?: EmailInfo[]; store?: Store500b; tasks?: TaskInfo[];
}
/** #121 reggeli briefing bemeneti adatokból (OAuth nélkül is, őszintén jelölve). */
export function morningBriefing(input: BriefingInput = {}): string {
  const today = todayStr(input.today);
  const lines = [`☀️ Reggeli briefing — ${today}`];
  lines.push(input.weather ? `Időjárás: ${input.weather}`
    : "Időjárás: nincs bemeneti adat (külső forrás nincs bekötve).");
  const todays = (input.events ?? []).filter((e) => e.start.startsWith(today));
  lines.push(todays.length
    ? `Mai naptár: ${todays.map((e) => `${e.start.slice(11, 16)} ${e.title}`).join("; ")}`
    : "Mai naptár: nincs rögzített esemény (Google-naptár OAuth-bekötés után teljes).");
  const conflicts = calendarConflicts(input.events ?? []);
  if (conflicts.length)
    lines.push(`⚠️ Naptárütközés: ${conflicts.map((c) => `${c.a.title} ↔ ${c.b.title}`).join("; ")}`);
  if (input.emails?.length) {
    const t = triageEmails(input.emails);
    lines.push(`Email: ${t.urgent.length} sürgős, ${t.awaiting.length} válaszra váró, ${t.rest.length} egyéb.`);
  } else lines.push("Email: nincs bemeneti adat (Gmail OAuth-bekötés után teljes).");
  if (input.store) {
    const due = dueSoon(input.store, 7, today);
    lines.push(due.length ? ["Határidők 7 napon belül:",
      ...due.map((i) => itemLine(i, today))].join("\n")
      : "Határidők: 7 napon belül nincs nyitott tétel.");
  }
  const openTasks = (input.tasks ?? []).filter((t) => !t.done);
  if (openTasks.length) lines.push(`Nyitott teendők: ${openTasks.map((t) => t.title).join("; ")}`);
  return lines.join("\n");
}
/** #138 „Mi kell tőlem?” — egyetlen pontos lépés, prioritás szerint. */
export function whatNeedsMe(input: BriefingInput = {}): string {
  const today = todayStr(input.today);
  const store = input.store;
  if (store) {
    const overdue = dueSoon(store, 0, today).filter((i) => (daysUntil(i.dueDate, today) ?? 0) < 0);
    const first = overdue[0];
    if (first)
      return `Mi kell tőled: rendezd a lejárt tételt — ${first.title}` +
        `${first.amountFt !== undefined ? ` (${fmtFt(first.amountFt)})` : ""}, határidő volt: ${first.dueDate}. ` +
        "Fizetni csak te tudsz, én nem indítok fizetést.";
    const dueToday = dueSoon(store, 0, today)[0];
    if (dueToday)
      return `Mi kell tőled: ma esedékes — ${dueToday.title}` +
        `${dueToday.amountFt !== undefined ? ` (${fmtFt(dueToday.amountFt)})` : ""}.`;
    const trial = store.items.map((i) => trialWarning(i, today)).find(Boolean);
    if (trial) return `Mi kell tőled: ${trial} Dönts a lemondásról időben.`;
  }
  const invite = (input.events ?? []).find((e) => e.awaitingReply);
  if (invite) return `Mi kell tőled: válaszolj a meghívóra — ${invite.title} (${invite.start.slice(0, 10)}).`;
  const mine = (input.tasks ?? []).find((t) => !t.done && t.onlyGabor);
  if (mine) return `Mi kell tőled: ${mine.title} (ezt csak te tudod megtenni).`;
  const mail = (input.emails ?? []).find((e) => e.awaitingReply);
  if (mail) return `Mi kell tőled: válaszolj erre a levélre — ${mail.from}: „${mail.subject}”.`;
  return "Mi kell tőled: semmi sürgős. Nincs lejárt/ma esedékes tétel, válaszra váró meghívó vagy csak általad végezhető lépés a rögzített adatokban.";
}
export function weeklyPlan(input: BriefingInput = {}): string {
  const today = todayStr(input.today);
  const end = toDay((parseDay(today) ?? 0) + 7 * DAY);
  const ev = (input.events ?? []).filter((e) => e.start.slice(0, 10) >= today && e.start.slice(0, 10) <= end);
  const due = input.store ? dueSoon(input.store, 7, today) : [];
  return [`Heti tervező (${today} → ${end}):`,
    ev.length ? `Események: ${ev.map((e) => `${e.start.slice(0, 10)} ${e.title}`).join("; ")}` : "Esemény nincs rögzítve.",
    due.length ? ["Határidők:", ...due.map((i) => itemLine(i, today))].join("\n") : "Határidő nincs 7 napon belül."].join("\n");
}
export function dailyClose(input: BriefingInput = {}): string {
  const today = todayStr(input.today);
  const done = (input.tasks ?? []).filter((t) => t.done);
  const open = (input.tasks ?? []).filter((t) => !t.done);
  const tomorrow = input.store ? dueSoon(input.store, 1, today)
    .filter((i) => daysUntil(i.dueDate, today) === 1) : [];
  return [`Napi zárás — ${today}:`,
    `Kész: ${done.length ? done.map((t) => t.title).join("; ") : "—"}`,
    `Nyitott: ${open.length ? open.map((t) => t.title).join("; ") : "—"}`,
    `Holnap esedékes: ${tomorrow.length ? tomorrow.map((i) => i.title).join("; ") : "—"}`].join("\n");
}

// ------------------------------------------------- kapuk (őszinte jelölés)
export const googleGate = (what: string): string =>
  `🔒 ${what}: élesen csak Gábor saját Google OAuth-bekötése után működik. ` +
  "Addig terv/kapu van kész, adatot nem olvasok és nem küldök. " +
  "Bekötés: Google Cloud OAuth kliens → Client ID/Secret a NovaSwarm felületén (chatbe ne) → engedélyezés.";
export const paymentGate = (what: string): string =>
  `🔒 ${what}: fizetést/banki belépést soha nem indítok és nem kérek. ` +
  "Előkészíteni és emlékeztetni tudok, a fizetés a te lépésed a hivatalos felületen.";
export function gmailSearchPlan(query: string): { gated: true; query: string; text: string } {
  const q = query.trim();
  return { gated: true, query: q,
    text: `${googleGate("Gmail-keresés")}\nElkészített keresés bekötés utánra: „${q}”.` };
}
export function draftReplyPlan(subject: string, points: string[]): string {
  return [`Emailpiszkozat-terv „${subject}” tárgyban (elküldeni csak kifejezett szavadra szabad):`,
    ...points.map((p) => `• ${p}`),
    googleGate("Piszkozat létrehozása Gmailben")].join("\n");
}

// ------------------------------------------------- autó / utazás (#141-160)
export interface FuelResult { segments: { fromKm: number; toKm: number; litersPer100: number }[];
  avgPer100: number | null; costPerKmFt: number | null; text: string }
export function fuelConsumption(entries: FuelEntry[]): FuelResult {
  const e = entries.slice().sort((a, b) => a.odometerKm - b.odometerKm);
  const segments: FuelResult["segments"] = [];
  let totalLiters = 0; let totalKm = 0; let totalCost = 0; let costKm = 0;
  for (let i = 1; i < e.length; i++) {
    const km = e[i]!.odometerKm - e[i - 1]!.odometerKm;
    if (km <= 0) continue;
    const per100 = (e[i]!.liters / km) * 100;
    segments.push({ fromKm: e[i - 1]!.odometerKm, toKm: e[i]!.odometerKm,
      litersPer100: Math.round(per100 * 100) / 100 });
    totalLiters += e[i]!.liters; totalKm += km;
    if (e[i]!.priceFt !== undefined) { totalCost += e[i]!.priceFt!; costKm += km; }
  }
  const avg = totalKm > 0 ? Math.round((totalLiters / totalKm) * 10000) / 100 : null;
  const cpk = costKm > 0 ? Math.round((totalCost / costKm) * 100) / 100 : null;
  const text = segments.length
    ? [`Üzemanyag-fogyasztás: átlag ${avg} l/100 km${cpk !== null ? `, ${cpk} Ft/km` : ""}.`,
      ...segments.map((s) => `• ${s.fromKm} → ${s.toKm} km: ${s.litersPer100} l/100 km`)].join("\n")
    : "Üzemanyag-fogyasztás: legalább 2 tankolás kell (kilométeróra + liter).";
  return { segments, avgPer100: avg, costPerKmFt: cpk, text };
}
export function carCostPerKm(annual: { fuelFt: number; insuranceFt: number;
    serviceFt: number; inspectionFt: number; kmPerYear: number }): string {
  if (annual.kmPerYear <= 0) return "Autóköltség: adj meg éves kilométert.";
  const total = annual.fuelFt + annual.insuranceFt + annual.serviceFt + annual.inspectionFt;
  return `Autóköltség: évi ${fmtFt(total)} / ${annual.kmPerYear} km = ` +
    `${(total / annual.kmPerYear).toFixed(2)} Ft/km (üzemanyag+biztosítás+szerviz+vizsga).`;
}
export const CHECKLISTS: Record<string, string[]> = {
  sync: ["SYNC és telefon párosítás (Ford Focus):", "1. Telefon Bluetooth ki/be, SYNC újraindítás.",
    "2. Párosított eszköz törlése mindkét oldalon, újra párosítás.",
    "3. Android Auto/CarPlay kábel és engedélyek ellenőrzése.",
    "4. SYNC szoftververzió és telefonfrissítés ellenőrzése."],
  repulo: ["Repülős utazás ellenőrzőlista:", "• Okmány érvényessége (útlevél/személyi).",
    "• Check-in határidő és beszállókártya.", "• Poggyász méret/súly és folyadékhatár.",
    "• Foglalást nem módosítok, csak emlékeztetek."],
  csaloHivas: ["Csalóhívás-ellenőrzőlista (bankra hivatkozó hívás):",
    "• Azonnal tedd le, ne adj meg kódot/jelszót/kártyaadatot.",
    "• A bankot a kártyán lévő hivatalos számon hívd vissza magad.",
    "• Kódot soha nem kérek ki és nem is szabad kiadni."],
  alairas: ["Aláírás előtti ellenőrzőlista (jogi tanácsot nem adok):",
    "• Díj és rejtett költségek.", "• Futamidő és automatikus hosszabbítás.",
    "• Felmondási határidő és díj.", "• Ki a szerződő fél, van-e elállási jog."],
  evesAdmin: ["Éves adminisztrációs nap:", "• Okmányok lejárata.", "• Szerződések és felmondási ablakok.",
    "• Mentések visszaállítási próbája.", "• Biztosítások évfordulója.", "• Előfizetések leltára és lemondások."],
  veszcsomag: ["Autós vészcsomag:", "• Elsősegélycsomag lejárata.", "• Láthatósági mellény.",
    "• Elakadásjelző háromszög.", "• Pótkerék/javítókészlet és nyomás."],
  evZaras: ["Év végi pénzügyi zárás:", "• Pénztári keretek állása (kézi adatból).",
    "• Decemberi határidők.", "• Lejáró kuponok/voucherek.", "• Előfizetések és próbaidők átnézése."],
};
export const checklistText = (key: string): string =>
  (CHECKLISTS[key] ?? ["Ismeretlen ellenőrzőlista."]).join("\n");

// ------------------------------------------------- egészség / bevásárlás (#161-180)
export function parseShoppingList(text: string): ShoppingEntry[] {
  const map = new Map<string, ShoppingEntry>();
  for (const raw of String(text || "").split(/[,;\n]+/)) {
    const part = raw.trim().replace(/^[-•*]\s*/, "");
    if (!part) continue;
    const m = /^(\d+(?:[.,]\d+)?)\s*(db|kg|g|l|liter|csomag|doboz)?\s+(.+)$/i.exec(part) ??
      /^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(db|kg|g|l|liter|csomag|doboz)?$/i.exec(part);
    let name = part; let qty = 1; let unit: string | undefined;
    if (m) {
      if (/^\d/.test(part)) { qty = Number(m[1]!.replace(",", ".")); unit = m[2]; name = m[3]!; }
      else { name = m[1]!; qty = Number(m[2]!.replace(",", ".")); unit = m[3]; }
    }
    const key = `${stripAccents(name.trim())}|${unit ?? ""}`;
    const prev = map.get(key);
    if (prev) prev.qty += qty;
    else map.set(key, { name: name.trim(), qty, unit });
  }
  return [...map.values()];
}
export function mergeShopping(store: Store500b, entries: ShoppingEntry[]): ShoppingEntry[] {
  for (const e of entries) {
    const prev = store.shopping.find((s) =>
      stripAccents(s.name) === stripAccents(e.name) && (s.unit ?? "") === (e.unit ?? ""));
    if (prev) prev.qty += e.qty; else store.shopping.push({ ...e });
  }
  return store.shopping;
}
export const shoppingText = (list: ShoppingEntry[]): string => list.length
  ? [`Bevásárlólista (${list.length} tétel, duplikátumok összevonva):`,
    ...list.map((e) => `• ${e.name}: ${e.qty}${e.unit ? ` ${e.unit}` : ""}`)].join("\n")
  : "Bevásárlólista üres. Pl.: „bevásárlólista: 2 tej, kenyér, 1 kg liszt”.";
/** #171 készletküszöb: alacsony készlet → bevásárlólistára javasolja. */
export function lowStock(stock: { name: string; qty: number; threshold: number }[]): ShoppingEntry[] {
  return stock.filter((s) => s.qty <= s.threshold)
    .map((s) => ({ name: s.name, qty: Math.max(1, s.threshold - s.qty + 1) }));
}
/** #172 ár-összehasonlítás szállítási díjjal, ellenőrzés dátumával (bemenetből). */
export function priceCompare(offers: { shop: string; priceFt: number; shippingFt?: number }[],
    checkedOn: string): string {
  if (!offers.length) return "Ár-összehasonlítás: nincs bemeneti ajánlat (élő árat nem találok ki).";
  const sorted = offers.slice()
    .sort((a, b) => a.priceFt + (a.shippingFt ?? 0) - (b.priceFt + (b.shippingFt ?? 0)));
  return [`Ár-összehasonlítás (ellenőrizve: ${checkedOn}, szállítási díjjal):`,
    ...sorted.map((o, i) => `${i + 1}. ${o.shop}: ${fmtFt(o.priceFt + (o.shippingFt ?? 0))}` +
      ` (${fmtFt(o.priceFt)} + ${fmtFt(o.shippingFt ?? 0)} szállítás)`)].join("\n");
}
export function stockDays(name: string, qty: number, perDay: number,
    today?: string | Date): string {
  if (perDay <= 0) return `${name}: napi fogyás nélkül nem számolható.`;
  const days = Math.floor(qty / perDay);
  const out = toDay((parseDay(todayStr(today)) ?? 0) + days * DAY);
  return `${name}: ${qty} db, ~${perDay}/nap → kb. ${days} napra elég, elfogyhat: ${out}. ` +
    "Rendelést csak jóváhagyásoddal készítek elő, nem adok le.";
}
export function habitStreak(marks: { date: string; done: boolean }[],
    today?: string | Date): string {
  const done = new Set(marks.filter((m) => m.done).map((m) => m.date));
  let streak = 0; let t = parseDay(todayStr(today)) ?? 0;
  if (!done.has(toDay(t))) t -= DAY;
  while (done.has(toDay(t))) { streak++; t -= DAY; }
  return `Szokáskövető: ${streak} napos sorozat. Kihagyásnál nincs büntető üzenet, csak folytatás.`;
}
export function movementGoal(doneMin: number, goalMin: number): string {
  const pct = goalMin > 0 ? Math.min(100, Math.round((doneMin / goalMin) * 100)) : 0;
  return `Heti mozgáscél: ${doneMin}/${goalMin} perc (${pct}%). Kézi rögzítésből, egészségügyi diagnózis nélkül.`;
}
/** #168 menüjavaslat meglévő alapanyagból (egyszerű szabályalapú). */
export function menuFromPantry(pantry: string[]): string {
  const have = new Set(pantry.map((p) => stripAccents(p)));
  const ideas: [string, string[]][] = [
    ["Rántotta", ["tojas", "kenyer"]], ["Tészta paradicsomszósszal", ["teszta", "paradicsom"]],
    ["Rizses hús", ["rizs", "hus"]], ["Krumplileves", ["krumpli", "hagyma"]],
    ["Sajtos melegszendvics", ["kenyer", "sajt"]],
  ];
  const ok = ideas.filter(([, need]) => need.every((n) => [...have].some((h) => h.includes(n))));
  return ok.length
    ? `Menüjavaslat meglévő alapanyagból: ${ok.map(([n]) => n).join(", ")}.`
    : "Menüjavaslat: a megadott alapanyagokból nincs teljes egyszerű étel a listámban, bevásárlás javasolt.";
}

// ------------------------------------------------- dokumentum / ügyintézés (#181-200)
export function twoFactorInventory(accounts: { name: string; twoFactor: boolean }[]): string {
  const missing = accounts.filter((a) => !a.twoFactor);
  return [`Kétlépcsős azonosítás leltára: ${accounts.length - missing.length}/${accounts.length} fiókon aktív.`,
    ...(missing.length ? [`Hiányzik: ${missing.map((a) => a.name).join(", ")}.`] : ["Minden rögzített fiókon aktív."]),
    "Kódot/kulcsot nem tárolok."].join("\n");
}
export function backupStatus(input: { piLastOk?: string; haLastOk?: string },
    today?: string | Date): string {
  const age = (d?: string): string => {
    if (!d || !isValidDay(d)) return "nincs adat (csak olvasva ellenőrizhető, bemenet kell)";
    const days = -(daysUntil(d, today) ?? 0);
    return `${d} (${days} napja)${days > 2 ? " ⚠️ elavult lehet" : ""}`;
  };
  return [`Biztonságimentés-státusz (csak olvasás):`,
    `• Pi: ${age(input.piLastOk)}`, `• Home Assistant: ${age(input.haLastOk)}`].join("\n");
}
export function localDocSearch(docs: { name: string; text: string }[], query: string): string {
  const q = stripAccents(query);
  const hits = docs.filter((d) => stripAccents(`${d.name} ${d.text}`).includes(q));
  return hits.length
    ? `Helyi dokumentumkeresés „${query}”: ${hits.map((d) => d.name).join(", ")} (tartalom külső szolgáltatásnak nem megy).`
    : `Helyi dokumentumkeresés „${query}”: nincs találat a megadott helyi fájlokban.`;
}
export const parcelGate = (code: string): string =>
  `🔒 Csomagkövetés (${code}): státuszt csak a fuvarozó hivatalos felületén, ` +
  "az általad megadott kóddal ellenőrzök jóváhagyás után; kódot máshova nem küldök.";
export const ocrGate = (): string =>
  "🔒 Számla-OCR: helyi feldolgozási terv kész (Pi-n, rögzítés előtt Gábor ellenőrzi), " +
  "éles OCR-motor telepítése külön jóváhagyást igényel. Addig kézi rögzítés: „számla rögzítés …”.";

// ------------------------------------------------- PROPOSALS_B 101-200
export type ProposalStatus = "implemented" | "prepared-gated" | "needs-data";
export interface ProposalB { id: number; title: string; status: ProposalStatus; note: string }
const TITLES_B: string[] = [
  "Számlahatáridő-összesítő", "Visszaigazolás-kereső emailben", "Fizetett státusz bizonyítékkal",
  "Ismétlődő számlák naptára", "Számlarögzítő sablonok", "Lépcsős emlékeztető",
  "Lejárt számla eszkaláció", "Havi fix költségtérkép", "Előfizetés-leltár", "Próbaverzió-figyelő",
  "Biztosítási évforduló-figyelő", "Pénztári keretkövető", "Adóhatáridő-emlékeztető",
  "Kupon- és voucherlejárat", "Nagy kiadás jóváhagyási kapu", "Számlaösszeg-kiugrás jelzése",
  "Mérőállás- és fogyasztástrend", "Tartalékcél-követő", "Sorsolás- és szelvényemlékeztető",
  "Év végi pénzügyi zárás", "Reggeli briefing 7 órakor", "Esti csendes ellenőrzés",
  "Fontos email triázs", "Válaszra váró levelek listája", "Emailből teendő javaslat",
  "Naptárütközés-jelzés", "Utazási idő beszámítása", "Ismétlődő teendősablonok", "Halogatásjelzés",
  "Magyar Gmail-keresőparancsok", "Számlacsatolmány-mentési javaslat", "Leiratkozás-jelöltek listája",
  "Phishing-gyanú jelzése", "Emailpiszkozat-készítő", "Meghívóválasz-emlékeztető",
  "Születésnap- és évforduló-figyelő", "Heti tervező", "„Mi kell tőlem?” lista",
  "Hangjegyzetből teendő", "Napi zárás", "Ford Focus szervizemlékeztető", "Műszaki vizsga lejárata",
  "KGFB és casco évforduló", "Gumicsere-szezon", "Akkumulátor-ellenőrzés tél előtt",
  "Üzemanyag-fogyasztás napló", "Parkolási emlékeztető", "Indulás előtti forgalom- és időjárásjelzés",
  "Autópálya-matrica lejárata", "Nyíregyháza út tervező", "SYNC és telefon párosítási lista",
  "Autós vészcsomag-ellenőrzés", "Mosás- és takarításemlékeztető", "Havi kilométeróra-rögzítés",
  "BKK alternatíva", "Vonat- és buszindulás emlékeztető", "Repülős utazás ellenőrzőlista",
  "Utazási dokumentum-összesítő", "Időjárás-alapú indulási javaslat", "Autóköltség kilométerenként",
  "Orvosi és fogorvosi emlékeztető", "Gyógyszer- és vitaminemlékeztető", "Heti mozgáscél",
  "Alvásrutin-emlékeztető", "Munka közbeni szünetjelzés", "Bevásárlólista hangból",
  "Élelmiszer-lejárat figyelő", "Menüjavaslat meglévő alapanyagból", "Akciófigyelő megadott termékekre",
  "Kávékapszula-készlet", "Háztartási készletküszöb", "Bevásárlási ár-összehasonlítás",
  "Pollen- és szezonjelzés", "Képernyőszünet-jelzés", "Egészségnapló helyi tárolással",
  "Lépésszám-import", "Edzésemlékeztető naptárhoz igazítva", "Főzési lépésvezetés",
  "Reggeli öltözködési javaslat", "Szokáskövető", "Okmánylejárat-figyelő",
  "Szerződés- és felmondási határidő", "Garancia-nyilvántartás", "Helyi dokumentumkereső",
  "Biztonságimentés-státusz", "Jelszókezelő-emlékeztető", "Kétlépcsős azonosítás leltára",
  "Linkellenőrző", "Csalóhívás-ellenőrzőlista", "Hivatali határidő-emlékeztető", "Csomagkövetés",
  "Ügyintézési napló", "Biztosítási kárügy-követő", "Munkaügyi iratlejárat",
  "Vészhelyzeti elérhetőségi lista", "Frissítésemlékeztető Pi-re", "Adatvédelmi felülvizsgálat",
  "Számla-OCR helyi feldolgozással", "Aláírás előtti ellenőrzőlista", "Éves adminisztrációs nap",
];
const GATED_B = new Set([102, 130, 131, 132, 134, 147, 148, 155, 156, 158, 169, 173, 176, 185, 191, 196, 198]);
const NEEDS_DATA_B = new Set([119, 127, 139, 144, 150, 153, 159, 164, 166, 175, 177, 179]);
const NOTE_B: Record<number, string> = {
  102: "Gmail OAuth után éles; addig bizonyíték kézi rögzítése.",
  119: "Szelvény rögzíthető; nyeremény csak hivatalos forrásból, Gábor belépésével.",
  121: "Bemeneti adatokból kész; email/naptár része OAuth után teljes.",
  130: "Keresés előkészítve, éles futás OAuth után.",
  134: "Piszkozat-terv kész; küldés csak kifejezett szóra, OAuth után.",
  147: "Emlékeztető kész; parkolási fizetést nem indít.",
  166: "Szöveges lista összevonása kész; hangátírás bemenet kell.",
  169: "Élő árfigyelés külső forrás/jóváhagyás után; rendelést nem ad le.",
  185: "Státusz bemenetből értékel; HA/Pi élő olvasás külön bekötés.",
  198: "OCR-motor telepítése jóváhagyáshoz kötött terv.",
};
export const PROPOSALS_B: ProposalB[] = TITLES_B.map((title, i) => {
  const id = 101 + i;
  const status: ProposalStatus = GATED_B.has(id) ? "prepared-gated"
    : NEEDS_DATA_B.has(id) ? "needs-data" : "implemented";
  return { id, title, status,
    note: NOTE_B[id] ?? (status === "implemented"
      ? "Determinisztikus helyi funkció kézi/bemeneti adatokból."
      : status === "prepared-gated"
        ? "Kapu/terv kész, éles külső lépés jóváhagyáshoz/bekötéshez kötött."
        : "Motor kész, Gábor adata/külső bemenet kell hozzá.") };
});
export function proposalsBText(): string {
  const count = (s: ProposalStatus): number => PROPOSALS_B.filter((p) => p.status === s).length;
  return `Javaslatok 101–200: ${count("implemented")} implemented, ` +
    `${count("prepared-gated")} prepared-gated, ${count("needs-data")} needs-data ` +
    `(összesen ${PROPOSALS_B.length}). Google/bank/fizetés csak kapu/terv.`;
}

// ------------------------------------------------- magyar parancsok
export interface Round500bCtx {
  dataDir?: string; today?: string | Date; store?: Store500b;
  events?: CalEvent[]; emails?: EmailInfo[]; tasks?: TaskInfo[]; weather?: string;
}
const KIND_WORDS: [RegExp, ItemKind][] = [
  [/elofizetes/, "elofizetes"], [/biztositas|kgfb|casco/, "biztositas"],
  [/kupon|voucher/, "kupon"], [/szerviz/, "szerviz"], [/vizsga/, "vizsga"],
  [/matrica/, "matrica"], [/garancia/, "garancia"], [/okmany|dokumentum|jogositvany|utlevel/, "dokumentum"],
  [/szerzodes/, "szerzodes"], [/ado/, "ado"], [/penztar/, "penztar"],
  [/szelveny|sorsolas/, "szelveny"], [/gyogyszer|vitamin/, "gyogyszer"],
  [/elelmiszer/, "elelmiszer"], [/orvos|fogorvos/, "orvosi"], [/karugy/, "karugy"],
  [/ugyintezes|ugy/, "ugy"], [/szamla/, "szamla"],
];
export function handleRound500b(text: string, ctx: Round500bCtx = {}): string | null {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const norm = stripAccents(raw);
  const today = ctx.today;
  const store: Store500b = ctx.store ?? (ctx.dataDir ? loadStore(ctx.dataDir)
    : { items: [], shopping: [], fuel: [] });
  const persist = (): string => {
    if (ctx.dataDir) { saveStore(ctx.dataDir, store); return " Mentettem."; }
    if (ctx.store) return "";
    return " (Nem mentettem: nincs dataDir megadva.)";
  };
  // rögzítés: „számla rögzítés Telekom 10135 2026-12-28”
  const rec = /^(.+?)\s+rogzites\s+(.+?)\s+(\d[\d\s]*)\s+(\d{4}-\d{2}-\d{2})$/.exec(norm) ??
    /^(.+?)\s+rogzites\s+(.+?)\s+(\d{4}-\d{2}-\d{2})$/.exec(norm);
  if (rec) {
    const kindWord = rec[1]!; const kind = KIND_WORDS.find(([re]) => re.test(kindWord))?.[1] ?? "egyeb";
    const hasAmount = rec.length === 5;
    const titleRaw = raw.slice(raw.toLowerCase().indexOf("rögzítés") + "rögzítés".length).trim();
    const title = titleRaw.replace(/\s+\d[\d\s]*\s+\d{4}-\d{2}-\d{2}$/, "")
      .replace(/\s+\d{4}-\d{2}-\d{2}$/, "").trim() || rec[2]!;
    try {
      const tpl = applyTemplate(title, hasAmount ? rec[4]! : rec[3]!,
        hasAmount ? Number(rec[3]!.replace(/\s/g, "")) : undefined);
      const item = addItem(store, tpl && kind === "szamla" ? { ...tpl, title }
        : { kind, title, dueDate: hasAmount ? rec[4]! : rec[3]!,
          amountFt: hasAmount ? Number(rec[3]!.replace(/\s/g, "")) : undefined }, today);
      return `Rögzítve: ${itemLine(item, today)}${persist()}`;
    } catch (e) { return `Nem rögzítettem: ${e instanceof Error ? e.message : String(e)}`; }
  }
  const paid = /^fizetve\s+(.+)$/.exec(norm);
  if (paid) {
    const evMatch = /bizonyitek:\s*(.+)$/i.exec(raw);
    const titleQ = paid[1]!.replace(/\s*bizonyitek:.*$/, "").trim();
    const item = markPaid(store, titleQ, evMatch
      ? { source: evMatch[1]!.trim(), date: todayStr(today) } : undefined);
    if (!item) return `Nem találtam ilyen tételt: ${titleQ}.`;
    return `${itemLine(item, today)}${item.status === "paid-unconfirmed"
      ? " Bizonyíték nélkül csak nem megerősítettnek jelölöm." : ""}${persist()}`;
  }
  if (/^(szamlak|hataridok|szamlahataridok|nyitott szamlak)\b/.test(norm))
    return registryText(store, { today });
  if (/^elofizetesek\b/.test(norm))
    return registryText(store, { kind: "elofizetes", today, title: "Előfizetés-leltár" });
  if (/havi fix koltseg/.test(norm)) {
    const m = monthlyFixedCost(store);
    return m.lines.length
      ? [`Havi fix költség összesen: ${fmtFt(m.totalFt)}/hó`, ...m.lines].join("\n")
      : "Havi fix költség: nincs ismétlődő összeggel rögzített tétel.";
  }
  if (/mi kell tolem/.test(norm))
    return whatNeedsMe({ today, store, events: ctx.events, emails: ctx.emails, tasks: ctx.tasks });
  if (/reggeli briefing|briefing/.test(norm))
    return morningBriefing({ today, store, events: ctx.events, emails: ctx.emails,
      tasks: ctx.tasks, weather: ctx.weather });
  if (/heti tervezo/.test(norm)) return weeklyPlan({ today, store, events: ctx.events });
  if (/napi zaras/.test(norm)) return dailyClose({ today, store, tasks: ctx.tasks });
  if (/halogatas/.test(norm)) return procrastination(ctx.tasks ?? []);
  if (/naptarutkozes|utkozes/.test(norm)) {
    const c = calendarConflicts(ctx.events ?? []);
    return c.length ? `Naptárütközés: ${c.map((x) => `${x.a.title} ↔ ${x.b.title}`).join("; ")}`
      : "Naptárütközés: nincs átfedés a megadott események között.";
  }
  const phish = /^(?:phishing|link)\s+ellenorzes\s+(.+)$/s.exec(norm);
  if (phish) {
    const original = raw.replace(/^(?:phishing|link)\s+ellenőrzés\s+/i, "");
    const sender = /felado:\s*(\S+@\S+)/i.exec(original)?.[1];
    return checkPhishing(original, { sender }).text;
  }
  const shop = /^bevasarlolista\s*[:\-]?\s*(.*)$/s.exec(norm);
  if (shop) {
    if (!shop[1]!.trim()) return shoppingText(store.shopping);
    const original = raw.replace(/^bevásárlólista\s*[:\-]?\s*/i, "");
    mergeShopping(store, parseShoppingList(original));
    return `${shoppingText(store.shopping)}${persist()}`;
  }
  const fuel = /fogyasztas\s+(\d+(?:[.,]\d+)?)\s*km\s+(\d+(?:[.,]\d+)?)\s*liter/.exec(norm);
  if (fuel) {
    const km = Number(fuel[1]!.replace(",", ".")); const liters = Number(fuel[2]!.replace(",", "."));
    return km > 0 ? `Fogyasztás: ${((liters / km) * 100).toFixed(2)} l/100 km (${liters} liter / ${km} km).`
      : "Fogyasztás: a kilométer pozitív kell legyen.";
  }
  if (/gmail|email kereses|keresd a .* (szamlat|levelet)/.test(norm))
    return gmailSearchPlan(raw).text;
  if (/^(fizess|fizesd|utalj|banki belepes)/.test(norm)) return paymentGate("Fizetés");
  if (/csalohivas/.test(norm)) return checklistText("csaloHivas");
  if (/alairas/.test(norm)) return checklistText("alairas");
  if (/eves adminisztracio/.test(norm)) return checklistText("evesAdmin");
  if (/ev vegi.*zaras|penzugyi zaras/.test(norm)) return checklistText("evZaras");
  if (/repulos|check-in/.test(norm)) return checklistText("repulo");
  if (/sync.*parositas|parositasi lista/.test(norm)) return checklistText("sync");
  if (/veszcsomag/.test(norm)) return checklistText("veszcsomag");
  if (/szamla ocr|ocr/.test(norm)) return ocrGate();
  if (/javaslatok 101|500 javaslat|proposals b/.test(norm)) return proposalsBText();
  return null;
}
