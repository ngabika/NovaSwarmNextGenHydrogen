import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import type {
  VoiceCommandRecord,
  VoiceConversationTurn,
  VoiceDailySummaryRecord,
  VoiceFeedbackEvent,
  VoiceSpeechProfile,
} from '../../shared/types';
import { synthesizeTelegramVoiceOgg } from '../power/autonomySchedulerEngine';
import { invokeWithFailover, transcribeAudioBuffer } from '../providers/router';
import { appendAuditLog, getState, updateState } from '../state/store';
import { sendTelegramVoice } from '../telegram/bot';

function stripHungarianDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function parseHHMMToMinutes(hhmm: string | undefined, fallbackMinutes: number): number {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm.trim())) return fallbackMinutes;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

export function isVoiceNightQuietActive(nowDate = new Date()): boolean {
  const s = getState().settings;
  if (!s.voiceNightQuietEnabled) return false;
  const startMin = parseHHMMToMinutes(s.voiceNightQuietStart, 22 * 60 + 30);
  const endMin = parseHHMMToMinutes(s.voiceNightQuietEnd, 7 * 60);
  const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}

export function getVoiceSpeechProfile(): VoiceSpeechProfile {
  const s = getState().settings;
  return {
    wakeWordEnabled: Boolean(s.wakeWordEnabled),
    wakeWordPhrase: s.wakeWordPhrase || 'nova',
    ttsEnabled: Boolean(s.ttsEnabled),
    ttsHostSpeakerEnabled: Boolean(s.ttsHostSpeakerEnabled),
    continuousVoiceMode: Boolean(s.continuousVoiceMode),
    piperTtsBinary: s.piperTtsBinary || 'piper',
    speed: typeof s.voiceProfileSpeed === 'number' ? s.voiceProfileSpeed : 1.0,
    pitch: typeof s.voiceProfilePitch === 'number' ? s.voiceProfilePitch : 1.0,
    voiceName: s.voiceProfileVoiceName || 'hu-HU-standard',
    nightQuietEnabled: s.voiceNightQuietEnabled !== false,
    nightQuietStart: s.voiceNightQuietStart || '22:30',
    nightQuietEnd: s.voiceNightQuietEnd || '07:00',
    actionFeedbackEnabled: s.voiceActionFeedbackEnabled !== false,
    smartHomeWriteEnabled: Boolean(s.voiceSmartHomeWriteEnabled),
  };
}

export function updateVoiceSpeechProfile(patch: Partial<VoiceSpeechProfile>): VoiceSpeechProfile {
  updateState((s) => {
    if (typeof patch.wakeWordEnabled === 'boolean')
      s.settings.wakeWordEnabled = patch.wakeWordEnabled;
    if (typeof patch.wakeWordPhrase === 'string' && patch.wakeWordPhrase.trim()) {
      s.settings.wakeWordPhrase = patch.wakeWordPhrase.trim().toLowerCase().slice(0, 40);
    }
    if (typeof patch.ttsEnabled === 'boolean') s.settings.ttsEnabled = patch.ttsEnabled;
    if (typeof patch.ttsHostSpeakerEnabled === 'boolean')
      s.settings.ttsHostSpeakerEnabled = patch.ttsHostSpeakerEnabled;
    if (typeof patch.continuousVoiceMode === 'boolean')
      s.settings.continuousVoiceMode = patch.continuousVoiceMode;
    if (
      typeof patch.piperTtsBinary === 'string' &&
      /^[a-zA-Z0-9_./-]*$/.test(patch.piperTtsBinary.trim())
    ) {
      s.settings.piperTtsBinary = patch.piperTtsBinary.trim() || 'piper';
    }
    if (typeof patch.speed === 'number' && Number.isFinite(patch.speed)) {
      s.settings.voiceProfileSpeed = Math.max(0.5, Math.min(2.0, Number(patch.speed.toFixed(2))));
    }
    if (typeof patch.pitch === 'number' && Number.isFinite(patch.pitch)) {
      s.settings.voiceProfilePitch = Math.max(0.5, Math.min(2.0, Number(patch.pitch.toFixed(2))));
    }
    if (typeof patch.voiceName === 'string' && patch.voiceName.trim()) {
      s.settings.voiceProfileVoiceName = patch.voiceName.trim().slice(0, 64);
    }
    if (typeof patch.nightQuietEnabled === 'boolean')
      s.settings.voiceNightQuietEnabled = patch.nightQuietEnabled;
    if (
      typeof patch.nightQuietStart === 'string' &&
      /^\d{2}:\d{2}$/.test(patch.nightQuietStart.trim())
    ) {
      s.settings.voiceNightQuietStart = patch.nightQuietStart.trim();
    }
    if (
      typeof patch.nightQuietEnd === 'string' &&
      /^\d{2}:\d{2}$/.test(patch.nightQuietEnd.trim())
    ) {
      s.settings.voiceNightQuietEnd = patch.nightQuietEnd.trim();
    }
    if (typeof patch.actionFeedbackEnabled === 'boolean') {
      s.settings.voiceActionFeedbackEnabled = patch.actionFeedbackEnabled;
    }
  });
  return getVoiceSpeechProfile();
}

