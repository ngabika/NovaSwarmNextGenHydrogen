import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

interface Entry {
  name: string;
  dir: boolean;
  size: number | null;
  mtime: string;
  path: string;
}

// 0.9.19 fájlkezelő a WebUI-ban: Pi home böngészés, feltöltés,
// letöltés, törlés jóváhagyással. Titokfájlokat a szerver kihagyja.
export default function FilesPanel() {
  const { t } = useI18n();
  const errText = useErrorText();
  const [dir, setDir] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async (path: string) => {
    setErr("");
    try {
      const d = await apiGet<{ dir: string; entries: Entry[] }>(
        `/api/files?path=${encodeURIComponent(path)}`,
      );
      setDir(d.dir === "." ? "" : d.dir);
      setEntries(d.entries);
    } catch (e) {
      setErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void load("");
  }, [load]);

  const upload = async (file: File) => {
    setErr("");
    setMsg("");
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 32768)
        bin += String.fromCharCode(...buf.subarray(i, i + 32768));
      const target = dir ? `${dir}/${file.name}` : file.name;
      await apiPost("/api/files/upload", {
        path: target,
        base64: btoa(bin),
      });
      setMsg(`${file.name} ✓`);
      await load(dir);
    } catch (e) {
      setErr(errText(e));
    }
  };

  const remove = async (entry: Entry) => {
    if (!window.confirm(`${t("files.confirmDelete")} ${entry.name}`)) return;
    setErr("");
    try {
      await apiPost("/api/files/delete", { path: entry.path, confirm: true });
      await load(dir);
    } catch (e) {
      setErr(errText(e));
    }
  };

  const parent = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "";

  return (
    <section className="card">
      <h2 className="text-lg font-semibold mb-2">📁 {t("files.title")}</h2>
      <p className="note mb-3">{t("files.note")}</p>
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <code className="text-sm">~/{dir}</code>
        {dir && (
          <button type="button" className="btn" onClick={() => void load(parent)}>
            ⬆ {t("files.up")}
          </button>
        )}
        <label className="btn cursor-pointer">
          ⬆ {t("files.upload")}
          <input
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
        {msg && <span className="text-sm text-emerald-300">{msg}</span>}
        {err && (
          <span role="alert" className="text-sm text-red-300">
            {err}
          </span>
        )}
      </div>
      {!entries.length && <p className="note">{t("files.empty")}</p>}
      <ul className="divide-y divide-line/50">
        {entries.map((e) => (
          <li key={e.path} className="flex items-center gap-2 py-2 flex-wrap">
            <span className="flex-1 min-w-[180px] break-all">
              {e.dir ? "📁" : "📄"} {e.name}
              {e.size !== null && <span className="note"> ({Math.round(e.size / 1024)} KB)</span>}
            </span>
            {e.dir ? (
              <button type="button" className="btn" onClick={() => void load(e.path)}>
                {t("files.open")}
              </button>
            ) : (
              <>
                <a className="btn" href={`/api/files/download?path=${encodeURIComponent(e.path)}`}>
                  ⬇ {t("files.download")}
                </a>
                <button type="button" className="btn-danger" onClick={() => void remove(e)}>
                  {t("files.delete")}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
