import { LANG_META } from "./i18n";
import type { Lang } from "./i18n";

// Web Speech TTS, nyelvkövetéssel: a felület nyelve adja az utterance
// lang-ját (BCP-47) és a hangválasztást is.
export const ttsSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string, lang: Lang): boolean {
  if (!ttsSupported() || !text) return false;
  const u = new SpeechSynthesisUtterance(String(text).slice(0, 600));
  u.lang = LANG_META[lang].bcp47;
  const voice = speechSynthesis
    .getVoices()
    .find((v) => v.lang && v.lang.toLowerCase().startsWith(lang));
  if (voice) u.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (ttsSupported()) speechSynthesis.cancel();
}
