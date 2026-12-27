import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import type { OrgNode, Phase4a, Phase4bStatus, Phase4cStatus, Phase5bStatus } from "../lib/api";
import { LANG_META, useI18n } from "../lib/i18n";
import { fmtBytes, useErrorText } from "../lib/ui";

const COLS = ["todo", "in_progress", "done"] as const;

function OrgTree({ nodes }: { nodes: OrgNode[] }) {
  const { t } = useI18n();
  if (!nodes.length) return <p className="note">{t("overview.noAgents")}</p>;
  // Hibás/körkörös org-adat ne okozzon végtelen rekurziót és lefagyást.
  const render = (list: OrgNode[], depth = 0, seen = new Set<number>()) => (
    <ul className="ms-4 border-s border-line ps-4 space-y-2">
      {list.map((n) => (
        <li key={n.id}>
          <span
            className={`inline-block rounded-xl border bg-panel2 px-3 py-2 ${
              n.technical ? "border-dashed border-line" : "border-line"
            } ${n.active ? "" : "opacity-55"}`}
          >
            <b>
              {n.avatar ? `${n.avatar} ` : ""}
              {n.name}
            </b>
            <span className="block text-xs text-muted">
              {n.role || "—"}
              {n.technical ? ` · ${t("common.technical")}` : ""} ·{" "}
              {n.active ? t("common.active") : t("common.inactive")}
              {n.model ? ` · ${n.model}` : ""}
            </span>
          </span>
          {n.children.length > 0 &&
            depth < 12 &&
            !seen.has(n.id) &&
            render(n.children, depth + 1, new Set([...seen, n.id]))}
        </li>
      ))}
    </ul>
  );
  return <div className="-ms-4">{render(nodes)}</div>;
}

