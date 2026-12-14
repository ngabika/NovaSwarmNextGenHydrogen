import React, { createContext, useContext, useEffect, useState } from 'react';
import type { LanguageCode } from '../../shared/types';
import hu from './hu';
import type { PhraseKey } from './phraseKeys';
import {
  SUPPORTED_LANGUAGES,
  type LanguageOption,
  type LocaleBundle,
  type TranslationKeys,
} from './types';

export { SUPPORTED_LANGUAGES };
export type { LanguageOption, LocaleBundle, PhraseKey, TranslationKeys };

export const LANG_STORAGE_KEY = 'novaswarm_lang_v1';

/**
 * Csak a magyar csomag statikus (a kifejezések kulcsai magyarok, így a
 * fallback is magyar). A többi nyelv külön chunkban, igény szerint töltődik,
 * hogy a fő bundle 500 KB gzip alatt maradjon.
 */
export const LOCALES: Partial<Record<LanguageCode, LocaleBundle<PhraseKey>>> & {
  hu: LocaleBundle<PhraseKey>;
} = { hu };

const LOCALE_LOADERS: Record<
  Exclude<LanguageCode, 'hu'>,
  () => Promise<{ default: LocaleBundle<PhraseKey> }>
> = {
  en: () => import('./en'),
  de: () => import('./de'),
  es: () => import('./es'),
  fr: () => import('./fr'),
  it: () => import('./it'),
  pt: () => import('./pt'),
  ru: () => import('./ru'),
  zh: () => import('./zh'),
  ja: () => import('./ja'),
  ar: () => import('./ar'),
};

const localeListeners = new Set<() => void>();
const localeLoading = new Map<LanguageCode, Promise<void>>();

export function isLocaleLoaded(lang: LanguageCode): boolean {
  return Boolean(LOCALES[lang]);
}

export function loadLocale(lang: LanguageCode): Promise<void> {
  if (LOCALES[lang]) return Promise.resolve();
  const pending = localeLoading.get(lang);
  if (pending) return pending;
  const loader = LOCALE_LOADERS[lang as Exclude<LanguageCode, 'hu'>];
  if (!loader) return Promise.resolve();
  const promise = loader()
    .then((mod) => {
      LOCALES[lang] = mod.default;
      localeListeners.forEach((listener) => listener());
    })
    .catch(() => {
      // Betöltési hiba esetén a magyar fallback marad érvényben.
    })
    .finally(() => {
      localeLoading.delete(lang);
    });
  localeLoading.set(lang, promise);
  return promise;
}

export async function loadAllLocales(): Promise<void> {
  await Promise.all(SUPPORTED_LANGUAGES.map((l) => loadLocale(l.code)));
}

const VALID_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function isSupportedLanguage(code: unknown): code is LanguageCode {
  return typeof code === 'string' && VALID_CODES.has(code);
}

export function getSavedLanguage(fallback: LanguageCode = 'hu'): LanguageCode {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (isSupportedLanguage(saved)) return saved;
    } catch {
      // ignore storage restrictions
    }
    try {
      const nav = window.navigator?.language?.slice(0, 2).toLowerCase();
      if (isSupportedLanguage(nav)) return nav;
    } catch {
      // ignore navigator access issues
    }
  }
  return fallback;
}

export function saveLanguagePreference(lang: LanguageCode): void {
  if (typeof window === 'undefined' || !isSupportedLanguage(lang)) return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage quota errors
  }
}

export function getLanguageDir(lang: LanguageCode): 'ltr' | 'rtl' {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.dir ?? 'ltr';
}

export function getIntlLocale(lang: LanguageCode): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.speechLocale ?? 'en-US';
}

export function tr(
  lang: LanguageCode,
  key: keyof TranslationKeys,
  ...args: Array<string | number>
): string {
  const bundle = LOCALES[lang] ?? LOCALES.hu;
  let template = bundle.core[key] ?? LOCALES.en?.core[key] ?? LOCALES.hu.core[key] ?? String(key);
  if (args.length > 0) {
    template = template.replace(/\{(\d+)\}/g, (_, idxStr: string) => {
      const idx = Number(idxStr);
      return idx < args.length && args[idx] !== undefined ? String(args[idx]) : `{${idxStr}}`;
    });
  }
  return template;
}

