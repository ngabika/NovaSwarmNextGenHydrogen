// Szerver által generált felhasználói szövegek i18n-je (0.9.7-B).
// Egyetlen igazság-forrás: src/locales/*.json "srv.*" kulcsai — ugyanaz a
// locale rendszer, amit a UI használ; a paritást scripts/check-i18n.mjs
// ellenőrzi (kulcs + {placeholder} készlet mind a 11 nyelven).
// Nyelv a settingsből jön (cfg.language), fallback: kért nyelv -> hu -> en
// -> maga a kulcs (őszinte jelölés, sosem csendes hamis fordítás).
import hu from "../src/locales/hu.json" with { type: "json" };
import en from "../src/locales/en.json" with { type: "json" };
import de from "../src/locales/de.json" with { type: "json" };
import es from "../src/locales/es.json" with { type: "json" };
import fr from "../src/locales/fr.json" with { type: "json" };
import it from "../src/locales/it.json" with { type: "json" };
import pt from "../src/locales/pt.json" with { type: "json" };
import ru from "../src/locales/ru.json" with { type: "json" };
import zh from "../src/locales/zh.json" with { type: "json" };
import ja from "../src/locales/ja.json" with { type: "json" };
import ar from "../src/locales/ar.json" with { type: "json" };

export const SERVER_LANGS = ["hu", "en", "de", "es", "fr", "it", "pt", "ru",
  "zh", "ja", "ar"] as const;
export type ServerLang = (typeof SERVER_LANGS)[number];

const MESSAGES: Record<string, Record<string, string>> = {
  hu, en, de, es, fr, it, pt, ru, zh, ja, ar,
};

export const isServerLang = (v: unknown): v is ServerLang =>
  typeof v === "string" && (SERVER_LANGS as readonly string[]).includes(v);

/** Settings-nyelv normalizálása: ismeretlen/hiányzó -> "hu" (alapértelmezés). */
export const serverLang = (lang: unknown): ServerLang =>
  isServerLang(lang) ? lang : "hu";

/**
 * Szerverüzenet fordítása {név} placeholder-helyettesítéssel.
 * st(lang, "srv.status.title", { version }) — lang lehet cfg.language.
 */
export function st(lang: unknown, key: string,
  params: Record<string, unknown> = {}): string {
  const l = serverLang(lang);
  const raw = MESSAGES[l]?.[key] ?? MESSAGES["hu"]?.[key] ?? MESSAGES["en"]?.[key] ?? key;
  return raw.replace(/\{(\w+)\}/g, (m, name) =>
    name in params ? String(params[name]) : m);
}

/** cfg-ből dolgozó kényelmi forma: const tr = serverT(cfg); tr("srv.on") */
export const serverT = (cfg: { language?: unknown } | null | undefined) =>
  (key: string, params: Record<string, unknown> = {}) =>
    st(cfg?.language, key, params);