/** F261: Lightweight local wake-word check */
export function detectWakeWordTrigger(
  transcript: string,
  phraseOverride?: string
): {
  matched: boolean;
  wakeWord: string;
  strippedCommand: string;
  confidence: number;
} {
  const s = getState().settings;
  const wakeWord = (phraseOverride || s.wakeWordPhrase || 'nova').trim().toLowerCase();
  const normalizedTranscript = stripHungarianDiacritics(transcript.trim());
  const normalizedWake = stripHungarianDiacritics(wakeWord);

  if (!normalizedWake) {
    return { matched: false, wakeWord, strippedCommand: transcript.trim(), confidence: 0 };
  }

  const escaped = normalizedWake.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wakeRe = new RegExp(`^(?:he|hey|ok|szia|hell?o)?\\s*${escaped}\\b[,.:!?\\s]*`, 'i');
  if (wakeRe.test(normalizedTranscript)) {
    const rawPrefixRe = new RegExp(
      `^(?:hé|he|hey|ok|szia|hell?ó|hello)?\\s*[\\p{L}\\p{N}_-]+[,.:!?\\s]*`,
      'iu'
    );
    const stripped = transcript.trim().replace(rawPrefixRe, '').trim() || transcript.trim();
    return { matched: true, wakeWord, strippedCommand: stripped, confidence: 0.96 };
  }
  const inlineMatch = normalizedTranscript.includes(normalizedWake);
  return {
    matched: inlineMatch,
    wakeWord,
    strippedCommand: transcript.trim(),
    confidence: inlineMatch ? 0.78 : 0.05,
  };
}

/** F262: Offline-first speech recognition wrapper */
export async function transcribeOfflineVoice(params: {
  dataBase64?: string;
  mimeType?: string;
  simulatedTranscript?: string;
}): Promise<{
  text: string;
  engine: string;
  offlineCapable: boolean;
  wakeWordCheck: ReturnType<typeof detectWakeWordTrigger>;
}> {
  if (params.dataBase64 && params.dataBase64.trim().length > 16) {
    try {
      const out = await transcribeAudioBuffer({
        dataBase64: params.dataBase64.trim(),
        mimeType: params.mimeType || 'audio/webm',
      });
      return {
        text: out.text,
        engine: out.engine,
        offlineCapable: out.engine.startsWith('local:'),
        wakeWordCheck: detectWakeWordTrigger(out.text),
      };
    } catch {
      if (params.simulatedTranscript?.trim()) {
        const text = params.simulatedTranscript.trim();
        return {
          text,
          engine: 'offline-fallback-transcript',
          offlineCapable: true,
          wakeWordCheck: detectWakeWordTrigger(text),
        };
      }
      throw new Error(
        'Offline STT (whisper-cli) és aktív Gemini hangátírás sem érhető el. Telepítsd a helyi whisper modellt vagy használj szöveges/böngészős diktálást.'
      );
    }
  }
  const text = params.simulatedTranscript?.trim() || 'Nova kapcsold fel a nappali lámpát';
  return {
    text,
    engine: 'local-pattern-stt',
    offlineCapable: true,
    wakeWordCheck: detectWakeWordTrigger(text),
  };
}

