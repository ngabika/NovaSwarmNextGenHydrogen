import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  CreativeWritingDraftRecord,
  GreetingCardRecord,
  ImageCaptionRecord,
  PhotoOrganizeReport,
  PlaylistSuggestionRecord,
  PresentationOutlineRecord,
  VoiceNoteTranscriptRecord,
} from '../../shared/types';
import { isFeatureFlagEnabled } from '../platform/pluginManager';
import {
  describeImageWithVisionRouter,
  invokeWithFailover,
  transcribeAudioBuffer,
} from '../providers/router';
import { appendAuditLog, getState, updateState } from '../state/store';

function getAllowedMediaWorkspaceRoot(): string {
  return path.resolve(process.env.NOVASWARM_DATA_DIR?.trim() || process.cwd());
}

function assertWorkspaceSafePath(targetPath: string): string {
  const root = getAllowedMediaWorkspaceRoot();
  const resolved = path.resolve(root, targetPath);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Elérési út a munkaterületen kívül esik: ${targetPath}`);
  }
  return resolved;
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ============================================================================
// F141: Hangjegyzet-átírás és fejezetes összefoglaló (helyi whisper elsőként)
// ============================================================================

export async function transcribeVoiceNoteLocalFirst(input: {
  label?: string;
  audioBase64?: string;
  mimeType?: string;
  transcriptText?: string;
}): Promise<VoiceNoteTranscriptRecord> {
  const label = String(input.label || 'Hangjegyzet').trim();
  let transcript = String(input.transcriptText || '').trim();
  let engine = 'manual_transcript';
  let localOnly = true;

  if (!transcript && input.audioBase64) {
    const cleanB64 = input.audioBase64.replace(/^data:audio\/[a-zA-Z0-9+.-]+;base64,/, '');
    const out = await transcribeAudioBuffer({
      dataBase64: cleanB64,
      mimeType: input.mimeType || 'audio/webm',
    });
    transcript = out.text;
    engine = out.engine;
    localOnly = engine.startsWith('local:');
  }

  if (!transcript) {
    throw new Error('Hangfelvétel (audioBase64) vagy szöveges átirat megadása kötelező.');
  }

  const chunks = transcript
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const chapters = chunks.slice(0, 6).map((line, i) => ({
    timestamp: `00:${String(i * 15).padStart(2, '0')}`,
    title: line.slice(0, 64),
  }));
  const summaryMarkdown = [
    `## ${label}`,
    `Motor: \`${engine}\` (${localOnly ? 'Helyi-első' : 'Központi router'})`,
    '',
    ...chapters.map((c) => `- **${c.timestamp}** — ${c.title}`),
  ].join('\n');

  const record: VoiceNoteTranscriptRecord = {
    id: `vnt-${crypto.randomUUID().slice(0, 8)}`,
    label,
    engine,
    localOnly,
    transcript,
    summaryMarkdown,
    chapters,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.voiceNoteTranscripts = [record, ...(s.voiceNoteTranscripts || [])].slice(0, 80);
  });
  return record;
}

// ============================================================================
// F142: Képleírás és akadálymentesítési alt-szöveg (kizárólag router.ts-en át)
// ============================================================================

