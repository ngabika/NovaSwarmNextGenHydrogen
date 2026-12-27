import { useCallback, useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { apiGet } from "../lib/api";
import type { Phase4bStatus } from "../lib/api";
import { useI18n } from "../lib/i18n";

// Valódi xterm.js terminál a meglévő WS /api/terminal/ws protokollra:
// kliens -> {type:"create"|"write"|"resize"|"kill", ...}
// szerver -> {type:"created"|"data"|"error", ...}
// A backend egy WS kapcsolaton egy sessiont kezel (sessionId a kapcsolathoz
// kötött), ezért minden fül saját WebSocketet + saját xterm példányt kap.
interface TabState {
  key: number;
  serverId: string | null;
  mode: string | null;
  connected: boolean;
}

function TermView({
  active,
  onState,
  register,
}: {
  active: boolean;
  onState: (s: Partial<TabState>) => void;
  register: (api: {
    clear: () => void;
    ctrlC: () => void;
    kill: () => void;
    refit: () => void;
  }) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13.5,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      theme: { background: "#05080c", foreground: "#c9f2d4", cursor: "#34d399" },
      scrollback: 5000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();

    const proto = location.protocol === "https:" ? "wss://" : "ws://";
    const ws = new WebSocket(`${proto}${location.host}/api/terminal/ws`);
    let serverId: string | null = null;
    const send = (obj: unknown) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
    };
    ws.onopen = () => send({ type: "create", owner: "user", cols: term.cols, rows: term.rows });
    ws.onmessage = (ev) => {
      let m: { type?: string; id?: string; mode?: string; data?: string; error?: string };
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      // Szerver mezők (id/mode/error) nem vihetnek ANSI/OSC vezérlést
      // a terminálba (pl. OSC 52 clipboard írás).
      const clean = (v: unknown) => String(v ?? "").replace(/[\x00-\x1f\x7f]/g, "");
      if (m.type === "created") {
        serverId = m.id ?? null;
        onState({ serverId, mode: m.mode ?? null, connected: true });
        term.writeln(`[${tRef.current("terminal.connected")}: ${clean(m.id)} · ${clean(m.mode)}]`);
        term.focus();
      } else if (m.type === "data" && m.data) {
        term.write(m.data);
      } else if (m.type === "error") {
        term.writeln(
          `[${tRef.current("common.error")}: ${clean(m.error) || tRef.current("common.unknown")}]`,
        );
        onState({ connected: false });
      }
    };
    ws.onclose = () => {
      onState({ connected: false, serverId: null });
      term.writeln(`[${tRef.current("terminal.disconnected")}]`);
    };
    ws.onerror = () => term.writeln(`[${tRef.current("terminal.wsError")}]`);

    const dataSub = term.onData((data) => send({ type: "write", data }));
    const resizeSub = term.onResize(({ cols, rows }) => {
      if (serverId) send({ type: "resize", cols, rows });
    });
    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        /* rejtett fül: méret 0, fit kihagyva */
      }
    });
    ro.observe(host);
    register({
      refit: () => {
        // Rejtett fülről visszatérve a méret elavult lehet (ablak
        // átméretezés közben), fókusz is elveszett.
        try {
          fit.fit();
        } catch {
          /* méret még 0 */
        }
        term.focus();
      },
      clear: () => term.clear(),
      ctrlC: () => send({ type: "write", data: "\x03" }),
      kill: () => {
        send({ type: "kill" });
        ws.close();
      },
    });
    return () => {
      ro.disconnect();
      dataSub.dispose();
      resizeSub.dispose();
      try {
        ws.close();
      } catch {
        /* már zárva */
      }
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={hostRef}
      dir="ltr"
      className="h-[340px] sm:h-[420px] w-full overflow-hidden rounded-xl border border-emerald-900/70 bg-[#05080c] p-1.5"
      style={{ display: active ? "block" : "none" }}
      aria-label={t("terminal.title")}
    />
  );
}

