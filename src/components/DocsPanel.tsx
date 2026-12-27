import { useEffect, useState } from "react";
import { apiGet } from "../lib/api";
import type { DocsResponse } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

export default function DocsPanel() {
  const { t } = useI18n();
  const errText = useErrorText();
  const [docs, setDocs] = useState<DocsResponse | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    apiGet<DocsResponse>("/api/phase4c/docs")
      .then(setDocs)
      .catch((e) => setErr(errText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ékezet nélküli keresés is találjon (beallitas -> beállítás):
  // NFD bontás + kombináló jelek eldobása mindkét oldalon.
  const fold = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const query = fold(q.trim());
  const sections = (docs?.sections || []).filter(
    (s) => !query || fold(`${s.title} ${s.body}`).includes(query),
  );
  return (
    <section className="card">
      <h2 className="text-lg font-semibold mb-1">📖 {t("docs.title")}</h2>
      <p className="note mb-3">
        {err
          ? `${t("docs.title")}: ${t("overview.unavailable")} — ${err}`
          : docs
            ? `${t("common.version")}: ${docs.version} · ${t("docs.module")}: ${docs.module} · /api/phase4c/docs`
            : t("common.loading")}
      </p>
      <input
        type="search"
        className="input !mt-0 mb-3"
        placeholder={t("docs.searchPlaceholder")}
        aria-label={t("docs.searchPlaceholder")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {sections.map((s) => (
          <article key={s.id} className="rounded-xl border border-line bg-panel2/60 p-4">
            <h3 className="font-semibold mb-1.5">{s.title}</h3>
            <p className="note whitespace-pre-wrap break-words">{s.body}</p>
          </article>
        ))}
        {docs && !sections.length && <p className="note">{t("docs.noResults")}</p>}
      </div>
    </section>
  );
}
