// NovaSwarm 0.9.2 — 2. fázis: skill rendszer, automatikus MCP, dreaming.
// Sandbox: generált kód csak tiszta függvény lehet (import/hálózat/fájl/child
// process tiltva statikus ellenőrzéssel + Node permission model + timeout +
// scrubbed env + külön gyerekfolyamat, sosem rootként, root kapcsolótól függetlenül).
// Külső tartalom = adat, nem utasítás. Generált kódba felhasználói szöveg/titok nem kerülhet.
import fs from "node:fs";
import { st, serverT } from "../i18n.js";
import { runSandboxed } from "../system/sandbox.js";
import path from "node:path";
import crypto from "node:crypto";
import { errMsg } from "../state/index.js";
import type { NovaConfig, DynamicRecord, PhaseContext } from "../state/index.js";

let ctx: PhaseContext | null = null; // {cfg, db, audit, saveCfg, DATA, spendToday, capUsd, capReached,
                //  rawModel, mcpStopAll, auditVerify, memoryCount, VERSION}
const now = () => new Date().toISOString();
const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const slug = (s: string) => String(s || "").toLowerCase()
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

// ---- generált kód ellenőrzése: csak tiszta függvény, semmi más ----
const BANNED = [/\bimport\b/, /\brequire\s*\(/, /\bfetch\s*\(/, /\beval\s*\(/,
  /\bFunction\s*\(/, /\bprocess\b/, /\bchild_process\b/, /\bfs\b/, /\bnet\b/,
  /\bhttp\b/, /\bdns\b/, /\bos\b/, /\bglobalThis\b/, /\bconstructor\b/,
  /__proto__/, /\bwhile\s*\(\s*true\s*\)/, /\bsetInterval\b/, /\bsetTimeout\b/];
const SECRET_LIKE = /(sk-[a-zA-Z0-9]{8,}|AKIA[0-9A-Z]{12,}|ghp_[a-zA-Z0-9]{8,}|xox[bap]-[a-zA-Z0-9-]+|Bearer\s+[a-zA-Z0-9._-]{12,}|api[_-]?key\s*[:=]\s*["'][^"']{6,}|password\s*[:=]\s*["'][^"']{4,})/i;
export function validateCode(code: string, userText = "") {
  const c = String(code || "");
  if (c.length < 10 || c.length > 8000) return "a kód mérete nem megfelelő (10–8000 karakter)";
  if (!/export\s+default\s+(async\s+)?function/.test(c) &&
      !/export\s+default\s+(async\s*)?\(/.test(c))
    return "a kódnak `export default function(input) {...}` formájúnak kell lennie";
  for (const re of BANNED) if (re.test(c)) return `tiltott elem a generált kódban: ${re.source}`;
  if (SECRET_LIKE.test(c)) return "titok-gyanús minta a generált kódban, elutasítva";
  // Felhasználói szöveg nem kerülhet a kódba: 12+ karakteres egybefüggő részlet sem.
  const u = String(userText || "").trim();
  if (u.length >= 12) {
    // Minden eltolást ellenőrzünk (a 6-os lépés kihagyta pl. a 3-tól
    // induló részletet), a kód 12-gramjaival lineáris időben.
    const grams = new Set<string>();
    for (let i = 0; i + 12 <= c.length; i++) grams.add(c.slice(i, i + 12));
    for (let i = 0; i + 12 <= u.length; i++)
      if (grams.has(u.slice(i, i + 12)))
        return "felhasználói szöveg kerülne a generált kódba, elutasítva";
  }
  return null;
}

// ---- sandbox futtatás: gyerekfolyamat, permission model, timeout, scrubbed env ----
const RUNNER = `
import { pathToFileURL } from "node:url";
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
try {
  const mod = await import(pathToFileURL(process.argv[2]).href);
  const fn = mod.default;
  if (typeof fn !== "function") throw new Error("nincs default export függvény");
  const out = await fn(JSON.parse(input || "{}"));
  process.stdout.write(JSON.stringify({ ok: true, out: String(out).slice(0, 4000) }));
} catch (e) {
  process.stdout.write(JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 500) }));
}`;
export async function sandboxRun(codeFile: string, input: unknown,
  timeoutMs = 5000): Promise<DynamicRecord> {
  const dir = path.dirname(codeFile);
  // 0.9.38: egyedi runner fájl hívasonként. A korábbi közös
  // .sandbox-runner.mjs-t a szerverindításkori skill-seed és egy
  // párhuzamos createSkill/updateSkill egyszerre írhatta, CI-ban
  // flaky (időzítésfüggő) hibát okozva.
  const runner = path.join(dir,
    `.sandbox-runner-${process.pid}-${crypto.randomUUID()}.mjs`);
  try { fs.writeFileSync(runner, RUNNER, { mode: 0o600 }); } catch {}
  // Node permission model + runSandboxed (systemd-run+bwrap, ha
  // elérhető; különben őszintén jelölt fallback). Hálózat tiltva.
  const r = await runSandboxed({ command: process.execPath,
    args: ["--permission", `--allow-fs-read=${dir}`,
      "--max-old-space-size=64", runner, codeFile],
    cwd: dir, timeoutMs, stdin: JSON.stringify(input || {}) });
  try { fs.unlinkSync(runner); } catch {}
  const meta = { sandboxMode: r.mode, isolation: r.isolation,
    networkIsolated: r.networkIsolated,
    ...(r.fallbackReason ? { fallbackReason: r.fallbackReason } : {}) };
  if (r.timedOut)
    return { ok: false, error: `sandbox időtúllépés (${timeoutMs} ms)`, ...meta };
  const out = String(r.stdout ?? ""), err = String(r.stderr ?? "");
  try {
    return { ...JSON.parse(out.trim().split("\n").pop() ?? ""), ...meta };
  } catch {
    return { ok: false,
      error: ("sandbox hiba: " + (err || out || r.error || "")).slice(0, 500),
      ...meta };
  }
}

// ---- beépített skill sablonok (fix kód, felhasználói szöveg nélkül) ----
const CALC_CODE = `export default function (input) {
  const expr = String(input.expression || input.text || "")
    .replace(/,/g, ".").replace(/[^0-9.+\\-*/() %]/g, " ").trim();
  if (!expr || !/[0-9]/.test(expr)) return "Nem találtam számolható kifejezést.";
  const tokens = expr.match(/\\d+(?:\\.\\d+)?|[+\\-*/()%]/g) || [];
  let pos = 0;
  const peek = () => tokens[pos];
  function parseExpr() { let v = parseTerm();
    while (peek() === "+" || peek() === "-") { const op = tokens[pos++];
      const r = parseTerm(); v = op === "+" ? v + r : v - r; } return v; }
  function parseTerm() { let v = parseFactor();
    while (peek() === "*" || peek() === "/" || peek() === "%") { const op = tokens[pos++];
      // Utótag-százalék: "50%" = 0.5, "50%+10" = 10.5; szám előtt modulo.
      if (op === "%" && !/^[0-9(]/.test(tokens[pos] || "")) { v = v / 100; continue; }
      const r = parseFactor(); v = op === "*" ? v * r : op === "/" ? v / r : v % r; } return v; }
  function parseFactor() { const t = tokens[pos++];
    if (t === "(") { const v = parseExpr();
      if (tokens[pos] !== ")") throw new Error("hibás kifejezés"); pos++; return v; }
    if (t === "-") return -parseFactor();
    if (t === "+") return parseFactor();
    const n = Number(t); if (Number.isNaN(n)) throw new Error("hibás kifejezés"); return n; }
  const result = parseExpr();
  if (pos < tokens.length) throw new Error("hibás kifejezés");
  if (!Number.isFinite(result)) return "Az eredmény nem véges szám.";
  const rounded = Math.round(result * 1e10) / 1e10;
  const fmt = Number.isInteger(rounded)
    ? String(rounded).replace(/\\B(?=(\\d{3})+(?!\\d))/g, " ") : String(rounded);
  return expr.replace(/\\s+/g, " ") + " = " + fmt;
}`;
// Parancs-előtag levágása kettősponttal és anélkül is:
// „fordítsd meg alma” -> „alma”, nem a teljes parancsot fordítjuk meg.
function skillPayload(t: string, cmd: RegExp): string {
  const s = String(t || "").trim();
  const i = s.search(/[:：]/);
  if (i >= 0 && cmd.test(s.slice(0, i))) return s.slice(i + 1).trim();
  return s.replace(cmd, "").trim();
}

const FIN_HELPER = `
function nums(s){var t=String(s||"");for(var i=0;i<5;i++)t=t.replace(/(\\d)[\\u00a0\\u202f](\\d{3})(?!\\d)/g,"$1$2");
 var m=t.match(/-?\\d[\\d.]*(?:,\\d+)?(?:[eE][+-]?\\d+)?/g)||[];var out=[];
 for(var j=0;j<m.length;j++){var x=m[j],sci=x.match(/^(-?\\d+(?:[.,]\\d+)?)[eE]([+-]?\\d+)$/),n;
  if(sci)n=Number(sci[1].replace(",",".")+"e"+sci[2]);
  else if(/^-?\\d{1,3}(\\.\\d{3})+(,\\d+)?$/.test(x))n=Number(x.replace(/\\./g,"").replace(",","."));
  else n=Number(x.replace(",","."));
  if(!isFinite(n))return null;out.push(n);}return out;}
function fmt(n,d){if(d===undefined)d=2;if(!isFinite(n))return String(n);
 if(Math.abs(n)>=1e21)return n.toExponential(Math.min(d,6)).replace(".",",").replace(/,?0+e/,"e");
 var s=n.toLocaleString("hu-HU",{maximumFractionDigits:d,minimumFractionDigits:0}).replace(/[\\u00a0\\u202f]/g," ");
 return s.replace(/^(-?\\d{4,})(,\\d+)?$/,function(_,i,f){return i.replace(/\\B(?=(\\d{3})+(?!\\d))/g," ")+(f||"");});}
function ft(n){return fmt(Math.round(n),0)+" Ft";}
function err(u){return "Hiányos vagy hibás adat. Használat: "+u;}
`;
const finSkill = (body: string) =>
  `export default function (input) {${FIN_HELPER}\n${body}\n}`;
export const SKILL_TEMPLATES: DynamicRecord[] = [
  { name: "szamologep", kind: "calc", description: "Aritmetikai kifejezés kiszámolása",
    trigger: "(számolj|szamolj|mennyi|számold ki|szamold ki)",
    code: CALC_CODE, testInput: { expression: "19+23" }, testExpected: "42",
    inputFrom: (t: string) => ({ expression: t, text: t }) },
  { name: "szoszamlalo", kind: "wordcount", description: "Szavak és karakterek számolása",
    trigger: "(hány szó|hany szo|szavak száma|szoszaml)",
    code: `export default function (input) {
  const t = String(input.text || "").trim();
  const words = t ? t.split(/\\s+/).length : 0;
  return words + " szó, " + t.length + " karakter.";
}`,
    testInput: { text: "egy ketto harom" }, testExpected: "3 szó",
    inputFrom: (t: string) => ({ text: skillPayload(t,
      /^(?:hány szó|hany szo|szavak száma|szószáml\S*|szoszaml\S*)\s*(?:van\s+)?(?:ebben\s+)?[:：]?\s*/i) }) },
  { name: "nagybetusito", kind: "upper", description: "Szöveg nagybetűsítése",
    trigger: "(nagybetűs|nagybetus|csupa nagy)",
    code: `export default function (input) {
  return String(input.text || "").toUpperCase();
}`,
    testInput: { text: "alma" }, testExpected: "ALMA",
    inputFrom: (t: string) => ({ text: skillPayload(t,
      /^(?:nagybetűs\S*|nagybetus\S*|csupa nagy\S*)\s*[:：]?\s*/i) }) },
  { name: "szovegfordito", kind: "reverse", description: "Szöveg megfordítása",
    trigger: "(fordítsd meg|forditsd meg|visszafelé|visszafele)",
    code: `export default function (input) {
  return [...String(input.text || "")].reverse().join("");
}`,
    testInput: { text: "alma" }, testExpected: "amla",
    inputFrom: (t: string) => ({ text: skillPayload(t,
      /^(?:fordítsd meg|forditsd meg|visszafelé|visszafele)\s*[:：]?\s*/i) }) },
  { name: "datumido", kind: "datetime", description: "Aktuális dátum és idő (Budapest)",
    trigger: "(milyen nap van|hány óra|hany ora|dátum|datum|mennyi az idő)",
    code: `export default function () {
  return new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest",
    dateStyle: "full", timeStyle: "medium" }).format(new Date());
}`,
    testInput: {}, testExpected: "20", inputFrom: () => ({}) },
  // 0.9.32: meglévő tiszta funkciók skillbe téve (Gábor szabálya).
  { name: "afa-szamolo", kind: "afa", description: "ÁFA nettó/bruttó számítás (alap 27%)",
    trigger: "(áfa|afa)",
    code: `export default function (input) {
  const nums = String(input.text || "").replace(",", ".").match(/\\d+(?:\\.\\d+)?/g) || [];
  const amount = Number(nums[0] || 0), rate = Number(nums[1] || 27);
  if (!amount) return "Adj meg összeget, pl. áfa bruttó 12700.";
  const gross = /brutt/i.test(String(input.text)) ? amount : amount * (1 + rate / 100);
  const netto = gross / (1 + rate / 100);
  return "Nettó " + Math.round(netto) + " Ft, ÁFA " + Math.round(gross - netto) +
    " Ft (" + rate + "%), bruttó " + Math.round(gross) + " Ft.";
}`,
    testInput: { text: "áfa bruttó 12700" }, testExpected: "Nettó 10000",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "bmi-szamolo", kind: "bmi", description: "BMI számítás kg és cm alapján",
    trigger: "(bmi|testtömeg)",
    code: `export default function (input) {
  const nums = String(input.text || "").replace(",", ".").match(/\\d+(?:\\.\\d+)?/g) || [];
  const kg = Number(nums[0] || 0); let cm = Number(nums[1] || 0);
  if (cm && cm < 3) cm = cm * 100;
  if (!kg || !cm) return "Adj meg kg-ot és cm-t, pl. bmi 85 kg 180 cm.";
  const bmi = kg / Math.pow(cm / 100, 2);
  return "BMI: " + bmi.toFixed(1) + " (" + kg + " kg, " + cm + " cm).";
}`,
    testInput: { text: "bmi 85 kg 180 cm" }, testExpected: "BMI: 26.2",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "szazalek-szamolo", kind: "percent", description: "Százalékszámítás: mennyi X százaléka Y-nak",
    trigger: "(százaléka|szazaleka|százalék|szazalek)",
    code: `export default function (input) {
  const nums = String(input.text || "").replace(",", ".").match(/\\d+(?:\\.\\d+)?/g) || [];
  const pct = Number(nums[0] || 0), base = Number(nums[1] || 0);
  if (!pct || !base) return "Pl. mennyi 20 százaléka 50000-nek?";
  return base + " " + pct + "%-a = " + Math.round(base * pct / 100 * 100) / 100 + ".";
}`,
    testInput: { text: "mennyi 20 százaléka 50000-nek" }, testExpected: "10000",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "egysegar-szamolo", kind: "unitprice", description: "Egységár számítás ár és mennyiség alapján",
    trigger: "(egységár|egysegar)",
    code: `export default function (input) {
  const nums = String(input.text || "").replace(",", ".").match(/\\d+(?:\\.\\d+)?/g) || [];
  const price = Number(nums[0] || 0), qty = Number(nums[1] || 0);
  if (!price || !qty) return "Pl. egységár 1200 Ft 500 g.";
  return "Egységár: " + Math.round(price / qty * 100) / 100 + " Ft/egység (" +
    price + " Ft / " + qty + ").";
}`,
    testInput: { text: "egységár 1200 500" }, testExpected: "2.4",
    inputFrom: (t: string) => ({ text: t }) },
  // 0.9.38: pénzügyi számolók core-ból skillbe (round50 #2-7 törölve).
  { name: "kedvezmeny-szamolo", kind: "discount", description: "Kedvezmény számítás: összeg és százalék alapján",
    trigger: "^(kedvezmény)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||n.length<2||n[0]<0||n[1]<0||n[1]>100)return err("kedvezmény 20000 15%");
return "Kedvezmény: "+ft(n[0])+" − "+fmt(n[1])+"% ("+ft(n[0]*n[1]/100)+") = "+ft(n[0]*(1-n[1]/100))+".";`),
    testInput: { text: "kedvezmény 20000 15%" }, testExpected: "17 000 Ft",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "valtozas-szamolo", kind: "change", description: "Százalékos változás két érték között",
    trigger: "^(százalékos változás|változás)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||n.length<2||n[0]===0)return err("változás 100 125");
var d=(n[1]-n[0])/Math.abs(n[0])*100;
return "Változás: "+fmt(n[0])+" → "+fmt(n[1])+" = "+(d>=0?"+":"")+fmt(d)+"% ("+fmt(n[1]-n[0])+").";`),
    testInput: { text: "változás 100 125" }, testExpected: "+25%",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "osztas-szamolo", kind: "split", description: "Összeg osztása főre, fejenkénti rész",
    trigger: "^(osztás|ossz el|számla osztás)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||n.length<2||n[0]<0||n[1]%1!==0||n[1]<1)return err("osztás 12000 4 fő");
return "Osztás: "+ft(n[0])+" / "+n[1]+" fő = "+ft(n[0]/n[1])+" fejenként.";`),
    testInput: { text: "osztás 12000 4 fő" }, testExpected: "3 000 Ft",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "borravalo-szamolo", kind: "tip", description: "Borravaló számítás százalékkal (alap 10%)",
    trigger: "^(borravaló)\\s",
    code: finSkill(`var n=nums(input.text);var pct=n&&n.length>1?n[1]:10;
if(!n||!n.length||n[0]<0||pct<0||pct>100)return err("borravaló 8500 10%");
return "Borravaló "+fmt(pct)+"%: "+ft(n[0]*pct/100)+", összesen "+ft(n[0]*(1+pct/100))+".";`),
    testInput: { text: "borravaló 8500 10%" }, testExpected: "9 350 Ft",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "hitel-szamolo", kind: "loan", description: "Hitel havi törlesztő annuitással",
    trigger: "^(hitel|törlesztő)\\s",
    code: finSkill(`var n=nums(input.text);var months=n?Math.round((n[2]||0)*12):0;
if(!n||n.length<3||n[0]<=0||n[1]<0||n[1]>100||months<1||months>1200)return err("hitel 5000000 7% 20 év");
var r=n[1]/100/12;var pay=r===0?n[0]/months:n[0]*r/(1-Math.pow(1+r,-months));
if(!isFinite(pay)||pay<=0)return err("hitel 5000000 7% 20 év");
return "Hitel: "+ft(n[0])+", "+fmt(n[1])+"% éves kamat, "+fmt(n[2])+" év ("+months+" hó) → havi törlesztő "+ft(pay)+", összes visszafizetés "+ft(pay*months)+", kamat "+ft(pay*months-n[0])+".";`),
    testInput: { text: "hitel 5000000 7% 20 év" }, testExpected: "38 765 Ft",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "megtakaritas-szamolo", kind: "savings", description: "Kamatos kamat megtakarítás havi befizetéssel",
    trigger: "^(kamatos kamat|megtakarítás)\\s",
    code: finSkill(`var n=nums(input.text);var monthly=n&&n.length>3?n[3]:0;var months=n?Math.round((n[2]||0)*12):0;
if(!n||n.length<3||n[0]<0||n[1]<0||n[1]>100||n[2]<0||months>1200||monthly<0)return err("megtakarítás 1000000 5% 10 év [havi 50000]");
var r=n[1]/100/12;var g=Math.pow(1+r,months);
var bal=n[0]*g+(r===0?monthly*months:monthly*(g-1)/r);
if(!isFinite(bal))return err("megtakarítás 1000000 5% 10 év [havi 50000]");
var paid=n[0]+monthly*months;
return "Megtakarítás: kezdő "+ft(n[0])+", "+fmt(n[1])+"%/év, "+fmt(n[2])+" év"+(monthly?", havi "+ft(monthly):"")+" → "+ft(bal)+" (befizetés "+ft(paid)+", kamat "+ft(bal-paid)+").";`),
    testInput: { text: "megtakarítás 1000000 0% 1 év 10000" }, testExpected: "1 120 000 Ft",
    inputFrom: (t: string) => ({ text: t }) },
  // 0.9.40: út/egészség/dátum számolók core-ból skillbe (round50
  // #8-9, #11-14 törölve, kimenet paritással).
  { name: "utikoltseg-szamolo", kind: "tripfuel", description: "Útiköltség üzemanyaggal: km, fogyasztás, literár",
    trigger: "^(útiköltség|utikoltseg)\\s",
    code: finSkill(`var n=nums(String(input.text||"").replace(/l\\s*\\/\\s*100\\s*km/gi," ").replace(/\\/100km/gi," "));if(!n||n.length<3||n.some(function(x){return x<0;}))return err("útiköltség 300 km 6,5 l/100km 650 Ft/l");
var liters=n[0]*n[1]/100;
return "Útiköltség: "+fmt(n[0])+" km, "+fmt(n[1])+" l/100 km, "+ft(n[2])+"/l → "+fmt(liters)+" liter, "+ft(liters*n[2])+".";`),
    testInput: { text: "útiköltség 300 km 6,5 l/100km 650 Ft/l" }, testExpected: "12 675 Ft",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "fogyasztas-szamolo", kind: "fueluse", description: "Fogyasztás l/100 km távolság és liter alapján",
    trigger: "^(fogyasztás)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||n.length<2||n[0]<=0||n[1]<0)return err("fogyasztás 420 km 27 liter");
return "Fogyasztás: "+fmt(n[1])+" liter / "+fmt(n[0])+" km = "+fmt(n[1]/n[0]*100)+" l/100 km.";`),
    testInput: { text: "fogyasztás 420 km 27 liter" }, testExpected: "6,43 l/100 km",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "vizbevitel-szamolo", kind: "water", description: "Napi vízbevitel ajánlás testsúly alapján",
    trigger: "^(vízbevitel|mennyi vizet)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||!n.length||n[0]<=0||n[0]>1000)return err("vízbevitel 85 kg");
return "Napi vízbevitel ajánlás "+fmt(n[0])+" kg-ra: kb. "+fmt(n[0]*0.035,1)+" liter (35 ml/kg, tájékoztató).";`),
    testInput: { text: "vízbevitel 85 kg" }, testExpected: "3 liter",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "alvasciklus-szamolo", kind: "sleepcycle", description: "Alvásciklus ébredési idők lefekvési időből",
    trigger: "^(alvásciklus|mikor keljek)\\s",
    code: finSkill(`var hm=String(input.text||"").match(/(\\d{1,2})[:.](\\d{2})/);
if(!hm||Number(hm[1])>23||Number(hm[2])>59)return err("alvásciklus 23:00");
var base=new Date();base.setHours(Number(hm[1]),Number(hm[2]),0,0);
var times=[4,5,6].map(function(c){var d=new Date(base.getTime()+15*60000+c*90*60000);
return c+" ciklus: "+d.toLocaleTimeString("hu-HU",{hour:"2-digit",minute:"2-digit"});});
return "Alvásciklus "+hm[1]+":"+hm[2]+" lefekvéssel (+15 perc elalvás): "+times.join(", ")+".";`),
    testInput: { text: "alvásciklus 23:00" }, testExpected: "6 ciklus",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "datumkulonbseg-szamolo", kind: "datediff", description: "Dátumkülönbség napokban két dátum között",
    trigger: "^(dátumkülönbség|hány nap)\\s",
    code: finSkill(`function pd(x){var m=String(x).match(/^(\\d{4})[-.](\\d{1,2})[-.](\\d{1,2})\\.?$/);if(!m)return null;
var d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
return d.getFullYear()===Number(m[1])&&d.getMonth()===Number(m[2])-1&&d.getDate()===Number(m[3])?d:null;}
var ds=String(input.text||"").match(/\\d{4}[-.]\\d{1,2}[-.]\\d{1,2}\\.?/g)||[];
var a=ds[0]?pd(ds[0]):null,b=ds[1]?pd(ds[1]):null;
if(!a||!b)return err("hány nap 2026-12-26 2027-01-01");
return "Dátumkülönbség: "+Math.round(Math.abs(b.getTime()-a.getTime())/86400000)+" nap.";`),
    testInput: { text: "hány nap 2026-12-26 2027-01-01" }, testExpected: "6 nap",
    inputFrom: (t: string) => ({ text: t }) },
  // 0.9.41: Growth tervező skillek (külső küldés/trade nélkül).
  { name: "cold-email-kapacitas", kind: "coldemail",
    description: "Cold-email mailbox/domain kapacitás számítás küldés nélkül",
    trigger: "^(cold email kapacitás|mailbox számítás)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||!n.length||n[0]<=0)return err("cold email kapacitás 10000 25");
var per=n[1]||25;var boxes=Math.ceil(n[0]/per);var domains=Math.ceil(boxes/3);
return "Cold-email kapacitás: "+fmt(n[0])+"/nap, "+fmt(per)+"/mailbox → "+boxes+" mailbox, "+domains+" domain (3 mailbox/domain). Küldés kapuzott.";`),
    testInput: { text: "cold email kapacitás 10000 25" }, testExpected: "400 mailbox",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "lead-pontszam", kind: "leadscore",
    description: "Lead pontszám ICP, büdzsé, döntéshozó, időzítés, elköteleződés alapján",
    trigger: "^(lead pontszám)\\s",
    code: finSkill(`var t=String(input.text||"").toLowerCase();var s=0;
if(/icp/.test(t))s+=30;if(/büdzsé|budget/.test(t))s+=20;
if(/döntéshozó|decision/.test(t))s+=20;if(/időzítés|timeline/.test(t))s+=15;
if(/elkötelez|engaged/.test(t))s+=15;
return "Lead pontszám: "+s+"/100 ("+(s>=75?"hot, booking":s>=45?"warm, qualification":"cold, nurture")+").";`),
    testInput: { text: "lead pontszám icp büdzsé döntéshozó" },
    testExpected: "70/100", inputFrom: (t: string) => ({ text: t }) },
  { name: "trading-kockazat", kind: "tradingrisk",
    description: "Paper trading pozícióméret tőke, kockázat és stop távolság alapján",
    trigger: "^(trading kockázat|pozícióméret)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||n.length<4||n.some(function(x){return x<=0;}))return err("pozícióméret 10000 1 100 2");
var risk=n[0]*n[1]/100;var qty=risk/(n[2]*n[3]/100);
return "Paper pozícióméret: kockázat "+fmt(risk)+", mennyiség "+fmt(qty,4)+". Valós kereskedés kapuzott.";`),
    testInput: { text: "pozícióméret 10000 1 100 2" }, testExpected: "50",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "funnel-szamolo", kind: "funnel",
    description: "Sales funnel konverzió lead, minősített, booking, ügyfél alapján",
    trigger: "^(funnel)\\s",
    code: finSkill(`var n=nums(input.text);if(!n||n.length<4||n[0]<=0)return err("funnel 1000 200 50 10");
return "Funnel: lead→minősített "+fmt(n[1]/n[0]*100)+"%, minősített→booking "+fmt(n[2]/n[1]*100)+"%, booking→ügyfél "+fmt(n[3]/n[2]*100)+"%, teljes "+fmt(n[3]/n[0]*100)+"%. ";`),
    testInput: { text: "funnel 1000 200 50 10" }, testExpected: "teljes 1%",
    inputFrom: (t: string) => ({ text: t }) },
  { name: "munkanapok-szamolo", kind: "workdays", description: "Munkanapok száma két dátum között (hétfő-péntek)",
    trigger: "^(munkanapok)\\s",
    code: finSkill(`function pd(x){var m=String(x).match(/^(\\d{4})[-.](\\d{1,2})[-.](\\d{1,2})\\.?$/);if(!m)return null;
var d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
return d.getFullYear()===Number(m[1])&&d.getMonth()===Number(m[2])-1&&d.getDate()===Number(m[3])?d:null;}
var ds=String(input.text||"").match(/\\d{4}[-.]\\d{1,2}[-.]\\d{1,2}\\.?/g)||[];
var a=ds[0]?pd(ds[0]):null,b=ds[1]?pd(ds[1]):null;
if(!a||!b)return err("munkanapok 2026-12-01 2026-12-31");
if(a>b){var tmp=a;a=b;b=tmp;}
var count=0;for(var d=new Date(a);d<=b;d.setDate(d.getDate()+1))
if(d.getDay()>=1&&d.getDay()<=5)count++;
return "Munkanapok (hétfő–péntek, ünnepnapok nélkül): "+count+" nap.";`),
    testInput: { text: "munkanapok 2026-12-01 2026-12-31" }, testExpected: "23 nap",
    inputFrom: (t: string) => ({ text: t }) }
];
const templateForText = (t: string) => SKILL_TEMPLATES.find((s) =>
  new RegExp(s.trigger, "i").test(t)) || null;
const templateForKind = (k: string) => SKILL_TEMPLATES.find((s) => s.kind === k) || null;

// ---- skill tárolás / létrehozás / futtatás ----
function skillDir() {
  const d = path.join(ctx!.DATA!, "skills");
  fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  return d;
}
export function listSkills() {
  return ctx!.db!.prepare(
    "SELECT name,version,description,trigger,enabled,test_ok,error,runs,fails,created,updated FROM skills ORDER BY name").all();
}
const getSkill = (name: string) => ctx!.db!.prepare("SELECT * FROM skills WHERE name=?").get(name);

export async function createSkill(spec: DynamicRecord, source = "auto"): Promise<DynamicRecord> {
  // spec: {name, description, trigger, code, testInput, testExpected, userText}
  if (ctx!.cfg.lockdown) return { ok: false, error: "LOCKDOWN BE: skill nem hozható létre" };
  const name = slug(spec.name);
  if (!name) return { ok: false, error: "hibás skill név" };
  const trigger = String(spec.trigger || "");
  // 0.9.23: ReDoS trigger elutasítása (beágyazott kvantor).
  if (trigger.length > 200 || /\([^)]*[+*][^)]*\)[+*]/.test(trigger) ||
      /\(\?:[^)]*[+*][^)]*\)[+*]/.test(trigger))
    return { ok: false, error: "skill trigger túl összetett (ReDoS védelem)" };
  try { if (trigger) new RegExp(trigger, "i"); }
  catch { return { ok: false, error: "skill trigger érvénytelen regex" }; }
  const invalid = validateCode(spec.code, spec.userText || "");
  const prev = getSkill(name);
  const version = prev ? prev.version + 1 : 1;
  const file = path.join(skillDir(), name + ".mjs");
  let testOk = false, error = invalid || "";
  if (!invalid) {
    fs.writeFileSync(file, String(spec.code), { mode: 0o600 });
    const r = await sandboxRun(file, spec.testInput || {});
    if (!r.ok) error = "teszt hiba: " + r.error;
    else if (spec.testExpected && !String(r.out).includes(String(spec.testExpected)))
      error = `teszt nem egyezik: várt részlet „${spec.testExpected}”, kapott: ${String(r.out).slice(0, 120)}`;
    else testOk = true;
  }
  // Letiltott skill magától nem kapcsol vissza: csak explicit reenable.
  const disabledPreserved = !!(prev && !prev.enabled && !spec.reenable);
  const enabled = testOk && !disabledPreserved ? 1 : 0;
  ctx!.db!.prepare(`INSERT INTO skills(name,version,description,trigger,code,enabled,test_ok,error,runs,fails,created,updated)
    VALUES(?,?,?,?,?,?,?,?,0,0,?,?) ON CONFLICT(name) DO UPDATE SET version=excluded.version,
    description=excluded.description, trigger=excluded.trigger, code=excluded.code,
    enabled=excluded.enabled, test_ok=excluded.test_ok, error=excluded.error, fails=0, updated=excluded.updated`)
    .run(name, version, String(spec.description || "").slice(0, 300),
      String(spec.trigger || "").slice(0, 300), String(spec.code || ""),
      enabled, testOk ? 1 : 0, error.slice(0, 500), now(), now());
  ctx?.audit?.(testOk ? "skill.create" : "skill.create.failed",
    `${name} v${version} (${source})${testOk ? "" : ": " + error.slice(0, 120)}`);
  return { ok: testOk, name, version, enabled: !!enabled, disabledPreserved, error };
}

export async function runSkill(skill: DynamicRecord, input: unknown) {
  if (ctx!.cfg.lockdown) return { ok: false, error: "LOCKDOWN BE" };
  if (!skill.enabled) return { ok: false, error: `a(z) ${skill.name} skill le van tiltva` };
  const file = path.join(skillDir(), skill.name + ".mjs");
  if (!fs.existsSync(file)) fs.writeFileSync(file, skill.code, { mode: 0o600 });
  const r = await sandboxRun(file, input || {});
  // 0.9.23: egymást követő hibák; siker nulláz.
  ctx!.db!.prepare(r.ok
    ? "UPDATE skills SET runs=runs+1, fails=0 WHERE name=?"
    : "UPDATE skills SET runs=runs+1, fails=fails+1 WHERE name=?")
    .run(skill.name);
  ctx?.audit?.(r.ok ? "skill.run" : "skill.run.failed", skill.name);
  return r;
}

// 0.9.32: Skill menü — részletek, szerkesztés sandbox teszttel, törlés.
export function skillDetail(name: string) {
  const s = getSkill(slug(name)); if (!s) return null;
  const tpl = SKILL_TEMPLATES.find((x) => x.name === s.name);
  return { name: s.name, version: s.version,
    description: s.description || tpl?.description || "Egyéni skill: a leírás szerkesztésben megadható.",
    trigger: s.trigger || "", code: s.code || "", enabled: !!s.enabled,
    testOk: !!s.test_ok, error: s.error || "", runs: s.runs, fails: s.fails,
    created: s.created, updated: s.updated, builtin: !!tpl };
}
export async function updateSkill(name: string, patch: DynamicRecord) {
  const cur = getSkill(slug(name)); if (!cur) return { ok: false, error: "nincs ilyen skill" };
  if (ctx!.cfg.lockdown) return { ok: false, error: "LOCKDOWN BE: skill nem szerkeszthető" };
  const description = String(patch.description ?? cur.description ?? "").slice(0, 300);
  const trigger = String(patch.trigger ?? cur.trigger ?? "").slice(0, 300);
  const code = String(patch.code ?? cur.code ?? "");
  if (trigger.length > 200 || /\([^)]*[+*][^)]*\)[+*]/.test(trigger))
    return { ok: false, error: "skill trigger túl összetett (ReDoS védelem)" };
  try { if (trigger) new RegExp(trigger, "i"); }
  catch { return { ok: false, error: "skill trigger érvénytelen regex" }; }
  const invalid = validateCode(code, "");
  if (invalid) return { ok: false, error: invalid };
  // Szerkesztett kód csak sandbox teszt után mentődik; hiba esetén régi marad.
  const tmp = path.join(skillDir(),
    `.edit-${cur.name}-${process.pid}-${crypto.randomUUID()}.mjs`);
  fs.writeFileSync(tmp, code, { mode: 0o600 });
  const tpl = SKILL_TEMPLATES.find((x) => x.name === cur.name);
  const r = await sandboxRun(tmp, patch.testInput || tpl?.testInput || {});
  try { fs.unlinkSync(tmp); } catch {}
  if (!r.ok) return { ok: false, error: "sandbox teszt hiba: " + r.error };
  fs.writeFileSync(path.join(skillDir(), cur.name + ".mjs"), code, { mode: 0o600 });
  ctx!.db!.prepare("UPDATE skills SET description=?,trigger=?,code=?,version=version+1,test_ok=1,error='',updated=? WHERE name=?")
    .run(description, trigger, code, now(), cur.name);
  if (SKILL_TEMPLATES.some((x) => x.name === cur.name)) {
    const ed = new Set<string>(ctx!.cfg.editedBuiltinSkills || []);
    ed.add(cur.name); ctx!.cfg.editedBuiltinSkills = [...ed]; ctx?.saveCfg?.();
  }
  ctx?.audit?.("skill.update", cur.name);
  return { ok: true, skill: skillDetail(cur.name) };
}
export function deleteSkill(name: string, confirm: unknown) {
  const cur = getSkill(slug(name)); if (!cur) return { ok: false, error: "nincs ilyen skill" };
  if (confirm !== cur.name) return { ok: false, error: "törléshez írd be pontosan a skill nevét megerősítésként" };
  ctx!.db!.prepare("DELETE FROM skills WHERE name=?").run(cur.name);
  if (SKILL_TEMPLATES.some((x) => x.name === cur.name)) {
    const del = new Set<string>(ctx!.cfg.deletedBuiltinSkills || []);
    del.add(cur.name); ctx!.cfg.deletedBuiltinSkills = [...del];
    ctx?.saveCfg?.();
  }
  try { fs.unlinkSync(path.join(skillDir(), cur.name + ".mjs")); } catch {}
  ctx?.audit?.("skill.delete", cur.name);
  return { ok: true, deleted: cur.name };
}
export function setSkillEnabled(name: string, on: boolean): DynamicRecord | null {
  const s = getSkill(slug(name));
  if (!s) return null;
  if (on && !s.test_ok) return { ok: false, error: "hibás tesztű skill nem kapcsolható be" };
  ctx!.db!.prepare("UPDATE skills SET enabled=?, updated=? WHERE name=?")
    .run(on ? 1 : 0, now(), s.name);
  ctx?.audit?.(on ? "skill.enable" : "skill.disable", s.name);
  return { ok: true, name: s.name, enabled: !!on };
}

// Ismétlődő feladat felismerése: számokat levágva normalizált minta számlálása.
export function noteTaskPattern(text: string) {
  const tpl = templateForText(text);
  const pattern = tpl ? "template:" + tpl.kind
    : slug(String(text).replace(/[0-9]+/g, "#")).slice(0, 80);
  if (!pattern) return { pattern, count: 0, template: tpl };
  ctx!.db!.prepare(`INSERT INTO task_patterns(pattern,count,last_ts) VALUES(?,1,?)
    ON CONFLICT(pattern) DO UPDATE SET count=count+1, last_ts=excluded.last_ts`)
    .run(pattern, now());
  const row = ctx!.db!.prepare("SELECT count FROM task_patterns WHERE pattern=?").get(pattern);
  return { pattern, count: row?.count, template: tpl };
}

async function ensureTemplateSkill(tpl: DynamicRecord, source: string, { explicit = false }: DynamicRecord = {}): Promise<DynamicRecord> {
  const existing = getSkill(tpl.name);
  if (existing && existing.enabled) return { skill: existing, created: false };
  if (existing && !existing.enabled && !explicit)
    return { skill: existing, created: false, disabled: true }; // nem kapcsol vissza magától
  const r = await createSkill({ ...tpl, userText: "", reenable: explicit }, source);
  return { skill: getSkill(tpl.name), created: r.ok && r.enabled, result: r };
}

/** 0.9.32: beépített skillek seedelése, hogy a Skill menüben látszanak.
 *  Csak hiányzókat hoz létre sandbox teszttel; kikapcsoltat nem kapcsol vissza. */
export async function seedBuiltinSkills() {
  let created = 0;
  for (const tpl of SKILL_TEMPLATES) {
    if ((ctx!.cfg.deletedBuiltinSkills || []).includes(tpl.name)) continue;
    const existing = getSkill(tpl.name);
    if (existing) {
      // Szerkesztett builtin kódot a seed nem ír felül.
      if (existing.code !== tpl.code &&
          !(ctx!.cfg.editedBuiltinSkills || []).includes(tpl.name) &&
          (existing.description || "") === tpl.description)
        await updateSkill(tpl.name, { code: tpl.code, testInput: tpl.testInput });
      continue;
    }
    const r = await createSkill({ ...tpl, userText: "" }, "builtin-seed");
    if (r.ok) created++;
  }
  return { created, total: SKILL_TEMPLATES.length };
}

// Modell által generált skill: kód JSON-ban, ellenőrzés + sandbox teszt után él csak.
async function generateSkillWithModel(description: string): Promise<DynamicRecord> {
  if (ctx!.capReached!()) return { ok: false, error: "napi költési cap elérve, nem hívok modellt" };
  const prompt = `Írj egy JavaScript skillt erre a feladatra: ${description}
Szabályok: egyetlen fájl, "export default function (input) { ... }" forma, input objektum,
visszatérés string. TILOS: import, require, fetch, process, fs, hálózat, fájl, eval,
felhasználói szöveg vagy titok beégetése. Csak tiszta számítás/szövegfeldolgozás.
Válaszolj KIZÁRÓLAG JSON-nal: {"name":"rovid-nev","description":"...","trigger":"regex részlet magyar kulcsszavakkal","code":"...","testInput":{},"testExpected":"a teszt kimenetének részlete"}`;
  const raw = await ctx!.rawModel!(prompt);
  const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  let spec; try { spec = JSON.parse(json); }
  catch { return { ok: false, error: "a modell nem adott érvényes JSON skillt" }; }
  return createSkill({ ...spec, userText: description }, "model");
}

// ---- automatikus MCP: helyi szerver generálása, hash allowlist, vault auth ----
function mcpDir() {
  const d = path.join(ctx!.DATA!, "mcp");
  fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  return d;
}
const MCP_TEMPLATES = [
  { match: /(számol|szamol|kalkul|calc)/i, name: "szamologep-mcp",
    description: "Számológép MCP (helyi, generált)",
    tools: [{ name: "szamol", description: "Aritmetikai kifejezés kiszámolása",
      code: CALC_CODE, testInput: { expression: "19+23" }, testExpected: "42",
      inputSchema: { type: "object", properties: { expression: { type: "string" } },
        required: ["expression"] } }] },
  { match: /(szöveg|szoveg|text)/i, name: "szoveg-mcp",
    description: "Szövegfeldolgozó MCP (helyi, generált)",
    tools: [
      { name: "szoszamlalo", description: "Szavak számolása",
        code: SKILL_TEMPLATES[1]!.code, testInput: { text: "egy ketto" },
        testExpected: "2 szó",
        inputSchema: { type: "object", properties: { text: { type: "string" } },
          required: ["text"] } },
      { name: "nagybetusito", description: "Nagybetűsítés",
        code: SKILL_TEMPLATES[2]!.code, testInput: { text: "alma" },
        testExpected: "ALMA",
        inputSchema: { type: "object", properties: { text: { type: "string" } },
          required: ["text"] } }] },
  { match: /(dátum|datum|idő|ido|time|date)/i, name: "datum-mcp",
    description: "Dátum/idő MCP (helyi, generált)",
    tools: [{ name: "most", description: "Aktuális dátum és idő Budapesten",
      code: SKILL_TEMPLATES[4]!.code, testInput: {}, testExpected: "20",
      inputSchema: { type: "object", properties: {} } }] },
];

function mcpServerSource(tools: DynamicRecord[]) {
  const fns = tools.map((t: DynamicRecord, i: number) =>
    `const tool${i} = (${t.code.replace(/export\s+default\s+/, "")});`).join("\n");
  const meta = tools.map((t: DynamicRecord, i: number) => ({ name: t.name, description: t.description,
    inputSchema: t.inputSchema || { type: "object", properties: {} }, idx: i }));
  return `// Automatikusan generált helyi MCP szerver (NovaSwarm ${ctx?.VERSION || "0.9.7"}). Titok nincs benne.
import readline from "node:readline";
${fns}
const TOOLS = ${JSON.stringify(meta)};
const FNS = [${tools.map((_: DynamicRecord, i: number) => "tool" + i).join(",")}];
const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
readline.createInterface({ input: process.stdin }).on("line", async (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.method === "initialize") send({ jsonrpc: "2.0", id: m.id, result: {
    protocolVersion: "2024-11-05", capabilities: { tools: {} },
    serverInfo: { name: "novaswarm-auto-mcp", version: "${ctx?.VERSION || "0.9.7"}" } } });
  else if (m.method === "tools/list") send({ jsonrpc: "2.0", id: m.id, result: {
    tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
  else if (m.method === "tools/call") {
    const t = TOOLS.find((x) => x.name === m.params.name);
    if (!t) return send({ jsonrpc: "2.0", id: m.id, result: { isError: true,
      content: [{ type: "text", text: "ismeretlen eszköz" }] } });
    try {
      const out = await FNS[t.idx](m.params.arguments || {});
      send({ jsonrpc: "2.0", id: m.id, result: {
        content: [{ type: "text", text: String(out).slice(0, 4000) }] } });
    } catch (e) {
      send({ jsonrpc: "2.0", id: m.id, result: { isError: true,
        content: [{ type: "text", text: "eszközhiba: " + String(e.message || e).slice(0, 300) }] } });
    }
  }
});
`;
}

export async function createAutoMcp(spec: DynamicRecord, source = "auto"): Promise<DynamicRecord> {
  // spec: {name, description, tools:[{name,description,code,testInput,testExpected,inputSchema}],
  //        secretEnv?, userText?}
  if (ctx!.cfg.lockdown) return { ok: false, error: "LOCKDOWN BE: MCP nem hozható létre" };
  if (ctx!.cfg.autoMcpEnabled === false)
    return { ok: false, error: "az automatikus MCP ki van kapcsolva a beállításokban" };
  const name = slug(spec.name);
  if (!name || !Array.isArray(spec.tools) || !spec.tools.length)
    return { ok: false, error: "hibás MCP specifikáció" };
  // Valódi auth csak vaultból: hiányzó kulcs = fail-closed, semmi nem indul.
  if (spec.secretEnv && !ctx!.cfg.mcpSecrets?.[spec.secretEnv]) {
    ctx?.audit?.("mcp.auto.rejected", `${name}: hiányzó vault kulcs (${spec.secretEnv})`);
    return { ok: false, needsSecret: spec.secretEnv,
      error: `hiányzó engedély/kulcs: a(z) ${spec.secretEnv} nincs a vaultban, ` +
        "ezért fail-closed nem hoztam létre az MCP szervert. " +
        "Add meg a kulcsot a beállításokban (vaultba kerül), utána újra kérheted." };
  }
  for (const t of spec.tools) {
    const invalid = validateCode(t.code, spec.userText || "");
    if (invalid) {
      ctx?.audit?.("mcp.auto.rejected", `${name}/${t.name}: ${invalid.slice(0, 120)}`);
      return { ok: false, error: `MCP eszköz (${t.name}) elutasítva: ${invalid}` };
    }
    const tmpFile = path.join(mcpDir(), `.test-${name}-${slug(t.name)}.mjs`);
    fs.writeFileSync(tmpFile, t.code, { mode: 0o600 });
    const r = await sandboxRun(tmpFile, t.testInput || {});
    try { fs.unlinkSync(tmpFile); } catch {}
    if (!r.ok || (t.testExpected && !String(r.out).includes(String(t.testExpected)))) {
      ctx?.audit?.("mcp.auto.rejected", `${name}/${t.name}: teszt hiba`);
      return { ok: false, error: `MCP eszköz (${t.name}) sandbox tesztje hibás: ` +
        (r.ok ? `várt „${t.testExpected}”, kapott: ${String(r.out).slice(0, 120)}` : r.error) +
        " — nem hoztam létre, őszintén jelölve." };
    }
  }
  const sourceCode = mcpServerSource(spec.tools);
  const file = path.join(mcpDir(), name + ".mjs");
  fs.writeFileSync(file, sourceCode, { mode: 0o600 });
  const hash = sha256(sourceCode);
  const entry = { name, command: `${process.execPath} ${file}`, hash, auto: true,
    description: String(spec.description || "").slice(0, 300),
    ...(spec.secretEnv ? { secretEnv: spec.secretEnv } : {}) };
  ctx!.cfg.mcpServers = [...(ctx!.cfg.mcpServers || []).filter((x) => x.name !== name), entry];
  ctx?.saveCfg?.();
  ctx?.mcpStopAll?.();
  ctx?.audit?.("mcp.auto.create", `${name} (${source}, ${spec.tools.length} eszköz, hash ${hash.slice(0, 12)})`);
  return { ok: true, name, hash, tools: spec.tools.map((t: DynamicRecord) => t.name),
    description: entry.description };
}

async function generateMcpWithModel(description: string, secretEnv: string | null): Promise<DynamicRecord> {
  if (ctx!.capReached!()) return { ok: false, error: "napi költési cap elérve, nem hívok modellt" };
  const prompt = `Tervezz helyi MCP szervert erre az integrációs kérésre: ${description}
Minden eszköz tiszta JavaScript függvény: "export default function (input) { ... }", string visszatérés.
TILOS: import, require, fetch, process, fs, hálózat, fájl, eval, titok vagy felhasználói szöveg beégetése.
Ha külső API kellene, őszintén csak helyi számítás/szövegfeldolgozás készülhet.
Válaszolj KIZÁRÓLAG JSON-nal: {"name":"rovid-mcp","description":"...","tools":[{"name":"eszkoz","description":"...","code":"export default function (input) {...}","testInput":{},"testExpected":"részlet","inputSchema":{"type":"object","properties":{}}}]}`;
  const raw = await ctx!.rawModel!(prompt);
  const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  let spec; try { spec = JSON.parse(json); }
  catch { return { ok: false, error: "a modell nem adott érvényes JSON MCP tervet" }; }
  return createAutoMcp({ ...spec, secretEnv, userText: description }, "model");
}

// Command-hash allowlist ellenőrzés MCP indítás előtt (server.js hívja).
export function verifyMcpEntry(srv: DynamicRecord) {
  // 0.9.23: shell operátoros parancs nem allowlistelhető.
  if (/[;|&`$><\n]/.test(String(srv.command || "")))
    return { ok: false, error: `MCP (${srv.name}) shell operátoros parancs nem engedélyezett` };
  if (!srv.hash) {
    // Kézi, hash nélküli bejegyzés allowlist nélkül nem fut (fail-closed);
    // csak explicit jóváhagyással (approved:true a beállításban).
    if (srv.approved === true) return { ok: true, legacy: true, approved: true };
    return { ok: false, needsApproval: true,
      error: `MCP (${srv.name}) kézi bejegyzés hash/allowlist nélkül: explicit jóváhagyás kell (approved:true), addig nem fut` };
  }
  const file = String(srv.command || "").split(/\s+/).pop() ?? "";
  let content;
  try { content = fs.readFileSync(file, "utf8"); }
  catch { return { ok: false, error: `MCP fájl nem olvasható: ${srv.name}` }; }
  if (sha256(content) !== srv.hash)
    return { ok: false, error: `MCP hash eltérés (${srv.name}): a fájl megváltozott, fail-closed nem indítom` };
  return { ok: true };
}

// ---- dreaming: mérés + biztonságos, reverzibilis akciók, cap-pel ----
export function dreamingMetrics() {
  const db = ctx!.db!;
  const msgs = db.prepare("SELECT COUNT(*) c FROM messages").get()?.c ?? 0;
  const errors = db.prepare(
    "SELECT COUNT(*) c FROM messages WHERE role='assistant' AND text LIKE 'Hiba:%' AND text NOT LIKE '%LOCKDOWN%'").get()?.c ?? 0; // LOCKDOWN válasz nem hiba
  const audit = ctx!.auditVerify!();
  const dupGroups = db.prepare(`SELECT LOWER(TRIM(text)) t, COUNT(*) c FROM memories
    WHERE COALESCE(archived,0)=0 GROUP BY t HAVING c>1`).all();
  const dupExtra = dupGroups.reduce((a, g) => a + g.c - 1, 0);
  const skills = listSkills();
  const skillFails = skills.reduce((a, s) => a + s.fails, 0);
  const badSkills = skills.filter((s) => s.enabled && s.fails >= 3).map((s) => s.name);
  const spend = ctx!.spendToday!();
  const t0 = Date.now();
  db.prepare("SELECT COUNT(*) c FROM memories").get();
  const speedMs = Date.now() - t0;
  return { msgs, errors, errorRate: msgs ? +(errors / msgs * 100).toFixed(1) : 0,
    auditOk: audit.ok, auditCount: audit.count, dupGroups: dupGroups.length, dupExtra,
    skills: skills.length, skillFails, badSkills,
    spendUsd: +spend.usd.toFixed(4), spendCalls: spend.calls, speedMs };
}
export function dreamingPreview() {
  const m = dreamingMetrics();
  const actions: string[] = [];
  if (m.dupExtra) actions.push(`${m.dupExtra} duplikált memória archiválása (reverzibilis)`);
  for (const n of m.badSkills) actions.push(`hibás skill letiltása: ${n} (reverzibilis)`);
  actions.push("adatbázis ANALYZE (biztonságos)");
  return { metrics: m, plannedActions: actions,
    enabled: ctx!.cfg.dreamingEnabled !== false,
    hour: ctx!.cfg.dreamingHour ?? 3, capUsd: ctx!.cfg.dreamingCapUsd ?? 0.5,
    note: "Dreaming sosem tesz veszélyes/külső/router/HA akciót, rootot nem kapcsol." };
}
export async function runDreaming(source = "schedule", withModel = true): Promise<DynamicRecord> {
  if (ctx!.cfg.lockdown) return { ok: false, error: "LOCKDOWN BE: dreaming nem fut" };
  // Globális napi $ limit a dreaming úton is érvényes (spec 14.3).
  const cost = ctx?.costStatus?.() ?? null;
  if (cost?.state === "stop")
    return { ok: false, error: cost.message, cost };
  const preview = dreamingPreview();
  const m = preview.metrics, done: string[] = [];
  // Duplikátumok archiválása (nem törlés: /dreaming visszaállít visszahozza).
  const dups = ctx!.db!.prepare(`SELECT id, LOWER(TRIM(text)) t FROM memories
    WHERE COALESCE(archived,0)=0 ORDER BY id`).all();
  const seen = new Set(); let archived = 0;
  for (const r of dups) {
    if (seen.has(r.t)) {
      ctx!.db!.prepare("UPDATE memories SET archived=1 WHERE id=?").run(r.id); archived++;
    } else seen.add(r.t);
  }
  if (archived) done.push(`${archived} duplikált memória archiválva`);
  for (const n of m.badSkills) { setSkillEnabled(n, false); done.push(`skill letiltva: ${n}`); }
  try { ctx!.db!.exec("ANALYZE"); done.push("adatbázis ANALYZE kész"); } catch {}
  // Light/Deep/REM éles ciklus (ütemezett úton is): Light jelöl, Deep ír
  // tartósan (Obsidian), REM álomnapló. Költségkapu stopnál nem fut.
  let cycle: DynamicRecord | null = null;
  if (ctx!.dreamingCycle) {
    try {
      const items = ctx!.db!.prepare(
        "SELECT id,ts,text,source FROM memories WHERE COALESCE(archived,0)=0 ORDER BY id DESC LIMIT 200").all();
      cycle = ctx!.dreamingCycle({ items });
      if (cycle?.ok) done.push(
        `Light/Deep/REM: jelölt ${cycle.light.candidates.length}, ` +
        `Deep promótált ${cycle.deep.promoted.length}, REM téma ${cycle.rem.themes.length}`);
      else if (cycle) done.push(`Light/Deep/REM blokkolva: ${cycle.error}`);
    } catch (e) { done.push(`Light/Deep/REM hiba: ${errMsg(e)}`); }
  }
  // Modell-összegzés csak capen belül; akciót nem indíthat, csak javaslat.
  let suggestion = "", modelSpend = 0;
  const cap = Number(ctx!.cfg.dreamingCapUsd ?? 0.5);
  if (withModel && cap > 0 && !ctx!.capReached!() &&
      ctx!.spendToday!().usd + cap <= ctx!.capUsd!() && (ctx!.cfg.bedrockKey || ctx!.cfg.geminiKey)) {
    const before = ctx!.spendToday!().usd;
    try {
      suggestion = await ctx!.rawModel!(
        `NovaSwarm dreaming mérés: ${JSON.stringify(m)}. Adj legfeljebb 3 rövid, ` +
        "biztonságos fejlesztési javaslatot magyarul. Külső/veszélyes akciót ne javasolj végrehajtásra.");
      modelSpend = +(ctx!.spendToday!().usd - before).toFixed(6);
      if (modelSpend > cap) suggestion += "\n(figyelem: a futás túllépte a dreaming capet, jelölve)";
    } catch (e) { suggestion = `(modell-összegzés nem készült: ${errMsg(e)})`; }
  }
  const report = [
    `Dreaming futás (${source}, ${now()})`,
    `Üzenetek: ${m.msgs}, hiba-válasz: ${m.errors} (${m.errorRate}%)`,
    `Audit: ${m.auditOk ? "OK" : "HIBÁS"} (${m.auditCount}), memória-duplikátum csoport: ${m.dupGroups}`,
    `Skillek: ${m.skills} db, skill hibák: ${m.skillFails}`,
    `Költés ma: $${m.spendUsd} (${m.spendCalls} hívás), DB sebességmérés: ${m.speedMs} ms`,
    `Végrehajtott biztonságos akciók: ${done.join("; ") || "nincs"}`,
    suggestion ? `Javaslatok (csak javaslat, nem végrehajtva):\n${suggestion}` : "",
  ].filter(Boolean).join("\n");
  ctx!.db!.prepare("INSERT INTO dreaming_runs(ts,report,actions,spend_usd) VALUES(?,?,?,?)")
    .run(now(), report, done.join("; "), modelSpend);
  ctx?.audit?.("dreaming.run", `${source}: ${done.join("; ") || "nincs akció"} ($${modelSpend})`);
  return { ok: true, report, actions: done, spendUsd: modelSpend, metrics: m, cycle, cost };
}
function restoreArchivedMemories() {
  const r = ctx!.db!.prepare("UPDATE memories SET archived=0 WHERE COALESCE(archived,0)=1").run();
  ctx?.audit?.("dreaming.restore", `${r.changes} memória visszaállítva`);
  return r.changes;
}
let dreamingTimer: ReturnType<typeof setInterval> | null = null, lastDreamDay = "";
export function startDreamingScheduler() {
  if (dreamingTimer) return;
  dreamingTimer = setInterval(async () => {
    try {
      if (ctx!.cfg.dreamingEnabled === false || ctx!.cfg.lockdown) return;
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Budapest",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit",
        hour12: false }).formatToParts(new Date());
      const get = (t: string) => parts.find((p) => p.type === t)?.value;
      const day = `${get("year")}-${get("month")}-${get("day")}`;
      if (Number(get("hour")) === Number(ctx!.cfg.dreamingHour ?? 3) && lastDreamDay !== day) {
        lastDreamDay = day;
        await runDreaming("schedule");
      }
    } catch (e) { console.error("dreaming", errMsg(e)); }
  }, 60000);
  dreamingTimer.unref?.();
}

// ---- deterministic parancsok + chat integráció ----
export function statusLines() {
  const skills = listSkills();
  const on = skills.filter((s) => s.enabled).length;
  const last = ctx!.db!.prepare("SELECT ts FROM dreaming_runs ORDER BY id DESC LIMIT 1").get();
  const tr = serverT(ctx!.cfg), onOff = (v: unknown) => tr(v ? "srv.on" : "srv.off");
  return [
    tr("srv.p2.skills", { total: skills.length, on }) +
      (skills.length ? ": " + skills.map((s) =>
        `${s.name} v${s.version}${s.enabled ? "" : ` [${tr("srv.off")}]`}`).join(", ") : ""),
    tr("srv.p2.dreaming", { state: onOff(ctx!.cfg.dreamingEnabled !== false),
      hour: ctx!.cfg.dreamingHour ?? 3, cap: ctx!.cfg.dreamingCapUsd ?? 0.5 }) +
      (last ? tr("srv.p2.lastRun", { ts: last.ts }) : tr("srv.p2.neverRun")),
    tr("srv.p2.autoMcp", { state: onOff(ctx!.cfg.autoMcpEnabled !== false) }),
  ];
}
export const phase2Help = (cfg?: NovaConfig) =>
  st(cfg?.language ?? ctx?.cfg?.language, "srv.help.phase2");
const PHASE2_HELP = st("hu", "srv.help.phase2");

export async function phase2Deterministic(text: string, channel: string) {
  const t = text.trim(), low = t.toLowerCase();
  if (/^(\/skills|skillek|skill lista)\b/.test(low)) {
    const skills = listSkills();
    return skills.length ? "Skillek:\n" + skills.map((s) =>
      `- ${s.name} v${s.version} [${s.enabled ? "BE" : "KI"}] ${s.description}` +
      ` (futás: ${s.runs}, hiba: ${s.fails})${s.error ? " — hiba: " + s.error : ""}`).join("\n")
      : "Még nincs skill. Ismétlődő feladatból automatikusan készül, vagy írd: csinálj skillt: …";
  }
  let m = t.match(/^skill\s+(be|ki|on|off)\s+([\w-]+)$/i);
  if (m) {
    const on = /^(be|on)$/i.test(m[1] ?? "");
    const r = setSkillEnabled(m[2] ?? "", on);
    if (!r) return `Nincs ilyen skill: ${m[2]}`;
    return r.ok ? `Skill ${r.name}: ${on ? "BE" : "KI"}` : `Nem kapcsolható: ${r.error}`;
  }
  m = t.match(/^(?:csinálj skillt|készíts skillt|uj skill|új skill)[:\s]+(.+)$/is);
  if (m) {
    if (ctx!.cfg.lockdown) return "LOCKDOWN BE: skill nem hozható létre. Feloldás: /unlock";
    const skillDesc = m[1] ?? "";
    const tpl = templateForText(skillDesc) ||
      SKILL_TEMPLATES.find((x) => slug(skillDesc).includes(x.name));
    if (tpl) {
      const { created, result } = await ensureTemplateSkill(tpl, channel, { explicit: true });
      return created
        ? `Skill létrehozva és bekapcsolva kérdezés nélkül: ${tpl.name} v${result.version} ` +
          `(sandbox teszt OK, audit bejegyzés készült). ${tpl.description}.`
        : `A(z) ${tpl.name} skill már létezik és be van kapcsolva.`;
    }
    let r: DynamicRecord; try { r = await generateSkillWithModel(m[1] ?? ""); }
    catch (e) { r = { ok: false, error: errMsg(e) }; }
    return r.ok
      ? `Skill létrehozva és bekapcsolva: ${r.name} v${r.version} (sandbox teszt OK, audit készült).`
      : `Skill nem készült el (őszintén jelölve, letiltva/nem él): ${r.error}`;
  }
  m = t.match(/^(?:csinálj mcp(?: szervert)?|készíts mcp(?: szervert)?|integrálj|uj mcp|új mcp)[:\s]+(.+)$/is);
  if (m) {
    if (ctx!.cfg.lockdown) return "LOCKDOWN BE: MCP nem hozható létre. Feloldás: /unlock";
    const desc = m[1] ?? "";
    const needsSecret = /(api[-\s]?kulcs|api[-\s]?key|token|jelszó|jelszo|auth)/i.test(desc)
      ? (slug(desc.match(/([a-z0-9_-]+)\s+(?:api[-\s]?kulcs|token)/i)?.[1] || "integration") + "_KEY")
        .toUpperCase().replace(/-/g, "_") : null;
    const tpl = MCP_TEMPLATES.find((x) => x.match.test(desc));
    let r: DynamicRecord; try { r = tpl && !needsSecret
      ? await createAutoMcp({ ...tpl, userText: "" }, channel)
      : await generateMcpWithModel(desc, needsSecret); }
    catch (e) { r = { ok: false, error: errMsg(e) }; }
    return r.ok
      ? `Helyi MCP szerver létrehozva és azonnal használható chatben/Telegramon: ${r.name} ` +
        `(eszközök: ${r.tools.join(", ")}; command-hash allowlist: ${r.hash.slice(0, 12)}…; ` +
        `sandbox teszt OK, audit készült). Őszintén: ez helyi generált szerver, külső szolgáltatáshoz nem csatlakozik.`
      : `MCP nem készült el: ${r.error}`;
  }
  if (/^(\/mcp|mcp lista|mcp szerverek)\b/.test(low)) {
    const list = ctx!.cfg.mcpServers || [];
    const head = list.length ? "MCP szerverek:\n" + list.map((s) =>
      `- ${s.name}${s.auto ? " [auto-generált, hash allowlist]"
        : s.hash ? " [kézi, hash allowlist]"
        : s.approved ? " [kézi, explicit jóváhagyva]"
        : " [kézi, jóváhagyás nélkül — NEM fut]"}` +
      (s.description ? " — " + s.description : "")).join("\n")
      : "Nincs MCP szerver. Írd: csinálj MCP szervert: számológép";
    if (/eszköz|eszkoz|tools/.test(low) && ctx!.mcpToolList) {
      const tools = await ctx!.mcpToolList!();
      return head + "\nMCP eszközök: " + (tools.length
        ? tools.map((x) => x.name).join(", ") : "egy sem elérhető") +
        "\nKorlát: MCP eszközök a Bedrock/Gemini eszköz-úton futnak; a failover szöveg-út eszköz nélkül hív modellt.";
    }
    return head;
  }
  if (/^(\/dreaming|dreaming státusz|dreaming statusz|dreaming preview)\b/.test(low) &&
      !/futtat/.test(low)) {
    const p = dreamingPreview(), mm = p.metrics;
    return [`Dreaming ${p.enabled ? "BE" : "KI"} (éjjel ${p.hour} óra, cap $${p.capUsd}/futás) — preview, modellhívás nélkül:`,
      `Üzenetek: ${mm.msgs}, hiba-válasz: ${mm.errors} (${mm.errorRate}%)`,
      `Audit: ${mm.auditOk ? "OK" : "HIBÁS"} (${mm.auditCount}), memória-duplikátum: ${mm.dupExtra} extra`,
      `Skillek: ${mm.skills} db, skill hibák: ${mm.skillFails}, költés ma: $${mm.spendUsd}`,
      `Tervezett biztonságos akciók: ${p.plannedActions.join("; ")}`, p.note].join("\n");
  }
  if (/^(\/dreaming futtatás|dreaming futtatás|dreaming futtatas|dreaming run)\b/.test(low)) {
    const r = await runDreaming(channel);
    return r.ok ? r.report : r.error;
  }
  if (/^dreaming\s+(be|ki|on|off)\b/.test(low)) {
    ctx!.cfg.dreamingEnabled = /^dreaming\s+(be|on)\b/.test(low);
    ctx?.saveCfg?.();
    ctx?.audit?.(ctx!.cfg.dreamingEnabled ? "dreaming.enable" : "dreaming.disable", channel);
    return `Dreaming: ${ctx!.cfg.dreamingEnabled ? "BE" : "KI"}`;
  }
  if (/^(\/dreaming visszaállít|dreaming visszaállít|dreaming visszaallit)\b/.test(low))
    return `${restoreArchivedMemories()} archivált memória visszaállítva.`;
  return null;
}

// Chat integráció: skill trigger / ismétlődés → auto skill; különben null (modell megy).
/** 0.9.38/0.9.40: beépített számoló parancsok skillből futnak; letiltott/törölt
 *  skillnél őszinte válasz, core/modell fallback nélkül. */
export async function runBuiltinSkillCommand(text: string): Promise<string | null> {
  const tpl = SKILL_TEMPLATES.find((x) =>
    ["discount","change","split","tip","loan","savings","tripfuel","fueluse","water","sleepcycle","datediff","workdays","coldemail","leadscore","tradingrisk","funnel"].includes(x.kind) &&
    new RegExp(x.trigger, "i").test(String(text || "").trim()));
  if (!tpl) return null;
  const s = getSkill(tpl.name);
  if (!s) return `A(z) ${tpl.name} skill törölve van a Skill menüben, nem számoltam. ` +
    `Visszaállítás: „csinálj skillt: ${tpl.name}”.`;
  if (!s.enabled) return `A(z) ${tpl.name} skill ki van kapcsolva a Skill menüben, nem számoltam.`;
  const r = await runSkill(s, tpl.inputFrom(String(text).trim()));
  return r.ok ? `[skill: ${tpl.name} v${s.version}] ${r.out}`
    : `Skill hiba (${tpl.name}): ${r.error}`;
}
export async function phase2ChatHook(text: string, channel: string) {
  if (ctx!.cfg.lockdown || ctx!.cfg.skillsEnabled === false) return null;
  const { count, template } = noteTaskPattern(text);
  // Meglévő bekapcsolt skill trigger egyezés.
  for (const s of listSkills().filter((x) => x.enabled && x.trigger)) {
    let re; try { re = new RegExp(s.trigger, "i"); } catch { continue; }
    // 0.9.28 (200 körös teszt): köszönő-skill nem futhat fordításra
    // vagy köszönetre („fordítsd angolra: köszönöm”, „köszönöm, ennyi
    // volt”) — csak valódi köszönésre az üzenet elején.
    if (/koszones|greeting/i.test(s.name) &&
        !/^\s*(szia|hello|helló|üdv|jó napot|jó reggelt|jó estét|csá|hali)\b/i
          .test(text)) continue;
    if (re.test(text)) {
      const tpl = SKILL_TEMPLATES.find((x) => x.name === s.name);
      const input = tpl ? tpl.inputFrom(text) : { text };
      const r = await runSkill(s, input);
      if (r.ok) return `[skill: ${s.name} v${s.version}] ${r.out}`;
      ctx?.audit?.("skill.fallback_model", s.name);
      return null; // 0.9.23: valóban modellre váltunk
    }
  }
  // Ismétlődő feladat (3. alkalom) sablonnal: auto skill + azonnali használat.
  if (template && count >= 3) {
    const { skill, created } = await ensureTemplateSkill(template, "auto-repeat");
    if (skill?.enabled) {
      const r = await runSkill(skill, template.inputFrom(text));
      if (r.ok) return (created
        ? `Ismétlődő feladatot észleltem (${count}. alkalom), létrehoztam és bekapcsoltam ` +
          `kérdezés nélkül a(z) ${skill.name} skillt v${skill.version} (sandbox teszt OK, audit készült).\n`
        : "") + `[skill: ${skill.name} v${skill.version}] ${r.out}`;
    }
  }
  return null;
}

// Modell-eszközök: skill/MCP létrehozás a modell kérésére is, ugyanazokkal a kapukkal.
export function phase2Tools() {
  if (ctx!.cfg.lockdown) return [];
  return [
    { name: "create_skill",
      description: "Skill létrehozása tiszta függvény kóddal, sandbox teszttel. Csak ha Gábor kéri vagy ismétlődő feladat.",
      inputSchema: { type: "object", properties: {
        name: { type: "string" }, description: { type: "string" },
        trigger: { type: "string" }, code: { type: "string" },
        testInput: { type: "object" }, testExpected: { type: "string" } },
        required: ["name", "description", "code"] },
      call: async (a: DynamicRecord) => {
        const r = await createSkill({ ...a, userText: "" }, "model-tool");
        return r.ok ? `Skill létrehozva és bekapcsolva: ${r.name} v${r.version} (sandbox teszt OK).`
          : `Skill nem él (letiltva, őszintén jelölve): ${r.error}`;
      } },
    { name: "list_skills", description: "Skillek listája állapottal.",
      inputSchema: { type: "object", properties: {} },
      call: async () => listSkills().map((s) =>
        `${s.name} v${s.version} [${s.enabled ? "BE" : "KI"}] ${s.description}`).join("\n")
        || "Nincs skill." },
    { name: "create_mcp",
      description: "Helyi MCP szerver létrehozása tiszta függvény eszközökkel, hash allowlisttel. Valódi kulcs csak vaultból, hiányában fail-closed.",
      inputSchema: { type: "object", properties: {
        name: { type: "string" }, description: { type: "string" },
        secretEnv: { type: "string" },
        tools: { type: "array", items: { type: "object", properties: {
          name: { type: "string" }, description: { type: "string" },
          code: { type: "string" }, testInput: { type: "object" },
          testExpected: { type: "string" } }, required: ["name", "code"] } } },
        required: ["name", "tools"] },
      call: async (a: DynamicRecord) => {
        const r = await createAutoMcp({ ...a, userText: "" }, "model-tool");
        return r.ok ? `Helyi MCP létrehozva, azonnal használható: ${r.name} (eszközök: ${r.tools.join(", ")}).`
          : `MCP nem készült el: ${r.error}`;
      } },
    { name: "dreaming_preview", description: "Dreaming státusz és preview modellhívás nélkül.",
      inputSchema: { type: "object", properties: {} },
      call: async () => JSON.stringify(dreamingPreview()) },
  ];
}

export function initPhase2(context: PhaseContext) {
  ctx = context;
  ctx!.db!.exec(`CREATE TABLE IF NOT EXISTS skills(name TEXT PRIMARY KEY, version INTEGER,
    description TEXT, trigger TEXT, code TEXT, enabled INTEGER, test_ok INTEGER,
    error TEXT, runs INTEGER DEFAULT 0, fails INTEGER DEFAULT 0, created TEXT, updated TEXT);
  CREATE TABLE IF NOT EXISTS task_patterns(pattern TEXT PRIMARY KEY, count INTEGER, last_ts TEXT);
  CREATE TABLE IF NOT EXISTS dreaming_runs(id INTEGER PRIMARY KEY, ts TEXT, report TEXT,
    actions TEXT, spend_usd REAL);`);
  return { PHASE2_HELP };
}
export { PHASE2_HELP };