export default function TerminalPanel() {
  const { t } = useI18n();
  const [status, setStatus] = useState<Phase4bStatus["terminal"] | null>(null);
  const [statusErr, setStatusErr] = useState(false);
  const [tabs, setTabs] = useState<TabState[]>([]);
  const [activeKey, setActiveKey] = useState<number | null>(null);
  const seq = useRef(0);
  const apis = useRef(
    new Map<
      number,
      { clear: () => void; ctrlC: () => void; kill: () => void; refit: () => void }
    >(),
  );

  const refreshStatus = useCallback(async () => {
    try {
      const m = await apiGet<Phase4bStatus>("/api/phase4b/status");
      setStatus(m.terminal);
      setStatusErr(false);
    } catch {
      setStatusErr(true);
    }
  }, []);
  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const gateOpen = status?.hostGateOpen === true;
  const addTab = () => {
    const key = ++seq.current;
    setTabs((prev) => [...prev, { key, serverId: null, mode: null, connected: false }]);
    setActiveKey(key);
  };
  const closeTab = (key: number) => {
    apis.current.get(key)?.kill();
    apis.current.delete(key);
    // Mellékhatás (setActiveKey) nem futhat state-updaterben:
    // StrictMode kétszer hívhatja, render közbeni setState-t okoz.
    const next = tabs.filter((x) => x.key !== key);
    setTabs(next);
    if (activeKey === key) setActiveKey(next[next.length - 1]?.key ?? null);
    setTimeout(() => void refreshStatus(), 300);
  };
  useEffect(() => {
    if (activeKey !== null) apis.current.get(activeKey)?.refit();
  }, [activeKey]);

  return (
    <section className="card">
      <h2 className="text-lg font-semibold mb-1">💻 {t("terminal.title")}</h2>
      <p className="note mb-3">{t("terminal.note")}</p>
      <p className="note mb-3" role="status">
        {statusErr
          ? `${t("terminal.title")}: ${t("overview.unavailable")}`
          : status
            ? `${t("terminal.hostGate")}: ${gateOpen ? t("common.on") : t("common.off")} · ${t("terminal.mode")}: ${status.label}`
            : t("common.loading")}
      </p>
      {status && !gateOpen && (
        <div className="mb-3 rounded-xl border border-dashed border-red-800 bg-red-950/40 p-4 text-sm leading-relaxed text-red-100">
          🔒 {t("terminal.gateClosed")}
        </div>
      )}
      <div
        className="flex flex-wrap items-center gap-2 mb-3"
        role="tablist"
        aria-label={t("terminal.sessions")}
      >
        {tabs.map((tab, i) => (
          <span key={tab.key} className="inline-flex items-center">
            <button
              type="button"
              role="tab"
              aria-selected={activeKey === tab.key}
              className="tab-btn !rounded-e-none"
              onClick={() => setActiveKey(tab.key)}
            >
              {t("terminal.session")} {i + 1}
              {tab.serverId ? ` · ${tab.serverId}` : ""}
              {tab.connected ? " ●" : " ○"}
            </button>
            <button
              type="button"
              className="btn !rounded-s-none !px-2.5"
              aria-label={`${t("terminal.closeSession")}: ${t("terminal.session")} ${i + 1}`}
              onClick={() => closeTab(tab.key)}
            >
              ×
            </button>
          </span>
        ))}
        <button type="button" className="btn-primary" disabled={!gateOpen} onClick={addTab}>
          + {t("terminal.newSession")}
        </button>
        <button type="button" className="btn" onClick={() => void refreshStatus()}>
          {t("common.refresh")}
        </button>
      </div>
      {tabs.map((tab) => (
        <TermView
          key={tab.key}
          active={activeKey === tab.key}
          onState={(s) => {
            setTabs((prev) => prev.map((x) => (x.key === tab.key ? { ...x, ...s } : x)));
            // A session lista ne maradjon elavult csatlakozás/zárás után.
            if ("connected" in s) setTimeout(() => void refreshStatus(), 300);
          }}
          register={(api) => apis.current.set(tab.key, api)}
        />
      ))}
      {activeKey !== null && (
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            className="btn"
            onClick={() => apis.current.get(activeKey)?.ctrlC()}
          >
            Ctrl+C
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => apis.current.get(activeKey)?.clear()}
          >
            {t("terminal.clear")}
          </button>
        </div>
      )}
      <div className="note mt-4">
        {status && status.sessions.length ? (
          <>
            <p>
              {t("terminal.sessions")} ({status.sessions.length}):
            </p>
            {status.sessions.map((s) => (
              <div key={s.id} className="py-1 border-b border-line/50" dir="ltr">
                {s.id} · {s.owner} · {s.mode} · {s.cols}×{s.rows} · {s.startedAt}
              </div>
            ))}
          </>
        ) : (
          <p>{t("terminal.noSessions")}</p>
        )}
      </div>
    </section>
  );
}
