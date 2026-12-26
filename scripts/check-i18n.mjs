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
  console.log(`${lang}: ${keys.length} keys`);
  if (missing.length || extra.length || empty.length) {
    failed = true;
    if (missing.length) console.error(`  ${lang} missing: ${missing.join(", ")}`);
    if (extra.length) console.error(`  ${lang} extra: ${extra.join(", ")}`);
    if (empty.length) console.error(`  ${lang} empty: ${empty.join(", ")}`);
  }
}
if (failed) {
  console.error("i18n parity FAILED");
  process.exit(1);
}
console.log(`i18n parity OK: ${reference.length} keys x ${LANGS.length} languages`);
