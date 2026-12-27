// NovaSwarm 0.9.28 (1. csomag): az 500 javaslat 1-100. tételei.
// Determinisztikus, tesztelhető elemző/tervező függvények. Ami hardvert
// vagy jóváhagyást igényel, az terv/kapu funkciót kap őszinte jelöléssel:
// ez a modul semmit nem kapcsol, nem ír routert/HA-t, nem állít végrehajtást.
export type ProposalStatus = "implemented" | "prepared-gated" | "needs-hardware";
export interface ProposalA { id: number; title: string; status: ProposalStatus; fn: string; }
export interface Ctx500a {
  entities?: HaEntity[]; routerText?: string; alerts?: AlertItem[];
  devices?: InventoryDevice[]; now?: string;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
export const normHu = (s: string) => s.toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const avg = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const nums = (s: string) => (s.replace(",", ".").match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
const DAY = 86400000;
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;

// ---------- Otthon / Home Assistant (1-20) ----------
export interface HaEntity {
  entity_id?: string; id?: string; state?: string; integration?: string;
  platform?: string; area?: string; device?: string; name?: string;
  battery?: number; lastChanged?: string; critical?: boolean;
  attributes?: Record<string, unknown>;
}
const eid = (e: HaEntity) => e.entity_id || e.id || "(ismeretlen)";
const estate = (e: HaEntity) => String(e.state ?? "unknown").toLowerCase();
const einteg = (e: HaEntity) => e.integration || e.platform ||
  (eid(e).includes(".") ? eid(e).split(".")[0]! : "egyéb");
const ebatt = (e: HaEntity): number | null => {
  if (typeof e.battery === "number") return e.battery;
  const b = e.attributes?.battery_level ?? e.attributes?.battery;
  return typeof b === "number" ? b : null;
};
const CRITICAL_RE = /(smoke|co_|carbon|leak|water|lock|alarm|fust|szenmonoxid|szivargas|zar)/i;
export const isCriticalEntity = (e: HaEntity) => !!e.critical || CRITICAL_RE.test(eid(e));

// #1, #6: egészség-áttekintő + unavailable csoportosítás ok szerint.
export function haHealth(entities: HaEntity[], previousUnavailable = 0) {
  const bad = entities.filter((e) => ["unavailable", "unknown"].includes(estate(e)));
  const byIntegration: Record<string, string[]> = {};
  for (const e of bad) (byIntegration[einteg(e)] ??= []).push(eid(e));
  const groups = Object.entries(byIntegration)
    .map(([integration, ids]) => ({ integration, count: ids.length, ids,
      likelyCause: ids.length >= 5 ? "integrációs/hitelesítési kiesés gyanúja"
        : ids.length >= 2 ? "eszköz- vagy hálózati kiesés gyanúja" : "egyedi eszközhiba" }))
    .sort((a, b) => b.count - a.count);
  const batteries = entities.map((e) => ({ id: eid(e), level: ebatt(e) }))
    .filter((b): b is { id: string; level: number } => b.level !== null)
    .sort((a, b) => a.level - b.level);
  const criticalOffline = bad.filter(isCriticalEntity).map(eid); // #70, #77
  return { total: entities.length, ok: entities.length - bad.length,
    unavailable: bad.length, trend: bad.length - previousUnavailable,
    healthPct: entities.length ? r1(100 * (entities.length - bad.length) / entities.length) : 100,
    groups, criticalOffline,
    lowBattery: batteries.filter((b) => b.level <= 20),
    text: [`HA egészség: ${entities.length - bad.length}/${entities.length} elérhető` +
      ` (${entities.length ? r1(100 * (entities.length - bad.length) / entities.length) : 100}%),` +
      ` ${bad.length} unavailable/unknown` +
      (previousUnavailable ? `, trend ${bad.length - previousUnavailable >= 0 ? "+" : ""}${bad.length - previousUnavailable}` : "") + ".",
      ...groups.map((g) => `- ${g.integration}: ${g.count} db (${g.likelyCause}): ${g.ids.slice(0, 8).join(", ")}${g.count > 8 ? " ..." : ""}`),
      ...(criticalOffline.length ? [`KRITIKUS offline: ${criticalOffline.join(", ")}`] : []),
      ...batteries.filter((b) => b.level <= 20).map((b) => `Elem alacsony: ${b.id} ${b.level}%`),
    ].join("\n") };
}

// #3, #51, #69: elem-állapot és trend-alapú csere-előrejelzés.
export function batteryForecast(samples: { t: string; level: number }[]) {
  const pts = [...samples].filter((s) => Number.isFinite(Date.parse(s.t)))
    .sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  if (pts.length < 2) return { ok: false as const, reason: "legalább 2 mérés kell a trendhez" };
  const t0 = Date.parse(pts[0]!.t);
  const xs = pts.map((p) => (Date.parse(p.t) - t0) / DAY), ys = pts.map((p) => p.level);
  const mx = avg(xs), my = avg(ys);
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const slope = den ? xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / den : 0;
  const last = pts[pts.length - 1]!;
  const spanDays = xs[xs.length - 1]!;
  return { ok: true as const, level: last.level, slopePerDay: r2(slope),
    daysTo10: slope < -0.001 ? Math.max(0, Math.round((last.level - 10) / -slope)) : null,
    daysTo0: slope < -0.001 ? Math.max(0, Math.round(last.level / -slope)) : null,
    stale: last.level <= 0, confidence: pts.length >= 5 && spanDays >= 7 ? "közepes" : "alacsony",
    advice: last.level <= 0 ? "Elem 0%: csere szükséges, az utolsó mért érték elavult."
      : last.level <= 20 ? "Elem alacsony: csere hamarosan esedékes." : "Elem rendben." };
}

// #7: duplikalt/nevtelen/terulet nelkuli entitasok (átnevezés csak jóváhagyással).
export function entityCleanup(entities: HaEntity[]) {
  const seen = new Map<string, number>();
  for (const e of entities) seen.set(eid(e), (seen.get(eid(e)) ?? 0) + 1);
  return { duplicates: [...seen].filter(([, n]) => n > 1).map(([id]) => id),
    noArea: entities.filter((e) => !e.area).map(eid),
    unnamed: entities.filter((e) => !e.name && !e.attributes?.friendly_name).map(eid),
    approvalRequired: true as const,
    note: "Csak javaslatlista; átnevezés/törlés kizárólag jóváhagyás után." };
}

export interface AutomationRule { id: string; target: string; action: string;
  trigger?: string; at?: string; }
// #8: utkozo automatizálások (azonos cel, ellentétes művelet, azonos ido/trigger).
export function automationConflicts(rules: AutomationRule[]) {
  const opp: Record<string, string> = { on: "off", off: "on", open: "close",
    close: "open", heat: "cool", cool: "heat", be: "ki", ki: "be" };
  const out: { a: string; b: string; target: string; reason: string }[] = [];
  for (let i = 0; i < rules.length; i++) for (let j = i + 1; j < rules.length; j++) {
    const a = rules[i]!, b = rules[j]!;
    if (a.target !== b.target) continue;
    if (opp[a.action.toLowerCase()] !== b.action.toLowerCase()) continue;
    if ((a.at && a.at === b.at) || (a.trigger && a.trigger === b.trigger) || (!a.at && !b.at))
      out.push({ a: a.id, b: b.id, target: a.target,
        reason: `ellentétes művelet (${a.action} vs ${b.action}) azonos célon` });
  }
  return out;
}
// #9: dry-run szimulacio, kapcsolas nélkül.
export function automationDryRun(rules: AutomationRule[],
    state: Record<string, string>) {
  return { executed: false as const, wouldChange: rules.map((r) => ({
    rule: r.id, target: r.target, from: state[r.target] ?? "unknown", to: r.action,
    noop: (state[r.target] ?? "") === r.action })),
    note: "Szimuláció: semmi nem kapcsolódott." };
}
// #10: naplóhiba-összegző súlyosság szerint, deduplikálva.
export function summarizeHaLog(lines: string[]) {
  const counts = new Map<string, { count: number; severity: string }>();
  for (const ln of lines) {
    const sev = /critical|fatal/i.test(ln) ? "kritikus" : /error/i.test(ln) ? "hiba"
      : /warn/i.test(ln) ? "figyelmeztetés" : "info";
    if (sev === "info") continue;
    const key = ln.replace(/\d{4}-\d{2}-\d{2}[T ][0-9:.]+/g, "").replace(/\d+/g, "#").trim().slice(0, 120);
    const cur = counts.get(key) ?? { count: 0, severity: sev };
    cur.count++; counts.set(key, cur);
  }
  const items = [...counts].map(([message, v]) => ({ message, ...v }))
    .sort((a, b) => b.count - a.count);
  return { items, text: items.length
    ? items.map((i) => `[${i.severity}] ${i.count}x ${i.message}`).join("\n")
    : "Nincs hiba/figyelmeztetés a naplóban." };
}
// #11: Zigbee LQI elemzés.
export function zigbeeHealth(devices: { id: string; lqi: number; router?: boolean }[]) {
  const weak = devices.filter((d) => d.lqi < 80).sort((a, b) => a.lqi - b.lqi);
  return { total: devices.length, weak,
    advice: weak.length ? "Gyenge jelű eszközök közelébe hálózati router (hálózati tápú Zigbee eszköz) javasolt."
      : "Minden eszköz jele elfogadható (LQI >= 80)." };
}
// #12: elérhetőség-napló összegzés, routerhibától elkülönítve.
export function availabilityReport(events: { id: string; t: string; up: boolean }[],
    routerDownAt: string[] = []) {
  const byId = new Map<string, { downs: number; lastDown: string | null }>();
  for (const e of events) {
    const cur = byId.get(e.id) ?? { downs: 0, lastDown: null };
    if (!e.up) { cur.downs++; cur.lastDown = e.t; }
    byId.set(e.id, cur);
  }
  const routerSet = new Set(routerDownAt);
  const routerRelated = events.filter((e) => !e.up && routerSet.has(e.t)).length;
  return { devices: [...byId].map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.downs - a.downs), routerRelatedDowns: routerRelated,
    note: routerRelated ? "A kiesések egy része router-leállás időpontjára esett." : "Routerhibára utaló egybeesés nincs." };
}
// #13: beragadt/ugralo/valószínűtlen szenzorertek.
export function sensorAnomalies(values: number[], opts: { min?: number; max?: number;
    maxJump?: number; stuckRun?: number } = {}) {
  const { min = -50, max = 80, maxJump = 10, stuckRun = 8 } = opts;
  const out: string[] = [];
  values.forEach((v, i) => {
    if (v < min || v > max) out.push(`valószínűtlen érték index ${i}: ${v}`);
    if (i > 0 && Math.abs(v - values[i - 1]!) > maxJump)
      out.push(`ugrás index ${i}: ${values[i - 1]} -> ${v}`);
  });
  let run = 1;
  for (let i = 1; i < values.length; i++) {
    run = values[i] === values[i - 1] ? run + 1 : 1;
    if (run === stuckRun) out.push(`beragadt érték: ${values[i]} (${stuckRun} azonos mérés)`);
  }
  return out;
}
// #14: Telegram HA-parancs allowlist (veszelyes művelet soha nem engedett).
export function haCommandAllowed(command: string, allowlist: string[]) {
  const c = normHu(command);
  if (/(lock|unlock|zar|riaszt|alarm|garage|kapu)/.test(c))
    return { allowed: false, reason: "biztonsági művelet Telegramról nem indítható" };
  const ok = allowlist.some((a) => c.startsWith(normHu(a)));
  return { allowed: ok, reason: ok ? "allowlisten van, naplózással indítható"
    : "nincs az allowlisten" };
}
// #15, #86: nyugtázás-szinkron két felület között (merge, nem felülírás).
export function mergeAckState(a: Record<string, string>, b: Record<string, string>) {
  const out: Record<string, string> = { ...a };
  for (const [k, v] of Object.entries(b))
    if (!out[k] || Date.parse(v) > Date.parse(out[k]!)) out[k] = v;
  return out;
}
// #16: token-leltar ertekek nélkül, rotacios emlekeztetovel.
export function tokenInventory(tokens: { name: string; created: string;
    lastUsed?: string }[], now = new Date().toISOString()) {
  return tokens.map((t) => ({ name: t.name,
    ageDays: Math.floor(daysBetween(t.created, now)),
    unusedDays: t.lastUsed ? Math.floor(daysBetween(t.lastUsed, now)) : null,
    rotate: daysBetween(t.created, now) > 365,
    note: "Érték nem jelenik meg; rotáció csak kézzel, HA felületén." }));
}
// #17: hitelesites-lejárat korai jelzés.
export function authExpiryWatch(items: { integration: string; expiresAt?: string;
    authError?: boolean }[], now = new Date().toISOString()) {
  return items.map((i) => ({ integration: i.integration,
    daysLeft: i.expiresAt ? Math.floor(daysBetween(now, i.expiresAt)) : null,
    alert: !!i.authError || (i.expiresAt ? daysBetween(now, i.expiresAt) < 7 : false),
    reason: i.authError ? "újrahitelesítés szükséges" : "lejárat 7 napon belül" }))
    .filter((i) => i.alert);
}
// #18: recorder/adatbázis növekedés entitásonként.
export function recorderReport(rows: { id: string; rowsPerDay: number }[]) {
  const sorted = [...rows].sort((a, b) => b.rowsPerDay - a.rowsPerDay);
  const total = rows.reduce((s, r) => s + r.rowsPerDay, 0);
  return { totalRowsPerDay: total, top: sorted.slice(0, 10).map((r) => ({
    ...r, sharePct: total ? r1(100 * r.rowsPerDay / total) : 0 })),
    approvalRequired: true as const,
    note: "Kizárás/törlés csak jóváhagyás után; ez csak kimutatás." };
}
// #2, #5, #19, #34: frissitesi terv kapuval (changelog+mentés+ablak), telepites nélkül.
export function updatePlan(input: { name: string; current?: string; available?: string;
    changelog?: string; backupOk?: boolean; hour?: number }) {
  const hour = input.hour ?? 3;
  const windowOk = hour >= 1 && hour <= 5;
  return { executed: false as const, approvalRequired: true as const,
    name: input.name, current: input.current ?? "?", available: input.available ?? "?",
    changelogSummary: (input.changelog ?? "").split("\n").filter(Boolean).slice(0, 5),
    backupOk: !!input.backupOk, windowOk,
    ready: !!input.backupOk && windowOk,
    steps: ["Changelog átnézése", "Mentés meglétének ellenőrzése",
      "Telepítés csak Gábor jóváhagyásával, alacsony kockázatú időpontban (01-05)",
      "Telepítés után entitás-egészség ellenőrzés",
      "Hiba esetén visszaállítás korlátja: mentésből, verzió-visszalépés nem garantált"],
    note: input.backupOk ? "Vár jóváhagyásra; semmi nem települt."
      : "Mentés nincs igazolva: először mentést kell ellenőrizni." };
}
// #4: mentés-visszaallitasi proba terve (elkulonitve, éles rendszer érintése nélkül).
export function backupRestorePlan(input: { lastBackup?: string; sizeGb?: number;
    encryptionKeyConfirmed?: boolean; now?: string }) {
  const now = input.now ?? new Date().toISOString();
  const ageH = input.lastBackup ? (Date.parse(now) - Date.parse(input.lastBackup)) / 3600000 : null;
  return { executed: false as const, approvalRequired: true as const,
    backupAgeHours: ageH === null ? null : r1(ageH),
    fresh: ageH !== null && ageH <= 26,
    encryptionKeyConfirmed: !!input.encryptionKeyConfirmed,
    steps: ["Mentés fájl megléte és mérete ellenőrzése",
      "Titkosítási kulcs meglétének visszaigazolása (kulcsot nem tárolunk)",
      "Elkülönített környezetben restore-proba, éles HA érintése nélkül",
      "Entitásszám es kritikus integrációk összevetése"],
    note: input.encryptionKeyConfirmed ? "Próba jóváhagyásra vár."
      : "A titkosítási kulcs meglétére nincs visszaigazolás: ez Gábor lépése." };
}
// #20, #40: konfiguráció-diff titokmentesen.
export function configDiff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const secret = /(pass|token|secret|key|jelszo)/i;
  const show = (k: string, v: unknown) => secret.test(k) ? "(titok, nem jelenik meg)" : String(v ?? "");
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return keys.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => ({ key: k, from: show(k, before[k]), to: show(k, after[k]) }));
}