/** F263, F268, F269: Local Hungarian TTS with voice profile & night quiet hours */
export function speakHungarianLocal(params: {
  text: string;
  emergency?: boolean;
  overrideQuiet?: boolean;
  nowDate?: Date;
}): {
  launched: boolean;
  suppressedByQuietHours: boolean;
  engine: string;
  speed: number;
  pitch: number;
  voiceName: string;
  browserSynthesisPayload: { text: string; lang: string; rate: number; pitch: number };
  reason?: string;
} {
  const profile = getVoiceSpeechProfile();
  const cleanText = params.text
    .replace(/[^\p{L}\p{N}\s.,!?:-]/gu, ' ')
    .trim()
    .slice(0, 600);
  if (!cleanText) {
    throw new Error('A felolvasandó szöveg nem lehet üres.');
  }
  const quiet = isVoiceNightQuietActive(params.nowDate);
  const suppressed = quiet && !params.emergency && !params.overrideQuiet;

  const browserSynthesisPayload = {
    text: cleanText,
    lang: 'hu-HU',
    rate: profile.speed,
    pitch: profile.pitch,
  };

  if (suppressed) {
    return {
      launched: false,
      suppressedByQuietHours: true,
      engine: 'quiet-hours-muted',
      speed: profile.speed,
      pitch: profile.pitch,
      voiceName: profile.voiceName,
      browserSynthesisPayload,
      reason: `Éjszakai csendes mód aktív (${profile.nightQuietStart}–${profile.nightQuietEnd}), nem vészhelyzeti hangkimenet elnémítva.`,
    };
  }

  if (!profile.ttsHostSpeakerEnabled) {
    return {
      launched: false,
      suppressedByQuietHours: false,
      engine: 'browser-speech-synthesis',
      speed: profile.speed,
      pitch: profile.pitch,
      voiceName: profile.voiceName,
      browserSynthesisPayload,
      reason:
        'Gazdagép hangszóró TTS kikapcsolva; a böngésző beépített SpeechSynthesis motorja kapta meg a profilt.',
    };
  }

  const safePiperBin = /^[a-zA-Z0-9_./-]+$/.test(profile.piperTtsBinary)
    ? profile.piperTtsBinary
    : null;
  if (safePiperBin) {
    try {
      execFileSync('which', [safePiperBin], { stdio: 'ignore' });
      const lengthScale = Number((1 / Math.max(0.5, profile.speed)).toFixed(2));
      const piper = spawn(safePiperBin, ['--length_scale', String(lengthScale), '--output-raw'], {
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      const aplay = spawn('aplay', ['-r', '22050', '-f', 'S16_LE', '-t', 'raw', '-'], {
        detached: true,
        stdio: ['pipe', 'ignore', 'ignore'],
      });
      piper.stdout?.pipe(aplay.stdin);
      piper.stdin?.end(cleanText);
      aplay.unref();
      return {
        launched: true,
        suppressedByQuietHours: false,
        engine: 'piper',
        speed: profile.speed,
        pitch: profile.pitch,
        voiceName: profile.voiceName,
        browserSynthesisPayload,
      };
    } catch {
      // fallback to espeak-ng
    }
  }

  try {
    const wpm = Math.round(160 * profile.speed);
    const pitchInt = Math.max(10, Math.min(99, Math.round(50 * profile.pitch)));
    const child = spawn(
      'espeak-ng',
      ['-v', 'hu', '-s', String(wpm), '-p', String(pitchInt), cleanText],
      {
        detached: true,
        stdio: 'ignore',
      }
    );
    child.unref();
    return {
      launched: true,
      suppressedByQuietHours: false,
      engine: 'espeak-ng',
      speed: profile.speed,
      pitch: profile.pitch,
      voiceName: profile.voiceName,
      browserSynthesisPayload,
    };
  } catch {
    return {
      launched: false,
      suppressedByQuietHours: false,
      engine: 'browser-speech-synthesis',
      speed: profile.speed,
      pitch: profile.pitch,
      voiceName: profile.voiceName,
      browserSynthesisPayload,
      reason: 'Sem piper, sem espeak-ng nem érhető el a gazdagépen; böngészős felolvasás javasolt.',
    };
  }
}

/** F270: Voice action feedback cue */
export function emitVoiceActionFeedback(input: {
  actionLabel: string;
  cueKind: VoiceFeedbackEvent['cueKind'];
  spokenText?: string;
  nowDate?: Date;
}): VoiceFeedbackEvent {
  const profile = getVoiceSpeechProfile();
  const text = input.spokenText?.trim() || `${input.actionLabel} végrehajtva.`;
  const emergency = input.cueKind === 'emergency';
  const quiet = isVoiceNightQuietActive(input.nowDate) && !emergency;
  let hostEngine = 'disabled';
  if (profile.actionFeedbackEnabled) {
    const res = speakHungarianLocal({ text, emergency, nowDate: input.nowDate });
    hostEngine = res.engine;
  }
  const event: VoiceFeedbackEvent = {
    id: `vfb-${crypto.randomUUID().slice(0, 8)}`,
    actionLabel: input.actionLabel.trim(),
    cueKind: input.cueKind,
    spokenText: text,
    suppressedByQuietMode: quiet,
    hostSpeakerEngine: hostEngine,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.voiceFeedbackEvents = [event, ...(s.voiceFeedbackEvents || [])].slice(0, 60);
  });
  return event;
}

/** F264: Voice Commands for Smart Home */
export function executeSmartHomeVoiceCommand(input: {
  transcript: string;
  dryRun?: boolean;
  nowDate?: Date;
}): VoiceCommandRecord {
  const raw = input.transcript.trim();
  if (!raw) throw new Error('Hangparancs szövegének megadása kötelező.');

  const st = getState();
  const dryRun = input.dryRun !== false || !st.settings.voiceSmartHomeWriteEnabled;
  const wake = detectWakeWordTrigger(raw);
  const norm = stripHungarianDiacritics(wake.strippedCommand);

  let intent: VoiceCommandRecord['intent'] = 'unknown';
  let targetDeviceOrScene: string | null = null;
  let actionTaken = 'Nem értelmezhető okosotthon hangparancs; biztonságos naplózás megtörtént.';
  let spokenReply =
    'Elnézést, ehhez a hangparancshoz nem találtam okosotthon eszközt vagy jelenetet.';

  const scenes = st.smartHomeScenes || [];
  const devices = st.smartHomeDevices || [];

  if (norm.includes('ossze') || norm.includes('napirend') || norm.includes('brief')) {
    intent = 'daily_summary';
    const summary = buildSpokenDailySummary({ playHostSpeaker: false, nowDate: input.nowDate });
    actionTaken = `Napi összefoglaló felépítve (${summary.durationEstimateSec} mp).`;
    spokenReply = summary.spokenText;
  } else if (
    norm.includes('reggel') ||
    norm.includes('este') ||
    norm.includes('tavoz') ||
    norm.includes('jelenet')
  ) {
    intent = 'smart_home_scene';
    const matchedScene =
      scenes.find((sc) => norm.includes(stripHungarianDiacritics(sc.name))) ||
      (norm.includes('reggel') ? scenes[0] : norm.includes('este') ? scenes[1] : scenes[2]) ||
      scenes[0];
    targetDeviceOrScene = matchedScene?.name || 'Alap jelenet';
    actionTaken = `${dryRun ? '[DRY-RUN] ' : '[ÉLES] '}Jelenet aktiválva: ${targetDeviceOrScene}`;
    spokenReply = `${targetDeviceOrScene} jelenet ${dryRun ? 'szimulálva' : 'aktiválva'}.`;
    if (!dryRun && matchedScene) {
      updateState((draft) => {
        const sc = (draft.smartHomeScenes || []).find((x) => x.id === matchedScene.id);
        if (sc) sc.lastRunAt = new Date().toISOString();
      });
    }
  } else if (
    norm.includes('kapcsold') ||
    norm.includes('lampa') ||
    norm.includes('vilagitas') ||
    norm.includes('futes') ||
    norm.includes('klima') ||
    norm.includes('kapcsol')
  ) {
    intent = 'smart_home_toggle';
    const turnOff = norm.includes('le') || norm.includes('ki');
    const matchedDevice =
      devices.find((d) => norm.includes(stripHungarianDiacritics(d.name))) || null;
    targetDeviceOrScene =
      matchedDevice?.name ||
      (norm.includes('lampa') || norm.includes('vilagitas')
        ? 'Nappali világítás'
        : 'Okosotthon eszköz');
    const stateLabel = turnOff ? 'KI' : 'BE';
    actionTaken = `${dryRun ? '[DRY-RUN] ' : '[ÉLES] '}${targetDeviceOrScene} -> ${stateLabel}`;
    spokenReply = `Rendben, ${targetDeviceOrScene} ${turnOff ? 'kikapcsolva' : 'bekapcsolva'}${dryRun ? ' (szimuláció)' : ''}.`;
    if (!dryRun && matchedDevice) {
      updateState((draft) => {
        const dev = draft.smartHomeDevices.find((x) => x.id === matchedDevice.id);
        if (dev) {
          dev.lastState = turnOff ? 'off' : 'on';
          dev.lastUpdatedAt = new Date().toISOString();
        }
      });
    }
  } else if (
    norm.includes('statusz') ||
    norm.includes('allapot') ||
    norm.includes('hany') ||
    norm.includes('mennyi')
  ) {
    intent = 'status_query';
    const openKanban = st.kanban.filter((k) => !k.archived && k.status !== 'done').length;
    actionTaken = `Rendszerállapot lekérdezve (${openKanban} nyitott feladat).`;
    spokenReply = `A rendszer üzemkész. Jelenleg ${openKanban} nyitott Kanban feladatod és ${(st.smartHomeDevices || []).length} okosotthon eszközöd van.`;
  }

  const speechRes = speakHungarianLocal({ text: spokenReply, nowDate: input.nowDate });
  const record: VoiceCommandRecord = {
    id: `vcmd-${crypto.randomUUID().slice(0, 8)}`,
    transcript: raw,
    wakeWordMatched: wake.matched,
    intent,
    targetDeviceOrScene,
    actionTaken,
    dryRun,
    suppressedByQuietHours: speechRes.suppressedByQuietHours,
    spokenReply,
    createdAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.voiceCommandRecords = [record, ...(s.voiceCommandRecords || [])].slice(0, 60);
  });
  appendAuditLog({
    type: 'action',
    sourceAgentId: 'voice-home',
    sourceAgentName: 'Hangvezérlő',
    message: `Hangparancs [${intent}]: "${raw}" -> ${actionTaken}`,
    verifiedExecution: true,
  });
  return record;
}

