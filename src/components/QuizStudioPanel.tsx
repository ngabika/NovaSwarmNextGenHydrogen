import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  Gift,
  Pause,
  Play,
  Radio,
  RefreshCw,
  ShieldBan,
  SkipForward,
  Square,
  Trash2,
  Tv,
  Volume2,
} from 'lucide-react';
import type { QuizAdminStatus, QuizOverlayQuality, QuizStudioConfig } from '../../shared/types';

interface Props {
  onRefreshState: () => Promise<void>;
}

interface DoctorReport {
  ok: boolean;
  hostRamTotalMb: number;
  lowRamPiWarning: boolean;
  tempCelsius: number | null;
  binaries: Record<string, boolean>;
  recommendedEncoder: string;
  recommendations: string[];
}

export const QuizStudioPanel: React.FC<Props> = ({ onRefreshState }) => {
  const [status, setStatus] = useState<QuizAdminStatus | null>(null);
  const [mode, setMode] = useState<'simple' | 'advanced'>('simple');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [doctor, setDoctor] = useState<DoctorReport | null>(null);

  // Editable form states
  const [username, setUsername] = useState('');
  const [demoMode, setDemoMode] = useState(true);
  const [promptDraft, setPromptDraft] = useState('');
  const [rtmpUrl, setRtmpUrl] = useState('');
  const [streamKey, setStreamKey] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [banInput, setBanInput] = useState('');
  const [forgetInput, setForgetInput] = useState('');
  const [manualQText, setManualQText] = useState('');
  const [manualQAnswer, setManualQAnswer] = useState('Igaz');
  const [manualQTopic, setManualQTopic] = useState('Földrajz');

  const fetchStatus = useCallback(async () => {
    try {
      const r = await fetch('/api/quiz/status');
      const d = (await r.json()) as { ok: boolean; status: QuizAdminStatus };
      if (d.ok && d.status) {
        setStatus(d.status);
        setUsername((prev) => prev || d.status.config.tiktokUsername || '');
        setDemoMode(d.status.config.demoMode);
        setPromptDraft((prev) => prev || d.status.config.promptTemplate || '');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
    const id = setInterval(() => void fetchStatus(), 4000);
    return () => clearInterval(id);
  }, [fetchStatus]);

  const callJson = async (url: string, body?: Record<string, unknown>, method = 'POST') => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const d = (await r.json()) as { ok?: boolean; error?: string; warning?: string; status?: QuizAdminStatus; report?: DoctorReport };
      if (!r.ok || d.ok === false) {
        setErr(d.warning || d.error || 'Hiba történt.');
        return null;
      }
      if (d.status) setStatus(d.status);
      else await fetchStatus();
      return d;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const toggleEnabled = async (next: boolean) => {
    const out = await callJson('/api/quiz/enable', { enabled: next });
    if (out) {
      setMsg(next ? 'Kvíz Stúdió modul bekapcsolva.' : 'Kvíz Stúdió modul kikapcsolva.');
      await onRefreshState();
    }
  };

  const updateConfigPatch = async (patch: Partial<QuizStudioConfig>, successMsg: string) => {
    const out = await callJson('/api/quiz/config', patch as Record<string, unknown>);
    if (out) setMsg(successMsg);
  };

  const overlayUrl =
    status?.config.overlayToken
      ? `${window.location.origin}/quiz-overlay?token=${status.config.overlayToken}`
      : '';

  if (!status) {
    return <div className="p-6 text-xs text-slate-500">Kvíz Stúdió betöltése…</div>;
  }

  const running = status.phase !== 'IDLE';

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-slate-900 text-sky-400 flex items-center justify-center shrink-0">
            <Tv className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">Kvíz Stúdió (TikTok Live)</h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                {status.phase}
              </span>
              {status.isDemo && running && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                  DEMO
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Interaktív 9:16 TikTok Live kvíz, központi LLM routerrel, Power-up ajándékokkal és izolált streamerrel.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex border border-slate-200 rounded-lg overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setMode('simple')}
              className={`px-3 py-1.5 font-medium ${mode === 'simple' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              Egyszerű
            </button>
            <button
              type="button"
              onClick={() => setMode('advanced')}
              className={`px-3 py-1.5 font-medium ${mode === 'advanced' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              Haladó
            </button>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleEnabled(!status.enabled)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              status.enabled
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-900 text-white'
            }`}
          >
            {status.enabled ? 'Modul: BE' : 'Modul bekapcsolása'}
          </button>
        </div>
      </div>

      {/* Resource estimate banner when disabled or low RAM */}
      {(!status.enabled || status.resourceEstimate.lowRamPiWarning) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Erőforrás-becslés:</strong> alap modul ~{status.resourceEstimate.moduleRamMb} MB RAM /{' '}
            {status.resourceEstimate.moduleCpuPct}% CPU / {status.resourceEstimate.moduleDiskMb} MB tárhely.
            Headless RTMP streamer esetén +{status.resourceEstimate.streamerExtraRamMb} MB RAM (ajánlott: ≥4 GB RAM; jelenlegi:{' '}
            {status.resourceEstimate.hostRamTotalMb} MB).
            {status.resourceEstimate.lowRamPiWarning && ' Alacsony RAM (≤2 GB Pi) észlelve — válaszd a Lite overlay és 720×1280 profilt.'}
          </div>
        </div>
      )}

      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg p-2.5">{msg}</div>}
      {err && <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg p-2.5">{err}</div>}

      {/* Simple Mode Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Vezérlő</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-slate-600 block">
              TikTok felhasználónév (@ nélkül)
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="pl. novaswarm_quiz"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="text-xs text-slate-600 block">
              Power-up preset
              <select
                value={status.config.powerUpPreset}
                onChange={(e) =>
                  void updateConfigPatch(
                    { powerUpPreset: e.target.value as QuizStudioConfig['powerUpPreset'] },
                    'Power-up preset frissítve.'
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="balanced">Kiegyensúlyozott (2×, 3×, 50:50, Bomba)</option>
                <option value="turbo">Turbó (2 perces 2×, 6 kérdéses 3×)</option>
                <option value="chill">Nyugodt (csak 2× és 50:50)</option>
              </select>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => setDemoMode(e.target.checked)}
              className="rounded border-slate-300"
            />
            Demo / szimulációs mód (éles TikTok kapcsolat nélkül is fut)
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            {!running ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void callJson('/api/quiz/start', { username, demoMode }).then((d) => d && setMsg('Kvíz elindítva!'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                <Play className="h-3.5 w-3.5" /> Indítás
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void callJson('/api/quiz/stop', {}).then((d) => d && setMsg('Kvíz leállítva.'))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                >
                  <Square className="h-3.5 w-3.5" /> Leállítás
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void callJson('/api/quiz/pause', {})}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                >
                  <Pause className="h-3.5 w-3.5" /> {status.phase === 'PAUSED' ? 'Folytatás' : 'Szünet'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void callJson('/api/quiz/skip', {})}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                >
                  <SkipForward className="h-3.5 w-3.5" /> Kérdés ugrás
                </button>
              </>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void callJson('/api/quiz/demo/simulate', { kind: 'chat', username: 'teszt_anna', comment: 'A' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
            >
              Szim. válasz (A)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void callJson('/api/quiz/demo/simulate', { kind: 'gift', username: 'teszt_bence', giftName: 'Rose', giftId: '5655', coins: 1 })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800"
            >
              <Gift className="h-3.5 w-3.5" /> Szim. Rózsa (2×)
            </button>
          </div>
        </div>

        {/* Live status & Overlay URL */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Élő állapot és Overlay</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-slate-50 rounded-lg p-2">
              <div className="text-slate-500">Téma</div>
              <div className="font-semibold text-slate-900 truncate">{status.currentTopic}</div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2">
              <div className="text-slate-500">Kérdés</div>
              <div className="font-semibold text-slate-900">
                {status.overlay.question ? status.questionIndex + 1 : 0} / {status.questionsPerRound}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2">
              <div className="text-slate-500">Nézők</div>
              <div className="font-semibold text-slate-900">{status.viewerCount}</div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2">
              <div className="text-slate-500">Szorzó</div>
              <div className="font-semibold text-amber-600">{status.overlay.activeMultiplier}×</div>
            </div>
          </div>

          <div className="text-xs text-slate-600 space-y-1">
            <div className="flex items-center justify-between">
              <span>Overlay URL (csak olvasható tokennel):</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(overlayUrl);
                    setMsg('Overlay URL vágólapra másolva.');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                >
                  <Copy className="h-3 w-3" /> Másol
                </button>
                <a
                  href={overlayUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3 w-3" /> Megnyit
                </a>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void callJson('/api/quiz/overlay-token/regenerate', {}).then((d) => d && setMsg('Overlay token újragenerálva.'))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3 w-3" /> Új token
                </button>
              </div>
            </div>
            <div className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 truncate">
              {overlayUrl}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs pt-1">
            <div className="border border-slate-100 rounded-lg p-2">
              <div className="text-slate-500 font-medium">Valódi statisztika</div>
              <div className="text-slate-800">{status.realStats.players} játékos · {status.realStats.totalCoins} érme · {status.realStats.rounds} kör</div>
            </div>
            <div className="border border-amber-100 bg-amber-50/40 rounded-lg p-2">
              <div className="text-amber-700 font-medium">Demo statisztika</div>
              <div className="text-amber-900">{status.demoStats.players} játékos · {status.demoStats.totalCoins} érme · {status.demoStats.rounds} kör</div>
            </div>
          </div>
        </div>
      </div>

      {/* Advanced Mode Sections */}
      {mode === 'advanced' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Prompt & AI Router */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">AI Kérdésgenerátor (Központi Router)</h3>
                <span className="text-[11px] text-slate-500">
                  Forrás: {status.routerStatus.lastSource || 'helyi bank'} · {status.localBankCount} helyi kérdés
                </span>
              </div>
              <textarea
                rows={5}
                value={promptDraft}
                onChange={(e) => setPromptDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">A külső TikTok chat soha nem kerül be utasításként a promptba.</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateConfigPatch({ promptTemplate: promptDraft }, 'Prompt sablon mentve.')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                >
                  Sablon mentése
                </button>
              </div>
            </div>

            {/* Overlay Quality, Audio & RTMP Streamer */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Radio className="h-4 w-4 text-sky-600" /> Overlay, TTS és Headless RTMP Streamer
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="text-slate-600">
                  Overlay minőség
                  <select
                    value={status.config.overlayQuality}
                    onChange={(e) =>
                      void updateConfigPatch({ overlayQuality: e.target.value as QuizOverlayQuality }, 'Overlay minőség mentve.')
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value="lite">Lite (Pi alapértelmezett)</option>
                    <option value="normal">Normal</option>
                    <option value="premium">Premium</option>
                  </select>
                </label>
                <label className="text-slate-600">
                  Felbontás
                  <select
                    value={status.config.overlayResolution}
                    onChange={(e) =>
                      void updateConfigPatch(
                        { overlayResolution: e.target.value as '1080x1920' | '720x1280' },
                        'Felbontás frissítve.'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value="1080x1920">1080×1920 (9:16)</option>
                    <option value="720x1280">720×1280 (Pi könnyített)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={rtmpUrl}
                  onChange={(e) => setRtmpUrl(e.target.value)}
                  placeholder="rtmps://push-rtmp.tiktok.com/..."
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <input
                  type="password"
                  value={streamKey}
                  onChange={(e) => setStreamKey(e.target.value)}
                  placeholder={status.config.rtmpKeyMasked ? `Mentve: ${status.config.rtmpKeyMasked}` : 'Stream kulcs (Vault)'}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void callJson('/api/quiz/rtmp/secrets', { rtmpUrl, streamKey }).then((d) => {
                    if (d) { setStreamKey(''); setMsg('RTMP kulcs titkosítva mentve a Vault-ba.'); }
                  })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-medium"
                >
                  Kulcs mentése
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void callJson('/api/quiz/streamer/doctor', undefined, 'GET').then((d) => d?.report && setDoctor(d.report))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-medium"
                >
                  Doctor ellenőrzés
                </button>
                {!status.streamer.running ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void callJson('/api/quiz/streamer/start', { simulate: true, confirmLowRam: true }).then((d) => d && setMsg('Szimulált streamer elindítva.'))}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white font-medium"
                  >
                    Stream indít (szim.)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void callJson('/api/quiz/streamer/stop', {}).then((d) => d && setMsg('Streamer leállítva.'))}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-medium"
                  >
                    Stream stop
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void callJson('/api/quiz/tts/test', { text: 'Üdvözlünk a Kvíz Stúdióban!' }).then((d) => d && setMsg('TTS teszt lefutott.'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300"
                >
                  <Volume2 className="h-3.5 w-3.5" /> TTS teszt
                </button>
              </div>

              {doctor && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-[11px] text-slate-700">
                  <div>Doctor: <strong>{doctor.ok ? 'OK' : 'Hiányzó függőség'}</strong> · RAM: {doctor.hostRamTotalMb} MB · Enkóder: {doctor.recommendedEncoder}</div>
                  {doctor.recommendations.map((rec, i) => <div key={i}>• {rec}</div>)}
                </div>
              )}
            </div>
          </div>

          {/* Topics, Manual Question, Moderation & Privacy */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Témák & Kényszerítés</h3>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="Új téma neve…"
                  className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newTopic.trim()) return;
                    const next = [...status.config.topics, { id: `t-${Date.now()}`, name: newTopic.trim(), enabled: true }];
                    setNewTopic('');
                    void updateConfigPatch({ topics: next }, 'Téma hozzáadva.');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs"
                >
                  +
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {status.config.topics.map((t) => (
                  <div key={t.id} className="flex items-center justify-between text-xs bg-slate-50 rounded px-2 py-1">
                    <span className="truncate">{t.name}</span>
                    <button
                      type="button"
                      onClick={() => void callJson('/api/quiz/force-topic', { topic: t.name }).then((d) => d && setMsg(`Következő téma: ${t.name}`))}
                      className="text-[11px] text-sky-700 hover:underline shrink-0"
                    >
                      Következő
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Kézi kérdés felvétele</h3>
              <input
                type="text"
                value={manualQTopic}
                onChange={(e) => setManualQTopic(e.target.value)}
                placeholder="Téma"
                className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
              <input
                type="text"
                value={manualQText}
                onChange={(e) => setManualQText(e.target.value)}
                placeholder="Állítás / kérdés (Igaz/Hamis)…"
                className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
              <div className="flex gap-2">
                <select
                  value={manualQAnswer}
                  onChange={(e) => setManualQAnswer(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                >
                  <option value="Igaz">Igaz</option>
                  <option value="Hamis">Hamis</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!manualQText.trim()) return;
                    void callJson('/api/quiz/questions', {
                      topic: manualQTopic,
                      type: 'true_false',
                      text: manualQText,
                      options: ['Igaz', 'Hamis'],
                      correctAnswer: manualQAnswer,
                    }).then((d) => {
                      if (d) { setManualQText(''); setMsg('Kérdés mentve a helyi bankba.'); }
                    });
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs"
                >
                  Mentés
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldBan className="h-4 w-4 text-rose-600" /> Moderáció & Adatvédelem
              </h3>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={banInput}
                  onChange={(e) => setBanInput(e.target.value)}
                  placeholder="Tiltandó felhasználó…"
                  className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!banInput.trim()) return;
                    void callJson('/api/quiz/moderation/ban', { user: banInput, banned: true }).then((d) => {
                      if (d) { setBanInput(''); setMsg('Felhasználó tiltva.'); }
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs"
                >
                  Tiltás
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={forgetInput}
                  onChange={(e) => setForgetInput(e.target.value)}
                  placeholder="Elfelejtendő (GDPR)…"
                  className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!forgetInput.trim()) return;
                    void callJson('/api/quiz/privacy/forget', { user: forgetInput }).then((d) => {
                      if (d) { setForgetInput(''); setMsg('Felhasználói adat törölve.'); }
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-xs"
                >
                  <Trash2 className="h-3 w-3" /> Törlés
                </button>
              </div>
              <div className="text-[11px] text-slate-500">
                Megőrzési idő: {status.config.retentionDays} nap · Tiltva: {status.bannedUsers.length} fő
              </div>
            </div>
          </div>

          {/* Event log */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Eseménynapló</h3>
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 text-xs">
              {status.recentEvents.length === 0 ? (
                <div className="text-slate-400 py-2">Még nincs rögzített esemény.</div>
              ) : (
                status.recentEvents.map((ev) => (
                  <div key={ev.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="truncate">
                      <span className="font-mono text-[10px] text-slate-400 mr-2">[{ev.category}]</span>
                      <span className={ev.level === 'error' ? 'text-rose-700' : ev.level === 'warn' ? 'text-amber-700' : 'text-slate-700'}>
                        {ev.message}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">{ev.isDemo ? 'DEMO' : 'LIVE'}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
