// Ollama provider (spec 5.3 + 3.3 valós állapot): "csatlakozva" CSAK
// sikeres GET /api/tags probe után állítható. URL nélkül "nincs bekötve",
// probe nélkül "nincs ellenőrizve", hibás probe után "elérhetetlen".
import os from "node:os";
import { st } from "../i18n.js";

export type OllamaState = "not_configured" | "unchecked" | "unreachable" | "connected";

export interface OllamaStatus {
  state: OllamaState;
  label: string;
  configured: boolean;
  url: string;
  model: string;
  models: string[];
  checkedAt: string | null;
  error: string | null;
}

export interface OllamaProbeResult extends OllamaStatus {
  ok: boolean;
}

type FetchLike = (
  url: string,
  init?: Record<string, unknown>,
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

const LABEL_KEYS: Record<OllamaState, string> = {
  not_configured: "srv.ollama.notConfigured",
  unchecked: "srv.ollama.unchecked",
  unreachable: "srv.ollama.unreachable",
  connected: "srv.ollama.connected",
};
const labelFor = (state: OllamaState, language?: unknown) => st(language, LABEL_KEYS[state]);

export const normalizeOllamaUrl = (url: unknown): string =>
  String(url || "")
    .trim()
    .replace(/\/+$/, "");

// Utolsó probe eredménye, URL-lel együtt: URL-váltáskor érvénytelen.
let lastProbe: OllamaProbeResult | null = null;

export function recordOllamaProbe(result: OllamaProbeResult): OllamaProbeResult {
  lastProbe = result;
  return result;
}

export function resetOllamaProbe(): void {
  lastProbe = null;
}

function base(url: string, model: string, language?: unknown): OllamaStatus {
  return {
    state: "not_configured",
    label: labelFor("not_configured", language),
    configured: false,
    url,
    model,
    models: [],
    checkedAt: null,
    error: null,
  };
}

/** Őszinte állapot probe nélkül: soha nem állít "csatlakozva"-t. */
export function ollamaStatus(
  cfg: { ollamaUrl?: unknown; ollamaModel?: unknown; language?: unknown },
  probe: OllamaProbeResult | null = lastProbe,
): OllamaStatus {
  const url = normalizeOllamaUrl(cfg?.ollamaUrl);
  const model = String(cfg?.ollamaModel || "");
  if (!url) return base(url, model, cfg?.language);
  if (!probe || probe.url !== url) {
    return {
      ...base(url, model, cfg?.language),
      state: "unchecked",
      label: labelFor("unchecked", cfg?.language),
      configured: true,
    };
  }
  return { ...probe, model, label: labelFor(probe.state, cfg?.language) };
}

/** Valós probe: GET {url}/api/tags. Nem dob, állapotot ad vissza. */
export async function probeOllama(
  opts: {
    url?: unknown;
    model?: unknown;
    fetchImpl?: FetchLike;
    timeoutMs?: number;
    language?: unknown;
  } = {},
): Promise<OllamaProbeResult> {
  const url = normalizeOllamaUrl(opts.url);
  const model = String(opts.model || "");
  const checkedAt = new Date().toISOString();
  if (!url) return recordOllamaProbe({ ...base(url, model, opts.language), ok: false });
  const fetchImpl = opts.fetchImpl || (fetch as unknown as FetchLike);
  try {
    const r = await fetchImpl(`${url}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
    });
    const data = (await r.json().catch(() => ({}))) as {
      models?: Array<{ name?: string; model?: string }>;
    };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const models = (data.models || []).map((m) => String(m.name || m.model || "")).filter(Boolean);
    return recordOllamaProbe({
      ok: true,
      state: "connected",
      label: labelFor("connected", opts.language),
      configured: true,
      url,
      model,
      models,
      checkedAt,
      error: null,
    });
  } catch (e) {
    const err = e as Error;
    return recordOllamaProbe({
      ok: false,
      state: "unreachable",
      label: labelFor("unreachable", opts.language),
      configured: true,
      url,
      model,
      models: [],
      checkedAt,
      error: err.name === "TimeoutError" ? "időtúllépés" : err.message,
    });
  }
}

// ---- hardver-alapú modellajánlás (spec 5.1), mért RAM/CPU alapján ----
export interface HardwareInfo {
  totalRamGb: number;
  freeRamGb: number;
  cpuCores: number;
  cpuModel: string;
}

export function measureHardware(): HardwareInfo {
  const cpus = os.cpus();
  const gb = (bytes: number) => Math.round((bytes / 1024 ** 3) * 10) / 10;
  return {
    totalRamGb: gb(os.totalmem()),
    freeRamGb: gb(os.freemem()),
    cpuCores: cpus.length,
    cpuModel: cpus[0]?.model || "ismeretlen",
  };
}

export interface OllamaRecommendation {
  model: string;
  reason: string;
  hardware: HardwareInfo;
}

const TIERS = ["llama3.2:1b", "llama3.2:3b", "llama3.1:8b", "qwen2.5:14b"];

export function recommendOllamaModel(hw: HardwareInfo = measureHardware()): OllamaRecommendation {
  let tier = hw.totalRamGb < 6 ? 0 : hw.totalRamGb < 12 ? 1 : hw.totalRamGb < 24 ? 2 : 3;
  if (hw.cpuCores < 4 && tier > 0) tier -= 1; // gyenge CPU: egy szinttel lejjebb
  const model = TIERS[tier] ?? "llama3.2:1b";
  return {
    model,
    hardware: hw,
    reason:
      `Mért hardver: ${hw.totalRamGb} GB RAM, ${hw.cpuCores} CPU-mag ` +
      `(${hw.cpuModel}) → ajánlott lokális modell: ${model}. ` +
      `Telepítés: ollama pull ${model}`,
  };
}