export default function OverviewPanel() {
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const [a, setA] = useState<Phase4a | null>(null);
  const [c, setC] = useState<Phase4cStatus | null>(null);
  const [m, setM] = useState<Phase4bStatus | null>(null);
  const [s5, setS5] = useState<Phase5bStatus | null>(null);
  const [err, setErr] = useState("");
  const [kTitle, setKTitle] = useState("");
  const [kStatus, setKStatus] = useState<string>("todo");
  const [agentName, setAgentName] = useState("");
  const [agentRole, setAgentRole] = useState("");
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [ra, rc, rm, r5] = await Promise.allSettled([
      apiGet<Phase4a>("/api/phase4a"),
      apiGet<Phase4cStatus>("/api/phase4c/status"),
      apiGet<Phase4bStatus>("/api/phase4b/status"),
      apiGet<Phase5bStatus>("/api/phase5b/status"),
    ]);
    if (ra.status === "fulfilled") setA(ra.value);
    if (rc.status === "fulfilled") setC(rc.value);
    if (rm.status === "fulfilled") setM(rm.value);
    if (r5.status === "fulfilled") setS5(r5.value);
    const firstFailed = [ra, rc, rm, r5].find((r) => r.status === "rejected");
    setErr(firstFailed && firstFailed.status === "rejected" ? errText(firstFailed.reason) : "");
    // Sikertelen végpont szakasza ne mutasson örökké "Betöltés…"-t.
    setFailed(
      new Set(
        (
          [
            ["a", ra],
            ["c", rc],
            ["m", rm],
            ["s5", r5],
          ] as const
        )
          .filter(([, r]) => r.status === "rejected")
          .map(([k]) => k),
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    // Dupla kattintás ne hozzon létre duplikált ágenst/kártyát.
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      await fn();
      await load();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const unavailable = <p className="note">{t("overview.unavailable")}</p>;

  const colLabel = (col: string) =>
    col === "todo"
      ? t("overview.kanbanTodo")
      : col === "in_progress"
        ? t("overview.kanbanInProgress")
        : t("overview.kanbanDone");
  const userAgents = (a?.agents || []).filter((x) => !x.technical);
  const hw = c?.hardware;
  const cost = c?.cost;
  const googleConnected = (s5?.google?.services || []).filter((x) => x.connected).length;
  const googleTotal = (s5?.google?.services || []).length;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-lg font-semibold">🧭 {t("overview.title")}</h2>
        <button type="button" className="btn" onClick={() => void load()}>
          {t("common.refresh")}
        </button>
      </div>
      {err && (
        <p role="alert" className="mb-3 text-sm text-red-300">
          {t("errors.loadFailed")} {err}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h3 className="font-semibold mb-2">{t("overview.agents")}</h3>
          {!a ? (
            failed.has("a") ? (
              unavailable
            ) : (
              <p className="note">{t("common.loading")}</p>
            )
          ) : (
            <>
              <p className="note mb-2">
                {userAgents.length
                  ? userAgents.map((x) => `${x.name} (${x.role})`).join(", ")
                  : t("overview.noAgents")}
              </p>
              <p className="note mb-3" dir="auto">
                {a.auditor.label}
                {a.auditor.findings?.length
                  ? ` — ${a.auditor.findings.map((f) => f.detail || f.type).join("; ")}`
                  : ""}
              </p>
              <h4 className="text-sm font-semibold mb-2">{t("overview.orgChart")}</h4>
              <OrgTree nodes={a.orgChart || []} />
              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  type="button"
                  className="btn"
                  onClick={() => void act(() => apiPost("/api/auditor/check", {}))}
                >
                  {t("overview.auditorCheck")}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] mt-4">
                <input
                  className="input !mt-0"
                  placeholder={t("overview.agentName")}
                  aria-label={t("overview.agentName")}
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                />
                <input
                  className="input !mt-0"
                  placeholder={t("overview.agentRole")}
                  aria-label={t("overview.agentRole")}
                  value={agentRole}
                  onChange={(e) => setAgentRole(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    void act(async () => {
                      if (!agentName.trim()) throw new Error(t("errors.requiredFields"));
                      await apiPost("/api/agents", {
                        agentCreate: { name: agentName.trim(), role: agentRole.trim() },
                      });
                      setAgentName("");
                      setAgentRole("");
                    })
                  }
                >
                  {t("overview.agentCreate")}
                </button>
              </div>
              {userAgents.map((x) => (
                <div
                  key={x.id}
                  className="flex items-center justify-between gap-2 py-2 border-b border-line/50"
                >
                  <span className="text-sm">
                    {x.name} · {x.active ? t("common.active") : t("common.inactive")}
                  </span>
                  <span className="flex gap-2">
                    <button
                      type="button"
                      className="btn !min-h-[38px]"
                      onClick={() =>
                        void act(() =>
                          apiPost("/api/agents", {
                            agentUpdate: { id: x.id, active: !x.active },
                          }),
                        )
                      }
                    >
                      {x.active ? t("settings.skillDisable") : t("settings.skillEnable")}
                    </button>
                    <button
                      type="button"
                      className="btn-danger !min-h-[38px]"
                      onClick={() => {
                        if (window.confirm(`${t("files.confirmDelete")} ${x.name}`))
                          void act(() => apiPost("/api/agents", { agentDelete: x.id }));
                      }}
                    >
                      {t("common.delete")}
                    </button>
                  </span>
                </div>
              ))}
            </>
          )}
        </section>

        <section className="card">
          <h3 className="font-semibold mb-2">{t("overview.kanban")}</h3>
          <div className="flex flex-wrap gap-2 mb-3">
            <input
              className="input !mt-0 flex-1 min-w-[180px]"
              placeholder={t("overview.kanbanNewTitle")}
              aria-label={t("overview.kanbanNewTitle")}
              value={kTitle}
              onChange={(e) => setKTitle(e.target.value)}
            />
            <select
              className="input !mt-0 !w-auto"
              aria-label={t("overview.kanban")}
              value={kStatus}
              onChange={(e) => setKStatus(e.target.value)}
            >
              {COLS.map((col) => (
                <option key={col} value={col}>
                  {colLabel(col)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                void act(async () => {
                  if (!kTitle.trim()) throw new Error(t("errors.titleRequired"));
                  await apiPost("/api/kanban", {
                    create: { title: kTitle.trim(), status: kStatus },
                  });
                  setKTitle("");
                })
              }
            >
              {t("overview.kanbanAdd")}
            </button>
          </div>
          {!a ? (
            failed.has("a") ? (
              unavailable
            ) : (
              <p className="note">{t("common.loading")}</p>
            )
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              {COLS.map((col, ci) => (
                <div
                  key={col}
                  className="rounded-xl border border-line bg-panel2/60 p-3 min-h-[120px]"
                >
                  <h4 className="text-xs font-bold uppercase tracking-wide text-muted flex justify-between mb-2">
                    <span>{colLabel(col)}</span>
                    <span>{(a.kanban[col] || []).length}</span>
                  </h4>
                  {!(a.kanban[col] || []).length && (
                    <p className="note">{t("overview.kanbanEmpty")}</p>
                  )}
                  {(a.kanban[col] || []).map((card) => (
                    <article
                      key={card.id}
                      className="rounded-lg border border-line bg-panel p-2.5 mb-2"
                    >
                      <b className="text-sm break-words">
                        #{card.id} {card.title}
                      </b>
                      {card.description && <p className="note mt-1">{card.description}</p>}
                      <p className="note mt-1">
                        {card.agent
                          ? `${t("overview.kanbanAgent")}: ${card.agent}`
                          : t("overview.kanbanNoAgent")}
                      </p>
                      <div className="flex gap-1.5 mt-2">
                        {ci > 0 && (
                          <button
                            type="button"
                            className="btn !min-h-[36px] !px-2.5"
                            aria-label={`${t("common.moveBack")}: ${card.title}`}
                            onClick={() =>
                              void act(() =>
                                apiPost("/api/kanban", {
                                  move: { id: card.id, status: COLS[ci - 1] },
                                }),
                              )
                            }
                          >
                            ◀
                          </button>
                        )}
                        {ci < 2 && (
                          <button
                            type="button"
                            className="btn !min-h-[36px] !px-2.5"
                            aria-label={`${t("common.moveForward")}: ${card.title}`}
                            onClick={() =>
                              void act(() =>
                                apiPost("/api/kanban", {
                                  move: { id: card.id, status: COLS[ci + 1] },
                                }),
                              )
                            }
                          >
                            ▶
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-danger !min-h-[36px] !px-2.5 ms-auto"
                          aria-label={`${t("common.delete")}: ${card.title}`}
                          onClick={() => {
                            if (window.confirm(`${t("files.confirmDelete")} ${card.title}`))
                              void act(() => apiPost("/api/kanban", { delete: card.id }));
                          }}
                        >
                          ×
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h3 className="font-semibold mb-2">{t("overview.hardware")}</h3>
          {!hw || !cost ? (
            failed.has("c") ? (
              unavailable
            ) : (
              <p className="note">{t("common.loading")}</p>
            )
          ) : (
            <dl className="text-sm space-y-2">
              <div>
                <dt className="text-muted inline">{t("overview.cpu")}: </dt>
                <dd className="inline" dir="ltr">
                  {hw.cpu.model} · {hw.cpu.cores} {t("overview.cores")} · {t("overview.load")}{" "}
                  {hw.cpu.loadAvg1m}
                </dd>
              </div>
              <div>
                <dt className="text-muted inline">{t("overview.ram")}: </dt>
                <dd className="inline">
                  {fmtBytes(hw.ram.freeBytes)} {t("overview.free")} / {fmtBytes(hw.ram.totalBytes)}
                  {hw.ram.usedRatio !== null && ` (${Math.round(hw.ram.usedRatio * 100)}%)`}
                </dd>
                {hw.ram.usedRatio !== null && (
                  <div
                    className="h-2 rounded-full bg-panel2 mt-1 overflow-hidden"
                    role="progressbar"
                    aria-label={t("overview.ram")}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(Math.max(0, Math.min(100, hw.ram.usedRatio * 100)))}
                  >
                    <div
                      className="h-full bg-gradient-to-r from-accent to-accent2"
                      style={{
                        width: `${Math.max(0, Math.min(100, hw.ram.usedRatio * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </div>
              <div>
                <dt className="text-muted inline">{t("overview.disk")}: </dt>
                <dd className="inline">
                  {"totalBytes" in hw.disk
                    ? `${fmtBytes(hw.disk.freeBytes)} ${t("overview.free")} / ${fmtBytes(hw.disk.totalBytes)}`
                    : t("overview.notReadable")}
                </dd>
              </div>
              <div>
                <dt className="text-muted inline">{t("overview.temperature")}: </dt>
                <dd className="inline">
                  {hw.temperature.available
                    ? `${hw.temperature.value} ${hw.temperature.unit || "°C"}`
                    : t("overview.notReadable")}
                </dd>
              </div>
              <div>
                <dt className="text-muted inline">{t("overview.battery")}: </dt>
                <dd className="inline">
                  {hw.battery.available
                    ? `${hw.battery.value} ${hw.battery.unit || "%"}`
                    : t("overview.notReadable")}
                </dd>
              </div>
              <div className="pt-2 border-t border-line/60">
                <dt className="text-muted inline">{t("overview.costLimit")}: </dt>
                <dd className="inline">
                  {cost.enabled ? t("common.on") : t("common.off")} · {t("overview.spentToday")} $
                  {cost.spentUsd.toFixed(4)} / ${cost.limitUsd} {t("overview.limit")}
                  {cost.remainingUsd !== null &&
                    ` · ${t("overview.remaining")} $${cost.remainingUsd.toFixed(4)}`}{" "}
                  · {cost.state}
                </dd>
                {cost.enabled && cost.limitUsd > 0 && (
                  <div
                    className="h-2 rounded-full bg-panel2 mt-1 overflow-hidden"
                    role="progressbar"
                    aria-label={t("overview.costLimit")}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(
                      Math.max(0, Math.min(100, (cost.spentUsd / cost.limitUsd) * 100)),
                    )}
                  >
                    <div
                      className={`h-full ${cost.spentUsd >= cost.limitUsd ? "bg-red-500" : "bg-emerald-500"}`}
                      style={{
                        width: `${Math.max(0, Math.min(100, (cost.spentUsd / cost.limitUsd) * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </div>
              {s5 && (
                <div className="pt-2 border-t border-line/60 note">
                  {t("overview.googleServices")}: {googleConnected}/{googleTotal} ·{" "}
                  {t("overview.cronDue")}: {s5.cronDue ?? "—"} · {t("overview.osRunner")}:{" "}
                  {s5.osUpdate?.runnerBound
                    ? t("overview.runnerBound")
                    : t("overview.runnerNotBound")}
                </div>
              )}
            </dl>
          )}
        </section>

        <section className="card">
          <h3 className="font-semibold mb-2">{t("overview.models")}</h3>
          {!m ? (
            failed.has("m") ? (
              unavailable
            ) : (
              <p className="note">{t("common.loading")}</p>
            )
          ) : (
            <div className="text-sm space-y-3">
              <p className="note">
                {t("overview.providerOrder")}: <span dir="ltr">{m.providerOrder.join(" → ")}</span>
              </p>
              {Object.entries(m.providers).map(([p, pool]) => (
                <div key={p} className="border-b border-line/50 pb-2">
                  <b dir="ltr">{p}</b>{" "}
                  <span className={pool.configured ? "text-emerald-300" : "text-muted"}>
                    [{pool.configured ? t("common.configured") : t("common.notConfigured")}]
                  </span>{" "}
                  <span className="note">
                    {pool.poolSize} {t("overview.poolKeys")}
                  </span>
                  {(m.models[p] || []).length > 0 && (
                    <p className="note mt-1 break-words" dir="ltr">
                      {(m.models[p] || [])
                        .slice(0, 12)
                        .map((x) => `${x.id} (${x.tier}${x.estimated ? "~" : ""})`)
                        .join(", ")}
                    </p>
                  )}
                </div>
              ))}
              <p className="note">
                {t("overview.modelRefresh")}: {t("overview.lastRefresh")}{" "}
                {m.modelRefresh.lastAt && !Number.isNaN(Date.parse(m.modelRefresh.lastAt))
                  ? new Date(m.modelRefresh.lastAt).toLocaleString(LANG_META[lang].bcp47)
                  : "—"}{" "}
                · {t("overview.nextRefresh")}{" "}
                {m.modelRefresh.nextAt && !Number.isNaN(Date.parse(m.modelRefresh.nextAt))
                  ? new Date(m.modelRefresh.nextAt).toLocaleString(LANG_META[lang].bcp47)
                  : "—"}{" "}
                · {t("terminal.hostGate")}:{" "}
                {m.terminal.hostGateOpen ? t("common.on") : t("common.off")} ·{" "}
                {t("overview.emergencyStop")}:{" "}
                {m.emergencyStop?.active ? t("common.active") : t("common.inactive")}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