const PHRASE_OVERRIDES_STORAGE_KEY = 'novaswarm_phrase_overrides_v1';

function readLivePhraseOverride(lang: LanguageCode, phrase: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PHRASE_OVERRIDES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, Record<string, string>>;
    const candidate = parsed?.[lang]?.[phrase];
    return typeof candidate === 'string' && candidate.trim().length > 0 ? candidate : null;
  } catch {
    return null;
  }
}

export function tx(
  lang: LanguageCode,
  phrase: PhraseKey | string,
  ...args: Array<string | number>
): string {
  const bundle = LOCALES[lang] ?? LOCALES.hu;
  const phrasesMap = bundle.phrases as Record<string, string>;
  const enPhrases = (LOCALES.en?.phrases || {}) as Record<string, string>;
  const liveOverride = readLivePhraseOverride(lang, phrase);
  let template = liveOverride ?? phrasesMap[phrase] ?? enPhrases[phrase] ?? phrase;
  if (args.length > 0) {
    template = template.replace(/\{(\d+)\}/g, (_, idxStr: string) => {
      const idx = Number(idxStr);
      return idx < args.length && args[idx] !== undefined ? String(args[idx]) : `{${idxStr}}`;
    });
  }
  return template;
}

export interface TranslationCoverageItem {
  code: LanguageCode;
  nativeName: string;
  totalPhrases: number;
  translatedPhrases: number;
  missingPhrases: number;
  completionPct: number;
}

export function getTranslationCoverageReport(
  phraseList: readonly string[]
): TranslationCoverageItem[] {
  const total = phraseList.length;
  return SUPPORTED_LANGUAGES.map((opt) => {
    const bundle = LOCALES[opt.code];
    let translated = 0;
    for (const phrase of phraseList) {
      // A magyar kifejezések maguk a kulcsok, ezért teljes a lefedettség.
      const val =
        opt.code === 'hu'
          ? phrase
          : (bundle?.phrases as Record<string, string> | undefined)?.[phrase];
      if (typeof val === 'string' && val.trim().length > 0) {
        translated += 1;
      }
    }
    const missing = Math.max(0, total - translated);
    return {
      code: opt.code,
      nativeName: opt.nativeName,
      totalPhrases: total,
      translatedPhrases: translated,
      missingPhrases: missing,
      completionPct: total > 0 ? Math.round((translated / total) * 100) : 100,
    };
  });
}

export function speakBrowserTts(text: string, lang: LanguageCode): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text.slice(0, 600));
  utter.lang = getIntlLocale(lang);
  window.speechSynthesis.speak(utter);
}

export interface LocaleContextValue {
  lang: LanguageCode;
  dir: 'ltr' | 'rtl';
  intlLocale: string;
  setLang: (next: LanguageCode) => void;
  t: (key: keyof TranslationKeys, ...args: Array<string | number>) => string;
  tx: (phrase: PhraseKey, ...args: Array<string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  lang: 'hu',
  dir: 'ltr',
  intlLocale: 'hu-HU',
  setLang: () => {},
  t: (key, ...args) => tr('hu', key, ...args),
  tx: (phrase, ...args) => tx('hu', phrase, ...args),
});

export interface LocaleProviderProps {
  lang: LanguageCode;
  setLang?: (next: LanguageCode) => void;
  children: React.ReactNode;
}

export function LocaleProvider({ lang, setLang, children }: LocaleProviderProps) {
  const safeLang: LanguageCode = isSupportedLanguage(lang) ? lang : 'hu';
  const [, setLocaleVersion] = useState(0);
  useEffect(() => {
    const listener = () => setLocaleVersion((v) => v + 1);
    localeListeners.add(listener);
    void loadLocale(safeLang);
    return () => {
      localeListeners.delete(listener);
    };
  }, [safeLang]);
  const dir = getLanguageDir(safeLang);
  const intlLocale = getIntlLocale(safeLang);

  const value: LocaleContextValue = {
    lang: safeLang,
    dir,
    intlLocale,
    setLang: setLang ?? (() => {}),
    t: (key, ...args) => tr(safeLang, key, ...args),
    tx: (phrase, ...args) => tx(safeLang, phrase, ...args),
  };

  return React.createElement(LocaleContext.Provider, { value }, children);
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
