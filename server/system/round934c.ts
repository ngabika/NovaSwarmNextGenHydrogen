// NovaSwarm 0.9.34 C csomag: providerek gated bekötése MCP/skill
// formában. A meglévő mag (Bedrock/Gemini/Ollama pool, failover,
// költségkapu — lásd docs/mcp-skill-szabaly.md: biztonsági mag,
// menüből nem kapcsolható ki) változatlan; ez a csomag az új
// providerek döntési és probe-motorjait adja hozzá:
//
// - OpenRouter: csak Gábor által beállított költési limittel
//   (limit nélkül a fizetős hívás blokkolt, nem "majd lesz valahogy"),
// - Anthropic / OpenAI / DeepSeek: API-kulcsos bekötés,
// - Claude Code / Codex: előfizetéses auth kapu — a belépést Gábor
//   végzi interaktívan, tokent nem másolunk, nem scrape-elünk, és
//   ez nem drop-in chat API, csak kódolási feladatra való,
// - LiteLLM gateway a Pi-n: NEM javasolt (döntés + indoklás lent),
// - a 205 provideres regiszter kategóriái (a round1693b regiszter
//   kategória-megoszlása; a regiszterben szereplés nem bekötés).
//
// Kulcsot ez a modul SOSEM lát és nem is kér: mindenhol csak a vault
// mező NEVE szerepel (pl. "openrouterKey"). A probe injektált
// fetch-csel megy; a fejlécben "vault:<név>" hivatkozás áll, amit a
// hívó (szülő integráció) cserél valódi kulcsra a vaultból, a modul
// határán kívül. Kulcs hiányában az állapot őszintén
// "not_configured", költési limit túllépésekor a hívás blokkolt.
// Minden motor tiszta függvény (a probe kivételével, ahol a hálózat
// injektált), nincs fájlírás, nincs véletlen, nincs aktuális idő.

/* ------------------------------------------------------------ */
/* Közös segédek                                                 */
/* ------------------------------------------------------------ */

export function normalizeHu934c(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function roundUsd(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function isFiniteNonNegative(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= 0;
}

/**
 * Titokérték-minta kimaszkolása kimenő szövegből (hibaüzenet,
 * probe-válasz). A modul kulcsot nem kap, de a provider hibaüzenete
 * elvben visszhangozhatná — kifelé sosem mehet.
 */
export function scrubProviderSecrets934c(text: string): string {
  return String(text ?? "")
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[kulcs elrejtve]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]{8,}/gi, "Bearer [kulcs elrejtve]")
    .replace(/\bvault:[A-Za-z0-9_]+\b/g, "vault:[név elrejtve]");
}

/** Vault mezőnév-e a bemenet (és nem kulcsérték)? */
export function isVaultKeyName934c(value: string): boolean {
  return /^[a-z][A-Za-z0-9]*Key$/.test(String(value ?? ""));
}

/* ------------------------------------------------------------ */
/* Provider-definíciók (gated bekötés)                           */
/* ------------------------------------------------------------ */

export type Provider934cId =
  | "openrouter" | "anthropic" | "openai" | "deepseek"
  | "claude-code" | "codex";

export type ProviderAuthType = "api-key" | "subscription";

export interface Provider934cDef {
  id: Provider934cId;
  nameHu: string;
  /** MCP/skill forma a menüben; a kikényszerítés (költségkapu,
   *  failover) biztonsági mag marad, nem kapcsolható ki. */
  kind: "mcp" | "skill";
  status: "prepared-gated";
  authType: ProviderAuthType;
  /** Csak a vault mező neve; null = nincs kulcs (előfizetéses auth).
   *  A deepseekKey még nem szerepel a vault SECRETS listájában —
   *  felvétele a szülő integrációs lépése, addig not_configured. */
  vaultKeyName: string | null;
  baseUrl: string | null;
  modelsPath: string | null;
  chatPath: string | null;
  openAiCompatible: boolean;
  /** true = Gábor által beállított költési limit nélkül fizetős
   *  hívás nem indulhat (OpenRouter). */
  spendLimitRequired: boolean;
  purposeHu: string;
  gateHu: string;
  aliases: string[];
}

