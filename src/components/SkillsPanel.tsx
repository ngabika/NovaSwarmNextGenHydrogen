import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

interface SkillItem {
  name: string;
  version: number;
  description: string;
  trigger: string;
  code: string;
  enabled: boolean;
  testOk: boolean;
  error: string;
  runs: number;
  fails: number;
  builtin: boolean;
}

// 0.9.31 külön Skill menü: név + rövid magyar leírás, szerkesztés
// sandbox teszttel, törlés név-megerősítéssel, ideiglenes kikapcsolás.
export default function SkillsPanel({ onChanged }: { onChanged?: () => void }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const [items, setItems] = useState<SkillItem[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<SkillItem | null>(null);
  const load = useCallback(async () => {
    try {
      const d = await apiGet<{ skills: SkillItem[] }>("/api/skills");
      setItems(Array.isArray(d.skills) ? d.skills : []);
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
      <h2 className="text-lg font-bold">🧩 {t("skills.title")}</h2>
      <p className="note">{t("skills.note")}</p>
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
      {!shown.length && <p className="note">{t("skills.empty")}</p>}
      <div className="space-y-3 mt-3">
        {shown.map((x) => (
          <article key={x.name} className="border border-line rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <b>{x.name}</b>
              <span className="chip">v{x.version}</span>
              <span className={`chip ${x.enabled ? "chip-ok" : ""}`}>
                {x.enabled ? t("common.on") : t("common.off")}
              </span>
              {x.builtin && <span className="chip">{t("skills.builtin")}</span>}
              <span className="text-xs text-muted">
                {t("skills.runs")}: {x.runs} · {t("skills.fails")}: {x.fails}
              </span>
            </div>
            <p className="mt-1">{x.description}</p>
            {x.trigger && (
              <p className="text-xs text-muted">
                {t("skills.trigger")}: {x.trigger}
              </p>
            )}
            {x.error && <p className="text-xs text-red-300">{x.error}</p>}
            <div className="flex flex-wrap gap-2 mt-2">
              <button type="button" className="btn" onClick={() => setEdit({ ...x })}>
                ✏️ {t("common.edit")}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void act(
                    () => apiPost("/api/skills/toggle", { name: x.name, on: !x.enabled }),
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
                  const c = window.prompt(`${t("skills.confirmDelete")} ${x.name}`);
                  if (c !== null)
                    void act(
                      () => apiPost("/api/skills/delete", { name: x.name, confirm: c }),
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
                  {t("common.description")}
                  <input
                    className="input"
                    value={edit.description}
                    onChange={(e) => setEdit({ ...edit, description: e.target.value })}
                  />
                </label>
                <label className="label">
                  {t("skills.trigger")}
                  <input
                    className="input"
                    value={edit.trigger}
                    onChange={(e) => setEdit({ ...edit, trigger: e.target.value })}
                  />
                </label>
                <label className="label">
                  {t("skills.code")}
                  <textarea
                    className="input font-mono text-xs"
                    rows={10}
                    value={edit.code}
                    onChange={(e) => setEdit({ ...edit, code: e.target.value })}
                  />
                </label>
                <p className="note">{t("skills.codeNote")}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      void act(async () => {
                        await apiPost("/api/skills/update", edit);
                        setEdit(null);
                      }, `${x.name} ✓`)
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