export async function captionImageAccessible(input: {
  label?: string;
  imageBase64?: string;
  mimeType?: string;
  allowCloudFallback?: boolean;
  forceEnable?: boolean;
}): Promise<ImageCaptionRecord> {
  const label = String(input.label || 'Kép').trim();
  const ramTotalMb = Math.round(os.totalmem() / (1024 * 1024));
  const flagOn = isFeatureFlagEnabled('media.localVisionCaption');

  let result: {
    altText: string;
    detailedDescription: string;
    tags: string[];
    engine: string;
    localOnly: boolean;
  } | null = null;
  if ((flagOn || input.forceEnable || input.allowCloudFallback) && input.imageBase64) {
    const cleanB64 = input.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    try {
      result = await describeImageWithVisionRouter({
        imageBase64: cleanB64,
        mimeType: input.mimeType || 'image/png',
        allowCloudFallback: Boolean(input.allowCloudFallback),
      });
    } catch {
      // graceful offline/RAM-guard fallback below
    }
  }

  if (!result) {
    const sizeInfo = input.imageBase64
      ? `${Math.round(Buffer.from(input.imageBase64, 'base64').length / 1024)} KB`
      : '0 KB';
    result = {
      altText: `${label} (${sizeInfo}, helyi alapértelmezett képleírás)`,
      detailedDescription:
        !flagOn && ramTotalMb <= 2200
          ? `A helyi vision modell 2 GB RAM (Pi) védelmi mód miatt alapértelmezésben kikapcsolva marad (${ramTotalMb} MB RAM). Kapcsold be a feature flaget vagy adj meg engedélyezett modellt.`
          : `Helyi metaadat-alapú leírás: ${label} (${input.mimeType || 'image/png'}, ${sizeInfo}).`,
      tags: ['alt-szöveg', 'lokális'],
      engine: flagOn ? 'metadata_fallback' : 'pi_ram_guard_metadata',
      localOnly: true,
    };
  }

  const record: ImageCaptionRecord = {
    id: `cap-${crypto.randomUUID().slice(0, 8)}`,
    label,
    modelOrEngine: result.engine,
    altText: result.altText,
    detailedDescription: result.detailedDescription,
    tags: result.tags,
    localOnly: result.localOnly,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.imageCaptionRecords = [record, ...(s.imageCaptionRecords || [])].slice(0, 80);
  });
  return record;
}

// ============================================================================
// F143: Helyi fotógyűjtemény-rendező (duplikátumkereső + YYYY/MM csoportosítás)
// ============================================================================

export function scanPhotoCollectionWorkspace(input: {
  relativeDir?: string;
  dryRun?: boolean;
}): PhotoOrganizeReport {
  const dirPath = assertWorkspaceSafePath(input.relativeDir?.trim() || '.');
  if (!fs.existsSync(dirPath)) {
    throw new Error('A megadott könyvtár nem található a munkaterületen.');
  }

  const imgExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.heic']);
  const hashMap = new Map<string, { sizeBytes: number; files: string[] }>();
  const dateBuckets: Record<string, number> = {};
  let totalFiles = 0;

  const walk = (cur: string, depth: number) => {
    if (depth > 4) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'dist') continue;
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile() && imgExts.has(path.extname(ent.name).toLowerCase())) {
        totalFiles += 1;
        const stat = fs.statSync(full);
        const bucket = new Date(stat.mtimeMs).toISOString().slice(0, 7).replace('-', '/');
        dateBuckets[bucket] = (dateBuckets[bucket] || 0) + 1;
        const buf = fs.readFileSync(full);
        const sha = crypto.createHash('sha256').update(buf).digest('hex');
        const rel = path.relative(dirPath, full) || ent.name;
        const prev = hashMap.get(sha);
        if (prev) prev.files.push(rel);
        else hashMap.set(sha, { sizeBytes: stat.size, files: [rel] });
      }
    }
  };

  walk(dirPath, 0);

  const duplicateGroups = Array.from(hashMap.entries())
    .filter(([, g]) => g.files.length > 1)
    .map(([sha256, g]) => ({ sha256, sizeBytes: g.sizeBytes, files: g.files }));

  const report: PhotoOrganizeReport = {
    id: `photo-${crypto.randomUUID().slice(0, 8)}`,
    scannedRoot: path.relative(getAllowedMediaWorkspaceRoot(), dirPath) || '.',
    totalFiles,
    duplicateGroups,
    dateBuckets,
    dryRun: input.dryRun !== false,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.photoOrganizeReports = [report, ...(s.photoOrganizeReports || [])].slice(0, 30);
  });
  return report;
}

// ============================================================================
// F144: Képméretezés és formátumkonvertálás (biztonságos shell:false + SVG tiszta TS)
// ============================================================================