export const PROVIDERS_934C: Provider934cDef[] = [
  {
    id: "openrouter",
    nameHu: "OpenRouter",
    kind: "mcp",
    status: "prepared-gated",
    authType: "api-key",
    vaultKeyName: "openrouterKey",
    baseUrl: "https://openrouter.ai/api/v1",
    modelsPath: "/models",
    chatPath: "/chat/completions",
    openAiCompatible: true,
    spendLimitRequired: true,
    purposeHu: "Aggregátor: sok modell egy kulccsal, modellista " +
      "pricing mezővel. Csak költési limittel használható.",
    gateHu: "Kulcs a vaultba (openrouterKey) + Gábor költési " +
      "limitje; limit nélkül vagy limit felett a hívás blokkolt.",
    aliases: ["openrouter", "or"],
  },
  {
    id: "anthropic",
    nameHu: "Anthropic",
    kind: "mcp",
    status: "prepared-gated",
    authType: "api-key",
    vaultKeyName: "anthropicKey",
    baseUrl: "https://api.anthropic.com",
    modelsPath: "/v1/models",
    chatPath: "/v1/messages",
    openAiCompatible: false,
    spendLimitRequired: false,
    purposeHu: "Claude modellek közvetlenül az Anthropic API-n " +
      "(x-api-key + anthropic-version fejléc).",
    gateHu: "Kulcs a vaultba (anthropicKey); probe után élesedik, " +
      "a napi költségkapu erre is vonatkozik.",
    aliases: ["anthropic", "claude-api"],
  },
  {
    id: "openai",
    nameHu: "OpenAI",
    kind: "mcp",
    status: "prepared-gated",
    authType: "api-key",
    vaultKeyName: "openaiKey",
    baseUrl: "https://api.openai.com",
    modelsPath: "/v1/models",
    chatPath: "/v1/chat/completions",
    openAiCompatible: true,
    spendLimitRequired: false,
    purposeHu: "GPT modellek közvetlenül az OpenAI API-n.",
    gateHu: "Kulcs a vaultba (openaiKey); probe után élesedik, " +
      "a napi költségkapu erre is vonatkozik.",
    aliases: ["openai", "gpt-api"],
  },
  {
    id: "deepseek",
    nameHu: "DeepSeek",
    kind: "mcp",
    status: "prepared-gated",
    authType: "api-key",
    vaultKeyName: "deepseekKey",
    baseUrl: "https://api.deepseek.com",
    modelsPath: "/models",
    chatPath: "/chat/completions",
    openAiCompatible: true,
    spendLimitRequired: false,
    purposeHu: "Olcsó OpenAI-kompatibilis chat/reasoning modellek; " +
      "a chat failover elején a helye.",
    gateHu: "Kulcs a vaultba (deepseekKey — a vault mező felvétele " +
      "integrációs lépés); addig őszintén not_configured.",
    aliases: ["deepseek", "ds"],
  },
  {
    id: "claude-code",
    nameHu: "Claude Code (előfizetés)",
    kind: "skill",
    status: "prepared-gated",
    authType: "subscription",
    vaultKeyName: null,
    baseUrl: null,
    modelsPath: null,
    chatPath: null,
    openAiCompatible: false,
    spendLimitRequired: false,
    purposeHu: "Előfizetéses kódoló ügynök CLI. Nem chat API: " +
      "kódolási feladatra való, általános failoverbe nem kerül.",
    gateHu: "A belépést Gábor végzi interaktívan a CLI-ben; " +
      "tokent nem másolunk és nem olvasunk ki. Jóváhagyás + " +
      "bejelentkezett állapot nélkül kapu zárva.",
    aliases: ["claude-code", "claudecode", "cc"],
  },
  {
    id: "codex",
    nameHu: "Codex (előfizetés)",
    kind: "skill",
    status: "prepared-gated",
    authType: "subscription",
    vaultKeyName: null,
    baseUrl: null,
    modelsPath: null,
    chatPath: null,
    openAiCompatible: false,
    spendLimitRequired: false,
    purposeHu: "Előfizetéses kódoló ügynök CLI. Nem chat API: " +
      "kódolási feladatra való, általános failoverbe nem kerül.",
    gateHu: "A belépést Gábor végzi interaktívan a CLI-ben; " +
      "tokent nem másolunk és nem olvasunk ki. Jóváhagyás + " +
      "bejelentkezett állapot nélkül kapu zárva.",
    aliases: ["codex"],
  },
];

export function provider934cById(
  id: string,
): Provider934cDef | null {
  const key = normalizeHu934c(id).replace(/\s+/g, "-");
  return PROVIDERS_934C.find((p) => p.id === key ||
    p.aliases.includes(key)) ?? null;
}

/* ------------------------------------------------------------ */
/* 205 provideres regiszter kategóriái                           */
/* ------------------------------------------------------------ */

/**
 * A round1693b LITELLM_PROVIDERS regiszter (205 tétel) kategória-
 * megoszlása. A regiszterben szereplés NEM bekötés: bekötve csak a
 * PROVIDERS_934C gated providere és a meglévő mag (Bedrock/Gemini/
 * Ollama) van, a többi registry-only, azaz not_configured.
 */
export interface RegistryCategory934c {
  id: string;
  nameHu: string;
  count: number;
  noteHu: string;
}

export const PROVIDER_REGISTRY_CATEGORIES: RegistryCategory934c[] = [
  { id: "cloud", nameHu: "Felhő LLM", count: 139,
    noteHu: "Közvetlen felhő API-k (pl. anthropic, openai, deepseek)." },
  { id: "gateway", nameHu: "Gateway/aggregátor", count: 13,
    noteHu: "Aggregátorok (pl. openrouter); külön gateway-szolgáltatás " +
      "a Pi-n nem javasolt, lásd LiteLLM-döntés." },
  { id: "agent", nameHu: "Agent/CLI", count: 12,
    noteHu: "Előfizetéses/agent CLI-k (claude-code, codex kapu mögött)." },
  { id: "local", nameHu: "Helyi", count: 12,
    noteHu: "Helyi futtatás (pl. ollama — a magban már bekötve)." },
  { id: "audio", nameHu: "Audio", count: 11,
    noteHu: "Beszéd/TTS providerek, külön bekötési kör." },
  { id: "image", nameHu: "Kép", count: 8,
    noteHu: "Képgeneráló providerek, külön bekötési kör." },
  { id: "vector", nameHu: "Vektor-DB", count: 6,
    noteHu: "Vektor-adatbázisok, nem chat providerek." },
  { id: "search", nameHu: "Keresés", count: 4,
    noteHu: "Kereső providerek a regiszterben (külön search-lista is van)." },
];

export const PROVIDER_REGISTRY_TOTAL = 205;

export function registryCategory934c(
  id: string,
): RegistryCategory934c | null {
  const key = normalizeHu934c(id);
  return PROVIDER_REGISTRY_CATEGORIES.find((c) => c.id === key) ?? null;
}

/* ------------------------------------------------------------ */
/* LiteLLM gateway döntés a Pi-n                                 */
/* ------------------------------------------------------------ */

export const LITELLM_GATEWAY_DECISION = {
  recommendedOnPi: false,
  decisionHu: "LiteLLM gateway a Raspberry Pi-n nem javasolt.",
  reasonsHu: [
    "Külön Python szolgáltatás + adatbázis a 2 GB RAM-os Pi-n: " +
      "memória- és karbantartási teher a NovaSwarm mellett.",
    "Új nyitott port és támadási felület; a kulcsok egy második " +
      "rendszerben is megjelennének a vault mellett.",
    "Amit adna (failover, költségkapu, RPM/TPM, alias), a " +
      "NovaSwarm magjában már megvan vagy ez a csomag adja, " +
      "külön gateway nélkül.",
    "A 205 provideres regiszter kategóriái regiszterként " +
      "lefedettek; bekötni csak a ténylegesen használt, gated " +
      "providereket érdemes.",
  ],
  revisitHu: [
    "külön, erősebb hoszt áll rendelkezésre (nem a Pi),",
    "több felhasználónak kell virtuális kulcs és külön kvóta,",
    "a ténylegesen bekötött providerek száma tartósan nagyra nő.",
  ],
} as const;

