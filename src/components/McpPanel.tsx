import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

interface McpItem {
  name: string;
  description: string;
  command: string;
  enabled: boolean;
  auto: boolean;
  hasHash: boolean;
  approved: boolean;
  secretEnv: string;
  hasSecret: boolean;
  runnable: boolean;
}

// 0.9.31 külön MCP menü: név + rövid magyar leírás, szerkesztés,
// törlés név-megerősítéssel, ideiglenes kikapcsolás. Titok értéke nincs itt.
export default function McpPanel({ onChanged }: { onChanged?: () => void }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const [items, setItems] = useState<McpItem[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<(McpItem & { newName: string }) | null>(null);
  const load = useCallback(async () => {
    try {
      const d = await apiGet<{ servers: McpItem[] }>("/api/mcp");
      setItems(Array.isArray(d.servers) ? d.servers : []);
    } catch (e) {
      setErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setErr("");
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      await load();
      onChanged?.();
    } catch (e) {
      setErr(errText(e));
    }
  };
  const shown = items.filter((x) =>
    (x.name + " " + x.description).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <section className="card">
      <h2 className="text-lg font-bold">🔌 {t("mcp.title")}</h2>
      <p className="note">{t("mcp.note")}</p>
      <input
        className="input"
        placeholder={t("common.search")}
        aria-label={t("common.search")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}
      {err && (
        <p className="text-sm text-red-300" role="alert">
          {err}
        </p>
      )}
      {!shown.length && <p className="note">{t("mcp.empty")}</p>}
      <div className="space-y-3 mt-3">
        {shown.map((x) => (
          <article key={x.name} className="border border-line rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <b>{x.name}</b>
              <span className={`chip ${x.enabled ? "chip-ok" : ""}`}>
                {x.enabled ? t("common.on") : t("common.off")}
              </span>
              <span className={`chip ${x.runnable ? "chip-ok" : "chip-warn"}`}>
                {x.runnable ? t("mcp.runnable") : t("mcp.notRunnable")}
              </span>
              {x.auto && <span className="chip">{t("mcp.auto")}</span>}
              {x.secretEnv && (
                <span className="chip">
                  🔑 {x.secretEnv}: {x.hasSecret ? t("chip.tokenSet") : t("chip.tokenMissing")}
                </span>
              )}
            </div>
            <p className="mt-1">{x.description}</p>
            <p className="text-xs text-muted break-all">
              {t("settings.mcpCommand")}: {x.command}
            </p>
            <div className="flex flex-wrap gap-2 mt-2">
              <button
                type="button"
                className="btn"
                onClick={() => setEdit({ ...x, newName: x.name })}
              >
                ✏️ {t("common.edit")}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void act(
                    () => apiPost("/api/mcp/toggle", { name: x.name, on: !x.enabled }),
                    `${x.name}: ${!x.enabled ? t("common.on") : t("common.off")}`,
                  )
                }
              >
                {x.enabled ? `⏸ ${t("common.disable")}` : `▶️ ${t("common.enable")}`}
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={() => {
                  const c = window.prompt(`${t("mcp.confirmDelete")} ${x.name}`);
                  if (c !== null)
                    void act(
                      () => apiPost("/api/mcp/delete", { name: x.name, confirm: c }),
                      `${x.name} ✓`,
                    );
                }}
              >
                🗑 {t("common.delete")}
              </button>
            </div>
            {edit?.name === x.name && (
              <div className="mt-3 space-y-2">
                <label className="label">
                  {t("common.name")}
                  <input
                    className="input"
                    value={edit.newName}
                    onChange={(e) => setEdit({ ...edit, newName: e.target.value })}
                  />
                </label>
                <label className="label">
                  {t("common.description")}
                  <input
                    className="input"
                    value={edit.description}
                    onChange={(e) => setEdit({ ...edit, description: e.target.value })}
                  />
                </label>
                <label className="label">
                  {t("settings.mcpCommand")}
                  <input
                    className="input font-mono text-xs"
                    value={edit.command}
                    onChange={(e) => setEdit({ ...edit, command: e.target.value })}
                  />
                </label>
                <p className="note">{t("mcp.commandNote")}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      void act(async () => {
                        await apiPost("/api/mcp/update", edit);
                        setEdit(null);
                      }, `${edit.newName} ✓`)
                    }
                  >
                    {t("common.save")}
                  </button>
                  <button type="button" className="btn" onClick={() => setEdit(null)}>
                    {t("common.cancel")}
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
