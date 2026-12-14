import type { Settings } from '../../../shared/types';

/**
 * Kép/TTS őszinteség: a UI csak azt mutatja késznek, ami tényleg elérhető.
 * A böngészős TTS/STT a böngészőtől függ, a képgenerálás Gemini kulcsot és
 * kvótát igényel, a gazdagép-hangszóróhoz Piper/espeak-ng kell a szerveren.
 */
export interface BrowserMediaAvailability {
  browserTts: boolean;
  speechRecognition: boolean;
}

export function getBrowserMediaAvailability(
  win: Record<string, unknown> | undefined = typeof window !== 'undefined'
    ? (window as unknown as Record<string, unknown>)
    : undefined
): BrowserMediaAvailability {
  if (!win) return { browserTts: false, speechRecognition: false };
  return {
    browserTts: 'speechSynthesis' in win,
    speechRecognition: 'SpeechRecognition' in win || 'webkitSpeechRecognition' in win,
  };
}

export type ImageGenerationAvailability = 'configured' | 'missing_key';

export function getImageGenerationAvailability(
  settings: Pick<Settings, 'providerKeys'>
): ImageGenerationAvailability {
  const geminiKeys = settings.providerKeys?.gemini || [];
  return geminiKeys.length > 0 ? 'configured' : 'missing_key';
}