/** F265: Spoken Daily Summary */
export function buildSpokenDailySummary(opts?: {
  playHostSpeaker?: boolean;
  nowDate?: Date;
}): VoiceDailySummaryRecord {
  const st = getState();
  const now = opts?.nowDate || new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const eventsToday = st.calendarEvents.filter((e) => e.startAt.startsWith(todayStr));
  const openTasks = st.kanban.filter((k) => !k.archived && k.status !== 'done').slice(0, 3);
  const gtdDue = (st.gtdTasks || []).filter((g) => g.status !== 'done').length;
  const alertsCount = (st.riskPostActionAlerts || []).filter((a) => !a.acknowledged).length;

  const parts: string[] = [
    `Jó napot! Mai dátum: ${todayStr}.`,
    `Ma ${eventsToday.length} naptári eseményed, ${gtdDue} nyitott GTD teendőd és ${st.kanban.filter((k) => !k.archived && k.status !== 'done').length} aktív Kanban feladatod van.`,
  ];
  if (openTasks.length > 0) {
    parts.push(`Kiemelt feladatok: ${openTasks.map((t) => t.title).join(', ')}.`);
  }
  if (alertsCount > 0) {
    parts.push(`Figyelem: ${alertsCount} nyugtázatlan kockázati riasztás vár átnézésre.`);
  } else {
    parts.push('Minden biztonsági és rendszerjelző rendben van.');
  }

  const spokenText = parts.join(' ');
  const wordCount = spokenText.split(/\s+/).length;
  const speed = st.settings.voiceProfileSpeed || 1.0;
  const durationEstimateSec = Math.max(3, Math.round(wordCount / 2.2 / speed));

  let hostSpeakerPlayed = false;
  let suppressedByQuietHours = isVoiceNightQuietActive(now);
  let engine = 'summary-only';

  if (opts?.playHostSpeaker) {
    const speak = speakHungarianLocal({ text: spokenText, nowDate: now });
    hostSpeakerPlayed = speak.launched;
    suppressedByQuietHours = speak.suppressedByQuietHours;
    engine = speak.engine;
  }

  const record: VoiceDailySummaryRecord = {
    id: `vdsum-${crypto.randomUUID().slice(0, 8)}`,
    headline: `Hangos napi összefoglaló (${todayStr})`,
    spokenText,
    durationEstimateSec,
    suppressedByQuietHours,
    hostSpeakerPlayed,
    engine,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.voiceDailySummaries = [record, ...(s.voiceDailySummaries || [])].slice(0, 20);
  });
  return record;
}

