// 0.9.23: 50 új determinisztikus funkció (Gábor kérése 2026-12-26).
// Minden funkció magyar paranccsal érhető el modellhívás nélkül,
// hibás bemenetre őszinte hibát ad, nem tippel. Lista: „50 funkció”.
import crypto from "node:crypto";

export const ROUND50_FEATURES = [
  "ÁFA számítás nettó/bruttó", "Kedvezmény számítás", "Százalékos változás",
  "Összeg osztása főre", "Borravaló számítás", "Hitel törlesztő (annuitás)",
  "Kamatos kamat megtakarítás", "Útiköltség üzemanyaggal", "Fogyasztás l/100 km",
  "BMI számítás", "Napi vízbevitel ajánlás", "Alvásciklus ébredési idők",
  "Dátumkülönbség napokban", "Munkanapok száma két dátum között",
  "Életkor születési dátumból", "Időtartam átváltás", "Sebesség átváltás",
  "Hőmérséklet átváltás", "Hosszúság átváltás", "Tömeg átváltás",
  "Térfogat átváltás", "Terület átváltás", "Adatméret átváltás",
  "Guminyomás bar/psi", "Teljesítmény kW/LE", "Energiaköltség kWh alapján",
  "Készülék áramköltsége", "Vízfogyasztás költsége", "Kalória séta/futás",
  "Lépésszám távolság és kalória", "Pulzuszóna életkor alapján",
  "Jelszó erősség ellenőrzés", "Biztonságos jelszó generálás",
  "UUID generálás", "SHA-256 hash", "Base64 kódolás/dekódolás",
  "URL kódolás/dekódolás", "JSON formázás és ellenőrzés",
  "Szöveg statisztika", "Szöveg átalakítás (fordított/nagybetű/kisbetű/cím)",
  "Ékezet eltávolítás", "Slug készítés", "IP cím ellenőrzés",
  "MAC cím ellenőrzés és normalizálás", "Koordináta távolság (haversine)",
  "Római szám átváltás", "Számrendszer átváltás", "Prímszám és osztók",
  "Lista statisztika (átlag/medián/min/max)", "Visszaszámlálás dátumig",
] as const;