export interface LitellmGatewayInput {
  separateHost?: boolean;
  hostRamGb?: number;
  needsVirtualKeys?: boolean;
  wiredProviderCount?: number;
}

export function evaluateLitellmGateway934c(
  input: LitellmGatewayInput = {},
): { ok: boolean; verdict: "not_recommended" | "reconsider_gated";
     reasonsHu: string[] } {
  const reasonsHu: string[] = [];
  if (!input.separateHost) {
    reasonsHu.push(...LITELLM_GATEWAY_DECISION.reasonsHu);
    return { ok: true, verdict: "not_recommended", reasonsHu };
  }
  if ((input.hostRamGb ?? 0) < 4)
    reasonsHu.push("Külön hoszt is kevés RAM-mal nem éri meg: " +
      "gatewayhez legalább 4 GB szabad RAM javasolt.");
  if (input.needsVirtualKeys)
    reasonsHu.push("Virtuális kulcs/kvóta igény esetén a gateway " +
      "újra mérlegelhető, de csak jóváhagyási kapu mögött.");
  if ((input.wiredProviderCount ?? 0) >= 10)
    reasonsHu.push("Sok bekötött providernél a gateway adminisztrációja " +
      "megtérülhet, jóváhagyási kapu mögött.");
  if (!reasonsHu.length || reasonsHu.some((r) => r.includes("kevés RAM")))
    return { ok: true, verdict: "not_recommended",
      reasonsHu: reasonsHu.length ? reasonsHu
        : ["Nincs olyan igény, amit a NovaSwarm magja ne fedne le."] };
  return { ok: true, verdict: "reconsider_gated", reasonsHu };
}

/* ------------------------------------------------------------ */
/* Állapot: kulcs csak vault névvel                              */
/* ------------------------------------------------------------ */

export type ProviderState934c =
  | "not_configured" | "configured_unprobed" | "gated_subscription"
  | "ready" | "unknown_provider";

export interface ProviderStatusInput {
  /** A vaultban meglévő mezőNEVEK listája (érték sosem). */
  vaultKeyNames?: string[];
  /** Előfizetéses auth: Gábor bejelentkezett a CLI-ben. */
  subscriptionLoggedIn?: boolean;
  /** Előfizetéses auth: Gábor jóváhagyta a használatot. */
  subscriptionApproved?: boolean;
  /** Sikeres probe történt már. */
  probedOk?: boolean;
}

export interface ProviderStatus934c {
  ok: boolean;
  id: string;
  state: ProviderState934c;
  gated: boolean;
  vaultKeyName: string | null;
  noteHu: string;
}

export function providerStatus934c(
  id: string,
  input: ProviderStatusInput = {},
): ProviderStatus934c {
  const def = provider934cById(id);
  if (!def) return { ok: false, id: String(id ?? ""),
    state: "unknown_provider", gated: true, vaultKeyName: null,
    noteHu: `Ismeretlen provider ebben a csomagban: ${id}. ` +
      "A 205-ös regiszterben szereplés önmagában nem bekötés." };
  if (def.authType === "subscription") {
    if (input.subscriptionLoggedIn && input.subscriptionApproved)
      return { ok: true, id: def.id, state: "ready", gated: false,
        vaultKeyName: null,
        noteHu: `${def.nameHu}: előfizetéses auth rendben ` +
          "(Gábor belépése + jóváhagyás), kódolási feladatra használható." };
    return { ok: true, id: def.id, state: "gated_subscription",
      gated: true, vaultKeyName: null,
      noteHu: `${def.nameHu}: auth kapu zárva — ` +
        (!input.subscriptionLoggedIn
          ? "Gábor interaktív belépése hiányzik a CLI-ben"
          : "Gábor jóváhagyása hiányzik") +
        ". Tokent nem másolunk." };
  }
  const names = input.vaultKeyNames ?? [];
  // Kulcsértéknek látszó bemenetet nem fogadunk el mezőnévként.
  const configured = names.some((n) => n === def.vaultKeyName &&
    isVaultKeyName934c(n));
  if (!configured)
    return { ok: true, id: def.id, state: "not_configured",
      gated: true, vaultKeyName: def.vaultKeyName,
      noteHu: `${def.nameHu}: not_configured — a vaultban nincs ` +
        `${def.vaultKeyName} mező. Kulcsot csak Gábor tesz a ` +
        "vaultba, érték sosem kerül chatbe/logba." };
  if (!input.probedOk)
    return { ok: true, id: def.id, state: "configured_unprobed",
      gated: true, vaultKeyName: def.vaultKeyName,
      noteHu: `${def.nameHu}: kulcs a vaultban (${def.vaultKeyName}), ` +
        "de probe még nem igazolta — élesítés előtt probe kell " +
        "(modell-lista + 1 rövid válasz)." };
  return { ok: true, id: def.id, state: "ready", gated: false,
    vaultKeyName: def.vaultKeyName,
    noteHu: `${def.nameHu}: kész (vault: ${def.vaultKeyName}, probe OK).` };
}

/* ------------------------------------------------------------ */
/* Költségkeret-őr (költés túllépés blokkol)                     */
/* ------------------------------------------------------------ */

export interface SpendGuardInput {
  providerId?: string;
  /** Eddigi költés USD-ben az időszakban. */
  spentUsd: number;
  /** Gábor limitje USD-ben; hiányzó/0 = nincs limit beállítva. */
  limitUsd?: number | null;
  /** A tervezett hívás becsült költsége USD-ben. */
  estimatedUsd?: number;
  periodHu?: string;
  /** Ingyenes modell (pl. OpenRouter :free), becsült költség 0. */
  freeModel?: boolean;
}

export interface SpendGuardDecision {
  ok: boolean;
  allowed: boolean;
  blocked: boolean;
  warn: boolean;
  state: "ok" | "warn" | "blocked_over_limit" | "blocked_no_limit"
    | "invalid_input";
  remainingUsd: number | null;
  noteHu: string;
}