// ---------- Router / hálózat (21-40) ----------
// #31, #33, #36, #37, #38 + WPA: szoveges router-audit (beállítás-olvasat elemzese).
export interface RouterFinding { id: string; severity: "kritikus" | "fontos" | "info";
  detail: string; advice: string; }
export function routerAudit(text: string) {
  const t = normHu(text);
  const f: RouterFinding[] = [];
  const on = (re: RegExp) => re.test(t);
  const wpsOn = on(/wps[^.]{0,30}(bekapcsolva|enabled|on\b|aktiv|= ?(true|1|yes|igen))/)
    && !on(/wps[^.]{0,30}(kikapcsolva|disabled|off\b)/);
  if (wpsOn) f.push({ id: "wps", severity: "fontos", detail: "WPS bekapcsolva",
    advice: "WPS kikapcsolása javasolt (PIN-támadás kockázat)." });
  if (/tkip/.test(t)) f.push({ id: "tkip", severity: "fontos",
    detail: "TKIP titkosítás jelen van", advice: "WPA2-AES (vagy WPA3) only javasolt, régi kliens ellenőrzésével." });
  if (/\bwpa(?!2|3)/.test(t) || /wpa-wpa2/.test(t)) f.push({ id: "wpa", severity: "fontos",
    detail: "Régi WPA mod is engedélyezett", advice: "WPA2/WPA3 only javasolt." });
  if (/wep/.test(t)) f.push({ id: "wep", severity: "kritikus", detail: "WEP titkosítás",
    advice: "Azonnali átállás WPA2-AES/WPA3-ra." });
  if (on(/(telekom[- ]?hotspot|hotspot)[^.]{0,30}(aktiv|bekapcsolva|enabled|on\b)/))
    f.push({ id: "hotspot", severity: "info", detail: "Szolgáltatói hotspot aktív",
      advice: "Ha nem kell, kikapcsolható; vendégforgalmat enged a routeren." });
  if (on(/upnp[^.]{0,30}(bekapcsolva|enabled|on\b|aktiv)/) && !on(/upnp[^.]{0,30}(kikapcsolva|disabled|off\b)/))
    f.push({ id: "upnp", severity: "fontos", detail: "UPnP bekapcsolva",
      advice: "UPnP automatikusan portot nyithat; ha nem kell, kapcsold ki." });
  if (on(/(tavoli eleres|remote (access|admin|management))[^.]{0,30}(bekapcsolva|enabled|on\b|aktiv)/)
      && !on(/(tavoli eleres|remote)[^.]{0,30}(kikapcsolva|disabled|off\b)/))
    f.push({ id: "remote", severity: "kritikus", detail: "Távoli adminisztráció bekapcsolva",
      advice: "Internet felőli távoli elérés kikapcsolása erősen javasolt." });
  if (on(/vendeg[^.]{0,20}(bekapcsolva|aktiv|enabled)/))
    f.push({ id: "guest", severity: "info", detail: "Vendégháló aktív",
      advice: "Ellenőrizd, hogy szándékosan van-e bekapcsolva es időkorlátos-e." });
  const ports = [...new Set([...t.matchAll(/(?:port|forward|tovabbitas)[^0-9]{0,15}(\d{2,5})/g),
    ...t.matchAll(/(\d{2,5})\s*(?:port\s*)?(nyitva|open|forward)/g)].map((m) => Number(m[1])))];
  const risky = ports.filter((p) => [21, 23, 445, 3389, 5900, 8080, 8443].includes(p));
  if (ports.length) f.push({ id: "ports", severity: risky.length ? "kritikus" : "info",
    detail: `Porttovábbítás/nyitott port: ${ports.join(", ")}`,
    advice: risky.length ? `Kockázatos port(ok): ${risky.join(", ")} - szükségesség ellenőrzése, felesleges törlése jóváhagyással.`
      : "Minden továbbítás szükségességének rendszeres felülvizsgálata javasolt." });
  const score = clamp(100 - f.reduce((s, x) => s + (x.severity === "kritikus" ? 30
    : x.severity === "fontos" ? 15 : 5), 0), 0, 100);
  return { findings: f, openPorts: ports, score,
    applied: false as const, approvalRequired: true as const,
    text: [`Router audit: ${score}/100 pont, ${f.length} megállapítás. Módosítás nem történt.`,
      ...f.map((x) => `- [${x.severity}] ${x.detail}: ${x.advice}`),
      ...(f.length ? [] : ["- Nincs kockázatos beállítás a megadott olvasatban."])].join("\n") };
}
// #21: optimalizalasi terv alkalmazasi kapuval, readbackkel (vegrehajtas nélkül).
export function routerApplyPlan(auditText: string) {
  const a = routerAudit(auditText);
  return { executed: false as const, approvalRequired: true as const,
    findings: a.findings,
    steps: a.findings.map((x) => ({ change: x.detail, advice: x.advice,
      readback: "Alkalmazás után a beállítás visszaolvasása es összevetése a tervvel.",
      rollback: "Előző érték visszaállítása, ha a readback eltér." })),
    note: "Alkalmazás kizárólag Gábor külön döntésére; ez csak terv." };
}
// #22: csatorna-interferencia pontozás felmérésből (módosítás nélkül).
export function channelRecommendation(scan: { channel: number; rssi: number;
    band?: string }[], band: "2.4" | "5" = "2.4") {
  const candidates = band === "2.4" ? [1, 6, 11]
    : [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112];
  const scored = candidates.map((ch) => {
    let interference = 0;
    for (const s of scan) {
      const dist = Math.abs(s.channel - ch);
      const overlap = band === "2.4" ? Math.max(0, 1 - dist / 5) : (dist === 0 ? 1 : 0);
      interference += overlap * Math.pow(10, (s.rssi + 100) / 20);
    }
    return { channel: ch, interference: r2(interference) };
  }).sort((a, b) => a.interference - b.interference);
  return { band, best: scored[0]!.channel, scored,
    note: "Javaslat felmérés alapján; csatornaváltás csak jóváhagyással." };
}
// #23: sáveloszlás elemzés.
export function bandDistribution(clients: { id: string; band: string; rssi?: number }[]) {
  const slow = clients.filter((c) => /2[.,]4/.test(c.band));
  const weakFast = clients.filter((c) => /5/.test(c.band) && (c.rssi ?? 0) < -75);
  return { total: clients.length, on24: slow.length, on5: clients.length - slow.length,
    stuckOnSlow: slow.map((c) => c.id), weakOn5: weakFast.map((c) => c.id),
    advice: slow.length ? "2,4 GHz-en ragadó eszközöknél band steering próbálható, ha az eszköz tudja az 5 GHz-et."
      : "Nincs 2,4 GHz-en ragadó kliens." };
}
// #24: ismeretlen LAN-eszköz (soha nem jelol automatikusan megbízhatónak).
export function unknownDevices(seen: { mac: string; name?: string; ip?: string }[],
    knownMacs: string[]) {
  const known = new Set(knownMacs.map((m) => m.toLowerCase()));
  const unknown = seen.filter((d) => !known.has(d.mac.toLowerCase()));
  return { unknown, autoTrusted: false as const,
    alert: unknown.length ? `Ismeretlen LAN-eszköz: ${unknown.map((d) => `${d.name ?? "?"} (${d.mac}${d.ip ? ", " + d.ip : ""})`).join("; ")}. Nem jelöltem megbízhatónak.`
      : null };
}
// #25: DHCP-foglalási terv (alkalmazás kapuval).
export function dhcpPlan(devices: { name: string; mac: string; wantedIp?: string }[],
    base = "192.168.1.", start = 50) {
  const used = new Set(devices.map((d) => d.wantedIp).filter(Boolean));
  let next = start;
  const plan = devices.map((d) => {
    let ip = d.wantedIp;
    if (!ip) { while (used.has(base + next)) next++; ip = base + next++; used.add(ip); }
    return { name: d.name, mac: d.mac, ip };
  });
  const dup = plan.filter((p, i) => plan.findIndex((q) => q.ip === p.ip) !== i);
  return { plan, conflicts: dup, applied: false as const, approvalRequired: true as const,
    note: "IP-terv; routerben rögzítése jóváhagyás után." };
}
// #26: DNS-egészség statisztika meresekbol.
export function dnsHealth(samples: { server: string; ms: number | null }[]) {
  const by = new Map<string, (number | null)[]>();
  for (const s of samples) (by.get(s.server) ?? by.set(s.server, []).get(s.server)!).push(s.ms);
  return [...by].map(([server, v]) => {
    const ok = v.filter((x): x is number => x !== null);
    return { server, queries: v.length, failures: v.length - ok.length,
      avgMs: ok.length ? r1(avg(ok)) : null,
      maxMs: ok.length ? Math.max(...ok) : null };
  }).sort((a, b) => (a.avgMs ?? 1e9) - (b.avgMs ?? 1e9));
}
// #27: szakadás-ok elkülönítés jelzésekből.
export function outageCause(signals: { lanUp: boolean; routerUp: boolean;
    wanUp: boolean; dnsUp: boolean }) {
  if (!signals.routerUp) return { cause: "router", detail: "A router nem válaszol (LAN-oldal)." };
  if (!signals.lanUp) return { cause: "lan", detail: "Helyi hálózati hiba a router előtt." };
  if (!signals.wanUp) return { cause: "szolgáltató", detail: "WAN/vonal hiba: szolgáltatói oldal gyanúja." };
  if (!signals.dnsUp) return { cause: "dns", detail: "Kapcsolat van, DNS nem válaszol." };
  return { cause: "nincs-hiba", detail: "Minden jelzés rendben." };
}
// #28: savszelesseg-trend (a merest a hivo vegzi, ritkán).
export function bandwidthTrend(samples: { t: string; downMbps: number; upMbps: number }[]) {
  if (!samples.length) return { ok: false as const, reason: "nincs mérés" };
  const down = samples.map((s) => s.downMbps), up = samples.map((s) => s.upMbps);
  const last = samples[samples.length - 1]!;
  return { ok: true as const, count: samples.length, avgDown: r1(avg(down)),
    avgUp: r1(avg(up)), minDown: Math.min(...down), lastDown: last.downMbps,
    degraded: last.downMbps < 0.6 * avg(down),
    note: "A mérés saját forgalmat generál; ritkán, forgalomkímélően futtatandó." };
}
// #29: eszközönkénti forgalom, oszinte hianyjeleszel.
export function trafficReport(rows: { id: string; bytes: number }[] | null) {
  if (!rows || !rows.length) return { available: false as const,
    note: "A router nem ad eszközönkénti forgalmi adatot (vagy nincs olvasat); nem találok ki számot." };
  const total = rows.reduce((s, r) => s + r.bytes, 0);
  return { available: true as const, totalBytes: total,
    top: [...rows].sort((a, b) => b.bytes - a.bytes).slice(0, 10)
      .map((r) => ({ id: r.id, sharePct: total ? r1(100 * r.bytes / total) : 0 })) };
}
// #30: vendégháló időzített terve kapuval.
export function guestWifiPlan(hours: number) {
  const h = clamp(hours, 1, 72);
  return { executed: false as const, approvalRequired: true as const, hours: h,
    steps: ["Vendégháló bekapcsolása jóváhagyás után, külön jelszóval",
      `Automatikus kikapcsolás ${h} óra múlva`, "Kikapcsolás readback-ellenőrzése"],
    note: "Terv; bekapcsolás nem történt." };
}
// #32: WPA2-AES átállás kompatibilitas (régi kliensek).
export function wpaCompatibility(clients: { id: string; security: string }[]) {
  const legacy = clients.filter((c) => /(tkip|wep|wpa(?!2|3))/i.test(c.security));
  return { legacy: legacy.map((c) => c.id), safe: legacy.length === 0,
    advice: legacy.length ? "Ezek az eszközök WPA2-AES only mellett lecsatlakozhatnak; előbb ellenőrizd oket."
      : "Nincs régi titkosítású kliens a listában." };
}
// #35: újraindítás-tervező (kritikus időszakban soha automatikusan).
export function routerRebootPlan(input: { hour: number; uptimeDays: number;
    problems?: boolean }) {
  const critical = input.hour >= 7 && input.hour <= 23;
  const warranted = !!input.problems || input.uptimeDays > 90;
  return { executed: false as const, approvalRequired: true as const,
    warranted, suggestedWindow: "01:00-05:00",
    advice: !warranted ? "Újraindítás nem indokolt (nincs probléma, uptime rendben)."
      : critical ? "Indokolt lehet, de most kritikus időszak van: éjjelre ütemezd, jóváhagyással."
      : "Éjjel, jóváhagyás után végrehajtható; automatikusan nem indul." };
}
// #39: MAC-randomizáció duplikátum-gyanú bizonytalanságjelöléssel.
export function macDuplicateSuspects(devices: { mac: string; name?: string }[]) {
  const byName = new Map<string, string[]>();
  for (const d of devices) if (d.name)
    (byName.get(normHu(d.name)) ?? byName.set(normHu(d.name), []).get(normHu(d.name))!).push(d.mac);
  const randomized = devices.filter((d) => {
    const first = parseInt(d.mac.slice(0, 2), 16);
    return Number.isFinite(first) && (first & 0x02) !== 0;
  }).map((d) => d.mac);
  return { sameNameMultipleMac: [...byName].filter(([, m]) => new Set(m).size > 1)
      .map(([name, macs]) => ({ name, macs: [...new Set(macs)] })),
    locallyAdministeredMacs: randomized,
    note: "Gyanú, nem bizonyíték: randomizált MAC esetén bizonytalansággal jelöljük." };
}

