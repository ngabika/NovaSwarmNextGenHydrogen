import { LANG_META } from "./i18n";
import type { Lang } from "./i18n";

// Web Speech TTS, nyelvkövetéssel: a felület nyelve adja az utterance
// lang-ját (BCP-47) és a hangválasztást is.
export const ttsSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string, lang: Lang): boolean {
  if (!ttsSupported() || !text) return false;
  // A 600-as vágás nem szakíthat szét surrogate párt (emoji/ritka írásjel).
  let clipped = String(text).slice(0, 600);
  const last = clipped.charCodeAt(clipped.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) clipped = clipped.slice(0, -1);
  const u = new SpeechSynthesisUtterance(clipped);
  u.lang = LANG_META[lang].bcp47;
  const voices = speechSynthesis.getVoices();
  // Előbb pontos BCP-47 (pl. zh-CN), csak utána nyelvi prefix (zh-HK),
  // különben a lista sorrendje dönt a nyelvjárásról.
  const voice =
    voices.find((v) => v.lang?.toLowerCase() === LANG_META[lang].bcp47.toLowerCase()) ??
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(lang));
  if (voice) u.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (ttsSupported()) speechSynthesis.cancel();
}
