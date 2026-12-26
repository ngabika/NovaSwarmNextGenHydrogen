import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

interface BrowserState {
  controller: "novaswarm" | "human";
  url: string;
  title: string;
  running: boolean;
}

// 0.9.17: közös böngésző a WebUI-n belül (Gábor kérése 2026-12-26:
// „A böngészőt a webui-on keresztül lehessen elérni :)").
// Ugyanaz a Chromium munkamenet, mint a /browser-live oldalon volt:
// élő kép, átvétel/visszaadás, koppintás=kattintás, szövegküldés.
// Bevitt tartalom (pl. jelszó) sehova nem naplózódik.
export default function BrowserPanel() {
  const { t } = useI18n();
  const errText = useErrorText();
  const [state, setState] = useState<BrowserState | null>(null);
  const [shot, setShot] = useState(0);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const refresh = useCallback(async () => {
    try {
      const s = await apiGet<BrowserState>("/api/browser/state");
      setState(s);
      setShot(Date.now());
      setErr("");
    } catch (e) {
      setErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 3000);
    return () => clearInterval(id);
  }, [refresh]);

  const human = state?.controller === "human";

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const setController = (controller: "human" | "novaswarm") =>
    act(() => apiPost("/api/browser/control", { controller }));

  const input = (body: Record<string, unknown>) => act(() => apiPost("/api/browser/input", body));

  const openUrl = () =>
    act(async () => {
      await apiPost("/api/browser/open", { url: url.trim() });
      setUrl("");
    });

  const onImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!human) {
      setErr(t("browser.takeFirst"));
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 1280;
    const y = ((e.clientY - r.top) / r.height) * 800;
    void input({ type: "click", x, y });
  };

  return (
    <section className="card">
      <h2 className="text-lg font-semibold mb-1">🌐 {t("browser.title")}</h2>
      <p className="note mb-3" role="status">
        {state
          ? `${human ? `✋ ${t("browser.youControl")}` : `🤖 ${t("browser.novaswarmControls")}`} — ${state.title || ""} ${state.url || ""}`
          : t("common.loading")}
      </p>
      <div className="flex flex-wrap gap-2 mb-3">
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
        <button type="button" className="btn" disabled={busy} onClick={() => void refresh()}>
          {t("browser.refresh")}
        </button>
      </div>
      <form
        className="flex flex-wrap gap-2 mb-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) void openUrl();
        }}
      >
        <input
          className="input !mt-0 flex-1 min-w-[200px]"
          placeholder={t("browser.urlPlaceholder")}
          aria-label={t("browser.urlPlaceholder")}
          autoComplete="off"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" className="btn" disabled={busy || !url.trim() || human}>
          {t("browser.open")}
        </button>
      </form>
      <img
        ref={imgRef}
        src={shot ? `/api/browser/screenshot?t=${shot}` : undefined}
        alt={t("browser.liveAlt")}
        className="w-full rounded-xl border border-line bg-white"
        style={{ touchAction: "manipulation", cursor: human ? "pointer" : "default" }}
        onClick={onImageClick}
      />
      <form
        className="flex flex-wrap gap-2 mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!human) {
            setErr(t("browser.takeFirst"));
            return;
          }
          void input({ type: "text", text }).then(() => setText(""));
        }}
      >
        <input
          className="input !mt-0 flex-1 min-w-[180px]"
          placeholder={t("browser.textPlaceholder")}
          aria-label={t("browser.textPlaceholder")}
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn" disabled={busy || !human}>
          {t("common.send")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || !human}
          onClick={() => void input({ type: "key", key: "Enter" })}
        >
          Enter
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || !human}
          aria-label="Backspace"
          onClick={() => void input({ type: "key", key: "Backspace" })}
        >
          ⌫
        </button>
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
      {err && (
        <p role="alert" className="text-sm text-red-300 mt-2">
          {err}
        </p>
      )}
    </section>
  );
}