export function resizeOrConvertImageSafe(input: {
  label?: string;
  imageBase64?: string;
  svgText?: string;
  targetFormat: 'png' | 'jpg' | 'webp' | 'svg';
  maxWidth?: number;
  maxHeight?: number;
}): {
  ok: boolean;
  engine: 'pure_svg_scaler' | 'ffmpeg' | 'magick' | 'png_header_check';
  sourceWidth: number | null;
  sourceHeight: number | null;
  targetFormat: string;
  outputBase64?: string;
  note: string;
} {
  const maxWidth = Math.max(16, Math.min(4096, Math.round(Number(input.maxWidth || 1280))));
  const maxHeight = Math.max(16, Math.min(4096, Math.round(Number(input.maxHeight || 720))));

  if (input.svgText && input.targetFormat === 'svg') {
    const cleanSvg = String(input.svgText).replace(/<script[\s\S]*?<\/script>/gi, '');
    const resized = cleanSvg
      .replace(/width="[^"]*"/i, `width="${maxWidth}"`)
      .replace(/height="[^"]*"/i, `height="${maxHeight}"`);
    return {
      ok: true,
      engine: 'pure_svg_scaler',
      sourceWidth: maxWidth,
      sourceHeight: maxHeight,
      targetFormat: 'svg',
      outputBase64: Buffer.from(resized, 'utf8').toString('base64'),
      note: `SVG biztonságosan méretezve (${maxWidth}x${maxHeight}).`,
    };
  }

  const cleanB64 = String(input.imageBase64 || '').replace(
    /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
    ''
  );
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length < 8) {
    throw new Error('Érvényes kép adat (base64) vagy SVG szöveg szükséges.');
  }

  // Extract PNG dimensions safely if PNG signature matches
  let sourceWidth: number | null = null;
  let sourceHeight: number | null = null;
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    sourceWidth = buf.readUInt32BE(16);
    sourceHeight = buf.readUInt32BE(20);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-img-'));
  const inPath = path.join(tmpDir, 'input.img');
  const outPath = path.join(tmpDir, `output.${input.targetFormat}`);
  try {
    fs.writeFileSync(inPath, buf);
    for (const tool of ['magick', 'ffmpeg'] as const) {
      try {
        if (tool === 'magick') {
          execFileSync('magick', [inPath, '-resize', `${maxWidth}x${maxHeight}>`, outPath], {
            timeout: 10_000,
            stdio: 'ignore',
          });
        } else {
          execFileSync(
            'ffmpeg',
            ['-y', '-i', inPath, '-vf', `scale='min(${maxWidth},iw)':-1`, outPath],
            {
              timeout: 10_000,
              stdio: 'ignore',
            }
          );
        }
        if (fs.existsSync(outPath)) {
          const outBuf = fs.readFileSync(outPath);
          return {
            ok: true,
            engine: tool,
            sourceWidth,
            sourceHeight,
            targetFormat: input.targetFormat,
            outputBase64: outBuf.toString('base64'),
            note: `Kép sikeresen konvertálva (${tool}: max ${maxWidth}x${maxHeight}, ${input.targetFormat}).`,
          };
        }
      } catch {
        // try next host tool
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return {
    ok: false,
    engine: 'png_header_check',
    sourceWidth,
    sourceHeight,
    targetFormat: input.targetFormat,
    note: 'Sem helyi ImageMagick (magick), sem ffmpeg bináris nem elérhető a hoston a raszterkonverzióhoz.',
  };
}

// ============================================================================
// F145: Hangulat- és tevékenységalapú lejátszási lista (.m3u export)
// ============================================================================

export function generateMoodPlaylist(input: {
  mood: string;
  activity: string;
}): PlaylistSuggestionRecord {
  const mood = String(input.mood || 'Fókuszált').trim();
  const activity = String(input.activity || 'Mélymunka').trim();
  const isCalm = /nyugodt|alvás|pihen|jóga|olvas|fókusz/i.test(`${mood} ${activity}`);
  const isEnergy = /futás|edzés|pörgő|motiv/i.test(`${mood} ${activity}`);

  const tracks = isEnergy
    ? [
        {
          title: 'Pulse Horizon (Instrumental)',
          artist: 'Nova Beats',
          bpmHint: 128,
          reason: 'Egyenletes edzéstempó',
        },
        {
          title: 'Electric Trail',
          artist: 'Kinetix Lab',
          bpmHint: 132,
          reason: 'Kardió és futás fókusz',
        },
        {
          title: 'Daybreak Sprint',
          artist: 'Solar Echo',
          bpmHint: 124,
          reason: 'Energikus átmenet',
        },
      ]
    : isCalm
      ? [
          {
            title: 'Quiet Rain Over Pine',
            artist: 'Ambient Atelier',
            bpmHint: 72,
            reason: 'Zavarmentes fókusz',
          },
          {
            title: 'Warm Analog Drift',
            artist: 'LoFi Harbor',
            bpmHint: 78,
            reason: 'Olvasás és kódolás mellé',
          },
          { title: 'Nordic Dusk Piano', artist: 'Márk K.', bpmHint: 66, reason: 'Esti levezetés' },
        ]
      : [
          {
            title: 'Steady Flow',
            artist: 'Studio 42',
            bpmHint: 96,
            reason: 'Kiegyensúlyozott háttérritmus',
          },
          {
            title: 'Glass City Morning',
            artist: 'Vespera',
            bpmHint: 102,
            reason: 'Napi rutin mellé',
          },
          {
            title: 'Lantern Walk',
            artist: 'Acoustica',
            bpmHint: 92,
            reason: 'Könnyed kreatív munka',
          },
        ];

  const m3uText = [
    '#EXTM3U',
    `#PLAYLIST:${mood} — ${activity}`,
    ...tracks.map(
      (t) =>
        `#EXTINF:210,${t.artist} - ${t.title}\n${t.artist.toLowerCase().replace(/\s+/g, '_')}-${t.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.mp3`
    ),
  ].join('\n');

  const record: PlaylistSuggestionRecord = {
    id: `pl-${crypto.randomUUID().slice(0, 8)}`,
    mood,
    activity,
    tracks,
    m3uText,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.playlistSuggestions = [record, ...(s.playlistSuggestions || [])].slice(0, 50);
  });
  return record;
}

// ============================================================================
// F146: Szövegfelolvasó (TTS) helyi motorral (piper / espeak-ng, shell:false)
// ============================================================================

export function synthesizeSpeechLocalOnly(input: { text: string; language?: string }): {
  ok: boolean;
  engine: string;
  audioBase64?: string;
  mimeType?: string;
  browserSpeechFallback: boolean;
  text: string;
  note: string;
} {
  const text = String(input.text || '')
    .trim()
    .slice(0, 1200);
  if (!text) throw new Error('Felolvasandó szöveg megadása kötelező.');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-tts-'));
  const wavPath = path.join(tmpDir, 'speech.wav');
  const s = getState();
  const piperBin = s.settings.piperTtsBinary?.trim();

  try {
    if (piperBin) {
      try {
        execFileSync(piperBin, ['--output_file', wavPath], {
          input: `${text}\n`,
          timeout: 12_000,
          stdio: ['pipe', 'ignore', 'ignore'],
        });
        if (fs.existsSync(wavPath)) {
          return {
            ok: true,
            engine: `local:${path.basename(piperBin)}`,
            audioBase64: fs.readFileSync(wavPath).toString('base64'),
            mimeType: 'audio/wav',
            browserSpeechFallback: false,
            text,
            note: 'Helyi Piper TTS hangfájl elkészítve.',
          };
        }
      } catch {
        // fallback below
      }
    }

    try {
      execFileSync('espeak-ng', ['-v', input.language?.trim() || 'hu', '-w', wavPath, text], {
        timeout: 10_000,
        stdio: 'ignore',
      });
      if (fs.existsSync(wavPath)) {
        return {
          ok: true,
          engine: 'local:espeak-ng',
          audioBase64: fs.readFileSync(wavPath).toString('base64'),
          mimeType: 'audio/wav',
          browserSpeechFallback: false,
          text,
          note: 'Helyi espeak-ng hangfájl elkészítve.',
        };
      }
    } catch {
      // browser fallback
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return {
    ok: true,
    engine: 'browser_web_speech_fallback',
    browserSpeechFallback: true,
    text,
    note: 'Sem Piper, sem espeak-ng nem fut a szerveren — a böngésző beépített SpeechSynthesis felolvasója használható.',
  };
}

// ============================================================================
// F147: Prezentáció-vázlat és Marp Markdown diákkészítő
// ============================================================================

export async function generatePresentationOutline(input: {
  topic: string;
  audience?: string;
  slideCount?: number;
  skipAi?: boolean;
}): Promise<PresentationOutlineRecord> {
  const topic = String(input.topic || '').trim();
  if (!topic) throw new Error('Prezentáció témája kötelező.');
  const audience = String(input.audience || 'Általános közönség').trim();
  const slideCount = Math.max(3, Math.min(12, Math.round(Number(input.slideCount || 5))));

  const templates = [
    {
      title: `${topic} — Bevezetés és célkitűzés`,
      bullets: [`Miért fontos a(z) ${topic}?`, `Célcsoport: ${audience}`],
      notes: 'Nyitó üdvözlés és a probléma felvázolása.',
    },
    {
      title: 'Jelenlegi helyzet és kihívások',
      bullets: ['Fő szűk keresztmetszetek', 'Mérhető kiindulópontok'],
      notes: 'Mutass rá egy konkrét hétköznapi példára.',
    },
    {
      title: 'Javasolt megoldás és architektúra',
      bullets: ['Központi működési elv', 'Biztonsági és költség előnyök'],
      notes: 'Hangsúlyozd az egyszerű fenntarthatóságot.',
    },
    {
      title: 'Megvalósítási ütemterv',
      bullets: ['1. fázis: Alapok és tesztek', '2. fázis: Automatizálás és finomhangolás'],
      notes: 'Emelj ki gyors eredményeket az első héten.',
    },
    {
      title: 'Összefoglalás és következő lépések',
      bullets: ['Legfontosabb tanulságok', 'Kérdések és közös döntés'],
      notes: 'Kérj visszajelzést a hallgatóságtól.',
    },
  ];

  let slides = Array.from({ length: slideCount }, (_, i) => {
    const base = templates[i % templates.length];
    return {
      index: i + 1,
      title: i >= templates.length ? `${topic} — Részlet #${i + 1}` : base.title,
      bullets: base.bullets,
      speakerNotes: base.notes,
    };
  });

  if (!input.skipAi) {
    try {
      const ai = await invokeWithFailover({
        taskType: 'simple_fast',
        complexity: 'simple',
        prompt: `Készíts ${slideCount} pontos magyar dia-cím listát "${topic}" témában (${audience} számára), soronként számozva.`,
      });
      if (!ai.queued && ai.text) {
        const lines = ai.text
          .split('\n')
          .map((l) => l.replace(/^[\d.)\-*\s]+/, '').trim())
          .filter(Boolean);
        if (lines.length >= 3) {
          slides = slides.map((sl, idx) => ({ ...sl, title: lines[idx] || sl.title }));
        }
      }
    } catch {
      // use templates
    }
  }

  const markdownMarp = [
    '---',
    'marp: true',
    'paginate: true',
    '---',
    '',
    ...slides.flatMap((sl) => [
      `# ${sl.index}. ${sl.title}`,
      '',
      ...sl.bullets.map((b) => `- ${b}`),
      '',
      `<!-- Előadói jegyzet: ${sl.speakerNotes} -->`,
      '',
      '---',
      '',
    ]),
  ].join('\n');

  const record: PresentationOutlineRecord = {
    id: `deck-${crypto.randomUUID().slice(0, 8)}`,
    topic,
    audience,
    slideCount: slides.length,
    slides,
    markdownMarp,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.presentationOutlines = [record, ...(s.presentationOutlines || [])].slice(0, 50);
  });
  return record;
}

// ============================================================================
// F148: Média- és dokumentum-metaadat/címke egységesítő
// ============================================================================

export function normalizeMediaTagsAndMetadata(input: {
  filename: string;
  tags?: string[];
  author?: string;
  year?: string | number;
}): {
  normalizedFilename: string;
  tags: string[];
  metadata: Record<string, string>;
} {
  const rawName = String(input.filename || 'dokumentum').trim();
  const ext = path.extname(rawName);
  const base =
    path
      .basename(rawName, ext)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'file';
  const normalizedFilename = `${base}${ext.toLowerCase()}`;

  const tagSet = new Set<string>();
  for (const t of input.tags || []) {
    const clean = t.trim().toLowerCase().replace(/\s+/g, '-');
    if (clean) tagSet.add(clean);
  }
  const yearStr = input.year
    ? String(input.year)
        .replace(/[^0-9]/g, '')
        .slice(0, 4)
    : String(new Date().getFullYear());
  if (yearStr) tagSet.add(yearStr);

  const metadata: Record<string, string> = {
    originalName: rawName,
    normalizedName: normalizedFilename,
    author: String(input.author || 'Helyi Archívum').trim(),
    year: yearStr || String(new Date().getFullYear()),
  };

  appendAuditLog({
    type: 'system',
    sourceAgentId: 'media-metadata',
    sourceAgentName: 'Metaadat Egységesítő',
    message: `Fájl és címkék normalizálva: ${rawName} -> ${normalizedFilename} (${Array.from(tagSet).join(', ')})`,
  });

  return {
    normalizedFilename,
    tags: Array.from(tagSet),
    metadata,
  };
}

// ============================================================================
// F149: Ünnepi / üdvözlő képeslap-készítő (biztonságos SVG data URL)
// ============================================================================

export function generateGreetingCardSvg(input: {
  occasion: string;
  recipient: string;
  sender?: string;
  message: string;
  palette?: GreetingCardRecord['palette'];
}): GreetingCardRecord {
  const occasion = String(input.occasion || 'Üdvözlet').trim();
  const recipient = String(input.recipient || 'Kedves Barátom').trim();
  const sender = String(input.sender || 'NovaSwarm').trim();
  const message = String(input.message || 'Sok sikert és boldog pillanatokat!').trim();
  const palette = input.palette || 'emerald_pine';

  const themes: Record<
    GreetingCardRecord['palette'],
    { bg: string; border: string; title: string; body: string }
  > = {
    warm_gold: { bg: '#fffbeb', border: '#d97706', title: '#92400e', body: '#451a03' },
    emerald_pine: { bg: '#ecfdf5', border: '#059669', title: '#065f46', body: '#064e3b' },
    royal_indigo: { bg: '#eef2ff', border: '#4f46e5', title: '#312e81', body: '#1e1b4b' },
    rose_blush: { bg: '#fff1f2', border: '#e11d48', title: '#9f1239', body: '#4c0519' },
  };
  const th = themes[palette] || themes.emerald_pine;

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">',
    `<rect width="640" height="400" rx="20" fill="${th.bg}" stroke="${th.border}" stroke-width="6"/>`,
    `<rect x="20" y="20" width="600" height="360" rx="14" fill="none" stroke="${th.border}" stroke-width="1.5" stroke-dasharray="6 4"/>`,
    `<text x="320" y="92" text-anchor="middle" font-family="Georgia, serif" font-size="28" font-weight="700" fill="${th.title}">${escapeXml(occasion)}</text>`,
    `<text x="320" y="140" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="${th.body}">${escapeXml(recipient)} részére</text>`,
    `<text x="320" y="218" text-anchor="middle" font-family="system-ui, sans-serif" font-size="17" fill="${th.body}">${escapeXml(message.slice(0, 90))}</text>`,
    `<text x="320" y="330" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-style="italic" fill="${th.title}">Szeretettel: ${escapeXml(sender)}</text>`,
    '</svg>',
  ].join('');

  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const record: GreetingCardRecord = {
    id: `card-${crypto.randomUUID().slice(0, 8)}`,
    occasion,
    recipient,
    sender,
    message,
    palette,
    svgDataUrl,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.greetingCards = [record, ...(s.greetingCards || [])].slice(0, 60);
  });
  return record;
}

