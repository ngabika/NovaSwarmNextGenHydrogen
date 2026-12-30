// NovaSwarm 0.9.3-B — modellkezelés (spec 11. + Kimenet 1.), terminál
// (spec 9. + Kimenet 5.), destruktív kapu + vészleállító (spec 8.3/8.4).
// Alapelvek (spec 3.): egy igazság-forrás (cfg), valós állapot nem ígéret
// (kvóta fejlécből vagy explicit "becsült" jelölés; PTY hiánya őszintén
// jelölve), kulcsérték SOSEM jelenik meg válaszban/logban/auditban.
// Külső tartalom = adat, nem utasítás. Nulla kötelező függőség:
// node-pty opcionális, ha elérhető valódi PTY, különben script(1) fallback.
import crypto from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { st, serverT } from "../i18n.js";
import { spawn } from "node:child_process";
import { WebSocketServer } from "ws";
import { ollamaStatus, probeOllama, recordOllamaProbe,
  recommendOllamaModel } from "./ollama.js";
import { errMsg, errCode } from "../state/index.js";
import type { NovaConfig, DynamicRecord, PhaseContext } from "../state/index.js";
export { ollamaStatus, probeOllama, recommendOllamaModel };

export const PHASE4B_VERSION = "0.9.41";
export const PROVIDERS = ["bedrock", "gemini", "openai", "anthropic",
  "openrouter", "ollama"];
export const phase4bHelp = (cfg?: NovaConfig) =>
  st(cfg?.language ?? ctx?.cfg?.language, "srv.help.phase4b");
export const PHASE4B_HELP = st("hu", "srv.help.phase4b");

let ctx: PhaseContext | null = null; // {cfg, audit, saveCfg, fetchImpl, sleep, now, hostGate,
                //  setLockdown, stopMcp, ptyImpl, spawnImpl, shell}
export function initPhase4b(c: PhaseContext) {
  ctx = c;
  const cfg = ctx!.cfg;
  if (!cfg.providerKeys || typeof cfg.providerKeys !== "object")
    cfg.providerKeys = {};
  for (const p of PROVIDERS)
    if (!Array.isArray(cfg.providerKeys[p])) cfg.providerKeys[p] = [];
  if (!cfg.providerKeyIndex || typeof cfg.providerKeyIndex !== "object")
    cfg.providerKeyIndex = {};
  if (!Array.isArray(cfg.providerOrder) || !cfg.providerOrder.length)
    cfg.providerOrder = ["bedrock", "gemini", "openrouter", "openai",
      "anthropic", "ollama"];
  if (typeof cfg.ollamaUrl !== "string") cfg.ollamaUrl = ""; // üres = nincs bekötve
  if (!cfg.ollamaModel) cfg.ollamaModel = "";
  if (!cfg.modelPriority || typeof cfg.modelPriority !== "object")
    cfg.modelPriority = {}; // provider -> [modelId, ...] manuális sorrend
  if (!cfg.discoveredModels || typeof cfg.discoveredModels !== "object")
    cfg.discoveredModels = {}; // provider -> [{id, tier, ...}]
  if (!cfg.modelRefresh || typeof cfg.modelRefresh !== "object")
    cfg.modelRefresh = { lastAt: null, intervalDays: 7 };
  if (!cfg.emergencyStop || typeof cfg.emergencyStop !== "object")
    cfg.emergencyStop = { active: false, at: null, source: null,
      agentsStopped: false, mcpStopped: false, terminalsStopped: 0 };
  probePty().catch(() => {}); // terminál-mód őszinte jelöléséhez
  return ctx;
}
const cfg = () => ctx!.cfg;
const audit = (e: string, d?: string) => { try { ctx?.audit?.(e, scrubSecrets(d ?? "")); } catch {} };
const fetchImpl = () => ctx?.fetchImpl || fetch;
const sleep = (ms: number) => ctx?.sleep ? ctx!.sleep!(ms)
  : new Promise((r) => setTimeout(r, ms));
const nowMs = () => ctx?.now ? ctx!.now!() : Date.now();

// ================= kulcs-pool (spec 11.1) =================
// Egy igazság-forrás: cfg.providerKeys[provider] a pool; a régi
// cfg.bedrockKey/cfg.geminiKey a pool első tagjaként számít (migráció
// nélkül, duplikáció kiszűrve), hogy a meglévő chat-út változatlan maradjon.
const LEGACY_KEY: Record<string, string> = { bedrock: "bedrockKey", gemini: "geminiKey" };
export function getKeys(provider: string) {
  const pool = [...(cfg().providerKeys?.[provider] || [])].filter(Boolean);
  const legacyField = LEGACY_KEY[provider];
  const legacy = legacyField ? String(cfg()[legacyField] || "") : "";
  if (legacy && !pool.includes(legacy)) pool.unshift(legacy);
  return pool;
}
export function addProviderKey(provider: string, key: string): DynamicRecord {
  if (!PROVIDERS.includes(provider)) return { ok: false, error: "ismeretlen szolgáltató: " + provider };
  if (provider === "ollama") return { ok: false, error: "Ollama lokális, nem kell kulcs" };
  const k = String(key || "").trim();
  if (!k) return { ok: false, error: "üres kulcs" };
  if (getKeys(provider).includes(k)) return { ok: false, error: "ez a kulcs már a poolban van" };
  cfg().providerKeys![provider] = [...(cfg().providerKeys![provider] || []), k];
  ctx!.saveCfg?.();
  audit("provider.key.add", `${provider} pool=${getKeys(provider).length}`);
  return { ok: true, provider, poolSize: getKeys(provider).length }; // érték nélkül
}
export function removeProviderKey(provider: string, index: number): DynamicRecord {
  const pool = cfg().providerKeys?.[provider] || [];
  if (!Number.isInteger(index) || index < 0 || index >= pool.length)
    return { ok: false, error: "nincs ilyen indexű kulcs a poolban (a legacy kulcs a régi mezőben törölhető)" };
  pool.splice(index, 1);
  ctx!.saveCfg?.();
  audit("provider.key.remove", `${provider} pool=${getKeys(provider).length}`);
  return { ok: true, provider, poolSize: getKeys(provider).length };
}
// Round-robin: minden hívás a következő kulcsot adja; index cfg-ben
// perzisztál (nem titok), így újraindítás után sem ugyanaz indul.
// Sérült (negatív/tört) perzisztált index sem adhat undefined kulcsot.
const keyIndex = (provider: string, len: number) => {
  const raw = Math.floor(Number(cfg().providerKeyIndex?.[provider]) || 0);
  return ((raw % len) + len) % len;
};
export function nextKey(provider: string) {
  const keys = getKeys(provider);
  if (!keys.length) return null;
  const i = keyIndex(provider, keys.length);
  cfg().providerKeyIndex![provider] = (i + 1) % keys.length;
  ctx!.saveCfg?.();
  return { key: keys[i], index: i, poolSize: keys.length }; // BELSŐ: key nem logolható
}
export function poolStatus() {
  return Object.fromEntries(PROVIDERS.map((p) => [p, {
    poolSize: getKeys(p).length,
    nextIndex: getKeys(p).length
      ? keyIndex(p, getKeys(p).length) : null,
    configured: p === "ollama" ? !!cfg().ollamaUrl : getKeys(p).length > 0,
    ...(p === "ollama" ? { state: ollamaStatus(cfg()).state } : {}),
  }]));
}
// Minden ismert kulcsérték kimaszkolása bármilyen kimenő szövegből.
export function scrubSecrets(text: string) {
  let s = String(text ?? "");
  for (const p of PROVIDERS) for (const k of getKeys(p))
    if (k.length >= 4) s = s.split(k).join("[kulcs elrejtve]");
  return s;
}

