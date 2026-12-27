// 0.9.25: újabb 50 determinisztikus funkció (Gábor kérése 2026-12-27).
// Magyar parancs, modellhívás nélkül, hibás bemenetre őszinte hiba.
// Lista: „újabb 50 funkció”.
import { parseHuNumber, fmt } from "./round50.js";

export const ROUND51_FEATURES = [
  "Egységár összehasonlítás", "Árfolyam átváltás megadott árfolyammal",
  "Inflációval korrigált érték", "Órabér és havi bér átváltás",
  "Túlóra díj számítás", "Arányos szabadság számítás",
  "Munkaidő számítás szünettel", "Munkanap hozzáadása dátumhoz",
  "ISO hét száma dátumból", "Hét napja dátumból", "Év napjának sorszáma",
  "Holdfázis becslés", "Időzóna átváltás UTC eltolással",
  "Recept adag átszámítás", "Sütő hőfok légkeveréses és gázjelölés",
  "Koffein mennyiség italból", "Véralkohol becslés (Widmark)",
  "Testzsír becslés", "Ideális testsúly tartomány", "Alapanyagcsere (BMR)",
  "Napi kalória szükséglet (TDEE)", "Makró elosztás kalóriából",
  "Futó tempó számítás", "Sebesség futó tempóból",
  "Versenyidő előrejelzés (Riegel)", "Kerékpár sebesség áttételből",
  "Gumi méret átmérő számítás", "Autó hatótáv tankból",
  "Elektromos autó töltési idő", "Napelem termelés becslés",
  "Akkumulátor üzemidő", "LED megtakarítás számítás",
  "Fűtési költség gázból", "Festék mennyiség szobához",
  "Csempe anyagigény", "Beton térfogat számítás",
  "Kert öntözés vízmennyiség", "Medence térfogat és vízmennyiség",
  "Nyomás átváltás", "Nyomaték átváltás", "Szög átváltás fok/radián",
  "Koordináta DMS decimálisra", "Iránytű irány fokból",
  "Szélhűtés számítás", "Hőérzet számítás", "Harmatpont számítás",
  "Hangsebesség hőmérsékletből", "Fényév távolság átváltás",
  "Morse kód kódolás és dekódolás", "Caesar titkosítás",
] as const;

// 0.9.27 (200 körös teszt): m2/m3 mértékegység számjegye nem paraméter
const stripUnitDigits = (s: string) => String(s)
  .replace(/\bm[²³23]\b/gi, " m ").replace(/m[²³]/g, " m ");
const nums = (s: string): number[] =>
  (stripUnitDigits(s).match(/-?\d[\d.]*(?:,\d+)?/g) || [])
    .map((x) => parseHuNumber(x)).filter((x): x is number => x !== null);
const ft = (n: number) => `${fmt(Math.round(n), 0)} Ft`;
const err = (usage: string) => `Hiányos vagy hibás adat. Használat: ${usage}`;
const DAY = 86400000;
function parseDate(s: string): Date | null {
  const m = String(s).trim().match(/^(\d{4})[-.](\d{1,2})[-.](\d{1,2})\.?$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) &&
    d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}
