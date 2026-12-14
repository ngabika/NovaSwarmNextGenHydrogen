import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BellOff,
  CheckCircle2,
  Home,
  Mic,
  Play,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Sliders,
  Volume2,
} from 'lucide-react';
import type {
  VoiceCommandRecord,
  VoiceConversationTurn,
  VoiceDailySummaryRecord,
  VoiceFeedbackEvent,
  VoiceSpeechProfile,
} from '../../shared/types';
import { useLocale } from '../locales/translations';
import { getBrowserMediaAvailability } from './settings/mediaAvailability';

interface MicGuide {
  origin: string;
  isHttps: boolean;
  isLoopback: boolean;
  microphoneAllowedByBrowserPolicy: boolean;
  reasonHu: string;
  workarounds: Array<{ title: string; steps: string }>;
}

interface Props {
  onRefreshState: () => Promise<void>;
}

export const VoiceSpeechPanel: React.FC<Props> = ({ onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const media = getBrowserMediaAvailability();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [quietActiveNow, setQuietActiveNow] = useState(false);

  const [profile, setProfile] = useState<VoiceSpeechProfile>({
    wakeWordEnabled: false,
    wakeWordPhrase: 'nova',
    ttsEnabled: false,
    ttsHostSpeakerEnabled: false,
    continuousVoiceMode: false,
    piperTtsBinary: 'piper',
    speed: 1.0,
    pitch: 1.0,
    voiceName: `${intlLocale}-standard`,
    nightQuietEnabled: true,
    nightQuietStart: '22:30',
    nightQuietEnd: '07:00',
    actionFeedbackEnabled: true,
    smartHomeWriteEnabled: false,
  });

  const [micGuide, setMicGuide] = useState<MicGuide | null>(null);
  const [commands, setCommands] = useState<VoiceCommandRecord[]>([]);
  const [summaries, setSummaries] = useState<VoiceDailySummaryRecord[]>([]);
  const [turns, setTurns] = useState<VoiceConversationTurn[]>([]);
  const [feedbacks, setFeedbacks] = useState<VoiceFeedbackEvent[]>([]);

  // Interactive inputs
  const [wakeTestInput, setWakeTestInput] = useState('Hé Nova, kapcsold fel a nappali lámpát');
  const [wakeTestOut, setWakeTestOut] = useState<string | null>(null);
  const [sttTranscript, setSttTranscript] = useState('');
  const [smartCmdInput, setSmartCmdInput] = useState('');
  const [smartCmdLive, setSmartCmdLive] = useState(false);
  const [ttsSampleText, setTtsSampleText] = useState(
    'Jó reggelt! A NovaSwarm rendszer minden modulja üzemkész.'
  );
  const [convInput, setConvInput] = useState('');
  const [tgVoiceText, setTgVoiceText] = useState('');
  const [tgVoiceDryRun, setTgVoiceDryRun] = useState(true);

  const loadOverview = useCallback(async () => {
    try {
      const r = await fetch('/api/batch10/overview');
      if (r.ok) {
        const d = (await r.json()) as {
          voice?: {
            profile: VoiceSpeechProfile;
            quietHoursActiveNow: boolean;
            micGuide: MicGuide;
            commands: VoiceCommandRecord[];
            dailySummaries: VoiceDailySummaryRecord[];
            conversationTurns: VoiceConversationTurn[];
            feedbackEvents: VoiceFeedbackEvent[];
          };
        };
        if (d.voice) {
          setProfile(d.voice.profile);
          setQuietActiveNow(d.voice.quietHoursActiveNow);
          setMicGuide(d.voice.micGuide);
          setCommands(d.voice.commands || []);
          setSummaries(d.voice.dailySummaries || []);
          setTurns(d.voice.conversationTurns || []);
          setFeedbacks(d.voice.feedbackEvents || []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const speakInBrowserIfSupported = (text: string, speed: number, pitch: number) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = intlLocale;
        u.rate = speed;
        u.pitch = pitch;
        window.speechSynthesis.speak(u);
      } catch {
        // ignore headless browser without audio output
      }
    }
  };

  const handleSaveProfile = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/voice/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      const d = (await r.json()) as {
        ok?: boolean;
        profile?: VoiceSpeechProfile;
        quietHoursActiveNow?: boolean;
        error?: string;
      };
      if (!r.ok) throw new Error(d.error || 'Mentési hiba');
      if (d.profile) setProfile(d.profile);
      if (typeof d.quietHoursActiveNow === 'boolean') setQuietActiveNow(d.quietHoursActiveNow);
      setStatusMsg(tx('Hang-profil és csendes mód beállítások elmentve.'));
      await onRefreshState();
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleWakeCheck = async () => {
    if (!wakeTestInput.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/voice/wake-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: wakeTestInput, phrase: profile.wakeWordPhrase }),
      });
      const d = (await r.json()) as {
        matched?: boolean;
        wakeWord?: string;
        strippedCommand?: string;
        confidence?: number;
      };
      setWakeTestOut(
        d.matched
          ? tx(
              'Ébresztőszó felismerve ({0}) -> Parancs: {1}',
              d.wakeWord || '',
              d.strippedCommand || ''
            )
          : tx('Nem tartalmazta az ébresztőszót ({0}).', d.wakeWord || '')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const dataBase64 = btoa(bin);
      const r = await fetch('/api/batch10/voice/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataBase64,
          mimeType: file.type || 'audio/webm',
          simulatedTranscript: `${profile.wakeWordPhrase} ${file.name.replace(/\.[^.]+$/, '')}`,
        }),
      });
      const d = (await r.json()) as {
        ok?: boolean;
        text?: string;
        engine?: string;
        error?: string;
      };
      if (!r.ok) throw new Error(d.error || 'Átírási hiba');
      setSttTranscript(`${d.text || ''} [${d.engine || ''}]`);
      setStatusMsg(tx('Hangfelvétel feldolgozva ({0}).', d.engine || ''));
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleSpeakTest = async (emergency = false) => {
    if (!ttsSampleText.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: ttsSampleText, emergency }),
      });
      const d = (await r.json()) as {
        suppressedByQuietHours?: boolean;
        engine?: string;
        reason?: string;
        browserSynthesisPayload?: { text: string; rate: number; pitch: number };
      };
      if (!d.suppressedByQuietHours && d.browserSynthesisPayload) {
        speakInBrowserIfSupported(
          d.browserSynthesisPayload.text,
          d.browserSynthesisPayload.rate,
          d.browserSynthesisPayload.pitch
        );
      }
      setStatusMsg(
        d.suppressedByQuietHours
          ? d.reason || tx('Éjszakai csendes mód miatt némítva.')
          : tx('Magyar felolvasás elindítva ({0}).', d.engine || 'browser')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSmartHomeCmd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smartCmdInput.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/voice/smart-home-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: smartCmdInput, dryRun: !smartCmdLive }),
      });
      const d = (await r.json()) as { ok?: boolean; record?: VoiceCommandRecord; error?: string };
      if (!r.ok) throw new Error(d.error || 'Parancs hiba');
      setSmartCmdInput('');
      setStatusMsg(d.record?.actionTaken || tx('Hangparancs naplózva.'));
      await loadOverview();
      await onRefreshState();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDailySummary = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/voice/daily-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playHostSpeaker: true }),
      });
      const d = (await r.json()) as { summary?: VoiceDailySummaryRecord };
      if (d.summary && !d.summary.suppressedByQuietHours) {
        speakInBrowserIfSupported(d.summary.spokenText, profile.speed, profile.pitch);
      }
      setStatusMsg(d.summary?.headline || tx('Hangos napi összefoglaló elkészült.'));
      await loadOverview();
      await onRefreshState();
    } finally {
      setBusy(false);
    }
  };

  const handleConversationTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convInput.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/voice/conversation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: convInput, source: 'text_fallback' }),
      });
      const d = (await r.json()) as { turn?: VoiceConversationTurn; error?: string };
      if (!r.ok) throw new Error(d.error || 'Hiba');
      setConvInput('');
      if (d.turn && !quietActiveNow) {
        speakInBrowserIfSupported(d.turn.assistantReply, profile.speed, profile.pitch);
      }
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTelegramVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tgVoiceText.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const r = await fetch('/api/batch10/voice/telegram-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: tgVoiceText, dryRun: tgVoiceDryRun }),
      });
      const d = (await r.json()) as { detail?: string; error?: string };
      if (!r.ok) throw new Error(d.error || 'Hiba');
      setTgVoiceText('');
      setStatusMsg(d.detail || tx('Telegram hangüzenet elkészítve.'));
      await onRefreshState();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerFeedback = async (cueKind: VoiceFeedbackEvent['cueKind']) => {
    setBusy(true);
    try {
      const r = await fetch('/api/batch10/voice/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionLabel: cueKind === 'emergency' ? 'Vészjelzés' : 'Feladat megerősítése',
          cueKind,
        }),
      });
      const d = (await r.json()) as { event?: VoiceFeedbackEvent };
      if (d.event) {
        setStatusMsg(
          d.event.suppressedByQuietMode
            ? tx('Visszajelzés naplózva (csendes mód miatt némítva).')
            : tx('Hang-visszajelzés lejátszva ({0}).', d.event.hostSpeakerEngine)
        );
      }
      await loadOverview();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-xs text-slate-500">{tx('Hang és beszéd központ betöltése...')}</div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-slate-700" />
            {tx('Helyi Hang és Beszéd Központ (F261–F270)')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tx(
              'Offline ébresztőszó, Whisper/fallback beszédfelismerés, magyar Piper/espeak-ng TTS, okosotthon hangparancsok és éjszakai csendes mód.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-mono px-2.5 py-1 rounded border ${
              quietActiveNow
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {quietActiveNow ? tx('Éjszakai csendes mód AKTÍV') : tx('Hangkimenet engedélyezve')}
          </span>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tx('Frissítés')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-slate-300 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* F261, F263, F268, F269, F270: Voice Profile & Night Quiet Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-slate-600" />
              {tx('Hang-profil, Ébresztőszó és Éjszakai Csendes Mód')}
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveProfile()}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {tx('Profil Mentése')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 block">{tx('Ébresztőszó (F261)')}</span>
              <input
                type="text"
                value={profile.wakeWordPhrase}
                onChange={(e) => setProfile((p) => ({ ...p, wakeWordPhrase: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 block">{tx('Helyi TTS bináris / Hang')}</span>
              <input
                type="text"
                value={profile.voiceName}
                onChange={(e) => setProfile((p) => ({ ...p, voiceName: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 block tabular-nums">
                {tx('Sebesség: {0}x', profile.speed)}
              </span>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={profile.speed}
                onChange={(e) => setProfile((p) => ({ ...p, speed: Number(e.target.value) }))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 block tabular-nums">
                {tx('Hangmagasság: {0}x', profile.pitch)}
              </span>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={profile.pitch}
                onChange={(e) => setProfile((p) => ({ ...p, pitch: Number(e.target.value) }))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 block">{tx('Csendes mód kezdete')}</span>
              <input
                type="time"
                value={profile.nightQuietStart}
                onChange={(e) => setProfile((p) => ({ ...p, nightQuietStart: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 block">{tx('Csendes mód vége')}</span>
              <input
                type="time"
                value={profile.nightQuietEnd}
                onChange={(e) => setProfile((p) => ({ ...p, nightQuietEnd: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={profile.wakeWordEnabled}
                disabled={!media.speechRecognition}
                onChange={(e) => setProfile((p) => ({ ...p, wakeWordEnabled: e.target.checked }))}
              />
              <span>
                {tx('Helyi ébresztőszó figyelés')}
                {!media.speechRecognition ? ' — ebben a böngészőben nem elérhető' : ''}
              </span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={profile.ttsHostSpeakerEnabled}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, ttsHostSpeakerEnabled: e.target.checked }))
                }
              />
              <span>
                {tx('Gazdagép hangszóró TTS (Piper/espeak)')} — csak telepített Piper/espeak-ng
                esetén működik a szerveren
              </span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={profile.nightQuietEnabled}
                onChange={(e) => setProfile((p) => ({ ...p, nightQuietEnabled: e.target.checked }))}
              />
              <span>{tx('Éjszakai csendes mód (F269)')}</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={profile.actionFeedbackEnabled}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, actionFeedbackEnabled: e.target.checked }))
                }
              />
              <span>{tx('Hang-visszajelzés műveletekre (F270)')}</span>
            </label>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-medium text-slate-700">
              {tx('Gyors ébresztőszó és felolvasás próba')}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={wakeTestInput}
                onChange={(e) => setWakeTestInput(e.target.value)}
                aria-label={tx('Ébresztőszó tesztmondat')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                disabled={busy || !wakeTestInput.trim()}
                onClick={() => void handleWakeCheck()}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
              >
                {tx('Ébresztő Teszt')}
              </button>
            </div>
            {wakeTestOut && (
              <div className="text-xs font-mono text-slate-700 bg-slate-50 p-2 rounded">
                {wakeTestOut}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={ttsSampleText}
                onChange={(e) => setTtsSampleText(e.target.value)}
                aria-label={tx('Felolvasandó magyar szöveg')}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                disabled={busy || !ttsSampleText.trim()}
                onClick={() => void handleSpeakTest(false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                {tx('Felolvasás')}
              </button>
              <button
                type="button"
                disabled={busy || !ttsSampleText.trim()}
                onClick={() => void handleSpeakTest(true)}
                className="px-2.5 py-1.5 text-xs font-medium border border-amber-300 text-amber-800 bg-amber-50 rounded disabled:opacity-50"
              >
                {tx('Vészjelzés')}
              </button>
            </div>
          </div>
        </div>

        {/* F264 & F265: Smart Home Voice Commands + Spoken Daily Summary */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Home className="h-4 w-4 text-slate-600" />
              {tx('Okosotthon Hangparancsok & Hangos Napi Összefoglaló')}
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDailySummary()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              <Radio className="h-3.5 w-3.5" />
              {tx('Napi Összefoglaló Felolvasása')}
            </button>
          </div>

          <form onSubmit={handleSmartHomeCmd} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={smartCmdInput}
                onChange={(e) => setSmartCmdInput(e.target.value)}
                placeholder={tx('Pl. kapcsold fel a nappali lámpát vagy este jelenet')}
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={busy || !smartCmdInput.trim()}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg disabled:opacity-50"
              >
                {tx('Parancs Végrehajtása')}
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={smartCmdLive}
                onChange={(e) => setSmartCmdLive(e.target.checked)}
              />
              <span>{tx('Éles végrehajtás (különben biztonságos szimuláció / dry-run)')}</span>
            </label>
          </form>

          {summaries[0] && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
              <div className="font-semibold text-slate-900 flex items-center justify-between">
                <span>{summaries[0].headline}</span>
                <span className="font-mono text-slate-500 tabular-nums">
                  ~{summaries[0].durationEstimateSec}s
                </span>
              </div>
              <p className="text-slate-700">{summaries[0].spokenText}</p>
            </div>
          )}

          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {commands.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx('Még nem érkezett okosotthon hangparancs.')}
              </p>
            ) : (
              commands.slice(0, 6).map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 border border-slate-200 rounded-lg text-xs flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-medium text-slate-900">"{c.transcript}"</div>
                    <div className="text-slate-600 font-mono text-[11px]">{c.actionTaken}</div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                    {new Date(c.createdAt).toLocaleTimeString(intlLocale)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* F262, F266, F267, F270: Offline STT, Browser Conversation + LAN/HTTP Guide, Telegram Voice & Action Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Mic className="h-4 w-4 text-slate-600" />
            {tx('Böngészős Beszélgetés-mód & Offline Audio Átírás (F262, F266)')}
          </h3>
          {micGuide && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                {micGuide.microphoneAllowedByBrowserPolicy ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                )}
                <span>{micGuide.reasonHu}</span>
              </div>
              <ul className="space-y-1 text-[11px] text-slate-700 list-disc pl-4">
                {micGuide.workarounds.map((w) => (
                  <li key={w.title}>
                    <span className="font-semibold">{w.title}:</span> {w.steps}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
              <span>{tx('Offline Hangfájl Feltöltése (WAV/OGG/WEBM)')}</span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => void handleAudioUpload(e)}
                className="hidden"
              />
            </label>
            {sttTranscript && <span className="font-mono text-slate-700">{sttTranscript}</span>}
          </div>

          <form onSubmit={handleConversationTurn} className="flex gap-2">
            <input
              type="text"
              value={convInput}
              onChange={(e) => setConvInput(e.target.value)}
              placeholder={tx('Beszélgetés-mód üzenet vagy diktált szöveg...')}
              className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={busy || !convInput.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg disabled:opacity-50"
            >
              <Send className="h-3 w-3" />
              {tx('Küldés')}
            </button>
          </form>

          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {turns.slice(0, 5).map((t) => (
              <div
                key={t.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1"
              >
                <div className="font-medium text-slate-900">
                  {tx('Te:')} {t.userTranscript}
                </div>
                <div className="text-slate-700">
                  {tx('Nova:')} {t.assistantReply}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="h-4 w-4 text-slate-600" />
            {tx('Telegram Hangüzenet Válasz & Művelet-visszajelzés (F267, F270)')}
          </h3>

          <form onSubmit={handleTelegramVoice} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={tgVoiceText}
                onChange={(e) => setTgVoiceText(e.target.value)}
                placeholder={tx('Telegram OGG hangüzenet szövege...')}
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={busy || !tgVoiceText.trim()}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg disabled:opacity-50"
              >
                {tx('OGG Küldés')}
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={tgVoiceDryRun}
                onChange={(e) => setTgVoiceDryRun(e.target.checked)}
              />
              <span>{tx('Dry-run várólista (token nélkül vagy teszteléshez)')}</span>
            </label>
          </form>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-medium text-slate-700">
              {tx('Műveleti hang-visszajelzések (F270)')}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTriggerFeedback('confirm')}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
              >
                {tx('Megerősítés Cue')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTriggerFeedback('complete')}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50"
              >
                {tx('Befejezés Cue')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTriggerFeedback('emergency')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-red-300 text-red-700 bg-red-50 rounded hover:bg-red-100"
              >
                <BellOff className="h-3 w-3" />
                {tx('Vészjelzés (Áttöri a csendes módot)')}
              </button>
            </div>
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {feedbacks.slice(0, 5).map((fb) => (
                <div
                  key={fb.id}
                  className="text-[11px] font-mono text-slate-600 bg-slate-50 px-2.5 py-1 rounded flex justify-between gap-2"
                >
                  <span className="truncate">
                    [{fb.cueKind}] {fb.actionLabel} ({fb.hostSpeakerEngine})
                  </span>
                  <span>{fb.suppressedByQuietMode ? tx('némítva') : tx('aktív')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