// ================= ár/kategória tábla (spec 11.2) =================
// A listázó végpontok jellemzően nem adnak árat: ez a karbantartott lokális
// mintázat-tábla BECSÜLT kategóriát ad (estimated:true), nem valós árat.
// OpenRouter válaszában van explicit pricing mező — ott az a mérvadó.
export const PRICE_PATTERNS = [
  { re: /:free$/i, tier: "free", inPer1M: 0, outPer1M: 0 },
  { re: /(flash-lite|nano|mini|haiku|small|tiny|1b|3b|7b|8b)/i, tier: "cheap", inPer1M: 0.1, outPer1M: 0.4 },
  { re: /(flash|sonnet|gpt-4o|llama.*70b|qwen.*32b|mistral-large)/i, tier: "standard", inPer1M: 0.5, outPer1M: 2 },
  { re: /(opus|gpt-5|o3|o4|pro\b|-pro|ultra|max)/i, tier: "strong", inPer1M: 3, outPer1M: 15 },
];
export const TIER_RANK: Record<string, number> = { free: 0, cheap: 1, standard: 2, strong: 3, unknown: 2 };
export function categorizeModel(provider: string, id: string | number, pricing: DynamicRecord | null = null) {
  if (provider === "ollama")
    return { tier: "free", inPer1M: 0, outPer1M: 0, estimated: false,
      source: "lokális (nincs API-díj)" };
  if (pricing && (pricing.prompt !== undefined || pricing.completion !== undefined)) {
    // OpenRouter: ár tokenenként, stringként. 0 = valóban ingyenes.
    const inPer1M = Number(pricing.prompt || 0) * 1e6;
    const outPer1M = Number(pricing.completion || 0) * 1e6;
    const tier = inPer1M === 0 && outPer1M === 0 ? "free"
      : outPer1M <= 1 ? "cheap" : outPer1M <= 6 ? "standard" : "strong";
    return { tier, inPer1M, outPer1M, estimated: false,
      source: "OpenRouter pricing mező" };
  }
  for (const p of PRICE_PATTERNS)
    if (p.re.test(String(id)))
      return { tier: p.tier, inPer1M: p.inPer1M, outPer1M: p.outPer1M,
        estimated: true, source: "lokális mintázat-tábla (becsült)" };
  return { tier: "unknown", inPer1M: null, outPer1M: null, estimated: true,
    source: "nincs mintázat (becsült: ismeretlen)" };
}