// ---------- Energia / fűtés / klíma (41-60) ----------
// #41, #42: kalibrálási offset külső szenzor alapján, korláttal, lépésenként,
// visszaállítási tervvel. A szelep továbbra is maga szabályoz; ez csak offset.
export function calibrationOffset(input: { thermostat: number; external: number;
    currentOffset?: number; maxOffset?: number; maxStep?: number }) {
  const maxOffset = clamp(input.maxOffset ?? 3, 0.5, 5);
  const maxStep = clamp(input.maxStep ?? 0.5, 0.1, 1);
  const current = input.currentOffset ?? 0;
  const rawTarget = r1(input.external - input.thermostat);
  const target = clamp(rawTarget, -maxOffset, maxOffset);
  const delta = clamp(target - current, -maxStep, maxStep);
  const next = r1(current + delta);
  return { rawTarget, targetOffset: target, capped: rawTarget !== target,
    currentOffset: current, nextOffset: next, step: r1(delta),
    maxOffset, maxStep, applied: false as const, approvalRequired: true as const,
    rollback: { restoreOffset: 0,
      steps: ["Offset visszaállítása 0-ra (gyári érték)",
        "Termosztát kijelzőjének ellenőrzése a külső szenzorral",
        "Ha eltérés marad, szenzorelhelyezés vizsgálata (#50)"] },
    text: `Kalibrálás: termosztát ${input.thermostat} °C, külső szenzor ${input.external} °C. ` +
      `Cél-offset ${target} °C${rawTarget !== target ? ` (korlátozva, nyers érték ${rawTarget} °C, max ±${maxOffset})` : ""}, ` +
      `egy lépésben ${current} -> ${next} °C (max lépés ${maxStep}). ` +
      `Alkalmazás jóváhagyással; visszaállítás: offset 0.` };
}
// #46, #79: harmatpont (Magnus) és penészkockázat.
export function dewPoint(tempC: number, humidityPct: number) {
  const rh = clamp(humidityPct, 1, 100);
  const a = 17.27, b = 237.7;
  const alpha = (a * tempC) / (b + tempC) + Math.log(rh / 100);
  const dp = (b * alpha) / (a - alpha);
  const margin = tempC - dp;
  const mold = rh >= 70 || margin < 3 ? "magas" : rh >= 60 || margin < 5 ? "közepes" : "alacsony";
  return { tempC, humidityPct: rh, dewPointC: r1(dp), marginC: r1(margin), moldRisk: mold,
    advice: mold === "magas" ? "Penész/párásodás kockázata magas: szellőztess, hideg sarkokat ellenőrizd."
      : mold === "közepes" ? "Páratartalom határértéken: szellőztetés javasolt."
      : "Harmatpont rendben, penészkockázat alacsony." };
}
// #43: hőkomfort-pontszám.
export function comfortScore(input: { tempC: number; humidityPct: number;
    fluctuationC?: number }) {
  let score = 100;
  score -= Math.abs(input.tempC - 21.5) * 12;
  if (input.humidityPct < 40) score -= (40 - input.humidityPct) * 0.8;
  if (input.humidityPct > 60) score -= (input.humidityPct - 60) * 1.2;
  score -= (input.fluctuationC ?? 0) * 6;
  const s = Math.round(clamp(score, 0, 100));
  return { score: s, label: s >= 85 ? "kiváló" : s >= 70 ? "jó" : s >= 50 ? "közepes" : "rossz",
    dew: dewPoint(input.tempC, input.humidityPct) };
}
// #44: ablaknyitásos túlfűtés-gyanú (valószínűség, nem bizonyíték).
export function windowOpenSuspect(series: { t: string; tempC: number }[],
    heatingOn = true) {
  if (series.length < 2) return { suspect: false, reason: "kevés mérés" };
  const sorted = [...series].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  let worst = 0;
  for (let i = 1; i < sorted.length; i++) {
    const mins = (Date.parse(sorted[i]!.t) - Date.parse(sorted[i - 1]!.t)) / 60000;
    if (mins > 0) worst = Math.max(worst,
      (sorted[i - 1]!.tempC - sorted[i]!.tempC) / mins * 10);
  }
  const suspect = heatingOn && worst >= 0.8;
  return { suspect, dropPer10Min: r2(worst), probability: suspect ? "valószínű" : "alacsony",
    advice: suspect ? "Gyors hőmérséklet-esés fűtés mellett: ablaknyitás gyanúja, fűtési szünet javasolt (ablakérzékelő nélkül csak valószínűség)."
      : "Nincs ablaknyitásra utaló gyors esés." };
}
// #45: távfűtés költségbecslés őszinte bizonytalansággal.
export function heatingCostEstimate(input: { meterKwh?: number; pricePerKwh?: number;
    lastBillFt?: number; degreeDaysRatio?: number }) {
  if (input.meterKwh !== undefined && input.pricePerKwh !== undefined)
    return { estimateFt: Math.round(input.meterKwh * input.pricePerKwh),
      basis: "mérőadat", uncertainty: "alacsony" };
  if (input.lastBillFt !== undefined)
    return { estimateFt: Math.round(input.lastBillFt * (input.degreeDaysRatio ?? 1)),
      basis: "előző számla arányosítva", uncertainty: "magas",
      note: "Mérő nélküli lakásban ez csak becslés, nem mért fogyasztás." };
  return { estimateFt: null, basis: "nincs adat", uncertainty: "ismeretlen",
    note: "Számla- vagy mérőadat nélkül nem becsülök összeget." };
}
// #47: fűtés-klíma ütközés.
export function heatCoolConflict(heatingOn: boolean, coolingOn: boolean) {
  return { conflict: heatingOn && coolingOn,
    advice: heatingOn && coolingOn ? "Fűtés és hűtés egyszerre fut: az egyiket állítsd le."
      : "Nincs fűtés-hűtés ütközés." };
}
// #48: éjszakai csökkentési javaslat.
export function nightSetback(dayTargetC: number, wakeHour = 6) {
  const night = Math.max(16, r1(dayTargetC - 2));
  return { dayTargetC, nightTargetC: night, preheatFromHour: (wakeHour + 23) % 24,
    note: "Kipróbálható profil; alkalmazás jóváhagyással, reggeli felfűtés 1 órával ébredés előtt." };
}
// #49: távollét mód fagyvédelemmel (terv, kapuval).
export function awayHeatingPlan(days: number, normalTargetC = 21) {
  const target = days >= 7 ? 12 : days >= 2 ? 16 : Math.max(16, normalTargetC - 3);
  return { executed: false as const, approvalRequired: true as const, days,
    targetC: Math.max(10, target), frostFloorC: 10,
    note: "Csökkentett célhőmérséklet alsó biztonsági korláttal (10 °C); beállítás jóváhagyással." };
}
// #50: szenzorelhelyezés értékelése görbékből.
export function sensorPlacement(input: { sensorSeries: number[];
    referenceSeries: number[] }) {
  const n = Math.min(input.sensorSeries.length, input.referenceSeries.length);
  if (n < 3) return { verdict: "kevés adat", biasC: null, volatilityRatio: null };
  const s = input.sensorSeries.slice(0, n), ref = input.referenceSeries.slice(0, n);
  const bias = avg(s) - avg(ref);
  const vol = (a: number[]) => avg(a.slice(1).map((v, i) => Math.abs(v - a[i]!)));
  const ratio = vol(ref) > 0 ? vol(s) / vol(ref) : 1;
  const verdict = bias > 1.5 ? "radiátorhoz túl közeli szenzor gyanúja (tartósan melegebb)"
    : bias < -1.5 ? "huzatos/hideg hely gyanúja (tartósan hidegebb)"
    : ratio > 2 ? "ingadozó görbe: huzat vagy közvetlen hőhatás gyanúja"
    : "elhelyezés rendben lévőnek látszik";
  return { verdict, biasC: r2(bias), volatilityRatio: r2(ratio) };
}
// #51: Wi-Fi hőmérő elem- és jelfigyelése.
export function sensorWatch(sensors: { id: string; battery?: number; rssi?: number;
    lastSeenMinAgo?: number }[]) {
  return sensors.map((s) => ({ id: s.id,
    warnings: [...(s.battery !== undefined && s.battery <= 20 ? [`elem ${s.battery}%`] : []),
      ...(s.rssi !== undefined && s.rssi < -80 ? [`gyenge jel ${s.rssi} dBm`] : []),
      ...(s.lastSeenMinAgo !== undefined && s.lastSeenMinAgo > 60
        ? [`${s.lastSeenMinAgo} perce nem jelentkezett`] : [])] }))
    .filter((s) => s.warnings.length);
}
// #52: napi hőingadozás-riport.
export function dailyTempReport(rooms: Record<string, number[]>) {
  return Object.entries(rooms).map(([room, v]) => {
    if (!v.length) return { room, min: null, max: null, avg: null, swing: null, anomaly: false };
    const swing = Math.max(...v) - Math.min(...v);
    return { room, min: r1(Math.min(...v)), max: r1(Math.max(...v)),
      avg: r1(avg(v)), swing: r1(swing), anomaly: swing > 4 };
  });
}
// #53: fűtési anomália (alulfűtés / lassú felfűtés).
export function heatingAnomaly(input: { targetC: number; seriesC: number[];
    hours: number }) {
  if (!input.seriesC.length) return { anomaly: false, reason: "nincs mérés" };
  const last = input.seriesC[input.seriesC.length - 1]!;
  const rise = last - input.seriesC[0]!;
  const under = last < input.targetC - 2;
  const slow = input.hours >= 2 && rise < 0.5 && under;
  return { anomaly: under || slow, lastC: last, riseC: r1(rise),
    possibleCauses: under ? ["szelep/radiátor hiba", "ablak nyitva", "szenzorhiba",
      "távfűtés gyenge"] : [],
    advice: slow ? "Lassú felfűtés és tartós alulfűtés: szelep és radiátor ellenőrzése javasolt."
      : under ? "Tartós alulfűtés a célhoz képest." : "Fűtés rendben lévőnek látszik." };
}
// #54: standby-fogyasztás vadászat éjszakai alapból.
export function standbyHunt(devices: { id: string; nightW: number }[],
    thresholdW = 10) {
  const suspects = devices.filter((d) => d.nightW > thresholdW)
    .sort((a, b) => b.nightW - a.nightW);
  const totalW = devices.reduce((s, d) => s + d.nightW, 0);
  return { totalNightW: r1(totalW), suspects,
    yearlyKwhIfAlways: r1(totalW * 24 * 365 / 1000),
    note: "Csak fogyasztásmérős konnektorral mért eszközökre érvényes." };
}
// #55: mosógép/szárító kész jelzés fogyasztási görbéből.
export function applianceDone(powerW: number[], runningThresholdW = 20,
    idleSamples = 3) {
  const wasRunning = powerW.some((w) => w > runningThresholdW);
  const tail = powerW.slice(-idleSamples);
  const idle = tail.length === idleSamples && tail.every((w) => w <= runningThresholdW);
  return { done: wasRunning && idle, wasRunning,
    note: wasRunning && idle ? "A fogyasztás tartósan lecsökkent: kész a program."
      : "Még nem kész, vagy nem indult el." };
}
// #56: nagyfogyasztó ütemezési terv kapuval, kézi felülbírálással.
export function scheduleLargeConsumer(input: { device: string; powerW: number;
    startHour: number; durationH: number; controllable: boolean }) {
  if (!input.controllable) return { executed: false as const, schedulable: false,
    note: `${input.device} nem vezérelhető/mérhető: ütemezést nem vállalok.` };
  return { executed: false as const, approvalRequired: true as const, schedulable: true,
    device: input.device, startHour: input.startHour,
    endHour: (input.startHour + input.durationH) % 24,
    energyKwh: r2(input.powerW * input.durationH / 1000),
    note: "Terv jóváhagyással; kézi felülbírálás mindig lehetséges." };
}
// #57: villanyszámla-előrejelzés mérőállásból.
export function electricityForecast(input: { prevReading: number; reading: number;
    pricePerKwh: number; fixedFt?: number; daysElapsed?: number; daysInPeriod?: number }) {
  const used = Math.max(0, input.reading - input.prevReading);
  const projected = input.daysElapsed && input.daysInPeriod
    ? used / input.daysElapsed * input.daysInPeriod : used;
  return { usedKwh: r1(used), projectedKwh: r1(projected),
    estimateFt: Math.round(projected * input.pricePerKwh + (input.fixedFt ?? 0)),
    note: "Becslés kézzel bevitt mérőállás és díjszabás alapján." };
}
// #58: számlatrend és kiugrás.
export function billTrend(bills: { month: string; amountFt: number }[]) {
  if (!bills.length) return { ok: false as const, reason: "nincs számlaadat" };
  const amounts = bills.map((b) => b.amountFt);
  const mean = avg(amounts);
  const spikes = bills.filter((b) => b.amountFt > mean * 1.4);
  return { ok: true as const, avgFt: Math.round(mean),
    lastFt: bills[bills.length - 1]!.amountFt, spikes,
    advice: spikes.length ? "Kiugró hónap(ok): fogyasztás/számlahiba ellenőrzése javasolt."
      : "Nincs kiugró hónap." };
}
// #59: szellőztetési javaslat páratartalom alapján (CO2 nélkül, korláttal).
export function ventilationAdvice(tempC: number, humidityPct: number,
    outdoorTempC?: number) {
  const dew = dewPoint(tempC, humidityPct);
  const need = humidityPct >= 60;
  return { ventilate: need, dew,
    minutes: need ? (humidityPct >= 75 ? 15 : 10) : 0,
    note: "CO2-szenzor nélkül csak páratartalom/hőmérséklet alapján" +
      (outdoorTempC !== undefined && outdoorTempC < 0 ? "; kint fagy van, rövid, intenzív szellőztetés javasolt." : ".") };
}
// #60: hőveszteség-gyanús szoba (gyorsabb hűlés), bizonyíték nélkül.
export function heatLossSuspects(coolingPerHour: Record<string, number>) {
  const entries = Object.entries(coolingPerHour).sort((a, b) => b[1] - a[1]);
  if (entries.length < 2) return { suspects: [], note: "Legalább 2 szoba görbéje kell." };
  const median = entries[Math.floor(entries.length / 2)]![1];
  return { suspects: entries.filter(([, v]) => v > median * 1.5)
      .map(([room, v]) => ({ room, coolingPerHour: v })),
    note: "Gyanú a görbékből; hőhíd bizonyításához hőkamera kellene." };
}