export const SPEND_WARN_RATIO = 0.8;

export function evaluateSpendGuard934c(
  input: SpendGuardInput,
): SpendGuardDecision {
  const period = input.periodHu ?? "időszak";
  const estimated = input.estimatedUsd ?? 0;
  if (!isFiniteNonNegative(input.spentUsd) ||
      !isFiniteNonNegative(estimated))
    return { ok: false, allowed: false, blocked: true, warn: false,
      state: "invalid_input", remainingUsd: null,
      noteHu: "Érvénytelen költési adat: a hívás blokkolt " +
        "(fail-closed), nem becsülünk helyette." };
  const limit = input.limitUsd;
  if (limit === null || limit === undefined ||
      !Number.isFinite(limit) || limit <= 0) {
    if (input.freeModel && estimated === 0)
      return { ok: true, allowed: true, blocked: false, warn: true,
        state: "warn", remainingUsd: null,
        noteHu: "Nincs költési limit beállítva, de a modell ingyenes " +
          "és a becsült költség 0 USD: a hívás mehet, rate limit " +
          "továbbra is vonatkozik rá." };
    return { ok: true, allowed: false, blocked: true, warn: false,
      state: "blocked_no_limit", remainingUsd: null,
      noteHu: `Nincs költési limit beállítva (${period}): fizetős ` +
        "hívás limit nélkül blokkolt. A limitet Gábor állítja be." };
  }
  const remaining = roundUsd(limit - input.spentUsd);
  if (input.spentUsd + estimated > limit)
    return { ok: true, allowed: false, blocked: true, warn: false,
      state: "blocked_over_limit",
      remainingUsd: Math.max(0, remaining),
      noteHu: `Költési limit túllépés (${period}): eddig ` +
        `${roundUsd(input.spentUsd)} USD, becsült hívás ` +
        `${roundUsd(estimated)} USD, limit ${roundUsd(limit)} USD. ` +
        "A hívás blokkolt, nem indul el." };
  const warn = input.spentUsd + estimated >= limit * SPEND_WARN_RATIO;
  return { ok: true, allowed: true, blocked: false, warn,
    state: warn ? "warn" : "ok",
    remainingUsd: roundUsd(remaining - estimated),
    noteHu: warn
      ? `Költés a limit ${Math.round(SPEND_WARN_RATIO * 100)}%-a ` +
        `felett (${period}): hátralévő keret kb. ` +
        `${roundUsd(remaining - estimated)} USD.`
      : `Költés kereten belül (${period}): hátralévő keret kb. ` +
        `${roundUsd(remaining - estimated)} USD.` };
}

/**
 * OpenRouter kapu: kulcs + kötelező költési limit együtt. Bármelyik
 * hiányában/túllépéskor blokkol; a kulcs csak vault névvel szerepel.
 */
export function openRouterGate934c(input: {
  vaultKeyNames?: string[];
  spentUsd: number;
  limitUsd?: number | null;
  estimatedUsd?: number;
  modelId?: string;
  periodHu?: string;
}): Omit<SpendGuardDecision, "state"> & {
  state: SpendGuardDecision["state"] | "not_configured";
} {
  const status = providerStatus934c("openrouter",
    { vaultKeyNames: input.vaultKeyNames, probedOk: true });
  if (status.state === "not_configured")
    return { ok: true, allowed: false, blocked: true, warn: false,
      state: "not_configured", remainingUsd: null,
      noteHu: "OpenRouter: not_configured — nincs openrouterKey a " +
        "vaultban, a kapu zárva. " + status.noteHu };
  const freeModel = /:free$/i.test(String(input.modelId ?? ""));
  return evaluateSpendGuard934c({
    providerId: "openrouter",
    spentUsd: input.spentUsd,
    limitUsd: input.limitUsd,
    estimatedUsd: input.estimatedUsd,
    periodHu: input.periodHu ?? "OpenRouter időszak",
    freeModel,
  });
}

/* ------------------------------------------------------------ */
/* RPM/TPM őr                                                    */
/* ------------------------------------------------------------ */

export interface RateLimitInput {
  /** Kérés/perc korlát; hiányzó = nincs beállítva (nem találunk ki). */
  rpmLimit?: number | null;
  /** Token/perc korlát; hiányzó = nincs beállítva. */
  tpmLimit?: number | null;
  requestsLastMinute: number;
  tokensLastMinute: number;
  estimatedTokens?: number;
}

export interface RateLimitDecision {
  ok: boolean;
  allowed: boolean;
  state: "ok" | "blocked_rpm" | "blocked_tpm" | "no_limits_set"
    | "invalid_input";
  remainingRequests: number | null;
  remainingTokens: number | null;
  noteHu: string;
}

export function evaluateRateLimit934c(
  input: RateLimitInput,
): RateLimitDecision {
  const estTokens = input.estimatedTokens ?? 0;
  if (!isFiniteNonNegative(input.requestsLastMinute) ||
      !isFiniteNonNegative(input.tokensLastMinute) ||
      !isFiniteNonNegative(estTokens))
    return { ok: false, allowed: false, state: "invalid_input",
      remainingRequests: null, remainingTokens: null,
      noteHu: "Érvénytelen rate-limit adat: fail-closed blokkolás." };
  const rpm = input.rpmLimit;
  const tpm = input.tpmLimit;
  const hasRpm = typeof rpm === "number" && Number.isFinite(rpm) && rpm > 0;
  const hasTpm = typeof tpm === "number" && Number.isFinite(tpm) && tpm > 0;
  if (!hasRpm && !hasTpm)
    return { ok: true, allowed: true, state: "no_limits_set",
      remainingRequests: null, remainingTokens: null,
      noteHu: "Nincs RPM/TPM korlát beállítva ehhez a providerhez: " +
        "a provider saját kvótája érvényes, 429 esetén failover. " +
        "Korlátot nem találunk ki helyette." };
  const remainingRequests = hasRpm
    ? Math.max(0, Math.trunc(rpm!) - Math.trunc(input.requestsLastMinute))
    : null;
  const remainingTokens = hasTpm
    ? Math.max(0, Math.trunc(tpm!) - Math.trunc(input.tokensLastMinute))
    : null;
  if (hasRpm && input.requestsLastMinute + 1 > rpm!)
    return { ok: true, allowed: false, state: "blocked_rpm",
      remainingRequests, remainingTokens,
      noteHu: `RPM korlát elérve (${input.requestsLastMinute}/${rpm} ` +
        "kérés az utolsó percben): várakozás vagy failover." };
  if (hasTpm && input.tokensLastMinute + estTokens > tpm!)
    return { ok: true, allowed: false, state: "blocked_tpm",
      remainingRequests, remainingTokens,
      noteHu: `TPM korlát túllépése várható (${input.tokensLastMinute}` +
        ` + becsült ${estTokens} > ${tpm} token/perc): ` +
        "várakozás vagy failover." };
  return { ok: true, allowed: true, state: "ok",
    remainingRequests, remainingTokens,
    noteHu: "Rate limit kereten belül" +
      (hasRpm ? `, hátralévő kérés: ${remainingRequests}` : "") +
      (hasTpm ? `, hátralévő token: ${remainingTokens}` : "") + "." };
}