// ================= dinamikus modell-felfedezés (spec 11.2) =================
function listRequest(provider: string, key: string): [string, DynamicRecord] | null {
  switch (provider) {
    case "gemini": return ["https://generativelanguage.googleapis.com/v1beta/models",
      { headers: { "x-goog-api-key": key } }];
    case "openai": return ["https://api.openai.com/v1/models",
      { headers: { authorization: `Bearer ${key}` } }];
    case "anthropic": return ["https://api.anthropic.com/v1/models",
      { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } }];
    case "openrouter": return ["https://openrouter.ai/api/v1/models",
      { headers: key ? { authorization: `Bearer ${key}` } : {} }];
    case "ollama": return [`${String(cfg().ollamaUrl).replace(/\/+$/, "")}/api/tags`, {}];
    default: return null; // bedrock: bearer kulccsal nincs listázó végpont
  }
}
export function parseModelList(provider: string, data: DynamicRecord) {
  if (provider === "gemini")
    return (data.models || []).map((m: DynamicRecord) => ({
      id: String(m.name || "").replace(/^models\//, ""),
      displayName: m.displayName || "" })).filter((m: DynamicRecord) => m.id);
  if (provider === "ollama")
    return (data.models || []).map((m: DynamicRecord) => ({ id: m.name || m.model || "" }))
      .filter((m: DynamicRecord) => m.id);
  return (data.data || []).map((m: DynamicRecord) => ({ id: m.id || "",
    displayName: m.display_name || m.name || "",
    pricing: m.pricing || null })).filter((m: DynamicRecord) => m.id);
}
export async function discoverModels(provider: string, { freeOnly = false }: DynamicRecord = {}): Promise<DynamicRecord> {
  if (!PROVIDERS.includes(provider))
    return { ok: false, provider, error: "ismeretlen szolgáltató", models: [] };
  if (provider === "bedrock") {
    // Őszinte jelölés: SigV4 nélkül nem listázható, csak a beállított modell.
    const id = cfg().bedrockModel || "";
    const models = id ? [{ id, ...categorizeModel(provider, id) }] : [];
    return { ok: true, provider, source: "configured",
      note: "Bedrock bearer kulccsal nem listázható (SigV4 kellene); a beállított modell szerepel.",
      models: freeOnly ? models.filter((m) => m.tier === "free") : models };
  }
  if (provider === "ollama" && !cfg().ollamaUrl)
    return { ok: false, provider, models: [],
      error: "Ollama nincs bekötve (nincs URL beállítva)" };
  const pool = provider === "ollama" ? null : nextKey(provider);
  if (provider !== "ollama" && provider !== "openrouter" && !pool)
    return { ok: false, provider, error: "nincs kulcs a poolban", models: [] };
  const [url, opts] = listRequest(provider, pool?.key || "")!;
  try {
    const r = await fetchImpl()(url, { ...opts,
      signal: AbortSignal.timeout?.(15000) });
    const data = (await r.json().catch(() => ({}))) as DynamicRecord;
    if (!r.ok) {
      if (provider === "ollama") recordOllamaProbe({ ok: false,
        state: "unreachable", label: "Ollama: elérhetetlen (a probe hibázott)",
        configured: true, url: String(cfg().ollamaUrl).replace(/\/+$/, ""),
        model: cfg().ollamaModel || "", models: [],
        checkedAt: new Date().toISOString(), error: `HTTP ${r.status}` });
      return { ok: false, provider, models: [],
        error: scrubSecrets(`HTTP ${r.status}: ${data.error?.message || data.message || ""}`.trim()) }; }
    noteQuota(provider, r.headers as unknown as DynamicRecord);
    let models = parseModelList(provider, data)
      .map((m: DynamicRecord) => ({ id: m.id, displayName: m.displayName || "",
        ...categorizeModel(provider, m.id, m.pricing) }));
    if (provider === "ollama") recordOllamaProbe({ ok: true,
      state: "connected", label: "Ollama: csatlakozva (sikeres /api/tags probe)",
      configured: true, url: String(cfg().ollamaUrl).replace(/\/+$/, ""),
      model: cfg().ollamaModel || "", models: models.map((m: DynamicRecord) => m.id),
      checkedAt: new Date().toISOString(), error: null });
    if (freeOnly) models = models.filter((m: DynamicRecord) => m.tier === "free");
    return { ok: true, provider, source: "api", keyIndex: pool?.index ?? null, models };
  } catch (e) {
    if (provider === "ollama") recordOllamaProbe({ ok: false,
      state: "unreachable", label: "Ollama: elérhetetlen (a probe hibázott)",
      configured: true, url: String(cfg().ollamaUrl).replace(/\/+$/, ""),
      model: cfg().ollamaModel || "", models: [],
      checkedAt: new Date().toISOString(),
      error: (e as Error).name === "TimeoutError" ? "időtúllépés" : errMsg(e) });
    return { ok: false, provider, models: [],
      error: scrubSecrets((e as Error).name === "TimeoutError" ? "időtúllépés" : errMsg(e)) };
  }
}

// ================= heti frissítés + manuális prioritás (11.3) =================
const refreshIntervalDays = () => {
  const d = Number(cfg().modelRefresh?.intervalDays);
  return Number.isFinite(d) && d > 0 ? d : 7;
};
export function refreshDue(at = nowMs()) {
  const { lastAt } = cfg().modelRefresh ?? {};
  const last = lastAt ? Date.parse(lastAt) : NaN;
  if (!Number.isFinite(last)) return true; // sérült időpont: frissítendő
  return at - last >= refreshIntervalDays() * 864e5;
}
export function nextRefreshAt() {
  const { lastAt } = cfg().modelRefresh ?? {};
  const last = lastAt ? Date.parse(lastAt) : NaN;
  return Number.isFinite(last)
    ? new Date(last + refreshIntervalDays() * 864e5).toISOString() : null;
}
export async function refreshModels(source = "manual"): Promise<DynamicRecord> {
  const results: Record<string, DynamicRecord> = {};
  for (const p of PROVIDERS) {
    if (p !== "ollama" && p !== "openrouter" && !getKeys(p).length) {
      results[p] = { ok: false, error: "nincs kulcs", count: 0 }; continue;
    }
    const r = await discoverModels(p);
    results[p] = { ok: r.ok, error: r.error || null, count: r.models.length };
    if (r.ok) cfg().discoveredModels![p] = r.models;
  }
  cfg().modelRefresh!.lastAt = new Date(nowMs()).toISOString();
  ctx!.saveCfg?.();
  audit("models.refresh", `${source}: ` +
    PROVIDERS.map((p) => `${p}=${results[p]?.count}`).join(" "));
  return { ok: true, at: cfg().modelRefresh!.lastAt, results };
}
export function startModelRefreshScheduler(checkMs = 3600e3) {
  const tick = () => { if (refreshDue()) refreshModels("weekly").catch(() => {}); };
  const t = setInterval(tick, checkMs);
  t.unref?.();
  return () => clearInterval(t);
}
export function setManualPriority(provider: string, modelIds: string[]): DynamicRecord {
  if (!PROVIDERS.includes(provider))
    return { ok: false, error: "ismeretlen szolgáltató" };
  if (!Array.isArray(modelIds))
    return { ok: false, error: "modellista tömb kell legyen" };
  const list = [...new Set(modelIds.map(String).filter(Boolean))];
  if (list.length) cfg().modelPriority![provider] = list;
  else delete cfg().modelPriority![provider];
  ctx!.saveCfg?.();
  audit("models.priority", `${provider}: ${list.join(",") || "(automatikus)"}`);
  return { ok: true, provider, manual: list.length ? list : null };
}
// Manuális sorrend felülírja az automatikust; a többi kategória szerint.
export function effectiveModels(provider: string) {
  const models = [...(cfg().discoveredModels![provider] || [])];
  const manual = cfg().modelPriority![provider] || [];
  const rank = (m: DynamicRecord) => {
    const i = manual.indexOf(m.id);
    return i >= 0 ? i - 1000 : TIER_RANK[m.tier] ?? 2;
  };
  return models.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
}

// ================= feladat-allokáció (spec 11.4) =================
export function classifyTask(text: string) {
  const t = String(text || "");
  if (t.length > 1200) return "complex";
  return /(kód|code|debug|hiba|architekt|tervez|refaktor|biztonság|elemz|összetett|algoritmus)/i
    .test(t) ? "complex" : "simple";
}
export function allocateTask({ complexity = "simple", providerOrder }: DynamicRecord = {}) {
  const order: string[] = providerOrder || cfg().providerOrder!;
  let best: DynamicRecord | null = null;
  for (const p of order) {
    if (p !== "ollama" && !getKeys(p).length) continue;
    if (p === "ollama" && !cfg().ollamaUrl) continue; // nincs bekötve
    const manual = cfg().modelPriority![p] || [];
    const models = effectiveModels(p);
    const configured = p === "bedrock" ? cfg().bedrockModel
      : p === "gemini" ? cfg().geminiModel
      : p === "ollama" ? cfg().ollamaModel : "";
    const pool = models.length ? models
      : configured ? [{ id: configured, ...categorizeModel(p, configured) }] : [];
    if (!pool.length) continue;
    let pick: DynamicRecord;
    if (manual.length && pool.some((m) => m.id === manual[0]))
      pick = pool.find((m) => m.id === manual[0])!; // manuális felülírás
    else if (configured)
      // Konfigurált modell tisztelete: allokáció nem cseréli olcsóbbra/erősebbre.
      pick = pool.find((m) => m.id === configured) ||
        { id: configured, ...categorizeModel(p, configured) };
    else if (complexity === "complex")
      pick = [...pool].sort((a, b) =>
        (TIER_RANK[b.tier] ?? 2) - (TIER_RANK[a.tier] ?? 2))[0]!;
    else
      pick = [...pool].sort((a, b) =>
        (TIER_RANK[a.tier] ?? 2) - (TIER_RANK[b.tier] ?? 2))[0]!;
    const cand = { provider: p, model: pick.id, tier: pick.tier,
      reason: manual.length && pick.id === manual[0]
        ? "manuális prioritás" : configured && pick.id === configured
        ? "konfigurált modell" : complexity === "complex"
        ? "összetett feladat → legerősebb elérhető" : "egyszerű feladat → legolcsóbb elérhető" };
    if (!best) best = cand;
    // egyszerűnél az ingyenes/olcsó bárhol jobb; összetettnél az erős.
    if (complexity === "simple" && (TIER_RANK[cand.tier] ?? 2) < (TIER_RANK[best.tier] ?? 2)) best = cand;
    if (complexity === "complex" && (TIER_RANK[cand.tier] ?? 2) > (TIER_RANK[best.tier] ?? 2)) best = cand;
  }
  return best; // null = őszintén nincs elérhető modell
}

// ================= kvóta: valós fejléc vagy becsült (11.5) =================
const lastQuota: Record<string, DynamicRecord> = {}; // provider -> {remaining, limit, reset, at}
const localCalls: Record<string, number> = {}; // provider -> darab (becslés alapja)
export function parseQuotaHeaders(headers: DynamicRecord) {
  const get = (n: string) => headers?.get ? headers.get(n) : headers?.[n];
  const remaining = get("x-ratelimit-remaining-requests") ??
    get("x-ratelimit-remaining") ??
    get("anthropic-ratelimit-requests-remaining");
  if (remaining === null || remaining === undefined ||
      !Number.isFinite(Number(remaining))) return null;
  return { remaining: Number(remaining),
    limit: Number(get("x-ratelimit-limit-requests") ??
      get("x-ratelimit-limit") ??
      get("anthropic-ratelimit-requests-limit") ?? NaN) || null,
    reset: get("x-ratelimit-reset-requests") ??
      get("anthropic-ratelimit-requests-reset") ?? null,
    retryAfter: get("retry-after") ?? null };
}
function noteQuota(provider: string, headers: DynamicRecord) {
  const q = parseQuotaHeaders(headers);
  if (q) lastQuota[provider] = { ...q, at: new Date(nowMs()).toISOString() };
  return q;
}
export function quotaStatus(provider: string) {
  if (provider === "ollama")
    return { provider, source: "local", estimated: false,
      label: "lokális modell — nincs API-kvóta, csak hardverkorlát",
      remaining: null, limit: null, localCallsThisRun: localCalls[provider] || 0 };
  if (lastQuota[provider])
    return { provider, source: "header", estimated: false, ...lastQuota[provider] };
  return { provider, source: "estimated", estimated: true,
    label: "becsült érték (a szolgáltató nem adott kvóta-fejlécet)",
    remaining: null, limit: null,
    localCallsThisRun: localCalls[provider] || 0 };
}

// ================= chat-hívás szolgáltatónként + failover (11.5) =================
function chatRequest(provider: string, key: string, model: string, prompt: string, system: string):
  [string, DynamicRecord, (d: DynamicRecord) => string] {
  const json = { "content-type": "application/json" };
  switch (provider) {
    case "bedrock": return [
      `https://bedrock-runtime.${cfg().bedrockRegion || "us-east-1"}.amazonaws.com/model/${encodeURIComponent(model)}/converse`,
      { method: "POST", headers: { ...json, authorization: `Bearer ${key}` },
        body: JSON.stringify({ system: system ? [{ text: system }] : undefined,
          messages: [{ role: "user", content: [{ text: prompt }] }],
          inferenceConfig: { maxTokens: 2048 } }) },
      (d: DynamicRecord) => (d.output?.message?.content || []).filter((b: DynamicRecord) => b.text)
        .map((b: DynamicRecord) => b.text).join("\n")];
    case "gemini": return [
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      { method: "POST", headers: { ...json, "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: system ? { parts: [{ text: system }] } : undefined,
          contents: [{ role: "user", parts: [{ text: prompt }] }] }) },
      (d: DynamicRecord) => (d.candidates?.[0]?.content?.parts || []).filter((p: DynamicRecord) => p.text)
        .map((p: DynamicRecord) => p.text).join("\n")];
    case "anthropic": return ["https://api.anthropic.com/v1/messages",
      { method: "POST", headers: { ...json, "x-api-key": key,
          "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model, max_tokens: 2048, system: system || undefined,
          messages: [{ role: "user", content: prompt }] }) },
      (d: DynamicRecord) => (d.content || []).filter((b: DynamicRecord) => b.type === "text")
        .map((b: DynamicRecord) => b.text).join("\n")];
    case "ollama": return [
      `${String(cfg().ollamaUrl).replace(/\/+$/, "")}/api/chat`,
      { method: "POST", headers: json,
        body: JSON.stringify({ model, stream: false, keep_alive: "5m",
          options: { num_ctx: 512, num_thread: 2 }, messages: [
          ...(system ? [{ role: "system", content: system }] : []),
          { role: "user", content: prompt }] }) },
      (d: DynamicRecord) => d.message?.content || ""];
    default: { // openai + openrouter: OpenAI-kompatibilis
      const base = provider === "openrouter"
        ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1";
      return [`${base}/chat/completions`,
        { method: "POST", headers: { ...json, authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, messages: [
            ...(system ? [{ role: "system", content: system }] : []),
            { role: "user", content: prompt }] }) },
        (d: DynamicRecord) => d.choices?.[0]?.message?.content || ""];
    }
  }
}
export function defaultModel(provider: string) {
  const manual = cfg().modelPriority![provider]?.[0];
  if (manual) return manual;
  return ({ bedrock: cfg().bedrockModel, gemini: cfg().geminiModel,
    ollama: cfg().ollamaModel } as Record<string, string | undefined>)[provider] ||
    effectiveModels(provider)[0]?.id || "";
}
// Failover-lánc: szolgáltatónként pool-rotáció (minden próbálkozás másik
// kulcs), exponenciális backoff, hiba csatornánként részletezve.
export async function callWithFailover({ prompt, system = "", complexity,
    providers, models = {}, attemptsPerProvider = 2, baseBackoffMs = 250 }: DynamicRecord = {}) {
  if (cfg().lockdown) throw new Error("LOCKDOWN BE: modellhívás leállítva");
  let order: string[] = providers || [...cfg().providerOrder!];
  if (complexity && !providers) {
    const alloc = allocateTask({ complexity });
    if (alloc) order = [alloc.provider,
      ...order.filter((p: string) => p !== alloc.provider)];
    if (alloc && !models[alloc.provider]) models = { ...models, [alloc.provider]: alloc.model };
  }
  // Ollama mindig a lánc vége (spec 11.5), ha szerepel.
  order = [...order.filter((p: string) => p !== "ollama"),
    ...(order.includes("ollama") ? ["ollama"] : [])];
  const attempts: DynamicRecord[] = [];
  let delay = baseBackoffMs;
  for (const provider of order) {
    if (provider === "ollama" && !cfg().ollamaUrl) {
      attempts.push({ provider, ok: false,
        error: "Ollama nincs bekötve (nincs URL beállítva)" }); continue; }
    const model = models[provider] || defaultModel(provider);
    if (!model) { attempts.push({ provider, ok: false, error: "nincs modell beállítva/felfedezve" }); continue; }
    const tries = provider === "ollama" ? 1
      : Math.max(1, Math.min(attemptsPerProvider, getKeys(provider).length || 1));
    for (let t = 0; t < tries; t++) {
      const pool = provider === "ollama" ? { key: "", index: null } : nextKey(provider);
      if (!pool) { attempts.push({ provider, ok: false, error: "nincs kulcs a poolban" }); break; }
      try {
        localCalls[provider] = (localCalls[provider] || 0) + 1;
        const [url, opts, parse] = chatRequest(provider, pool.key ?? "", model, prompt, system);
        const r = await fetchImpl()(url, { ...opts,
          signal: AbortSignal.timeout?.(60000) });
        const data = (await r.json().catch(() => ({}))) as DynamicRecord;
        noteQuota(provider, r.headers as unknown as DynamicRecord);
        if (!r.ok) throw new Error(scrubSecrets(
          `HTTP ${r.status}: ${data.error?.message ||
            (typeof data.error === "string" ? data.error : "") ||
            data.message || "ismeretlen hiba"}`));
        const text = String(parse(data) || "").trim();
        if (!text) throw new Error("üres válasz");
        if (provider === "ollama") recordOllamaProbe({ ok: true,
          state: "connected",
          label: "Ollama: csatlakozva (sikeres /api/tags probe)",
          configured: true, url: String(cfg().ollamaUrl).replace(/\/+$/, ""),
          model, models: [model], checkedAt: new Date().toISOString(),
          error: null });
        attempts.push({ provider, ok: true, model, keyIndex: pool.index });
        audit("model.call", `${provider}/${model} kulcs#${pool.index ?? "-"}`);
        return { ok: true, text, provider, model, keyIndex: pool.index,
          attempts, quota: quotaStatus(provider),
          detail: attempts.map((a) =>
            `[${a.provider}/${a.model || "?"} kulcs#${a.keyIndex ?? "-"}]: ${a.ok ? "ok" : a.error}`).join(" | ") };
      } catch (e) {
        const error = scrubSecrets((e as Error).name === "TimeoutError" ? "időtúllépés" : errMsg(e));
        attempts.push({ provider, ok: false, model, keyIndex: pool.index, error });
        audit("model.fail", `${provider}/${model}: ${error}`);
        await sleep(delay); delay *= 2; // exponenciális backoff
      }
    }
  }
  const detail = attempts.map((a) =>
    `[${a.provider}/${a.model || "?"} kulcs#${a.keyIndex ?? "-"}]: ${a.error}`).join(" | ") ||
    "nincs konfigurált szolgáltató";
  const err: Error & { attempts?: unknown; detail?: string } = new Error(`Minden csatorna hibázott — ${detail}`);
  err.attempts = attempts; err.detail = detail;
  throw err;
}