// ---------- Otthoni biztonság / érzékelők (61-80) ----------
export interface AlertItem { id: string; title: string; severity?: string;
  t?: string; key?: string; acked?: boolean; }
// #72, #85: riasztási prioritás, spam-összevonás, csendes időszak.
export function alertPriority(alert: AlertItem): "kritikus" | "fontos" | "tájékoztató" {
  const s = normHu(`${alert.severity ?? ""} ${alert.title}`);
  if (/(kritikus|critical|fust|smoke|co\b|szenmonoxid|szivargas|leak|viz|tuz|fire|fagy)/.test(s))
    return "kritikus";
  if (/(fontos|warning|figyelmeztetes|offline|nyitva|elem|battery)/.test(s)) return "fontos";
  return "tájékoztató";
}
export function dedupeAlerts(alerts: AlertItem[], windowMin = 60) {
  const groups = new Map<string, AlertItem[]>();
  for (const a of alerts) {
    const key = a.key ?? normHu(a.title);
    const arr = groups.get(key) ?? [];
    const last = arr[arr.length - 1];
    if (!last || !a.t || !last.t ||
        Math.abs(Date.parse(a.t) - Date.parse(last.t)) <= windowMin * 60000) arr.push(a);
    else groups.set(`${key}#${arr.length}`, [a]);
    if (!groups.has(key)) groups.set(key, arr);
  }
  return [...groups.values()].map((arr) => ({ title: arr[0]!.title,
    count: arr.length, priority: alertPriority(arr[0]!),
    first: arr[0]!.t ?? null, last: arr[arr.length - 1]!.t ?? null,
    text: arr.length > 1 ? `${arr[0]!.title} (${arr.length}x összevonva)` : arr[0]!.title }))
    .sort((a, b) => ({ kritikus: 0, fontos: 1, "tájékoztató": 2 }[a.priority] -
      { kritikus: 0, fontos: 1, "tájékoztató": 2 }[b.priority]));
}
export function notificationBatch(alerts: AlertItem[], hour: number,
    quietFrom = 23, quietTo = 7) {
  const quiet = quietFrom > quietTo ? (hour >= quietFrom || hour < quietTo)
    : (hour >= quietFrom && hour < quietTo);
  const deduped = dedupeAlerts(alerts);
  return { quiet, sendNow: deduped.filter((a) => !quiet || a.priority === "kritikus"),
    deferred: deduped.filter((a) => quiet && a.priority !== "kritikus"),
    note: quiet ? "Csendes időszak: csak kritikus riasztás megy ki azonnal." : "Nincs csendes időszak." };
}
// #61: nyitva hagyott ajtó/ablak.
export function openContactAlerts(contacts: { id: string; open: boolean;
    openMinutes: number }[], opts: { away?: boolean; night?: boolean;
    limitMin?: number } = {}) {
  const limit = opts.limitMin ?? (opts.away || opts.night ? 5 : 30);
  return contacts.filter((c) => c.open && c.openMinutes > limit)
    .map((c) => ({ id: c.id, openMinutes: c.openMinutes,
      text: `${c.id} ${c.openMinutes} perce nyitva${opts.away ? " távollétben" : opts.night ? " éjszaka" : ""}.` }));
}
// #62: vízszivárgás-érzékelő állapot (hardver megléte esetén).
export function leakAlerts(sensors: { id: string; wet?: boolean; online: boolean }[]) {
  return sensors.filter((s) => s.wet || !s.online).map((s) => ({
    id: s.id, priority: "kritikus" as const,
    text: s.wet ? `VÍZSZIVÁRGÁS: ${s.id} nedvességet jelez!`
      : `Szivárgásérzékelő offline: ${s.id} (nem tud védeni).` }));
}
// #63: füst/CO érzékelő állapot (tanúsított riasztót nem helyettesít).
export function smokeCoStatus(sensors: { id: string; online: boolean;
    battery?: number; alarm?: boolean }[]) {
  return { alerts: sensors.filter((s) => s.alarm || !s.online ||
      (s.battery !== undefined && s.battery <= 20)).map((s) => ({
      id: s.id, priority: s.alarm ? "kritikus" as const : "fontos" as const,
      text: s.alarm ? `RIASZTÁS: ${s.id}!` : !s.online ? `${s.id} offline.`
        : `${s.id} eleme alacsony (${s.battery}%).` })),
    note: "Állapotfigyelés; a tanúsított füst/CO riasztót nem helyettesíti." };
}
// #64: éjszakai mozgásanomália.
export function nightMotionAnomaly(events: { t: string; id: string }[],
    usualHours = [6, 23]) {
  return events.filter((e) => {
    const h = new Date(e.t).getHours();
    return h < usualHours[0]! || h >= usualHours[1]!;
  }).map((e) => ({ ...e, note: "Szokatlan időpontú mozgás; vendég/háziállat téves riasztást okozhat." }));
}
// #65: kameraesemény-összegzés terve (kamera nélkül needs-hardware).
export function cameraEventPlan(hasCamera: boolean, events: string[] = []) {
  if (!hasCamera) return { available: false as const,
    note: "Nincs integrált kamera; esemény-összegzés hardver nélkül nem működik." };
  return { available: true as const, count: events.length,
    summary: events.slice(0, 10), note: "Felvételek külső küldése nélkül, csak helyi összegzés." };
}
// #66: zárállapot-ellenőrzés távollétkor (zárás csak kifejezett paranccsal).
export function lockCheckPlan(locks: { id: string; locked: boolean }[], away: boolean) {
  const open = locks.filter((l) => !l.locked);
  return { executed: false as const, openLocks: open.map((l) => l.id),
    alert: away && open.length ? `Távollétben nyitott zár: ${open.map((l) => l.id).join(", ")}` : null,
    note: "Zárás csak kifejezett paranccsal, automatikusan soha." };
}
// #67: elfelejtett hőtermelő eszköz gyanúja fogyasztásból.
export function forgottenHeater(devices: { id: string; powerW: number;
    onMinutes: number }[]) {
  return devices.filter((d) => d.powerW >= 800 && d.onMinutes >= 60)
    .map((d) => ({ id: d.id, powerW: d.powerW, onMinutes: d.onMinutes,
      text: `${d.id} ${d.onMinutes} perce ${d.powerW} W-ot fogyaszt: elfelejtett hőtermelő (vasaló/hősugárzó) gyanúja.` }));
}
// #68: fagy- és csőtörés-kockázat.
export function frostRisk(tempC: number, hoursBelow = 0) {
  const level = tempC <= 5 ? "kritikus" : tempC <= 10 ? "fontos" : "rendben";
  return { tempC, level, hoursBelow,
    advice: level === "kritikus" ? "Sürgős: fagy/csőtörés kockázata, fűtés ellenőrzése azonnal."
      : level === "fontos" ? "Alacsony beltéri hőmérséklet: fűtés ellenőrzése javasolt."
      : "Nincs fagy kockázat." };
}
// #70, #77: kritikus érzékelő offline / eltűnés eszkaláció.
export function criticalOfflineAlerts(entities: HaEntity[],
    offlineHours: Record<string, number> = {}) {
  return entities.filter((e) => isCriticalEntity(e) &&
    ["unavailable", "unknown"].includes(estate(e)))
    .map((e) => ({ id: eid(e),
      escalated: (offlineHours[eid(e)] ?? 0) >= 24,
      text: `Kritikus érzékelő offline: ${eid(e)}${(offlineHours[eid(e)] ?? 0) >= 24 ? " (24+ órája, eszkalálva)" : ""}.` }));
}
// #71: vendég/takarító mód terve időkorláttal.
export function guestModePlan(hours: number) {
  const h = clamp(hours, 1, 24);
  return { executed: false as const, approvalRequired: true as const, hours: h,
    paused: ["nem kritikus riasztások", "érzékeny automatizálások"],
    neverPaused: ["füst/CO", "vízszivárgás", "fagyvédelem"],
    note: `${h} óra után automatikusan visszaáll; kritikus védelem soha nem szünetel.` };
}
// #73: hamis riasztás küszöb-módosítási javaslat jóváhagyással.
export function falseAlarmProposal(input: { alertTitle: string; falseCount: number;
    currentThreshold: number }) {
  const suggested = input.falseCount >= 3
    ? r1(input.currentThreshold * 1.25) : input.currentThreshold;
  return { applied: false as const, approvalRequired: true as const,
    currentThreshold: input.currentThreshold, suggestedThreshold: suggested,
    note: input.falseCount >= 3
      ? "Visszatérő téves jelzés: küszöb emelése javasolt, csak visszaigazolással."
      : "Kevés téves jelzés, küszöb módosítása nem indokolt." };
}
// #74, #75: elhagyási ellenőrzőlista és éjszakai biztonsági kör.
export function leavingChecklist(input: { openContacts?: string[]; openLocks?: string[];
    heatingTargetC?: number; criticalOffline?: string[]; heaterSuspects?: string[] }) {
  const issues = [...(input.openContacts ?? []).map((c) => `nyitva: ${c}`),
    ...(input.openLocks ?? []).map((l) => `nyitott zár: ${l}`),
    ...(input.criticalOffline ?? []).map((c) => `kritikus offline: ${c}`),
    ...(input.heaterSuspects ?? []).map((h) => `hőtermelő gyanú: ${h}`),
    ...(input.heatingTargetC !== undefined && input.heatingTargetC < 10
      ? [`fűtés cél ${input.heatingTargetC} °C fagyveszélyes`] : [])];
  return { ok: issues.length === 0, issues,
    text: issues.length ? `Indulás előtt ellenőrizd: ${issues.join("; ")}.`
      : "Minden rendben: ablak, zár, fűtés, kritikus eszközök." };
}
export const nightSecurityRound = (input: Parameters<typeof leavingChecklist>[0]) => {
  const r = leavingChecklist(input);
  return { ...r, silent: r.ok,
    text: r.ok ? "" : `Éjszakai biztonsági kör: ${r.issues.join("; ")}.` };
};
// #76: vészhelyzeti értesítési lánc terve (segélyhívás ígérete nélkül).
export function emergencyChainPlan(contacts: string[]) {
  return { executed: false as const, approvalRequired: true as const, contacts,
    note: contacts.length ? "Kritikus eseménynél az előre jóváhagyott személy értesíthető; automatikus segélyhívást nem ígérünk."
      : "Nincs jóváhagyott értesítendő személy rögzítve." };
}
// #78: beltéri levegőminőség küszöbök (szenzor esetén).
export function airQuality(input: { co2Ppm?: number; pm25?: number }) {
  if (input.co2Ppm === undefined && input.pm25 === undefined)
    return { available: false as const, note: "Nincs CO2/PM szenzor adat; levegőminőséget nem találok ki." };
  const warnings: string[] = [];
  if ((input.co2Ppm ?? 0) > 1000) warnings.push(`CO2 magas (${input.co2Ppm} ppm): szellőztess.`);
  if ((input.pm25 ?? 0) > 35) warnings.push(`PM2.5 magas (${input.pm25} µg/m³).`);
  return { available: true as const, warnings,
    label: warnings.length ? "szellőztetés javasolt" : "rendben" };
}
// #80: biztonsági eseménynapló export (időrendi, kereshető szöveg).
export function securityLogExport(alerts: AlertItem[]) {
  const sorted = [...alerts].sort((a, b) => Date.parse(a.t ?? "") - Date.parse(b.t ?? ""));
  return sorted.map((a) => `${a.t ?? "?"} [${alertPriority(a)}] ${a.title}` +
    `${a.acked ? " (nyugtázva)" : ""}`).join("\n");
}