/** Csúszó ablak számlálás injektált idővel (determinisztikus). */
export function countRateWindow934c(
  events: { atMs: number; tokens?: number }[],
  nowMs: number,
  windowMs = 60_000,
): { requests: number; tokens: number } {
  let requests = 0;
  let tokens = 0;
  for (const e of events ?? []) {
    if (!Number.isFinite(e?.atMs)) continue;
    if (e.atMs > nowMs - windowMs && e.atMs <= nowMs) {
      requests++;
      if (isFiniteNonNegative(e.tokens)) tokens += e.tokens;
    }
  }
  return { requests, tokens };
}

/* ------------------------------------------------------------ */
/* Modellalias feloldás                                          */
/* ------------------------------------------------------------ */

export interface ModelAlias934c {
  alias: string;
  providerId: Provider934cId;
  /** Preferált modell-minta; a konkrét modellnek a probe
   *  modell-listájában kell szerepelnie, különben nem találjuk ki. */
  modelPattern: RegExp;
  descriptionHu: string;
}

export const MODEL_ALIASES_934C: ModelAlias934c[] = [
  { alias: "olcso", providerId: "deepseek",
    modelPattern: /deepseek-chat|deepseek-v/i,
    descriptionHu: "Legolcsóbb chat út (DeepSeek)." },
  { alias: "gyors", providerId: "deepseek",
    modelPattern: /deepseek-chat|flash|mini|haiku/i,
    descriptionHu: "Gyors, rövid válaszokra." },
  { alias: "claude", providerId: "anthropic",
    modelPattern: /claude/i,
    descriptionHu: "Claude az Anthropic API-n (nem előfizetés)." },
  { alias: "gpt", providerId: "openai",
    modelPattern: /gpt/i,
    descriptionHu: "GPT az OpenAI API-n." },
  { alias: "aggregator", providerId: "openrouter",
    modelPattern: /.+/,
    descriptionHu: "OpenRouter, csak költési limittel." },
  { alias: "kodolas", providerId: "claude-code",
    modelPattern: /.+/,
    descriptionHu: "Kódolás előfizetéssel (auth kapu mögött)." },
  { alias: "kodolas-codex", providerId: "codex",
    modelPattern: /.+/,
    descriptionHu: "Kódolás Codex előfizetéssel (auth kapu mögött)." },
];

export interface AliasResolution934c {
  ok: boolean;
  alias: string;
  providerId: Provider934cId | null;
  modelId: string | null;
  state: "resolved" | "needs_probe_list" | "model_not_in_list"
    | "unknown_alias" | "alias_cycle";
  chain: string[];
  noteHu: string;
}

/**
 * Alias feloldása. Egyéni alias-lánc is megadható (alias -> alias
 * vagy provider), kör esetén hiba. Ha van probe modell-lista, a
 * konkrét modellt abból választja; lista nélkül őszintén
 * "needs_probe_list", nem kitalált modellnév.
 */
export function resolveModelAlias934c(
  alias: string,
  options: {
    availableModels?: Partial<Record<Provider934cId, string[]>>;
    customAliases?: Record<string, string>;
  } = {},
): AliasResolution934c {
  const start = normalizeHu934c(alias).replace(/\s+/g, "-");
  const chain: string[] = [];
  let current = start;
  for (let hop = 0; hop < 8; hop++) {
    if (chain.includes(current))
      return { ok: false, alias: start, providerId: null,
        modelId: null, state: "alias_cycle", chain: [...chain, current],
        noteHu: `Alias-kör észlelve: ${[...chain, current].join(" -> ")}.` };
    chain.push(current);
    const custom = options.customAliases?.[current];
    if (custom) {
      current = normalizeHu934c(custom).replace(/\s+/g, "-");
      continue;
    }
    const def = MODEL_ALIASES_934C.find((a) => a.alias === current);
    const provider = def ? provider934cById(def.providerId)
      : provider934cById(current);
    if (!provider)
      return { ok: false, alias: start, providerId: null,
        modelId: null, state: "unknown_alias", chain,
        noteHu: `Ismeretlen modellalias: ${alias}. Ismertek: ` +
          MODEL_ALIASES_934C.map((a) => a.alias).join(", ") + "." };
    if (provider.authType === "subscription")
      return { ok: true, alias: start, providerId: provider.id,
        modelId: null, state: "resolved", chain,
        noteHu: `${provider.nameHu}: előfizetéses CLI, modellt a ` +
          "CLI választ; auth kapu érvényes rá." };
    const list = options.availableModels?.[provider.id];
    if (!list || !list.length)
      return { ok: true, alias: start, providerId: provider.id,
        modelId: null, state: "needs_probe_list", chain,
        noteHu: `Alias -> ${provider.nameHu}, de konkrét modell csak ` +
          "probe modell-listából választható (nem találunk ki nevet)." };
    const pattern = def?.modelPattern ?? /.+/;
    const modelId = list.find((m) => pattern.test(m)) ?? null;
    if (!modelId)
      return { ok: false, alias: start, providerId: provider.id,
        modelId: null, state: "model_not_in_list", chain,
        noteHu: `A(z) ${provider.nameHu} probe-listájában nincs az ` +
          `aliasnak megfelelő modell (${pattern}).` };
    return { ok: true, alias: start, providerId: provider.id,
      modelId, state: "resolved", chain,
      noteHu: `Alias feloldva: ${start} -> ${provider.nameHu} / ${modelId}.` };
  }
  return { ok: false, alias: start, providerId: null, modelId: null,
    state: "alias_cycle", chain,
    noteHu: "Alias-lánc túl hosszú (8 ugrás felett): kör gyanúja." };
}