// ================= terminál (spec 9.) =================
let ptyModule: DynamicRecord | null | undefined = undefined; // undefined=nincs próbálva, null=nincs node-pty
export async function probePty(): Promise<DynamicRecord | null> {
  if (ctx?.ptyImpl) return ctx!.ptyImpl;
  if (ptyModule !== undefined) return ptyModule;
  try { ptyModule = (await import("node-pty")) as unknown as DynamicRecord; }
  catch { ptyModule = null; }
  return ptyModule;
}
export function terminalMode() {
  if (ctx?.ptyImpl || ptyModule) return { mode: "node-pty", realPty: true,
    label: "valódi PTY (node-pty)" };
  if (!ctx?.ptyImpl && ptyModule === undefined)
    return { mode: "unchecked", realPty: false,
      label: "node-pty: nincs ellenőrizve (probe még nem futott)" };
  return { mode: "script-fallback", realPty: true,
    label: "node-pty NEM elérhető — script(1) fallback (a gyermek PTY-t kap, de nem node-pty)" };
}
export function hostGateOpen() {
  if (ctx?.hostGate) return !!ctx!.hostGate!();
  return !!cfg().rootAccess; // egyetlen igazság-forrás: cfg.rootAccess
}
const sessions = new Map<string, DynamicRecord>();
let sessionSeq = 0;
export function listTerminalSessions() {
  return [...sessions.values()].map((s) => ({ id: s.id, owner: s.owner,
    mode: s.mode, startedAt: s.startedAt, cols: s.cols, rows: s.rows,
    outputBytes: (s.outputOffset || 0) + (s.output || "").length }));
}
// REST kimenet-olvasó: since offsettől adja a pufferelt kimenetet.
export function readTerminalOutput(id: string | number, { since = 0 }: DynamicRecord = {}) {
  const s = sessions.get(String(id));
  if (!s) return { ok: false, error: "nincs ilyen terminál session" };
  const base = s.outputOffset || 0;
  const start = Math.max(0, Math.min(Number(since) || 0, base + s.output.length));
  const output = start <= base ? s.output : s.output.slice(start - base);
  return { ok: true, id: s.id, output, offset: start,
    nextOffset: base + s.output.length, truncated: start < base };
}
export async function createTerminalSession({ owner = "user", cols = 80, rows = 24,
    shell, cwd }: DynamicRecord = {}): Promise<DynamicRecord> {
  if (cfg().lockdown)
    return { ok: false, error: "LOCKDOWN BE: terminál nem indítható. Feloldás: /unlock" };
  if (!hostGateOpen()) {
    audit("terminal.blocked", `${owner}: host kapu KI`);
    return { ok: false, blocked: true,
      error: "Host hozzáférés KI van kapcsolva (beállítás: rootAccess), ezért a terminál inaktív. Kapcsold be a Beállításokban, ha engedélyezed a gazdagép-terminált." };
  }
  const sh = shell || ctx?.shell || process.env.SHELL || "/bin/bash";
  const id = "term-" + (++sessionSeq);
  const pty = await probePty();
  const session: DynamicRecord = { id, owner, cols, rows, startedAt: new Date(nowMs()).toISOString(),
    mode: pty ? "node-pty" : "script-fallback", buffer: "", listeners: new Set(),
    proc: null, ptyProc: null, output: "", outputOffset: 0 };
  const emit = (data: unknown) => {
    session.output += String(data);
    if (session.output.length > 65536) { // gyűrűpuffer, offset követéssel
      const drop = session.output.length - 65536;
      session.output = session.output.slice(drop);
      session.outputOffset += drop;
    }
    for (const fn of session.listeners) fn(String(data));
  };
  if (pty) {
    session.ptyProc = pty.spawn(sh, [], { name: "xterm-256color", cols, rows,
      cwd: cwd || process.env.HOME || "/", env: { ...process.env, TERM: "xterm-256color" } });
    session.ptyProc.onData(emit);
    session.ptyProc.onExit(() => sessions.delete(String(id)));
  } else {
    // script(1) valódi PTY-t ad a shellnek; őszintén fallbackként jelölve.
    const spawnImpl = ctx?.spawnImpl || spawn;
    session.proc = spawnImpl("script",
      ["-qec", `stty rows ${rows} cols ${cols}; exec ${sh}`, "/dev/null"],
      { cwd: cwd || process.env.HOME || undefined,
        env: { ...process.env, TERM: "xterm-256color" } });
    session.proc.stdout?.setEncoding?.("utf8");
    session.proc.stdout?.on("data", emit);
    session.proc.stderr?.on("data", emit);
    session.proc.on?.("exit", () => sessions.delete(String(id)));
  }
  sessions.set(id, session);
  audit("terminal", `${owner} session=${id} indítva (${session.mode})`);
  return { ok: true, id, mode: session.mode, owner,
    onData: (fn: (data: string) => void) => { session.listeners.add(fn);
      return () => session.listeners.delete(fn); } };
}
export function writeTerminal(id: string | number, data: string) {
  // 0.9.23: lockdown/host gate kikapcsolva meglévő session sem írható.
  if (ctx?.cfg?.lockdown) return { ok: false, error: "LOCKDOWN BE" };
  if (!hostGateOpen()) return { ok: false, error: "host kapu KI" };
  const s = sessions.get(String(id));
  if (!s) return { ok: false, error: "nincs ilyen terminál session" };
  // Audit: végrehajtott parancssoronként (spec 9.5), nem billentyűnként.
  s.buffer += String(data);
  let i;
  while ((i = s.buffer.search(/[\r\n]/)) >= 0) {
    const line = s.buffer.slice(0, i).trim();
    s.buffer = s.buffer.slice(i + 1).replace(/^[\r\n]+/, "");
    if (line) audit("terminal", `${s.owner} session=${id} $ ${line.slice(0, 160)}`);
  }
  if (s.ptyProc) s.ptyProc.write(String(data));
  else s.proc?.stdin?.write(String(data));
  return { ok: true };
}
export function resizeTerminal(id: string | number, cols: number, rows: number) {
  const s = sessions.get(String(id));
  if (!s) return { ok: false, error: "nincs ilyen terminál session" };
  s.cols = cols; s.rows = rows;
  if (s.ptyProc) s.ptyProc.resize(cols, rows);
  else writeTerminal(id, `stty rows ${rows} cols ${cols}\n`); // fallback: őszinte közelítés
  return { ok: true, mode: s.mode };
}
export function killTerminal(id: string | number) {
  const s = sessions.get(String(id));
  if (!s) return { ok: false, error: "nincs ilyen terminál session" };
  try { s.ptyProc?.kill(); } catch {}
  try { s.proc?.kill("SIGTERM"); } catch {}
  sessions.delete(String(id));
  audit("terminal", `${s.owner} session=${id} leállítva`);
  return { ok: true };
}
export function killAllTerminals() {
  const n = sessions.size;
  for (const id of [...sessions.keys()]) killTerminal(id);
  return n;
}