// ============================================================================
// F150: Sablonos szövegírás-asszisztens (blog, hírlevél, termékleírás, stb.)
// ============================================================================

export async function generateCreativeWritingDraft(input: {
  template: CreativeWritingDraftRecord['template'];
  topic: string;
  tone?: string;
  skipAi?: boolean;
}): Promise<CreativeWritingDraftRecord> {
  const topic = String(input.topic || '').trim();
  if (!topic) throw new Error('Téma megadása kötelező a szövegíráshoz.');
  const template = input.template || 'blog';
  const tone = String(input.tone || 'barátságos, érthető').trim();

  let contentMarkdown = '';
  let usedAi = false;

  if (!input.skipAi) {
    try {
      const ai = await invokeWithFailover({
        taskType: 'simple_fast',
        complexity: 'complex',
        prompt: `Írj magyar nyelvű "${template}" szöveget a következő témáról: "${topic}". Hangnem: ${tone}. Használj tiszta Markdown címsorokat.`,
      });
      if (!ai.queued && ai.text) {
        contentMarkdown = ai.text.trim();
        usedAi = true;
      }
    } catch {
      // template fallback below
    }
  }

  if (!contentMarkdown) {
    const templateBodies: Record<CreativeWritingDraftRecord['template'], string> = {
      blog: `# ${topic}\n\n## Bevezetés\nFedezd fel, miért kiemelten aktuális ma a(z) ${topic}.\n\n## Fő szempontok\n- Átlátható, gyakorlatias megközelítés (${tone} stílusban)\n- Mérhető eredmények már az első lépésektől\n\n## Összegzés\nKezdj kicsiben, és építs stabil rutint a(z) ${topic} területén!`,
      newsletter: `**Tárgy:** Friss gondolatok — ${topic}\n\nKedves Olvasó!\n\nEbben a hírlevélben a(z) ${topic} legfontosabb újdonságait foglaltuk össze (${tone}).\n\n- 1. kiemelés: gyors bevezetés\n- 2. kiemelés: következő gyakorlati lépés`,
      product_desc: `## ${topic}\n\nMegbízható, letisztult megoldás mindennapi használatra (${tone}).\n\n- **Előny 1:** Gyors beüzemelés\n- **Előny 2:** Helyi adatvédelem és hosszú távú stabilitás`,
      story: `# ${topic}\n\nA reggeli fényben minden csendesebbnek tűnt, amikor először felmerült a kérdés: merre induljunk tovább a(z) ${topic} útján? (${tone} elbeszélés)`,
      formal_letter: `Tisztelt Címzett!\n\nEzúton fordulok Önhöz a(z) **${topic}** ügyében (${tone} hangnemben).\n\nKérem, tekintse át a csatolt részleteket és visszajelzésével segítse a következő lépést.\n\nÜdvözlettel,\n[Aláírás]`,
    };
    contentMarkdown = templateBodies[template] || templateBodies.blog;
  }

  const wordCount = contentMarkdown.split(/\s+/).filter(Boolean).length;
  const record: CreativeWritingDraftRecord = {
    id: `cwd-${crypto.randomUUID().slice(0, 8)}`,
    template,
    topic,
    tone,
    contentMarkdown,
    wordCount,
    usedAi,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.creativeWritingDrafts = [record, ...(s.creativeWritingDrafts || [])].slice(0, 60);
  });
  return record;
}