const dateIn = (s: string): Date | null => {
  const m = s.match(/\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?/);
  return m ? parseDate(m[0]) : null;
};
const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hm = (s: string): number | null => {
  const m = s.match(/(\d{1,2})[:.](\d{2})/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};
const hmFmt = (min: number) => {
  const v = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};
const MORSE: Record<string, string> = {
  a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.",
  h: "....", i: "..", j: ".---", k: "-.-", l: ".-..", m: "--", n: "-.",
  o: "---", p: ".--.", q: "--.-", r: ".-.", s: "...", t: "-", u: "..-",
  v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
  "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
};

export function round51Deterministic(text: string): string | null {
  const t = String(text || "").trim();
  let m: RegExpMatchArray | null;
  const after = (re: RegExp) => (m = t.match(re)) ? (m[1] ?? "").trim() : null;
  let rest: string | null;

  if (/^(újabb 50 funkció|második 50 funkció|50 új funkció)(?:\s|$)/i.test(t))
    return "🧮 Újabb 50 funkció:\n" +
      ROUND51_FEATURES.map((f, i) => `${i + 1}. ${f}`).join("\n") +
      "\nPéldák: „egységár 1299 750 g”, „bmr férfi 85 kg 180 cm 34 év”, " +
      "„futó tempó 10 km 50 perc”, „morse: szia”.";

  // 1 egységár
  if ((rest = after(/^egységár\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[0]! < 0 || n[1]! <= 0) return err("egységár 1299 750 g vagy egységár 1299 1,5 kg");
    const kg = /\bkg\b/i.test(rest) ? n[1]! : /\bl\b|liter/i.test(rest) ? n[1]! : n[1]! / 1000;
    const unit = /\bl\b|liter/i.test(rest) ? "liter" : "kg";
    return `Egységár: ${ft(n[0]!)} / ${fmt(n[1]!)} ${unit === "kg" && !/\bkg\b/i.test(rest) ? "g" : unit} = ${ft(n[0]! / kg)}/${unit}.`;
  }
  // 2 árfolyam
  if ((rest = after(/^árfolyam\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[1]! <= 0) return err("árfolyam 100 euró 405 ft (árfolyam kézzel megadva)");
    const cur = /eur|€/i.test(rest) ? "EUR" : /usd|dollár|\$/i.test(rest) ? "USD" : /gbp|font/i.test(rest) ? "GBP" : "deviza";
    return `Árfolyam: ${fmt(n[0]!)} ${cur} × ${fmt(n[1]!)} Ft = ${ft(n[0]! * n[1]!)} (megadott árfolyammal, nem élő adat).`;
  }
  // 3 infláció
  if ((rest = after(/^infláció\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n[0]! < 0 || n[2]! < 0) return err("infláció 100000 5% 3 év");
    const v = n[0]! * Math.pow(1 + n[1]! / 100, n[2]!);
    return `Infláció: ${ft(n[0]!)} ${fmt(n[1]!)}%/év mellett ${fmt(n[2]!)} év múlva névlegesen ${ft(v)}, mai vásárlóerőben ${ft(n[0]! / Math.pow(1 + n[1]! / 100, n[2]!))}.`;
  }
  // 4 órabér
  if ((rest = after(/^(?:órabér|havi bér)\s+(.+)$/i)) !== null) {
    const n = nums(rest), hours = n[1] ?? 168;
    if (!n.length || n[0]! < 0 || hours <= 0) return err("órabér 3000 168 óra vagy havi bér 600000 168 óra");
    return /^havi/i.test(t)
      ? `Havi bér: ${ft(n[0]!)} / ${fmt(hours)} óra = ${ft(n[0]! / hours)}/óra.`
      : `Órabér: ${ft(n[0]!)}/óra × ${fmt(hours)} óra = ${ft(n[0]! * hours)}/hó.`;
  }
  // 5 túlóra
  if ((rest = after(/^túlóra\s+(.+)$/i)) !== null) {
    const n = nums(rest), pct = n[2] ?? 50;
    if (n.length < 2 || n.some((x) => x < 0)) return err("túlóra 3000 ft/óra 10 óra 50%");
    return `Túlóra: ${fmt(n[1]!)} óra × ${ft(n[0]!)}/óra + ${fmt(pct)}% pótlék = ${ft(n[0]! * n[1]! * (1 + pct / 100))} (pótlék ${ft(n[0]! * n[1]! * pct / 100)}).`;
  }
  // 6 arányos szabadság
  if ((rest = after(/^(?:arányos szabadság|szabadság arányos)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[0]! < 0 || n[1]! < 0 || n[1]! > 12) return err("arányos szabadság 25 nap 7 hónap");
    return `Arányos szabadság: ${fmt(n[0]!)} nap × ${fmt(n[1]!)}/12 hónap = ${fmt(n[0]! * n[1]! / 12, 1)} nap.`;
  }
  // 7 munkaidő
  if ((rest = after(/^munkaidő\s+(.+)$/i)) !== null) {
    const times = [...rest.matchAll(/(\d{1,2})[:.](\d{2})/g)]
      .map((x) => hm(x[0])).filter((x): x is number => x !== null);
    const n = nums(rest.replace(/\d{1,2}[:.]\d{2}/g, ""));
    const brk = n[0] ?? 0;
    if (times.length < 2 || brk < 0) return err("munkaidő 8:00 16:30 szünet 30 perc");
    let diff = times[1]! - times[0]!;
    if (diff < 0) diff += 1440;
    const net = diff - brk;
    if (net < 0) return err("munkaidő 8:00 16:30 szünet 30 perc (szünet hosszabb a műszaknál)");
    return `Munkaidő: ${hmFmt(times[0]!)}–${hmFmt(times[1]!)} = ${fmt(diff / 60)} óra, szünet ${fmt(brk, 0)} perc, nettó ${fmt(net / 60)} óra (${Math.floor(net / 60)} óra ${net % 60} perc).`;
  }
  // 8 munkanap hozzáadás
  if ((rest = after(/^munkanap hozzáadás\s+(.+)$/i)) !== null) {
    const d = dateIn(rest), n = nums(rest.replace(/\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?/, ""));
    if (!d || !n.length || !Number.isInteger(n[0])) return err("munkanap hozzáadás 2026-12-27 5");
    let remaining = Math.abs(n[0]!), step = n[0]! >= 0 ? 1 : -1;
    const out = new Date(d);
    while (remaining > 0) {
      out.setDate(out.getDate() + step);
      if (out.getDay() >= 1 && out.getDay() <= 5) remaining--;
    }
    return `Munkanap hozzáadás: ${isoDate(d)} ${n[0]! >= 0 ? "+" : "−"} ${Math.abs(n[0]!)} munkanap = ${isoDate(out)} (ünnepnapok nélkül).`;
  }
  // 9 ISO hét
  if ((rest = after(/^(?:hét száma|iso hét)\s+(.+)$/i)) !== null) {
    const d = dateIn(rest);
    if (!d) return err("hét száma 2026-12-27");
    const th = new Date(d); th.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const yearStart = new Date(th.getFullYear(), 0, 4);
    const week = 1 + Math.round(((th.getTime() - yearStart.getTime()) / DAY -
      3 + ((yearStart.getDay() + 6) % 7)) / 7);
    return `ISO hét: ${isoDate(d)} = ${th.getFullYear()}. év ${week}. hete.`;
  }
  // 10 hét napja
  if ((rest = after(/^hét napja\s+(.+)$/i)) !== null) {
    const d = dateIn(rest);
    if (!d) return err("hét napja 2026-12-27");
    const names = ["vasárnap", "hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat"];
    return `Hét napja: ${isoDate(d)} ${names[d.getDay()]}.`;
  }
  // 11 év napja
  if ((rest = after(/^év napja\s+(.+)$/i)) !== null) {
    const d = dateIn(rest);
    if (!d) return err("év napja 2026-12-27");
    const start = new Date(d.getFullYear(), 0, 1);
    const leap = (d.getFullYear() % 4 === 0 && d.getFullYear() % 100 !== 0) ||
      d.getFullYear() % 400 === 0;
    return `Év napja: ${isoDate(d)} az év ${Math.round((d.getTime() - start.getTime()) / DAY) + 1}. napja (${leap ? 366 : 365} napos év).`;
  }
  // 12 holdfázis
  if ((rest = after(/^holdfázis(?:\s+(.+))?$/i)) !== null) {
    const d = rest ? dateIn(rest) : new Date();
    if (!d) return err("holdfázis 2026-12-27");
    const synodic = 29.53058867;
    const known = Date.UTC(2000, 0, 6, 18, 14);
    const age = (((d.getTime() - known) / DAY) % synodic + synodic) % synodic;
    const illum = (1 - Math.cos(2 * Math.PI * age / synodic)) / 2 * 100;
    const phase = age < 1.8 ? "újhold" : age < 7.4 ? "növekvő sarló" :
      age < 9.2 ? "első negyed" : age < 14.8 ? "növekvő hold" :
      age < 16.6 ? "telihold" : age < 22.1 ? "fogyó hold" :
      age < 23.9 ? "utolsó negyed" : "fogyó sarló";
    return `Holdfázis ${isoDate(d)}: ${phase}, holdkor ${fmt(age, 1)} nap, megvilágítottság kb. ${fmt(illum, 0)}% (becslés).`;
  }
  // 13 időzóna
  if ((rest = after(/^időzóna\s+(.+)$/i)) !== null) {
    const base = hm(rest), n = nums(rest.replace(/\d{1,2}[:.]\d{2}/g, ""));
    if (base === null || n.length < 2) return err("időzóna 12:00 +1 +9 (UTC eltolások órában)");
    return `Időzóna: ${hmFmt(base)} UTC${n[0]! >= 0 ? "+" : ""}${fmt(n[0]!)} = ${hmFmt(base + (n[1]! - n[0]!) * 60)} UTC${n[1]! >= 0 ? "+" : ""}${fmt(n[1]!)}.`;
  }
  // 14 recept
  if ((rest = after(/^recept\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n[0]! <= 0 || n[1]! <= 0 || n[2]! < 0)
      return err("recept 4 adag 6 adag 500 g (mennyiség átszámítása)");
    return `Recept: ${fmt(n[0]!)} adag → ${fmt(n[1]!)} adag, ${fmt(n[2]!)} egység helyett ${fmt(n[2]! * n[1]! / n[0]!)} egység kell (×${fmt(n[1]! / n[0]!)}).`;
  }
  // 15 sütő hőfok
  if ((rest = after(/^(?:sütő hőfok|sütő)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! < 0 || n[0]! > 300) return err("sütő hőfok 180");
    const gas = Math.max(1, Math.round((n[0]! - 121) / 14) + 1);
    return `Sütő: ${fmt(n[0]!, 0)} °C hagyományos = ${fmt(n[0]! - 20, 0)} °C légkeveréses, kb. gázjelölés ${n[0]! < 121 ? "1 alatt" : gas}.`;
  }
  // 16 koffein
  if ((rest = after(/^koffein\s+(.+)$/i)) !== null) {
    const n = nums(rest), count = n[0] ?? 1;
    if (count < 0) return err("koffein 2 eszpresszó / koffein 1 energiaital");
    const per = /energiaital/i.test(rest) ? 80 : /filter|hosszú/i.test(rest) ? 95 :
      /tea/i.test(rest) ? 47 : /kóla|cola/i.test(rest) ? 35 : 63;
    const total = per * count;
    return `Koffein (becslés): ${fmt(count)} adag × kb. ${per} mg = ${fmt(total, 0)} mg. Felnőtt napi ajánlott maximum kb. 400 mg.`;
  }
  // 17 véralkohol
  if ((rest = after(/^véralkohol\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[0]! <= 0 || n[1]! < 0) return err("véralkohol 85 kg 40 g alkohol 2 óra (férfi/nő megadható)");
    const r = /nő|no\b/i.test(rest) ? 0.55 : 0.68, hours = n[2] ?? 0;
    const bac = Math.max(0, n[1]! / (n[0]! * r) - 0.15 * hours);
    return `Véralkohol becslés (Widmark): kb. ${fmt(bac)} ezrelék. Csak tájékoztató, vezetéshez nem használható, Magyarországon zéró tolerancia van.`;
  }
  // 18 testzsír
  if ((rest = after(/^testzsír\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x <= 0)) return err("testzsír férfi 85 kg 180 cm 34 év");
    const h = n[1]! > 3 ? n[1]! / 100 : n[1]!, bmi = n[0]! / (h * h);
    const sex = /nő|no\b/i.test(rest) ? 0 : 1;
    const bf = 1.2 * bmi + 0.23 * n[2]! - 10.8 * sex - 5.4;
    return `Testzsír becslés (Deurenberg): kb. ${fmt(bf, 1)}% (BMI ${fmt(bmi, 1)}). Tájékoztató jellegű.`;
  }
  // 19 ideális testsúly
  if ((rest = after(/^ideális testsúly\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! <= 0) return err("ideális testsúly 180 cm");
    const h = n[0]! > 3 ? n[0]! / 100 : n[0]!;
    return `Ideális testsúly tartomány ${fmt(h * 100, 0)} cm-hez (BMI 18,5–24,9): ${fmt(18.5 * h * h, 1)}–${fmt(24.9 * h * h, 1)} kg.`;
  }
  // 20 BMR
  if ((rest = after(/^bmr\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x <= 0)) return err("bmr férfi 85 kg 180 cm 34 év");
    const h = n[1]! > 3 ? n[1]! : n[1]! * 100;
    const bmr = 10 * n[0]! + 6.25 * h - 5 * n[2]! + (/nő|no\b/i.test(rest) ? -161 : 5);
    return `Alapanyagcsere (Mifflin–St Jeor): kb. ${fmt(bmr, 0)} kcal/nap.`;
  }
  // 21 TDEE
  if ((rest = after(/^(?:napi kalória|tdee)\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x <= 0)) return err("napi kalória férfi 85 kg 180 cm 34 év közepes");
    const h = n[1]! > 3 ? n[1]! : n[1]! * 100;
    const bmr = 10 * n[0]! + 6.25 * h - 5 * n[2]! + (/nő|no\b/i.test(rest) ? -161 : 5);
    const factor = /nagyon aktív|sportoló/i.test(rest) ? 1.725 :
      /aktív/i.test(rest) ? 1.55 : /közepes|meresekelt|mérsékelt/i.test(rest) ? 1.375 :
      /könnyű/i.test(rest) ? 1.2 : 1.2;
    return `Napi kalória szükséglet: BMR kb. ${fmt(bmr, 0)} kcal, aktivitási szorzó ${fmt(factor, 3)} → kb. ${fmt(bmr * factor, 0)} kcal/nap.`;
  }
  // 22 makró
  if ((rest = after(/^makró\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! <= 0) return err("makró 2500 kcal");
    const kcal = n[0]!;
    return `Makró ${fmt(kcal, 0)} kcal-hoz (30/40/30): fehérje ${fmt(kcal * .3 / 4, 0)} g, szénhidrát ${fmt(kcal * .4 / 4, 0)} g, zsír ${fmt(kcal * .3 / 9, 0)} g.`;
  }
  // 23 futó tempó
  if ((rest = after(/^futó tempó\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n.some((x) => x <= 0)) return err("futó tempó 10 km 50 perc");
    const pace = n[1]! / n[0]!;
    return `Futó tempó: ${fmt(n[0]!)} km ${fmt(n[1]!)} perc alatt = ${Math.floor(pace)}:${String(Math.round((pace % 1) * 60)).padStart(2, "0")} perc/km, sebesség ${fmt(n[0]! / (n[1]! / 60))} km/h.`;
  }
  // 24 tempó sebesség
  if ((rest = after(/^tempó sebesség\s+(.+)$/i)) !== null) {
    const paceMin = hm(rest), n = nums(rest);
    const pace = paceMin !== null ? paceMin / 60 : n[0];
    if (!pace || pace <= 0) return err("tempó sebesség 5:00 perc/km");
    return `Tempó: ${Math.floor(pace)}:${String(Math.round((pace % 1) * 60)).padStart(2, "0")} perc/km = ${fmt(60 / pace)} km/h.`;
  }
  // 25 versenyidő Riegel
  if ((rest = after(/^versenyidő\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x <= 0)) return err("versenyidő 10 km 50 perc 21,1 km");
    const pred = n[1]! * Math.pow(n[2]! / n[0]!, 1.06);
    return `Versenyidő előrejelzés (Riegel): ${fmt(n[0]!)} km ${fmt(n[1]!)} perc alapján ${fmt(n[2]!)} km kb. ${Math.floor(pred / 60)} óra ${fmt(pred % 60, 0)} perc.`;
  }
  // 26 kerékpár áttétel
  if ((rest = after(/^kerékpár áttétel\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x <= 0)) return err("kerékpár áttétel 50 11 fog 90 kadencia 700 mm kerék");
    const wheel = (n[3] ?? 700) / 1000 * Math.PI;
    const speed = n[0]! / n[1]! * wheel * n[2]! * 60 / 1000;
    return `Kerékpár: ${fmt(n[0]!, 0)}/${fmt(n[1]!, 0)} áttétel, ${fmt(n[2]!, 0)} kadencia → kb. ${fmt(speed, 1)} km/h.`;
  }
  // 27 gumi méret
  if ((rest = after(/^gumi méret\s+(.+)$/i)) !== null) {
    const m2 = rest.match(/(\d{3})\/(\d{2})\s*[rR](\d{2})/);
    if (!m2) return err("gumi méret 205/55 R16");
    const width = Number(m2[1]), ratio = Number(m2[2]), rim = Number(m2[3]);
    const side = width * ratio / 100, diameter = rim * 25.4 + 2 * side;
    return `Gumi ${width}/${ratio} R${rim}: oldalfal ${fmt(side, 1)} mm, átmérő ${fmt(diameter, 1)} mm, kerület ${fmt(diameter * Math.PI / 1000)} m.`;
  }
  // 28 hatótáv
  if ((rest = after(/^hatótáv\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n.some((x) => x <= 0)) return err("hatótáv 50 liter 6,5 l/100km");
    return `Hatótáv: ${fmt(n[0]!)} liter, ${fmt(n[1]!)} l/100 km fogyasztás → kb. ${fmt(n[0]! / n[1]! * 100, 0)} km.`;
  }
  // 29 töltési idő
  if ((rest = after(/^töltési idő\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n.some((x) => x <= 0)) return err("töltési idő 58 kwh 11 kw");
    const hours = n[0]! / n[1]! / 0.9;
    return `Töltési idő: ${fmt(n[0]!)} kWh ${fmt(n[1]!)} kW töltővel, 90% hatásfokkal kb. ${fmt(hours, 1)} óra (${Math.floor(hours)} óra ${fmt((hours % 1) * 60, 0)} perc).`;
  }
  // 30 napelem
  if ((rest = after(/^napelem\s+(.+)$/i)) !== null) {
    const n = nums(rest), yieldKwh = n[1] ?? 1100;
    if (!n.length || n[0]! <= 0 || yieldKwh <= 0) return err("napelem 5 kwp 1100 kwh/kwp");
    return `Napelem becslés: ${fmt(n[0]!)} kWp × ${fmt(yieldKwh, 0)} kWh/kWp/év = kb. ${fmt(n[0]! * yieldKwh, 0)} kWh/év, napi átlag ${fmt(n[0]! * yieldKwh / 365, 1)} kWh.`;
  }
  // 31 akku üzemidő
  if ((rest = after(/^akku üzemidő\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n.some((x) => x <= 0)) return err("akku üzemidő 100 wh 20 w");
    return `Akku üzemidő: ${fmt(n[0]!)} Wh / ${fmt(n[1]!)} W = kb. ${fmt(n[0]! / n[1]! * 0.85, 1)} óra (85% hasznos kapacitással).`;
  }
  // 32 LED megtakarítás
  if ((rest = after(/^led megtakarítás\s+(.+)$/i)) !== null) {
    const n = nums(rest), price = n[3] ?? 70;
    if (n.length < 3 || n.some((x) => x < 0)) return err("led megtakarítás 60 w 9 w 4 óra/nap 70 ft/kwh");
    const savedKwhYear = (n[0]! - n[1]!) / 1000 * n[2]! * 365;
    return `LED megtakarítás: ${fmt(n[0]!, 0)} W → ${fmt(n[1]!, 0)} W, napi ${fmt(n[2]!)} óra → évi ${fmt(savedKwhYear, 1)} kWh, kb. ${ft(savedKwhYear * price)}/év.`;
  }
  // 33 fűtés költség gáz
  if ((rest = after(/^fűtés költség\s+(.+)$/i)) !== null) {
    const n = nums(rest), price = n[1] ?? 120;
    if (!n.length || n[0]! < 0 || price < 0) return err("fűtés költség 100 m3 gáz 120 ft/m3");
    const kwh = n[0]! * 10.55;
    return `Fűtés: ${fmt(n[0]!)} m³ gáz ≈ ${fmt(kwh, 0)} kWh hő, ${ft(price)}/m³ mellett ${ft(n[0]! * price)}.`;
  }
  // 34 festék
  if ((rest = after(/^festék\s+(.+)$/i)) !== null) {
    const n = nums(rest), coats = n[1] ?? 2, cover = n[2] ?? 10;
    if (!n.length || n[0]! <= 0 || coats <= 0 || cover <= 0) return err("festék 40 m2 2 réteg 10 m2/liter");
    return `Festék: ${fmt(n[0]!)} m², ${fmt(coats)} réteg, ${fmt(cover)} m²/liter kiadósság → kb. ${fmt(n[0]! * coats / cover, 1)} liter.`;
  }
  // 35 csempe
  if ((rest = after(/^csempe\s+(.+)$/i)) !== null) {
    const n = nums(rest), waste = n[3] ?? 10;
    if (n.length < 3 || n.some((x) => x <= 0)) return err("csempe 12 m2 30 60 cm 10% ráhagyás");
    const tile = n[1]! / 100 * (n[2]! / 100);
    return `Csempe: ${fmt(n[0]!)} m², ${fmt(n[1]!, 0)}×${fmt(n[2]!, 0)} cm lap, ${fmt(waste)}% ráhagyás → kb. ${Math.ceil(n[0]! * (1 + waste / 100) / tile)} darab.`;
  }
  // 36 beton
  if ((rest = after(/^beton\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x <= 0)) return err("beton 5 m 3 m 0,15 m");
    const v = n[0]! * n[1]! * n[2]!;
    return `Beton: ${fmt(n[0]!)}×${fmt(n[1]!)}×${fmt(n[2]!)} m = ${fmt(v)} m³, kb. ${fmt(v * 2400, 0)} kg.`;
  }
  // 37 öntözés
  if ((rest = after(/^öntözés\s+(.+)$/i)) !== null) {
    const n = nums(rest), mm = n[1] ?? 5;
    if (!n.length || n[0]! <= 0 || mm < 0) return err("öntözés 100 m2 5 mm");
    return `Öntözés: ${fmt(n[0]!)} m² × ${fmt(mm)} mm víz = ${fmt(n[0]! * mm, 0)} liter.`;
  }
  // 38 medence
  if ((rest = after(/^medence\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || n.some((x) => x <= 0)) return err("medence 8 m 4 m 1,5 m");
    const v = n[0]! * n[1]! * n[2]!;
    return `Medence: ${fmt(n[0]!)}×${fmt(n[1]!)}×${fmt(n[2]!)} m = ${fmt(v, 1)} m³ = ${fmt(v * 1000, 0)} liter víz.`;
  }
  // 39 nyomás
  if ((rest = after(/^nyomás\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length) return err("nyomás 2 bar / nyomás 200 kpa / nyomás 1 atm");
    const bar = /kpa/i.test(rest) ? n[0]! / 100 : /atm/i.test(rest) ? n[0]! * 1.01325 :
      /\bpa\b/i.test(rest) ? n[0]! / 100000 : n[0]!;
    return `Nyomás: ${fmt(bar)} bar = ${fmt(bar * 100, 1)} kPa = ${fmt(bar / 1.01325)} atm = ${fmt(bar * 14.5038, 1)} psi.`;
  }
  // 40 nyomaték
  if ((rest = after(/^nyomaték\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length) return err("nyomaték 200 nm / nyomaték 150 lb-ft");
    return /lb/i.test(rest)
      ? `Nyomaték: ${fmt(n[0]!)} lb-ft = ${fmt(n[0]! * 1.3558, 1)} Nm.`
      : `Nyomaték: ${fmt(n[0]!)} Nm = ${fmt(n[0]! / 1.3558, 1)} lb-ft.`;
  }
  // 41 szög
  if ((rest = after(/^szög\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length) return err("szög 90 fok / szög 1,57 radián");
    return /radián|radian|\brad\b/i.test(rest)
      ? `Szög: ${fmt(n[0]!)} radián = ${fmt(n[0]! * 180 / Math.PI)} fok.`
      : `Szög: ${fmt(n[0]!)} fok = ${fmt(n[0]! * Math.PI / 180, 4)} radián.`;
  }
  // 42 DMS
  if ((rest = after(/^dms\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 3 || Math.abs(n[1]!) >= 60 || Math.abs(n[2]!) >= 60)
      return err("dms 47 33 36 (fok perc másodperc)");
    const sign = n[0]! < 0 ? -1 : 1;
    const dec = sign * (Math.abs(n[0]!) + Math.abs(n[1]!) / 60 + Math.abs(n[2]!) / 3600);
    return `Koordináta: ${fmt(n[0]!, 0)}° ${fmt(n[1]!, 0)}′ ${fmt(n[2]!)}″ = ${fmt(dec, 6)} decimális fok.`;
  }
  // 43 iránytű
  if ((rest = after(/^iránytű\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length) return err("iránytű 135 fok");
    const dirs = ["észak", "északkelet", "kelet", "délkelet", "dél",
      "délnyugat", "nyugat", "északnyugat"];
    const deg = ((n[0]! % 360) + 360) % 360;
    return `Iránytű: ${fmt(deg, 0)}° = ${dirs[Math.round(deg / 45) % 8]}.`;
  }
  // 44 szélhűtés
  if ((rest = after(/^szélhűtés\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[1]! < 0) return err("szélhűtés -5 fok 30 km/h");
    const v = Math.pow(n[1]!, 0.16);
    const chill = 13.12 + 0.6215 * n[0]! - 11.37 * v + 0.3965 * n[0]! * v;
    return `Szélhűtés: ${fmt(n[0]!, 1)} °C, ${fmt(n[1]!, 0)} km/h szél → hőérzet kb. ${fmt(chill, 1)} °C.`;
  }
  // 45 hőérzet
  if ((rest = after(/^hőérzet\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[1]! < 0 || n[1]! > 100) return err("hőérzet 32 fok 70% páratartalom");
    const tC = n[0]!, rh = n[1]!, tF = tC * 9 / 5 + 32;
    const hiF = -42.379 + 2.04901523 * tF + 10.14333127 * rh -
      0.22475541 * tF * rh - 0.00683783 * tF * tF - 0.05481717 * rh * rh +
      0.00122874 * tF * tF * rh + 0.00085282 * tF * rh * rh -
      0.00000199 * tF * tF * rh * rh;
    return `Hőérzet: ${fmt(tC, 1)} °C, ${fmt(rh, 0)}% páratartalom → kb. ${fmt((hiF - 32) * 5 / 9, 1)} °C.`;
  }
  // 46 harmatpont
  if ((rest = after(/^harmatpont\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (n.length < 2 || n[1]! <= 0 || n[1]! > 100) return err("harmatpont 25 fok 60% páratartalom");
    const a = 17.27, b = 237.7;
    const alpha = a * n[0]! / (b + n[0]!) + Math.log(n[1]! / 100);
    return `Harmatpont: ${fmt(n[0]!, 1)} °C, ${fmt(n[1]!, 0)}% páratartalom → kb. ${fmt(b * alpha / (a - alpha), 1)} °C.`;
  }
  // 47 hangsebesség
  if ((rest = after(/^hangsebesség(?:\s+(.+))?$/i)) !== null) {
    const n = nums(rest || ""), temp = n[0] ?? 20;
    return `Hangsebesség ${fmt(temp, 1)} °C levegőben: kb. ${fmt(331.3 + 0.606 * temp, 1)} m/s (${fmt((331.3 + 0.606 * temp) * 3.6, 0)} km/h).`;
  }
  // 48 fényév
  if ((rest = after(/^fényév\s+(.+)$/i)) !== null) {
    const n = nums(rest);
    if (!n.length || n[0]! < 0) return err("fényév 4,24");
    return `Fényév: ${fmt(n[0]!)} fényév = ${fmt(n[0]! * 9.4607)} billió km, fényútidő ${fmt(n[0]!)} év.`;
  }
  // 49 Morse
  if ((rest = after(/^morse dekódolás[:\s]+(.+)$/i)) !== null) {
    const rev: Record<string, string> = {};
    for (const [k, v] of Object.entries(MORSE)) rev[v] = k;
    const words = rest.trim().split(/\s*\/\s*/).map((w) =>
      w.trim().split(/\s+/).map((c) => rev[c] ?? "�").join(""));
    return `Morse dekódolva: ${words.join(" ")}`;
  }
  if ((rest = after(/^morse[:\s]+(.+)$/i)) !== null) {
    const clean = rest.toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const out = clean.split(/\s+/).map((w) =>
      [...w].map((c) => MORSE[c] ?? "").filter(Boolean).join(" ")).join(" / ");
    return out ? `Morse: ${out}` : "Morse: nincs kódolható karakter (a-z, 0-9).";
  }
  // 50 Caesar
  if ((rest = after(/^caesar\s+(.+)$/is)) !== null) {
    const m2 = rest.match(/^(-?\d+)\s+(.+)$/s);
    if (!m2) return err("caesar 3 titkos szöveg (negatív eltolás dekódol)");
    const shift = ((Number(m2[1]) % 26) + 26) % 26;
    const out = [...m2[2]!].map((c) => {
      if (/[a-z]/.test(c)) return String.fromCharCode((c.charCodeAt(0) - 97 + shift) % 26 + 97);
      if (/[A-Z]/.test(c)) return String.fromCharCode((c.charCodeAt(0) - 65 + shift) % 26 + 65);
      return c;
    }).join("");
    return `Caesar (${m2[1]} eltolás): ${out}`;
  }
  return null;
}