// ---- WebSocket streaming bekötési pont (RFC6455, függőség nélkül) ----
// Frontend (xterm.js) JSON üzeneteket küld: {type:"create"|"write"|"resize"|"kill", ...}
// Szerver: {type:"created"|"data"|"error", ...}. Auth a hívó felelőssége
// (server.js authed() ellenőrzés az upgrade előtt).
export function wsAcceptKey(key: string) {
  return crypto.createHash("sha1")
    .update(String(key) + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");
}
export function wsEncodeFrame(text: string) {
  const payload = Buffer.from(String(text), "utf8");
  const len = payload.length;
  let header;
  if (len < 126) header = Buffer.from([0x81, len]);
  else if (len < 65536) { header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([header, payload]);
}
export function wsDecodeFrames(buffer: Buffer) {
  const frames: DynamicRecord[] = [];
  let buf = buffer;
  for (;;) {
    if (buf.length < 2) break;
    const opcode = (buf[0] ?? 0) & 0x0f, masked = !!((buf[1] ?? 0) & 0x80);
    let len = (buf[1] ?? 0) & 0x7f, off = 2;
    if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (buf.length < 10) break;
      len = Number(buf.readBigUInt64BE(2)); off = 10; }
    const maskLen = masked ? 4 : 0;
    if (buf.length < off + maskLen + len) break;
    let payload = buf.subarray(off + maskLen, off + maskLen + len);
    if (masked) { const mask = buf.subarray(off, off + 4);
      payload = Buffer.from(payload.map((b: number, i: number) => b ^ (mask[i % 4] ?? 0))); }
    frames.push({ opcode, text: payload.toString("utf8") });
    buf = buf.subarray(off + maskLen + len);
  }
  return { frames, rest: buf };
}
const terminalWss = new WebSocketServer({ noServer: true });
export function handleTerminalUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
  if (!req.headers["sec-websocket-key"]) { socket.destroy(); return false; }
  terminalWss.handleUpgrade(req, socket, head || Buffer.alloc(0), (ws) => {
    const send = (obj: DynamicRecord) => { try { ws.send(JSON.stringify(obj)); } catch {} };
    let sessionId: string | null = null, unsub: (() => void) | null = null;
    ws.on("message", async (raw) => {
      let msg: DynamicRecord; try { msg = JSON.parse(String(raw)); } catch { return; }
      if (msg.type === "create") {
        const r = await createTerminalSession({ owner: msg.owner || "user",
          cols: msg.cols || 80, rows: msg.rows || 24 });
        if (!r.ok) { send({ type: "error", error: r.error, blocked: !!r.blocked }); return; }
        sessionId = r.id;
        unsub = r.onData((data: string) => send({ type: "data", id: sessionId, data }));
        send({ type: "created", id: r.id, mode: r.mode });
      } else if (msg.type === "write" && sessionId) writeTerminal(sessionId, msg.data || "");
      else if (msg.type === "resize" && sessionId) resizeTerminal(sessionId, msg.cols, msg.rows);
      else if (msg.type === "kill" && sessionId) { killTerminal(sessionId); sessionId = null; }
    });
    ws.on("close", () => { unsub?.(); if (sessionId) killTerminal(sessionId); });
    ws.on("error", () => {});
  });
  return true;
}

