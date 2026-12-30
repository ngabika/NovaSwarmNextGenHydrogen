import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "./lib/api";
import type { Me, Settings } from "./lib/api";
import { LANGS, LANG_META, isLang, safeStorage, useI18n } from "./lib/i18n";
import type { Lang } from "./lib/i18n";
import { speak, stopSpeaking, ttsSupported } from "./lib/tts";
import { useErrorText } from "./lib/ui";
import SettingsPanel from "./components/SettingsPanel";
import OverviewPanel from "./components/OverviewPanel";
import WizardPanel from "./components/WizardPanel";
import DocsPanel from "./components/DocsPanel";
import BrowserPanel from "./components/BrowserPanel";
import FilesPanel from "./components/FilesPanel";
import SkillsPanel from "./components/SkillsPanel";
import McpPanel from "./components/McpPanel";
import GrowthPanel from "./components/GrowthPanel";

// xterm.js csak a terminál fülön töltődik be (külön chunk).
const TerminalPanel = lazy(() => import("./components/TerminalPanel"));

const PROVIDERS = ["bedrock", "gemini", "auto", "openai", "anthropic", "openrouter", "ollama"];
type Tab =
  | "chat"
  | "overview"
  | "browser"
  | "files"
  | "skills"
  | "mcp"
  | "growth"
  | "settings"
  | "wizard"
  | "terminal"
  | "docs";
interface Msg {
  id: number;
  who: "me" | "bot";
  text: string;
  channel?: string;
  ts?: string;
  thread?: string;
  ext?: string | null;
  pending?: boolean;
}
interface HistoryResp {
  thread: string;
  activeThread: string;
  total: number;
  threads: Array<{ thread: string; n: number; last: string }>;
  messages: Array<{
    id: number;
    ts: string;
    channel: string;
    role: string;
    text: string;
    thread: string;
    ext?: string | null;
  }>;
}
const toMsg = (m: HistoryResp["messages"][number]): Msg => ({
  id: m.id,
  who: m.role === "user" ? "me" : "bot",
  text: m.text,
  channel: m.channel,
  ts: m.ts,
  thread: m.thread,
  ext: m.ext,
});

function LanguageSelect({ onServerSync }: { onServerSync?: (l: Lang) => void }) {
  const { lang, setLang, t } = useI18n();
  return (
    <select
      className="input !mt-0 !w-auto !min-h-[44px] !py-1.5"
      aria-label={t("common.language")}
      value={lang}
      onChange={(e) => {
        const l = e.target.value;
        if (isLang(l)) {
          setLang(l);
          onServerSync?.(l);
        }
      }}
    >
      {LANGS.map((code) => (
        <option key={code} value={code}>
          {LANG_META[code].name}
        </option>
      ))}
    </select>
  );
}