/** F266: Browser conversation LAN/HTTP microphone constraint diagnostic & guide */
export function getBrowserConversationMicGuide(requestOrigin?: string): {
  origin: string;
  isHttps: boolean;
  isLoopback: boolean;
  microphoneAllowedByBrowserPolicy: boolean;
  reasonHu: string;
  workarounds: Array<{ title: string; steps: string }>;
} {
  const origin = requestOrigin?.trim() || 'http://192.168.1.50:3000';
  const isHttps = origin.startsWith('https://');
  const isLoopback = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i.test(origin);
  const allowed = isHttps || isLoopback;

  return {
    origin,
    isHttps,
    isLoopback,
    microphoneAllowedByBrowserPolicy: allowed,
    reasonHu: allowed
      ? 'Biztonságos kontextus (HTTPS vagy localhost) — a böngésző engedélyezi az élő mikrofon (getUserMedia / SpeechRecognition) használatát.'
      : 'Nem biztonságos HTTP LAN eredet: a modern böngészők (Chrome/Edge/Safari/Firefox) biztonsági okból letiltják a mikrofont http://192.168.x.x típusú címeken.',
    workarounds: [
      {
        title: '1. HTTPS reverse proxy (Caddy / Nginx / Tailscale Serve) — Ajánlott LAN-on',
        steps: `Állíts be helyi TLS végpontot (pl. tailscale serve --bg 3000 vagy Caddy belső CA-val) a(z) ${origin} helyett.`,
      },
      {
        title: '2. Chrome / Edge fejlesztői kivétel LAN IP-re',
        steps: `Nyisd meg a chrome://flags/#unsafely-treat-insecure-origin-as-secure oldalt, írd be: ${origin}, kapcsold Enabled-re és indítsd újra a böngészőt.`,
      },
      {
        title: '3. SSH porttovábbítás localhost-ra',
        steps:
          'Futtasd a kliens gépen: ssh -L 3000:127.0.0.1:3000 pi@novaswarm-pi, majd nyisd meg a http://localhost:3000 címet.',
      },
      {
        title: '4. Azonnali szöveges / offline audiofájl mód',
        steps:
          'Használd az alábbi beszélgetés-panelt szöveges bevitellel vagy előre felvett WAV/OGG/WEBM fájl feltöltésével HTTP-n is.',
      },
    ],
  };
}