/* ------------------------------------------------------------ */
/* Failover sorrend                                              */
/* ------------------------------------------------------------ */

/**
 * Chat: olcsó -> aggregátor (limittel) -> közvetlen prémium.
 * Kódolás: előfizetéses CLI (kapuval) -> közvetlen API-k.
 * A meglévő mag (Bedrock/Gemini/Ollama) sorrendjét ez nem írja felül;
 * ez az új providerek egymáshoz viszonyított sorrendje.
 */
export const FAILOVER_ORDER_934C: Record<"chat" | "coding",
  Provider934cId[]> = {
  chat: ["deepseek", "openrouter", "anthropic", "openai"],
  coding: ["claude-code", "codex", "anthropic", "openai",
    "deepseek", "openrouter"],
};

export interface FailoverState934c {
  configured?: boolean;
  healthy?: boolean;
  overBudget?: boolean;
  rateLimited?: boolean;
  subscriptionLoggedIn?: boolean;
  subscriptionApproved?: boolean;
}

export function buildFailoverOrder934c(
  task: "chat" | "coding" = "chat",
  states: Partial<Record<Provider934cId, FailoverState934c>> = {},
): { ok: boolean; task: "chat" | "coding";
     order: Provider934cId[];
     skipped: { id: Provider934cId; reasonHu: string }[];
     noteHu: string } {
  const template = FAILOVER_ORDER_934C[task] ?? FAILOVER_ORDER_934C.chat;
  const order: Provider934cId[] = [];
  const skipped: { id: Provider934cId; reasonHu: string }[] = [];
  for (const id of template) {
    const def = provider934cById(id)!;
    const s = states[id] ?? {};
    if (def.authType === "subscription") {
      if (!s.subscriptionLoggedIn || !s.subscriptionApproved) {
        skipped.push({ id, reasonHu: "előfizetéses auth kapu zárva " +
          "(belépés/jóváhagyás hiányzik)" });
        continue;
      }
    } else if (!s.configured) {
      skipped.push({ id, reasonHu: `not_configured (nincs ` +
        `${def.vaultKeyName} a vaultban)` });
      continue;
    }
    if (s.overBudget) {
      skipped.push({ id, reasonHu: "költségkeret kimerült " +
        "(költés túllépés blokkol)" });
      continue;
    }
    if (s.rateLimited) {
      skipped.push({ id, reasonHu: "RPM/TPM korlát elérve" });
      continue;
    }
    if (s.healthy === false) {
      skipped.push({ id, reasonHu: "probe/healthcheck hibát jelez" });
      continue;
    }
    order.push(id);
  }
  return { ok: true, task, order, skipped,
    noteHu: order.length
      ? `Failover sorrend (${task}): ${order.join(" -> ")}. ` +
        "Hiba/kvóta esetén a következő lép, költség- és rate-őr " +
        "minden lépésnél újra ellenőrzendő."
      : `Nincs használható provider (${task}): minden jelölt ` +
        "not_configured, kapu mögött vagy kereten kívül van. " +
        "Ilyenkor őszinte hiba, nem kitalált válasz." };
}

/* ------------------------------------------------------------ */
/* Probe terv + futtatás injektált fetch-csel                    */
/* ------------------------------------------------------------ */

export const PROBE_PROMPT_HU = "Válaszolj egyetlen szóval: ok";
export const PROBE_MAX_TOKENS = 8;
export const PROBE_TIMEOUT_MS = 15_000;

export interface ProbeStep934c {
  step: "budget_check" | "model_list" | "short_reply"
    | "subscription_auth";
  method: "GET" | "POST" | "-";
  url: string | null;
  descriptionHu: string;
}

export function planProviderProbe934c(id: string): {
  ok: boolean; id: string; gated: boolean;
  vaultKeyName: string | null; steps: ProbeStep934c[];
  noteHu: string;
} {
  const def = provider934cById(id);
  if (!def) return { ok: false, id: String(id ?? ""), gated: true,
    vaultKeyName: null, steps: [],
    noteHu: `Ismeretlen provider: ${id}.` };
  if (def.authType === "subscription")
    return { ok: true, id: def.id, gated: true, vaultKeyName: null,
      steps: [{ step: "subscription_auth", method: "-", url: null,
        descriptionHu: "Nincs HTTP probe: Gábor interaktív " +
          "belépése a CLI-ben + jóváhagyás; tokent nem olvasunk ki." }],
      noteHu: `${def.nameHu}: probe helyett auth kapu ellenőrzés.` };
  return { ok: true, id: def.id, gated: true,
    vaultKeyName: def.vaultKeyName,
    steps: [
      { step: "budget_check", method: "-", url: null,
        descriptionHu: def.spendLimitRequired
          ? "Költési limit ellenőrzése hívás előtt; limit nélkül " +
            "vagy túllépéskor a probe sem indul."
          : "Költségkeret ellenőrzése hívás előtt; túllépéskor " +
            "a probe sem indul." },
      { step: "model_list", method: "GET",
        url: `${def.baseUrl}${def.modelsPath}`,
        descriptionHu: `Modell-lista lekérése (kulcs: vault:` +
          `${def.vaultKeyName}, értéke a modult nem éri el).` },
      { step: "short_reply", method: "POST",
        url: `${def.baseUrl}${def.chatPath}`,
        descriptionHu: `1 rövid válasz: „${PROBE_PROMPT_HU}”, ` +
          `max ${PROBE_MAX_TOKENS} token, ${PROBE_TIMEOUT_MS} ms timeout.` },
    ],
    noteHu: `${def.nameHu} probe: modell-lista + 1 rövid válasz. ` +
      "Siker nélkül a provider nem élesedik." };
}