// ================= destruktív műveletek kapuja (spec 8.3) =================
// Szándékosan SZŰK lista; ezen kívül semmihez nem kell jóváhagyás (3.5).
export const DESTRUCTIVE_OPS = [
  { id: "os-upgrade", label: "operációs rendszer frissítés/upgrade",
    re: /\b(apt(-get)?\s+(dist-|full-)?upgrade|do-release-upgrade|pacman\s+-Syu|dnf\s+(system-)?upgrade)\b/i },
  { id: "package-remove", label: "csomag-eltávolítás",
    re: /\b(apt(-get)?\s+(remove|purge|autoremove)|dpkg\s+(-r|--remove|-P|--purge)|pacman\s+-R|dnf\s+(remove|erase))\b/i },
  { id: "partitioning", label: "particionálás / lemez-formázás",
    re: /\b(fdisk|parted|gdisk|mkfs(\.\w+)?|wipefs)\b|\bdd\b[^|]*\bof=\/dev\//i },
  { id: "firewall", label: "tűzfalszabály-módosítás",
    re: /\b(iptables|ip6tables|nft\s+(add|delete|flush)|ufw\s+(allow|deny|delete|enable|disable|reset)|firewall-cmd\b[^|]*--(add|remove))/i },
  { id: "root-delete", label: "gyökér/rendszer rekurzív törlés (rm -rf /)",
    re: /\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r|--recursive[^|]*--force|--force[^|]*--recursive)\s+(\/|\/\*|~|\$HOME)(\s|$|;|\|)/i },
  { id: "shutdown", label: "leállítás/újraindítás (shutdown/reboot/poweroff)",
    re: /\b(shutdown|reboot|poweroff|halt)\b|\bsystemctl\s+(poweroff|reboot|halt)\b|\binit\s+[06]\b/i },
  { id: "disk-wipe", label: "lemez törlés/felülírás (shred/blkdiscard/wipe)",
    re: /\b(shred|blkdiscard|sgdisk\s+--zap-all)\b|\bchmod\s+(-R\s+)?777\s+\/(\s|$)/i },
  { id: "download-exec", label: "letöltés pipe shellbe (curl|sh)",
    re: /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba)?sh\b/i },
  { id: "user-delete", label: "felhasználó törlése (userdel/deluser)",
    re: /\b(userdel|deluser|groupdel)\b/i },
  { id: "full-restore", label: "teljes rendszer-visszaállítás biztonsági mentésből",
    re: /\b(restore|visszaállítás|visszaallitas)\b[^|]*\b(full|teljes|system|rendszer|backup|mentés|mentes)\b|\b(full|teljes)\b[^|]*\b(restore|visszaállítás|visszaallitas)\b|\brsync\b[^|]*\s\/\s*$/i },
];
export function classifyDestructive(command: string) {
  const c = String(command || "");
  for (const op of DESTRUCTIVE_OPS)
    if (op.re.test(c)) return { id: op.id, label: op.label };
  return null;
}
const pendingApprovals = new Map<string, DynamicRecord>();
export function requestApproval(command: string, source = "agent") {
  const op = classifyDestructive(command);
  if (!op) return { ok: true, needsApproval: false };
  const id = crypto.randomBytes(8).toString("hex");
  pendingApprovals.set(id, { id, op: op.id, label: op.label,
    // 0.9.23: jóváhagyás csak ugyanarra a parancsra érvényes.
    commandHash: crypto.createHash("sha256").update(command).digest("hex"),
    command: scrubSecrets(command).slice(0, 300), source,
    createdAt: nowMs(), expiresAt: nowMs() + 10 * 60000, status: "pending" });
  audit("destructive.request", `${op.id} #${id} (${source})`);
  return { ok: false, needsApproval: true, approvalId: id, op: op.id,
    label: op.label,
    message: `Destruktív művelet (${op.label}) jóváhagyást igényel. Jóváhagyás: /jovahagy ${id}` };
}
export function decideApproval(id: string | number, approved: boolean, by = "user") {
  const a = pendingApprovals.get(String(id));
  if (!a || a.status !== "pending")
    return { ok: false, error: "nincs ilyen függő jóváhagyás" };
  if (nowMs() > a.expiresAt) { a.status = "expired";
    return { ok: false, error: "a jóváhagyási kérés lejárt (10 perc)" }; }
  a.status = approved ? "approved" : "rejected"; a.decidedBy = by;
  audit(approved ? "destructive.approved" : "destructive.rejected",
    `${a.op} #${a.id} (${by})`);
  return { ok: true, id: a.id, op: a.op, status: a.status };
}
export function listPendingApprovals() {
  return [...pendingApprovals.values()]
    .filter((a) => a.status === "pending" && nowMs() <= a.expiresAt)
    .map(({ id, op, label, command, source }) => ({ id, op, label, command, source }));
}
// Kapu: destruktív parancs csak jóváhagyott, egyszer használható id-vel fut.
export async function guardDestructive(command: string, { approvalId, execute, source }: DynamicRecord = {}): Promise<DynamicRecord> {
  const op = classifyDestructive(command);
  if (!op) return { ok: true, gated: false, result: execute ? await execute() : undefined };
  const a = approvalId ? pendingApprovals.get(String(approvalId)) : null;
  const hash = crypto.createHash("sha256").update(command).digest("hex");
  if (!a || a.status !== "approved" || a.op !== op.id ||
      (a.commandHash && a.commandHash !== hash) || nowMs() > a.expiresAt) {
    const req: DynamicRecord = requestApproval(command, source);
    return { ok: false, gated: true, blocked: true, ...req };
  }
  a.status = "consumed"; // egyszer használható
  audit("destructive.execute", `${op.id} #${a.id}`);
  return { ok: true, gated: true, op: op.id,
    result: execute ? await execute() : undefined };
}

