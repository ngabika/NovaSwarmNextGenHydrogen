#!/usr/bin/env node
// i18n paritás-ellenőrzés: mind a 11 nyelvnek pontosan ugyanaz a kulcskészlete
// kell legyen, üres fordítás nélkül. CI-ban `npm test` futtatja.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "locales");
const LANGS = ["hu", "en", "de", "es", "fr", "it", "pt", "ru", "zh", "ja", "ar"];
const data = {};
for (const lang of LANGS) {
  const raw = readFileSync(join(dir, `${lang}.json`), "utf8");
  data[lang] = JSON.parse(raw);
  // A JSON.parse a duplikált kulcsot némán felülírja: fordítás veszhet el
  // úgy, hogy a paritás zöld marad. Nyers szövegből is számolunk.
  const seen = new Map();
  for (const m of raw.matchAll(/^\s*"([^"]+)"\s*:/gm))
    seen.set(m[1], (seen.get(m[1]) || 0) + 1);
  const dupes = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
  if (dupes.length) {
    console.error(`  ${lang} duplicate keys: ${dupes.join(", ")}`);
    process.exitCode = 1;
  }
  // Nem-string érték (szám/objektum) String()-ként átment volna.
  const nonString = Object.entries(data[lang])
    .filter(([, v]) => typeof v !== "string")
    .map(([k]) => k);
  if (nonString.length) {
    console.error(`  ${lang} non-string values: ${nonString.join(", ")}`);
    process.exitCode = 1;
  }
}
// Ismeretlen locale fájl (pl. pl.json) ne maradjon észrevétlen félkész nyelv.
for (const file of readdirSync(dir)) {
  if (file.endsWith(".json") && !LANGS.includes(file.slice(0, -5))) {
    console.error(`  unknown locale file: ${file} (add it to LANGS or remove it)`);
    process.exitCode = 1;
  }
}
const reference = Object.keys(data.hu).sort();
let failed = false;
for (const lang of LANGS) {
  const keys = Object.keys(data[lang]).sort();
  const missing = reference.filter((k) => !(k in data[lang]));
  const extra = keys.filter((k) => !(k in data.hu));
  const empty = keys.filter((k) => !String(data[lang][k]).trim());
  // Placeholder-paritás: a {név} készlet minden nyelven egyezzen a hu-val,
  // különben a szerver/UI helyettesítés csendben hiányos szöveget adna.
  const placeholders = (v) =>
    [...String(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  const badPlaceholders = keys.filter((k) => k in data.hu &&
    placeholders(data[lang][k]) !== placeholders(data.hu[k]));
  console.log(`${lang}: ${keys.length} keys`);
  if (missing.length || extra.length || empty.length || badPlaceholders.length) {
    failed = true;
    if (missing.length) console.error(`  ${lang} missing: ${missing.join(", ")}`);
    if (extra.length) console.error(`  ${lang} extra: ${extra.join(", ")}`);
    if (empty.length) console.error(`  ${lang} empty: ${empty.join(", ")}`);
    if (badPlaceholders.length)
      console.error(`  ${lang} placeholder mismatch: ${badPlaceholders.join(", ")}`);
  }
}
// A kódban használt t("...") kulcsoknak létezniük kell: elgépelt kulcs
// esetén a UI a nyers kulcsot mutatná (errorKey stringjei nem típusellenőrzöttek).
{
  const srcDir = join(dir, "..");
  const used = new Set();
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory() && e.name !== "locales") walk(p);
      else if (/\.(tsx?|jsx?)$/.test(e.name)) {
        const text = readFileSync(p, "utf8");
        for (const m of text.matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g)) used.add(m[1]);
        for (const m of text.matchAll(/"(errors\.[a-zA-Z]+)"/g)) used.add(m[1]);
      }
    }
  };
  walk(srcDir);
  const unknown = [...used].filter((k) => !(k in data.hu));
  if (unknown.length) {
    console.error(`  used but missing keys: ${unknown.join(", ")}`);
    failed = true;
  }
}
if (failed || process.exitCode) {
  console.error("i18n parity FAILED");
  process.exit(1);
}
const srvKeys = reference.filter((k) => k.startsWith("srv."));
console.log(`i18n parity OK: ${reference.length} keys x ${LANGS.length} languages ` +
  `(incl. ${srvKeys.length} server srv.* keys, placeholders checked)`);