export function parseHuNumber(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let s = String(raw ?? "").trim().replace(/\s+/g, "");
  if (!s) return null;
  // Tudományos jelölés egy számként: 1e6, 1,5e-3 (nem két külön paraméter).
  const sci = s.match(/^(-?\d+(?:[.,]\d+)?)[eE]([+-]?\d+)$/);
  if (sci) {
    const n = Number(`${sci[1]!.replace(",", ".")}e${sci[2]}`);
    return Number.isFinite(n) ? n : null;
  }
  // Magyar ezres elválasztó pont + tizedes vessző: 1.234,56
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
// Számként látszó, de érvénytelen/túlcsorduló token: nem szabad csendben
// kihagyni, mert az a következő paramétereket eltolná. Ilyenkor az egész
// parancs hibás adatot kap (a wrapper kapja el).
class BadNumberToken extends Error {}
// 0.9.27 (200 körös teszt): m2/m3 mértékegység számjegye nem paraméter
const stripUnitDigits = (s: string) => String(s)
  .replace(/\bm[²³23]\b/gi, " m ").replace(/m[²³]/g, " m ");
const nums = (s0: string): number[] => { const s = stripUnitDigits(s0);
  // Ezres elválasztó csak nem törhető szóköz lehet; a sima szóköz
  // két külön számot választ el (100 125 nem 100125).
  let t = String(s);
  for (let i = 0; i < 5; i++) t = t.replace(/(\d)[\u00a0\u202f](\d{3})(?!\d)/g, "$1$2");
  return (t.match(/-?\d[\d.]*(?:,\d+)?(?:[eE][+-]?\d+)?/g) || [])
    .map((x) => {
      const v = parseHuNumber(x);
      if (v === null) throw new BadNumberToken(x);
      return v;
    });
};
export const fmt = (n: number, digits = 2): string => {
  if (!Number.isFinite(n)) return String(n);
  // Óriási érték tudományos alakban, nem 300 jegyű számsorként.
  if (Math.abs(n) >= 1e21)
    return n.toExponential(Math.min(digits, 6)).replace(".", ",")
      .replace(/,?0+e/, "e");
  const s = n.toLocaleString("hu-HU", { maximumFractionDigits: digits,
    minimumFractionDigits: 0 }).replace(/[\u00a0\u202f]/g, " ");
  // Magyar tagolás 1000-től is (3000 -> 3 000), egységesen.
  return s.replace(/^(-?\d{4,})(,\d+)?$/, (_, int: string, frac = "") =>
    int.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + frac);
};
const ft = (n: number) => `${fmt(Math.round(n), 0)} Ft`;
const err = (usage: string) => `Hiányos vagy hibás adat. Használat: ${usage}`;
function parseDate(s: string): Date | null {
  const m = String(s).trim().match(/^(\d{4})[-.](\d{1,2})[-.](\d{1,2})\.?$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) &&
    d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}
const DAY = 86400000;
const stripAccents = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function toRoman(n: number): string {
  const table: Array<[number, string]> = [[1000,"M"],[900,"CM"],[500,"D"],
    [400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],
    [5,"V"],[4,"IV"],[1,"I"]];
  let out = "";
  for (const [v, r] of table) while (n >= v) { out += r; n -= v; }
  return out;
}
function fromRoman(s: string): number | null {
  if (!/^(M{0,3})(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s) || !s)
    return null;
  const val: Record<string, number> = { I:1,V:5,X:10,L:50,C:100,D:500,M:1000 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = val[s[i]!]!, next = val[s[i + 1] ?? ""] || 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}
const UNITS: Record<string, Record<string, number>> = {
  length: { mm: .001, cm: .01, m: 1, km: 1000, inch: .0254, coll: .0254,
    láb: .3048, lab: .3048, mérföld: 1609.344, merfold: 1609.344 },
  mass: { g: .001, dkg: .01, kg: 1, t: 1000, font: .453592, lb: .453592 },
  volume: { ml: .001, cl: .01, dl: .1, l: 1, liter: 1, m3: 1000,
    gallon: 3.78541 },
  area: { cm2: .0001, m2: 1, ha: 10000, km2: 1e6, hold: 5754.64 },
  data: { b: 1, byte: 1, kb: 1000, mb: 1e6, gb: 1e9, tb: 1e12,
    kib: 1024, mib: 1048576, gib: 1073741824 },
};
function convertUnit(rest: string, table: Record<string, number>,
    usage: string): string {
  const m = rest.trim().match(/^(-?[\d\s.,]+)\s*([a-záéíóöőúüű0-9]+)\s+(?:to|->|=>|=|mennyi)?\s*([a-záéíóöőúüű0-9]+)$/i);
  if (!m) return err(usage);
  const n = parseHuNumber(m[1]), from = (m[2] ?? "").toLowerCase(),
    to = (m[3] ?? "").toLowerCase();
  if (n === null || n < 0 || !Object.hasOwn(table, from) ||
      !Object.hasOwn(table, to))
    return err(`${usage} (ismert mértékegységek: ${Object.keys(table).join(", ")})`);
  const out = n * table[from]! / table[to]!;
  if (!Number.isFinite(out)) return err(usage);
  return `${fmt(n, 6)} ${from} = ${fmt(out, 6)} ${to}`;
}

const TEXT_ECHO = /^(hash|sha256|base64|url|json|szöveg|nagybetű|kisbetű|címbetű|ékezet|slug|jelszó erősség)/i;
export function round50Deterministic(text: string): string | null {
  try {
    const out = round50Inner(text);
    // Számoló parancs sosem adhat NaN/Infinity eredményt érvényesként.
    if (out && /(?:NaN|Infinity|∞)/.test(out) &&
        !TEXT_ECHO.test(String(text || "").trim()))
      return err("a számok túl nagyok vagy érvénytelenek ehhez a számításhoz");
    return out;
  } catch (e) {
    if (e instanceof BadNumberToken)
      return err("érvénytelen vagy túl nagy szám a parancsban");
    if (e instanceof RangeError)
      return err("a számok túl nagyok vagy érvénytelenek ehhez a számításhoz");
    throw e;
  }
}
function round50Inner(text: string): string | null {
  const t = String(text || "").trim();
  const low = t.toLowerCase();
  let m: RegExpMatchArray | null;
  const after = (re: RegExp) => (m = t.match(re)) ? (m[1] ?? "").trim() : null;
  let rest: string | null;

  if (/^(50 funkció|ötven funkció|új funkciók|funkció lista|mit tudsz számolni)(?:\s|$)/i.test(t))
    return "🧮 50 új funkció (példa parancs zárójelben a listában):\n" +
      ROUND50_FEATURES.map((f, i) => `${i + 1}. ${f}`).join("\n") +
      "\nPéldák: „áfa bruttó 12700”, „kedvezmény 20000 15%”, " +
      "„hitel 5000000 7% 20 év”, „bmi 85 kg 180 cm”, „jelszó generálás 20”.";

  // 1 ÁFA
  if ((rest = after(/^áfa\s+(.+)$/i)) !== null) {
    const n = nums(rest), rate = n[1] ?? 27;
    if (!n.length || n[0]! < 0 || !(rate >= 0 && rate < 100)) return err("áfa bruttó 12700 [27] vagy áfa nettó 10000 [27]");
    if (/nettó|netto/i.test(rest))
      return `ÁFA (${fmt(rate)}%): nettó ${ft(n[0]!)} + áfa ${ft(n[0]! * rate / 100)} = bruttó ${ft(n[0]! * (1 + rate / 100))}.`;
    return `ÁFA (${fmt(rate)}%): bruttó ${ft(n[0]!)} = nettó ${ft(n[0]! / (1 + rate / 100))} + áfa ${ft(n[0]! - n[0]! / (1 + rate / 100))}.`;
  }
  // 2 kedvezmény
  if ((rest = after(/^kedvezmény\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[0]! < 0 || n[1]! < 0 || n[1]! > 100) return err("kedvezmény 20000 15%");
    return `Kedvezmény: ${ft(n[0]!)} − ${fmt(n[1]!)}% (${ft(n[0]! * n[1]! / 100)}) = ${ft(n[0]! * (1 - n[1]! / 100))}.`;
  }
  // 3 százalékos változás
  if ((rest = after(/^(?:százalékos változás|változás)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[0] === 0) return err("változás 100 125");
    const d = (n[1]! - n[0]!) / Math.abs(n[0]!) * 100;
    return `Változás: ${fmt(n[0]!)} → ${fmt(n[1]!)} = ${d >= 0 ? "+" : ""}${fmt(d)}% (${fmt(n[1]! - n[0]!)}).`;
  }
  // 4 osztás főre
  if ((rest = after(/^(?:osztás|ossz el|számla osztás)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[0]! < 0 || !Number.isInteger(n[1]) || n[1]! < 1) return err("osztás 12000 4 fő");
    return `Osztás: ${ft(n[0]!)} / ${n[1]} fő = ${ft(n[0]! / n[1]!)} fejenként.`;
  }
  // 5 borravaló
  if ((rest = after(/^borravaló\s+(.+)$/i)) !== null) {
    const n = nums(rest), pct = n[1] ?? 10;
    if (!n.length || n[0]! < 0 || pct < 0 || pct > 100) return err("borravaló 8500 10%");
    return `Borravaló ${fmt(pct)}%: ${ft(n[0]! * pct / 100)}, összesen ${ft(n[0]! * (1 + pct / 100))}.`;
  }
  // 6 hitel
  if ((rest = after(/^(?:hitel|törlesztő)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    const months = Math.round((n[2] ?? 0) * 12);
    if (n.length < 3 || n[0]! <= 0 || n[1]! < 0 || n[1]! > 100 ||
        months < 1 || months > 1200)
      return err("hitel 5000000 7% 20 év (kamat 0–100%, futamidő legalább 1 hónap, legfeljebb 100 év)");
    const r = n[1]! / 100 / 12;
    const pay = r === 0 ? n[0]! / months
      : n[0]! * r / (1 - Math.pow(1 + r, -months));
    if (!Number.isFinite(pay) || pay <= 0) return err("hitel 5000000 7% 20 év");
    return `Hitel: ${ft(n[0]!)}, ${fmt(n[1]!)}% éves kamat, ${fmt(n[2]!)} év (${months} hó) → havi törlesztő ${ft(pay)}, összes visszafizetés ${ft(pay * months)}, kamat ${ft(pay * months - n[0]!)}.`;
  }
  // 7 kamatos kamat
  if ((rest = after(/^(?:kamatos kamat|megtakarítás)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    const monthly = n[3] ?? 0, months = Math.round((n[2] ?? 0) * 12);
    if (n.length < 3 || n[0]! < 0 || n[1]! < 0 || n[1]! > 100 ||
        n[2]! < 0 || months > 1200 || monthly < 0)
      return err("megtakarítás 1000000 5% 10 év [havi 50000] (kamat 0–100%, legfeljebb 100 év, havi befizetés nem negatív)");
    const r = n[1]! / 100 / 12;
    const growth = Math.pow(1 + r, months);
    const bal = n[0]! * growth +
      (r === 0 ? monthly * months : monthly * (growth - 1) / r);
    if (!Number.isFinite(bal)) return err("megtakarítás 1000000 5% 10 év [havi 50000]");
    const paid = n[0]! + monthly * months;
    return `Megtakarítás: kezdő ${ft(n[0]!)}, ${fmt(n[1]!)}%/év, ${fmt(n[2]!)} év${monthly ? `, havi ${ft(monthly)}` : ""} → ${ft(bal)} (befizetés ${ft(paid)}, kamat ${ft(bal - paid)}).`;
  }
  // 8 útiköltség
  if ((rest = after(/^(?:útiköltség|utikoltseg)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x < 0)) return err("útiköltség 300 km 6,5 l/100km 650 Ft/l");
    const liters = n[0]! * n[1]! / 100;
    return `Útiköltség: ${fmt(n[0]!)} km, ${fmt(n[1]!)} l/100 km, ${ft(n[2]!)}/l → ${fmt(liters)} liter, ${ft(liters * n[2]!)}.`;
  }
  // 9 fogyasztás
  if ((rest = after(/^fogyasztás\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[0]! <= 0 || n[1]! < 0) return err("fogyasztás 420 km 27 liter");
    return `Fogyasztás: ${fmt(n[1]!)} liter / ${fmt(n[0]!)} km = ${fmt(n[1]! / n[0]! * 100)} l/100 km.`;
  }
  // 10 BMI
  if ((rest = after(/^bmi\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    // 3-nál nagyobb érték cm, kisebb méter; mindkettőnek életszerűnek
    // kell lennie (3,01 nem 3,01 cm és nem 3,01 m).
    const h = (n[1] ?? 0) > 3 ? (n[1] ?? 0) / 100 : (n[1] ?? 0);
    if (n.length < 2 || n[0]! <= 0 || n[0]! > 1000 || h < 0.5 || h > 2.72)
      return err("bmi 85 kg 180 cm (magasság 50–272 cm vagy 0,5–2,72 m)");
    const bmi = n[0]! / (h * h);
    const cat = bmi < 18.5 ? "sovány" : bmi < 25 ? "normál" : bmi < 30 ? "túlsúlyos" : "elhízott";
    return `BMI: ${fmt(n[0]!)} kg, ${fmt(h * 100, 0)} cm → ${fmt(bmi, 1)} (${cat}). Tájékoztató jellegű.`;
  }
  // 11 víz
  if ((rest = after(/^(?:vízbevitel|mennyi vizet)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! <= 0 || n[0]! > 1000) return err("vízbevitel 85 kg");
    return `Napi vízbevitel ajánlás ${fmt(n[0]!)} kg-ra: kb. ${fmt(n[0]! * 0.035, 1)} liter (35 ml/kg, tájékoztató).`;
  }
  // 12 alvásciklus
  if ((rest = after(/^(?:alvásciklus|mikor keljek)\s+(.+)$/i)) !== null) {
    const hm = rest.match(/(\d{1,2})[:.](\d{2})/);
    if (!hm || Number(hm[1]) > 23 || Number(hm[2]) > 59) return err("alvásciklus 23:00");
    const base = new Date(); base.setHours(Number(hm[1]), Number(hm[2]), 0, 0);
    const times = [4, 5, 6].map((c) => {
      const d = new Date(base.getTime() + 15 * 60000 + c * 90 * 60000);
      return `${c} ciklus: ${d.toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" })}`;
    });
    return `Alvásciklus ${hm[1]}:${hm[2]} lefekvéssel (+15 perc elalvás): ${times.join(", ")}.`;
  }
  // 13 dátumkülönbség
  if ((rest = after(/^(?:dátumkülönbség|hány nap)\s+(.+)$/i)) !== null) {
    const ds = rest.match(/\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?/g) || [];
    const a = ds[0] ? parseDate(ds[0]) : null, b = ds[1] ? parseDate(ds[1]) : null;
    if (!a || !b) return err("hány nap 2026-12-26 2027-01-01");
    return `Dátumkülönbség: ${Math.round(Math.abs(b.getTime() - a.getTime()) / DAY)} nap.`;
  }
  // 14 munkanapok
  if ((rest = after(/^munkanapok\s+(.+)$/i)) !== null) {
    const ds = rest.match(/\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?/g) || [];
    let a = ds[0] ? parseDate(ds[0]) : null, b = ds[1] ? parseDate(ds[1]) : null;
    if (!a || !b) return err("munkanapok 2026-12-01 2026-12-31");
    if (a > b) [a, b] = [b, a];
    let count = 0;
    for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1))
      if (d.getDay() >= 1 && d.getDay() <= 5) count++;
    return `Munkanapok (hétfő–péntek, ünnepnapok nélkül): ${count} nap.`;
  }
  // 15 életkor
  if ((rest = after(/^(?:életkor|hány éves)\s+(.+)$/i)) !== null) {
    const ds = rest.match(/\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?/);
    const birth = ds ? parseDate(ds[0]) : null, now = new Date();
    if (!birth || birth > now) return err("életkor 1992-05-10");
    let age = now.getFullYear() - birth.getFullYear();
    const had = now.getMonth() > birth.getMonth() ||
      (now.getMonth() === birth.getMonth() && now.getDate() >= birth.getDate());
    if (!had) age--;
    return `Életkor: ${age} év (${Math.floor((now.getTime() - birth.getTime()) / DAY).toLocaleString("hu-HU")} nap).`;
  }
  // 16 időtartam
  if ((rest = after(/^(?:időtartam|perc átváltás)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! < 0) return err("időtartam 150 perc");
    const total = Math.round(n[0]!);
    return `Időtartam: ${total} perc = ${Math.floor(total / 60)} óra ${total % 60} perc = ${fmt(total / 1440, 3)} nap.`;
  }
  // 17 sebesség
  if ((rest = after(/^sebesség\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! < 0) return err("sebesség 90 km/h vagy sebesség 25 m/s");
    return /m\/s/i.test(rest)
      ? `Sebesség: ${fmt(n[0]!)} m/s = ${fmt(n[0]! * 3.6)} km/h.`
      : `Sebesség: ${fmt(n[0]!)} km/h = ${fmt(n[0]! / 3.6)} m/s.`;
  }
  // 18 hőmérséklet
  if ((rest = after(/^(?:hőmérséklet|homerseklet)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length) return err("hőmérséklet 25 c vagy hőmérséklet 77 f");
    if (/\bf\b|fahrenheit/i.test(rest)) {
      if (n[0]! < -459.67) return err("hőmérséklet 77 f (abszolút nulla: -459,67 °F)");
      const c = (n[0]! - 32) * 5 / 9;
      return `Hőmérséklet: ${fmt(n[0]!)} °F = ${fmt(c, 1)} °C = ${fmt(c + 273.15, 1)} K.`;
    }
    if (/\bk\b|kelvin/i.test(rest)) {
      if (n[0]! < 0) return err("hőmérséklet 300 k (kelvin nem lehet negatív)");
      const c = n[0]! - 273.15;
      return `Hőmérséklet: ${fmt(n[0]!)} K = ${fmt(c, 1)} °C = ${fmt(c * 9 / 5 + 32, 1)} °F.`;
    }
    if (n[0]! < -273.15) return err("hőmérséklet 25 c (abszolút nulla: -273,15 °C)");
    return `Hőmérséklet: ${fmt(n[0]!)} °C = ${fmt(n[0]! * 9 / 5 + 32, 1)} °F = ${fmt(n[0]! + 273.15, 1)} K.`;
  }
  // 19-23 mértékegységek
  if ((rest = after(/^hosszúság\s+(.+)$/i)) !== null) return convertUnit(rest, UNITS.length!, "hosszúság 5 km m");
  if ((rest = after(/^tömeg\s+(.+)$/i)) !== null) return convertUnit(rest, UNITS.mass!, "tömeg 2 kg g");
  if ((rest = after(/^térfogat\s+(.+)$/i)) !== null) return convertUnit(rest, UNITS.volume!, "térfogat 2 l ml");
  if ((rest = after(/^terület\s+(.+)$/i)) !== null) return convertUnit(rest, UNITS.area!, "terület 1 ha m2");
  if ((rest = after(/^adatméret\s+(.+)$/i)) !== null) return convertUnit(rest, UNITS.data!, "adatméret 2 gb mb");
  // 24 guminyomás
  if ((rest = after(/^guminyomás\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! < 0) return err("guminyomás 2,4 bar vagy guminyomás 35 psi");
    return /psi/i.test(rest)
      ? `Guminyomás: ${fmt(n[0]!)} psi = ${fmt(n[0]! / 14.5038)} bar.`
      : `Guminyomás: ${fmt(n[0]!)} bar = ${fmt(n[0]! * 14.5038, 1)} psi.`;
  }
  // 25 teljesítmény
  if ((rest = after(/^teljesítmény\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! < 0) return err("teljesítmény 110 kw vagy teljesítmény 150 le");
    return /\ble\b|lóerő/i.test(rest)
      ? `Teljesítmény: ${fmt(n[0]!)} LE = ${fmt(n[0]! * 0.7355, 1)} kW.`
      : `Teljesítmény: ${fmt(n[0]!)} kW = ${fmt(n[0]! / 0.7355, 1)} LE.`;
  }
  // 26 energia költség
  if ((rest = after(/^energiaköltség\s+(.+)$/i)) !== null) {
    const n = nums(rest), price = n[1] ?? 70;
    if (!n.length || n[0]! < 0 || price < 0) return err("energiaköltség 250 kwh 70 ft");
    return `Energiaköltség: ${fmt(n[0]!)} kWh × ${ft(price)}/kWh = ${ft(n[0]! * price)}.`;
  }
  // 27 készülék költség
  if ((rest = after(/^készülék költség\s+(.+)$/i)) !== null) {
    const n = nums(rest), price = n[2] ?? 70;
    if (n.length < 2 || n.some((x) => x < 0)) return err("készülék költség 2000 w 3 óra 70 ft");
    const kwh = n[0]! / 1000 * n[1]!;
    return `Készülék: ${fmt(n[0]!, 0)} W × ${fmt(n[1]!)} óra = ${fmt(kwh)} kWh, költség ${ft(kwh * price)} (${ft(price)}/kWh).`;
  }
  // 28 vízköltség
  if ((rest = after(/^vízköltség\s+(.+)$/i)) !== null) {
    const n = nums(rest), price = n[1] ?? 1000;
    if (!n.length || n[0]! < 0 || price < 0) return err("vízköltség 5000 liter 1000 ft/m3");
    return `Vízköltség: ${fmt(n[0]!, 0)} liter = ${fmt(n[0]! / 1000)} m³, ${ft(price)}/m³ mellett ${ft(n[0]! / 1000 * price)}.`;
  }
  // 29 kalória mozgás
  if ((rest = after(/^kalória\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n.some((x) => x <= 0)) return err("kalória séta 30 perc 85 kg vagy kalória futás 30 perc 85 kg");
    const met = /fut/i.test(rest) ? 9.8 : /kerékpár|bicikli/i.test(rest) ? 7.5 : 3.5;
    return `Kalória (becslés): ${fmt(met * n[1]! * n[0]! / 60, 0)} kcal (${fmt(n[0]!, 0)} perc, ${fmt(n[1]!)} kg).`;
  }
  // 30 lépés
  if ((rest = after(/^lépés\s+(.+)$/i)) !== null) {
    const n = nums(rest), kg = n[1] ?? 80;
    if (!n.length || n[0]! < 0 || kg <= 0) return err("lépés 10000 85 kg");
    const km = n[0]! * 0.00075;
    return `Lépés: ${fmt(n[0]!, 0)} lépés ≈ ${fmt(km)} km, kb. ${fmt(km * kg * 0.9, 0)} kcal (${fmt(kg)} kg, becslés).`;
  }
  // 31 pulzuszóna
  if ((rest = after(/^pulzuszóna\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! < 5 || n[0]! > 100) return err("pulzuszóna 34 év");
    const max = 220 - n[0]!;
    return `Pulzuszóna ${fmt(n[0]!, 0)} évesen (becsült max ${max}): zsírégető ${Math.round(max * .6)}–${Math.round(max * .7)}, kardió ${Math.round(max * .7)}–${Math.round(max * .85)} ütés/perc. Tájékoztató.`;
  }
  // 32 jelszó erősség (nem tároljuk, nem naplózzuk a tartalmat)
  if ((rest = after(/^jelszó erősség[:\s]+(.+)$/i)) !== null) {
    const pw = rest;
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (pw.length >= 16) score++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (/^(.)\1+$/.test(pw) || /1234|abcd|jelszo|password/i.test(pw)) score = Math.min(score, 1);
    const label = ["nagyon gyenge","gyenge","közepes","jó","erős","nagyon erős","kiváló"][score];
    return `Jelszó erősség: ${label} (${score}/6, ${pw.length} karakter). A jelszót nem tároltam és nem naplóztam.`;
  }
  // 33 jelszó generálás
  if ((rest = after(/^jelszó generálás(?:\s+(.+))?$/i)) !== null || /^generálj jelszót/i.test(t)) {
    const n = nums(rest || t), len = Math.min(64, Math.max(8, Math.round(n[0] ?? 16)));
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*+-_=.";
    const bytes = crypto.randomBytes(len);
    const pw = [...bytes].map((b) => chars[b % chars.length]).join("");
    return `Generált jelszó (${len} karakter, kriptográfiailag véletlen): ${pw}`;
  }
  // 34 UUID
  if (/^uuid(?: generálás)?(?:\s|$)/i.test(t)) return `UUID: ${crypto.randomUUID()}`;
  // 35 hash
  if ((rest = after(/^(?:hash|sha256)[:\s]+(.+)$/is)) !== null)
    return `SHA-256: ${crypto.createHash("sha256").update(rest).digest("hex")}`;
  // 36 Base64
  if ((rest = after(/^base64 kódolás[:\s]+(.+)$/is)) !== null)
    return `Base64: ${Buffer.from(rest, "utf8").toString("base64")}`;
  if ((rest = after(/^base64 dekódolás[:\s]+(.+)$/is)) !== null) {
    const compact = rest.replace(/\s/g, "");
    // Szigorú kanonikus Base64: helyes padding, hossz 4 többszöröse,
    // vissza-kódolva azonos (a Buffer leniens dekódolója nem elég).
    if (!compact ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(compact))
      return "Base64 dekódolás: hibás Base64 szöveg.";
    const bytes = Buffer.from(compact, "base64");
    if (bytes.toString("base64") !== compact)
      return "Base64 dekódolás: hibás Base64 szöveg (nem kanonikus).";
    try {
      return `Dekódolva: ${new TextDecoder("utf-8", { fatal: true }).decode(bytes)}`;
    } catch { return "Base64 dekódolás: a tartalom nem érvényes UTF-8 szöveg."; }
  }
  // 37 URL kódolás
  if ((rest = after(/^url kódolás[:\s]+(.+)$/is)) !== null)
    return `URL kódolva: ${encodeURIComponent(rest)}`;
  if ((rest = after(/^url dekódolás[:\s]+(.+)$/is)) !== null) {
    try { return `URL dekódolva: ${decodeURIComponent(rest)}`; }
    catch { return "URL dekódolás: hibás százalékos kódolás."; }
  }
  // 38 JSON
  if ((rest = after(/^json[:\s]+(.+)$/is)) !== null) {
    try { return "Érvényes JSON, formázva:\n" + JSON.stringify(JSON.parse(rest), null, 2).slice(0, 4000); }
    catch (e) { return `Hibás JSON: ${e instanceof Error ? e.message : String(e)}`; }
  }
  // 39 szöveg statisztika
  if ((rest = after(/^szöveg statisztika[:\s]+(.+)$/is)) !== null) {
    const words = rest.trim() ? rest.trim().split(/\s+/).length : 0;
    const sentences = (rest.match(/[.!?]+/g) || []).length;
    return `Szöveg: ${rest.length} karakter, ${words} szó, ${sentences} mondat, olvasási idő kb. ${fmt(words / 200, 1)} perc.`;
  }
  // 40 szöveg átalakítás
  if ((rest = after(/^szöveg fordítva[:\s]+(.+)$/is)) !== null) {
    // Graféma-egységek (ZWJ emoji, zászló, kombináló ékezet egyben marad).
    const seg = typeof Intl.Segmenter === "function"
      ? [...new Intl.Segmenter("hu", { granularity: "grapheme" })
          .segment(rest)].map((x) => x.segment)
      : [...rest];
    return seg.reverse().join("");
  }
  if ((rest = after(/^nagybetű[:\s]+(.+)$/is)) !== null) return rest.toLocaleUpperCase("hu-HU");
  if ((rest = after(/^kisbetű[:\s]+(.+)$/is)) !== null) return rest.toLocaleLowerCase("hu-HU");
  if ((rest = after(/^címbetű[:\s]+(.+)$/is)) !== null)
    return rest.toLocaleLowerCase("hu-HU").replace(/(^|\s)(\S)/g,
      (_, a: string, b: string) => a + b.toLocaleUpperCase("hu-HU"));
  // 41 ékezet
  if ((rest = after(/^ékezet nélkül[:\s]+(.+)$/is)) !== null) return stripAccents(rest);
  // 42 slug
  if ((rest = after(/^slug[:\s]+(.+)$/is)) !== null)
    return stripAccents(rest).toLowerCase().replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "(üres slug)";
  // 43 IP
  if ((rest = after(/^ip ellenőrzés[:\s]+(.+)$/i)) !== null) {
    const ip = rest.trim(), parts = ip.split(".");
    const ok = parts.length === 4 && parts.every((p) =>
      /^\d{1,3}$/.test(p) && Number(p) <= 255 && String(Number(p)) === p);
    if (!ok) return `IP ellenőrzés: „${ip}” nem érvényes IPv4 cím.`;
    const [a, b, c] = parts.map(Number) as [number, number, number];
    const kind =
      a === 0 ? "speciális (0.0.0.0/8, nem nyilvános)"
      : a === 10 || (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ? "privát/helyi"
      : a === 127 ? "loopback (helyi)"
      : a === 169 && b === 254 ? "link-local (helyi)"
      : a === 100 && b >= 64 && b <= 127 ? "CGNAT (megosztott, nem nyilvános)"
      : (a === 192 && b === 0 && c === 2) ||
        (a === 198 && b === 51 && c === 100) ||
        (a === 203 && b === 0 && c === 113)
        ? "dokumentációs (TEST-NET, nem nyilvános)"
      : a === 198 && (b === 18 || b === 19) ? "benchmark (nem nyilvános)"
      : a === 192 && b === 0 && c === 0 ? "speciális (192.0.0.0/24, nem nyilvános)"
      : a >= 224 && a <= 239 ? "multicast (nem nyilvános unicast)"
      : a >= 240 ? "fenntartott/broadcast (nem nyilvános)"
      : "nyilvános";
    return `IP ellenőrzés: ${ip} érvényes IPv4, ${kind} cím.`;
  }
  // 44 MAC
  if ((rest = after(/^mac ellenőrzés[:\s]+(.+)$/i)) !== null) {
    const rawMac = rest.trim();
    // Csak szabályos csoportosítás: 6×2 hex :-val vagy --val, 3×4 hex
    // ponttal (Cisco), vagy 12 hex egyben. Vegyes/egyenetlen nem érvényes.
    const grouped = /^(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/.test(rawMac) ||
      /^(?:[0-9a-fA-F]{2}-){5}[0-9a-fA-F]{2}$/.test(rawMac) ||
      /^(?:[0-9a-fA-F]{4}\.){2}[0-9a-fA-F]{4}$/.test(rawMac) ||
      /^[0-9a-fA-F]{12}$/.test(rawMac);
    const hex = rawMac.replace(/[:.-]/g, "");
    if (!grouped) return `MAC ellenőrzés: „${rawMac}” nem érvényes MAC cím.`;
    const norm = hex.toUpperCase().match(/.{2}/g)!.join(":");
    return `MAC ellenőrzés: érvényes, normalizálva ${norm}.`;
  }
  // 45 koordináta távolság
  if ((rest = after(/^(?:koordináta távolság|távolság koordináták)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 4 || Math.abs(n[0]!) > 90 || Math.abs(n[2]!) > 90 ||
        Math.abs(n[1]!) > 180 || Math.abs(n[3]!) > 180)
      return err("koordináta távolság 47.56 19.09 47.50 19.04");
    const rad = (d: number) => d * Math.PI / 180;
    const dLat = rad(n[2]! - n[0]!), dLon = rad(n[3]! - n[1]!);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(n[0]!)) *
      Math.cos(rad(n[2]!)) * Math.sin(dLon / 2) ** 2;
    return `Koordináta távolság: ${fmt(6371 * 2 * Math.asin(Math.sqrt(a)))} km (légvonalban).`;
  }
  // 46 római
  if ((rest = after(/^római\s+(.+)$/i)) !== null) {
    const s = rest.trim().toUpperCase();
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      return n >= 1 && n <= 3999 ? `Római szám: ${n} = ${toRoman(n)}`
        : "Római szám: csak 1–3999 között.";
    }
    const v = fromRoman(s);
    return v ? `Római szám: ${s} = ${v}` : `Római szám: „${rest.trim()}” nem érvényes.`;
  }
  // 47 számrendszer
  if ((rest = after(/^számrendszer\s+(.+)$/i)) !== null) {
    const m2 = rest.trim().match(/^(0x[0-9a-f]+|0b[01]+|\d+)$/i);
    if (!m2) return err("számrendszer 255 vagy számrendszer 0xff vagy számrendszer 0b1010");
    // BigInt: MAX_SAFE_INTEGER fölött sem veszít pontosságot, de a
    // bemenet/kimenet mérete korlátozott (legfeljebb 512 bit).
    let v: bigint;
    try { v = BigInt(m2[1]!.toLowerCase()); } catch {
      return err("számrendszer 255 vagy számrendszer 0xff vagy számrendszer 0b1010");
    }
    if (v.toString(2).length > 512)
      return err("számrendszer: legfeljebb 512 bites szám adható meg");
    return `Számrendszer: decimális ${v}, hex 0x${v.toString(16).toUpperCase()}, bináris 0b${v.toString(2)}, oktális 0o${v.toString(8)}.`;
  }
  // 48 prím/osztók
  if ((rest = after(/^(?:prím|osztók)\s+(.+)$/i)) !== null) {
    const n = nums(rest)[0];
    if (n === undefined || !Number.isInteger(n) || n < 1 || n > 10_000_000)
      return err("prím 97 (1–10 000 000 egész)");
    const divisors: number[] = [];
    for (let i = 1; i * i <= n; i++) if (n % i === 0) {
      divisors.push(i); if (i * i !== n) divisors.push(n / i);
    }
    divisors.sort((a, b) => a - b);
    return `${n} ${divisors.length === 2 ? "prímszám" : "nem prímszám"}, osztói: ${divisors.join(", ")}.`;
  }
  // 49 lista statisztika
  if ((rest = after(/^(?:lista statisztika|átlag)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length) return err("átlag 10 20 30");
    const sorted = [...n].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    // Túlcsordulás-mentes medián/átlag óriási értékeknél is.
    const median = sorted.length % 2 ? sorted[mid]!
      : sorted[mid - 1]! / 2 + sorted[mid]! / 2;
    const mean = n.reduce((a, b) => a + b / n.length, 0);
    const sum = n.reduce((a, b) => a + b, 0);
    const sumText = Number.isFinite(sum) ? fmt(sum)
      : "túl nagy (túlcsordulás)";
    return `Lista (${n.length} szám): átlag ${fmt(mean)}, medián ${fmt(median)}, min ${fmt(sorted[0]!)}, max ${fmt(sorted[sorted.length - 1]!)}, összeg ${sumText}.`;
  }
  // 50 visszaszámlálás
  if ((rest = after(/^(?:visszaszámlálás|hány nap múlva)\s+(.+)$/i)) !== null) {
    const ds = rest.match(/\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?/);
    const target = ds ? parseDate(ds[0]) : null;
    if (!target) return err("visszaszámlálás 2026-12-31");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((target.getTime() - today.getTime()) / DAY);
    return diff === 0 ? "Visszaszámlálás: ma van az a nap."
      : diff > 0 ? `Visszaszámlálás: még ${diff} nap.`
      : `Visszaszámlálás: ${-diff} nappal ezelőtt volt.`;
  }
  void low;
  return null;
}
