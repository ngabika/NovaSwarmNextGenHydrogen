#!/usr/bin/env node
// i18n paritás-ellenőrzés: mind a 11 nyelvnek pontosan ugyanaz a kulcskészlete
// kell legyen, üres fordítás nélkül. CI-ban `npm test` futtatja.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "locales");
const LANGS = ["hu", "en", "de", "es", "fr", "it", "pt", "ru", "zh", "ja", "ar"];
const data = {};
for (const lang of LANGS) {
  data[lang] = JSON.parse(readFileSync(join(dir, `${lang}.json`), "utf8"));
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
if (failed) {
  console.error("i18n parity FAILED");
  process.exit(1);
}
const srvKeys = reference.filter((k) => k.startsWith("srv."));
console.log(`i18n parity OK: ${reference.length} keys x ${LANGS.length} languages ` +
  `(incl. ${srvKeys.length} server srv.* keys, placeholders checked)`);