// ================= vészleállító (spec 8.4) =================
export function emergencyStop(source = "user"): DynamicRecord {
  const terminalsStopped = killAllTerminals();
  let mcpStopped = false;
  try { ctx?.stopMcp?.(); mcpStopped = true; } catch {}
  cfg().emergencyStop = { active: true, at: new Date(nowMs()).toISOString(),
    source, agentsStopped: true, mcpStopped, terminalsStopped };
  ctx?.setLockdown?.(true, "emergency:" + source); // chat+eszközök is állnak
  ctx!.saveCfg?.();
  audit("emergency.stop", `${source}: ágensek+MCP jelölve leállítva, terminál=${terminalsStopped}`);
  return { ok: true, ...(cfg().emergencyStop as DynamicRecord) };
}
export function emergencyResume(source = "user"): DynamicRecord {
  // Nem aktív vészleállító feloldása nem oldhat fel más okból
  // (pl. kézi /lockdown) bekapcsolt lockdownt.
  if (!(cfg().emergencyStop as DynamicRecord)?.active)
    return { ok: true, ...(cfg().emergencyStop as DynamicRecord),
      active: false, unchanged: true };
  cfg().emergencyStop = { ...(cfg().emergencyStop as DynamicRecord), active: false,
    agentsStopped: false, mcpStopped: false };
  ctx?.setLockdown?.(false, "emergency-resume:" + source);
  ctx!.saveCfg?.();
  audit("emergency.resume", source);
  return { ok: true, ...(cfg().emergencyStop as DynamicRecord) };
}