export type FetchImpl934c = (
  url: string,
  init: { method: string; headers: Record<string, string>;
          body?: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number;
               json: () => Promise<unknown> }>;

function probeHeaders(def: Provider934cDef): Record<string, string> {
  // Csak vault HIVATKOZÁS: a valódi kulcsot a hívó injektált
  // fetch-e helyettesíti be a vaultból, a modul határán kívül.
  const ref = `vault:${def.vaultKeyName}`;
  const base: Record<string, string> = {
    "content-type": "application/json",
    "x-novaswarm-vault-key": String(def.vaultKeyName),
  };
  if (def.id === "anthropic")
    return { ...base, "x-api-key": ref,
      "anthropic-version": "2023-06-01" };
  return { ...base, authorization: `Bearer ${ref}` };
}

function parseModelIds(data: unknown): string[] {
  const rec = (data ?? {}) as Record<string, unknown>;
  const list = Array.isArray(rec.data) ? rec.data : [];
  return list
    .map((m) => String((m as Record<string, unknown>)?.id ?? ""))
    .filter(Boolean);
}

function parseReplyText(def: Provider934cDef, data: unknown): string {
  const rec = (data ?? {}) as Record<string, unknown>;
  if (def.id === "anthropic") {
    const content = Array.isArray(rec.content) ? rec.content : [];
    return content
      .map((c) => String((c as Record<string, unknown>)?.text ?? ""))
      .join("").trim();
  }
  const choices = Array.isArray(rec.choices) ? rec.choices : [];
  const first = (choices[0] ?? {}) as Record<string, unknown>;
  const message = (first.message ?? {}) as Record<string, unknown>;
  return String(message.content ?? "").trim();
}

export interface ProbeRunInput934c {
  fetchImpl: FetchImpl934c;
  vaultKeyNames?: string[];
  modelId?: string;
  spentUsd?: number;
  limitUsd?: number | null;
  estimatedUsd?: number;
}

export interface ProbeResult934c {
  ok: boolean;
  id: string;
  state: "ok" | "not_configured" | "gated_subscription"
    | "blocked_budget" | "probe_failed" | "models_empty"
    | "unknown_provider";
  modelCount: number;
  modelId: string | null;
  replyPreview: string | null;
  stepsDone: string[];
  noteHu: string;
}

/**
 * Probe futtatása injektált fetch-csel. Kapuk sorrendben: ismert
 * provider -> előfizetéses kapu -> kulcs a vaultban -> költségkeret
 * -> modell-lista -> 1 rövid válasz. Bármelyik kapunál megáll,
 * hálózati hívás csak az utolsó két lépésben történik.
 */
export async function runProviderProbe934c(
  id: string,
  input: ProbeRunInput934c,
): Promise<ProbeResult934c> {
  const def = provider934cById(id);
  const fail = (state: ProbeResult934c["state"], noteHu: string,
    stepsDone: string[] = [], modelCount = 0,
    modelId: string | null = null): ProbeResult934c => ({
    ok: false, id: def?.id ?? String(id ?? ""), state,
    modelCount, modelId, replyPreview: null, stepsDone,
    noteHu: scrubProviderSecrets934c(noteHu),
  });
  if (!def) return fail("unknown_provider",
    `Ismeretlen provider: ${id}.`);
  if (def.authType === "subscription")
    return fail("gated_subscription",
      `${def.nameHu}: HTTP probe nincs; előfizetéses auth kapu — ` +
      "Gábor belépése + jóváhagyás kell, tokent nem olvasunk ki.");
  const status = providerStatus934c(def.id,
    { vaultKeyNames: input.vaultKeyNames, probedOk: true });
  if (status.state === "not_configured")
    return fail("not_configured", status.noteHu);
  const budget = def.spendLimitRequired
    ? openRouterGate934c({ vaultKeyNames: input.vaultKeyNames,
        spentUsd: input.spentUsd ?? 0, limitUsd: input.limitUsd,
        estimatedUsd: input.estimatedUsd ?? 0,
        modelId: input.modelId })
    : evaluateSpendGuard934c({ providerId: def.id,
        spentUsd: input.spentUsd ?? 0,
        // Nem limit-kötelező providernél limit hiányában a napi
        // mag-költségkapu érvényes; itt csak megadott limit blokkol.
        limitUsd: input.limitUsd ?? Number.MAX_SAFE_INTEGER,
        estimatedUsd: input.estimatedUsd ?? 0 });
  if (!budget.allowed)
    return fail("blocked_budget", budget.noteHu, ["budget_check"]);

  const headers = probeHeaders(def);
  const signal = typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(PROBE_TIMEOUT_MS) : undefined;
  let models: string[];
  try {
    const r = await input.fetchImpl(
      `${def.baseUrl}${def.modelsPath}`,
      { method: "GET", headers, signal });
    const data = await r.json().catch(() => ({}));
    if (!r.ok)
      return fail("probe_failed",
        `${def.nameHu} modell-lista hiba: HTTP ${r.status}. ` +
        "A provider nem élesedik.", ["budget_check"]);
    models = parseModelIds(data);
  } catch (e) {
    return fail("probe_failed",
      `${def.nameHu} modell-lista elérhetetlen: ` +
      `${(e as Error)?.name ?? "hiba"}.`, ["budget_check"]);
  }
  if (!models.length)
    return fail("models_empty",
      `${def.nameHu}: a modell-lista üres, rövid válasz probe ` +
      "nem indul.", ["budget_check", "model_list"]);
  const modelId = input.modelId && models.includes(input.modelId)
    ? input.modelId
    : models.find((m) => /mini|haiku|flash|chat|small/i.test(m))
      ?? models[0];
  const body = def.id === "anthropic"
    ? { model: modelId, max_tokens: PROBE_MAX_TOKENS,
        messages: [{ role: "user", content: PROBE_PROMPT_HU }] }
    : { model: modelId, max_tokens: PROBE_MAX_TOKENS,
        messages: [{ role: "user", content: PROBE_PROMPT_HU }] };
  try {
    const r = await input.fetchImpl(
      `${def.baseUrl}${def.chatPath}`,
      { method: "POST", headers, body: JSON.stringify(body), signal });
    const data = await r.json().catch(() => ({}));
    if (!r.ok)
      return fail("probe_failed",
        `${def.nameHu} rövid válasz hiba: HTTP ${r.status} ` +
        `(modell: ${modelId}).`, ["budget_check", "model_list"],
        models.length, modelId);
    const reply = parseReplyText(def, data);
    if (!reply)
      return fail("probe_failed",
        `${def.nameHu}: üres válasz a probe-ra (modell: ${modelId}).`,
        ["budget_check", "model_list"], models.length, modelId);
    return { ok: true, id: def.id, state: "ok",
      modelCount: models.length, modelId: modelId ?? null,
      replyPreview: scrubProviderSecrets934c(reply).slice(0, 80),
      stepsDone: ["budget_check", "model_list", "short_reply"],
      noteHu: `${def.nameHu} probe OK: ${models.length} modell, ` +
        `rövid válasz megérkezett (${modelId}).` };
  } catch (e) {
    return fail("probe_failed",
      `${def.nameHu} rövid válasz elérhetetlen: ` +
      `${(e as Error)?.name ?? "hiba"}.`,
      ["budget_check", "model_list"], models.length, modelId);
  }
}

/* ------------------------------------------------------------ */
/* Összefoglaló és magyar parancskezelő                          */
/* ------------------------------------------------------------ */

export function round934cSummary(): {
  providers: number;
  apiKeyProviders: number;
  subscriptionGated: number;
  registryTotal: number;
  registryCategories: number;
  litellmGatewayOnPi: "not_recommended";
  noteHu: string;
} {
  return {
    providers: PROVIDERS_934C.length,
    apiKeyProviders: PROVIDERS_934C
      .filter((p) => p.authType === "api-key").length,
    subscriptionGated: PROVIDERS_934C
      .filter((p) => p.authType === "subscription").length,
    registryTotal: PROVIDER_REGISTRY_TOTAL,
    registryCategories: PROVIDER_REGISTRY_CATEGORIES.length,
    litellmGatewayOnPi: "not_recommended",
    noteHu: "Providerek gated bekötése (0.9.34 C): OpenRouter csak " +
      "költési limittel, Anthropic/OpenAI/DeepSeek API-kulccsal " +
      "(csak vault névvel), Claude Code/Codex előfizetéses auth " +
      "kapuval, LiteLLM gateway a Pi-n nem javasolt, 205 provideres " +
      "regiszter kategóriái. Kulcs nélkül not_configured, költés " +
      "túllépés blokkol, probe = modell-lista + 1 rövid válasz.",
  };
}

export function handleRound934c(text: string): string | null {
  const norm = normalizeHu934c(text);
  if (!norm) return null;

  if (/^providerek statusz\b/.test(norm) ||
      /^provider statusz\b/.test(norm) ||
      norm === "providerek statusz") {
    const s = round934cSummary();
    return [
      `Providerek státusz (0.9.34 C, mind prepared-gated; a vault ` +
        `tartalma ebből a parancsból nem látszik, kulcs nélkül az ` +
        `állapot not_configured):`,
      ...PROVIDERS_934C.map((p) =>
        `- ${p.nameHu} (${p.id}, ${p.kind}): ${p.purposeHu} ` +
        `Kapu: ${p.gateHu}`),
      `Regiszter: ${s.registryTotal} provider, ` +
        `${s.registryCategories} kategória (` +
        PROVIDER_REGISTRY_CATEGORIES
          .map((c) => `${c.nameHu} ${c.count}`).join(", ") +
        "). A regiszterben szereplés nem bekötés.",
      LITELLM_GATEWAY_DECISION.decisionHu + " " +
        LITELLM_GATEWAY_DECISION.reasonsHu[2],
    ].join("\n");
  }

  if (/^openrouter kapu\b/.test(norm)) {
    const plan = planProviderProbe934c("openrouter");
    return [
      "OpenRouter kapu: kulcs csak vault névvel (openrouterKey), " +
        "értéke sosem jelenik meg; fizetős hívás csak Gábor által " +
        "beállított költési limittel indul.",
      "Limit nélkül vagy a limit túllépésekor a hívás blokkolt " +
        "(nem indul el); a keret 80%-ánál figyelmeztetés jön. " +
        ":free modell 0 USD becsült költséggel limit nélkül is " +
        "mehet, rate limittel.",
      "Probe terv: " + plan.steps
        .map((st) => st.descriptionHu).join(" "),
      "Állapot kulcs nélkül: not_configured.",
    ].join("\n");
  }

  if (/^provider sorrend\b/.test(norm) ||
      /^providerek sorrend\b/.test(norm)) {
    const chat = FAILOVER_ORDER_934C.chat
      .map((id) => provider934cById(id)!.nameHu).join(" -> ");
    const coding = FAILOVER_ORDER_934C.coding
      .map((id) => provider934cById(id)!.nameHu).join(" -> ");
    return [
      `Provider sorrend (failover, az új gated providerek között; ` +
        `a meglévő Bedrock/Gemini/Ollama mag sorrendje változatlan):`,
      `- Chat: ${chat}.`,
      `- Kódolás: ${coding}.`,
      "Kimarad a sorból, aki not_configured, auth kapu mögött van, " +
        "költségkerete kimerült, RPM/TPM korlátot ért el vagy a " +
        "probe hibát jelez. Használható provider nélkül őszinte " +
        "hiba jön, nem kitalált válasz.",
      "Modellaliasok: " + MODEL_ALIASES_934C
        .map((a) => `${a.alias} (${a.descriptionHu})`).join("; ") + ".",
    ].join("\n");
  }

  return null;
}
