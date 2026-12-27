import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import hu from "../locales/hu.json";
import en from "../locales/en.json";
import de from "../locales/de.json";
import es from "../locales/es.json";
import fr from "../locales/fr.json";
import it from "../locales/it.json";
import pt from "../locales/pt.json";
import ru from "../locales/ru.json";
import zh from "../locales/zh.json";
import ja from "../locales/ja.json";
import ar from "../locales/ar.json";

export const LANGS = ["hu", "en", "de", "es", "fr", "it", "pt", "ru", "zh", "ja", "ar"] as const;
export type Lang = (typeof LANGS)[number];
export type MessageKey = keyof typeof hu;

export const LANG_META: Record<Lang, { name: string; dir: "ltr" | "rtl"; bcp47: string }> = {
  hu: { name: "Magyar", dir: "ltr", bcp47: "hu-HU" },
  en: { name: "English", dir: "ltr", bcp47: "en-US" },
  de: { name: "Deutsch", dir: "ltr", bcp47: "de-DE" },
  es: { name: "Español", dir: "ltr", bcp47: "es-ES" },
  fr: { name: "Français", dir: "ltr", bcp47: "fr-FR" },
  it: { name: "Italiano", dir: "ltr", bcp47: "it-IT" },
  pt: { name: "Português", dir: "ltr", bcp47: "pt-PT" },
  ru: { name: "Русский", dir: "ltr", bcp47: "ru-RU" },
  zh: { name: "中文", dir: "ltr", bcp47: "zh-CN" },
  ja: { name: "日本語", dir: "ltr", bcp47: "ja-JP" },
  ar: { name: "العربية", dir: "rtl", bcp47: "ar-SA" },
};

const MESSAGES: Record<Lang, Record<string, string>> = {
  hu,
  en,
  de,
  es,
  fr,
  it,
  pt,
  ru,
  zh,
  ja,
  ar,
};

export const isLang = (v: unknown): v is Lang =>
  typeof v === "string" && (LANGS as readonly string[]).includes(v);

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Felhasználó által kifejezetten választott nyelv (localStorage), ha van. */
  chosenLang: Lang | null;
  t: (key: MessageKey) => string;
}
const Ctx = createContext<I18nCtx | null>(null);

// localStorage elérése dobhat (letiltott tároló, sandboxolt iframe,
// privát mód egyes böngészőkben) — ez nem viheti el az egész UI-t.
export const safeStorage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* tároló nélkül a választás csak erre a munkamenetre él */
    }
  },
};

function initialLang(): Lang {
  const saved = safeStorage.get("ns-lang");
  if (isLang(saved)) return saved;
  // A böngésző preferencia-listáját végig kell nézni: ha az első nyelv
  // nem támogatott (pl. nl), a második (pl. de) még az lehet.
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const pref of prefs) {
    const nav = pref?.slice(0, 2).toLowerCase();
    if (isLang(nav)) return nav;
  }
  return "hu";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [chosenLang, setChosenLang] = useState<Lang | null>(() => {
    const saved = safeStorage.get("ns-lang");
    return isLang(saved) ? saved : null;
  });

  const setLang = useCallback((l: Lang) => {
    safeStorage.set("ns-lang", l);
    setChosenLang(l);
    setLangState(l);
  }, []);

  useEffect(() => {
    document.documentElement.lang = LANG_META[lang].bcp47;
    document.documentElement.dir = LANG_META[lang].dir;
  }, [lang]);

  const t = useCallback(
    (key: MessageKey) => MESSAGES[lang][key] ?? MESSAGES.hu[key] ?? key,
    [lang],
  );
  const value = useMemo(() => ({ lang, setLang, chosenLang, t }), [lang, setLang, chosenLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n outside I18nProvider");
  return ctx;
}