// ================= státusz / settings / deterministic =================
export function phase4bStatus(): DynamicRecord {
  return { version: PHASE4B_VERSION, providers: poolStatus(),
    providerOrder: [...cfg().providerOrder!],
    quota: Object.fromEntries(PROVIDERS.map((p) => [p, quotaStatus(p)])),
    models: Object.fromEntries(PROVIDERS.map((p) => [p,
      effectiveModels(p).map((m) => ({ id: m.id, tier: m.tier,
        estimated: m.estimated }))])),
    manualPriority: cfg().modelPriority,
    modelRefresh: { lastAt: cfg().modelRefresh!.lastAt,
      intervalDays: cfg().modelRefresh!.intervalDays || 7,
      nextAt: nextRefreshAt(), due: refreshDue() },
    terminal: { ...terminalMode(), hostGateOpen: hostGateOpen(),
      sessions: listTerminalSessions() },
    destructiveOps: DESTRUCTIVE_OPS.map(({ id, label }) => ({ id, label })),
    pendingApprovals: listPendingApprovals(),
    ollama: { ...ollamaStatus(cfg()),
      recommendation: recommendOllamaModel() },
    emergencyStop: cfg().emergencyStop };
}
export function phase4bStatusLines() {
  const tr = serverT(cfg());
  const pools = PROVIDERS.map((p) =>
    `${p}:${p === "ollama" ? ollamaStatus(cfg()).state
      : tr("srv.p4b.keys", { n: getKeys(p).length })}`).join(" ");
  return [tr("srv.p4b.modelsLine", { version: PHASE4B_VERSION, pools,
      order: cfg().providerOrder!.join("→") }),
    tr("srv.p4b.terminalLine", {
      gate: tr(hostGateOpen() ? "srv.on" : "srv.off"),
      label: terminalMode().label, sessions: sessions.size,
      emergency: tr((cfg().emergencyStop as DynamicRecord)?.active
        ? "srv.p4b.emergencyActive" : "srv.inactive") })];
}
export function phase4bSettingsView(): DynamicRecord {
  return { providerPools: poolStatus(), providerOrder: [...cfg().providerOrder!],
    ollamaUrl: cfg().ollamaUrl, ollamaModel: cfg().ollamaModel,
    ollama: ollamaStatus(cfg()),
    modelPriority: cfg().modelPriority,
    modelRefresh: phase4bStatus().modelRefresh };
}
// Kulcs csak befelé megy (vault), kifelé sosem. Vissza: changed lista.
export function applyPhase4bSettings(data: DynamicRecord): DynamicRecord {
  const changed: string[] = [];
  if (data.providerKeyAdd?.provider && data.providerKeyAdd?.key) {
    const r = addProviderKey(data.providerKeyAdd.provider, data.providerKeyAdd.key);
    if (!r.ok) return { error: r.error, changed };
    changed.push(`providerKeyAdd:${r.provider}(pool=${r.poolSize})`);
  }
  if (data.providerKeyRemove?.provider &&
      Number.isInteger(data.providerKeyRemove?.index)) {
    const r = removeProviderKey(data.providerKeyRemove.provider,
      data.providerKeyRemove.index);
    if (!r.ok) return { error: r.error, changed };
    changed.push(`providerKeyRemove:${r.provider}(pool=${r.poolSize})`);
  }
  if (Array.isArray(data.providerOrder)) {
    const order = data.providerOrder.filter((p: string) => PROVIDERS.includes(p));
    if (order.length) { cfg().providerOrder! = order;
      changed.push("providerOrder=" + order.join(">")); }
  }
  if (typeof data.ollamaUrl === "string") {
    // Üres értékkel leválasztható az Ollama (korábban nem lehetett).
    const url = data.ollamaUrl.trim().replace(/\/+$/, "");
    if (url !== cfg().ollamaUrl) {
      cfg().ollamaUrl = url;
      changed.push("ollamaUrl");
    }
  }
  if (typeof data.ollamaModel === "string") {
    cfg().ollamaModel = data.ollamaModel.trim(); changed.push("ollamaModel"); }
  if (data.modelPriority?.provider) {
    const r = setManualPriority(data.modelPriority.provider,
      data.modelPriority.models || []);
    if (!r.ok) return { error: r.error, changed };
    changed.push("modelPriority:" + r.provider);
  }
  return { changed };
}
export async function phase4bDeterministic(text: string, channel = "web") {
  const t = String(text || "").trim(), low = t.toLowerCase();
  if (/^(\/modell|modell státusz|modell statusz)\b/.test(low)) {
    const s = phase4bStatus();
    const tr = serverT(cfg());
    return [tr("srv.p4b.providersTitle"),
      ...PROVIDERS.map((p) => `- ${p}: ${p === "ollama" ? cfg().ollamaUrl :
        tr("srv.p4b.keysInPool", { n: s.providers[p].poolSize })}, ` +
        tr("srv.p4b.quota", { quota: s.quota[p].label ? s.quota[p].label
          : s.quota[p].estimated ? tr("srv.p4b.quotaEstimated")
          : tr("srv.p4b.quotaReal", { remaining: s.quota[p].remaining,
              limit: s.quota[p].limit ?? "?" }) })),
      tr("srv.p4b.failoverOrder", { order: s.providerOrder.join(" → ") }),
      tr("srv.p4b.modelRefresh", {
        last: s.modelRefresh.lastAt || tr("srv.never"),
        next: s.modelRefresh.nextAt || tr("srv.p4b.refreshDueNow") })]
      .join("\n");
  }
  let m = low.match(/^\/modellek(?:\s+(\w+))?/);
  if (m) {
    const list = m[1] ? [m[1]] : PROVIDERS;
    return list.map((p) => {
      const ms = effectiveModels(p);
      const tr = serverT(cfg());
      return `${p}: ${ms.length ? ms.map((x) =>
        `${x.id} [${x.tier}${x.estimated ? tr("srv.p4b.estimatedTag") : ""}]`).join(", ")
        : tr("srv.p4b.noModels")}`;
    }).join("\n");
  }
  if (/^\/modellfrissites\b/.test(low)) {
    const r = await refreshModels(channel);
    const tr = serverT(cfg());
    return tr("srv.p4b.refreshDone", { results: PROVIDERS.map((p) =>
      `${p}=${r.results[p].ok ? r.results[p].count
        : tr("srv.p4b.refreshError", { error: r.results[p].error })}`)
      .join(", ") });
  }
  if (/^\/terminal\b/.test(low)) {
    const s = phase4bStatus().terminal;
    const tr = serverT(cfg());
    return tr("srv.p4b.terminalDet", {
      gate: tr(s.hostGateOpen ? "srv.on" : "srv.off"),
      hint: s.hostGateOpen ? "" : tr("srv.p4b.terminalHint"),
      label: s.label, sessions: s.sessions.length,
      list: s.sessions.length ? " (" +
        s.sessions.map((x: DynamicRecord) => x.id + "/" + x.owner).join(", ") + ")" : "" });
  }
  if (/^(\/veszleallitas|\/vészleállítás|vészleállító)\b/.test(low)) {
    const r = emergencyStop(channel);
    return serverT(cfg())("srv.p4b.emergencyStopActive",
      { at: r.at, terminals: r.terminalsStopped });
  }
  m = t.match(/^\/(?:jovahagy|jóváhagy)\s+([a-f0-9]+)$/i);
  if (m) { const r = decideApproval(m[1] ?? "", true, channel);
    return r.ok ? serverT(cfg())("srv.p4b.approved", { op: r.op, id: r.id })
      : serverT(cfg())("srv.error") + ": " + r.error; }
  m = t.match(/^\/(?:elutasit|elutasít)\s+([a-f0-9]+)$/i);
  if (m) { const r = decideApproval(m[1] ?? "", false, channel);
    return r.ok ? serverT(cfg())("srv.p4b.rejected", { op: r.op, id: r.id })
      : serverT(cfg())("srv.error") + ": " + r.error; }
  return null;
}