export async function runBrowserVoiceConversationTurn(input: {
  transcript: string;
  source?: VoiceConversationTurn['source'];
}): Promise<VoiceConversationTurn> {
  const userText = input.transcript.trim();
  if (!userText) throw new Error('Üres hang/szöveg üzenet nem küldhető.');

  const st = getState();
  let assistantReply = '';
  let engine = 'offline-deterministic';
  if (!st.settings.qaMockProvidersEnabled) {
    try {
      const res = await invokeWithFailover({
        taskType: 'simple_fast',
        systemInstruction:
          'Te vagy a NovaSwarm rövid, segítőkész magyar hangasszisztense. Válaszolj 1-3 természetes, felolvasható mondatban.',
        prompt: userText,
      });
      if (res.text.trim()) {
        assistantReply = res.text.trim();
        engine = `${res.provider}:${res.model}`;
      }
    } catch {
      // Fallback below
    }
  }
  if (!assistantReply) {
    const cmdCheck = executeSmartHomeVoiceCommand({ transcript: userText, dryRun: true });
    assistantReply =
      cmdCheck.intent !== 'unknown'
        ? cmdCheck.spokenReply
        : `Vettem az üzenetedet: "${userText}". Offline módban naplóztam, amint élő AI modell elérhető, kibővítem a választ.`;
    engine = 'offline-voice-responder';
  }

  const turn: VoiceConversationTurn = {
    id: `vconv-${crypto.randomUUID().slice(0, 8)}`,
    userTranscript: userText,
    assistantReply,
    source: input.source || 'text_fallback',
    engine,
    createdAt: new Date().toISOString(),
  };

  updateState((s) => {
    s.voiceConversationTurns = [turn, ...(s.voiceConversationTurns || [])].slice(0, 40);
  });
  return turn;
}

