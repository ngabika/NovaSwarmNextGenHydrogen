import React, { useEffect, useState } from 'react';
import {
  Activity,
  Briefcase,
  Car,
  Check,
  Code2,
  Coins,
  Cpu,
  FileText,
  Globe,
  Luggage,
  Pill,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Save,
  Search,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import type { MediaBacklogItem, NovaSwarmState, OperatingModeId } from '../../shared/types';
import type { PhraseKey } from '../locales/phraseKeys';
import { useLocale } from '../locales/translations';
import { KnowledgeOpsLabPanelSection1 } from './KnowledgeOpsLabPanel/KnowledgeOpsLabPanelSection1';
import { KnowledgeOpsLabPanelSection2 } from './KnowledgeOpsLabPanel/KnowledgeOpsLabPanelSection2';

interface Props {
  state?: NovaSwarmState;
  onRefreshState: () => Promise<void>;
}

type SubPanelId = 'modes_timers' | 'knowledge_lab' | 'homelab_net' | 'finance_life';

const OPERATING_MODES: Array<{ id: OperatingModeId; label: PhraseKey; hint: PhraseKey }> = [
  { id: 'normal', label: 'Normál', hint: '15p heartbeat · alapértelmezett' },
  { id: 'focus', label: 'Mély Fókusz', hint: '45p heartbeat · csendes éjszaka' },
  { id: 'travel', label: 'Utazás / Távoli', hint: '30p heartbeat · aktív Telegram' },
  { id: 'emergency', label: 'Vészhelyzeti', hint: '5p heartbeat · azonnali riasztás' },
  { id: 'chill', label: 'Pihenő', hint: '60p heartbeat · kímélő mód' },
];

export const KnowledgeOpsLabPanel: React.FC<Props> = ({ state, onRefreshState }) => {
  const { tx, intlLocale } = useLocale();
  const [tab, setTab] = useState<SubPanelId>('modes_timers');

  // Tab 1: Modes, Natural Automation, Timers, Top 3, Scratchpad
  const [naturalCmd, setNaturalCmd] = useState(() => tx('ha a ram 85% felett akkor tisztítás'));
  const [naturalOut, setNaturalOut] = useState<string | null>(null);
  const [timerExpr, setTimerExpr] = useState(() => tx('10p tészta'));
  const [timerErr, setTimerErr] = useState<string | null>(null);
  const [top3Draft, setTop3Draft] = useState('');
  const [scratchDraft, setScratchDraft] = useState(state?.sharedScratchpad || '');
  const [scratchSaved, setScratchSaved] = useState<string | null>(null);

  useEffect(() => {
    if (typeof state?.sharedScratchpad === 'string') {
      setScratchDraft(state.sharedScratchpad);
    }
  }, [state?.sharedScratchpad]);

  // Tab 2: QR, Diff, Mindmap/Slides, Regex/Cron, CSV, Decisions, Quotes, Shadow, Retro, Scaffold, Changelog
  const [qrInput, setQrInput] = useState('http://novaswarm.local:3000');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [qrResult, setQrResult] = useState<{
    payload: string;
    svg: string;
    version: number;
    modules: number;
  } | null>(null);
  const [diffA, setDiffA] = useState('port=3000\nmode=normal\ncache=off');
  const [diffB, setDiffB] = useState('port=3000\nmode=focus\ncache=on');
  const [diffResult, setDiffResult] = useState<{
    added: number;
    removed: number;
    unchanged: number;
    lines: Array<{ type: 'same' | 'del' | 'add'; text: string }>;
  } | null>(null);
  const [regexKind, setRegexKind] = useState<'regex' | 'cron'>('cron');
  const [regexPattern, setRegexPattern] = useState('*/15 8-18 * * 1-5');
  const [regexText, setRegexText] = useState('IP: 192.168.1.50');
  const [regexOut, setRegexOut] = useState<string | null>(null);
  const [csvRaw, setCsvRaw] = useState(() =>
    tx('nap,fogyasztas_kwh,koltseg_huf\nHetfo,8.4,590\nKedd,9.1,637\nSzerda,7.8,546')
  );
  const [csvStats, setCsvStats] = useState<Array<{
    column: string;
    min: number;
    max: number;
    avg: number;
    sum: number;
  }> | null>(null);
  const [slideTitle, setSlideTitle] = useState(() => tx('NovaSwarm Rendszerbemutató'));
  const [slideBody, setSlideBody] = useState(() =>
    tx(
      '## 1. Architektúra\n- Teljes helyi kontroll\n- Telegram + Web UI\n---\n## 2. Hardver Adaptáció\n- Pi 2GB optimalizálás\n- SSH 1-lépéses költöztető'
    )
  );
  const [slideMsg, setSlideMsg] = useState<string | null>(null);
  const [decTitle, setDecTitle] = useState('');
  const [decChoice, setDecChoice] = useState('');
  const [quoteText, setQuoteText] = useState('');
  const [quoteAuthor, setQuoteAuthor] = useState('');
  const [autonomyInsight, setAutonomyInsight] = useState<string | null>(null);
  const [scaffoldKind, setScaffoldKind] = useState<
    'node-ts' | 'react-vite' | 'python-fastapi' | 'esp32'
  >('node-ts');
  const [scaffoldName, setScaffoldName] = useState('homelab-sensor');
  const [scaffoldFiles, setScaffoldFiles] = useState<Array<{ path: string; content: string }>>([]);

  // Tab 3: Port Scan, UDP Ping, Journal, RAM/ZRAM, SQLite, npm audit, Webhook Replay, Drop Tokens, Migration Dry-Run
  const [scanHost, setScanHost] = useState('127.0.0.1');
  const [scanBusy, setScanBusy] = useState(false);
  const [sysDiagOut, setSysDiagOut] = useState<string | null>(null);
  const [dropFileName, setDropFileName] = useState('');
  const [dropLinkOut, setDropLinkOut] = useState<string | null>(null);
  const [replayMsg, setReplayMsg] = useState<string | null>(null);

  // Tab 4: Rates, Fixed Expenses, Savings, Fuel, Meds, Trips, Lent, Media Backlog, Official Letter
  const [rateMsg, setRateMsg] = useState<string | null>(null);
  const [fixName, setFixName] = useState('');
  const [fixAmount, setFixAmount] = useState('');
  const [savTitle, setSavTitle] = useState('');
  const [savTarget, setSavTarget] = useState('');
  const [fuelKm, setFuelKm] = useState('520');
  const [fuelLiters, setFuelLiters] = useState('34.5');
  const [fuelCost, setFuelCost] = useState('21500');
  const [medName, setMedName] = useState('');
  const [medDose, setMedDose] = useState('1000 IU');
  const [medTime] = useState('08:00');
  const [tripDest, setTripDest] = useState('');
  const [tripStart] = useState(new Date().toISOString().slice(0, 10));
  const [tripEnd] = useState(new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10));
  const [lentItemName, setLentItemName] = useState('');
  const [lentPerson, setLentPerson] = useState('');
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaKind, setMediaKind] = useState<MediaBacklogItem['kind']>('book');
  const [letterKind, setLetterKind] = useState<
    'felmondas' | 'reklamacio' | 'kerelem' | 'meghatalmazas'
  >('reklamacio');
  const [letterRecipient, setLetterRecipient] = useState('');
  const [letterSubject, setLetterSubject] = useState('');
  const [letterPoints, setLetterPoints] = useState('');
  const [letterResult, setLetterResult] = useState<string | null>(null);

  const activeMode = state?.settings.operatingMode || 'normal';
  const timers = state?.countdownTimers || [];
  const top3 = state?.dailyTop3;
  const portScans = state?.lanPortScans || [];
  const webhookHistory = state?.webhookHistory || [];
  const dropTokens = state?.dropShareTokens || [];
  const rates = state?.currencyRates;
  const fixedExpenses = state?.fixedExpenses || [];
  const fixedTotal = fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
  const fixedPaid = fixedExpenses
    .filter((f) => f.paidThisMonth)
    .reduce((acc, f) => acc + f.amount, 0);
  const fixedRemaining = Math.max(0, fixedTotal - fixedPaid);
  const todayStr = new Date().toISOString().slice(0, 10);

  const handleSetMode = async (mode: OperatingModeId) => {
    await fetch('/api/v7/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    await onRefreshState();
  };

  const handleNaturalParse = async (e: React.FormEvent) => {
    e.preventDefault();
    setNaturalOut(null);
    const res = await fetch('/api/v7/natural-parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: naturalCmd }),
    });
    const data = (await res.json()) as { ok?: boolean; summary?: string; error?: string };
    setNaturalOut(data.ok ? data.summary || tx('Kész.') : tx('Hiba: {0}', data.error || ''));
    await onRefreshState();
  };

  const handleCreateTimer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTimerErr(null);
    const res = await fetch('/api/v7/timers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expr: timerExpr }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!data.ok) {
      setTimerErr(data.error || tx('Hiba az időzítő indításakor.'));
      return;
    }
    setTimerExpr('');
    await onRefreshState();
  };

  const handleSaveScratch = async () => {
    setScratchSaved(null);
    const res = await fetch('/api/v7/scratchpad', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: scratchDraft }),
    });
    if (res.ok) {
      setScratchSaved(tx('Szinkronizálva'));
      await onRefreshState();
    }
  };

  const handleGenerateQr = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v7/qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        payload: qrInput,
        wifiSsid: wifiSsid.trim() || undefined,
        wifiPassword: wifiPass || undefined,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      payload?: string;
      svg?: string;
      version?: number;
      modules?: number;
    };
    if (data.ok && data.svg) {
      setQrResult({
        payload: data.payload || '',
        svg: data.svg,
        version: data.version || 1,
        modules: data.modules || 21,
      });
    }
  };

  const activeModeLabel = tx(OPERATING_MODES.find((m) => m.id === activeMode)?.label || 'Normál');

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {tx('Univerzális OS, Tudás Labor & Személyes Élet-központ')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              'Üzemmód: {0} · Aktív időzítők: {1} · Árfolyam: {2}',
              activeModeLabel,
              timers.filter((t) => !t.completed).length,
              rates?.rates?.HUF ? `${rates.rates.HUF.toFixed(1)} HUF/EUR` : tx('nincs lekérve')
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'modes_timers', label: 'Módok, Jegyzet & Időzítők' },
              { id: 'knowledge_lab', label: 'Tudás & AI Labor' },
              { id: 'homelab_net', label: 'Homelab, IoT & Hálózat' },
              { id: 'finance_life', label: 'Pénzügy & Élet-OS' },
            ] as Array<{ id: SubPanelId; label: PhraseKey }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tx(item.label)}
            </button>
          ))}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: MODES, NATURAL PARSER, TIMERS, TOP 3, SHARED SCRATCHPAD      */}
      {/* =================================================================== */}
      {tab === 'modes_timers' && (
        <div className="space-y-6">
          {/* Operating Modes */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Activity className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Intelligens Üzemmód Profilok')}
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {tx('Aktív: {0}', activeModeLabel)}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {OPERATING_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void handleSetMode(m.id)}
                  className={`p-3 rounded-lg border text-start transition-colors ${
                    activeMode === m.id
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold whitespace-nowrap">{tx(m.label)}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      activeMode === m.id ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500'
                    }`}
                  >
                    {tx(m.hint)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Natural Automation Parser + Timers */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Magyar Természetes Szabály & Időzítő (/ha)')}
              </h3>
              <form onSubmit={handleNaturalParse} className="flex gap-2">
                <label htmlFor="b7-nat-cmd" className="sr-only">
                  {tx('Magyar automatizálási utasítás')}
                </label>
                <input
                  id="b7-nat-cmd"
                  type="text"
                  value={naturalCmd}
                  onChange={(e) => setNaturalCmd(e.target.value)}
                  placeholder={tx('pl. "ha a hőmérséklet 75 fok felett akkor telegram riasztás"')}
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                >
                  {tx('Értelmezés')}
                </button>
              </form>
              {naturalOut && (
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs font-mono">
                  {naturalOut}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Timer className="h-3.5 w-3.5" />
                    {tx('Párhuzamos Visszaszámlálók ({0})', timers.length)}
                  </span>
                </div>
                <form onSubmit={handleCreateTimer} className="flex gap-2">
                  <label htmlFor="b7-timer-expr" className="sr-only">
                    {tx('Időzítő kifejezés')}
                  </label>
                  <input
                    id="b7-timer-expr"
                    type="text"
                    value={timerExpr}
                    onChange={(e) => setTimerExpr(e.target.value)}
                    placeholder={tx('pl. 10p tészta vagy 45mp tea')}
                    className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tx('Indítás')}
                  </button>
                </form>
                {timerErr && <div className="text-xs text-red-700">{timerErr}</div>}
                {timers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx('Nincs aktív visszaszámláló. Indíts egyet a fenti mezőből.')}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {timers.map((tm) => (
                      <div
                        key={tm.id}
                        className="flex items-center justify-between gap-2 p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {tm.label}
                          </span>
                          <span className="text-slate-500 ms-2 font-mono tabular-nums">
                            · {tm.durationSec}s ·{' '}
                            {tm.completed
                              ? tx('Lejárt')
                              : new Date(tm.endsAt).toLocaleTimeString(intlLocale)}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={tx('Törlés: {0}', tm.label)}
                          onClick={async () => {
                            await fetch(`/api/v7/timers/${tm.id}`, { method: 'DELETE' });
                            await onRefreshState();
                          }}
                          className="text-slate-400 hover:text-red-600 p-1 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Daily Top 3 + Shared Scratchpad */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Check className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Napi Top 3 Fókusz Feladat')}
                </h3>
                <div className="flex gap-2">
                  <label htmlFor="b7-top3-input" className="sr-only">
                    {tx('Napi Top 3 feladat vesszővel elválasztva')}
                  </label>
                  <input
                    id="b7-top3-input"
                    type="text"
                    value={top3Draft}
                    onChange={(e) => setTop3Draft(e.target.value)}
                    placeholder={tx('3 fő cél vesszővel elválasztva...')}
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const items = top3Draft
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .slice(0, 3);
                      if (items.length === 0) return;
                      await fetch('/api/v7/top3', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ items }),
                      });
                      setTop3Draft('');
                      await onRefreshState();
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {tx('Mentés')}
                  </button>
                </div>
                {top3 && top3.items.length > 0 ? (
                  <div className="space-y-1.5">
                    {top3.items.map((it) => (
                      <label
                        key={it.id}
                        className="flex items-center gap-2 p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={it.done}
                          onChange={async () => {
                            await fetch(`/api/v7/top3/${it.id}/toggle`, { method: 'POST' });
                            await onRefreshState();
                          }}
                        />
                        <span
                          className={
                            it.done
                              ? 'line-through text-slate-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }
                        >
                          {it.text}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    {tx('Még nincs beállítva a mai Top 3 fókusz lista.')}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="b7-shared-scratch"
                    className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {tx('LAN Eszközközi Szinkron Jegyzet (Shared Scratchpad)')}
                  </label>
                  <div className="flex items-center gap-2">
                    {scratchSaved && (
                      <span className="text-[11px] text-emerald-700 font-mono">{scratchSaved}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveScratch()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Save className="h-3 w-3" />
                      {tx('Szinkron')}
                    </button>
                  </div>
                </div>
                <textarea
                  id="b7-shared-scratch"
                  rows={4}
                  value={scratchDraft}
                  onChange={(e) => setScratchDraft(e.target.value)}
                  placeholder={tx(
                    'Másold ide bármelyik LAN eszközről a megosztani kívánt vázlatot vagy parancsot...'
                  )}
                  className="w-full p-2.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: KNOWLEDGE & AI LAB (QR, Diff, Regex/Cron, CSV, Slides, Log)   */}
      {/* =================================================================== */}
      <KnowledgeOpsLabPanelSection1
        ctx={{
          autonomyInsight,
          csvRaw,
          csvStats,
          decChoice,
          decTitle,
          diffA,
          diffB,
          diffResult,
          handleGenerateQr,
          onRefreshState,
          qrInput,
          qrResult,
          quoteAuthor,
          quoteText,
          regexKind,
          regexOut,
          regexPattern,
          regexText,
          scaffoldFiles,
          scaffoldKind,
          scaffoldName,
          setAutonomyInsight,
          setCsvRaw,
          setCsvStats,
          setDecChoice,
          setDecTitle,
          setDiffA,
          setDiffB,
          setDiffResult,
          setQrInput,
          setQuoteAuthor,
          setQuoteText,
          setRegexKind,
          setRegexOut,
          setRegexPattern,
          setRegexText,
          setScaffoldFiles,
          setScaffoldKind,
          setScaffoldName,
          setSlideBody,
          setSlideMsg,
          setSlideTitle,
          setWifiPass,
          setWifiSsid,
          slideBody,
          slideMsg,
          slideTitle,
          state,
          tab,
          tx,
          wifiPass,
          wifiSsid,
        }}
      />

      {/* =================================================================== */}
      {/* TAB 3: HOMELAB, IOT & NETWORK                                       */}
      {/* =================================================================== */}
      {tab === 'homelab_net' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LAN Port Scanner + UDP Discovery */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Globe className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('LAN Port-Térképező & UDP Peer Discovery')}
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/net/udp-ping', { method: 'POST' });
                    const d = await r.json();
                    setSysDiagOut(
                      `${d.note}\n${tx('Helyi IP-k:')} ${(d.localInterfaces || []).join(', ') || 'localhost'}\n${tx('Ismert csomópontok: {0} db', (d.knownPeers || []).length)}`
                    );
                  }}
                  className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  UDP LAN Ping
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setScanBusy(true);
                  try {
                    await fetch('/api/v7/net/port-scan', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ host: scanHost }),
                    });
                    await onRefreshState();
                  } finally {
                    setScanBusy(false);
                  }
                }}
                className="flex gap-2"
              >
                <label htmlFor="b7-scan-host" className="sr-only">
                  {tx('Cél IP-cím portvizsgálathoz')}
                </label>
                <input
                  id="b7-scan-host"
                  type="text"
                  value={scanHost}
                  onChange={(e) => setScanHost(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                />
                <button
                  type="submit"
                  disabled={scanBusy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {scanBusy ? tx('Vizsgálat...') : tx('Port Scan')}
                </button>
              </form>
              {portScans.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx('Még nem futott portvizsgálat. Teszteld a 127.0.0.1 vagy router IP-címet.')}
                </p>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {portScans.slice(0, 5).map((ps) => (
                    <div
                      key={ps.id}
                      className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs"
                    >
                      <div className="flex justify-between font-mono text-[11px] text-slate-500 mb-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {ps.host}
                        </span>
                        <span className="tabular-nums">
                          {new Date(ps.scannedAt).toLocaleTimeString(intlLocale)}
                        </span>
                      </div>
                      <div className="font-mono text-slate-700 dark:text-slate-300">
                        {ps.openPorts.length > 0
                          ? ps.openPorts
                              .map((p) => `${p.port} (${p.service} · ${p.latencyMs}ms)`)
                              .join(' · ')
                          : tx('Nincs nyitott alap port.')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Deep System Diagnostics: Journal, RAM/ZRAM, SQLite, npm audit, Migration Dry-Run */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Cpu className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                {tx('Mélységi Gazdagép & Költöztetés Diagnosztika')}
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/system/journal-anomalies');
                    const d = await r.json();
                    setSysDiagOut(
                      `${tx('Forrás:')} ${d.source} (${d.linesInspected} ${tx('sor')})\nOOM: ${d.counts?.oom} · Error: ${d.counts?.error} · Failed: ${d.counts?.failed}\n${(d.samples || []).slice(0, 5).join('\n')}`
                    );
                  }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {tx('Journalctl Anomália')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/system/memory-diag');
                    const d = await r.json();
                    setSysDiagOut(
                      `RSS: ${d.processRssMb} MB | Heap: ${d.heapUsedMb}/${d.heapTotalMb} MB\nSwappiness: ${d.swappiness ?? 'N/A'}\nZRAM/Swap:\n${d.zramSummary}`
                    );
                  }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  RAM / ZRAM
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/system/sqlite-check', { method: 'POST' });
                    const d = await r.json();
                    setSysDiagOut(
                      `SQLite PRAGMA quick_check: ${d.quickCheck} (${d.ok ? tx('ÉP') : tx('FIGYELEM')})`
                    );
                  }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  SQLite Quick Check
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/system/npm-audit');
                    const d = await r.json();
                    setSysDiagOut(`npm audit: ${d.summary}`);
                  }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  npm Audit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/migrate/dry-run', { method: 'POST' });
                    const d = await r.json();
                    setSysDiagOut(
                      tx(
                        'Költöztető Szimuláció (Dry-Run): {0} fájl · becsült átviteli méret: {1} MB',
                        d.fileCount,
                        d.totalMb
                      )
                    );
                  }}
                  className="px-2.5 py-1.5 text-xs bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded font-medium whitespace-nowrap"
                >
                  {tx('Költöztető Dry-Run')}
                </button>
              </div>
              <pre className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono whitespace-pre-wrap min-h-[100px] max-h-48 overflow-y-auto">
                {sysDiagOut || tx('Válassz egy diagnosztikai ellenőrzést a fenti gombok közül.')}
              </pre>
            </div>
          </div>

          {/* Webhook Replay & LAN Drop Expiring Share Tokens */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Repeat className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  {tx('Webhook Replay Napló ({0})', webhookHistory.length)}
                </h3>
                {replayMsg && (
                  <span className="text-xs font-mono text-emerald-700">{replayMsg}</span>
                )}
              </div>
              {webhookHistory.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tx(
                    'Még nem érkezett webhook kérés (/hooks/:slug). Minden bejövő payload visszajátszható lesz itt.'
                  )}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {webhookHistory.slice(0, 10).map((wh) => (
                    <div
                      key={wh.id}
                      className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 truncate font-mono">
                        <span className="font-semibold">/hooks/{wh.slug}</span>
                        <span className="text-slate-500 ms-2">
                          · {wh.replayCount}x {tx('újrajátszás')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch(`/api/v7/webhooks/${wh.id}/replay`, {
                            method: 'POST',
                          });
                          const d = await r.json();
                          setReplayMsg(d.ok ? tx('Újrajátszva') : d.error);
                          await onRefreshState();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3 w-3" />
                        Replay
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Lejáró LAN Drop Letöltési Token (/drop/:token)')}
              </h3>
              <div className="flex gap-2">
                <label htmlFor="b7-drop-file" className="sr-only">
                  {tx('LAN Drop fájlnév')}
                </label>
                <input
                  id="b7-drop-file"
                  type="text"
                  value={dropFileName}
                  onChange={(e) => setDropFileName(e.target.value)}
                  placeholder={tx('Fájlnév a lan-drop/ mappából...')}
                  className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/v7/drop-tokens', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        fileName: dropFileName,
                        ttlMinutes: 60,
                        maxDownloads: 5,
                      }),
                    });
                    const d = await r.json();
                    setDropLinkOut(
                      d.ok
                        ? tx('Megosztási link: {0}', d.downloadPath)
                        : `${tx('Hiba:')} ${d.error}`
                    );
                    await onRefreshState();
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded whitespace-nowrap shrink-0"
                >
                  {tx('Link generálása')}
                </button>
              </div>
              {dropLinkOut && (
                <div className="text-xs font-mono text-slate-700 dark:text-slate-300">
                  {dropLinkOut}
                </div>
              )}
              {dropTokens.length > 0 && (
                <div className="space-y-1 text-[11px] font-mono">
                  {dropTokens.slice(0, 5).map((t) => (
                    <div
                      key={t.token}
                      className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded flex justify-between"
                    >
                      <span>
                        /drop/{t.token} ({t.fileName})
                      </span>
                      <span className="tabular-nums">
                        {t.downloads}/{t.maxDownloads}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: FINANCE, HEALTH, TRIPS, FUEL & OFFICIAL LETTERS               */}
      {/* =================================================================== */}
      <KnowledgeOpsLabPanelSection2
        ctx={{
          fixAmount,
          fixName,
          fixedExpenses,
          fixedPaid,
          fixedRemaining,
          fixedTotal,
          fuelCost,
          fuelKm,
          fuelLiters,
          intlLocale,
          lentItemName,
          lentPerson,
          letterKind,
          letterPoints,
          letterRecipient,
          letterResult,
          letterSubject,
          medDose,
          medName,
          medTime,
          mediaKind,
          mediaTitle,
          onRefreshState,
          rateMsg,
          rates,
          savTarget,
          savTitle,
          setFixAmount,
          setFixName,
          setFuelCost,
          setFuelKm,
          setFuelLiters,
          setLentItemName,
          setLentPerson,
          setLetterKind,
          setLetterPoints,
          setLetterRecipient,
          setLetterResult,
          setLetterSubject,
          setMedDose,
          setMedName,
          setMediaKind,
          setMediaTitle,
          setRateMsg,
          setSavTarget,
          setSavTitle,
          setTripDest,
          state,
          tab,
          todayStr,
          tripDest,
          tripEnd,
          tripStart,
          tx,
        }}
      />
    </div>
  );
};
