import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { appendQuizEventLog, loadQuizConfig } from './db';

const execFileAsync = promisify(execFile);

export interface QuizTtsResult {
  ok: boolean;
  provider: 'local' | 'edge_tts_optional' | 'off';
  cached: boolean;
  cacheKey: string;
  normalizedGainDb: number;
  audioPath?: string;
  fallbackUsed?: boolean;
  error?: string;
}

const phraseCache = new Map<string, string>();

export const QUIZ_SFX_MANIFEST = [
  { id: 'tick', name: 'Utolsó 5 mp ketyegés', license: 'Synthesized (WebAudio)', file: 'synth:tick' },
  { id: 'correct', name: 'Helyes válasz csengő', license: 'Synthesized (WebAudio)', file: 'synth:correct' },
  { id: 'powerup', name: 'Ajándék Power-up fanfár', license: 'Synthesized (WebAudio)', file: 'synth:powerup' },
  { id: 'round_end', name: 'Kör vége jelzés', license: 'Synthesized (WebAudio)', file: 'synth:round_end' },
];

export function getQuizTtsCacheDir(): string {
  const dataDir = process.env.NOVASWARM_DATA_DIR?.trim() || process.cwd();
  const dir = path.join(dataDir, 'cache', 'quiz-tts');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function synthesizeQuizPhrase(text: string, isDemo = false): Promise<QuizTtsResult> {
  const config = loadQuizConfig();
  const cleanText = String(text || '').trim().slice(0, 260);
  const cacheKey = crypto
    .createHash('sha256')
    .update(`${config.ttsProvider}:${config.edgeTtsVoice}:${cleanText}`)
    .digest('hex')
    .slice(0, 16);

  if (config.ttsProvider === 'off' || !cleanText) {
    return { ok: true, provider: 'off', cached: false, cacheKey, normalizedGainDb: 0 };
  }

  const cachedPath = phraseCache.get(cacheKey);
  if (cachedPath && fs.existsSync(cachedPath)) {
    return {
      ok: true,
      provider: config.ttsProvider,
      cached: true,
      cacheKey,
      normalizedGainDb: -16,
      audioPath: cachedPath,
    };
  }

  const outFile = path.join(getQuizTtsCacheDir(), `${cacheKey}.wav`);

  // Optional unofficial Edge-TTS (only when explicitly chosen in config)
  if (config.ttsProvider === 'edge_tts_optional') {
    try {
      const mp3File = path.join(getQuizTtsCacheDir(), `${cacheKey}.mp3`);
      await execFileAsync('edge-tts', ['--voice', config.edgeTtsVoice, '--text', cleanText, '--write-media', mp3File], {
        timeout: 12_000,
      });
      if (fs.existsSync(mp3File)) {
        phraseCache.set(cacheKey, mp3File);
        return {
          ok: true,
          provider: 'edge_tts_optional',
          cached: false,
          cacheKey,
          normalizedGainDb: -16,
          audioPath: mp3File,
        };
      }
    } catch (err) {
      appendQuizEventLog({
        level: 'warn',
        category: 'tts',
        message: `Edge-TTS nem elérhető, visszalépés helyi magyar TTS-re: ${err instanceof Error ? err.message.slice(0, 100) : String(err)}`,
        isDemo,
      });
      // Fallback to local Hungarian TTS below
      const localFallback = await runLocalHungarianTts(cleanText, outFile);
      if (localFallback.ok) phraseCache.set(cacheKey, outFile);
      return {
        ...localFallback,
        provider: 'local',
        cached: false,
        cacheKey,
        normalizedGainDb: -16,
        fallbackUsed: true,
      };
    }
  }

  const localRes = await runLocalHungarianTts(cleanText, outFile);
  if (localRes.ok) phraseCache.set(cacheKey, outFile);
  return {
    ...localRes,
    provider: 'local',
    cached: false,
    cacheKey,
    normalizedGainDb: -16,
  };
}

async function runLocalHungarianTts(text: string, outFile: string): Promise<{ ok: boolean; audioPath?: string; error?: string }> {
  try {
    // Try espeak-ng Hungarian voice directly (safe execFile, no shell interpolation)
    await execFileAsync('espeak-ng', ['-v', 'hu', '-w', outFile, text], { timeout: 8000 });
    return { ok: true, audioPath: outFile };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function clearQuizTtsCache(): number {
  const n = phraseCache.size;
  phraseCache.clear();
  return n;
}