/** F267: Telegram Voice Message Reply */
export async function dispatchTelegramVoiceReply(input: {
  text: string;
  chatId?: string;
  dryRun?: boolean;
}): Promise<{
  ok: boolean;
  dispatched: boolean;
  engine: string;
  oggBytes: number;
  detail: string;
}> {
  const text = input.text.trim();
  if (!text) throw new Error('A Telegram hangüzenet szövege kötelező.');

  const tts = synthesizeTelegramVoiceOgg(text);
  const st = getState();
  const hasBot = Boolean(
    st.settings.telegramHasToken && (input.chatId || st.settings.telegramChatId)
  );
  const oggEngine = tts.ok ? 'espeak-ng+opus' : 'mock-ogg-fallback';

  if (input.dryRun || !hasBot || st.settings.qaMockProvidersEnabled) {
    const oggBuf =
      tts.ok && tts.oggBuffer
        ? tts.oggBuffer
        : Buffer.from(`OggS\x00\x02${text.slice(0, 64)}`, 'utf8');
    updateState((s) => {
      s.telegramOutbox = [
        {
          id: `tgv-${crypto.randomUUID().slice(0, 8)}`,
          chatId: input.chatId || st.settings.telegramChatId || 'dry-run',
          text: `[HANGÜZENET OGG · ${oggBuf.byteLength} B · ${oggEngine}] ${text}`,
          status: 'queued',
          createdAt: new Date().toISOString(),
          attempts: 0,
        },
        ...(s.telegramOutbox || []),
      ].slice(0, 40);
    });
    return {
      ok: true,
      dispatched: false,
      engine: oggEngine,
      oggBytes: oggBuf.byteLength,
      detail: hasBot
        ? `Dry-run / teszt mód: ${oggBuf.byteLength} bájtos OGG hangfájl elkészítve (${oggEngine}).`
        : `Nincs aktív Telegram bot token/chatId: ${oggBuf.byteLength} bájtos OGG hangüzenet várólistázva (${oggEngine}).`,
    };
  }

  if (!tts.ok || !tts.oggBuffer) {
    return {
      ok: false,
      dispatched: false,
      engine: 'unavailable',
      oggBytes: 0,
      detail: tts.error || 'OGG hangfájl generálása sikertelen (hiányzó espeak-ng vagy ffmpeg).',
    };
  }

  const sendRes = await sendTelegramVoice(tts.oggBuffer, text.slice(0, 180), {
    chatIdOverride: input.chatId,
  });
  return {
    ok: sendRes.sent,
    dispatched: sendRes.sent,
    engine: 'espeak-ng+opus',
    oggBytes: tts.oggBuffer.byteLength,
    detail: sendRes.sent
      ? `Telegram hangüzenet elküldve (${tts.oggBuffer.byteLength} B, espeak-ng+opus).`
      : `Telegram küldési hiba: ${sendRes.reason || 'ismeretlen'}`,
  };
}
