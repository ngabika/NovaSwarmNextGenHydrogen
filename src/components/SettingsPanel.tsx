import { useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import type { DreamingPreview, Settings } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { Toggle, useErrorText } from "../lib/ui";

export default function SettingsPanel({
  settings,
  reload,
}: {
  settings: Settings;
  reload: () => Promise<void>;
}) {
  const { t } = useI18n();
  const errText = useErrorText();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [dreamOut, setDreamOut] = useState("");
  // Űrlap állapot: szerverről szinkronizálódik, kulcsmezők mindig üresek
  // (a kulcs sosem jön vissza, csak placeholder jelzi a meglétét).
  const [form, setForm] = useState({
    rootAccess: false,
    skillsEnabled: true,
    autoMcpEnabled: true,
    dreamingEnabled: true,
    dreamingHour: 3,
    dreamingCapUsd: 0.5,
    haUrl: "",
    routerType: "auto",
    routerHost: "",
    routerUser: "",
    lanWatchEnabled: true,
  });
  const [secrets, setSecrets] = useState({
    bedrockKey: "",
    geminiKey: "",
    newPassword: "",
    haToken: "",
    routerPassword: "",
  });
  const [mcpName, setMcpName] = useState("");
  const [mcpCommand, setMcpCommand] = useState("");
  const [mcpApproved, setMcpApproved] = useState(false);
  const [opsOut, setOpsOut] = useState("");
  const [cronName, setCronName] = useState("");
  const [cronAction, setCronAction] = useState("/status");
  const [mcpSecretName, setMcpSecretName] = useState("");
  const [mcpSecretValue, setMcpSecretValue] = useState("");
  const [mcpOut, setMcpOut] = useState("");
  const [busy, setBusy] = useState(false);
  const prevServerForm = useRef<Record<string, unknown> | null>(null);

  useEffect(() => {
    const serverForm = {
      rootAccess: settings.rootAccess,
      skillsEnabled: settings.skillsEnabled,
      autoMcpEnabled: settings.autoMcpEnabled,
      dreamingEnabled: settings.dreamingEnabled,
      dreamingHour: settings.dreamingHour,
      dreamingCapUsd: settings.dreamingCapUsd,
      haUrl: settings.haUrl || "",
      routerType: settings.routerType || "auto",
      routerHost: settings.routerHost || "",
      routerUser: settings.routerUser || "",
      lanWatchEnabled: settings.lanWatchEnabled,
    };
    const prev = prevServerForm.current;
    prevServerForm.current = serverForm;
    // Mentetlen szerkesztést nem írhat felül egy háttér-reload
    // (skill kapcsolás, nyelvváltás, chat utáni settings frissítés):
    // csak a felhasználó által nem érintett mezők szinkronizálódnak.
    setForm((cur) => {
      if (!prev) return serverForm;
      const next = { ...cur };
      for (const k of Object.keys(serverForm) as Array<keyof typeof serverForm>) {
        if (cur[k] === prev[k]) (next as Record<string, unknown>)[k] = serverForm[k];
      }
      return next;
    });
  }, [settings]);

  const run = async (fn: () => Promise<string>) => {
    // Dupla kattintás: két mentés / két token-generálás (az első token
    // azonnal érvénytelen lenne) / két törlés ellen.
    if (busy) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      setMsg(await fn());
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      // A number mezők min/max attribútuma gépelésnél nem kényszerít:
      // üres mező NaN, 99-es óra is elment volna a szerverre.
      if (
        !Number.isInteger(form.dreamingHour) ||
        form.dreamingHour < 0 ||
        form.dreamingHour > 23 ||
        !Number.isFinite(form.dreamingCapUsd) ||
        form.dreamingCapUsd < 0 ||
        form.dreamingCapUsd > 5
      )
        throw new Error(t("errors.invalidValue"));
      const body: Record<string, unknown> = { ...form };
      if (secrets.haToken.trim()) body.haToken = secrets.haToken.trim();
      if (secrets.routerPassword) body.routerPassword = secrets.routerPassword;
      if (secrets.bedrockKey.trim()) body.bedrockKey = secrets.bedrockKey.trim();
      if (secrets.geminiKey.trim()) body.geminiKey = secrets.geminiKey.trim();
      if (secrets.newPassword) body.newPassword = secrets.newPassword;
      await apiPost("/api/settings", body);
      setSecrets({
        bedrockKey: "",
        geminiKey: "",
        newPassword: "",
        haToken: "",
        routerPassword: "",
      });
      await reload();
      return `${t("common.saved")} :)`;
    });

  const keyPh = (has: boolean) =>
    has ? t("settings.keySetPlaceholder") : t("settings.keyMissingPlaceholder");

  return (
    <div>
      <h2 className="text-lg font-semibold mb-3">⚙ {t("settings.title")}</h2>
      {(msg || err) && (
        <p
          role={err ? "alert" : "status"}
          className={`mb-3 text-sm ${err ? "text-red-300" : "text-emerald-300"}`}
        >
          {err || msg}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section className="card">
          <h3 className="font-semibold">{t("settings.accessKeys")}</h3>
          <Toggle
            label={t("settings.rootAccess")}
            checked={form.rootAccess}
            onChange={(v) => setForm({ ...form, rootAccess: v })}
          />
          <label className="label">
            {t("settings.bedrockKey")}
            <input
              type="password"
              className="input"
              autoComplete="off"
              placeholder={keyPh(settings.hasBedrockKey)}
              value={secrets.bedrockKey}
              onChange={(e) => setSecrets({ ...secrets, bedrockKey: e.target.value })}
            />
          </label>
          <label className="label">
            {t("settings.geminiKey")}
            <input
              type="password"
              className="input"
              autoComplete="off"
              placeholder={keyPh(settings.hasGeminiKey)}
              value={secrets.geminiKey}
              onChange={(e) => setSecrets({ ...secrets, geminiKey: e.target.value })}
            />
          </label>
          <label className="label">
            {t("settings.newPassword")}
            <input
              type="password"
              className="input"
              autoComplete="new-password"
              value={secrets.newPassword}
              onChange={(e) => setSecrets({ ...secrets, newPassword: e.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-2 mt-2">
            <button type="button" className="btn-primary" onClick={() => void save()}>
              {t("common.save")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                void run(async () => {
                  const d = await apiPost<Settings>("/api/settings", { generateApiToken: true });
                  setApiToken(d.apiToken || "");
                  await reload();
                  return "";
                })
              }
            >
              {t("settings.generateToken")}
            </button>
          </div>
          {apiToken && (
            <p className="note mt-3 break-all">
              {t("settings.tokenOnce")} <code dir="ltr">{apiToken}</code>{" "}
              <button
                type="button"
                className="btn !min-h-[36px] !px-3 ms-1"
                onClick={async () => {
                  // LAN-on http:// címen a Clipboard API nem elérhető
                  // (nem secure context): fallback + őszinte hiba kell,
                  // nem néma semmi.
                  try {
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(apiToken);
                    } else {
                      const ta = document.createElement("textarea");
                      ta.value = apiToken;
                      ta.style.position = "fixed";
                      ta.style.opacity = "0";
                      document.body.append(ta);
                      ta.select();
                      const ok = document.execCommand("copy");
                      ta.remove();
                      if (!ok) throw new Error("copy");
                    }
                    setMsg(t("common.copied"));
                  } catch {
                    setErr(t("common.copyFailed"));
                  }
                }}
              >
                {t("common.copy")}
              </button>
            </p>
          )}
        </section>

        <section className="card">
          <h3 className="font-semibold">{t("settings.skills")}</h3>
          <Toggle
            label={t("settings.skillsAuto")}
            checked={form.skillsEnabled}
            onChange={(v) => setForm({ ...form, skillsEnabled: v })}
          />
          <div>
            {settings.skills.map((sk) => (
              <div
                key={sk.name}
                className="flex items-center justify-between gap-2 py-2 border-b border-line/50"
              >
                <span className="text-sm break-words">
                  <b>{sk.name}</b> v{sk.version} [{sk.enabled ? t("common.on") : t("common.off")}]{" "}
                  <span className="text-muted">{sk.description}</span>
                  {sk.error && <span className="text-red-300"> — {sk.error}</span>}
                </span>
                <button
                  type="button"
                  className="btn shrink-0 !min-h-[38px]"
                  onClick={() =>
                    void run(async () => {
                      await apiPost("/api/settings", {
                        skillToggle: { name: sk.name, on: !sk.enabled },
                      });
                      await reload();
                      return `${t("common.saved")} :)`;
                    })
                  }
                >
                  {sk.enabled ? t("settings.skillDisable") : t("settings.skillEnable")}
                </button>
              </div>
            ))}
            {!settings.skills.length && <p className="note">{t("common.empty")}</p>}
          </div>
        </section>

        <section className="card">
          <h3 className="font-semibold">{t("settings.mcpServers")}</h3>
          <Toggle
            label={t("settings.autoMcp")}
            checked={form.autoMcpEnabled}
            onChange={(v) => setForm({ ...form, autoMcpEnabled: v })}
          />
          <div>
            {settings.mcpServers.map((name) => (
              <div
                key={name}
                className="flex items-center justify-between gap-2 py-2 border-b border-line/50"
              >
                <span className="text-sm">MCP: {name}</span>
                <button
                  type="button"
                  className="btn-danger shrink-0 !min-h-[38px]"
                  onClick={() => {
                    if (!window.confirm(`${t("files.confirmDelete")} ${name}`)) return;
                    void run(async () => {
                      await apiPost("/api/settings", { mcpRemove: name });
                      await reload();
                      return `${t("common.saved")} :)`;
                    });
                  }}
                >
                  {t("common.delete")}
                </button>
              </div>
            ))}
            {!settings.mcpServers.length && <p className="note">{t("common.empty")}</p>}
          </div>
          <label className="label">
            {t("settings.mcpName")}
            <input
              className="input"
              placeholder={t("settings.mcpNamePlaceholder")}
              value={mcpName}
              onChange={(e) => setMcpName(e.target.value)}
            />
          </label>
          <label className="label">
            {t("settings.mcpCommand")}
            <input
              className="input"
              dir="ltr"
              placeholder={t("settings.mcpCommandPlaceholder")}
              value={mcpCommand}
              onChange={(e) => setMcpCommand(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() =>
              void run(async () => {
                if (!mcpName.trim() || !mcpCommand.trim())
                  throw new Error(t("errors.requiredFields"));
                await apiPost("/api/settings", {
                  mcpAdd: {
                    name: mcpName.trim(),
                    command: mcpCommand.trim(),
                    approved: mcpApproved,
                  },
                });
                setMcpName("");
                setMcpCommand("");
                // A jóváhagyás egy szerverre szólt: a következő ne legyen
                // véletlenül előre jóváhagyva.
                setMcpApproved(false);
                await reload();
                return `${t("settings.mcpSaved")} :)`;
              })
            }
          >
            {t("settings.mcpAdd")}
          </button>
          <Toggle
            label={t("settings.mcpApproved")}
            checked={mcpApproved}
            onChange={setMcpApproved}
          />
          <button
            type="button"
            className="btn"
            onClick={() =>
              void run(async () => {
                const d = await apiGet<{ tools: Array<{ name: string }>; limit: string }>(
                  "/api/mcp/tools",
                );
                setMcpOut(
                  `${t("settings.mcpTools")}: ${d.tools.map((x) => x.name).join(", ") || "—"} · ${d.limit}`,
                );
                return "";
              })
            }
          >
            {t("settings.mcpTools")}
          </button>
          {mcpOut && <p className="note mt-2 break-words">{mcpOut}</p>}
          <label className="label">
            {t("settings.mcpSecretName")}
            <input
              className="input"
              dir="ltr"
              placeholder="INTEGRATION_KEY"
              value={mcpSecretName}
              onChange={(e) => setMcpSecretName(e.target.value)}
            />
          </label>
          <label className="label">
            {t("settings.mcpSecretValue")}
            <input
              type="password"
              className="input"
              autoComplete="off"
              value={mcpSecretValue}
              onChange={(e) => setMcpSecretValue(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() =>
              void run(async () => {
                if (!mcpSecretName.trim() || !mcpSecretValue)
                  throw new Error(t("errors.requiredFields"));
                await apiPost("/api/settings", {
                  mcpSecret: { name: mcpSecretName.trim(), value: mcpSecretValue },
                });
                setMcpSecretValue("");
                setMcpSecretName("");
                await reload();
                return `${t("settings.mcpSecretSaved")} :)`;
              })
            }
          >
            {t("settings.mcpSecretSave")}
          </button>
          {settings.mcpSecretNames.length > 0 && (
            <p className="note mt-2" dir="ltr">
              {settings.mcpSecretNames.join(", ")}
            </p>
          )}
        </section>

        <section className="card">
          <h3 className="font-semibold">{t("settings.dreaming")}</h3>
          <Toggle
            label={t("settings.dreamingScheduled")}
            checked={form.dreamingEnabled}
            onChange={(v) => setForm({ ...form, dreamingEnabled: v })}
          />
          <label className="label">
            {t("settings.dreamingHour")}
            <input
              type="number"
              min={0}
              max={23}
              className="input"
              value={form.dreamingHour}
              onChange={(e) => setForm({ ...form, dreamingHour: Number(e.target.value) })}
            />
          </label>
          <label className="label">
            {t("settings.dreamingCap")}
            <input
              type="number"
              min={0}
              max={5}
              step={0.1}
              className="input"
              value={form.dreamingCapUsd}
              onChange={(e) => setForm({ ...form, dreamingCapUsd: Number(e.target.value) })}
            />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() =>
              void run(async () => {
                const d = await apiGet<DreamingPreview>("/api/dreaming");
                setDreamOut(
                  `${t("settings.dreaming")} ${d.enabled ? t("common.on") : t("common.off")}, ${d.hour}h, cap $${d.capUsd}, ${t("settings.dreamingPlanned")}: ${d.plannedActions.join("; ")}`,
                );
                return "";
              })
            }
          >
            {t("settings.dreamingPreview")}
          </button>
          {dreamOut && <p className="note mt-2 text-emerald-200">{dreamOut}</p>}
          <p className="note mt-2">{t("settings.dreamingNote")}</p>
        </section>

        <section className="card">
          <h3 className="font-semibold">{t("settings.haTitle")}</h3>
          <label className="label">
            {t("settings.haUrl")}
            <input
              className="input"
              dir="ltr"
              placeholder="http://192.168.1.88:8123"
              value={form.haUrl}
              onChange={(e) => setForm({ ...form, haUrl: e.target.value })}
            />
          </label>
          <label className="label">
            {t("settings.haToken")}
            <input
              type="password"
              className="input"
              autoComplete="off"
              placeholder={keyPh(settings.hasHaToken)}
              value={secrets.haToken}
              onChange={(e) => setSecrets({ ...secrets, haToken: e.target.value })}
            />
          </label>
          <button type="button" className="btn-primary mt-1" onClick={() => void save()}>
            {t("common.save")}
          </button>
        </section>

        <section className="card">
          <h3 className="font-semibold">{t("settings.routerTitle")}</h3>
          <label className="label">
            {t("settings.routerType")}
            <select
              className="input"
              value={form.routerType}
              onChange={(e) => setForm({ ...form, routerType: e.target.value })}
            >
              <option value="auto">{t("settings.routerAuto")}</option>
              <option value="sagemcom">Sagemcom XMO</option>
              <option value="openwrt">OpenWrt ubus</option>
              <option value="unifi">UniFi</option>
              <option value="mikrotik">MikroTik</option>
              <option value="generic">{t("settings.routerGeneric")}</option>
            </select>
          </label>
          <label className="label">
            {t("settings.routerHost")}
            <input
              className="input"
              dir="ltr"
              placeholder="192.168.1.1"
              value={form.routerHost}
              onChange={(e) => setForm({ ...form, routerHost: e.target.value })}
            />
          </label>
          <label className="label">
            {t("settings.routerUser")}
            <input
              className="input"
              placeholder="admin"
              value={form.routerUser}
              onChange={(e) => setForm({ ...form, routerUser: e.target.value })}
            />
          </label>
          <label className="label">
            {t("settings.routerPassword")}
            <input
              type="password"
              className="input"
              autoComplete="off"
              placeholder={keyPh(settings.hasRouterPassword)}
              value={secrets.routerPassword}
              onChange={(e) => setSecrets({ ...secrets, routerPassword: e.target.value })}
            />
          </label>
          <button type="button" className="btn-primary mt-1" onClick={() => void save()}>
            {t("common.save")}
          </button>
          <p className="note mt-2">{t("settings.routerNote")}</p>
        </section>

        <section className="card">
          <h3 className="font-semibold">{t("settings.lanTitle")}</h3>
          <Toggle
            label={t("settings.lanWatch")}
            checked={form.lanWatchEnabled}
            onChange={(v) => setForm({ ...form, lanWatchEnabled: v })}
          />
          <p className="note">
            {t("settings.lanTrusted")}: {(settings.lanTrusted || []).length} ·{" "}
            {t("settings.lanAlerted")}: {(settings.lanAlerted || []).length} ·{" "}
            {t("settings.lanSeen")}: {(settings.lanDevices || []).length}
          </p>
          <div>
            {(settings.lanDevices || []).map((d) => {
              const trusted = (settings.lanTrusted || []).some(
                (m) => m.toLowerCase() === d.mac.toLowerCase(),
              );
              return (
                <div
                  key={d.mac}
                  className="flex items-center justify-between gap-2 py-2 border-b border-line/50"
                >
                  <span className="text-sm" dir="ltr">
                    {d.mac} {d.ip || ""}{" "}
                    {trusted && (
                      <span className="text-emerald-300">[{t("settings.lanIsTrusted")}]</span>
                    )}
                  </span>
                  {!trusted && (
                    <button
                      type="button"
                      className="btn shrink-0 !min-h-[38px]"
                      onClick={() =>
                        void run(async () => {
                          await apiPost("/api/settings", { lanTrust: [d.mac] });
                          await reload();
                          return `${t("common.saved")} :)`;
                        })
                      }
                    >
                      {t("settings.lanTrust")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" className="btn-primary mt-2" onClick={() => void save()}>
            {t("common.save")}
          </button>
        </section>

        <section className="card">
          <h3 className="font-semibold">📅 {t("settings.googleTitle")}</h3>
          <p className="note my-2">{t("settings.googleText")}</p>
          <GoogleSection settings={settings} run={run} reload={reload} />
        </section>
        <section className="card">
          <h3 className="font-semibold">{t("settings.backupOtaCron")}</h3>
          <p className="note">
            {t("settings.lastBackup")}:{" "}
            {String((settings as Record<string, unknown>).lastBackupAt || "—")}
          </p>
          <div className="flex flex-wrap gap-2 mt-2">
            <button
              type="button"
              className="btn"
              onClick={() =>
                void run(async () => {
                  const d = await apiPost<Record<string, unknown>>("/api/backup", {});
                  await reload();
                  return `${t("settings.lastBackup")}: ${String(d.lastBackupAt || "")} :)`;
                })
              }
            >
              {t("settings.backupNow")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                void run(async () => {
                  const d = await apiPost<Record<string, unknown>>("/api/ota/check", {});
                  setOpsOut(JSON.stringify(d));
                  return "";
                })
              }
            >
              {t("settings.otaCheck")}
            </button>
          </div>
          <label className="label">
            {t("settings.cronName")}
            <input
              className="input"
              value={cronName}
              onChange={(e) => setCronName(e.target.value)}
            />
          </label>
          <label className="label">
            {t("settings.cronAction")}
            <input
              className="input"
              dir="ltr"
              value={cronAction}
              onChange={(e) => setCronAction(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() =>
              void run(async () => {
                if (!cronName.trim() || !cronAction.trim())
                  throw new Error(t("errors.requiredFields"));
                await apiPost("/api/cron", {
                  job: {
                    name: cronName.trim(),
                    action: cronAction.trim(),
                    enabled: true,
                    schedule: { type: "daily", hour: 8, minute: 0 },
                  },
                });
                setCronName("");
                await reload();
                return `${t("common.saved")} :)`;
              })
            }
          >
            {t("settings.cronAdd")}
          </button>
          <div>
            {(
              (settings as Record<string, unknown>).cronJobs as
                Array<Record<string, unknown>> | undefined
            )?.map((j) => (
              <div
                key={String(j.id)}
                className="flex items-center justify-between gap-2 py-2 border-b border-line/50"
              >
                <span className="text-sm break-words">
                  <b>{String(j.name)}</b> {String(j.action)} · {String(j.label)}
                </span>
                <button
                  type="button"
                  className="btn-danger shrink-0 !min-h-[38px]"
                  onClick={() =>
                    void run(async () => {
                      await apiPost("/api/cron", { action: "delete", id: j.id });
                      await reload();
                      return `${t("common.saved")} :)`;
                    })
                  }
                >
                  {t("common.delete")}
                </button>
              </div>
            ))}
          </div>
          {opsOut && <p className="note mt-2 break-words">{opsOut}</p>}
        </section>
      </div>
    </div>
  );
}

// 0.9.19 Google bekötés: OAuth kliens adatok csak a felületen,
// titok írás-only (sosincs visszaadva), csatlakozás auth-url-lel,
// állapot csak sikeres probe után "csatlakozva".
function GoogleSection({
  settings,
  run,
  reload,
}: {
  settings: Settings;
  run: (fn: () => Promise<string>) => Promise<void>;
  reload: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [status, setStatus] = useState("");
  const g = settings as unknown as Record<string, unknown>;
  const prevGoogle = useRef<{ id: string; uri: string } | null>(null);
  const googleRef = useRef({ clientId, redirectUri });
  googleRef.current = { clientId, redirectUri };
  useEffect(() => {
    const next = {
      id: String(g.googleClientId || ""),
      uri: String(g.googleRedirectUri || ""),
    };
    const prev = prevGoogle.current;
    prevGoogle.current = next;
    // Háttér-reload ne írja felül a mentetlen Google mezőket.
    if (!prev || googleRef.current.clientId === prev.id) setClientId(next.id);
    if (!prev || googleRef.current.redirectUri === prev.uri) setRedirectUri(next.uri);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);
  const saveGoogle = () =>
    run(async () => {
      const body: Record<string, unknown> = {
        googleClientId: clientId.trim(),
        googleRedirectUri: redirectUri.trim(),
      };
      if (clientSecret.trim()) body.googleClientSecret = clientSecret.trim();
      await apiPost("/api/settings", body);
      setClientSecret("");
      await reload();
      return "Google ✓";
    });
  const connect = () => {
    // Az ablakot a kattintás gesztusában kell nyitni, különben a
    // popup-blocker az await utáni window.open-t elnyeli.
    const win = window.open("", "_blank", "noopener");
    return run(async () => {
      try {
        const d = await apiGet<{ url?: string; redirectUri?: string }>(
          "/api/phase5b/google/auth-url",
        );
        // Csak https célra navigálunk (javascript:/data: URL-t nem nyitunk).
        const url = d.url ? new URL(d.url) : null;
        if (!url || url.protocol !== "https:") throw new Error(t("errors.invalidValue"));
        if (win) win.location.href = url.href;
        else window.open(url.href, "_blank", "noopener");
        return `${t("settings.googleRedirect")}: ${d.redirectUri || ""}`;
      } catch (e) {
        win?.close();
        throw e;
      }
    });
  };
  const probe = () =>
    run(async () => {
      const d = await apiPost<Record<string, unknown>>("/api/phase5b/google/probe", {});
      const text = JSON.stringify(d.status ?? d).slice(0, 600);
      setStatus(text);
      await reload();
      return text;
    });
  const disconnect = () => {
    if (!window.confirm(`${t("files.confirmDelete")} Google`)) return Promise.resolve();
    return run(async () => {
      await apiPost("/api/phase5b/google/disconnect", {});
      await reload();
      return "Google ✕";
    });
  };
  return (
    <div className="space-y-3">
      <label className="label">
        {t("settings.googleClientId")}
        <input
          className="input"
          autoComplete="off"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
        />
      </label>
      <label className="label">
        {t("settings.googleSecret")}
        <input
          type="password"
          className="input"
          autoComplete="new-password"
          placeholder={g.hasGoogleClientSecret ? "••••••••" : ""}
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
        />
      </label>
      <label className="label">
        {t("settings.googleRedirect")}
        <input
          className="input"
          autoComplete="off"
          placeholder={`${window.location.origin}/api/phase5b/google/callback`}
          value={redirectUri}
          onChange={(e) => setRedirectUri(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => void saveGoogle()}>
          {t("common.save")}
        </button>
        <button type="button" className="btn-primary" onClick={() => void connect()}>
          {t("settings.googleConnect")}
        </button>
        <button type="button" className="btn" onClick={() => void probe()}>
          {t("settings.googleProbe")}
        </button>
        <button type="button" className="btn-danger" onClick={() => void disconnect()}>
          {t("settings.googleDisconnect")}
        </button>
      </div>
      {Array.isArray((g.googleChecklist as { steps?: unknown[] } | undefined)?.steps) && (
        <ol className="note space-y-1">
          {(
            g.googleChecklist as {
              steps: Array<{ id: string; done: boolean; label: string; hint: string }>;
            }
          ).steps.map((s) => (
            <li key={s.id}>
              {s.done ? "✅" : "⬜"} {s.label} — {s.hint}
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        className="btn"
        onClick={() =>
          void navigator.clipboard?.writeText(
            redirectUri.trim() || `${window.location.origin}/api/phase5b/google/callback`,
          )
        }
      >
        {t("settings.copyRedirect")}
      </button>
      {status && <p className="note break-all">{status}</p>}
    </div>
  );
}
