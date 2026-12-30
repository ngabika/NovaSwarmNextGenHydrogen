import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

interface Agent {
  id: string;
  name: string;
  role: string;
  level: string;
  managerId: string | null;
  status?: string;
  color?: string;
}
interface Floor {
  floor: number;
  department: string;
  name: string;
  system: string;
  head: Agent;
  agents: Agent[];
}
interface GrowthData {
  status: { hierarchy: { total: number; agents: number }; gated: string[] };
  agents: Agent[];
  office: { ceo: Agent; chiefs: Agent[]; floors: Floor[] };
}

export default function GrowthPanel() {
  const { t } = useI18n();
  const errText = useErrorText();
  const [data, setData] = useState<GrowthData | null>(null);
  const [result, setResult] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try {
      setData(await apiGet<GrowthData>("/api/growth"));
    } catch (e) {
      setErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const run = async (action: string, args: Record<string, unknown>) => {
    setErr("");
    try {
      const r = await apiPost<{ result: unknown }>("/api/growth", { action, args });
      setResult(JSON.stringify(r.result, null, 2).slice(0, 6000));
    } catch (e) {
      setErr(errText(e));
    }
  };
  if (!data) return <p className="note">{err || t("growth.loading")}</p>;
  return (
    <div className="space-y-4">
      <section className="card">
        <h2 className="text-xl font-bold">{t("growth.title")}</h2>
        <p className="note">
          {t("growth.summary")}: {data.status.hierarchy.total} · {data.status.hierarchy.agents}
        </p>
        <p className="note">
          {t("growth.gated")}: {data.status.gated.join(", ")}
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            className="btn"
            onClick={() => void run("cold_email_plan", { targetPerDay: 10000 })}
          >
            {t("growth.emailPlan")}
          </button>
          <button
            className="btn"
            onClick={() =>
              void run("trading_analysis", {
                symbol: "PAPER",
                prices: [100, 102, 104, 103, 106, 108, 110],
                capital: 10000,
                riskPct: 1,
              })
            }
          >
            {t("growth.trading")}
          </button>
          <button
            className="btn"
            onClick={() =>
              void run("sales_workflow", {
                objective: "one-person sales marketing",
                voiceDoc: true,
                offerDoc: true,
                rulesDoc: true,
              })
            }
          >
            {t("growth.sales")}
          </button>
          <button
            className="btn"
            onClick={() =>
              void run("lead_score", {
                icpFit: true,
                budget: true,
                decisionMaker: true,
                timeline: true,
              })
            }
          >
            {t("growth.lead")}
          </button>
        </div>
        {err && <p className="note text-red-400">{err}</p>}
        {result && (
          <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap text-xs">{result}</pre>
        )}
      </section>
      <section className="card">
        <h3 className="font-bold">
          👑 {data.office.ceo.name} — {data.office.ceo.role}
        </h3>
        <div className="flex flex-wrap gap-2 mt-2">
          {data.office.chiefs.map((c) => (
            <span key={c.id} className="rounded-xl border border-line bg-panel2 px-3 py-2">
              ⭐ {c.name}
            </span>
          ))}
        </div>
      </section>
      {data.office.floors.map((f) => (
        <section key={f.department} className="card">
          <h3 className="font-bold">
            🏢 {f.floor}. {f.name} · {f.system}
          </h3>
          <p className="note">
            👔 {f.head.name} → {f.head.managerId}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mt-3">
            {f.agents.map((a) => (
              <div
                key={a.id}
                title={`${a.role} → ${a.managerId}`}
                className="rounded-lg border border-line bg-panel2 p-2 text-center text-xs"
              >
                <div className="text-2xl">🧑‍💻</div>
                <div>{a.name}</div>
                <div className="text-muted">{a.status || "idle"}</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