export default function App() {
  const { t, lang, setLang, chosenLang } = useI18n();
  const errText = useErrorText();
  const [me, setMe] = useState<Me | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tab, setTab] = useState<Tab>(() =>
    window.location.hash === "#browser"
      ? "browser"
      : window.location.hash === "#skills"
        ? "skills"
        : window.location.hash === "#mcp"
          ? "mcp"
          : "chat",
  );
  const [provider, setProvider] = useState("bedrock");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [thread, setThread] = useState("fő");
  const [threads, setThreads] = useState<HistoryResp["threads"]>([]);
  const [total, setTotal] = useState(0);
  const threadRef = useRef("fő");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [authPw, setAuthPw] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [authErr, setAuthErr] = useState("");
  const [tts, setTts] = useState(() => safeStorage.get("ns-tts") === "1");
  const [authBusy, setAuthBusy] = useState(false);
  const [chatErr, setChatErr] = useState("");
  const stickBottom = useRef(true);
  const msgSeq = useRef(0);
  const logRef = useRef<HTMLDivElement>(null);

  const loadSettings = useCallback(async () => {
    const s = await apiGet<Settings>("/api/settings");
    // Részleges/hibás szerverválasz ne döntse össze a fejlécet (.length/.filter).
    s.skills = Array.isArray(s.skills) ? s.skills : [];
    s.mcpServers = Array.isArray(s.mcpServers) ? s.mcpServers : [];
    s.mcpSecretNames = Array.isArray(s.mcpSecretNames) ? s.mcpSecretNames : [];
    s.lanTrusted = Array.isArray(s.lanTrusted) ? s.lanTrusted : [];
    s.lanAlerted = Array.isArray(s.lanAlerted) ? s.lanAlerted : [];
    s.lanDevices = Array.isArray(s.lanDevices) ? s.lanDevices : [];
    setSettings(s);
    // Ha a felhasználó nem választott nyelvet ezen az eszközön, a szerver
    // nyelve (wizard/settings) az irányadó.
    if (!chosenLang && isLang(s.language)) setLang(s.language);
  }, [chosenLang, setLang]);

  const boot = useCallback(async () => {
    try {
      const m = await apiGet<Me>("/api/me");
      setMe(m);
      if (m.authenticated) await loadSettings();
      else {
        // Kijelentkezett állapotban az előző munkamenet üzenetei/beállításai
        // nem maradhatnak a memóriában (közös gép, lejárt session).
        setSettings(null);
        setMessages([]);
        setThreads([]);
        setTotal(0);
        setDraft("");
      }
    } catch (e) {
      setAuthErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSettings]);
  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    // Csak akkor ugrunk az aljára, ha a felhasználó ott volt: régebbi
    // üzenetek betöltése vagy Telegram-üzenet olvasás közben nem ránthat el.
    if (stickBottom.current)
      logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, tab]);

  // 0.9.24: teljes Telegram–WebUI szinkron: előzmény betöltése,
  // 3 mp-es frissítés, dedup id alapján, szál követése.
  const mergeHistory = useCallback((d: HistoryResp, replace = false) => {
    setThreads(d.threads || []);
    setTotal(d.total || 0);
    setMessages((prev) => {
      const incoming = (d.messages || []).map(toMsg);
      const base = replace ? prev.filter((m) => m.pending) : prev;
      const byId = new Map<number, Msg>();
      for (const m of base) byId.set(m.id, m);
      for (const m of incoming) byId.set(m.id, m);
      // Optimista üzenet törlése, ha a szerver már visszaadta (ext egyezés).
      const exts = new Set(incoming.map((m) => m.ext).filter(Boolean));
      return [...byId.values()]
        .filter((m) => !(m.pending && m.ext && exts.has(m.ext)))
        .sort((a, b) => a.id - b.id);
    });
  }, []);
  const loadHistory = useCallback(
    async (th?: string) => {
      const q = th ? `?thread=${encodeURIComponent(th)}&limit=200` : "?limit=200";
      const d = await apiGet<HistoryResp>(`/api/messages${q}`);
      threadRef.current = d.thread;
      setThread(d.thread);
      mergeHistory(d, true);
      return d;
    },
    [mergeHistory],
  );
  useEffect(() => {
    if (!me?.authenticated) return;
    void loadHistory().catch(() => undefined);
    const timer = setInterval(() => {
      void (async () => {
        try {
          const d = await apiGet<HistoryResp>(
            `/api/messages?thread=${encodeURIComponent(threadRef.current)}&limit=200`,
          );
          // Telegramon szálváltás történt: kövessük az aktív szálat.
          if (d.activeThread && d.activeThread !== threadRef.current) {
            await loadHistory(d.activeThread);
            return;
          }
          mergeHistory(d);
        } catch {
          /* következő körben újra */
        }
      })();
    }, 3000);
    return () => clearInterval(timer);
  }, [me?.authenticated, loadHistory, mergeHistory]);
  const switchThread = async (th: string) => {
    setChatErr("");
    try {
      const d = await apiPost<HistoryResp>("/api/threads", { thread: th });
      threadRef.current = d.thread;
      setThread(d.thread);
      stickBottom.current = true;
      setMessages([]);
      mergeHistory(d, true);
    } catch (e) {
      // Korábban kezeletlen rejection volt: a select némán visszaugrott.
      setChatErr(errText(e));
    }
  };
  const loadOlder = async () => {
    const first = messages.find((m) => m.id > 0);
    if (!first) return;
    setChatErr("");
    stickBottom.current = false;
    try {
      const d = await apiGet<HistoryResp>(
        `/api/messages?thread=${encodeURIComponent(threadRef.current)}` +
          `&before=${first.id}&limit=200`,
      );
      mergeHistory(d);
    } catch (e) {
      setChatErr(errText(e));
    }
  };

  const toggleTts = (on: boolean) => {
    setTts(on);
    safeStorage.set("ns-tts", on ? "1" : "0");
    if (!on) stopSpeaking();
    else speak(t("tts.testText"), lang);
  };

  const doAuth = async () => {
    // Dupla Enter/kattintás ne számítson két hibás próbálkozásnak
    // (rate-limit) és ne indítson két setupot.
    if (!me || authBusy) return;
    setAuthBusy(true);
    setAuthErr("");
    try {
      await apiPost(me.setupRequired ? "/api/setup" : "/api/login", {
        password: authPw,
        setupCode: authCode,
      });
      setAuthPw("");
      // 0.9.17: /browser-live-ról érkezve belépés után a WebUI
      // böngésző fülére térünk vissza. Csak engedélyezett belső
      // cél, nyílt átirányítás nincs.
      const next = new URLSearchParams(window.location.search).get("next");
      if (next === "/browser-live" || next === "/#browser") {
        window.history.replaceState(null, "", "/#browser");
        setTab("browser");
      }
      await boot();
    } catch (e) {
      setAuthErr(errText(e));
    } finally {
      setAuthBusy(false);
    }
  };

  const sendChat = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft("");
    const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const waitId = -(++msgSeq.current + 100000);
    setMessages((prev) => [
      ...prev,
      {
        id: -++msgSeq.current,
        who: "me",
        text,
        channel: "web",
        ext: `web:${clientId}`,
        pending: true,
      },
      { id: waitId, who: "bot", text: t("chat.thinking"), pending: true },
    ]);
    setSending(true);
    try {
      const d = await apiPost<{ reply: string }>("/api/chat", { text, provider, clientId });
      setMessages((prev) => prev.filter((m) => m.id !== waitId));
      await loadHistory(threadRef.current).catch(() => undefined);
      if (tts) speak(d.reply, lang);
      await loadSettings().catch(() => undefined);
    } catch (e) {
      // A begépelt szöveg ne vesszen el hibánál: vissza a mezőbe,
      // ha közben nem írt újat a felhasználó.
      setDraft((cur) => cur || text);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === waitId ? { ...m, text: `${t("common.error")}: ${errText(e)}` } : m,
        ),
      );
    } finally {
      setSending(false);
    }
  };

  if (!me) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="note" role={authErr ? "alert" : undefined}>
          {authErr || t("common.loading")}
        </p>
        {authErr && (
          <button type="button" className="btn mt-4" onClick={() => void boot()}>
            {t("common.refresh")}
          </button>
        )}
        <div className="mt-4 flex justify-center">
          <LanguageSelect />
        </div>
      </main>
    );
  }

  if (!me.authenticated) {
    return (
      <main className="mx-auto max-w-[430px] px-4 pt-[8dvh]">
        <section className="card !p-6">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h1 className="text-xl font-bold">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400 me-2 align-middle" />
              NovaSwarm {me.version}
            </h1>
            <LanguageSelect />
          </div>
          <h2 className="font-semibold">
            {me.setupRequired ? t("auth.setupTitle") : t("auth.loginTitle")}
          </h2>
          <p className="note my-2">
            {me.setupRequired ? t("auth.setupText") : t("auth.loginText")}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void doAuth();
            }}
          >
            {me.setupRequired && (
              <label className="label">
                {t("auth.setupCode")}
                <input
                  className="input"
                  autoComplete="one-time-code"
                  value={authCode}
                  disabled={authBusy}
                  onChange={(e) => setAuthCode(e.target.value)}
                />
              </label>
            )}
            <label className="label">
              {t("common.password")}
              <input
                type="password"
                className="input"
                autoComplete={me.setupRequired ? "new-password" : "current-password"}
                value={authPw}
                disabled={authBusy}
                onChange={(e) => setAuthPw(e.target.value)}
              />
            </label>
            <div className="flex items-center gap-3 flex-wrap">
              <button type="submit" className="btn-primary" disabled={authBusy || !authPw}>
                {me.setupRequired ? t("auth.setupButton") : t("auth.loginButton")}
              </button>
              {authErr && (
                <span role="alert" className="text-sm text-red-300">
                  {authErr}
                </span>
              )}
            </div>
          </form>
        </section>
      </main>
    );
  }

  const s = settings;
  const modelLabel = s
    ? [s.hasBedrockKey ? "Bedrock" : "", s.hasGeminiKey ? "Gemini" : ""]
        .filter(Boolean)
        .join(" + ") || t("chip.noKey")
    : "–";
  const onSkills = s ? s.skills.filter((x) => x.enabled).length : 0;
  const tabs: Array<{ id: Tab; icon: string; label: string }> = [
    { id: "chat", icon: "💬", label: t("nav.chat") },
    { id: "overview", icon: "🧭", label: t("nav.overview") },
    { id: "browser", icon: "🌐", label: t("nav.browser") },
    { id: "files", icon: "📁", label: t("nav.files") },
    { id: "skills", icon: "🧩", label: t("nav.skills") },
    { id: "mcp", icon: "🔌", label: t("nav.mcp") },
    { id: "growth", icon: "🏢", label: t("nav.growth") },
    { id: "settings", icon: "⚙", label: t("nav.settings") },
    { id: "wizard", icon: "🪄", label: t("nav.wizard") },
    { id: "terminal", icon: "💻", label: t("nav.terminal") },
    { id: "docs", icon: "📖", label: t("nav.docs") },
  ];

  return (
    <div className="mx-auto w-full max-w-[1100px] px-3 sm:px-4 pb-6">
      <header className="sticky top-0 z-20 -mx-3 sm:-mx-4 px-3 sm:px-4 py-3 bg-ink/85 backdrop-blur border-b border-line/60">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold me-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400 me-2 align-middle" />
            NovaSwarm {me.version}
          </span>
          {s && (
            <span className="flex flex-wrap gap-1.5" role="status" aria-label={t("common.status")}>
              <span className={`chip ${s.rootAccess ? "chip-warn" : "chip-ok"}`}>
                {t("chip.root")} <b>{s.rootAccess ? t("common.on") : t("common.off")}</b>
              </span>
              {s.lockdown && (
                <span className="chip chip-danger">
                  {t("chip.lockdown")} <b>{t("common.on")}</b>
                </span>
              )}
              <span className="chip">
                {t("chip.model")} <b>{modelLabel}</b>
              </span>
              <span className="chip">
                {t("chip.mcp")} <b>{s.mcpServers.length}</b>
              </span>
              <span className="chip">
                {t("chip.skill")}{" "}
                <b>
                  {onSkills}/{s.skills.length}
                </b>
              </span>
              <span className={`chip ${s.dreamingEnabled ? "chip-ok" : ""}`}>
                {t("chip.dreaming")}{" "}
                <b>
                  {s.dreamingEnabled ? `${t("common.on")} ${s.dreamingHour}h` : t("common.off")}
                </b>
              </span>
              <span className={`chip ${s.hasHaToken ? "chip-ok" : "chip-warn"}`}>
                {t("chip.ha")} <b>{s.hasHaToken ? t("chip.tokenSet") : t("chip.tokenMissing")}</b>
              </span>
              <span className={`chip ${s.hasRouterPassword ? "chip-ok" : ""}`}>
                {t("chip.router")}{" "}
                <b>
                  {s.routerType || "auto"} {s.routerHost || ""}
                </b>
              </span>
              <span className={`chip ${s.lanWatchEnabled ? "chip-ok" : ""}`}>
                {t("chip.lan")} <b>{s.lanWatchEnabled ? t("common.on") : t("common.off")}</b>
              </span>
            </span>
          )}
          <span className="flex-1" />
          <LanguageSelect
            onServerSync={(l) => {
              void apiPost("/api/settings", { language: l })
                .then(() => loadSettings())
                .catch(() => undefined);
            }}
          />
          <button
            type="button"
            className="btn"
            aria-pressed={tts}
            title={ttsSupported() ? undefined : t("tts.unsupported")}
            onClick={() => toggleTts(!tts)}
          >
            {tts ? "🔊" : "🔇"} {tts ? t("tts.on") : t("tts.off")}
          </button>
          <button type="button" className="btn" onClick={() => speak(t("tts.testText"), lang)}>
            {t("tts.test")}
          </button>
          {s && (
            <button
              type="button"
              className="btn-danger"
              onClick={async () => {
                await apiPost("/api/lockdown", { on: !s.lockdown }).catch(() => undefined);
                await loadSettings().catch(() => undefined);
              }}
            >
              {s.lockdown ? t("chip.lockdownDisable") : t("chip.lockdownEnable")}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await apiPost("/api/logout", {}).catch(() => undefined);
              stopSpeaking();
              await boot();
            }}
          >
            {t("auth.logout")}
          </button>
        </div>
        <nav className="flex gap-2 overflow-x-auto pt-3 pb-1" role="tablist" aria-label="NovaSwarm">
          {tabs.map((x, i) => (
            <button
              key={x.id}
              id={`tab-${x.id}`}
              type="button"
              role="tab"
              aria-selected={tab === x.id}
              aria-controls={`panel-${x.id}`}
              tabIndex={tab === x.id ? 0 : -1}
              className="tab-btn"
              onClick={() => setTab(x.id)}
              onKeyDown={(e) => {
                // Tablist minta: nyilakkal/Home/End-del is lehessen lépkedni,
                // RTL-ben a nyíl iránya fordul.
                const rtl = document.documentElement.dir === "rtl";
                let j: number | null = null;
                if (e.key === "ArrowRight") j = i + (rtl ? -1 : 1);
                else if (e.key === "ArrowLeft") j = i + (rtl ? 1 : -1);
                else if (e.key === "Home") j = 0;
                else if (e.key === "End") j = tabs.length - 1;
                if (j === null) return;
                e.preventDefault();
                const next = tabs[(j + tabs.length) % tabs.length]!;
                setTab(next.id);
                document.getElementById(`tab-${next.id}`)?.focus();
              }}
            >
              {x.icon} {x.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="pt-4" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "chat" && (
          <section
            className="card !p-0 overflow-hidden flex flex-col"
            style={{ height: "calc(100dvh - 210px)", minHeight: 420 }}
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
              <span className="text-xs font-bold text-muted">{t("chat.thread")}</span>
              <select
                className="input !mt-0 !w-auto !py-1"
                value={thread}
                aria-label={t("chat.thread")}
                onChange={(e) => void switchThread(e.target.value)}
              >
                {[...new Set([thread, ...threads.map((x) => x.thread)])].map((th) => (
                  <option key={th} value={th}>
                    {th}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn !py-1"
                onClick={() => {
                  const name = window.prompt(t("chat.newThread"));
                  if (name?.trim()) void switchThread(name.trim());
                }}
              >
                {t("chat.newThread")}
              </button>
              {total > messages.filter((m) => m.id > 0).length && (
                <button type="button" className="btn !py-1" onClick={() => void loadOlder()}>
                  {t("chat.loadOlder")}
                </button>
              )}
              <span className="text-xs text-muted">{t("chat.syncHint")}</span>
              {chatErr && (
                <span role="alert" className="text-xs text-red-300">
                  {chatErr}
                </span>
              )}
            </div>
            <div
              ref={logRef}
              role="log"
              aria-label={t("nav.chat")}
              className="flex-1 overflow-y-auto p-4 space-y-3"
              onScroll={(e) => {
                const el = e.currentTarget;
                stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
              }}
            >
              {!messages.length && (
                <div className="note max-w-[560px] mx-auto text-center pt-8">
                  <b className="text-slate-100 text-base">{t("chat.greeting")}</b>
                  <br />
                  {t("chat.hint")}
                </div>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.who === "me" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-4 py-3 leading-relaxed whitespace-pre-wrap break-words shadow ${
                      m.who === "me"
                        ? "bg-gradient-to-br from-accent to-accent2 text-white rounded-ee-md"
                        : "bg-panel2 border border-line rounded-es-md"
                    }`}
                  >
                    <span
                      className={`block text-[11px] font-bold uppercase tracking-wide mb-1 ${m.who === "me" ? "text-white/75" : "text-muted"}`}
                    >
                      {m.who === "me" ? t("chat.you") : "NovaSwarm"}
                      {m.channel
                        ? ` · ${
                            m.channel === "telegram"
                              ? t("chat.sourceTelegram")
                              : m.channel === "cron"
                                ? t("chat.sourceCron")
                                : m.channel === "web"
                                  ? t("chat.sourceWeb")
                                  : // Ismeretlen csatornát nem címkézünk WebUI-nak.
                                    m.channel
                          }`
                        : ""}
                      {m.ts && !Number.isNaN(Date.parse(m.ts))
                        ? ` · ${new Date(m.ts).toLocaleString(LANG_META[lang].bcp47)}`
                        : ""}
                    </span>
                    {m.text}
                  </div>
                </div>
              ))}
            </div>
            <form
              className="border-t border-line p-3 flex flex-wrap gap-2 bg-panel/80"
              onSubmit={(e) => {
                e.preventDefault();
                void sendChat();
              }}
            >
              <select
                className="input !mt-0 !w-auto"
                aria-label={t("chat.providerLabel")}
                title={t("chat.providerLabel")}
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
              >
                {PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p === "auto" ? t("chat.autoFailover") : p.charAt(0).toUpperCase() + p.slice(1)}
                  </option>
                ))}
              </select>
              <input
                className="input !mt-0 flex-1 min-w-[160px]"
                autoComplete="off"
                placeholder={t("chat.placeholder")}
                aria-label={t("chat.placeholder")}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <label
                className="btn cursor-pointer focus-within:ring-2 focus-within:ring-accent/70"
                title={t("chat.image")}
              >
                🖼️
                <input
                  type="file"
                  accept="image/*"
                  aria-label={t("chat.image")}
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f || sending) return;
                    setSending(true);
                    const waitId = -(++msgSeq.current + 100000);
                    setMessages((prev) => [
                      ...prev,
                      {
                        id: -++msgSeq.current,
                        who: "me",
                        text: `🖼️ ${f.name}`,
                        channel: "web",
                        pending: true,
                      },
                      { id: waitId, who: "bot", text: t("chat.thinking"), pending: true },
                    ]);
                    try {
                      const buf = new Uint8Array(await f.arrayBuffer());
                      let bin = "";
                      for (let i = 0; i < buf.length; i += 32768)
                        bin += String.fromCharCode(...buf.subarray(i, i + 32768));
                      const question = draft.trim();
                      await apiPost<{ reply: string }>("/api/vision", {
                        base64: btoa(bin),
                        mime: f.type || "image/jpeg",
                        question,
                      });
                      // Csak a saját optimista buborékokat töröljük, és a
                      // kérdés csak siker után tűnik el a mezőből.
                      setMessages((prev) =>
                        prev.filter(
                          (m) =>
                            m.id !== waitId &&
                            !(m.pending && m.id < 0 && m.text === `🖼️ ${f.name}`),
                        ),
                      );
                      setDraft((cur) => (cur.trim() === question ? "" : cur));
                      await loadHistory(threadRef.current).catch(() => undefined);
                    } catch (err) {
                      setMessages((prev) =>
                        prev.map((m) =>
                          m.id === waitId
                            ? { ...m, text: `${t("common.error")}: ${errText(err)}` }
                            : m,
                        ),
                      );
                    } finally {
                      setSending(false);
                    }
                  }}
                />
              </label>
              <button type="submit" className="btn-primary" disabled={sending || !draft.trim()}>
                {t("common.send")}
              </button>
            </form>
          </section>
        )}
        {tab === "overview" && <OverviewPanel />}
        {tab === "browser" && <BrowserPanel />}
        {tab === "files" && <FilesPanel />}
        {tab === "skills" && <SkillsPanel onChanged={loadSettings} />}
        {tab === "mcp" && <McpPanel onChanged={loadSettings} />}
        {tab === "growth" && <GrowthPanel />}
        {tab === "settings" &&
          (s ? (
            <SettingsPanel settings={s} reload={loadSettings} />
          ) : (
            <p className="note">{t("common.loading")}</p>
          ))}
        {tab === "wizard" && <WizardPanel onChanged={loadSettings} />}
        {tab === "terminal" && (
          <Suspense fallback={<p className="note">{t("common.loading")}</p>}>
            <TerminalPanel />
          </Suspense>
        )}
        {tab === "docs" && <DocsPanel />}
      </main>
    </div>
  );
}