// ---------- Kényelem, karbantartás, jelentések (81-100) ----------
export interface InventoryDevice { name: string; mac?: string; ip?: string;
  room?: string; type?: string; source?: string; online?: boolean; battery?: number;
  batteryType?: string; }
// #81, #100: egységes eszközleltár összefűzés + szobánkénti térkép-adat.
export function deviceInventory(lists: InventoryDevice[][]) {
  const byKey = new Map<string, InventoryDevice & { sources: string[] }>();
  for (const list of lists) for (const d of list) {
    const key = (d.mac ?? d.ip ?? normHu(d.name)).toLowerCase();
    const cur = byKey.get(key);
    if (cur) { cur.sources.push(d.source ?? "?");
      cur.room ??= d.room; cur.ip ??= d.ip; cur.online ??= d.online; }
    else byKey.set(key, { ...d, sources: [d.source ?? "?"] });
  }
  const devices = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, "hu"));
  const rooms: Record<string, typeof devices> = {};
  for (const d of devices) (rooms[d.room ?? "(nincs szoba)"] ??= []).push(d);
  return { devices, rooms, total: devices.length,
    offline: devices.filter((d) => d.online === false).map((d) => d.name) };
}
// #82: elemcsere-bevásárlólista bizonytalan típus jelölésével.
export function batteryShoppingList(devices: InventoryDevice[], threshold = 20) {
  return devices.filter((d) => (d.battery ?? 100) <= threshold)
    .map((d) => ({ device: d.name, level: d.battery,
      batteryType: d.batteryType ?? "ismeretlen típus - ellenőrizd a készüléken" }));
}
// #83: garancia-lejárat figyelés.
export function warrantyWatch(items: { device: string; warrantyUntil: string }[],
    now = new Date().toISOString()) {
  return items.map((i) => ({ device: i.device,
    daysLeft: Math.floor(daysBetween(now, i.warrantyUntil)) }))
    .filter((i) => i.daysLeft <= 90)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
// #84: karbantartási ütemezés számítás.
export function maintenanceSchedule(tasks: { name: string; intervalDays: number;
    lastDone?: string }[], now = new Date().toISOString()) {
  return tasks.map((t) => {
    if (!t.lastDone) return { name: t.name, nextDue: null, overdueDays: null,
      status: "nincs rögzített utolsó elvégzés" };
    const dueMs = Date.parse(t.lastDone) + t.intervalDays * DAY;
    const overdue = Math.floor((Date.parse(now) - dueMs) / DAY);
    return { name: t.name, nextDue: new Date(dueMs).toISOString().slice(0, 10),
      overdueDays: Math.max(0, overdue),
      status: overdue > 0 ? `lejárt ${overdue} napja` : overdue === 0 ? "ma esedékes"
        : `${-overdue} nap múlva esedékes` };
  }).sort((a, b) => (b.overdueDays ?? -1) - (a.overdueDays ?? -1));
}
// #87: heti otthoni jelentés szöveg.
export function weeklyReport(input: { haHealthPct?: number; unavailable?: number;
    routerScore?: number; avgTempC?: number; avgHumidity?: number;
    criticalAlerts?: number; maintenanceDue?: string[] }) {
  const lines = ["Heti otthoni jelentés:"];
  if (input.haHealthPct !== undefined)
    lines.push(`- HA egészség: ${input.haHealthPct}% (${input.unavailable ?? 0} unavailable)`);
  if (input.routerScore !== undefined) lines.push(`- Router audit: ${input.routerScore}/100`);
  if (input.avgTempC !== undefined)
    lines.push(`- Átlag hőmérséklet: ${input.avgTempC} °C, páratartalom: ${input.avgHumidity ?? "?"}%`);
  lines.push(`- Kritikus riasztás: ${input.criticalAlerts ?? 0}`);
  if (input.maintenanceDue?.length)
    lines.push(`- Esedékes karbantartás: ${input.maintenanceDue.join(", ")}`);
  return lines.join("\n");
}
// #88: havi jelentés trendekkel.
export function monthlyReport(input: { billsFt?: number[]; criticalAlerts?: number;
    maintenanceDone?: string[]; avgTempC?: number }) {
  const trend = input.billsFt?.length ? billTrend(
    input.billsFt.map((amountFt, i) => ({ month: String(i + 1), amountFt }))) : null;
  return ["Havi energia- és biztonsági jelentés:",
    trend?.ok ? `- Számlaátlag: ${trend.avgFt} Ft, utolsó: ${trend.lastFt} Ft` +
      `${trend.spikes.length ? ", kiugró hónap van" : ""}` : "- Számlaadat nincs",
    `- Kritikus riasztás: ${input.criticalAlerts ?? 0}`,
    `- Elvégzett karbantartás: ${input.maintenanceDone?.join(", ") || "nincs rögzítve"}`,
    ...(input.avgTempC !== undefined ? [`- Átlag hőmérséklet: ${input.avgTempC} °C`] : []),
  ].join("\n");
}
// #89: automatizálás hatásmérése előtte/utána.
export function automationEffect(before: number, after: number, label = "riasztás") {
  const delta = after - before;
  return { before, after, delta,
    pctChange: before ? r1(100 * delta / before) : null,
    verdict: delta < 0 ? `javulás: ${-delta} ${label}val kevesebb`
      : delta > 0 ? `romlás: ${delta} ${label}val több` : "nincs változás" };
}
// #90: javaslatpróba visszaállítással (terv).
export function trialPlan(name: string, trialDays = 7) {
  return { executed: false as const, approvalRequired: true as const, name, trialDays,
    steps: ["Jelenlegi állapot mentése (visszaállítási pont)",
      `Próba ${trialDays} napig, hatásméréssel (#89)`,
      "Próba végén döntés: megtartás vagy automatikus visszaállítás"] };
}
// #91: magyar otthoni parancs-értelmezés, veszélyes művelet kizárásával.
export function voiceCommandParse(text: string) {
  const t = normHu(text);
  if (/(zar|lock|riaszt|kapu|garage)/.test(t))
    return { allowed: false, action: null, reason: "veszélyes művelet hangparanccsal nem indítható" };
  const temp = nums(t)[0];
  if (/(futes|termosztat)/.test(t) && temp !== undefined)
    return { allowed: true, action: { type: "set-temperature", value: clamp(temp, 10, 28) },
      reason: "hőmérséklet-parancs értelmezve (alkalmazás a hívó feladata, jóváhagyással)" };
  if (/(lampa|vilagitas|feny)/.test(t))
    return { allowed: true, action: { type: /ki|kapcsold le/.test(t) ? "light-off" : "light-on" },
      reason: "világítás-parancs értelmezve" };
  return { allowed: false, action: null, reason: "nem ismert otthoni parancs" };
}
// #92: jelenlét mód helyi feldolgozással.
export function presenceMode(signals: { phoneOnLan: boolean; motionRecent?: boolean }) {
  const home = signals.phoneOnLan || !!signals.motionRecent;
  return { mode: home ? "otthon" : "távollét", localOnly: true as const,
    note: "Helyi jelzésekből, helyadat külső küldése nélkül; bizonytalanság lehetséges." };
}
// #93: naptár alapú otthoni mód profil.
export function calendarMode(dayType: "munkanap" | "szabadsag" | "vendegseg" | string) {
  const profiles: Record<string, { heatingOffsetC: number; quietAlerts: boolean }> = {
    munkanap: { heatingOffsetC: 0, quietAlerts: false },
    szabadsag: { heatingOffsetC: -3, quietAlerts: false },
    vendegseg: { heatingOffsetC: 1, quietAlerts: true } };
  return { dayType, ...(profiles[normHu(dayType)] ?? profiles.munkanap!),
    note: "Profil-javaslat; alkalmazás jóváhagyással." };
}
// #94: időjárás alapú szellőzés/redőny javaslat (motor nélkül tájékoztatás).
export function weatherAdvice(input: { outdoorTempC: number; rain?: boolean;
    indoorTempC: number; hasMotorBlinds?: boolean }) {
  const advice: string[] = [];
  if (input.outdoorTempC < input.indoorTempC - 3 && !input.rain)
    advice.push("Szellőztetésre alkalmas: kint hűvösebb van, eső nem várható.");
  if (input.outdoorTempC > 28 && input.indoorTempC > 25)
    advice.push(input.hasMotorBlinds ? "Redőny leengedése javasolt túlmelegedés ellen."
      : "Árnyékolás javasolt (motoros redőny nélkül csak tájékoztatás).");
  if (input.rain) advice.push("Eső várható: ablakok zárása javasolt.");
  return { advice: advice.length ? advice : ["Nincs külön időjárási javaslat."] };
}
// #95: világítási jelenet napszak szerint (terv).
export function lightScenePlan(hour: number) {
  const scene = hour >= 6 && hour < 9 ? { name: "reggeli", brightnessPct: 80, kelvin: 4000 }
    : hour >= 18 && hour < 23 ? { name: "esti", brightnessPct: 50, kelvin: 2700 }
    : hour >= 23 || hour < 6 ? { name: "éjszakai", brightnessPct: 10, kelvin: 2200 }
    : { name: "nappali", brightnessPct: 100, kelvin: 5000 };
  return { ...scene, executed: false as const,
    note: "Jelenet-terv; alkalmazás csak vezérelhető lámpák esetén, jóváhagyással." };
}
// #96, #97: redőny / robotporszívó terv hardver-kapuval.
export function blindPlan(hasMotorBlinds: boolean, indoorTempC: number) {
  if (!hasMotorBlinds) return { available: false as const,
    note: "Nincs motoros redőny: automatizálás hardver nélkül nem működik." };
  return { available: true as const, executed: false as const,
    action: indoorTempC > 26 ? "leengedés javasolt" : "nincs teendő" };
}
export function robotVacuumPlan(hasRobot: boolean, homeEmpty: boolean) {
  if (!hasRobot) return { available: false as const,
    note: "Nincs integrált robotporszívó." };
  return { available: true as const, executed: false as const,
    action: homeEmpty ? "takarítás indítható távollétben, jóváhagyással"
      : "lakás nem üres: takarítás nem indul" };
}
// #98: növényöntözési emlékeztető.
export function plantWatering(input: { moisturePct?: number; daysSinceWatered?: number;
    sensorOk?: boolean }) {
  if (input.sensorOk === false)
    return { water: null, note: "Talajnedvesség-szenzor hibás: kézi ellenőrzést kérj, ne öntözz vakon." };
  if (input.moisturePct !== undefined)
    return { water: input.moisturePct < 30,
      note: input.moisturePct < 30 ? `Talaj száraz (${input.moisturePct}%): öntözés esedékes.`
        : `Talajnedvesség rendben (${input.moisturePct}%).` };
  return { water: (input.daysSinceWatered ?? 0) >= 4,
    note: "Ütemezés alapján (szenzor nélkül becslés)." };
}
// #99: fogyóeszköz-készlet figyelés kézi bevitelből.
export function consumablesWatch(items: { name: string; stock: number;
    threshold: number }[]) {
  return items.filter((i) => i.stock <= i.threshold)
    .map((i) => ({ name: i.name, stock: i.stock,
      text: `${i.name} készlet alacsony (${i.stock} db): bevásárlólistára javasolt.` }));
}
// #100: szobánkénti térkép-adat WebUI-hoz.
export function roomMapData(devices: InventoryDevice[],
    temps: Record<string, number> = {}, alerts: AlertItem[] = []) {
  const inv = deviceInventory([devices]);
  return Object.entries(inv.rooms).map(([room, devs]) => ({ room,
    devices: devs.map((d) => d.name), tempC: temps[room] ?? null,
    offline: devs.filter((d) => d.online === false).length,
    alerts: alerts.filter((a) => normHu(a.title).includes(normHu(room))).length }));
}

// ---------- Lefedettség 1-100 ----------
const P = (id: number, title: string, status: ProposalStatus, fn: string): ProposalA =>
  ({ id, title, status, fn });
export const PROPOSALS_A: ProposalA[] = [
  P(1, "HA entitás-egészség áttekintő", "implemented", "haHealth"),
  P(2, "FordPass frissítés jóváhagyással", "prepared-gated", "updatePlan"),
  P(3, "Növény szenzor elemcsere-folyamat", "implemented", "batteryForecast"),
  P(4, "HA mentés visszaállítási próba", "prepared-gated", "backupRestorePlan"),
  P(5, "HA frissítési ablak tervező", "implemented", "updatePlan"),
  P(6, "Unavailable-ok csoportosítása", "implemented", "haHealth"),
  P(7, "Entitás- és terület-takarító javaslat", "implemented", "entityCleanup"),
  P(8, "Automatizálás-ütközés detektor", "implemented", "automationConflicts"),
  P(9, "Automatizálás dry-run mód", "implemented", "automationDryRun"),
  P(10, "HA naplóhiba-összegző", "implemented", "summarizeHaLog"),
  P(11, "Zigbee hálótérkép és jelerősség", "implemented", "zigbeeHealth"),
  P(12, "Wi-Fi eszközök elérhetőség-figyelése", "implemented", "availabilityReport"),
  P(13, "Entitásérték-anomália jelzés", "implemented", "sensorAnomalies"),
  P(14, "Telegram HA-parancs allowlist", "implemented", "haCommandAllowed"),
  P(15, "WebUI HA-kártyák szinkronban", "implemented", "mergeAckState"),
  P(16, "HA API-token higiénia", "implemented", "tokenInventory"),
  P(17, "Integrációs hitelesítés-lejárat figyelés", "implemented", "authExpiryWatch"),
  P(18, "Recorder/adatbázis optimalizálási javaslat", "implemented", "recorderReport"),
  P(19, "Eszköz-firmware frissítési lista", "prepared-gated", "updatePlan"),
  P(20, "HA konfigurációváltozás-napló", "implemented", "configDiff"),
  P(21, "Optimalizálási terv alkalmazása jóváhagyással", "prepared-gated", "routerApplyPlan"),
  P(22, "Wi-Fi csatorna-interferencia mérés", "implemented", "channelRecommendation"),
  P(23, "2,4/5 GHz klienseloszlás elemzés", "implemented", "bandDistribution"),
  P(24, "Ismeretlen LAN-eszköz riasztás", "implemented", "unknownDevices"),
  P(25, "DHCP-foglalási javaslatok", "prepared-gated", "dhcpPlan"),
  P(26, "DNS-egészség figyelés", "implemented", "dnsHealth"),
  P(27, "Internetszakadás-ok elkülönítés", "implemented", "outageCause"),
  P(28, "Ütemezett sávszélesség-mérés", "implemented", "bandwidthTrend"),
  P(29, "Eszközönkénti forgalomkép", "implemented", "trafficReport"),
  P(30, "Vendégháló időzített kezelése", "prepared-gated", "guestWifiPlan"),
  P(31, "WPS-állapot ellenőrzés", "implemented", "routerAudit"),
  P(32, "WPA2-AES átállás kompatibilitás-ellenőrzése", "implemented", "wpaCompatibility"),
  P(33, "Telekom hotspot állapotfigyelés", "implemented", "routerAudit"),
  P(34, "Router firmware-figyelés", "prepared-gated", "updatePlan"),
  P(35, "Router-újraindítás tervező", "prepared-gated", "routerRebootPlan"),
  P(36, "Porttovábbítás-audit", "implemented", "routerAudit"),
  P(37, "UPnP-audit", "implemented", "routerAudit"),
  P(38, "Távoli elérés audit", "implemented", "routerAudit"),
  P(39, "MAC-randomizáció kezelése", "implemented", "macDuplicateSuspects"),
  P(40, "Routerkonfig-változás napló", "implemented", "configDiff"),
  P(41, "Tuya termosztát automatikus kalibrálása", "implemented", "calibrationOffset"),
  P(42, "Kalibrálási korlát és visszaállítás", "implemented", "calibrationOffset"),
  P(43, "Szobánkénti hőkomfort-pontszám", "implemented", "comfortScore"),
  P(44, "Ablaknyitásos túlfűtés detektor", "implemented", "windowOpenSuspect"),
  P(45, "Távfűtés költségbecslés korlátokkal", "implemented", "heatingCostEstimate"),
  P(46, "Harmatpont- és penészkockázat jelzés", "implemented", "dewPoint"),
  P(47, "Fűtés-klíma ütközésvédelem", "implemented", "heatCoolConflict"),
  P(48, "Éjszakai hőmérséklet-csökkentési javaslat", "implemented", "nightSetback"),
  P(49, "Távollét fűtési mód fagyvédelemmel", "prepared-gated", "awayHeatingPlan"),
  P(50, "Szenzorelhelyezés értékelése", "implemented", "sensorPlacement"),
  P(51, "Wi-Fi hőmérők elem- és jelfigyelése", "implemented", "sensorWatch"),
  P(52, "Napi hőingadozás-riport", "implemented", "dailyTempReport"),
  P(53, "Fűtési anomália észlelése", "implemented", "heatingAnomaly"),
  P(54, "Standby-fogyasztás vadászat", "implemented", "standbyHunt"),
  P(55, "Mosógép/szárító kész jelzés", "implemented", "applianceDone"),
  P(56, "Nagyfogyasztók ütemezése", "prepared-gated", "scheduleLargeConsumer"),
  P(57, "Villanyszámla-előrejelzés mérőállásból", "implemented", "electricityForecast"),
  P(58, "MVM számla és fogyasztás összevetése", "implemented", "billTrend"),
  P(59, "Szellőztetési javaslat páratartalom alapján", "implemented", "ventilationAdvice"),
  P(60, "Hőveszteség-gyanús helyek következtetése", "implemented", "heatLossSuspects"),
  P(61, "Nyitva hagyott ajtó/ablak riasztás", "implemented", "openContactAlerts"),
  P(62, "Vízszivárgás-érzékelés integráció", "implemented", "leakAlerts"),
  P(63, "Füst/CO érzékelő állapotfigyelés", "implemented", "smokeCoStatus"),
  P(64, "Éjszakai mozgásanomália", "implemented", "nightMotionAnomaly"),
  P(65, "Kameraesemény-összegzés", "needs-hardware", "cameraEventPlan"),
  P(66, "Zárállapot-ellenőrzés távollétkor", "prepared-gated", "lockCheckPlan"),
  P(67, "Elfelejtett hőtermelő eszköz jelzése", "implemented", "forgottenHeater"),
  P(68, "Fagy- és csőtörés-kockázat jelzés", "implemented", "frostRisk"),
  P(69, "Érzékelőelem-előrejelzés", "implemented", "batteryForecast"),
  P(70, "Kritikus érzékelő offline riasztás", "implemented", "criticalOfflineAlerts"),
  P(71, "Vendég/takarító mód", "prepared-gated", "guestModePlan"),
  P(72, "Riasztási prioritás és spamvédelem", "implemented", "dedupeAlerts"),
  P(73, "Hamis riasztás tanulás jóváhagyással", "implemented", "falseAlarmProposal"),
  P(74, "Otthon elhagyása ellenőrzőlista", "implemented", "leavingChecklist"),
  P(75, "Éjszakai biztonsági kör", "implemented", "nightSecurityRound"),
  P(76, "Vészhelyzeti értesítési lánc", "prepared-gated", "emergencyChainPlan"),
  P(77, "Kritikus eszköz eltűnésének jelzése", "implemented", "criticalOfflineAlerts"),
  P(78, "Beltéri levegőminőség figyelés", "needs-hardware", "airQuality"),
  P(79, "Páratartalom-penész riasztás", "implemented", "dewPoint"),
  P(80, "Biztonsági eseménynapló export", "implemented", "securityLogExport"),
  P(81, "Egységes otthoni eszközleltár", "implemented", "deviceInventory"),
  P(82, "Elemcsere-bevásárlólista", "implemented", "batteryShoppingList"),
  P(83, "Garancia- és vásárlásnyilvántartás", "implemented", "warrantyWatch"),
  P(84, "Karbantartási naptár", "implemented", "maintenanceSchedule"),
  P(85, "Értesítés-összevonás és csendes időszak", "implemented", "notificationBatch"),
  P(86, "Nyugtázás szinkron Telegram/WebUI között", "implemented", "mergeAckState"),
  P(87, "Heti otthoni jelentés", "implemented", "weeklyReport"),
  P(88, "Havi energia- és biztonsági jelentés", "implemented", "monthlyReport"),
  P(89, "Automatizálás hatásmérése", "implemented", "automationEffect"),
  P(90, "Javaslatpróba visszaállítással", "prepared-gated", "trialPlan"),
  P(91, "Magyar otthoni hangparancsok", "implemented", "voiceCommandParse"),
  P(92, "Jelenlét alapú módok adatvédelemmel", "prepared-gated", "presenceMode"),
  P(93, "Naptár alapú otthoni módok", "implemented", "calendarMode"),
  P(94, "Időjárás alapú szellőzés/redőny javaslat", "implemented", "weatherAdvice"),
  P(95, "Világítási jelenetek napszak szerint", "prepared-gated", "lightScenePlan"),
  P(96, "Redőnyautomatizálás napsütés ellen", "needs-hardware", "blindPlan"),
  P(97, "Robotporszívó ütemezés távollétre", "needs-hardware", "robotVacuumPlan"),
  P(98, "Növényöntözési emlékeztető", "implemented", "plantWatering"),
  P(99, "Fogyóeszköz-készlet figyelés", "implemented", "consumablesWatch"),
  P(100, "Szobánkénti otthon-térkép", "implemented", "roomMapData"),
];
export function coverageA() {
  const c: Record<ProposalStatus, number> = { implemented: 0,
    "prepared-gated": 0, "needs-hardware": 0 };
  for (const p of PROPOSALS_A) c[p.status]++;
  return c;
}

// ---------- Magyar parancsok ----------
export function handleRound500a(text: string, ctx: Ctx500a = {}): string | null {
  const raw = String(text ?? "").trim();
  const t = normHu(raw);
  if (!t) return null;
  const n = nums(t);
  if (/^(ha egeszseg|home assistant egeszseg|entitas egeszseg)/.test(t)) {
    if (!ctx.entities?.length)
      return "HA egészség: nincs entitás-adat a kontextusban, ezért nem találok ki állapotot. A HA olvasat után az unavailable entitásokat integrációnként csoportosítom.";
    return haHealth(ctx.entities).text;
  }
  if (/kalibralas/.test(t)) {
    if (n.length < 2) return "Kalibrálás számítás: add meg a termosztát és a külső szenzor értékét, pl. „kalibrálás számítás 21 23.5”.";
    return calibrationOffset({ thermostat: n[0]!, external: n[1]!,
      currentOffset: n[2] ?? 0 }).text;
  }
  if (/harmatpont|penesz/.test(t)) {
    if (n.length < 2) return "Harmatpont: add meg a hőmérsékletet és páratartalmat, pl. „harmatpont 22 60”.";
    const d = dewPoint(n[0]!, n[1]!);
    return `Harmatpont ${d.tempC} °C és ${d.humidityPct}% mellett: ${d.dewPointC} °C ` +
      `(távolság ${d.marginC} °C), penészkockázat: ${d.moldRisk}. ${d.advice}`;
  }
  if (/router audit|router ellenorzes/.test(t)) {
    const rest = raw.replace(/^.*?router\s+(audit|ellenőrzés|ellenorzes)\s*:?\s*/i, "");
    const src = rest.length > 3 ? rest : (ctx.routerText ?? "");
    if (!src) return "Router audit: add meg az olvasatot, pl. „router audit WPS bekapcsolva, WPA TKIP, hotspot aktív, UPnP bekapcsolva, távoli elérés bekapcsolva, port 8080 nyitva”.";
    return routerAudit(src).text;
  }
  if (/komfort/.test(t) && n.length >= 2) {
    const c = comfortScore({ tempC: n[0]!, humidityPct: n[1]!, fluctuationC: n[2] });
    return `Hőkomfort: ${c.score}/100 (${c.label}), harmatpont ${c.dew.dewPointC} °C, penészkockázat ${c.dew.moldRisk}.`;
  }
  if (/fagy/.test(t) && n.length >= 1) {
    const f = frostRisk(n[0]!);
    return `Fagy kockázat ${f.tempC} °C mellett: ${f.level}. ${f.advice}`;
  }
  if (/szelloztetes/.test(t) && n.length >= 2)
    return ventilationAdvice(n[0]!, n[1]!, n[2]).note +
      (ventilationAdvice(n[0]!, n[1]!).ventilate
        ? ` Szellőztess kb. ${ventilationAdvice(n[0]!, n[1]!).minutes} percig.` : " Szellőztetés most nem szükséges.");
  if (/heti jelentes/.test(t)) {
    const h = ctx.entities?.length ? haHealth(ctx.entities) : null;
    const r = ctx.routerText ? routerAudit(ctx.routerText) : null;
    return weeklyReport({ haHealthPct: h?.healthPct, unavailable: h?.unavailable,
      routerScore: r?.score,
      criticalAlerts: ctx.alerts ? dedupeAlerts(ctx.alerts)
        .filter((a) => a.priority === "kritikus").length : 0 });
  }
  if (/eszkozleltar|leltar/.test(t)) {
    if (!ctx.devices?.length)
      return "Eszközleltár: nincs eszközadat a kontextusban (HA/router/LAN lista kell hozzá).";
    const inv = deviceInventory([ctx.devices]);
    return `Eszközleltár: ${inv.total} eszköz, offline: ${inv.offline.join(", ") || "nincs"}. ` +
      Object.entries(inv.rooms).map(([room, d]) => `${room}: ${d.length}`).join("; ") + ".";
  }
  if (/riasztas.*(prioritas|osszevonas|spam)|spamvedelem/.test(t)) {
    if (!ctx.alerts?.length) return "Riasztási prioritás: nincs riasztás a kontextusban.";
    return dedupeAlerts(ctx.alerts).map((a) => `[${a.priority}] ${a.text}`).join("\n");
  }
  if (/lefedettseg|500.*1-100|javaslat.*1-100/.test(t)) {
    const c = coverageA();
    return `1-100 javaslat lefedettség: ${c.implemented} implemented, ` +
      `${c["prepared-gated"]} prepared-gated (terv/kapu, jóváhagyás kell), ` +
      `${c["needs-hardware"]} needs-hardware.`;
  }
  if (/villanyszamla|aram.*elorejelzes/.test(t) && n.length >= 3) {
    const e = electricityForecast({ prevReading: n[0]!, reading: n[1]!,
      pricePerKwh: n[2]! });
    return `Villanyszámla-becslés: ${e.usedKwh} kWh, kb. ${e.estimateFt} Ft. ${e.note}`;
  }
  return null;
}
