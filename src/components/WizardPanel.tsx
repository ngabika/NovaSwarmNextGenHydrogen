import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import type { Phase4a, WizardState } from "../lib/api";
import { LANGS, LANG_META, isLang, useI18n } from "../lib/i18n";
import type { Lang, MessageKey } from "../lib/i18n";
import { useErrorText } from "../lib/ui";

const STEP_KEYS: Record<string, MessageKey> = {
  language: "wizard.step.language",
  provider: "wizard.step.provider",
  telegram: "wizard.step.telegram",
  intro: "wizard.step.intro",
  firstAgent: "wizard.step.firstAgent",
  hostGate: "wizard.step.hostGate",
};

export default function WizardPanel({ onChanged }: { onChanged: () => Promise<void> }) {
  const { t, lang, setLang } = useI18n();
  const errText = useErrorText();
  const [a, setA] = useState<Phase4a | null>(null);
  const [w, setW] = useState<WizardState | null>(null);
  const [err, setErr] = useState("");
  const [selLang, setSelLang] = useState<Lang>(lang);
  const [provider, setProvider] = useState("gemini");
  const [apiKey, setApiKey] = useState("");
  const [ollamaOnly, setOllamaOnly] = useState(false);
  const [ollamaUrl, setOllamaUrl] = useState("");
  const [ollamaModel, setOllamaModel] = useState("");
  const [tgToken, setTgToken] = useState("");
  const [tgChatId, setTgChatId] = useState("");
  const [intro, setIntro] = useState("");
  const [archetype, setArchetype] = useState<string | null>(null);
  const [customName, setCustomName] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [pa, pw] = await Promise.all([
        apiGet<Phase4a>("/api/phase4a"),
        apiGet<{ wizard: WizardState }>("/api/wizard"),
      ]);
      setA(pa);
      setW(pw.wizard);
      if (isLang(pa.language)) setSelLang(pa.language);
      setOllamaUrl(pa.ollamaUrl || "");
      setOllamaModel(pa.ollamaModel || "");
      const rec = (pa.archetypes || []).find((x) => x.recommended);
      if (rec) setArchetype((prev) => prev ?? rec.id);
      setErr("");
    } catch (e) {
      setErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    // Dupla kattintás a Tovább gombra sorrend-kapu hibát mutatott
    // sikeres lépés után is.
    if (busy) return false;
    setBusy(true);
    setErr("");
    try {
      await apiPost("/api/wizard", body);
      await load();
      await onChanged();
      return true;
    } catch (e) {
      setErr(errText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!w || !a)
    return (
      <section className="card">
        <h2 className="text-lg font-semibold mb-2">🧭 {t("wizard.title")}</h2>
        <p className="note">{err || t("common.loading")}</p>
      </section>
    );

  return (
    <section className="card">
      <h2 className="text-lg font-semibold mb-1">🧭 {t("wizard.title")}</h2>
      <p className="note mb-3">{t("wizard.note")}</p>
      <ol className="flex flex-wrap gap-1.5 mb-4">
        {w.steps.map((s, i) => {
          const done = w.done || w.completed.includes(s);
          const now = !w.done && s === w.stepName;
          return (
            <li
              key={s}
              aria-current={now ? "step" : undefined}
              className={`flex-1 basis-[30%] sm:basis-0 text-center text-xs px-2 py-2 rounded-xl border ${
                done
                  ? "border-emerald-800 bg-emerald-950/50 text-emerald-200"
                  : now
                    ? "border-accent bg-accent/20 text-white font-bold"
                    : "border-line bg-panel2 text-muted"
              }`}
            >
              {done ? "✓ " : now ? "▶ " : ""}
              {i + 1}. {t(STEP_KEYS[s] || "common.unknown")}
            </li>
          );
        })}
      </ol>
      <div className="h-2 rounded-full bg-panel2 overflow-hidden mb-4" aria-hidden>
        <div
          className="h-full bg-gradient-to-r from-accent to-accent2 transition-all"
          style={{
            width: `${Math.min(100, (w.done ? 1 : w.completed.length / Math.max(1, w.steps.length)) * 100)}%`,
          }}
        />
      </div>

      {w.done ? (
        <div>
          <h3 className="font-semibold mb-2">✅ {t("wizard.doneTitle")}</h3>
          <ul className="note space-y-1 mb-4">
            <li>
              {t("wizard.summaryLanguage")}: {w.language || "—"}
            </li>
            <li>
              {t("wizard.summaryProvider")}: {w.provider || "—"} ({w.providerMode || "—"})
            </li>
            <li>
              {t("wizard.summaryTelegram")}: {w.telegram || "—"}
            </li>
            <li>
              {t("wizard.summaryFirstAgent")}: {w.firstAgentId == null ? "—" : `#${w.firstAgentId}`}
            </li>
            <li>
              {t("wizard.summaryHostGate")}: {w.hostGate ? t("common.on") : t("common.off")}
            </li>
          </ul>
          <button
            type="button"
            className="btn-danger"
            onClick={async () => {
              if (!confirm(t("wizard.resetConfirm"))) return;
              if (await post({ reset: true })) {
                // Újrakezdés után a régi bemutatkozás/kulcsmezők ne
                // maradjanak kitöltve a következő futáshoz.
                setIntro("");
                setApiKey("");
                setTgToken("");
                setTgChatId("");
                setCustomName("");
                setCustomRole("");
                setCustomPrompt("");
                setArchetype(null);
              }
            }}
          >
            {t("wizard.reset")}
          </button>
        </div>
      ) : w.stepName === "language" ? (
        <div>
          <h3 className="font-semibold mb-2">{t("wizard.step.language")} (11)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 mb-4">
            {LANGS.map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={selLang === code}
                className={`btn !min-h-[52px] text-base ${
                  selLang === code ? "!border-accent bg-accent/20" : ""
                }`}
                onClick={() => setSelLang(code)}
              >
                {LANG_META[code].name} ({code})
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={async () => {
              if (await post({ step: "language", language: selLang })) setLang(selLang);
            }}
          >
            {t("common.next")}
          </button>
        </div>
      ) : w.stepName === "provider" ? (
        <div>
          <h3 className="font-semibold mb-1">{t("wizard.step.provider")}</h3>
          <p className="note mb-2">{t("wizard.providerNote")}</p>
          <label className="label">
            {t("common.provider")}
            <select
              className="input"
              value={provider}
              disabled={ollamaOnly}
              onChange={(e) => setProvider(e.target.value)}
            >
              {["gemini", "openai", "anthropic", "openrouter", "bedrock"].map((p) => (
                <option key={p} value={p}>
                  {p}
                  {a.providerKeysConfigured[p] ? ` — ${t("wizard.keyConfigured")} ✓` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="label">
            {t("wizard.apiKey")}
            <input
              type="password"
              className="input"
              autoComplete="off"
              disabled={ollamaOnly}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2.5 my-3 text-sm cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#4da3ff]"
              checked={ollamaOnly}
              onChange={(e) => setOllamaOnly(e.target.checked)}
            />
            {t("wizard.ollamaOnly")}
          </label>
          <label className="label">
            {t("wizard.ollamaUrl")}
            <input
              className="input"
              dir="ltr"
              value={ollamaUrl}
              onChange={(e) => setOllamaUrl(e.target.value)}
            />
          </label>
          <label className="label">
            {t("wizard.ollamaModel")}
            <input
              className="input"
              dir="ltr"
              value={ollamaModel}
              onChange={(e) => setOllamaModel(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={async () => {
              const ok = await post(
                ollamaOnly
                  ? {
                      step: "provider",
                      ollamaOnly: true,
                      ollamaUrl: ollamaUrl.trim(),
                      ollamaModel: ollamaModel.trim(),
                    }
                  : { step: "provider", provider, apiKey: apiKey.trim() },
              );
              // Hibánál a hosszú kulcsot ne kelljen újra beírni.
              if (ok) setApiKey("");
            }}
          >
            {t("common.next")}
          </button>
        </div>
      ) : w.stepName === "telegram" ? (
        <div>
          <h3 className="font-semibold mb-2">{t("wizard.telegramOptional")}</h3>
          <label className="label">
            {t("wizard.telegramToken")}
            <input
              type="password"
              className="input"
              autoComplete="off"
              value={tgToken}
              onChange={(e) => setTgToken(e.target.value)}
            />
          </label>
          <label className="label">
            {t("wizard.telegramChatId")}
            <input
              className="input"
              dir="ltr"
              value={tgChatId}
              onChange={(e) => setTgChatId(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={async () => {
                const ok = await post({
                  step: "telegram",
                  token: tgToken.trim(),
                  chatId: tgChatId.trim(),
                });
                if (ok) setTgToken("");
              }}
            >
              {t("common.save")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void post({ step: "telegram", skip: true })}
            >
              {t("common.skip")}
            </button>
          </div>
        </div>
      ) : w.stepName === "intro" ? (
        <div>
          <h3 className="font-semibold mb-1">{t("wizard.step.intro")}</h3>
          <p className="note mb-2">{t("wizard.introNote")}</p>
          <textarea
            className="input min-h-[120px]"
            aria-label={t("wizard.step.intro")}
            placeholder={t("wizard.introPlaceholder")}
            value={intro}
            onChange={(e) => setIntro(e.target.value)}
          />
          <p className="note my-2">
            {intro.trim().length} {t("common.characters")}
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void post({ step: "intro", text: intro.trim() })}
          >
            {t("common.next")}
          </button>
        </div>
      ) : w.stepName === "firstAgent" ? (
        <div>
          <h3 className="font-semibold mb-2">{t("wizard.step.firstAgent")}</h3>
          {w.recommendation && (
            <p className="note mb-2">
              {t("wizard.recommendation")}: {w.recommendation.archetype} — {w.recommendation.reason}
            </p>
          )}
          <div className="grid gap-2.5 sm:grid-cols-2 mb-4">
            {(a.archetypes || []).map((arch) => (
              <button
                key={arch.id}
                type="button"
                aria-pressed={archetype === arch.id}
                className={`btn !justify-start text-start !p-4 h-full ${
                  archetype === arch.id ? "!border-accent bg-accent/20" : ""
                }`}
                onClick={() => setArchetype(arch.id)}
              >
                <span>
                  {arch.recommended && (
                    <span className="inline-block text-[11px] font-extrabold uppercase tracking-wide text-emerald-200 bg-emerald-950 border border-emerald-800 rounded-full px-2 py-0.5 mb-1.5">
                      {t("common.recommended")}
                    </span>
                  )}
                  <b className="block text-base">{arch.name}</b>
                  <span className="note">{arch.role}</span>
                </span>
              </button>
            ))}
          </div>
          <h4 className="font-semibold">{t("wizard.customAgent")}</h4>
          <label className="label">
            {t("wizard.customName")}
            <input
              className="input"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
            />
          </label>
          <label className="label">
            {t("wizard.customRole")}
            <input
              className="input"
              value={customRole}
              onChange={(e) => setCustomRole(e.target.value)}
            />
          </label>
          <label className="label">
            {t("wizard.customPrompt")}
            <textarea
              className="input min-h-[100px]"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => {
              // Fél kitöltött saját ágens (csak név vagy csak prompt)
              // korábban üres mezővel ment a szerverre.
              if (Boolean(customName.trim()) !== Boolean(customPrompt.trim()))
                setErr(t("wizard.chooseArchetype"));
              else if (customName.trim() && customPrompt.trim())
                void post({
                  step: "firstAgent",
                  name: customName.trim(),
                  role: customRole.trim(),
                  systemPrompt: customPrompt.trim(),
                });
              else if (!archetype) setErr(t("wizard.chooseArchetype"));
              else void post({ step: "firstAgent", archetype });
            }}
          >
            {t("common.next")}
          </button>
        </div>
      ) : w.stepName === "hostGate" ? (
        <div>
          <h3 className="font-semibold mb-1">{t("wizard.step.hostGate")}</h3>
          <p className="note mb-3">{t("wizard.hostGateNote")}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              onClick={() => void post({ step: "hostGate", allow: true })}
            >
              {t("wizard.hostGateYes")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void post({ step: "hostGate", allow: false })}
            >
              {t("wizard.hostGateNo")}
            </button>
          </div>
        </div>
      ) : (
        <p className="note" role="alert">
          {t("errors.generic")} ({w.stepName || t("common.unknown")})
        </p>
      )}
      {err && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {err}
        </p>
      )}
    </section>
  );
}
