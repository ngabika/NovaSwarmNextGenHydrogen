import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

interface BrowserTab {
  id: string;
  title: string;
  url: string;
  active: boolean;
}
interface BrowserState {
  controller: "novaswarm" | "human";
  url: string;
  title: string;
  running: boolean;
  tabs?: BrowserTab[];
  activeTabId?: string;
  canGoBack?: boolean;
  canGoForward?: boolean;
}

// 0.9.19: teljes értékű közös böngésző a WebUI-ban (Gábor kérése
// 2026-12-26: „Úgy működjön a böngésző rész mint neked teljeles
// mértékben.”). Több fül, vissza/előre/frissítés, címmező kereséssel,
// dupla/jobb kattintás, húzás, görgetés, billentyűzet, beillesztés,
// képernyőkép-mentés, letöltések. Átvétel/visszaadás változatlan,
// bevitt tartalom (pl. jelszó) sehova nem naplózódik.
export default function BrowserPanel() {
  const { t } = useI18n();
  const errText = useErrorText();
  const [state, setState] = useState<BrowserState | null>(null);
  const [shot, setShot] = useState(0);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWheel = useRef(0);
  const wheelAcc = useRef(0);

  // A háttér-poll nem törölheti a felhasználónak szóló hibát
  // (pl. "előbb vedd át az irányítást" 1,2 mp után eltűnt).
  const refresh = useCallback(async (clearErr = false) => {
    try {
      const s = await apiGet<BrowserState>("/api/browser/state");
      setState(s);
      setShot(Date.now());
      if (clearErr) setErr("");
    } catch (e) {
      setErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 1200);
    return () => {
      clearInterval(id);
      if (clickTimer.current) clearTimeout(clickTimer.current);
    };
  }, [refresh]);

  const human = state?.controller === "human";
  const tabs = state?.tabs || [];

  const act = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    try {
      await fn();
      await refresh(true);
      return true;
    } catch (e) {
      setErr(errText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const setController = (controller: "human" | "novaswarm") =>
    act(() => apiPost("/api/browser/control", { controller }));
  const input = (body: Record<string, unknown>) => act(() => apiPost("/api/browser/input", body));
  const nav = (body: Record<string, unknown>) => act(() => apiPost("/api/browser/nav", body));

  const coords = (e: React.MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 800,
    };
  };
  const needHuman = () => {
    if (!human) setErr(t("browser.takeFirst"));
    return human;
  };

  return (
    <section className="card">
      <h2 className="text-lg font-semibold mb-1">🌐 {t("browser.title")}</h2>
      <p className="note mb-3" role="status">
        {state
          ? `${human ? `✋ ${t("browser.youControl")}` : `🤖 ${t("browser.novaswarmControls")}`} — ${state.title || ""} ${state.url || ""}`
          : t("common.loading")}
      </p>
      <div className="flex flex-wrap gap-1 mb-2" role="tablist" aria-label={t("browser.tabs")}>
        {tabs.map((tab, i) => (
          <span key={tab.id} className="flex items-center gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab.active}
              className={tab.active ? "btn-primary" : "btn"}
              disabled={busy}
              title={tab.url}
              onClick={() => void nav({ action: "switchtab", ref: String(i + 1) })}
            >
              {i + 1}. {(tab.title || tab.url || "…").slice(0, 28)}
            </button>
            <button
              type="button"
              className="btn"
              aria-label={`${t("browser.closeTab")}: ${tab.title || tab.url || i + 1}`}
              disabled={busy}
              onClick={() => void nav({ action: "closetab", ref: String(i + 1) })}
            >
              ✕
            </button>
          </span>
        ))}
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void nav({ action: "newtab", url: url.trim() })}
        >
          ＋ {t("browser.newTab")}
        </button>
      </div>
      <div className="flex flex-wrap gap-2 mb-3">
        <button
          type="button"
          className="btn"
          disabled={busy || !state?.canGoBack}
          onClick={() => void nav({ action: "back" })}
        >
          ← {t("browser.back")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || !state?.canGoForward}
          onClick={() => void nav({ action: "forward" })}
        >
          → {t("browser.forward")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void nav({ action: "reload" })}
        >
          ⟳ {t("browser.refresh")}
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={busy || human}
          onClick={() => void setController("human")}
        >
          ✋ {t("browser.take")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || !human}
          onClick={() => void setController("novaswarm")}
        >
          🤖 {t("browser.give")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() =>
            void act(async () => {
              const r = await apiPost<{ reply: string }>("/api/browser/screenshot-save", {});
              setNote(r.reply);
            })
          }
        >
          📸 {t("browser.screenshotSave")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() =>
            void act(async () => {
              const r = await apiGet<{ reply: string }>("/api/browser/downloads");
              setNote(r.reply);
            })
          }
        >
          ⬇ {t("browser.downloads")}
        </button>
      </div>
      <form
        className="flex flex-wrap gap-2 mb-3"
        onSubmit={(e) => {
          e.preventDefault();
          // Hiba esetén a cím marad a mezőben (javítható), nem tűnik el.
          if (url.trim())
            void nav({ action: "open", url: url.trim() }).then((ok) => ok && setUrl(""));
        }}
      >
        <input
          className="input !mt-0 flex-1 min-w-[220px]"
          placeholder={t("browser.addressPlaceholder")}
          aria-label={t("browser.addressPlaceholder")}
          autoComplete="off"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" className="btn" disabled={busy || !url.trim()}>
          {t("browser.open")}
        </button>
      </form>
      <img
        src={shot ? `/api/browser/screenshot?t=${shot}` : undefined}
        alt={t("browser.liveAlt")}
        className="w-full rounded-xl border border-line bg-white select-none"
        style={{ touchAction: "manipulation", cursor: human ? "pointer" : "default" }}
        draggable={false}
        onClick={(e) => {
          // A böngésző dupla kattintásnál click+click+dblclick-et küld:
          // az egyes kattintást késleltetjük, hogy ne menjen ki három
          // művelet egy dupla kattintásra.
          if (!needHuman() || busy) return;
          const c = coords(e);
          if (clickTimer.current) clearTimeout(clickTimer.current);
          clickTimer.current = setTimeout(() => {
            clickTimer.current = null;
            void input({ type: "click", ...c });
          }, 260);
        }}
        onDoubleClick={(e) => {
          if (clickTimer.current) clearTimeout(clickTimer.current);
          clickTimer.current = null;
          if (needHuman() && !busy) void input({ type: "dblclick", ...coords(e) });
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (needHuman()) void input({ type: "rightclick", ...coords(e) });
        }}
        onMouseDown={(e) => {
          dragStart.current = coords(e);
        }}
        onMouseUp={(e) => {
          const start = dragStart.current;
          dragStart.current = null;
          if (!start || !human) return;
          const end = coords(e);
          if (Math.abs(end.x - start.x) + Math.abs(end.y - start.y) > 24)
            void input({ type: "drag", x: start.x, y: start.y, x2: end.x, y2: end.y });
        }}
        onWheel={(e) => {
          if (!human) return;
          // Görgetés-özön összevonása: eseményenként egy kérés elárasztotta
          // a szervert és sorrendjük is felcserélődhetett.
          wheelAcc.current += e.deltaY;
          const now = Date.now();
          if (now - lastWheel.current < 120) return;
          lastWheel.current = now;
          const deltaY = wheelAcc.current;
          wheelAcc.current = 0;
          void input({ type: "scroll", ...coords(e), deltaY });
        }}
      />
      <form
        className="flex flex-wrap gap-2 mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!needHuman()) return;
          void input({ type: "paste", text }).then((ok) => ok && setText(""));
        }}
      >
        <input
          className="input !mt-0 flex-1 min-w-[180px]"
          placeholder={t("browser.textPlaceholder")}
          aria-label={t("browser.textPlaceholder")}
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (human && ["Enter", "Tab", "Escape"].includes(e.key) && !text) {
              e.preventDefault();
              void input({ type: "key", key: e.key });
            }
          }}
        />
        <button type="submit" className="btn" disabled={busy || !human}>
          {t("common.send")}
        </button>
        {(
          [
            "Enter",
            "Tab",
            "Escape",
            "Backspace",
            "Delete",
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
          ] as const
        ).map((key) => (
          <button
            key={key}
            type="button"
            className="btn"
            disabled={busy || !human}
            aria-label={key}
            onClick={() => void input({ type: "key", key })}
          >
            {key === "Backspace"
              ? "⌫"
              : key === "ArrowUp"
                ? "↑"
                : key === "ArrowDown"
                  ? "↓"
                  : key === "ArrowLeft"
                    ? "←"
                    : key === "ArrowRight"
                      ? "→"
                      : key}
          </button>
        ))}
        <button
          type="button"
          className="btn"
          disabled={busy || !human}
          onClick={() => void input({ type: "scroll", deltaY: -600 })}
        >
          ⬆ {t("browser.scroll")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || !human}
          onClick={() => void input({ type: "scroll", deltaY: 600 })}
        >
          ⬇ {t("browser.scroll")}
        </button>
      </form>
      <p className="note mt-3">{t("browser.hint")}</p>
      {note && <pre className="note mt-2 whitespace-pre-wrap">{note}</pre>}
      {err && (
        <p role="alert" className="text-sm text-red-300 mt-2">
          {err}
        </p>
      )}
    </section>
  );
}
